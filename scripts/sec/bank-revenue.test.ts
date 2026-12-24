/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { withWholeRevenue } from './bank-revenue';
import { parseCompanyFacts } from './companyfacts';
import { buildAnnualRows } from '../update-data';

type Amounts = Record<string, Array<number | null>>; // tag -> amounts in millions of 2023, 2024, 2025
const YEARS = [2023, 2024, 2025];
const doc = (taxonomy: string, unit: string, form: string, amounts: Amounts) => ({
  facts: { [taxonomy]: Object.fromEntries(Object.entries(amounts).map(([tag, vals]) => [tag, { units: { [unit]: vals.flatMap((v, i) => (v === null ? [] : [
    { start: `${YEARS[i]}-01-01`, end: `${YEARS[i]}-12-31`, val: v * 1e6, form, filed: `${YEARS[i] + 1}-02-10`, accn: `a${YEARS[i]}` }])) } }])) },
});
const us = (amounts: Amounts) => doc('us-gaap', 'USD', '10-K', { NetIncomeLoss: [20, 25, 30], ...amounts });
const ifrs = (amounts: Amounts) => doc('ifrs-full', 'GBP', '20-F', { ProfitLossAttributableToOwnersOfParent: [20, 25, 30], ...amounts });
const revenue = (facts: any) => (parseCompanyFacts(facts)!.fy.revenue as Array<number | null>).map((v) => (v === null ? null : v / 1e6)); // newest first
const FEES = 'RevenueFromContractWithCustomerExcludingAssessedTax';

describe('the whole revenue of a bank', () => {
  test('fees alone: net interest income + noninterest income, in the layer and in the annual rows', () => {
    const facts = us({ [FEES]: [5, 6, 7], InterestIncomeExpenseNet: [80, 90, 100], NoninterestIncome: [15, 16, 17] });
    expect(revenue(facts)).toEqual([117, 106, 95]);
    expect(buildAnnualRows(facts).map((r) => r.revenue)).toEqual([117e6, 106e6, 95e6]);
  });
  test('no revenue tag at all is filled the same way', () => {
    expect(revenue(us({ InterestIncomeExpenseNet: [80, 90, 100], NoninterestIncome: [15, 16, 17] }))).toEqual([117, 106, 95]);
  });
  test('quarters and the year to date follow', () => {
    const facts: any = us({ [FEES]: [5, 6, 7], InterestIncomeExpenseNet: [80, 90, 100], NoninterestIncome: [15, 16, 17] });
    const q1 = (val: number, y: number) => ({ start: `${y}-01-01`, end: `${y}-03-31`, val: val * 1e6, form: '10-Q', filed: `${y}-05-01`, accn: `q${y}` });
    const add = (tag: string, a: number, b: number) => facts.facts['us-gaap'][tag].units.USD.push(q1(a, 2025), q1(b, 2026));
    add('NetIncomeLoss', 6, 8); add('InterestIncomeExpenseNet', 22, 27); add('NoninterestIncome', 4, 5); add(FEES, 1, 2);
    const sec = parseCompanyFacts(facts)!;
    expect(sec.quarters.revenue[0]).toBe(32e6);
    expect(sec.ttm.revenue).toBe((117 + 32 - 26) * 1e6);
  });
  test('a tagged total stays: the net one, and a gross one with the interest in it', () => {
    const lines = { InterestIncomeExpenseNet: [80, 90, 100], NoninterestIncome: [15, 16, 17] };
    const net = us({ ...lines, RevenuesNetOfInterestExpense: [95, 106, 116], [FEES]: [5, 6, 7] });
    expect(withWholeRevenue(net)).toBe(net);
    const gross = us({ ...lines, Revenues: [150, 170, 200] });
    expect(withWholeRevenue(gross)).toBe(gross);
  });
  test('no bank: a company with interest income only, and one that stopped tagging the two lines', () => {
    const shop = us({ [FEES]: [500, 600, 700], InterestIncomeExpenseNet: [1, 1, 1] });
    expect(withWholeRevenue(shop)).toBe(shop);
    const former = us({ [FEES]: [5, 600, 700], InterestIncomeExpenseNet: [80, null, null], NoninterestIncome: [15, null, null] });
    expect(withWholeRevenue(former)).toBe(former);
  });
});

describe('IFRS', () => {
  test('a bank with only the contract revenue has no revenue; with a Revenue total it keeps it', () => {
    expect(revenue(ifrs({ RevenueFromContractsWithCustomers: [9, 10, 11], InterestRevenueExpense: [80, 90, 100] }))).toEqual([null, null, null]);
    expect(revenue(ifrs({ Revenue: [95, 106, 117], RevenueFromContractsWithCustomers: [9, 10, 11], InterestRevenueExpense: [80, 90, 100] }))).toEqual([117, 106, 95]);
  });
  test('an insurer whose Revenue is below its insurance revenue: those years are empty, the older whole ones stay', () => {
    expect(revenue(ifrs({ Revenue: [600, 70, 80], RevenueFromContractsWithCustomers: [90, 70, 80], InsuranceRevenue: [null, 260, 280] }))).toEqual([null, null, 600]);
  });
  test('one year below the insurance revenue does not make the newest whole total a part', () => {
    const bank = ifrs({ Revenue: [100, -50, 400], InsuranceRevenue: [120, 130, 140] });
    expect(revenue(bank)).toEqual([400, -50, 100]);
  });
});
