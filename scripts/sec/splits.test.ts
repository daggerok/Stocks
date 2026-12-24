/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { column, parseCompanyFacts, SEC_FORMS } from './companyfacts';
import { closeBasis, isPriceRatio, shareSplits } from './splits';

type Row = [start: string, end: string, val: number, filed: string];
const TAGS = ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic'];
const row = ([start, end, val, filed]: Row) => ({ start, end, val, filed, form: '10-Q' });
/** the same weighted counts under the diluted and the basic tag: every period gives two pairs */
const facts = (rows: Row[]) => ({ facts: { 'us-gaap': Object.fromEntries(TAGS.map((tag) => [tag, { units: { shares: rows.map(row) } }])) } });
const check = (rows: Row[], splits: Array<{ date: string; ratio: number }>) => shareSplits(facts(rows), splits, SEC_FORMS);

/** a quarter before the split and the same one in the report a year later, with the quarter after the split */
const report = (before: number, restated: number, after: number): Row[] => [
  ['2025-01-01', '2025-03-31', before, '2025-04-20'], ['2025-04-01', '2025-06-30', before, '2025-07-20'],
  ['2025-01-01', '2025-03-31', restated, '2026-04-20'], ['2026-01-01', '2026-03-31', after, '2026-04-20'],
  ['2025-04-01', '2025-06-30', restated, '2026-07-20'], ['2026-04-01', '2026-06-30', after, '2026-07-20'],
];

describe('shareSplits', () => {
  test('a spin-off leaves the counts, a split restates them', () => {
    const spin = { date: '2026-01-15', ratio: 1.241 }, split = { date: '2026-01-15', ratio: 4 };
    expect(check(report(250, 250, 248), [spin])).toEqual({ splits: [], price: [spin] });
    expect(check(report(250, 1000, 995), [split])).toEqual({ splits: [split], price: [] });
    expect(check(report(250, 333, 330), [{ date: '2026-01-15', ratio: 1.333 }]).splits).toEqual([{ date: '2026-01-15', ratio: 1.333 }]); // 4:3
  });

  test('no report since: a price ratio is a spin-off, a split counts at once', () => {
    const before = report(250, 250, 250).slice(0, 2);
    expect(check(before, [{ date: '2026-01-15', ratio: 1.118 }]).splits).toEqual([]);
    for (const ratio of [4, 1.5, 1.05, 0.1, 0.153, 1.166]) expect(check(before, [{ date: '2026-01-15', ratio }])).toEqual({ splits: [{ date: '2026-01-15', ratio }], price: [] });
    // two stock dividends in a row (ITUB) are no price ratio together
    const dividends = [{ date: '2026-01-15', ratio: 1.1 }, { date: '2026-02-15', ratio: 1.03 }];
    expect(check(before, dividends).splits).toEqual(dividends);
  });

  test('a spin-off on the day of a reverse split: the shares take 1:2, the price the rest (HON 1907:2000)', () => {
    const { splits, price } = check(report(640, 320, 318), [{ date: '2026-01-15', ratio: 0.9535 }]);
    expect(splits).toEqual([{ date: '2026-01-15', ratio: 0.5 }]);
    expect(price[0].ratio).toBeCloseTo(1.907, 6);
  });

  test('in doubt the ratio of Yahoo stays', () => {
    const reverse = [{ date: '2026-01-15', ratio: 0.1 }];
    expect(check(report(250, 250, 25), reverse).splits).toEqual(reverse); // not restated, but the next counts are a tenth
    expect(check(report(250, 250, 250), reverse).splits).toEqual(reverse); // ADS ratio or a filer that never restated
    const dividend = [{ date: '2026-01-15', ratio: 1.15 }];
    expect(check(report(250, 250, 290), dividend).splits).toEqual(dividend); // four pairs are not enough against a plain ratio
    // a report filed before the date shows the split already
    const early: Row[] = [['2025-01-01', '2025-03-31', 100, '2025-04-20'], ['2025-01-01', '2025-03-31', 166, '2025-12-20'], ['2025-01-01', '2025-03-31', 166, '2026-04-20']];
    expect(check(early, [{ date: '2026-01-15', ratio: 1.66 }]).splits).toEqual([{ date: '2026-01-15', ratio: 1.66 }]);
    expect(shareSplits({}, dividend, SEC_FORMS).splits).toEqual(dividend);
  });

  test('isPriceRatio and closeBasis', () => {
    expect([1.241, 1.323, 1.907, 1.118].map(isPriceRatio)).toEqual([true, true, true, true]);
    expect([4, 1.5, 1.25, 1.333, 1.05, 0.9535, 0.0667].some(isPriceRatio)).toBe(false);
    const price = [{ date: '2026-01-15', ratio: 1.2 }, { date: '2026-06-01', ratio: 1.5 }];
    expect([closeBasis(price, '2025-12-31'), closeBasis(price, '2026-01-15'), closeBasis(price, '2026-06-01'), closeBasis(undefined, '2020-01-01')]).toEqual([1.2 * 1.5, 1.5, 1, 1]);
  });
});

// FedEx (CIK 0001048911): diluted shares and EPS of fiscal 2023 to 2026, the spin-off of FedEx Freight on 2026-06-01 (1241:1000)
describe('FDX', () => {
  const YEARS: Array<[number, number, number, number, string[]]> = [ // fiscal year, diluted shares, EPS, net income in millions, filed
    [2023, 256, 15.48, 3972, ['2023-07-17', '2024-07-15', '2025-07-21']],
    [2024, 251, 17.21, 4331, ['2024-07-15', '2025-07-21', '2026-07-20']],
    [2025, 243, 16.81, 4092, ['2025-07-21', '2026-07-20']],
    [2026, 239, 18.55, 4433, ['2026-07-20']],
  ];
  const unit = (name: string, value: (y: (typeof YEARS)[number]) => number) => ({
    units: { [name]: YEARS.flatMap((y) => y[4].map((filed) => ({ start: `${y[0] - 1}-06-01`, end: `${y[0]}-05-31`, val: value(y), filed, form: '10-K' }))) },
  });
  const fdx = { facts: { 'us-gaap': {
    WeightedAverageNumberOfDilutedSharesOutstanding: unit('shares', (y) => y[1] * 1e6),
    EarningsPerShareDiluted: unit('USD/shares', (y) => y[2]),
    NetIncomeLoss: unit('USD', (y) => y[3] * 1e6),
  } } };

  test('share counts and EPS stay as filed, the price ratio is kept for the closes', () => {
    const sec = parseCompanyFacts(fdx, { splits: [{ date: '2026-06-01', ratio: 1.241 }] });
    if (!sec) throw new Error('no SEC layer');
    expect(column(sec.fy, 'sharesDiluted')).toEqual([239e6, 243e6, 251e6, 256e6]);
    expect(column(sec.fy, 'epsDiluted')).toEqual([18.55, 16.81, 17.21, 15.48]);
    expect(sec.priceBasis).toEqual([{ date: '2026-06-01', ratio: 1.241 }]);
    expect(parseCompanyFacts(fdx)?.priceBasis).toBeUndefined();
  });
});
