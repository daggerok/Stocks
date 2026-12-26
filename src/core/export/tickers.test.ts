import { describe, expect, test } from 'bun:test';
import { tickersText } from './tickers';

describe('tickersText', () => {
  test('keeps the shown order, one per line, no header and no final newline', () => {
    expect(tickersText(['MSFT', 'AAPL', 'BRK-B'])).toBe('MSFT\nAAPL\nBRK-B');
  });
  test('writes each ticker once, at its first place', () => {
    expect(tickersText(['V', 'MA', 'V'])).toBe('V\nMA');
  });
  test('leaves out blank and dash tickers, so there are no empty lines', () => {
    expect(tickersText(['', 'V', '  ', '-', '–', '—', ' MA '])).toBe('V\nMA');
  });
  test('gives an empty text without rows or without tickers', () => {
    expect(tickersText([])).toBe('');
    expect(tickersText(['', '–'])).toBe('');
  });
});
