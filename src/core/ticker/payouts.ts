/// <reference lib="esnext" />
/** Dividends and price history of the ticker page from a company's meta.json and its history pages. Pure: no DOM */
type Json = Record<string, any>;
const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);

export type DividendYear = { year: string; dps: number; current: boolean };
/** Dividends per share by calendar year, oldest first, `years` at most; `current`: the year of the last price, which may still get payments */
export function dividendYears(meta: Json | null, years = 15): DividendYear[] {
  const rows: Json[] = meta && meta.market && Array.isArray(meta.market.annualDps) ? meta.market.annualDps : [];
  const now = meta && typeof meta.asOfDate === 'string' ? meta.asOfDate.slice(0, 4) : '';
  return rows.map(r => ({ year: String(r.year), dps: num(r.dps) ?? NaN, current: String(r.year) === now }))
    .filter(r => /^\d{4}$/.test(r.year) && isFinite(r.dps))
    .sort((a, b) => (a.year < b.year ? -1 : 1)).slice(-years);
}

export type Payment = { date: string; amount: number; oneOff: boolean };
/** The latest payments, newest first */
export function recentPayments(meta: Json | null): Payment[] {
  const rows: Json[] = meta && meta.market && Array.isArray(meta.market.recentDividends) ? meta.market.recentDividends : [];
  return rows.map(r => ({ date: String(r.date), amount: num(r.amount) ?? NaN, oneOff: num(r.oneOff) !== null })).filter(r => isFinite(r.amount));
}

export const historyPages = (meta: Json | null): string[] => (meta && meta.history && Array.isArray(meta.history.pages) ? meta.history.pages : []);
/** Something for the section: a dividend or a published price history */
export const hasPayouts = (meta: Json | null): boolean => historyPages(meta).length > 0 || dividendYears(meta).length > 0 || recentPayments(meta).length > 0;

export type PricePoint = { date: string; value: number };
/** Closes of the history pages, oldest first, one per day; rows are arrays in the order of `headers` */
export function pricePoints(headers: string[], rows: string[][]): PricePoint[] {
  const d = headers.indexOf('Date'), c = headers.indexOf('Close');
  if (d < 0 || c < 0) return [];
  const byDay = new Map<string, number>();
  rows.forEach(r => { const v = parseFloat(String(r[c]).replace(/,/g, '')); if (/^\d{4}-\d{2}-\d{2}$/.test(r[d]) && v > 0) byDay.set(r[d], v); });
  return Array.from(byDay.keys()).sort().map(date => ({ date, value: byDay.get(date) ?? 0 }));
}

export const PRICE_PERIODS = ['1Y', '3Y', '5Y', '10Y', 'All'] as const;
export type PricePeriod = (typeof PRICE_PERIODS)[number];
/** The closes of a period, counted back from the last one, with the close the period starts from */
export function pricePeriod(points: PricePoint[], period: PricePeriod): PricePoint[] {
  if (period === 'All' || !points.length) return points;
  const last = points[points.length - 1].date;
  const from = `${Number(last.slice(0, 4)) - parseInt(period, 10)}${last.slice(4)}`;
  const start = points.filter(p => p.date <= from).length;
  return points.slice(Math.max(0, start - 1));
}
/** The periods that differ from the whole history: a company listed two years ago has 1Y and All */
export function pricePeriods(points: PricePoint[]): PricePeriod[] {
  return PRICE_PERIODS.filter(p => p === 'All' || pricePeriod(points, p).length < points.length);
}
