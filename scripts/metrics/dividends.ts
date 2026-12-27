/// <reference lib="esnext" />
/**
 * Dividend streak and cut flag (screener plan 1.5 "Dividends") from the calendar-year dividend sums the updater already keeps
 * as `market.annualDps` (split adjusted, newest first, the current partial year included). Pure functions, no IO.
 *
 * A year Y is compared with its base: the year before, unless that year was a spike (more than SPIKE_FACTOR above both
 * neighbours: a special dividend or a payment that slipped in from the next year), then the year before the spike.
 * - increase: dps(Y) above the base
 * - cut: dps(Y) more than CUT_TOLERANCE below the base and the next complete year does not come back to the base (a payment
 *   that moved from December to January makes one year short and the next one long); the latest complete year has no next
 *   year to confirm it, so a cut in it is reported at once
 * A year with no payment after a paying year is a cut (suspension). Years before the first payment in the data are unknown
 */

import { cutWithin } from '../../src/core/scoring/buy-criteria';
import { minusMonths } from './ranges';

type Num = number | null;
export type AnnualDps = { year: number; dps: number };
/**
 * - dividendCut10y: a cut in the last 10 complete years, false also for a history shorter than that
 * - dividendCut5y: a cut in the last 5; null (no data, never "no cut") when no cut was found and the 5 years cannot all be judged
 * - dividendCutYearsAgo: how many complete years back the latest cut is (1 = the last complete year), null when none was found
 * - dividendYearsKnown: complete years in a row, counted back from the last one, that can be judged (each has a year before it);
 *   null when nothing was paid lately. With dividendCutYearsAgo it answers any window: cutWithin of src/core/scoring/buy-criteria.ts
 */
export type DividendHistory = { dividendStreak: Num; dividendCut10y: boolean | null; dividendCut5y: boolean | null; dividendCutYearsAgo: Num; dividendYearsKnown: Num };

export const DIVIDEND_CUT_KEYS = ['dividendCut5y', 'dividendCutYearsAgo', 'dividendYearsKnown'] as const;
export const DIVIDEND_HISTORY_KEYS: Array<keyof DividendHistory> = ['dividendStreak', 'dividendCut10y', ...DIVIDEND_CUT_KEYS];
/** A drop smaller than this share of the base is noise (rounding, ADR currency moves), not a cut */
export const CUT_TOLERANCE = 0.1;
/** A year more than this factor above both neighbours is a special dividend or a shifted payment */
export const SPIKE_FACTOR = 1.2;
/**
 * Complete calendar years of dividends per share kept in `market.annualDps` (plus the current partial year): 30, so the streak
 * can reach 29 (owner answer N20; with 15 KO showed 13 despite 60 years of raises)
 */
export const ANNUAL_DPS_YEARS = 30;
/** Window of the cut flag in complete calendar years */
export const CUT_WINDOW_YEARS = 10;

export function dividendHistory(annual: AnnualDps[], lastDate: string): DividendHistory {
  const none: DividendHistory = { dividendStreak: null, dividendCut10y: null, dividendCut5y: null, dividendCutYearsAgo: null, dividendYearsKnown: null };
  const lastYear = Number(String(lastDate).slice(0, 4));
  if (!Number.isFinite(lastYear) || !annual.length) return none;
  const complete = lastYear - 1; // the current calendar year is partial
  const byYear: Record<number, number> = {};
  let first = Infinity;
  annual.forEach((a) => {
    if (!Number.isFinite(a.year) || !Number.isFinite(a.dps) || a.dps <= 0 || a.year > complete) return;
    byYear[a.year] = (byYear[a.year] ?? 0) + a.dps;
    first = Math.min(first, a.year);
  });
  if (first === Infinity) return none;
  /** dps of a year, 0 for a year without payments after the first one, null before it */
  const dps = (y: number): Num => (y < first ? null : byYear[y] ?? 0);
  const base = (y: number): Num => {
    const prev = dps(y - 1), before = dps(y - 2), cur = dps(y);
    if (prev === null) return null;
    if (before !== null && before > 0 && cur !== null && prev > SPIKE_FACTOR * before && prev > SPIKE_FACTOR * cur) return before;
    return prev;
  };
  const isCut = (y: number): boolean => {
    const b = base(y), cur = dps(y);
    if (b === null || cur === null || b <= 0 || cur >= (1 - CUT_TOLERANCE) * b) return false;
    const next = y < complete ? dps(y + 1) : null;
    return next === null || next < (1 - CUT_TOLERANCE) * b;
  };
  let paidInWindow = false;
  let cut = false;
  for (let y = complete - CUT_WINDOW_YEARS + 1; y <= complete; y += 1) {
    if ((dps(y) ?? 0) > 0 || (dps(y - 1) ?? 0) > 0) paidInWindow = true;
    if (isCut(y)) cut = true;
  }
  let streak: Num = null;
  if ((dps(complete) ?? 0) > 0) {
    streak = 0;
    for (let y = complete; ; y -= 1) {
      const b = base(y), cur = dps(y);
      if (b === null || cur === null || !(b > 0) || !(cur > b)) break;
      streak += 1;
    }
  }
  let yearsAgo: Num = null;
  for (let y = complete; y > first && yearsAgo === null; y -= 1) if (isCut(y)) yearsAgo = complete - y + 1;
  const known = (dps(complete) ?? 0) > 0 || (dps(complete - 1) ?? 0) > 0 ? complete - first : null;
  const cuts = { dividendCutYearsAgo: yearsAgo, dividendYearsKnown: known };
  return { dividendStreak: streak, dividendCut10y: paidInWindow ? cut : null, dividendCut5y: cutWithin(cuts, 5), ...cuts };
}

/** Calendar years looked at by dividendIrregular: the current partial year and the 5 complete ones before it */
export const IRREGULAR_WINDOW_YEARS = 6;
export const DIVIDEND_REGULARITY_KEYS = ['dividendIrregular'];

/**
 * Irregular (special or one-off) dividends: true when, among the current calendar year and the 5 complete years before it, a
 * year without any payment lies between two years with payments (FUTU: $2.00 in 2024, nothing in 2025, $2.60 in 2026).
 * A regular payer, also a yearly one, pays every year and is false; a dividend that stopped or just started has no gap
 * between payments and is false too (the stop is dividendCut10y). null without a payment in the window
 */
export function dividendIrregular(annual: AnnualDps[], lastDate: string): boolean | null {
  const lastYear = Number(String(lastDate).slice(0, 4));
  if (!Number.isFinite(lastYear)) return null;
  const first = lastYear - IRREGULAR_WINDOW_YEARS + 1;
  const paid = new Set<number>();
  annual.forEach((a) => { if (Number.isFinite(a.year) && Number.isFinite(a.dps) && a.dps > 0 && a.year >= first && a.year <= lastYear) paid.add(a.year); });
  if (!paid.size) return null;
  const years = Array.from(paid).sort((x, y) => x - y);
  return years.some((y, i) => i > 0 && y - years[i - 1] > 1);
}

/** Payments in 12 months and the payment frequency (benchmark plan 3.2), the same rule as the shared dividends block of the 29 ETF updaters; the published paymentsPerYear comes from forwardDividend */
export const DIVIDEND_FREQUENCY_KEYS = ['paymentsPerYear', 'payFrequency'];
export type DividendEvent = { date: string; amount: number };
const monthIndex = (date: string): number => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

/**
 * Events in the 365.25 days up to asOf and the frequency (forwardDividend passes the regular payments), first rule that matches: no event -> null;
 * 40 events or more -> weekly; 11 calendar months or more, or the last 4 events of the whole history in 4 consecutive months with
 * the newest in the window -> monthly; history under 365 days -> null (too young); 3-5 months with 6 events or fewer -> quarterly;
 * 2 months -> semiannual; 1 month -> annual; else irregular. Counting months keeps MAIN (16 events in 12 months) monthly
 */
export function payFrequency(events: readonly DividendEvent[], asOf: string, firstDay: string | null): { paymentsPerYear: number | null; payFrequency: string | null } {
  const list = events.filter((e) => e && typeof e.date === 'string' && Number.isFinite(e.amount) && e.amount > 0).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const cutoff = new Date(asOfMs - 365.25 * 86400000).toISOString().slice(0, 10);
  const window = list.filter((e) => e.date > cutoff);
  if (!window.length) return { paymentsPerYear: null, payFrequency: null };
  const months = new Set(window.map((e) => e.date.slice(0, 7))).size;
  const n = list.length;
  const lastFour = n >= 4 && list[n - 1].date > cutoff && [n - 3, n - 2, n - 1].every((i) => monthIndex(list[i].date) - monthIndex(list[i - 1].date) === 1);
  const firstMs = firstDay ? Date.parse(`${firstDay}T00:00:00Z`) : NaN;
  let frequency: string | null;
  if (window.length >= 40) frequency = 'weekly';
  else if (months >= 11 || lastFour) frequency = 'monthly';
  else if (!Number.isFinite(firstMs) || asOfMs - firstMs < 365 * 86400000) frequency = null;
  else if (months >= 3 && months <= 5 && window.length <= 6) frequency = 'quarterly';
  else if (months === 2) frequency = 'semiannual';
  else if (months === 1) frequency = 'annual';
  else frequency = 'irregular';
  return { paymentsPerYear: window.length, payFrequency: frequency };
}

/** A payment above this factor times the median of the regular payments before it is a special dividend (COST 30.00 next to 1.47) */
export const SPECIAL_FACTOR = 3;
/** The special test looks at up to this many regular payments before the event and needs at least SPECIAL_MIN_BASE of them */
export const SPECIAL_LOOKBACK = 8;
export const SPECIAL_MIN_BASE = 3;
/** Regular payments a year by frequency: the forward rate sums the payments of this many periods */
export const PAYMENTS_BY_FREQUENCY: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, semiannual: 2, annual: 1 };
const DAY = 86400000;
const dayMs = (date: string): number => Date.parse(`${date}T00:00:00Z`);

/** A payment far above the `usual` one; yearly: as large about a year earlier too */
export type SpecialDividend = DividendEvent & { usual: number; yearly: boolean };
/** A payment and the one of the same season a year later or earlier are 365.25 days apart, give or take this many days */
const SEASON_DAYS = 31;

/**
 * The payments split into regular ones and specials, both sorted by date. A special is above SPECIAL_FACTOR times `usual`, the
 * median of the up to SPECIAL_LOOKBACK regular payments before it, and above SPECIAL_FACTOR times the last regular payment (a
 * growing payer's large final dividend after a small interim one stays regular), while neither neighbour event is above the
 * first line too: two such payments in a row are a new level (a big raise, a switch to fewer and larger payments), not
 * specials. Under SPECIAL_MIN_BASE regular payments before it nothing is special. `yearly` (review B-26, 2026-12-24): a payment
 * about a year earlier was above that first line too and at least the special / SPECIAL_FACTOR: a large payment of every year,
 * counted in full by forwardDividend, never a one-off
 */
export function splitDividends(events: readonly DividendEvent[]): { regular: DividendEvent[]; specials: SpecialDividend[] } {
  const list = events.filter((e) => e && typeof e.date === 'string' && Number.isFinite(e.amount) && e.amount > 0).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const regular: DividendEvent[] = [];
  const specials: SpecialDividend[] = [];
  list.forEach((event, i) => {
    const base = regular.slice(-SPECIAL_LOOKBACK).map((e) => e.amount).sort((a, b) => a - b);
    if (base.length >= SPECIAL_MIN_BASE) {
      const mid = Math.floor(base.length / 2);
      const usual = base.length % 2 ? base[mid] : (base[mid - 1] + base[mid]) / 2;
      const above = (e: DividendEvent | undefined): boolean => !!e && e.amount > SPECIAL_FACTOR * usual;
      const last = regular[regular.length - 1].amount;
      if (above(event) && event.amount > SPECIAL_FACTOR * last && !above(list[i - 1]) && !above(list[i + 1])) {
        const yearly = list.some((e) => Math.abs(dayMs(event.date) - dayMs(e.date) - 365.25 * DAY) <= SEASON_DAYS * DAY && above(e) && event.amount <= SPECIAL_FACTOR * e.amount);
        specials.push({ date: event.date, amount: event.amount, usual, yearly });
        return;
      }
    }
    regular.push(event);
  });
  return { regular, specials };
}

/** The regular payments of splitDividends */
export function regularDividends(events: readonly DividendEvent[]): DividendEvent[] {
  return splitDividends(events).regular;
}

/**
 * The date the forward rate is counted at: asOf, or the last day a payment up to 31 days past the 12 calendar months was still
 * inside them while its successor (a payment about a year later, within 31 days) is not in the data yet (review B-26,
 * 2026-12-24). Without it the rate falls for the days between the anniversary and the new payment. An irregular payer has no
 * season to wait for, and a payer silent for over 31 days more than its longest gap of the last year has stopped or skipped
 * (ALIT, CVR): asOf
 */
export function heldAsOf(events: readonly DividendEvent[], asOf: string, firstDay: string | null): string {
  const list = events.filter((e) => e && typeof e.date === 'string' && Number.isFinite(e.amount) && e.amount > 0).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const from = minusMonths(asOf, 12);
  const held = list.find((e) => e.date <= from && dayMs(from) - dayMs(e.date) < SEASON_DAYS * DAY);
  if (!held || dayMs(list[list.length - 1].date) - dayMs(held.date) >= (365.25 - SEASON_DAYS) * DAY) return asOf;
  if (payFrequency(list, asOf, firstDay).payFrequency === 'irregular') return asOf;
  const last = dayMs(list[list.length - 1].date);
  const gap = Math.max(0, ...list.map((e, i) => (i > 0 && last - dayMs(e.date) < (365.25 + SEASON_DAYS) * DAY ? dayMs(e.date) - dayMs(list[i - 1].date) : 0)));
  if (dayMs(asOf) - last > gap + SEASON_DAYS * DAY) return asOf;
  return new Date(dayMs(minusMonths(held.date, -12)) - DAY).toISOString().slice(0, 10);
}

export type ForwardDividend = { rate: number; paymentsPerYear: number | null; payFrequency: string | null };

/**
 * The yearly dividend per share behind dividendRate and dividendYield (Q34 a, 2026-12-09), from the regular payments (specials out):
 * - frequency: payFrequency of all payments (calendar months, a special in its own month does not break quarterly), unchanged;
 *   N = PAYMENTS_BY_FREQUENCY (52, 12, 4, 2, 1)
 * - a special with no regular payment within half a period of it was paid in place of one (Yahoo merges a regular and a special
 *   payment on one ex-date: CME every first quarter, a closed-end fund's December): it counts as a regular payment of `usual` (never a cut)
 * - the newest regular payment within 1.5 periods (365.25 / N days) of asOf: the payments of the last N periods counted back from
 *   it (dates after newest - (N - 0.5) periods, never before the 12 calendar months below), so a 5th quarterly payment 363 days
 *   back no longer counts, supplemental payments inside those periods do (MAIN)
 * - a cut, quarterly and slower only (monthly and weekly amounts move every month): the newest payment of that window that is more
 *   than `tolerance` below both the payment before it and the one N payments before it (the same season a year ago, dated a year
 *   earlier within half a period; an annual payer that adds an interim payment is no cut), while every
 *   later payment stays that much below its own year-ago payment (a small supplemental payment is not a cut), counts every older
 *   payment of the window at most at the cut amount (FLO 0.248 -> 0.125 -> 0.03: 4 x 0.03), except one above SPECIAL_FACTOR times
 *   the payment before it whose year-ago payment was that large too (a large payment of every year is no old level). A quarterly
 *   or semiannual payer has such a cut only when it was steady: none of the last 3 years dipped (lower than both neighbours: more
 *   than `tolerance` below the smaller one for a quarterly payer, so FSK 0.48, 0.42, 0.44 is steady, below the larger one for a
 *   semiannual payer), and for a semiannual one the payment before has a year-ago one: the small interim of RTO
 *   says nothing about its final, one weak quarter of UAN nothing about the others (2026-12-25). An uneven payer has a cut only at
 *   a new level: its last two or more payments are all more than `tolerance` below every payment of the 3 years before them (GHI
 *   0.14 three times after 0.25 to 0.438), the first of them is the cut
 * - irregular, too young to tell or no recent payment: the regular payments after the start of the exclusive 12 calendar months
 * - the yearly specials of the exclusive 12 calendar months come on top in full (less the `usual` already counted for one in place
 *   of a regular payment), only the newer of two a year apart; the cut test never sees them (review B-26, 2026-12-24)
 * - all of it is counted at heldAsOf
 * paymentsPerYear counts the payments summed; null without any
 */
export function forwardDividend(events: readonly DividendEvent[], lastDay: string, firstDay: string | null, tolerance = CUT_TOLERANCE): ForwardDividend {
  const asOf = heldAsOf(events, lastDay, firstDay);
  const split = splitDividends(events);
  const frequency = payFrequency(events, asOf, firstDay).payFrequency;
  const n = frequency ? PAYMENTS_BY_FREQUENCY[frequency] ?? 0 : 0;
  const period = n ? (365.25 / n) * DAY : 0;
  const regular = split.regular.slice();
  const filled: Record<string, boolean> = {};
  if (n) {
    split.specials.forEach((special) => {
      const near = split.regular.some((e) => Math.abs(dayMs(e.date) - dayMs(special.date)) <= period / 2);
      if (!near) { regular.push({ date: special.date, amount: special.usual }); filled[special.date] = true; }
    });
    regular.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  const from = minusMonths(asOf, 12);
  const withYearly = (sum: number, counted: DividendEvent[]): ForwardDividend => {
    const yearly = split.specials.filter((e) => e.yearly && e.date > from && (!filled[e.date] || counted.some((c) => c.date === e.date)));
    const newer = yearly.filter((e) => !yearly.some((other) => dayMs(other.date) - dayMs(e.date) > 300 * DAY));
    const rate = newer.reduce((total, e) => total + (e.amount - (filled[e.date] ? e.usual : 0)), sum);
    return { rate, paymentsPerYear: counted.length + newer.filter((e) => !filled[e.date]).length || null, payFrequency: frequency };
  };
  const newest = regular[regular.length - 1];
  if (n && newest && dayMs(asOf) - dayMs(newest.date) <= 1.5 * period) {
    const start = Math.max(dayMs(newest.date) - (n - 0.5) * period, dayMs(from));
    let first = regular.length - 1;
    while (first > 0 && dayMs(regular[first - 1].date) > start) first -= 1;
    let cut = -1;
    if (n <= 4) {
      // the payment N back must be about a year earlier (within half a period), else the cadence changed and nothing compares
      // below means more than `tolerance` below, with a margin for float noise (0.9 * 0.8 is 0.7200000000000001)
      const below = (amount: number, base: number): boolean => amount < (1 - tolerance) * base - 1e-9;
      const paired = (i: number): boolean => i - n >= 0 && Math.abs(dayMs(regular[i].date) - dayMs(regular[i - n].date) - 365.25 * DAY) <= period / 2;
      const lower = (i: number): boolean => paired(i) && below(regular[i].amount, regular[i - n].amount);
      const dip = (i: number): boolean => regular[i].amount < Math.min(regular[i - 1].amount, regular[i + 1].amount) && below(regular[i].amount, (n === 4 ? Math.min : Math.max)(regular[i - 1].amount, regular[i + 1].amount));
      const steady = (i: number): boolean => {
        if (n === 1) return true;
        for (let j = Math.max(1, i - 3 * n + 1); j < i - 1; j += 1) if (dip(j)) return false;
        return n === 4 || paired(i - 1);
      };
      const level = (): number => {
        for (let j = regular.length - 2; j >= first && paired(j); j -= 1) {
          let low = Infinity, high = 0;
          for (let k = Math.max(0, j - 3 * n); k < j; k += 1) low = Math.min(low, regular[k].amount);
          for (let k = j; k < regular.length; k += 1) high = Math.max(high, regular[k].amount);
          if (below(high, low)) return j;
        }
        return -1;
      };
      for (let i = regular.length - 1; i >= first && i >= 1; i -= 1) {
        if (filled[regular[i].date]) continue; // a special counted at the usual amount says nothing about a cut
        if (!lower(i)) break; // every payment after the cut is still below its year-ago payment
        if (below(regular[i].amount, regular[i - 1].amount)) { cut = steady(i) ? i : level(); break; }
      }
    }
    const jump = (i: number): boolean => i >= 1 && regular[i].amount > SPECIAL_FACTOR * regular[i - 1].amount;
    const seasonal = (i: number): boolean => jump(i) && jump(i - n) && Math.abs(dayMs(regular[i].date) - dayMs(regular[i - n].date) - 365.25 * DAY) <= period / 2;
    let rate = 0;
    for (let i = first; i < regular.length; i += 1) rate += i < cut && !seasonal(i) ? Math.min(regular[i].amount, regular[cut].amount) : regular[i].amount;
    return withYearly(rate, regular.slice(first));
  }
  const recent = regular.filter((e) => e.date > from); // no upper bound, like the 365.25-day window before
  return withYearly(recent.reduce((sum, e) => sum + e.amount, 0), recent);
}

export const ONE_OFF_DIVIDEND_KEYS = ['oneOffDividends12M'];
/** One payment of at least this share of the price before it is a payout of capital, not a dividend rate (TASK 3.65 at about 14) */
export const PAYOUT_SHARE = 0.1;
/** Two such payments closer than this are no yearly dividend (NLOP sells its houses and pays the money out every few months) */
const PAYOUT_YEAR_DAYS = 365.25 - SEASON_DAYS;

/**
 * The dividends without the one-off ones, and those apart (owner 2026-12-26: a yield without one-off payouts, they are shown on their
 * own). Yahoo has no payout type like Fidelity's Special, so the amounts tell:
 * - a special of splitDividends that is not paid every year; when it stands in place of a regular payment (CME 7.45 in March), only
 *   the part above the usual amount is one-off, as forwardDividend counts it
 * - `payouts`: with fewer than SPECIAL_MIN_BASE regular payments before it nothing is known to be usual; then a payment of
 *   PAYOUT_SHARE of the close before its ex-date or more is a payout of capital, unless the payer pays such an amount once a year
 *   (a payment about a year before or after it, at least a third as large, and no other large one closer). Needs the closes in
 *   today's share unit, none without them
 * regular: every payment less its one-off part, by date. oneOffs: the parts; a payment above the price of the share before it is
 * not among them, it is an amount restated for later reverse splits (GMEX 8618.4 at 0.47)
 */
export function splitOneOffs(events: readonly DividendEvent[], days: ReadonlyArray<{ date: string; close: number }>, asOf: string, firstDay: string | null): { regular: DividendEvent[]; payouts: DividendEvent[]; oneOffs: DividendEvent[] } {
  const list = events.filter((e) => e && typeof e.date === 'string' && Number.isFinite(e.amount) && e.amount > 0).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const closeBefore = (date: string): number | null => {
    let low = 0, high = days.length; // the first day on or after the date
    while (low < high) { const mid = (low + high) >> 1; if (days[mid].date < date) low = mid + 1; else high = mid; }
    return low > 0 ? days[low - 1].close : null;
  };
  const large = days.length ? list.filter((e) => { const close = closeBefore(e.date); return close !== null && close > 0 && e.amount >= PAYOUT_SHARE * close; }) : [];
  const payouts: DividendEvent[] = [];
  const known: DividendEvent[] = [];
  list.forEach((event) => {
    if (known.length < SPECIAL_MIN_BASE && large.indexOf(event) >= 0) {
      const apart = (e: DividendEvent): number => Math.abs(dayMs(e.date) - dayMs(event.date)) / DAY;
      const yearly = list.some((e) => Math.abs(apart(e) - 365.25) <= SEASON_DAYS && e.amount * SPECIAL_FACTOR >= event.amount)
        && !large.some((e) => e !== event && apart(e) < PAYOUT_YEAR_DAYS);
      if (!yearly) { payouts.push({ date: event.date, amount: event.amount }); return; }
    }
    known.push(event);
  });
  const split = splitDividends(known);
  const n = PAYMENTS_BY_FREQUENCY[payFrequency(known, heldAsOf(known, asOf, firstDay), firstDay).payFrequency ?? ''] ?? 0;
  const period = n ? (365.25 / n) * DAY : 0;
  const part: Record<string, number> = {};
  split.specials.filter((e) => !e.yearly).forEach((e) => {
    const inPlace = n > 0 && !split.regular.some((r) => Math.abs(dayMs(r.date) - dayMs(e.date)) <= period / 2);
    part[e.date] = inPlace ? e.amount - e.usual : e.amount;
  });
  return {
    regular: known.map((e) => ({ date: e.date, amount: e.amount - (part[e.date] ?? 0) })).filter((e) => e.amount > 0),
    payouts,
    oneOffs: payouts.concat(Object.keys(part).map((date) => ({ date, amount: part[date] }))).filter((e) => e.amount <= (closeBefore(e.date) ?? Infinity)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  };
}
