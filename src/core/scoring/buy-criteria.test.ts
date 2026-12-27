/// <reference types="bun" />
/// <reference types="node" />
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { orderRows, passes } from './buy-order';
import { buildCriteriaSnapshot, CRITERIA_FIELDS, CRITERIA_VERSION } from './buy-snapshot';
import { loadPresets } from '../screener/load-presets';
import { validatePreset } from '../screener/validate';
import { metricGroup, REGISTRY } from '../metrics';
import { stockRow } from '../screener/rows';
import { COMPOUNDER_CRITERION_IDS, COMPOUNDER_DEFS, CRITERION_ICONS, ETF_DEFS, STOCK_DEFS, STOP_ICONS, STOP_TITLES, buyMetrics, redFlagsOf, scoreEtf, scoreStock, scoreStockRow, step, type Config, type EtfInput, type StockInput } from './buy-criteria';

const cfg: Config = { roicHurdle: 9, chowderHurdle: 12, chowderHurdleUtilitiesTelecom: 8, minMarketCap: 2e9, topN: 50 };
const stock = (industry: string, metrics: Record<string, unknown>, sector = 'X'): StockInput => ({ ticker: 'T', sector, industry, metrics });
const sum = (r: ReturnType<typeof scoreStock>, g: string) => { const x = r.groups.find((y) => y.id === g)!; return [x.sum, x.judged]; };
const sc = (r: ReturnType<typeof scoreStock>, id: string) => r.criteria.find((j) => j.id === id)!;

describe('step', () => {
  const lv = { dir: 'low' as const, bounds: [10, 15, 20, 25, 35, 50], first: 3, rest: -3 };
  test('cases', () => {
    expect(step(39.21, lv)).toBe(-2);
    expect(step(10, lv)).toBe(3);
    expect(step(50.01, lv)).toBe(-3);
    expect(step(null, lv)).toBeNull();
    expect(step(0.74, { dir: 'high', bounds: [1.3, 1.1, 0.9, 0.75], first: 2, rest: -2 })).toBe(-2);
  });
});

const JNJ = { pe: 39.21, forwardPe: 22.78, ps: 6.23, forwardPs: 5.78, pFcf: 30.07, pb: 7.59, evEbitda: null, peg: 4.23, pePct5y: 98.36, pFcfPct5y: 95.08, range52w: 76.46, pctFromAth: -6.71, yieldVsAvg5y: 0.74,
  roic: 21.41, roe: 19.74, fcfMargin: 20.91, fcfToNi: 1.28, grossMarginSlope3y: -0.39, operatingMarginSlope3y: null, fcfVolatility5y: 8.5,
  revenueGrowth5y: 2.67, revenueGrowth3y: 5.6, revenueGrowth: 6.05, epsGrowth5y: 14.89, epsGrowth3y: 17.9, fcfGrowth5y: -0.49, fcfGrowth3y: 4.65, epsGrowthNextYearEst: 5.39,
  dividendYield: 2, dividendGrowth: 4.68, dividendGrowth3y: 4.92, dividendGrowth5y: 5.25, dividendStreak: 29, dividendCut10y: false, dividendCut5y: false, payoutRatio: 46.19, fcfPayout: 62.85, sharesChange5y: -1.88,
  debtToEquity: 0.61, netDebtToEbitda: null, interestCoverage: 19.03, quickRatio: 0.69, debtGrowth3y: 6.62, ebitdaGrowth3y: null, cfoGrowth3y: 4.99, fcfNegativeYears: 0 };

test('JNJ worked example', () => {
  const r = scoreStock(stock('Drug Manufacturers - General', JNJ, 'Healthcare'), cfg);
  expect(sum(r, 'valuation')).toEqual([-13, 8]);
  expect(sum(r, 'entry')).toEqual([-7, 4]);
  expect(sum(r, 'quality')).toEqual([10, 6]);
  expect(sum(r, 'growth')).toEqual([1, 8]);
  expect(sum(r, 'dividends')).toEqual([4, 11]);
  expect(sum(r, 'safety')).toEqual([3, 5]);
  const rank = r.groups.reduce((a, g) => a + (g.sum ?? 0), 0);
  expect(rank).toBe(-2);
  expect(r.stops.map((s) => s.id)).toEqual(['stopExpensiveVsOwn5Y']);
  expect(r.tags).toContain('balancedCompounder5Y');
  expect(r.derived.divVsFcfGap5y).toBeGreaterThan(3.82);
  expect(r.derived.divVsFcfGap5y).toBeLessThan(3.84);
});

test('reit', () => {
  const r = scoreStock(stock('REIT - Retail', { pe: 40.13, pFfo: 13.73, ps: 8.99, forwardPs: 8.91, pFcf: 14.05, pb: 1.41, payoutRatio: 275.92, ffoPayoutApprox: 74.36, interestCoverage: 2.24, debtToEquity: 0.74, quickRatio: 0.41, dividendYield: 5.49, dividendGrowth5y: 5.13, dividendStreak: 1, dividendCut10y: false }), cfg);
  expect(sc(r, 'cPe').na).toBe('not-applicable');
  expect(sc(r, 'cPFfo').score).toBe(1);
  expect(sc(r, 'cPs').score).toBe(-2);
  expect(sc(r, 'cPFcf').score).toBe(2);
  expect(sc(r, 'cPb').score).toBe(2);
  expect(sum(r, 'valuation')).toEqual([1, 5]);
  expect(sc(r, 'cPayout').na).toBe('not-applicable');
  expect(sc(r, 'cDivCover').score).toBe(1);
  expect(sc(r, 'cInterestCoverage').score).toBe(-1);
  expect(sc(r, 'cDebtToEquity').score).toBe(1);
  expect(sc(r, 'cQuickRatio').na).toBe('not-applicable');
  expect(sc(r, 'cStreak').score).toBe(0);
  expect(sc(r, 'cYield').score).toBe(1);
  expect(sc(r, 'cChowder5Y').score).toBe(0);
  expect(r.stops).toEqual([]);
});

test('bank', () => {
  const r = scoreStock(stock('Banks - Diversified', { pe: 12.67, pb: 2.29, roe: 17.72, debtToEquity: 1.38, payoutRatio: 29.14, dividendYield: 1.97, dividendStreak: 15, dividendCut10y: false, fcfNegativeYears: 3 }), cfg);
  expect(sc(r, 'cPe').score).toBe(2);
  expect(sc(r, 'cPb').score).toBe(1);
  expect(sc(r, 'cRoe').score).toBe(1);
  expect(sc(r, 'cPFcf').na).toBe('not-applicable');
  expect(sc(r, 'cPayout').score).toBe(2);
  expect(sc(r, 'cDivCover').score).toBe(2);
  expect(sc(r, 'cStreak').score).toBe(2);
  expect(sum(r, 'safety')).toEqual([null, 0]);
  expect(r.stops.map((s) => s.id)).not.toContain('stopFcfNegative2Y');
});

describe('stops', () => {
  const ids = (m: Record<string, unknown>) => scoreStock(stock('Software', m), cfg).stops.map((s) => s.id);
  test('yield trap', () => {
    expect(ids({ dividendYield: 7, perf1y: -25 })).toContain('stopYieldTrap1Y5Y');
    expect(ids({ dividendYield: 7, perf1y: -5, yieldVsAvg5y: 1.0 })).not.toContain('stopYieldTrap1Y5Y');
  });
  test('dividend outpaces fcf', () => {
    const base = { dividendGrowth5y: 12, fcfGrowth5y: 2, sharesChange5y: 0, dividendYield: 2 };
    const a = scoreStock(stock('Software', { ...base, fcfPayout: 70 }), cfg);
    expect(a.derived.divVsFcfGap5y).toBeCloseTo(10, 5);
    expect(a.stops.map((s) => s.id)).toContain('stopDivOutpacesFcf5Y');
    const b = scoreStock(stock('Software', { ...base, fcfPayout: 40 }), cfg);
    expect(b.stops.map((s) => s.id)).not.toContain('stopDivOutpacesFcf5Y');
    expect(sc(b, 'cDivVsFcf5Y').score).toBe(-2);
  });
  test('margins, payout, expensive', () => {
    expect(ids({ grossMarginSlope3y: -1.2, operatingMarginSlope3y: -1 })).toContain('stopMarginsFalling3Y');
    expect(ids({ fcfPayout: 100.5, dividendYield: 2 })).toContain('stopPayoutAboveFcf');
    expect(ids({ pFcfPct5y: null, pePct5y: 91 })).toContain('stopExpensiveVsOwn5Y');
  });
});

describe('etf', () => {
  const etf = (t: string, over: Partial<EtfInput>, metrics: Record<string, unknown>): EtfInput => ({ ticker: t, name: t, category: '', terValue: null, metrics, methodClass: null, taxForm: 'unknown', taxVerified: false, qualifiedDividendPct: null, ...over });
  const e = (r: ReturnType<typeof scoreEtf>, id: string) => r.criteria.find((j) => j.id === id)!;
  test('SCHD', () => {
    const r = scoreEtf(etf('SCHD', { terValue: 0.06 }, { cagr5y: 10.87, vsSpy1y: 25.25, vsSpy3y: -0.08, vsSpy5y: -0.34, vsQqq1y: 27.4, vsQqq3y: -1.43, vsQqq5y: -0.88, maxDrawdown5y: -16.84, dividendYield: 2.95, dividendGrowth5y: 9.13, dividendStreak: 13, dividendCut10y: false }), cfg);
    expect([e(r, 'eCost').score, e(r, 'eRule72').score, e(r, 'eVsSpy').score, e(r, 'eVsQqq').score, e(r, 'eDrawdown').score, e(r, 'eDivGrowth').score, e(r, 'eStreak').score, e(r, 'eNoCut10Y').score]).toEqual([2, 1, 0, -1, 1, 1, 2, 1]);
    expect(e(r, 'eNavErosion').na).toBe('not-applicable');
    expect(r.derived.yearsToDouble).toBeCloseTo(6.62, 1);
  });
  test('MLPX', () => {
    const r = scoreEtf(etf('MLPX', { terValue: 0.45 }, { cagr5y: 21.28, vsSpy1y: 19.8, vsSpy3y: 6.71, vsSpy5y: 11.28, vsQqq1y: 21.97, vsQqq3y: 5.23, vsQqq5y: 10.64, maxDrawdown5y: -19.72 }), cfg);
    expect([e(r, 'eVsSpy').score, e(r, 'eVsQqq').score, e(r, 'eRule72').score, e(r, 'eCost').score, e(r, 'eDrawdown').score]).toEqual([3, 3, 3, -1, 1]);
  });
  test('SPYM', () => {
    const r = scoreEtf(etf('SPYM', { terValue: 0.02 }, { cagr5y: 11.51, vsSpy1y: 0.05, vsSpy3y: 0.04, vsSpy5y: 0.06, vsQqq1y: 2.2, vsQqq3y: -1.26, vsQqq5y: -0.48, maxDrawdown5y: -24.48 }), cfg);
    expect([e(r, 'eCost').score, e(r, 'eRule72').score, e(r, 'eVsSpy').score, e(r, 'eVsQqq').score, e(r, 'eDrawdown').score]).toEqual([2, 1, 0, -1, 0]);
  });
  test('QQQI and K-1', () => {
    const r = scoreEtf(etf('QQQI', { terValue: 0.68, methodClass: 'covered-call' }, { tr1y: 4.06, vsSpy1y: -3.99, vsQqq1y: -1.84, perf1y: -13.67, dividendYield: 13 }), cfg);
    expect([e(r, 'eCost').score, e(r, 'eRule72').score, e(r, 'eVsSpy').score, e(r, 'eVsQqq').score, e(r, 'eNavErosion').score]).toEqual([-2, -2, -1, -1, -2]);
    expect(r.derived.yearsToDouble).toBeCloseTo(17.7, 1);
    expect(r.stops.map((s) => s.id)).toContain('stopNavErosion');
    const k = scoreEtf(etf('K', { taxForm: 'k1' }, {}), cfg);
    expect(e(k, 'eTax').score).toBe(-3);
    expect(k.stops.map((s) => s.id)).toContain('stopK1');
    const spyi = scoreEtf(etf('SPYI', { methodClass: 'covered-call' }, { perf3y: 2.53 }), cfg);
    expect(e(spyi, 'eNavErosion').score).toBe(1);
    const jepq = scoreEtf(etf('JEPQ', { methodClass: 'covered-call' }, { perf3y: 9.38 }), cfg);
    expect(e(jepq, 'eNavErosion').score).toBe(2);
  });
});

test('orderRows', () => {
  const rows = [{ ticker: 'A', rank: 5, stopped: false, range52w: 80, pFcfPct5y: null }, { ticker: 'B', rank: 5, stopped: false, range52w: 20, pFcfPct5y: null }, { ticker: 'C', rank: 9, stopped: true, range52w: 1, pFcfPct5y: null }];
  expect(orderRows(rows).map((r) => r.ticker)).toEqual(['B', 'A', 'C']);
});

test('passes', () => {
  const range = [{ metric: 'dividendYield', op: 'range' as const, value: [2, 2.5], missing: 'fail' as const }];
  expect(passes({ dividendYield: 2.2 }, range)).toBe(true);
  expect(passes({}, range)).toBe(false);
  expect(passes({}, [{ ...range[0], missing: 'skip' }])).toBe(true);
});

describe('icons and red flags', () => {
  test('every criterion and stop has a non-empty icon and no icon repeats', () => {
    const all = [...STOCK_DEFS, ...COMPOUNDER_DEFS, ...ETF_DEFS].map((d) => d.icon ?? '').concat(Object.keys(STOP_TITLES).map((id) => STOP_ICONS[id] ?? ''));
    expect(all.filter((i) => i.length === 0)).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    expect(Object.keys(CRITERION_ICONS).length).toBe(STOCK_DEFS.length + COMPOUNDER_DEFS.length + ETF_DEFS.length);
    expect(CRITERION_ICONS.cDebtToEquity).toBe('💸');
    expect(CRITERION_ICONS.cNoCut5Y).toBe('✂️');
  });

  test('red flags are the criteria at -1 or lower, worst first; not applicable and no data are not counted', () => {
    // pe 60 -> -3, pb 10 -> -2, forwardPe 17 -> 0 (not a flag), bank rows skip P/FCF (not applicable)
    const r = scoreStock({ ticker: 'Demo', sector: 'X', industry: 'Software - Application', metrics: { pe: 60, pb: 10, forwardPe: 17 } }, cfg);
    const flags = redFlagsOf(r);
    expect(flags.map((j) => [j.id, j.score])).toEqual([['cPe', -3], ['cPb', -2]]);
    const m = buyMetrics(r);
    expect(m.redFlagCount).toBe(2);
    expect(m.redFlags).toBe('💰 P/E -3, 📚 P/B -2');
    const bank = scoreStock({ ticker: '1111', sector: 'X', industry: 'Banks - Diversified', metrics: { pe: 12, fcfNegativeYears: 3 } }, cfg);
    expect(buyMetrics(bank).redFlagCount).toBe(0);
    expect(buyMetrics(bank).redFlags).toBe('');
  });
});

describe('ETF data maps (used by the ETF criteria in phase E1)', () => {
  const method = JSON.parse(readFileSync(join(__dirname, 'buy-etf-method.json'), 'utf8')) as Record<string, { class: string; status: string }>;
  const tax = JSON.parse(readFileSync(join(__dirname, 'buy-etf-tax.json'), 'utf8')) as Record<string, { taxForm: string; status: string; source?: string }>;
  const lists = JSON.parse(readFileSync(join(__dirname, 'buy-etf-lists.json'), 'utf8')) as Record<string, string[]>;
  test('71 funds, the same tickers in both maps, methods are drafts, verified tax forms name their source, every listed ticker is known', () => {
    expect(Object.keys(method).length).toBe(71);
    expect(Object.keys(tax).sort()).toEqual(Object.keys(method).sort());
    expect(Object.values(method).every((m) => m.status === 'draft')).toBe(true);
    expect(Object.entries(tax).filter(([, t]) => (t.status === 'verified' ? t.taxForm !== '1099' || !t.source : t.status !== 'draft' || t.taxForm !== 'unknown'))).toEqual([]);
    // BALT is not on the SEC list of fund series, so nothing proves its tax form yet
    expect(Object.keys(tax).filter((t) => tax[t].status !== 'verified')).toEqual(['BALT']);
    expect(Object.values(lists).flat().filter((t) => !method[t])).toEqual([]);
  });
});

describe('compounder criteria (plan compounder-tools-da4f86e6, S-C2)', () => {
  const run = (m: Record<string, unknown>, industry = 'Software - Application') => buyMetrics(scoreStockRow('T', 'Technology', industry, m));
  const PE = { peOwn: 34, pePct10y: 30, peVsMedian10y: 0.9, peExpensiveShare10y: 100, peTrend10y: -5, epsGrowth5y: 15 };
  const PFCF = { pFcfOwn: 39, pFcfPct10y: 95, pFcfVsMedian10y: 1.5, pFcfExpensiveShare10y: 40, pFcfTrend10y: 6 };

  test('own history: the verdict of each multiple and the worse of the two', () => {
    const a = run(PE);
    expect([a.cOwnHistoryPe10Y, a.cOwnHistoryPFcf10Y, a.cOwnHistory10Y]).toEqual([1, null, 1]);
    const b = run({ ...PE, ...PFCF });
    expect([b.cOwnHistoryPFcf10Y, b.cOwnHistory10Y]).toEqual([-3, -3]);
    const c = run({ peOwn: 18 });
    expect([c.cOwnHistoryPe10Y, c.cOwnHistory10Y]).toEqual([2, 2]);
    expect(run({ peOwn: 18 }, 'REIT - Retail').cOwnHistoryPe10Y).toBeNull();
  });

  test('capex, ROCE, lowest ROIC and the worst years', () => {
    expect([8, 30, 60].map((v) => run({ capexToCfo5y: v }).cCapexToCfo5Y)).toEqual([2, 0, -2]);
    expect(run({ capexToRevenue5y: 5 }).cCapexToRevenue5Y).toBe(1);
    expect(run({ roce: 26 }).cRoce).toBe(3);
    expect(run({ roicMin10y: 13 }).cRoicStable10Y).toBe(2);
    expect([-4, -25].map((v) => run({ revenueWorstYear10y: v }).cRevenueResilience10Y)).toEqual([1, -2]);
    expect(run({ ebitWorstYear10y: -15 }).cEbitResilience10Y).toBe(0);
  });

  test('the nine live next to the criteria: criteria.json columns, defs, group sums, rank, red flags and the version do not change', () => {
    expect(COMPOUNDER_CRITERION_IDS).toEqual(['cOwnHistoryPe10Y', 'cOwnHistoryPFcf10Y', 'cOwnHistory10Y', 'cRoicStable10Y', 'cRoce', 'cCapexToCfo5Y', 'cCapexToRevenue5Y', 'cRevenueResilience10Y', 'cEbitResilience10Y']);
    expect(COMPOUNDER_CRITERION_IDS.length).toBe(9);
    expect(STOCK_DEFS.length).toBe(51);
    expect(CRITERIA_FIELDS.length).toBe(127); // 125 and the two columns kept from criteriaVersion 2
    expect(CRITERIA_VERSION).toBe(3);
    COMPOUNDER_CRITERION_IDS.forEach((id) => {
      expect(STOCK_DEFS.some((d) => d.id === id)).toBe(false);
      expect(CRITERIA_FIELDS.indexOf(id)).toBe(-1);
    });
    expect(buildCriteriaSnapshot([], 'now').defs.some((d) => COMPOUNDER_CRITERION_IDS.indexOf(d.id) >= 0)).toBe(false);
    // the same stock with and without the values only the nine read: every integer of the 51, group sum, flag and the rank stay equal
    const base = { pe: 14, roic: 20, revenueGrowth5y: 9, epsGrowth5y: 15, roicMin5y: 5 };
    const only = { ...PE, ...PFCF, capexToCfo5y: 60, capexToRevenue5y: 20, roce: 26, revenueWorstYear10y: -25, ebitWorstYear10y: -50, roicMin10y: -3 };
    const x = scoreStockRow('A', 'Technology', 'Software - Application', base), y = scoreStockRow('B', 'Technology', 'Software - Application', { ...base, ...only });
    expect(y.criteria.length).toBe(51);
    expect(y.criteria.map((j) => [j.id, j.score])).toEqual(x.criteria.map((j) => [j.id, j.score]));
    expect(y.groups.map((g) => [g.id, g.sum, g.judged])).toEqual(x.groups.map((g) => [g.id, g.sum, g.judged]));
    expect(redFlagsOf(y).map((j) => j.id)).toEqual(redFlagsOf(x).map((j) => j.id));
    expect(buyMetrics(y, false)).toEqual(buyMetrics(x, false));
    // the nine are judged all the same, in the order of COMPOUNDER_CRITERION_IDS
    expect((y.compounder ?? []).map((j) => j.score)).toEqual([1, -3, -3, -2, 3, -2, -2, -2, -2]);
    COMPOUNDER_CRITERION_IDS.forEach((id) => { expect(id in buyMetrics(y, false)).toBe(false); expect(id in buyMetrics(y)).toBe(true); });
  });

  test('the two presets load and validate; the nine are registered in the buy group and a screener row takes them from compounders-scores, not from the feed', () => {
    const ids = ['compounder-quality', 'compounder-buyable'];
    const presets = loadPresets().filter((p) => ids.indexOf(p.id) >= 0);
    expect(presets.map((p) => p.id)).toEqual(['compounder-buyable', 'compounder-quality']);
    expect(presets.flatMap((p) => validatePreset(p))).toEqual([]);
    expect(presets.find((p) => p.id === 'compounder-buyable')!.conditions.some((c) => c.metric === 'cOwnHistory10Y')).toBe(true);
    COMPOUNDER_CRITERION_IDS.forEach((id) => { expect(REGISTRY.byId[id].source).toBe('computed'); expect(metricGroup(REGISTRY.byId[id])).toBe('buy'); });
    const row = stockRow({ ticker: 'DEMO', sector: 'Technology', industry: 'Software - Application', metrics: { ...PE, roce: 26 } });
    COMPOUNDER_CRITERION_IDS.forEach((id) => expect(id in row.metrics).toBe(false));
  });
});
