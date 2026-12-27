/// <reference lib="esnext" />
/**
 * What the Sectors page shows, computed from sectors.json and the choices of the page. No DOM, no storage: main.tsx only draws the result
 * - every group is read through groupViewAt on a copy of the document that holds the rows of ONE method (the method of the anchor row),
 *   so a percentile, a lookback, a change or a relative P/E never mixes methods
 * - the anchor is today or a stored month; in the two dates mode the lookbacks are replaced by one other date
 * - bars share one scale; the indexes are rows of their own and the reference lines
 * - the members filter of the Stocks table: tickers of a group from the membership of the document, and the column preset
 */
import { groupViewAt } from './document';
import { isCovered, relativePe, splitChange } from './signal';
import { parsePeriod, shiftBack } from './dates';
import type { Drawdown, GroupDoc, SectorPoint, SectorsConfig, SectorsDoc, Split, View } from './types';

export const SECTORS_FILE = 'sectors.json';
export const SUPPORTED_SCHEMA = 1;
export type Measure = 'trailing' | 'forward';
export type SortKey = 'relative' | 'own' | 'change';
export type Choices = { lookbacks: string[]; anchor: string; compare: boolean; compareTo: string; measure: Measure; sort: SortKey; zoomSeries: string; zoomPeriod: string; base: string; help: boolean };
export const DEFAULT_CHOICES: Choices = { lookbacks: ['1Y'], anchor: '', compare: false, compareTo: '', measure: 'trailing', sort: 'relative', zoomSeries: 'pe', zoomPeriod: '10Y', base: 'sp500', help: true };
export const ZOOM_PERIODS = ['1Y', '5Y', '10Y', 'all'];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Stored choices made safe: unknown values fall back to the defaults, periods must parse, months must be YYYY-MM */
export function parseChoices(raw: unknown): Choices {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const month = (v: unknown): string => (typeof v === 'string' && MONTH_RE.test(v) ? v : '');
  return {
    lookbacks: Array.isArray(o.lookbacks) ? o.lookbacks.filter((p): p is string => typeof p === 'string' && !!parsePeriod(p)).filter((p, i, all) => all.indexOf(p) === i) : DEFAULT_CHOICES.lookbacks.slice(),
    anchor: month(o.anchor),
    compare: o.compare === true,
    compareTo: month(o.compareTo),
    measure: o.measure === 'forward' ? 'forward' : 'trailing',
    sort: o.sort === 'own' || o.sort === 'change' ? o.sort : 'relative',
    zoomSeries: typeof o.zoomSeries === 'string' && /^(pe|yield|rel:[a-z0-9-]+)$/.test(o.zoomSeries) ? o.zoomSeries : 'pe',
    zoomPeriod: typeof o.zoomPeriod === 'string' && ZOOM_PERIODS.indexOf(o.zoomPeriod) >= 0 ? o.zoomPeriod : '10Y',
    base: typeof o.base === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(o.base) ? o.base : DEFAULT_CHOICES.base,
    help: o.help !== false,
  };
}
/** Adds or removes a period; the result keeps the order of `all` (the config) and drops periods the config no longer has */
export function toggleLookback(selected: string[], period: string, all: string[]): string[] {
  const on = selected.indexOf(period) < 0;
  return all.filter((p) => (p === period ? on : selected.indexOf(p) >= 0));
}
export type DocCheck = { ok: true; doc: SectorsDoc } | { ok: false; reason: 'shape' | 'schema' | 'method'; value: string };
/** A document this page can read: known shape and schema, a whole method number of 1 or more (any such method is shown, rows are never mixed) */
export function checkDoc(raw: unknown): DocCheck {
  const d = raw as SectorsDoc;
  if (!d || typeof d !== 'object' || !d.config || !d.indexes || !d.sectors || !d.membership || !Array.isArray(d.config.lookbacks)) return { ok: false, reason: 'shape', value: '' };
  if (d.schemaVersion !== SUPPORTED_SCHEMA) return { ok: false, reason: 'schema', value: String(d.schemaVersion) };
  if (!(Number.isInteger(d.method) && d.method >= 1)) return { ok: false, reason: 'method', value: String(d.method) };
  return { ok: true, doc: d };
}
export const groupIds = (doc: SectorsDoc): { indexes: string[]; sectors: string[] } => ({
  indexes: doc.config.indexes.map((g) => g.id).filter((id) => !!doc.indexes[id]),
  sectors: doc.config.sectors.map((g) => g.id).filter((id) => !!doc.sectors[id]),
});
const groupOf = (doc: SectorsDoc, id: string): GroupDoc | undefined => doc.sectors[id] ?? doc.indexes[id];
/** Stored months of all groups, newest first */
export function anchorMonths(doc: SectorsDoc): string[] {
  const seen: Record<string, true> = {};
  const ids = groupIds(doc);
  ids.indexes.concat(ids.sectors).forEach((id) => (groupOf(doc, id) as GroupDoc).monthly.forEach((p) => { seen[p.date.slice(0, 7)] = true; }));
  return Object.keys(seen).sort().reverse();
}
/** The choices as the page uses them with this document: a month that is not stored becomes today, periods follow the config order */
export function effectiveChoices(choices: Choices, doc: SectorsDoc): Choices {
  const months = anchorMonths(doc);
  const anchor = months.indexOf(choices.anchor) >= 0 ? choices.anchor : '';
  let compareTo = months.indexOf(choices.compareTo) >= 0 ? choices.compareTo : '';
  if (choices.compare && compareTo === anchor) compareTo = defaultCompareTo(months, anchor ? anchor : doc.asOf.slice(0, 7));
  const base = doc.indexes[choices.base] ? choices.base : doc.config.indexes[0].id;
  return { ...choices, anchor, compareTo, base, lookbacks: doc.config.lookbacks.filter((p) => choices.lookbacks.indexOf(p) >= 0), zoomSeries: choices.zoomSeries.indexOf('rel:') === 0 && !doc.indexes[choices.zoomSeries.slice(4)] ? 'pe' : choices.zoomSeries };
}
/** the stored month one year before `month`, else the nearest older stored month, else the oldest */
export function defaultCompareTo(months: string[], month: string): string {
  const target = shiftBack(`${month}-01`, '1Y').slice(0, 7);
  const older = months.filter((m) => m <= target);
  return older.length ? older[0] : months.length ? months[months.length - 1] : '';
}
/** The point a group is anchored on: today (month empty) or the row of a month, of the document method when the month has several; null = not stored */
export function pickAnchor(group: GroupDoc, month: string, prefer: number): SectorPoint | null {
  if (!month) return group.now;
  const rows = group.monthly.filter((p) => p.date.slice(0, 7) === month);
  if (!rows.length) return null;
  const own = rows.filter((p) => p.method === prefer);
  return own.length ? own[0] : rows.slice().sort((a, b) => b.method - a.method)[0];
}
const cache = new WeakMap<SectorsDoc, Record<number, SectorsDoc>>();
/** The document with only the stored rows of one method (cached per document) */
export function methodDoc(doc: SectorsDoc, method: number): SectorsDoc {
  let byMethod = cache.get(doc);
  if (!byMethod) { byMethod = {}; cache.set(doc, byMethod); }
  if (byMethod[method]) return byMethod[method];
  const only = (groups: Record<string, GroupDoc>): Record<string, GroupDoc> => {
    const out: Record<string, GroupDoc> = {};
    Object.keys(groups).forEach((id) => { const g = groups[id]; out[id] = { ...g, monthly: g.monthly.filter((p) => p.method === method), weekly: g.weekly.filter((p) => p.method === method) }; });
    return out;
  };
  byMethod[method] = { ...doc, indexes: only(doc.indexes), sectors: only(doc.sectors) };
  return byMethod[method];
}
/** The P/E a bar shows: trailing or forward, null when it is missing or not positive */
export const peOf = (point: SectorPoint | null, measure: Measure): number | null => {
  if (!point) return null;
  const v = measure === 'forward' ? point.forwardPe : point.pe;
  return v != null && v > 0 ? v : null;
};
export type Mark = { key: string; label: string; date: string | null; exact: boolean; value: number | null; point: SectorPoint | null };
export type RowState = 'ok' | 'no-point' | 'low-coverage';
export type Row = {
  id: string; kind: 'index' | 'sector'; state: RowState; method: number | null; otherMethods: number;
  anchor: SectorPoint | null; view: View | null; value: number | null; marks: Mark[];
  compare: { point: SectorPoint | null; split: Split | null; mixed: boolean } | null;
};
/** One group at the chosen anchor: its view, the bar value and the marks (chosen lookbacks, or the other date of the two dates mode) */
export function rowOf(doc: SectorsDoc, id: string, kind: 'index' | 'sector', c: Choices): Row {
  const g = groupOf(doc, id) as GroupDoc;
  const anchor = pickAnchor(g, c.anchor, doc.method);
  if (!anchor) return { id, kind, state: 'no-point', method: null, otherMethods: 0, anchor: null, view: null, value: null, marks: [], compare: null };
  const md = methodDoc(doc, anchor.method);
  const view = groupViewAt(md, id, c.anchor ? anchor.date : undefined);
  const config = doc.config as SectorsConfig;
  let marks: Mark[];
  let compare: Row['compare'] = null;
  if (c.compare) {
    const other = pickAnchor(g, c.compareTo, doc.method);
    const mixed = !!other && other.method !== anchor.method;
    const usable = !!other && !mixed && isCovered(other, config);
    const [from, to] = other && other.date <= anchor.date ? [other, anchor] : [anchor, other as SectorPoint];
    compare = { point: other, mixed, split: usable ? splitChange(from, to) : null };
    marks = [{ key: 'compare', label: c.compareTo || (other ? other.date : ''), date: other ? other.date : null, exact: true, value: usable ? peOf(other, c.measure) : null, point: usable ? other : null }];
  } else {
    marks = c.lookbacks.map((p) => { const lb = view ? view.points[p] : null; return { key: p, label: `-${p}`, date: lb ? lb.point.date : null, exact: lb ? lb.exact : false, value: lb ? peOf(lb.point, c.measure) : null, point: lb ? lb.point : null }; });
  }
  const pool = g.monthly.concat(g.weekly);
  return { id, kind, state: isCovered(anchor, config) ? 'ok' : 'low-coverage', method: anchor.method, otherMethods: pool.filter((p) => p.method !== anchor.method && p.date < anchor.date).length, anchor, view, value: peOf(anchor, c.measure), marks, compare };
}
const num = (v: number | null | undefined): number | null => (v == null || !isFinite(v) ? null : v);
export function sortValue(row: Row, sort: SortKey, doc: SectorsDoc, base: string = doc.config.indexes[0].id): number | null {
  if (!row.view) return null;
  if (sort === 'own') return num(row.view.percentile.value);
  if (sort === 'change') { const s = row.compare ? row.compare.split : row.view.changes[doc.config.changePeriods[0]]; return s ? num(s.peChangePct) : null; }
  const rel = row.view.relative[base];
  return rel ? num(rel.percentile.value) : null;
}
/** Ascending by the sort value, rows without one last, ties in the given (config) order */
export function sortRows(rows: Row[], sort: SortKey, doc: SectorsDoc, base: string = doc.config.indexes[0].id): Row[] {
  return rows.map((row, i) => ({ row, i, v: sortValue(row, sort, doc, base) })).sort((a, b) => (a.v == null ? (b.v == null ? a.i - b.i : 1) : b.v == null ? -1 : a.v - b.v || a.i - b.i)).map((x) => x.row);
}
/** Right end of the bar scale: the largest value plus 2%, rounded up to a step of 1, 5, 10, 50 or 100; 1 when nothing is positive */
export function niceMax(values: Array<number | null>): number {
  let max = 0;
  values.forEach((v) => { if (v != null && v > max) max = v; });
  if (!(max > 0)) return 1;
  const step = max <= 10 ? 1 : max <= 50 ? 5 : max <= 100 ? 10 : max <= 500 ? 50 : 100;
  return Math.ceil((max * 1.02) / step) * step;
}
/** Width of a bar in percent of the scale, two decimals, 0-100 */
export const barPct = (value: number | null, max: number): number | null => (value == null || !(max > 0) ? null : Math.round(Math.min(100, Math.max(0, (value / max) * 100)) * 100) / 100);
export type PageModel = { choices: Choices; anchorDate: string; indexes: Row[]; sectors: Row[]; max: number; refs: Array<{ id: string; value: number | null }>; methods: number[]; todayMembers: number; annual: number };
export function pageModel(doc: SectorsDoc, choices: Choices): PageModel {
  const c = effectiveChoices(choices, doc);
  const ids = groupIds(doc);
  const indexes = ids.indexes.map((id) => rowOf(doc, id, 'index', c));
  const sectors = sortRows(ids.sectors.map((id) => rowOf(doc, id, 'sector', c)), c.sort, doc, c.base);
  const all = indexes.concat(sectors);
  const values: Array<number | null> = [];
  all.forEach((r) => { values.push(r.value); r.marks.forEach((m) => values.push(m.value)); });
  const shown: SectorPoint[] = [];
  all.forEach((r) => { if (r.anchor) shown.push(r.anchor); r.marks.forEach((m) => { if (m.point) shown.push(m.point); }); });
  const methods = all.map((r) => r.method).filter((m, i, list): m is number => m != null && list.indexOf(m) === i).sort((a, b) => a - b);
  const first = all.filter((r) => r.anchor)[0];
  return { choices: c, anchorDate: first && first.anchor ? first.anchor.date : doc.asOf, indexes, sectors, max: niceMax(values), refs: indexes.map((r) => ({ id: r.id, value: r.value })), methods, todayMembers: shown.filter((p) => p.membership === 'today').length, annual: shown.filter((p) => p.basis === 'annual').length };
}
/** Companies without four SEC quarters in today's point of a group: how many, and how each kind is treated */
export type QuarterGap = { lacking: number; members: number; annual: number; yahoo: number; leftOut: number };
/**
 * Read from the now block, so only for today (a stored month keeps no such count: null). `leftOut` have no usable fiscal year either;
 * `yahoo` is above 0 only in a document of method 3 or older, which the next data run or publish rewrites
 */
export function quarterGapOf(doc: SectorsDoc, id: string, anchor: string): QuarterGap | null {
  const now = groupOf(doc, id)?.now;
  if (anchor !== '' || !now || !now.sources) return null;
  const annual = now.sources.annual ?? 0;
  const yahoo = now.sources.yahoo ?? 0;
  const leftOut = Math.max(0, now.members - now.n);
  return { lacking: annual + yahoo + leftOut, members: now.members, annual, yahoo, leftOut };
}
/** The drawdown of an index at the anchor: today ('') from its now block, a stored month (YYYY-MM) from the month-end record; null = none */
export const drawdownAt = (doc: SectorsDoc, id: string, anchor: string): Drawdown | null => {
  const g = doc.indexes[id] ?? doc.sectors[id];
  if (!g) return null;
  return anchor === '' ? g.now.drawdown ?? null : g.drawdownByMonth?.[anchor] ?? null;
};
export type DeepestFall = { pct: number; date: string };
/**
 * The deepest fall after the all-time high the drawdown at the anchor is measured from: the lowest of the stored month ends after that
 * same high (never after the anchor) and the anchor itself, so it is never shallower than drawdownAt. A fall between two month ends
 * that recovered is not seen
 */
export function deepestFallAt(doc: SectorsDoc, id: string, anchor: string): DeepestFall | null {
  const d = drawdownAt(doc, id, anchor);
  if (!d) return null;
  const byMonth = groupOf(doc, id)?.drawdownByMonth ?? {};
  let out: DeepestFall = { pct: d.pct, date: d.lastDate };
  for (const month of Object.keys(byMonth).sort()) {
    const m = byMonth[month];
    if (m.highDate === d.highDate && m.lastDate <= d.lastDate && m.pct < out.pct) out = { pct: m.pct, date: m.lastDate };
  }
  return out;
}
export type Rung = { pct: number; reached: boolean; deepest: boolean; passed: boolean };
/**
 * Rungs of the buy ladder: reached = the index is that far below its high or further, deepest = the last one reached, passed = not
 * reached now, but the deepest fall after the high was there. The ladder goes one rung below the deepest fall
 */
export function ladderOf(d: Drawdown | undefined | null, fall: DeepestFall | null = null): Rung[] {
  if (!d) return [];
  const rungs = d.rungs.slice();
  while (fall && rungs.length && rungs[rungs.length - 1] >= fall.pct) rungs.push(rungs[0] * (rungs.length + 1));
  return rungs.map((pct) => {
    const reached = d.reached != null && pct >= d.reached;
    return { pct, reached, deepest: pct === d.reached, passed: !reached && !!fall && pct >= fall.pct };
  });
}
/** Tick values of the axis under the bars: 0, step, 2 step ... up to max; the step is the smallest of 5, 10, 20, 25, 50, 100 that gives at most 8 ticks */
export function axisTicks(max: number): number[] {
  const step = [5, 10, 20, 25, 50, 100].find((s) => Math.floor(max / s) + 1 <= 8) ?? 100;
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(v);
  return out;
}
/** The next unreached step of the buy ladder: pct is the fall from the high (negative), price the index level there; null when all steps (3 by default) are reached */
export function nextRung(d: { pct: number; high: number }, stepPct: number, steps = 3): { pct: number; price: number } | null {
  const k = Math.floor(-d.pct / stepPct + 1e-9) + 1;
  if (k > steps) return null;
  const pct = -k * stepPct;
  return { pct, price: Math.round(d.high * (1 + pct / 100) * 100) / 100 };
}
export const DEFAULT_LOOKBACK_COLORS: Record<string, string> = { '1Q': '#8b5cf6', '1Y': '#94a3b8', '2Y': '#06b6d4', '3Y': '#ec4899', '5Y': '#eab308', '10Y': '#6366f1' };
export const LOOKBACK_PALETTE = ['#8b5cf6', '#94a3b8', '#06b6d4', '#ec4899', '#eab308', '#6366f1', '#f97316', '#0ea5e9', '#e2e8f0', '#475569'];
/** The color of the other date in the two dates mode */
export const COMPARE_COLOR = '#94a3b8';
/** Stored lookback colors made safe: keys are periods, values #rrggbb */
export function parseColors(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.entries(raw as Record<string, unknown>).forEach(([k, v]) => { if (parsePeriod(k) && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) out[k] = v; });
  return out;
}
/** The color of a period: the stored one, else its default, else the palette by position */
export const colorOf = (colors: Record<string, string>, period: string, position: number): string => colors[period] ?? DEFAULT_LOOKBACK_COLORS[period] ?? LOOKBACK_PALETTE[position % LOOKBACK_PALETTE.length];
export type HistoryPoint = { date: string; value: number; basis: 'quarter' | 'annual' };
/** Points of the zoomed chart up to the anchor: P/E (trailing or forward), earnings yield in percent, or P/E relative to an index; rows of the anchor method with enough coverage only */
export function historySeries(doc: SectorsDoc, id: string, c: Choices): { points: HistoryPoint[]; from: string; to: string; hidden: number } {
  const g = groupOf(doc, id);
  const anchor = g ? pickAnchor(g, c.anchor, doc.method) : null;
  if (!g || !anchor) return { points: [], from: '', to: '', hidden: 0 };
  const config = doc.config as SectorsConfig;
  const from = c.zoomPeriod === 'all' ? '' : shiftBack(anchor.date, c.zoomPeriod);
  const byDate: Record<string, SectorPoint> = {};
  (c.zoomPeriod === '1Y' ? g.weekly : []).concat(g.monthly).forEach((p) => { if (p.date < anchor.date && p.date >= from) byDate[p.date] = p; });
  byDate[anchor.date] = anchor;
  const pool = Object.keys(byDate).sort().map((d) => byDate[d]);
  const same = pool.filter((p) => p.method === anchor.method && isCovered(p, config));
  const index = c.zoomSeries.indexOf('rel:') === 0 ? doc.indexes[c.zoomSeries.slice(4)] : null;
  const indexOn: Record<string, SectorPoint> = {};
  if (index) { index.weekly.concat(index.monthly).forEach((p) => { if (p.method === anchor.method && isCovered(p, config)) indexOn[p.date] = p; }); const a = pickAnchor(index, c.anchor, doc.method); if (a && a.method === anchor.method && isCovered(a, config)) indexOn[a.date] = a; }
  const points: HistoryPoint[] = [];
  same.forEach((p) => {
    const v = c.zoomSeries === 'yield' ? (p.earningsYield == null ? null : Math.round(p.earningsYield * 10000) / 100) : index ? (indexOn[p.date] ? relativePe(p, indexOn[p.date]) : null) : peOf(p, c.measure);
    if (v != null) points.push({ date: p.date, value: v, basis: p.basis });
  });
  return { points, from: points.length ? points[0].date : '', to: points.length ? points[points.length - 1].date : '', hidden: pool.length - same.length };
}
/** Tickers of a group for the members filter of the table; null when the document or the group has none */
export const membersTickers = (doc: SectorsDoc | null, id: string): string[] | null => (doc && doc.membership.groups[id] && doc.membership.groups[id].length ? doc.membership.groups[id].slice() : null);
/** Columns the table keeps when it is opened from the page (plan: forward P/E, trailing P/E, pePct5y, ROIC, revenue growth 3y, FCF yield, EPS revision 30d, % from ATH, score) plus Company, Price and Market Cap */
export const SECTOR_PRESET_COLUMNS = ['name', 'price', 'marketCap', 'forwardPe', 'pe', 'pePct5y', 'roic', 'revenueGrowth3y', 'fcfYield', 'epsRevision30d', 'pctFromAth', 'statusScore'];
export const presetHidden = (allKeys: string[], lockedKeys: string[], keep: string[] = SECTOR_PRESET_COLUMNS): string[] => allKeys.filter((k) => lockedKeys.indexOf(k) < 0 && keep.indexOf(k) < 0);
/** Hidden columns after the members filter is removed: the ones from before it when the preset is untouched, else the current ones */
export function columnsAfterClose(current: string[], preset: string[], before: string[]): string[] {
  const same = current.length === preset.length && current.every((k) => preset.indexOf(k) >= 0);
  return same ? before.slice() : current.slice();
}
export type MembersFilter = { group: string; colsBefore: string[] };
export function parseMembersFilter(raw: unknown): MembersFilter | null {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!o || typeof o.group !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(o.group)) return null;
  return { group: o.group, colsBefore: Array.isArray(o.colsBefore) ? o.colsBefore.filter((k): k is string => typeof k === 'string') : [] };
}
