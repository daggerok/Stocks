/// <reference lib="esnext" />
/**
 * Precomputed buy criteria (plan buy-scorecards-f7ee2b56, section 6.2): the updater writes api/stocks/criteria.json next to
 * scores.json. A file of its own, because parseScoresSnapshot rejects a scores.json whose fields differ, and so that other apps
 * (accounts) read the integers, stops and presets without the 27 MB index.json. No DOM, no fs: the updater and the tests call the
 * same functions. The why texts are not stored: a reader builds them from `defs`, the raw value and the integer
 *
 * - one row per stock in the order of `fields` (a reader finds a column by its name in `fields`, never by a fixed index): header values (incl. shareholderYield, TTM percent, no criterion reads it), the raw values the criteria read, the derived values, the integer of
 *   every criterion (null = no data or not applicable), every group sum and judged count, tags, active stops, rank
 * - generatedAt is the feed clock the caller passes, so a rerun on the same feed writes the same text
 * - the text must stay within CRITERIA_MAX_BYTES, else criteriaText throws (the build fails instead of publishing a huge file)
 */
import { REGISTRY } from '../metrics';
import type { Preset, ScreenerRow } from '../screener/types';
import {
  BUY_DERIVED_IDS, BUY_PRESET_IDS, BUY_TAG_IDS, buyRankOf, redFlagsOf, scoreStockRow, STOCK_DEFS, STOCK_GROUPS, STOCK_RANGES, STOP_ICONS, STOP_TITLES, type Text2,
} from './buy-criteria';

export const CRITERIA_SCHEMA_VERSION = 1;
/** Bump when a level, a stop or a tag changes meaning or an id: readers may show a notice. 2 (2026-12-11): ids, tags and names carry their time window (cNoCut10Y, stopDividendCut10Y, ...). 3 (2026-12-27): the dividend cut is judged over 5 years (cNoCut5Y, stopDividendCut5Y), balancedCompounder5Y with a yield of 1.8 to 3% */
export const CRITERIA_VERSION = 3;
/** Next to index.json and scores.json: api/stocks/criteria.json */
export const CRITERIA_FILE = 'criteria.json';
/**
 * Size budget of the stock file. The plan said 3 MB on an unmeasured estimate of 2.1 MB; measured 2026-12-11 on 5982 stocks the plan's shape
 * (51 criteria, 42 raw values, 5 derived) is 3.4 MB raw (about 0.35 MB compressed on Pages), so the budget was 4 MB. 2026-12-20: the file was 4.19 MB, 4 KB under it, and the header column shareholderYield (accounts reads it like dividendYield) adds about 40 KB, so the budget is 5 MB (about 0.4 MB compressed on Pages). Above it criteriaText throws
 */
export const CRITERIA_MAX_BYTES = 5 * 1024 * 1024;

const HEADER_FIELDS = ['ticker', 'name', 'sector', 'businessType', 'price', 'marketCap', 'dividendYield', 'shareholderYield', 'range52w', 'pctFromAth', 'pFcfPct5y'];
const STOCK_STOP_IDS = Object.keys(STOP_TITLES).filter((id) => id !== 'stopK1' && id !== 'stopNavErosion');
/** The raw feed values the criteria read, once each, in definition order (an id the registry does not know, such as creditRating, is not a feed value; a derived id is written in its derived place only) */
const RAW_FIELDS = Array.from(new Set(STOCK_DEFS.flatMap((d) => d.reads))).filter((id) => !!REGISTRY.byId[id] && REGISTRY.byId[id].source !== 'planned' && HEADER_FIELDS.indexOf(id) < 0 && BUY_DERIVED_IDS.indexOf(id) < 0);
/** Columns of criteriaVersion 2 kept until accounts reads cNoCut5Y: the 10 year flag and its integer, as they were; no sum, rank, flag or stop reads them and they have no entry in `defs` */
export const LEGACY_FIELDS = ['dividendCut10y', 'cNoCut10Y'];
/** The order of a row of criteria.json (plan 6.2) */
export const CRITERIA_FIELDS: string[] = [
  ...HEADER_FIELDS, ...RAW_FIELDS, ...BUY_DERIVED_IDS, ...STOCK_DEFS.map((d) => d.id),
  ...STOCK_GROUPS.flatMap((g) => [`${g}Sum`, `${g}Judged`]), 'redFlagCount', 'redFlags', 'tags', 'stops', 'rank', ...LEGACY_FIELDS,
];

export type CriteriaDef = { icon: string; id: string; group: string; reads: string[]; range: [number, number]; name: Text2; tip: Text2; levels: string; substitute: boolean };
export type CriteriaStop = { id: string; icon: string; title: Text2 };
export type CriteriaRow = unknown[];
export type CriteriaSnapshot = {
  schemaVersion: number;
  criteriaVersion: number;
  generatedAt: string;
  asOf: { feed: string; price: string | null };
  defs: CriteriaDef[];
  stops: CriteriaStop[];
  presets: Preset[];
  fields: string[];
  rows: CriteriaRow[];
};
/** A stock row of the engine plus the two header values it does not carry */
export type CriteriaInput = ScreenerRow & { name?: string | null; price?: number | null };
export type CriteriaOptions = { presets?: Preset[]; priceAsOf?: string | null };

const numOrNull = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
/** A raw value as the feed holds it: numbers, booleans and short texts stay, anything else becomes null */
const raw = (v: unknown): number | string | boolean | null => (typeof v === 'number' ? (isFinite(v) ? short(v) : null) : typeof v === 'string' || typeof v === 'boolean' ? v : null);
/** A shown value, not the one the criterion was judged on (the integer was computed from the full value): 4 decimals below 10, 2 decimals below 1e6, whole numbers above, so float noise such as 0.7600000000000016 does not fill the file */
const short = (v: number): number => (Math.abs(v) < 10 ? Math.round(v * 1e4) / 1e4 : Math.abs(v) < 1e6 ? Math.round(v * 100) / 100 : Math.round(v));

/** `now` is the feed clock (index.json generatedAt): the same feed always gives the same snapshot */
export function buildCriteriaSnapshot(rows: readonly CriteriaInput[], now: string, options: CriteriaOptions = {}): CriteriaSnapshot {
  const out: CriteriaRow[] = [];
  const seen = new Set<string>();
  rows.forEach((row) => {
    if (row.type !== 'stock' || seen.has(row.ticker)) return;
    seen.add(row.ticker);
    const m = row.metrics;
    const r = scoreStockRow(row.ticker, row.sector, row.industry, m);
    const score = (id: string): number | null => { const j = r.criteria.filter((c) => c.id === id)[0]; return j ? j.score : null; };
    const header: Record<string, unknown> = {
      ticker: row.ticker, name: row.name ?? null, sector: row.sector, businessType: r.btype, price: numOrNull(row.price) ?? numOrNull(m.price), marketCap: numOrNull(m.marketCap),
      dividendYield: numOrNull(m.dividendYield), shareholderYield: numOrNull(m.shareholderYield), range52w: numOrNull(m.range52w), pctFromAth: numOrNull(m.pctFromAth), pFcfPct5y: numOrNull(m.pFcfPct5y),
    };
    const cells: unknown[] = [
      ...HEADER_FIELDS.map((id) => header[id]),
      ...RAW_FIELDS.map((id) => raw(m[id])),
      ...BUY_DERIVED_IDS.map((id) => { const v = r.derived[id]; return v === undefined || v === null ? null : short(v); }),
      ...STOCK_DEFS.map((d) => score(d.id)),
      ...r.groups.flatMap((g) => [g.sum, g.judged]),
      redFlagsOf(r).length,
      redFlagsOf(r).map((j) => j.id), // worst first; the names and icons are in defs
      r.tags.filter((t) => BUY_TAG_IDS.indexOf(t) >= 0),
      r.stops.map((s) => s.id),
      buyRankOf(r),
      raw(m.dividendCut10y),
      typeof m.dividendCut10y !== 'boolean' || !((numOrNull(m.dividendYield) ?? 0) > 0) ? null : m.dividendCut10y ? -2 : 1,
    ];
    out.push(cells);
  });
  const ids = new Set(options.presets ? options.presets.map((p) => p.id) : []);
  return {
    schemaVersion: CRITERIA_SCHEMA_VERSION,
    criteriaVersion: CRITERIA_VERSION,
    generatedAt: now,
    asOf: { feed: now, price: options.priceAsOf ?? null },
    defs: STOCK_DEFS.map((d) => ({ icon: d.icon ?? '', id: d.id, group: d.group, reads: d.reads.slice(), range: STOCK_RANGES[d.id], name: d.name, tip: d.tip, levels: d.levels ?? '', substitute: d.substitute === true })),
    stops: STOCK_STOP_IDS.map((id) => ({ id, icon: STOP_ICONS[id] ?? '', title: STOP_TITLES[id] })),
    presets: (options.presets ?? []).filter((p) => BUY_PRESET_IDS.indexOf(p.id) >= 0 && ids.has(p.id)),
    fields: CRITERIA_FIELDS.slice(),
    rows: out,
  };
}

/** The file text: the header on a few lines, then one row per line, small diffs and readable. Throws above CRITERIA_MAX_BYTES */
export function criteriaText(snapshot: CriteriaSnapshot, maxBytes: number = CRITERIA_MAX_BYTES): string {
  const j = (v: unknown) => JSON.stringify(v);
  const rows = snapshot.rows.length ? `[\n${snapshot.rows.map((r) => j(r)).join(',\n')}\n]` : '[]';
  const text = `{"schemaVersion": ${snapshot.schemaVersion}, "criteriaVersion": ${snapshot.criteriaVersion}, "generatedAt": ${j(snapshot.generatedAt)}, "asOf": ${j(snapshot.asOf)},\n`
    + `"defs": [\n${snapshot.defs.map((d) => j(d)).join(',\n')}\n],\n"stops": ${j(snapshot.stops)},\n"presets": ${j(snapshot.presets)},\n"fields": ${j(snapshot.fields)},\n"rows": ${rows}\n}\n`;
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) throw new Error(`${CRITERIA_FILE} is ${bytes} bytes, above the budget of ${maxBytes}`);
  return text;
}

/** The snapshot of a parsed file, or null when it is not one this code reads: another schema, other fields, a row of another width */
export function parseCriteriaSnapshot(data: unknown): CriteriaSnapshot | null {
  const d = data as CriteriaSnapshot;
  if (!d || typeof d !== 'object' || d.schemaVersion !== CRITERIA_SCHEMA_VERSION || typeof d.criteriaVersion !== 'number' || typeof d.generatedAt !== 'string') return null;
  if (!Array.isArray(d.fields) || d.fields.length !== CRITERIA_FIELDS.length || d.fields.some((f, i) => f !== CRITERIA_FIELDS[i])) return null;
  if (!Array.isArray(d.rows) || d.rows.some((r) => !Array.isArray(r) || r.length !== d.fields.length)) return null;
  if (!Array.isArray(d.defs) || !Array.isArray(d.stops) || !Array.isArray(d.presets) || !d.asOf || typeof d.asOf !== 'object') return null;
  return { schemaVersion: d.schemaVersion, criteriaVersion: d.criteriaVersion, generatedAt: d.generatedAt, asOf: d.asOf, defs: d.defs, stops: d.stops, presets: d.presets, fields: d.fields, rows: d.rows };
}
