/// <reference lib="esnext" />
/**
 * Valuation against the company's own history (the owner's rule of 2026-12-11): a multiple above its absolute bound is still fine
 * when the company was always that expensive, or when the multiple falls while the business grows; it is rejected when today is
 * well above the company's own median and most of its own months. Pure: no fs, no DOM, no clock. The updater builds the monthly
 * series and publishes the statistics (scripts/metrics/own-history.ts), the buy criteria read them back through verdictFromMetrics
 */

export type Num = number | null;
export type MonthValue = { date: string; value: number };
/** what one multiple looks like inside its own monthly series */
export type OwnHistoryStats = {
  months: number;          // monthly values in the window
  current: number;         // today's multiple
  pct: number;             // share of the months strictly below today, 0-100
  median: number;          // median of the months
  vsMedian: number;        // today / median
  expensiveShare: number;  // share of the months above the bound, 0-100
  trend: Num;              // change of the multiple a year in %, least squares on ln(value); negative = the multiple fell
};
export const OWN_HISTORY_VERDICTS = ['notExpensive', 'expensiveDerating', 'alwaysExpensive', 'expensiveUnclear', 'aboveOwnHistory', 'notEnoughHistory'] as const;
export type OwnHistoryVerdict = (typeof OWN_HISTORY_VERDICTS)[number];
export type OwnHistoryRules = {
  bound: number;             // above it the multiple is "expensive" in absolute terms
  alwaysShareMin: number;    // always expensive: at least this share of the months above the bound
  alwaysVsMedianMax: number; // ... and today not above this multiple of its own median
  deratingTrendMax: number;  // falling: the trend at or below this (% a year)
  deratingPctMax: number;    // ... and today in the lower part of its own months
  growthMin: number;         // growing: the 5 year growth of the multiple's own denominator, % a year
  rejectVsMedianMin: number; // above own history: today at or above this multiple of its own median
  rejectPctMin: number;      // ... and above this share of its own months
};
/** the window of the published statistics: 10 years of month ends, at least 96 of them with a value (the same share as 48 of 60) */
export const OWN_HISTORY_WINDOW = { years: 10, minMonths: 96 };
export const OWN_HISTORY_DEFAULTS = { alwaysShareMin: 75, alwaysVsMedianMax: 1.15, deratingTrendMax: -3, deratingPctMax: 50, growthMin: 10, rejectVsMedianMin: 1.3, rejectPctMin: 80 };
export const EXPENSIVE_BOUNDS: Record<string, number> = { pe: 25, pFcf: 25, evEbit: 20, evSales: 5 };
export const rulesOf = (kind: string): OwnHistoryRules => ({ bound: EXPENSIVE_BOUNDS[kind], ...OWN_HISTORY_DEFAULTS });

const DAY = 86_400_000;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const ms = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

export function median(values: number[]): number {
  const s = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Change a year in % of a positive monthly series: least squares slope of ln(value) over the years since the first point; null under 2 points or without a time span */
export function logTrend(values: MonthValue[]): Num {
  const pts = values.filter((v) => v.value > 0);
  if (pts.length < 2) return null;
  const t0 = ms(pts[0].date);
  const xs = pts.map((p) => (ms(p.date) - t0) / (365.25 * DAY));
  const ys = pts.map((p) => Math.log(p.value));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) * (x - mx); });
  return den > 0 ? r2((Math.exp(num / den) - 1) * 100) : null;
}

/** null when the window holds fewer than `minMonths` values or today's multiple is not positive */
export function ownHistoryStats(values: MonthValue[], current: Num, bound: number, minMonths: number): OwnHistoryStats | null {
  if (current === null || !(current > 0) || values.length < minMonths || values.length === 0) return null;
  const vs = values.map((v) => v.value);
  const med = median(vs);
  return {
    months: vs.length,
    current: r2(current),
    pct: r2((vs.filter((v) => v < current).length / vs.length) * 100),
    median: r2(med),
    vsMedian: r2(current / med),
    expensiveShare: r2((vs.filter((v) => v > bound).length / vs.length) * 100),
    trend: logTrend(values),
  };
}

/** The owner's rule, first match wins. `growth` = 5 year growth a year of the multiple's own denominator (EPS, FCF per share) */
export function ownHistoryVerdict(current: Num, stats: OwnHistoryStats | null, growth: Num, rules: OwnHistoryRules): OwnHistoryVerdict {
  if (current === null || !(current > 0)) return 'notEnoughHistory';
  if (current <= rules.bound) return 'notExpensive';
  if (!stats) return 'notEnoughHistory';
  if (stats.vsMedian >= rules.rejectVsMedianMin && stats.pct >= rules.rejectPctMin) return 'aboveOwnHistory';
  if (stats.trend !== null && stats.trend <= rules.deratingTrendMax && stats.pct <= rules.deratingPctMax && growth !== null && growth >= rules.growthMin) return 'expensiveDerating';
  if (stats.expensiveShare >= rules.alwaysShareMin && stats.vsMedian <= rules.alwaysVsMedianMax) return 'alwaysExpensive';
  return 'expensiveUnclear';
}

const BADNESS: Record<OwnHistoryVerdict, number> = { notExpensive: 0, expensiveDerating: 1, alwaysExpensive: 2, expensiveUnclear: 3, aboveOwnHistory: 4, notEnoughHistory: -1 };
/** The worst verdict of the judged multiples; notEnoughHistory only when none is judged */
export function combineVerdicts(list: OwnHistoryVerdict[]): OwnHistoryVerdict {
  let worst: OwnHistoryVerdict = 'notEnoughHistory';
  list.forEach((v) => { if (BADNESS[v] > BADNESS[worst]) worst = v; });
  return worst;
}

/** The integer of a verdict in the buy criteria scale; null = no data */
export function verdictScore(v: OwnHistoryVerdict): Num {
  return v === 'notExpensive' ? 2 : v === 'expensiveDerating' ? 1 : v === 'alwaysExpensive' ? 0 : v === 'expensiveUnclear' ? -1 : v === 'aboveOwnHistory' ? -3 : null;
}

/**
 * The verdict of one multiple from the published feed keys of a row: `<kind>Own` (today's multiple on the SEC 12-month sum) and
 * `<kind>Pct10y`, `<kind>VsMedian10y`, `<kind>ExpensiveShare10y`, `<kind>Trend10y`; the statistics are absent (null) when the
 * window holds too few months. The published values are rounded to 2 decimals and the verdict is defined on them
 */
export function verdictFromMetrics(kind: 'pe' | 'pFcf', m: Record<string, unknown>, growth: Num): OwnHistoryVerdict {
  const n = (k: string): Num => { const v = m[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
  const current = n(`${kind}Own`);
  const pct = n(`${kind}Pct10y`), vsMedian = n(`${kind}VsMedian10y`), expensiveShare = n(`${kind}ExpensiveShare10y`);
  const stats: OwnHistoryStats | null = current === null || pct === null || vsMedian === null || expensiveShare === null ? null
    : { months: OWN_HISTORY_WINDOW.minMonths, current, pct, median: vsMedian > 0 ? r2(current / vsMedian) : current, vsMedian, expensiveShare, trend: n(`${kind}Trend10y`) };
  return ownHistoryVerdict(current, stats, growth, rulesOf(kind));
}
