/// <reference lib="esnext" />
/**
 * Candles (api/stocks/candles.json): the last three candles of five timeframes (D, W, M, Q, Y) and the two old all-time
 * highs per stock, from the daily closes. Pure functions, no IO and no Bun or Node APIs. The rules and the file shape follow
 * the workspace pattern candles-feed (agentic .claude/docs/patterns/candles-feed/README.md, test vector vector.json); the
 * ETF brands and the accounts app implement the same rules
 *
 * Input: daily bars `{ date: 'YYYY-MM-DD', close > 0 }` (Yahoo chart `close`: split adjusted, not dividend adjusted)
 * - a candle is `[start, low, high, close]` of the daily closes of one calendar period (D: one bar), oldest first: the one
 *   before the previous, the previous, the current; `null` for a period without bars
 * - everything is counted from the date of the last bar, never from the clock
 */

import { cleanBars, minusDays, minusMonths } from './ranges';

type JsonRecord = Record<string, any>;

export const CANDLE_TIMEFRAMES = ['D', 'W', 'M', 'Q', 'Y'] as const;
export type CandleTimeframe = (typeof CANDLE_TIMEFRAMES)[number];
export type Candle = [string, number, number, number];
export type PriceCandles = {
  asOf: string; close: number; since: string;
  D: Array<Candle | null>; W: Array<Candle | null>; M: Array<Candle | null>; Q: Array<Candle | null>; Y: Array<Candle | null>;
  ath: Array<[number, string] | null>;
};

export const CANDLES_SCHEMA_VERSION = 1;
export const CANDLES_SOURCE = 'Yahoo Finance public chart API (split-adjusted daily close)';

const MONTHS_PER_PERIOD: Record<Exclude<CandleTimeframe, 'D'>, number> = { W: 0, M: 1, Q: 3, Y: 12 };
const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/** First day of the period that holds a date: the date itself (D), its Monday (W), the first of its month, quarter or year */
export function periodStart(timeframe: CandleTimeframe, date: string): string {
  if (timeframe === 'D') return date;
  const [y, m] = date.split('-').map(Number);
  if (timeframe === 'W') {
    const weekday = new Date(Date.parse(`${date}T00:00:00Z`)).getUTCDay(); // 0 = Sunday
    return minusDays(date, (weekday + 6) % 7);
  }
  const month = timeframe === 'M' ? m : timeframe === 'Q' ? Math.floor((m - 1) / 3) * 3 + 1 : 1;
  return `${String(y).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}

/** The start of the period `periods` away (negative: back) from the start of a period: 7 days a week, 1, 3 or 12 months */
export function periodShift(timeframe: Exclude<CandleTimeframe, 'D'>, start: string, periods: number): string {
  return timeframe === 'W' ? minusDays(start, -7 * periods) : minusMonths(start, -MONTHS_PER_PERIOD[timeframe] * periods);
}

type Bar = { date: string; close: number };

/** One candle of the bars in [start, next), null without bars; bars are sorted, the search runs back from the end */
function candleOf(bars: Bar[], start: string, next: string): Candle | null {
  let low = Infinity;
  let high = -Infinity;
  let close: number | null = null;
  for (let i = bars.length - 1; i >= 0 && bars[i].date >= start; i -= 1) {
    if (bars[i].date >= next) continue;
    if (close === null) close = bars[i].close;
    low = Math.min(low, bars[i].close);
    high = Math.max(high, bars[i].close);
  }
  return close === null ? null : [start, round4(low), round4(high), round4(close)];
}

/** The highest close before a date (the earliest date wins a tie), null when no bar is that old */
function highBefore(bars: Bar[], before: string): [number, string] | null {
  let best: Bar | null = null;
  for (const bar of bars) {
    if (bar.date >= before) break;
    if (best === null || bar.close > best.close) best = bar;
  }
  return best ? [round4(best.close), best.date] : null;
}

/** The candles and the old ATH of one daily series; null under 2 bars */
export function priceCandles(days: Array<{ date: string; close: number }>): PriceCandles | null {
  const bars = cleanBars(days);
  if (bars.length < 2) return null;
  const first = bars[0];
  const last = bars[bars.length - 1];
  const daily = bars.slice(-3).map((bar): Candle => [bar.date, round4(bar.close), round4(bar.close), round4(bar.close)]);
  const D: Array<Candle | null> = [...Array(3 - daily.length).fill(null), ...daily];
  const periods = (timeframe: Exclude<CandleTimeframe, 'D'>): Array<Candle | null> => {
    const current = periodStart(timeframe, last.date);
    return [-2, -1, 0].map((back) => {
      const start = periodShift(timeframe, current, back);
      return candleOf(bars, start, periodShift(timeframe, start, 1));
    });
  };
  const month = periodStart('M', last.date);
  return {
    asOf: last.date, close: round4(last.close), since: first.date,
    D, W: periods('W'), M: periods('M'), Q: periods('Q'), Y: periods('Y'),
    ath: [highBefore(bars, periodShift('M', month, -1)), highBefore(bars, month)],
  };
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const withoutStamp = (doc: JsonRecord | null): string => {
  if (!doc || typeof doc !== 'object') return '';
  const { generatedAt, ...rest } = doc;
  return JSON.stringify(rest);
};

/**
 * The candles.json document: the entries of `tickers` (the index after this run), each the fresh one of this run or else the
 * published one (a stock whose chart failed or was not refreshed keeps its entry; a stock that left the index loses it).
 * generatedAt moves only when something else changed
 */
export function candlesDocument(previous: JsonRecord | null, fresh: Map<string, PriceCandles>, tickers: string[], stamp: string): JsonRecord {
  const published: JsonRecord = previous && previous.candles && typeof previous.candles === 'object' && !Array.isArray(previous.candles) ? previous.candles : {};
  const candles: JsonRecord = {};
  for (const ticker of Array.from(new Set(tickers)).sort(byText)) {
    const entry = fresh.get(ticker) ?? published[ticker];
    if (entry && typeof entry === 'object') candles[ticker] = entry;
  }
  const doc: JsonRecord = {
    schemaVersion: CANDLES_SCHEMA_VERSION, generatedAt: stamp, basis: 'Close', source: CANDLES_SOURCE, timeframes: CANDLE_TIMEFRAMES.slice(),
    counts: { symbols: Object.keys(candles).length }, candles,
  };
  if (previous && typeof previous.generatedAt === 'string' && withoutStamp(previous) === withoutStamp(doc)) doc.generatedAt = previous.generatedAt;
  return doc;
}

/** One top-level key per line and one symbol per line (pattern candles-feed), so a diff shows the symbols that moved */
export function candlesText(doc: JsonRecord): string {
  const lines = Object.keys(doc).map((key) => {
    if (key !== 'candles') return `${JSON.stringify(key)}: ${JSON.stringify(doc[key])}`;
    const symbols = Object.keys(doc.candles ?? {}).map((symbol) => `${JSON.stringify(symbol)}: ${JSON.stringify(doc.candles[symbol])}`);
    return symbols.length ? `"candles": {\n${symbols.join(',\n')}\n}` : '"candles": {}';
  });
  return `{\n${lines.join(',\n')}\n}\n`;
}
