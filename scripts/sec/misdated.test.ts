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

describe('a year quoted in the text of a 10-Q', () => {
  const fiscal = (y: number, val: number, form: string, filed: string) => row(`${y - 1}-07-01`, `${y}-06-30`, val, form, filed);
  /** the net income of Mentari (MTRI), with the nine months before the year end */
  const nine = row('2024-07-01', '2025-03-31', -6373822, '10-Q', '2025-05-12');
  /** the statements of the 10-Q, in dollars unless told */
  const statements = (...vals: number[]) => ({ Assets: vals.map((val, i) => row(`2026-0${i + 1}-01`, '2026-09-30', val, '10-Q', '2026-11-03')) });
  const net = (val: number, ...more: Row[]) => ({ NetIncomeLoss: [nine, fiscal(2025, -8162133, '10-K', '2025-09-23'), fiscal(2025, -8162133, '10-K', '2026-09-09'), fiscal(2026, -12560850, '10-K', '2026-09-09'), fiscal(2025, val, '10-Q', '2026-11-03'), ...more] });
  const mtri = (val: number, ...more: Row[]) => doc({ ...net(val, ...more), ...statements(3012345, 1204567) });

  test('the year of the annual reports stays, and the fourth quarter with it', () => {
    const sec = parseCompanyFacts(mtri(-1700000))!;
    expect(sec.fy.netIncome).toEqual([-12560850, -8162133]);
    expect(sec.quarters.netIncome[sec.quarters.end!.indexOf('2025-06-30')]).toBe(-8162133 + 6373822);
    expect(buildAnnualRows(mtri(-1700000)).map((r) => r.netIncome)).toEqual([-12560850, -8162133]);
  });
  const kept: Array<[string, any]> = [
    ['a year recast to the dollar', mtri(-7950421)],
    ['one digit rounder is chance', mtri(-7950420)],
    ['an 8-K repeats it', mtri(-1700000, fiscal(2025, -1700000, '8-K', '2026-11-20'))],
    ['a year recast in millions, as in the annual report', doc({ Revenues: [year(2025, 1182e6), late(1190e6)] })],
    ['a year recast in thousands after a 10-K in dollars', doc({ ...net(-7950000), ...statements(3012000, 1204000) })],
    ['a round amount in a recast column of the year', doc({ ...net(-1700000), ...statements(3012345, 1204567), ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Line${i}`, [fiscal(2025, 1000001 + i, '10-Q', '2026-11-03')]])) })],
    ['no annual report of the year', doc({ Revenues: [year(2024, 8162133), late(1700000)] })],
  ];
  test.each(kept)('the amount of the 10-Q stays: %s', (_, facts) => {
    expect(withoutMisdatedQuarters(facts)).toBe(facts);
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

describe('a part of the revenue tagged as the year', () => {
  const PART = 'RevenueFromContractWithCustomerIncludingAssessedTax';
  const y = (val: number, form: string, filed: string) => row('2024-01-01', '2024-12-31', val, form, filed);
  /** the lines of ABVC BioPharma (ABVC) */
  const abvc = (part: Row[], more: Record<string, Row[]> = {}) => doc({
    Revenues: [row('2024-01-01', '2024-09-30', 507623, '10-Q', '2025-11-03'), y(509589, '10-K', '2025-04-15'), y(509589, '10-K', '2026-03-03')],
    NetIncomeLoss: [y(-4902878, '10-K', '2026-03-03')],
    [PART]: part,
    ...more,
  });
  const later = [y(200000, '10-Q', '2026-05-18'), y(296000, '10-Q', '2026-08-12'), y(296000, '10-Q', '2026-11-10')];
  const revenueOf = (facts: any) => parseCompanyFacts(facts)!.fy.revenue[0];

  test('the year of the annual report stays, with a part in it or without', () => {
    expect(revenueOf(abvc([y(0, '10-K', '2026-03-03'), ...later]))).toBe(509589);
    expect(revenueOf(abvc(later))).toBe(509589);
    expect(parseCompanyFacts(abvc(later))!.quarters.revenue[0]).toBe(1966);
  });
  test('a year recast in a 10-Q beside its other lines counts', () => {
    const lines = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`Line${i}`, [y(1000 + i, '10-Q', '2026-11-10')]]));
    expect(revenueOf(abvc(later, lines))).toBe(296000);
  });
  test('an amount an annual report has too, or a larger one, counts', () => {
    expect(revenueOf(abvc([y(296000, '10-K', '2025-04-15'), ...later]))).toBe(296000);
    expect(revenueOf(abvc([y(600000, '10-Q', '2026-11-10')]))).toBe(600000);
  });
});

describe('a part of the revenue in a later annual report', () => {
  const PART = 'RevenueFromContractWithCustomerExcludingAssessedTax';
  const y = (val: number, filed: string) => row('2021-08-01', '2022-07-31', val, '10-K', filed);
  const next = (val: number, filed: string) => row('2022-08-01', '2023-07-31', val, '10-K', filed);
  /** the lines of ATIF Holdings (AUC) */
  const auc = (part: Row[], more: Record<string, Row[]> = {}) => doc({
    Revenues: [y(1667310, '2022-11-02'), y(1667310, '2023-11-13'), next(2450000, '2023-11-13'), next(2450000, '2024-11-13')],
    NetIncomeLoss: [y(-2910394, '2023-11-13'), next(-2882299, '2023-11-13'), next(-2882299, '2024-11-13')],
    [PART]: part,
    ...more,
  });
  const late = [y(20785, '2024-11-13'), next(20785, '2024-11-13')];
  const revenuesOf = (facts: any) => [parseCompanyFacts(facts)!.fy.revenue.slice(0, 2), buildAnnualRows(facts).map((r) => r.revenue)];

  test('the year of the reports before it stays, in both layers', () => {
    expect(revenuesOf(auc(late))).toEqual([[2450000, 1667310], [2450000, 1667310]]);
  });
  test('a year restated beside its other lines counts', () => {
    const lines = Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`Line${i}`, [y(1000 + i, '2024-11-13')]]));
    expect(revenuesOf(auc(late, lines))).toEqual([[2450000, 20785], [2450000, 20785]]);
  });
  test('an amount a report before it has too counts', () => {
    expect(revenuesOf(auc([y(20785, '2022-11-02'), ...late]))).toEqual([[2450000, 20785], [2450000, 20785]]);
  });
});
