/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  anchorMonths, axisTicks, deepestFallAt, drawdownAt, barPct, colorOf, COMPARE_COLOR, effectiveChoices, nextRung, parseColors, sortRows, sortValue, type Row, checkDoc, columnsAfterClose, DEFAULT_CHOICES, defaultCompareTo, historySeries, ladderOf, membersTickers, monthEndsBetween, niceMax, pageModel, parseChoices,
  parseMembersFilter, pickAnchor, presetHidden, quarterGapOf, SECTOR_PRESET_COLUMNS, toggleLookback,
  type Choices, type Drawdown, type GroupDef, type GroupDoc, type PageModel, type SectorPoint, type SectorsDoc,
} from '.';
import { loadSectorsConfig } from './load';

const CONFIG = loadSectorsConfig();
const NOW = '2026-01-15';
/** A stored point with a given P/E: cap 1000, earnings 1000 / pe; null = no P/E (negative earnings) */
const pt = (date: string, pe: number | null, extra: Partial<SectorPoint> = {}): SectorPoint =>
  ({ date, pe, earningsYield: pe == null ? -0.01 : Math.round(1e6 / pe) / 1e6, forwardPe: null, coverage: 1, basis: 'quarter', membership: 'then', method: 1, n: 10, members: 10, cap: 1000, netIncome: pe == null ? -10 : 1000 / pe, ...extra });
const months = (fromMonth: string, count: number, pe: (i: number) => number | null): SectorPoint[] => monthEndsBetween(fromMonth, '2100-01-01').slice(0, count).map((d, i) => pt(d, pe(i)));
const defs = (ids: string[]): GroupDef[] => ids.map((id) => ({ id, provider: 'spdr', fund: id, name: { en: id.toUpperCase(), ru: `${id}-ru` } }));
const group = (id: string, monthly: SectorPoint[], now: SectorPoint): GroupDoc => ({ id, name: { en: id.toUpperCase(), ru: `${id}-ru` }, now: { ...now, top: [] } as unknown as GroupDoc['now'], points: {}, range: null, monthly, weekly: [] });
/**
 * 132 month-ends 2015-01 to 2025-12 and today 2026-01-15. S&P 500 always 20, Nasdaq-100 always 25. tech and staples cycle 20, 21 ... 31
 * (month i has 20 + i % 12); today tech is 21 and staples 31. energy has 40 months from 2022-09, always 10
 */
function doc(): SectorsDoc {
  const { reasons, ...config } = CONFIG;
  void reasons;
  return {
    schemaVersion: 1, method: 1, asOf: NOW,
    config: { ...config, indexes: defs(['sp500', 'nasdaq100']), sectors: defs(['tech', 'energy', 'staples']) },
    membership: { asOf: NOW, groups: { sp500: ['AAA', 'BBB', 'CCC'], nasdaq100: ['AAA'], tech: ['AAA', 'BBB'], energy: ['CCC'], staples: [] } },
    indexes: { sp500: group('sp500', months('2015-01', 132, () => 20), pt(NOW, 20, { forwardPe: 16 })), nasdaq100: group('nasdaq100', months('2015-01', 132, () => 25), pt(NOW, 25, { forwardPe: 20 })) },
    sectors: {
      tech: group('tech', months('2015-01', 132, (i) => 20 + (i % 12)), pt(NOW, 21, { forwardPe: 18 })),
      energy: group('energy', months('2022-09', 40, () => 10), pt(NOW, 10)),
      staples: group('staples', months('2015-01', 132, (i) => 20 + (i % 12)), pt(NOW, 31)),
    },
    diagnostics: { missing: [], unclassified: [], yahooDisagree: [] },
  };
}
const D = DEFAULT_CHOICES;
const model = (choices: Partial<Choices> = {}, d: SectorsDoc = doc()): PageModel => pageModel(d, { ...D, ...choices });
const ids = (m: PageModel): string[] => m.sectors.map((r) => r.id);
const row = (m: PageModel, id: string) => m.sectors.concat(m.indexes).filter((r) => r.id === id)[0];
const marks = (m: PageModel, id: string): string[] => row(m, id).marks.map((k) => `${k.label} ${k.value} ${k.date}${k.exact ? '' : ' ~'}`);
const groupsOf = (d: SectorsDoc): GroupDoc[] => Object.keys(d.indexes).map((id) => d.indexes[id]).concat(Object.keys(d.sectors).map((id) => d.sectors[id]));

describe('sectors page: choices', () => {
  test('stored choices are made safe', () => {
    expect(parseChoices(null)).toEqual({ lookbacks: ['1Y'], anchor: '', compare: false, compareTo: '', measure: 'trailing', sort: 'relative', zoomSeries: 'pe', zoomPeriod: '10Y', base: 'sp500', help: true });
    expect(parseChoices({ lookbacks: ['1Y', 'x', '1Y', '3M', 5], anchor: '2022-13', compare: 1, compareTo: '2021-06', measure: 'forward', sort: 'own', zoomSeries: 'rel:sp500', zoomPeriod: 'all' }))
      .toEqual({ lookbacks: ['1Y', '3M'], anchor: '', compare: false, compareTo: '2021-06', measure: 'forward', sort: 'own', zoomSeries: 'rel:sp500', zoomPeriod: 'all', base: 'sp500', help: true });
    expect(parseChoices({ lookbacks: [], sort: 'zzz', zoomSeries: 'rel:', zoomPeriod: '2Y', anchor: '2022-12' })).toMatchObject({ lookbacks: [], anchor: '2022-12', sort: 'relative', zoomSeries: 'pe', zoomPeriod: '10Y' });
  });
  test('a chip toggles its period, the config order is kept', () => {
    const all = ['1Q', '1Y', '2Y'];
    expect(toggleLookback(['1Y'], '1Q', all)).toEqual(['1Q', '1Y']);
    expect(toggleLookback(['1Q', '1Y'], '1Y', all)).toEqual(['1Q']);
    expect(toggleLookback(['1Y'], '1Y', all)).toEqual([]);
    expect(toggleLookback(['9Y', '2Y'], '1Q', all)).toEqual(['1Q', '2Y']);
  });
  test('the document is checked before anything is shown', () => {
    expect(checkDoc(doc()).ok).toBe(true);
    expect(checkDoc(null)).toEqual({ ok: false, reason: 'shape', value: '' });
    expect(checkDoc({})).toEqual({ ok: false, reason: 'shape', value: '' });
    expect(checkDoc({ ...doc(), schemaVersion: 2 })).toEqual({ ok: false, reason: 'schema', value: '2' });
    expect(checkDoc({ ...doc(), method: 0 })).toEqual({ ok: false, reason: 'method', value: '0' });
    expect(checkDoc({ ...doc(), method: 'x' })).toEqual({ ok: false, reason: 'method', value: 'x' });
    expect(checkDoc({ ...doc(), method: 7 }).ok).toBe(true); // a later method is shown: every row is read with its own method
  });
  test('months of the picker and the default second date', () => {
    const all = anchorMonths(doc());
    expect([all.length, all[0], all[131]]).toEqual([132, '2025-12', '2015-01']);
    expect(defaultCompareTo(['2025-12', '2025-11', '2024-12', '2024-11'], '2025-12')).toBe('2024-12');
    expect(defaultCompareTo(['2025-12', '2025-11', '2024-11'], '2025-12')).toBe('2024-11');
    expect(defaultCompareTo(['2025-12', '2025-11'], '2025-12')).toBe('2025-11');
    expect(defaultCompareTo([], '2025-12')).toBe('');
    expect(defaultCompareTo(all, '2026-01')).toBe('2025-01');
  });
});

describe('sectors page: rows', () => {
  test('today: chips from the own history and against the S&P 500, the default sort, one scale', () => {
    const m = model();
    expect([m.anchorDate, m.max, m.methods]).toEqual(['2026-01-15', 35, [1]]);
    expect(m.refs).toEqual([{ id: 'sp500', value: 20 }, { id: 'nasdaq100', value: 25 }]);
    expect(ids(m)).toEqual(['tech', 'staples', 'energy']);
    const tech = row(m, 'tech');
    expect([tech.state, tech.value, tech.view?.percentile.value, tech.view?.percentile.verdict]).toEqual(['ok', 21, 12.5, 'cheap']);
    expect([tech.view?.relative.sp500.ratio, tech.view?.relative.sp500.percentile.value]).toEqual([1.05, 12.5]);
    const staples = row(m, 'staples');
    expect([staples.view?.percentile.value, staples.view?.percentile.verdict, staples.view?.relative.sp500.ratio]).toEqual([95.8, 'expensive', 1.55]);
    const energy = row(m, 'energy');
    expect([energy.view?.percentile.status, energy.view?.relative.sp500.percentile.status, energy.view?.relative.sp500.ratio]).toEqual(['short', 'short', 0.5]);
    expect(marks(m, 'tech')).toEqual(['-1Y 31 2024-12-31 ~']);
    expect(Object.keys(row(m, 'sp500').view?.relative ?? {})).toEqual(['nasdaq100']);
  });
  test('the other sorts: own history, and the 1 month change with the biggest fall first', () => {
    expect(ids(model({ sort: 'own' }))).toEqual(['tech', 'staples', 'energy']);
    const m = model({ sort: 'change' });
    expect(m.sectors.map((r) => [r.id, r.view?.changes['1M']?.peChangePct])).toEqual([['tech', -30], ['energy', 0], ['staples', 3.33]]);
  });
  test('several lookbacks at once, in the config order, unknown ones dropped', () => {
    const m = model({ lookbacks: ['10Y', '1Q', '7Y', '1Y'] });
    expect(m.choices.lookbacks).toEqual(['1Q', '1Y', '10Y']);
    expect(marks(m, 'tech')).toEqual(['-1Q 28 2025-09-30 ~', '-1Y 31 2024-12-31 ~', '-10Y 31 2015-12-31 ~']);
  });
  test('forward P/E changes the bars and the reference lines only', () => {
    const m = model({ measure: 'forward' });
    expect([m.max, m.refs]).toEqual([25, [{ id: 'sp500', value: 16 }, { id: 'nasdaq100', value: 20 }]]);
    expect(m.sectors.map((r) => [r.id, r.value])).toEqual([['tech', 18], ['staples', null], ['energy', null]]);
    expect(row(m, 'tech').view?.percentile.value).toBe(12.5);
  });
  test('a month as the anchor: only its own past, exact lookbacks, a group without that month stays in the list', () => {
    const m = model({ anchor: '2020-06', lookbacks: ['1Y', '10Y'] });
    expect([m.anchorDate, ids(m)]).toEqual(['2020-06-30', ['tech', 'staples', 'energy']]);
    expect([row(m, 'tech').value, row(m, 'tech').view?.percentile.value, row(m, 'tech').view?.percentile.n]).toEqual([25, 50, 65]);
    expect(marks(m, 'tech')).toEqual(['-1Y 25 2019-06-30', '-10Y null null ~']);
    expect([row(m, 'energy').state, row(m, 'energy').view, row(m, 'energy').marks]).toEqual(['no-point', null, []]);
    const unknown = model({ anchor: '1999-01' });
    expect([unknown.choices.anchor, unknown.anchorDate]).toEqual(['', '2026-01-15']);
  });
  test('two dates: one mark for the other date and the change split from the earlier to the later one', () => {
    const m = model({ anchor: '2025-12', compare: true, compareTo: '2025-06', sort: 'change' });
    expect(ids(m)).toEqual(['energy', 'tech', 'staples']);
    expect(marks(m, 'tech')).toEqual(['2025-06 25 2025-06-30']);
    expect(row(m, 'tech').value).toBe(31);
    expect(row(m, 'tech').compare?.split).toEqual({ from: '2025-06-30', to: '2025-12-31', peChangePct: 24, priceChangePct: 0, earningsChangePct: -19.35, pricePart: 0, earningsPart: 0.2151 });
    const reversed = row(model({ anchor: '2025-06', compare: true, compareTo: '2025-12' }), 'tech');
    expect([reversed.value, reversed.marks[0].value, reversed.compare?.split?.from, reversed.compare?.split?.peChangePct]).toEqual([25, 31, '2025-06-30', 24]);
    expect(model({ compare: true }).choices.compareTo).toBe('2025-01'); // today against the month a year back
    expect(model({ anchor: '2025-12', compare: true }).choices.compareTo).toBe(''); // a month against today
    const gone = row(model({ anchor: '2025-12', compare: true, compareTo: '2020-06' }), 'energy');
    expect([gone.marks[0].label, gone.marks[0].value, gone.compare]).toEqual(['2020-06', null, { point: null, mixed: false, split: null }]);
  });
  test('no P/E and low coverage', () => {
    const d = doc();
    d.sectors.tech.now = { ...pt(NOW, null), top: [] } as unknown as GroupDoc['now'];
    d.sectors.staples.now = { ...pt(NOW, 31, { coverage: 0.62 }), top: [] } as unknown as GroupDoc['now'];
    const m = model({}, d);
    expect(m.sectors.map((r) => [r.id, r.state, r.value, r.view?.percentile.status, r.view?.relative.sp500.ratio]))
      .toEqual([['tech', 'ok', null, 'ok', null], ['energy', 'ok', 10, 'short', 0.5], ['staples', 'low-coverage', 31, 'none', null]]);
  });
});

describe('sectors page: methods are never mixed', () => {
  test('today on method 2 over a history of method 1: no percentile, no lookback, no change', () => {
    const d = doc();
    d.method = 2;
    groupsOf(d).forEach((g) => { g.now = { ...g.now, method: 2 }; });
    const m = model({}, d);
    expect(m.methods).toEqual([2]);
    expect(m.sectors.map((r) => [r.id, r.method, r.otherMethods, r.view?.percentile.status, r.view?.percentile.n, r.marks[0].value, r.view?.changes['1M'], r.view?.relative.sp500.ratio]))
      .toEqual([['tech', 2, 132, 'short', 0, null, null, 1.05], ['energy', 2, 40, 'short', 0, null, null, 0.5], ['staples', 2, 132, 'short', 0, null, null, 1.55]]);
    const past = model({ anchor: '2025-12' }, d);
    expect([past.methods, row(past, 'tech').otherMethods, row(past, 'tech').view?.percentile.status, row(past, 'tech').marks[0].value]).toEqual([[1], 0, 'ok', 31]);
  });
  test('a month stored by two methods is read by the method of the document', () => {
    const d = doc();
    d.sectors.tech.monthly.push(pt('2025-12-31', 99, { method: 2 }));
    const tech = d.sectors.tech;
    expect([pickAnchor(tech, '2025-12', 2)?.pe, pickAnchor(tech, '2025-12', 1)?.pe, pickAnchor(tech, '2025-12', 3)?.pe, pickAnchor(tech, '2030-01', 1), pickAnchor(tech, '', 1)?.date]).toEqual([99, 31, 99, null, '2026-01-15']);
  });
  test('two dates of different methods are not compared', () => {
    const d = doc();
    const bump = (p: SectorPoint): SectorPoint => (p.date >= '2025-01-01' ? { ...p, method: 2 } : p);
    d.sectors.tech.monthly = d.sectors.tech.monthly.map(bump);
    d.indexes.sp500.monthly = d.indexes.sp500.monthly.map(bump);
    const tech = row(model({ anchor: '2025-12', compare: true, compareTo: '2024-12' }, d), 'tech');
    expect([tech.method, tech.otherMethods, tech.compare?.mixed, tech.compare?.split, tech.marks[0].value, tech.view?.percentile.status, tech.view?.percentile.n, tech.view?.relative.sp500.ratio]).toEqual([2, 120, true, null, null, 'short', 11, 1.55]);
    const h = historySeries(d, 'tech', { ...D, anchor: '2025-12', zoomPeriod: '5Y' });
    expect([h.points.length, h.from, h.hidden]).toEqual([12, '2025-01-31', 49]);
  });
});

describe('sectors page: bars, ladder, history, members filter', () => {
  test('the scale ends on a round number above the largest bar', () => {
    expect([0, 0.5, 9.9, 10, 23.4, 49.1, 52.62, 98.5, 107.89, 480, 1234].map((v) => niceMax([v, null]))).toEqual([1, 1, 11, 11, 25, 55, 60, 110, 150, 500, 1300]);
    expect([niceMax([]), niceMax([null, -3])]).toEqual([1, 1]);
    expect([barPct(30, 60), barPct(23.37, 60), barPct(70, 60), barPct(null, 60), barPct(5, 0), barPct(-1, 60)]).toEqual([50, 38.95, 100, null, null, 0]);
  });
  test('the buy ladder lights every rung reached', () => {
    expect(ladderOf({ high: 100, highDate: '2025-10-06', last: 76, lastDate: NOW, pct: -24, rungs: [-10, -20, -30], reached: -20 }))
      .toEqual([{ pct: -10, reached: true, deepest: false, passed: false }, { pct: -20, reached: true, deepest: true, passed: false }, { pct: -30, reached: false, deepest: false, passed: false }]);
    expect(ladderOf({ high: 100, highDate: '2025-10-06', last: 95, lastDate: NOW, pct: -5, rungs: [-10, -20, -30], reached: null }).map((r) => r.reached)).toEqual([false, false, false]);
    expect(ladderOf(undefined)).toEqual([]);
  });
  test('the history chart ends on the anchor and follows the chosen period and series', () => {
    const ten = historySeries(doc(), 'tech', D);
    expect([ten.points.length, ten.from, ten.to, ten.hidden, ten.points[120]]).toEqual([121, '2016-01-31', '2026-01-15', 0, { date: '2026-01-15', value: 21, basis: 'quarter' }]);
    expect(historySeries(doc(), 'tech', { ...D, zoomPeriod: 'all' }).points.length).toBe(133);
    expect(historySeries(doc(), 'tech', { ...D, zoomPeriod: '1Y' }).points.length).toBe(13);
    expect(historySeries(doc(), 'tech', { ...D, zoomSeries: 'rel:sp500', zoomPeriod: '1Y' }).points.slice(-2).map((p) => p.value)).toEqual([1.55, 1.05]);
    expect(historySeries(doc(), 'tech', { ...D, zoomSeries: 'yield', zoomPeriod: '1Y' }).points.slice(-1)[0].value).toBe(4.76);
    const past = historySeries(doc(), 'tech', { ...D, anchor: '2020-06', zoomPeriod: '5Y' });
    expect([past.points.length, past.from, past.to]).toEqual([61, '2015-06-30', '2020-06-30']);
    expect(historySeries(doc(), 'tech', { ...D, measure: 'forward' }).points).toEqual([{ date: '2026-01-15', value: 18, basis: 'quarter' }]);
    expect(historySeries(doc(), 'nope', D)).toEqual({ points: [], from: '', to: '', hidden: 0 });
  });
  test('the members filter: tickers of the group and the column preset', () => {
    expect([membersTickers(doc(), 'tech'), membersTickers(doc(), 'staples'), membersTickers(doc(), 'nope'), membersTickers(null, 'tech')]).toEqual([['AAA', 'BBB'], null, null, null]);
    expect(SECTOR_PRESET_COLUMNS).toEqual(['name', 'price', 'marketCap', 'forwardPe', 'pe', 'pePct5y', 'roic', 'revenueGrowth3y', 'fcfYield', 'epsRevision30d', 'pctFromAth', 'statusScore']);
    expect(presetHidden(['use', 'ticker', 'name', 'exchange', 'price', 'pe', 'ps', 'roic', 'beta'], ['use', 'ticker'])).toEqual(['exchange', 'ps', 'beta']);
    expect(columnsAfterClose(['ps', 'exchange'], ['exchange', 'ps'], ['beta'])).toEqual(['beta']); // the preset is untouched: the columns from before come back
    expect(columnsAfterClose(['ps'], ['exchange', 'ps'], ['beta'])).toEqual(['ps']); // the owner changed the columns meanwhile: they stay
    expect(parseMembersFilter({ group: 'tech', colsBefore: ['a', 1] })).toEqual({ group: 'tech', colsBefore: ['a'] });
    expect([parseMembersFilter({ group: 'Tech' }), parseMembersFilter(null)]).toEqual([null, null]);
  });
});

describe('sectors page: readability helpers', () => {
  test('base is kept and falls back to the first index', () => {
    expect(parseChoices({ base: 'nasdaq100', help: false })).toMatchObject({ base: 'nasdaq100', help: false });
    expect(parseChoices({ base: 5 })).toMatchObject({ base: 'sp500', help: true });
    expect(effectiveChoices({ ...D, base: 'nasdaq100' }, doc()).base).toBe('nasdaq100');
    expect(effectiveChoices({ ...D, base: 'nope' }, doc()).base).toBe('sp500');
  });
  test('sorting follows the chosen base', () => {
    const rel = (a: number, b: number) => ({ view: { percentile: { value: 50 }, changes: {}, relative: { sp500: { percentile: { value: a } }, nasdaq100: { percentile: { value: b } } } } });
    const rows = [{ id: 'x', ...rel(10, 90) }, { id: 'y', ...rel(90, 10) }] as unknown as Row[];
    const d = doc();
    expect(sortRows(rows, 'relative', d).map((r) => r.id)).toEqual(['x', 'y']);
    expect(sortRows(rows, 'relative', d, 'nasdaq100').map((r) => r.id)).toEqual(['y', 'x']);
    expect(sortValue(rows[0], 'relative', d, 'nasdaq100')).toBe(90);
    expect(model({ base: 'nasdaq100' }).choices.base).toBe('nasdaq100');
  });
  test('axis ticks', () => {
    expect(axisTicks(60)).toEqual([0, 10, 20, 30, 40, 50, 60]);
    expect(axisTicks(37)).toEqual([0, 5, 10, 15, 20, 25, 30, 35]);
    expect(axisTicks(130)).toEqual([0, 20, 40, 60, 80, 100, 120]);
  });
  test('next rung of the buy ladder', () => {
    expect(nextRung({ pct: -15.4, high: 500 }, 10)).toEqual({ pct: -20, price: 400 });
    expect(nextRung({ pct: -31, high: 500 }, 10)).toBeNull();
    expect(nextRung({ pct: -3, high: 500 }, 10)).toEqual({ pct: -10, price: 450 });
  });
  test('lookback colors', () => {
    expect(parseColors({ '1Y': '#ABCDEF', '2Y': 'red', x: 1 })).toEqual({ '1Y': '#ABCDEF' });
    expect(parseColors(null)).toEqual({});
    expect(colorOf({}, '1Y', 1)).toBe('#94a3b8');
    expect(colorOf({ '1Y': '#000000' }, '1Y', 1)).toBe('#000000');
    expect(colorOf({}, '7Y', 2)).toBe('#06b6d4');
    expect(COMPARE_COLOR).toBe('#94a3b8');
  });
});

describe('companies without four SEC quarters', () => {
  test('counted for today from the now block, also of a document that still used the Yahoo P/E; nothing for a stored month', () => {
    const d = doc();
    expect(quarterGapOf(d, 'tech', '')).toBeNull(); // no sources in the block
    const now = d.sectors.tech.now;
    d.sectors.tech.now = { ...now, n: 9, members: 10, sources: { quarter: 7, annual: 2 } };
    expect(quarterGapOf(d, 'tech', '')).toEqual({ lacking: 3, members: 10, annual: 2, yahoo: 0, leftOut: 1 });
    d.sectors.tech.now = { ...now, n: 10, members: 10, sources: { quarter: 6, annual: 1, yahoo: 3 } };
    expect(quarterGapOf(d, 'tech', '')).toEqual({ lacking: 4, members: 10, annual: 1, yahoo: 3, leftOut: 0 });
    expect(quarterGapOf(d, 'tech', '2020-03')).toBeNull();
    expect(quarterGapOf(d, 'nope', '')).toBeNull();
  });
});

describe('drawdownAt', () => {
  test('today reads the now block, a month the stored month-end record, anything else null', () => {
    const d = doc();
    const dd = (pct: number) => ({ high: 100, highDate: '2020-01-31', last: 100 + pct, lastDate: '2020-03-31', pct, rungs: [-10, -20, -30], reached: null });
    d.indexes.sp500.now.drawdown = dd(-5);
    d.indexes.sp500.drawdownByMonth = { '2020-03': dd(-12) };
    expect(drawdownAt(d, 'sp500', '')?.pct).toBe(-5);
    expect(drawdownAt(d, 'sp500', '2020-03')?.pct).toBe(-12);
    expect(drawdownAt(d, 'sp500', '2020-04')).toBeNull();
    expect(drawdownAt(d, 'nasdaq100', '')).toBeNull();
    expect(drawdownAt(d, 'nasdaq100', '2020-03')).toBeNull();
  });
});

describe('the deepest fall after the all-time high', () => {
  const dd = (pct: number, lastDate: string, highDate = '2025-02-19'): Drawdown => ({ high: 100, highDate, last: 100 + pct, lastDate, pct, rungs: [-10, -20, -30], reached: pct <= -10 ? Math.ceil(pct / 10) * 10 : null });
  const with500 = (now: Drawdown | undefined, byMonth: Record<string, Drawdown>): SectorsDoc => { const d = doc(); d.indexes.sp500.now.drawdown = now; d.indexes.sp500.drawdownByMonth = byMonth; return d; };
  const stored = { '2024-12': dd(-45, '2024-12-31', '2024-07-10'), '2025-03': dd(-13.4, '2025-03-31'), '2025-04': dd(-31.2, '2025-04-30'), '2025-05': dd(-8, '2025-05-30') };
  test('the lowest month end after the same high; a fall after an older high does not count', () => {
    const d = with500(dd(-5, NOW), stored);
    expect(deepestFallAt(d, 'sp500', '')).toEqual({ pct: -31.2, date: '2025-04-30' });
    // a new high since then: nothing of the old fall is left
    expect(deepestFallAt(with500(dd(-1, NOW, '2026-01-02'), stored), 'sp500', '')).toEqual({ pct: -1, date: NOW });
  });
  test('today deeper than every month end: the deepest is today', () => {
    expect(deepestFallAt(with500(dd(-33, NOW), stored), 'sp500', '')).toEqual({ pct: -33, date: NOW });
    expect(deepestFallAt(with500(dd(-12, NOW), {}), 'sp500', '')).toEqual({ pct: -12, date: NOW });
  });
  test('a stored month sees nothing later than itself; no drawdown, no deepest fall', () => {
    const d = with500(dd(-5, NOW), stored);
    expect(deepestFallAt(d, 'sp500', '2025-03')).toEqual({ pct: -13.4, date: '2025-03-31' });
    expect(deepestFallAt(d, 'sp500', '2025-05')).toEqual({ pct: -31.2, date: '2025-04-30' });
    expect(deepestFallAt(d, 'nasdaq100', '')).toBeNull();
    expect(deepestFallAt(with500(undefined, stored), 'sp500', '')).toBeNull();
  });
  test('the ladder marks the rungs the deepest fall passed and goes one rung below it', () => {
    const marks = (now: number, fall: number) => ladderOf(dd(now, NOW), { pct: fall, date: NOW }).map((r) => `${r.pct}${r.reached ? ' reached' : r.passed ? ' passed' : ''}`);
    expect(marks(-12, -31.2)).toEqual(['-10 reached', '-20 passed', '-30 passed', '-40']);
    expect(marks(-5, -5)).toEqual(['-10', '-20', '-30']);
    expect(marks(-5, -20)).toEqual(['-10 passed', '-20 passed', '-30']);
  });
});
