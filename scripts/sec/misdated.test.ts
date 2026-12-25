/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { buildAnnualRows } from '../update-data';
import { parseCompanyFacts } from './companyfacts';
import { withoutMisdatedQuarters } from './misdated';

type Row = { start: string; end: string; val: number; form: string; filed: string; accn: string };
const row = (start: string, end: string, val: number, form: string, filed: string): Row => ({ start, end, val, form, filed, accn: filed });
const year = (y: number, val: number) => row(`${y}-01-01`, `${y}-12-31`, val, '10-K', `${y + 1}-03-13`);
const quarter = (y: number, val: number) => row(`${y}-01-01`, `${y}-03-31`, val, '10-Q', `${y}-05-08`);
/** the 10-Q of the first quarter of 2026 with an amount under the dates of the year 2025 */
const late = (val: number) => row('2025-01-01', '2025-12-31', val, '10-Q', '2026-05-08');
const doc = (tags: Record<string, Row[]>, unit = 'USD') => ({ facts: { 'us-gaap': Object.fromEntries(Object.entries(tags).map(([tag, rows]) => [tag, { units: { [unit]: rows } }])) } });
const lines = (net: number, interest: number, other: number) => ({
  NetIncomeLoss: [year(2024, 23.9e6), quarter(2025, 6.6e6), year(2025, 28.3e6), late(net)],
  InterestIncomeExpenseNet: [year(2024, 80e6), quarter(2025, 21e6), year(2025, 91.9e6), late(interest)],
  NoninterestIncome: [year(2024, 38e6), quarter(2025, 9e6), year(2025, 40.3e6), late(other)],
});

describe('a quarter tagged with the dates of the year', () => {
  test('the year of the annual report stays, also in the revenue added up for a bank', () => {
    const facts = doc(lines(6.6e6, 21e6, 9e6));
    const sec = parseCompanyFacts(facts)!;
    expect([sec.fy.netIncome[0], sec.fy.revenue[0]]).toEqual([28.3e6, 132.2e6]);
    expect(buildAnnualRows(facts)[0]).toMatchObject({ end: '2025-12-31', netIncome: 28.3e6, revenue: 132.2e6 });
  });
  test('the first quarter of the next year under the dates of this one', () => {
    const rows = [year(2025, 100), late(30), quarter(2026, 30)];
    // the quarter is of the same filing as the row
    expect(withoutMisdatedQuarters(doc({ Revenues: rows })).facts['us-gaap'].Revenues.units.USD).toEqual([rows[0], rows[2]]);
  });
  test('a restated year stays, whatever its size', () => {
    [40, 95].forEach((val) => { const facts = doc({ Revenues: [quarter(2025, 21), year(2025, 100), late(val)] }); expect(withoutMisdatedQuarters(facts)).toBe(facts); });
  });
  test('a restated year that an 8-K repeats stays, also when a later 10-Q gives it to a quarter', () => {
    const rows = [year(2025, 100), late(95), row('2025-01-01', '2025-12-31', 95, '8-K', '2026-08-31'), row('2026-01-01', '2026-03-31', 95, '10-Q', '2026-10-29')];
    const facts = doc({ Revenues: rows });
    expect(withoutMisdatedQuarters(facts)).toBe(facts);
    // without the 8-K nothing speaks for the amount
    expect(withoutMisdatedQuarters(doc({ Revenues: [rows[0], rows[1], rows[3]] })).facts['us-gaap'].Revenues.units.USD).toEqual([rows[0], rows[3]]);
  });
  test('an amount of a quarter of another time is chance', () => {
    const facts = doc({ Revenues: [quarter(2019, 95), year(2025, 100), late(95)] });
    expect(withoutMisdatedQuarters(facts)).toBe(facts);
  });
  test('no annual report of the period, an annual report that agrees, share counts: nothing is dropped', () => {
    [doc({ Revenues: [quarter(2025, 21), late(21)] }), doc({ Revenues: [quarter(2025, 21), year(2025, 21), late(21)] }),
      doc({ WeightedAverageNumberOfDilutedSharesOutstanding: [quarter(2025, 21), year(2025, 100), late(21)] }, 'shares')].forEach((facts) => expect(withoutMisdatedQuarters(facts)).toBe(facts));
  });
});

describe('a year tagged with the dates of its fourth quarter', () => {
  const REVENUE = 'RevenueFromContractWithCustomerExcludingAssessedTax';
  const COST = 'CostOfGoodsAndServicesSold';
  const annual = (start: string, end: string, val: number) => row(start, end, val, '10-K', '2026-02-12');
  const nine = (val: number) => row('2025-01-04', '2025-10-03', val, '10-Q', '2025-10-30');
  const late4 = (val: number) => annual('2025-10-04', '2026-01-02', val);
  const net = [annual('2023-12-30', '2025-01-03', 1502e6), annual('2025-01-04', '2026-01-02', 1606e6)];
  /** the lines of L3Harris (LHX) */
  const lhx = (revenue: Row[] = [annual('2023-12-30', '2025-01-03', 21325e6), nine(16217e6), late4(21865e6)], more: Record<string, Row[]> = {}) => doc({
    NetIncomeLoss: net,
    [REVENUE]: revenue,
    [COST]: [annual('2023-12-30', '2025-01-03', 15801e6), nine(12038e6), late4(16240e6)],
    ...more,
  });
  const startOf = (facts: any, tag = REVENUE) => facts.facts['us-gaap'][tag].units.USD.find((r: Row) => r.end === '2026-01-02').start;

  test('the year gets revenue and cost, the fourth quarter is the year less nine months', () => {
    const sec = parseCompanyFacts(lhx())!;
    expect([sec.fy.end![0], sec.fy.revenue[0], sec.fy.costOfRevenue[0]]).toEqual(['2026-01-02', 21865e6, 16240e6]);
    expect([sec.quarters.end![0], sec.quarters.revenue[0], sec.quarters.costOfRevenue[0]]).toEqual(['2026-01-02', 5648e6, 4202e6]);
    expect(buildAnnualRows(lhx())[0]).toMatchObject({ end: '2026-01-02', revenue: 21865e6, grossProfit: 5625e6 });
  });
  test('still so when the next 10-K repeats the year under its right dates', () => {
    const next = row('2025-01-04', '2026-01-02', 21865e6, '10-K', '2027-02-11');
    const facts = lhx([annual('2023-12-30', '2025-01-03', 21325e6), nine(16217e6), late4(21865e6), next]);
    expect(parseCompanyFacts(facts)!.quarters.revenue[0]).toBe(5648e6);
  });
  const prior = annual('2023-12-30', '2025-01-03', 21325e6);
  const kept: Array<[string, any]> = [
    ['a large fourth quarter beside its year', lhx([prior, nine(16217e6), late4(21865e6), annual('2025-01-04', '2026-01-02', 38082e6)])],
    ['a year under another revenue tag', lhx(undefined, { Revenues: [annual('2025-01-04', '2026-01-02', 38082e6)] })],
    ['no year before', lhx([nine(16217e6), late4(21865e6)])],
    ['more than twice the year before', lhx([annual('2023-12-30', '2025-01-03', 10000e6), nine(16217e6), late4(21865e6)])],
    ['less than half of the year before', lhx([annual('2023-12-30', '2025-01-03', 50000e6), nine(16217e6), late4(21865e6)])],
    ['not above the nine months', lhx([prior, nine(22000e6), late4(21865e6)])],
    ['no nine months', lhx([prior, late4(21865e6)])],
    ['no net income of the year', lhx(undefined, { NetIncomeLoss: [net[0]] })],
    ['a 10-Q', lhx([prior, nine(16217e6), row('2025-10-04', '2026-01-02', 21865e6, '10-Q', '2026-02-12')])],
  ];
  test.each(kept)('the quarter stays: %s', (_, facts) => {
    expect(startOf(facts)).toBe('2025-10-04');
  });
});
