/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { foreignForwardPe, parseYahooTtm } from './foreign';

describe('forward P/E of a company with another reporting currency', () => {
  test('the estimate is converted at the market rate, Yahoo forwardEps only confirms it', () => {
    expect(foreignForwardPe(1350, 57.02679, 1.071, 64.06503)).toBe(22.1); // EUR estimate, forwardEps 5% higher
    expect(foreignForwardPe(100, 5, 1, 5)).toBe(20); // a USD estimate of a EUR reporter
  });
  test('null on an unconverted forwardEps, a loss, no rate or nothing to confirm it', () => {
    expect(foreignForwardPe(88.14, 6341.3755, 0.0022, 6803.44)).toBeNull();
    expect(foreignForwardPe(100, 5, 1, 6.3)).toBeNull();
    expect(foreignForwardPe(100, -5, 1, -5)).toBeNull();
    expect(foreignForwardPe(100, 5, null, 5)).toBeNull();
    expect(foreignForwardPe(100, 5, 1, null)).toBeNull();
    expect(foreignForwardPe(100, null, 1, 5)).toBeNull();
  });
});

describe('last 12 months of an annual-only filer from Yahoo', () => {
  const point = (asOfDate: string, value: number, currencyCode = 'EUR') => ({ asOfDate, currencyCode, reportedValue: { raw: value } });
  const payload = (series: Record<string, unknown[]>) => ({ timeseries: { result: Object.entries(series).map(([type, points]) => ({ meta: { type: [type] }, [type]: points })) } });
  const full = { trailingOperatingRevenue: [point('2026-06-30', 900), point('2026-09-30', 1000)], trailingNetIncome: [point('2026-09-30', 340)], trailingCapitalExpenditure: [point('2026-09-30', -44)] };

  test('the newest point of one date, capex as a positive amount', () => {
    expect(parseYahooTtm(payload(full), 1005, 'EUR')).toEqual({ end: '2026-09-30', currency: 'EUR', revenue: 1005, netIncome: 340, capex: 44 });
  });
  test('capex of another date is left out', () => {
    expect(parseYahooTtm(payload({ ...full, trailingCapitalExpenditure: [point('2025-12-31', -44)] }), 1005, 'EUR')?.capex).toBeNull();
  });
  test('null when the revenues disagree, the dates differ, the currency is another one or a source is empty', () => {
    expect(parseYahooTtm(payload(full), 5240, 'EUR')).toBeNull(); // VALE: totalRevenue in reais against dollars
    expect(parseYahooTtm(payload({ ...full, trailingNetIncome: [point('2026-06-30', 340)] }), 1005, 'EUR')).toBeNull();
    expect(parseYahooTtm(payload(full), 1005, 'USD')).toBeNull();
    expect(parseYahooTtm(payload(full), null, 'EUR')).toBeNull();
    expect(parseYahooTtm({ timeseries: { result: [] } }, 1005, 'EUR')).toBeNull();
  });
});
