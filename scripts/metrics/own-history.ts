/// <reference lib="esnext" />
/**
 * Valuation against the company's own 10 years (plan compounder-tools-da4f86e6): today's P/E, P/FCF, EV/EBIT and EV/Sales on the
 * SEC 12-month sums, and for P/E and P/FCF where today sits in the company's own monthly series. Pure functions, no IO.
 *
 * - the monthly series is the one of history.ts (month-end closes, diluted weighted shares and the 12-month sum of 4 consecutive
 *   SEC quarters known at each month end, a quarter counts from 60 days after its end), over 10 years instead of 5
 * - P/E = close x shares / 12-month net income, P/FCF = close x shares / 12-month (CFO - capex)
 * - EV/EBIT = (close x shares + net debt) / 12-month operating income, EV/Sales the same over 12-month revenue;
 *   net debt = debt + minority interest + preferred stock - cash - short-term investments of the latest known quarter
 * - a 12-month sum whose newest quarter ended more than MAX_QUARTER_AGE_DAYS before the close gives no value
 * - a month whose denominator is zero or less has no value; a filer whose amounts are not in USD gets nothing
 * - the statistics need at least 96 monthly values (OWN_HISTORY_WINDOW); today's multiples need none
 */
import { column, withShareScale, type SecFundamentals } from '../sec/companyfacts';
import { closeBasis } from '../sec/splits';
import { monthEnds, ttmAt, ttmSeries, ttmToday, REPORT_LAG_DAYS, type Point } from './history';
import { EXPENSIVE_BOUNDS, OWN_HISTORY_WINDOW, ownHistoryStats, type MonthValue } from '../../src/core/scoring/own-history';

type Num = number | null;
type Day = { date: string; close: number };
type Kind = 'pe' | 'pFcf' | 'evEbit' | 'evSales';

export const OWN_HISTORY_METRIC_KEYS = ['peOwn', 'pFcfOwn', 'evEbit', 'evSales', 'pePct10y', 'peVsMedian10y', 'peExpensiveShare10y', 'peTrend10y', 'pFcfPct10y', 'pFcfVsMedian10y', 'pFcfExpensiveShare10y', 'pFcfTrend10y'] as const;
export type OwnHistoryMetrics = Record<(typeof OWN_HISTORY_METRIC_KEYS)[number], Num>;

const DAY = 86_400_000;
const shift = (iso: string, days: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const r2 = (v: number): number => Math.round(v * 100) / 100;
const at = (series: Point[], date: string | null): Num => {
  for (const p of series) if (date === null || p.known <= date) return p.value;
  return null;
};

/** The multiple of a close at a date (null = `today`, the date of the last close: the latest shares, sums and net debt) */
function valuer(raw: SecFundamentals, today: string): (kind: Kind, close: number, date: string | null) => Num {
  // a feed published before the parser restated counts typed in millions or thousands (McDonald's) is read the same way
  const sec = withShareScale(raw);
  const q = sec.quarters;
  const col = (k: string): Num[] => column(q, k);
  const shares: Point[] = [];
  const addShares = (ends: Array<string | number | null>, values: Num[]) => ends.forEach((e, i) => {
    const v = values[i];
    if (typeof e === 'string' && v !== null && v !== undefined && v > 0) shares.push({ known: shift(e, REPORT_LAG_DAYS), value: v });
  });
  addShares(q?.end ?? [], col('sharesDiluted'));
  addShares(sec.fy?.end ?? [], column(sec.fy, 'sharesDiluted'));
  shares.sort((a, b) => b.known.localeCompare(a.known));
  const pick = (list: Num[], i: number): Num => { const v = list[i]; return v === null || v === undefined ? null : v; };
  const niC = col('netIncome'), cfoC = col('cfo'), capC = col('capex'), oiC = col('operatingIncome'), revC = col('revenue');
  const ni = ttmSeries(sec, (i) => pick(niC, i));
  const fcf = ttmSeries(sec, (i) => { const a = pick(cfoC, i), b = pick(capC, i); return a !== null && b !== null ? a - b : null; });
  const ebit = ttmSeries(sec, (i) => pick(oiC, i));
  const rev = ttmSeries(sec, (i) => pick(revC, i));
  const debt = col('debt'), cash = col('cash'), sti = col('shortTermInvestments'), mi = col('minorityInterest'), pref = col('preferredStock');
  const netDebt: Point[] = [];
  ((q?.end ?? []) as Array<string | number | null>).forEach((e, i) => {
    const d = pick(debt, i), c = pick(cash, i);
    if (typeof e === 'string' && d !== null && c !== null) netDebt.push({ known: shift(e, REPORT_LAG_DAYS), value: d + (pick(mi, i) ?? 0) + (pick(pref, i) ?? 0) - c - (pick(sti, i) ?? 0) });
  });
  const sum = (series: Point[], date: string | null): Num => (date === null ? ttmToday(series, today) : ttmAt(series, date));
  return (kind, close, date) => {
    const s = at(shares, date);
    if (s === null) return null;
    const cap = close * (date === null ? 1 : closeBasis(sec.priceBasis, date)) * s;
    if (kind === 'pe') { const t = sum(ni, date); return t !== null && t > 0 ? cap / t : null; }
    if (kind === 'pFcf') { const t = sum(fcf, date); return t !== null && t > 0 ? cap / t : null; }
    const nd = at(netDebt, date);
    if (nd === null || !(cap + nd > 0)) return null;
    const t = sum(kind === 'evEbit' ? ebit : rev, date);
    return t !== null && t > 0 ? (cap + nd) / t : null;
  };
}

export type OwnHistoryMonth = { date: string; close: number; pe: Num; pFcf: Num; evEbit: Num; evSales: Num };

/** The month ends of the 10 year window behind ownHistoryMetrics, oldest first, each with its four multiples (not rounded); [] where ownHistoryMetrics gives every key null and where the price history is shorter than the window */
export function ownHistorySeries(days: Day[], price: Num, sec: SecFundamentals | null): OwnHistoryMonth[] {
  if (!sec || sec.currency !== 'USD' || price === null || !(price > 0)) return [];
  const last = days[days.length - 1];
  if (!last) return [];
  const from = shift(last.date, -Math.round(OWN_HISTORY_WINDOW.years * 365.25));
  if (days[0].date > shift(from, 31)) return [];
  const value = valuer(sec, last.date);
  return monthEnds(days, from).map((d) => ({
    date: d.date,
    close: d.close,
    pe: value('pe', d.close, d.date),
    pFcf: value('pFcf', d.close, d.date),
    evEbit: value('evEbit', d.close, d.date),
    evSales: value('evSales', d.close, d.date),
  }));
}

/**
 * Every key null without an SEC layer in USD, without a positive price or without a daily close. `days` are the daily closes oldest first (the chart
 * of the run), `price` the last price. The caller passes null for a foreign layer, as for historyMetrics
 */
export function ownHistoryMetrics(days: Day[], price: Num, sec: SecFundamentals | null): OwnHistoryMetrics {
  const out = {} as OwnHistoryMetrics;
  const set = (key: string, v: Num) => { (out as Record<string, Num>)[key] = v; };
  OWN_HISTORY_METRIC_KEYS.forEach((k) => set(k, null));
  if (!sec || sec.currency !== 'USD' || price === null || !(price > 0)) return out;
  const last = days[days.length - 1];
  if (!last) return out;
  const value = valuer(sec, last.date);
  const round = (v: Num): Num => (v === null ? null : r2(v));
  set('peOwn', round(value('pe', price, null)));
  set('pFcfOwn', round(value('pFcf', price, null)));
  set('evEbit', round(value('evEbit', price, null)));
  set('evSales', round(value('evSales', price, null)));
  const series = ownHistorySeries(days, price, sec);
  (['pe', 'pFcf'] as const).forEach((k) => {
    const vals: MonthValue[] = [];
    series.forEach((m) => { const v = m[k]; if (v !== null) vals.push({ date: m.date, value: v }); });
    const s = vals.length ? ownHistoryStats(vals, value(k, price, null), EXPENSIVE_BOUNDS[k], OWN_HISTORY_WINDOW.minMonths) : null;
    set(`${k}Pct10y`, s ? s.pct : null);
    set(`${k}VsMedian10y`, s ? s.vsMedian : null);
    set(`${k}ExpensiveShare10y`, s ? s.expensiveShare : null);
    set(`${k}Trend10y`, s ? s.trend : null);
  });
  return out;
}
