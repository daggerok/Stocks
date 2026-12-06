/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import type { SecFundamentals } from '../sec/companyfacts';
import { impliedGrowthMetrics, IMPLIED_GROWTH_KEYS, leaseAndTaxMetrics, LEASE_TAX_KEYS, ownValuationMetrics, OWN_VALUATION_KEYS } from './valuation';

type Row = Record<string, number | null>;
/** Fiscal years newest first (ending 2025-12-31, 2024-12-31 ...), TTM = the first row unless given */
function sec(years: Row[], ttm?: Record<string, number | string | null>): SecFundamentals {
  const keys = Array.from(new Set(years.flatMap((r) => Object.keys(r))));
  const fy: SecFundamentals['fy'] = { end: years.map((_r, i) => `${2025 - i}-12-31`), period: years.map(() => 'FY') };
  keys.forEach((k) => { fy[k] = years.map((r) => (k in r ? r[k] : null)); });
  return { currency: 'USD', units: {}, fy, quarters: { end: [] }, ttm: { end: '2025-12-31', basis: 'fy', ...(ttm ?? years[0]) }, checks: { balance: null, grossProfit: null, quarterSum: null } };
}
const CTX = { marketCap: 3_000_000, industry: 'Consumer Electronics' };
// AAPL FY2025 (USD millions)
const AAPL: Row = { cfo: 111482, capex: 12715, sbc: 12863, buybacks: 90711, dividendsPaid: 15421, sbcTaxWithheld: 5960, stockIssued: null, revenue: 416161 };

describe('own valuation metrics', () => {
  test('Apple FY2025 as TTM: yields of free cash flow, after share-based compensation, net buyback and shareholder', () => {
    const m = ownValuationMetrics(sec([AAPL]), CTX);
    expect(m).toEqual({ fcfYield: 3.29, sbcToFcf: 13.02, sbcToRevenue: 3.09, fcfAfterSbcYield: 2.86, netBuybackYield: 3.22, shareholderYield: 3.74, buybackToSbc: 7.52, acquisitionsToCfo3y: null });
  });

  test('Microsoft FY2025: share-based compensation is 16.72% of free cash flow', () => {
    expect(ownValuationMetrics(sec([{ cfo: 136162, capex: 64551, sbc: 11974 }]), CTX).sbcToFcf).toBe(16.72);
  });

  test('negative free cash flow: the yield is negative, the share of FCF is null, after SBC is lower still', () => {
    const m = ownValuationMetrics(sec([{ cfo: 10, capex: 30, sbc: 5 }]), { marketCap: 1000, industry: null });
    expect([m.fcfYield, m.sbcToFcf, m.fcfAfterSbcYield]).toEqual([-2, null, -2.5]);
  });

  test('no share-based compensation tag: SBC measures are null (never the plain yield), fcfYield stays', () => {
    const m = ownValuationMetrics(sec([{ cfo: 100, capex: 20, revenue: 500, buybacks: 10 }]), { marketCap: 1000, industry: null });
    expect([m.sbcToFcf, m.sbcToRevenue, m.fcfAfterSbcYield, m.buybackToSbc]).toEqual([null, null, null, null]);
    expect(m.fcfYield).toBe(8);
  });

  test('an issuer that only issues stock: both buyback and shareholder yield are negative, a missing part counts 0', () => {
    const m = ownValuationMetrics(sec([{ cfo: 100, capex: 20, buybacks: null, stockIssued: 50, dividendsPaid: null }]), { marketCap: 1000, industry: null });
    expect([m.netBuybackYield, m.shareholderYield]).toEqual([-5, -5]);
    const none = ownValuationMetrics(sec([{ cfo: 100, capex: 20 }]), { marketCap: 1000, industry: null });
    expect([none.netBuybackYield, none.shareholderYield]).toEqual([null, null]);
  });

  test('banks and insurers get nothing; null layer gives every key null, in the published order', () => {
    expect(Object.values(ownValuationMetrics(sec([AAPL]), { marketCap: 1000, industry: 'Banks - Diversified' })).every((v) => v === null)).toBe(true);
    expect(Object.values(ownValuationMetrics(sec([AAPL]), { marketCap: 1000, industry: 'Insurance - Life' })).every((v) => v === null)).toBe(true);
    expect(Object.keys(ownValuationMetrics(null, CTX))).toEqual([...OWN_VALUATION_KEYS]);
    expect(Object.keys(ownValuationMetrics(sec([AAPL]), CTX))).toEqual([...OWN_VALUATION_KEYS]);
  });

  test('acquisitions over operating cash flow of three fiscal years: a year without the tag counts 0', () => {
    const years: Row[] = [{ acquisitions: 300, cfo: 400 }, { acquisitions: null, cfo: 350 }, { acquisitions: 150, cfo: 250 }, { acquisitions: 9999, cfo: 1 }];
    expect(ownValuationMetrics(sec(years), CTX).acquisitionsToCfo3y).toBe(45);
    expect(ownValuationMetrics(sec([{ cfo: 400 }, { cfo: 350 }, { cfo: 250 }]), CTX).acquisitionsToCfo3y).toBeNull();
    expect(ownValuationMetrics(sec([{ acquisitions: 5, cfo: -10 }]), CTX).acquisitionsToCfo3y).toBeNull();
  });

  test('a quarterly TTM without a value of a valuation input falls back to the latest fiscal year; a fiscal-year TTM does not', () => {
    const quarterly = sec([{ sbc: 1200, cfo: 500, capex: 100 }], { cfo: 600, capex: 100, sbc: null, basis: 'fy2025+ytd-q2' });
    expect(ownValuationMetrics(quarterly, { marketCap: 10000, industry: null }).sbcToFcf).toBe(240); // 1200 / 500
    const annual = sec([{ sbc: 1200, cfo: 500, capex: 100 }], { cfo: 600, capex: 100, sbc: null, basis: 'fy' });
    expect(ownValuationMetrics(annual, { marketCap: 10000, industry: null }).sbcToFcf).toBeNull();
  });
});

describe('implied growth (reverse DCF)', () => {
  // AAPL FY2025 (millions): FCF 98,767, SBC 12,863 -> base 85,904, net debt 43,960 (debt 98,000 - cash 54,040), market cap 250 x 15,004.697
  const AAPL_LAYER: Row = { cfo: 111482, capex: 12715, sbc: 12863, debt: 98000, cash: 54040, shortTermInvestments: 0 };
  const CAP = 250 * 15004.697;

  test('AAPL: 21.65 a year on the FCF after SBC; the gap is that minus the 3-year revenue growth', () => {
    const m = impliedGrowthMetrics(sec([AAPL_LAYER]), { marketCap: CAP, industry: 'Consumer Electronics', revenueGrowth3y: 5.5 });
    expect(m).toEqual({ impliedGrowth: 21.65, impliedGrowthGap: 16.15 });
  });

  test('leases, minority interest and preferred add to net debt; a missing SBC counts 0', () => {
    const plain = impliedGrowthMetrics(sec([{ ...AAPL_LAYER, sbc: null }]), { marketCap: CAP, industry: null, revenueGrowth3y: null });
    expect(plain.impliedGrowth).toBe(19.17); // base 98,767 as in the reverse DCF test
    const claims = impliedGrowthMetrics(sec([{ ...AAPL_LAYER, sbc: null, financeLeaseLiability: 1000, minorityInterest: 500, preferredStock: 500 }]), { marketCap: CAP, industry: null, revenueGrowth3y: null });
    expect(claims.impliedGrowth as number).toBeGreaterThan(19.17);
    expect(plain.impliedGrowthGap).toBeNull(); // no revenue growth
  });

  test('null for banks, insurers, REITs, without a layer, debt or cash, a non-positive base and a price outside the range', () => {
    const ctx = { marketCap: CAP, revenueGrowth3y: 5 };
    ['Banks - Regional', 'Insurance - Life', 'REIT - Retail'].forEach((industry) => expect(impliedGrowthMetrics(sec([AAPL_LAYER]), { ...ctx, industry }).impliedGrowth).toBeNull());
    expect(impliedGrowthMetrics(null, { ...ctx, industry: null })).toEqual({ impliedGrowth: null, impliedGrowthGap: null });
    expect(impliedGrowthMetrics(sec([{ ...AAPL_LAYER, debt: null }]), { ...ctx, industry: null }).impliedGrowth).toBeNull();
    expect(impliedGrowthMetrics(sec([{ ...AAPL_LAYER, cash: null }]), { ...ctx, industry: null }).impliedGrowth).toBeNull();
    expect(impliedGrowthMetrics(sec([{ ...AAPL_LAYER, cfo: 10, capex: 30 }]), { ...ctx, industry: null }).impliedGrowth).toBeNull();
    expect(impliedGrowthMetrics(sec([AAPL_LAYER]), { marketCap: 1e12, revenueGrowth3y: 5, industry: null }).impliedGrowth).toBeNull(); // above 60%
    expect(Object.keys(impliedGrowthMetrics(null, { ...ctx, industry: null }))).toEqual([...IMPLIED_GROWTH_KEYS]);
  });
});

describe('leases and the three-year tax rate', () => {
  // MSFT FY2025 (millions); D&A 30,000 is a test value, not MSFT's
  const MSFT: Row = { debt: 43151, operatingLeaseLiability: 22861, financeLeaseLiability: 46172, cash: 30242, operatingIncome: 128528, da: 30000, operatingLeaseCost: 5524 };

  test('MSFT: lease adjusted net debt 81,942 over EBITDAR 164,052 is 0.5, leases are 159.98% of debt', () => {
    const m = leaseAndTaxMetrics(sec([MSFT]), { industry: 'Software - Infrastructure' });
    expect(m.leaseAdjNetDebtToEbitdar).toBe(0.5);
    expect(m.leasesToDebt).toBe(159.98);
  });

  test('a missing lease field counts 0; no lease field at all leaves leasesToDebt null; zero debt too', () => {
    const one = leaseAndTaxMetrics(sec([{ ...MSFT, financeLeaseLiability: null }]), { industry: null });
    expect(one.leasesToDebt).toBe(52.98);
    const none = leaseAndTaxMetrics(sec([{ ...MSFT, financeLeaseLiability: null, operatingLeaseLiability: null }]), { industry: null });
    expect(none.leasesToDebt).toBeNull();
    expect(leaseAndTaxMetrics(sec([{ ...MSFT, debt: 0 }]), { industry: null }).leasesToDebt).toBeNull();
  });

  test('banks and insurers get no lease adjusted leverage; a non-positive EBITDAR or a missing debt or cash gives null', () => {
    ['Banks - Regional', 'Insurance - Life'].forEach((industry) => expect(leaseAndTaxMetrics(sec([MSFT]), { industry }).leaseAdjNetDebtToEbitdar).toBeNull());
    expect(leaseAndTaxMetrics(sec([{ ...MSFT, operatingIncome: -50000 }]), { industry: null }).leaseAdjNetDebtToEbitdar).toBeNull();
    expect(leaseAndTaxMetrics(sec([{ ...MSFT, cash: null }]), { industry: null }).leaseAdjNetDebtToEbitdar).toBeNull();
    expect(leaseAndTaxMetrics(sec([{ ...MSFT, debt: null }]), { industry: null }).leaseAdjNetDebtToEbitdar).toBeNull();
    expect(Object.keys(leaseAndTaxMetrics(null, { industry: null }))).toEqual([...LEASE_TAX_KEYS]);
  });

  test('AAPL: three-year tax rate 18.17 where the latest year alone is 15.61', () => {
    const years: Row[] = [{ incomeTax: 20719, pretaxIncome: 132729 }, { incomeTax: 29749, pretaxIncome: 123485 }, { incomeTax: 16741, pretaxIncome: 113736 }];
    expect(leaseAndTaxMetrics(sec(years), { industry: null }).taxRate3y).toBe(18.17);
    expect(leaseAndTaxMetrics(sec([years[0]]), { industry: null }).taxRate3y).toBeNull(); // needs three years
    expect(leaseAndTaxMetrics(sec([years[0], { ...years[1], incomeTax: null }, years[2]]), { industry: null }).taxRate3y).toBeNull();
    expect(leaseAndTaxMetrics(sec(years.map((y) => ({ ...y, pretaxIncome: -100 }))), { industry: null }).taxRate3y).toBeNull();
    expect(leaseAndTaxMetrics(sec(years.map((y) => ({ ...y, incomeTax: 9e6 }))), { industry: null }).taxRate3y).toBe(50); // capped
  });

  test('roic3yTax: operating income after the 3-year rate over the average of two year-end capitals', () => {
    const cap = { debt: 100, cash: 20, equity: 400, minorityInterest: 10, financeLeaseLiability: 10, shortTermInvestments: 0 };
    const years: Row[] = [
      { ...cap, operatingIncome: 100, incomeTax: 20, pretaxIncome: 100 },
      { ...cap, debt: 140, incomeTax: 20, pretaxIncome: 100 },
      { incomeTax: 20, pretaxIncome: 100 },
    ];
    // capital 0 = 500, capital 1 = 540, average 520; rate 20 -> 100 x 0.8 / 520
    const m = leaseAndTaxMetrics(sec(years), { industry: null });
    expect(m.taxRate3y).toBe(20);
    expect(m.roic3yTax).toBe(15.38);
    expect(leaseAndTaxMetrics(sec([{ ...years[0], equity: -900 }, years[1], years[2]]), { industry: null }).roic3yTax).toBeNull();
  });
});
