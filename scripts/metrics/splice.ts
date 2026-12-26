/// <reference lib="esnext" />
/**
 * Splice of a trimmed Yahoo `max` chart onto the published history (owner answer Q32 a, 2026-12-09). Pure functions, no IO.
 *
 * Yahoo sometimes drops the oldest bars of a stock for good (SENEA: the chart starts 1998-06-03, the published history
 * 1995-09-29). Such a stock used to fail every run and stay frozen. Now the published rows before the fresh start are kept and
 * the fresh series is appended to them:
 * - common days: published rows whose date is also a fresh bar (the published history is month-end rows plus the daily
 *   rows of its last 31 days, so every published row is a trading day of the fresh chart)
 * - at least SPLICE_MIN_COMMON common days, else no splice (null): a chart of a few bars says nothing about the old rows
 * - the ratio fresh / published of Close and of Adj Close on every common day: a split or a dividend since the published rows
 *   were stored re-adjusts Yahoo's whole old series by one factor, so the kept rows are rescaled by it; ratios that spread
 *   mean another series (a ticker reused, a broken feed): null. Yahoo also corrects single old bars (SENEA: 3 of 363), so up to
 *   SPLICE_MAX_ODD of the common days may be more than SPLICE_RATIO_TOLERANCE away from the median ratio
 * - the fresh values are rounded like the published ones (4 decimals) before the ratio, so unchanged data gives exactly 1 on
 *   every day, and a ratio within SPLICE_RATIO_SNAP of 1 is 1: a rerun on the same data changes nothing
 * - Yahoo stores a bar before a split rounded to a cent and scales it by the later splits, so a price of 0.0825 before a 1:30
 *   split is 2.4, not 2.475 (TOVX): a close may differ by half a cent of its price on that day (at most SPLICE_MAX_TICK)
 * - close ratios on flat steps are splits Yahoo lost (lostSteps): CBSH pays 5% in stock every year and nine of these years are
 *   missing in the fresh chart (2026-12-25), so its series falls 5% on each of these days. The published rows have them (checked
 *   against stockanalysis.com for CBSH and VABK), so the fresh days before such a step are divided by it. A step that
 *   a split of the fresh chart explains is the fresh chart's own correction and stays
 */

/** adjClose null: an adjusted close of 0 or below in the fresh chart (parseChart), never a published row */
export type SpliceDay = { date: string; close: number; adjClose: number | null; volume: number };
export type SpliceSplit = { date: string; ratio: number };
/** the fresh closes from the previous step (or the start) up to and including `until` are divided by `divisor` */
export type LostStep = { until: string; divisor: number };
export type Splice = { days: SpliceDay[]; kept: number; common: number; closeRatio: number; adjRatio: number; lost: LostStep[] };

export const SPLICE_MIN_COMMON = 20;
export const SPLICE_RATIO_TOLERANCE = 0.01;
export const SPLICE_MAX_ODD = 0.05;
export const SPLICE_RATIO_SNAP = 1e-4;
export const SPLICE_MAX_TICK = 0.1;
/** a step: at least so many common days in a row on one new level, equal within SPLICE_FLAT */
export const SPLICE_STEP_DAYS = 3;
export const SPLICE_FLAT = 0.002;
/** the share of the common days that lie within SPLICE_FLAT of their level: steps are flat, another series drifts */
export const SPLICE_MIN_FLAT = 0.75;

const positive = (value: number | null): value is number => value !== null && Number.isFinite(value) && value > 0;
/** the rounding of the published history pages (Close and Adj Close with 4 decimals) */
const published4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/** Median of a non-empty list */
function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The median factor of the common days, or null when more than SPLICE_MAX_ODD of them do not agree with it */
function commonRatio(ratios: number[], tolerances?: number[]): number | null {
  const ratio = median(ratios);
  const odd = ratios.filter((r, i) => !near(r, ratio, tolerances?.[i])).length;
  if (!positive(ratio) || odd > ratios.length * SPLICE_MAX_ODD) return null;
  return snap(ratio);
}

const near = (a: number, b: number, tolerance = SPLICE_RATIO_TOLERANCE): boolean => Math.abs(a / b - 1) <= tolerance;
const snap = (ratio: number): number => (Math.abs(ratio - 1) < SPLICE_RATIO_SNAP ? 1 : ratio);

/** SPLICE_RATIO_TOLERANCE, or half a cent of the unadjusted price of that day when it is more */
function tickTolerance(day: SpliceDay, splits: SpliceSplit[]): number {
  let price = day.close;
  for (const split of splits) if (split.date > day.date) price *= split.ratio;
  return Math.max(SPLICE_RATIO_TOLERANCE, Math.min(SPLICE_MAX_TICK, (0.005 / price) * 1.001));
}

type Common = { date: string; close: number; adj: number; tolerance: number };
type Level = { from: number; to: number; ratio: number };

/** The flat levels of the close ratios, oldest first, or null when the ratios are not flat steps */
function ratioLevels(common: Common[]): Level[] | null {
  const levels: Level[] = [];
  const flatAt = (i: number): boolean => {
    const next = common.slice(i, i + SPLICE_STEP_DAYS);
    return next.length === SPLICE_STEP_DAYS && next.every((d) => near(d.close, next[0].close, SPLICE_FLAT));
  };
  if (!flatAt(0)) return null;
  let start = 0;
  const close = (to: number): void => { levels.push({ from: start, to, ratio: snap(median(common.slice(start, to).map((d) => d.close))) }); start = to; };
  for (let i = 1; i < common.length; i += 1) {
    const level = common[start].close;
    const rest = common.slice(i, i + SPLICE_STEP_DAYS);
    if (rest.some((d) => near(d.close, level, d.tolerance))) continue;
    // the last days may be fewer than SPLICE_STEP_DAYS when they are on ratio 1: the split was on one of the last days (VABK)
    const last = rest.length < SPLICE_STEP_DAYS && rest.every((d) => near(d.close, 1, SPLICE_FLAT));
    if (flatAt(i) || last) close(i);
  }
  close(common.length);
  let odd = 0;
  let flat = 0;
  for (const level of levels) for (const day of common.slice(level.from, level.to)) {
    if (!near(day.close, level.ratio, day.tolerance)) odd += 1;
    if (near(day.close, level.ratio, SPLICE_FLAT)) flat += 1;
  }
  return odd > common.length * SPLICE_MAX_ODD || flat < common.length * SPLICE_MIN_FLAT ? null : levels;
}

/** The last fresh day before a lost split of `ratio` between two common days: the day after it fell the most like that split */
function stepDay(fresh: SpliceDay[], from: string, to: string, ratio: number): string {
  let until = from;
  let best = Infinity;
  for (let i = 1; i < fresh.length; i += 1) {
    if (fresh[i].date <= from || fresh[i].date > to) continue;
    const move = Math.log(fresh[i].close / fresh[i - 1].close);
    const cost = Math.abs(move + Math.log(ratio)) - Math.abs(move);
    if (cost < best) { best = cost; until = fresh[i - 1].date; }
  }
  return until;
}

/** The divisors of the fresh closes, oldest first (the days after the last one are right), or null when the end does not join */
function lostSteps(common: Common[], levels: Level[], fresh: SpliceDay[], splits: SpliceSplit[], publishedEnd: string): LostStep[] | null {
  const between = (from: string, to: string): number => splits.reduce((all, s) => (s.date > from && s.date <= to ? all / s.ratio : all), 1);
  const newest = levels[levels.length - 1].ratio;
  const since = between(publishedEnd, '9999'); // the splits since the rows were published rescale the whole fresh series
  if (since !== 1 && !near(newest, 1) && !near(newest, since)) return null;
  let divisor = since !== 1 && near(newest, since) ? 1 : newest;
  const lost: LostStep[] = divisor === 1 ? [] : [{ until: publishedEnd, divisor }];
  for (let i = levels.length - 1; i > 0; i -= 1) {
    const step = levels[i - 1].ratio / levels[i].ratio;
    const from = common[levels[i].from - 1].date;
    const to = common[levels[i].from].date;
    if (near(step, between(from, to))) continue; // the fresh chart has a split here that the published rows did not have
    divisor = snap(divisor * step);
    lost.unshift({ until: stepDay(fresh, from, to, step), divisor });
  }
  return lost;
}

/** What the fresh values of a date are divided by: 1 after the last lost step */
export function lostDivisor(lost: LostStep[], date: string): number {
  return lost.find((step) => date <= step.until)?.divisor ?? 1;
}

/**
 * The published rows before the first fresh bar, rescaled, followed by the fresh series without its lost splits; null when there
 * is nothing to keep, fewer than SPLICE_MIN_COMMON common days or ratios that disagree. Both inputs are oldest first; splits:
 * the ones of the fresh chart
 */
export function spliceHistory(published: SpliceDay[], fresh: SpliceDay[], splits: SpliceSplit[] = []): Splice | null {
  if (!published.length || !fresh.length) return null;
  const start = fresh[0].date;
  const head = published.filter((d) => d.date < start);
  if (!head.length) return null;
  const byDate = new Map<string, SpliceDay>();
  for (const day of fresh) byDate.set(day.date, day);
  const common: Common[] = [];
  for (const old of published) {
    const now = old.date >= start ? byDate.get(old.date) : undefined;
    if (!now || !positive(old.close) || !positive(old.adjClose) || !positive(now.close) || !positive(now.adjClose)) continue;
    common.push({ date: old.date, close: published4(now.close) / old.close, adj: published4(now.adjClose) / old.adjClose, tolerance: tickTolerance(now, splits) });
  }
  if (common.length < SPLICE_MIN_COMMON) return null;
  const tolerances = common.map((d) => d.tolerance);
  let closeRatio = commonRatio(common.map((d) => d.close), tolerances);
  let adjRatio: number | null;
  let lost: LostStep[] = [];
  if (closeRatio !== null) adjRatio = commonRatio(common.map((d) => d.adj), tolerances);
  else {
    const levels = ratioLevels(common);
    const steps = levels && lostSteps(common, levels, fresh, splits, published[published.length - 1].date);
    if (!levels || !steps) return null;
    lost = steps;
    const oldest = lostDivisor(lost, start);
    closeRatio = snap(levels[0].ratio / oldest);
    // the lost splits and dividends move the adjusted closes over the years: only the oldest days say how the kept rows join
    adjRatio = commonRatio(common.slice(0, Math.min(levels[0].to, SPLICE_MIN_COMMON)).map((d) => d.adj));
    if (adjRatio !== null) adjRatio = snap(adjRatio / oldest);
  }
  if (closeRatio === null || adjRatio === null) return null;
  const [closeBy, adjBy] = [closeRatio, adjRatio];
  const kept = head.map((d) => ({ date: d.date, close: d.close * closeBy, adjClose: d.adjClose === null ? null : d.adjClose * adjBy, volume: d.volume }));
  const days = !lost.length ? fresh : fresh.map((d) => {
    const by = lostDivisor(lost, d.date);
    return by === 1 ? d : { ...d, close: d.close / by, adjClose: d.adjClose === null ? null : d.adjClose / by };
  });
  return { days: kept.concat(days), kept: kept.length, common: common.length, closeRatio, adjRatio, lost };
}

/** Published history page rows (`Date`, `Close`, `Adj Close`, `Volume` as strings) as days, oldest first; bad rows are left out */
export function publishedDays(rows: unknown[]): SpliceDay[] {
  const out: SpliceDay[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const date = typeof r.Date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.Date) ? r.Date : null;
    const close = Number(r.Close);
    const adjClose = Number(r['Adj Close']);
    const volume = Number(r.Volume);
    if (!date || !positive(close) || !positive(adjClose)) continue;
    if (out.length && out[out.length - 1].date >= date) continue; // pages are oldest first: a repeated or older date is skipped
    out.push({ date, close, adjClose, volume: Number.isFinite(volume) ? volume : 0 });
  }
  return out;
}
