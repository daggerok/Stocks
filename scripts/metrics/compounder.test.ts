/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { capexShare, compounderMetrics, downYears, franchiseChecks10y, incrementalMargin, marginDelta, marginStdev, roce, roicMin, worstYear, yearChange, yearlyChanges, type AnnualRow } from './compounder';

/** six fiscal years ending 12-31, newest first: revenue, gross profit, operating income, CFO, capex, debt, equity, cash; tax rate 0.2 */
const row = (year: number, revenue: number, grossProfit: number, operatingIncome: number, operatingCashFlow: number, capex: number, debt: number, equity: number, cash: number): AnnualRow =>
  ({ end: `${year}-12-31`, revenue, grossProfit, operatingIncome, operatingCashFlow, capex, debt, equity, cash, taxRate: 0.2 });
const rows: AnnualRow[] = [
  { ...row(2025, 150, 90, 45, 50, 6, 50, 100, 30), assets: 300, currentLiabilities: 75 },
  row(2024, 140, 84, 40, 45, 5, 50, 90, 20),
  row(2023, 120, 72, 30, 35, 5, 50, 80, 20),
  row(2022, 125, 75, 35, 40, 4, 50, 70, 20),
  row(2021, 100, 60, 25, 30, 4, 50, 60, 10),
  row(2020, 90, 54, 18, 20, 3, 50, 50, 10),
];

describe('compounder measures of six fiscal years', () => {
  test('revenue changes, worst year and down years', () => {
    expect(yearlyChanges(rows, 'revenue', 5)).toEqual([7.14, 16.67, -4, 25, 11.11]);
    expect(worstYear(rows, 'revenue', 5)).toBe(-4);
    expect(downYears(rows, 'revenue', 5)).toBe(1);
    expect(worstYear(rows, 'revenue', 6)).toBeNull();
  });

  test('margins', () => {
    expect(marginDelta(rows, 'operatingIncome', 5)).toBe(10);
    expect(incrementalMargin(rows, 'operatingIncome', 5)).toBe(45);
    expect(marginStdev(rows, 'grossProfit', 5)).toBe(0);
    expect(marginStdev(rows, 'operatingIncome', 5)).toBe(2.23);
  });

  test('capital', () => {
    expect(capexShare(rows, 'operatingCashFlow', 5)).toBe(12);
    expect(capexShare(rows, 'revenue', 5)).toBe(3.78);
    expect(roce(rows[0])).toBe(20);
    expect(roicMin(rows, 5)).toBe(20);
  });

  test('change of one fiscal year', () => {
    expect(yearChange(rows, 'revenue', 2023)).toBe(-4);
    expect(yearChange(rows, 'revenue', 2022)).toBe(25);
    expect(yearChange(rows, 'revenue', 2019)).toBeNull();
  });

  test('compounderMetrics', () => {
    expect(compounderMetrics(rows)).toEqual({
      capexToCfo5y: 12, capexToRevenue5y: 3.78, revenueWorstYear10y: null, revenueDownYears10y: null, ebitWorstYear10y: null,
      opMarginDelta5y: 10, opMarginDelta10y: null, incrementalEbitMargin5y: 45, grossMarginStdev10y: null, opMarginStdev10y: null,
      roce: 20, roicMin10y: null, revenueGrowth10y: null, franchiseChecks10y: null,
    });
  });
});

describe('franchiseChecks10y', () => {
  test('counts the checks that hold, null under 4 known', () => {
    expect(franchiseChecks10y({ roicMin10y: 15, capexToCfo5y: 10, grossMarginStdev10y: 2, sharesChange5y: -1, netDebtToEbitda: 3 })).toBe(4);
    expect(franchiseChecks10y({ roicMin10y: 15, capexToCfo5y: 30, opMarginStdev10y: 4, interestCoverageNote: 'no debt' })).toBe(3);
    expect(franchiseChecks10y({ roicMin10y: 15, capexToCfo5y: 10, sharesChange5y: 2 })).toBeNull();
  });
});
