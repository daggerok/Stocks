/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { combineVerdicts, logTrend, median, ownHistoryStats, ownHistoryVerdict, rulesOf, verdictFromMetrics, type Num, type OwnHistoryStats, type OwnHistoryVerdict } from './own-history';

const dates = ['2020-01-31', '2021-01-31', '2022-01-31'];
/** statistics written as (pct, vsMedian, expensiveShare, trend), the rest filled to match */
const stats = (current: number, pct: number, vsMedian: number, expensiveShare: number, trend: Num): OwnHistoryStats =>
  ({ months: 120, current, pct, median: current / vsMedian, vsMedian, expensiveShare, trend });

describe('own history statistics', () => {
  test('median', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([5])).toBe(5);
    expect(median([3, 1, 2])).toBe(2);
  });

  test('logTrend', () => {
    expect(logTrend([30, 30, 30].map((value, i) => ({ date: dates[i], value })))).toBe(0);
    expect(logTrend([40, 36, 32.4].map((value, i) => ({ date: dates[i], value })))).toBe(-9.99);
    expect(logTrend([{ date: dates[0], value: 30 }])).toBeNull();
  });

  test('ownHistoryStats of twelve months 20 to 42', () => {
    const months = Array.from({ length: 12 }, (_, i) => ({ date: `2025-${String(i + 1).padStart(2, '0')}-28`, value: 20 + 2 * i }));
    expect(ownHistoryStats(months, 31, 25, 12)).toEqual({ months: 12, current: 31, pct: 50, median: 31, vsMedian: 1, expensiveShare: 75, trend: 122.25 });
    expect(ownHistoryStats(months, 31, 25, 13)).toBeNull();
  });
});

describe('ownHistoryVerdict with the P/E rules (bound 25)', () => {
  const cases: Array<[string, Num, OwnHistoryStats | null, Num, OwnHistoryVerdict]> = [
    ['a', null, stats(1, 50, 1, 50, 0), 10, 'notEnoughHistory'],
    ['b', 18, null, null, 'notExpensive'],
    ['c', 25, null, null, 'notExpensive'],
    ['d', 30, null, null, 'notEnoughHistory'],
    ['e', 39, stats(39, 95, 1.5, 40, 6), 20, 'aboveOwnHistory'],
    ['f', 34, stats(34, 30, 0.9, 100, -5), 15, 'expensiveDerating'],
    ['g', 34, stats(34, 30, 0.9, 100, -5), 4, 'alwaysExpensive'],
    ['h', 34, stats(34, 30, 0.9, 100, -5), null, 'alwaysExpensive'],
    ['i', 34, stats(34, 60, 1.05, 90, 1), 5, 'alwaysExpensive'],
    ['j', 30, stats(30, 70, 1.2, 40, 2), 5, 'expensiveUnclear'],
    ['k', 39, stats(39, 85, 1.25, 90, 3), 5, 'expensiveUnclear'],
    ['l', 39, stats(39, 79.9, 1.5, 40, 3), 5, 'expensiveUnclear'],
    ['m', 34, stats(34, 30, 0.9, 40, -5), 15, 'expensiveDerating'],
    ['n', 34, stats(34, 30, 0.9, 40, -5), 2, 'expensiveUnclear'],
  ];
  cases.forEach(([name, current, s, growth, expected]) => {
    test(`case ${name}`, () => { expect(ownHistoryVerdict(current, s, growth, rulesOf('pe'))).toBe(expected); });
  });
});

describe('combineVerdicts', () => {
  test('the worst judged verdict wins', () => {
    expect(combineVerdicts(['notExpensive', 'aboveOwnHistory'])).toBe('aboveOwnHistory');
    expect(combineVerdicts(['notEnoughHistory', 'alwaysExpensive'])).toBe('alwaysExpensive');
    expect(combineVerdicts(['notEnoughHistory', 'notEnoughHistory'])).toBe('notEnoughHistory');
    expect(combineVerdicts(['expensiveDerating', 'alwaysExpensive'])).toBe('alwaysExpensive');
    expect(combineVerdicts([])).toBe('notEnoughHistory');
  });
});

describe('verdictFromMetrics reads the published feed keys', () => {
  test('each verdict from the keys of one row', () => {
    expect(verdictFromMetrics('pe', { peOwn: 18 }, null)).toBe('notExpensive');
    expect(verdictFromMetrics('pe', { peOwn: 30 }, null)).toBe('notEnoughHistory');
    expect(verdictFromMetrics('pe', {}, 10)).toBe('notEnoughHistory');
    expect(verdictFromMetrics('pe', { peOwn: 39, pePct10y: 95, peVsMedian10y: 1.5, peExpensiveShare10y: 40, peTrend10y: 6 }, 20)).toBe('aboveOwnHistory');
    expect(verdictFromMetrics('pe', { peOwn: 34, pePct10y: 30, peVsMedian10y: 0.9, peExpensiveShare10y: 100, peTrend10y: -5 }, 15)).toBe('expensiveDerating');
    expect(verdictFromMetrics('pFcf', { pFcfOwn: 34, pFcfPct10y: 60, pFcfVsMedian10y: 1.05, pFcfExpensiveShare10y: 90, pFcfTrend10y: 1 }, 5)).toBe('alwaysExpensive');
  });
});
