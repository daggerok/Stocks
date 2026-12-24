/// <reference lib="esnext" />
/**
 * Yahoo numbers of a company whose price and reporting currencies differ (most ADRs). Pure functions, no IO.
 * Yahoo's own forwardPE of such a company divides a USD price by an EPS in the reporting currency, so it is never used
 */

type Json = Record<string, any>;
type Num = number | null;

const pos = (v: Num | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const raw = (v: any): Num => {
  const n = v && typeof v === 'object' ? v.raw : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** The converted estimate and Yahoo's own forwardEps may differ by this share: forwardEps uses an older exchange rate (BRL 12%, EUR 5% on 2026-12-24) */
export const FORWARD_EPS_TOLERANCE = 0.25;

/**
 * price in USD / (next year EPS estimate x USD per unit of the estimate's currency); null without a positive estimate, a rate or
 * a forwardEps within FORWARD_EPS_TOLERANCE of it (a wrong unit or share ratio: KSPI has its forwardEps in tenge)
 */
export function foreignForwardPe(price: Num, epsNextYear: Num, usdPerUnit: Num, forwardEps: Num): Num {
  if (!pos(price) || !pos(epsNextYear) || !pos(usdPerUnit) || !pos(forwardEps)) return null;
  const eps = epsNextYear * usdPerUnit;
  if (Math.abs(forwardEps / eps - 1) > FORWARD_EPS_TOLERANCE) return null;
  return Math.round((price / eps) * 100) / 100;
}

/** The last 12 months of an annual-only filer from Yahoo, in the reporting currency (meta.json fundamentals.yahooTtm) */
export type YahooTtm = { end: string; currency: string; revenue: number; netIncome: number; capex: Num };

/** The two revenues of Yahoo may differ by this share, else one of them is in another currency or of another definition (VALE, NVO) */
export const YAHOO_REVENUE_TOLERANCE = 0.1;
export const YAHOO_TTM_TYPES = ['trailingOperatingRevenue', 'trailingNetIncome', 'trailingCapitalExpenditure'];

/**
 * The newest trailing revenue and net income of one date in `currency`, the revenue itself being financialData.totalRevenue once
 * trailingOperatingRevenue confirms it; capex only of the same date. null when anything is missing or the revenues disagree
 */
export function parseYahooTtm(payload: Json, totalRevenue: Num | undefined, currency: string): YahooTtm | null {
  const latest = (type: string): { end: string; value: number } | null => {
    const item = (payload?.timeseries?.result ?? []).find((r: Json) => r?.meta?.type?.[0] === type);
    const points = ((item?.[type] ?? []) as Json[])
      .filter((p) => p && typeof p.asOfDate === 'string' && p.currencyCode === currency && raw(p.reportedValue) !== null)
      .sort((a, b) => b.asOfDate.localeCompare(a.asOfDate));
    return points.length ? { end: points[0].asOfDate, value: raw(points[0].reportedValue)! } : null;
  };
  const revenue = latest('trailingOperatingRevenue');
  const income = latest('trailingNetIncome');
  const capex = latest('trailingCapitalExpenditure');
  if (!revenue || !income || !pos(revenue.value) || !pos(totalRevenue) || revenue.end !== income.end) return null;
  if (Math.abs(totalRevenue / revenue.value - 1) > YAHOO_REVENUE_TOLERANCE) return null;
  return { end: income.end, currency, revenue: totalRevenue, netIncome: income.value, capex: capex && capex.end === income.end ? Math.abs(capex.value) : null };
}
