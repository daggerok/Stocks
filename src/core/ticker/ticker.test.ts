/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { activeAnchor, chartScale, EDGE, EDGE_START, edgeTouch, edgeWheel, embedGo, embedMessage, embedTicker, embedState, embedScroll, embedSwitches, embedTabs, FUNDAMENTALS_ORIGIN, fundHost, fundSet, readFundSet, switchesBy, fundamentalsEmbedUrl, fundamentalsTickers, hostAllowed, longRunSeries, peerRow, peerTickers, readFundamentalsMessage, readHostMessage, splitUnit, statementTable, tickerOfHash, yoyChange } from '.';
import { en } from '../i18n/en';
import { ru } from '../i18n/ru';

// a SEC layer in the meta.json shape: arrays by field, newest first, plus TTM
const META = {
  financialCurrency: 'USD',
  fundamentals: {
    sec: {
      currency: 'USD', ttmIsAnnual: false,
      fy: { end: ['2025-12-31', '2024-12-31', '2023-12-31'], revenue: [120, 100, 80], grossProfit: [60, 45, 40], operatingIncome: [30, 20, -10], netIncome: [24, 16, -8], cfo: [40, 30, 10], capex: [10, 12, 15], epsDiluted: [2.4, 1.6, -0.8], sharesDiluted: [10, 10, 10], debt: [5, 0, 0] },
      ttm: { end: '2026-09-30', revenue: 130, netIncome: 26, cfo: 44, capex: 11, epsDiluted: 2.6, sharesDiluted: 10 },
    },
  },
};

describe('ticker', () => {
  test('statements: TTM first, fiscal years newest first, YoY against the next older year, FCF = CFO - capex', () => {
    const t = statementTable(META, { years: 5 });
    expect(t.source).toBe('sec');
    expect(t.periods).toEqual(['TTM', '2025-12-31', '2024-12-31', '2023-12-31']);
    expect(t.ttmEnd).toBe('2026-09-30'); // under the word TTM in the header: an old TTM shows its age
    expect(t.values.revenue).toEqual([130, 120, 100, 80]);
    // 120 vs 100: +20%; 100 vs 80: +25%; TTM and the oldest year have none
    expect(t.yoy.revenue).toEqual([null, 20, 25, null]);
    // a loss that turns into a profit: -8 -> 16 = (16 + 8) / 8 = +300%
    expect(t.yoy.netIncome[2]).toBe(300);
    expect(t.values.fcf).toEqual([33, 30, 18, -5]);
    // debt 0 -> 5: no change against a zero base
    expect(t.yoy.debt[1]).toBeNull();
    expect(yoyChange(-5, -10)).toBe(50);
  });

  test('YoY only against the year before: a missing year gives none, a 53-week year counts as one', () => {
    const table = (end: string[], revenue: number[]) => statementTable({ fundamentals: { sec: { currency: 'USD', fy: { end, revenue } } } });
    // EXE: 2021 is not in the data, so 2022 has nothing to compare with (not +124.1% against 2020)
    expect(table(['2023-12-31', '2022-12-31', '2020-12-31'], [90, 120, 60]).yoy.revenue).toEqual([-25, null, null]);
    // 2023-01-28 -> 2024-02-03 is 371 days
    expect(table(['2024-02-03', '2023-01-28', '2022-01-29'], [110, 100, 80]).yoy.revenue).toEqual([10, 25, null]);
    const old = statementTable({ fundamentals: { annual: [{ end: '2022-12-31', revenue: 120 }, { end: '2020-12-31', revenue: 60 }] } });
    expect(old.yoy.revenue).toEqual([null, null]);
  });

  test('USD view of a foreign issuer, annual fallback of an older feed, no data', () => {
    const foreign = { fundamentals: { sec: { currency: 'DKK', fy: { end: ['2025-12-31'], revenue: [700], netIncome: [70], sharesDiluted: [100], epsDiluted: [0.7] }, ttm: { end: '2025-12-31' }, ttmIsAnnual: true }, usd: { fy: { revenue: [100], netIncome: [10] }, ttm: {} } } };
    const local = statementTable(foreign);
    expect([local.source, local.currency, local.hasUsd, local.periods.join()]).toEqual(['sec', 'DKK', true, '2025-12-31']);
    const usd = statementTable(foreign, { usd: true });
    expect([usd.source, usd.currency, usd.values.revenue[0], usd.values.epsDiluted[0], usd.values.sharesDiluted[0]]).toEqual(['sec-usd', 'USD', 100, 0.1, 100]);
    const old = statementTable({ financialCurrency: 'USD', fundamentals: { annual: [{ end: '2025-12-31', revenue: 10, capex: -2, operatingCashFlow: 5, fcf: 3 }, { end: '2024-12-31', revenue: 8 }] } });
    expect([old.source, old.values.capex[0], old.values.fcf[0], old.yoy.revenue[0], old.values.costOfRevenue[0]]).toEqual(['annual', 2, 3, 25, null]);
    expect(statementTable(null).source).toBe('none');
    expect([local.ttmEnd, old.ttmEnd]).toEqual([null, null]); // no TTM column, no date
  });

  test('the ticker of an address: a broken percent sign is an unknown address, not an error', () => {
    expect(['ticker=AAPL', 'ticker=BRK%2EB', 'ticker=%', 'ticker=%E0%A4', 'ticker=', 'signals', ''].map(tickerOfHash)).toEqual(['AAPL', 'BRK.B', null, null, null, null, null]);
  });

  test('long-run series oldest first with margins in percent of revenue; the scale keeps 0', () => {
    const s = longRunSeries(META);
    expect(s.amounts[0].points).toEqual([{ period: '2023', value: 80 }, { period: '2024', value: 100 }, { period: '2025', value: 120 }]);
    expect(s.margins.filter((m) => m.key === 'operatingMargin')[0].points.map((p) => p.value)).toEqual([-12.5, 20, 25]);
    // values from -8 (net income 2023) to 120 (revenue 2025): 5% of the 128 range = 6.4 on both sides
    expect(chartScale(s.amounts)).toEqual({ min: -14.4, max: 126.4 });
    expect(chartScale([{ key: 'x', label: { en: 'x', ru: 'x' }, points: [{ period: '2025', value: null }] }])).toEqual({ min: 0, max: 1 });
  });

  test('peers table rows: the published TTM amounts (N38), else revenue = cap / P/S and NI and FCF from the margins; group members first, else the industry by cap', () => {
    expect(peerRow({ ticker: 'GOOGL', metrics: { marketCap: 3500, ps: 8, netMargin: 30, fcfMargin: 20, revenueTtm: 430, netIncomeTtm: 235.7, fcfTtm: -5, pe: 15 } }))
      .toMatchObject({ revenue: 430, netIncome: 235.7, fcf: -5 }); // not 437.5, 131.25 and 87.5 from the margins
    expect(peerRow({ ticker: 'V', metrics: { marketCap: 600, ps: 20, netMargin: 50, fcfMargin: -10, pe: 30, peg: 2, pegHist: null, pb: 12, revenueTtm: null } }))
      .toEqual({ ticker: 'V', marketCap: 600, revenue: 30, netIncome: 15, fcf: -3, pe: 30, peg: 2, pegHist: null, pb: 12, ps: 20 });
    expect(peerRow({ ticker: 'X', metrics: { marketCap: 600, ps: null, netMargin: 5 } }).netIncome).toBeNull();
    const rows = [
      { ticker: 'V', industry: 'Credit', metrics: { marketCap: 600 } }, { ticker: 'MA', industry: 'Credit', metrics: { marketCap: 500 } },
      { ticker: 'AXP', industry: 'Credit', metrics: { marketCap: 200 } }, { ticker: 'COF', industry: 'Credit', metrics: { marketCap: 100 } },
    ];
    expect(peerTickers('V', { cards: ['V', 'MA', 'PYPL'] }, rows)).toEqual({ tickers: ['V', 'MA'], basis: 'group', group: 'cards' });
    expect(peerTickers('COF', {}, rows, 3)).toEqual({ tickers: ['COF', 'V', 'MA'], basis: 'industry', group: null });
    expect(peerTickers('ZZZ', {}, rows).basis).toBe('none');
  });

  test('fundamentals: the published tickers, the embed and page links, and the messages of the embedded page', () => {
    expect(Array.from(fundamentalsTickers({ files: ['AAPL', 'brk-b', 3, ''] }))).toEqual(['AAPL', 'BRK-B']);
    expect(fundamentalsTickers(null).size).toBe(0);
    expect(fundamentalsTickers({ files: 'AAPL' }).size).toBe(0);
    expect(fundamentalsEmbedUrl('BRK-B', true, 'ru')).toBe('https://daggerok.github.io/fundamentals/?t=BRK-B&embed=1&head=0&theme=dark&lang=ru&surface=flat');
    expect(fundamentalsEmbedUrl('NFLX', false, 'de')).toBe('https://daggerok.github.io/fundamentals/?t=NFLX&embed=1&head=0&theme=light&lang=en&surface=flat');
    expect(readFundamentalsMessage({ type: 'fundamentals:height', ticker: 'nflx', height: 1234.2 })).toEqual({ kind: 'height', ticker: 'NFLX', height: 1235 });
    expect(readFundamentalsMessage({ type: 'fundamentals:missing', ticker: 'SPY' })).toEqual({ kind: 'missing', ticker: 'SPY' });
    expect(readFundamentalsMessage({ type: 'fundamentals:height', ticker: 'NFLX', height: 0 })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:height', ticker: 'NFLX', height: '9' })).toBeNull();
    expect(readFundamentalsMessage('fundamentals:missing')).toBeNull();
    expect(readFundamentalsMessage({ type: 'other' })).toBeNull();
    // where the sections start: known keys with whole px only
    expect(readFundamentalsMessage({ type: 'fundamentals:sections', ticker: 'cost', tops: { income: 0, cash: 812.6, balance: -4, pershare: 'x', other: 9 } })).toEqual({ kind: 'sections', ticker: 'COST', tops: { income: 0, cash: 812 } });
    expect(readFundamentalsMessage({ type: 'fundamentals:sections', ticker: 'COST', tops: {} })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:sections', ticker: 'COST' })).toBeNull();
    expect(FUNDAMENTALS_ORIGIN).toBe('https://daggerok.github.io');
    expect(readFundamentalsMessage({ type: 'fundamentals:wheel', ticker: 'cost', deltaY: -100 })).toEqual({ kind: 'wheel', ticker: 'COST', deltaY: -100 });
    expect(readFundamentalsMessage({ type: 'fundamentals:wheel', ticker: 'COST', deltaY: 0 })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:wheel', ticker: 'COST', deltaY: '5' })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:wheel', ticker: 'COST', deltaY: Infinity })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:touch', ticker: 'COST', phase: 'move', y: 210.5 })).toEqual({ kind: 'touch', ticker: 'COST', phase: 'move', y: 210.5 });
    expect(readFundamentalsMessage({ type: 'fundamentals:touch', ticker: 'COST', phase: 'up', y: 1 })).toBeNull();
    expect(readFundamentalsMessage({ type: 'fundamentals:touch', ticker: 'COST', phase: 'end' })).toBeNull();
  });

  test('activeAnchor: the last section come up to the line, the last at the end, the first above them all', () => {
    const anchors = [{ key: 'cash', top: 900 }, { key: 'income', top: 0 }, { key: 'overview', top: 3000 }, { key: 'balance', top: 1800 }];
    expect(activeAnchor(anchors, 0, false)).toBe('income');
    expect(activeAnchor(anchors, 899, false)).toBe('income');
    expect(activeAnchor(anchors, 900, false)).toBe('cash');
    expect(activeAnchor(anchors, 2999, false)).toBe('balance');
    expect(activeAnchor(anchors, 1000, true)).toBe('overview');
    expect(activeAnchor([{ key: 'overview', top: 40 }], 10, false)).toBe('overview');
    expect(activeAnchor([], 10, false)).toBeNull();
  });

  test('embed: the message for the parent window and the state of the page, ready once the first section shows its data', () => {
    expect(embedMessage('brk-b', 'loading')).toEqual({ source: 'stocks-embed', ticker: 'BRK-B', state: 'loading' });
    expect(embedMessage('ZZZ', 'empty')).toEqual({ source: 'stocks-embed', ticker: 'ZZZ', state: 'empty' });
    expect(embedTicker('bx', 'Made Up Inc.')).toEqual({ type: 'stocks:ticker', ticker: 'BX', name: 'Made Up Inc.' });
    expect(embedTicker('brk-b', '')).toEqual({ type: 'stocks:ticker', ticker: 'BRK-B', name: '' });
    // not in the feed: loading while it loads, empty once it is in, error when it failed
    expect(embedState({ feed: 'loading', inFeed: false, charts: 'unknown', firstPane: false })).toBe('loading');
    expect(embedState({ feed: 'loaded', inFeed: false, charts: 'unknown', firstPane: true })).toBe('empty');
    expect(embedState({ feed: 'failed', inFeed: false, charts: 'none', firstPane: true })).toBe('error');
    // in the feed (a cached copy is enough): the SEC charts first when the page has them
    expect(embedState({ feed: 'loading', inFeed: true, charts: 'unknown', firstPane: true })).toBe('loading');
    expect(embedState({ feed: 'loaded', inFeed: true, charts: 'loading', firstPane: true })).toBe('loading');
    expect(embedState({ feed: 'loaded', inFeed: true, charts: 'drawn', firstPane: false })).toBe('ready');
    // no charts frame: the first pane decides
    expect(embedState({ feed: 'loaded', inFeed: true, charts: 'none', firstPane: false })).toBe('loading');
    expect(embedState({ feed: 'loaded', inFeed: true, charts: 'none', firstPane: true })).toBe('ready');
  });
});

describe('edge pull (the end of the page starts over)', () => {
  const run = (steps: Array<[number, number, 'top' | 'bottom' | 'none']>) => {
    let now = EDGE_START;
    return steps.map(([deltaY, at, where]) => {
      const r = edgeWheel(now, { deltaY, at, atTop: where === 'top', atBottom: where === 'bottom' });
      now = r.next;
      return r;
    });
  };

  test('bottom, fresh: fires on the third notch', () => {
    const r = run([[100, 1000, 'bottom'], [100, 1050, 'bottom'], [100, 1100, 'bottom']]);
    expect(r.map(x => x.fire)).toEqual([null, null, 'bottom']);
    expect(r[0].progress).toBeCloseTo(100 / 240);
  });

  test('momentum arriving at the edge never fires, a pull after a gap does', () => {
    const steps: Array<[number, number, 'top' | 'bottom' | 'none']> = [[100, 0, 'none']];
    for (let i = 1; i <= 10; i++) steps.push([100, i * 50, 'bottom']);
    expect(run(steps).some(x => x.fire !== null)).toBe(false);
    for (let i = 0; i < 3; i++) steps.push([100, 500 + 201 + i * 50, 'bottom']);
    const r = run(steps);
    expect(r.slice(0, 11).some(x => x.fire !== null)).toBe(false);
    expect(r[r.length - 1].fire).toBe('bottom');
  });

  test('top: two notches of 60 fire', () => {
    const r = run([[-60, 500, 'top'], [-60, 540, 'top']]);
    expect(r.map(x => x.fire)).toEqual([null, 'top']);
  });

  test('reversal resets the pull', () => {
    const r = run([[100, 1000, 'bottom'], [100, 1050, 'bottom'], [-10, 1100, 'bottom']]);
    expect(r[2].fire).toBeNull();
    expect(r[2].next.pull).toBe(0);
    expect(r[2].progress).toBe(0);
  });

  test('right after a fire the same gesture does not fire again', () => {
    const r = run([[100, 1000, 'bottom'], [100, 1050, 'bottom'], [100, 1100, 'bottom'], [100, 1150, 'bottom']]);
    expect(r.map(x => x.fire)).toEqual([null, null, 'bottom', null]);
  });

  test('the threshold constants', () => {
    expect(EDGE).toEqual({ wheelTop: 120, wheelBottom: 240, touch: 96, gapMs: 200, resetMs: 450 });
  });

  test('edgeTouch needs the drag to start at the edge', () => {
    expect(edgeTouch({ startAtTop: false, startAtBottom: true, atTop: false, atBottom: true, dy: -96 })).toEqual({ edge: 'bottom', progress: 1 });
    expect(edgeTouch({ startAtTop: false, startAtBottom: false, atTop: false, atBottom: true, dy: -96 })).toEqual({ edge: null, progress: 0 });
    expect(edgeTouch({ startAtTop: true, startAtBottom: false, atTop: true, atBottom: false, dy: 48 })).toEqual({ edge: 'top', progress: 0.5 });
  });

  test('embedGo upper-cases the ticker', () => {
    expect(embedGo('brk-b', 'bottom')).toEqual({ source: 'stocks-embed', ticker: 'BRK-B', go: 'chart', from: 'bottom' });
  });
});

test('host messages', () => {
  const two = [{ id: 'income', label: 'Income Statement' }, { id: 'dcf', label: 'DCF' }];
  expect(embedTabs('cboe', 'Made Up, Inc.', two, 'dcf', false)).toEqual({ source: 'stocks-embed', ticker: 'CBOE', name: 'Made Up, Inc.', tabs: two, active: 'dcf', hosted: false });
  expect(embedTabs('cboe', 'Made Up, Inc.', two, 'chart', false).active).toBe('');
  const none = embedTabs('cboe', '', [], 'income', false);
  expect(none.tabs).toEqual([]);
  expect(none.active).toBe('');
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cboe', head: 'tabs' })).toEqual({ kind: 'head', ticker: 'CBOE', chain: false, bars: false, switches: false });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cost', head: 'tabs', top: 'scroll' })).toEqual({ kind: 'head', ticker: 'COST', chain: true, bars: false, switches: false });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cost', head: 'tabs', top: 'x' })).toEqual({ kind: 'head', ticker: 'COST', chain: false, bars: false, switches: false });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cost', head: 'tabs', top: 'scroll', bars: 'host' })).toEqual({ kind: 'head', ticker: 'COST', chain: true, bars: true, switches: false });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cost', head: 'tabs', bars: 'yes' })).toEqual({ kind: 'head', ticker: 'COST', chain: false, bars: false, switches: false });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'cboe', scroll: 1200.6 })).toEqual({ kind: 'scroll', ticker: 'CBOE', top: 1201 });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'CBOE', scroll: 0 })).toEqual({ kind: 'scroll', ticker: 'CBOE', top: 0 });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'CBOE', scroll: 1e12 })).toEqual({ kind: 'scroll', ticker: 'CBOE', top: 10_000_000 });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'CBOE', tab: 'dcf', scroll: 5 })?.kind).toBe('tab');
  expect(embedScroll('brk-b', 12.6, 4000, 800)).toEqual({ source: 'stocks-embed', ticker: 'BRK-B', scroll: { top: 13, height: 4000, clientHeight: 800 } });
  expect(embedScroll('x', -3, NaN, 800.4).scroll).toEqual({ top: 0, height: 0, clientHeight: 800 });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'CBOE', tab: 'dcf' })).toEqual({ kind: 'tab', ticker: 'CBOE', tab: 'dcf' });
  expect(readHostMessage({ source: 'stocks-host', ticker: 'CBOE', head: 'tabs', tab: 'dcf' })?.kind).toBe('head');
  const bad: unknown[] = [
    { source: 'stocks-embed', ticker: 'CBOE', head: 'tabs' },
    { source: 'stocks-host', ticker: '', head: 'tabs' },
    { source: 'stocks-host', ticker: 5, head: 'tabs' },
    { source: 'stocks-host', ticker: 'CBOE', tab: 'Bad Tab' },
    { source: 'stocks-host', ticker: 'CBOE', tab: 7 },
    { source: 'stocks-host', ticker: 'CBOE', head: 'all' },
    { source: 'stocks-host', ticker: 'CBOE', scroll: -1 },
    { source: 'stocks-host', ticker: 'CBOE', scroll: '5' },
    { source: 'stocks-host', ticker: 'CBOE', scroll: NaN },
    null,
    'stocks-host',
  ];
  for (const message of bad) expect(readHostMessage(message)).toBeNull();
  expect(hostAllowed('https://daggerok.github.io', 'https://daggerok.github.io')).toBe(true);
  expect(hostAllowed('http://localhost:1237', 'https://daggerok.github.io')).toBe(true);
  expect(hostAllowed('http://127.0.0.1:5123', 'https://daggerok.github.io')).toBe(true);
  for (const origin of ['https://evil.example', 'https://localhost.evil.example', 'http://localhost:1237.evil.example', '']) expect(hostAllowed(origin, 'https://daggerok.github.io')).toBe(false);
});

test('splitUnit: the unit after the last comma', () => {
  expect(splitUnit('FCF (TTM), $B')).toEqual({ name: 'FCF (TTM)', unit: '$B' });
  expect(splitUnit('Growth, years 1-5, %')).toEqual({ name: 'Growth, years 1-5', unit: '%' });
  expect(splitUnit('FCF (TTM), $ млрд').unit).toBe('$ млрд');
  expect(splitUnit('Market growth, % a year').unit).toBe('% a year');
  expect(splitUnit('FCF flow base').unit).toBe('');
  expect(splitUnit('A, a tail far too long to be a unit').unit).toBe('');
  const keys = ['dcf.g1', 'dcf.g2', 'dcf.wacc', 'dcf.tg', 'dcf.fcfBase', 'dcf.epsBase', 'dcf.epsOperatingBase', 'dcf.netDebt', 'dcf.claims', 'dcf.shares'];
  for (const dict of [en, ru] as Array<Record<string, string>>) for (const key of keys) expect(splitUnit(dict[key]).unit, key).not.toBe('');
});

const SW_MESSAGE = {
  type: 'fundamentals:switches', ticker: 'AMGN', period: 'Y', view: 'C',
  periods: [
    { id: 'Y', label: 'Annual', short: 'Y', name: 'Annual: each fiscal year (10-K)', off: null },
    { id: 'Q', label: 'Quarters', short: 'Q', name: 'Quarters: each quarter on its own', off: null },
    { id: 'TTM', label: 'TTM', short: 'TTM', name: 'TTM: the last 4 quarters at each quarter', off: null },
  ],
  views: [{ id: 'C', label: 'Charts', name: 'Show charts' }, { id: 'T', label: 'Table', name: 'Show the table' }],
  labels: { period: 'Period', view: 'Charts / table' }, hosted: false,
};

describe('period and view switches of the SEC sections', () => {
  test('the message of the frame is cleaned', () => {
    const m = readFundamentalsMessage(SW_MESSAGE);
    expect(m).toMatchObject({ kind: 'switches', ticker: 'AMGN' });
    if (m?.kind !== 'switches') throw new Error('no switches');
    expect(m.switches.period).toBe('Y');
    expect(m.switches.periods.length).toBe(3);
    expect(m.switches.views.length).toBe(2);
    expect(m.switches.hosted).toBe(false);
    expect(readFundamentalsMessage({ ...SW_MESSAGE, periods: SW_MESSAGE.periods.slice(0, 2) })).toBeNull();
    expect(readFundamentalsMessage({ ...SW_MESSAGE, period: 'W' })).toBeNull();
    const long = readFundamentalsMessage({ ...SW_MESSAGE, periods: [{ ...SW_MESSAGE.periods[0], name: 'x'.repeat(300) }, ...SW_MESSAGE.periods.slice(1)] });
    expect(long?.kind === 'switches' && long.switches.periods[0].name.length).toBe(200);
    const flipped = readFundamentalsMessage({ ...SW_MESSAGE, periods: SW_MESSAGE.periods.slice().reverse() });
    expect(flipped?.kind === 'switches' && flipped.switches.periods.map(p => p.id)).toEqual(['Y', 'Q', 'TTM']);
  })
  test('words to the frame and from the host', () => {
    expect(fundHost('amgn', true)).toEqual({ type: 'fundamentals:host', ticker: 'AMGN', switches: 'host' });
    expect(fundHost('amgn', false)).toEqual({ type: 'fundamentals:host', ticker: 'AMGN', switches: 'own' });
    expect(fundSet('amgn', { view: 'T' })).toEqual({ type: 'fundamentals:set', ticker: 'AMGN', view: 'T' });
    expect(readFundSet({ period: 'Q', view: 'X' })).toEqual({ period: 'Q' });
    expect(readFundSet({ period: 'W' })).toBeNull();
    expect(readFundSet(null)).toBeNull();
    expect(readHostMessage({ source: 'stocks-host', ticker: 'amgn', head: 'tabs', top: 'scroll', bars: 'host', switches: 'host' })).toEqual({ kind: 'head', ticker: 'AMGN', chain: true, bars: true, switches: true });
    expect(readHostMessage({ source: 'stocks-host', ticker: 'AMGN', set: { period: 'TTM' } })).toEqual({ kind: 'set', ticker: 'AMGN', set: { period: 'TTM' } });
    expect(embedSwitches('amgn', null, false)).toEqual({ source: 'stocks-embed', ticker: 'AMGN', switches: null });
  })
  test('who draws them', () => {
    const base = { shown: true, known: true, hosted: false, hostDraws: false, wide: false };
    expect(switchesBy({ ...base, shown: false })).toBe('frame');
    expect(switchesBy({ ...base, hosted: true, hostDraws: true })).toBe('host');
    expect(switchesBy({ ...base, hosted: true })).toBe('frame');
    expect(switchesBy({ ...base, wide: true })).toBe('self');
    expect(switchesBy(base)).toBe('frame');
  })
})
