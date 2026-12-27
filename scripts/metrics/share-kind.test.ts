/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { CLOSED_END_FUNDS, ORDINARY_SHARES, shareKind, tickersByCompany } from './share-kind';

describe('ordinary shares and the rest', () => {
  const kind = (ticker: string, tickers: string[], cik = 1) => shareKind({ ticker, cik }, tickers);

  test('the ticker every other one of the company starts with is a stock, a note or a preferred share never is', () => {
    expect(kind('VII', ['VII', 'VII-UN', 'VII-WT'])).toBe('ordinary');
    expect(kind('VII-UN', ['VII', 'VII-UN', 'VII-WT'])).toBeNull(); // isOperatingTicker leaves it out
    expect(kind('CCZ', ['CMCSA', 'CCZ'])).toBeNull();
    expect(kind('ACGLN', ['ACGL', 'ACGLN', 'ACGLO'])).toBeNull();
    expect(kind('ELC', ['ELC'])).toBeNull(); // the only ticker of a company says nothing
  });

  test('units, warrants and rights of Nasdaq; a class of shares is none of them', () => {
    expect(['KFIIU', 'KFIIR', 'KFII'].map((t) => kind(t, ['KFII', 'KFIIR', 'KFIIU']))).toEqual(['unit, warrant or right', 'unit, warrant or right', 'ordinary']);
    expect(kind('DJTWW', ['DJT', 'DJTWW'])).toBe('unit, warrant or right');
    expect(kind('GOOGL', ['GOOG', 'GOOGL'])).toBeNull();
    expect(kind('BAMXU', ['BAMXU'])).toBeNull(); // no shorter ticker of the company: nothing proves it
    expect(kind('PSNYW', ['PSNY', 'PSNYW'], ORDINARY_SHARES.PSNYW.cik)).toBe('ordinary');
  });

  test('the list of closed-end funds holds for its companies only; business development companies and REITs are not in it', () => {
    expect(kind('ADX', ['ADX'], CLOSED_END_FUNDS.ADX)).toBe('closed-end fund');
    expect(kind('ADX', ['ADX'], 5)).toBeNull();
    expect(['ARCC', 'MAIN', 'EQS', 'DXR', 'O', 'ET'].filter((t) => t in CLOSED_END_FUNDS)).toEqual([]);
    expect(Object.values(CLOSED_END_FUNDS).every((cik) => Number.isInteger(cik) && cik > 0)).toBe(true);
    expect(Object.keys(ORDINARY_SHARES).filter((t) => t in CLOSED_END_FUNDS)).toEqual([]);
  });

  test('tickers of a company', () => {
    expect(tickersByCompany([{ ticker: 'A', cik: 1 }, { ticker: 'B', cik: 2 }, { ticker: 'A-WT', cik: 1 }]).get(1)).toEqual(['A', 'A-WT']);
  });
});
