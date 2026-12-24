/// <reference lib="esnext" />
/**
 * Revenue net of excise taxes (review finding ST-21, 2026-12-24). A cigarette, beer or spirits maker reports its sales with the
 * excise it collects for the state, the excise, and the net revenue. Which revenue tag carries which amount differs between filers
 * and years, so one series mixed both: Philip Morris 76.0B for 2020 and 31.4B for 2021, a growth of -12% a year. Molson Coors has
 * the two assessed-tax tags the other way round, so the names of the tags prove nothing. The amounts of one filing and period do:
 * 1. revenue - excise is another tagged revenue, or cost of revenue + gross profit: the revenue is gross, the net takes its place
 * 2. a filer proven by 1 does not tag the excise everywhere (Altria since 2020, Constellation before 2017). There a revenue above
 *    cost of revenue + gross profit by no more than its excise explains is gross as well
 * 3. the same amount of the same period in another filing of it is gross too; a lone gross amount nothing can put right (Philip
 *    Morris, the last quarter of 2016 inside the annual report) goes away, and the quarter is the year less nine months
 * A revenue equal to cost + gross profit is net already. A filer whose excise is a small part of the sales (a Chinese business
 * surtax) or is proven nowhere (a refiner, its cost holds the excise) stays as reported
 */
import { SEC_FIELDS, TAGS } from './tags';

type Row = { start?: string; end?: string; val?: number; accn?: string };
type Json = any;

export const EXCISE_TAG = 'ExciseAndSalesTaxes';
/** the amounts are rounded to thousands or millions: an identity holds within this part of the revenue ... */
const ROUNDING = 0.001;
/** ... and of the excise: Chevron 2017 had an other income within 2% of its excise */
const EXCISE_ROUNDING = 0.01;
/** the excise of a filer is at least this part of its gross revenue in some period */
const MATERIAL = 0.05;
/** without the tagged excise the gap to cost + gross profit may be this many times the largest proven part */
const GAP_LIMIT = 1.5;

const rowsOf = (tags: Json, tag: string): Row[] => { const rows = tags?.[tag]?.units?.USD; return Array.isArray(rows) ? rows.filter((r: Row) => typeof r?.val === 'number' && !!r.start && !!r.end && !!r.accn) : []; };
const keyOf = (r: Row): string => `${r.start}|${r.end}|${r.accn}`;
const amountOf = (r: Row): string => `${r.start}|${r.end}|${r.val}`;

/** The us-gaap tags with every proven gross revenue replaced by its net amount; the same object when there is none */
export function netOfExcise(tags: Json): Json {
  const excise = new Map<string, number>();
  rowsOf(tags, EXCISE_TAG).forEach((r) => { if ((r.val as number) > 0) excise.set(keyOf(r), r.val as number); });
  if (!excise.size) return tags;
  const amounts = (names: string[]): Map<string, number[]> => {
    const out = new Map<string, number[]>();
    names.forEach((tag) => rowsOf(tags, tag).forEach((r) => out.set(keyOf(r), (out.get(keyOf(r)) ?? []).concat(r.val as number))));
    return out;
  };
  const revenues = amounts(SEC_FIELDS.revenue.tags);
  const costs = amounts(TAGS.costOfRevenue);
  const profits = amounts(TAGS.grossProfit);
  /** cost of revenue + gross profit, one sum per cost tag */
  const sums = (key: string): number[] => (costs.get(key) ?? []).flatMap((cost) => (profits.get(key) ?? []).map((profit) => cost + profit));
  const isNet = (r: Row): boolean => sums(keyOf(r)).some((sum) => Math.abs(sum - (r.val as number)) <= ROUNDING * (r.val as number));

  /** the net amount of every gross one, by period and gross amount */
  const nets = new Map<string, number>();
  const all = SEC_FIELDS.revenue.tags.flatMap((tag) => rowsOf(tags, tag)).filter((r) => (r.val as number) > 0);
  let part = 0;
  all.forEach((r) => {
    const tax = excise.get(keyOf(r));
    const gross = r.val as number;
    if (tax === undefined || !(tax < gross) || isNet(r)) return;
    const near = (v: number): boolean => Math.abs(gross - tax - v) <= Math.min(ROUNDING * gross, EXCISE_ROUNDING * tax);
    const net = (revenues.get(keyOf(r)) ?? []).concat(sums(keyOf(r))).find(near);
    if (net === undefined) return;
    nets.set(amountOf(r), net);
    part = Math.max(part, tax / gross);
  });
  if (part < MATERIAL) return tags;
  all.forEach((r) => {
    const gross = r.val as number;
    const found = Array.from(new Set(sums(keyOf(r))));
    if (nets.has(amountOf(r)) || excise.has(keyOf(r)) || found.length !== 1 || isNet(r)) return;
    const gap = gross - found[0];
    if (gap > 0 && gap <= GAP_LIMIT * part * gross) nets.set(amountOf(r), found[0]);
  });

  const known = new Set(Array.from(nets, ([amount, net]) => `${amount.slice(0, amount.lastIndexOf('|'))}|${net}`));
  let out = tags;
  SEC_FIELDS.revenue.tags.forEach((tag) => {
    const rows = tags?.[tag]?.units?.USD;
    if (!Array.isArray(rows)) return;
    /** the filings that use this tag for the gross revenue */
    const grossFilings = new Set(rows.filter((r: Row) => nets.has(amountOf(r))).map((r: Row) => r.accn));
    if (!grossFilings.size) return;
    const judged = (r: Row): boolean => excise.has(keyOf(r)) || sums(keyOf(r)).length > 0 || known.has(amountOf(r));
    const next = rows.flatMap((r: Row) => {
      const net = nets.get(amountOf(r));
      if (net !== undefined) return [{ ...r, val: net }];
      return grossFilings.has(r.accn) && !judged(r) ? [] : [r];
    });
    out = { ...out, [tag]: { ...out[tag], units: { ...out[tag].units, USD: next } } };
  });
  return out;
}
