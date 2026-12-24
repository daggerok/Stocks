/// <reference lib="esnext" />
/**
 * Point-in-time numbers of one company: what was public on a date and nothing later.
 * - a quarter counts from min(filed, end + lagQuarterDays), a Q4 or FY row from min(filed, end + lagAnnualDays)
 * - TTM = 4 consecutive quarters, the newest at most ttmMaxAgeDays old; otherwise the latest fiscal year at most annualMaxAgeDays old
 *   (SEC fiscal years first, then the Yahoo annual rows)
 * - past cap = cap now x close(date) / close(now) x dilutedShares(date) / dilutedShares(now); a close before a spin-off is taken back
 *   to the price of that day (priceBasis of the SEC layer); closes are split adjusted and reported
 *   shares are not, so a ratio outside sharesRatioClamp is a split or a merger and is left out
 */
import { addDays, daysBetween } from './dates';
import type { Basis, Close, SecSeries, SectorCompany, SectorsConfig, Ttm } from './types';

type Lags = Pick<SectorsConfig, 'lagQuarterDays' | 'lagAnnualDays'>;

/** The day row `i` of a SEC series became public */
export function availableOn(series: SecSeries, i: number, config: Lags, annual = false): string {
  const period = series.period ? series.period[i] : null;
  const lagged = addDays(series.end[i], annual || period === 'Q4' || period === 'FY' ? config.lagAnnualDays : config.lagQuarterDays);
  const filed = series.filed ? series.filed[i] : null;
  return filed && filed < lagged ? filed : lagged;
}

function quarterTtm(company: SectorCompany, date: string, config: SectorsConfig): Ttm | null {
  const q = company.quarters;
  if (!q) return null;
  const picked: number[] = [];
  for (let i = 0; i < q.end.length && picked.length < 4; i++) {
    if (availableOn(q, i, config) > date) continue;
    if (q.netIncome[i] == null) return null;
    if (picked.length) {
      const gap = daysBetween(q.end[i], q.end[picked[picked.length - 1]]);
      if (gap < config.quarterGapDays[0] || gap > config.quarterGapDays[1]) return null;
    }
    picked.push(i);
  }
  if (picked.length < 4 || daysBetween(q.end[picked[0]], date) >= config.ttmMaxAgeDays) return null;
  return { netIncome: picked.reduce((sum, i) => sum + (q.netIncome[i] as number), 0), basis: 'quarter', end: q.end[picked[0]] };
}

function annualTtm(company: SectorCompany, date: string, config: SectorsConfig): Ttm | null {
  const fy = company.fy;
  if (fy) {
    for (let i = 0; i < fy.end.length; i++) {
      if (availableOn(fy, i, config, true) > date) continue;
      const value = fy.netIncome[i];
      if (value == null || daysBetween(fy.end[i], date) > config.annualMaxAgeDays) break;
      return { netIncome: value, basis: 'annual', end: fy.end[i] };
    }
  }
  for (const row of company.annual) {
    if (!row.end || addDays(row.end, config.lagAnnualDays) > date) continue;
    if (row.netIncome == null || daysBetween(row.end, date) > config.annualMaxAgeDays) break;
    return { netIncome: row.netIncome, basis: 'annual', end: row.end };
  }
  return null;
}

/** Trailing net income known on `date`. Basis `quarter` falls back to the fiscal year, basis `annual` uses fiscal years only */
export function ttmAt(company: SectorCompany, date: string, config: SectorsConfig, basis: Basis = 'quarter'): Ttm | null {
  return (basis === 'quarter' ? quarterTtm(company, date, config) : null) ?? annualTtm(company, date, config);
}

/** Diluted shares known on `date`: the newest quarter, then fiscal year, then Yahoo net income / EPS */
export function sharesAt(company: SectorCompany, date: string, config: Lags): number | null {
  const q = company.quarters;
  if (q && q.sharesDiluted) for (let i = 0; i < q.end.length; i++) { const v = q.sharesDiluted[i]; if (v != null && v > 0 && availableOn(q, i, config) <= date) return v; }
  const fy = company.fy;
  if (fy && fy.sharesDiluted) for (let i = 0; i < fy.end.length; i++) { const v = fy.sharesDiluted[i]; if (v != null && v > 0 && availableOn(fy, i, config, true) <= date) return v; }
  for (const row of company.annual) {
    if (row.end && row.netIncome != null && row.eps != null && row.netIncome > 0 && row.eps > 0 && addDays(row.end, config.lagAnnualDays) <= date) return row.netIncome / row.eps;
  }
  return null;
}

/** The last close on or before `date` */
export function closeOn(closes: Close[], date: string): number | null {
  let lo = 0;
  let hi = closes.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (closes[mid].d <= date) { found = closes[mid].c; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** Market cap on `date`; null before the first close or without a cap today */
export function capAt(company: SectorCompany, date: string, config: SectorsConfig): { cap: number; sharesAdjusted: boolean } | null {
  const cap = company.cap;
  if (cap == null || !(cap > 0)) return null;
  const closes = company.closes;
  const last = closes.length ? closes[closes.length - 1] : null;
  const nowDate = last && last.d > company.asOf ? last.d : company.asOf;
  if (date >= nowDate) return { cap, sharesAdjusted: true };
  const then = closeOn(closes, date);
  if (!last || then == null || !(then > 0) || !(last.c > 0)) return null;
  const sharesNow = sharesAt(company, nowDate, config);
  const sharesThen = sharesAt(company, date, config);
  const ratio = sharesNow && sharesThen ? sharesThen / sharesNow : null;
  const basis = (company.priceBasis ?? []).reduce((p, s) => (s.date > date && s.date <= nowDate ? p * s.ratio : p), 1);
  const adjusted = ratio != null && ratio > config.sharesRatioClamp[0] && ratio < config.sharesRatioClamp[1];
  return { cap: (cap * then * basis) / last.c * (adjusted ? (ratio as number) : 1), sharesAdjusted: adjusted };
}
