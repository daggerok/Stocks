/// <reference lib="esnext" />
/**
 * Business measures of a compounder from the annual rows of a company (plan compounder-tools-da4f86e6): capex share of 5 fiscal
 * years, the weakest year of revenue and operating income in 10, margin change and stability, incremental margin, ROCE, the
 * weakest yearly ROIC of 10 years, revenue growth of 10 years and a count of five checkable franchise conditions.
 * Pure: no fs, no DOM. `annual` is newest fiscal year first. null, never 0, when a year is missing or the fiscal years are not
 * consecutive (330 to 400 days apart)
 */

export type Num = number | null;
export type AnnualRow = {
  end: string; revenue: Num; grossProfit: Num; operatingIncome: Num; netIncome?: Num; eps?: Num; operatingCashFlow?: Num; capex?: Num; fcf?: Num;
  assets?: Num; currentLiabilities?: Num; debt: Num; equity: Num; cash: Num; taxRate: Num;
};
export type AnnualKey = 'revenue' | 'grossProfit' | 'operatingIncome' | 'netIncome' | 'eps' | 'operatingCashFlow' | 'capex' | 'fcf';

export const COMPOUNDER_METRIC_KEYS = ['capexToCfo5y', 'capexToRevenue5y', 'revenueWorstYear10y', 'revenueDownYears10y', 'ebitWorstYear10y', 'opMarginDelta5y', 'opMarginDelta10y', 'incrementalEbitMargin5y', 'grossMarginStdev10y', 'opMarginStdev10y', 'roce', 'roicMin10y', 'revenueGrowth10y', 'franchiseChecks10y'] as const;

const DAY = 86_400_000;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const r2 = (v: number): number => Math.round(v * 100) / 100;
const ms = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const val = (row: AnnualRow | undefined, key: AnnualKey): Num => { const v = row ? row[key] : null; return fin(v) ? v : null; };

/** rows 0..n exist and each fiscal year ends 330 to 400 days after the one before it */
export function consecutive(annual: AnnualRow[], n: number): boolean {
  if (annual.length <= n) return false;
  for (let i = 0; i < n; i += 1) {
    const gap = (ms(annual[i].end) - ms(annual[i + 1].end)) / DAY;
    if (!(gap >= 330 && gap <= 400)) return false;
  }
  return true;
}

/** change in % against a positive base; a base of zero or less counts as -100 (the year before was a loss or empty of sales) */
export function yoy(now: Num, then: Num): Num {
  if (now === null || then === null) return null;
  return then > 0 ? r2(((now - then) / then) * 100) : -100;
}

/** the yearly changes of the last `years` fiscal years, newest first; null unless `years + 1` consecutive rows all hold the key */
export function yearlyChanges(annual: AnnualRow[], key: AnnualKey, years: number): number[] | null {
  if (!consecutive(annual, years)) return null;
  const out: number[] = [];
  for (let i = 0; i < years; i += 1) {
    const c = yoy(val(annual[i], key), val(annual[i + 1], key));
    if (c === null) return null;
    out.push(c);
  }
  return out;
}
/** the weakest yearly change of the last `years` fiscal years, % */
export function worstYear(annual: AnnualRow[], key: AnnualKey, years: number): Num {
  const c = yearlyChanges(annual, key, years);
  return c ? Math.min(...c) : null;
}
/** how many of the last `years` fiscal years were below the year before */
export function downYears(annual: AnnualRow[], key: AnnualKey, years: number): Num {
  const c = yearlyChanges(annual, key, years);
  return c ? c.filter((x) => x < 0).length : null;
}
/** yearly change of the fiscal year that ends between April 1 of `year` and March 31 of the next year, % */
export function yearChange(annual: AnnualRow[], key: AnnualKey, year: number): Num {
  let i = -1;
  annual.forEach((a, k) => { if (i < 0 && a.end >= `${year}-04-01` && a.end <= `${year + 1}-03-31`) i = k; });
  if (i < 0 || i + 1 >= annual.length) return null;
  const gap = (ms(annual[i].end) - ms(annual[i + 1].end)) / DAY;
  return gap >= 330 && gap <= 400 ? yoy(val(annual[i], key), val(annual[i + 1], key)) : null;
}

const margin = (row: AnnualRow | undefined, key: AnnualKey): Num => {
  const r = val(row, 'revenue'), p = val(row, key);
  return r !== null && r > 0 && p !== null ? (p / r) * 100 : null;
};
/** margin of the latest fiscal year minus the margin `years` fiscal years earlier, percentage points */
export function marginDelta(annual: AnnualRow[], key: AnnualKey, years: number): Num {
  if (!consecutive(annual, years)) return null;
  const a = margin(annual[0], key), b = margin(annual[years], key);
  return a === null || b === null ? null : r2(a - b);
}
/** sample standard deviation of the margin over the last `years` fiscal years, percentage points */
export function marginStdev(annual: AnnualRow[], key: AnnualKey, years: number): Num {
  if (years < 2 || !consecutive(annual, years - 1)) return null;
  const list: number[] = [];
  for (let i = 0; i < years; i += 1) { const m = margin(annual[i], key); if (m === null) return null; list.push(m); }
  const mean = list.reduce((s, v) => s + v, 0) / list.length;
  return r2(Math.sqrt(list.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (list.length - 1)));
}
/** incremental margin: the change of a profit line over the change of revenue across `years` fiscal years, %; null unless revenue grew */
export function incrementalMargin(annual: AnnualRow[], key: AnnualKey, years: number): Num {
  if (!consecutive(annual, years)) return null;
  const p0 = val(annual[0], key), pn = val(annual[years], key), r0 = val(annual[0], 'revenue'), rn = val(annual[years], 'revenue');
  if (p0 === null || pn === null || r0 === null || rn === null || !(r0 > rn)) return null;
  return r2(((p0 - pn) / (r0 - rn)) * 100);
}
/** capex of the last `years` fiscal years over their operating cash flow or revenue, %; null when a year is missing or the base sum is not positive */
export function capexShare(annual: AnnualRow[], base: 'operatingCashFlow' | 'revenue', years: number): Num {
  if (years > 1 && !consecutive(annual, years - 1)) return null;
  if (annual.length < years) return null;
  let cap = 0, den = 0;
  for (let i = 0; i < years; i += 1) {
    const c = val(annual[i], 'capex'), b = val(annual[i], base);
    if (c === null || b === null) return null;
    cap += Math.abs(c); den += b;
  }
  return den > 0 ? r2((cap / den) * 100) : null;
}
/** return on capital employed of a fiscal year: operating income over assets minus current liabilities, % */
export function roce(row: AnnualRow | undefined): Num {
  if (!row) return null;
  const oi = val(row, 'operatingIncome'), a = row.assets, cl = row.currentLiabilities;
  if (oi === null || !fin(a) || !fin(cl) || !(a - cl > 0)) return null;
  return r2((oi / (a - cl)) * 100);
}
/** ROIC of one fiscal year by its year end: the formula of roicYear in src/core/scoring/buy-criteria.ts */
export function roicYear(a: AnnualRow): Num {
  const oi = val(a, 'operatingIncome'), eq = fin(a.equity) ? a.equity : null;
  if (oi === null || eq === null) return null;
  const tax = fin(a.taxRate) && a.taxRate >= 0 && a.taxRate <= 0.5 ? a.taxRate : 0.21;
  const den = (fin(a.debt) ? a.debt : 0) + eq - (fin(a.cash) ? a.cash : 0);
  return den > 0 ? r2(((oi * (1 - tax)) / den) * 100) : null;
}
/** the weakest yearly ROIC of the last `years` fiscal years; null when a year has none */
export function roicMin(annual: AnnualRow[], years: number): Num {
  if (years > 1 && !consecutive(annual, years - 1)) return null;
  if (annual.length < years) return null;
  const ys = annual.slice(0, years).map(roicYear);
  return ys.some((v) => v === null) ? null : Math.min(...(ys as number[]));
}
/** revenue growth a year over 10 fiscal years, %; null unless rows 0 and 10 are 10 years apart (within 0.2) and both positive: the rule of growthPct in update-data.ts */
export function revenueGrowth10y(annual: AnnualRow[]): Num {
  const a = annual[0], b = annual[10];
  const now = val(a, 'revenue'), then = val(b, 'revenue');
  if (!a || !b || now === null || then === null || !(now > 0) || !(then > 0)) return null;
  const gap = (ms(a.end) - ms(b.end)) / DAY / 365.25;
  return Math.abs(gap - 10) > 0.2 ? null : r2((Math.pow(now / then, 1 / 10) - 1) * 100);
}

/** The feed keys read from the annual rows; franchiseChecks10y is null here and filled by franchiseChecks10y() from the final metrics of the row */
export function compounderMetrics(annual: AnnualRow[]): Record<string, Num> {
  return {
    capexToCfo5y: capexShare(annual, 'operatingCashFlow', 5),
    capexToRevenue5y: capexShare(annual, 'revenue', 5),
    revenueWorstYear10y: worstYear(annual, 'revenue', 10),
    revenueDownYears10y: downYears(annual, 'revenue', 10),
    ebitWorstYear10y: worstYear(annual, 'operatingIncome', 10),
    opMarginDelta5y: marginDelta(annual, 'operatingIncome', 5),
    opMarginDelta10y: marginDelta(annual, 'operatingIncome', 10),
    incrementalEbitMargin5y: incrementalMargin(annual, 'operatingIncome', 5),
    grossMarginStdev10y: marginStdev(annual, 'grossProfit', 10),
    opMarginStdev10y: marginStdev(annual, 'operatingIncome', 10),
    roce: roce(annual[0]),
    roicMin10y: roicMin(annual, 10),
    revenueGrowth10y: revenueGrowth10y(annual),
    franchiseChecks10y: null,
  };
}

/**
 * How many of five checkable conditions of a durable franchise hold, 0 to 5; null when fewer than 4 of them have data.
 * `m` is the final metrics object of the row (it holds the keys of compounderMetrics and the rest of the feed keys):
 * 1 roicMin10y >= 12; 2 capexToCfo5y <= 25; 3 grossMarginStdev10y <= 3 (without a gross margin: opMarginStdev10y <= 5);
 * 4 sharesChange5y <= 0; 5 no debt (interestCoverageNote) or netDebtToEbitda (else leaseAdjNetDebtToEbitdar) <= 2
 */
export function franchiseChecks10y(m: Record<string, unknown>): Num {
  const n = (k: string): Num => { const v = m[k]; return fin(v) ? v : null; };
  const roic = n('roicMin10y'), capex = n('capexToCfo5y'), gm = n('grossMarginStdev10y'), om = n('opMarginStdev10y'), sc = n('sharesChange5y');
  const nd = n('netDebtToEbitda') ?? n('leaseAdjNetDebtToEbitdar');
  const checks: Array<boolean | null> = [
    roic === null ? null : roic >= 12,
    capex === null ? null : capex <= 25,
    gm !== null ? gm <= 3 : om !== null ? om <= 5 : null,
    sc === null ? null : sc <= 0,
    m.interestCoverageNote === 'no debt' ? true : nd === null ? null : nd <= 2,
  ];
  const known = checks.filter((v) => v !== null).length;
  return known >= 4 ? checks.filter((v) => v === true).length : null;
}
