/// <reference lib="esnext" />
/**
 * A group (sector or index) on a date: cap-weighted aggregate trailing GAAP P/E = sum(cap) / sum(TTM net income), losses included.
 * The earnings yield (the inverse) stays continuous through negative earnings and is what the signals use; the P/E is null ("n/m")
 * when the summed earnings are zero or negative. Coverage = the share of the group's cap whose earnings are counted
 */
import { capAt, ttmAt } from './company';
import type { Aggregate, Basis, Contributor, EarningsSource, SectorCompany, SectorPoint, SectorsConfig } from './types';

const round = (value: number, digits: number): number => { const k = Math.pow(10, digits); return Math.round(value * k) / k; };

export type AggregateOptions = {
  basis?: Basis;
  /** `then` when the member list is the one of that day */
  membership?: SectorPoint['membership'];
  /** today only: a company without four SEC quarters takes its earnings from the Yahoo trailing P/E (cap / pe) before the fiscal year */
  yahooNow?: boolean;
  /** today only: also aggregate the forward P/E of the members that have one */
  forward?: boolean;
};

export function aggregateAt(members: SectorCompany[], date: string, config: SectorsConfig, options: AggregateOptions = {}): Aggregate {
  const basis: Basis = options.basis ?? 'quarter';
  const sources: Record<EarningsSource, number> = { quarter: 0, annual: 0, yahoo: 0 };
  const rows: Contributor[] = [];
  let cap = 0, capAll = 0, netIncome = 0, n = 0, withCap = 0, sharesUnadjusted = 0, forwardCap = 0, forwardEarnings = 0;
  for (const company of members) {
    const k = capAt(company, date, config);
    if (!k) continue;
    capAll += k.cap;
    withCap++;
    const ttm = ttmAt(company, date, config, basis);
    let earnings: number | null = ttm ? ttm.netIncome : null;
    let source: EarningsSource | null = ttm ? ttm.basis : null;
    if (options.yahooNow && source !== 'quarter' && company.pe != null && company.pe > 0) { earnings = k.cap / company.pe; source = 'yahoo'; }
    if (options.forward && company.forwardPe != null && company.forwardPe > 0) { forwardCap += k.cap; forwardEarnings += k.cap / company.forwardPe; }
    rows.push({ ticker: company.ticker, cap: Math.round(k.cap), weight: 0, netIncome: earnings == null ? null : Math.round(earnings), pe: earnings != null && earnings > 0 ? round(k.cap / earnings, 2) : null, source });
    if (earnings == null || source == null) continue;
    cap += k.cap;
    netIncome += earnings;
    n++;
    sources[source]++;
    if (!k.sharesAdjusted) sharesUnadjusted++;
  }
  rows.sort((a, b) => b.cap - a.cap || (a.ticker < b.ticker ? -1 : 1));
  const top = rows.slice(0, config.topMembers).map((r) => ({ ...r, weight: capAll > 0 ? round(r.cap / capAll, 4) : 0 }));
  const point: SectorPoint = {
    date,
    pe: netIncome > 0 && cap > 0 ? round(cap / netIncome, 2) : null,
    earningsYield: cap > 0 ? round(netIncome / cap, 6) : null,
    forwardPe: options.forward && forwardEarnings > 0 ? round(forwardCap / forwardEarnings, 2) : null,
    coverage: capAll > 0 ? round(cap / capAll, 4) : 0,
    basis,
    membership: options.membership ?? 'today',
    method: config.method,
    n,
    members: withCap,
    cap: Math.round(cap),
    netIncome: Math.round(netIncome),
  };
  return { point, capAll: Math.round(capAll), sources, sharesUnadjusted, top, forwardCoverage: capAll > 0 ? round(forwardCap / capAll, 4) : 0 };
}

/** Tickers whose SEC trailing P/E and Yahoo trailing P/E differ by more than `yahooDisagreePct` today */
export function yahooDisagreements(members: SectorCompany[], date: string, config: SectorsConfig): string[] {
  const out: string[] = [];
  for (const company of members) {
    const k = capAt(company, date, config);
    const ttm = ttmAt(company, date, config, 'quarter');
    if (!k || !ttm || ttm.basis !== 'quarter' || !(ttm.netIncome > 0) || company.pe == null || !(company.pe > 0)) continue;
    if (Math.abs(k.cap / ttm.netIncome / company.pe - 1) * 100 > config.yahooDisagreePct) out.push(company.ticker);
  }
  return out.sort();
}
