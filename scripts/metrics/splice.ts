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
 */

/** adjClose null: an adjusted close of 0 or below in the fresh chart (parseChart), never a published row */
export type SpliceDay = { date: string; close: number; adjClose: number | null; volume: number };
export type Splice = { days: SpliceDay[]; kept: number; common: number; closeRatio: number; adjRatio: number };

export const SPLICE_MIN_COMMON = 20;
export const SPLICE_RATIO_TOLERANCE = 0.01;
export const SPLICE_MAX_ODD = 0.05;
export const SPLICE_RATIO_SNAP = 1e-4;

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
function commonRatio(ratios: number[]): number | null {
  const ratio = median(ratios);
  const odd = ratios.filter((r) => Math.abs(r / ratio - 1) > SPLICE_RATIO_TOLERANCE).length;
  if (!positive(ratio) || odd > ratios.length * SPLICE_MAX_ODD) return null;
  return Math.abs(ratio - 1) < SPLICE_RATIO_SNAP ? 1 : ratio;
}

/**
 * The published rows before the first fresh bar, rescaled, followed by the fresh series; null when there is nothing to keep,
 * fewer than SPLICE_MIN_COMMON common days or ratios that disagree. Both inputs are oldest first
 */
export function spliceHistory(published: SpliceDay[], fresh: SpliceDay[]): Splice | null {
  if (!published.length || !fresh.length) return null;
  const start = fresh[0].date;
  const head = published.filter((d) => d.date < start);
  if (!head.length) return null;
  const byDate = new Map<string, SpliceDay>();
  for (const day of fresh) byDate.set(day.date, day);
  const closeRatios: number[] = [];
  const adjRatios: number[] = [];
  for (const old of published) {
    const now = old.date >= start ? byDate.get(old.date) : undefined;
    if (!now || !positive(old.close) || !positive(old.adjClose) || !positive(now.close) || !positive(now.adjClose)) continue;
    closeRatios.push(published4(now.close) / old.close);
    adjRatios.push(published4(now.adjClose) / old.adjClose);
  }
  if (closeRatios.length < SPLICE_MIN_COMMON) return null;
  const closeRatio = commonRatio(closeRatios);
  const adjRatio = commonRatio(adjRatios);
  if (closeRatio === null || adjRatio === null) return null;
  const kept = head.map((d) => ({ date: d.date, close: d.close * closeRatio, adjClose: d.adjClose === null ? null : d.adjClose * adjRatio, volume: d.volume }));
  return { days: kept.concat(fresh), kept: kept.length, common: closeRatios.length, closeRatio, adjRatio };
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
