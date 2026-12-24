/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { sharesPerAdr, withHomeDividends } from './home-dividends';

const dates = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const days = (close: (i: number) => number) => dates.map((date, i) => ({ date, close: close(i), adjClose: close(i), volume: 1 }));
const fx: any = { currency: 'JPY', pair: 'JPY=X', inverted: false, points: ['2025-03-28', '2025-09-29'].concat(dates).map((date) => ({ date, rate: 0.01 })) };
const home = { days: days((i) => 1000 + i), dividends: [{ date: '2025-03-28', amount: 40 }, { date: '2025-09-29', amount: 45 }, { date: '2026-02-10', amount: 50 }, { date: '2026-09-29', amount: 60 }] };
const adr = { days: days((i) => (1000 + i) * 0.01 * 10), dividends: [{ date: '2025-03-31', amount: 4 }] };

describe('dividends of the home share for an ADR', () => {
  test('ten home shares per ADR, measured from the prices', () => { expect(sharesPerAdr(adr.days, home.days, fx)).toBeCloseTo(10, 6); });
  test('the ones after the last ADR dividend are added in USD per ADR; the same dividend a few days apart and a later one than the chart are not', () => {
    expect(withHomeDividends(adr, home, fx)).toEqual([{ date: '2025-03-31', amount: 4 }, { date: '2025-09-29', amount: 4.5 }, { date: '2026-02-10', amount: 5 }]);
  });
  test('prices that do not move together, or too few common days: nothing is added', () => {
    expect(withHomeDividends({ ...adr, days: days((i) => (i < 30 ? 100 : 200)) }, home, fx)).toBe(adr.dividends);
    expect(withHomeDividends(adr, { ...home, days: home.days.slice(0, 5) }, fx)).toBe(adr.dividends);
  });
  test('Yahoo sending the ADR dividends again: nothing is doubled', () => {
    const back = { ...adr, dividends: adr.dividends.concat({ date: '2026-02-11', amount: 4.9 }) };
    expect(withHomeDividends(back, home, fx)).toEqual(back.dividends);
  });
});
