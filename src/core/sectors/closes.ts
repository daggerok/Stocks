/// <reference lib="esnext" />
/**
 * Price history of the index funds for the drawdown and the -10% ladder of the index strip (owner 2026-12-07: "yes, take SPY and
 * QQQ from SPDR and Invesco"). SPDR rows are `{ Date: '04-Dec-2026', NAV }` newest first, Invesco rows are
 * `{ Date: 'Mar 10 1999', Close }` oldest first. The SPDR NAV is used as the price series of SPY (the feed has no market close)
 */
import type { Close, HoldingRow, Provider } from './types';

/** Column of a history row that holds the price, by provider */
export const PRICE_COLUMN: Record<Provider, string> = { spdr: 'NAV', invesco: 'Close' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD` of `04-Dec-2026`, `Mar 10 1999`, `Dec 4, 2026` or an ISO date; null for anything else (or a day that does not exist) */
export function parseFundDate(text: string | undefined): string | null {
  const s = (text ?? '').trim();
  let y = 0; let m = 0; let d = 0;
  let hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (hit) { y = Number(hit[1]); m = Number(hit[2]); d = Number(hit[3]); }
  else if ((hit = /^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ,]+(\d{4})$/.exec(s))) { d = Number(hit[1]); m = MONTHS.indexOf(hit[2].toLowerCase()) + 1; y = Number(hit[3]); }
  else if ((hit = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/.exec(s))) { m = MONTHS.indexOf(hit[1].toLowerCase()) + 1; d = Number(hit[2]); y = Number(hit[3]); }
  else return null;
  if (!m || d < 1 || d > 31) return null;
  const date = `${y}-${pad(m)}-${pad(d)}`;
  return new Date(Date.parse(date)).toISOString().slice(0, 10) === date ? date : null;
}

/** Closes of history rows of any order, ascending by date; rows without a date or a positive price are skipped, a repeated date keeps the last row */
export function parseFundCloses(provider: Provider, rows: HoldingRow[]): Close[] {
  const column = PRICE_COLUMN[provider];
  const byDate: Record<string, number> = {};
  for (const row of rows) {
    const d = parseFundDate(row.Date);
    const c = Number(row[column]);
    if (d && isFinite(c) && c > 0) byDate[d] = c;
  }
  return Object.keys(byDate).sort().map((d) => ({ d, c: byDate[d] }));
}
