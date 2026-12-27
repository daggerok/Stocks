/// <reference types="bun" />
/**
 * @file Loading: index.json with its IndexedDB cache, the store, compounders-scores, the busy overlay, meta.json and history pages
 */
import { REGISTRY } from '../core/metrics';
import { stockRow, feedMineSet, COMPOUNDERS_ITEM, COMPOUNDERS_PARTS, compoundersRowsOf, mergeCompounders } from '../core/screener';
import { expandIndex } from '../core/screener/feed-index';
import { apiMode, dataBases, joinParts, loadDataset } from 'scores-core/loader';
import { numberOrNull } from '../core/screener-ui';
import { BUY_METRIC_IDS } from '../core/scoring/buy-criteria';
import { FONT_WAIT_MS, RESTORE_WAIT_MS, LOCAL_BASE, REMOTE_BASE, INDEX_TIMEOUT_MS, FETCH_TIMEOUT_MS, IDB_NAME, IDB_STORE } from './constants';
import { COLS, NUMERIC_KEYS, DATE_COLUMN_VALUE, DATE_KEYS, TEXT_KEYS, textColumnValue } from './columns';
import { app, el, state, SearchField, Store, collator, metaCache, metaInFlight, metaFailures, sheetState, tickerPage } from './state';
import { late } from './late';
import { escapeHtml, parseDateTs, L } from './helpers';

// =========================================================================
// 4. Feed loading, IndexedDB cache & store build
// =========================================================================

/**
 * The app lives in the same repository as its data, so the feed is read from
 * ./api/stocks/ (local `bunx serve .` and GitHub Pages alike). ?api=remote
 * reads the published GitHub Pages feed, ?api=local never falls back. In the
 * default mode a missing local feed (for example after `bunx degit`) falls
 * back to GitHub Pages.
 */
function resolveApiMode(): 'remote' | 'local' | 'auto' {
  try {
    const forced = new URLSearchParams(location.search).get('api');
    if (forced === 'remote' || forced === 'local') return forced;
  } catch {
    /* fall through to auto */
  }
  return 'auto';
}

export const API_MODE = resolveApiMode();

export function feedBase(): string {
  return API_MODE === 'remote' || app.usingRemote ? REMOTE_BASE : LOCAL_BASE;
}

export async function fetchJson(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<any> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-cache', signal: controller ? controller.signal : undefined });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

let idbPromise: Promise<any> | null = null;

function openDb(): Promise<any> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        try { request.result.createObjectStore(IDB_STORE); } catch { /* already exists */ }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function idbGet(key: string): Promise<any> {
  return openDb().then(db => new Promise(resolve => {
    if (!db) { resolve(null); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

function idbPut(key: string, value: any): Promise<void> {
  return openDb().then(db => new Promise<void>(resolve => {
    if (!db) { resolve(); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  }));
}

/** Cache key: origin + api mode (local and remote data differ). */
function cacheKey(): string {
  return `${location.origin}|${API_MODE}`;
}

/** Fundamentals source class: 1 SEC, 2 SEC with Yahoo gap fill, 3 Yahoo only, NaN none. */
function classifyBasis(text: unknown): number {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t) return NaN;
  if (t.startsWith('sec edgar xbrl annual 10-k facts with gaps')) return 2;
  if (t.startsWith('sec edgar')) return 1;
  if (t.startsWith('yahoo')) return 3;
  return NaN;
}

export const BASIS_BADGES: Record<string, { label: string; cls: string }> = {
  '1': { label: 'SEC', cls: 'src-official' },
  '2': { label: 'SEC+Y', cls: 'src-mixed' },
  '3': { label: 'Yahoo', cls: 'src-estimate' },
  none: { label: 'n/a', cls: 'src-none' },
};

function basisSearchWords(cls: number): string {
  if (cls === 1) return 'sec edgar xbrl filings';
  if (cls === 2) return 'sec edgar xbrl filings yahoo mixed';
  if (cls === 3) return 'yahoo';
  return '';
}

// ---- main search syntax: words are ANDed; field:value / field:"two words" restrict a word to one field ----

export type SearchTerm = { field: SearchField | ''; value: string; start: number; end: number };

const SEARCH_FIELD_ALIASES: Record<string, SearchField> = {
  ticker: 'ticker', symbol: 'ticker', name: 'name', company: 'name', exchange: 'exchange',
  sector: 'sector', industry: 'industry', basis: 'basis', source: 'basis',
};

/** Splits the search text into terms; unknown prefixes stay part of a plain word, quotes keep spaces together. */
export function parseSearchTerms(text: string): SearchTerm[] {
  const terms: SearchTerm[] = [];
  const re = /(?:([A-Za-z]+):)?(?:"([^"]*)"?|(\S+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const alias = match[1] ? SEARCH_FIELD_ALIASES[match[1].toLowerCase()] : undefined;
    let field: SearchTerm['field'] = alias || '';
    let value = match[2] !== undefined ? match[2] : (match[3] ?? '');
    if (match[1] && !alias) { field = ''; value = `${match[1]}:${value}`; }
    value = value.trim().toLowerCase();
    if (value) terms.push({ field, value, start: match.index, end: match.index + match[0].length });
  }
  return terms;
}

export function buildStore(rows: any[]): Store {
  const items: any[] = [];
  const seen = new Set<string>();
  rows.forEach(row => {
    if (!row || typeof row.ticker !== 'string' || !row.ticker || seen.has(row.ticker)) return;
    seen.add(row.ticker);
    items.push(row);
  });
  items.sort((x, y) => collator.compare(x.ticker, y.ticker));

  const n = items.length;
  const num: Record<string, Float64Array> = {};
  const newArray = (): Float64Array => new Float64Array(n).fill(NaN);
  [...NUMERIC_KEYS, 'marketCap', 'price', 'basisCls', ...DATE_KEYS].forEach(key => { num[key] = newArray(); });
  const text: Record<string, string[]> = {};
  TEXT_KEYS.forEach(key => { text[key] = new Array(n).fill(''); });
  const exchangeDict = new Map<string, number>();
  const sectorDict = new Map<string, number>();
  const result: Store = {
    version: ++app.storeVersion,
    n,
    raw: items,
    exchangeId: new Uint8Array(n),
    exchanges: [],
    sectorId: new Uint16Array(n),
    sectors: [],
    num,
    text,
    ticker: new Array(n),
    name: new Array(n),
    exchangeText: new Array(n),
    sectorText: new Array(n),
    industryText: new Array(n),
    search: new Array(n),
    fields: { ticker: new Array(n), name: new Array(n), exchange: new Array(n), sector: new Array(n), industry: new Array(n), basis: new Array(n) },
    keyIndex: new Map(),
    rankCache: {},
    engine: new Array(n),
  };
  const mine = feedMineSet(app.stockCompanies, app.mineTickers);

  for (let i = 0; i < n; i++) {
    const row = items[i];
    const metrics = row.metrics && typeof row.metrics === 'object' ? row.metrics : {};
    const exchange = String(row.exchange || '');
    const sector = String(row.sector || '');
    let eid = exchangeDict.get(exchange);
    if (eid === undefined) { eid = result.exchanges.length; result.exchanges.push(exchange); exchangeDict.set(exchange, eid); }
    let sid = sectorDict.get(sector);
    if (sid === undefined) { sid = result.sectors.length; result.sectors.push(sector); sectorDict.set(sector, sid); }
    result.exchangeId[i] = eid;
    result.sectorId[i] = sid;
    result.ticker[i] = row.ticker;
    result.name[i] = String(row.name || '');
    result.exchangeText[i] = exchange;
    result.sectorText[i] = sector;
    result.industryText[i] = String(row.industry || '');
    NUMERIC_KEYS.concat(['marketCap', 'price']).forEach(key => {
      const value = numberOrNull(metrics[key]);
      if (value !== null) num[key][i] = value;
    });
    if (!Number.isFinite(num.price[i])) { const price = numberOrNull(row.price); if (price !== null) num.price[i] = price; }
    DATE_KEYS.forEach(key => { num[key][i] = parseDateTs(DATE_COLUMN_VALUE[key](row, metrics)); });
    TEXT_KEYS.forEach(key => { text[key][i] = textColumnValue(key, row, metrics); });
    const engineRow = stockRow(row, mine, app.buyRules);
    result.engine[i] = engineRow;
    BUY_METRIC_IDS.forEach(key => {
      const value = engineRow.metrics[key];
      if (typeof value === 'boolean' && text[key]) text[key][i] = value ? 'Yes' : 'No';
      else if (typeof value === 'string' && text[key]) text[key][i] = value;
      else if (num[key]) { const n = numberOrNull(value); if (n !== null) num[key][i] = n; }
    });
    num.basisCls[i] = classifyBasis(row.fundamentalsBasis);
    const basisWords = basisSearchWords(num.basisCls[i]);
    result.fields.ticker[i] = String(row.ticker).toLowerCase();
    result.fields.name[i] = result.name[i].toLowerCase();
    result.fields.exchange[i] = exchange.toLowerCase();
    result.fields.sector[i] = sector.toLowerCase();
    result.fields.industry[i] = result.industryText[i].toLowerCase();
    result.fields.basis[i] = `${BASIS_BADGES[Number.isFinite(num.basisCls[i]) ? String(num.basisCls[i]) : 'none'].label} ${basisWords}`.toLowerCase();
    result.search[i] = [row.ticker, row.name, exchange, sector, row.industry, basisWords, row.cik].map(value => String(value ?? '').toLowerCase()).join(' ');
    result.keyIndex.set(row.ticker, i);
  }
  mergeCompounderColumns(result);
  return result;
}

/** The compounder measures and criteria of compounders-scores (S-C3) on every row: on the engine row for the presets, in the columns for the table */
function mergeCompounderColumns(s: Store): void {
  const rows = app.compounderRows;
  if (!rows) return;
  for (let i = 0; i < s.n; i++) {
    const merged = mergeCompounders(s.engine[i].metrics, s.ticker[i], rows);
    if (merged) rows.fields.forEach((key, k) => { const v = merged[k]; if (s.num[key]) s.num[key][i] = v === null ? NaN : v; });
  }
}

/** `data`: index.json as served or cached, with or without its empty values (feed-index.ts) */
function applyIndex(data: any): void {
  app.generatedAt = data.generatedAt || '';
  const companies = expandIndex(data).companies;
  app.stockCompanies = Array.isArray(companies) ? companies : [];
  app.mineTickers = Array.isArray(data.mineTickers) ? data.mineTickers.map(String) : null;
  late.rebuildStore();
}

export function onStoreChanged(): void {
  if (!app.store) return;
  const active = state.activeKey;
  if (!active || !state.selected.has(active) || !app.store.keyIndex.has(active)) state.activeKey = selectedKeys()[0] || null;
  el.searchInput.disabled = false;
  [el.copyBtn, el.exportCsvBtn, el.exportTxtBtn, el.resetBtn].forEach(button => { button.disabled = false; });
  late.applyRestoredTab();
  late.render();
  late.prefetchActiveMeta();
  if (tickerPage.ticker) late.renderTickerPage(); // a #ticker= link opened before the feed arrived
}

export async function loadCompounders(): Promise<void> {
  try {
    const here = /^https?:/.test(location.href) ? location.href : undefined;
    const loaded = await loadDataset(dataBases(COMPOUNDERS_ITEM, apiMode(location.search)), COMPOUNDERS_ITEM, { parts: COMPOUNDERS_PARTS },
      (url, init) => fetch(url, { ...init, cache: 'no-cache' }), INDEX_TIMEOUT_MS, here);
    if (!loaded) { console.info('compounders-scores: not available, the compounder columns stay empty'); return; }
    const asOfPrice = loaded.index.asOf ? loaded.index.asOf.price : null;
    const price = typeof asOfPrice === 'string' ? asOfPrice : loaded.index.generatedAt;
    const rows = compoundersRowsOf(joinParts(loaded, COMPOUNDERS_PARTS), field => !!REGISTRY.byId[field], price);
    if (!rows) return;
    app.compounderRows = rows;
    console.info(`compounders-scores: ${rows.byTicker.size} stocks, ${rows.fields.length} fields, prices of ${price}`);
    const s = app.store;
    if (!s) return; // buildStore merges them when the feed arrives
    // merged into the rows in place (no second stockRow and buy criteria pass over every stock), then a new store version
    mergeCompounderColumns(s);
    s.version = ++app.storeVersion;
    app.screenUniverse = null;
    app.viewCache = null;
    app.baselineCache = null;
    late.renderScreener();
    late.render();
  } catch (error) {
    console.info(`compounders-scores: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function readIndex(base: string): Promise<any> {
  const loaded = await fetchJson(`${base}index.json`, INDEX_TIMEOUT_MS);
  if (!loaded || !Array.isArray(loaded.companies)) throw new Error('malformed index.json');
  return loaded;
}

function setBusy(on: boolean, label = '', instant = false): void {
  app.busyCount = Math.max(0, app.busyCount + (on ? 1 : -1));
  if (on && label) el.busyLabel.textContent = label;
  if (on && app.busyCount === 1) el.busyOverlay.classList.toggle('is-instant', instant); // instant: no 150 ms grace period, for work that is known to be slow
  el.busyOverlay.hidden = app.busyCount === 0;
}

/** Shows the spinner, lets it paint, then runs the (synchronous, blocking) work. */
export function withBusy(label: string, work: () => void, instant = false): void {
  setBusy(true, label, instant);
  requestAnimationFrame(() => setTimeout(() => {
    try {
      work();
      void el.tableScroll.offsetHeight; // style + layout of the new rows happen now, under the spinner
    } finally {
      // hide only after a restored view (rows re-mounted, scrolled) is in place and the frame with the new rows has been produced
      void Promise.race([app.viewRestoreDone, delay(RESTORE_WAIT_MS)]).then(() => {
        void el.tableScroll.offsetHeight;
        requestAnimationFrame(() => setTimeout(() => setBusy(false), 0));
      });
    }
  }, 0));
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** A user action that re-renders the whole table: the spinner shows while it runs (and only if it takes longer than a blink). */
export function renderBusy(keepRows = true, after?: () => void): void {
  withBusy(L('Updating the table…'), () => {
    late.render(keepRows);
    if (after) after();
  });
}

/**
 * Inter comes from Google Fonts one weight at a time, the first time text of that weight is laid out. Loaded after the table
 * is shown, each weight re-lays-out every cell ("Fonts changed", thousands of nodes), a pause in the first scroll. Requesting
 * all weights up front, while the spinner is up, moves that cost under the spinner (capped, so a slow font host cannot hold the page).
 */
function loadFonts(): Promise<unknown> {
  if (!document.fonts || typeof document.fonts.load !== 'function') return Promise.resolve();
  const weights = ['300', '400', '500', '600', '700'];
  const loading = Promise.all(weights.map(weight => document.fonts.load(`${weight} 14px Inter`))).catch(() => undefined);
  return Promise.race([loading, new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
}

/** The glyphs of the catalog outside Latin-1 (Greek, Cyrillic, Latin Extended...): each script is a separate Inter file the browser fetches only when such a glyph is first laid out. */
function nonLatinText(): string {
  const chars = new Set<string>();
  // the column headers carry glyphs such as the Greek delta of the year-over-year columns
  for (const col of COLS) for (const ch of `${col.group}${col.label}`) if (ch.charCodeAt(0) > 0xff) chars.add(ch);
  if (app.store) {
    for (let id = 0; id < app.store.n; id++) {
      for (const ch of `${app.store.name[id]}${app.store.industryText[id]}${app.store.sectorText[id]}`) if (ch.charCodeAt(0) > 0xff) chars.add(ch);
    }
  }
  return Array.from(chars).join('');
}

/** Loads the Inter subsets that cover the given text, for the weights the table uses, before the rows are laid out. */
function loadFontsForText(text: string): Promise<unknown> {
  if (!text || !document.fonts || typeof document.fonts.load !== 'function') return Promise.resolve();
  const loading = Promise.all(['400', '500', '600', '700'].map(weight => document.fonts.load(`${weight} 14px Inter`, text))).catch(() => undefined);
  return Promise.race([loading, new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
}

/** Resolves once the browser has produced the next frame. */
function nextPaint(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

/**
 * Startup: the cached index first (first paint), then the network copy is
 * revalidated; the table is rebuilt only when generatedAt moved.
 */
export async function loadCatalog(): Promise<void> {
  setBusy(true, L('Loading the stock feed…'));
  const fontsReady = loadFonts();
  el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(L('Loading the stock catalog…'))}</td></tr>`;
  const cached = await Promise.race([
    idbGet(cacheKey()),
    new Promise<any>(resolve => setTimeout(() => resolve(null), 1500)),
  ]);
  const hasCache = Boolean(cached && cached.data && Array.isArray(cached.data.companies));
  if (hasCache) {
    app.usingRemote = cached.remote === true;
    applyIndex(cached.data);
  }
  renderLoadProgress();

  try {
    let data: any = null;
    if (API_MODE === 'remote') {
      data = await readIndex(REMOTE_BASE);
    } else {
      try {
        data = await readIndex(LOCAL_BASE);
        app.usingRemote = false;
      } catch (localError) {
        if (API_MODE === 'local') throw localError;
        data = await readIndex(REMOTE_BASE);
        app.usingRemote = true;
      }
    }
    if (!(hasCache && cached.data.generatedAt && cached.data.generatedAt === data.generatedAt)) {
      void idbPut(cacheKey(), { generatedAt: data.generatedAt || null, savedAt: Date.now(), remote: app.usingRemote, data });
      applyIndex(data);
    }
    el.loadWarning.hidden = true;
  } catch (error) {
    const message = error instanceof Error ? (error.name === 'AbortError' ? 'timeout' : error.message) : String(error);
    console.warn(`Stock feed unavailable: ${message}`);
    el.loadWarning.hidden = false;
    el.loadWarning.textContent = hasCache ? L('showing cached data') : L('feed unavailable');
    el.loadWarning.title = message;
    if (!hasCache) {
      app.feedFailed = true;
      state.loading = false;
      el.tickerCount.textContent = L('Error');
      el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-rose-500 dark:text-rose-300">${escapeHtml(L('Unable to load the stock feed: {message}. Serve this folder (bunx serve . -p 1234) after running ./scripts/update-data.ts, or open the published site.', { message }))}</td></tr>`;
    }
  }
  state.loading = false;
  if (!app.store) onStoreChanged();
  if (tickerPage.ticker && !el.tickerPageNone.hidden) late.renderTickerPage(); // not in the feed: the page says so once the feed is in
  late.reportEmbed();
  renderLoadProgress();
  late.renderSubtitle();
  await fontsReady; // the rows are laid out once, with the final font metrics
  await loadFontsForText(nonLatinText());
  late.render();
  await Promise.race([app.viewRestoreDone, delay(RESTORE_WAIT_MS)]); // the saved scroll position is put back under the spinner, not after it
  void el.tableScroll.offsetHeight; // layout of the final rows now, under the spinner
  await nextPaint(); // and the frame that shows them, so the first scroll does not wait for it
  setBusy(false);
}

function renderLoadProgress(): void {
  if (state.loading) el.loadProgress.textContent = `${L('Loading the stock feed…')}${app.store ? ` ${L('{count} stocks from cache', { count: app.store.n.toLocaleString('en-US') })}` : ''}`;
  else el.loadProgress.textContent = app.usingRemote ? L('remote (github.io)') : '';
  el.loadProgress.hidden = !el.loadProgress.textContent;
}

// =========================================================================
// 5. Lazy per-stock data (meta.json, paginated history)
// =========================================================================

export function stockRaw(key: string): any {
  if (!app.store) return null;
  const id = app.store.keyIndex.get(key);
  return id === undefined ? null : app.store.raw[id];
}

export function selectedKeys(): string[] {
  if (!app.store) return [];
  const present = app.store.keyIndex;
  return Array.from(state.selected).filter(key => present.has(key));
}

/** meta.json requests are deduplicated while in flight; failed fetches are not cached so they can retry. */
export async function loadMeta(key: string): Promise<any> {
  if (metaCache.has(key)) return metaCache.get(key);
  const inflight = metaInFlight.get(key);
  if (inflight) return inflight;
  const known = stockRaw(key);
  if (!known) return null;
  if (known.dataFile === null) { // no per-stock files published
    metaCache.set(key, null);
    return null;
  }
  const request = (async () => {
    try {
      const meta = await fetchJson(`${feedBase()}companies/${encodeURIComponent(key)}/meta.json`);
      if (!meta || typeof meta !== 'object') throw new Error('malformed meta.json');
      metaFailures.delete(key);
      metaCache.set(key, meta);
      return meta;
    } catch (error) {
      metaFailures.add(key);
      console.warn(`Failed to load meta.json for ${key}:`, error);
      return null;
    }
  })();
  metaInFlight.set(key, request.finally(() => metaInFlight.delete(key)));
  return metaInFlight.get(key);
}

export async function fetchPage(key: string, pagePath: string): Promise<{ headers: string[]; rows: string[][] }> {
  const path = String(pagePath).replace(/^\.?\//, '');
  const page = await fetchJson(`${feedBase()}companies/${encodeURIComponent(key)}/${path}`);
  if (!page || typeof page !== 'object') throw new Error('malformed page');
  const headers: string[] = Array.isArray(page.headers) ? page.headers : [];
  const rows: any[] = Array.isArray(page.rows) ? page.rows : [];
  return { headers, rows: rows.map(row => headers.map(header => String(row[header] ?? ''))) };
}

/** Loads the first page of the history sheet and prepares lazy appending. */
export async function ensureHistory(key: string, manifest: any): Promise<void> {
  if (sheetState.has(key) || !manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) return;
  sheetState.set(key, { headers: [], rows: [], nextPage: 0, manifest, loading: false });
  await loadNextHistoryPage();
}

/** blocking: the spinner covers the table while the page loads (the reader is waiting at the end); a prefetch runs without it. */
export async function loadNextHistoryPage(blocking = true): Promise<void> {
  const key = state.activeKey;
  if (!key) return;
  const entry = sheetState.get(key);
  if (!entry || entry.loading || entry.nextPage >= entry.manifest.pages.length) return;
  entry.loading = true;
  renderStaticLoadSentinel();
  if (blocking) setBusy(true, L('Loading more rows…'));
  try {
    const page = await fetchPage(key, entry.manifest.pages[entry.nextPage]);
    if (!entry.headers.length && page.headers.length) entry.headers = page.headers;
    for (let i = 0; i < page.rows.length; i++) entry.rows.push(page.rows[i]); // in place: no O(n) copy per page (gridView keys its cache on the row count too)
    entry.nextPage += 1;
    if (state.activeKey === key && state.activeTab === 'detail:history') late.render();
  } catch (error) {
    console.error(`Failed to load ${key} history page:`, error);
  } finally {
    entry.loading = false;
    renderStaticLoadSentinel();
    if (blocking) setBusy(false);
  }
}

export function maybeLoadMoreRows(): void {
  if (state.activeTab === 'detail:history') void loadNextHistoryPage();
}

export function renderStaticLoadSentinel(): void {
  const entry = state.activeTab === 'detail:history' && state.activeKey ? sheetState.get(state.activeKey) : null;
  if (!entry) {
    el.staticLoadSentinel.classList.add('hidden');
    return;
  }
  const more = entry.nextPage < entry.manifest.pages.length;
  el.staticLoadSentinel.classList.toggle('hidden', !more);
  el.staticLoadStatus.textContent = entry.loading ? L('Loading more rows…') : more ? L('Scroll or click to load more rows…') : '';
}
