/// <reference lib="esnext" />
/**
 * Amounts of one quarter tagged with the dates of another (review finding ST-22, 2026-12-24). The latest filing of a period wins
 * (latestFiled), so one wrong column in a later filing replaced a correct amount. A difference alone proves nothing, most are
 * restatements. Two shapes are proven, their rows are dropped before anything is read:
 * - replaced: the latest amount of a period is exactly the one of another period, no other filing repeats it, no year-to-date
 *   arithmetic of the tag gives it, and it does give the amount of an earlier filing. The 10-Q of H&R Block (HRB) of 2026-11-09
 *   tags January to March 2026 with -188.5M, its own quarter to September; the 10-Q of May has 847.9M, nine months less six too.
 *   One such quarter proves the quarterly table of that filing: its other quarters the arithmetic contradicts go too, equal or
 *   not, also a fourth quarter only the table of an annual report has (Daily Journal, DJCO: the 10-K of 2019-12-12 has the four quarters of 2018 in
 *   the reverse order). A filing that also changes the year is a restatement and stays (TransUnion, TRU: 2020 in the 10-K of
 *   2022-02-22), as does an amount of a period inside this one (Nakamoto, NAKA: after a reverse merger nine months are the quarter)
 * - carried over: a filing repeats both the year to date and the quarter of the quarter before under its new dates. The 10-Q of
 *   American Electric Power (AEP) of 2023-11-02 tags nine months of 2022 with 1238.9M and the third quarter with 520.8M, the six
 *   months and the second quarter: six months and a quarter that is not zero cannot add up to the six months. No other filing is
 *   needed as a witness, another tag or the rest of the year gives the quarter, or it stays empty
 */
type Row = { start?: string; end?: string; val?: number; form?: string; filed?: string; accn?: string };
/** from, to: the dates as day numbers */
type Period = { from: number; to: number; days: number; rows: Row[]; latest: Row };

const DAY = 86_400_000;
const REPORT = /^(10-K|10-Q|20-F|40-F|6-K)/;
const ANNUAL = /^(10-K|20-F|40-F)/;
const QUARTER = { min: 70, max: 120 };
const YEAR = { min: 340, max: 380 };
/** consecutive periods meet within this many days, and two dates this close are the same date (a 52/53-week year) */
const NEAR_DAYS = 4;
/** sums of rounded amounts agree within this part */
const ROUNDING = 0.002;
/** an equal amount is no chance with this many significant digits: of the same filing, of any filing */
const DIGITS = { filing: 2, any: 4 };
/** a quarter with this many significant digits is no rounding of nothing: 0.1M a quarter may leave a year to date of 0.2M as it is */
const CARRIED_DIGITS = 3;

const near = (a: number, b: number): boolean => Math.abs(a - b) <= NEAR_DAYS;
/** the second period starts right after the first one ends */
const follows = (end: number, start: number): boolean => near(start - 1, end);
const same = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(ROUNDING * Math.max(Math.abs(a), Math.abs(b)), 2);
const digitsOf = (v: number): number => String(Math.abs(v)).replace(/0+$/, '').length;
const valOf = (r: Row): number => r.val as number;
const filedOf = (r: Row): string => String(r.filed ?? '');
const isReport = (r: Row): boolean => REPORT.test(String(r.form));
const isQuarter = (p: Period): boolean => p.days >= QUARTER.min && p.days <= QUARTER.max;

function periodsOf(rows: Row[]): Period[] {
  const byKey = new Map<string, Row[]>();
  rows.forEach((r) => {
    if (!r.start || !r.end || typeof r.val !== 'number' || !Number.isFinite(r.val)) return;
    const key = `${r.start}|${r.end}`;
    const list = byKey.get(key);
    if (list) list.push(r); else byKey.set(key, [r]);
  });
  const out: Period[] = [];
  byKey.forEach((list) => {
    const from = Date.parse(String(list[0].start)) / DAY;
    const to = Date.parse(String(list[0].end)) / DAY;
    const days = to - from;
    if (!(days >= QUARTER.min && days <= YEAR.max)) return;
    const reports = list.filter(isReport);
    if (!reports.length) return;
    out.push({ from, to, days, rows: list, latest: reports.reduce((best, r) => (filedOf(r) >= filedOf(best) ? r : best)) });
  });
  return out;
}

/** the amounts the neighbours of a period give for it: the whole less the part before or after it, and the sum of its two parts */
function arithmetic(p: Period, periods: Period[]): number[] {
  const out: number[] = [];
  const amounts = (o: Period): number[] => Array.from(new Set(o.rows.filter(isReport).map(valOf)));
  const add = (a: Period, b: Period, sign: number) => amounts(a).forEach((x) => amounts(b).forEach((y) => out.push(x + sign * y)));
  periods.forEach((a) => {
    if (a === p) return;
    if (near(a.to, p.to) && a.days > p.days + NEAR_DAYS) periods.forEach((b) => { if (near(b.from, a.from) && follows(b.to, p.from)) add(a, b, -1); });
    if (near(a.from, p.from) && a.days > p.days + NEAR_DAYS) periods.forEach((b) => { if (near(b.to, a.to) && follows(p.to, b.from)) add(a, b, -1); });
    if (near(a.from, p.from) && a.days < p.days - NEAR_DAYS) periods.forEach((b) => { if (near(b.to, p.to) && follows(a.to, b.from)) add(a, b, 1); });
  });
  return out;
}

/** the filing gives a longer period around this one an amount no earlier filing has: a restatement */
function restates(p: Period, accn: string | undefined, periods: Period[]): boolean {
  return periods.some((o) => o.days > p.days + NEAR_DAYS && o.from <= p.from + NEAR_DAYS && o.to >= p.to - NEAR_DAYS && o.rows.some((r) => {
    if (r.accn !== accn) return false;
    const earlier = o.rows.filter((x) => filedOf(x) < filedOf(r));
    return earlier.length > 0 && earlier.every((x) => !same(valOf(x), valOf(r)));
  }));
}

/** the arithmetic gives the amount of an earlier filing for the period and not the latest one, which no other filing repeats */
function contradicted(p: Period, periods: Period[]): boolean {
  const wrong = p.latest;
  const val = valOf(wrong);
  if (p.rows.length < 2 || p.days >= YEAR.min || val === 0) return false;
  const earlier = p.rows.filter((r) => isReport(r) && filedOf(r) < filedOf(wrong) && r.val !== val);
  if (!earlier.length || p.rows.some((r) => r.val === val && r.accn !== wrong.accn)) return false;
  const expected = arithmetic(p, periods);
  return !expected.some((v) => same(v, val)) && earlier.some((r) => expected.some((v) => same(v, valOf(r)))) && !restates(p, wrong.accn, periods);
}

/** the latest amount of the period is the one of another period, before or after it */
function ofAnother(p: Period, periods: Period[]): boolean {
  const wrong = p.latest;
  const digits = digitsOf(valOf(wrong));
  return digits >= DIGITS.filing && periods.some((o) => (o.from >= p.to - NEAR_DAYS || o.to <= p.from + NEAR_DAYS)
    && o.rows.some((r) => r.val === wrong.val && (r.accn === wrong.accn || (digits >= DIGITS.any && filedOf(r) <= filedOf(wrong)))));
}

/** the rows of the latest filings that carry the amounts of other periods (the first shape above) */
function replaced(periods: Period[]): Row[] {
  const suspects = periods.filter((p) => contradicted(p, periods));
  const proven = suspects.filter((p) => ofAnother(p, periods));
  const tables = new Set(proven.filter(isQuarter).map((p) => p.latest.accn));
  /** a quarter nothing but the wrong table of an annual report has, and the arithmetic gives another amount (a 10-Q alone has its own quarter) */
  const alone = (p: Period): boolean => {
    if (!ANNUAL.test(String(p.latest.form)) || p.rows.some((r) => r.accn !== p.latest.accn)) return false;
    const expected = arithmetic(p, periods);
    return expected.length > 0 && !expected.some((v) => same(v, valOf(p.latest)));
  };
  return periods.filter((p) => proven.indexOf(p) >= 0 || (isQuarter(p) && tables.has(p.latest.accn) && (suspects.indexOf(p) >= 0 || alone(p))))
    .flatMap((p) => p.rows.filter((r) => r.accn === p.latest.accn && r.val === p.latest.val));
}

/** the rows of a year to date and its last quarter that repeat the amounts of the quarter before (the second shape above) */
function carriedOver(quarter: Period, periods: Period[]): Row[] {
  const out: Row[] = [];
  const befores = periods.filter((b) => isQuarter(b) && follows(b.to, quarter.from));
  if (!befores.length) return out;
  /** an earlier filing has this amount for the period */
  const known = (p: Period, r: Row): boolean => p.rows.some((x) => x.val === r.val && filedOf(x) < filedOf(r));
  quarter.rows.forEach((q) => {
    if (digitsOf(valOf(q)) < CARRIED_DIGITS || !isReport(q) || !befores.some((b) => known(b, q))) return;
    periods.filter((c) => near(c.to, quarter.to) && c.days > QUARTER.max && c.days < YEAR.min).forEach((c) => c.rows.forEach((y) => {
      if (y.accn !== q.accn) return;
      if (periods.some((s) => near(s.from, c.from) && follows(s.to, quarter.from) && !isQuarter(s) && known(s, y))) out.push(q, y);
    }));
  });
  return out;
}

/** the rows of one tag in one unit without the amounts of another quarter; the same array when there are none */
export function withoutOtherQuarters(rows: Row[]): Row[] {
  const periods = periodsOf(rows);
  const wrong = new Set<Row>(replaced(periods));
  periods.filter(isQuarter).forEach((p) => carriedOver(p, periods).forEach((r) => wrong.add(r)));
  return wrong.size ? rows.filter((r) => !wrong.has(r)) : rows;
}
