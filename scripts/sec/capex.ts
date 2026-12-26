/// <reference lib="esnext" />
/**
 * Capital expenditure under another tag (review finding ST-23, 2026-12-25). Many filers pay for their plant and equipment under a
 * tag that for others is only a part of it, or split it in two: Delta tags flight equipment and other property apart since 2020,
 * AAON tags PaymentsToAcquireMachineryAndEquipment. Such a tag is no synonym of capex: over all filers
 * PaymentsToAcquireOtherPropertyPlantAndEquipment is the capex in 434 periods and is not in 1070. So the filer itself has to
 * prove it: a tag, or the sum of two, stands for the capex of a period without a known tag only when the same filer had both in
 * other periods, and they were equal in the last two of them and in at least 80% of all.
 * A known tag always wins: a period that has one, or is the difference of two that have (a quarter of the year to date), stays as
 * reported. An amount that does not fit the periods around it (a quarter above its year) is not taken. A payment of the cash flow
 * statement goes before the segment note, which may hold unpaid additions (Roper 32.3M beside 35.4M paid). The company's own tags
 * (`cop:PaymentToAcquire...`, read from the reports by own-capex.ts) come last, by the same proof: they change no filled period
 */
import { TAGS } from './tags';

type Row = { start?: string; end?: string; val?: number; form?: string; filed?: string; accn?: string };
type Json = any;

const PAYMENTS = [
  'PaymentsToAcquireOtherPropertyPlantAndEquipment', 'PaymentsToAcquireMachineryAndEquipment', 'PaymentsToAcquireOtherProductiveAssets', 'PaymentsForFlightEquipment',
  'PaymentsToAcquireBuildings', 'PaymentsForConstructionInProcess', 'PaymentsToDevelopRealEstateAssets', 'PaymentsForTenantImprovements',
  'PaymentsToAcquireOilAndGasProperty', 'PaymentsToAcquireMineralRights', 'PaymentsToAcquireWaterAndWasteWaterSystems',
];
const SEGMENT = 'SegmentExpenditureAdditionToLongLivedAssets';
/** the lines this file reads beside the capex tags (scripts/sec/filings.ts keeps them of a report it reads itself) */
export const CAPEX_PROOF_TAGS = PAYMENTS.concat(SEGMENT);
/** amounts are equal within this part */
const TOLERANCE = 0.005;
/** the last common periods that must all be equal ... */
const LAST = 2;
/** ... and the part of all common periods */
const SHARE = 0.8;
const REPORT = /^(10-K|10-Q|20-F|40-F|6-K)/;

/** the company's own tags among the us-gaap ones: they keep their prefix (own-capex.ts) */
export const ownTags = (tags: Json): string[] => Object.keys(tags ?? {}).filter((tag) => tag.indexOf(':') > 0).sort();
const isSegment = (tag: string): boolean => /segment/i.test(tag);

export type CapexSource = { name: string; rows: Row[]; same: number; common: number };

/** the reported amounts of a tag, without signs; a zero proves nothing and fills nothing */
const rowsOf = (tags: Json, tag: string, unit: string): Row[] => {
  const rows = tags?.[tag]?.units?.[unit];
  return Array.isArray(rows) ? rows.filter((r: Row) => !!r?.val && Number.isFinite(r.val) && !!r.start && !!r.end && REPORT.test(String(r.form))).map((r: Row) => ({ ...r, val: Math.abs(r.val as number) })) : [];
};
/** the end first: the keys sort by time */
const period = (r: Row): string => `${r.end}|${r.start}`;
/** the latest filed amount of each period */
function latest(rows: Row[]): Map<string, Row> {
  const out = new Map<string, Row>();
  rows.forEach((r) => { const seen = out.get(period(r)); if (!seen || String(r.filed) >= String(seen.filed)) out.set(period(r), r); });
  return out;
}
/** a + b of every period one filing reports both for */
function sumOf(a: Row[], b: Row[]): Row[] {
  const other = new Map(b.map((r) => [`${period(r)}|${r.accn}`, r.val as number]));
  return a.flatMap((r) => { const val = other.get(`${period(r)}|${r.accn}`); return val === undefined ? [] : [{ ...r, val: (r.val as number) + val }]; });
}

/** The tags and sums proven to be the capex of this filer in one unit, the best first */
export function capexSources(tags: Json, unit: string): CapexSource[] {
  const known = new Map<string, number>();
  // the first tag of the list wins, as in the parser
  TAGS.capex.forEach((tag) => latest(rowsOf(tags, tag, unit)).forEach((r, key) => { if (!known.has(key)) known.set(key, r.val as number); }));
  if (!known.size) return [];
  const proven = (name: string, rows: Row[]): CapexSource[] => {
    const amounts = latest(rows);
    const equal = Array.from(amounts.keys()).filter((key) => known.has(key)).sort()
      .map((key) => Math.abs((amounts.get(key)!.val as number) - known.get(key)!) <= TOLERANCE * known.get(key)!);
    const same = equal.filter(Boolean).length;
    return equal.length >= LAST && equal.slice(-LAST).every(Boolean) && same >= SHARE * equal.length ? [{ name, rows, same, common: equal.length }] : [];
  };
  const parts = PAYMENTS.map((tag) => ({ tag, rows: rowsOf(tags, tag, unit) })).filter((p) => p.rows.length);
  const paid = parts.flatMap((p, i) => proven(p.tag, p.rows).concat(parts.slice(i + 1).flatMap((q) => proven(`${p.tag}+${q.tag}`, sumOf(p.rows, q.rows)))));
  paid.sort((a, b) => b.same / b.common - a.same / a.common || b.same - a.same);
  const own = ownTags(tags).flatMap((tag) => proven(tag, rowsOf(tags, tag, unit)));
  return paid.concat(proven(SEGMENT, rowsOf(tags, SEGMENT, unit)), own.filter((s) => !isSegment(s.name)), own.filter((s) => isSegment(s.name)));
}

const DAY = 86_400_000;
/** period ends are tagged with a calendar date and a 52/53-week one, up to this many days apart */
const SAME_DATE_DAYS = 6;
/** a period that starts the day after another one ends */
const follows = (start: string, end: string): boolean => Math.abs((Date.parse(start) - Date.parse(end)) / DAY - 1) <= SAME_DATE_DAYS;
const sameDate = (a: string, b: string): boolean => Math.abs(Date.parse(a) - Date.parse(b)) <= SAME_DATE_DAYS * DAY;

/** true when two reported periods with one start give this one: the year to date less the year to date before */
function isDifference(r: Row, reported: Row[]): boolean {
  const start = String(r.start);
  return reported.some((long) => String(long.start) < start && sameDate(String(long.end), String(r.end))
    && reported.some((short) => sameDate(String(short.start), String(long.start)) && follows(start, String(short.end))));
}
/** true when `long` holds the days of `short` */
const holds = (long: Row, short: Row): boolean => period(long) !== period(short) && String(long.start) <= String(short.start) && String(long.end) >= String(short.end);
/** true when a period inside this one has more, one around it has less, or it and the year to date before it are more than the longer year to date */
const contradicts = (r: Row, amounts: Row[]): boolean => amounts.some((o) => (holds(r, o) && (o.val as number) > (r.val as number))
  || (holds(o, r) && ((o.val as number) < (r.val as number)
    || amounts.some((before) => before.start === o.start && follows(String(r.start), String(before.end)) && (before.val as number) + (r.val as number) > (o.val as number) * (1 + TOLERANCE)))));

/** The us-gaap tags with the proven capex of every period that has none; the same object when there is nothing to add */
export function withProvenCapex(tags: Json): Json {
  const target = TAGS.capex[0];
  const units = new Set(CAPEX_PROOF_TAGS.concat(ownTags(tags)).flatMap((tag) => Object.keys(tags?.[tag]?.units ?? {})));
  let out = tags;
  units.forEach((unit) => {
    const sources = capexSources(tags, unit);
    if (!sources.length) return;
    const rowsIn = (tag: string): Row[] => { const rows = tags?.[tag]?.units?.[unit]; return Array.isArray(rows) ? rows : []; };
    // a reported zero is a known amount too
    const known = TAGS.capex.flatMap(rowsIn).filter((r) => !!r.start && !!r.end && typeof r.val === 'number');
    const amounts: Row[] = Array.from(latest(known).values()).map((r) => ({ ...r, val: Math.abs(r.val as number) }));
    const taken = new Set(known.map(period));
    const added: Row[] = [];
    sources.forEach((source) => {
      const free = source.rows.filter((r) => !taken.has(period(r)) && !isDifference(r, amounts));
      const own = Array.from(latest(free).values());
      const seen = amounts.concat(own);
      const wrong = new Set(own.filter((r) => contradicts(r, seen)).map(period));
      free.forEach((r) => { if (!wrong.has(period(r))) added.push(r); });
      own.forEach((r) => { if (!wrong.has(period(r))) { taken.add(period(r)); amounts.push(r); } });
    });
    if (added.length) out = { ...out, [target]: { ...out[target], units: { ...out[target]?.units, [unit]: rowsIn(target).concat(added) } } };
  });
  return out;
}
