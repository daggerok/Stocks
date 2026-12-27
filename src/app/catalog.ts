/// <reference types="bun" />
/**
 * @file The catalog: which stocks are listed, their column filters, sorting and row numbers
 */
import { pick, t } from '../core/i18n';
import { MenuColumn } from '../core/columns/sets';
import { isCriterion } from '../core/scoring/buy-settings';
import { ActiveTab, SortDirection, DAY_MS, DETAIL_TABS } from './constants';
import { ColType, TYPE_SAMPLE_SIZE, isEmptyCell, detectColType, compileFilter } from '../filter-engine';
import { COLS, dateColumnText, STRING_SORT_KEYS, CatalogColumn } from './columns';
import { app, state, collator, ActiveFilter } from './state';
import { L, colLabel, formatByFmt } from './helpers';
import { BASIS_BADGES, parseSearchTerms } from './feed';
import { SCORING_TEXT_KEYS, screener, scr, passedPresets, screenMask, presetCountArray, screenerUniverse, passesScreener, scoringText, scoringSortArray } from './screener';

// =========================================================================
// 6. Navigation tabs, filters & catalog view (filter + sort over typed arrays)
// =========================================================================

export type StockRef = { key: string; id: number; ticker: string; name: string; raw: any };

function stockRefById(id: number): StockRef | null {
  if (!app.store) return null;
  return { key: app.store.ticker[id], id, ticker: app.store.ticker[id], name: app.store.name[id], raw: app.store.raw[id] };
}

export function getActiveStock(): StockRef | null {
  const key = state.activeKey;
  if (!key || !app.store || !state.selected.has(key)) return null;
  const id = app.store.keyIndex.get(key);
  return id === undefined ? null : stockRefById(id);
}

export function isCatalogTab(tab: ActiveTab): boolean {
  return tab === 'All' || tab === 'watchlist';
}

export function catalogQuery(): string {
  return state.queryByTab[state.activeTab] || '';
}

export function hiddenExchangesSig(): string {
  return Array.from(state.hiddenExchanges).sort().join(',');
}

export function hiddenSectorsSig(): string {
  return Array.from(state.hiddenSectors).sort().join(',');
}

export function hiddenColsSig(): string {
  return Array.from(state.hiddenCols).sort().join(',');
}

export function isStaleId(id: number): boolean {
  if (!app.store) return true;
  const ts = app.store.num.perfTs[id];
  return !(ts >= Date.now() - state.staleDays * DAY_MS); // NaN (unknown date) counts as stale
}

/** Exchange filter + blacklist only: the scope of the sector counts. */
function baseIds(): number[] {
  if (!app.store) return [];
  const out: number[] = [];
  for (let i = 0; i < app.store.n; i++) {
    if (state.hiddenExchanges.has(app.store.exchangeText[i])) continue;
    if (state.blacklist.has(app.store.ticker[i])) continue;
    out.push(i);
  }
  return out;
}

export function nonBlacklistedIds(): number[] {
  if (!app.store) return [];
  const out: number[] = [];
  for (let i = 0; i < app.store.n; i++) if (!state.blacklist.has(app.store.ticker[i])) out.push(i);
  return out;
}

export const BASE_FILTER_COLUMNS: CatalogColumn[] = [
  { key: 'ticker', label: 'Ticker', kind: 'text', fmt: 'text' },
  { key: 'name', label: 'Company', kind: 'text', fmt: 'text' },
  { key: 'exchange', label: 'Exchange', kind: 'text', fmt: 'text' },
  { key: 'sector', label: 'Sector', kind: 'text', fmt: 'text' },
  { key: 'industry', label: 'Industry', kind: 'text', fmt: 'text' },
  { key: 'price', label: 'Price', kind: 'num', fmt: 'price' },
  { key: 'marketCap', label: 'Market Cap', kind: 'num', fmt: 'money' },
  { key: 'presets', label: 'Presets', kind: 'text', fmt: 'text' },
  { key: 'archetype', label: 'Archetype', kind: 'text', fmt: 'text' },
  { key: 'status', label: 'Status', kind: 'text', fmt: 'text' },
  { key: 'why', label: 'Why', kind: 'text', fmt: 'text' },
  { key: 'flags', label: 'Flags', kind: 'text', fmt: 'text' },
];
export const SCORE_COLUMN_KEYS = ['statusScore', 'scoreCheap', 'scoreQuality', 'scoreSafety', 'scoreDividend', 'scoreEntry'];

/** Ticker (and the # and Use cells in front of it) can never be hidden; every other column is optional. */
export const MANDATORY_COLUMN = 'ticker';

/** One row of the Columns menu per column, first to last as in the table; Use and Ticker are listed but locked. */
export function menuColumns(): MenuColumn[] {
  return [{ key: 'use', label: `${L('Stock')} - ${L('Use')}`, locked: true, group: 'Stock' }]
    .concat(BASE_FILTER_COLUMNS.map(col => ({ key: col.key, label: `${L('Stock')} - ${baseColLabel(col)}`, locked: col.key === MANDATORY_COLUMN, group: 'Stock' })))
    .concat(COLS.map(col => ({ key: col.key, label: `${L(col.group)} - ${colLabel(col)}`, locked: false, group: col.group })));
}

/** Header of a base column in the current language (screener and scoring columns keep their own keys) */
function baseColLabel(col: CatalogColumn): string {
  if (col.key === 'presets') return t('screener.badges');
  if (SCORING_TEXT_KEYS.includes(col.key)) return t(`scoring.col.${col.key}`);
  return L(col.label);
}

/** Every catalog column in display order, shown or not: the filters work on all of them. */
export function allCatalogColumns(): CatalogColumn[] {
  return BASE_FILTER_COLUMNS.map(col => ({ ...col, label: baseColLabel(col) })).concat(COLS.map(col => ({ key: col.key, label: colLabel(col), kind: col.fmt === 'basis' ? 'basis' : col.fmt === 'date' ? 'date' : col.fmt === 'text' ? 'text' : 'num', fmt: col.fmt })));
}

/** The columns of the catalog table in display order: the fixed ones and the columns checked in the Columns menu. */
export function catalogFilterColumns(): CatalogColumn[] {
  return allCatalogColumns().filter(col => !state.hiddenCols.has(col.key));
}

/** Lower-case text of a catalog cell, exactly what the table shows. */
function catalogCellText(col: CatalogColumn, id: number): string {
  const s = app.store;
  if (!s) return '';
  if (col.key === 'presets') return passedPresets(id).map(p => pick(p.title)).join(' ').toLowerCase();
  if (SCORING_TEXT_KEYS.includes(col.key)) return scoringText(col.key, id).toLowerCase();
  if (s.text[col.key]) return (s.text[col.key][id] ? L(s.text[col.key][id]) : '').toLowerCase();
  if (col.kind === 'text') return col.key === 'ticker' ? s.fields.ticker[id] : col.key === 'name' ? s.fields.name[id] : col.key === 'exchange' ? s.fields.exchange[id] : col.key === 'sector' ? s.fields.sector[id] : s.fields.industry[id];
  if (col.kind === 'basis') { const cls = s.num.basisCls[id]; return BASIS_BADGES[Number.isFinite(cls) ? String(cls) : 'none'].label.toLowerCase(); }
  if (col.kind === 'date') return dateColumnText(col.key, s.raw[id]).toLowerCase();
  const value = s.num[col.key][id];
  return Number.isFinite(value) ? formatByFmt(col.fmt, value).toLowerCase() : '';
}

/** Type of a catalog column detected from the texts the table shows. */
export function detectedCatalogType(col: CatalogColumn): ColType {
  const s = app.store;
  if (!s) return 'string';
  if (!app.catalogTypeCache || app.catalogTypeCache.version !== s.version) app.catalogTypeCache = { version: s.version, types: new Map() };
  const cached = app.catalogTypeCache.types.get(col.key);
  if (cached) return cached;
  const samples: string[] = [];
  for (let i = 0; i < s.n && samples.length < TYPE_SAMPLE_SIZE; i++) {
    const text = catalogCellText(col, i);
    if (!isEmptyCell(text)) samples.push(text);
  }
  const type = detectColType(samples);
  app.catalogTypeCache.types.set(col.key, type);
  return type;
}

export function typeOverrideFor(scope: string, key: string): ColType | undefined {
  const map = state.typeOverrides[scope];
  return map ? map[key] : undefined;
}

export function filterExpressionFor(scope: string, key: string): string {
  const map = state.filters[scope];
  return map && typeof map[key] === 'string' ? map[key] : '';
}

export function catalogColumnType(col: CatalogColumn): ColType {
  return typeOverrideFor('catalog', col.key) || detectedCatalogType(col);
}

export function catalogFilterSig(): string {
  return [app.store ? app.store.version : 0, JSON.stringify(state.filters.catalog || {}), JSON.stringify(state.typeOverrides.catalog || {}), Math.floor(Date.now() / DAY_MS)].join('|');
}

/** Compiled filters of all catalog columns, also the hidden ones; an expression that does not parse is ignored (the input shows the error). */
function activeCatalogFilters(): ActiveFilter[] {
  const sig = catalogFilterSig();
  if (app.catalogFilterCache && app.catalogFilterCache.sig === sig) return app.catalogFilterCache.list;
  const list: ActiveFilter[] = [];
  allCatalogColumns().forEach(col => {
    const expression = filterExpressionFor('catalog', col.key);
    if (!expression.trim()) return;
    const type = catalogColumnType(col);
    const compiled = compileFilter(expression, type);
    if (!compiled || !compiled.ok) return;
    // Settings, "A stock without data in a filter": passes unless the expression itself says what a dash does
    const passEmpty = app.buyRules.noData === 'pass' && isCriterion(col.key) && expression.indexOf('?') < 0;
    list.push({ col, type, test: passEmpty ? (num, text) => Number.isNaN(num) || compiled.test(num, text) : compiled.test });
  });
  app.catalogFilterCache = { sig, list };
  return list;
}

/** Ids that pass the top panel (Watchlist, exchanges, sectors, blacklist, hide stale, search): the baseline of the sticky rank. */
function filterCatalogIds(): number[] {
  if (!app.store) return [];
  const s = app.store;
  const terms = parseSearchTerms(catalogQuery());
  const watchlist = state.activeTab === 'watchlist';
  const staleCut = Date.now() - state.staleDays * DAY_MS;
  const mask = screenMask();
  const members = app.membersSet;
  const out: number[] = [];
  for (let i = 0; i < s.n; i++) {
    if (!passesScreener(i, mask)) continue; // security type and screener chips
    if (watchlist && !state.selected.has(s.ticker[i])) continue;
    if (state.hiddenExchanges.has(s.exchangeText[i])) continue;
    if (state.blacklist.has(s.ticker[i])) continue;
    if (state.hiddenSectors.has(s.sectorText[i])) continue;
    if (members && !members.has(s.ticker[i])) continue;
    if (state.hideStale && !(s.num.perfTs[i] >= staleCut)) continue; // unknown date is stale too
    if (terms.length) {
      let ok = true;
      for (let t = 0; t < terms.length; t++) {
        const term = terms[t];
        const text = term.field ? s.fields[term.field][i] : s.search[i];
        if (!text.includes(term.value)) { ok = false; break; }
      }
      if (!ok) continue;
    }
    out.push(i);
  }
  return out;
}

function passesCatalogFilters(id: number, columnFilters: ActiveFilter[]): boolean {
  const s = app.store;
  if (!s) return false;
  for (let f = 0; f < columnFilters.length; f++) {
    const filter = columnFilters[f];
    const numeric = filter.type !== 'string' && filter.col.kind !== 'text' && filter.col.kind !== 'basis';
    if (!filter.test(numeric ? s.num[filter.col.key][id] : NaN, filter.type === 'string' ? catalogCellText(filter.col, id) : '')) return false;
  }
  return true;
}

/** Sort key -> Float64Array (numeric columns directly, text columns via cached ranks); NaN sorts last. */
function sortArrayFor(key: string): Float64Array | null {
  if (!app.store) return null;
  const s = app.store;
  if (SCORE_COLUMN_KEYS.includes(key)) screenerUniverse(); // the score columns are filled by the scoring of the current store
  if (s.num[key]) return s.num[key];
  if (key === 'presets') return presetCountArray(); // number of presets passed, moves with every screener edit (never in rankCache)
  if (SCORING_TEXT_KEYS.includes(key)) return scoringSortArray(key);
  if (!STRING_SORT_KEYS.includes(key) && !s.text[key]) return null;
  const cached = s.rankCache[key];
  if (cached) return cached;
  const texts = s.text[key] ? s.text[key] : key === 'ticker' ? s.ticker : key === 'name' ? s.name : key === 'exchange' ? s.exchangeText : key === 'sector' ? s.sectorText : s.industryText;
  const order = Array.from({ length: s.n }, (_, i) => i).sort((a, b) => collator.compare(texts[a], texts[b]) || a - b);
  const ranks = new Float64Array(s.n).fill(NaN);
  let rank = -1;
  let last: string | null = null;
  for (let k = 0; k < order.length; k++) {
    const id = order[k];
    const text = texts[id];
    if (!text) continue;
    if (last === null || collator.compare(last, text) !== 0) { rank += 1; last = text; }
    ranks[id] = rank;
  }
  s.rankCache[key] = ranks;
  return ranks;
}

/** Null / unavailable values ALWAYS sort last, in both directions. */
export function sortIds(ids: number[], key: string, dir: SortDirection): number[] {
  const array = key === 'rank' ? null : sortArrayFor(key);
  if (!array) return ids;
  const direction = dir === 'asc' ? 1 : -1;
  return ids.slice().sort((a, b) => {
    const x = array[a];
    const y = array[b];
    const xn = x !== x;
    const yn = y !== y;
    if (xn || yn) return xn && yn ? a - b : xn ? 1 : -1;
    if (x === y) return a - b;
    return (x < y ? -1 : 1) * direction;
  });
}

/**
 * Sorted baseline of the sticky rank (top panel applied, column filters not), memoized as ONE entry:
 * rank[id] = 1-based position of the stock in it (0 = not in the baseline).
 */
export function catalogBaseline(): { ids: number[]; rank: Int32Array } {
  const s = app.store;
  if (!s) return { ids: [], rank: new Int32Array(0) };
  const sig = [
    s.version, state.activeTab, hiddenExchangesSig(), hiddenSectorsSig(), app.blacklistVersion, catalogQuery(),
    state.hideStale ? state.staleDays : 'off', state.sortKey, state.sortDir,
    state.activeTab === 'watchlist' ? Array.from(state.selected).sort().join(',') : '',
    state.hideStale ? Math.floor(Date.now() / DAY_MS) : '',
    screener.sig(), scr.type,
    membersSig(),
  ].join('|');
  if (app.baselineCache && app.baselineCache.sig === sig) return app.baselineCache;
  const ids = sortIds(filterCatalogIds(), state.sortKey, state.sortDir);
  const rank = new Int32Array(s.n);
  for (let i = 0; i < ids.length; i++) rank[ids[i]] = i + 1;
  app.baselineCache = { sig, ids, rank };
  return app.baselineCache;
}

/** Filtered + sorted catalog ids: the column filters only drop ids from the sorted baseline (order kept, no re-sort). */
export function catalogIds(): number[] {
  if (!app.store) return [];
  const base = catalogBaseline();
  const sig = `${app.baselineCache ? app.baselineCache.sig : ''}|${catalogFilterSig()}`;
  if (app.viewCache && app.viewCache.sig === sig) return app.viewCache.ids;
  const columnFilters = activeCatalogFilters();
  const ids = columnFilters.length ? base.ids.filter(id => passesCatalogFilters(id, columnFilters)) : base.ids;
  app.viewCache = { sig, ids };
  return ids;
}

/** Number shown in the # column: the sticky rank (of the baseline catalogIds() just used), or the row number of the shown rows. */
export function catalogRowNumber(id: number, index: number): number {
  return state.stickyRank && app.baselineCache ? app.baselineCache.rank[id] : index + 1;
}

export function tabLabel(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  if (match) {
    const found = DETAIL_TABS.find(item => item.key === match[1]);
    return found ? L(found.label) : tab;
  }
  return tab === 'watchlist' ? L('Watchlist') : L('All Stocks');
}

export function isDetailTab(tab: ActiveTab): boolean {
  return /^detail:(overview|fundamentals|dividends|history)$/.test(tab);
}

export function detailTabKey(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  return match ? match[1] : 'overview';
}

// members filter of the table
export function membersSig(): string {
  return app.membersFilter && app.membersSet ? app.membersFilter.group + ':' + Array.from(app.membersSet).sort().join(',') : '';
}
