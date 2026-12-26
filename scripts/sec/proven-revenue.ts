/// <reference lib="esnext" />
/**
 * A larger amount beside a proven total revenue (2026-12-26). Inside one filing a total below TOTAL_FLOOR of another revenue tag
 * loses to it (displaces in companyfacts.ts), as such a total is mostly a part or a scale error. Sometimes the larger amount is
 * the wrong one: the 20-F of AUC of 2021-12-09 has 645,127 under Revenues for the year to 2020-07-31 and 6,300,000 of a text under
 * RevenueFromContractWithCustomerExcludingAssessedTax, the 10-Ks of Tigo Energy (TYGO) tag the contract revenue 1000 times too large.
 * The statement of the same filing tells them apart: the larger row is dropped when, for the same period and currency, the total
 * minus a cost line gives the income line of it (PROOFS), and the larger amount does so with none of them.
 * 5,916 companies (2026-12-26): 164 have such a pair and 15 of them change. The wrong totals of General Electric (GE, 2017) and
 * FinVolution (FINV, 2026) are proven by nothing and still lose
 */
import { SEC_FIELDS } from './tags';

type Row = { start?: string; end?: string; val?: number; accn?: string };
type Json = any;

/**
 * The `total` tag of a field (FieldDef) displaces a larger amount of another tag of the same filing only when it is at least this
 * share of that amount; a smaller one is a part or a scale error, and the largest amount wins as before (General Electric's 10-K
 * of 2017 tags 2.6B under Revenues beside 30.3B under SalesRevenueNet for one quarter; FinVolution's 20-F of 2026 tags Revenues
 * 1000 times too small). Measured on the fundamentals cache: wrong totals are at most 0.12 of the other tag, right ones at
 * least 0.39 (Vistra, first quarter of 2021). A smaller total the filing itself proves wins too, see withoutDisprovenRevenue
 */
export const TOTAL_FLOOR = 0.25;
/** a cost line and the income line that is left of the revenue after it */
const PROOFS: Array<[string, string]> = [
  ['OperatingExpenses', 'OperatingIncomeLoss'],
  ['CostsAndExpenses', 'OperatingIncomeLoss'],
  ['CostOfRevenue', 'GrossProfit'],
  ['CostOfGoodsAndServicesSold', 'GrossProfit'],
  ['CostOfGoodsSold', 'GrossProfit'],
];
/** the rounding of the lines: a thousandth of the revenue, two units at least */
const ROUNDING = 0.001;
const ROUNDING_UNITS = 2;

const TOTAL = SEC_FIELDS.revenue.total as string;
const PARTS = SEC_FIELDS.revenue.tags.filter((tag) => tag !== TOTAL);
const periodOf = (r: Row): string => `${r.accn}|${r.start}|${r.end}`;

/** the companyfacts document without the revenue amounts a proven total of the same filing disproves; the same object when there are none */
export function withoutDisprovenRevenue(facts: Json): Json {
  const tags = facts?.facts?.['us-gaap'];
  if (!tags?.[TOTAL]) return facts;
  let out = facts;
  Object.keys(tags[TOTAL].units ?? {}).forEach((unit) => {
    const rowsOf = (tag: string): Row[] => tags[tag]?.units?.[unit] ?? [];
    const totals = new Map<string, number>();
    rowsOf(TOTAL).forEach((r) => { if (r.accn && r.start && typeof r.val === 'number') totals.set(periodOf(r), r.val); });
    const amountOf = (tag: string, period: string) => rowsOf(tag).find((r) => periodOf(r) === period)?.val;
    const isProven = (revenue: number, period: string) => PROOFS.some(([cost, income]) => {
      const [paid, left] = [amountOf(cost, period), amountOf(income, period)];
      return !!paid && left !== undefined && Math.abs(revenue - paid - left) <= Math.max(ROUNDING_UNITS, ROUNDING * Math.abs(revenue));
    });
    PARTS.forEach((tag) => {
      const rows = rowsOf(tag);
      const kept = rows.filter((r) => {
        const period = periodOf(r);
        const total = totals.get(period);
        if (total === undefined || typeof r.val !== 'number' || Math.abs(total) >= TOTAL_FLOOR * Math.abs(r.val)) return true;
        return !isProven(total, period) || isProven(r.val, period);
      });
      if (kept.length === rows.length) return;
      const before = out.facts['us-gaap'];
      out = { ...out, facts: { ...out.facts, 'us-gaap': { ...before, [tag]: { ...before[tag], units: { ...before[tag].units, [unit]: kept } } } } };
    });
  });
  return out;
}
