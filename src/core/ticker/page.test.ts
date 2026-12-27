/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  dividendYears, hasPayouts, pricePeriod, pricePeriods, pricePoints, recentPayments, sectionOf, SECTIONS, shownIntervals, shownSections, statementsSource, statementsView, tickerLink, toggleInterval, tvFrameUrl, tvIntervals, tvSignal, tvSymbols,
} from '.';

describe('sections', () => {
  test('one order; no chart inside another app, no empty dividends section', () => {
    expect(shownSections({ chart: true, payouts: true })).toEqual(['chart', 'overview', 'statements', 'dividends', 'similar', 'dcf']);
    expect(shownSections({ chart: false, payouts: false })).toEqual(['overview', 'statements', 'similar', 'dcf']);
  });

  test('every tab id of the old page leads to a section, ids fit the messages of accounts', () => {
    expect(['income', 'cash', 'balance', 'pershare', 'overview', 'statements', 'charts', 'peers', 'similar', 'dcf'].map(sectionOf)).toEqual(['statements', 'statements', 'statements', 'statements', 'overview', 'statements', 'statements', 'similar', 'similar', 'dcf']);
    expect([sectionOf('nope'), sectionOf(''), sectionOf('toString')]).toEqual([null, null, null]);
    expect(SECTIONS.every(s => /^[a-z]{1,20}$/.test(s))).toBe(true);
  });

  test('the ticker and the section of an address; a broken percent sign is an unknown address, not an error', () => {
    expect(['ticker=AAPL', 'ticker=BRK%2EB&tab=dividends', 'ticker=KO&tab=income', 'ticker=KO&tab=nope'].map(tickerLink)).toEqual([{ ticker: 'AAPL', tab: '' }, { ticker: 'BRK.B', tab: 'dividends' }, { ticker: 'KO', tab: 'income' }, { ticker: 'KO', tab: '' }]);
    expect(['ticker=%', 'ticker=%E0%A4', 'ticker=', 'signals', '', 'ticker=KO&x=1'].map(tickerLink)).toEqual([null, null, null, null, null, null]);
  });
});

test('statements: the frame for a cached company, the feed for the rest or when the frame has nothing, one view at a time', () => {
  const at = (ticker: string, cached: Set<string> | null, failed = false) => statementsSource({ ticker, cached, failed, dark: true, lang: 'ru' });
  const cached = new Set(['KO']);
  expect(at('KO', null)).toEqual({ kind: 'wait' });
  expect(at('KO', cached)).toMatchObject({ kind: 'frame', url: expect.stringContaining('?t=KO&embed=1&head=0&theme=dark&lang=ru') });
  expect([at('ZZZ', cached), at('KO', cached, true), at('KO', null, true)]).toEqual([{ kind: 'feed' }, { kind: 'feed' }, { kind: 'feed' }]);
  expect([statementsView(null, at('KO', cached)), statementsView(null, at('ZZZ', cached)), statementsView('table', at('KO', cached)), statementsView('charts', at('ZZZ', cached))]).toEqual(['charts', 'table', 'table', 'charts']);
});

describe('dividends and price history', () => {
  const meta = { asOfDate: '2026-12-24', market: { annualDps: [{ year: 2026, dps: 1.5 }, { year: 2025, dps: 2 }, { year: 2024, dps: null }], recentDividends: [{ date: '2026-12-01', amount: 0.5 }, { date: '2026-06-01', amount: 30, oneOff: 1 }] } };

  test('years oldest first, the running one marked; payments keep the one-off mark', () => {
    expect(dividendYears(meta)).toEqual([{ year: '2025', dps: 2, current: false }, { year: '2026', dps: 1.5, current: true }]);
    expect(dividendYears(meta, 1).map(d => d.year)).toEqual(['2026']);
    expect(recentPayments(meta).map(p => p.oneOff)).toEqual([false, true]);
    expect([hasPayouts(meta), hasPayouts({ market: {} }), hasPayouts(null), hasPayouts({ history: { pages: ['history/001.json'] } })]).toEqual([true, false, false, true]);
  });

  test('closes in date order without bad rows; a period starts at the close before it, short histories offer fewer periods', () => {
    const points = pricePoints(['Date', 'Close'], [['2026-12-24', '30'], ['2024-01-31', '10'], ['2025-11-28', '20'], ['2026-01-30', '-'], ['bad', '5'], ['2026-06-30', '1,025.5']]);
    expect(points).toEqual([{ date: '2024-01-31', value: 10 }, { date: '2025-11-28', value: 20 }, { date: '2026-06-30', value: 1025.5 }, { date: '2026-12-24', value: 30 }]);
    expect(pricePeriod(points, '1Y').map(p => p.date)).toEqual(['2025-11-28', '2026-06-30', '2026-12-24']);
    expect(pricePeriods(points)).toEqual(['1Y', 'All']);
    expect([pricePoints(['Date'], [['2026-01-01']]), pricePeriod([], '1Y')]).toEqual([[], []]);
  });
});

describe('TradingView chart', () => {
  test('the symbol comes from the exchange of the row, valid venues only; NYSE Arca is AMEX', () => {
    expect([tvSymbols('BRK-B', 'NYSE'), tvSymbols('aapl', 'Nasdaq'), tvSymbols('CBOE', 'CBOE'), tvSymbols('X', 'NYSE Arca'), tvSymbols('X', 'TXSE')]).toEqual([['NYSE:BRK.B', 'AMEX:BRK.B'], ['NASDAQ:AAPL'], ['CBOE:CBOE'], ['AMEX:X'], ['AMEX:X']]);
    expect([tvSymbols('X', 'OTC'), tvSymbols('X', null), tvSymbols('X', 'constructor')]).toEqual([[], [], []]);
  });

  test('intervals: daily at first, several in the order clicked, none shows all three', () => {
    expect([tvIntervals(null), tvIntervals(['W', 'x', 'W', 'D']), tvIntervals([])]).toEqual([['D'], ['W', 'D'], []]);
    expect([shownIntervals([]), toggleInterval(['D'], 'M'), toggleInterval(['D', 'M'], 'D')]).toEqual([['M', 'W', 'D'], ['D', 'M'], ['M']]);
  });

  test('the frame address carries the symbol, theme and language and nothing of our page', () => {
    const url = new URL(tvFrameUrl({ symbol: 'NYSE:KO', interval: 'W', dark: true, lang: 'ru', id: 'f1' }));
    const hash = JSON.parse(decodeURIComponent(url.hash.slice(1)));
    expect([url.origin, url.searchParams.get('locale'), hash.symbol, hash.interval, hash.theme, hash.frameElementId, hash.hide_volume]).toEqual(['https://s.tradingview.com', 'ru', 'NYSE:KO', 'W', 'dark', 'f1', '1']);
    expect(/utm_|page-uri|daggerok/.test(url.href)).toBe(false);
  });

  test('messages of the frame: drawn, unknown symbol, only alive; another origin or frame says nothing', () => {
    const tv = 'https://s.tradingview.com';
    const ready = JSON.stringify({ provider: 'TradingView', type: 'on', name: 'widgetReady', client_id: 'f1' });
    expect([tvSignal(ready, tv, 'f1'), tvSignal(ready, tv, 'f2'), tvSignal(ready, 'https://evil.example', 'f1'), tvSignal({ name: 'tv-widget-no-data', frameElementId: 'f1' }, tv, 'f1'), tvSignal('not json', tv, 'f1')]).toEqual(['drawn', 'alive', null, 'no-data', 'alive']);
  });
});
