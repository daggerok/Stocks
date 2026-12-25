/// <reference lib="esnext" />
/**
 * The revenue of a filer that tags only a part of it (2026-12-24). A bank must tag the fees it earns from customers
 * (RevenueFromContractWithCustomer..., in IFRS RevenueFromContractsWithCustomers) and often tags no total, so the fees were read
 * as its revenue: Barclays 2025 11.1B with a net income of 7.2B, 62 of the 115 listed banks with a revenue had expenses and
 * profit above it. The facts are put right before the periods are read, so years, quarters and the TTM all follow:
 * - us-gaap bank: the total revenue is net interest income + noninterest income, the two lines of a bank's income statement (the
 *   same as RevenuesNetOfInterestExpense, which most large banks tag)
 * - ifrs-full bank without a Revenue total: no revenue. IFRS has no tag for the rest of its income, a sum of the known lines is
 *   up to 3% off the reported total of Barclays, so nothing is made up
 * - ifrs-full insurer: a Revenue below the insurance revenue of the same period is one line of it (Manulife since 2022), not a total
 */
import { withProvenCapex } from './capex';
import { EXCISE_TAG, netOfExcise } from './excise-revenue';
import { SEC_FIELDS } from './tags';

type Row = { start?: string; end?: string; val?: number; form?: string; filed?: string; accn?: string };
type Json = any;

const NET_INTEREST = 'InterestIncomeExpenseNet';
const NONINTEREST = 'NoninterestIncome';
const NET_REVENUE = 'RevenuesNetOfInterestExpense';
const IFRS_NET_INTEREST = 'InterestRevenueExpense';
const IFRS_INSURANCE = 'InsuranceRevenue';
const IFRS_TOTAL = 'Revenue';
/** the lines this file reads beside the revenue tags (scripts/sec/filings.ts keeps them of a report it reads itself) */
export const WHOLE_REVENUE_TAGS: Record<string, string[]> = { 'us-gaap': [NET_INTEREST, NONINTEREST, EXCISE_TAG], 'ifrs-full': [IFRS_NET_INTEREST, IFRS_INSURANCE] };
/** a tagged revenue below this part of the two lines together is a part of the revenue, not another definition of it */
export const PART_OF_REVENUE = 0.9;

const isYear = (r: Row): boolean => { const d = r.start && r.end ? (Date.parse(r.end) - Date.parse(r.start)) / 86_400_000 : 0; return d >= 340 && d <= 380; };
const rowsOf = (tags: Json, tag: string, unit: string): Row[] => { const rows = tags?.[tag]?.units?.[unit]; return Array.isArray(rows) ? rows.filter((r: Row) => typeof r?.val === 'number' && !!r.start && !!r.end) : []; };
const period = (r: Row): string => `${r.start}|${r.end}`;
/** the latest filed amount of each fiscal year */
function yearly(rows: Row[]): Map<string, Row> {
  const out = new Map<string, Row>();
  rows.filter(isYear).forEach((r) => { const seen = out.get(period(r)); if (!seen || String(r.filed) >= String(seen.filed)) out.set(period(r), r); });
  return out;
}
const newestOf = (years: Map<string, Row>): Row | null => Array.from(years.values()).reduce<Row | null>((best, r) => (!best || String(r.end) > String(best.end) ? r : best), null);
const without = (tags: Json, drop: readonly string[]): Json => { const out = { ...tags }; drop.forEach((t) => { delete out[t]; }); return out; };

/** net interest income + noninterest income of every period one filing reports both for */
function netRevenue(tags: Json): Row[] {
  const other = new Map<string, Row>();
  rowsOf(tags, NONINTEREST, 'USD').forEach((r) => other.set(`${period(r)}|${r.accn}`, r));
  return rowsOf(tags, NET_INTEREST, 'USD').flatMap((r) => { const o = other.get(`${period(r)}|${r.accn}`); return o ? [{ ...r, val: (r.val as number) + (o.val as number) }] : []; });
}

function usBank(tags: Json): Json {
  const rows = netRevenue(tags);
  const years = yearly(rows);
  const newest = newestOf(years);
  if (!newest) return tags;
  // a filer whose latest years no longer carry the two lines is judged by nothing
  const income = newestOf(yearly(rowsOf(tags, 'NetIncomeLoss', 'USD').concat(rowsOf(tags, 'ProfitLoss', 'USD'))));
  if (income && String(income.end) > String(newest.end)) return tags;
  const net = newest.val as number;
  const tagged = SEC_FIELDS.revenue.tags.map((t) => yearly(rowsOf(tags, t, 'USD')).get(period(newest))?.val ?? 0);
  if (!(net > 0) || Math.max(...tagged) >= PART_OF_REVENUE * net) return tags;
  return { ...without(tags, SEC_FIELDS.revenue.tags), [NET_REVENUE]: { units: { USD: rows } } };
}

function ifrs(tags: Json): Json {
  let out = tags;
  Object.keys(tags?.[IFRS_INSURANCE]?.units ?? {}).forEach((unit) => {
    const insurance = new Map(rowsOf(tags, IFRS_INSURANCE, unit).map((r) => [period(r), r.val as number]));
    const part = (r: Row): boolean => (r.val ?? 0) > 0 && (r.val as number) < (insurance.get(period(r)) ?? 0);
    // the newest year decides: a bank with an insurer inside (KB) may have a year of net income below its insurance revenue
    const newest = newestOf(yearly(rowsOf(tags, IFRS_TOTAL, unit)));
    if (!newest || !part(newest)) return;
    (SEC_FIELDS.revenue.ifrs ?? []).forEach((tag) => {
      const rows = out[tag]?.units?.[unit];
      if (Array.isArray(rows)) out = { ...out, [tag]: { ...out[tag], units: { ...out[tag].units, [unit]: rows.filter((r: Row) => !part(r)) } } };
    });
  });
  const bank = Object.keys(tags?.[IFRS_NET_INTEREST]?.units ?? {}).some((unit) => {
    const last = newestOf(yearly(rowsOf(tags, IFRS_NET_INTEREST, unit)));
    return !!last && !yearly(rowsOf(tags, IFRS_TOTAL, unit)).has(period(last));
  });
  return bank ? without(out, (SEC_FIELDS.revenue.ifrs ?? []).filter((t) => t !== IFRS_TOTAL)) : out;
}

/** the companyfacts document with the revenue put right and the capex of another tag filled in; the same object when there is nothing to do */
export function withWholeRevenue(facts: Json): Json {
  const us = facts?.facts?.['us-gaap'];
  const foreign = facts?.facts?.['ifrs-full'];
  const nextUs = us ? withProvenCapex(usBank(netOfExcise(us))) : us; // sales with excise taxes: excise-revenue.ts, capex under another tag: capex.ts
  const nextForeign = foreign ? ifrs(foreign) : foreign;
  if (nextUs === us && nextForeign === foreign) return facts;
  return { ...facts, facts: { ...facts.facts, ...(us ? { 'us-gaap': nextUs } : {}), ...(foreign ? { 'ifrs-full': nextForeign } : {}) } };
}
