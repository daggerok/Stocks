/// <reference lib="esnext" />
/**
 * Which "splits" of the Yahoo chart changed the share counts of the SEC filings. Pure functions, no IO.
 *
 * Yahoo writes a spin-off as a split with the ratio of the price before and after it (FedEx 1241:1000 on 2026-06-01, Western
 * Digital 1323:1000) and divides the older closes by it. The company still has the same shares. A spin-off on the day of a
 * reverse split comes as one ratio of both (Honeywell 1907:2000: shares 1:2, price 1.907).
 *
 * - the proof is the weighted share count of the same period in a filing before the split and in the first one after it: a split
 *   restates it by the ratio, a spin-off leaves it. Splits without a filing between them are judged as one
 * - a ratio above 1, no whole number, and restated by 1: a spin-off, unless some filing did restate by the ratio (a report filed
 *   after the announcement is restated before the date) or the counts of the following periods moved by it. A ratio companies
 *   also split by (6:5 of CNX in 2017) needs more pairs: a small filer does not always restate a stock dividend
 * - no such pair yet (no report since): a spin-off when no company splits by the ratio, else a split as Yahoo says
 * - restated by a plain split ratio where Yahoo's is none, and the counts of the following periods moved by it too: that one counts
 * - any other stays as Yahoo says. Reverse splits are never dropped: small filers often restate them late or not at all
 */
import type { Split } from './companyfacts';

type Json = Record<string, any>;
type Count = { tag: string; start: string; end: string; val: number; filed: string };

const WEIGHTED_TAGS: Record<string, string[]> = {
  'us-gaap': ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'],
  'ifrs-full': ['AdjustedWeightedAverageShares', 'WeightedAverageShares'],
};
const COVER_TAGS: Record<string, string[]> = { dei: ['EntityCommonStockSharesOutstanding'] };
/** two ratios are the same within this part (Yahoo rounds to three decimals, filers to millions of shares) */
const SAME = 0.02;
/** a ratio this near to 1 is told from 1 by the filings only within a smaller part */
const UNCHANGED = 0.005;
/** pairs of filings needed as a proof */
const PROOF_PAIRS = 2;
/** the same against a ratio companies split by */
const PLAIN_PROOF_PAIRS = 10;
/** the same for a ratio other than 1 and Yahoo's */
const OTHER_PROOF_PAIRS = 4;
/** the counts of the following periods prove a ratio only when it is further from 1 than issues and buybacks move them */
const LARGE_MOVE = 0.5;
const FOLLOWING = 0.2;
/** three decimals of Yahoo, cut or rounded */
const DECIMALS = 0.0007;
/** at most this part of the restatements by Yahoo's ratio is chance */
const CHANCE = 0.1;

const apart = (a: number, b: number): number => Math.abs(Math.log(a / b));
const median = (list: number[]): number | null => (list.length ? list.slice().sort((a, b) => a - b)[list.length >> 1] : null);

/** true for the ratios companies split by: 4:1, 3:2, 1:15, 2:9, a stock dividend of whole percents */
export function isPlainRatio(ratio: number): boolean {
  for (let q = 1; q <= 10; q += 1) {
    const over = ratio * q, under = q / ratio;
    if (Math.round(over) >= 1 && Math.abs(ratio - Math.round(over) / q) < DECIMALS) return true;
    if (Math.round(under) >= 1 && Math.abs(ratio - q / Math.round(under)) < DECIMALS) return true;
  }
  return ratio > 1 && Math.abs(ratio * 100 - Math.round(ratio * 100)) < 1e-6;
}

/** true when the ratio looks like a price before and after a spin-off: above 1 and no ratio a company splits by */
export const isPriceRatio = (ratio: number): boolean => ratio > 1 && !isPlainRatio(ratio);

function counts(facts: Json, tags: Record<string, string[]>, forms: string[]): Count[] {
  const out: Count[] = [];
  Object.keys(tags).forEach((taxonomy) => tags[taxonomy].forEach((tag) => {
    const rows = facts?.facts?.[taxonomy]?.[tag]?.units?.shares;
    if (!Array.isArray(rows)) return;
    rows.forEach((r: Json) => {
      if (forms.indexOf(String(r?.form)) >= 0 && typeof r.val === 'number' && r.val > 0 && r.end && r.filed) out.push({ tag, start: String(r.start ?? ''), end: String(r.end), val: r.val, filed: String(r.filed) });
    });
  }));
  return out;
}

/** The last count of the filings before `date` against the first one of a period ending after it, by tag */
function followingMoves(list: Count[], from: string, date: string, next: string): number[] {
  const out: number[] = [];
  Array.from(new Set(list.map((c) => c.tag))).forEach((tag) => {
    let before: Count | null = null, after: Count | null = null;
    list.forEach((c) => {
      if (c.tag !== tag) return;
      if (c.filed < date && c.filed >= from && (!before || c.end > before.end || (c.end === before.end && c.filed > before.filed))) before = c;
      if (c.filed >= date && c.filed < next && c.end >= date && (!after || c.end < after.end)) after = c;
    });
    if (before && after) out.push((after as Count).val / (before as Count).val);
  });
  return out;
}

export type ShareSplits = {
  /** the splits of the share counts, with the ratio the filings show */
  splits: Split[];
  /** what Yahoo's closes before a date were divided by beyond the split of the shares: close x ratio x restated shares = market cap */
  price: Split[];
};

/** Yahoo's splits checked against the filings (see the top of the file); `forms` are the filings read */
export function shareSplits(facts: Json, yahoo: Split[], forms: string[]): ShareSplits {
  const sorted = yahoo.filter((s) => s.ratio > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return { splits: [], price: [] };
  const weighted = counts(facts, WEIGHTED_TAGS, forms);
  const all = weighted.concat(counts(facts, COVER_TAGS, forms));
  const dates = Array.from(new Set(all.map((c) => c.filed))).sort();
  const first = dates[0] ?? '';
  const periods = new Map<string, Count[]>();
  weighted.forEach((c) => {
    const key = `${c.tag}|${c.start}|${c.end}`;
    const list = periods.get(key);
    if (list) list.push(c); else periods.set(key, [c]);
  });
  periods.forEach((list) => list.sort((a, b) => a.filed.localeCompare(b.filed)));

  // splits with no filing between them restate the same filings
  const groups: Split[][] = [];
  sorted.forEach((s) => {
    const last = groups[groups.length - 1];
    if (last && !dates.some((d) => d >= last[last.length - 1].date && d < s.date)) last.push(s);
    else groups.push([s]);
  });

  const out: ShareSplits = { splits: [], price: [] };
  groups.forEach((group, g) => {
    const date = group[group.length - 1].date;
    const from = g > 0 ? groups[g - 1][groups[g - 1].length - 1].date : '';
    const next = groups[g + 1]?.[0].date ?? '9999';
    const ratio = group.reduce((p, s) => p * s.ratio, 1);
    const used = !first || date <= first ? ratio : ratioOfShares(ratio, group.reduce((p, s) => (isPriceRatio(s.ratio) ? p : p * s.ratio), 1), date, from, next);
    if (used === ratio) { out.splits.push(...group); return; }
    if (used !== 1) out.splits.push({ date, ratio: used });
    group.forEach((s, i) => out.price.push({ date: s.date, ratio: i === group.length - 1 ? s.ratio / used : s.ratio }));
  });
  return out;

  /** `ratio` of a group of splits, `plain` = without its price ratios */
  function ratioOfShares(ratio: number, plain: number, date: string, from: string, next: string): number {
    const restated: number[] = [];
    const older: number[] = []; // from filings before the previous split: used when this window has no pair
    let byRatio = 0, steps = 0;
    periods.forEach((list) => {
      const after = list.find((c) => c.filed >= date && c.filed < next);
      const before = list.filter((c) => c.filed < date);
      const last = before[before.length - 1];
      if (after && last) {
        if (last.filed >= from) restated.push(after.val / last.val);
        else older.push(after.val / (last.val * out.splits.reduce((p, s) => (s.date > last.filed ? p * s.ratio : p), 1)));
      }
      const own = list.filter((c) => c.filed >= from && c.filed < next);
      for (let i = 1; i < own.length; i += 1) { steps += 1; if (apart(own[i].val / own[i - 1].val, ratio) < SAME / 2) byRatio += 1; }
    });
    const pairs = restated.length ? restated : older;
    const moves = followingMoves(all, from, date, next);
    const seen = median(pairs);
    if (seen === null) {
      if (plain === ratio) return ratio;
      const move = median(moves);
      return move === null ? plain : [plain, 1, ratio].reduce((best, r) => (apart(move, r) < apart(move, best) ? r : best));
    }
    if (apart(seen, 1) < UNCHANGED) {
      if (ratio < 1 || Math.abs(ratio - Math.round(ratio)) < DECIMALS || pairs.length < (isPlainRatio(ratio) ? PLAIN_PROOF_PAIRS : PROOF_PAIRS)) return ratio;
      const moved = Math.abs(Math.log(ratio)) > LARGE_MOVE && moves.some((m) => apart(m, ratio) < FOLLOWING);
      return moved || (apart(ratio, 1) > SAME / 2 && byRatio > steps * CHANCE) ? ratio : 1;
    }
    if (pairs.length < OTHER_PROOF_PAIRS || apart(seen, ratio) < SAME || isPlainRatio(ratio) || !isNearPlain(seen)) return ratio;
    const agree = pairs.filter((p) => apart(p, seen) < SAME).length * 2 > pairs.length && moves.some((m) => apart(m, seen) < SAME * 5);
    // 1000 or 1000000 times off is a scale error of a filing (withShareScale)
    const scale = Math.abs(Math.log10(seen / ratio));
    return agree && Math.abs(Math.log(seen)) > SAME * 2 && Math.abs(scale - 3) > 0.3 && Math.abs(scale - 6) > 0.3 ? plainOf(seen) : ratio;
  }
}

/** The plain ratio within 0.5% of a measured one: 1:15 for 0.0667 */
function plainOf(ratio: number): number {
  let best = ratio, gap = 0.005;
  const take = (v: number) => { if (apart(v, ratio) < gap) { gap = apart(v, ratio); best = v; } };
  if (Math.round(ratio) >= 1) take(Math.round(ratio));
  if (Math.round(1 / ratio) >= 1) take(1 / Math.round(1 / ratio));
  if (best !== ratio) return best;
  for (let q = 2; q <= 10; q += 1) { if (Math.round(ratio * q) >= 1) take(Math.round(ratio * q) / q); }
  if (best === ratio && ratio > 1) take(Math.round(ratio * 20) / 20);
  return best;
}
const isNearPlain = (ratio: number): boolean => plainOf(ratio) !== ratio || isPlainRatio(ratio);

/** What to multiply a Yahoo close of `date` with before it meets the restated share counts (1 without a spin-off after it) */
export function closeBasis(price: Split[] | undefined, date: string): number {
  return (price ?? []).reduce((p, s) => (s.date > date ? p * s.ratio : p), 1);
}
