/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { changedGroups, type PublishedStock } from './changed';

const stock = (): PublishedStock => ({
  meta: {
    ticker: 'AAAA', price: 10, asOfDate: '2026-01-02', metrics: { price: 10, pe: 20, ytd: 1, dividendYield: 2 },
    market: { price: 10, valuation: { pe: 20 }, returns: { ytd: 1 }, dividends: { dividendYield: 2 } },
    fundamentals: { asOf: '2025-12-31' }, history: { totalRows: 2 },
  },
  history: [{ Date: '2026-01-01', Close: '9' }, { Date: '2026-01-02', Close: '10' }],
});
const changed = (edit: (next: PublishedStock) => void): string => {
  const next = stock();
  edit(next);
  return changedGroups(stock(), next);
};

describe('changed groups', () => {
  test('one changed price names price only, the same files name nothing', () => {
    expect(changed((next) => { next.meta!.price = 11; })).toBe('price');
    expect(changed(() => {})).toBe('');
  });
  test('rows are counted and the groups keep their order', () => {
    expect(changed((next) => { next.history.push({ Date: '2026-01-05', Close: '11' }); next.meta!.price = 11; })).toBe('price,history(1)');
    expect(changed((next) => { next.meta!.metrics = { price: 10, pe: 20, ytd: 3, dividendYield: 4 }; })).toBe('dividends,returns');
    expect(changed((next) => { next.meta!.fundamentals = { asOf: '2026-03-31' }; })).toBe('other');
    expect(changed((next) => { next.meta!.metrics = { price: 10, pe: 21, ytd: 1, dividendYield: 2 }; })).toBe('other');
  });
  test('a stock published for the first time has no groups', () => {
    expect(changedGroups({ meta: null, history: [] }, stock())).toBe('');
  });
});
