/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import type { SecFundamentals } from '../sec/companyfacts';
import { OWN_HISTORY_METRIC_KEYS, ownHistoryMetrics } from './own-history';

const allNull = Object.fromEntries(OWN_HISTORY_METRIC_KEYS.map((k) => [k, null]));

describe('ownHistoryMetrics', () => {
  test('12 keys, all null without prices, with a non-USD layer and without a price', () => {
    expect(Object.keys(ownHistoryMetrics([], 100, null)).sort()).toEqual([...OWN_HISTORY_METRIC_KEYS].sort());
    expect<Record<string, unknown>>(ownHistoryMetrics([], 100, null)).toEqual(allNull);
    expect<Record<string, unknown>>(ownHistoryMetrics([], 100, { currency: 'EUR' } as unknown as SecFundamentals)).toEqual(allNull);
    expect<Record<string, unknown>>(ownHistoryMetrics([], null, null)).toEqual(allNull);
  });
});
