/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { oldValuationDate } from './valuation-date';

test('the day of a kept valuation, only when it is before the price and only on numbers of the market cap', () => {
  const kept = { valuationAsOf: '2026-12-01', asOfDate: '2026-12-24' };
  expect([oldValuationDate(kept, 'marketCap'), oldValuationDate(kept, 'pe'), oldValuationDate(kept, 'roic')]).toEqual(['2026-12-01', '2026-12-01', null]);
  expect(oldValuationDate({ ...kept, valuationAsOf: '2026-12-24' }, 'pe')).toBeNull();
  expect([oldValuationDate({ asOfDate: '2026-12-24' }, 'pe'), oldValuationDate(null, 'pe')]).toEqual([null, null]);
});
