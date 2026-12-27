/// <reference lib="esnext" />
/**
 * The TradingView price chart of the ticker page, the same free widget with the same settings as accounts shows (accounts
 * src/viewer/app/tv-chart.ts): no volume, no toolbars, our intervals, candle colours and price scale labels. The page builds the
 * address of the widget's frame itself, TradingView's script never runs here: the apps of daggerok.github.io share one storage and
 * a script on the page could read all of it. Only the symbol goes to TradingView. Pure: no DOM
 */
export type TvInterval = 'M' | 'W' | 'D';
export const TV_INTERVALS: readonly TvInterval[] = ['M', 'W', 'D'];
const TV_FRAME = 'https://s.tradingview.com/widgetembed/';
export const TV_ORIGIN = new URL(TV_FRAME).origin;

/** The kept intervals: known ones, each once, in the order they were clicked; daily at first */
export function tvIntervals(saved: unknown): TvInterval[] {
  if (!Array.isArray(saved)) return ['D'];
  return saved.filter((v, i): v is TvInterval => TV_INTERVALS.indexOf(v) >= 0 && saved.indexOf(v) === i);
}
/** No interval chosen shows all three, as in accounts */
export const shownIntervals = (picked: readonly TvInterval[]): TvInterval[] => (picked.length ? picked : TV_INTERVALS).slice();
export const toggleInterval = (picked: readonly TvInterval[], iv: TvInterval): TvInterval[] => (picked.indexOf(iv) >= 0 ? picked.filter(v => v !== iv) : picked.concat([iv]));

/**
 * The exchange of a feed row as TradingView writes it, the valid venues only; any other venue has no chart. SEC says NYSE for the
 * shares of NYSE American and NYSE Arca too, TradingView lists those as AMEX: when it does not know NYSE:X, AMEX:X is asked next
 */
const VENUES: Record<string, string[]> = { nyse: ['NYSE', 'AMEX'], nasdaq: ['NASDAQ'], cboe: ['CBOE'], 'nyse arca': ['AMEX'], txse: ['AMEX'] };
export function tvSymbols(ticker: string, exchange: unknown): string[] {
  const venue = String(exchange ?? '').trim().toLowerCase();
  const name = ticker.trim().toUpperCase().replace(/[/-]/g, '.'); // BRK-B -> BRK.B
  return name && Object.prototype.hasOwnProperty.call(VENUES, venue) ? VENUES[venue].map(v => `${v}:${name}`) : [];
}
export const tvChartUrl = (symbol: string): string => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`;

/** the card colour behind a chart, so nothing white shows while it loads */
export const tvCard = (dark: boolean): string => (dark ? '#0f172a' : '#ffffff');

/** Rising candles green, falling ones white in the dark and dark grey in the light; the last price and the high and low are labelled */
function overrides(dark: boolean): Record<string, string | boolean> {
  const up = dark ? '#6abf4b' : '#368727', down = dark ? '#ffffff' : '#4a4a4a', line = dark ? '#ffffff' : '#000000';
  const grid = dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(100, 116, 139, 0.12)';
  const k = 'mainSeriesProperties.candleStyle.';
  return {
    [`${k}upColor`]: up, [`${k}downColor`]: down, [`${k}drawBorder`]: true, [`${k}borderUpColor`]: up, [`${k}borderDownColor`]: line,
    [`${k}drawWick`]: true, [`${k}wickUpColor`]: up, [`${k}wickDownColor`]: line,
    'paneProperties.backgroundType': 'solid', 'paneProperties.background': tvCard(dark),
    'paneProperties.vertGridProperties.color': grid, 'paneProperties.horzGridProperties.color': grid,
    'scalesProperties.showSymbolLabels': false, 'scalesProperties.showSeriesLastValue': true, 'scalesProperties.showPrePostMarketPriceLabel': false,
    'mainSeriesProperties.highLowAvgPrice.highLowPriceLabelsVisible': true, 'scalesProperties.showStudyPlotLabels': false,
    'scalesProperties.showFundamentalNameLabel': false, 'scalesProperties.showStudyLastValue': true, 'scalesProperties.showFundamentalLastValue': true,
  };
}

/** The address of the chart's frame, as TradingView's own tv.js builds it, without the address of our page; `id`: the frame's element id */
export function tvFrameUrl(p: { symbol: string; interval: TvInterval; dark: boolean; lang: string; id: string }): string {
  const url = new URL(TV_FRAME);
  url.searchParams.append('hideideas', '1');
  url.searchParams.append('overrides', JSON.stringify(overrides(p.dark)));
  url.searchParams.append('enabled_features', '[]');
  url.searchParams.append('disabled_features', JSON.stringify(['use_localstorage_for_settings']));
  url.searchParams.append('locale', p.lang === 'ru' ? 'ru' : 'en');
  const hash: Record<string, string> = {
    symbol: p.symbol, frameElementId: p.id, interval: p.interval, hide_top_toolbar: '1', hide_side_toolbar: '1', allow_symbol_change: '0', save_image: '0',
    studies: '[]', theme: p.dark ? 'dark' : 'light', style: '1', timezone: 'America/New_York', hide_volume: '1', studies_overrides: '{}',
  };
  return `${url.href}#${encodeURIComponent(JSON.stringify(hash))}`;
}

/** the question tv.js puts to its frame once it loaded; the answer comes when the candles are drawn */
export const tvReadyRequest = (id: string): string => JSON.stringify({ id: 0, type: 'get', name: 'widgetReady', client_id: id, data: {}, provider: 'TradingView' });

/** What a message of the frame `id` says: its chart is drawn, the symbol is unknown, or only that TradingView's page is there; null for another origin */
export function tvSignal(data: unknown, origin: string, id: string): 'drawn' | 'no-data' | 'alive' | null {
  if (origin !== TV_ORIGIN) return null;
  let m: any = data;
  if (typeof data === 'string') { try { m = JSON.parse(data); } catch { return 'alive'; } }
  if (!m || typeof m !== 'object') return 'alive';
  if (m.provider === 'TradingView' && m.type === 'on' && m.name === 'widgetReady' && m.client_id === id) return 'drawn';
  return m.name === 'tv-widget-no-data' && m.frameElementId === id ? 'no-data' : 'alive';
}
