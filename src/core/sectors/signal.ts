/// <reference lib="esnext" />
/**
 * Signals of one group from its stored points. Every function takes an anchor point and reads only points dated before it, so an
 * anchor in the past shows what was knowable then: the view of 2022-12 from today's document equals the view a run of 2022-12 gave.
 * - percentile of the anchor's earnings yield in the group's own history (0 = the cheapest of the window): the 10 years before the
 *   anchor, points of one method with enough coverage, at least minPointsForPercentile of them. No absolute P/E level is ever cheap
 * - earnings badge: the 1-year growth of the summed TTM earnings in the top or bottom fifth of its own history
 * - lookbacks: the latest stored point on or before anchor - period, at most lookbackMaxDriftDays older, with its actual date
 * - relative P/E against an index (group P/E / index P/E on the same date) with its own percentile under the same rules: when every
 *   multiple moves together it stays put, so it compares like with like through a market-wide rerating
 * - a P/E change split into a price part and an earnings part; an index drawdown with the -10% ladder
 */
import { daysBetween, monthEnd, shiftBack } from './dates';
import type { Close, Drawdown, EarningsBadge, ForwardSignal, Lookback, Percentile, Range, Relative, SectorPoint, SectorsConfig, Split, Verdict, View } from './types';

export type Series = { monthly: SectorPoint[]; weekly?: SectorPoint[] };
/** An index to compare with: its stored points and its point on the anchor's date (today's point or the month-end row) */
export type Benchmark = { series: Series; anchor: SectorPoint };

const round = (value: number, digits: number): number => { const k = Math.pow(10, digits); return Math.round(value * k) / k; };

/** Enough of the group's cap is counted for the point to speak for the group */
export const isCovered = (point: SectorPoint, config: SectorsConfig): boolean => point.coverage >= config.minCoverage;

/** Share of `values` below `value` (ties count half), 0-100 */
export function rankPct(values: number[], value: number): number {
  let below = 0;
  for (const v of values) below += v < value ? 1 : v === value ? 0.5 : 0;
  return (100 * below) / values.length;
}

export function verdictOf(percentile: number, config: SectorsConfig): Verdict {
  return percentile <= config.cheapPct ? 'cheap' : percentile >= config.expensivePct ? 'expensive' : 'normal';
}

/** Month-end points the anchor is ranked against: before the anchor, inside the window, the anchor's method, covered, with a yield */
export function windowOf(monthly: SectorPoint[], anchor: SectorPoint, config: SectorsConfig): SectorPoint[] {
  const from = shiftBack(anchor.date, `${config.percentileWindowYears}Y`);
  return monthly.filter((p) => p.date < anchor.date && p.date >= from && p.method === anchor.method && p.earningsYield != null && isCovered(p, config));
}

export function percentileAt(monthly: SectorPoint[], anchor: SectorPoint, config: SectorsConfig): Percentile {
  const history = windowOf(monthly, anchor, config);
  const base = { n: history.length, from: history.length ? history[0].date : null, annualShare: history.length ? round(history.filter((p) => p.basis === 'annual').length / history.length, 3) : 0 };
  if (anchor.earningsYield == null || !isCovered(anchor, config)) return { status: 'none', value: null, verdict: null, ...base };
  if (history.length < config.minPointsForPercentile) return { status: 'short', value: null, verdict: null, ...base };
  // a higher yield is cheaper: the percentile is the share of the window that was cheaper than the anchor
  const value = round(100 - rankPct(history.map((p) => p.earningsYield as number), anchor.earningsYield), 1);
  return { status: 'ok', value, verdict: verdictOf(value, config), ...base };
}

/** Group P/E / index P/E; null without a positive P/E on either side */
export const relativePe = (point: SectorPoint, index: SectorPoint): number | null =>
  point.pe != null && index.pe != null && index.pe > 0 ? round(point.pe / index.pe, 3) : null;

export function relativeAt(series: Series, anchor: SectorPoint, benchmark: Benchmark, config: SectorsConfig): Relative {
  const indexOn: Record<string, SectorPoint> = {};
  (benchmark.series.weekly ?? []).concat(benchmark.series.monthly).forEach((p) => { if (p.date < anchor.date && p.method === anchor.method && isCovered(p, config)) indexOn[p.date] = p; });
  const ratioOn = (p: SectorPoint): number | null => (indexOn[p.date] ? relativePe(p, indexOn[p.date]) : null);
  const used: SectorPoint[] = [];
  const ratios: number[] = [];
  for (const p of windowOf(series.monthly, anchor, config)) {
    const r = ratioOn(p);
    if (r != null) { used.push(p); ratios.push(r); }
  }
  const sameDay = benchmark.anchor.date === anchor.date && benchmark.anchor.method === anchor.method && isCovered(benchmark.anchor, config) && isCovered(anchor, config);
  const ratio = sameDay ? relativePe(anchor, benchmark.anchor) : null;
  const base = { n: used.length, from: used.length ? used[0].date : null, annualShare: used.length ? round(used.filter((p) => p.basis === 'annual').length / used.length, 3) : 0 };
  let percentile: Percentile;
  if (ratio == null) percentile = { status: 'none', value: null, verdict: null, ...base };
  else if (used.length < config.minPointsForPercentile) percentile = { status: 'short', value: null, verdict: null, ...base };
  else { const value = round(rankPct(ratios, ratio), 1); percentile = { status: 'ok', value, verdict: verdictOf(value, config), ...base }; }
  const points: Record<string, number | null> = {};
  for (const period of config.lookbacks) {
    const then = lookbackAt(series, anchor, period, config);
    points[period] = then ? ratioOn(then.point) : null;
  }
  return { ratio, percentile, points };
}

/** Min, median and max of the positive P/Es of the window */
export function rangeAt(monthly: SectorPoint[], anchor: SectorPoint, config: SectorsConfig): Range | null {
  const history = windowOf(monthly, anchor, config).filter((p) => p.pe != null);
  if (!history.length) return null;
  const pes = history.map((p) => p.pe as number).sort((a, b) => a - b);
  const mid = pes.length >> 1;
  return { min: pes[0], median: pes.length % 2 ? pes[mid] : round((pes[mid - 1] + pes[mid]) / 2, 2), max: pes[pes.length - 1], n: pes.length, from: history[0].date, to: history[history.length - 1].date };
}

/** The latest point on or before `target`, unless it is more than `lookbackMaxDriftDays` older. `points` are sorted by date */
export function findPoint(points: SectorPoint[], target: string, config: SectorsConfig): SectorPoint | null {
  let found: SectorPoint | null = null;
  for (const p of points) { if (p.date > target) break; found = p; }
  return found && daysBetween(found.date, target) <= config.lookbackMaxDriftDays ? found : null;
}

/** Monthly and weekly points before the anchor in date order; a date stored in both is taken from the monthly row */
function poolBefore(series: Series, anchor: SectorPoint): SectorPoint[] {
  const byDate: Record<string, SectorPoint> = {};
  (series.weekly ?? []).concat(series.monthly).forEach((p) => { if (p.date < anchor.date) byDate[p.date] = p; });
  return Object.keys(byDate).sort().map((d) => byDate[d]);
}

export function lookbackAt(series: Series, anchor: SectorPoint, period: string, config: SectorsConfig): Lookback | null {
  const target = shiftBack(anchor.date, period);
  const point = findPoint(poolBefore(series, anchor), target, config);
  return point && isCovered(point, config) ? { period, target, exact: point.date === target, point } : null;
}

/** Price and earnings parts of the P/E change between two points of one group */
export function splitChange(from: SectorPoint, to: SectorPoint): Split {
  const pct = (a: number, b: number): number => round((b / a - 1) * 100, 2);
  const ok = from.cap > 0 && to.cap > 0;
  const earningsOk = from.netIncome > 0 && to.netIncome > 0;
  return {
    from: from.date,
    to: to.date,
    peChangePct: from.pe != null && to.pe != null ? pct(from.pe, to.pe) : null,
    priceChangePct: ok ? pct(from.cap, to.cap) : null,
    earningsChangePct: earningsOk ? pct(from.netIncome, to.netIncome) : null,
    pricePart: ok && earningsOk ? round(Math.log(to.cap / from.cap), 4) : null,
    earningsPart: ok && earningsOk ? round(-Math.log(to.netIncome / from.netIncome), 4) : null,
  };
}

/** Growth of the summed TTM earnings of `point` over `period`, percent; null without a covered point then or with earnings then at or below zero */
export function earningsGrowth(pool: SectorPoint[], point: SectorPoint, period: string, config: SectorsConfig): number | null {
  const then = findPoint(pool, shiftBack(point.date, period), config);
  if (!then || !isCovered(then, config) || !isCovered(point, config) || !(then.netIncome > 0)) return null;
  return round((point.netIncome / then.netIncome - 1) * 100, 2);
}

export function earningsBadgeAt(monthly: SectorPoint[], anchor: SectorPoint, config: SectorsConfig): EarningsBadge {
  const before = monthly.filter((p) => p.date < anchor.date && p.method === anchor.method);
  const growth1y = earningsGrowth(before, anchor, '1Y', config);
  const growth3y = earningsGrowth(before, anchor, '3Y', config);
  const history: number[] = [];
  for (const p of windowOf(monthly, anchor, config)) {
    const g = earningsGrowth(before, p, '1Y', config);
    if (g != null) history.push(g);
  }
  if (growth1y == null || history.length < config.minPointsForPercentile) return { growth1y, growth3y, percentile: null, badge: null };
  const percentile = round(rankPct(history, growth1y), 1);
  return { growth1y, growth3y, percentile, badge: percentile >= config.earningsBadgePct[1] ? 'peak' : percentile <= config.earningsBadgePct[0] ? 'depressed' : null };
}

/** Forward P/E is recorded, never rebuilt: its change needs forwardMinWeeksForChange of own records, its percentile forwardMinWeeksForPercentile */
export function forwardAt(series: Series, anchor: SectorPoint, config: SectorsConfig): ForwardSignal {
  const pool = poolBefore(series, anchor).filter((p) => p.forwardPe != null && p.forwardPe > 0);
  if (!pool.length || anchor.forwardPe == null || !(anchor.forwardPe > 0)) return { weeks: 0, changePct: null, percentile: null };
  const weeks = Math.floor(daysBetween(pool[0].date, anchor.date) / 7);
  const then = weeks >= config.forwardMinWeeksForChange ? findPoint(pool, shiftBack(anchor.date, '1Y'), config) : null;
  const monthly = series.monthly.filter((p) => p.date < anchor.date && p.forwardPe != null && p.forwardPe > 0 && p.date >= shiftBack(anchor.date, `${config.percentileWindowYears}Y`));
  return {
    weeks,
    changePct: then ? round((anchor.forwardPe / (then.forwardPe as number) - 1) * 100, 2) : null,
    percentile: weeks >= config.forwardMinWeeksForPercentile && monthly.length ? round(rankPct(monthly.map((p) => p.forwardPe as number), anchor.forwardPe), 1) : null,
  };
}

/** Everything shown for a group at an anchor: a stored month-end, or today's point */
export function viewAt(series: Series, anchor: SectorPoint, config: SectorsConfig, benchmarks: Record<string, Benchmark> = {}): View {
  const relative: Record<string, Relative> = {};
  for (const id of Object.keys(benchmarks)) relative[id] = relativeAt(series, anchor, benchmarks[id], config);
  const points: Record<string, Lookback | null> = {};
  for (const period of config.lookbacks) points[period] = lookbackAt(series, anchor, period, config);
  const changes: Record<string, Split | null> = {};
  for (const period of config.changePeriods) {
    const then = lookbackAt(series, anchor, period, config);
    changes[period] = then ? splitChange(then.point, anchor) : null;
  }
  return {
    anchor,
    percentile: percentileAt(series.monthly, anchor, config),
    range: rangeAt(series.monthly, anchor, config),
    earnings: earningsBadgeAt(series.monthly, anchor, config),
    points,
    changes,
    forward: forwardAt(series, anchor, config),
    relative,
  };
}

/** The fall of `last` from `high` and the rungs of the buy ladder (one rung every `drawdownStepPct`) */
function drawdownFrom(high: Close, last: Close, config: SectorsConfig): Drawdown {
  const pct = round((last.c / high.c - 1) * 100, 2);
  const step = config.drawdownStepPct;
  const reachedSteps = Math.floor((-pct + 1e-9) / step);
  const rungs: number[] = [];
  for (let i = 1; i <= Math.max(3, reachedSteps + 1); i++) rungs.push(-i * step);
  return { high: high.c, highDate: high.d, last: last.c, lastDate: last.d, pct, rungs, reached: reachedSteps > 0 ? -reachedSteps * step : null };
}

/** Fall of the last close from the highest close, and the rungs of the buy ladder (one rung every `drawdownStepPct`) */
export function drawdownOf(closes: Close[], config: SectorsConfig): Drawdown | null {
  if (!closes.length) return null;
  let high = closes[0];
  for (const c of closes) if (c.c > high.c) high = c;
  return drawdownFrom(high, closes[closes.length - 1], config);
}

/**
 * The drawdown as of the end of each month in one pass: the same as drawdownOf of the closes up to the month's last day. A month
 * the history does not reach (the last close on or before its last day is more than 10 days older) has no entry. `closes` ascending
 */
export function drawdownsByMonth(closes: Close[], months: string[], config: SectorsConfig): Record<string, Drawdown> {
  const out: Record<string, Drawdown> = {};
  const wanted = months.filter((m, i) => months.indexOf(m) === i).sort();
  let at = 0;
  let high: Close | null = null;
  let last: Close | null = null;
  for (const month of wanted) {
    const lastDay = monthEnd(Number(month.slice(0, 4)), Number(month.slice(5, 7)));
    while (at < closes.length && closes[at].d <= lastDay) {
      const c = closes[at++];
      if (!high || c.c > high.c) high = c;
      last = c;
    }
    if (high && last && daysBetween(last.d, lastDay) <= 10) out[month] = drawdownFrom(high, last, config);
  }
  return out;
}
