/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { ttmAt } from './company';
import { loadSectorsConfig } from './load';
import type { SectorCompany } from './types';

const CONFIG = loadSectorsConfig();
const company = (end: string[]): SectorCompany => ({
  ticker: 'X', cik: 1, asOf: '2026-12-04', cap: 1000, pe: null, forwardPe: null, closes: [],
  quarters: { end, period: end.map(() => 'Q1'), filed: end.map(() => null), netIncome: end.map(() => 10), sharesDiluted: end.map(() => 100) },
  fy: null, annual: [{ end: '2026-08-30', netIncome: 99, eps: 1 }],
});

describe('sectors: quarter spacing of the trailing year (feed stability, plan step 5)', () => {
  test('a 16 or 17 week fourth quarter (Costco: 12, 12, 12 and 16 weeks) still gives a quarter basis', () => {
    expect(ttmAt(company(['2026-08-30', '2026-05-10', '2026-02-15', '2025-11-23']), '2026-12-04', CONFIG)).toEqual({ netIncome: 40, basis: 'quarter', end: '2026-08-30' });
    // 53-week year: the fourth quarter has 17 weeks
    expect(ttmAt(company(['2026-09-06', '2026-05-10', '2026-02-15', '2025-11-23']), '2026-12-04', CONFIG)?.basis).toBe('quarter');
  });

  test('a missing quarter is still a hole: the fiscal year is used', () => {
    expect(ttmAt(company(['2026-09-30', '2026-03-31', '2025-12-31', '2025-09-30']), '2026-12-04', CONFIG)).toEqual({ netIncome: 99, basis: 'annual', end: '2026-08-30' });
  });
});
