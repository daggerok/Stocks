/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { priceRanges, RANGE_WINDOWS, rangesDocument, rangesText, rangeStart, type PriceRanges, type RangeWindow } from './ranges';

const bars = (rows: Array<[string, number]>) => rows.map(([date, close]) => ({ date, close }));

// The shared test vector of the workspace pattern price-ranges-feed (agentic .claude/docs/patterns/price-ranges-feed/vector.json),
// copied inline: the ETF brand block and the accounts app check the same series and the same expected entries
const VECTOR_STARTS: Array<[string, RangeWindow, string]> = [
  ['2026-10-31', '1W', '2026-10-24'], ['2026-03-01', '1W', '2026-02-22'], ['2026-10-31', '1M', '2026-09-30'], ['2028-03-31', '1M', '2028-02-29'],
  ['2026-05-31', '1Q', '2026-02-28'], ['2026-10-31', '6M', '2026-04-30'], ['2024-02-29', '1Y', '2023-02-28'], ['2026-01-15', '2Y', '2024-01-15'],
  ['2026-10-31', '3Y', '2023-10-31'], ['2026-10-31', '5Y', '2021-10-31'], ['2024-02-29', '10Y', '2014-02-28'],
];
const VECTOR_CASES: Array<{ symbol: string; bars: Array<[string, number]>; expected: PriceRanges | null }> = [
  {
    symbol: 'AAAA', // month-end last bar, a bar on every window start day and one the day before that stays outside, rounding both ways
    bars: [
      ['2015-06-01', 12], ['2016-03-15', 6], ['2016-10-31', 7.75], ['2017-08-10', 14.2], ['2018-12-24', 11.1], ['2019-07-01', 18.4], ['2020-03-23', 9.8],
      ['2021-10-29', 60], ['2021-11-01', 24.6], ['2022-06-16', 52.5], ['2023-10-27', 19.9], ['2023-11-01', 22], ['2024-07-16', 38.12346], ['2024-10-31', 30],
      ['2025-04-08', 26.43333], ['2025-10-30', 33.1], ['2025-10-31', 34.5], ['2026-01-20', 41], ['2026-04-29', 39], ['2026-04-30', 40.24996], ['2026-06-12', 44.8],
      ['2026-07-30', 43], ['2026-07-31', 45.1], ['2026-08-21', 47.65], ['2026-09-29', 42], ['2026-09-30', 42.5], ['2026-10-15', 46.3], ['2026-10-23', 44.9],
      ['2026-10-24', 45.4], ['2026-10-28', 46.95004], ['2026-10-30', 45.8], ['2026-10-31', 46.2],
    ],
    expected: { asOf: '2026-10-31', close: 46.2, since: '2015-06-01', low: [45.4, 42.5, 42, 40.25, 34.5, 26.4333, 22, 19.9, 7.75], high: [46.95, 46.95, 47.65, 47.65, 47.65, 47.65, 47.65, 52.5, 60] },
  },
  {
    symbol: 'BBBB', // young: prices since 2025-03-05, 1W to 1Y filled, 2Y to 10Y null
    bars: [['2025-03-05', 20], ['2025-08-01', 18.5], ['2025-12-03', 21.4], ['2025-12-04', 22.1], ['2026-06-04', 19.75], ['2026-09-04', 23.6], ['2026-11-04', 24.8], ['2026-11-27', 23.3], ['2026-12-02', 24.05], ['2026-12-04', 24.1]],
    expected: { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null] },
  },
  {
    symbol: 'CCCC', // flat; the first bar sits exactly on the 1M start, so 1M is covered, 1Q and longer are not
    bars: [['2026-09-30', 5], ['2026-10-15', 5], ['2026-10-24', 5], ['2026-10-31', 5]],
    expected: { asOf: '2026-10-31', close: 5, since: '2026-09-30', low: [5, 5, null, null, null, null, null, null, null], high: [5, 5, null, null, null, null, null, null, null] },
  },
  { symbol: 'DDDD', bars: [['2026-10-31', 7]], expected: null }, // one bar: no entry
];

const entry = (asOf: string, close: number): PriceRanges => ({ asOf, close, since: '2020-01-02', low: RANGE_WINDOWS.map(() => close), high: RANGE_WINDOWS.map(() => close) });

describe('price ranges', () => {
  test('the shared vector of the pattern gives exactly the expected entries and window starts', () => {
    expect(RANGE_WINDOWS.slice()).toEqual(['1W', '1M', '1Q', '6M', '1Y', '2Y', '3Y', '5Y', '10Y']);
    expect(VECTOR_STARTS.map(([last, window]) => rangeStart(last, window))).toEqual(VECTOR_STARTS.map(([, , start]) => start));
    for (const c of VECTOR_CASES) expect({ symbol: c.symbol, entry: priceRanges(bars(c.bars)) }).toEqual({ symbol: c.symbol, entry: c.expected });
  });

  test('window start: calendar months clipped to the month end, 1W is seven days; the start day is inside the window', () => {
    expect([rangeStart('2026-10-31', '1M'), rangeStart('2026-03-01', '1W')]).toEqual(['2026-09-30', '2026-02-22']);
    // a close on the start date is the 1M low; the lower close the day before is outside
    const r = priceRanges(bars([['2026-01-01', 10], ['2026-09-29', 1], ['2026-09-30', 2], ['2026-10-31', 3]]));
    expect([r?.low[1], r?.high[1]]).toEqual([2, 3]);
  });

  test('a young history: from 2025-03-05 to 2026-12-04 fills 1W to 1Y, 2Y to 10Y are null in low and high', () => {
    const r = priceRanges(bars([['2025-03-05', 20], ['2025-12-04', 22], ['2026-12-04', 24]]));
    expect(r?.since).toBe('2025-03-05');
    expect(r?.low.map((v) => v !== null)).toEqual([true, true, true, true, true, false, false, false, false]);
    expect(r?.high.slice(5)).toEqual([null, null, null, null]);
  });

  test('one bar gives null; unsorted input, a repeated date (the last one wins) and bad bars give the clean entry', () => {
    expect(priceRanges(bars([['2026-10-31', 7]]))).toBeNull();
    expect(priceRanges([])).toBeNull();
    const clean = bars([['2026-10-01', 10], ['2026-10-20', 12], ['2026-10-31', 11]]);
    const messy = bars([['2026-10-31', 11], ['2026-10-20', 99], ['2026-10-01', 10], ['2026-10-20', 12], ['2026-10-25', 0], ['2026-10-26', NaN], ['bad', 5]]);
    expect(priceRanges(messy)).toEqual(priceRanges(clean));
  });
});

describe('ranges document', () => {
  test('a rerun keeps generatedAt; a ticker left out of the index is dropped; a ticker with no fresh entry keeps its published one', () => {
    const fresh = new Map<string, PriceRanges>([['AAAA', entry('2026-12-04', 10)], ['BBBB', entry('2026-12-04', 20)]]);
    const first = rangesDocument(null, fresh, ['BBBB', 'AAAA'], '2026-12-05T01:00:00Z');
    expect(Object.keys(first.ranges)).toEqual(['AAAA', 'BBBB']);
    expect(first.counts).toEqual({ symbols: 2 });
    const again = rangesDocument(JSON.parse(rangesText(first)), fresh, ['AAAA', 'BBBB'], '2026-12-06T01:00:00Z');
    expect(rangesText(again)).toBe(rangesText(first));
    // BBBB's chart failed this run (no fresh entry), ZZZZ left the index, AAAA moved
    const next = rangesDocument(JSON.parse(rangesText(first)), new Map([['AAAA', entry('2026-12-05', 11)]]), ['AAAA', 'BBBB'], '2026-12-07T01:00:00Z');
    expect([next.generatedAt, next.ranges.AAAA.asOf, next.ranges.BBBB]).toEqual(['2026-12-07T01:00:00Z', '2026-12-05', first.ranges.BBBB]);
    const left = rangesDocument(next, new Map(), ['AAAA'], '2026-12-08T01:00:00Z');
    expect([Object.keys(left.ranges), left.counts.symbols, left.generatedAt]).toEqual([['AAAA'], 1, '2026-12-08T01:00:00Z']);
  });

  test('the text: one top-level key and one symbol per line, the shape of the pattern; no symbols is an empty object', () => {
    const doc = rangesDocument(null, new Map([['BBBB', entry('2026-12-04', 2)], ['AAAA', entry('2026-12-04', 1.5)]]), ['AAAA', 'BBBB'], '2026-12-05T01:02:03Z');
    const lines = rangesText(doc).split('\n');
    expect(lines.slice(0, 8)).toEqual([
      '{', '"schemaVersion": 1,', '"generatedAt": "2026-12-05T01:02:03Z",', '"basis": "Close",', '"source": "Yahoo Finance public chart API (split-adjusted daily close)",',
      '"windows": ["1W","1M","1Q","6M","1Y","2Y","3Y","5Y","10Y"],', '"counts": {"symbols":2},', '"ranges": {',
    ]);
    expect(lines[8]).toBe('"AAAA": {"asOf":"2026-12-04","close":1.5,"since":"2020-01-02","low":[1.5,1.5,1.5,1.5,1.5,1.5,1.5,1.5,1.5],"high":[1.5,1.5,1.5,1.5,1.5,1.5,1.5,1.5,1.5]},');
    expect(lines.slice(10)).toEqual(['}', '}', '']);
    expect(JSON.parse(rangesText(doc))).toEqual(doc);
    expect(rangesText(rangesDocument(null, new Map(), [], '2026-12-05T01:02:03Z'))).toContain('\n"ranges": {}\n}\n');
  });
});
