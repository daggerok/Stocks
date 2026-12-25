/// <reference lib="esnext" />
/**
 * Capital expenditure under the company's own tag (review finding ST-25, 2026-12-25). ConocoPhillips tags its capex as
 * cop:PaymentToAcquireProductiveAssetsAndInvestments since 2023, Cigna and Dominion moved to a tag of their own in 2020. The SEC
 * companyfacts API carries no such tag, so the capex and the free cash flow stop there, while every report has the amount.
 * The rule: when the capex of a 10-K filer ends and its cash flow goes on, the first annual report after the end is read (before
 * there is one, the quarterly reports): it repeats the earlier years, so an own tag can be compared with the capex known for them.
 * The proof is the one of capex.ts. Without a proven tag nothing more is read; with one, the reports of the periods without capex
 * are read, the newest first: each repeats the years before it, so about every second report is enough. A filer that never had a
 * known capex tag (Phillips 66, NextEra, DTE, TKO) has nothing to compare with and stays empty. A line below 5% of the depreciation
 * is a small part of the capex, though it equals the known one: Range Resources had tagged its field service assets (1M a year beside
 * 370M of depreciation) as the capex, its wells are another line. It would make the free cash flow the whole cash flow. No IO here
 */
import { capexSources, withProvenCapex } from './capex';
import { column, type SecFundamentals } from './companyfacts';
import { mergeFacts, ownTagFacts, type Filing } from './filings';
import { TAGS } from './tags';

type Json = Record<string, any>;
type Row = { start?: string; end?: string; val?: number };
export type OwnReport = { form: string; filed: string; facts: string[] };
/** `reports`: every report read, with its rows of the own tags that count (none: nothing matched). `closed`: period ends no report can fill, not asked again */
export type OwnCapex = { reports: Record<string, OwnReport>; closed: string[] };

/** perCompany: reports read for one company in one run, perRun: over all companies; proofQuarters: 10-Q read for the proof while there is no 10-K */
export const OWN_CAPEX = { perCompany: 6, perRun: 80, proofQuarters: 3 };
/** The least share of the depreciation: the partial lines have up to 2.5%, the whole ones from 9.5% (28 companies, 2026-12-25) */
const LEAST = 0.05;
const DEPRECIATION = TAGS.da.concat('Depreciation');
const DAY = 86_400_000;
const near = (a: string, b: string): boolean => Math.abs(Date.parse(a) - Date.parse(b)) <= 6 * DAY;
const usGaap = (facts: Json): Json => facts?.facts?.['us-gaap'] ?? {};

/** The facts with the kept rows of the own tags beside the us-gaap ones, under their full name */
export function withOwnTags(facts: Json, own: OwnCapex | null): Json {
  const tags: Json = {};
  Object.entries(own?.reports ?? {}).forEach(([accn, report]) => report.facts.forEach((line) => {
    const [name, unit, start, end, value] = line.split('|');
    const units = (tags[name] ??= { units: {} }).units;
    (units[unit] ??= []).push({ start, end, val: Number(value), accn, form: report.form, filed: report.filed });
  }));
  return Object.keys(tags).length ? mergeFacts(facts, { facts: { 'us-gaap': tags } }) : facts;
}

/** The own tags proven to be the capex, the best first */
export function provenOwnTags(facts: Json, own: OwnCapex | null): string[] {
  const tags = usGaap(withOwnTags(facts, own));
  const units = new Set(TAGS.capex.flatMap((tag) => Object.keys(tags[tag]?.units ?? {})));
  return Array.from(units).flatMap((unit) => capexSources(tags, unit)).map((s) => s.name).filter((name) => name.indexOf(':') > 0);
}

/** The capex rows companyfacts gives without the own tags */
const knownRows = (facts: Json): Array<Row & { unit: string }> => {
  const tags = withProvenCapex(usGaap(facts));
  // the last of a period is the latest filed one of the first tag
  return TAGS.capex.slice().reverse().flatMap((tag) => Object.entries(tags[tag]?.units ?? {}).flatMap(([unit, rows]) => (Array.isArray(rows) ? rows : []).filter((r: Row) => !!r.start && !!r.end && !!r.val).map((r: Row) => ({ ...r, unit }))));
};
const newest = (rows: Row[]): string | null => rows.reduce((max: string | null, r) => (!max || String(r.end) > max ? String(r.end) : max), null);

/** The ends of the layer's periods with an operating cash flow and no capex, after the last known capex; none for a filer without a known one */
export function endsWithoutCapex(sec: SecFundamentals | null, facts: Json, own: OwnCapex | null): string[] {
  if (!sec || sec.taxonomy !== 'us-gaap' || sec.annualForm !== '10-K') return [];
  const after = newest(knownRows(facts));
  if (!after) return [];
  const closed = own?.closed ?? [];
  const out = new Set<string>();
  [sec.fy, sec.quarters].forEach((table) => {
    const cfo = column(table, 'cfo'), capex = column(table, 'capex');
    ((table?.end ?? []) as Array<string | null>).forEach((end, i) => { if (end && end > after && !near(end, after) && cfo[i] !== null && capex[i] === null && closed.indexOf(end) < 0) out.add(end); });
  });
  return Array.from(out).sort().reverse();
}

/** The date the list of reports has to reach back to: the last known capex */
export const lastKnownCapex = (facts: Json): string | null => newest(knownRows(facts));

/** The next report to read for `ends` (endsWithoutCapex); null when no other can help */
export function nextReport(list: Filing[], ends: string[], facts: Json, own: OwnCapex): Filing | null {
  const after = lastKnownCapex(facts);
  if (!after || !ends.length) return null;
  const reports = list.filter((f) => /^10-(K|KT|Q)$/.test(f.form) && !!f.reportDate && f.reportDate > after && !near(f.reportDate, after)).sort((a, b) => a.reportDate.localeCompare(b.reportDate));
  const proven = provenOwnTags(facts, own);
  if (!proven.length) {
    const year = reports.find((f) => f.form !== '10-Q');
    return (year ? [year] : reports.slice(0, OWN_CAPEX.proofQuarters)).find((f) => !own.reports[f.accn]) ?? null;
  }
  const tags = usGaap(withOwnTags(facts, own));
  const filled = proven.flatMap((tag) => Object.values(tags[tag].units as Record<string, Row[]>).flat()).map((r) => String(r.end));
  for (const end of ends) {
    if (filled.some((x) => near(x, end))) continue;
    const report = reports.find((f) => near(f.reportDate, end) && !own.reports[f.accn]);
    if (report) return report;
  }
  return null;
}

/** Whether the rows of an own tag are too small beside the depreciation of the same periods; without a depreciation they are not */
function isPart(lines: string[], facts: Json): boolean {
  const tags = usGaap(facts);
  const wear = new Map<string, number>();
  DEPRECIATION.forEach((tag) => Object.entries(tags[tag]?.units ?? {}).forEach(([unit, rows]) => (Array.isArray(rows) ? rows : []).forEach((r: Row) => {
    const key = `${unit}|${r.start}|${r.end}`;
    wear.set(key, Math.max(wear.get(key) ?? 0, Math.abs(r.val ?? 0)));
  })));
  let paid = 0, worn = 0;
  lines.forEach((line) => {
    const [, unit, start, end, value] = line.split('|');
    const val = wear.get(`${unit}|${start}|${end}`);
    if (val) { paid += Math.abs(Number(value)); worn += val; }
  });
  return paid < LEAST * worn;
}

/** `own` with one report read: its rows of the proven tags, or before the proof of the tags equal to the known capex in every common period */
export function addReport(own: OwnCapex, filing: Filing, xml: string, cik: number, facts: Json): OwnCapex {
  const lines = ownTagFacts(xml, cik);
  const proven = provenOwnTags(facts, own);
  let tags = proven;
  if (!proven.length) {
    const known = new Map<string, number>();
    knownRows(facts).forEach((r) => { const key = `${r.unit}|${r.start}|${r.end}`; known.set(key, Math.abs(r.val as number)); });
    const equal = new Map<string, boolean>();
    lines.forEach((line) => {
      const [name, unit, start, end, value] = line.split('|');
      const val = known.get(`${unit}|${start}|${end}`);
      if (val !== undefined && Number(value)) equal.set(name, (equal.get(name) ?? true) && Math.abs(Math.abs(Number(value)) - val) <= 0.005 * val);
    });
    tags = Array.from(equal.keys()).filter((name) => equal.get(name) && !isPart(lines.filter((line) => line.split('|')[0] === name), facts));
  }
  const kept = lines.filter((line) => tags.indexOf(line.split('|')[0]) >= 0);
  return { ...own, reports: { ...own.reports, [filing.accn]: { form: filing.form, filed: filing.filed, facts: kept } } };
}

/** The older pages of a submissions index that reach back to `after` (`filings.recent` holds about the last thousand filings) */
export function olderPages(submissions: Json, after: string): string[] {
  const files = submissions?.filings?.files;
  return (Array.isArray(files) ? files : []).filter((f: Json) => String(f?.filingTo ?? '') > after && /^CIK[\w-]+\.json$/.test(String(f?.name ?? ''))).map((f: Json) => String(f.name));
}
