/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { outdatedTtm, staleTtm } from './index';

const both = (sec: Parameters<typeof staleTtm>[0], asOf: string | null) => [staleTtm(sec, asOf), outdatedTtm(sec, asOf)];

describe('age of a TTM', () => {
  test('a filer of quarterly reports: 200 days, then neither multiples nor amounts (GYRO: the quarters end in 2014)', () => {
    const us = { annualForm: '10-K', ttmIsAnnual: false, ttm: { end: '2026-03-31' } };
    expect(both(us, '2026-10-17')).toEqual([false, false]); // 200 days
    expect(both(us, '2026-10-18')).toEqual([true, true]);
    expect(both({ ...us, ttm: { end: '2014-12-31' } }, '2026-12-24')).toEqual([true, true]);
  });

  test('a half-year filer of 20-F reports keeps its TTM until 12 months, then loses the multiples only (N29)', () => {
    const half = { annualForm: '20-F', ttmIsAnnual: false, ttm: { end: '2025-06-30' } };
    expect(both(half, '2026-04-30')).toEqual([false, false]); // the 20-F of December is due in April: 304 days
    expect(both(half, '2026-07-01')).toEqual([true, false]);
    expect(both({ ...half, annualForm: '40-F' }, '2026-04-30')).toEqual([false, false]);
    expect(both({ ttmIsAnnual: true, ttm: { end: '2025-03-31' } }, '2026-03-31')).toEqual([false, false]);
    expect(both({ ttmIsAnnual: true, ttm: { end: '2025-03-31' } }, '2026-04-02')).toEqual([true, false]);
  });

  test('without a layer, an end or a close nothing is stale', () => {
    expect([both(null, '2027-01-01'), both({ ttm: null }, '2027-01-01'), both({ ttm: { end: '2020-12-31' } }, null)]).toEqual([[false, false], [false, false], [false, false]]);
  });
});
