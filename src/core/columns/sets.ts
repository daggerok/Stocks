/// <reference lib="esnext" />
/**
 * Pure rules of the Columns menu: switches for whole groups, the ready sets and the user's own sets. The page keeps one list of
 * hidden columns; everything here reads it and returns a new one. Locked columns (Use, Ticker) are never hidden. No DOM
 */
export type MenuColumn = { key: string; label: string; locked: boolean; group: string };
export type GroupState = { group: string; shown: number; total: number; state: 'on' | 'mixed' | 'off' };
export type OwnSet = { id: string; name: string; shown: string[] };
export type OwnSetsFile = { schemaVersion: 1; sets: OwnSet[] };

export const SET_NAME_MAX = 40;
export const OWN_SETS_MAX = 50;

const free = (columns: MenuColumn[]): MenuColumn[] => columns.filter((c) => !c.locked);
const has = (list: string[], key: string): boolean => list.indexOf(key) >= 0;

/** Every group in the order of the table with how much of it is shown; a group of locked columns only has no switch */
export function groupStates(columns: MenuColumn[], hidden: string[]): GroupState[] {
  const order: string[] = [];
  free(columns).forEach((c) => { if (!has(order, c.group)) order.push(c.group); });
  return order.map((group) => {
    const own = free(columns).filter((c) => c.group === group);
    const shown = own.filter((c) => !has(hidden, c.key)).length;
    return { group, shown, total: own.length, state: shown === 0 ? 'off' : shown === own.length ? 'on' : 'mixed' };
  });
}

/** The hidden columns after a click on a group switch: a partly shown group is shown in full first; other groups stay as they are */
export function toggleGroup(columns: MenuColumn[], hidden: string[], group: string): string[] {
  const own = free(columns).filter((c) => c.group === group).map((c) => c.key);
  const allShown = own.every((key) => !has(hidden, key));
  const others = hidden.filter((key) => !has(own, key));
  return allShown ? others.concat(own) : others;
}

const COMMON = ['name', 'sector', 'price', 'marketCap'];
/** The ready sets; the name is an English text of the page (`ui.<name>` in the dictionaries). Ticker and Use are always there */
export const READY_SETS: Array<{ id: string; name: string; shown: string[] }> = [
  { id: 'valuation', name: 'Valuation', shown: [...COMMON, 'pe', 'forwardPe', 'peg', 'ps', 'pFcf', 'evEbitda', 'pb', 'fcfYield', 'shareholderYield', 'pePct5y', 'pFcfPct5y', 'peVsMedian10y'] },
  { id: 'growth', name: 'Growth', shown: [...COMMON, 'revenueGrowth', 'revenueGrowth3y', 'revenueGrowth5y', 'epsGrowth', 'epsGrowth3y', 'epsGrowth5y', 'fcfGrowth3y', 'fcfGrowth5y', 'epsGrowthNextYearEst', 'epsGrowth5yEst'] },
  { id: 'quality', name: 'Quality', shown: [...COMMON, 'roic', 'roe', 'roce', 'grossMargin', 'operatingMargin', 'netMargin', 'fcfMargin', 'fcfToNi', 'roicMin10y', 'sharesChange5y', 'debtToEquity', 'netDebtToEbitda', 'interestCoverage', 'piotroskiF'] },
  { id: 'dividends', name: 'Dividends', shown: [...COMMON, 'dividendYield', 'dividendRate', 'oneOffDividends12M', 'payoutRatio', 'fcfPayout', 'dividendGrowth', 'dividendGrowth3y', 'dividendGrowth5y', 'dividendStreak', 'dividendCut5y', 'yieldVsAvg5y', 'payFrequency', 'cDivCover', 'chowder5y'] },
  { id: 'swings', name: 'Swings', shown: [...COMMON, 'range52w', 'pctFrom52wHigh', 'pctFromAth', 'athPrice', 'low60d', 'high60d', 'sigmaFromMean60d', 'volatility1y', 'beta', 'perf1w', 'perf1m', 'perf1q'] },
  { id: 'scores', name: 'Scores', shown: [...COMMON, 'archetype', 'status', 'statusScore', 'scoreCheap', 'scoreQuality', 'scoreSafety', 'scoreDividend', 'scoreEntry', 'why', 'flags', 'flagCount', 'buyStops', 'redFlagCount'] },
];

/** What to hide so that exactly the columns of a set are shown */
export const hiddenForSet = (columns: MenuColumn[], shown: string[]): string[] => free(columns).filter((c) => !has(shown, c.key)).map((c) => c.key);

/** The columns shown now, without the locked ones: what "save the current one" keeps */
export const shownColumns = (columns: MenuColumn[], hidden: string[]): string[] => free(columns).filter((c) => !has(hidden, c.key)).map((c) => c.key);

/** True only while the shown columns are exactly the ones of the set (keys the table no longer has do not count) */
export function isSetActive(columns: MenuColumn[], hidden: string[], shown: string[]): boolean {
  return free(columns).every((c) => has(hidden, c.key) !== has(shown, c.key));
}

const isKeyList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** The own sets from the saved text; anything that is not a set is dropped, a broken file is no sets */
export function parseOwnSets(saved: unknown): OwnSet[] {
  const raw = saved && typeof saved === 'object' ? (saved as { sets?: unknown }).sets : null;
  if (!Array.isArray(raw)) return [];
  const out: OwnSet[] = [];
  raw.forEach((s: any) => {
    if (!s || typeof s.id !== 'string' || typeof s.name !== 'string' || !cleanName(s.name) || !isKeyList(s.shown)) return;
    if (!out.some((x) => x.id === s.id)) out.push({ id: s.id, name: cleanName(s.name), shown: s.shown.slice() });
  });
  return out.slice(0, OWN_SETS_MAX);
}
export const ownSetsFile = (sets: OwnSet[]): OwnSetsFile => ({ schemaVersion: 1, sets });

/** A name as it is kept: single spaces, no edges, at most SET_NAME_MAX characters */
export const cleanName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, SET_NAME_MAX).trim();

/** Saves the shown columns under a name; the same name (any case) is replaced in its place. An empty name changes nothing */
export function saveOwnSet(sets: OwnSet[], name: string, shown: string[], newId: string): OwnSet[] {
  const clean = cleanName(name);
  if (!clean) return sets;
  const same = sets.filter((s) => s.name.toLowerCase() === clean.toLowerCase())[0];
  if (same) return sets.map((s) => (s === same ? { ...s, name: clean, shown } : s));
  return sets.length >= OWN_SETS_MAX ? sets : sets.concat([{ id: newId, name: clean, shown }]);
}
export const removeOwnSet = (sets: OwnSet[], id: string): OwnSet[] => sets.filter((s) => s.id !== id);

/** The columns that were hidden until switched on before 2026-12-27; now every column is shown by default */
export const OLD_HIDDEN_DEFAULT = ['buyRank', 'redFlagCount', 'redFlags', 'valuationSum', 'entrySum', 'qualitySum', 'growthSum', 'dividendsSum', 'safetySum', 'moatSum'];
/** A view that still hides exactly the old default was never touched by the user: it shows everything now. Any other choice stays */
export const withoutOldDefault = (hidden: string[]): string[] =>
  (hidden.length === OLD_HIDDEN_DEFAULT.length && OLD_HIDDEN_DEFAULT.every((key) => has(hidden, key)) ? [] : hidden);
