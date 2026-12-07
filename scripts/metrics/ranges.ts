/// <reference lib="esnext" />
/**
 * Price ranges (api/stocks/ranges.json): the lowest and highest daily close of nine windows, 1W to 10Y, per stock. Pure
 * functions, no IO and no Bun or Node APIs. The rules and the file shape follow the workspace pattern price-ranges-feed
 * (agentic .claude/docs/patterns/price-ranges-feed/README.md); the ETF brands and the accounts app implement the same rules
 *
 * Input: daily bars `{ date: 'YYYY-MM-DD', close > 0 }` (Yahoo chart `close`: split adjusted, not dividend adjusted)
 * - window start: 1W = the last date minus 7 days; 1M to 10Y = the last date minus 1 to 120 calendar months (minusMonths)
 * - the window is every bar on or after its start; covered only when the history has a bar on or before the start,
 *   otherwise null in low and high (a young stock gets no "since listing" range)
 */

type JsonRecord = Record<string, any>;

export const RANGE_WINDOWS = ['1W', '1M', '1Q', '6M', '1Y', '2Y', '3Y', '5Y', '10Y'] as const;
export type RangeWindow = (typeof RANGE_WINDOWS)[number];
export type PriceRanges = { asOf: string; close: number; since: string; low: Array<number | null>; high: Array<number | null> };

export const RANGES_SCHEMA_VERSION = 1;
export const RANGES_SOURCE = 'Yahoo Finance public chart API (split-adjusted daily close)';

const DAY_MS = 86_400_000;
const MONTHS: Record<Exclude<RangeWindow, '1W'>, number> = { '1M': 1, '1Q': 3, '6M': 6, '1Y': 12, '2Y': 24, '3Y': 36, '5Y': 60, '10Y': 120 };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const minusDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10);
// calendar months back, the day clipped to the end of a shorter month (2026-10-31 - 1M = 2026-09-30)
export function minusMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 - n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** First day of a window that ends on lastDate (the day itself is inside the window) */
export function rangeStart(lastDate: string, window: RangeWindow): string {
  return window === '1W' ? minusDays(lastDate, 7) : minusMonths(lastDate, MONTHS[window]);
}

const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/** Bars with a date and a finite positive close, one per date (the last one of a repeated date wins), oldest first */
export function cleanBars(days: Array<{ date: string; close: number }>): Array<{ date: string; close: number }> {
  const byDate: Record<string, number> = {};
  for (const day of days) {
    if (!day || typeof day.date !== 'string' || !ISO_DATE.test(day.date)) continue;
    if (typeof day.close !== 'number' || !Number.isFinite(day.close) || day.close <= 0) continue;
    byDate[day.date] = day.close;
  }
  return Object.keys(byDate).sort().map((date) => ({ date, close: byDate[date] }));
}

/** The nine windows of one daily series; null under 2 bars */
export function priceRanges(days: Array<{ date: string; close: number }>): PriceRanges | null {
  const bars = cleanBars(days);
  if (bars.length < 2) return null;
  const first = bars[0];
  const last = bars[bars.length - 1];
  const low: Array<number | null> = [];
  const high: Array<number | null> = [];
  for (const window of RANGE_WINDOWS) {
    const start = rangeStart(last.date, window);
    if (first.date > start) { low.push(null); high.push(null); continue; }
    let min = Infinity;
    let max = -Infinity;
    for (let i = bars.length - 1; i >= 0 && bars[i].date >= start; i -= 1) {
      min = Math.min(min, bars[i].close);
      max = Math.max(max, bars[i].close);
    }
    low.push(round4(min));
    high.push(round4(max));
  }
  return { asOf: last.date, close: round4(last.close), since: first.date, low, high };
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const withoutStamp = (doc: JsonRecord | null): string => {
  if (!doc || typeof doc !== 'object') return '';
  const { generatedAt, ...rest } = doc;
  return JSON.stringify(rest);
};

/**
 * The ranges.json document: the entries of `tickers` (the index after this run), each the fresh one of this run or else the
 * published one (a stock whose chart failed or was not refreshed keeps its entry; a stock that left the index loses it).
 * generatedAt moves only when something else changed
 */
export function rangesDocument(previous: JsonRecord | null, fresh: Map<string, PriceRanges>, tickers: string[], stamp: string): JsonRecord {
  const published: JsonRecord = previous && previous.ranges && typeof previous.ranges === 'object' && !Array.isArray(previous.ranges) ? previous.ranges : {};
  const ranges: JsonRecord = {};
  for (const ticker of Array.from(new Set(tickers)).sort(byText)) {
    const entry = fresh.get(ticker) ?? published[ticker];
    if (entry && typeof entry === 'object') ranges[ticker] = entry;
  }
  const doc: JsonRecord = {
    schemaVersion: RANGES_SCHEMA_VERSION, generatedAt: stamp, basis: 'Close', source: RANGES_SOURCE, windows: RANGE_WINDOWS.slice(),
    counts: { symbols: Object.keys(ranges).length }, ranges,
  };
  if (previous && typeof previous.generatedAt === 'string' && withoutStamp(previous) === withoutStamp(doc)) doc.generatedAt = previous.generatedAt;
  return doc;
}

/** One top-level key per line and one symbol per line (pattern price-ranges-feed), so a diff shows the symbols that moved */
export function rangesText(doc: JsonRecord): string {
  const lines = Object.keys(doc).map((key) => {
    if (key !== 'ranges') return `${JSON.stringify(key)}: ${JSON.stringify(doc[key])}`;
    const symbols = Object.keys(doc.ranges ?? {}).map((symbol) => `${JSON.stringify(symbol)}: ${JSON.stringify(doc.ranges[symbol])}`);
    return symbols.length ? `"ranges": {\n${symbols.join(',\n')}\n}` : '"ranges": {}';
  });
  return `{\n${lines.join(',\n')}\n}\n`;
}
