/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { buildAnnualRows } from '../update-data';
import { parseCompanyFacts } from './companyfacts';
import { withoutDisprovenRevenue } from './proven-revenue';

const CONTRACT = 'RevenueFromContractWithCustomerExcludingAssessedTax';
/** one annual report with the lines of one year */
const report = (lines: Record<string, number>, form = '10-K') => ({
  facts: { 'us-gaap': Object.fromEntries(Object.entries(lines).map(([tag, val]) => [tag, { units: { USD: [{ start: '2019-08-01', end: '2020-07-31', val, form, filed: '2021-12-09', accn: 'a' }] } }])) },
});
const revenueOf = (facts: any) => parseCompanyFacts(facts)!.fy.revenue[0];

describe('a larger amount beside a proven total revenue', () => {
  test('the total stays when the operating expenses prove it (AUC)', () => {
    const auc = { Revenues: 645127, [CONTRACT]: 6300000, OperatingExpenses: 7044364, OperatingIncomeLoss: -6399237, NetIncomeLoss: -6495785 };
    expect(revenueOf(report(auc, '20-F'))).toBe(645127);
    expect(revenueOf(report(auc))).toBe(645127);
    expect(buildAnnualRows(report(auc))[0].revenue).toBe(645127);
  });
  test('the total stays when the gross profit proves it, the other amount is 1000 times too large (TYGO)', () => {
    expect(revenueOf(report({ Revenues: 103536000, [CONTRACT]: 103536000000, CostOfRevenue: 59185000, GrossProfit: 44351000, NetIncomeLoss: -1 }))).toBe(103536000);
  });
  test('a total of zero is proven too', () => {
    expect(revenueOf(report({ Revenues: 0, OperatingLeaseLeaseIncome: 230038, OperatingExpenses: 20516208, OperatingIncomeLoss: -20516208 }))).toBe(0);
  });
  test('a small total that nothing proves loses (GE), also when the larger amount is the proven one', () => {
    const ge = { Revenues: 2.6e9, SalesRevenueNet: 30.3e9, NetIncomeLoss: 2e9 };
    [ge, { ...ge, CostOfRevenue: 20e9, GrossProfit: 10.3e9 }, { ...ge, CostOfRevenue: 20e9, GrossProfit: 9e9 }].forEach((lines) => {
      const facts = report(lines);
      expect(withoutDisprovenRevenue(facts)).toBe(facts);
      expect(revenueOf(facts)).toBe(30.3e9);
    });
  });
  test('both amounts proven by different lines: nothing is dropped', () => {
    const facts = report({ Revenues: 10e6, [CONTRACT]: 100e6, OperatingExpenses: 12e6, OperatingIncomeLoss: -2e6, CostOfRevenue: 60e6, GrossProfit: 40e6 });
    expect(withoutDisprovenRevenue(facts)).toBe(facts);
  });
  test('a proof of another filing or period does not count', () => {
    const facts = report({ Revenues: 10e6, [CONTRACT]: 100e6, OperatingExpenses: 12e6, OperatingIncomeLoss: -2e6 });
    facts.facts['us-gaap'].OperatingExpenses.units.USD[0].accn = 'b';
    expect(withoutDisprovenRevenue(facts)).toBe(facts);
  });
});
