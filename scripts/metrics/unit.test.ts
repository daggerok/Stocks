/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { spliceHistory } from './splice';
import { oneUnit, publishedInUnit, unitStart, type UnitDay } from './unit';

const day = (date: string, close: number, volume: number, adjClose: number | null = close): UnitDay => ({ date, close, adjClose, volume });
const closes = (days: UnitDay[]) => days.map((d) => Math.round(d.close * 100) / 100);

// closes and volumes of the Yahoo charts of 2026-12-25
const DHY = [day('2025-12-30', 2, 503_200, 1.7948), day('2025-12-31', 2, 539_300, 1.7948), day('2026-01-02', 20.1, 18_900, 18.0379), day('2026-12-24', 16.12, 20_000)];
const DHY_SPLIT = [{ date: '2026-09-30', ratio: 0.1 }];
const COOT = [day('2026-12-15', 0.027, 107_353_000), day('2026-12-16', 0.02, 107_911_600), day('2026-12-18', 1.14, 805_900), day('2026-12-24', 1.04, 90_000)];

describe('one share unit', () => {
  test('a known split: the closes before the break are taken to the unit of today', () => {
    const dhy = oneUnit(DHY, DHY_SPLIT);
    expect([dhy.from, dhy.scaled]).toEqual([0, [{ before: '2026-01-02', by: 10 }]]);
    expect(dhy.days[1]).toEqual({ date: '2025-12-31', close: 20, adjClose: 17.948, volume: 53_930 });
    expect(dhy.days.slice(2)).toEqual(DHY.slice(2));
    expect(DHY[1].close).toBe(2); // the input is not changed
    expect(oneUnit(dhy.days, DHY_SPLIT)).toEqual({ days: dhy.days, from: 0, scaled: [] });
    // CAN: the split of the same day, the stock also fell that day; of two listed splits the one of the size of the break (CPOP)
    expect(closes(oneUnit([day('2026-12-01', 0.131, 5_772_300), day('2026-12-04', 2.54, 1_432_100)], [{ date: '2026-12-04', ratio: 0.04 }]).days)).toEqual([3.28, 2.54]);
    const cpop = [day('2025-12-31', 4.2, 4_840), day('2026-01-02', 66.6, 170)];
    expect(closes(oneUnit(cpop, [{ date: '2026-07-13', ratio: 0.1 }, { date: '2026-09-14', ratio: 1 / 15 }]).days)).toEqual([63, 66.6]);
  });

  test('a split of unknown size: the series is used from the break on', () => {
    expect(oneUnit(COOT, [])).toEqual({ days: COOT, from: 2, scaled: [] });
    // SLXN: the listed split is of the next summer and of another size, so it explains nothing
    expect(oneUnit([day('2024-11-27', 1026, 270), day('2024-11-29', 10_044, 100)], [{ date: '2025-07-29', ratio: 1 / 15 }]).from).toBe(1);
    // MTEK 17.7 times without a listed split, on a hundredth of the volume
    expect(unitStart([day('2026-12-18', 0.11, 8_474_400), day('2026-12-21', 1.95, 83_400)], [])).toBe(1);
    expect(unitStart([day('2003-12-03', 4.2, 51), day('2003-12-04', 21, 6)], [])).toBe(0); // too few shares to say anything
    // COSM: a 1:25 split and a rise on one day, the volume only doubled
    expect(unitStart([day('2022-12-15', 0.33, 52_128_200), day('2022-12-16', 23.01, 120_031_700)], [])).toBe(1);
    // an older break behind a known split
    const two = oneUnit([day('2024-05-02', 0.01, 900_000), day('2024-05-03', 2, 9_000), ...DHY], DHY_SPLIT);
    expect([two.from, closes(two.days)]).toEqual([1, [0.1, 20, 20, 20, 20.1, 16.12]]);
  });

  test('a real rise is no break: DRUG, TPST, TOP on a fifth of the volume, and AIXI five months before a reverse split of the same size', () => {
    const real: Array<[UnitDay[], Array<{ date: string; ratio: number }>]> = [
      [[day('2024-10-14', 2.49, 21_504_400), day('2024-10-15', 38.49, 102_757_200)], [{ date: '2023-07-14', ratio: 0.2 }]],
      [[day('2023-10-10', 3.12, 2_094_931), day('2023-10-11', 127.01, 13_309_992)], []],
      [[day('2026-04-02', 18.34, 1_940_477), day('2026-04-06', 112.56, 8_937_526)], [{ date: '2026-09-08', ratio: 1 / 7 }]],
      [[day('2023-04-27', 100, 6_821_920), day('2023-04-28', 541.05, 1_340_180)], []],
    ];
    for (const [days, splits] of real) expect(oneUnit(days, splits)).toEqual({ days, from: 0, scaled: [] });
    expect(oneUnit([], [])).toEqual({ days: [], from: 0, scaled: [] });
  });

  test('a trimmed chart with a break still joins the published rows, in either unit', () => {
    const at = (i: number) => new Date(Date.UTC(2025, 9, 1) + i * 86_400_000).toISOString().slice(0, 10);
    const today = Array.from({ length: 150 }, (_x, i) => day(at(i), 20 + i * 0.01, 1_000));
    const raw = today.map((d) => (d.date < '2026-01-01' ? { ...d, close: d.close / 10, adjClose: d.close / 10, volume: 10_000 } : d));
    const unit = oneUnit(raw.slice(30), DHY_SPLIT);
    expect(unit.scaled).toHaveLength(1);
    for (const published of [raw, today]) { // published before this fix, and after it
      const splice = spliceHistory(publishedInUnit(published, unit), unit.days, DHY_SPLIT);
      expect(splice?.lost).toEqual([]); // no lost split: the dividends of the chart stay as they are
      expect(splice?.kept).toBe(30);
      expect(closes(splice?.days ?? [])).toEqual(closes(today));
    }
  });
});
