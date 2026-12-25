/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { publishedDays, spliceHistory, SPLICE_MIN_COMMON, type SpliceDay } from './splice';

// weekdays from a start date: n bars of close 10 + i / 10 and adjClose = close * adj
const weekdays = (from: string, n: number, adj = 1, scale = 1): SpliceDay[] => {
  const out: SpliceDay[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); out.length < n; t += 86_400_000) {
    const day = new Date(t);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    const close = (10 + out.length / 10) * scale;
    out.push({ date: day.toISOString().slice(0, 10), close, adjClose: close * adj, volume: 100 });
  }
  return out;
};

describe('splice', () => {
  const full = weekdays('2024-01-01', 300); // what Yahoo used to serve
  const published = full; // the published history (daily rows here; month-ends work the same, they are trading days too)

  test('a trimmed head with overlap keeps the published rows before the fresh start and appends the fresh series', () => {
    const fresh = full.slice(100);
    const splice = spliceHistory(published, fresh);
    expect(splice).not.toBeNull();
    expect([splice?.kept, splice?.common, splice?.closeRatio, splice?.adjRatio]).toEqual([100, 200, 1, 1]);
    expect(splice?.days.length).toBe(300);
    expect(splice?.days[0]).toEqual(published[0]); // ratio 1: the kept rows are the published ones, a rerun changes nothing
    expect(splice?.days[100]).toBe(fresh[0]);
  });

  test('a split and a dividend since the rows were stored rescale the kept rows by the common ratio', () => {
    // a 2:1 split halves every close; a dividend lowers the old adjusted closes by 2% more
    const fresh = weekdays('2024-01-01', 300, 0.98, 0.5).slice(100);
    const splice = spliceHistory(published, fresh);
    expect(splice?.closeRatio).toBeCloseTo(0.5, 10);
    expect(splice?.adjRatio).toBeCloseTo(0.49, 10);
    expect(splice?.days[0].close).toBeCloseTo(5, 10);
    expect(splice?.days[0].adjClose).toBeCloseTo(4.9, 10);
    expect(splice?.days[99].date).toBe(published[99].date);
  });

  test('no overlap, too few common days or ratios that disagree: no splice', () => {
    expect(spliceHistory(published, weekdays('2026-01-05', 30))).toBeNull(); // starts after the published end
    expect(spliceHistory(published, full.slice(300 - SPLICE_MIN_COMMON + 1))).toBeNull(); // 19 common days
    expect(spliceHistory(published, full.slice(300 - SPLICE_MIN_COMMON))?.common).toBe(SPLICE_MIN_COMMON);
    expect(spliceHistory(published, full)).toBeNull(); // nothing published before the fresh start
    expect(spliceHistory([], full)).toBeNull();
    // another series behind the ticker: the ratio drifts from 1.0 to 1.2 over the common days
    const other = full.slice(100).map((d, i) => ({ ...d, close: d.close * (1 + i / 1000), adjClose: d.adjClose * (1 + i / 1000) }));
    expect(spliceHistory(published, other)).toBeNull();
    // Yahoo corrected single old bars (SENEA: 3 of 363): 5% of the common days may be off, not more
    const corrected = (n: number) => full.slice(100).map((d, i) => (i % 10 === 0 && i / 10 < n ? { ...d, close: d.close * 1.05, adjClose: d.adjClose * 1.05 } : d));
    expect([spliceHistory(published, corrected(10))?.closeRatio, spliceHistory(published, corrected(10))?.kept]).toEqual([1, 100]);
    expect(spliceHistory(published, corrected(11))).toBeNull();
    // one disagreeing column is enough: closes agree, adjusted closes spread 3%
    const adjOnly = full.slice(100).map((d, i) => ({ ...d, adjClose: d.adjClose * (i % 2 ? 1.03 : 1) }));
    expect(spliceHistory(published, adjOnly)).toBeNull();
  });

  test('a penny stock: the published values are rounded to 4 decimals, unchanged data still gives ratio 1 (a rerun writes nothing)', () => {
    // a flat price: the rounding error has the same sign on every day, so the raw ratio would be 1.0037, not 1
    const raw = weekdays('2024-01-01', 300).map((d) => ({ ...d, close: 0.0123456, adjClose: 0.0123456 }));
    const rounded = raw.map((d) => ({ ...d, close: Math.round(d.close * 1e4) / 1e4, adjClose: Math.round(d.adjClose * 1e4) / 1e4 }));
    const splice = spliceHistory(rounded, raw.slice(100));
    expect([splice?.closeRatio, splice?.adjRatio]).toEqual([1, 1]);
    expect(splice?.days.slice(0, 100)).toEqual(rounded.slice(0, 100));
  });

  test('published page rows become days; bad and repeated rows are left out', () => {
    const rows = [
      { Date: '2020-01-31', Close: '10.5', 'Adj Close': '9.5', Volume: '1000' },
      { Date: '2020-01-31', Close: '11', 'Adj Close': '10', Volume: '5' },
      { Date: '2020-02-28', Close: '', 'Adj Close': '9', Volume: '5' },
      { Date: 'bad', Close: '1', 'Adj Close': '1', Volume: '1' },
      null,
      { Date: '2020-03-31', Close: '12', 'Adj Close': '11', Volume: 'x' },
    ];
    expect(publishedDays(rows)).toEqual([{ date: '2020-01-31', close: 10.5, adjClose: 9.5, volume: 1000 }, { date: '2020-03-31', close: 12, adjClose: 11, volume: 0 }]);
  });
});
