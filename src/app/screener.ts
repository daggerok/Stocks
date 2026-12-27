/// <reference types="bun" />
/**
 * @file The screener panel over the stock rows, its universe, the scoring columns and the buy criteria labels
 */
import { getLocale, pick, t } from '../core/i18n';
import { createUniverse, normalizeTicker, Universe, peersKey, presetReadsAny } from '../core/screener';
import { createScreenerUi } from '../core/screener-ui';
import {
  archetypeText, computeScoring, flagTexts, RowScoring, SCORE_IDS, SCORE_METRICS, ScoringConfig, statusText, totalScoreText, whyText, withScoreMetrics, AppliedScores,
  applyScoresSnapshot, parseScoresSnapshot, presetHash, SCORES_FILE, ScoresSnapshot, snapshotPresetResult, stocksScoresKey,
} from '../core/scoring';
import { scoreStockRow, STOCK_DEFS } from '../core/scoring/buy-criteria';
import { presetWithRules } from '../core/scoring/buy-settings';
import { DASH, SCREENER_STORAGE_PREFIX, LOCAL_BASE, REMOTE_BASE, INDEX_TIMEOUT_MS } from './constants';
import { app, state, tickerPage } from './state';
import { late } from './late';
import { lsSet, lsGetJson, escapeHtml, formatInteger, L, scoreTipText, copyText, downloadText } from './helpers';
import { API_MODE, fetchJson, buildStore, onStoreChanged } from './feed';

/** Text columns of the scoring (src/core/scoring): their texts follow the language switch */
export const SCORING_TEXT_KEYS = ['archetype', 'status', 'why', 'flags'];

// =========================================================================
// 14. Screener, language switch and guide (plan stages 2 and 4; engine, presets and texts live in src/core)
// Stocks screens stocks only: ETFs are screened in the ETFs hub over its own brand feeds (owner 2026-11-16, hub plan H4)
// =========================================================================

export const GUIDE_SECTIONS = ['search', 'columns', 'tips', 'presets', 'scopes', 'missing', 'swings', 'buy', 'scores', 'archetypes', 'sectors', 'sectorpe', 'flags', 'thresholds', 'own', 'company', 'peers', 'similar', 'dcf', 'tenk', 'method', 'owndata', 'theme'];
let scoresSnapshot: ScoresSnapshot | null = null; // api/stocks/scores.json (perf plan stage 2), null when missing or unreadable
let scoresKeyCache: { config: ScoringConfig | null; peers: string; feed: string; key: string } | null = null;
let scoringRows: any[] = []; // the engine rows the result was computed on (the Why and Flags texts read their metrics)
let scoringTextCache: { sig: string; texts: Record<string, string[]>; tips: Record<string, string[]>; sorts: Record<string, Float64Array> } | null = null;

/**
 * The screener panel (src/core/screener-ui) over the stock rows: no type switch (an old stored ETFs or All choice falls back to
 * stocks), only the base presets that can match a stock, the stocks-screener-* keys, scores.json as the scores provider
 */
export const screener = createScreenerUi({
  storagePrefix: SCREENER_STORAGE_PREFIX,
  panelId: 'screener-panel',
  types: ['stock'],
  presetFilter: p => p.appliesTo.indexOf('stock') >= 0,
  presetsUrl: './presets/',
  ownPresetsUrl: './user-data/presets/',
  peersUrl: './user-data/peers.json',
  t, pick, getLocale, escapeHtml, copyText, downloadText,
  storageGetJson: lsGetJson,
  storageSet: lsSet,
  fetchJson: url => fetchJson(url),
  universe: () => screenerUniverse(),
  rowsVersion: () => (app.store ? app.store.version : 0),
  rowCount: () => (app.store ? app.store.n : 0),
  presetRules: p => presetWithRules(p, app.buyRules),
  snapshotResult: (universe, p) => {
    if (Object.keys(app.ruleValues).some(id => id.indexOf('s.') !== 0)) return null; // its bits were computed with the default buy rules
    const s = app.store;
    const used = app.scoresApplied && s && app.scoresApplied.version === s.version ? app.scoresApplied.applied : null;
    const pass = used ? used.pass[p.id] : undefined;
    if (app.compounderRows && presetReadsAny(p, app.compounderRows.fields)) return null; // scores.json bits were computed without compounders-scores
    return pass && used && used.hashes[p.id] === presetHash(p) ? snapshotPresetResult(universe, p, pass) : null;
  },
  knownTickers: () => knownStockTickers(),
  rerender: () => late.render(),
  typeChosen: () => { /* one type, no switch */ },
  statusParts: () => screenerStatusParts(),
  peersChanging: () => { app.screenUniverse = null; app.similarCache = null; },
  peersChanged: () => { if (tickerPage.ticker) late.renderTickerPage(); },
  onHide: () => late.syncScreenerToggle(),
});
export const scr = screener.scr;
export const renderScreener = screener.render;
export const {
  screenMask, passedPresets, presetCountArray, presetBadgesHtml, effectivePreset, takenIds, persistOwn, applyPeers, optionHtml,
} = screener;

/** Stock tickers of the loaded feed (an unknown peer ticker is kept with a warning) */
function knownStockTickers(): string[] {
  const s = app.store;
  if (!s) return [];
  return s.ticker.slice();
}

export function rebuildStore(): void {
  app.store = buildStore(app.stockCompanies);
  app.viewCache = null;
  app.baselineCache = null;
  renderScreener(); // chip counts and the funnel read the new rows (before the table, whose Presets column needs the results)
  onStoreChanged();
}

/** The engine's universe over the store rows (same order, so a result index is a store id); rebuilt when the store changes */
export function screenerUniverse(): Universe | null {
  const s = app.store;
  if (!s) return null;
  if (app.screenUniverse && app.screenUniverse.version === s.version) return app.screenUniverse.universe;
  // Mine: the feed's isMine flags and mineTickers once the updater publishes them; before that the stock feed IS the owner's list
  const rows = s.engine; // built with the store, with the buy criteria
  let universe: Universe | null = null;
  app.scoringResult = null;
  app.scoresApplied = null;
  scoringRows = rows;
  const config = app.scoringConfig;
  if (config) {
    try {
      // scores, archetype, status and flags of every row (from scores.json when its key matches, else computed here), then a
      // universe whose rows carry them as metrics (presets can filter on them)
      const applied = scoresFromSnapshot(rows, config);
      const result = applied ? applied.result : computeScoring(createUniverse(rows, { peers: scr.peers }), config);
      if (applied) app.scoresApplied = { version: s.version, applied };
      universe = createUniverse(withScoreMetrics(rows, result), { peers: scr.peers });
      app.scoringResult = result;
      SCORE_IDS.forEach(id => { const column = s.num[SCORE_METRICS[id]]; result.rows.forEach((r, i) => { const v = r.scores[id]; column[i] = v === null ? NaN : v; }); });
      result.rows.forEach((r, i) => { s.num.statusScore[i] = r.statusScore === null ? NaN : r.statusScore; });
    } catch (error) {
      console.warn('Scoring failed:', error instanceof Error ? error.message : error);
    }
  }
  if (!universe) universe = createUniverse(rows, { peers: scr.peers });
  scoringTextCache = null;
  app.screenUniverse = { version: s.version, universe };
  return app.screenUniverse.universe;
}

/** The key of the stock part of scores.json for what the page loaded: config, effective peer groups, index generatedAt and size */
function stocksKeyNow(config: ScoringConfig): string {
  const peers = peersKey(scr.peers);
  const feed = `${app.generatedAt}|${app.stockCompanies.length}`;
  const c = scoresKeyCache;
  if (c && c.config === config && c.peers === peers && c.feed === feed) return c.key;
  const key = stocksScoresKey(config, scr.peers, { generatedAt: app.generatedAt, companies: app.stockCompanies.length });
  scoresKeyCache = { config, peers, feed, key };
  return key;
}

/** The scoring of the store rows from scores.json, or null when the file is missing or its key differs (then the page computes it) */
function scoresFromSnapshot(rows: any[], config: ScoringConfig): AppliedScores | null {
  const snapshot = scoresSnapshot;
  if (!snapshot) return null;
  const stocksKey = stocksKeyNow(config);
  return applyScoresSnapshot(snapshot, rows, config, stocksKey);
}

/** The screener chips keep this store id */
/** The status line of the panel next to SCREENER: how many stocks pass the chosen chips (before the exchange, sector, search and column filters), as in the ETFs hub */
function screenerStatusParts(): string[] {
  if (!app.store || !Object.keys(scr.chips).length) return [];
  const mask = screenMask();
  if (!mask) return [];
  let passed = 0;
  for (let i = 0; i < app.store.n; i++) passed += mask[i] === 1 ? 1 : 0;
  return [L('{passed} of {total} stocks pass', { passed: passed.toLocaleString('en-US'), total: app.store.n.toLocaleString('en-US') })];
}

export function passesScreener(id: number, mask: Uint8Array | null): boolean {
  return !!app.store && (!mask || mask[id] === 1);
}

/** A sheet header (fundamentals, dividends, history) in the current language; "Revenue (EUR)" keeps the currency */
export function gridLabel(label: string): string {
  const match = /^(.*) \(([A-Z]{3})\)$/.exec(label);
  return match ? `${L(match[1])} (${match[2]})` : L(label);
}

export const gridTipKey = (label: string): string => label.replace(/ \([A-Z]{3}\)$/, '');

// ---- scoring columns: five scores, archetype, status, Why and flags (plan stage 5; logic and texts in src/core/scoring) ----

export function scoringRowOf(id: number): RowScoring | null {
  screenerUniverse(); // computes the scoring of the current store
  return app.scoringResult && app.scoringResult.rows[id] ? app.scoringResult.rows[id] : null;
}

/** Texts, tooltips and sort keys of the scoring text columns for every row, cached per store and language */
export function scoringTexts(): { texts: Record<string, string[]>; tips: Record<string, string[]>; sorts: Record<string, Float64Array> } {
  screenerUniverse();
  const s = app.store;
  const config = app.scoringConfig;
  const result = app.scoringResult;
  const locale = getLocale();
  const sig = `${s ? s.version : 0}|${locale}|${result ? 1 : 0}`;
  if (scoringTextCache && scoringTextCache.sig === sig) return scoringTextCache;
  const n = s ? s.n : 0;
  const texts: Record<string, string[]> = { archetype: [], status: [], why: [], flags: [] };
  const tips: Record<string, string[]> = { why: [], flags: [], statusScore: [] };
  const sorts: Record<string, Float64Array> = {};
  SCORING_TEXT_KEYS.forEach(key => { sorts[key] = new Float64Array(n).fill(NaN); });
  const archetypes = config ? Object.keys(config.archetypes) : [];
  for (let i = 0; i < n; i++) {
    const r = result ? result.rows[i] : null;
    const row = scoringRows[i];
    if (!config || !r || !row) { SCORING_TEXT_KEYS.forEach(key => { texts[key][i] = ''; }); tips.why[i] = ''; tips.flags[i] = ''; tips.statusScore[i] = ''; continue; }
    texts.archetype[i] = archetypeText(config, r.archetype, locale);
    texts.status[i] = statusText(r.status, locale);
    texts.why[i] = whyText(config, r, row, locale);
    const flags = flagTexts(config, r, row, locale);
    texts.flags[i] = flags.map(f => f.title).join(', ');
    tips.why[i] = texts.why[i].split('; ').join('\n');
    tips.flags[i] = flags.map(f => f.detail).join('\n');
    tips.statusScore[i] = totalScoreText(config, r, row, locale); // the sum behind the Total score cell
    sorts.archetype[i] = archetypes.indexOf(r.archetype);
    sorts.status[i] = r.status === 'buy' ? 0 : r.status === 'watch' ? 1 : r.status === 'rejected' ? 2 : NaN;
    sorts.why[i] = r.statusScore === null ? NaN : r.statusScore;
    sorts.flags[i] = row.type === 'stock' ? r.flags.length : NaN;
  }
  scoringTextCache = { sig, texts, tips, sorts };
  return scoringTextCache;
}

export function scoringText(key: string, id: number): string {
  const list = scoringTexts().texts[key];
  return list && list[id] ? list[id] : '';
}

export function scoringSortArray(key: string): Float64Array {
  return scoringTexts().sorts[key];
}

/** A score 0-100 colored by the thresholds of the config: green from colors.good, red below colors.bad */
export function scoreBadgeHtml(key: string, id: number): string {
  const value = app.store && app.store.num[key] ? app.store.num[key][id] : NaN;
  if (!Number.isFinite(value)) return DASH;
  const tip = scoreTipText(key, value, key === 'statusScore' ? scoringTexts().tips.statusScore[id] || '' : '');
  const colors = app.scoringConfig ? app.scoringConfig.colors : { good: 70, bad: 40 };
  const cls = value >= colors.good ? 'is-good' : value < colors.bad ? 'is-bad' : 'is-mid';
  return `<span class="scr-score ${cls}" title="${escapeHtml(tip)}">${formatInteger(value)}</span>`;
}

export function scoringCellsHtml(id: number): string {
  const r = scoringRowOf(id);
  const cache = scoringTexts();
  const cell = (key: string, inner: string, cls: string, tip: string) => (state.hiddenCols.has(key) ? '' : `<td class="py-2.5 px-4 ${cls}"${tip ? ` title="${escapeHtml(tip)}"` : ''}>${inner || DASH}</td>`);
  const status = r && r.status ? `<span class="scr-status is-${r.status}">${escapeHtml(cache.texts.status[id])}</span>` : '';
  return cell('archetype', escapeHtml(cache.texts.archetype[id] || ''), 'text-slate-600 dark:text-slate-300', '')
    + cell('status', status, 'whitespace-nowrap', '')
    + cell('why', escapeHtml(cache.texts.why[id] || ''), 'scr-why text-slate-600 dark:text-slate-300', cache.tips.why[id] || '')
    + cell('flags', escapeHtml(cache.texts.flags[id] || ''), 'scr-flags text-rose-600 dark:text-rose-400', cache.tips.flags[id] || '');
}

// ---- loading: base presets, own presets and peers are static files next to the page ----

/** scores.json next to index.json (perf plan stage 2); missing, unreadable or stale it is simply not used */
export async function loadScoresSnapshot(): Promise<void> {
  const read = async (base: string) => parseScoresSnapshot(await fetchJson(`${base}${SCORES_FILE}`, INDEX_TIMEOUT_MS));
  try {
    scoresSnapshot = await read(API_MODE === 'remote' ? REMOTE_BASE : LOCAL_BASE);
  } catch {
    if (API_MODE !== 'auto') return;
    try { scoresSnapshot = await read(REMOTE_BASE); } catch { /* the page computes the scores */ }
  }
}

/** The words of an integer or a group average, as the ticker page and the registry say them */
export const BUY_WORDS: Record<string, string> = { great: 'Great', good: 'Good', 'so-so': 'So-so', weak: 'Weak', bad: 'Bad' };
export const BUY_DEF_NAME: Record<string, { en: string; ru: string }> = Object.fromEntries(STOCK_DEFS.map(d => [d.id, d.name]));
export const BUY_DEF_ICON: Record<string, string> = Object.fromEntries(STOCK_DEFS.map(d => [d.id, d.icon ?? '']));
/** "icon name" of a criterion in the chosen language */
export const buyLabel = (id: string): string => `${BUY_DEF_ICON[id]} ${pick(BUY_DEF_NAME[id])}`;
/** The scoring of one raw feed row (a ticker page, a red flags cell) */
export function buyResultOf(raw: any) {
  const metrics = raw.metrics && typeof raw.metrics === 'object' ? raw.metrics : {};
  return scoreStockRow(normalizeTicker(raw.ticker), typeof raw.sector === 'string' ? raw.sector : null, typeof raw.industry === 'string' ? raw.industry : null, metrics, app.buyRules);
}

export const buyClass = (v: number): string => (v > 0 ? 'tp-good' : v < 0 ? 'tp-bad' : '');
export const buyInt = (v: number): string => (v > 0 ? `+${v}` : String(v));
