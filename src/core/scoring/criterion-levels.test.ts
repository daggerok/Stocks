/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { REGISTRY } from '../metrics';
import { COMPOUNDER_DEFS, CRITERION_LADDERS, LADDERS, scoreStockRow, STOCK_DEFS } from './buy-criteria';
import { criterionLevels, levelsWords } from './criterion-levels';

const DEFS = STOCK_DEFS.concat(COMPOUNDER_DEFS);
const BANK = 'Banks - Regional', REIT = 'REIT - Office', PLAIN = 'Software - Application';
const judged = (id: string, metrics: Record<string, unknown>, industry = PLAIN): number | null =>
  scoreStockRow('X', null, industry, metrics).criteria.filter((j) => j.id === id)[0].score;

describe('levels of the buy criteria in words', () => {
  test('a ladder reads best first, with its rest at the end', () => {
    expect(levelsWords({ dir: 'low', bounds: [10, 15], first: 2, rest: -3 })).toEqual({ en: '+2 up to 10, +1 up to 15, -3 above 15', ru: '+2 до 10, +1 до 15, -3 выше 15' });
    expect(levelsWords({ dir: 'high', bounds: [5, 0], first: 1, rest: -1 }).en).toBe('+1 from 5, 0 from 0, -1 below 0');
  });

  test('every criterion says its levels in the Guide with numbers, none sends the reader to a formula', () => {
    const bad = DEFS.filter((d) => {
      const guide = REGISTRY.byId[d.id].guide, words = criterionLevels(d.id);
      return !guide.en.includes(words.en) || !guide.ru.includes(words.ru) || /see the formula|см\. формулу/.test(guide.en + guide.ru) || (d.id !== 'cCreditRating' && !/[+]\d/.test(words.en));
    });
    expect(bad.map((d) => d.id)).toEqual([]);
    expect(DEFS.filter((d) => CRITERION_LADDERS[d.id]).length).toBeGreaterThan(40);
  });

  test('dividend cover: the three ladders of the text are the ones the code judges with', () => {
    const words = criterionLevels('cDivCover').en;
    [LADDERS.cover, LADDERS.coverReit, LADDERS.coverProfit].forEach((l) => expect(words).toContain(levelsWords(l).en));
    const pays = { dividendYield: 3 };
    expect([40, 60, 75, 90, 100, 101].map((v) => judged('cDivCover', { ...pays, fcfPayout: v }))).toEqual([2, 1, 0, -1, -2, -3]);
    expect([70, 80, 85, 100, 101].map((v) => judged('cDivCover', { ...pays, ffoPayoutApprox: v }, REIT))).toEqual([2, 1, 0, -1, -2]);
    expect([35, 60, 75, 90, 100, 101].map((v) => judged('cDivCover', { ...pays, payoutRatio: v }, BANK))).toEqual([2, 1, 0, -1, -2, -3]);
    expect(judged('cDivCover', { ...pays, fcfTtm: -1 })).toBe(-3);
  });

  test('the criteria without a ladder are judged as their text says', () => {
    expect([4, 2, 4.1, 6, 1.25, 1.9, 0.7, 0.6, 6.1, 8, 8.1].map((v) => judged('cYield', { dividendYield: v }))).toEqual([2, 2, 1, 1, 1, 1, 0, -1, -1, -1, -2]);
    const grows = (a: number, b: number, c: number) => judged('cSteadyGrowth1Y3Y5Y', { revenueGrowth: a, revenueGrowth3y: b, revenueGrowth5y: c });
    expect([grows(3, 3, 3), grows(0, 3, 9), grows(-1, 3, 9), grows(-1, -1, 9), grows(-1, -1, -1)]).toEqual([2, 1, -1, -2, -2]);
    const flow = (a: number, b: number) => judged('cFcfTrend3Y5Y', { dividendYield: 1, fcfGrowth3y: a, fcfGrowth5y: b });
    expect([flow(5, 5), flow(0, 9), flow(-1, 9), flow(-1, -1)]).toEqual([2, 1, -1, -2]);
    const credit = (ic: number, nd?: number) => judged('cCreditProxy', { interestCoverage: ic, ...(nd === undefined ? {} : { netDebtToEbitda: nd }) });
    expect([credit(10, 1.5), credit(4, 3), credit(2.5, 4), credit(1.5, 9), credit(1.4, 0)]).toEqual([2, 1, 0, -1, -2]);
    expect([credit(10), credit(4), credit(2.5), credit(2.4)]).toEqual([1, 0, -1, -2]);
    expect([judged('cNoCut5Y', { dividendYield: 1, dividendCut5y: false }), judged('cNoCut5Y', { dividendYield: 1, dividendCut5y: true })]).toEqual([1, -2]);
  });

  test('caps and special cases named in the text', () => {
    expect([judged('cRoe', { roe: 30 }), judged('cRoe', { roe: 30, debtToEquity: 2.1 })]).toEqual([3, 1]);
    expect(judged('cPe', { netIncomeTtm: -5 })).toBe(-3);
    expect(judged('cPFcf', { fcfTtm: -5 })).toBe(-3);
    expect(judged('cInterestCoverage', { interestCoverageNote: 'no debt' })).toBe(3);
    expect([judged('cDebtToEquity', { debtToEquity: 1 }), judged('cDebtToEquity', { debtToEquity: 1 }, REIT)]).toEqual([0, 0]);
    expect([judged('cDebtToEquity', { debtToEquity: 3 }), judged('cDebtToEquity', { debtToEquity: 3 }, REIT)]).toEqual([-2, -2]);
    expect([judged('cDebtToEquity', { debtToEquity: 2 }), judged('cDebtToEquity', { debtToEquity: 2 }, REIT)]).toEqual([-1, -1]);
    expect([judged('cDebtToEquity', { debtToEquity: 0.5 }), judged('cDebtToEquity', { debtToEquity: 1.5 }, REIT)]).toEqual([1, 0]);
  });
});
