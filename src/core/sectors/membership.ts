/// <reference lib="esnext" />
/** Membership of the indexes and sectors from the holdings rows of the fund feeds (SPDR SPY and XL*, Invesco QQQ). Only the member lists are read */
import type { HoldingRow, Membership, Provider, SectorCompany, SectorsConfig } from './types';

/** Fund spelling -> Stocks feed spelling: `BRK.B` and `BRK/B` -> `BRK-B` */
export const normalizeTicker = (ticker: string): string => ticker.trim().toUpperCase().replace(/[./]/g, '-');

/** A US common stock ticker with an optional class; futures (`IXTZ6`), contra rights (`2602335D`) and the `-` of cash rows are not */
const TICKER_RE = /^[A-Z]{1,5}([.\/-][A-Z]{1,2})?$/;
/** Invesco names the asset class of every row; SPDR rows have none */
const INVESCO_STOCK_RE = /^(common stock|american depository receipt)/i;

export function parseHoldings(provider: Provider, rows: HoldingRow[]): string[] {
  const out: string[] = [];
  const seen: Record<string, true> = {};
  for (const row of rows) {
    const raw = String(row.Ticker ?? '').trim().toUpperCase();
    if (!TICKER_RE.test(raw)) continue;
    if (provider === 'invesco' && !INVESCO_STOCK_RE.test(String(row['Asset Category'] ?? ''))) continue;
    const ticker = normalizeTicker(raw);
    if (seen[ticker]) continue;
    seen[ticker] = true;
    out.push(ticker);
  }
  return out;
}

/** Groups of the config from the rows of each fund; a fund without rows gives no group (the caller falls back to the stored membership) */
export function buildMembership(config: SectorsConfig, rowsByFund: Record<string, HoldingRow[] | null | undefined>, asOf: string | null = null): Membership {
  const groups: Record<string, string[]> = {};
  for (const def of config.indexes.concat(config.sectors)) {
    const rows = rowsByFund[def.fund];
    if (!rows) continue;
    const tickers = parseHoldings(def.provider, rows);
    if (tickers.length) groups[def.id] = tickers;
  }
  return { asOf, groups };
}

/** Groups missing in `fresh` are taken from `stored` (the membership of the previous sectors.json) */
export function mergeMembership(config: SectorsConfig, fresh: Membership, stored: Membership | null): { membership: Membership; fallback: string[] } {
  const groups: Record<string, string[]> = {};
  const fallback: string[] = [];
  for (const def of config.indexes.concat(config.sectors)) {
    if (fresh.groups[def.id]) groups[def.id] = fresh.groups[def.id];
    else if (stored && stored.groups[def.id]) { groups[def.id] = stored.groups[def.id]; fallback.push(def.id); }
  }
  return { membership: { asOf: fallback.length && stored ? stored.asOf : fresh.asOf, groups }, fallback };
}

/** Companies of a ticker list, one per CIK (GOOGL and GOOG are one company, the first listed stays); tickers not in the feed are returned as `missing` */
export function resolveMembers(tickers: string[], companies: Record<string, SectorCompany | undefined>): { members: SectorCompany[]; missing: string[] } {
  const members: SectorCompany[] = [];
  const missing: string[] = [];
  const seen: Record<string, true> = {};
  for (const ticker of tickers) {
    const company = companies[ticker];
    if (!company) { missing.push(ticker); continue; }
    const key = company.cik == null ? `t:${ticker}` : `c:${company.cik}`;
    if (seen[key]) continue;
    seen[key] = true;
    members.push(company);
  }
  return { members, missing };
}

/** Members of the S&P 500 list that no sector fund holds */
export function unclassified(config: SectorsConfig, membership: Membership): string[] {
  const inSector: Record<string, true> = {};
  for (const def of config.sectors) (membership.groups[def.id] ?? []).forEach((t) => { inSector[t] = true; });
  return (membership.groups.sp500 ?? []).filter((t) => !inSector[t]);
}
