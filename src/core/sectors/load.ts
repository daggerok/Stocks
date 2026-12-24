/// <reference types="node" />
/// <reference lib="esnext" />
/**
 * Inputs of the sectors job for Bun (the updater and local runs): the config, the companies of the local feed and the membership
 * from a holdings source. The source is a function, so the updater can try the published brand feed, then the local sibling
 * clone, and fall back to the membership stored in the previous sectors.json (`mergeMembership`)
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFundCloses } from './closes';
import { buildMembership } from './membership';
import type { AnnualRow, Close, GroupDef, HoldingRow, Membership, SecSeries, SectorCompany, SectorsConfig } from './types';

export const REPO_ROOT = join(__dirname, '..', '..', '..');
export const SECTORS_CONFIG_FILE = join(__dirname, 'config.json');
/** Folder of each provider's feed inside its repo (sibling clone or Pages site) */
export const PROVIDER_FEEDS: Record<GroupDef['provider'], { repo: string; funds: string }> = {
  spdr: { repo: 'SPDR', funds: 'api/spdr/funds' },
  invesco: { repo: 'Invesco', funds: 'api/invesco/funds' },
};

export function loadSectorsConfig(file: string = SECTORS_CONFIG_FILE): SectorsConfig {
  return JSON.parse(readFileSync(file, 'utf8')) as SectorsConfig;
}

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const page = (n: number): string => `${String(n).padStart(3, '0')}.json`;
const num = (value: unknown): number | null => (typeof value === 'number' && isFinite(value) ? value : null);

function series(value: unknown): SecSeries | null {
  const s = value as Partial<SecSeries> | null | undefined;
  return s && Array.isArray(s.end) && Array.isArray(s.netIncome) ? { end: s.end, period: s.period, filed: s.filed, netIncome: s.netIncome, sharesDiluted: s.sharesDiluted } : null;
}

const noIncome = (s: SecSeries | null): SecSeries | null => (s ? { ...s, netIncome: s.end.map(() => null) } : null);

/**
 * One company of the feed (`companies/<T>/meta.json` and its history pages); null when it is not in the feed. The market cap is in
 * dollars, so a layer reported in another currency gives no amounts of its own: the fiscal years come from `fundamentals.usd` (it has
 * no quarters), without it the company has no past earnings. Its quarters stay for the share counts only
 */
export function readCompany(apiRoot: string, ticker: string): SectorCompany | null {
  const dir = join(apiRoot, 'companies', ticker);
  const metaFile = join(dir, 'meta.json');
  if (!existsSync(metaFile)) return null;
  const meta = readJson(metaFile) as { cik?: unknown; asOfDate?: unknown; metrics?: Record<string, unknown>; fundamentals?: { annual?: unknown; sec?: { currency?: unknown; quarters?: unknown; fy?: unknown; priceBasis?: SectorCompany['priceBasis'] }; usd?: { fy?: unknown } | null } };
  const closes: Close[] = [];
  for (let n = 1; existsSync(join(dir, 'history', page(n))); n++) {
    const doc = readJson(join(dir, 'history', page(n))) as { rows?: Array<{ Date?: string; Close?: string }> };
    for (const row of doc.rows ?? []) {
      const c = Number(row.Close);
      if (row.Date && isFinite(c) && c > 0) closes.push({ d: row.Date, c });
    }
  }
  closes.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const metrics = meta.metrics ?? {};
  const sec = meta.fundamentals && meta.fundamentals.sec ? meta.fundamentals.sec : {};
  const annual = meta.fundamentals && Array.isArray(meta.fundamentals.annual) ? (meta.fundamentals.annual as AnnualRow[]) : [];
  const foreign = typeof sec.currency === 'string' && sec.currency !== 'USD';
  const usdFy = foreign ? series(meta.fundamentals?.usd?.fy) : null;
  return {
    ticker,
    cik: num(meta.cik),
    asOf: typeof meta.asOfDate === 'string' ? meta.asOfDate : closes.length ? closes[closes.length - 1].d : '',
    cap: num(metrics.marketCap),
    pe: num(metrics.pe),
    forwardPe: num(metrics.forwardPe),
    quarters: foreign ? noIncome(series(sec.quarters)) : series(sec.quarters),
    fy: foreign ? usdFy ?? noIncome(series(sec.fy)) : series(sec.fy),
    annual: foreign ? [] : annual.map((r) => ({ end: r.end, netIncome: num(r.netIncome), eps: num(r.eps) })),
    closes,
    ...(Array.isArray(sec.priceBasis) ? { priceBasis: sec.priceBasis } : {}),
  };
}

/** Companies of the feed for every ticker of the membership; tickers not in the feed are simply absent */
export function loadCompanies(membership: Membership, apiRoot: string = join(REPO_ROOT, 'api', 'stocks')): Record<string, SectorCompany | undefined> {
  const out: Record<string, SectorCompany | undefined> = {};
  for (const id of Object.keys(membership.groups)) {
    for (const ticker of membership.groups[id]) {
      if (ticker in out) continue;
      out[ticker] = readCompany(apiRoot, ticker) ?? undefined;
    }
  }
  return out;
}

/** Holdings rows of one fund, or null when the source cannot give them */
export type HoldingsSource = (def: GroupDef) => Promise<HoldingRow[] | null> | HoldingRow[] | null;

/** Holdings pages of a fund folder (`holdings/001.json`, `002.json`, ...) */
export function readHoldingsDir(fundDir: string): HoldingRow[] | null {
  const rows: HoldingRow[] = [];
  for (let n = 1; existsSync(join(fundDir, 'holdings', page(n))); n++) {
    const doc = readJson(join(fundDir, 'holdings', page(n))) as { rows?: HoldingRow[] };
    (doc.rows ?? []).forEach((r) => rows.push(r));
  }
  return rows.length ? rows : null;
}

/** The sibling brand clones next to this repo (`../SPDR`, `../Invesco`), or another folder holding them */
export function siblingHoldingsSource(reposDir: string = join(REPO_ROOT, '..')): HoldingsSource {
  return (def) => readHoldingsDir(join(reposDir, PROVIDER_FEEDS[def.provider].repo, PROVIDER_FEEDS[def.provider].funds, def.fund));
}

/** Membership from the first source that gives rows for a fund; a fund no source has is listed in `failed` and has no group */
export async function loadMembership(config: SectorsConfig, sources: HoldingsSource[]): Promise<{ membership: Membership; failed: string[] }> {
  const rowsByFund: Record<string, HoldingRow[] | null> = {};
  const failed: string[] = [];
  for (const def of config.indexes.concat(config.sectors)) {
    let rows: HoldingRow[] | null = null;
    for (const source of sources) {
      try { rows = await source(def); } catch { rows = null; }
      if (rows && rows.length) break;
    }
    rowsByFund[def.fund] = rows;
    if (!rows || !rows.length) failed.push(def.fund);
  }
  return { membership: buildMembership(config, rowsByFund), failed };
}

/** Closes of an index fund (`history/001.json`, ...), ascending; null when the fund folder has no history */
export type ClosesSource = (def: GroupDef) => Promise<Close[] | null> | Close[] | null;

export function readFundCloses(provider: GroupDef['provider'], fundDir: string): Close[] | null {
  const rows: HoldingRow[] = [];
  for (let n = 1; existsSync(join(fundDir, 'history', page(n))); n++) {
    const doc = readJson(join(fundDir, 'history', page(n))) as { rows?: HoldingRow[] };
    (doc.rows ?? []).forEach((r) => rows.push(r));
  }
  const closes = parseFundCloses(provider, rows);
  return closes.length ? closes : null;
}

export function siblingClosesSource(reposDir: string = join(REPO_ROOT, '..')): ClosesSource {
  return (def) => readFundCloses(def.provider, join(reposDir, PROVIDER_FEEDS[def.provider].repo, PROVIDER_FEEDS[def.provider].funds, def.fund));
}
