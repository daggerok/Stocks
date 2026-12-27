/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  addDays, aggregateAt, anchorOf, availableOn, buildMembership, buildSectorsDoc, capAt, drawdownOf, drawdownsByMonth, earningsBadgeAt, findPoint, forwardAt, groupViewAt, isMonthEnd,
  lastFridayClose, lookbackAt, mergeMembership, monthEnd, monthEndsBetween, normalizeTicker, nyDateTime, parseFundCloses, parseFundDate, parseHoldings, parsePeriod, percentileAt, rangeAt,
  relativeAt, relativePe, resolveMembers, sharesAt, shiftBack, splitChange, ttmAt, unclassified, validateSectorsConfig, viewAt, yahooDisagreements,
  type Close, type GroupDoc, type SecSeries, type SectorCompany, type SectorPoint, type SectorsConfig, type SectorsDoc,
} from '.';
import { loadSectorsConfig, readCompany } from './load';

const CONFIG = loadSectorsConfig();
/** The synthetic world runs from 2003 to 2019: quarters from 2004, month-end closes from 2003-12 */
const TEST_CONFIG: SectorsConfig = { ...CONFIG, backfillAnnualFrom: '2005-06', backfillQuarterFrom: '2007-01' };

type Make = {
  ticker: string;
  cik?: number;
  /** last day of the data, the company's "today" */
  asOf: string;
  /** net income of the quarter ending on `end`; null = a quarter the filer did not report */
  ni: (end: string) => number | null;
  shares?: (end: string) => number;
  price?: (date: string) => number;
  pe?: number | null;
  forwardPe?: number | null;
  noQuarters?: boolean;
};

/** A company with calendar quarters filed 30 days after their end, fiscal years filed after 60 and month-end closes */
function company(m: Make): SectorCompany {
  const shares = m.shares ?? (() => 100);
  const price = m.price ?? (() => 10);
  const quarters: SecSeries = { end: [], period: [], filed: [], netIncome: [], sharesDiluted: [] };
  const fy: SecSeries = { end: [], period: [], filed: [], netIncome: [], sharesDiluted: [] };
  for (let year = Number(m.asOf.slice(0, 4)); year >= 2004; year--) {
    let sum: number | null = 0;
    for (let q = 4; q >= 1; q--) {
      const end = monthEnd(year, q * 3);
      const value = m.ni(end);
      sum = sum == null || value == null ? null : sum + value;
      if (end > m.asOf) { sum = null; continue; }
      quarters.end.push(end);
      (quarters.period as string[]).push(`Q${q}`);
      (quarters.filed as string[]).push(addDays(end, 30));
      quarters.netIncome.push(value);
      (quarters.sharesDiluted as number[]).push(shares(end));
    }
    const yearEnd = monthEnd(year, 12);
    if (yearEnd > m.asOf) continue;
    fy.end.push(yearEnd);
    (fy.period as string[]).push('FY');
    (fy.filed as string[]).push(addDays(yearEnd, 60));
    fy.netIncome.push(sum);
    (fy.sharesDiluted as number[]).push(shares(yearEnd));
  }
  const closes: Close[] = monthEndsBetween('2003-12', m.asOf).map((d) => ({ d, c: price(d) }));
  closes.push({ d: m.asOf, c: price(m.asOf) });
  return {
    ticker: m.ticker, cik: m.cik ?? null, asOf: m.asOf, cap: shares(m.asOf) * price(m.asOf), pe: m.pe ?? null, forwardPe: m.forwardPe ?? null,
    quarters: m.noQuarters ? null : quarters, fy, annual: [], closes,
  };
}

/** A stored point with a given P/E: cap 1000, earnings 1000 / pe */
function pt(date: string, pe: number, extra: Partial<SectorPoint> = {}): SectorPoint {
  return { date, pe, earningsYield: Math.round(1e6 / pe) / 1e6, forwardPe: null, coverage: 1, basis: 'quarter', membership: 'today', method: CONFIG.method, n: 10, members: 10, cap: 1000, netIncome: 1000 / pe, ...extra };
}
/** Month-end points from `fromMonth`, one per value */
const monthlyOf = (fromMonth: string, values: number[], extra: Partial<SectorPoint> = {}): SectorPoint[] =>
  monthEndsBetween(fromMonth, '2100-01-01').slice(0, values.length).map((d, i) => pt(d, values[i], extra));
const range = (n: number, f: (i: number) => number): number[] => Array.from({ length: n }, (_, i) => f(i));

describe('dates', () => {
  test('periods are <n>M, <n>Q or <n>Y', () => {
    expect(parsePeriod('1Q')).toEqual({ n: 1, unit: 'Q', months: 3 });
    expect(parsePeriod('10Y')).toEqual({ n: 10, unit: 'Y', months: 120 });
    expect(parsePeriod('18M')).toEqual({ n: 18, unit: 'M', months: 18 });
    expect(['', '0Y', 'Y', '1W', '1y', '-1Q'].map(parsePeriod)).toEqual([null, null, null, null, null, null]);
    expect(() => shiftBack('2015-06-30', '1W')).toThrow('bad period');
  });
  test('a shift keeps the day, a month-end stays a month-end, a shorter month takes its last day', () => {
    expect(shiftBack('2015-12-07', '1Q')).toBe('2015-09-07');
    expect(shiftBack('2015-12-07', '10Y')).toBe('2005-12-07');
    expect(shiftBack('2015-11-30', '1Q')).toBe('2015-08-31');
    expect(shiftBack('2016-02-29', '1Y')).toBe('2015-02-28');
    expect(shiftBack('2015-05-30', '1Q')).toBe('2015-02-28');
    expect(shiftBack('2015-01-15', '2M')).toBe('2014-11-15');
    expect(isMonthEnd('2016-02-29')).toBe(true);
    expect(isMonthEnd('2016-02-28')).toBe(false);
  });
  test('month-ends of a span and the Friday close', () => {
    expect(monthEndsBetween('2015-11', '2016-02-29')).toEqual(['2015-11-30', '2015-12-31', '2016-01-31']);
    expect(monthEndsBetween('2016-03', '2016-03-31')).toEqual([]);
    // 2015-06-05 is a Friday
    expect(lastFridayClose('2015-06-05T16:14', '16:15')).toBe('2015-05-29');
    expect(lastFridayClose('2015-06-05T16:15', '16:15')).toBe('2015-06-05');
    expect(lastFridayClose('2015-06-08T08:09', '16:15')).toBe('2015-06-05');
    expect(nyDateTime(new Date(Date.UTC(2015, 5, 5, 20, 23)))).toBe('2015-06-05T16:23');
    expect(nyDateTime(new Date(Date.UTC(2015, 0, 10, 4, 5)))).toBe('2015-01-09T23:05');
  });
});

describe('config', () => {
  test('every key has a reason and the values are usable', () => {
    expect(validateSectorsConfig(CONFIG)).toEqual([]);
    expect(CONFIG.lookbacks).toEqual(['1Q', '1Y', '2Y', '3Y', '5Y', '10Y']);
    expect(CONFIG.sectors.length).toBe(11);
  });
  test('a key without a reason, a bad period and unordered bands are reported', () => {
    const bad = { ...CONFIG, lookbacks: ['1Q', 'soon'], cheapPct: 90, extra: 1 } as SectorsConfig;
    expect(validateSectorsConfig(bad)).toEqual(['extra: no reason', 'soon: not a period (<n>M, <n>Q or <n>Y)', 'cheapPct must be below expensivePct']);
  });
});

describe('membership', () => {
  const spy = [
    { Name: 'ALPHA INC', Ticker: 'AAA', Weight: '8.0' },
    { Name: 'BERK CL B', Ticker: 'BRK.B', Weight: '2.0' },
    { Name: 'GAMMA CLASS A', Ticker: 'GGA', Weight: '1.5' },
    { Name: 'GAMMA CLASS C', Ticker: 'GGC', Weight: '1.4' },
    { Name: 'US DOLLAR', Ticker: '-', Weight: '0.01' },
    { Name: 'CONTRA RIGHT', Ticker: '2602335D', Weight: '0' },
    { Name: 'INDEX FUTURE', Ticker: 'IXTZ6', Weight: '0' },
    { Name: 'ALPHA INC', Ticker: 'AAA', Weight: '0' },
  ];
  test('SPDR rows: tickers are normalized, cash, contra rights, futures and repeats are dropped', () => {
    expect(parseHoldings('spdr', spy)).toEqual(['AAA', 'BRK-B', 'GGA', 'GGC']);
    expect(['BRK.B', 'bf.b', 'BRK/B', ' MSFT ', 'BRK-B'].map(normalizeTicker)).toEqual(['BRK-B', 'BF-B', 'BRK-B', 'MSFT', 'BRK-B']);
  });
  test('Invesco rows: only stocks and depository receipts', () => {
    const qqq = [
      { Ticker: 'AAA', 'Asset Category': 'Common Stock' },
      { Ticker: 'ADR', 'Asset Category': 'American Depository Receipt - NY' },
      { Ticker: 'CASH', 'Asset Category': 'Currency' },
      { Ticker: '-', 'Asset Category': 'Index Future' },
    ];
    expect(parseHoldings('invesco', qqq)).toEqual(['AAA', 'ADR']);
  });
  test('groups come from the config funds; a fund without rows falls back to the stored membership', () => {
    const fresh = buildMembership(CONFIG, { SPY: spy, XLK: [{ Ticker: 'AAA' }], XLF: [{ Ticker: 'BRK.B' }], QQQ: null });
    expect(fresh.groups).toEqual({ sp500: ['AAA', 'BRK-B', 'GGA', 'GGC'], 'information-technology': ['AAA'], financials: ['BRK-B'] });
    expect(unclassified(CONFIG, fresh)).toEqual(['GGA', 'GGC']);
    const stored = { asOf: '2015-05-29', groups: { nasdaq100: ['AAA', 'GGA'], sp500: ['OLD'] } };
    const merged = mergeMembership(CONFIG, fresh, stored);
    expect(merged.fallback).toEqual(['nasdaq100']);
    expect(merged.membership.groups.nasdaq100).toEqual(['AAA', 'GGA']);
    expect(merged.membership.groups.sp500).toEqual(['AAA', 'BRK-B', 'GGA', 'GGC']);
    expect(mergeMembership(CONFIG, fresh, null).fallback).toEqual([]);
  });
  test('dual classes are one company by CIK, a ticker outside the feed is missing', () => {
    const c = (ticker: string, cik: number | null) => company({ ticker, cik: cik ?? undefined, asOf: '2015-06-30', ni: () => 10 });
    const feed = { AAA: c('AAA', 1), GGA: c('GGA', 7), GGC: c('GGC', 7), NOC1: c('NOC1', null), NOC2: c('NOC2', null) };
    const r = resolveMembers(['AAA', 'BRK-B', 'GGA', 'GGC', 'NOC1', 'NOC2'], feed);
    expect(r.members.map((m) => m.ticker)).toEqual(['AAA', 'GGA', 'NOC1', 'NOC2']);
    expect(r.missing).toEqual(['BRK-B']);
  });
});

describe('point in time', () => {
  const steady = company({ ticker: 'STD', asOf: '2015-06-30', ni: () => 25 });
  test('a quarter counts from min(filed, end + 45), a Q4 from min(filed, end + 75)', () => {
    const q: SecSeries = { end: ['2014-12-31', '2014-09-30', '2014-06-30'], period: ['Q4', 'Q3', 'Q2'], filed: ['2015-04-30', '2014-10-20', null], netIncome: [1, 1, 1] };
    expect(availableOn(q, 0, CONFIG)).toBe('2015-03-16');
    expect(availableOn(q, 1, CONFIG)).toBe('2014-10-20');
    expect(availableOn(q, 2, CONFIG)).toBe('2014-08-14');
    expect(availableOn(q, 1, CONFIG, true)).toBe('2014-10-20');
  });
  test('TTM is the 4 newest quarters known on the date, never a later one', () => {
    const grow = company({ ticker: 'GRW', asOf: '2015-06-30', ni: (end) => Number(end.slice(0, 4)) * 10 + Number(end.slice(5, 7)) });
    // on 2015-04-29 the Q1 2015 quarter (filed 04-30) is not public yet
    expect(ttmAt(grow, '2015-04-29', CONFIG)).toEqual({ netIncome: 20140 * 4 + 30, basis: 'quarter', end: '2014-12-31' });
    expect(ttmAt(grow, '2015-04-30', CONFIG)).toEqual({ netIncome: 20153 + 20140 * 3 + 27, basis: 'quarter', end: '2015-03-31' });
  });
  test('a missing quarter breaks the TTM: the fiscal year is used, and nothing when it is too old', () => {
    const hole = company({ ticker: 'HOL', asOf: '2015-06-30', ni: (end) => (end === '2014-09-30' ? null : 25) });
    // until fiscal 2014 is public (filed 2015-03-01) the newest fiscal year is 2013; fiscal 2014 has the hole too and is not replaced by an older year
    expect(ttmAt(hole, '2015-02-28', CONFIG)).toEqual({ netIncome: 100, basis: 'annual', end: '2013-12-31' });
    expect(ttmAt(hole, '2015-03-01', CONFIG)).toBeNull();
    // four quarters after the hole it is a quarter TTM again
    const later = company({ ticker: 'HOL', asOf: '2015-12-31', ni: (end) => (end === '2014-09-30' ? null : 25) });
    expect(ttmAt(later, '2015-11-30', CONFIG)).toEqual({ netIncome: 100, basis: 'quarter', end: '2015-09-30' });
  });
  test('a skipped quarter row (a gap of two quarters) and a stale newest quarter are not a TTM', () => {
    const gap: SectorCompany = { ...steady, fy: null, quarters: { end: ['2015-03-31', '2014-12-31', '2014-06-30', '2014-03-31'], netIncome: [1, 1, 1, 1] } };
    expect(ttmAt(gap, '2015-06-30', CONFIG)).toBeNull();
    const stale: SectorCompany = { ...steady, fy: null, quarters: { end: ['2014-06-30', '2014-03-31', '2013-12-31', '2013-09-30'], netIncome: [1, 1, 1, 1] } };
    expect(ttmAt(stale, '2014-12-31', CONFIG)?.netIncome).toBe(4);
    expect(ttmAt(stale, '2015-01-16', CONFIG)).toBeNull();
  });
  test('the annual basis uses fiscal years only, then the Yahoo annual rows', () => {
    expect(ttmAt(steady, '2015-03-01', CONFIG, 'annual')).toEqual({ netIncome: 100, basis: 'annual', end: '2014-12-31' });
    expect(ttmAt(steady, '2015-02-28', CONFIG, 'annual')).toEqual({ netIncome: 100, basis: 'annual', end: '2013-12-31' });
    const yahoo: SectorCompany = { ...steady, quarters: null, fy: null, annual: [{ end: '2014-12-31', netIncome: 70, eps: 0.7 }, { end: '2013-12-31', netIncome: 60, eps: 0.5 }] };
    expect(ttmAt(yahoo, '2015-03-15', CONFIG)).toEqual({ netIncome: 60, basis: 'annual', end: '2013-12-31' });
    expect(ttmAt(yahoo, '2015-03-16', CONFIG)).toEqual({ netIncome: 70, basis: 'annual', end: '2014-12-31' });
    expect(sharesAt(yahoo, '2015-03-16', CONFIG)).toBeCloseTo(100, 6);
    expect(sharesAt(yahoo, '2015-03-15', CONFIG)).toBeCloseTo(120, 6);
  });
  test('past cap follows the close and the share count', () => {
    const buyback = company({ ticker: 'BUY', asOf: '2015-06-30', ni: () => 25, price: (d) => (d < '2014-07-01' ? 5 : 10), shares: (end) => (end < '2014-07-01' ? 125 : 100) });
    expect(capAt(buyback, '2015-06-30', CONFIG)).toEqual({ cap: 1000, sharesAdjusted: true });
    // 2014-05-31: half the price, 125 shares known then against 100 now
    expect(capAt(buyback, '2014-05-31', CONFIG)).toEqual({ cap: 625, sharesAdjusted: true });
    expect(capAt(buyback, '2003-11-30', CONFIG)).toBeNull();
    // a spin-off after the date: the close goes back to the price of that day, one after today's date does not count
    expect(capAt({ ...buyback, priceBasis: [{ date: '2014-12-01', ratio: 1.2 }, { date: '2099-01-01', ratio: 2 }] }, '2014-05-31', CONFIG)).toEqual({ cap: 750, sharesAdjusted: true });
    expect(capAt({ ...buyback, cap: null }, '2014-05-31', CONFIG)).toBeNull();
  });
  test('a split-like jump of the share count is left out: closes are split adjusted already', () => {
    const split = company({ ticker: 'SPL', asOf: '2015-06-30', ni: () => 25, price: (d) => (d < '2014-07-01' ? 5 : 10), shares: (end) => (end < '2014-07-01' ? 25 : 100) });
    expect(capAt(split, '2014-05-31', CONFIG)).toEqual({ cap: 500, sharesAdjusted: false });
  });
});

describe('reporting currency', () => {
  const layer = (netIncome: number) => ({ end: ['2025-12-31'], netIncome: [netIncome], sharesDiluted: [10] });
  const read = (ticker: string, fundamentals: unknown) => {
    const root = mkdtempSync(join(tmpdir(), 'sectors-'));
    try {
      mkdirSync(join(root, 'companies', ticker), { recursive: true });
      writeFileSync(join(root, 'companies', ticker, 'meta.json'), JSON.stringify({ asOfDate: '2026-12-22', metrics: { marketCap: 1000 }, fundamentals }));
      return readCompany(root, ticker) as SectorCompany;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  const annual = [{ end: '2025-12-31', netIncome: 700, eps: 70 }];
  const quarters = { end: ['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31'], netIncome: [175, 175, 175, 175], sharesDiluted: [10, 10, 10, 10] };
  const earnings = (c: SectorCompany) => ttmAt(c, '2026-12-22', CONFIG)?.netIncome ?? null;

  test('another currency: the fiscal year in USD, never the reported amounts', () => {
    const pdd = read('PDD', { annual, sec: { currency: 'CNY', quarters, fy: layer(700) }, usd: { fy: layer(100) } });
    expect(ttmAt(pdd, '2026-12-22', CONFIG)).toEqual({ netIncome: 100, basis: 'annual', end: '2025-12-31' });
    expect(sharesAt(pdd, '2026-12-22', CONFIG)).toBe(10);
  });
  test('another currency without a USD layer has no past earnings', () => {
    expect(earnings(read('PDD', { annual, sec: { currency: 'CNY', quarters, fy: layer(700) }, usd: null }))).toBeNull();
  });
  test('a USD filer keeps its quarters', () => {
    expect(earnings(read('AAA', { annual, sec: { currency: 'USD', quarters, fy: layer(600) } }))).toBe(700);
  });
});

describe('aggregate', () => {
  const asOf = '2015-06-30';
  const big = company({ ticker: 'BIG', asOf, ni: () => 50, shares: () => 300, pe: 15, forwardPe: 12 });
  const mid = company({ ticker: 'MID', asOf, ni: () => 10, shares: () => 100, forwardPe: 20 });
  const loss = company({ ticker: 'LOS', asOf, ni: () => -100, shares: () => 100 });
  const dark = company({ ticker: 'DRK', asOf, ni: () => null, shares: () => 100 });
  test('P/E = sum of caps / sum of TTM earnings, with coverage and the top contributors', () => {
    const a = aggregateAt([mid, big, dark], asOf, CONFIG, { forward: true });
    expect(a.point).toEqual({ date: asOf, pe: 16.67, earningsYield: 0.06, forwardPe: 13.33, coverage: 0.8, basis: 'quarter', membership: 'today', method: CONFIG.method, n: 2, members: 3, cap: 4000, netIncome: 240 });
    expect(a.capAll).toBe(5000);
    expect(a.sources).toEqual({ quarter: 2, annual: 0 });
    expect(a.forwardCoverage).toBe(0.8);
    expect(a.top.map((t) => [t.ticker, t.weight, t.pe, t.source])).toEqual([['BIG', 0.6, 15, 'quarter'], ['DRK', 0.2, null, null], ['MID', 0.2, 25, 'quarter']]);
  });
  test('negative sector earnings: no P/E, a negative yield that still ranks', () => {
    const a = aggregateAt([mid, loss], asOf, CONFIG);
    expect(a.point.pe).toBeNull();
    expect(a.point.earningsYield).toBe(-0.18);
    expect(a.point.coverage).toBe(1);
    const history = monthlyOf('2005-01', range(70, (i) => 10 + (i % 7)));
    const p = percentileAt(history, { ...a.point, date: '2010-12-31' }, CONFIG);
    expect([p.status, p.value, p.verdict]).toEqual(['ok', 100, 'expensive']);
  });
  test('a company without four quarters takes its fiscal year today as in the past, never the Yahoo P/E', () => {
    const noQuarters = company({ ticker: 'BIG', asOf, ni: () => 50, shares: () => 300, pe: 20, noQuarters: true });
    for (const date of [asOf, '2015-03-31']) {
      const a = aggregateAt([noQuarters, mid], date, CONFIG);
      expect(a.sources).toEqual({ quarter: 1, annual: 1 });
      expect(a.point.netIncome).toBe(200 + 40);
    }
  });
  test('today and the history are one calculation: the point of today equals the point a later run computes for that date', () => {
    // fiscal year only (with a Yahoo P/E that disagrees), a loss, no earnings at all, and quarters
    const world = (last: string): SectorCompany[] => [
      company({ ticker: 'BIG', asOf: last, ni: () => 50, shares: () => 300, pe: 20, noQuarters: true }),
      company({ ticker: 'MID', asOf: last, ni: () => 10, pe: 99 }),
      company({ ticker: 'LOS', asOf: last, ni: () => -15, pe: null }),
      company({ ticker: 'DRK', asOf: last, ni: () => null, pe: 5 }),
    ];
    const run = (last: string): SectorsDoc => {
      const members = world(last);
      const tickers = members.map((c) => c.ticker);
      const companies = Object.fromEntries(members.map((c) => [c.ticker, c]));
      return buildSectorsDoc({ previous: null, companies, membership: { asOf: last, groups: { sp500: tickers, energy: tickers } }, config: TEST_CONFIG, nowNy: `${last}T18:00`, backfill: true });
    };
    const today = run('2015-06-30').sectors.energy.now;
    const later = run('2015-12-31').sectors.energy.monthly.filter((p) => p.date === '2015-06-30')[0];
    expect(today).toMatchObject({ n: 3, members: 4, netIncome: 200 + 40 - 60, sources: { quarter: 2, annual: 1 } });
    const { membership, ...point } = later;
    expect(membership).toBe('today');
    expect(today).toMatchObject(point);
  });
  test('the annual basis and the Yahoo disagreement list', () => {
    expect(aggregateAt([big, mid], '2015-03-31', CONFIG, { basis: 'annual' }).point.basis).toBe('annual');
    const off = company({ ticker: 'OFF', asOf, ni: () => 50, shares: () => 300, pe: 25 });
    expect(yahooDisagreements([big, mid, off], asOf, CONFIG)).toEqual(['OFF']);
  });
});

describe('signals', () => {
  // 120 months of a P/E cycling between 10 and 20
  const cycle = monthlyOf('2005-01', range(120, (i) => 15 + 5 * Math.sin(i / 6)));
  test('cheap, normal and expensive are places in the own history, not P/E levels', () => {
    const at = (pe: number) => percentileAt(cycle, pt('2015-01-31', pe), CONFIG);
    expect([at(9).value, at(9).verdict]).toEqual([0, 'cheap']);
    expect([at(21).value, at(21).verdict]).toEqual([100, 'expensive']);
    expect(at(15).verdict).toBe('normal');
    expect(at(15).n).toBe(120);
    // the same P/E of 30 is cheap for a sector that lived between 40 and 60
    const rich = monthlyOf('2005-01', range(120, (i) => 50 + 10 * Math.sin(i / 6)));
    expect(percentileAt(rich, pt('2015-01-31', 30), CONFIG).verdict).toBe('cheap');
    expect(rangeAt(cycle, pt('2015-01-31', 15), CONFIG)).toMatchObject({ n: 120, from: '2005-01-31', to: '2014-12-31' });
  });
  test('a short history gives no percentile', () => {
    const short = cycle.slice(0, CONFIG.minPointsForPercentile - 1);
    const p = percentileAt(short, pt('2010-06-30', 9), CONFIG);
    expect(p).toMatchObject({ status: 'short', value: null, verdict: null, n: 59 });
    expect(percentileAt(cycle.slice(0, 60), pt('2010-06-30', 9), CONFIG).status).toBe('ok');
  });
  test('the window is the 10 years before the anchor; other methods and uncovered points are left out', () => {
    const long = monthlyOf('2000-01', range(180, (i) => (i < 60 ? 5 : 20)));
    // the cheap first 5 years are older than 10 years on 2015-01-31: 12 is the cheapest of the window
    const p = percentileAt(long, pt('2015-01-31', 12), CONFIG);
    expect([p.value, p.n, p.from]).toEqual([0, 120, '2005-01-31']);
    const mixed = cycle.map((x, i) => (i < 70 ? { ...x, method: CONFIG.method + 1 } : i < 80 ? { ...x, coverage: 0.5 } : x));
    expect(percentileAt(mixed, pt('2015-01-31', 15), CONFIG)).toMatchObject({ status: 'short', n: 40 });
    expect(percentileAt(cycle, pt('2015-01-31', 15, { coverage: 0.79 }), CONFIG).status).toBe('none');
    const annual = cycle.map((x, i) => (i < 30 ? { ...x, basis: 'annual' as const } : x));
    expect(percentileAt(annual, pt('2015-01-31', 15), CONFIG).annualShare).toBe(0.25);
  });
  test('an anchor in the past sees only its own past', () => {
    const noisy = monthlyOf('2003-01', range(190, (i) => 14 + 6 * Math.sin(i / 5) + 3 * Math.cos(i * 1.7))).map((p, i) => ({ ...p, netIncome: 100 + 40 * Math.sin(i / 9), forwardPe: 12 + (i % 5) }));
    for (const k of [70, 100, 150]) {
      const anchor = noisy[k];
      const full = viewAt({ monthly: noisy }, anchor, CONFIG);
      const knownThen = viewAt({ monthly: noisy.slice(0, k) }, anchor, CONFIG);
      expect(full).toEqual(knownThen);
      expect(full.percentile.status).toBe('ok');
    }
    // and it is not the percentile of the same P/E against all of the history
    const cheapLater = monthlyOf('2005-01', range(160, (i) => (i < 80 ? 20 : 8)));
    expect(percentileAt(cheapLater, cheapLater[75], CONFIG).value).toBe(50);
    expect(percentileAt(cheapLater, { ...cheapLater[75], date: '2018-05-31' }, CONFIG).value).toBe(83.3);
  });
  test('lookbacks: the latest stored point on or before the date, its actual date, nothing across a gap', () => {
    const series = { monthly: cycle, weekly: [pt('2014-10-24', 11), pt('2014-10-31', 12)] };
    const anchor = pt('2015-01-27', 15);
    expect(lookbackAt(series, anchor, '1Q', CONFIG)).toMatchObject({ target: '2014-10-27', exact: false, point: { date: '2014-10-24', pe: 11 } });
    expect(lookbackAt(series, anchor, '1Y', CONFIG)).toMatchObject({ target: '2014-01-27', exact: false, point: { date: '2013-12-31' } });
    expect(lookbackAt(series, pt('2014-12-31', 15), '5Y', CONFIG)).toMatchObject({ target: '2009-12-31', exact: true });
    expect(lookbackAt(series, anchor, '10Y', CONFIG)).toBeNull();
    expect(lookbackAt({ monthly: cycle.map((p) => ({ ...p, coverage: 0.5 })) }, anchor, '1Y', CONFIG)).toBeNull();
    expect(findPoint(cycle, '2015-02-04', CONFIG)?.date).toBe('2014-12-31');
    expect(findPoint(cycle, '2015-02-05', CONFIG)).toBeNull();
    // a new period is one config entry
    const view = viewAt(series, anchor, { ...CONFIG, lookbacks: ['1M', '7Y'] });
    expect(Object.keys(view.points)).toEqual(['1M', '7Y']);
    expect(view.points['7Y']?.point.date).toBe('2007-12-31');
  });
  test('an earnings recession: the P/E looks expensive while the badge says the earnings are depressed', () => {
    // earnings grow 0.5% a month for 8 years, fall by half within a year, then recover; the price falls by a fifth only
    const earnings = (i: number): number => (i < 96 ? 100 * Math.pow(1.005, i) : i < 108 ? 100 * Math.pow(1.005, 96) * (1 - (i - 95) / 24) : 100 * Math.pow(1.005, 96) * 0.5 * Math.pow(1.04, i - 107));
    const cap = (i: number): number => (i < 96 ? 1500 * Math.pow(1.005, i) : 1500 * Math.pow(1.005, 96) * 0.8);
    const rows = monthEndsBetween('2005-01', '2100-01-01').slice(0, 130).map((d, i) => pt(d, cap(i) / earnings(i), { cap: cap(i), netIncome: earnings(i), earningsYield: earnings(i) / cap(i) }));
    const trough = rows[107];
    expect(percentileAt(rows, trough, CONFIG).verdict).toBe('expensive');
    const badge = earningsBadgeAt(rows, trough, CONFIG);
    expect(badge.badge).toBe('depressed');
    expect(badge.growth1y).toBeCloseTo(-50, 0);
    expect(badge.percentile).toBe(0);
    // a year into the recovery the earnings growth is at the top of its history
    expect(earningsBadgeAt(rows, rows[119], CONFIG).badge).toBe('peak');
    // steady growth has no badge, and neither has a history too short to rank
    expect(earningsBadgeAt(rows, rows[90], CONFIG).badge).toBeNull();
    expect(earningsBadgeAt(rows, rows[60], CONFIG)).toMatchObject({ percentile: null, badge: null });
    expect(earningsBadgeAt(rows, rows[60], CONFIG).growth1y).toBeCloseTo(6.17, 2);
  });
  test('every multiple halves together: the absolute percentile moves, the relative one does not', () => {
    // 10 years: the index cycles around 18, one sector trades at 0.8 to 1.2 of it, another at a steady 1.5
    const index = monthlyOf('2005-01', range(120, (i) => 18 + 4 * Math.sin(i / 7)));
    const sector = index.map((p, i) => pt(p.date, (p.pe as number) * (1 + 0.2 * Math.sin(i / 5))));
    const premium = index.map((p) => pt(p.date, (p.pe as number) * 1.5));
    const day = '2015-01-31';
    const at = (rows: SectorPoint[], pe: number, indexPe: number) => viewAt({ monthly: rows }, pt(day, pe), CONFIG, { sp500: { series: { monthly: index }, anchor: pt(day, indexPe) } });
    const before = at(sector, 18, 18);
    const after = at(sector, 9, 9);
    expect([before.percentile.verdict, after.percentile.value, after.percentile.verdict]).toEqual(['normal', 0, 'cheap']);
    expect(after.relative.sp500).toEqual(before.relative.sp500);
    expect(before.relative.sp500).toMatchObject({ ratio: 1, percentile: { status: 'ok', n: 120, verdict: 'normal' } });
    expect(at(premium, 13.5, 9).relative.sp500.ratio).toBe(1.5);
    expect(at(premium, 13.5, 9).percentile.verdict).toBe('cheap');
    // the sector alone falls to 0.7 of the index: cheap against the index while the index itself did not move
    const alone = at(sector, 12.6, 18).relative.sp500;
    expect([alone.ratio, alone.percentile.value, alone.percentile.verdict]).toEqual([0.7, 0, 'cheap']);
    expect(at(sector, 23.4, 18).relative.sp500.percentile.verdict).toBe('expensive');
  });
  test('relative P/E needs both sides on the same date; its lookbacks and its short history', () => {
    const index = monthlyOf('2005-01', range(120, () => 20));
    const sector = monthlyOf('2005-01', range(120, (i) => 10 + (i % 10)));
    const anchor = pt('2015-01-31', 15);
    const bench = (rows: SectorPoint[], indexAnchor: SectorPoint) => ({ series: { monthly: rows }, anchor: indexAnchor });
    const r = relativeAt({ monthly: sector }, anchor, bench(index, pt('2015-01-31', 20)), CONFIG);
    expect(r.ratio).toBe(0.75);
    expect(r.points).toEqual({ '1Q': 0.85, '1Y': 0.9, '2Y': 0.8, '3Y': 0.7, '5Y': 0.5, '10Y': 0.5 });
    expect(relativeAt({ monthly: sector }, anchor, bench(index, pt('2014-12-31', 20)), CONFIG)).toMatchObject({ ratio: null, percentile: { status: 'none' } });
    expect(relativeAt({ monthly: sector }, anchor, bench(index.slice(70), pt('2015-01-31', 20)), CONFIG)).toMatchObject({ ratio: 0.75, percentile: { status: 'short', n: 50, value: null } });
    expect(relativeAt({ monthly: sector }, anchor, bench(index.map((p) => ({ ...p, coverage: 0.5 })), pt('2015-01-31', 20)), CONFIG).percentile.n).toBe(0);
    expect(relativePe(pt('2015-01-31', 15), pt('2015-01-31', 20, { pe: null }))).toBeNull();
    expect(relativePe(pt('2015-01-31', 15, { pe: null }), pt('2015-01-31', 20))).toBeNull();
    // an anchor in the past ranks its ratio against the ratios before it only
    const later = sector.concat(monthlyOf('2015-01', range(40, () => 2)));
    const laterIndex = index.concat(monthlyOf('2015-01', range(40, () => 20)));
    expect(relativeAt({ monthly: later }, later[110], bench(laterIndex, laterIndex[110]), CONFIG)).toEqual(relativeAt({ monthly: sector.slice(0, 110) }, sector[110], bench(index.slice(0, 110), index[110]), CONFIG));
  });
  test('a P/E change is split into price and earnings', () => {
    const from = pt('2014-12-31', 20, { cap: 1000, netIncome: 50 });
    const to = pt('2015-12-31', 13.2, { cap: 1100, netIncome: 83.333333 });
    const s = splitChange(from, to);
    expect(s).toMatchObject({ from: '2014-12-31', to: '2015-12-31', peChangePct: -34, priceChangePct: 10, earningsChangePct: 66.67 });
    expect((s.pricePart as number) + (s.earningsPart as number)).toBeCloseTo(Math.log(13.2 / 20), 3);
    const lossMaking = splitChange(from, { ...to, pe: null, netIncome: -5 });
    expect(lossMaking).toMatchObject({ peChangePct: null, priceChangePct: 10, earningsChangePct: null, pricePart: null });
  });
  test('the drawdown from the high and the -10% ladder', () => {
    const closes = (last: number): Close[] => [{ d: '2015-01-30', c: 80 }, { d: '2015-02-27', c: 100 }, { d: '2015-03-31', c: last }];
    expect(drawdownOf(closes(95), CONFIG)).toEqual({ high: 100, highDate: '2015-02-27', last: 95, lastDate: '2015-03-31', pct: -5, rungs: [-10, -20, -30], reached: null });
    expect(drawdownOf(closes(90), CONFIG)).toMatchObject({ pct: -10, reached: -10 });
    expect(drawdownOf(closes(79), CONFIG)).toMatchObject({ pct: -21, reached: -20, rungs: [-10, -20, -30] });
    expect(drawdownOf(closes(55), CONFIG)).toMatchObject({ pct: -45, reached: -40, rungs: [-10, -20, -30, -40, -50] });
    expect(drawdownOf(closes(120), CONFIG)).toMatchObject({ pct: 0, reached: null, highDate: '2015-03-31' });
    expect(drawdownOf([], CONFIG)).toBeNull();
  });
  test('the drawdown at the end of each month, one pass', () => {
    const closes: Close[] = [{ d: '2025-01-10', c: 100 }, { d: '2025-01-31', c: 110 }, { d: '2025-02-14', c: 120 }, { d: '2025-02-28', c: 96 }, { d: '2025-03-31', c: 84 }];
    const out = drawdownsByMonth(closes, ['2024-12', '2025-01', '2025-02', '2025-03', '2025-04'], CONFIG);
    expect(Object.keys(out)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(out['2025-01']).toMatchObject({ pct: 0, high: 110, highDate: '2025-01-31', reached: null });
    expect(out['2025-02']).toMatchObject({ pct: -20, high: 120, highDate: '2025-02-14', last: 96, reached: -20 });
    expect(out['2025-03']).toMatchObject({ pct: -30, reached: -30, rungs: [-10, -20, -30, -40] });
  });
  test('every month-end drawdown equals drawdownOf of the slice', () => {
    const closes: Close[] = [];
    for (let i = 0; i < 300; i++) closes.push({ d: addDays('2024-01-01', i), c: Math.round((100 + 30 * Math.sin(i / 17) + (i % 7)) * 100) / 100 });
    const months = ['2024-01', '2024-02', '2024-03', '2024-05', '2024-08', '2024-10', '2024-10', '2025-06'];
    const out = drawdownsByMonth(closes, months, CONFIG);
    expect(Object.keys(out).length).toBeGreaterThan(4);
    for (const m of Object.keys(out)) {
      const end = monthEnd(Number(m.slice(0, 4)), Number(m.slice(5, 7)));
      expect(out[m]).toEqual(drawdownOf(closes.filter((c) => c.d <= end), CONFIG) as NonNullable<ReturnType<typeof drawdownOf>>);
    }
  });
  test('the forward P/E change needs a year of own records, its percentile three', () => {
    const recorded = (months: number) => ({ monthly: monthlyOf('2010-01', range(months, () => 15), { forwardPe: 16 }) });
    const anchor = (date: string) => pt(date, 15, { forwardPe: 12 });
    expect(forwardAt(recorded(11), anchor('2010-12-31'), CONFIG)).toEqual({ weeks: 47, changePct: null, percentile: null });
    expect(forwardAt(recorded(13), anchor('2011-02-28'), CONFIG)).toEqual({ weeks: 56, changePct: -25, percentile: null });
    expect(forwardAt(recorded(37), anchor('2013-02-28'), CONFIG)).toEqual({ weeks: 160, changePct: -25, percentile: 0 });
    expect(forwardAt({ monthly: cycle }, anchor('2015-01-31'), CONFIG)).toEqual({ weeks: 0, changePct: null, percentile: null });
  });
});

describe('document', () => {
  /** Three companies of one sector and the index; `asOf` is their last data day */
  const world = (asOf: string, bump = 1): Record<string, SectorCompany> => ({
    AAA: company({ ticker: 'AAA', cik: 1, asOf, ni: (end) => (20 + Number(end.slice(0, 4)) - 2004) * bump, shares: () => 100, price: (d) => 10 + 4 * Math.sin(Date.parse(d) / 9e10), forwardPe: 14 }),
    BBB: company({ ticker: 'BBB', cik: 2, asOf, ni: (end) => (end.slice(0, 4) === '2009' ? -30 : 15), shares: () => 80, price: (d) => 20 + 5 * Math.cos(Date.parse(d) / 7e10), forwardPe: 18 }),
    BBC: company({ ticker: 'BBC', cik: 2, asOf, ni: () => 15, shares: () => 80, price: () => 21 }),
    CCC: company({ ticker: 'CCC', cik: 3, asOf, ni: () => 5, shares: () => 50, price: () => 8 }),
  });
  const membership = { asOf: null, groups: { sp500: ['AAA', 'BBB', 'BBC', 'CCC', 'GONE'], 'information-technology': ['AAA', 'BBB', 'BBC'], nasdaq100: ['AAA'] } };
  const build = (asOf: string, nowNy: string, previous: SectorsDoc | null, extra: { backfill?: boolean; bump?: number } = {}): SectorsDoc =>
    buildSectorsDoc({ previous, companies: world(asOf, extra.bump), membership, config: TEST_CONFIG, nowNy, backfill: extra.backfill });
  const tech = (doc: SectorsDoc) => doc.sectors['information-technology'];

  // 2015-06-05 is a Friday
  const first = build('2015-06-04', '2015-06-04T22:14', null, { backfill: true });
  test('the first run with the backfill: annual month-ends, then quarter ones, today members, the finished month', () => {
    const monthly = tech(first).monthly;
    expect(monthly[0]).toMatchObject({ date: '2005-06-30', basis: 'annual', membership: 'today' });
    expect(monthly.filter((p) => p.basis === 'annual').pop()?.date).toBe('2006-12-31');
    expect(monthly.filter((p) => p.basis === 'quarter')[0].date).toBe('2007-01-31');
    expect(monthly[monthly.length - 1]).toMatchObject({ date: '2015-05-31', basis: 'quarter' });
    expect(monthly.length).toBe(120);
    expect(monthly.every((p) => p.coverage >= TEST_CONFIG.minCoverage && p.method === TEST_CONFIG.method)).toBe(true);
    // the dual class is counted once, the ticker outside the feed is reported
    expect(tech(first).now.members).toBe(2);
    expect(first.diagnostics).toEqual({ missing: ['GONE'], unclassified: ['CCC', 'GONE'], yahooDisagree: [] });
    expect(first.asOf).toBe('2015-06-04');
    expect(first.membership).toEqual({ asOf: '2015-06-04', groups: membership.groups });
    expect('reasons' in first.config).toBe(false);
    expect(Object.keys(first.sectors).length).toBe(11);
    expect(first.sectors.energy.monthly.length).toBe(1);
    expect(first.sectors.energy.now).toMatchObject({ pe: null, coverage: 0, n: 0 });
  });
  test('the year of negative sector earnings is stored with no P/E and a negative yield', () => {
    // BBB loses 120 in 2009, AAA earns 100: the four quarters of 2009 are all known from 2010-01-30
    const loss = tech(first).monthly.filter((p) => p.date === '2010-01-31')[0];
    expect(loss.pe).toBeNull();
    expect(loss.netIncome).toBe(-20);
    expect(loss.earningsYield as number).toBeLessThan(0);
  });
  test('today: the view, the lookbacks with their dates and the percentile of today', () => {
    const t = tech(first);
    expect(Object.keys(t.points)).toEqual(TEST_CONFIG.lookbacks);
    expect(t.points['1Q']).toMatchObject({ target: '2015-03-04', exact: false, point: { date: '2015-02-28' } });
    expect(t.points['5Y']?.point.date).toBe('2010-05-31');
    expect(t.points['10Y']).toBeNull();
    expect(t.now.percentile.status).toBe('ok');
    expect(t.now.percentile.n).toBe(120);
    expect(t.now.percentile.annualShare).toBeGreaterThan(0);
    expect(t.now.forwardPe).not.toBeNull();
    expect(t.now.top.map((x) => x.ticker)).toEqual(['BBB', 'AAA']);
    expect(viewAt(t, t.now, TEST_CONFIG).percentile).toEqual(t.now.percentile);
  });
  test('the indexes are groups of their own and every group is set against them', () => {
    const t = tech(first);
    expect(Object.keys(first.indexes)).toEqual(['sp500', 'nasdaq100']);
    expect(first.indexes.sp500.points['1Y']?.point.date).toBe('2014-05-31');
    expect(Object.keys(t.now.relative)).toEqual(['sp500', 'nasdaq100']);
    expect(Object.keys(first.indexes.sp500.now.relative)).toEqual(['nasdaq100']);
    expect(Object.keys(first.indexes.nasdaq100.now.relative)).toEqual(['sp500']);
    expect(t.now.relative.sp500.ratio).toBe(Math.round(((t.now.pe as number) / (first.indexes.sp500.now.pe as number)) * 1000) / 1000);
    expect(t.now.relative.sp500.percentile.status).toBe('ok');
    expect(Object.keys(t.now.relative.sp500.points)).toEqual(TEST_CONFIG.lookbacks);
    expect(groupViewAt(first, 'information-technology')?.relative).toEqual(t.now.relative);
    expect(groupViewAt(first, 'information-technology')?.percentile).toEqual(t.now.percentile);
    expect(groupViewAt(first, 'sp500', '2012-02')?.anchor.date).toBe('2012-02-29');
    expect(groupViewAt(first, 'no-such-group')).toBeNull();
    expect(groupViewAt(first, 'information-technology', '1999-01')).toBeNull();
  });
  test('an anchor month from the document equals the document of a run that ended there', () => {
    // a run on 2012-03-01 knew the data up to 2012-02-29 only
    const then = build('2012-02-29', '2012-03-01T08:09', null, { backfill: true });
    const anchorNow = anchorOf(tech(first), '2012-02');
    expect(anchorNow.date).toBe('2012-02-29');
    const today = viewAt(tech(first), anchorNow, TEST_CONFIG);
    const back = viewAt(tech(then), anchorOf(tech(then), '2012-02-29'), TEST_CONFIG);
    expect(today.percentile.status).toBe('ok');
    expect(today.percentile).toEqual(back.percentile);
    expect(today.earnings).toEqual(back.earnings);
    expect(Object.keys(today.points).map((k) => today.points[k]?.point.date ?? null)).toEqual(Object.keys(back.points).map((k) => back.points[k]?.point.date ?? null));
    // the same through the document view, with the relative P/E against both indexes
    const viewToday = groupViewAt(first, 'information-technology', '2012-02');
    const viewBack = groupViewAt(then, 'information-technology', '2012-02');
    expect(viewToday?.relative.sp500.percentile.status).toBe('ok');
    expect(viewToday?.relative).toEqual(viewBack?.relative);
    expect(viewToday?.percentile).toEqual(viewBack?.percentile);
    expect(anchorOf(tech(first)).date).toBe('2015-06-04');
    expect(anchorOf(tech(first), '1999-01').date).toBe('2015-06-04');
  });
  test('a second run with the same inputs gives the same document', () => {
    const again = build('2015-06-04', '2015-06-04T22:14', first);
    expect(JSON.stringify(again)).toBe(JSON.stringify(first));
  });
  test('the weekly point is frozen by the first round after the Friday close and never rewritten', () => {
    expect(tech(first).weekly.map((p) => p.date)).toEqual(['2015-05-29']);
    const noon = build('2015-06-05', '2015-06-05T12:13', first);
    expect(tech(noon).weekly.map((p) => p.date)).toEqual(['2015-05-29']);
    const close = build('2015-06-05', '2015-06-05T16:23', noon);
    expect(tech(close).weekly.map((p) => p.date)).toEqual(['2015-05-29', '2015-06-05']);
    expect(tech(close).weekly[1]).toMatchObject({ membership: 'then', forwardPe: tech(close).now.forwardPe, pe: tech(close).now.pe });
    // later rounds, even with restated company data, leave every stored point as it was
    const monday = build('2015-06-08', '2015-06-08T22:14', close, { bump: 3 });
    expect(tech(monday).weekly).toEqual(tech(close).weekly);
    expect(tech(monday).monthly).toEqual(tech(first).monthly);
    expect(tech(monday).now.netIncome).not.toBe(tech(close).now.netIncome);
  });
  test('a weekly point frozen on Monday takes the forward P/E recorded on Friday, the last weeklyKeep stay', () => {
    const friday = build('2015-06-05', '2015-06-05T12:13', first);
    const monday = build('2015-06-08', '2015-06-08T08:09', friday);
    const point = tech(monday).weekly[1];
    expect(point).toMatchObject({ date: '2015-06-05', forwardPe: tech(friday).now.forwardPe });
    const stale = build('2015-06-08', '2015-06-08T08:09', build('2015-05-20', '2015-05-20T12:13', first));
    expect(tech(stale).weekly[tech(stale).weekly.length - 1]).toMatchObject({ date: '2015-06-05', forwardPe: null });
    const old = Array.from({ length: 30 }, (_, i) => pt(addDays('2014-10-31', 7 * i), 15));
    const full: SectorsDoc = { ...first, sectors: { ...first.sectors, 'information-technology': { ...tech(first), weekly: old } } };
    const trimmed = tech(build('2015-06-05', '2015-06-05T16:23', full)).weekly;
    expect(trimmed.length).toBe(TEST_CONFIG.weeklyKeep);
    expect(trimmed[trimmed.length - 1].date).toBe('2015-06-05');
    expect(trimmed[0]).toEqual(old[5]);
  });
  test('the month-end point is frozen by the first round of the new month, missed months are filled', () => {
    const june = build('2015-06-30', '2015-06-30T22:14', first);
    expect(tech(june).monthly.length).toBe(120);
    const july = build('2015-06-30', '2015-07-01T08:09', june);
    const added = tech(july).monthly[120];
    expect(added).toMatchObject({ date: '2015-06-30', membership: 'then', basis: 'quarter', pe: tech(july).now.pe, forwardPe: tech(july).now.forwardPe });
    expect(tech(build('2015-07-01', '2015-07-01T22:14', july)).monthly).toEqual(tech(july).monthly);
    // no run for two months: both month-ends appear, only the last one with the members of its day
    const september = build('2015-09-02', '2015-09-02T08:09', july);
    expect(tech(september).monthly.slice(121).map((p) => [p.date, p.membership])).toEqual([['2015-07-31', 'today'], ['2015-08-31', 'then']]);
    // without a previous document and without the backfill only the finished month is stored
    expect(tech(build('2015-06-04', '2015-06-04T22:14', null)).monthly.map((p) => p.date)).toEqual(['2015-05-31']);
  });
  test('the backfill fills only missing months and skips the ones below the coverage', () => {
    const holed: SectorsDoc = { ...first, sectors: { ...first.sectors, 'information-technology': { ...tech(first), monthly: tech(first).monthly.filter((p) => p.date !== '2010-03-31').map((p) => (p.date === '2011-03-31' ? { ...p, pe: 999 } : p)) } } };
    const healed = tech(build('2015-06-04', '2015-06-04T22:14', holed, { backfill: true, bump: 2 })).monthly;
    expect(healed.length).toBe(120);
    expect(healed.filter((p) => p.date === '2011-03-31')[0].pe).toBe(999);
    expect(healed.filter((p) => p.date === '2010-03-31')[0].netIncome).not.toBe(tech(first).monthly.filter((p) => p.date === '2010-03-31')[0].netIncome);
    // the index holds CCC too; nothing is stored for the Nasdaq-100 before AAA has a fiscal year
    expect(first.indexes.sp500.monthly[0].date).toBe('2005-06-30');
    expect(first.indexes.nasdaq100.now.members).toBe(1);
    expect(first.sectors.energy.monthly.map((p) => p.coverage)).toEqual([0]);
  });
  test('a document of an older method: every stored point is computed again on its date under this one, its forward P/E kept', () => {
    const older = (p: SectorPoint): SectorPoint => ({ ...p, method: TEST_CONFIG.method - 1, pe: 999, forwardPe: p.date === '2012-02-29' ? 11.5 : p.forwardPe });
    const olderGroup = (g: GroupDoc): GroupDoc => ({ ...g, monthly: g.monthly.map(older), weekly: g.weekly.map(older) });
    const mapGroups = (groups: Record<string, GroupDoc>) => { const out: Record<string, GroupDoc> = {}; Object.keys(groups).forEach((id) => { out[id] = olderGroup(groups[id]); }); return out; };
    const stored: SectorsDoc = { ...first, method: TEST_CONFIG.method - 1, indexes: mapGroups(first.indexes), sectors: mapGroups(first.sectors) };
    // a data run without the backfill: no month is missing, the dates are all stored already
    const next = build('2015-06-04', '2015-06-04T22:14', stored);
    for (const g of [tech(next), next.indexes.sp500]) {
      expect(g.monthly.every((p) => p.method === TEST_CONFIG.method) && g.weekly.every((p) => p.method === TEST_CONFIG.method)).toBe(true);
    }
    expect(tech(next).monthly.map((p) => p.date)).toEqual(tech(first).monthly.map((p) => p.date));
    expect(tech(next).monthly.map((p) => p.pe)).toEqual(tech(first).monthly.map((p) => p.pe));
    expect(tech(next).monthly.filter((p) => p.date === '2012-02-29')[0].forwardPe).toBe(11.5);
    expect(tech(next).weekly.map((p) => [p.date, p.pe, p.forwardPe])).toEqual(tech(first).weekly.map((p) => [p.date, p.pe, p.forwardPe]));
    expect(tech(next).now.percentile).toEqual(tech(first).now.percentile);
    expect(tech(next).now.percentile.n).toBe(120);
    // from then on the points are frozen again
    expect(JSON.stringify(build('2015-06-04', '2015-06-04T22:14', next))).toBe(JSON.stringify(next));
  });
  test('the index strip gets its drawdown from the closes passed in', () => {
    const doc = buildSectorsDoc({ previous: null, companies: world('2015-06-04'), membership, config: TEST_CONFIG, nowNy: '2015-06-04T22:14', indexCloses: { sp500: [{ d: '2015-01-30', c: 200 }, { d: '2015-06-04', c: 150 }] } });
    expect(doc.indexes.sp500.now.drawdown).toMatchObject({ pct: -25, reached: -20 });
    expect(doc.indexes.nasdaq100.now.drawdown).toBeUndefined();
  });
  test('the month-end drawdowns of an index are stored, kept when the price feed fails, and sectors have none', () => {
    const base = { companies: world('2015-06-04'), membership, config: TEST_CONFIG, nowNy: '2015-06-04T22:14' };
    const closes = [{ d: '2015-01-30', c: 200 }, { d: '2015-05-29', c: 160 }, { d: '2015-06-04', c: 150 }];
    const first = buildSectorsDoc({ ...base, previous: null, indexCloses: { sp500: closes } });
    const stored = first.indexes.sp500.drawdownByMonth;
    expect(stored?.['2015-05']).toMatchObject({ pct: -20, high: 200, highDate: '2015-01-30', reached: -20 });
    expect(first.indexes.nasdaq100.drawdownByMonth).toBeUndefined();
    expect(Object.keys(first.sectors).every((id) => first.sectors[id].drawdownByMonth === undefined)).toBe(true);
    const again = buildSectorsDoc({ ...base, previous: first, indexCloses: { sp500: closes } });
    expect(JSON.stringify(again)).toBe(JSON.stringify(first));
    const kept = buildSectorsDoc({ ...base, previous: first, indexCloses: undefined });
    expect(kept.indexes.sp500.drawdownByMonth).toEqual(stored);
  });
});

describe('index fund closes', () => {
  test('dates of both feeds parse, anything else is null', () => {
    expect(parseFundDate('04-Dec-2026')).toBe('2026-12-04');
    expect(parseFundDate('Mar 10 1999')).toBe('1999-03-10');
    expect(parseFundDate('Dec 4, 2026')).toBe('2026-12-04');
    expect(parseFundDate('2026-12-04')).toBe('2026-12-04');
    expect(parseFundDate('31-Feb-2026')).toBeNull();
    expect(parseFundDate('yesterday')).toBeNull();
    expect(parseFundDate(undefined)).toBeNull();
  });
  test('SPDR rows (newest first, NAV) and Invesco rows (oldest first, Close) both give ascending closes', () => {
    const spdr = [{ Date: '04-Dec-2026', NAV: '728.5' }, { Date: '03-Dec-2026', NAV: '739.25' }, { Date: '02-Dec-2026', NAV: 'n/a' }, { Date: 'bad', NAV: '1' }];
    expect(parseFundCloses('spdr', spdr)).toEqual([{ d: '2026-12-03', c: 739.25 }, { d: '2026-12-04', c: 728.5 }]);
    const invesco = [{ Date: 'Mar 10 1999', Close: '51.0625', 'Adj Close': '42.98' }, { Date: 'Mar 11 1999', Close: '51.3125' }];
    expect(parseFundCloses('invesco', invesco)).toEqual([{ d: '1999-03-10', c: 51.0625 }, { d: '1999-03-11', c: 51.3125 }]);
    expect(parseFundCloses('invesco', [{ Date: 'Mar 10 1999', NAV: '5' }])).toEqual([]);
  });
});
