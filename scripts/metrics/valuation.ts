/// <reference lib="esnext" />
/**
 * Own valuation measures over the SEC layer (valuation data audit 2026-12-05, PR 2): free cash flow after share-based
 * compensation and the yields that read cash paid to and received from shareholders. Pure functions over plain numbers and the
 * layer, no IO, so they move into the shared library of the platform plan unchanged. null, never 0, when an input is missing
 */
import { column, type SecFundamentals } from '../sec/companyfacts';
import { FY_TTM_ONLY } from '../sec/tags';
import { DCF_DEFAULTS, reverseDcf } from '../../src/core/dcf';
import { isFinancial, isReit } from './fundamentals';

type Num = number | null;
export type ValuationContext = { marketCap: Num; industry: string | null };

export const OWN_VALUATION_KEYS = ['fcfYield', 'sbcToFcf', 'sbcToRevenue', 'fcfAfterSbcYield', 'netBuybackYield', 'shareholderYield', 'buybackToSbc', 'acquisitionsToCfo3y'] as const;

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pos = (v: Num): v is number => fin(v) && v > 0;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * The TTM value of a field; a valuation input of FY_TTM_ONLY that has no TTM value (a quarterly TTM needs the year-to-date of both
 * years) falls back to the latest fiscal year, unless the TTM already is a fiscal year
 */
export function ttmOrYear(sec: SecFundamentals, key: string): Num {
  const t = sec.ttm?.[key];
  if (fin(t)) return t;
  if (FY_TTM_ONLY.indexOf(key) < 0 || sec.ttm?.basis === 'fy') return null;
  return column(sec.fy, key)[0] ?? null;
}

/** The measures of OWN_VALUATION_KEYS for one stock; every key null for banks and insurers or without a layer */
export function ownValuationMetrics(sec: SecFundamentals | null, ctx: ValuationContext): Record<string, Num> {
  const out: Record<string, Num> = {};
  OWN_VALUATION_KEYS.forEach((k) => { out[k] = null; });
  if (!sec || isFinancial(ctx.industry)) return out;
  const t = (k: string): Num => ttmOrYear(sec, k);
  const cfo = t('cfo');
  const capex = t('capex');
  const fcf = fin(cfo) && fin(capex) ? cfo - capex : null;
  const sbc = t('sbc');
  const buybacks = t('buybacks');
  const issued = t('stockIssued');
  const withheld = t('sbcTaxWithheld') ?? 0;
  const dividends = t('dividendsPaid');
  const cap = ctx.marketCap;
  const yieldOf = (amount: Num): Num => (fin(amount) && pos(cap) ? r2((amount / cap) * 100) : null);

  out.fcfYield = yieldOf(fcf);
  out.sbcToFcf = fin(sbc) && pos(fcf) ? r2((sbc / fcf) * 100) : null;
  const revenue = t('revenue');
  out.sbcToRevenue = fin(sbc) && pos(revenue) ? r2((sbc / revenue) * 100) : null;
  out.fcfAfterSbcYield = fin(sbc) && fin(fcf) ? yieldOf(fcf - sbc) : null;
  if (fin(buybacks) || fin(issued)) out.netBuybackYield = yieldOf((buybacks ?? 0) + withheld - (issued ?? 0));
  if (fin(dividends) || fin(buybacks) || fin(issued)) out.shareholderYield = yieldOf((dividends ?? 0) + (buybacks ?? 0) + withheld - (issued ?? 0));
  out.buybackToSbc = pos(sbc) && fin(buybacks) ? r2((buybacks + withheld) / sbc) : null;

  // acquisitions over operating cash flow of the three latest fiscal years; a year without the tag counts 0
  const acq = column(sec.fy, 'acquisitions').slice(0, 3);
  const cfoYears = column(sec.fy, 'cfo').slice(0, 3);
  const cfoSum = cfoYears.reduce<number>((s, v) => s + (v ?? 0), 0);
  if (acq.some((v) => v !== null) && cfoSum > 0) out.acquisitionsToCfo3y = r2((acq.reduce<number>((s, v) => s + (v ?? 0), 0) / cfoSum) * 100);
  return out;
}

export const IMPLIED_GROWTH_KEYS = ['impliedGrowth', 'impliedGrowthGap'] as const;
export type ImpliedGrowthContext = { marketCap: Num; industry: string | null; revenueGrowth3y: Num };

/**
 * Reverse DCF (audit G1): the growth a year of years 1-5 (then half of it) that today's market cap already assumes. base = TTM operating
 * cash flow - capex - share-based compensation (0 when not tagged); net debt = debt + finance leases + minority interest + preferred
 * stock - cash - short-term investments (missing parts count 0, null debt or cash gives null); WACC and terminal growth from
 * DCF_DEFAULTS. `impliedGrowthGap` = implied growth - the 3-year revenue growth, in percentage points. null for banks, insurers and
 * REITs, without a layer, and when the answer is outside the search range of reverseDcf. The caller nulls both for a stale TTM
 */
export function impliedGrowthMetrics(sec: SecFundamentals | null, ctx: ImpliedGrowthContext): Record<string, Num> {
  const out: Record<string, Num> = {};
  IMPLIED_GROWTH_KEYS.forEach((k) => { out[k] = null; });
  if (!sec || isFinancial(ctx.industry) || isReit(ctx.industry) || !pos(ctx.marketCap)) return out;
  const t = (k: string): Num => ttmOrYear(sec, k);
  const cfo = t('cfo');
  const capex = t('capex');
  const debt = t('debt');
  const cash = t('cash');
  if (!fin(cfo) || !fin(capex) || !fin(debt) || !fin(cash)) return out;
  const netDebt = debt + (t('financeLeaseLiability') ?? 0) + (t('minorityInterest') ?? 0) + (t('preferredStock') ?? 0) - cash - (t('shortTermInvestments') ?? 0);
  const implied = reverseDcf({ base: cfo - capex - (t('sbc') ?? 0), wacc: DCF_DEFAULTS.wacc, terminalGrowth: DCF_DEFAULTS.terminalGrowth, netDebt, target: ctx.marketCap });
  out.impliedGrowth = implied.g1;
  out.impliedGrowthGap = implied.g1 !== null && fin(ctx.revenueGrowth3y) ? r2(implied.g1 - ctx.revenueGrowth3y) : null;
  return out;
}

export const LEASE_TAX_KEYS = ['leaseAdjNetDebtToEbitdar', 'leasesToDebt', 'taxRate3y', 'roic3yTax'] as const;

/**
 * Leases in leverage and the three-year tax rate (audit PR 5), all from fiscal years (the lease fields exist for fiscal years and TTM
 * only). A lease field that is not tagged counts 0 unless none is tagged (leasesToDebt). Bank and insurer exceptions: only the lease
 * adjusted leverage, like ROIC the tax-based measures are published for everyone
 */
export function leaseAndTaxMetrics(sec: SecFundamentals | null, ctx: { industry: string | null }): Record<string, Num> {
  const out: Record<string, Num> = {};
  LEASE_TAX_KEYS.forEach((k) => { out[k] = null; });
  if (!sec) return out;
  const fy = (k: string, i = 0): Num => column(sec.fy, k)[i] ?? null;
  const debt = fy('debt');
  const cash = fy('cash');
  const op = fy('operatingLeaseLiability');
  const fin2 = fy('financeLeaseLiability');
  const leases = (op ?? 0) + (fin2 ?? 0);
  if (!isFinancial(ctx.industry) && fin(debt) && fin(cash)) {
    const oi = fy('operatingIncome');
    const da = fy('da');
    const ebitdar = fin(oi) && fin(da) ? oi + da + (fy('operatingLeaseCost') ?? 0) : null;
    if (pos(ebitdar)) out.leaseAdjNetDebtToEbitdar = r2((debt + leases - cash - (fy('shortTermInvestments') ?? 0)) / ebitdar);
  }
  if (fin(debt) && debt > 0 && (fin(op) || fin(fin2))) out.leasesToDebt = r2((leases / debt) * 100);

  // three-year tax rate: the three latest fiscal years, every year needs both lines
  const taxes = [0, 1, 2].map((i) => fy('incomeTax', i));
  const pretax = [0, 1, 2].map((i) => fy('pretaxIncome', i));
  if (taxes.every(fin) && pretax.every(fin)) {
    const pretaxSum = (pretax as number[]).reduce((s, x) => s + x, 0);
    if (pretaxSum > 0) out.taxRate3y = r2(Math.min(50, Math.max(0, ((taxes as number[]).reduce((s, x) => s + x, 0) / pretaxSum) * 100)));
  }

  // ROIC with that rate and debt + finance leases + equity + minority interest - cash - short-term investments, average of two year ends
  const capital = (i: number): Num => {
    const d = fy('debt', i), e = fy('equity', i), c = fy('cash', i);
    return fin(d) && fin(e) && fin(c) ? d + (fy('financeLeaseLiability', i) ?? 0) + e + (fy('minorityInterest', i) ?? 0) - c - (fy('shortTermInvestments', i) ?? 0) : null;
  };
  const c0 = capital(0);
  const c1 = capital(1);
  const avg = c0 !== null && c1 !== null ? (c0 + c1) / 2 : c0;
  const oi0 = fy('operatingIncome');
  if (out.taxRate3y !== null && fin(oi0) && pos(avg)) out.roic3yTax = r2((oi0 * (1 - (out.taxRate3y as number) / 100) / avg) * 100);
  return out;
}
