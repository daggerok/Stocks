/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import type { SecFundamentals } from '../sec/companyfacts';
import { OWN_HISTORY_METRIC_KEYS, ownHistoryMetrics, ownHistorySeries } from './own-history';

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
/** one close on the 28th of every month, 2015-01 to 2025-12 (132 months), close 10 + i */
const days = Array.from({ length: 132 }, (_, i) => ({ date: iso(2015, i, 28), close: 10 + i }));
/** 28 calendar quarters, newest first, ending 2025-09-30: net income 10, CFO 15, capex 5, operating income 20, revenue 100, debt 50, cash 30, 100 diluted shares */
function sec(): SecFundamentals {
  const ends: string[] = [], starts: string[] = [];
  for (let k = 0; k < 28; k += 1) { ends.push(iso(2025, 9 - 3 * k, 0)); starts.push(iso(2025, 6 - 3 * k, 1)); }
  const fill = (v: number) => ends.map(() => v);
  return {
    currency: 'USD', units: {}, fy: { end: [] }, ttm: {}, checks: { balance: null, grossProfit: null, quarterSum: null },
    quarters: { end: ends, start: starts, netIncome: fill(10), cfo: fill(15), capex: fill(5), operatingIncome: fill(20), revenue: fill(100), debt: fill(50), cash: fill(30), sharesDiluted: fill(100) },
  } as unknown as SecFundamentals;
}

const allNull = Object.fromEntries(OWN_HISTORY_METRIC_KEYS.map((k) => [k, null]));

describe('ownHistoryMetrics', () => {
  test('12 keys, all null without prices, with a non-USD layer and without a price', () => {
    expect(Object.keys(ownHistoryMetrics([], 100, null)).sort()).toEqual([...OWN_HISTORY_METRIC_KEYS].sort());
    expect<Record<string, unknown>>(ownHistoryMetrics([], 100, null)).toEqual(allNull);
    expect<Record<string, unknown>>(ownHistoryMetrics([], 100, { currency: 'EUR' } as unknown as SecFundamentals)).toEqual(allNull);
    expect<Record<string, unknown>>(ownHistoryMetrics([], null, null)).toEqual(allNull);
  });

  test('a close before a spin-off is valued at the price of that day', () => {
    const plain = ownHistorySeries(days, 141, sec()), spun = ownHistorySeries(days, 141, { ...sec(), priceBasis: [{ date: '2025-10-01', ratio: 1.25 }] });
    const at = (list: typeof plain, date: string) => list.find((m) => m.date === date) as (typeof plain)[number];
    expect(at(spun, '2025-08-28').pe).toBeCloseTo((at(plain, '2025-08-28').pe as number) * 1.25, 6);
    expect(at(spun, '2025-08-28').close).toBe(at(plain, '2025-08-28').close);
    expect(at(spun, '2025-10-28')).toEqual(at(plain, '2025-10-28'));
  });

  test('ownHistorySeries: the window of month ends with the four multiples, the last month is the one ownHistoryMetrics uses', () => {
    const series = ownHistorySeries(days, 141, sec());
    const last = series[series.length - 1];
    expect(series[0].date >= '2015-12-01' && series[0].date <= '2016-01-31').toBe(true);
    expect(last).toEqual({ date: '2025-12-28', close: 141, pe: 141 * 100 / 40, pFcf: 141 * 100 / 40, evEbit: (14100 + 20) / 80, evSales: (14100 + 20) / 400 });
    expect(series[0].pe).toBeNull(); // no 4 quarters known yet
    const m = ownHistoryMetrics(days, 141, sec());
    expect(m.peOwn).toBe(Math.round((last.pe as number) * 100) / 100);
    expect(m.evEbit).toBe(Math.round((last.evEbit as number) * 100) / 100);
  });

  test('a 12-month sum counts for 200 days after the end of its newest quarter, today and in a past month', () => {
    const fresh = sec();
    const upTo = (date: string) => [...days.filter((d) => d.date < date), { date, close: 141 }];
    // the newest quarter ended 2025-09-30: 200 days later is 2026-04-18
    expect(ownHistoryMetrics(upTo('2026-04-18'), 141, fresh)).toMatchObject({ peOwn: 352.5, pFcfOwn: 352.5, evEbit: 176.5, evSales: 35.3 });
    expect(ownHistoryMetrics(upTo('2026-04-19'), 141, fresh)).toMatchObject({ peOwn: null, pFcfOwn: null, evEbit: null, evSales: null, pePct10y: null });
    // not 60 days old yet, still the newest sum of today
    expect(ownHistoryMetrics(upTo('2025-10-28'), 141, fresh).peOwn).toBe(352.5);
    const month = (date: string) => ownHistorySeries([...days, { date: '2026-04-18', close: 141 }, { date: '2026-05-28', close: 141 }], 141, fresh).find((m) => m.date === date);
    expect(month('2026-04-18')?.pe).toBe(352.5);
    expect(month('2026-05-28')).toEqual({ date: '2026-05-28', close: 141, pe: null, pFcf: null, evEbit: null, evSales: null });
  });

  test('ownHistorySeries is [] without prices, with a non-USD layer, without a price and for a short price history', () => {
    expect(ownHistorySeries([], 100, null)).toEqual([]);
    expect(ownHistorySeries([], 100, { currency: 'EUR' } as unknown as SecFundamentals)).toEqual([]);
    expect(ownHistorySeries([], null, null)).toEqual([]);
    expect(ownHistorySeries(days.slice(40), 141, sec())).toEqual([]);
  });

  test('a published layer with the counts typed in millions (McDonald\'s way) gives the multiples of the counts in shares', () => {
    const layer = (shares: number, eps: number) => { const s = sec(); s.quarters.sharesDiluted = s.quarters.end.map(() => shares); s.quarters.epsDiluted = s.quarters.end.map(() => eps); return s; };
    const right = ownHistoryMetrics(days, 141, layer(100000000, 0.0000001));
    const typed = ownHistoryMetrics(days, 141, layer(100, 0.0000001));
    expect(right.peOwn).toBeGreaterThan(1);
    expect(typed).toEqual(right);
  });
});
