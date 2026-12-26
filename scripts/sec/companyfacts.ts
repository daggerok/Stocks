/// <reference lib="esnext" />
/**
 * SEC XBRL companyfacts -> fiscal years, discrete quarters and TTM (screener plan 1.2, data principles of section 3).
 * Pure functions: no IO, no Bun or Node APIs.
 *
 * - forms 10-K, 10-K/A, 10-KT, 10-Q, 10-Q/A and for foreign private issuers 20-F, 40-F and 6-K (with their /A); taxonomies
 *   `us-gaap`, then `ifrs-full` (plan 1.3): inside one taxonomy the first tag of a field with a value wins; a period present in
 *   both taxonomies takes the value of the latest `filed` (owner answer N27: Toyota's IFRS restatement of FY2020, filed with the
 *   first IFRS 20-F, wins over the earlier US GAAP value), a tie keeps us-gaap
 * - an amount 1000 or 1000000 times off the ones of two or more earlier filings of the same period, and further than they are from
 *   the usual size of its tag, is a scale error of that filing and does not replace them (latestFiled)
 * - the reporting currency is the majority monetary unit of the revenue, net income and assets facts of the latest annual filing
 *   (TSM tags TWD and a USD convenience translation of one year: TWD wins); every amount is read in that unit only, per-share
 *   values in <currency>/shares. Conversion to USD is scripts/sec/fx.ts, growth and margins stay in the reporting currency
 * - an issuer without quarterly XBRL (most 20-F filers: their 6-K interim reports carry none) gets TTM = the last fiscal year
 *   and `ttmIsAnnual: true`
 * - periods come from the start and end dates and the duration of each fact, never from its `fy` and `fp` (they describe the
 *   filing, not the period); the same period in several filings takes the value of the latest `filed`
 * - a fiscal year starts the day after the previous one ends, so the fiscal year starts are the starts of the 52/53-week facts
 *   and the day after their ends; a quarter end belongs to the latest fiscal start before it, its number is the elapsed quarters
 * - a discrete quarter is the 3-month fact when the filing has one, else year-to-date minus the previous year-to-date
 *   (cash flow statements are cumulative); Q4 = fiscal year minus 9 months, also when the 10-K tags the year as its fourth quarter
 * - TTM of a flow = last fiscal year + current year-to-date - the same year-to-date a year earlier; balance lines at TTM are
 *   the last quarter; per-share values the same formula on the per-share facts, share counts those of the last quarter.
 *   Where that formula has no ground (no fiscal year right before this one, or a stub in the year so far) the TTM is the sum
 *   of the four latest quarters when they follow each other (basis `4q`)
 * - which 12-month periods are fiscal years, period ends under two dates and stubs after a fiscal year change: see fiscalYears
 * - the fiscal year label is the year of the end date (a 52/53-week year ending in the first days of January belongs to the
 *   year before); share counts and per-share values filed before a stock split are restated with the split ratio, the splits of
 *   Yahoo checked against the filings first (scripts/sec/splits.ts: a spin-off is no split of the shares)
 * - the valuation inputs of FY_TTM_ONLY (share-based compensation, leases, ...) are stored for fiscal years and TTM only, never for
 *   quarters, and do not take part in finding fiscal years and quarter ends (so adding them cannot move a period)
 * - values are stored in the SEC unit of the field with scale 1 (currency, currency/shares, shares); share counts a filer typed
 *   in millions or thousands, or 1000 or 1000000 times too many, are restated by |net income / EPS| of the same period and the
 *   counts of the nearby periods (withShareScale)
 * - an issuer that tags no nonzero debt line for the last 3 years is debt-free: debt 0 at every period (owner answer N13, see
 *   DEBT_PRESENCE_TAGS)
 */
import { withWholeRevenue } from './bank-revenue';
import { withoutMisdatedQuarters } from './misdated';
import { DEBT_EVIDENCE_YEARS, DEBT_HELPER_KEYS, DEBT_PRESENCE_TAGS, FY_TTM_ONLY, HELPER_IFRS, HELPER_TAGS, kindUnit, revenueTagsOf, SEC_FIELDS, type FieldKind } from './tags';
import { shareSplits } from './splits';

type Json = Record<string, any>;
export type Split = { date: string; ratio: number };
export type Columns = Record<string, Array<number | string | null>>;
export type TtmValues = Record<string, number | string | null>;
export type CheckResult = { ok: boolean; diffPct: number } | null;
export type SecChecks = { balance: CheckResult; grossProfit: CheckResult; quarterSum: CheckResult };
/** The SEC layer stored in meta.json `fundamentals.sec`: arrays by field, newest period first */
export type SecFundamentals = {
  /** reporting currency of every amount (ISO code of the XBRL unit) */
  currency: string;
  /** us-gaap or ifrs-full: the taxonomy of the latest annual filing's core facts */
  taxonomy?: string;
  /** base form of the latest annual filing: 10-K, 20-F or 40-F */
  annualForm?: string | null;
  /** true when TTM is the last fiscal year because the issuer files no quarterly XBRL (plan 1.3) */
  ttmIsAnnual?: boolean;
  units: Record<string, string>;
  fy: Columns;
  quarters: Columns;
  ttm: TtmValues;
  checks: SecChecks;
  /** Yahoo's closes before `date` were divided by `ratio` beyond the split of the shares (a spin-off): scripts/sec/splits.ts closeBasis */
  priceBasis?: Split[];
};

export const SEC_FORMS = ['10-K', '10-K/A', '10-KT', '10-Q', '10-Q/A', '20-F', '20-F/A', '40-F', '40-F/A', '6-K', '6-K/A'];
/** Annual report forms: the reporting currency, taxonomy and annual form come from the latest of them */
export const ANNUAL_FORMS = ['10-K', '10-K/A', '10-KT', '20-F', '20-F/A', '40-F', '40-F/A'];
export const TAXONOMIES = ['us-gaap', 'ifrs-full'];
const ANNUAL = { min: 340, max: 380 };
const QUARTER = { min: 70, max: 120 };
/** nine months above this part of the year are not "nothing before the fourth quarter" (FieldReader.isFullYear) */
const NINE_MONTHS_FLOOR = 0.01;
/** per-share values are rounded to a cent each and divided by other share counts: nine months this small prove nothing */
const PER_SHARE_NOISE = 0.05;
/**
 * The `total` tag of a field (FieldDef) displaces a larger amount of another tag of the same filing only when it is at least this
 * share of that amount; a smaller one is a part or a scale error, and the largest amount wins as before (General Electric's 10-K
 * of 2017 tags 2.6B under Revenues beside 30.3B under SalesRevenueNet for one quarter; FinVolution's 20-F of 2026 tags Revenues
 * 1000 times too small). Measured on the fundamentals cache: wrong totals are at most 0.12 of the other tag, right ones at
 * least 0.39 (Vistra, first quarter of 2021)
 */
const TOTAL_FLOOR = 0.25;
/** A six or nine month year-to-date fact: it starts at the fiscal year start */
const YEAR_TO_DATE = { min: 150, max: 300 };
/** Lines that must share a year-to-date start before it is a fiscal year start of a registrant that has annual reports */
const YEAR_START_FACTS = 3;
/** Fiscal years of one registrant overlap by at most a week (a 52/53-week year that moves its start) */
const YEAR_OVERLAP_DAYS = 7;
/** One period end tagged with two dates this close together (a calendar date and a 52/53-week date) */
const END_ALIAS_DAYS = 6;
/** Ends of consecutive quarters: 12 to 17 weeks apart (Costco's fourth quarter has 16 or 17 weeks) */
export const QUARTER_GAP = { min: 75, max: 125 };
const QUARTER_DAYS = 365.25 / 4;
export const FY_LIMIT = 10;
export const QUARTER_LIMIT = 40;
const DAY = 86_400_000;

const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const days = (from: string, to: string) => (ms(to) - ms(from)) / DAY;
const addDays = (iso: string, n: number) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
/** Calendar year of a period end; a year ending in the first two weeks of January belongs to the year before (JNJ 2023-01-01) */
export function fiscalYearOf(end: string): number {
  const year = Number(end.slice(0, 4));
  return end.slice(5, 7) === '01' && Number(end.slice(8, 10)) <= 14 ? year - 1 : year;
}

type Fact = { start: string | null; end: string; val: number; filed: string; annual: boolean };
/** annual: an annual report carries this period */
type Value = { val: number; filed: string; annual?: boolean };

/** Facts of one tag of one taxonomy in one unit, split-restated, forms filtered; duplicates resolved later */
function tagFacts(facts: Json, taxonomy: string, tag: string, unit: string, splits: Split[]): Fact[] {
  const out: Fact[] = [];
  const rows = facts?.facts?.[taxonomy]?.[tag]?.units?.[unit];
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    if (SEC_FORMS.indexOf(String(row?.form)) < 0 || typeof row?.val !== 'number' || !Number.isFinite(row.val) || !row.end) continue;
    const filed = String(row.filed ?? '');
    let val = row.val;
    if (unit === 'shares' || /\/shares$/.test(unit)) {
      // a split after the filing date: the filing still shows the old share basis
      for (let i = 0; i < splits.length; i += 1) {
        if (splits[i].date > filed && splits[i].ratio > 0) val = unit === 'shares' ? val * splits[i].ratio : val / splits[i].ratio;
      }
    }
    out.push({ start: row.start ? String(row.start) : null, end: String(row.end), val, filed, annual: ANNUAL_FORMS.indexOf(String(row.form)) >= 0 });
  }
  return out;
}

/** How many times one filing mistypes an amount: thousands or millions applied twice, or not at all */
const FILING_SCALES = [1e3, 1e6];
/** two amounts are a scale apart within this part: rounding only, a restatement of BANC is 1009 times the old amount by chance */
const FILING_SCALE_TOLERANCE = 0.001;
/** a filing is only overruled by this many earlier filings of the same period */
const FILING_SCALE_WITNESSES = 2;

/** true when one amount is 1000 or 1000000 times the other */
function scaleApart(a: number, b: number): boolean {
  const ratio = Math.abs(a) > Math.abs(b) ? a / b : b / a;
  return FILING_SCALES.some((scale) => Math.abs(ratio / scale - 1) <= FILING_SCALE_TOLERANCE);
}

/** The usual size of a tag: the median of its amounts, without signs and zeros (0: no amounts) */
export function usualSize(facts: Array<{ val: number }>): number {
  const sizes = facts.map((f) => Math.abs(f.val)).filter((v) => v > 0 && Number.isFinite(v)).sort((a, b) => a - b);
  return sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
}

/**
 * The value of one period of one tag among its facts: the latest filed (of one filing the last listed), except a scale error.
 * That is a value 1000 or 1000000 times off the one of at least FILING_SCALE_WITNESSES earlier filings, when more filings say so
 * than repeat the value and theirs is nearer to the usual size of the tag (`ofTag`: its facts of every period), both over all
 * filings and over the later ones, when there are any: a filer can mistype a tag for years before correcting it (the lease cost of
 * CDE) or go on mistyping it (the goodwill of BGSF), and in doubt the latest filing stays. Then the latest of their values counts: the INVE 10-K/A of 2024-04-29 tags the net income of 2021 a million times too large, three 10-Ks
 * before it agree. The size tells an error from its correction: three 10-Qs of BGSF tag its assets as 178517, the next 10-K as
 * 178517000, and the 10-K is right.
 * Amounts only: share counts and per-share values also move by a scale in a reverse split (counts: see withShareScale)
 */
export function latestFiled<T extends { val: number; filed?: string }>(facts: T[], unit: string, ofTag: Array<{ val: number; filed?: string }>): T {
  const filedOf = (f: { filed?: string }) => String(f.filed ?? '');
  const last = (list: T[]) => list.reduce((best, f) => (filedOf(f) >= filedOf(best) ? f : best));
  const latest = last(facts);
  if (facts.length <= FILING_SCALE_WITNESSES || /shares$/.test(unit)) return latest;
  const filings = (list: T[]) => new Set(list.map(filedOf)).size;
  const against = facts.filter((f) => filedOf(f) < filedOf(latest) && scaleApart(f.val, latest.val));
  if (filings(against) < FILING_SCALE_WITNESSES || filings(against) <= filings(facts.filter((f) => f.val === latest.val))) return latest;
  const earlier = last(against);
  const later = ofTag.filter((f) => filedOf(f) > filedOf(latest));
  const off = (f: T, usual: number) => Math.abs(Math.log(Math.abs(f.val) / usual));
  const sizes = [usualSize(ofTag), usualSize(later)].filter((usual) => usual > 0);
  return sizes.every((usual) => off(earlier, usual) < off(latest, usual)) ? earlier : latest;
}

/** A tag of one taxonomy */
export type TagSource = { taxonomy: string; tag: string };
/** The us-gaap tags of a field first, then its ifrs-full synonyms, limited to the taxonomies read */
export function tagSources(us: string[], ifrs: string[] | undefined, taxonomies: string[]): TagSource[] {
  const out: TagSource[] = [];
  if (taxonomies.indexOf('us-gaap') >= 0) us.forEach((tag) => out.push({ taxonomy: 'us-gaap', tag }));
  if (taxonomies.indexOf('ifrs-full') >= 0) (ifrs ?? []).forEach((tag) => out.push({ taxonomy: 'ifrs-full', tag }));
  return out;
}

/**
 * Durations: `start|end` -> value, instants: `end` -> value; per key the latest filed wins inside a tag, the first tag wins across
 * the tags of one taxonomy, and across taxonomies the latest filed wins (a tie keeps the taxonomy listed first, us-gaap)
 */
type Series = { dur: Map<string, Value>; inst: Map<string, Value>; any: boolean };
function series(facts: Json, sources: TagSource[], unit: string, splits: Split[], abs = false, largest = false, total: string | null = null): Series {
  const dur = new Map<string, Value>();
  const inst = new Map<string, Value>();
  let any = false;
  const taxonomies: string[] = [];
  sources.forEach((s) => { if (taxonomies.indexOf(s.taxonomy) < 0) taxonomies.push(s.taxonomy); });
  taxonomies.forEach((taxonomy) => {
    const own = taxonomySeries(facts, sources.filter((s) => s.taxonomy === taxonomy), unit, splits, abs, largest, total);
    if (own.any) any = true;
    const merge = (from: Map<string, Value>, to: Map<string, Value>) => from.forEach((v, k) => { const seen = to.get(k); if (!seen || v.filed > seen.filed) to.set(k, v); });
    merge(own.dur, dur);
    merge(own.inst, inst);
  });
  return { dur, inst, any };
}

/** true when the filer's newest annual period (a 340 to 380 day duration of an annual form) carries a value under `tag` */
export function newestAnnualHas(facts: Json, sources: TagSource[], unit: string, splits: Split[], tag: string): boolean {
  let newest = '';
  let has = false;
  sources.forEach((s) => tagFacts(facts, s.taxonomy, s.tag, unit, splits).forEach((f) => {
    if (!f.annual || !f.start) return;
    const days = (Date.parse(f.end) - Date.parse(f.start)) / 86_400_000;
    if (days < ANNUAL.min || days > ANNUAL.max) return;
    if (f.end > newest) { newest = f.end; has = s.tag === tag; } else if (f.end === newest && s.tag === tag) has = true;
  }));
  return has;
}

/**
 * Across the tags of a `largest` field (FieldDef), one period: true when amount `v` of `tag` displaces amount `seen` of `seenTag`.
 * The latest filing wins; inside one filing the `total` tag (null: this filer has none, see newestAnnualHas) when it is at least
 * TOTAL_FLOOR of the other amount, else the larger amount. One rule for the SEC layer and the annual rows of update-data.ts
 */
export function displaces(v: { val: number; filed: string }, tag: string, seen: { val: number; filed: string }, seenTag: string | undefined, total: string | null): boolean {
  if (v.filed !== seen.filed) return v.filed > seen.filed;
  if (total !== null && tag === total && Math.abs(v.val) >= TOTAL_FLOOR * Math.abs(seen.val)) return true;
  if (total !== null && seenTag === total && Math.abs(seen.val) >= TOTAL_FLOOR * Math.abs(v.val)) return false;
  return Math.abs(v.val) > Math.abs(seen.val);
}

/**
 * The series of the tags of one taxonomy: per key the latest filed inside a tag, the first tag with a value across tags.
 * `largest` (a field whose tags are a total and its parts, see FieldDef): across tags the latest filing wins, and inside one
 * filing the largest amount, which is the total. With `total` (FieldDef) and a filer whose newest annual period carries a value
 * under that tag, inside one filing the `total` tag wins over a larger amount of another tag when it is at least TOTAL_FLOOR of it
 */
function taxonomySeries(facts: Json, sources: TagSource[], unit: string, splits: Split[], abs: boolean, largest = false, total: string | null = null): Series {
  const dur = new Map<string, Value>();
  const inst = new Map<string, Value>();
  let any = false;
  const totalTag = largest && total !== null && newestAnnualHas(facts, sources, unit, splits, total) ? total : null;
  const durTag = new Map<string, string>();
  const instTag = new Map<string, string>();
  for (let t = 0; t < sources.length; t += 1) {
    const tag = sources[t].tag;
    const ownDur = new Map<string, Value>();
    const ownInst = new Map<string, Value>();
    const byPeriod = new Map<string, Fact[]>();
    const all = tagFacts(facts, sources[t].taxonomy, sources[t].tag, unit, splits);
    for (const f of all) {
      const key = f.start ? `${f.start}|${f.end}` : f.end;
      const list = byPeriod.get(key);
      if (list) list.push(f); else byPeriod.set(key, [f]);
    }
    // `filed` stays the latest filing of the period, also when its value is a scale error: across tags the order of the filings counts
    byPeriod.forEach((list, key) => {
      const val = latestFiled(list, unit, all).val;
      (list[0].start ? ownDur : ownInst).set(key, { val: abs ? Math.abs(val) : val, filed: list.reduce((m, f) => maxFiled(m, f.filed), ''), annual: list.some((f) => f.annual) });
    });
    if (ownDur.size || ownInst.size) any = true;
    const wins = (v: Value, seen: Value | undefined, seenTag: string | undefined) => {
      if (!seen) return true;
      if (!largest) return false;
      return displaces(v, tag, seen, seenTag, totalTag);
    };
    const put = (to: Map<string, Value>, tags: Map<string, string>) => (v: Value, k: string) => { const seen = to.get(k); if (wins(v, seen, tags.get(k))) { to.set(k, { ...v, annual: v.annual || !!seen?.annual }); tags.set(k, tag); } else if (v.annual && seen && !seen.annual) to.set(k, { ...seen, annual: true }); };
    ownDur.forEach(put(dur, durTag));
    ownInst.forEach(put(inst, instTag));
  }
  return { dur, inst, any };
}

/** Duration facts by end: [{ start, value }] */
function byEnd(s: Series): Map<string, Array<{ start: string; v: Value }>> {
  const out = new Map<string, Array<{ start: string; v: Value }>>();
  s.dur.forEach((v, key) => {
    const [start, end] = key.split('|');
    const list = out.get(end) ?? [];
    list.push({ start, v });
    out.set(end, list);
  });
  return out;
}

/**
 * ends: the end date first, then the other dates the same period end is tagged with (see END_ALIAS_DAYS);
 * stub: days between the previous quarter (or the fiscal start) and this quarter's own start that belong to no quarter (a
 * transition period after a fiscal year change); short: the period from start to end is shorter than a quarter (the rest of a
 * year cut by a fiscal year change): it takes part in the year-to-date arithmetic and is not a quarter row
 */
type Quarter = { s: string; n: number; end: string; start: string; ends: string[]; stub?: { start: string; end: string }; short?: boolean };
type FiscalYear = { s: string; end: string | null; label: number; quarters: Array<Quarter | undefined> }; // quarters[1..4]

const pick = (list: Array<{ start: string; v: Value }> | undefined, test: (start: string) => boolean): Value | null => {
  if (!list) return null;
  let best: Value | null = null;
  for (const item of list) if (test(item.start) && (!best || item.v.filed > best.filed)) best = item.v;
  return best;
};
const near = (a: string, b: string, tolerance: number) => Math.abs(days(a, b)) <= tolerance;

type FieldData = { kind: FieldKind; series: Series; ends: Map<string, Array<{ start: string; v: Value }>> };

/** Field values per period: year-to-date, discrete quarter, fiscal year, instant */
class FieldReader {
  constructor(private d: FieldData) {}
  get kind(): FieldKind { return this.d.kind; }
  /** duration facts ending at the quarter end, under any of its dates */
  private ending(q: Quarter): Array<{ start: string; v: Value }> | undefined {
    if (q.ends.length < 2) return this.d.ends.get(q.end);
    const out: Array<{ start: string; v: Value }> = [];
    q.ends.forEach((end) => (this.d.ends.get(end) ?? []).forEach((item) => out.push(item)));
    return out;
  }
  private instant(q: Quarter): Value | null {
    for (const end of q.ends) { const v = this.d.series.inst.get(end); if (v) return v; }
    return null;
  }
  /** cumulative value from the fiscal start to the quarter end as reported (start within 3 days of the fiscal start) */
  cumFact(fy: FiscalYear, q: Quarter): Value | null {
    return pick(this.ending(q), (start) => near(start, fy.s, 3) && days(start, q.end) > 60 && days(start, q.end) <= ANNUAL.max);
  }
  /** a 3-month fact ending at the quarter end and starting right after the previous quarter, as tagged */
  private tagged(q: Quarter): Value | null {
    return pick(this.ending(q), (start) => near(start, q.start, 10) && days(start, q.end) >= QUARTER.min && days(start, q.end) <= QUARTER.max);
  }
  /** the 3-month fact of the quarter; a fourth quarter that carries the amount of the whole year is no quarter fact */
  private direct(fy: FiscalYear, q: Quarter): Value | null {
    const own = this.tagged(q);
    return own && !this.isFullYear(fy, q, own) ? own : null;
  }
  /**
   * Some 10-Ks tag the amount of the year a second time with the dates of the last three months (Tractor Supply 2025). The two
   * can be equal only when the first nine months add up to nothing, so with nine months reported above that the fact is the year.
   * Nine months nobody reports prove nothing: the fact stays
   */
  private isFullYear(fy: FiscalYear, q: Quarter, own: Value): boolean {
    const third = fy.quarters[3];
    if (q.n !== 4 || !third || own.val === 0 || (this.d.kind !== 'flow' && this.d.kind !== 'perShare')) return false;
    if (this.year(fy)?.val !== own.val) return false;
    const parts = [1, 2, 3].map((n) => { const p = fy.quarters[n]; return p ? this.tagged(p) : null; });
    const nine = this.cumFact(fy, third)?.val ?? (parts.every((v) => v !== null) ? parts.reduce((s, v) => s + (v as Value).val, 0) : null);
    return nine !== null && Math.abs(nine) > (this.d.kind === 'perShare' ? Math.max(PER_SHARE_NOISE, NINE_MONTHS_FLOOR * Math.abs(own.val)) : NINE_MONTHS_FLOOR * Math.abs(own.val));
  }
  /** the stub in front of the quarter as reported (FedEx tags its one-month transition period) */
  private stub(q: Quarter): Value | null {
    const stub = q.stub;
    if (!stub) return { val: 0, filed: '' };
    return pick(this.d.ends.get(stub.end), (start) => near(start, stub.start, 3));
  }
  /** cumulative value through quarter n (n = 0 is zero), the stubs of the year included */
  cumAt(fy: FiscalYear, n: number): Value | null {
    if (n === 0) return { val: 0, filed: '' };
    const q = fy.quarters[n];
    if (!q) return null;
    const reported = this.cumFact(fy, q);
    if (reported || this.d.kind !== 'flow') return reported;
    const before = this.cumAt(fy, n - 1);
    const own = this.direct(fy, q);
    const stub = this.stub(q);
    if (before && own && stub) return { val: before.val + stub.val + own.val, filed: maxFiled(before.filed, own.filed) };
    return this.cumBefore(fy, n + 1);
  }
  /**
   * cumulative value through the quarter before quarter n, from the report of quarter n: its year-to-date minus its 3 months
   * (the report of the quarter before is not in the facts: a first 10-Q of a spin-off, a 10-Q companyfacts does not carry)
   */
  private cumBefore(fy: FiscalYear, n: number): Value | null {
    const q = fy.quarters[n];
    if (!q || q.stub || n > 4) return null;
    const own = this.direct(fy, q);
    const through = own ? this.cumFact(fy, q) ?? this.cumBefore(fy, n + 1) : null;
    return own && through ? { val: through.val - own.val, filed: maxFiled(through.filed, own.filed) } : null;
  }
  quarter(fy: FiscalYear, n: number): Value | null {
    const q = fy.quarters[n];
    if (!q) return null;
    if (this.d.kind === 'instant' || this.d.kind === 'perShareInstant') return this.instant(q);
    const own = this.direct(fy, q);
    if (own || this.d.kind !== 'flow') return own;
    const a = this.cumAt(fy, n);
    const b = this.cumAt(fy, n - 1);
    const stub = this.stub(q);
    return a && b && stub ? { val: a.val - b.val - stub.val, filed: maxFiled(a.filed, b.filed) } : null;
  }
  /** the discrete quarter for a sum of four: a per-share Q4 without its own fact is the fiscal year minus nine months, like the TTM formula */
  quarterForSum(fy: FiscalYear, n: number): Value | null {
    const own = this.quarter(fy, n);
    if (own || this.d.kind !== 'perShare' || n !== 4 || !fy.quarters[3]) return own;
    const full = this.year(fy);
    const nine = this.cumFact(fy, fy.quarters[3] as Quarter);
    return full && nine ? { val: full.val - nine.val, filed: maxFiled(full.filed, nine.filed) } : null;
  }
  year(fy: FiscalYear): Value | null {
    if (!fy.end) return null;
    if (this.d.kind === 'instant' || this.d.kind === 'perShareInstant') return this.d.series.inst.get(fy.end) ?? null;
    return pick(this.d.ends.get(fy.end), (start) => near(start, fy.s, 3) && days(start, fy.end as string) >= ANNUAL.min && days(start, fy.end as string) <= ANNUAL.max);
  }
}
const maxFiled = (a: string, b: string) => (a > b ? a : b);

/**
 * Fiscal years with their quarter ends, oldest first.
 * - fiscal years do not overlap: of the 12-month periods the ones an annual report carries go first, then the ones most facts
 *   use; a 12-month period that overlaps an accepted year by more than a week is not a fiscal year (Amazon tags trailing
 *   twelve-month cash flows in every 10-Q, Emerson a calendar year of an acquired business in its 10-K)
 * - a fiscal year also starts where year-to-date facts start: a registrant without any 12-month fact yet (a spin-off or an
 *   IPO before its first annual report), and the first year after a fiscal year change (Ferguson: July years, then five
 *   months to December 2025, then calendar years). What is left of the old year after its last full quarter is shorter than
 *   a quarter and is no quarter row
 * - period ends within END_ALIAS_DAYS are one quarter end under two dates (Waters: calendar dates in the quarterly table of
 *   the 10-K, 52/53-week dates in the 10-Q): the date most facts use is the end, the others are read too
 * - a quarter no fact ends at (its own report is missing) still gets its slot when the next quarter has 3-month facts: its
 *   flows are the next report's year-to-date minus those 3 months
 * - a quarter whose 3-month facts start later than the previous quarter ended has a stub in front (FedEx moved its fiscal
 *   year: one month of June 2026, then calendar quarters): the quarter is the 3-month period, the stub belongs to no quarter
 */
function fiscalYears(fields: FieldData[]): FiscalYear[] {
  type Period = { start: string; end: string; count: number; annual: boolean };
  const periods: Record<string, Period> = {};
  const ytdStarts: Record<string, number> = {};
  for (const f of fields) {
    if (f.kind !== 'flow') continue;
    f.series.dur.forEach((v, key) => {
      const [start, end] = key.split('|');
      const d = days(start, end);
      if (d >= YEAR_TO_DATE.min && d <= YEAR_TO_DATE.max) ytdStarts[start] = (ytdStarts[start] ?? 0) + 1;
      if (d < ANNUAL.min || d > ANNUAL.max) return;
      const p = periods[key] ?? (periods[key] = { start, end, count: 0, annual: false });
      p.count += 1;
      if (v.annual) p.annual = true;
    });
  }
  const annual: Period[] = [];
  const overlap = (x: Period, y: Period) => days(x.start > y.start ? x.start : y.start, x.end < y.end ? x.end : y.end) + 1;
  Object.keys(periods).map((k) => periods[k])
    .sort((x, y) => Number(y.annual) - Number(x.annual) || y.count - x.count || y.end.localeCompare(x.end) || y.start.localeCompare(x.start))
    .forEach((p) => { if (annual.every((x) => overlap(p, x) <= YEAR_OVERLAP_DAYS)) annual.push(p); });
  const startSet: Record<string, boolean> = {};
  const endOf: Record<string, string> = {};
  for (const p of annual) { startSet[p.start] = true; startSet[addDays(p.end, 1)] = true; endOf[p.start] = p.end; }
  // year-to-date facts start at the fiscal year start: the only sign of it before the first annual report, and after a fiscal
  // year change until the first report of the new year (several lines must share the start, one odd fact does not move a year)
  // (a start inside a fiscal year of an annual report is a comparative recast to the new calendar, not a year of its own)
  const insideYear = (s: string) => annual.some((p) => days(p.start, s) > YEAR_OVERLAP_DAYS && s <= p.end);
  Object.keys(ytdStarts).forEach((s) => { if (!annual.length || (ytdStarts[s] >= YEAR_START_FACTS && !insideYear(s))) startSet[s] = true; });
  // two starts within a week of each other are the same fiscal year (a filer that moves its start by a day)
  const starts: string[] = [];
  Object.keys(startSet).sort().forEach((s) => { if (!starts.length || days(starts[starts.length - 1], s) > 7) starts.push(s); });
  const years: FiscalYear[] = starts.map((s) => {
    const end = endOf[s] ?? Object.keys(endOf).filter((k) => near(k, s, 7)).map((k) => endOf[k])[0] ?? null;
    return { s, end, label: fiscalYearOf(end ?? addDays(s, 364)), quarters: [] };
  });
  const yearOf = (end: string): FiscalYear | null => {
    let found: FiscalYear | null = null;
    for (const y of years) if (y.s < end) found = y;
    return found && days(found.s, end) <= ANNUAL.max ? found : null;
  };
  // quarter ends: ends of year-to-date facts and of 3-month facts, numbered by the quarters elapsed since the fiscal start
  const endCount: Record<string, number> = {};
  const quarterStarts: Record<string, Record<string, number>> = {}; // end -> start of a 3-month fact -> facts
  for (const f of fields) {
    if (f.kind === 'instant') continue;
    f.series.dur.forEach((_v, key) => {
      const [start, end] = key.split('|');
      const d = days(start, end);
      if (d < QUARTER.min || d > ANNUAL.max) return;
      endCount[end] = (endCount[end] ?? 0) + 1;
      if (d <= QUARTER.max) { const at = quarterStarts[end] ?? (quarterStarts[end] = {}); at[start] = (at[start] ?? 0) + 1; }
    });
  }
  const clusters: string[][] = [];
  Object.keys(endCount).sort().forEach((end) => {
    const last = clusters[clusters.length - 1];
    if (last && days(last[0], end) <= END_ALIAS_DAYS) last.push(end); else clusters.push([end]);
  });
  clusters.forEach((cluster) => {
    const most = cluster.slice().sort((x, y) => endCount[y] - endCount[x] || y.localeCompare(x))[0];
    const y = yearOf(most);
    if (!y) return;
    const end = y.end && cluster.indexOf(y.end) >= 0 ? y.end : most;
    const length = days(y.s, end) + 1;
    const n = Math.round(length / QUARTER_DAYS);
    if (n < 1 || n > 4) return;
    if (n === 4 && y.end && y.end !== end) return;
    // two ends for one slot (a comparative recast to another calendar beside the reported quarter): the one a whole number of
    // quarters after the fiscal start is the quarter
    const off = Math.abs(length - n * QUARTER_DAYS);
    const taken = y.quarters[n];
    if (taken && Math.abs(days(y.s, taken.end) + 1 - n * QUARTER_DAYS) <= off) return;
    y.quarters[n] = { s: y.s, n, end, start: '', ends: [end].concat(cluster.filter((e) => e !== end)) };
  });
  const startsOf = (q: Quarter): string[] => {
    const own: Record<string, number> = {};
    q.ends.forEach((e) => Object.keys(quarterStarts[e] ?? {}).forEach((s) => { own[s] = (own[s] ?? 0) + quarterStarts[e][s]; }));
    return Object.keys(own).sort((a, b) => own[b] - own[a] || b.localeCompare(a));
  };
  for (const y of years) {
    if (y.end && !y.quarters[4]) y.quarters[4] = { s: y.s, n: 4, end: y.end, start: '', ends: [y.end] };
    // a quarter no fact ends at, right before a quarter with 3-month facts: it ends the day before they start
    for (let n = 3; n >= 1; n -= 1) {
      const next = y.quarters[n + 1];
      if (y.quarters[n] || !next) continue;
      const start = startsOf(next)[0];
      if (!start || start <= y.s) continue;
      const end = addDays(start, -1);
      if (Math.round((days(y.s, end) + 1) / QUARTER_DAYS) === n) y.quarters[n] = { s: y.s, n, end, start: '', ends: [end] };
    }
    for (let n = 1; n <= 4; n += 1) {
      const q = y.quarters[n];
      if (!q) continue;
      const prev = n === 1 ? null : y.quarters[n - 1] ?? null;
      const contiguous = n === 1 || !!prev;
      q.start = n === 1 ? y.s : prev ? addDays(prev.end, 1) : addDays(q.end, -90);
      // the 3-month facts of this end start somewhere else: after a stub when the previous quarter is known, else simply there
      if (contiguous && days(q.start, q.end) + 1 < QUARTER.min) q.short = true;
      const list = startsOf(q);
      if (!list.length || list.some((s) => near(s, q.start, 10))) continue;
      const start = list[0];
      if (contiguous && start < q.start) continue; // it would overlap the previous quarter: not this quarter's fact
      if (contiguous) q.stub = { start: q.start, end: addDays(start, -1) };
      q.start = start;
    }
  }
  return years;
}

/** the flows that make a period worth a TTM */
const CORE_FLOWS = ['revenue', 'netIncome', 'cfo'];
const round = (v: number, kind: FieldKind) => (kind === 'perShare' || kind === 'perShareInstant' ? Math.round(v * 1e4) / 1e4 : Math.round(v));

function checkPct(a: number | null, b: number | null, tolerancePct = 1): CheckResult {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
  const base = Math.max(Math.abs(a), Math.abs(b));
  const diffPct = Math.round((Math.abs(a - b) / base) * 10000) / 100;
  return { ok: diffPct <= tolerancePct, diffPct };
}

export type ReportingBasis = { currency: string; taxonomy: string; annualForm: string | null };

/**
 * Currency, taxonomy and form of the latest annual filing: the facts of revenue, net income and assets filed on the latest date
 * of an annual form vote with their unit (an ISO currency) and taxonomy; a tie goes to USD and to us-gaap. Without any annual
 * filing the latest filing of any read form decides. null when no such fact exists
 */
export function reportingBasis(facts: Json, taxonomies: string[] = TAXONOMIES): ReportingBasis | null {
  const sources = [
    ...tagSources(SEC_FIELDS.revenue.tags, SEC_FIELDS.revenue.ifrs, taxonomies),
    ...tagSources(SEC_FIELDS.netIncome.tags, SEC_FIELDS.netIncome.ifrs, taxonomies),
    ...tagSources(SEC_FIELDS.assets.tags, SEC_FIELDS.assets.ifrs, taxonomies),
  ];
  type Row = { taxonomy: string; unit: string; form: string; filed: string };
  const rows: Row[] = [];
  for (const src of sources) {
    const units = facts?.facts?.[src.taxonomy]?.[src.tag]?.units ?? {};
    Object.keys(units).forEach((unit) => {
      if (!/^[A-Z]{3}$/.test(unit) || !Array.isArray(units[unit])) return;
      for (const row of units[unit]) {
        if (SEC_FORMS.indexOf(String(row?.form)) < 0 || typeof row?.val !== 'number') continue;
        rows.push({ taxonomy: src.taxonomy, unit, form: String(row.form), filed: String(row.filed ?? '') });
      }
    });
  }
  if (!rows.length) return null;
  const annual = rows.filter((r) => ANNUAL_FORMS.indexOf(r.form) >= 0);
  const pool = annual.length ? annual : rows;
  let latest = '';
  pool.forEach((r) => { if (r.filed > latest) latest = r.filed; });
  const last = pool.filter((r) => r.filed === latest);
  const vote = (key: (r: Row) => string, prefer: string): string => {
    const count: Record<string, number> = {};
    last.forEach((r) => { count[key(r)] = (count[key(r)] ?? 0) + 1; });
    return Object.keys(count).sort((a, b) => count[b] - count[a] || (a === prefer ? -1 : b === prefer ? 1 : a.localeCompare(b)))[0];
  };
  return { currency: vote((r) => r.unit, 'USD'), taxonomy: vote((r) => r.taxonomy, 'us-gaap'), annualForm: annual.length ? last[0].form.replace(/\/A$/, '').replace('10-KT', '10-K') : null };
}

export type ParseOptions = { splits?: Split[]; taxonomies?: string[] };

/** The SEC layer of one company, or null when the response has no usable facts in the taxonomies */
export function parseCompanyFacts(reported: Json, options: ParseOptions = {}): SecFundamentals | null {
  const facts = withWholeRevenue(withoutMisdatedQuarters(reported));
  const taxonomies = options.taxonomies ?? TAXONOMIES;
  if (!taxonomies.some((t) => facts?.facts?.[t])) return null;
  const basis = reportingBasis(facts, taxonomies);
  if (!basis) return null;
  const { splits, price } = shareSplits(facts, options.splits ?? [], SEC_FORMS);
  const currency = basis.currency;
  const keys = Object.keys(SEC_FIELDS);
  const data: Record<string, FieldData> = {};
  const read = (sources: TagSource[], kind: FieldKind, abs = false, largest = false, total: string | null = null): FieldData => {
    const s = series(facts, sources, kindUnit(kind, currency), splits, abs, largest, total);
    return { kind, series: s, ends: byEnd(s) };
  };
  // a bank's lease income is not its revenue (revenueTagsOf)
  const tagsOf = (key: string) => (key === 'revenue' ? revenueTagsOf(SEC_FIELDS[key].tags, facts) : SEC_FIELDS[key].tags);
  for (const key of keys) data[key] = read(tagSources(tagsOf(key), SEC_FIELDS[key].ifrs, taxonomies), SEC_FIELDS[key].kind, SEC_FIELDS[key].abs, SEC_FIELDS[key].largest, SEC_FIELDS[key].total ?? null);
  const helper: Record<string, FieldData> = {};
  const helperTags: Record<string, string[]> = HELPER_TAGS;
  Array.from(new Set([...Object.keys(HELPER_TAGS), ...Object.keys(HELPER_IFRS)])).forEach((k) => {
    helper[k] = read(tagSources(helperTags[k] ?? [], HELPER_IFRS[k], taxonomies), k === 'depreciation' || k === 'amortization' ? 'flow' : 'instant');
  });
  const years = fiscalYears(keys.filter((k) => FY_TTM_ONLY.indexOf(k) < 0).map((k) => data[k]).filter((d) => d.kind === 'flow'));
  if (!years.length) return null;
  const lastEnd = years.map((y) => y.end ?? '').sort().pop() ?? '';
  const debtFree = !!lastEnd && !reportsDebt(facts, taxonomies, `${Number(lastEnd.slice(0, 4)) - DEBT_EVIDENCE_YEARS}${lastEnd.slice(4)}`);

  const readers: Record<string, FieldReader> = {};
  keys.forEach((k) => { readers[k] = new FieldReader(data[k]); });
  const helpers: Record<string, FieldReader> = {};
  Object.keys(helper).forEach((k) => { helpers[k] = new FieldReader(helper[k]); });

  /** Stored value of every field for one period; `at` reads one reader for the period */
  const period = (at: (r: FieldReader) => Value | null): { values: Record<string, number | null>; filed: string; reported: Record<string, boolean> } => {
    const values: Record<string, number | null> = {};
    const reported: Record<string, boolean> = {};
    let filed = '';
    for (const k of keys) {
      const v = k === 'debt' ? null : at(readers[k]);
      values[k] = v ? v.val : null;
      reported[k] = !!v;
      // the valuation inputs never move the `filed` stamp of a period (a late filing of a new tag must not change existing columns)
      if (v && v.filed > filed && FY_TTM_ONLY.indexOf(k) < 0) filed = v.filed;
    }
    const h = (k: string) => { const v = at(helpers[k]); return v ? v.val : null; };
    // fallbacks for lines a filer reports in parts or not at all
    if (values.grossProfit === null && values.revenue !== null && values.costOfRevenue !== null) values.grossProfit = values.revenue - values.costOfRevenue;
    if (values.da === null && h('depreciation') !== null) values.da = (h('depreciation') as number) + (h('amortization') ?? 0);
    if (values.cash === null && h('cashAndShortTerm') !== null) values.cash = (h('cashAndShortTerm') as number) - (values.shortTermInvestments ?? 0);
    if (values.cash === null && h('cashEquivalents') === h('cashFlowTotal')) values.cash = h('cashEquivalents');
    if (values.liabilities === null && h('liabilitiesAndEquity') !== null) {
      const equityTotal = h('equityTotal') ?? (values.equity === null ? null : values.equity + (values.minorityInterest ?? 0));
      if (equityTotal !== null) values.liabilities = (h('liabilitiesAndEquity') as number) - equityTotal;
    }
    if (values.intangibles === null && (h('intangiblesFinite') !== null || h('intangiblesIndefinite') !== null)) values.intangibles = (h('intangiblesFinite') ?? 0) + (h('intangiblesIndefinite') ?? 0);
    // lease liabilities of a filer that tags only the current and noncurrent parts
    if (values.operatingLeaseLiability === null && (h('operatingLeaseCurrent') !== null || h('operatingLeaseNoncurrent') !== null)) values.operatingLeaseLiability = (h('operatingLeaseCurrent') ?? 0) + (h('operatingLeaseNoncurrent') ?? 0);
    if (values.financeLeaseLiability === null && (h('financeLeaseCurrent') !== null || h('financeLeaseNoncurrent') !== null)) values.financeLeaseLiability = (h('financeLeaseCurrent') ?? 0) + (h('financeLeaseNoncurrent') ?? 0);
    const combined = h('debtCombined');
    const nonCurrent = h('debtNoncurrent');
    const fallback = h('debtTotalFallback');
    const cp = h('commercialPaper');
    values.debt = combined
      ?? (nonCurrent !== null ? nonCurrent + (h('debtCurrent') ?? 0) + (cp ?? 0) : null)
      ?? (fallback !== null ? fallback + (cp ?? 0) : null);
    // the noncurrent debt of this period came from LongTermDebtAndCapitalLeaseObligations (LongTermDebtNoncurrent, listed first, has no
    // fact), which already includes the finance leases: counting them again in a lease-adjusted measure would double them, so the stored
    // finance lease liability is 0 here. Both tags with equal values (GOOG 2024) is a bond-only line: the leases are not inside, keep them
    if (h('debtWithLeases') !== null && h('debtNoncurrentOnly') === null) values.financeLeaseLiability = 0;
    if (values.debt === null) {
      const parts = [h('notesPayable'), h('securedDebt'), h('lineOfCredit'), cp].filter((v): v is number => v !== null);
      if (parts.length) values.debt = parts.reduce((s, v) => s + v, 0);
    }
    if (values.debt === null) values.debt = ifrsDebt(h);
    if (values.debt === null && debtFree) values.debt = 0;
    for (const k of keys) if (values[k] !== null) values[k] = round(values[k] as number, SEC_FIELDS[k].kind);
    return { values, filed, reported };
  };

  const emptyColumns = (): Columns => {
    const c: Columns = { end: [], start: [], fiscalYear: [], period: [], filed: [] };
    keys.forEach((k) => { c[k] = []; });
    return c;
  };
  const push = (c: Columns, meta: { end: string; start: string; fiscalYear: number; period: string; filed: string }, values: Record<string, number | null>) => {
    c.end.push(meta.end); c.start.push(meta.start); c.fiscalYear.push(meta.fiscalYear); c.period.push(meta.period); c.filed.push(meta.filed || null);
    keys.forEach((k) => { c[k].push(values[k]); });
  };
  const hasCore = (values: Record<string, number | null>) => values.revenue !== null || values.netIncome !== null || values.cfo !== null;

  // fiscal years, newest first
  const fy = emptyColumns();
  const newestFirst = years.slice().reverse();
  for (const y of newestFirst) {
    if (!y.end || (fy.end.length >= FY_LIMIT)) continue;
    const p = period((r) => r.year(y));
    if (!hasCore(p.values)) continue;
    push(fy, { end: y.end, start: y.s, fiscalYear: y.label, period: 'FY', filed: p.filed }, p.values);
  }

  // discrete quarters, newest first
  const quarters = emptyColumns();
  const quarterPeriods: Array<{ y: FiscalYear; n: number; values: Record<string, number | null>; filed: string }> = [];
  for (const y of newestFirst) {
    for (let n = 4; n >= 1; n -= 1) {
      const q = y.quarters[n];
      if (!q || q.short || quarterPeriods.length >= QUARTER_LIMIT) continue;
      const p = period((r) => r.quarter(y, n));
      if (!hasCore(p.values)) continue;
      quarterPeriods.push({ y, n, values: p.values, filed: p.filed });
      push(quarters, { end: q.end, start: q.start, fiscalYear: y.label, period: `Q${n}`, filed: p.filed }, p.values);
    }
  }

  // TTM at the latest quarter or half year: last fiscal year + year-to-date - the same year-to-date a year earlier; a filer without 10-Q
  // quarters after its latest 10-K (annual-only filers too) gets the fiscal year itself (basis fy)
  const ttm: TtmValues = { end: null, start: null, fiscalYear: null, period: 'TTM', basis: null, filed: null };
  keys.forEach((k) => { ttm[k] = null; });
  const latestYear = newestFirst.filter((y) => !!y.end && fy.end.indexOf(y.end) >= 0)[0];
  const latestQuarter = quarterPeriods[0];
  // a year-to-date without a discrete quarter (a half-year report, nine months of a filer whose half year is missing): the formula
  // needs only the same months of the year before. Taken when it serves every core flow the last fiscal year has
  const throughOf = (y: FiscalYear, n: number): boolean => {
    const before = years[years.indexOf(y) - 1];
    if (!before || !before.end || !near(addDays(before.end, 1), y.s, 7) || [1, 2, 3].some((k) => k <= n && y.quarters[k]?.stub)) return false;
    const has = CORE_FLOWS.filter((k) => readers[k].year(before));
    return has.length > 0 && has.every((k) => !!readers[k].cumFact(y, y.quarters[n] as Quarter) && !!readers[k].cumAt(before, n));
  };
  let toDate: { y: FiscalYear; n: number } | undefined;
  const newestYear = newestFirst[0];
  for (let n = 3; n >= 2 && newestYear && !newestYear.end && !toDate; n -= 1) if (newestYear.quarters[n] && throughOf(newestYear, n)) toDate = { y: newestYear, n };
  const endOfQuarter = (at: { y: FiscalYear; n: number } | undefined): string => (at ? (at.y.quarters[at.n] as Quarter).end : '');
  const newestInterim = endOfQuarter(toDate) > endOfQuarter(latestQuarter) ? toDate : latestQuarter;
  const latest: { y: FiscalYear; n: number } | undefined = latestYear && (latestYear.end as string) >= endOfQuarter(newestInterim)
    ? { y: latestYear, n: 4 }
    : newestInterim;
  let ttmReported: Record<string, boolean> = {};
  let ttmIsAnnual = false;
  let byFormula = true;
  if (latest) {
    const y = latest.y;
    const n = latest.n;
    const prev = years[years.indexOf(y) - 1];
    const prevLinked = prev && prev.end && near(addDays(prev.end, 1), y.s, 7) ? prev : null;
    // a stub in the year so far: its year-to-date is not the same months as a year earlier
    const regular = [1, 2, 3, 4].every((k) => k > n || !y.quarters[k]?.stub);
    // the four latest quarters when they follow each other: the TTM of a year the formula cannot serve (a stub, a first year)
    const chrono: Array<{ y: FiscalYear; n: number; end: string }> = [];
    years.forEach((year) => { for (let k = 1; k <= 4; k += 1) { const q = year.quarters[k]; if (q && !q.short) chrono.push({ y: year, n: k, end: q.end }); } });
    const at = chrono.findIndex((c) => c.y === y && c.n === n);
    const four = at >= 3 ? chrono.slice(at - 3, at + 1) : [];
    const consecutive = four.length === 4 && four.every((c, i) => i === 0 || (days(four[i - 1].end, c.end) >= QUARTER_GAP.min && days(four[i - 1].end, c.end) <= QUARTER_GAP.max));
    byFormula = !!prevLinked && regular;
    const p = period((r) => {
      if (n === 4) return r.year(y);
      if (r.kind === 'instant' || r.kind === 'perShareInstant' || r.kind === 'shares') return r.quarter(y, n) ?? r.cumFact(y, y.quarters[n] as Quarter);
      if (prevLinked && regular) {
        const full = r.year(prevLinked);
        const ytd = r.cumAt(y, n);
        const ytdBefore = r.cumAt(prevLinked, n);
        return full && ytd && ytdBefore ? { val: full.val + ytd.val - ytdBefore.val, filed: maxFiled(full.filed, ytd.filed) } : null;
      }
      if (!consecutive) return null;
      const parts = four.map((c) => r.quarterForSum(c.y, c.n));
      return parts.every((v) => v !== null) ? { val: parts.reduce((s, v) => s + (v as Value).val, 0), filed: parts.reduce((s, v) => maxFiled(s, (v as Value).filed), '') } : null;
    });
    const q = y.quarters[n] as Quarter;
    ttm.end = q.end;
    ttm.start = addDays(q.end, -364);
    ttm.fiscalYear = y.label;
    ttm.basis = n === 4 ? 'fy' : byFormula ? `fy${prevLinked ? prevLinked.label : ''}+ytd-q${n}` : '4q';
    // no interim quarter in the latest fiscal year: an annual-only filer, its TTM is the fiscal year itself (plan 1.3)
    ttmIsAnnual = n === 4 && !quarterPeriods.some((qp) => qp.y === y && qp.n < 4);
    ttm.filed = p.filed || null;
    ttmReported = p.reported;
    keys.forEach((k) => { ttm[k] = p.values[k]; });
  }

  // data checks (plan 1.8), non-fatal: balance at the TTM date, gross profit, sum of quarters of the latest full fiscal year
  const at = (k: string) => (typeof ttm[k] === 'number' ? (ttm[k] as number) : null);
  const balanceReported = latest ? readers.liabilities.quarter(latest.y, latest.n) !== null : false;
  const equityTotal = at('equity') === null ? null : (at('equity') as number) + (at('minorityInterest') ?? 0);
  const balance = balanceReported && at('liabilities') !== null && equityTotal !== null ? checkPct(at('assets'), (at('liabilities') as number) + equityTotal) : null;
  const gross = ttmReported.grossProfit && ttmReported.revenue && ttmReported.costOfRevenue ? checkPct(at('grossProfit'), (at('revenue') as number) - (at('costOfRevenue') as number)) : null;
  let quarterSum: CheckResult = null;
  for (const y of newestFirst) {
    const full = readers.revenue.year(y) ?? readers.netIncome.year(y);
    if (!full) continue;
    const field = readers.revenue.year(y) ? readers.revenue : readers.netIncome;
    const parts = [1, 2, 3, 4].map((n) => field.quarter(y, n));
    if (parts.every((v) => v !== null)) quarterSum = checkPct(parts.reduce((s, v) => s + (v as Value).val, 0), full.val);
    break;
  }

  // the valuation inputs are kept for fiscal years and TTM only
  FY_TTM_ONLY.forEach((k) => { delete quarters[k]; });

  const units: Record<string, string> = {};
  keys.forEach((k) => { units[k] = kindUnit(SEC_FIELDS[k].kind, currency); });
  return withShareScale({ currency, taxonomy: basis.taxonomy, annualForm: basis.annualForm, ttmIsAnnual, units, fy, quarters, ttm, checks: { balance, grossProfit: gross, quarterSum }, ...(price.length ? { priceBasis: price } : {}) });
}

/** the share counts with an EPS of the same period to check them against */
const SHARE_EPS: Array<[string, string]> = [['sharesDiluted', 'epsDiluted'], ['sharesBasic', 'epsBasic']];
/** the scales a filer may have mistyped its share counts by: in thousands or millions, or that many times too many */
const SHARE_SCALES = [1e6, 1e3, 1e-3, 1e-6];
/** |net income / EPS| within this factor of scale x count counts as that scale */
export const SHARE_SCALE_TOLERANCE = 2;
/** the same for the counts of nearby periods, which also grow and shrink */
const NEARBY_TOLERANCE = 3;
/** the same when the EPS of the period says the scale too */
const NEARBY_TOLERANCE_WITH_EPS = 10;
/** how many nearby proven counts are asked (their median) */
const NEARBY_COUNTS = 5;
/** without an EPS that says the same, a count is restated only next to a proven count at most this many days away */
const NEARBY_DAYS = 400;
/** corrected counts prove their neighbours in the next pass; the passes stop when nothing changes, at the latest here */
const SHARE_SCALE_PASSES = 10;

/** the scale that takes `from` to `to` within the tolerance; 1 = they agree, null = no scale a filer types in */
function scaleBetween(from: number, to: number, tolerance: number): number | null {
  const ratio = to / from;
  for (const scale of [1, ...SHARE_SCALES]) if (ratio >= scale / tolerance && ratio <= scale * tolerance) return scale;
  return null;
}

/** 1000000, 1000, 1, 0.001 or 0.000001: how many shares one unit of `shares` stands for, judged by |net income / EPS| of the same period; null = the EPS cannot tell */
export function shareScale(netIncome: number | null, eps: number | null, shares: number | null): number | null {
  if (netIncome === null || eps === null || shares === null || !(shares > 0) || netIncome === 0 || eps === 0) return null;
  return scaleBetween(shares, Math.abs(netIncome / eps), SHARE_SCALE_TOLERANCE);
}

type ProvenCount = { end: string; count: number };

/** true when a and b are within the factor of each other */
const within = (a: number, b: number, factor: number): boolean => a <= b * factor && b <= a * factor;

/** the scale of one count: its own |net income / EPS| and the proven counts of the nearby periods (see withShareScale) */
function countScale(count: number, end: string, netIncome: number | null, eps: number | null, proven: ProvenCount[]): number {
  const own = shareScale(netIncome, eps, count);
  if (own === 1) return 1;
  const byEps = own !== null && own > 1 ? own : 1;
  const nearest = proven.map((p) => ({ ...p, gap: Math.abs(days(p.end, end)) })).sort((a, b) => a.gap - b.gap).slice(0, NEARBY_COUNTS);
  if (!nearest.length) return byEps;
  const close = nearest.filter((p) => p.gap <= NEARBY_DAYS);
  const before = close.filter((p) => p.end < end)[0], after = close.filter((p) => p.end > end)[0];
  if (nearest.length % 2 === 0) nearest.pop();
  const median = nearest.map((p) => p.count).sort((a, b) => a - b)[(nearest.length - 1) / 2];
  // the EPS says how many times too many: the nearby counts only have to be on the same side
  if (own !== null && own < 1 && within(median, count * own, NEARBY_TOLERANCE_WITH_EPS)) return own;
  const nearby = scaleBetween(count, median, NEARBY_TOLERANCE);
  if (nearby === null) return byEps;
  if (nearby === 1 || nearby === own) return nearby;
  const restated = count * nearby;
  if (nearby < 1) {
    // an EPS that fits no scale still speaks for the count when it is nearer to it than to the restated one
    const implied = netIncome && eps ? Math.abs(netIncome / eps) : null;
    const against = implied !== null && Math.abs(Math.log(implied / count)) < Math.abs(Math.log(implied / restated));
    return close.length && !against ? nearby : byEps;
  }
  // a company can really have had 1000 times fewer shares (before its IPO): too few has to fit between the counts of both sides
  const fits = before && after && restated >= Math.min(before.count, after.count) / SHARE_SCALE_TOLERANCE && restated <= Math.max(before.count, after.count) * SHARE_SCALE_TOLERANCE;
  return fits ? nearby : byEps;
}

/**
 * The layer with mistyped share counts restated to shares: typed in millions or thousands (McDonald's tags 708.3 for 708.3
 * million diluted shares from fiscal 2021 on), or 1000 or 1000000 times too many (F&M Bank tags 3587229000 for 3587229).
 * A count that matches |net income / EPS| of its period is proven and stays. Any other is compared with its EPS and with the
 * median of the nearest proven counts, because the EPS or the net income can be the mistyped number (BioCryst tags an EPS of
 * -940 next to a right count):
 * - the proven counts agree with the count: it stays, whatever the EPS says
 * - they say it is off by a scale: restated when the EPS says the same scale, else only next to a proven count close in time
 * - they say nothing: too few by the EPS is restated, too many stays
 * A TTM count is the one of the period ending at the TTM end and takes its scale. A second pass over the result changes nothing
 */
export function withShareScale(sec: SecFundamentals): SecFundamentals {
  let out = sec;
  for (let pass = 0; pass < SHARE_SCALE_PASSES; pass += 1) {
    const next = shareScalePass(out);
    if (next === out) break;
    out = next;
  }
  return out;
}

function shareScalePass(sec: SecFundamentals): SecFundamentals {
  let changed = false;
  const endOf = (c: Columns, i: number): string => String(c.end?.[i] ?? '');
  const byEps = (c: Columns, sk: string, ek: string): Array<number | null> => {
    const ni = column(c, 'netIncome'), eps = column(c, ek);
    return column(c, sk).map((v, i) => shareScale(ni[i] ?? null, eps[i] ?? null, v));
  };
  const proven: ProvenCount[] = [];
  [sec.fy, sec.quarters].forEach((c) => {
    if (!c) return;
    const found: Record<number, boolean> = {};
    SHARE_EPS.forEach(([sk, ek]) => {
      const counts = column(c, sk);
      byEps(c, sk, ek).forEach((s, i) => {
        if (s !== 1 || found[i] || !endOf(c, i)) return;
        found[i] = true;
        proven.push({ end: endOf(c, i), count: counts[i] as number });
      });
    });
  });
  const scaled = (c: Columns): { cols: Columns; scales: Record<string, number[]> } => {
    const scales: Record<string, number[]> = {};
    if (!c) return { cols: c, scales };
    const cols: Columns = { ...c };
    SHARE_EPS.forEach(([sk, ek]) => {
      if (!Array.isArray(c[sk])) return;
      const ni = column(c, 'netIncome'), eps = column(c, ek);
      scales[sk] = column(c, sk).map((v, i) => (v !== null && v > 0 && endOf(c, i) ? countScale(v, endOf(c, i), ni[i] ?? null, eps[i] ?? null, proven) : 1));
      if (scales[sk].every((s) => s === 1)) return;
      changed = true;
      cols[sk] = c[sk].map((v, i) => (typeof v === 'number' && scales[sk][i] !== 1 ? Math.round(v * scales[sk][i]) : v));
    });
    return { cols, scales };
  };
  const fy = scaled(sec.fy), quarters = scaled(sec.quarters);
  const ttm: TtmValues = { ...(sec.ttm ?? {}) };
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  SHARE_EPS.forEach(([sk, ek]) => {
    const count = num(ttm[sk]);
    if (count === null || !(count > 0) || typeof ttm.end !== 'string') return;
    let scale: number | null = null;
    [{ c: sec.quarters, s: quarters.scales[sk] }, { c: sec.fy, s: fy.scales[sk] }].forEach(({ c, s }) => {
      if (scale !== null || !c || !s) return;
      const i = (c.end ?? []).indexOf(ttm.end as string);
      if (i >= 0 && column(c, sk)[i] === count) scale = s[i];
    });
    const by = scale ?? countScale(count, ttm.end, num(ttm.netIncome), num(ttm[ek]), proven);
    if (by !== 1) { ttm[sk] = Math.round(count * by); changed = true; }
  });
  return changed ? { ...sec, fy: fy.cols, quarters: quarters.cols, ttm } : sec;
}

/**
 * true when a debt tag of the read taxonomies (longTermDebt, the debt helper lines and DEBT_PRESENCE_TAGS) has a nonzero fact of
 * a read form, in any unit, for a period ending on or after `since`: the issuer has debt, even at dates where none is tagged
 */
export function reportsDebt(facts: Json, taxonomies: string[] = TAXONOMIES, since = ''): boolean {
  const helperTags: Record<string, string[]> = HELPER_TAGS;
  const tagsOf = (taxonomy: string): string[] => taxonomy === 'us-gaap'
    ? [...SEC_FIELDS.longTermDebt.tags, ...DEBT_HELPER_KEYS.flatMap((k) => helperTags[k] ?? []), ...(DEBT_PRESENCE_TAGS[taxonomy] ?? [])]
    : [...(SEC_FIELDS.longTermDebt.ifrs ?? []), ...DEBT_HELPER_KEYS.flatMap((k) => HELPER_IFRS[k] ?? []), ...(DEBT_PRESENCE_TAGS[taxonomy] ?? [])];
  return taxonomies.some((taxonomy) => tagsOf(taxonomy).some((tag) => {
    const units = facts?.facts?.[taxonomy]?.[tag]?.units ?? {};
    return Object.keys(units).some((u) => Array.isArray(units[u]) && units[u].some((row: Json) => SEC_FORMS.indexOf(String(row?.form)) >= 0 && typeof row?.val === 'number' && row.val !== 0 && String(row?.end ?? '') >= since));
  }));
}

/** IFRS debt of one period from the helper lines (see HELPER_IFRS); null when none of them is tagged */
export function ifrsDebt(h: (k: string) => number | null): number | null {
  const total = h('borrowings');
  if (total !== null) return total;
  const current = h('borrowingsCurrentCombined') ?? (h('borrowingsCurrentPortion') === null && h('borrowingsShortTerm') === null ? null : (h('borrowingsCurrentPortion') ?? 0) + (h('borrowingsShortTerm') ?? 0));
  const parts = [h('borrowingsNoncurrent'), current, h('bondsNoncurrent'), h('bondsCurrent')].filter((v): v is number => v !== null);
  return parts.length ? parts.reduce((s, v) => s + v, 0) : null;
}

/** Field `key` of the columns as numbers (null for missing) */
export function column(c: Columns | undefined, key: string): Array<number | null> {
  const list = c && Array.isArray(c[key]) ? c[key] : [];
  return list.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
}
