/// <reference lib="esnext" />
/**
 * One share unit for a daily series. Yahoo leaves the closes before some reverse splits in the old unit (DHY: the 1:10 split of
 * 2026-09-30 restated the bars of 2026 only, so the close goes from 2.00 to 20.10 on 2026-01-02), and then the 52-week range, the
 * all-time high, the candles and the charts mix two units. Pure functions, no IO.
 *
 * - a day breaks the unit (unitStart) when its close is UNIT_BREAK times the close before; UNIT_BREAK_SPLIT times is enough when
 *   the chart lists a reverse split of about that size near it or in the year after it, or when the volume fell to a
 *   UNIT_VOLUME_FALL-th or less and is worth less than REAL_DAY_USD (MTEK, ZYN: the volume is in the new unit too; TOP on
 *   2023-04-28 was a real day)
 * - a real day is no break: REAL_DAY_USD or more changed hands on REAL_DAY_VOLUME times the volume or more (TPST 40.7 times on
 *   2023-10-11, ORBS 31.1 times on 2025-09-08; COSM on 2022-12-16, 2.3 times the volume, is a rise on top of a 1:25 split)
 * - oneUnit takes the closes before a break to today's unit when the size of the split is known (splitOf), else the series is
 *   used from the break on: Yahoo often does not list the split (COOT, CCG) or lists another one (RUBI)
 */

export type UnitDay = { date: string; close: number; adjClose: number | null; volume: number };
export type UnitSplit = { date: string; ratio: number };
/** days: the whole series, the closes before a known split rescaled; from: index of the first day in today's unit, 0 when all are */
export type OneUnit<T> = { days: T[]; from: number; scaled: Array<{ before: string; by: number }> };

export const UNIT_BREAK = 20;
export const UNIT_BREAK_SPLIT = 5;
export const UNIT_VOLUME_FALL = 5;
/** the volume before a break must say something: 51 shares, then 6, is no fall */
export const UNIT_VOLUME_MIN = 10_000;
export const REAL_DAY_USD = 100_000_000;
export const REAL_DAY_VOLUME = 3;
/** a split at most so many days from the break is the split of that break */
export const SPLIT_NEAR_DAYS = 10;

const DAY_MS = 86_400_000;
const daysAfter = (a: string, b: string): number => (Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
const sameSize = (times: number, split: UnitSplit): boolean => times * split.ratio > 0.5 && times * split.ratio < 2;

function breaksUnit(before: UnitDay, day: UnitDay, splits: UnitSplit[]): boolean {
  const times = day.close / before.close;
  if (!(times >= UNIT_BREAK_SPLIT)) return false;
  const traded = day.close * day.volume >= REAL_DAY_USD;
  if (traded && day.volume >= before.volume * REAL_DAY_VOLUME) return false;
  if (times >= UNIT_BREAK) return true;
  if (!traded && before.volume >= UNIT_VOLUME_MIN && day.volume * UNIT_VOLUME_FALL <= before.volume) return true;
  return splits.some((s) => {
    const after = daysAfter(s.date, day.date);
    return after >= -SPLIT_NEAR_DAYS && after <= 366 && sameSize(times, s);
  });
}

/** The index of the first day in today's unit, 0 when the whole series is in it; only the days before `end` are looked at */
export function unitStart(days: UnitDay[], splits: UnitSplit[], end = days.length): number {
  for (let i = end - 1; i > 0; i -= 1) if (breaksUnit(days[i - 1], days[i], splits)) return i;
  return 0;
}

/**
 * The split behind a break, or null when its size is not known: a split of about that size within SPLIT_NEAR_DAYS, or one of the
 * same year when the break is the first session of that year (Yahoo restated the current year only). A split months away is not
 * enough: SLXN rose 9.8 times on its unlisted 1:9 split, the listed one is a 1:15 of the next summer. A higher volume is no split
 */
function splitOf(before: UnitDay, day: UnitDay, splits: UnitSplit[]): UnitSplit | null {
  if (before.volume > 0 && day.volume > before.volume) return null;
  const times = day.close / before.close;
  const newYear = before.date.slice(0, 4) < day.date.slice(0, 4);
  let best: UnitSplit | null = null;
  for (const s of splits) {
    const known = Math.abs(daysAfter(s.date, day.date)) <= SPLIT_NEAR_DAYS || (newYear && s.date.slice(0, 4) === day.date.slice(0, 4));
    if (!known || !sameSize(times, s)) continue;
    if (!best || Math.abs(Math.log(times * s.ratio)) < Math.abs(Math.log(times * best.ratio))) best = s;
  }
  return best;
}

/** The series in today's share unit (see the head of the file); the input is oldest first and is not changed */
export function oneUnit<T extends UnitDay>(days: T[], splits: UnitSplit[]): OneUnit<T> {
  let out = days;
  let left = splits;
  const scaled: OneUnit<T>['scaled'] = [];
  for (let at = unitStart(out, left); at > 0; at = unitStart(out, left, at)) {
    const split = splitOf(out[at - 1], out[at], left);
    if (!split) return { days: out, from: at, scaled };
    const by = 1 / split.ratio;
    const start = at;
    out = out.map((d, i) => (i < start ? { ...d, close: d.close * by, adjClose: d.adjClose === null ? null : d.adjClose * by, volume: Math.round(d.volume / by) } : d));
    scaled.push({ before: out[at].date, by });
    left = left.filter((s) => s !== split);
  }
  return { days: out, from: 0, scaled };
}

/**
 * Published rows for the splice with a series of oneUnit: rows published before a step was known are still in the old unit (their
 * close on the newest common day before the step is the raw one of the chart) and are taken over the same step; rows published
 * after it are left alone, so a rerun changes nothing
 */
export function publishedInUnit<T extends UnitDay>(published: T[], unit: OneUnit<T>): T[] {
  const fresh = new Map<string, number>();
  for (const d of unit.days) fresh.set(d.date, d.close);
  let rows = published;
  unit.scaled.forEach(({ before, by }, i) => {
    const older = unit.scaled[i + 1]?.before ?? '';
    const common = rows.filter((r) => r.date < before && r.date >= older && fresh.has(r.date)).pop();
    if (!common || common.close * Math.sqrt(by) > (fresh.get(common.date) ?? 0)) return;
    rows = rows.map((r) => (r.date < before ? { ...r, close: r.close * by, adjClose: r.adjClose === null ? null : r.adjClose * by, volume: Math.round(r.volume / by) } : r));
  });
  return rows;
}
