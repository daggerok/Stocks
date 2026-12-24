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
