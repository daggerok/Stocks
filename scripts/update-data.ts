#!/usr/bin/env bun
// Bun provides Node-compatible fs/promises; node types are intentionally not required at runtime.
/// <reference types="bun" />
import { appendFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epsCagr3y, ESTIMATE_METRIC_KEYS, estimateMetrics, parseEstimates, type Estimates } from './metrics/estimates';
import { capMultiples, FUNDAMENTAL_METRIC_KEYS, fundamentalMetrics, isFinancial, ownEbitdaMetrics, ownPFcf, OUTDATED_TTM_KEYS, STALE_TTM_MULTIPLE_KEYS, TTM_AMOUNT_KEYS, ttmAmounts, withoutTtm, withoutZeroMultiples, withRevenueSanity, withSectorExceptions } from './metrics/fundamentals';
import { foreignForwardPe, parseYahooTtm, YAHOO_TTM_TYPES, type YahooTtm } from './metrics/foreign';
import { HISTORY_METRIC_KEYS, historyMetrics } from './metrics/history';
import { OWN_HISTORY_METRIC_KEYS, ownHistoryMetrics } from './metrics/own-history';
import { COMPOUNDER_METRIC_KEYS, compounderMetrics, franchiseChecks10y } from './metrics/compounder';
import { impliedGrowthMetrics, IMPLIED_GROWTH_KEYS, leaseAndTaxMetrics, LEASE_TAX_KEYS, ownValuationMetrics, OWN_VALUATION_KEYS, sectorValuationMetrics, SECTOR_VALUATION_KEYS } from './metrics/valuation';
import { ANNUAL_DPS_YEARS, DIVIDEND_CUT_KEYS, DIVIDEND_FREQUENCY_KEYS, DIVIDEND_HISTORY_KEYS, DIVIDEND_REGULARITY_KEYS, dividendHistory, dividendIrregular, forwardDividend, ONE_OFF_DIVIDEND_KEYS, splitOneOffs, type AnnualDps } from './metrics/dividends';
import { pctFrom52wHigh, swingMetrics } from './metrics/swing';
import { ORDINARY_SHARES, shareKind, tickersByCompany } from './metrics/share-kind';
import { changedGroups, type PublishedStock } from './metrics/changed';
import { lostDivisor, publishedDays, spliceHistory, SPLICE_MIN_COMMON } from './metrics/splice';
import { oneUnit, publishedInUnit, unitStart } from './metrics/unit';
import { minusDays, minusMonths, priceRanges, rangesDocument, rangesText, type PriceRanges } from './metrics/ranges';
import { priceCandles, candlesDocument, candlesText, type PriceCandles } from './metrics/candles';
import { runLogos, logosLine, pickLogos, type LogosIo, type LogosReport } from './logos/logos';
import { ANNUAL_FORMS as SEC_ANNUAL_FORMS, column, displaces, latestFiled, newestAnnualHas, parseCompanyFacts, SEC_FORMS, tagSources, type SecFundamentals, type Split } from './sec/companyfacts';
import { factAccessions, instanceFacts, looksBehind, mergeFacts, missingFilings, MISSING_FILINGS, needsRead, periodicFilings, unpackFacts, type StoredFiling } from './sec/filings';
import { addReport, endsWithoutCapex, lastKnownCapex, nextReport, olderPages, OWN_CAPEX, provenOwnTags, withOwnTags, type OwnCapex } from './sec/own-capex';
import { continuesFrom, lineageOf, predecessorCandidates, type Lineage } from './sec/predecessor';
import { HOME_LISTING, withHomeDividends } from './home-dividends';
import { fxPairs, fxPoints, rateAt, usdLayer, usdView, type FxSeries, type UsdLayer } from './sec/fx';
import { instanceFile, needsClassShares, parseInstanceShares, publishedShares, ttmAccession, withClassShares } from './sec/shares';
import { withWholeRevenue } from './sec/bank-revenue';
import { withoutMisdatedQuarters } from './sec/misdated';
import { revenueTagsOf, SEC_FIELDS, TAGS } from './sec/tags';
import { computeSignals, parseSignals, signalNames, signalsIssue, SIGNALS_FILE, type SignalsResult } from '../src/core/signals';
import { loadSignalSources } from '../src/core/signals/load';
import { BUY_PRESET_IDS } from '../src/core/scoring/buy-criteria';
import { outdatedTtm, staleTtm, yearsApart } from '../src/core/fiscal';
import { buildCriteriaSnapshot, CRITERIA_FILE, criteriaText, type CriteriaSnapshot } from '../src/core/scoring/buy-snapshot';
import { buildScoresSnapshot, SCORES_FILE, scoresText, type ScoresSnapshot } from '../src/core/scoring/snapshot';
import { loadScoringConfig } from '../src/core/scoring/load-config';
import { buildSectorsDoc, mergeMembership, nyDateTime, parseFundCloses, type Close, type GroupDef, type HoldingRow, type SectorsDoc } from '../src/core/sectors';
import { loadCompanies, loadMembership, loadSectorsConfig, PROVIDER_FEEDS, siblingClosesSource, siblingHoldingsSource, type ClosesSource, type HoldingsSource } from '../src/core/sectors/load';
import { expandIndex, slimIndex } from '../src/core/screener/feed-index';
import { BASE_PRESET_DIR, loadPresets } from '../src/core/screener/load-presets';
import { mergePeers, parsePeersText } from '../src/core/screener/peers';
import { feedMineSet, storeRows } from '../src/core/screener/rows';
import type { Preset } from '../src/core/screener/types';
import { validatePreset } from '../src/core/screener/validate';

/** Run as the main script (not for --help), every console line starts with the repo column, the name padded to
 *  OUTPUT_REPO_WIDTH and one space, no brackets (owner 2026-12-15), so a run alone prints the same columns as the workspace
 *  runs, where only the aggregator columns come in front (owner 2026-12-14). The width is the longest repo name of the hub
 *  updaters (Northern-Trust), the same OUTPUT_REPO_WIDTH as the etf-std output block of the brands */
const OUTPUT_REPO_WIDTH = 14;
/** Every line has the same columns after the repo column (owner 2026-12-14), printed without brackets (owner 2026-12-15): the
 *  progress `n/N` (n right-aligned to 4, N left-aligned to 4, so the slash keeps its column; blank when the line has none) and one
 *  spaces, TICKER (7), status (10), then the text. The updater itself keeps its 13-wide tags (`[   25/51   ]`, `[ done      ]`);
 *  only here the brackets go: a word tag is a status and moves into the status column, a line without a tag gets blank columns.
 *  Same rules as outputColumns of the brands (etf-std output-block.ts) and repo_column of the hub scripts */
export function outputColumns(line: string): string {
  const tag = /^\[[^\]]*\]/.exec(line);
  if (tag && tag[0].length === 13) {
    const inner = tag[0].slice(1, -1).trim(), rest = line.slice(13).replace(/^ /, '');
    const count = /^(\d+)\/(\d+)$/.exec(inner);
    if (count) return `${count[1].padStart(4)}/${count[2].padEnd(4)} ${rest}`;
    return `${' '.repeat(10)}${inner ? `${' '.repeat(7)}${inner.padEnd(10)}` : ''}${rest}`;
  }
  return `${' '.repeat(27)}${line}`;
}
function outputPrefixConsole(repo: string): void {
  const column = `${repo.padEnd(OUTPUT_REPO_WIDTH)} `;
  const format: (...args: any[]) => string = require('node:util').format;
  (['log', 'info', 'warn', 'error'] as const).forEach((level) => {
    const write = console[level].bind(console);
    console[level] = (...args: any[]) => write(format(...args).split('\n').map((line) => (line ? column + outputColumns(line) : column.trimEnd())).join('\n'));
  });
}
if (require.main === module && !process.argv.slice(2).some((arg) => ['-h', '--help', 'help'].includes(arg))) outputPrefixConsole('Stocks');
// <cli-flags> shared block of .claude/tools/etfs/etf-std/cli-flags.block.ts, applied by apply-block.ts: never edit it in one repo
/** Flags of every updater (owner 2026-12-15): each flag is a short way to its env var and beats it */
export const CLI_FLAGS_HELP = [
  'Flags (each one sets its env var, a flag beats the env var):',
  '  -h, --help            this help',
  '  -l N, --limit N       for tests: at most N funds or stocks per run (MAX_FETCHES=N)',
  '  -p N, --parallel N    N funds or stocks at the same time (CONCURRENCY=N)',
].join('\n');
/** Pure: -l N, --limit N, --limit=N, -lN -> MAX_FETCHES; -p N, --parallel N, --parallel=N, -pN -> CONCURRENCY; -h, --help,
 *  help -> help. Every other argument is left to the updater. A missing or non-positive value is an error */
export function cliFlags(argv: readonly string[]): { env: Record<string, string>; help: boolean; error: string | null } {
  const env: Record<string, string> = {};
  const names: Record<string, [string, string]> = { l: ['-l', 'MAX_FETCHES'], limit: ['-l', 'MAX_FETCHES'], p: ['-p', 'CONCURRENCY'], parallel: ['-p', 'CONCURRENCY'] };
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help' || arg === 'help') { help = true; continue; }
    const m = /^(?:-(l|p)(.*)|--(limit|parallel)(?:=(.*))?)$/.exec(arg);
    if (!m) continue;
    const name = names[m[1] ?? m[3] ?? ''];
    const inline = m[1] ? m[2] : m[4];
    const value = inline !== undefined && inline !== '' ? inline : m[3] !== undefined && m[4] !== undefined ? '' : argv[++i] ?? '';
    if (!/^[1-9][0-9]*$/.test(value)) return { env, help, error: `${name[0]} needs a positive number, got '${value}'` };
    env[name[1]] = value;
  }
  return { env, help, error: null };
}
if (typeof require !== 'undefined' && require.main === module) {
  const cliFlagsRun = cliFlags(process.argv.slice(2));
  if (cliFlagsRun.error) { console.error(`update-data: ${cliFlagsRun.error}`); process.exit(2); }
  Object.assign(process.env, cliFlagsRun.env);
  if (cliFlagsRun.help) console.log(CLI_FLAGS_HELP);
}
// </cli-flags>

// Stocks listed on Nasdaq, NYSE and Cboe: static ./api/stocks feed.
//   universe      SEC company_tickers_exchange.json (ticker, CIK, exchange)
//   fundamentals  SEC EDGAR XBRL companyfacts (annual 10-K series up to ~15 years; scripts/sec: 10-K and 10-Q quarters and TTM,
//                 20-F and 40-F of foreign issuers in us-gaap or ifrs-full, converted to USD at Yahoo FX rates by scripts/sec/fx.ts)
//   market data   Yahoo Finance chart API (history, dividends, returns)
//   snapshot      Yahoo Finance quoteSummary (market cap, TTM and forward valuation; needs cookie + crumb)

type JsonRecord = Record<string, any>;
type Range = { min?: number; max?: number };

const SEC_SITE = 'https://www.sec.gov';
const SEC_TICKERS_URL = `${SEC_SITE}/files/company_tickers_exchange.json`;
const SEC_FACTS_URL = 'https://data.sec.gov/api/xbrl/companyfacts';
const SEC_SUBMISSIONS_URL = 'https://data.sec.gov/submissions';
const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const YAHOO_SUMMARY_URL = 'https://query1.finance.yahoo.com/v10/finance/quoteSummary';
const YAHOO_COOKIE_URL = 'https://fc.yahoo.com';
const YAHOO_CRUMB_URL = 'https://query1.finance.yahoo.com/v1/test/getcrumb';
/** SEC fair access: automated tools declare a contact. Never in a repo file: env SEC_UA > ~/.config/daggerok/sec-ua > blank (README, Update controls) */
export const SEC_UA_MISSING = 'SEC_UA is blank: set SEC_UA (see README): one line in ~/.config/daggerok/sec-ua or export SEC_UA=\'<your name> <your email>\' locally, the repository secret SEC_UA in CI';
/** ~/.config/daggerok/sec-ua: the owner's SEC contact, one line, outside every repo (investments/scripts/update-data.sh asks for it once) */
export function secContactFile(): string | null { const home = process.env.HOME ?? ''; return home ? join(home, '.config', 'daggerok', 'sec-ua') : null; } // only $HOME: a bare test child reads no file
/**
 * The default of SEC_UA when the environment has none: the file trimmed, '' when it is missing (the same rule as etf-std
 * sec-contact.block.ts of the ETF brands). Never read under bun test (NODE_ENV=test): tests pass a path. A second line or a NUL
 * is an error, like the CR/LF/NUL check of every control
 */
export function secContactFromFile(path: string | null = process.env.NODE_ENV === 'test' ? null : secContactFile()): string {
  if (!path) return '';
  let text = '';
  try { text = readFileSync(path, 'utf8'); } catch { return ''; }
  const value = text.trim();
  if (/[\r\n\0]/.test(value)) throw new Error(`${path}: one line expected (the SEC contact: your name and email)`);
  return value;
}
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 45_000;
const SOFT_DEADLINE_MS = 25 * 60_000;
const DAY_MS = 86_400_000;
const YEAR_MS = 365.25 * DAY_MS;

// __dirname instead of import.meta: the owner's IDE checks this file with the TypeScript defaults (ES5, commonjs)
const SCRIPTS_DIR = new URL(`${pathToFileURL(__dirname).href}/`);
const CONFIG_FILE_URL = new URL('./update-data.config.json', SCRIPTS_DIR);
let API_ROOT = new URL('../api/stocks/', SCRIPTS_DIR);
export function useApiRoot(root: URL): URL { const previous = API_ROOT; API_ROOT = root; return previous; }

/** Tickers the owner published from TradingView (`update-data.sh --tradingview --publish` of investments): `{version: 1, tickers: {AAPL: <ISO time>}}` */
export const HOLD_FILE = 'tradingview.json';
export const HOLD_MS = 60 * 60_000;
const indexFile = () => new URL('index.json', API_ROOT);
const stateFile = () => new URL('update-state.json', API_ROOT);
const signalsFile = () => new URL(SIGNALS_FILE, API_ROOT);
const companyDir = (ticker: string) => new URL(`companies/${ticker}/`, API_ROOT);
/**
 * Watchlist spellings of a ticker (scripts/All.txt, All.csv) -> the ticker in the SEC table. Grow it as new spellings show up.
 * Exchange prefixes (NYSE:TTE) and . or / separators (BRK.B, BRK/B) are handled without an entry.
 */
export const TICKER_ALIASES: Record<string, string[]> = {
  'BRK-A': ['BRKA'],
  'BRK-B': ['BRKB'],
};
let WATCHLIST_DIR = new URL('./', SCRIPTS_DIR);
export function useWatchlistDir(dir: URL): URL { const previous = WATCHLIST_DIR; WATCHLIST_DIR = dir; return previous; }

export const CONTROL_NAMES = [
  'MAX_FETCHES', 'REQUEST_SLEEP', 'CONCURRENCY', 'MAX_RETRIES', 'EXCHANGES', 'TICKERS', 'MARKET_CAP', 'DIVIDEND_YIELD',
  'HISTORY_RANGE', 'HISTORY_PAGE_SIZE', 'SKIP_YAHOO', 'SEC_UA', 'VERBOSE', 'USE_SYSTEM_CA',
  ...['1D', '3D', '1W', 'WTD', '2W', '20D', '1M', 'MTD', '40D', '60D', '1Q', 'QTD', '4M', '6M', '52W', 'YTD', '1Y', '3Y', '5Y', '10Y'].map((period) => `PERFORMANCE_${period}`),
  ...['YTD', '1Y', '3Y', '5Y', '10Y'].map((period) => `TOTAL_RETURN_${period}`),
] as const;
export type ControlName = (typeof CONTROL_NAMES)[number];
type RangeMap = Partial<Record<string, Range>>;
// metrics keys behind the PERFORMANCE_* (price change) and TOTAL_RETURN_* (dividend- and split-adjusted) filters
const PERFORMANCE_KEYS: Record<string, string> = { '1D': 'perf1d', '3D': 'perf3d', '1W': 'perf1w', WTD: 'perfWtd', '2W': 'perf2w', '20D': 'perf20d', '1M': 'perf1m', MTD: 'perfMtd', '40D': 'perf40d', '60D': 'perf60d', '1Q': 'perf1q', QTD: 'perfQtd', '4M': 'perf4m', '6M': 'perf6m', '52W': 'perf52w', YTD: 'perfYtd', '1Y': 'perf1y', '3Y': 'perf3y', '5Y': 'perf5y', '10Y': 'perf10y' };
const TOTAL_RETURN_KEYS: Record<string, string> = { YTD: 'ytd', '1Y': 'tr1y', '3Y': 'tr3y', '5Y': 'tr5y', '10Y': 'tr10y' };

export type UpdaterConfig = {
  maxFetches: number;
  requestSleep: number;
  concurrency: number;
  maxRetries: number;
  exchanges: Set<string>;
  tickers: Set<string> | null;
  marketCap: Range;
  dividendYield: Range;
  performance: RangeMap;
  totalReturn: RangeMap;
  historyRange: string;
  historyPageSize: number;
  skipYahoo: boolean;
  secUa: string;
  verbose: boolean;
};

// ---------------------------------------------------------------------------
// small helpers

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export function round(value: number, digits = 2): number { const f = 10 ** digits; return Math.round(value * f) / f; }
export function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value && typeof value === 'object' && 'raw' in (value as JsonRecord)) return numberOrNull((value as JsonRecord).raw);
  return null;
}
const rounded = (value: number | null, digits = 2): number | null => (value === null || !Number.isFinite(value) ? null : round(value, digits));
export function normalizeTicker(value: string): string { return value.trim().toUpperCase().replace(/\./g, '-'); }
const isoDate = (epochSeconds: number) => new Date(epochSeconds * 1000).toISOString().slice(0, 10);
const dayDiff = (a: string, b: string) => (Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
const bool = (value: string | undefined) => /^(1|true|yes|y|on)$/i.test((value ?? '').trim());
const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

// ---------------------------------------------------------------------------
// controls

function parseNumberWithSuffix(text: string, name: string): number | undefined {
  const raw = text.trim();
  if (!raw) return undefined;
  const m = /^(-?\d+(?:\.\d+)?)([kmbt])?$/i.exec(raw);
  if (!m) throw new Error(`${name}: invalid number "${raw}"`);
  const mult = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[(m[2] || '').toLowerCase() as 'k'] ?? 1;
  return Number(m[1]) * mult;
}

export function parseRange(value: string, name = 'range'): Range {
  const raw = (value ?? '').trim();
  if (!raw) return {};
  const parts = raw.split(':');
  if (parts.length !== 2) throw new Error(`${name}: expected min:max, got "${raw}"`);
  const min = parseNumberWithSuffix(parts[0], name);
  const max = parseNumberWithSuffix(parts[1], name);
  if (min !== undefined && max !== undefined && min > max) throw new Error(`${name}: min is greater than max`);
  return { min, max };
}

const inRange = (value: number | null | undefined, range: Range): boolean => {
  if (range.min === undefined && range.max === undefined) return true;
  if (value === null || value === undefined) return false;
  return (range.min === undefined || value >= range.min) && (range.max === undefined || value <= range.max);
};

export function parseHistoryRange(value: string): string {
  const raw = (value || 'max').trim().toLowerCase();
  if (raw !== 'max' && !/^\d{1,2}y$/.test(raw)) throw new Error(`HISTORY_RANGE: expected max or Ny (for example 10y), got "${value}"`);
  return raw;
}

export function parseRanges(env: Record<string, string | undefined>, prefix: 'PERFORMANCE' | 'TOTAL_RETURN'): RangeMap {
  const out: RangeMap = {};
  for (const period of Object.keys(prefix === 'PERFORMANCE' ? PERFORMANCE_KEYS : TOTAL_RETURN_KEYS)) {
    const range = parseRange(env[`${prefix}_${period}`] ?? '', `${prefix}_${period}`);
    if (range.min !== undefined || range.max !== undefined) out[period] = range;
  }
  return out;
}

/** The only valid exchanges, as the SEC table names them. Everything else (OTC, TXSE, foreign) is neither read nor published */
const VALID_EXCHANGES = ['NASDAQ', 'NYSE', 'CBOE'];

/**
 * Stocks that no longer trade on these exchanges although the SEC table, Yahoo or the published feed still has them: never read,
 * never published. An entry needs a proof (SEC filing and, for OTC, a live OTC quote, read on 2026-12-27). It holds for its company
 * (CIK) only: a new company that gets the ticker later is read as any other
 */
export const REMOVED_STOCKS: Record<string, { cik: number; why: 'OTC' | 'merged' | 'liquidated' | 'delisted' | 'never listed'; now: string; since: string; source: string }> = {
  AES: { cik: 874761, why: 'merged', now: 'Horizon Parent', since: '2026-12-02', source: 'https://www.sec.gov/Archives/edgar/data/874761/000114036126046489/ef20086798_8k.htm' },
  ARI: { cik: 1467760, why: 'liquidated', now: 'liquidating trust', since: '2026-11-06', source: 'https://www.sec.gov/Archives/edgar/data/1467760/000119312526492402/d923951d8k.htm' },
  AYTU: { cik: 1385818, why: 'merged', now: 'Rosemont Pharmaceuticals', since: '2026-12-17', source: 'https://www.sec.gov/Archives/edgar/data/1385818/000143774926040098/aytu20261217_8k.htm' },
  BEPC: { cik: 1533232, why: 'merged', now: 'BEP', since: '2026-12-22', source: 'https://www.sec.gov/Archives/edgar/data/1533232/000110465926140590/tm2632436d1_ex99-17.htm' },
  BIPC: { cik: 1788348, why: 'merged', now: 'BIP', since: '2026-11-19', source: 'https://www.sec.gov/Archives/edgar/data/1788348/000117184326007581/exh_991.htm' },
  BNT: { cik: 1837429, why: 'merged', now: 'BN', since: '2026-12-03', source: 'https://www.sec.gov/Archives/edgar/data/1837429/000183742926000023/bws-09302026x6kexhibit991.htm' },
  BOW: { cik: 2002473, why: 'merged', now: 'American Family Mutual', since: '2026-11-30', source: 'https://www.sec.gov/Archives/edgar/data/2002473/000162828026076185/bow-20261130.htm' },
  BRAG: { cik: 1867834, why: 'delisted', now: 'TSX only', since: '2026-12-23', source: 'https://www.sec.gov/Archives/edgar/data/1867834/000110465926139207/tm2632381d1_ex99-1.htm' },
  BWMN: { cik: 1847590, why: 'merged', now: 'Prive Parent', since: '2026-11-06', source: 'https://www.sec.gov/Archives/edgar/data/1847590/000114036126042465/ef20085004_8k.htm' },
  CABO: { cik: 1632127, why: 'OTC', now: 'OTC:CABO', since: '2026-12-23', source: 'https://www.sec.gov/Archives/edgar/data/1632127/000095015726001383/form8-k.htm' },
  CBZ: { cik: 944148, why: 'merged', now: 'Grant Thornton', since: '2026-11-02', source: 'https://www.sec.gov/Archives/edgar/data/944148/000119312526442819/d65130d8k.htm' },
  CHMI: { cik: 1571776, why: 'merged', now: 'MITT', since: '2026-12-21', source: 'https://www.sec.gov/Archives/edgar/data/1571776/000114036126049043/ef20088250_8-k.htm' },
  CRIS: { cik: 1108205, why: 'OTC', now: 'OTC:CRIS', since: '2026-12-22', source: 'https://www.sec.gov/Archives/edgar/data/1108205/000110465926139431/tm2632432d1_8k.htm' },
  CSTE: { cik: 1504379, why: 'OTC', now: 'OTC:CSTEQ', since: '2026-12-23', source: 'https://www.sec.gov/Archives/edgar/data/1504379/000117891326005774/exhibit_99-1.htm' },
  DRMA: { cik: 1853816, why: 'OTC', now: 'OTC:DRMAQ', since: '2026-12-15', source: 'https://www.sec.gov/Archives/edgar/data/1853816/000149315226055965/form8-k.htm' },
  DSGR: { cik: 703604, why: 'merged', now: 'Eclipse Parent', since: '2026-12-01', source: 'https://www.sec.gov/Archives/edgar/data/703604/000119312526483088/d121289d8k.htm' },
  DV: { cik: 1819928, why: 'merged', now: 'Neptune BidCo', since: '2026-11-30', source: 'https://www.sec.gov/Archives/edgar/data/1819928/000110465926132642/tm2630612d1_8k.htm' },
  DYNC: { cik: 2028699, why: 'liquidated', now: 'shares redeemed', since: '2026-10-30', source: 'https://www.sec.gov/Archives/edgar/data/2028699/000121390026113686/ea031005201ex99-1.htm' },
  HZO: { cik: 1057060, why: 'merged', now: 'SHM Holdco', since: '2026-12-01', source: 'https://www.sec.gov/Archives/edgar/data/1057060/000119312526483675/d194454d8k.htm' },
  INV: { cik: 2001557, why: 'OTC', now: 'OTC:INVVQ', since: '2026-12-11', source: 'https://www.sec.gov/Archives/edgar/data/2001557/000200155726000214/innv-20261217.htm' },
  IRDM: { cik: 1418819, why: 'merged', now: 'RKLB', since: '2026-12-17', source: 'https://www.sec.gov/Archives/edgar/data/1418819/000095010326019386/dp258758_8k.htm' },
  ITGR: { cik: 1114483, why: 'merged', now: 'Armstrong Parent', since: '2026-11-17', source: 'https://www.sec.gov/Archives/edgar/data/1114483/000095010326017597/dp256691_8k.htm' },
  JACS: { cik: 2039058, why: 'liquidated', now: 'shares redeemed', since: '2026-12-14', source: 'https://www.sec.gov/Archives/edgar/data/2039058/000121390026127371/ea031467901ex99-1.htm' },
  KTF: { cik: 839533, why: 'liquidated', now: 'fund liquidated', since: '2026-11-20', source: 'https://www.sec.gov/Archives/edgar/data/839533/000008805326000081/ar113025mit.htm' },
  KVUE: { cik: 1944048, why: 'merged', now: 'Kimberly-Clark', since: '2026-11-02', source: 'https://www.sec.gov/Archives/edgar/data/1944048/000095015726001147/form8-k.htm' },
  LNAI: { cik: 1527728, why: 'delisted', now: 'no US exchange', since: '2026-11-02', source: 'https://www.sec.gov/Archives/edgar/data/1527728/000173112226001362/e8019_8-k.htm' },
  LRE: { cik: 1888980, why: 'delisted', now: 'no US exchange', since: '2026-12-20', source: 'https://www.sec.gov/Archives/edgar/data/1888980/000110465926132817/tm2630755d1_ex99-1.htm' },
  LVWR: { cik: 1898795, why: 'OTC', now: 'OTC:LVWRQ', since: '2026-12-23', source: 'https://www.sec.gov/Archives/edgar/data/1898795/000087666126001032/xslF25X02/primary_doc.xml' },
  LXFR: { cik: 1096056, why: 'merged', now: 'Wynnchurch', since: '2026-11-19', source: 'https://www.sec.gov/Archives/edgar/data/1096056/000207709626000316/ea0312801-8k_luxfer.htm' },
  LXP: { cik: 910108, why: 'merged', now: 'Leopard REIT', since: '2026-11-02', source: 'https://www.sec.gov/Archives/edgar/data/910108/000110465926121376/tm2628722d1_8k.htm' },
  MCTA: { cik: 2035992, why: 'delisted', now: 'no US exchange', since: '2026-11-09', source: 'https://www.sec.gov/Archives/edgar/data/2035992/000121390026117182/ea031141301ex99-1.htm' },
  MKTX: { cik: 1278021, why: 'merged', now: 'ICE', since: '2026-12-18', source: 'https://www.sec.gov/Archives/edgar/data/1278021/000119312526502190/d192178d8k.htm' },
  MLEC: { cik: 1937737, why: 'liquidated', now: 'company in liquidation', since: '2026-12-15', source: 'https://www.sec.gov/Archives/edgar/data/1937737/000121390026111414/ea030932701ex99-1.htm' },
  NWE: { cik: 1993004, why: 'merged', now: 'HZN', since: '2026-11-13', source: 'https://www.sec.gov/Archives/edgar/data/1993004/000199300426000072/nwe-20261113.htm' },
  OGN: { cik: 1821825, why: 'merged', now: 'Sun Pharma', since: '2026-12-11', source: 'https://www.sec.gov/Archives/edgar/data/1821825/000119312526493929/d269449d8k.htm' },
  OPAY: { cik: 2103076, why: 'never listed', now: 'IPO cancelled', since: '2026-10-30', source: 'https://www.sec.gov/Archives/edgar/data/2103076/000119312526441937/d27197dex991.htm' },
  PCRX: { cik: 1396814, why: 'merged', now: 'Viatris', since: '2026-11-17', source: 'https://www.sec.gov/Archives/edgar/data/1396814/000114036126044354/ef20085678_8k.htm' },
  PSNL: { cik: 1527753, why: 'merged', now: 'Tempus AI', since: '2026-12-01', source: 'https://www.sec.gov/Archives/edgar/data/1527753/000119312526483844/d168910d8k.htm' },
  RAMP: { cik: 733269, why: 'merged', now: 'Publicis', since: '2026-11-02', source: 'https://www.sec.gov/Archives/edgar/data/733269/000110465926121353/tm2628592d27_8k.htm' },
  ROKU: { cik: 1428439, why: 'merged', now: 'Fox', since: '2026-11-06', source: 'https://www.sec.gov/Archives/edgar/data/1428439/000119312526451874/d181620d8k.htm' },
  RPID: { cik: 1380106, why: 'merged', now: 'Merck KGaA', since: '2026-12-09', source: 'https://www.sec.gov/Archives/edgar/data/1380106/000110465926135829/tm2629893d6_8k.htm' },
  SSTI: { cik: 1351636, why: 'merged', now: 'Transom Signal AcquireCo', since: '2026-11-18', source: 'https://www.sec.gov/Archives/edgar/data/1351636/000114036126044628/ef20085875_8k.htm' },
  TECH: { cik: 842023, why: 'merged', now: 'Merck KGaA', since: '2026-12-02', source: 'https://www.sec.gov/Archives/edgar/data/842023/000114036126046493/ef20086889_8k.htm' },
  TRIB: { cik: 888721, why: 'OTC', now: 'OTC:TRIBY', since: '2026-12-18', source: 'https://www.sec.gov/Archives/edgar/data/888721/000155485526002498/ex991_1.htm' },
  UTZ: { cik: 1739566, why: 'merged', now: 'Idaho USA', since: '2026-11-20', source: 'https://www.sec.gov/Archives/edgar/data/1739566/000119312526470261/d165801d8k.htm' },
};

/**
 * Old ticker of a company (CIK) -> the ticker it trades under now. The row of the old one leaves the feed as soon as the new one is
 * in it. While the SEC table still has the old ticker only, its line is read under the new one. Each new ticker was on NASDAQ, NYSE or
 * NYSE American in the Nasdaq Trader list (nasdaqtraded.txt) of 2026-12-24 and each old one was not in it
 */
export const MOVED_STOCKS: Record<string, { cik: number; to: string }> = {
  ACHV: { cik: 949858, to: 'QUIT' },
  ALIS: { cik: 2026767, to: 'GVAI' },
  BCCQ: { cik: 2128045, to: 'IPXX' },
  BKH: { cik: 1130464, to: 'HZN' },
  BKHA: { cik: 2000775, to: 'VESI' },
  BOLD: { cik: 1782303, to: 'AATD' },
  CCHH: { cik: 2074123, to: 'FDVS' },
  CCXI: { cik: 2074973, to: 'AGLT' },
  CLGN: { cik: 1631487, to: 'OPHI' },
  EBMT: { cik: 1478454, to: 'OBMT' },
  EZRA: { cik: 1812727, to: 'XGPU' },
  FULC: { cik: 1680581, to: 'SLTE' },
  GNTA: { cik: 1838716, to: 'SAEN' },
  IBO: { cik: 1834105, to: 'ZOAR' },
  INDV: { cik: 1625297, to: 'SUPN' },
  INM: { cik: 1728328, to: 'MTRI' },
  IPFX: { cik: 2102041, to: 'QSPC' },
  IPXG: { cik: 2088805, to: 'ELRY' },
  JATT: { cik: 2112446, to: 'TLWR' },
  JBDI: { cik: 1964314, to: 'ZYMX' },
  KAZR: { cik: 2031009, to: 'CRMN' },
  KOYN: { cik: 2068454, to: 'FDGX' },
  KRAQ: { cik: 2082119, to: 'NTAQ' },
  LAB: { cik: 1162194, to: 'TRLN' },
  MACI: { cik: 2016221, to: 'EVRL' },
  MGPI: { cik: 835011, to: 'CASK' },
  NXTC: { cik: 1661059, to: 'AVRX' },
  OMEX: { cik: 798528, to: 'AOMC' },
  OMH: { cik: 1944902, to: 'OMSW' },
  PASG: { cik: 1787297, to: 'RMTX' },
  PBK: { cik: 2011053, to: 'POWB' },
  PTLE: { cik: 2016337, to: 'ZYN' },
  RACC: { cik: 2118032, to: 'OAKH' },
  RLYB: { cik: 1739410, to: 'AVZO' },
  RYET: { cik: 1873454, to: 'FMND' },
  SLE: { cik: 1621672, to: 'SUPA' },
  TGL: { cik: 1905956, to: 'TSGB' },
  VBNK: { cik: 1690639, to: 'VRSA' },
  XPON: { cik: 1894954, to: 'ENGY' },
};

/** The entry of a list for this ticker, only when it is about the same company */
function sameCompany<T extends { cik: number }>(list: Record<string, T>, ticker: string, cik: unknown): T | null {
  const entry = Object.prototype.hasOwnProperty.call(list, ticker) ? list[ticker] : null;
  return entry && entry.cik === Number(cik) ? entry : null;
}

export function readConfig(env: Record<string, string | undefined> = process.env): UpdaterConfig {
  const int = (key: string, fallback: number, min: number) => {
    const v = env[key];
    if (v === undefined || v.trim() === '') return fallback;
    if (!/^\d+$/.test(v.trim()) || Number(v) < min) throw new Error(`${key}: expected integer >= ${min}`);
    return Number(v);
  };
  const sleepValue = env.REQUEST_SLEEP;
  if (sleepValue && sleepValue.trim() && (!Number.isFinite(Number(sleepValue)) || Number(sleepValue) < 0)) throw new Error('REQUEST_SLEEP: expected nonnegative seconds');
  const tickers = (env.TICKERS ?? '').split(/[\s,;]+/).map(normalizeTicker).filter(Boolean);
  const exchanges = (env.EXCHANGES ?? 'Nasdaq,NYSE,CBOE').split(/[\s,;]+/).map((e) => e.trim().toUpperCase()).filter(Boolean);
  if (!exchanges.length) throw new Error('EXCHANGES: at least one exchange is required');
  const invalid = exchanges.filter((e) => VALID_EXCHANGES.indexOf(e) < 0);
  if (invalid.length) throw new Error(`EXCHANGES: ${invalid.join(', ')} is not one of Nasdaq, NYSE, CBOE`);
  return {
    maxFetches: int('MAX_FETCHES', 0, 0),
    requestSleep: sleepValue && sleepValue.trim() ? Number(sleepValue) : 1,
    concurrency: int('CONCURRENCY', 3, 1),
    maxRetries: int('MAX_RETRIES', 2, 1),
    exchanges: new Set(exchanges),
    tickers: tickers.length ? new Set(tickers) : null,
    marketCap: parseRange(env.MARKET_CAP ?? '', 'MARKET_CAP'),
    dividendYield: parseRange(env.DIVIDEND_YIELD ?? '', 'DIVIDEND_YIELD'),
    performance: parseRanges(env, 'PERFORMANCE'),
    totalReturn: parseRanges(env, 'TOTAL_RETURN'),
    historyRange: parseHistoryRange(env.HISTORY_RANGE ?? 'max'),
    historyPageSize: int('HISTORY_PAGE_SIZE', 1000, 1),
    skipYahoo: bool(env.SKIP_YAHOO),
    secUa: (env.SEC_UA ?? '').trim() || secContactFromFile(),
    verbose: bool(env.VERBOSE),
  };
}

/** file < advanced JSON < nonblank named inputs < environment (an explicitly set variable wins, even when empty) */
export function resolveControls(
  file: unknown = {},
  advanced: unknown = {},
  inputs: unknown = {},
  env: Record<string, string | undefined> = {},
): Record<string, string> {
  const result: Record<string, string> = {};
  const known = new Set<string>(CONTROL_NAMES);
  const apply = (value: unknown, skipEmpty = false): void => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Configuration must be a JSON object');
    for (const [key, raw] of Object.entries(value)) {
      if (!known.has(key)) throw new Error(`Unknown updater control: ${key}`);
      if (skipEmpty && (raw === '' || raw === undefined || raw === null)) continue;
      if (!['string', 'number', 'boolean'].includes(typeof raw)) throw new Error(`${key}: expected string, number or boolean`);
      const text = String(raw);
      if (/[\r\n\0]/.test(text)) throw new Error(`${key}: multiline/control characters are not allowed`);
      result[key] = text;
    }
  };
  apply(file);
  apply(advanced);
  apply(inputs, true);
  for (const key of CONTROL_NAMES) if (env[key] !== undefined) apply({ [key]: env[key] });
  if (result.SKIP_YAHOO && !/^(0|1|true|false|yes|no|y|n|on|off)$/i.test(result.SKIP_YAHOO.trim())) throw new Error('SKIP_YAHOO: expected boolean');
  if (result.VERBOSE && !/^(0|1|true|false|yes|no|y|n|on|off)$/i.test(result.VERBOSE.trim())) throw new Error('VERBOSE: expected boolean');
  if (result.USE_SYSTEM_CA !== undefined) {
    const mode = result.USE_SYSTEM_CA.trim().toLowerCase();
    if (!['auto', 'true', 'false'].includes(mode)) throw new Error('USE_SYSTEM_CA: expected auto, true or false');
    result.USE_SYSTEM_CA = mode;
  }
  readConfig(result); // validate everything before any request or write
  return result;
}

// ---------------------------------------------------------------------------
// HTTP: per-worker request lanes, timeouts, retries

let secUa = '';
let requestSleepSeconds = 1;
let verboseOutput = false;
const note = (message: string) => { if (verboseOutput) console.warn(message); };

/** SEC fair access allows 10 requests per second per IP; the updater keeps 2 of them free for other tools on the same IP */
export const SEC_MAX_PER_SECOND = 8;
/**
 * Request pacing: SEC and Yahoo each get their own CONCURRENCY lanes paced by REQUEST_SLEEP, and all SEC requests also pass one
 * gate of SEC_MAX_PER_SECOND. One shared set of lanes made the large SEC downloads take a quarter of the Yahoo budget (a run of
 * 489 stocks: 24.7 request starts per second while 3.3 requests were in flight on average). REQUEST_SLEEP=0 turns all pacing off
 */
export type Pacing = { lanes: number[]; secLanes: number[]; secGate: number };
export const newPacing = (concurrency: number): Pacing => ({ lanes: new Array(Math.max(1, concurrency)).fill(0), secLanes: new Array(Math.max(1, concurrency)).fill(0), secGate: 0 });
export const isSecUrl = (url: string): boolean => /^https?:\/\/(?:[^/?#]+\.)?sec\.gov(?:[:/?#]|$)/i.test(url);
/** Reserves the start time (ms) of the next request on the earliest free lane of its provider */
export function reserveRequest(pacing: Pacing, now: number, sec: boolean, sleepMs: number): number {
  const lanes = sec ? pacing.secLanes : pacing.lanes;
  let lane = 0;
  for (let i = 1; i < lanes.length; i++) if (lanes[i] < lanes[lane]) lane = i;
  let start = Math.max(now, lanes[lane]);
  if (sec && sleepMs > 0) {
    start = Math.max(start, pacing.secGate);
    pacing.secGate = start + 1000 / SEC_MAX_PER_SECOND;
  }
  lanes[lane] = start + sleepMs;
  return start;
}
let pacing: Pacing = newPacing(1);

async function paceRequests(url: string): Promise<void> {
  const now = Date.now();
  const wait = reserveRequest(pacing, now, isSecUrl(url), requestSleepSeconds * 1000) - now;
  if (wait > 0) await sleep(wait);
}

class HttpError extends Error {
  constructor(public status: number, message: string, public retryAfterMs = 0) { super(message); this.name = 'HttpError'; }
}

/** Retry-After as milliseconds: delta-seconds or an HTTP-date, capped at 120 s; 0 when absent, in the past or malformed. */
export function parseRetryAfter(header: string | null, now = Date.now()): number {
  const text = (header || '').trim();
  const seconds = /^\d+$/.test(text) ? Number(text) : (Date.parse(text) - now) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(120, seconds) * 1000 : 0;
}
/** Scale of the waits between retries of fetchText: 1 in every run, 0 in the tests of failed sources (a 429 waits 12 s otherwise) */
let retryBackoff = 1;
export function useRetryBackoff(scale: number): number { const previous = retryBackoff; retryBackoff = scale; return previous; }
const retryable = (error: unknown) => (error instanceof HttpError ? [403, 408, 425, 429].includes(error.status) || error.status >= 500 : true);

async function fetchText(url: string, label: string, config: UpdaterConfig, headers: Record<string, string> = {}): Promise<string> {
  if (!secUa && isSecUrl(url)) throw new Error(`${label}: ${SEC_UA_MISSING}`); // never an SEC request without a declared contact
  let lastError: unknown = new Error('no request attempted');
  for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
    try {
      await paceRequests(url);
      const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS); // covers headers and body
      const response = await fetch(url, { headers: { ...(secUa ? { 'User-Agent': secUa } : {}), Accept: '*/*', ...headers }, redirect: 'follow', signal });
      if (!response.ok) throw new HttpError(response.status, `${response.status} ${response.statusText}`, parseRetryAfter(response.headers.get('retry-after')));
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt >= config.maxRetries || !retryable(error)) break;
      const rateLimited = error instanceof HttpError && error.status === 429;
      const retryAfterMs = error instanceof HttpError && error.retryAfterMs ? error.retryAfterMs : 0;
      await sleep(retryBackoff * Math.max(retryAfterMs, Math.min(60_000, (rateLimited ? 12_000 : 800) * 2 ** attempt)));
    }
  }
  throw new Error(`${label}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

async function fetchJson(url: string, label: string, config: UpdaterConfig, headers: Record<string, string> = {}): Promise<JsonRecord> {
  const text = await fetchText(url, label, config, { Accept: 'application/json', ...headers });
  try { return JSON.parse(text) as JsonRecord; } catch { throw new Error(`${label}: response was not JSON`); }
}

// ---------------------------------------------------------------------------
// SEC universe

/** ordinary: proven to be a stock (scripts/metrics/share-kind.ts), so it is published without a market cap too */
export type Listing = { ticker: string; cik: number; name: string; exchange: string; ordinary?: true };

export function parseSecTickers(payload: JsonRecord): Map<string, Listing> {
  const fields: string[] = payload?.fields ?? [];
  const col = (name: string) => fields.indexOf(name);
  const [iCik, iName, iTicker, iExchange] = [col('cik'), col('name'), col('ticker'), col('exchange')];
  if ([iCik, iName, iTicker, iExchange].some((i) => i < 0)) throw new Error('SEC ticker table has an unexpected shape');
  const result = new Map<string, Listing>();
  for (const row of payload.data ?? []) {
    const ticker = normalizeTicker(String(row[iTicker] ?? ''));
    if (!ticker || !row[iExchange]) continue;
    if (!result.has(ticker)) result.set(ticker, { ticker, cik: Number(row[iCik]), name: String(row[iName] ?? ticker), exchange: String(row[iExchange]) });
  }
  return result;
}

/** The SEC table with the old tickers of MOVED_STOCKS replaced by the new ones */
export function withMovedTickers(table: Map<string, Listing>): Map<string, Listing> {
  const out = new Map(table);
  for (const [ticker, listing] of Array.from(table)) {
    const moved = sameCompany(MOVED_STOCKS, ticker, listing.cik);
    if (!moved) continue;
    out.delete(ticker);
    if (!table.has(moved.to)) out.set(moved.to, { ...listing, ticker: moved.to });
  }
  return out;
}

/** The companies (CIK) the SEC table has over the counter only: at least one ticker and every one on OTC (a blank exchange is not OTC) */
export function overTheCounterCiks(payload: JsonRecord): Set<number> {
  const fields: string[] = payload?.fields ?? [];
  const [iCik, iExchange] = [fields.indexOf('cik'), fields.indexOf('exchange')];
  const listed = new Set<number>();
  const out = new Set<number>();
  for (const row of payload?.data ?? []) (String(row[iExchange] ?? '').toUpperCase() === 'OTC' ? out : listed).add(Number(row[iCik]));
  listed.forEach((cik) => out.delete(cik));
  return out;
}

// ---------------------------------------------------------------------------
// SEC fundamentals (XBRL companyfacts)

type Fact = { start?: string; end: string; val: number; form?: string; filed?: string; fp?: string };
type Series = Map<string, number>; // period end (ISO date) -> value

const ANNUAL_FORMS = new Set(['10-K', '10-K/A', '10-KT']);

function factList(facts: JsonRecord, tag: string, unit: string): Fact[] {
  const node = facts?.facts?.['us-gaap']?.[tag] ?? facts?.facts?.dei?.[tag];
  return Array.isArray(node?.units?.[unit]) ? node.units[unit] : [];
}

/** One value per fiscal period end: annual 10-K facts only, the latest filing wins unless it is a scale error (latestFiled), earlier tags in `tags` win over later ones (`total`, the tag of the total among a total and its parts: the rule of the SEC layer instead, `displaces`). */
export function annualSeries(facts: JsonRecord, tags: string[], kind: 'flow' | 'instant', unit = 'USD', total?: string): Series {
  const out: Series = new Map();
  const seenAt = new Map<string, { filed: string; tag: string }>();
  const totalTag = total !== undefined && newestAnnualHas(facts, tagSources(tags, undefined, ['us-gaap']), unit, [], total) ? total : null;
  for (const tag of tags) {
    const byEnd = new Map<string, Fact[]>();
    const all = factList(facts, tag, unit);
    for (const fact of all) {
      if (!ANNUAL_FORMS.has(String(fact.form)) || !Number.isFinite(fact.val) || !fact.end) continue;
      if (kind === 'flow') {
        if (!fact.start) continue;
        const days = dayDiff(fact.end, fact.start);
        if (days < 340 || days > 380) continue;
      } else if (fact.start) continue;
      const list = byEnd.get(fact.end);
      if (list) list.push(fact); else byEnd.set(fact.end, [fact]);
    }
    byEnd.forEach((list, end) => {
      const val = latestFiled(list, unit, all).val;
      const filed = list.reduce((latest, f) => (String(f.filed ?? '') > latest ? String(f.filed) : latest), '');
      const seen = seenAt.get(end);
      if (seen && (total === undefined || !displaces({ val, filed }, tag, { val: out.get(end) as number, filed: seen.filed }, seen.tag, totalTag))) return;
      out.set(end, val);
      seenAt.set(end, { filed, tag });
    });
  }
  return out;
}

const sub = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? undefined : a - b);
const add = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? undefined : a + b);

export type AnnualRow = {
  end: string;
  revenue: number | null; grossProfit: number | null; operatingIncome: number | null; ebitda: number | null; netIncome: number | null; eps: number | null;
  operatingCashFlow: number | null; capex: number | null; fcf: number | null; dividendsPaid: number | null;
  assets: number | null; currentAssets: number | null; currentLiabilities: number | null; cash: number | null; longInvestments: number | null; receivables: number | null;
  debt: number | null; equity: number | null; taxRate: number | null;
};


/** Annual rows, newest first. `us-gaap` only: foreign private issuers report IFRS and get no rows. */
export function buildAnnualRows(reported: JsonRecord, limit = 15): AnnualRow[] {
  const facts = withWholeRevenue(withoutMisdatedQuarters(reported));
  if (!facts?.facts?.['us-gaap']) return [];
  const flow = (tags: string[]) => annualSeries(facts, tags, 'flow');
  const inst = (tags: string[]) => annualSeries(facts, tags, 'instant');
  const revenue = annualSeries(facts, revenueTagsOf(SEC_FIELDS.revenue.tags, facts), 'flow', 'USD', SEC_FIELDS.revenue.total); // a bank's lease income is not its revenue
  const cost = flow(TAGS.costOfRevenue);
  const gross = flow(TAGS.grossProfit);
  const op = flow(TAGS.operatingIncome);
  const net = flow(TAGS.netIncome);
  const da = flow(TAGS.da);
  // many filers tag depreciation and intangible amortization separately instead of one combined D&A line
  const depreciation = flow(['Depreciation']);
  const amortization = flow(['AmortizationOfIntangibleAssets']);
  const ocf = flow(TAGS.ocf);
  const capex = flow(TAGS.capex);
  const divs = flow(TAGS.dividends);
  const pretax = flow(TAGS.pretax);
  const tax = flow(TAGS.tax);
  const eps = annualSeries(facts, ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'], 'flow', 'USD/shares');
  const assets = inst(TAGS.assets);
  const ca = inst(TAGS.currentAssets);
  const cl = inst(TAGS.currentLiabilities);
  const cash = inst(TAGS.cash);
  const sti = inst(TAGS.shortInvestments);
  const ar = inst(TAGS.receivables);
  const lti = inst(TAGS.longInvestments);
  const debtCombined = inst(TAGS.debtCombined);
  const debtNon = inst(TAGS.debtNoncurrent);
  const debtCur = inst(TAGS.debtCurrent);
  const debtFallback = inst(TAGS.debtTotalFallback);
  const cp = inst(TAGS.commercialPaper);
  const equity = inst(TAGS.equity);

  // years come from revenue and net income together: a filer whose newer revenue tag we do not know keeps its latest years
  const years = new Set(Array.from(revenue.keys()).concat(Array.from(net.keys())));
  const ends = Array.from(years.size ? years : ocf.keys()).sort().reverse().slice(0, limit);
  return ends.map((end): AnnualRow => {
    const rev = revenue.get(end);
    const gp = gross.get(end) ?? (rev !== undefined && cost.has(end) ? rev - cost.get(end)! : undefined);
    const opInc = op.get(end);
    const dna = da.get(end) ?? (depreciation.has(end) ? depreciation.get(end)! + (amortization.get(end) ?? 0) : undefined);
    const ebitda = add(opInc, dna);
    const o = ocf.get(end);
    const cx = capex.get(end) === undefined ? undefined : Math.abs(capex.get(end)!);
    const debt = debtCombined.get(end)
      ?? (debtNon.has(end) ? debtNon.get(end)! + (debtCur.get(end) ?? 0) + (cp.get(end) ?? 0) : undefined)
      ?? (debtFallback.has(end) ? debtFallback.get(end)! + (cp.get(end) ?? 0) : undefined);
    const pt = pretax.get(end);
    const tx = tax.get(end);
    const rate = pt !== undefined && tx !== undefined && pt > 0 ? tx / pt : undefined;
    const cashTotal = cash.has(end) ? cash.get(end)! + (sti.get(end) ?? 0) : undefined;
    const n = (v: number | undefined) => (v === undefined ? null : v);
    return {
      end,
      revenue: n(rev), grossProfit: n(gp), operatingIncome: n(opInc), ebitda: n(ebitda), netIncome: n(net.get(end)), eps: n(eps.get(end)),
      operatingCashFlow: n(o), capex: n(cx), fcf: n(sub(o, cx)), dividendsPaid: divs.has(end) ? Math.abs(divs.get(end)!) : null,
      assets: n(assets.get(end)), currentAssets: n(ca.get(end)), currentLiabilities: n(cl.get(end)), cash: n(cashTotal), longInvestments: n(lti.get(end)), receivables: n(ar.get(end)),
      debt: n(debt), equity: n(equity.get(end)), taxRate: rate === undefined ? null : rate,
    };
  });
}

// ---------------------------------------------------------------------------
// Yahoo fundamentals-timeseries: gap filler (about 4-5 years, no crumb needed) for tags SEC does not carry
// and for issuers without usable SEC history (IFRS filers, holding-company reorganizations)

const YAHOO_TIMESERIES_URL = 'https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries';
const YAHOO_ANNUAL_TYPES: Record<string, keyof AnnualRow> = {
  annualTotalRevenue: 'revenue', annualGrossProfit: 'grossProfit', annualOperatingIncome: 'operatingIncome', annualEBITDA: 'ebitda', annualNetIncome: 'netIncome',
  annualDilutedEPS: 'eps', annualOperatingCashFlow: 'operatingCashFlow', annualCapitalExpenditure: 'capex', annualFreeCashFlow: 'fcf', annualCashDividendsPaid: 'dividendsPaid',
  annualTotalAssets: 'assets', annualCurrentAssets: 'currentAssets', annualCurrentLiabilities: 'currentLiabilities', annualCashCashEquivalentsAndShortTermInvestments: 'cash',
  annualAccountsReceivable: 'receivables', annualTotalDebt: 'debt', annualStockholdersEquity: 'equity', annualTaxRateForCalcs: 'taxRate',
};
const ABSOLUTE_FIELDS = new Set<keyof AnnualRow>(['capex', 'dividendsPaid']);
/**
 * Yahoo answers annualTotalRevenue, annualEBITDA and annualDilutedEPS empty for every company tried (KO, AAPL, JPM, ASML, NVO, TM,
 * BCS, 2026-12-24), so revenue and EBITDA are added up from the lines it does fill. annualOperatingRevenue is no substitute: NVO
 * reads 729B for a revenue of 309B. Checked on 220 companies against their reports, within 2%: gross profit + cost of revenue 741
 * of 779 years, annualOperatingRevenue 664 of 816. The EPS has no such lines (Yahoo leaves the share counts empty too)
 */
const YAHOO_PART_TYPES = {
  annualCostOfRevenue: 'costOfRevenue', annualNetInterestIncome: 'netInterestIncome', annualNonInterestIncome: 'nonInterestIncome',
  annualTotalOperatingIncomeAsReported: 'reportedOperatingIncome', annualReconciledDepreciation: 'depreciation',
} as const;
type YahooParts = Partial<Record<(typeof YAHOO_PART_TYPES)[keyof typeof YAHOO_PART_TYPES], number>>;
/** revenue: gross profit + cost of revenue, for a bank net interest income + noninterest income; EBITDA: operating income + depreciation, as in buildAnnualRows */
function addUp(row: Partial<AnnualRow>, parts: YahooParts): void {
  const plus = (a: number | null | undefined, b: number | undefined): number | null => (a === null || a === undefined || b === undefined ? null : a + b);
  const revenue = plus(row.grossProfit, parts.costOfRevenue) ?? plus(parts.netInterestIncome, parts.nonInterestIncome);
  if (row.revenue === undefined && revenue !== null && revenue > 0) row.revenue = revenue; // an insurer's (Manulife) comes out negative
  const ebitda = plus(parts.reportedOperatingIncome, parts.depreciation);
  if (row.ebitda === undefined && ebitda !== null) row.ebitda = ebitda;
}
const YAHOO_FILLED_FIELDS = Object.values(YAHOO_ANNUAL_TYPES);

/** Annual points by period end; with `currency` only the points in that currency (a point without currencyCode is kept) */
export function parseYahooAnnual(payload: JsonRecord, currency?: string): Map<string, Partial<AnnualRow>> {
  const byDate = new Map<string, Partial<AnnualRow>>();
  const partsByDate = new Map<string, YahooParts>();
  for (const item of payload?.timeseries?.result ?? []) {
    const type: string = item?.meta?.type?.[0];
    const field = YAHOO_ANNUAL_TYPES[type];
    const part = YAHOO_PART_TYPES[type as keyof typeof YAHOO_PART_TYPES];
    if (!field && !part) continue;
    for (const point of item[type] ?? []) {
      const value = numberOrNull(point?.reportedValue);
      if (value === null || !point?.asOfDate) continue;
      if (currency && point.currencyCode && point.currencyCode !== currency) continue;
      if (part) { partsByDate.set(point.asOfDate, { ...partsByDate.get(point.asOfDate), [part]: value }); continue; }
      const row = byDate.get(point.asOfDate) ?? {};
      (row as JsonRecord)[field] = ABSOLUTE_FIELDS.has(field) ? Math.abs(value) : value;
      byDate.set(point.asOfDate, row);
    }
  }
  byDate.forEach((row, date) => addUp(row, partsByDate.get(date) ?? {}));
  return byDate;
}

async function fetchYahooAnnual(ticker: string, config: UpdaterConfig, currency?: string): Promise<Map<string, Partial<AnnualRow>>> {
  const query = new URLSearchParams({ type: Object.keys(YAHOO_ANNUAL_TYPES).concat(Object.keys(YAHOO_PART_TYPES)).join(','), period1: '1262304000', period2: String(Math.floor(Date.now() / 1000) + 86_400) });
  return parseYahooAnnual(await fetchJson(`${YAHOO_TIMESERIES_URL}/${encodeURIComponent(ticker)}?${query}`, `[ fundamen  ] ${ticker}`, config, { 'User-Agent': BROWSER_UA }), currency);
}

/**
 * Annual rows from the fiscal years of the SEC layer, in its reporting currency: the rows of a foreign issuer (20-F or 40-F,
 * us-gaap or ifrs-full), whose facts buildAnnualRows (10-K, us-gaap, USD) does not read
 */
export function annualRowsFromSec(sec: SecFundamentals | null): AnnualRow[] {
  if (!sec) return [];
  const ends = (sec.fy?.end ?? []) as Array<string | null>;
  const col = (k: string) => column(sec.fy, k);
  const c = {
    revenue: col('revenue'), grossProfit: col('grossProfit'), operatingIncome: col('operatingIncome'), da: col('da'), netIncome: col('netIncome'), eps: col('epsDiluted'),
    cfo: col('cfo'), capex: col('capex'), dividendsPaid: col('dividendsPaid'), assets: col('assets'), currentAssets: col('currentAssets'), currentLiabilities: col('currentLiabilities'),
    cash: col('cash'), sti: col('shortTermInvestments'), longInvestments: col('longTermInvestments'), receivables: col('receivables'), debt: col('debt'), equity: col('equity'),
    pretax: col('pretaxIncome'), tax: col('incomeTax'),
  };
  const rows: AnnualRow[] = [];
  ends.forEach((end, i) => {
    if (!end) return;
    const v = (k: keyof typeof c) => c[k][i] ?? null;
    const oi = v('operatingIncome'), da = v('da'), cfo = v('cfo'), capex = v('capex'), cash = v('cash'), pretax = v('pretax'), tax = v('tax');
    rows.push({
      end, revenue: v('revenue'), grossProfit: v('grossProfit'), operatingIncome: oi, ebitda: oi !== null && da !== null ? oi + da : null, netIncome: v('netIncome'), eps: v('eps'),
      operatingCashFlow: cfo, capex, fcf: cfo !== null && capex !== null ? cfo - capex : null, dividendsPaid: v('dividendsPaid'),
      assets: v('assets'), currentAssets: v('currentAssets'), currentLiabilities: v('currentLiabilities'), cash: cash === null ? null : cash + (v('sti') ?? 0), longInvestments: v('longInvestments'), receivables: v('receivables'),
      debt: v('debt'), equity: v('equity'), taxRate: pretax !== null && tax !== null && pretax > 0 ? tax / pretax : null,
    });
  });
  return rows;
}

/**
 * A fiscal year with 0 dividends paid although the stock paid some in it: the amount stands under a tag we do not read (CIG,
 * TTAM), so it is unknown and the payout ratios are too, not 0%. A year without any dividend keeps its honest 0
 */
export function withoutFalseZeroDividends(rows: AnnualRow[], dividends: Array<{ date: string; amount: number }>): AnnualRow[] {
  return rows.map((r) => {
    const start = minusMonths(r.end, 12);
    return r.dividendsPaid === 0 && dividends.some((d) => d.amount > 0 && d.date > start && d.date <= r.end) ? { ...r, dividendsPaid: null } : r;
  });
}

/**
 * Diluted EPS of the annual rows restated for splits (owner answer N18): a row whose period end matches a fiscal year of the SEC
 * layer (within 10 days) takes that year's epsDiluted, which is split restated (scripts/sec/companyfacts.ts, the same EPS
 * pegHist reads); the 10-K facts of buildAnnualRows keep the share basis of their filing, so epsGrowth3y and 5y over a split
 * compared two bases. Rows without a matching layer value keep their EPS
 */
export function restateAnnualEps(rows: AnnualRow[], sec: SecFundamentals | null): AnnualRow[] {
  if (!sec) return rows;
  const ends = (sec.fy?.end ?? []) as Array<string | null>;
  const eps = column(sec.fy, 'epsDiluted');
  return rows.map((r) => {
    const i = ends.findIndex((e) => !!e && Math.abs(dayDiff(e, r.end)) <= 10);
    const v = i < 0 ? null : eps[i];
    return v === null || v === undefined || v === r.eps ? r : { ...r, eps: v };
  });
}

const emptyRow = (end: string): AnnualRow => ({ end, revenue: null, grossProfit: null, operatingIncome: null, ebitda: null, netIncome: null, eps: null, operatingCashFlow: null, capex: null, fcf: null, dividendsPaid: null, assets: null, currentAssets: null, currentLiabilities: null, cash: null, longInvestments: null, receivables: null, debt: null, equity: null, taxRate: null });

/** Yahoo's revenue or EBITDA of a year both sources have may differ by this much, else it is another definition of the line */
const SAME_LINE = 0.02;
/**
 * The fields Yahoo must not fill for this company: a year both have tells whether Yahoo means the same line (Hasbro's cost of
 * revenue leaves out a part, a series of both would jump). Revenue is refused by a year that differs; EBITDA, right in 433 of 548
 * years only, also needs a year that agrees
 */
function otherDefinition(sec: AnnualRow[], yahoo: Map<string, Partial<AnnualRow>>): Set<string> {
  const out = new Set<string>();
  (['revenue', 'ebitda'] as const).forEach((key) => {
    const same: boolean[] = [];
    Array.from(yahoo).forEach(([date, values]) => {
      const own = sec.find((r) => Math.abs(dayDiff(r.end, date)) <= 10)?.[key];
      const theirs = values[key];
      if (own && theirs) same.push(Math.abs(theirs / own - 1) <= SAME_LINE);
    });
    if (same.includes(false) || (key === 'ebitda' && !same.length)) out.add(key);
  });
  return out;
}

/** SEC rows win; Yahoo only fills null fields of a row whose period end is within 10 days, and adds rows SEC has none for (newer than the SEC history or when SEC has fewer than 3 rows). */
export function mergeAnnual(sec: AnnualRow[], yahoo: Map<string, Partial<AnnualRow>>): { rows: AnnualRow[]; source: 'sec' | 'sec+yahoo' | 'yahoo' } {
  const rows = sec.map((r) => ({ ...r }));
  let filled = false;
  const usable = new Set<string>();
  const refused = otherDefinition(sec, yahoo);
  for (const [date, all] of Array.from(yahoo)) {
    const values = Object.fromEntries(Object.entries(all).filter(([key]) => !refused.has(key))) as Partial<AnnualRow>;
    const near = rows.find((r) => Math.abs(dayDiff(r.end, date)) <= 10);
    if (near) {
      usable.add(near.end);
      for (const [key, value] of Object.entries(values) as [keyof AnnualRow, number][]) if (near[key] === null) { (near as JsonRecord)[key] = value; filled = true; }
    } else if (rows.length < 3 || date > (rows[0]?.end ?? '')) {
      const row = emptyRow(date);
      Object.assign(row, values);
      rows.push(row);
      filled = true;
    }
  }
  rows.sort((a, b) => b.end.localeCompare(a.end));
  for (const r of rows) if (r.fcf === null && r.operatingCashFlow !== null && r.capex !== null) r.fcf = r.operatingCashFlow - r.capex;
  return { rows: rows.slice(0, 15), source: !sec.length ? (rows.length ? 'yahoo' : 'sec') : filled ? 'sec+yahoo' : 'sec' };
}

// ---------------------------------------------------------------------------
// fundamentals metrics

type NumKey = 'revenue' | 'eps' | 'fcf' | 'ebitda' | 'capex' | 'assets' | 'debt';

/** Year-over-year change in percent relative to |previous|; null unless the previous row is the prior fiscal year. */
function growthPct(rows: AnnualRow[], key: NumKey, back: number): number | null {
  const cur = rows[0]?.[key];
  const prev = rows[back]?.[key];
  if (cur === null || cur === undefined || prev === null || prev === undefined || prev === 0) return null;
  if (!yearsApart(rows[0].end, rows[back].end, back)) return null;
  if (back === 1) return rounded(((cur - prev) / Math.abs(prev)) * 100);
  if (cur <= 0 || prev <= 0) return null; // CAGR needs two positive endpoints
  return rounded(((cur / prev) ** (1 / back) - 1) * 100);
}

const margin = (value: number | null, revenue: number | null) => (value === null || !revenue ? null : (value / revenue) * 100);
type MarginKey = 'netIncome' | 'grossProfit' | 'ebitda' | 'fcf';
const marginDelta = (rows: AnnualRow[], key: MarginKey, back: number): number | null => {
  if (!rows[back]) return null;
  if (!yearsApart(rows[0].end, rows[back].end, back)) return null;
  const a = margin(rows[0][key], rows[0].revenue);
  const b = margin(rows[back][key], rows[back].revenue);
  return a === null || b === null ? null : rounded(a - b);
};

export function fundamentalsMetrics(rows: AnnualRow[]): JsonRecord {
  const m: JsonRecord = {};
  const names: Record<NumKey, string> = { revenue: 'revenue', eps: 'eps', fcf: 'fcf', ebitda: 'ebitda', capex: 'capex', assets: 'assets', debt: 'debt' };
  for (const [key, name] of Object.entries(names) as [NumKey, string][]) {
    m[`${name}Growth`] = growthPct(rows, key, 1);
    m[`${name}Growth3y`] = growthPct(rows, key, 3);
    m[`${name}Growth5y`] = growthPct(rows, key, 5);
  }
  const r = rows[0];
  m.netMargin = rounded(margin(r?.netIncome ?? null, r?.revenue ?? null));
  m.grossMargin = rounded(margin(r?.grossProfit ?? null, r?.revenue ?? null));
  m.ebitdaMargin = rounded(margin(r?.ebitda ?? null, r?.revenue ?? null));
  m.fcfMargin = rounded(margin(r?.fcf ?? null, r?.revenue ?? null));
  for (const [key, name] of [['netIncome', 'netMargin'], ['grossProfit', 'grossMargin'], ['ebitda', 'ebitdaMargin'], ['fcf', 'fcfMargin']] as [MarginKey, string][]) {
    m[`${name}Delta`] = marginDelta(rows, key, 1);
    m[`${name}Delta3y`] = marginDelta(rows, key, 3);
  }
  // Balance sheet ratios from the latest fiscal year end
  m.currentRatio = r && r.currentAssets !== null && r.currentLiabilities ? rounded(r.currentAssets / r.currentLiabilities) : null;
  m.quickRatio = r && r.cash !== null && r.currentLiabilities ? rounded((r.cash + (r.receivables ?? 0)) / r.currentLiabilities) : null;
  m.debtToEquity = r && r.debt !== null && r.equity !== null && r.equity > 0 ? rounded(r.debt / r.equity) : null;
  m.netDebtToEbitda = r && r.debt !== null && r.cash !== null && r.ebitda !== null && r.ebitda > 0 ? rounded((r.debt - r.cash - (r.longInvestments ?? 0)) / r.ebitda) : null;
  // ROIC = NOPAT / average invested capital (debt + equity - cash)
  const capital = (row?: AnnualRow) => (row && row.debt !== null && row.equity !== null && row.cash !== null ? row.debt + row.equity - row.cash : null);
  const c0 = capital(r);
  const c1 = capital(rows[1]);
  const avgCapital = c0 !== null && c1 !== null ? (c0 + c1) / 2 : c0;
  const taxRate = r && r.taxRate !== null && r.taxRate >= 0 && r.taxRate <= 0.5 ? r.taxRate : 0.21;
  m.roic = r && r.operatingIncome !== null && avgCapital !== null && avgCapital > 0 ? rounded(((r.operatingIncome * (1 - taxRate)) / avgCapital) * 100) : null;
  // Dividend coverage from cash flow
  m.payoutRatio = r && r.dividendsPaid !== null && r.netIncome !== null && r.netIncome > 0 ? rounded((r.dividendsPaid / r.netIncome) * 100) : null;
  m.fcfPayout = r && r.dividendsPaid !== null && r.fcf !== null && r.fcf > 0 ? rounded((r.dividendsPaid / r.fcf) * 100) : null;
  return m;
}

// ---------------------------------------------------------------------------
// Yahoo chart: history, dividends, returns

/** adjClose null: Yahoo sent an adjusted close of 0 or below (dividends larger than the old price, AVZO), so no return is anchored on it */
export type ChartDay = { date: string; close: number; adjClose: number | null; volume: number };
/** price: the last close, or Yahoo's regularMarketPrice when its regularMarketTime falls on the day of the last bar; firstTradeDate:
 * Yahoo's meta.firstTradeDate as an ISO date (null when missing) */
export type ParsedChart = { days: ChartDay[]; dividends: Array<{ date: string; amount: number }>; splits: Split[]; price: number | null; firstTradeDate: string | null; exchangeName: string; currency: string };

export function parseChart(payload: JsonRecord): ParsedChart {
  const result = payload?.chart?.result?.[0];
  if (!result) throw new Error('Yahoo chart returned no result');
  const stamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const adjusted: unknown[] = result.indicators?.adjclose?.[0]?.adjclose ?? [];
  const days: ChartDay[] = [];
  for (let i = 0; i < stamps.length; i += 1) {
    const close = numberOrNull(quote.close?.[i]);
    if (close === null || close <= 0) continue; // a close of 0 or below is a broken bar, never a price
    const adj = numberOrNull(adjusted[i]);
    days.push({ date: isoDate(stamps[i]), close, adjClose: adj === null ? close : adj > 0 ? adj : null, volume: numberOrNull(quote.volume?.[i]) ?? 0 });
  }
  const dividends: ParsedChart['dividends'] = [];
  for (const [epoch, item] of Object.entries(result.events?.dividends ?? {})) {
    const amount = numberOrNull((item as JsonRecord)?.amount);
    if (amount !== null) dividends.push({ date: isoDate(Number(epoch)), amount });
  }
  dividends.sort((a, b) => a.date.localeCompare(b.date));
  const splits: Split[] = [];
  for (const [epoch, item] of Object.entries(result.events?.splits ?? {})) {
    const numerator = numberOrNull((item as JsonRecord)?.numerator);
    const denominator = numberOrNull((item as JsonRecord)?.denominator);
    if (numerator && denominator && numerator > 0 && denominator > 0) splits.push({ date: isoDate(Number(epoch)), ratio: numerator / denominator });
  }
  splits.sort((a, b) => a.date.localeCompare(b.date));
  const firstTrade = numberOrNull(result.meta?.firstTradeDate);
  return { days, dividends, splits, price: chartPrice(days, result.meta), firstTradeDate: firstTrade === null ? null : isoDate(firstTrade), exchangeName: String(result.meta?.fullExchangeName ?? result.meta?.exchangeName ?? ''), currency: String(result.meta?.currency ?? '') };
}

/**
 * The price of a chart: the last stored close (4 decimals, like the history pages), so price and asOfDate are of one day. Yahoo's
 * regularMarketPrice only when its regularMarketTime falls on the date of the last bar (N3 of the 2026-12-09 review: ACHV showed
 * 6.78 from another day next to a last close of 5.87). Null without bars
 */
export function chartPrice(days: ChartDay[], meta: JsonRecord | undefined): number | null {
  const last = days[days.length - 1];
  if (!last) return null;
  const live = numberOrNull(meta?.regularMarketPrice);
  const time = numberOrNull(meta?.regularMarketTime);
  return live !== null && live > 0 && time !== null && isoDate(time) === last.date ? live : round(last.close, 4);
}

function anchorDay(days: ChartDay[], target: string): ChartDay | null {
  let found: ChartDay | null = null;
  for (const day of days) { if (day.date <= target) found = day; else break; }
  return found;
}
// the candle closest to the target date (a Saturday target takes Friday, a Sunday one Monday, a tie the earlier one); null when the history starts after it
function nearestDay(days: ChartDay[], target: string): ChartDay | null {
  const before = anchorDay(days, target);
  if (!before) return null;
  const after = days[days.indexOf(before) + 1];
  return after && dayDiff(after.date, target) < dayDiff(target, before.date) ? after : before;
}
// N daily candles back from the last one (trading days, not calendar days)
const tradingBack = (days: ChartDay[], n: number): ChartDay | null => days[days.length - 1 - n] ?? null;
// the day before the current calendar week (Monday to Sunday), month or quarter (Q1 Jan-Mar ... Q4 Oct-Dec) of an ISO date
export function periodEve(iso: string, period: 'week' | 'month' | 'quarter'): string {
  if (period === 'week') return minusDays(iso, ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1);
  const month = period === 'month' ? Number(iso.slice(5, 7)) : Math.floor((Number(iso.slice(5, 7)) - 1) / 3) * 3 + 1;
  return minusDays(`${iso.slice(0, 4)}-${String(month).padStart(2, '0')}-01`, 1);
}
// a base or end of 0 or below is no price (AVZO tr1y -263.96 from a negative adjusted close): null, never a made-up return
const pct = (start: number | null | undefined, end: number | null | undefined) => (start && start > 0 && end && end > 0 ? rounded((end / start - 1) * 100) : null);
const cagr = (start: number | null | undefined, end: number | null | undefined, years: number) => (start && start > 0 && end && end > 0 ? rounded(((end / start) ** (1 / years) - 1) * 100) : null);

export function priceReturns(all: ChartDay[], splits: Split[] = []): JsonRecord {
  const from = unitStart(all, splits); // the days before it are in an old share unit (scripts/metrics/unit.ts)
  const days = from ? all.slice(from) : all; // a horizon that starts before it is null, like one before the listing
  const last = days[days.length - 1];
  const empty = { perf1d: null, perf3d: null, perf1w: null, perfWtd: null, perf2w: null, perf20d: null, perf1m: null, perfMtd: null, perf40d: null, perf60d: null, perf1q: null, perfQtd: null, perf4m: null, perf6m: null, perf52w: null, perfYtd: null, perf1y: null, perf3y: null, perf5y: null, perf10y: null, ytd: null, tr1y: null, tr3y: null, tr5y: null, tr10y: null, cagr3y: null, cagr5y: null, cagr10y: null, siAnn: null };
  if (!last) return empty;
  // 1Y to 10Y: the last close on or before the same calendar date N years earlier (Feb 29 -> Feb 28), like the ETF benchmark block;
  // a 365.25-day year stepped one day too far back (ST10 of the 2026-12-09 review: AAPL perf1y 21.72 instead of 23.22)
  const at = (years: number) => anchorDay(days, minusMonths(last.date, 12 * years));
  const yearStart = anchorDay(days, `${Number(last.date.slice(0, 4)) - 1}-12-31`);
  const [d1, d3, d5, d10] = [at(1), at(3), at(5), at(10)];
  const weeks = (n: number) => anchorDay(days, minusDays(last.date, n * 7));
  const months = (n: number) => anchorDay(days, minusMonths(last.date, n));
  const toDate = (period: 'week' | 'month' | 'quarter') => anchorDay(days, periodEve(last.date, period));
  const short = {
    perf1d: tradingBack(days, 1), perf3d: tradingBack(days, 3), perf1w: tradingBack(days, 5), perfWtd: toDate('week'), perf2w: tradingBack(days, 10), perf20d: tradingBack(days, 20), perf1m: nearestDay(days, minusMonths(last.date, 1)), perfMtd: toDate('month'),
    perf40d: tradingBack(days, 40), perf60d: tradingBack(days, 60), perf1q: nearestDay(days, minusMonths(last.date, 3)), perfQtd: toDate('quarter'), perf4m: months(4), perf6m: months(6), perf52w: weeks(52),
  };
  const first = days[0];
  const spanYears = dayDiff(last.date, first.date) / 365.25;
  return {
    ...Object.fromEntries(Object.entries(short).map(([key, anchor]) => [key, pct(anchor?.close, last.close)])),
    perfYtd: pct(yearStart?.close, last.close), perf1y: pct(d1?.close, last.close), perf3y: pct(d3?.close, last.close), perf5y: pct(d5?.close, last.close), perf10y: pct(d10?.close, last.close),
    ytd: pct(yearStart?.adjClose, last.adjClose), tr1y: pct(d1?.adjClose, last.adjClose), tr3y: pct(d3?.adjClose, last.adjClose), tr5y: pct(d5?.adjClose, last.adjClose), tr10y: pct(d10?.adjClose, last.adjClose),
    cagr3y: cagr(d3?.adjClose, last.adjClose, 3), cagr5y: cagr(d5?.adjClose, last.adjClose, 5), cagr10y: cagr(d10?.adjClose, last.adjClose, 10),
    siAnn: !from && spanYears >= 1 ? cagr(first.adjClose, last.adjClose, spanYears) : null,
  };
}

export function dividendMetrics(dividends: ParsedChart['dividends'], price: number | null, lastDate: string, firstDate: string | null = null, days: ReadonlyArray<{ date: string; close: number }> = [], kept: AnnualDps[] = []): { metrics: JsonRecord; oneOffs: Array<{ date: string; amount: number }>; annual: Array<{ year: number; dps: number }> } {
  const byYear = new Map<number, number>();
  for (const d of dividends) byYear.set(Number(d.date.slice(0, 4)), (byYear.get(Number(d.date.slice(0, 4))) ?? 0) + d.amount);
  // the years of a spliced chart that Yahoo no longer sends (keptAnnualDps); the year its chart starts in may miss its first payments
  for (const { year, dps } of kept) byYear.set(year, Math.max(dps, byYear.get(year) ?? 0));
  const lastYear = Number(lastDate.slice(0, 4));
  const complete = lastYear - 1; // the current calendar year is partial
  const dps = (y: number) => (byYear.has(y) ? byYear.get(y)! : null);
  const growth = (back: number): number | null => {
    const a = dps(complete);
    const b = dps(complete - back);
    if (a === null || b === null || b <= 0) return null;
    return rounded((back === 1 ? a / b - 1 : (a / b) ** (1 / back) - 1) * 100);
  };
  // the last N regular payments, one-off specials out, a cut at its new level (scripts/metrics/dividends.ts forwardDividend, Q34 a)
  // and without the payouts of capital of a payer with no regular dividend yet (splitOneOffs; needs the closes)
  const { payouts, oneOffs } = splitOneOffs(dividends, days, lastDate, firstDate);
  const forward = forwardDividend(payouts.length ? dividends.filter((d) => !payouts.some((p) => p.date === d.date)) : dividends, lastDate, firstDate);
  const yearAgo = minusMonths(lastDate, 12);
  const oneOff12M = oneOffs.filter((d) => d.date > yearAgo && d.date <= lastDate).reduce((sum, d) => sum + d.amount, 0);
  // more than the price of the share in a year is no yearly rate but a payout of the capital or an amount restated for later
  // reverse splits (GMEX: 8618.4 a share at a price of 0.47): neither the rate nor the yield is known
  const known = !price || forward.rate <= price;
  const ttm = known ? forward.rate : 0;
  // 30 complete calendar years and the current partial one (owner answer N20): the streak can reach 29
  const annual = Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]).filter(([year]) => year > complete - ANNUAL_DPS_YEARS).map(([year, v]) => ({ year, dps: round(v, 4) }));
  return {
    metrics: {
      dividendYield: price && known ? (ttm > 0 ? rounded((ttm / price) * 100) : 0) : null, // no payments in the last year is an honest 0
      dividendRate: ttm > 0 ? rounded(ttm, 4) : null,
      oneOffDividends12M: oneOff12M > 0 ? rounded(oneOff12M, 4) : null, // paid on top of dividendRate, never in the yield
      dividendGrowth: growth(1), dividendGrowth3y: growth(3), dividendGrowth5y: growth(5),
      ...dividendHistory(annual, lastDate), // streak of yearly increases, the 10 and 5 year cut flags and the years behind them (scripts/metrics/dividends.ts)
      dividendIrregular: dividendIrregular(annual, lastDate), // a year without payments between paying years in the last 6 calendar years
      paymentsPerYear: forward.paymentsPerYear, payFrequency: forward.payFrequency, // the regular payments summed and weekly, monthly, quarterly ... (benchmark plan 3.2)
    },
    annual, oneOffs,
  };
}

// ---------------------------------------------------------------------------
// Yahoo quoteSummary (cookie + crumb)

type YahooSession = { cookie: string; crumb: string } | null;
let yahooSession: Promise<YahooSession> | null = null;

async function openYahooSession(config: UpdaterConfig): Promise<YahooSession> {
  try {
    await paceRequests(YAHOO_COOKIE_URL);
    const home = await fetch(YAHOO_COOKIE_URL, { headers: { 'User-Agent': BROWSER_UA }, redirect: 'manual', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    const cookie = (home.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    if (!cookie) throw new Error('no cookie');
    const crumb = (await fetchText(YAHOO_CRUMB_URL, '[ yahoo     ] crumb', config, { 'User-Agent': BROWSER_UA, Cookie: cookie })).trim();
    if (!crumb || /[<{\s]/.test(crumb)) throw new Error('invalid crumb');
    return { cookie, crumb };
  } catch (error) {
    note(`[ yahoo     ] session unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
let yahooSessionRetryAt = 0;
const YAHOO_SESSION_RETRY_MS = 5 * 60_000;
/** A failed session is retried after YAHOO_SESSION_RETRY_MS instead of being cached as null for the whole run. */
const getYahooSession = async (config: UpdaterConfig): Promise<YahooSession> => {
  if (!yahooSession && Date.now() < yahooSessionRetryAt) return null;
  if (!yahooSession) {
    yahooSession = openYahooSession(config).then((session) => {
      if (!session) { yahooSession = null; yahooSessionRetryAt = Date.now() + YAHOO_SESSION_RETRY_MS; }
      return session;
    });
  }
  return yahooSession;
};

export type Snapshot = {
  quoteType: string; name: string; sector: string | null; industry: string | null; currency: string; financialCurrency: string;
  country?: string | null; // assetProfile.country: the issuer's country (plan 1.1)
  marketCap: number | null; enterpriseValue: number | null; sharesOutstanding: number | null; beta: number | null;
  pe: number | null; forwardPe: number | null; ps: number | null; forwardRevenue: number | null; evEbitda: number | null; pb: number | null;
  freeCashflow: number | null; ebitda: number | null;
  totalRevenue?: number | null; // TTM revenue (financialData.totalRevenue): the scale check of the SEC layer
  estimates?: Estimates | null; // earningsTrend: EPS consensus, expected growth and revisions (plan 1.4)
  epsCurrency?: string | null; // currency of the next year EPS estimate (earningsTrend +1y)
  forwardEps?: number | null; // Yahoo's own conversion of that estimate, only used to confirm ours
};

/** Yahoo's beta, null when no stock can have it (ELOX -162238.88, MDXH -517832.9; the largest believable one of the feed is 15.8) */
const BETA_LIMIT = 20;
const plausibleBeta = (value: unknown): number | null => {
  const beta = numberOrNull(value);
  return beta !== null && Math.abs(beta) <= BETA_LIMIT ? beta : null;
};

export function parseSummary(payload: JsonRecord): Snapshot {
  const r = payload?.quoteSummary?.result?.[0];
  if (!r) throw new Error('Yahoo quoteSummary returned no result');
  const price = r.price ?? {};
  const sd = r.summaryDetail ?? {};
  const ks = r.defaultKeyStatistics ?? {};
  const fd = r.financialData ?? {};
  const trend = (r.earningsTrend?.trend ?? []).find((t: JsonRecord) => t.period === '+1y');
  return {
    quoteType: String(price.quoteType ?? ''), name: String(price.longName ?? price.shortName ?? ''),
    sector: r.assetProfile?.sector ?? null, industry: r.assetProfile?.industry ?? null, country: r.assetProfile?.country ?? null,
    currency: String(price.currency ?? ''), financialCurrency: String(fd.financialCurrency ?? price.currency ?? ''),
    marketCap: numberOrNull(price.marketCap) ?? numberOrNull(sd.marketCap), enterpriseValue: numberOrNull(ks.enterpriseValue),
    sharesOutstanding: numberOrNull(ks.sharesOutstanding), beta: plausibleBeta(sd.beta) ?? plausibleBeta(ks.beta),
    pe: numberOrNull(sd.trailingPE), forwardPe: numberOrNull(ks.forwardPE) ?? numberOrNull(sd.forwardPE), ps: numberOrNull(sd.priceToSalesTrailing12Months),
    forwardRevenue: numberOrNull(trend?.revenueEstimate?.avg), evEbitda: numberOrNull(ks.enterpriseToEbitda), pb: numberOrNull(ks.priceToBook),
    freeCashflow: numberOrNull(fd.freeCashflow), ebitda: numberOrNull(fd.ebitda),
    totalRevenue: numberOrNull(fd.totalRevenue),
    estimates: parseEstimates(r),
    epsCurrency: trend?.earningsEstimate?.earningsCurrency ?? null, forwardEps: numberOrNull(ks.forwardEps),
  };
}

async function fetchSummary(ticker: string, config: UpdaterConfig): Promise<Snapshot | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const session = await getYahooSession(config);
    if (!session) return null;
    const modules = 'price,summaryDetail,defaultKeyStatistics,financialData,earningsTrend,assetProfile';
    try {
      const payload = await fetchJson(`${YAHOO_SUMMARY_URL}/${encodeURIComponent(ticker)}?modules=${modules}&crumb=${encodeURIComponent(session.crumb)}`, `[ summary   ] ${ticker}`, config, { 'User-Agent': BROWSER_UA, Cookie: session.cookie });
      return parseSummary(payload);
    } catch (error) {
      if (attempt === 0 && /401|Invalid Crumb/i.test(String(error))) { yahooSession = null; continue; } // refresh the session once
      throw error;
    }
  }
  return null;
}

/** A price in USD and a report in another currency: Yahoo's own multiples mix the two */
const mixesCurrencies = (s: Snapshot): boolean => s.currency === 'USD' && !!s.financialCurrency && s.financialCurrency !== 'USD';

/** The forward P/E of such a company from the analysts' estimate at the market rate of `date`; a failed rate download keeps the published value */
async function foreignForward(ticker: string, s: Snapshot, price: number, date: string, published: number | null, config: UpdaterConfig): Promise<number | null> {
  const eps = s.estimates?.epsNextYear ?? null;
  if (!s.epsCurrency || eps === null || eps <= 0) return null;
  try {
    const rate = s.epsCurrency === 'USD' ? 1 : rateAt((await fxSeries(s.epsCurrency, config)).points, date);
    return foreignForwardPe(price, eps, rate, s.forwardEps ?? null);
  } catch (error) {
    note(`[ fx        ] ${ticker}: ${error instanceof Error ? error.message : String(error)} - keeping the published forward P/E`);
    return published;
  }
}

/** The last 12 months of an annual-only filer; a failed request keeps the published block, its age is judged by the reader */
async function fetchYahooTtm(ticker: string, s: Snapshot, published: YahooTtm | null, config: UpdaterConfig): Promise<YahooTtm | null> {
  const now = Math.floor(Date.now() / 1000);
  const query = new URLSearchParams({ type: YAHOO_TTM_TYPES.join(','), period1: String(now - 2 * 366 * 86_400), period2: String(now + 86_400) });
  try {
    return parseYahooTtm(await fetchJson(`${YAHOO_TIMESERIES_URL}/${encodeURIComponent(ticker)}?${query}`, `[ yahoo ttm ] ${ticker}`, config, { 'User-Agent': BROWSER_UA }), s.totalRevenue, s.financialCurrency);
  } catch (error) {
    note(`[ yahoo ttm ] ${ticker}: ${error instanceof Error ? error.message : String(error)} - keeping the published amounts`);
    return published;
  }
}

/** Valuation multiples from the Yahoo snapshot; anything mixing a USD price with non-USD financials is dropped (ADRs). */
export function valuationMetrics(s: Snapshot): JsonRecord {
  const sameCurrency = !s.currency || !s.financialCurrency || s.currency === s.financialCurrency;
  const cap = s.marketCap;
  const positive = (v: number | null) => (v !== null && v > 0 ? v : null);
  return {
    marketCap: cap,
    enterpriseValue: sameCurrency ? s.enterpriseValue : null,
    pe: sameCurrency ? rounded(positive(s.pe)) : null,
    forwardPe: sameCurrency ? rounded(positive(s.forwardPe)) : null,
    ps: sameCurrency ? rounded(positive(s.ps)) : null,
    forwardPs: sameCurrency && cap && positive(s.forwardRevenue) ? rounded(cap / s.forwardRevenue!) : null,
    pFcf: sameCurrency && cap && positive(s.freeCashflow) ? rounded(cap / s.freeCashflow!) : null,
    evEbitda: sameCurrency ? rounded(positive(s.evEbitda)) : null,
    fcfToEbitda: s.freeCashflow !== null && positive(s.ebitda) ? rounded((s.freeCashflow / s.ebitda!) * 100) : null,
    pb: sameCurrency ? rounded(positive(s.pb)) : null,
    beta: rounded(s.beta),
    sharesOutstanding: s.sharesOutstanding,
  };
}

// ---------------------------------------------------------------------------
// files

export function samePublishedContent(previous: string, value: unknown): boolean {
  const strip = (item: unknown): unknown => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const { generatedAt, savedAt, ...rest } = item as Record<string, unknown>;
    return rest;
  };
  try { return JSON.stringify(strip(JSON.parse(previous))) === JSON.stringify(strip(value)); } catch { return false; }
}

/**
 * Yahoo's adjusted close moves in its 4th decimal between two requests of the same day (KO, 2026-12-25: 26 rows by 0.0001),
 * so a history page is the published one when only Adj Close differs, in every row by no more than that. Everything else
 * (dates, Close, Volume, the rows) must be equal; a dividend or a split moves Adj Close far more and is written.
 */
export const ADJ_CLOSE_TOLERANCE = { absolute: 0.00015, relative: 0.000002 };
export function sameHistoryPage(previous: string, value: unknown): boolean {
  try {
    const old = JSON.parse(previous) as { rows: Array<Record<string, string>> };
    const fresh = value as { rows: Array<Record<string, string>> };
    const rows = fresh.rows.map((row, i) => {
      const was = old.rows[i]?.['Adj Close'];
      const a = Number(was || NaN), b = Number(row['Adj Close'] || NaN);
      return Math.abs(a - b) <= Math.max(ADJ_CLOSE_TOLERANCE.absolute, Math.abs(a) * ADJ_CLOSE_TOLERANCE.relative) ? { ...row, 'Adj Close': was } : row;
    });
    return samePublishedContent(previous, { ...fresh, rows });
  } catch { return false; }
}

/** The text of index.json: slimIndex() of the full rows (no null, no constant value), one company per line. */
export const slimIndexText = (doc: JsonRecord): string => compactIndexText(slimIndex(doc));

/** One top-level entry per line: the index stays diff-friendly in git without the indentation that is 30% of its bytes. */
export function compactIndexText(value: unknown): string {
  const doc = value as Record<string, unknown>;
  const lines: string[] = [];
  for (const [key, item] of Object.entries(doc)) {
    if (key === 'companies' && Array.isArray(item)) lines.push(`${JSON.stringify(key)}: [\n${item.map((row) => JSON.stringify(row)).join(',\n')}\n]`);
    else lines.push(`${JSON.stringify(key)}: ${JSON.stringify(item)}`);
  }
  return `{\n${lines.join(',\n')}\n}\n`;
}

/** meta.json: indented like JSON.stringify(v, null, 2), but an array of plain values stays on one line (the SEC series are arrays by field) */
export function metaText(value: unknown): string {
  const plain = (v: unknown) => v === null || typeof v !== 'object';
  const render = (v: unknown, pad: string): string | undefined => {
    if (v === undefined || typeof v === 'function') return undefined;
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every(plain)) return JSON.stringify(v);
      return `[\n${v.map((item) => `${pad}  ${render(item, `${pad}  `) ?? 'null'}`).join(',\n')}\n${pad}]`;
    }
    const lines: string[] = [];
    for (const [k, item] of Object.entries(v as JsonRecord)) {
      const text = render(item, `${pad}  `);
      if (text !== undefined) lines.push(`${pad}  ${JSON.stringify(k)}: ${text}`);
    }
    return lines.length ? `{\n${lines.join(',\n')}\n${pad}}` : '{}';
  };
  return `${render(value, '') ?? 'null'}\n`;
}

async function writeIfChanged(file: URL, value: unknown, format: (value: unknown) => string = (v) => `${JSON.stringify(v, null, 2)}\n`, same = samePublishedContent): Promise<boolean> {
  const text = format(value);
  try {
    const previous = await readFile(file, 'utf8');
    if (previous === text || same(previous, value)) return false;
  } catch { /* new file */ }
  await mkdir(new URL('.', file), { recursive: true });
  const tmp = new URL(`${file.pathname.split('/').pop()}.tmp`, file);
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, file);
  return true;
}

/** The tickers stamped under HOLD_MS ago (a clock up to 5 minutes ahead is fine); no or an unreadable file is none. */
export async function heldTickers(now: Date = new Date()): Promise<Set<string>> {
  return new Set(youngStamps(await readJson(new URL(HOLD_FILE, API_ROOT)).catch(() => null), now));
}

/** The tickers of a tradingview.json whose stamp still holds them */
function youngStamps(doc: JsonRecord | null, now: Date): string[] {
  const young = (stamp: unknown): boolean => { const age = now.getTime() - Date.parse(String(stamp)); return age >= -5 * 60_000 && age < HOLD_MS; };
  return Object.entries((doc?.tickers ?? {}) as JsonRecord).filter(([, stamp]) => young(stamp)).map(([ticker]) => ticker);
}

/**
 * A run that started before a `--publish` from TradingView still holds the older data of those tickers: the company folder,
 * the index row, the ranges and candles entries and the stamps of every held ticker are taken from the published commit
 * `ref` into the feed folder `dir`. Returns the tickers taken.
 */
export function takeHeld(dir: string, ref: string, cwd: string = fileURLToPath(new URL('../', SCRIPTS_DIR)), now: Date = new Date()): string[] {
  const git = (args: string[]): string | null => {
    const out = spawnSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 });
    return out.status === 0 ? String(out.stdout ?? '') : null;
  };
  const parse = (text: string | null): JsonRecord | null => { try { return text === null ? null : JSON.parse(text) as JsonRecord; } catch { return null; } };
  const theirs = (file: string) => parse(git(['show', `${ref}:api/stocks/${file}`]));
  const ours = (file: string) => { try { return parse(readFileSync(join(dir, file), 'utf8')); } catch { return null; } };
  const stamps = theirs(HOLD_FILE);
  const held = youngStamps(stamps, now).filter((ticker) => RESTORE_TICKER.test(ticker)).sort();
  const index = fullIndex(ours('index.json'));
  const published: JsonRecord[] = fullIndex(theirs('index.json'))?.companies ?? [];
  if (!held.length || !index || !Array.isArray(index.companies)) return [];
  const rows = new Map<string, JsonRecord>(index.companies.map((row: JsonRecord) => [String(row.ticker), row]));
  const taken: string[] = [];
  const tmp = `${dir.replace(/\/+$/, '')}.held`;
  try {
    for (const ticker of held) {
      const row = published.find((entry) => entry.ticker === ticker);
      if (!row) continue;
      const folder = `api/stocks/companies/${ticker}`;
      rmSync(tmp, { recursive: true, force: true });
      mkdirSync(tmp, { recursive: true });
      const tar = join(tmp, 'held.tar');
      if (git(['archive', '--format=tar', '-o', tar, ref, folder]) === null || spawnSync('tar', ['-xf', tar, '-C', tmp]).status !== 0) throw new Error(`--publish: cannot take ${folder} from ${PAGES_BRANCH}`);
      rmSync(join(dir, 'companies', ticker), { recursive: true, force: true });
      mkdirSync(join(dir, 'companies'), { recursive: true });
      renameSync(join(tmp, folder), join(dir, 'companies', ticker));
      rows.set(ticker, row);
      taken.push(ticker);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  if (!taken.length) return [];
  index.companies = Array.from(rows.values()).sort((a, b) => String(a.ticker).localeCompare(String(b.ticker)));
  writeFileSync(join(dir, 'index.json'), slimIndexText(index));
  for (const [file, key, text] of [[RANGES_FILE, 'ranges', rangesText], [CANDLES_FILE, 'candles', candlesText]] as const) {
    const doc = ours(file);
    const entries = theirs(file)?.[key];
    if (!doc?.[key] || !entries) continue;
    for (const ticker of taken) if (entries[ticker] !== undefined) doc[key][ticker] = entries[ticker];
    writeFileSync(join(dir, file), text(doc));
  }
  const own = ours(HOLD_FILE);
  writeFileSync(join(dir, HOLD_FILE), `${JSON.stringify({ ...stamps, tickers: { ...own?.tickers, ...stamps?.tickers } })}\n`);
  return taken;
}

async function readJson(file: URL): Promise<JsonRecord | null> {
  try { return JSON.parse(await readFile(file, 'utf8')) as JsonRecord; } catch { return null; }
}

/** index.json with the full rows (expandIndex), whichever form the file has; null when there is none */
const fullIndex = (doc: JsonRecord | null): JsonRecord | null => (doc ? expandIndex(doc) as JsonRecord : null);
const readIndexFile = async (): Promise<JsonRecord | null> => fullIndex(await readJson(indexFile()));

/** Version of the feed layout in index.json and every meta.json; the feed only ever gains fields (plan 0, 1.8) */
export const FEED_SCHEMA_VERSION = 1;
// fundamentalsAsOf: end of the latest fiscal year of the annual rows; ttmAsOf: end of the latest quarter behind the TTM metrics
const ROW_KEYS = ['ticker', 'name', 'exchange', 'sector', 'industry', 'cik', 'currency', 'financialCurrency', 'dataFile', 'price', 'asOfDate', 'valuationAsOf', 'fundamentalsAsOf', 'ttmAsOf', 'fundamentalsBasis', 'metrics'];
export const rowFromMeta = (meta: JsonRecord): JsonRecord => Object.fromEntries(ROW_KEYS.map((k) => [k, meta[k] ?? null]));

const METRIC_KEYS = [
  'marketCap', 'enterpriseValue', 'price', 'week52High', 'week52Low', 'range52w', 'beta', 'sharesOutstanding',
  'pe', 'forwardPe', 'ps', 'forwardPs', 'pFcf', 'evEbitda', 'fcfToEbitda', 'pb',
  'dividendYield', 'dividendRate', 'dividendGrowth', 'dividendGrowth3y', 'dividendGrowth5y', ...DIVIDEND_HISTORY_KEYS, ...DIVIDEND_REGULARITY_KEYS, ...DIVIDEND_FREQUENCY_KEYS, ...ONE_OFF_DIVIDEND_KEYS, 'payoutRatio', 'fcfPayout',
  'currentRatio', 'quickRatio', 'debtToEquity', 'netDebtToEbitda', 'roic',
  ...['revenue', 'eps', 'fcf', 'ebitda', 'capex', 'assets', 'debt'].flatMap((n) => [`${n}Growth`, `${n}Growth3y`, `${n}Growth5y`]),
  'netMargin', 'grossMargin', 'ebitdaMargin', 'fcfMargin',
  ...['netMargin', 'grossMargin', 'ebitdaMargin', 'fcfMargin'].flatMap((n) => [`${n}Delta`, `${n}Delta3y`]),
  'perf1d', 'perf3d', 'perf1w', 'perfWtd', 'perf2w', 'perf20d', 'perf1m', 'perfMtd', 'perf40d', 'perf60d', 'perf1q', 'perfQtd', 'perf4m', 'perf6m', 'perf52w',
  'perfYtd', 'perf1y', 'perf3y', 'perf5y', 'perf10y', 'ytd', 'tr1y', 'tr3y', 'tr5y', 'tr10y', 'cagr3y', 'cagr5y', 'cagr10y', 'siAnn',
  // price and swing metrics (scripts/metrics/swing.ts): split-adjusted, not dividend-adjusted daily closes of the Yahoo chart
  'pctFrom52wHigh', 'athPrice', 'athDate', 'athBasis', 'pctFromAth', 'volatility1y', 'sigmaFromMean60d', 'high60d', 'low60d',
  // SEC quarters and TTM (scripts/metrics/fundamentals.ts, plan 1.5 and 1.7), absolute TTM amounts in USD (owner answer N38)
  ...FUNDAMENTAL_METRIC_KEYS, ...TTM_AMOUNT_KEYS,
  // own valuation: yields and share-based compensation (scripts/metrics/valuation.ts, audit 2026-12-05)
  ...OWN_VALUATION_KEYS, ...IMPLIED_GROWTH_KEYS, ...LEASE_TAX_KEYS, ...SECTOR_VALUATION_KEYS,
  // Yahoo earningsTrend and the two PEGs (scripts/metrics/estimates.ts), own 5-year history (scripts/metrics/history.ts)
  ...ESTIMATE_METRIC_KEYS, ...HISTORY_METRIC_KEYS, ...OWN_HISTORY_METRIC_KEYS, ...COMPOUNDER_METRIC_KEYS,
  // foreign issuers (plan 1.1 and 1.3): Yahoo country, the ADR flag and an annual-only TTM
  'isAdr', 'country', 'ttmIsAnnual',
] as const;

/** Every key of a published `metrics` object, in order: the screener registry must describe each one (src/core/metrics). */
export const STOCK_METRIC_KEYS: readonly string[] = [...METRIC_KEYS, 'returnsBasis', 'performanceAsOf'];

export const RETURNS_BASIS = 'Yahoo chart API: performance from unadjusted closes (D windows, 1W (5 daily candles) and 2W (10) count daily candles; 1M and 1Q take the candle closest to the same day 1 and 3 months earlier; WTD, MTD, QTD and YTD start at the last close before the current calendar week, month, quarter or year; 4M, 6M and 52W (364 days) are calendar windows anchored on the last close on or before the target date; 1Y, 3Y, 5Y and 10Y anchor on the last close on or before the same calendar date 1, 3, 5 and 10 years earlier), total return and CAGR from dividend- and split-adjusted closes on the same anchors (an adjusted close of 0 or below gives no return); price is the last close, or the Yahoo regularMarketPrice of that same day';
function foreignBasis(taxonomy: string, yahoo: boolean): string {
  return `SEC EDGAR XBRL ${taxonomy} facts of the annual 20-F or 40-F report${yahoo ? ' with gaps filled from Yahoo fundamentals-timeseries' : ''}, in the reporting currency; growth and margins in that currency, amounts and multiples over market cap in USD at Yahoo FX rates (balance sheet at the period-end rate, flows at the period average)`;
}
export const FUNDAMENTALS_BASIS = {
  sec: 'SEC EDGAR XBRL annual 10-K facts; valuation multiples from the Yahoo quoteSummary TTM snapshot',
  'sec+yahoo': 'SEC EDGAR XBRL annual 10-K facts with gaps filled from Yahoo fundamentals-timeseries; valuation multiples from the Yahoo quoteSummary TTM snapshot',
  yahoo: 'Yahoo fundamentals-timeseries annual statements (no usable SEC history); valuation multiples from the Yahoo quoteSummary TTM snapshot',
  'sec-ifrs': foreignBasis('ifrs-full', false),
  'sec-ifrs+yahoo': foreignBasis('ifrs-full', true),
  'sec-foreign': foreignBasis('us-gaap', false),
  'sec-foreign+yahoo': foreignBasis('us-gaap', true),
} as const;
export type FundamentalsSource = keyof typeof FUNDAMENTALS_BASIS;

/** A kept row published before a metric key existed gets that key as null, in METRIC_KEYS order: every row has the same key set */
export function withMetricKeys(row: JsonRecord): JsonRecord {
  const m = row.metrics;
  if (!m || typeof m !== 'object' || METRIC_KEYS.every((key) => key in m)) return row;
  const metrics: JsonRecord = {};
  for (const key of METRIC_KEYS) metrics[key] = m[key] === undefined ? null : m[key];
  for (const key of Object.keys(m)) if (!(key in metrics)) metrics[key] = m[key];
  return { ...row, metrics };
}

/** SEC TTM revenue against the Yahoo snapshot revenue (plan 1.8): more than 20% apart is reported in the log and the step summary */
export const SCALE_TOLERANCE_PCT = 20;
/**
 * Only a ratio beyond this factor (SEC / Yahoo above 5 or below 1/5) is a unit or scale error (×1000, ×1e6, a value in thousands)
 * and withholds the new SEC values. Revenue definitions alone move the two apart by far more than 20% (2026-11-12 full run: 324
 * stocks, COF 78%, URI 77%, IBKR 60%, AXP 40%), and withholding them left a new stock without any SEC fundamentals. A revenue far
 * below Yahoo's is a scale error only when book equity does not agree with Yahoo's (bookRatio): 45 regional banks were withheld on
 * 2026-12-09 for tagging only their ASC 606 fee income as revenue
 */
export const SCALE_ERROR_RATIO = 5;
/**
 * An annual-only TTM (20-F filers) is the last fiscal year, Yahoo's revenue is a real TTM: growth alone moves them apart, so the
 * tolerance is wider; a scale error (×1000) still fails
 */
export const SCALE_TOLERANCE_ANNUAL_PCT = 50;
/**
 * SEC book equity over Yahoo's (market cap / price to book). A unit or scale error multiplies every amount of a filing, a
 * revenue definition only the revenue: the witness of scaleCheck. null without a positive value on each side
 */
export function bookRatio(secEquity: unknown, marketCap: unknown, priceToBook: unknown): number | null {
  if (typeof secEquity !== 'number' || typeof marketCap !== 'number' || typeof priceToBook !== 'number') return null;
  if (!(secEquity > 0) || !(marketCap > 0) || !(priceToBook > 0)) return null;
  return round(secEquity / (marketCap / priceToBook));
}
/** ok: within the reporting tolerance; scaleError: the ratio looks like a unit or scale error, the only case that withholds SEC values */
export function scaleCheck(secRevenue: unknown, yahooRevenue: unknown, tolerancePct = SCALE_TOLERANCE_PCT, book: number | null = null): { ok: boolean; diffPct: number; scaleError: boolean; bookRatio?: number } | null {
  if (typeof secRevenue !== 'number' || typeof yahooRevenue !== 'number' || !(secRevenue > 0) || !(yahooRevenue > 0)) return null;
  const diffPct = round((Math.abs(secRevenue - yahooRevenue) / yahooRevenue) * 100);
  const ratio = secRevenue / yahooRevenue;
  const beyond = (r: number) => r > SCALE_ERROR_RATIO || r < 1 / SCALE_ERROR_RATIO;
  // only a revenue far BELOW Yahoo's can be a definition (a bank's fee income); far above stays a scale error
  if (!(ratio < 1 / SCALE_ERROR_RATIO) || book === null) return { ok: diffPct <= tolerancePct, diffPct, scaleError: beyond(ratio) };
  return { ok: diffPct <= tolerancePct, diffPct, scaleError: beyond(book), bookRatio: book };
}

export function completeMetrics(parts: JsonRecord, performanceAsOf: string | null): JsonRecord {
  const out: JsonRecord = {};
  for (const key of METRIC_KEYS) out[key] = parts[key] === undefined ? null : parts[key];
  out.returnsBasis = RETURNS_BASIS;
  out.performanceAsOf = performanceAsOf;
  return out;
}

// ---------------------------------------------------------------------------
// foreign issuers (plan 1.3): FX series per currency and run, the age limit of an annual-only SEC layer

const FX_CHART_FROM = 946_684_800; // 2000-01-01
let fxCache = new Map<string, Promise<FxSeries>>();

async function loadFx(currency: string, config: UpdaterConfig): Promise<FxSeries> {
  const { direct, inverse } = fxPairs(currency);
  const query = new URLSearchParams({ period1: String(FX_CHART_FROM), period2: String(Math.floor(Date.now() / 1000) + 86_400), interval: '1d' });
  const days = async (pair: string) => parseChart(await fetchJson(`${YAHOO_CHART_URL}/${encodeURIComponent(pair)}?${query}`, `[ fx        ] ${pair}`, config, { 'User-Agent': BROWSER_UA })).days;
  try {
    const direct1 = await days(direct);
    if (direct1.length) return { currency, pair: direct, inverted: false, points: fxPoints(direct1, false) };
  } catch (error) { note(`[ fx        ] ${direct}: ${error instanceof Error ? error.message : String(error)} - trying ${inverse}`); }
  const inverse1 = await days(inverse);
  if (!inverse1.length) throw new Error(`no Yahoo FX series for ${currency} (${direct}, ${inverse})`);
  return { currency, pair: inverse, inverted: true, points: fxPoints(inverse1, true) };
}

/** The USD-per-unit series of a currency, loaded once per run (every issuer of that currency shares it) */
export function fxSeries(currency: string, config: UpdaterConfig): Promise<FxSeries> {
  let cached = fxCache.get(currency);
  if (!cached) { cached = loadFx(currency, config); fxCache.set(currency, cached); }
  return cached;
}

/** A layer of a foreign issuer: a 20-F or 40-F annual report, or amounts in a currency other than USD */
export const isForeignLayer = (sec: SecFundamentals | null): sec is SecFundamentals =>
  !!sec && (sec.currency !== 'USD' || sec.annualForm === '20-F' || sec.annualForm === '40-F');

/** A foreign layer whose TTM ends more than this before the last close is stale (plan 1.2): the Yahoo fallback is fresher */
export const FOREIGN_STALE_DAYS = 456; // 15 months
export function staleForeignLayer(sec: SecFundamentals, asOf: string): boolean {
  const end = typeof sec.ttm?.end === 'string' ? sec.ttm.end : null;
  return !end || (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${end}T00:00:00Z`)) / DAY_MS > FOREIGN_STALE_DAYS;
}

const foreignSource = (sec: SecFundamentals, withYahoo: boolean): FundamentalsSource =>
  sec.taxonomy === 'ifrs-full' ? (withYahoo ? 'sec-ifrs+yahoo' : 'sec-ifrs') : (withYahoo ? 'sec-foreign+yahoo' : 'sec-foreign');

/** isAdr (plan 1.1): no source flags an ADR, so the flag is an issuer outside the US (Yahoo country) that files the annual 20-F */
export function adrFlag(country: string | null, annualForm: string | null): boolean | null {
  if (!country) return null;
  return country !== 'United States' && annualForm === '20-F';
}

// ---------------------------------------------------------------------------
// one company

const toCik = (cik: number) => String(cik).padStart(10, '0');

/**
 * Owner answer N36: an issuer whose TTM has no diluted EPS and no diluted shares in companyfacts (Visa reports both per share
 * class) gets the diluted shares of all classes from the XBRL instance of the filing behind its TTM (two EDGAR requests, only
 * for such issuers and only when the published layer does not carry them already). A failed download keeps the layer as is
 */
async function withAllClassShares(sec: SecFundamentals, facts: JsonRecord, cik: number, prev: SecFundamentals | null, ticker: string, config: UpdaterConfig): Promise<SecFundamentals> {
  let out = withClassShares(sec, publishedShares(prev));
  if (!needsClassShares(out)) return out;
  const accn = ttmAccession(facts, out, SEC_FORMS);
  if (!accn) return out;
  const folder = `${SEC_SITE}/Archives/edgar/data/${cik}/${accn.replace(/-/g, '')}`;
  try {
    const file = instanceFile(await fetchJson(`${folder}/index.json`, `[ sec       ] ${ticker} filing index`, config));
    if (!file) return out;
    out = withClassShares(out, parseInstanceShares(await fetchText(`${folder}/${file}`, `[ sec       ] ${ticker} instance`, config)));
  } catch (error) { note(`[ sec       ] ${ticker}: share classes: ${error instanceof Error ? error.message : String(error)}`); }
  return out;
}

/**
 * The facts of a registrant that continues another one under a new CIK, with the predecessor's facts under them
 * (scripts/sec/predecessor.ts). A candidate costs one companyfacts request once: the verdict is kept in `fundamentals.lineage`.
 * A known predecessor is read on every run (its history is not in the successor's facts); when that fails the run fails for
 * this stock like any failed SEC download and the published fundamentals stay
 */
async function withPredecessorFacts(facts: JsonRecord, listing: Listing, prevMeta: JsonRecord | null, config: UpdaterConfig): Promise<{ facts: JsonRecord; lineage: Lineage }> {
  const sameRegistrant = prevMeta?.cik === listing.cik;
  const lineage = lineageOf(sameRegistrant ? prevMeta?.fundamentals?.lineage : null);
  const read = (cik: number) => fetchJson(`${SEC_FACTS_URL}/CIK${toCik(cik)}.json`, `[ sec       ] ${listing.ticker} predecessor CIK ${cik}`, config);
  let out = facts;
  for (const cik of lineage.predecessors) out = mergeFacts(await read(cik), out);
  for (const cik of predecessorCandidates(facts, listing.cik, prevMeta?.cik, lineage, SEC_FORMS, SEC_ANNUAL_FORMS)) {
    let earlier: JsonRecord | null = null;
    try { earlier = await read(cik); } catch (error) {
      // no companyfacts under that number: a filing agent, not a registrant; any other failure is asked again next run
      if (/: 404 /.test(String(error))) lineage.rejected.push(cik);
      continue;
    }
    if (continuesFrom(facts, earlier)) {
      lineage.predecessors.push(cik);
      out = mergeFacts(earlier, out);
      note(`[ sec       ] ${listing.ticker}: continues CIK ${cik}, its facts are read as this registrant's history`);
    } else lineage.rejected.push(cik);
  }
  return { facts: out, lineage };
}

/**
 * Instance reads of this run over all companies (reset by run). `left`: reads still allowed (MISSING_FILINGS.perRun), a failed read
 * gives its place back, so failures at the head of the queue never keep the rest of it waiting; `failed` has the same limit of its
 * own (EDGAR refusing every request must not cost four of them per company); `waiting`: missing reports not read in this run
 */
const newInstanceReads = () => ({ left: MISSING_FILINGS.perRun as number, read: 0, failed: 0, waiting: 0 });
let instanceReads = newInstanceReads();

/**
 * The facts with the periodic reports companyfacts does not carry, read from their own instance documents
 * (scripts/sec/filings.ts), and the SEC layer parsed from them. The reports kept in `fundamentals.filings` are merged first; only
 * when that layer still looks behind: one submissions request, then two requests for each missing report that needs a read
 * (`needsRead`: never read, or read empty long enough ago), at most MISSING_FILINGS.perCompany for this company and
 * MISSING_FILINGS.perRun successful ones in the run. A failed download changes nothing: the kept reports stay and the rest is asked again on the
 * next run
 */
async function withMissingFilings(facts: JsonRecord, cik: number, kept: unknown, today: string, splits: Split[], ticker: string, config: UpdaterConfig): Promise<{ facts: JsonRecord; filings: Record<string, StoredFiling>; sec: SecFundamentals | null }> {
  const have = factAccessions(facts);
  const filings: Record<string, StoredFiling> = {};
  const stored = (kept && typeof kept === 'object' ? kept : {}) as Record<string, StoredFiling>;
  Object.keys(stored).forEach((accn) => { if (!have[accn] && stored[accn] && Array.isArray(stored[accn].facts)) filings[accn] = stored[accn]; });
  const merged = (): JsonRecord => {
    let out = facts;
    Object.keys(filings).sort((a, b) => filings[a].filed.localeCompare(filings[b].filed) || a.localeCompare(b)).forEach((accn) => { out = mergeFacts(out, unpackFacts(accn, filings[accn])); });
    return out;
  };
  let out = merged();
  let sec = parseCompanyFacts(out, { splits });
  if (!looksBehind(sec, today)) return { facts: out, filings, sec };
  let added = false;
  try {
    const missing = missingFilings(await fetchJson(`${SEC_SUBMISSIONS_URL}/CIK${toCik(cik)}.json`, `[ sec       ] ${ticker} submissions`, config), facts, SEC_FORMS, today);
    const due = missing.filter((filing) => needsRead(filings[filing.accn], today));
    instanceReads.waiting += due.length;
    for (const filing of due.slice(0, MISSING_FILINGS.perCompany)) {
      if (instanceReads.left <= 0 || instanceReads.failed >= MISSING_FILINGS.perRun) { note(`[ sec       ] ${ticker}: ${filing.form} of ${filing.filed} is not in companyfacts, left for the next run (${MISSING_FILINGS.perRun} instance reads a run)`); break; }
      instanceReads.left -= 1; // taken before the download: the workers run side by side
      const folder = `${SEC_SITE}/Archives/edgar/data/${cik}/${filing.accn.replace(/-/g, '')}`;
      try {
        const file = instanceFile(await fetchJson(`${folder}/index.json`, `[ sec       ] ${ticker} filing index`, config));
        const rows = file ? instanceFacts(await fetchText(`${folder}/${file}`, `[ sec       ] ${ticker} instance`, config), cik) : [];
        filings[filing.accn] = { form: filing.form, filed: filing.filed, read: today, facts: rows };
        added = true;
        instanceReads.read += 1;
        instanceReads.waiting -= 1;
        note(`[ sec       ] ${ticker}: ${filing.form} of ${filing.filed} is not in companyfacts, ${rows.length} facts read from its instance`);
      } catch (error) {
        instanceReads.left += 1;
        instanceReads.failed += 1;
        note(`[ sec       ] ${ticker}: ${filing.form} of ${filing.filed}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  } catch (error) { note(`[ sec       ] ${ticker}: ${error instanceof Error ? error.message : String(error)}`); }
  if (added) { out = merged(); sec = parseCompanyFacts(out, { splits }); }
  return { facts: out, filings, sec };
}

/** The SEC downloads of withOwnCapex: a test gives its own */
type SecRequests = { json: (url: string, label: string) => Promise<JsonRecord>; text: (url: string, label: string) => Promise<string> };

/** Reports read for the capex under a company's own tag in this run (reset by run) */
const newCapexReads = () => ({ left: OWN_CAPEX.perRun as number, read: 0, failed: 0 });
let capexReads = newCapexReads();

/**
 * The facts with the capex a company reports under its own tag (scripts/sec/own-capex.ts), and the layer parsed from them. A company
 * whose layer lacks no capex asks nothing; the rest ask one submissions request and two for every report read, within
 * OWN_CAPEX.perCompany and perRun, and never again for a period no report fills. A failed download keeps what is there for the next run
 */
export async function withOwnCapex(facts: JsonRecord, sec: SecFundamentals | null, cik: number, kept: unknown, splits: Split[], ticker: string, get: SecRequests): Promise<{ facts: JsonRecord; own: OwnCapex | null; sec: SecFundamentals | null }> {
  const stored = kept as OwnCapex | null | undefined;
  const before: OwnCapex = stored?.reports && Array.isArray(stored.closed) ? stored : { reports: {}, closed: [] };
  let own = before;
  const layer = (): { facts: JsonRecord; sec: SecFundamentals | null } => {
    const out = withOwnTags(facts, own);
    return out === facts ? { facts, sec } : { facts: out, sec: parseCompanyFacts(out, { splits }) };
  };
  let done = layer();
  const ends = endsWithoutCapex(done.sec, facts, own);
  if (ends.length && capexReads.left > 0 && capexReads.failed < OWN_CAPEX.perRun) {
    try {
      const submissions = await get.json(`${SEC_SUBMISSIONS_URL}/CIK${toCik(cik)}.json`, `[ sec       ] ${ticker} submissions`);
      const list = periodicFilings(submissions, SEC_FORMS);
      for (const page of olderPages(submissions, lastKnownCapex(facts) ?? '')) list.push(...periodicFilings({ filings: { recent: await get.json(`${SEC_SUBMISSIONS_URL}/${page}`, `[ sec       ] ${ticker} older submissions`) } }, SEC_FORMS));
      let due = nextReport(list, ends, facts, own);
      for (let i = 0; due && i < OWN_CAPEX.perCompany && capexReads.left > 0; i += 1) {
        capexReads.left -= 1;
        const folder = `${SEC_SITE}/Archives/edgar/data/${cik}/${due.accn.replace(/-/g, '')}`;
        const file = instanceFile(await get.json(`${folder}/index.json`, `[ sec       ] ${ticker} filing index`).catch((error) => { capexReads.left += 1; throw error; })); // a failure gives its place back
        const known = provenOwnTags(facts, own).length > 0;
        own = addReport(own, due, file ? await get.text(`${folder}/${file}`, `[ sec       ] ${ticker} instance`) : '', cik, facts);
        // the tag is proven only now: the periods given up before can be filled
        if (!known && provenOwnTags(facts, own).length) own = { ...own, closed: [] };
        capexReads.read += 1;
        note(`[ sec       ] ${ticker}: ${due.form} of ${due.filed} read for the capex under an own tag: ${provenOwnTags(facts, own).join(', ') || 'none proven'}`);
        due = nextReport(list, ends, facts, own);
      }
      if (own !== before) done = layer();
      if (!due) own = { ...own, closed: own.closed.concat(endsWithoutCapex(done.sec, facts, own)).sort() };
    } catch (error) {
      capexReads.failed += 1;
      if (own !== before) done = layer();
      note(`[ sec       ] ${ticker} capex: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ...done, own: own.closed.length || Object.keys(own.reports).length ? own : null };
}

/** period1 of the whole history: before 1970 it is negative (KO and IBM trade in Yahoo's data since 1962-01-02); 0 would start them in 1970 */
export const MAX_PERIOD1 = -2_000_000_000; // 1906
function historyPeriods(range: string): { period1: number; period2: number } {
  const period2 = Math.floor(Date.now() / 1000) + DAY_MS / 1000;
  if (range === 'max') return { period1: MAX_PERIOD1, period2 };
  return { period1: Math.floor((Date.now() - Number(range.slice(0, -1)) * YEAR_MS) / 1000), period2 };
}

/** Published history in two tiers: monthly rows (last trading day of the month, summed volume) up to 31 days before the last day, daily rows for the last 31 days. Returns are computed from the full daily series before sampling. */
export function sampleHistory(days: ChartDay[]): { rows: ChartDay[]; dailyFrom: string | null } {
  const last = days[days.length - 1];
  if (!last) return { rows: [], dailyFrom: null };
  const cutoff = new Date(Date.parse(`${last.date}T00:00:00Z`) - 31 * DAY_MS).toISOString().slice(0, 10);
  const rows: ChartDay[] = [];
  let month = '';
  for (const day of days) {
    if (day.date > cutoff) { rows.push(day); continue; }
    const key = day.date.slice(0, 7);
    if (key === month) rows[rows.length - 1] = { ...day, volume: rows[rows.length - 1].volume + day.volume };
    else { rows.push({ ...day }); month = key; }
  }
  return { rows, dailyFrom: days.find((d) => d.date > cutoff)?.date ?? null };
}

/** Stale history pages are removed only after the new meta.json is written; true when a page was removed. */
async function pruneHistoryPages(dir: URL, keep: string[]): Promise<boolean> {
  let removed = false;
  try {
    for (const file of await readdir(new URL('history/', dir))) if (/^\d{3}\.json$/.test(file) && !keep.includes(`history/${file}`)) { await rm(new URL(`history/${file}`, dir)); removed = true; }
  } catch { /* no history dir yet */ }
  return removed;
}

/** The date of the first published history row (pages are oldest first), or null when nothing is published. */
async function publishedHistoryStart(dir: URL, prevMeta: JsonRecord | null): Promise<string | null> {
  const first = prevMeta?.history?.pages?.[0];
  if (typeof first !== 'string') return null;
  const page = await readJson(new URL(first, dir));
  const date = page?.rows?.[0]?.Date;
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

/** Does a fresh chart start more than 31 days after the published history? (the published first row is a month-end) */
export function truncatedChart(firstFresh: string, publishedStart: string): boolean {
  return Date.parse(`${firstFresh}T00:00:00Z`) - Date.parse(`${publishedStart}T00:00:00Z`) > 31 * 86_400_000;
}

/** Every published history row of a stock as days, oldest first (empty when nothing is published or a page is unreadable) */
async function publishedHistoryDays(dir: URL, prevMeta: JsonRecord | null): Promise<ChartDay[]> {
  const pages: unknown = prevMeta?.history?.pages;
  if (!Array.isArray(pages)) return [];
  const rows: unknown[] = [];
  for (const path of pages) {
    const page = typeof path === 'string' ? await readJson(new URL(path, dir)) : null;
    if (!Array.isArray(page?.rows)) return [];
    rows.push(...page.rows);
  }
  return publishedDays(rows);
}

/** The published dividends of the years up to the start of a spliced chart, in today's share unit: rescaled like the kept closes, so once per split */
export function keptAnnualDps(published: unknown, start: string, closeRatio: number): AnnualDps[] {
  return (Array.isArray(published) ? published as AnnualDps[] : []).filter((a) => a.dps > 0 && a.year <= Number(start.slice(0, 4))).map((a) => ({ year: a.year, dps: a.dps * closeRatio }));
}

/**
 * A `max` chart that starts after the published history (Yahoo trimmed its oldest bars, N1 of the 2026-12-09 review): asked once
 * more with an explicit period1 a week before the published start; when that answer still starts late, the earlier of the two
 * answers is spliced onto the published rows (spliceHistory). Throws when neither joins: the stock keeps its published state
 */
async function joinTruncatedChart(ticker: string, dir: URL, prevMeta: JsonRecord | null, chart: ParsedChart, publishedStart: string, period2: number, config: UpdaterConfig): Promise<{ chart: ParsedChart; dailyFrom: string | null; annualDps: AnnualDps[] }> {
  let best = chart;
  const period1 = Math.floor(Date.parse(`${publishedStart}T00:00:00Z`) / 1000) - 7 * 86_400;
  const query = new URLSearchParams({ period1: String(period1), period2: String(period2), interval: '1d', events: 'div,split', includeAdjustedClose: 'true' });
  try {
    const again = parseChart(await fetchJson(`${YAHOO_CHART_URL}/${encodeURIComponent(ticker)}?${query}`, `[ chart     ] ${ticker}`, config, { 'User-Agent': BROWSER_UA }));
    if (again.days.length && !truncatedChart(again.days[0].date, publishedStart)) {
      note(`[ chart     ] ${ticker}: the max chart started ${chart.days[0].date}, the chart from period1 starts ${again.days[0].date}`);
      return { chart: again, dailyFrom: null, annualDps: [] };
    }
    if (again.days.length && again.days[0].date < best.days[0].date) best = again;
  } catch (error) { note(`[ chart     ] ${ticker}: ${error instanceof Error ? error.message : String(error)}`); }
  // both in one share unit first, else a reverse split Yahoo did not restate looks like a split the chart lost
  const unit = oneUnit(best.days, best.splits);
  const splice = spliceHistory(publishedInUnit(await publishedHistoryDays(dir, prevMeta), unit), unit.days, best.splits);
  if (!splice) throw new Error(`the Yahoo chart starts ${best.days[0].date}, the published history ${publishedStart} (${best.days.length} days, no ${SPLICE_MIN_COMMON} common days with one price ratio): kept as published`);
  note(`[ chart     ] ${ticker}: the Yahoo chart starts ${best.days[0].date}: ${splice.kept} published rows from ${publishedStart} kept (${splice.common} common days, close x${round(splice.closeRatio, 6)}, adj close x${round(splice.adjRatio, 6)}${splice.lost.length ? `, splits missing in the chart: ${splice.lost.map((s) => `x${round(s.divisor, 4)} until ${s.until}`).join(', ')}` : ''})`);
  const dividends = best.dividends.map((d) => ({ ...d, amount: d.amount / lostDivisor(splice.lost, d.date) }));
  return { chart: { ...best, days: splice.days, dividends }, dailyFrom: best.days[0].date, annualDps: keptAnnualDps(prevMeta?.market?.annualDps, best.days[0].date, splice.closeRatio) };
}

/** Swing metrics of a chart; a spliced one (dailyFrom set) takes the ATH from the whole series and the daily-window keys
 * (volatility, the 60-close window) from its fresh daily bars only: the kept published rows before them are month-ends */
function chartSwing(days: ChartDay[], price: number | null, dailyFrom: string | null): JsonRecord {
  const swing: JsonRecord = swingMetrics(days, price);
  if (!dailyFrom) return swing;
  const daily: JsonRecord = swingMetrics(days.filter((d) => d.date >= dailyFrom), price);
  for (const key of ['volatility1y', 'sigmaFromMean60d', 'high60d', 'low60d']) swing[key] = daily[key];
  return swing;
}

/** History pages built in memory; they are written only for a stock that is published, right before its meta.json. */
function buildHistory(ticker: string, fullDays: ChartDay[], pageSize: number): { files: Array<{ path: string; page: JsonRecord }>; history: JsonRecord } {
  const { rows: days, dailyFrom } = sampleHistory(fullDays);
  const files: Array<{ path: string; page: JsonRecord }> = [];
  const total = days.length;
  for (let i = 0; i * pageSize < total; i += 1) {
    const rows = days.slice(i * pageSize, (i + 1) * pageSize).map((d) => ({ Date: d.date, Close: String(round(d.close, 4)), 'Adj Close': d.adjClose === null ? '' : String(round(d.adjClose, 4)), Volume: String(d.volume) }));
    files.push({ path: `history/${String(i + 1).padStart(3, '0')}.json`, page: { ticker, page: i + 1, pageSize, totalRows: total, headers: ['Date', 'Close', 'Adj Close', 'Volume'], rows } });
  }
  const history = { pages: files.map((f) => f.path), pageSize, totalRows: total, asOf: days[days.length - 1]?.date ?? null, granularity: { monthlyBefore: dailyFrom, dailyFrom }, source: 'Yahoo Finance public chart API (adjusted close); monthly rows (month-end close, summed volume) with daily rows for the last 31 days' };
  return { files, history };
}

/** The row with metrics.range52w set from metrics.price, week52Low and week52High (key order kept: METRIC_KEYS has it). */
export function withRange52w(row: JsonRecord): JsonRecord {
  const m = row.metrics;
  if (!m || typeof m !== 'object') return row;
  const metrics: JsonRecord = {};
  for (const key of Object.keys(m)) { metrics[key] = m[key]; if (key === 'week52Low') metrics.range52w = null; }
  metrics.range52w = range52wPosition(m.price, m.week52Low, m.week52High);
  return { ...row, metrics };
}

/**
 * Position of the price inside its 52-week range in percent: 0 = at the low, 100 = at the high, 2 decimals (owner, 2026-10-29,
 * sorted like Fidelity's 52-week range). The range is of daily closes and the price is the last close (or the same day's
 * regularMarketPrice), so a price a little outside it is clamped to 0..100. Null when a value is missing or high <= low.
 */
export function range52wPosition(price: unknown, low: unknown, high: unknown): number | null {
  const p = typeof price === 'number' ? price : NaN, l = typeof low === 'number' ? low : NaN, h = typeof high === 'number' ? high : NaN;
  if (!Number.isFinite(p) || !Number.isFinite(l) || !Number.isFinite(h) || h <= l) return null;
  return Number(Math.min(100, Math.max(0, ((p - l) / (h - l)) * 100)).toFixed(2));
}

/** Lowest and highest close of the last 52 weeks (364 days, like the ETF range-52w block): the 52-week range of every stock; a stock
 * younger than that gets the range since its first close (Stocks has no range52wSince key, it is an ETF one) */
function closeRange52w(days: ChartDay[]): { low: number | null; high: number | null } {
  const last = days[days.length - 1];
  if (!last) return { low: null, high: null };
  const from = minusDays(last.date, 52 * 7);
  const closes = days.filter((d) => d.date >= from).map((d) => d.close);
  return { low: round(Math.min(...closes), 4), high: round(Math.max(...closes), 4) };
}

/** changed: a file of the stock's folder was written or removed (writeIfChanged ignores the clock keys), so its line says
 * `updated`, else `unchanged`; degraded: the sources that failed for this stock in this run (`summary` quoteSummary, `fundamentals` Yahoo annual statements,
 * `sec`, `scale` withheld SEC values; it gives no signals, plan stage 8); spliced: Yahoo's chart starts after the published history
 * and the published rows before it were kept (spliceHistory); ranges: this run's price
 * ranges (null without a fresh chart: SKIP_YAHOO, so ranges.json keeps the published entry); candles: this run's candles of
 * five timeframes (null the same way, so candles.json keeps the published entry) */
export type Outcome = { row: JsonRecord; changed: boolean; checks?: JsonRecord; degraded?: string[]; spliced?: true; ranges: PriceRanges | null; candles: PriceCandles | null } | { skipped: string; overTheCounter?: true };

/** Yahoo's full exchange name: "OTC Markets OTCPK", "OTC Markets OTCQB"; its short code (PNK, OQB) does not say it */
export const isOverTheCounter = (exchangeName: string): boolean => /\bOTC\b/i.test(exchangeName);

/** Preferred shares, warrants, rights and units ("BAC-PB", "XYZ-WT", "ABC-R", "SPAC-UN") are not stocks of the catalog. */
export function isOperatingTicker(ticker: string): boolean {
  return !/-(P[A-Z]?|W[A-Z]*|R[A-Z]?|U[A-Z]?)$/.test(ticker);
}

const listNames = (names: string[], cap = 40): string => (names.length > cap ? `${names.slice(0, cap).join(', ')} and ${names.length - cap} more` : names.join(', '));

/** The lineage and the kept reports (also those of an own capex tag) of the published layer: they travel with it when this run keeps it */
function publishedSecSources(prevMeta: JsonRecord | null): JsonRecord {
  const out: JsonRecord = {};
  if (prevMeta?.fundamentals?.lineage) out.lineage = prevMeta.fundamentals.lineage;
  if (prevMeta?.fundamentals?.filings) out.filings = prevMeta.fundamentals.filings;
  if (prevMeta?.fundamentals?.ownCapex) out.ownCapex = prevMeta.fundamentals.ownCapex;
  return out;
}

/** The day of the published valuation: valuationAsOf when it is older than the price, else the day of the price */
const publishedValuationDate = (prevMeta: JsonRecord | null): string | null => prevMeta?.valuationAsOf ?? prevMeta?.asOfDate ?? null;

/** The published valuation when Yahoo gives none: as it was, only the share count follows the splits since the last published day */
export function keptValuation(valuation: JsonRecord | undefined, splits: Split[], publishedDay: string): JsonRecord {
  const shares = numberOrNull(valuation?.sharesOutstanding);
  const times = splits.filter((s) => s.date > publishedDay).reduce((all, s) => all * s.ratio, 1);
  return { ...(valuation ?? {}), ...(shares !== null && times !== 1 ? { sharesOutstanding: Math.round(shares * times) } : {}) };
}

const NO_MARKET_CAP = 'no market cap (unit, warrant, preferred share or note)';

export async function processCompany(listing: Listing, config: UpdaterConfig, previous: JsonRecord | null): Promise<Outcome> {
  const ticker = listing.ticker;
  const dir = companyDir(ticker);
  const prevMeta = await readJson(new URL('meta.json', dir));

  // 1. Yahoo snapshot: skips ETFs and funds early, before the large SEC download
  let snapshot: Snapshot | null = null;
  let chart: ParsedChart | null = null;
  let dailyFrom: string | null = null; // a spliced chart: the first fresh daily bar (the rows before it are published month-ends)
  let keptDps: AnnualDps[] = []; // its dividends of the years before that
  if (!config.skipYahoo) {
    try { snapshot = await fetchSummary(ticker, config); } catch (error) { note(`[ summary   ] ${ticker}: ${error instanceof Error ? error.message : String(error)}`); }
    if (snapshot && snapshot.quoteType && snapshot.quoteType !== 'EQUITY') return { skipped: `not a stock (${snapshot.quoteType})` };
    const { period1, period2 } = historyPeriods(config.historyRange);
    const query = new URLSearchParams({ period1: String(period1), period2: String(period2), interval: '1d', events: 'div,split', includeAdjustedClose: 'true' });
    chart = parseChart(await fetchJson(`${YAHOO_CHART_URL}/${encodeURIComponent(ticker)}?${query}`, `[ chart     ] ${ticker}`, config, { 'User-Agent': BROWSER_UA }));
    if (isOverTheCounter(chart.exchangeName)) return { skipped: `over the counter (${chart.exchangeName})`, overTheCounter: true };
    if (!chart.days.length) return { skipped: 'no price history' };
    // A truncated `max` answer never shrinks the published history: Yahoo served 2 bars for some funds on 2026-10-29, and a
    // stock's full answer starts at its listing. A chart that starts more than a month after the published history (whose
    // first row is a month-end) is first asked again from the published start, then spliced onto the published rows
    // (owner answer Q32 a); a chart that still does not join them is a failed source: the stock keeps its published state.
    const publishedStart = period1 === MAX_PERIOD1 ? await publishedHistoryStart(dir, prevMeta) : null;
    if (publishedStart && truncatedChart(chart.days[0].date, publishedStart)) {
      const joined = await joinTruncatedChart(ticker, dir, prevMeta, chart, publishedStart, period2, config);
      chart = joined.chart;
      dailyFrom = joined.dailyFrom;
      keptDps = joined.annualDps;
    } else if (period1 === MAX_PERIOD1 && !publishedStart && chart.firstTradeDate && truncatedChart(chart.days[0].date, chart.firstTradeDate)) {
      // nothing published to join: a `max` answer that starts more than 31 days after Yahoo's own first trade date is a truncated
      // one (M10 of the 2026-12-09 review, ACHV first published from 2026-11-11): a failed source, never a first publish
      throw new Error(`the Yahoo max chart starts ${chart.days[0].date}, more than 31 days after its first trade date ${chart.firstTradeDate}: a truncated answer, not published`);
    }
    const homeShare = HOME_LISTING[ticker];
    if (homeShare) {
      // a failed home chart is a failed source: the stock keeps its published state instead of a yield of 0
      const range = new URLSearchParams({ period1: String(Math.floor(Date.now() / 1000) - 3 * 366 * 86_400), period2: String(period2), interval: '1d', events: 'div,split' });
      const home = parseChart(await fetchJson(`${YAHOO_CHART_URL}/${encodeURIComponent(homeShare.symbol)}?${range}`, `[ dividends ] ${ticker} ${homeShare.symbol}`, config, { 'User-Agent': BROWSER_UA }));
      chart = { ...chart, dividends: withHomeDividends(chart, home, await fxSeries(homeShare.currency, config)) };
    }
  }

  // closes before a reverse split Yahoo did not restate: taken to today's unit when the split is known, else `unitDays` start at
  // the first day in today's unit, and so do the range, the swing metrics, the candles and the published history
  let unitDays: ChartDay[] = chart?.days ?? [];
  if (chart) {
    const unit = oneUnit(chart.days, chart.splits);
    for (const step of unit.scaled) note(`[ chart     ] ${ticker}: closes before ${step.before} x${round(step.by, 4)}: Yahoo did not restate them for the reverse split`);
    if (unit.from) note(`[ chart     ] ${ticker}: closes before ${unit.days[unit.from].date} are in an old share unit of unknown size, left out`);
    chart = { ...chart, days: unit.days };
    unitDays = unit.from ? unit.days.slice(unit.from) : unit.days;
  }

  // Yahoo leaves the market cap out for new listings (VII) and at times for old ones (BDL, BLX): a published stock keeps its old
  // valuation with the date it is from, a new one is published without a cap only when it is proven to be a stock.
  // Any other security without a market cap is never published, so it asks the SEC nothing: a note or a preferred share carries the CIK of
  // its issuer, and the issuer's missing reports read for it were dropped with it and read again on every run
  const freshCap = snapshot ? numberOrNull(snapshot.marketCap) : null;
  const keptCap = numberOrNull(prevMeta?.market?.valuation?.marketCap);
  const stockWithoutCap = !!listing.ordinary && (!!snapshot || !!prevMeta);
  if (chart && (freshCap ?? keptCap) === null && !stockWithoutCap) return { skipped: NO_MARKET_CAP };

  // 2. SEC fundamentals
  let rows: AnnualRow[] = [];
  let fundamentalsSource: FundamentalsSource = 'sec';
  let fundamentalsNote = '';
  let secFailed = false;
  let secMissing = false; // the CIK has no XBRL company facts at all (funds, trusts, non-filers)
  let sec: SecFundamentals | null = null;
  let annualForm: string | null | undefined; // undefined: unknown this run (a failed SEC download)
  // where the facts came from besides the registrant's own companyfacts: predecessor registrants and reports read from their instance
  let secSources: JsonRecord = {};
  try {
    const today = chart?.days[chart.days.length - 1]?.date ?? prevMeta?.asOfDate ?? new Date().toISOString().slice(0, 10);
    const own = await withPredecessorFacts(await fetchJson(`${SEC_FACTS_URL}/CIK${toCik(listing.cik)}.json`, `[ sec       ] ${ticker}`, config), listing, prevMeta, config);
    const complete = await withMissingFilings(own.facts, listing.cik, prevMeta?.cik === listing.cik ? prevMeta?.fundamentals?.filings : null, today, chart?.splits ?? [], ticker, config);
    const capex = await withOwnCapex(complete.facts, complete.sec, listing.cik, prevMeta?.cik === listing.cik ? prevMeta?.fundamentals?.ownCapex : null, chart?.splits ?? [], ticker, { json: (url, label) => fetchJson(url, label, config), text: (url, label) => fetchText(url, label, config) });
    const facts = capex.facts;
    if (capex.own) secSources.ownCapex = capex.own;
    if (own.lineage.predecessors.length || own.lineage.rejected.length) secSources.lineage = own.lineage;
    if (Object.keys(complete.filings).length) secSources.filings = complete.filings;
    rows = buildAnnualRows(facts);
    sec = capex.sec;
    if (sec && needsClassShares(sec)) sec = await withAllClassShares(sec, facts, listing.cik, prevMeta?.fundamentals?.sec ?? null, ticker, config);
    annualForm = sec?.annualForm ?? null;
    // a foreign issuer (plan 1.3): annual rows from its 20-F or 40-F layer; a layer older than 15 months keeps the Yahoo fallback
    if (isForeignLayer(sec)) {
      const asOf = chart?.days[chart.days.length - 1]?.date ?? prevMeta?.asOfDate ?? new Date().toISOString().slice(0, 10);
      if (staleForeignLayer(sec, asOf)) {
        note(`[ sec       ] ${ticker}: ${sec.taxonomy} facts end ${sec.ttm.end}, more than 15 months before ${asOf} - Yahoo fallback`);
        sec = null;
        rows = [];
      } else if (!rows.length) rows = annualRowsFromSec(sec);
    }
  } catch (error) {
    if (!prevMeta && /: 404 /.test(String(error))) { secMissing = true; annualForm = null; }
    else if (!prevMeta) throw error; // nothing to fall back to
    else secFailed = true;
    if (secFailed) {
      note(`[ sec       ] ${ticker}: ${error instanceof Error ? error.message : String(error)} - keeping previous fundamentals`);
      rows = prevMeta?.fundamentals?.annual ?? [];
      sec = prevMeta?.fundamentals?.sec ?? null;
      secSources = publishedSecSources(prevMeta);
    }
  }
  // scale check (plan 1.8): SEC TTM revenue vs the Yahoo snapshot; a difference above the tolerance is only reported (revenue
  // definitions differ, banks and insurers most of all), a ratio beyond SCALE_ERROR_RATIO is a unit or scale error and withholds
  // this run's SEC values, keeping the published ones. A revenue far below Yahoo's is a scale error only when book equity does not
  // agree with Yahoo's (bookRatio): 45 regional banks were withheld on 2026-12-09 for tagging only their ASC 606 fee income as revenue
  const industry: string | null = snapshot?.industry ?? prevMeta?.industry ?? null;
  // compared in one currency: Yahoo's revenue is in its financialCurrency, the SEC layer in its reporting currency
  const sameCurrency = !sec || !snapshot?.financialCurrency || snapshot.financialCurrency === sec.currency;
  // the witness needs one currency on both sides: the market cap is in the price currency
  const book = sec && snapshot && snapshot.currency === sec.currency ? bookRatio(sec.ttm?.equity, freshCap ?? keptCap, snapshot.pb) : null;
  const scale = secFailed || !sameCurrency ? null : scaleCheck(sec?.ttm?.revenue, snapshot?.totalRevenue, sec?.ttmIsAnnual ? SCALE_TOLERANCE_ANNUAL_PCT : SCALE_TOLERANCE_PCT, book);
  let withheld = false;
  if (scale && scale.scaleError) {
    withheld = true;
    console.warn(`[ check     ] ${ticker}: SEC TTM revenue is ${scale.diffPct}% away from Yahoo's, a scale error - new SEC values withheld, published ones kept`);
    rows = prevMeta?.fundamentals?.annual ?? [];
    sec = prevMeta?.fundamentals?.sec ?? null;
    secSources = publishedSecSources(prevMeta); // the sources of the kept layer, not of the withheld one
  }
  const keepPublished = secFailed || (withheld && !!prevMeta);
  const { checks: secChecks, ...secStored } = sec ?? ({} as Partial<SecFundamentals>);
  const checks: JsonRecord = { ...((secChecks as JsonRecord | undefined) ?? (keepPublished ? prevMeta?.fundamentals?.checks ?? {} : {})), scale };
  // Yahoo only fills null fields: when the 4 latest SEC years carry every field it could fill, the request adds nothing to them
  const secComplete = rows.length >= 4 && rows.slice(0, 4).every((r) => YAHOO_FILLED_FIELDS.every((key) => r[key] !== null));
  const foreign = isForeignLayer(sec);
  let yahooAnnualFailed = false;
  if (!config.skipYahoo && !keepPublished && !secComplete) {
    try {
      // a foreign layer takes Yahoo's points only in its own reporting currency
      const merged = mergeAnnual(rows, await fetchYahooAnnual(ticker, config, foreign && sec ? sec.currency : undefined));
      rows = merged.rows;
      fundamentalsSource = merged.source;
    } catch (error) { yahooAnnualFailed = true; note(`[ fundamen  ] ${ticker}: ${error instanceof Error ? error.message : String(error)}`); }
  }
  if (foreign && sec && fundamentalsSource !== 'yahoo' && rows.length) fundamentalsSource = foreignSource(sec, fundamentalsSource === 'sec+yahoo');
  if (!rows.length) fundamentalsNote = 'no annual fundamentals available';
  // the layer in USD for amounts and multiples over market cap; a kept layer keeps its published conversion
  let usd: UsdLayer | null = null;
  if (sec && sec.currency !== 'USD') usd = keepPublished ? prevMeta?.fundamentals?.usd ?? null : usdLayer(sec, await fxSeries(sec.currency, config));

  // 3. assemble the company completely in memory
  const prevMarket = prevMeta?.market ?? null;
  let market: JsonRecord;
  let valuationAsOf: string | null; // the day the market cap and the multiples are from, published only when it is before asOfDate: Yahoo gave none since
  let history: JsonRecord;
  let historyFiles: Array<{ path: string; page: JsonRecord }> = [];
  if (chart) {
    const last = chart.days[chart.days.length - 1];
    const price = chart.price ?? last.close;
    const div = dividendMetrics(chart.dividends, price, last.date, chart.days[0].date, unitDays, keptDps);
    const kept = freshCap === null && keptCap !== null;
    const valuation = snapshot && !kept ? valuationMetrics(snapshot) : keptValuation(prevMarket?.valuation, chart.splits, String(prevMeta?.asOfDate ?? last.date));
    valuationAsOf = snapshot && !kept ? last.date : publishedValuationDate(prevMeta);
    if (snapshot && !kept && mixesCurrencies(snapshot)) valuation.forwardPe = await foreignForward(ticker, snapshot, price, last.date, numberOrNull(prevMarket?.valuation?.forwardPe), config);
    const range = closeRange52w(unitDays); // closes, never Yahoo's intraday extremes (ST11: a 52W high above the ATH close)
    market = {
      price, asOfDate: last.date, valuation, returns: priceReturns(chart.days, chart.splits), dividends: div.metrics, annualDps: div.annual,
      recentDividends: chart.dividends.slice(-12).reverse().map((d) => { const once = div.oneOffs.find((o) => o.date === d.date); return once ? { ...d, oneOff: rounded(once.amount, 4) } : d; }), week52High: range.high, week52Low: range.low,
      swing: chartSwing(unitDays, price, dailyFrom), // the full daily series: the published history keeps daily rows for 31 days only
      estimates: snapshot ? snapshot.estimates ?? null : prevMarket?.estimates ?? null, // a failed snapshot keeps the published estimates
    };
    ({ files: historyFiles, history } = buildHistory(ticker, unitDays, config.historyPageSize));
  } else {
    if (!prevMarket) throw new Error(`${ticker}: SKIP_YAHOO is set and no previous market data exists`);
    market = prevMarket;
    valuationAsOf = publishedValuationDate(prevMeta);
    history = prevMeta?.history ?? {};
  }

  const secLayer = sec ? (secStored as SecFundamentals) : null;
  // a USD filer's annual EPS from the split-restated SEC layer (N18); a foreign layer's rows are already built from it
  if (secLayer && !isForeignLayer(secLayer)) rows = restateAnnualEps(rows, secLayer);
  rows = withoutFalseZeroDividends(rows, chart?.dividends ?? market.recentDividends ?? []);
  // an annual-only filer: its last 12 months from Yahoo, kept apart from the SEC layer (compounders-scores reads them)
  let yahooTtm: YahooTtm | null = prevMeta?.fundamentals?.yahooTtm ?? null;
  if (snapshot && !keepPublished) yahooTtm = mixesCurrencies(snapshot) && secLayer?.ttmIsAnnual === true ? await fetchYahooTtm(ticker, snapshot, yahooTtm, config) : null;
  const fundamentals = fundamentalsMetrics(rows);
  const marketCap = numberOrNull(market.valuation?.marketCap);
  // foreign issuer: formulas that mix market cap (USD) with amounts read the USD layer, multiples go over market cap (plan 1.3)
  const foreignLayer = isForeignLayer(secLayer);
  // a filer of quarterly reports whose quarters stopped: no metric reads its old 12-month sums
  const outdated = outdatedTtm(secLayer, market.asOfDate ?? null);
  const ttmLayer = secLayer && outdated ? withoutTtm(secLayer) : secLayer;
  const usdLayerView: SecFundamentals | null = !secLayer ? null : secLayer.currency === 'USD' ? secLayer : usd ? usdView(secLayer, usd) : null;
  const marketLayer = usdLayerView && outdated ? withoutTtm(usdLayerView) : usdLayerView;
  const derived = fundamentalMetrics(ttmLayer, { marketCap, sector: snapshot?.sector ?? prevMeta?.sector ?? null, industry, price: numberOrNull(market.price), ...(foreignLayer ? { usd: marketLayer } : {}) });
  const multiples: JsonRecord = foreignLayer ? capMultiples(marketLayer, marketCap) : {};
  // a TTM too old for the last close: no multiples over it (owner answer N29), also none derived from P/E
  const stale = staleTtm(secLayer, market.asOfDate ?? null);
  const pe = stale ? null : foreignLayer ? numberOrNull(multiples.pe) : numberOrNull(market.valuation?.pe);
  const estimates = estimateMetrics(market.estimates ?? null, pe, numberOrNull(market.valuation?.forwardPe), epsCagr3y(secLayer?.fy) ?? numberOrNull(fundamentals.epsGrowth3y));
  // own 5-year history needs the full daily chart: without a fresh one (SKIP_YAHOO) the published values stay; a foreign issuer
  // has none of the P/E and P/FCF percentiles (price per ADR against shares and amounts of the ordinary shares)
  const history5y: JsonRecord = chart
    ? historyMetrics(unitDays, numberOrNull(market.price), foreignLayer ? null : secLayer, splitOneOffs(chart.dividends, unitDays, String(market.asOfDate), chart.days[0].date).regular, numberOrNull(market.dividends?.dividendYield))
    : Object.fromEntries(HISTORY_METRIC_KEYS.map((k) => [k, prevMeta?.metrics?.[k] ?? null]));
  // own 10-year history (plan compounder-tools): the same rule as history5y, no fresh chart -> the published values stay
  const history10y: JsonRecord = chart
    ? ownHistoryMetrics(unitDays, numberOrNull(market.price), foreignLayer ? null : secLayer)
    : Object.fromEntries(OWN_HISTORY_METRIC_KEYS.map((k) => [k, prevMeta?.metrics?.[k] ?? null]));
  const country: string | null = snapshot ? snapshot.country ?? null : prevMeta?.metrics?.country ?? null;
  const issuer: JsonRecord = {
    isAdr: annualForm === undefined ? prevMeta?.metrics?.isAdr ?? null : adrFlag(country, annualForm),
    country,
    ttmIsAnnual: secLayer && typeof secLayer.ttmIsAnnual === 'boolean' ? secLayer.ttmIsAnnual : null,
  };
  const parts: JsonRecord = { ...fundamentals, ...compounderMetrics(rows), ...(market.valuation ?? {}), ...(market.returns ?? {}), ...(market.dividends ?? {}), ...(market.swing ?? {}), ...derived, ...multiples, ...ownEbitdaMetrics(foreignLayer ? marketLayer : ttmLayer, marketCap), ...ownPFcf(marketLayer, marketCap), ...ownValuationMetrics(foreignLayer ? marketLayer : ttmLayer, { marketCap, industry }), ...leaseAndTaxMetrics(foreignLayer ? marketLayer : secLayer, { industry }), ...sectorValuationMetrics(foreignLayer ? marketLayer : ttmLayer, { marketCap, industry }), ...impliedGrowthMetrics(foreignLayer ? marketLayer : ttmLayer, { marketCap, industry, revenueGrowth3y: numberOrNull(fundamentals.revenueGrowth3y) }), ...ttmAmounts(marketLayer), ...estimates, ...history5y, ...history10y, ...issuer, price: market.price, week52High: market.week52High, week52Low: market.week52Low, range52w: range52wPosition(market.price, market.week52Low, market.week52High), pctFrom52wHigh: pctFrom52wHigh(market.price, market.week52High) };
  if (outdated) OUTDATED_TTM_KEYS.forEach((k) => { parts[k] = null; });
  if (stale) [...STALE_TTM_MULTIPLE_KEYS, ...OWN_VALUATION_KEYS, ...IMPLIED_GROWTH_KEYS, 'pbExAoci', 'pFfo'].forEach((k) => { parts[k] = null; });
  if (parts.marketCap === undefined || parts.marketCap === null) parts.marketCap = null;
  // banks and insurers first, then the revenue sanity (owner 2026-11-15: no margin above 100% is published)
  const metrics = withRevenueSanity(withSectorExceptions(completeMetrics(withoutZeroMultiples(parts, ttmLayer, marketCap), market.asOfDate ?? null), industry)) as JsonRecord;
  metrics.franchiseChecks10y = franchiseChecks10y(metrics);
  if (metrics.marketCap === null && !stockWithoutCap) return { skipped: NO_MARKET_CAP };
  // a registrant without XBRL facts: a company that has just listed (SMDS, a packaging maker) is a stock before its first report; a fund
  // is in Asset Management at Yahoo or has no industry
  const fundLike = !listing.ordinary && (!industry || industry === 'Asset Management');
  if (secMissing && !prevMeta && fundLike) return { skipped: rows.length ? 'an asset manager without SEC company facts (a closed-end fund)' : 'no SEC company facts and no statements (fund, trust or non-filer)' };
  if (secMissing && !rows.length && fundLike) return { skipped: 'no SEC company facts and no statements (fund, trust or non-filer)' };

  const row: JsonRecord = {
    ticker, name: ORDINARY_SHARES[ticker]?.name || snapshot?.name || prevMeta?.name || listing.name, exchange: listing.exchange, sector: snapshot?.sector ?? prevMeta?.sector ?? null, industry: snapshot?.industry ?? prevMeta?.industry ?? null,
    cik: listing.cik, currency: snapshot?.currency || chart?.currency || prevMeta?.currency || null, financialCurrency: snapshot?.financialCurrency || prevMeta?.financialCurrency || null,
    dataFile: `./companies/${ticker}/meta.json`, price: market.price, asOfDate: market.asOfDate, valuationAsOf: valuationAsOf !== null && valuationAsOf < String(market.asOfDate) ? valuationAsOf : null,
    // a failed SEC download reuses the previous annual rows, so their basis travels with them (a Yahoo-only stock stays Yahoo)
    fundamentalsAsOf: rows[0]?.end ?? null, ttmAsOf: typeof secLayer?.ttm?.end === 'string' ? secLayer.ttm.end : null,
    fundamentalsBasis: (keepPublished ? prevMeta?.fundamentalsBasis : null) ?? (rows.length ? FUNDAMENTALS_BASIS[fundamentalsSource] : fundamentalsNote), metrics,
  };

  // 4. post-fetch filters keep the previously published state of unselected companies
  const reasons: string[] = [];
  if (!inRange(metrics.marketCap, config.marketCap)) reasons.push('MARKET_CAP');
  if (!inRange(metrics.dividendYield, config.dividendYield)) reasons.push('DIVIDEND_YIELD');
  for (const [period, range] of Object.entries(config.performance)) if (range && !inRange(metrics[PERFORMANCE_KEYS[period]], range)) reasons.push(`PERFORMANCE_${period}`);
  for (const [period, range] of Object.entries(config.totalReturn)) if (range && !inRange(metrics[TOTAL_RETURN_KEYS[period]], range)) reasons.push(`TOTAL_RETURN_${period}`);
  if (reasons.length) return { skipped: `filtered by ${reasons.join(', ')}` };

  // 5. ordered writes of a published stock only: history pages, then meta.json, then stale pages removed
  let changed = false;
  for (const file of historyFiles) changed = (await writeIfChanged(new URL(file.path, dir), file.page, undefined, sameHistoryPage)) || changed;
  const meta = {
    schemaVersion: FEED_SCHEMA_VERSION, ...row,
    sources: { universe: SEC_TICKERS_URL, fundamentals: `${SEC_FACTS_URL}/CIK${toCik(listing.cik)}.json`, market: 'Yahoo Finance chart API', snapshot: 'Yahoo Finance quoteSummary' },
    market, fundamentals: { asOf: rows[0]?.end ?? null, annual: rows, sec: secLayer, ...(usd ? { usd } : {}), ...(yahooTtm ? { yahooTtm } : {}), ...secSources, checks }, history,
  };
  changed = (await writeIfChanged(new URL('meta.json', dir), meta, metaText)) || changed;
  changed = (await pruneHistoryPages(dir, Array.isArray(history.pages) ? history.pages : [])) || changed;
  void previous;
  // a source that failed or was withheld: the row partly keeps its published state, so its changes are not signals (plan stage 8)
  const degraded = [secFailed ? 'sec' : '', withheld ? 'scale' : '', !config.skipYahoo && !snapshot ? 'summary' : '', yahooAnnualFailed ? 'fundamentals' : ''].filter(Boolean);
  const ranges = chart ? priceRanges(unitDays) : null;
  const candles = chart ? priceCandles(unitDays) : null;
  return { row, changed, checks, ...(degraded.length ? { degraded } : {}), ...(dailyFrom ? { spliced: true as const } : {}), ranges, candles };
}

// ---------------------------------------------------------------------------
// run

/** Delisted: gone from the SEC exchange table AND no price newer than this date (60 days back). */
const delistedBefore = () => new Date(Date.now() - 60 * DAY_MS).toISOString().slice(0, 10);

/**
 * The dividend cut fields a published row does not have yet (added 2026-12-27), from the yearly dividends of its meta.json: no stock
 * waits for its next refresh, and the first run after the change sees no false signal. Rows that have them are not touched
 */
export async function withDividendCuts(row: JsonRecord, readMeta: (ticker: string) => Promise<any> = (ticker) => readJson(new URL('meta.json', companyDir(ticker)))): Promise<JsonRecord> {
  const m = row.metrics;
  if (!m || typeof m !== 'object' || DIVIDEND_CUT_KEYS.every((key) => key in m)) return row;
  const meta = await readMeta(String(row.ticker));
  if (!Array.isArray(meta?.market?.annualDps)) return row;
  const history = dividendHistory(meta.market.annualDps, String(row.asOfDate ?? meta.asOfDate ?? ''));
  return { ...row, metrics: { ...m, ...Object.fromEntries(DIVIDEND_CUT_KEYS.map((key) => [key, history[key]])) } };
}

async function readPreviousRows(table: Map<string, Listing>): Promise<Map<string, JsonRecord>> {
  const out = new Map<string, JsonRecord>();
  for (const row of (await readIndexFile())?.companies ?? []) out.set(String(row.ticker), row);
  // the index must list every company that has a meta.json, even when an earlier run shrank it, except a delisted one
  const staleBefore = delistedBefore();
  try {
    for (const entry of await readdir(new URL('companies/', API_ROOT))) {
      if (out.has(entry)) continue;
      const meta = await readJson(new URL(`companies/${entry}/meta.json`, API_ROOT));
      if (meta && !table.has(entry) && String(meta.asOfDate ?? '') < staleBefore) continue;
      if (meta) out.set(entry, rowFromMeta(meta));
    }
  } catch { /* first run */ }
  for (const [ticker, row] of Array.from(out)) out.set(ticker, await withDividendCuts(row));
  return out;
}

/**
 * The age rule of the TTM for a row no run refreshes (gone from the SEC table or moved off the exchanges, so it is frozen):
 * a quarterly filer whose newest quarter ended too long before its last close loses the 12-month values, in the row and
 * its meta.json. Every metric the full update computes from the TTM is computed again from the layer without it and only
 * the nulls are taken over, so nothing new is published
 */
async function withoutFrozenTtm(row: JsonRecord): Promise<JsonRecord> {
  const m = row.metrics;
  const asOf = typeof row.asOfDate === 'string' ? row.asOfDate : null;
  if (!m || !outdatedTtm({ ttm: { end: row.ttmAsOf }, ttmIsAnnual: m.ttmIsAnnual === true }, asOf)) return row;
  const file = new URL('meta.json', companyDir(String(row.ticker)));
  const meta = await readJson(file);
  const sec: SecFundamentals | null = meta?.fundamentals?.sec ?? null;
  if (!meta || !sec || !outdatedTtm(sec, asOf)) return row; // 20-F and 40-F filers have a year of grace
  const layer = withoutTtm(sec);
  const usdLayer = sec.currency === 'USD' ? layer : null;
  const ttmLayer = isForeignLayer(sec) ? usdLayer : layer;
  const marketCap = numberOrNull(m.marketCap);
  const industry: string | null = row.industry ?? null;
  const derived: JsonRecord = {
    ...fundamentalMetrics(layer, { marketCap, sector: row.sector ?? null, industry, price: numberOrNull(row.price), ...(isForeignLayer(sec) ? { usd: usdLayer } : {}) }),
    ...ownEbitdaMetrics(ttmLayer, marketCap), ...ownPFcf(usdLayer, marketCap), ...ownValuationMetrics(ttmLayer, { marketCap, industry }),
    ...leaseAndTaxMetrics(isForeignLayer(sec) ? usdLayer : layer, { industry }), ...sectorValuationMetrics(ttmLayer, { marketCap, industry }),
    ...impliedGrowthMetrics(ttmLayer, { marketCap, industry, revenueGrowth3y: numberOrNull(m.revenueGrowth3y) }), ...ttmAmounts(usdLayer),
  };
  const gone: string[] = Object.keys(derived).filter((k) => derived[k] === null)
    .concat(TTM_AMOUNT_KEYS, OUTDATED_TTM_KEYS, STALE_TTM_MULTIPLE_KEYS, OWN_VALUATION_KEYS, IMPLIED_GROWTH_KEYS, ['pbExAoci', 'pFfo', 'pegHist', 'forwardToTtmPe']);
  const without = (metrics: JsonRecord): JsonRecord => Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, gone.indexOf(k) >= 0 ? null : v]));
  if (meta.metrics) await writeIfChanged(file, { ...meta, metrics: without(meta.metrics) }, metaText);
  return { ...row, metrics: without(m) };
}

/** More rows than this off the valid exchanges at once is a broken SEC table or a broken Yahoo answer: then none is dropped */
const maxOffExchange = (published: number): number => Math.max(10, Math.floor(published * 0.05));

/**
 * The frozen rows: published, not in the SEC table, so no run refreshes them. Most of a run's SEC table missing would make every
 * row a frozen one: then none is returned
 */
function frozenRows(previous: Map<string, JsonRecord>, table: Map<string, Listing>): string[] {
  const frozen = Array.from(previous.keys()).filter((ticker) => !table.has(ticker)).sort();
  if (frozen.length > maxOffExchange(previous.size)) {
    console.warn(`[ exchange  ] WARNING ${frozen.length} of ${previous.size} published stocks are not in the SEC table: it looks truncated, none is checked`);
    return [];
  }
  return frozen;
}

/** The frozen rows that Yahoo has over the counter. No answer keeps the row */
async function overTheCounterFrozen(frozen: string[], config: UpdaterConfig): Promise<string[]> {
  if (config.skipYahoo) return [];
  const out: string[] = [];
  const queue = frozen.slice();
  const worker = async (): Promise<void> => {
    for (let ticker = queue.shift(); ticker; ticker = queue.shift()) {
      try {
        const answer = await fetchJson(`${YAHOO_CHART_URL}/${encodeURIComponent(ticker)}?range=5d&interval=1d`, `[ exchange  ] ${ticker}`, config, { 'User-Agent': BROWSER_UA });
        if (isOverTheCounter(String(answer?.chart?.result?.[0]?.meta?.fullExchangeName ?? ''))) out.push(ticker);
      } catch (error) { note(`[ exchange  ] ${ticker}: ${error instanceof Error ? error.message : String(error)}`); }
    }
  };
  await Promise.all(Array.from({ length: config.concurrency }, () => worker()));
  return out;
}

/** The folder and the signals of stocks that left the feed. Ranges, candles, scores, sectors and the logos (next logo round) follow the index */
async function removeStockFiles(tickers: string[]): Promise<void> {
  for (const ticker of tickers) await rm(companyDir(ticker), { recursive: true, force: true });
  const signals = parseSignals(await readJson(signalsFile()));
  if (!signals) return;
  const listed = (s: { ticker: string }) => tickers.indexOf(s.ticker) < 0;
  await writeIfChanged(signalsFile(), { ...signals, pendingExits: signals.pendingExits.filter(listed), signals: signals.signals.filter(listed) });
}

/** --prune: removes the folders of delisted companies the index no longer lists (run by hand, about once a quarter). */
export async function pruneCompanies(): Promise<string[]> {
  const index = await readJson(indexFile());
  if (!Array.isArray(index?.companies)) throw new Error('--prune: no index.json to compare with');
  const listed = new Set(index.companies.map((row: JsonRecord) => String(row.ticker)));
  const staleBefore = delistedBefore();
  const removed: string[] = [];
  for (const entry of (await readdir(new URL('companies/', API_ROOT))).sort()) {
    if (listed.has(entry)) continue;
    const meta = await readJson(new URL(`companies/${entry}/meta.json`, API_ROOT));
    if (!meta || String(meta.asOfDate ?? '') >= staleBefore) continue; // never a folder with a recent price
    await rm(companyDir(entry), { recursive: true, force: true });
    removed.push(entry);
  }
  return removed;
}

/** The published feed: the update workflow and a fresh local clone restore the previous state from here (api/stocks is not in git). */
export const PUBLISHED_SITE_URL = 'https://daggerok.github.io/Stocks/';
export const PUBLISHED_FEED_URL = `${PUBLISHED_SITE_URL}api/stocks/`;
const RESTORE_TICKER = /^[A-Z0-9][A-Z0-9.-]{0,15}$/;
const RESTORE_PAGE = /^history\/\d{3}\.json$/;

/** One feed file as text (byte-exact, so a rerun stays zero-diff), null on 404; 3 attempts with backoff on transient errors. */
async function fetchFeedFile(url: string): Promise<string | null> {
  let lastError: unknown = new Error('no request attempted');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, redirect: 'follow', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (response.status === 404) return null;
      if (!response.ok) throw new HttpError(response.status, `${response.status} ${response.statusText}`);
      const text = await response.text();
      JSON.parse(text); // a feed file is always JSON: an HTML error page must not be restored
      return text;
    } catch (error) {
      lastError = error;
      if (error instanceof SyntaxError || !retryable(error)) break;
      // a rate limit (429) waits much longer than a glitch: 10 s, 20 s, 40 s
      await sleep((error instanceof HttpError && error.status === 429 ? 10_000 : 800) * 2 ** attempt);
    }
  }
  throw new Error(`${url}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

async function writeFeedFile(file: URL, text: string): Promise<void> {
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, text, 'utf8');
}

/**
 * The published feed out of the gh-pages branch (owner 2026-12-01: GitHub Pages answered 429 to the thousands of file
 * requests of a restore, "do not make so much requests"): ONE shallow fetch of the branch `--publish` pushes, its
 * api/stocks unpacked next to the local feed (same disk, so the final move is a rename). Null when git, the remote or
 * the branch is not there: the restore then downloads from the site as before
 */
function branchFeed(): string | null {
  const root = fileURLToPath(new URL('../', SCRIPTS_DIR));
  const target = fileURLToPath(new URL('../stocks.restore/', API_ROOT));
  const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).status === 0;
  rmSync(target, { recursive: true, force: true });
  const tar = join(target, 'feed.tar');
  const ok = run('git', ['fetch', '--quiet', '--depth', '1', '--no-tags', 'origin', PAGES_BRANCH])
    && spawnSync('mkdir', ['-p', target]).status === 0
    && run('git', ['archive', '--format=tar', '-o', tar, 'FETCH_HEAD', 'api/stocks'])
    && run('tar', ['-xf', tar, '-C', target]);
  rmSync(tar, { force: true });
  const dir = join(target, 'api', 'stocks');
  try { readFileSync(join(dir, 'index.json'), 'utf8'); } catch { rmSync(target, { recursive: true, force: true }); return null; }
  return ok ? dir : null;
}

/** takeHeld over the local feed from a fresh fetch of gh-pages; a failed fetch only warns, --publish checks again */
function takeHeldOfBranch(): void {
  const cwd = fileURLToPath(new URL('../', SCRIPTS_DIR));
  if (spawnSync('git', ['fetch', '--quiet', '--depth', '1', '--no-tags', 'origin', PAGES_BRANCH], { cwd, stdio: 'ignore' }).status !== 0) {
    console.warn(`[ restore   ] cannot fetch ${PAGES_BRANCH}: TradingView stamps not read`);
    return;
  }
  const taken = takeHeld(fileURLToPath(API_ROOT), 'FETCH_HEAD', cwd);
  if (taken.length) console.log(`[ restore   ] published from TradingView under 60 minutes ago, taken from ${PAGES_BRANCH}: ${listNames(taken)}`);
}

/** logos/index.json of a feed folder, null when it has no logos */
const logosIndexText = (dir: string): string | null => { try { return readFileSync(join(dir, 'logos', 'index.json'), 'utf8'); } catch { return null; } };

/** Replaces the local feed through `swap` and keeps the local logos when the new feed has none or older ones */
async function swapFeedKeepingLogos(swap: () => Promise<void>): Promise<void> {
  const root = fileURLToPath(API_ROOT).replace(/\/$/, '');
  const logos = join(root, 'logos');
  const keep = `${root}.logos-keep`;
  rmSync(keep, { recursive: true, force: true });
  const localText = logosIndexText(root);
  if (localText !== null) renameSync(logos, keep);
  try { await swap(); }
  finally {
    if (localText !== null) {
      if (pickLogos(localText, logosIndexText(root)) === 'local') {
        rmSync(logos, { recursive: true, force: true });
        mkdirSync(root, { recursive: true });
        renameSync(keep, logos);
      } else rmSync(keep, { recursive: true, force: true });
    }
  }
}

/** Only the logos out of the gh-pages branch, into a local feed that is kept; false when any step fails, the local folder is then untouched */
function branchLogos(): boolean {
  const repo = fileURLToPath(new URL('../', SCRIPTS_DIR));
  const target = fileURLToPath(new URL('../stocks.restore/', API_ROOT));
  const tar = join(target, 'logos.tar');
  const unpacked = join(target, 'api', 'stocks', 'logos');
  const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).status === 0;
  try {
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    const ok = run('git', ['fetch', '--quiet', '--depth', '1', '--no-tags', 'origin', PAGES_BRANCH])
      && run('git', ['archive', '--format=tar', '-o', tar, 'FETCH_HEAD', 'api/stocks/logos'])
      && run('tar', ['-xf', tar, '-C', target]);
    if (!ok || logosIndexText(join(target, 'api', 'stocks')) === null) return false;
    const files = readdirSync(unpacked).length;
    rmSync(logosDir(), { recursive: true, force: true });
    renameSync(unpacked, fileURLToPath(logosDir()).replace(/\/$/, ''));
    console.log(`[ restore   ] logos: ${files} files from the ${PAGES_BRANCH} branch`);
    return true;
  } catch { return false; } finally { rmSync(target, { recursive: true, force: true }); }
}

/**
 * --restore-from [url]: downloads a published feed (index.json, update-state.json, every company meta.json and the
 * history pages its meta lists) into api/stocks, so the updater starts from the previous published state. This repo's
 * own site comes out of the gh-pages branch in one git fetch after the index.json check (branchFeed); a request per
 * file only for another site or when git cannot fetch the branch, a 429 there waits 10 s, 20 s, 40 s.
 * Refuses to overwrite a local index.json unless replace is set (-y, --yes): then api/stocks is removed after the published
 * index.json was fetched and checked, so a missing or broken site never empties the local feed. index.json is written last,
 * so an interrupted restore can simply be rerun.
 * Returns null when the site has no feed yet (404 on index.json): the next update then runs from an empty state.
 */
export async function restoreFeed(base: string = PUBLISHED_FEED_URL, concurrency = 8, replace = false, ifNewer = false): Promise<{ companies: number; files: number } | null> {
  const root = base.endsWith('/') ? base : `${base}/`;
  const local = await readJson(indexFile());
  if (!replace && !ifNewer && local) throw new Error(`--restore-from: ${fileURLToPath(indexFile())} exists; add -y (--yes) or remove ${fileURLToPath(API_ROOT)} first to replace the local feed`);
  const indexText = await fetchFeedFile(`${root}index.json`);
  if (indexText === null) return null;
  const companies = JSON.parse(indexText).companies;
  if (!Array.isArray(companies) || !companies.length) throw new Error(`--restore-from: ${root}index.json lists no companies`);
  // --if-newer: keep a local feed (the Actions cache) unless the site is newer, e.g. after a local `--publish`
  const localStamp = String(local?.generatedAt ?? '');
  if (ifNewer && local && localStamp >= String(JSON.parse(indexText).generatedAt ?? '')) {
    // logos have their own clock: a local --logos-only fill is published without a newer index.json, so the kept feed (the
    // Actions cache) would otherwise publish its older logos over it
    if (root === PUBLISHED_FEED_URL) {
      const published = await fetchFeedFile(`${root}logos/index.json`).catch(() => null);
      if (published !== null && pickLogos(logosIndexText(fileURLToPath(API_ROOT)), published) === 'restored') branchLogos();
      // on GitHub the kept feed may be of a run that overlapped a --publish from TradingView (takeHeld)
      if (process.env.GITHUB_ACTIONS) takeHeldOfBranch();
    }
    return { companies: Array.isArray(local.companies) ? local.companies.length : 0, files: 0 };
  }
  const tickers = companies.map((row: JsonRecord) => String(row?.ticker ?? ''));
  const bad = tickers.filter((t: string) => !RESTORE_TICKER.test(t));
  if (bad.length) throw new Error(`--restore-from: unexpected tickers in the index: ${listNames(bad)}`);
  // this repo's own site: the gh-pages branch in one fetch instead of a request per file (branchFeed); the index above
  // was the only request to the site
  const fromBranch = root === PUBLISHED_FEED_URL ? branchFeed() : null;
  if (fromBranch) {
    const files = readdirSync(fromBranch, { recursive: true }).length;
    await swapFeedKeepingLogos(async () => {
      await rm(API_ROOT, { recursive: true, force: true });
      await rename(fromBranch, fileURLToPath(API_ROOT).replace(/\/$/, ''));
    });
    rmSync(join(fromBranch, '..', '..'), { recursive: true, force: true });
    return { companies: tickers.length, files };
  }
  if (replace || ifNewer) await swapFeedKeepingLogos(() => rm(API_ROOT, { recursive: true, force: true }));
  let files = 0;
  let next = 0;
  let failure: unknown = null;
  const worker = async (): Promise<void> => {
    while (next < tickers.length && !failure) {
      const ticker = tickers[next];
      next += 1;
      const metaText = await fetchFeedFile(`${root}companies/${ticker}/meta.json`);
      if (metaText === null) throw new Error(`--restore-from: companies/${ticker}/meta.json is listed in the index but missing`);
      const meta = JSON.parse(metaText);
      const pages: string[] = Array.isArray(meta?.history?.pages) ? meta.history.pages.map(String) : [];
      if (meta?.ticker !== ticker || pages.some((p) => !RESTORE_PAGE.test(p))) throw new Error(`--restore-from: companies/${ticker}/meta.json does not match its ticker or lists unexpected history pages`);
      // same order as the updater: history pages, then meta.json
      for (const page of pages) {
        const pageText = await fetchFeedFile(`${root}companies/${ticker}/${page}`);
        if (pageText === null) throw new Error(`--restore-from: companies/${ticker}/${page} is listed in meta.json but missing`);
        await writeFeedFile(new URL(page, companyDir(ticker)), pageText);
        files += 1;
      }
      await writeFeedFile(new URL('meta.json', companyDir(ticker)), metaText);
      files += 1;
    }
  };
  // the first failure stops every worker, and the restore settles only after all of them stopped: no write lands after it returned
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, tickers.length)) }, () => worker().catch((error) => { failure = failure ?? error; })));
  if (failure) throw failure;
  const stateText = await fetchFeedFile(`${root}update-state.json`);
  if (stateText !== null) { await writeFeedFile(stateFile(), stateText); files += 1; }
  // the signals of the last 12 weeks and the pending preset exits (plan stage 8); none yet before the first run with --signals
  const signalsText = await fetchFeedFile(`${root}${SIGNALS_FILE}`);
  if (signalsText !== null) { await writeFeedFile(signalsFile(), signalsText); files += 1; }
  // the sectors document: frozen points and forward P/E cannot be rebuilt (optional: none before the first run with sectors)
  const sectorsText = await fetchFeedFile(`${root}${SECTORS_FILE}`).catch(() => null);
  if (sectorsText !== null) { await writeFeedFile(sectorsFile(), sectorsText); files += 1; }
  // the price ranges: optional (a 404 fills again over the next runs), an answer that is not JSON is skipped
  const rangesJson = await fetchFeedFile(`${root}${RANGES_FILE}`).catch(() => null);
  if (rangesJson !== null) { await writeFeedFile(rangesFile(), rangesJson); files += 1; }
  // the candles (pattern candles-feed): optional the same way
  const candlesJson = await fetchFeedFile(`${root}${CANDLES_FILE}`).catch(() => null);
  if (candlesJson !== null) { await writeFeedFile(candlesFile(), candlesJson); files += 1; }
  // the TradingView stamps (heldTickers): optional, only after a --publish from TradingView
  const holdJson = await fetchFeedFile(`${root}${HOLD_FILE}`).catch(() => null);
  if (holdJson !== null) { await writeFeedFile(new URL(HOLD_FILE, API_ROOT), holdJson); files += 1; }
  await writeFeedFile(indexFile(), indexText);
  return { companies: tickers.length, files: files + 1 };
}

export const PAGES_BRANCH = 'gh-pages';

/** Companies an index.json lists; throws when it is missing, broken or empty, so an empty site is never published. */
export function publishableCompanies(file: string, text: string | null): number {
  if (text === null) throw new Error(`--publish: ${file} is missing: not publishing (run ./scripts/update-data.ts or --restore-from first)`);
  let rows: unknown;
  try { rows = JSON.parse(text)?.companies; } catch { throw new Error(`--publish: ${file} is not valid JSON: not publishing`); }
  if (!Array.isArray(rows) || rows.length === 0) throw new Error(`--publish: ${file} lists no companies: not publishing`);
  return rows.length;
}

/** What gh-pages serves now, for the checks of --publish: the branch tip, the main commit its site was built from and its feed */
export interface PublishedSite { tip: string; code: string | null; companies: number; generatedAt: string }

/** A publish that lists less than this share of the published companies is a broken feed, not delistings */
export const PUBLISH_MIN_SHARE = 0.9;

type Git = (args: string[]) => { ok: boolean; out: string };
const gitIn = (cwd: string): Git => (args) => {
  const out = spawnSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
  return { ok: out.status === 0, out: String(out.stdout ?? '').trim() };
};

/** The site on gh-pages, null when the branch does not exist yet; throws when the remote cannot be read (never publish blind) */
export function publishedSite(cwd: string): PublishedSite | null {
  const git = gitIn(cwd);
  const remote = git(['ls-remote', 'origin', `refs/heads/${PAGES_BRANCH}`]);
  if (!remote.ok) throw new Error(`--publish: cannot read ${PAGES_BRANCH} of origin: not publishing`);
  if (!remote.out) return null;
  if (!git(['fetch', '--quiet', '--depth', '1', '--no-tags', 'origin', PAGES_BRANCH]).ok) throw new Error(`--publish: cannot fetch ${PAGES_BRANCH} of origin: not publishing`);
  const tip = git(['rev-parse', 'FETCH_HEAD']).out;
  const code = /^deploy: site from ([0-9a-f]{7,40}) /.exec(git(['log', '-1', '--format=%s', tip]).out)?.[1] ?? null;
  let index: JsonRecord = {};
  try { index = JSON.parse(git(['show', `${tip}:api/stocks/index.json`]).out) ?? {}; } catch { /* a broken published feed never blocks a good one */ }
  return { tip, code, companies: Array.isArray(index.companies) ? index.companies.length : 0, generatedAt: String(index.generatedAt ?? '') };
}

/** True when HEAD is behind the commit the published site was built from; false when that commit is unknown here (a shallow checkout of the newest main) */
export function codeIsOlder(cwd: string, code: string | null): boolean {
  if (!code) return false;
  const git = gitIn(cwd);
  const resolve = () => git(['rev-parse', '--quiet', '--verify', `${code}^{commit}`]);
  let published = resolve();
  // a local checkout that was not pulled does not know the commit yet
  if (!published.ok && git(['fetch', '--quiet', '--no-tags', 'origin', 'main']).ok) published = resolve();
  return published.ok && published.out !== git(['rev-parse', 'HEAD']).out && git(['merge-base', '--is-ancestor', 'HEAD', published.out]).ok;
}

/** Why this site must not replace the published one, null when it may: older code, an older feed, or far fewer companies */
export function publishRefusal(next: { olderCode: boolean; companies: number; generatedAt: string }, published: PublishedSite | null): string | null {
  if (!published) return null;
  if (next.olderCode) return `the site was built from newer code (${published.code}): pull main and build again`;
  if (next.generatedAt && published.generatedAt > next.generatedAt) return `the published feed is newer (${published.generatedAt}) than this one (${next.generatedAt}): run --restore-from --if-newer and build again`;
  if (next.companies < published.companies * PUBLISH_MIN_SHARE) return `this feed lists ${next.companies} companies, the published one ${published.companies}`;
  return null;
}

/** Force-push only over the tip that was checked (empty: the branch must not exist), so a publish that landed in between is never lost */
export const publishPushArgs = (commit: string, published: PublishedSite | null): string[] =>
  ['push', `--force-with-lease=refs/heads/${PAGES_BRANCH}:${published?.tip ?? ''}`, 'origin', `${commit}:refs/heads/${PAGES_BRANCH}`];

/**
 * --publish [--no-build] [-y]: builds the site with the local api/stocks (bun run build-github-pages) and pushes dist to the
 * gh-pages branch, which GitHub Pages serves (Deploy from a branch); locally no Actions run is needed. The workflows call
 * it with --no-build after their own build. dist becomes ONE parentless commit (plumbing with its own index inside .git,
 * no checkout of gh-pages, no clone), force-pushed, so the branch never keeps the history of a 360 MB feed; unchanged
 * files are the same blobs, a push uploads only what changed. With GITHUB_TOKEN set (Actions) the token goes through a
 * runtime-only credential helper, never into a URL, a file or the git config. Older code, an older feed or far fewer
 * companies than published are refused (publishRefusal) unless `force` is set (-y); the push holds a lease on the checked tip.
 */
export function publishSite(build = true, force = false): { companies: number; commit: string } {
  const root = fileURLToPath(new URL('../', SCRIPTS_DIR));
  const git = (args: string[], env: Record<string, string> = {}, inherit = false): string => {
    const out = spawnSync('git', args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });
    if (out.status !== 0) throw new Error(`--publish: git ${args.filter((a) => !a.startsWith('credential.')).join(' ')} failed with exit code ${out.status}`);
    return String(out.stdout ?? '').trim();
  };
  const readText = (file: string): string | null => { try { return readFileSync(file, 'utf8'); } catch { return null; } };
  if (build) {
    const local = fileURLToPath(indexFile());
    publishableCompanies(local, readText(local));
    const out = spawnSync('bun', ['run', 'build-github-pages'], { cwd: root, stdio: 'inherit' });
    if (out.status !== 0) throw new Error(`--publish: bun run build-github-pages failed with exit code ${out.status}`);
  }
  const dist = join(root, 'dist');
  const index = join(dist, 'api', 'stocks', 'index.json');
  const indexText = readText(index);
  const companies = publishableCompanies(index, indexText);
  const published = publishedSite(root);
  // a data run on GitHub that overlapped a --publish from TradingView must not put the older data back; the lease of the
  // push is on the same tip, so a publish landing after this read fails the push instead of being overwritten
  if (process.env.GITHUB_ACTIONS && published) {
    const taken = takeHeld(join(dist, 'api', 'stocks'), published.tip, root);
    if (taken.length) console.log(`[ publish   ] published from TradingView under 60 minutes ago, kept as published: ${listNames(taken)}`);
  }
  const refusal = publishRefusal({ olderCode: codeIsOlder(root, published?.code ?? null), companies, generatedAt: String(JSON.parse(indexText ?? '{}').generatedAt ?? '') }, published);
  if (refusal && !force) throw new Error(`--publish: ${refusal}: not publishing (-y publishes anyway)`);
  if (refusal) console.warn(`[ publish   ] -y: publishing although ${refusal}`);
  writeFileSync(join(dist, '.nojekyll'), '');
  // the next data round compares its feed with this digest (--feed-digest): equal -> no build, no publish
  writeFileSync(join(dist, FEED_DIGEST_FILE), `${feedDigest(join(dist, 'api', 'stocks')).digest}\n`);
  const indexEnv = { GIT_INDEX_FILE: join(git(['rev-parse', '--absolute-git-dir']), 'gh-pages-publish.index') };
  rmSync(indexEnv.GIT_INDEX_FILE, { force: true });
  try {
    git([`--work-tree=${dist}`, 'add', '--all', '--force', '.'], indexEnv);
    const tree = git(['write-tree'], indexEnv);
    const bot = process.env.GITHUB_ACTIONS ? ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'] : [];
    const commit = git([...bot, 'commit-tree', tree, '-m', `deploy: site from ${git(['rev-parse', '--short', 'HEAD'])} with ${companies} companies`]);
    const auth = process.env.GITHUB_TOKEN ? ['-c', 'credential.helper=', '-c', 'credential.helper=!f() { if test "$1" = get; then printf "username=x-access-token\\npassword=%s\\n" "$GITHUB_TOKEN"; fi; }; f'] : [];
    git([...auth, ...publishPushArgs(commit, published)], {}, true);
    return { companies, commit };
  } finally {
    rmSync(indexEnv.GIT_INDEX_FILE, { force: true });
  }
}

// ---------------------------------------------------------------------------
// feed digest (plan data-update-rounds 7.3): a data round whose feed equals the published one builds and publishes nothing

/** The site file with the digest of the feed it serves; every --publish writes it next to index.html (outside api/stocks). */
export const FEED_DIGEST_FILE = 'feed-digest.txt';
/** Our own clock, not data: the same keys the data commit of the ETF brands ignores (etf-std data-commit.block.ts). */
const CLOCK_KEYS = ['generatedAt', 'catalogReadAt', 'savedAt'];
const CLOCK_KEY = /^(generated|fetched|saved|checked|read|built)At$|ReadAt$/;

/** Parsed JSON without our clock fields (any depth) and with sorted object keys, serialized. */
export function canonicalJson(value: unknown): string {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v === null || typeof v !== 'object') return v;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v as Record<string, unknown>).sort()) if (!CLOCK_KEYS.includes(key) && !CLOCK_KEY.test(key)) out[key] = strip((v as Record<string, unknown>)[key]);
    return out;
  };
  return JSON.stringify(strip(value));
}

/** sha256 over every file of a feed folder in path order: the canonical form for *.json that parses, else the bytes. An empty or missing folder has 0 files. */
export function feedDigest(dir: string): { digest: string; files: number } {
  let names: string[] = [];
  try { names = (readdirSync(dir, { recursive: true }) as string[]).map(String).sort(); } catch { /* no feed */ }
  const hash = createHash('sha256');
  let files = 0;
  for (const name of names) {
    let bytes: Buffer;
    try { bytes = readFileSync(join(dir, name)); } catch { continue; } // a folder
    let body: string | Buffer = bytes;
    if (name.endsWith('.json')) { try { body = canonicalJson(JSON.parse(bytes.toString('utf8'))); } catch { /* not JSON: the bytes */ } }
    hash.update(`${name.split('\\').join('/')}\0`);
    hash.update(body);
    hash.update('\0');
    files += 1;
  }
  return { digest: hash.digest('hex'), files };
}

/** Build and publish only when the feed differs from the published one; an unreadable published digest publishes (never a stale site). */
export function publishDecision(local: { digest: string; files: number }, published: string | null, reason = 'none published yet'): { publish: boolean; line: string } {
  const own = `feed digest ${local.digest.slice(0, 12)} (${local.files} files)`;
  if (published === local.digest) return { publish: false, line: `${own} equals the published one: no build, no publish` };
  if (published === null) return { publish: true, line: `${own}, the published digest is unreadable (${reason}): build and publish` };
  return { publish: true, line: `${own} differs from the published ${published.slice(0, 12)}: build and publish` };
}

/** The digest the site was last published with, or the reason it cannot be read. */
async function publishedDigest(site: string): Promise<{ digest: string | null; reason: string }> {
  try {
    const response = await fetch(`${site}${FEED_DIGEST_FILE}?run=${Date.now()}`, { cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) return { digest: null, reason: `HTTP ${response.status}` };
    const text = (await response.text()).trim();
    return /^[0-9a-f]{64}$/.test(text) ? { digest: text, reason: '' } : { digest: null, reason: 'not a sha256' };
  } catch (error) { return { digest: null, reason: error instanceof Error ? error.message : String(error) }; }
}

/** --feed-digest: compares the local api/stocks with the published feed, prints the verdict and writes publish=true|false to $GITHUB_OUTPUT. */
async function compareWithPublished(site: string): Promise<void> {
  const published = await publishedDigest(site);
  const decision = publishDecision(feedDigest(fileURLToPath(API_ROOT)), published.digest, published.reason);
  console.log(`[ digest    ] ${decision.line}`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `publish=${decision.publish}\n`, 'utf8');
}

/** Watchlist tickers: All.txt splits on whitespace, commas and semicolons, All.csv takes the first cell of each row; "NYSE:TTE" and BRK.B work, a header cell is ignored. */
export function parseWatchlist(text: string, csv = false): string[] {
  const cells = csv ? text.split(/\r?\n/).map((line) => line.split(/[,;\t]/)[0] ?? '') : text.split(/[\s,;]+/);
  const out = new Set<string>();
  for (const cell of cells) {
    const ticker = watchTicker(cell);
    if (/^[A-Z0-9][A-Z0-9-]*$/.test(ticker) && ticker !== 'SYMBOL' && ticker !== 'TICKER') out.add(ticker);
  }
  return Array.from(out);
}

const watchTicker = (cell: string) => normalizeTicker(cell.replace(/["']/g, '').trim().replace(/^[A-Za-z]+:/, '').replace(/[/\s_]+/g, '-'));

/**
 * Maps watchlist spellings to known tickers: TICKER_ALIASES first, then an exact match, else the one known ticker
 * with the same letters (BRKB -> BRK-B); an ambiguous or unknown one stays as written.
 */
export function resolveWatchlist(list: Iterable<string>, known: Iterable<string>, aliases: Record<string, string[]> = TICKER_ALIASES): Set<string> {
  const alias = new Map<string, string>();
  for (const [ticker, spellings] of Object.entries(aliases)) for (const spelling of spellings) alias.set(watchTicker(spelling), watchTicker(ticker));
  const compact = (ticker: string) => ticker.replace(/[^A-Z0-9]/g, '');
  const exact = new Set(known);
  const byLetters = new Map<string, string[]>();
  exact.forEach((ticker) => byLetters.set(compact(ticker), [...(byLetters.get(compact(ticker)) ?? []), ticker]));
  const out = new Set<string>();
  for (const ticker of Array.from(list)) {
    const same = byLetters.get(compact(ticker)) ?? [];
    out.add(alias.get(ticker) ?? (exact.has(ticker) || same.length !== 1 ? ticker : same[0]));
  }
  return out;
}

/** scripts/All.txt, else scripts/All.csv: the first one that lists tickers is the owner's list (isMine); no file or an empty one means no list. */
export async function readWatchlist(): Promise<{ file: string; tickers: Set<string> } | null> {
  for (const file of ['All.txt', 'All.csv']) {
    let text: string;
    try { text = await readFile(fileURLToPath(new URL(file, WATCHLIST_DIR)), 'utf8'); } catch { continue; }
    const tickers = parseWatchlist(text, file.endsWith('.csv'));
    if (tickers.length) return { file, tickers: new Set(tickers) };
  }
  return null;
}

/**
 * The owner's list (scripts/All.txt or All.csv) as the screener's "Mine" preset reads it (plan 1.1): every row gets isMine, and the
 * index lists every ticker of the file in mineTickers, also the ETFs and funds that are not in the stock feed. No list: isMine false
 */
export function withIsMine(row: JsonRecord, mine: ReadonlySet<string> | null): JsonRecord {
  return { ...row, isMine: mine ? mine.has(String(row.ticker)) : false };
}

export function indexDocument(companies: JsonRecord[], mineTickers?: string[]): JsonRecord {
  return {
    schemaVersion: FEED_SCHEMA_VERSION,
    generatedAt: stamp(),
    source: {
      provider: 'U.S. exchange-listed stocks (Nasdaq, NYSE, Cboe)', market: 'us', universe: SEC_TICKERS_URL, fundamentals: 'SEC EDGAR XBRL companyfacts (annual 10-K; 10-K and 10-Q quarters and TTM in companies/<T>/meta.json fundamentals.sec)',
      history: 'Yahoo Finance public chart API (adjusted close)', snapshot: 'Yahoo Finance quoteSummary (market cap, TTM and forward valuation)',
    },
    counts: { companies: companies.length },
    ...(mineTickers ? { mineTickers } : {}),
    companies,
  };
}

const scoresFile = () => new URL(SCORES_FILE, API_ROOT);
const criteriaFile = () => new URL(CRITERIA_FILE, API_ROOT);
const RANGES_FILE = 'ranges.json';
const rangesFile = () => new URL(RANGES_FILE, API_ROOT);
const CANDLES_FILE = 'candles.json';
const candlesFile = () => new URL(CANDLES_FILE, API_ROOT);

const logosDir = () => new URL('logos/', API_ROOT);
function logosIo(): LogosIo {
  const dir = fileURLToPath(logosDir());
  return {
    fetch: (url, init) => fetch(url, init),
    sleep,
    now: () => Date.now(),
    read: (name) => { try { return readFileSync(join(dir, name)); } catch { return null; } },
    write: (name, bytes) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, `${name}.tmp`), bytes); renameSync(join(dir, `${name}.tmp`), join(dir, name)); },
    remove: (name) => rmSync(join(dir, name), { force: true }),
    list: () => { try { return readdirSync(dir).filter((name) => !name.endsWith('.tmp')).sort(); } catch { return []; } },
    log: (line) => console.log(line),
  };
}

/** api/stocks/logos (scripts/logos/logos.ts): one bounded round, or everything with all. Extra data: a failure is one log line, never a red run */
export async function refreshLogos(all: boolean, fresh = false): Promise<LogosReport | null> {
  try {
    const rows: JsonRecord[] = (await readJson(indexFile()))?.companies ?? [];
    const companies = rows.map((row) => ({ ticker: String(row?.ticker ?? ''), cik: Number(row?.cik) })).filter((c) => RESTORE_TICKER.test(c.ticker) && Number.isFinite(c.cik) && c.cik > 0);
    if (!companies.length) { console.log('[ logos     ] skipped: no index.json'); return null; }
    const report = await runLogos(logosIo(), companies, { all, fresh });
    console.log(`[ logos     ] ${logosLine(report)}`);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `- logos: ${logosLine(report)}\n`, 'utf8');
    return report;
  } catch (error) {
    console.log(`[ logos     ] skipped: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * api/stocks/scores.json (perf plan stage 2): the scoring and base preset bits of every stock row, computed by the same core the
 * page runs, so the page skips computeScoring on load when the key matches. Stocks only: no ETF brand feed is read (the ETFs hub
 * scores its funds itself, hub plan H4). Every update run and --publish write it; zero diff when nothing moved
 */
export async function writeScores(options: { also?: URL } = {}): Promise<ScoresSnapshot> {
  const index = await readIndexFile();
  if (!index || !Array.isArray(index.companies)) throw new Error(`${fileURLToPath(indexFile())} is missing or has no companies`);
  const root = fileURLToPath(new URL('../', SCRIPTS_DIR));
  // a feed published before the dividend cut fields: filled here too, so the deploy of the new code needs no data run
  let filled = false;
  for (let i = 0; i < index.companies.length; i += 1) {
    const row = index.companies[i] as JsonRecord;
    index.companies[i] = await withDividendCuts(row);
    filled ||= index.companies[i] !== row;
  }
  if (filled) {
    await writeFeedFile(indexFile(), slimIndexText(index));
    if (options.also) await writeFeedFile(new URL('index.json', options.also), await readFile(indexFile(), 'utf8'));
  }
  const presets = loadPresets(BASE_PRESET_DIR).filter((p) => !validatePreset(p).length);
  let peers = {};
  try { peers = mergePeers(parsePeersText(readFileSync(join(root, 'user-data', 'peers.json'), 'utf8')).groups, {}); } catch { /* no peer groups */ }
  const companies: unknown[] = index.companies;
  const mine = feedMineSet(companies as JsonRecord[], Array.isArray(index.mineTickers) ? index.mineTickers.map(String) : null);
  const stockRows = storeRows(companies, mine);
  const input = { config: loadScoringConfig(), presets, peers, feed: { generatedAt: String(index.generatedAt ?? ''), companies: companies.length } };
  const snapshot = buildScoresSnapshot(input, stockRows);
  await writeIfChanged(scoresFile(), snapshot, (v) => scoresText(v as ScoresSnapshot));
  if (options.also) await writeFeedFile(new URL(SCORES_FILE, options.also), await readFile(scoresFile(), 'utf8'));
  console.log(`[ scores    ] ${SCORES_FILE}: ${snapshot.stocks.rows.length} stocks`);
  const criteria = await writeCriteria(companies as JsonRecord[], stockRows, String(index.generatedAt ?? ''), presets.filter((p) => BUY_PRESET_IDS.indexOf(p.id) >= 0));
  if (options.also) await writeFeedFile(new URL(CRITERIA_FILE, options.also), await readFile(criteriaFile(), 'utf8'));
  console.log(`[ criteria  ] ${CRITERIA_FILE}: ${criteria.rows.length} stocks`);
  return snapshot;
}

/**
 * api/stocks/criteria.json (plan buy-scorecards-f7ee2b56, 6.2): the buy criteria of every stock row (integers, group sums, stops, tags,
 * rank) for the ticker page's readers and accounts. The feed clock is its generatedAt, so a rerun on the same feed writes nothing;
 * over 3 MB it throws and the old file stays
 */
async function writeCriteria(companies: JsonRecord[], stockRows: ReturnType<typeof storeRows>, generatedAt: string, presets: Preset[]): Promise<CriteriaSnapshot> {
  const byTicker = new Map<string, JsonRecord>();
  companies.forEach((c) => { if (typeof c.ticker === 'string' && !byTicker.has(c.ticker)) byTicker.set(c.ticker, c); });
  const rows = stockRows.map((r) => { const c = byTicker.get(r.ticker) ?? {}; return { ...r, name: typeof c.name === 'string' ? c.name : null, price: typeof c.price === 'number' ? c.price : null }; });
  const priceAsOf = companies.map((c) => (typeof c.asOfDate === 'string' ? c.asOfDate : '')).reduce((a, b) => (b > a ? b : a), '');
  const snapshot = buildCriteriaSnapshot(rows, generatedAt, { presets, priceAsOf: priceAsOf || null });
  await writeIfChanged(criteriaFile(), snapshot, (v) => criteriaText(v as CriteriaSnapshot));
  return snapshot;
}

/**
 * api/stocks/sectors.json (sector P/E plan, step 2): the P/E of the 11 sectors and the S&P 500 and Nasdaq-100 over time, built by
 * the core in src/core/sectors from the companies of this feed. Every data run and every --publish writes it, on its own:
 * - membership (which stock is in which sector or index) is refreshed every time, from the published SPDR and Invesco feeds, else
 *   the sibling clones, else the membership stored in the previous document
 * - the SPY and QQQ price history (drawdown and the -10% ladder of the index strip) the same way, else no drawdown
 * - every month-end the feed can compute at the required coverage and that is not stored yet is added (the first run fills the whole
 *   history, a later run the months that became computable); stored points are frozen and never rewritten, except the points of
 *   an older calculation `method`, computed again on their own dates with their recorded forward P/E (src/core/sectors/document.ts)
 * Every fallback is a warning in the log and in the step summary, never silent. Deliberate, owner-approved exception to hub plan
 * H4 (Stocks reads no ETF brand feed): only the holdings lists of the sector and index funds and the SPY and QQQ price histories
 */
const SECTORS_FILE = 'sectors.json';
const sectorsFile = () => new URL(SECTORS_FILE, API_ROOT);
const BRAND_SITES: Record<GroupDef['provider'], string> = { spdr: 'https://daggerok.github.io/SPDR/', invesco: 'https://daggerok.github.io/Invesco/' };
const BRAND_MAX_PAGES = 60;
let brandSources: { sites: Record<GroupDef['provider'], string>; reposDir: string | undefined } = { sites: BRAND_SITES, reposDir: undefined };
/** Tests: where the brand feeds are read from (sites and the folder holding the sibling clones); returns the previous setting */
export function useBrandSources(next: { sites?: Record<GroupDef['provider'], string>; reposDir?: string }): typeof brandSources {
  const previous = brandSources;
  brandSources = { sites: next.sites ?? BRAND_SITES, reposDir: next.reposDir };
  return previous;
}

/** All pages (`001.json`, ... up to the first 404) of one fund folder of a published brand feed; null when the first page is missing */
async function publishedFundRows(def: GroupDef, kind: 'holdings' | 'history'): Promise<HoldingRow[] | null> {
  const rows: HoldingRow[] = [];
  for (let n = 1; n <= BRAND_MAX_PAGES; n += 1) {
    const text = await fetchFeedFile(`${brandSources.sites[def.provider]}${PROVIDER_FEEDS[def.provider].funds}/${def.fund}/${kind}/${String(n).padStart(3, '0')}.json`);
    if (text === null) break;
    const doc = JSON.parse(text) as { rows?: HoldingRow[] };
    (doc.rows ?? []).forEach((r) => rows.push(r));
  }
  return rows.length ? rows : null;
}

export type SectorsResult = { written: boolean; groups: number; months: number; warnings: string[] };

export async function writeSectors(options: { backfill?: boolean; now?: Date; also?: URL } = {}): Promise<SectorsResult | null> {
  const config = loadSectorsConfig();
  const warnings: string[] = [];
  const previous = (await readJson(sectorsFile())) as unknown as SectorsDoc | null;
  const reposDir = brandSources.reposDir;
  const holdings: HoldingsSource[] = [(def) => publishedFundRows(def, 'holdings'), siblingHoldingsSource(reposDir)];
  const loaded = await loadMembership(config, holdings);
  const merged = mergeMembership(config, loaded.membership, previous?.membership ?? null);
  const defs = config.indexes.concat(config.sectors);
  const kept = defs.filter((d) => loaded.failed.includes(d.fund) && merged.fallback.includes(d.id)).map((d) => d.fund);
  const dropped = loaded.failed.filter((fund) => !kept.includes(fund));
  if (kept.length) warnings.push(`membership of ${kept.join(', ')}: no brand feed gave it, the stored list is kept`);
  if (dropped.length) warnings.push(`membership of ${dropped.join(', ')}: no brand feed gave it and nothing is stored, the group is left out`);
  if (!merged.membership.groups.sp500) {
    warnings.push('the sp500 membership is unavailable (no brand feed, nothing stored): sectors.json not written');
    reportSectorsWarnings(warnings);
    return null;
  }
  const companies = loadCompanies(merged.membership, fileURLToPath(API_ROOT));
  const indexCloses: Record<string, Close[] | undefined> = {};
  const closeSources: ClosesSource[] = [
    async (def) => { const rows = await publishedFundRows(def, 'history'); const closes = rows ? parseFundCloses(def.provider, rows) : []; return closes.length ? closes : null; },
    siblingClosesSource(reposDir),
  ];
  for (const def of config.indexes) {
    for (const source of closeSources) {
      try { indexCloses[def.id] = (await source(def)) ?? undefined; } catch { indexCloses[def.id] = undefined; }
      if (indexCloses[def.id]) break;
    }
    if (!indexCloses[def.id]) warnings.push(`${def.fund} price history: no brand feed gave it, no drawdown for ${def.id}`);
  }
  // the NAV of SPY and the close of QQQ are the price series; the history of a fund holds every day since its start
  const doc = buildSectorsDoc({ previous, companies, membership: merged.membership, config, nowNy: nyDateTime(options.now ?? new Date()), backfill: options.backfill ?? true, indexCloses });
  if (doc.diagnostics.missing.length) warnings.push(`${doc.diagnostics.missing.length} members are not in the stock feed (${listNames(doc.diagnostics.missing, 10)}): left out of the sums`);
  const written = await writeIfChanged(sectorsFile(), doc, compactIndexText);
  if (options.also) await writeFeedFile(new URL(SECTORS_FILE, options.also), await readFile(sectorsFile(), 'utf8'));
  const groups = Object.keys(doc.indexes).length + Object.keys(doc.sectors).length;
  const months = Object.keys(doc.sectors).reduce((n, id) => n + doc.sectors[id].monthly.length, 0);
  console.log(`[ sectors   ] ${SECTORS_FILE}: ${groups} groups, ${months} sector months, ${written ? 'written' : 'unchanged'}`);
  reportSectorsWarnings(warnings);
  return { written, groups, months, warnings };
}

function reportSectorsWarnings(warnings: string[]): void {
  for (const line of warnings) console.warn(`[ sectors   ] WARNING ${line}`);
  if (warnings.length && process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Sectors warnings\n\n${warnings.map((l) => `- ${l}\n`).join('')}\n`, 'utf8'); } catch { /* the summary is optional */ }
  }
}

/** Never stops a data run or a publish: the page works without sectors.json */
const writeSectorsSafe = (also?: URL): Promise<unknown> => writeSectors({ also }).catch((error) => console.warn(`[ sectors   ] WARNING ${SECTORS_FILE} not written: ${error instanceof Error ? error.message : String(error)}`));

/**
 * --signals (plan stage 8): the previous index (as it was before this run) and the new one give api/stocks/signals.json. The base
 * presets, the committed own presets of user-data/presets, user-data/peers.json and the scoring config are read from the repo.
 * Quiet stocks (a failed source, or not refreshed by this run) give no signals; no previous index is the first run, no signals
 */
export async function updateSignals(previous: JsonRecord | null, current: JsonRecord, quiet: string[], now: Date = new Date()): Promise<SignalsResult> {
  const sources = loadSignalSources();
  for (const warning of sources.warnings) console.warn(`[ signals   ] ${warning}`);
  const state = parseSignals(await readJson(signalsFile()));
  const result = computeSignals({ previous, current, presets: sources.presets, peers: sources.peers, scoring: sources.scoring, quiet, state, now });
  await writeIfChanged(signalsFile(), result.doc);
  const line = result.firstRun
    ? 'signals: no previous index, first run: no signals'
    : `signals: ${result.added.length} new, ${result.doc.signals.length} kept, ${result.doc.pendingExits.length} preset exits wait for a second run, ${quiet.length} quiet stocks`;
  console.log(`[ signals   ] ${line}`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n\n`, 'utf8');
  return result;
}

/**
 * --signals-issue <dir> [siteUrl]: title.txt and body.md of the weekly GitHub issue from api/stocks/signals.json (the signals of
 * the last 7 days with links to the site); prints the count and writes count=N to $GITHUB_OUTPUT, 0 means no issue
 */
export async function writeSignalsIssue(dir: string, siteUrl: string = PUBLISHED_SITE_URL, now: Date = new Date()): Promise<number> {
  const sources = loadSignalSources();
  const issue = signalsIssue(parseSignals(await readJson(signalsFile())), { now, siteUrl, names: signalNames(sources.presets, sources.scoring) });
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/title.txt`, `${issue.title}\n`, 'utf8');
  await writeFile(`${dir}/body.md`, issue.body, 'utf8');
  console.log(`[ signals   ] ${issue.title}: ${issue.count} signals -> ${dir}`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `count=${issue.count}\n`, 'utf8');
  return issue.count;
}

/** Sources whose failure leaves a published row partly as before (Outcome.degraded); `scale` is a data check, reported apart */
export const HEALTH_SOURCES = ['summary', 'fundamentals', 'sec'] as const;
/** A run is red when its failed plus degraded stocks are more than this share of the stocks it processed (owner answer Q33 a) */
export const HEALTH_RED_SHARE = 0.2;
/** Held stocks must not hide an outage: red too when more than this share of the fetched stocks failed or degraded ... */
export const HEALTH_OUTAGE_SHARE = 0.5;
/** ... and they are more than the stocks that fail in every full run (under 500) */
export const HEALTH_OUTAGE_MIN = 600;
/** A stock whose newest bar is more than this many weekdays older than the newest bar of the feed is stale */
export const STALE_SESSIONS = 5;

export type RunHealth = { red: boolean; processed: number; failed: number; degraded: number; share: number; line: string };

/**
 * Health of one run: processed = refreshed (updated or unchanged) + failed stocks (skipped ETFs, warrants and filtered stocks
 * are no stocks of the feed). `held` stocks (published from TradingView under 60 minutes ago, not fetched on purpose) are part
 * of the share's total: without them the few stocks left are mostly those that fail in every run.
 */
export function runHealth(counts: { refreshed: number; failed: number; degraded: number; held?: number }): RunHealth {
  const processed = counts.refreshed + counts.failed;
  const held = counts.held ?? 0;
  const bad = counts.failed + counts.degraded;
  const share = processed + held ? bad / (processed + held) : 0;
  const red = share > HEALTH_RED_SHARE || (bad > HEALTH_OUTAGE_MIN && bad > processed * HEALTH_OUTAGE_SHARE);
  const pct = Math.round(share * 1000) / 10;
  const of = held ? `${processed} processed and ${held} held` : `${processed} processed`;
  const line = `${red ? 'RED' : 'ok'}: ${counts.failed} failed and ${counts.degraded} degraded of ${of} stocks = ${pct}% (red above ${HEALTH_RED_SHARE * 100}%)`;
  return { red, processed, failed: counts.failed, degraded: counts.degraded, share, line };
}

/** Weekdays after `from` up to and including `to` (ISO dates; holidays count as sessions) */
export function weekdaysBetween(from: string, to: string): number {
  let n = 0;
  for (let t = Date.parse(`${from}T00:00:00Z`) + DAY_MS, end = Date.parse(`${to}T00:00:00Z`); t <= end; t += DAY_MS) {
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) n += 1;
  }
  return n;
}

/** Stocks whose newest bar (asOfDate) is more than STALE_SESSIONS weekdays before the newest bar of the whole feed, oldest first */
export function staleTickers(companies: JsonRecord[], sessions: number = STALE_SESSIONS): { asOf: string | null; tickers: string[] } {
  const dated = companies.filter((c) => typeof c.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.asOfDate));
  const asOf = dated.reduce<string | null>((max, c) => (max === null || c.asOfDate > max ? c.asOfDate : max), null);
  if (!asOf) return { asOf: null, tickers: [] };
  const stale = dated.filter((c) => weekdaysBetween(c.asOfDate, asOf) > sessions);
  stale.sort((a, b) => String(a.asOfDate).localeCompare(String(b.asOfDate)) || String(a.ticker).localeCompare(String(b.ticker)));
  return { asOf, tickers: stale.map((c) => String(c.ticker)) };
}

/** One progress line of the update: `[ n/total ] TICKER status detail` in the columns of every hub updater (etf-std OUTPUT.md,
 *  owner 2026-12-14): the tag 13 wide with the slash always in one column (n right-aligned to 4, N left-aligned to 4), the ticker 6, the status 9 (`unchanged`), so every detail starts in one column */
function progressLine(n: number, total: number, ticker: string, status: 'updated' | 'unchanged' | 'skipped' | 'failed', detail: string): string {
  return `[ ${String(n).padStart(4)}/${String(total).padEnd(4)} ] ${ticker.padEnd(6)} ${status.padEnd(9)} ${detail}`;
}

/** The stock as published: meta.json and the rows of its history pages, for `changed=` of the progress line */
async function publishedStock(ticker: string): Promise<PublishedStock> {
  const dir = companyDir(ticker);
  const meta = await readJson(new URL('meta.json', dir));
  const pages: unknown = meta?.history && (meta.history as JsonRecord).pages;
  let history: unknown[] = [];
  for (const page of Array.isArray(pages) ? pages : []) {
    const rows = (await readJson(new URL(String(page), dir)))?.rows;
    if (Array.isArray(rows)) history = history.concat(rows);
  }
  return { meta, history };
}

export async function run(controls: Record<string, string | undefined>, options: { deadlineMs?: number; signals?: boolean; logos?: boolean; now?: Date } = {}): Promise<{ updated: number; unchanged: number; skipped: number; failed: number; rows: number; signals: number | null; health: RunHealth; spliced: string[]; stale: string[] }> {
  const config = readConfig(controls);
  if (!config.secUa) throw new Error(SEC_UA_MISSING); // fail fast: every data run reads the SEC ticker table first
  secUa = config.secUa;
  requestSleepSeconds = config.requestSleep;
  pacing = newPacing(config.concurrency);
  verboseOutput = config.verbose;
  yahooSession = null;
  yahooSessionRetryAt = 0;
  fxCache = new Map<string, Promise<FxSeries>>();
  instanceReads = newInstanceReads();
  capexReads = newCapexReads();

  const secTickers = await fetchJson(SEC_TICKERS_URL, '[ universe  ] SEC ticker table', config);
  const table = withMovedTickers(parseSecTickers(secTickers));
  const previous = await readPreviousRows(table);
  const previousIndex = options.signals ? await readIndexFile() : null; // the snapshot the signals compare with
  // scripts/All.txt or All.csv (plan 1.1): the owner's list only sets isMine and mineTickers, it no longer narrows the feed
  const watchlist = await readWatchlist();
  const allowed = watchlist ? resolveWatchlist(watchlist.tickers, Array.from(table.keys()).concat(Array.from(previous.keys()))) : null;
  if (watchlist && allowed) console.log(`[ universe  ] watchlist scripts/${watchlist.file}: ${allowed.size} tickers (isMine)`);
  const wanted = Array.from(config.tickers ?? table.keys());
  // a run on GitHub leaves a ticker just published from TradingView alone; a run on the owner's machine refreshes it
  const held = process.env.GITHUB_ACTIONS ? await heldTickers(options.now ?? new Date()) : new Set<string>();
  const kept = wanted.filter((ticker) => held.has(ticker)).sort();
  if (kept.length) console.log(`[ universe  ] published from TradingView under 60 minutes ago, kept as published: ${listNames(kept)}`);
  const universe: Listing[] = [];
  const companyTickers = tickersByCompany(table.values());
  const kindOf = (ticker: string, cik: unknown) => shareKind({ ticker, cik: Number(cik) }, companyTickers.get(Number(cik)) ?? []);
  const notShares: Record<string, number> = {}; // left out before any request, by kind
  let failed = 0;
  const failedRows: string[] = []; // `TICKER (reason)` of every failed stock, for the step summary
  let heldStocks = 0; // held stocks this run would have fetched (runHealth)
  for (const ticker of wanted.sort()) {
    const listing = table.get(ticker);
    if (!listing && MOVED_STOCKS[ticker]) { console.warn(`[ universe  ] ${ticker}: skipped, it trades as ${MOVED_STOCKS[ticker].to} now`); continue; }
    if (!listing) { if (config.tickers && !held.has(ticker)) { failed += 1; failedRows.push(`${ticker} (not in the SEC exchange table)`); console.warn(`[ universe  ] ${ticker}: not found in the SEC exchange table`); } continue; }
    if (!config.exchanges.has(listing.exchange.toUpperCase())) { if (config.tickers) console.warn(`[ universe  ] ${ticker}: skipped, listed on ${listing.exchange}`); continue; }
    const removed = sameCompany(REMOVED_STOCKS, ticker, listing.cik);
    if (removed) { if (config.tickers) console.warn(`[ universe  ] ${ticker}: skipped, ${removed.why} since ${removed.since} (${removed.now})`); continue; }
    const kind = kindOf(ticker, listing.cik);
    if (kind && kind !== 'ordinary') { notShares[kind] = (notShares[kind] ?? 0) + 1; if (config.tickers) console.warn(`[ universe  ] ${ticker}: skipped, not an ordinary share (${kind})`); continue; }
    // an explicit TICKERS list and the owner's watchlist always win over the preferred, warrant, right and unit filter
    if (!config.tickers && !(allowed && allowed.has(ticker)) && !isOperatingTicker(ticker)) continue;
    if (held.has(ticker)) { heldStocks += 1; continue; }
    universe.push(kind === 'ordinary' ? { ...listing, ordinary: true } : listing);
  }
  if (Object.keys(notShares).length) console.log(`[ universe  ] not ordinary shares, left out: ${Object.keys(notShares).sort().map((kind) => `${notShares[kind]} ${kind}`).join(', ')}`);
  if (allowed) {
    const unlisted = Array.from(allowed).filter((t) => !table.has(t)).sort();
    if (unlisted.length) console.log(`[ universe  ] ${unlisted.length} watchlist tickers are not in the SEC exchange table (ETFs, funds): ${listNames(unlisted)}`);
  }
  console.log(`[ universe  ] ${universe.length} stocks on ${Array.from(config.exchanges).join(', ')}`);

  // Rotation: full-universe runs continue after the committed cursor (a run that stops at MAX_FETCHES or the soft deadline resumes there);
  // runs with an explicit TICKERS list never read or move it. The watchlist stocks go first in every full-universe run, so the
  // owner's stocks stay weekly fresh while the rotation fills and refreshes the rest of the universe over several runs
  const rotate = !config.tickers;
  const state = (await readJson(stateFile())) ?? {};
  const cursor = rotate ? String(state.cursor ?? '') : '';
  const mine = rotate && allowed ? universe.filter((l) => allowed.has(l.ticker)) : [];
  const rest = mine.length ? universe.filter((l) => !(allowed as Set<string>).has(l.ticker)) : universe;
  const at = cursor ? rest.findIndex((l) => l.ticker > cursor) : -1;
  const queue = mine.concat(at > 0 ? rest.slice(at).concat(rest.slice(0, at)) : rest);
  const mineSet = new Set(mine.map((l) => l.ticker));
  const total = config.maxFetches > 0 ? Math.min(config.maxFetches, queue.length) : queue.length;
  const results: JsonRecord[] = [];
  const freshRanges = new Map<string, PriceRanges>(); // api/stocks/ranges.json: the stocks this run refreshed with a chart
  const freshCandles = new Map<string, PriceCandles>(); // api/stocks/candles.json: the same stocks
  const clean = new Set<string>(); // refreshed in this run with every source answering
  const degradedBy: Record<string, string[]> = { summary: [], fundamentals: [], sec: [], scale: [] }; // tickers per failed or withheld source
  let degradedRows = 0; // updated stocks with at least one failed HEALTH_SOURCES source
  const spliced: string[] = []; // Yahoo's chart starts after the published history: published rows kept before it
  const checkFails: Record<string, string[]> = { balance: [], grossProfit: [], quarterSum: [], scale: [] };
  const started = Date.now();
  let processed = 0;
  let skipped = 0;
  let updated = 0; // refreshed stocks with new data; the other rows of `results` are unchanged
  let lastTicker: string | null = cursor || null;
  const deadlineMs = options.deadlineMs ?? SOFT_DEADLINE_MS;

  // off the valid exchanges -> why; a full run drops these rows below
  const offExchange = new Map<string, string>();
  if (!config.tickers) {
    // the ticker is gone from the SEC table and its company is there over the counter only (often under a new ticker, KPTI -> KPTIQ)
    const otcCiks = overTheCounterCiks(secTickers);
    const frozen = frozenRows(previous, table);
    const byCik = frozen.filter((ticker) => otcCiks.has(Number(previous.get(ticker)?.cik)));
    for (const ticker of byCik) offExchange.set(ticker, 'SEC OTC by CIK');
    for (const ticker of await overTheCounterFrozen(frozen.filter((ticker) => byCik.indexOf(ticker) < 0), config)) offExchange.set(ticker, 'Yahoo OTC');
  }
  for (const ticker of Array.from(previous.keys())) {
    const listing = table.get(ticker);
    if (listing && VALID_EXCHANGES.indexOf(listing.exchange.toUpperCase()) < 0) offExchange.set(ticker, `SEC ${listing.exchange}`);
  }

  const worker = async (): Promise<void> => {
    for (;;) {
      if (config.maxFetches > 0 && processed >= config.maxFetches) return;
      if (Date.now() - started > deadlineMs) return;
      const listing = queue.shift();
      if (!listing) return;
      if (!mineSet.has(listing.ticker)) lastTicker = listing.ticker; // the cursor follows the rotation only
      const n = ++processed;
      try {
        const published = await publishedStock(listing.ticker);
        const out = await processCompany(listing, config, previous.get(listing.ticker) ?? null);
        if ('skipped' in out && out.overTheCounter && previous.has(listing.ticker)) offExchange.set(listing.ticker, 'Yahoo OTC');
        if ('skipped' in out) { skipped += 1; console.log(progressLine(n, total, listing.ticker, 'skipped', out.skipped)); continue; }
        results.push(out.row);
        if (out.changed) updated += 1;
        if (out.ranges) freshRanges.set(listing.ticker, out.ranges);
        if (out.candles) freshCandles.set(listing.ticker, out.candles);
        if (!out.degraded) clean.add(listing.ticker);
        for (const source of out.degraded ?? []) degradedBy[source]?.push(listing.ticker);
        if ((out.degraded ?? []).some((source) => (HEALTH_SOURCES as readonly string[]).includes(source))) degradedRows += 1;
        if (out.spliced) spliced.push(listing.ticker);
        for (const name of Object.keys(checkFails)) if (out.checks?.[name] && out.checks[name].ok === false) checkFails[name].push(`${listing.ticker} ${out.checks[name].diffPct}%${out.checks[name].scaleError ? ' withheld' : out.checks[name].bookRatio !== undefined ? ' book ok' : ''}`);
        const m = out.row.metrics;
        const changed = out.changed ? changedGroups(published, await publishedStock(listing.ticker)) : '';
        console.log(progressLine(n, total, listing.ticker, out.changed ? 'updated' : 'unchanged', `cap ${m.marketCap === null ? '-' : `$${round(m.marketCap / 1e9, 1)}B`}  P/E ${m.pe ?? '-'}  FY ${out.row.fundamentalsAsOf ?? '-'}${changed ? `  changed=${changed}` : ''}`));
      } catch (error) {
        failed += 1;
        const reason = error instanceof Error ? error.message : String(error);
        failedRows.push(`${listing.ticker} (${reason.length > 160 ? `${reason.slice(0, 157)}...` : reason})`);
        console.warn(progressLine(n, total, listing.ticker, 'failed', reason));
      }
    }
  };
  await Promise.all(Array.from({ length: config.concurrency }, () => worker()));

  // Filtered, bounded, skipped and failed companies keep their published row: the index shrinks only by the two rules below.
  const byTicker = new Map<string, JsonRecord>(previous);
  const added = results.filter((r) => !previous.has(String(r.ticker))).map((r) => String(r.ticker));
  for (const row of results) byTicker.set(String(row.ticker), row);
  // Delisted: no longer in the SEC exchange table AND no fresh price for 60 days (both, so a transient gap in the table never drops a live stock).
  const delisted: string[] = [];
  if (!config.tickers) {
    const staleBefore = delistedBefore();
    for (const [ticker, row] of Array.from(byTicker)) {
      if (!table.has(ticker) && String(row.asOfDate ?? '') < staleBefore) { byTicker.delete(ticker); delisted.push(ticker); }
    }
  }
  // off the valid exchanges: out of the feed at once, however fresh the price
  let dropped = config.tickers ? [] : Array.from(offExchange.keys()).filter((ticker) => byTicker.has(ticker)).sort();
  if (dropped.length > maxOffExchange(previous.size)) {
    console.warn(`[ exchange  ] WARNING ${dropped.length} of ${previous.size} published stocks look off the valid exchanges: a broken source, none is dropped`);
    dropped = [];
  }
  // the proven lists need no guard: they do not come from a source that can break
  if (!config.tickers) {
    for (const [ticker, row] of Array.from(byTicker)) {
      const removed = sameCompany(REMOVED_STOCKS, ticker, row.cik);
      const moved = sameCompany(MOVED_STOCKS, ticker, row.cik);
      if (moved && !byTicker.has(moved.to)) { console.warn(`[ exchange  ] ${ticker}: trades as ${moved.to} now, which is not in the feed yet: kept`); continue; }
      if (!removed && !moved) continue;
      offExchange.set(ticker, removed ? `list: ${removed.why}` : 'list: new ticker');
      if (dropped.indexOf(ticker) < 0) dropped.push(ticker);
    }
    dropped.sort();
  }
  // the stock list holds ordinary shares only: proven by a list and by the tickers of the company, so no guard either
  const notStocks = new Map<string, string>();
  if (!config.tickers) for (const [ticker, row] of Array.from(byTicker)) {
    const kind = kindOf(ticker, row.cik);
    if (!kind || kind === 'ordinary') continue;
    notStocks.set(ticker, kind);
    if (dropped.indexOf(ticker) < 0) dropped.push(ticker);
  }
  for (const ticker of dropped) byTicker.delete(ticker);
  const refreshed = new Set(results.map((r) => String(r.ticker)));
  for (const [ticker, row] of Array.from(byTicker)) if (!refreshed.has(ticker)) byTicker.set(ticker, await withoutFrozenTtm(row));
  // every row gets range52w from its own price and 52-week low and high, also the rows this run did not refresh
  const companies = Array.from(byTicker.values()).sort((a, b) => String(a.ticker).localeCompare(String(b.ticker))).map(withMetricKeys).map(withRange52w).map((row) => withIsMine(row, allowed));
  const indexDoc = indexDocument(companies, allowed ? Array.from(allowed).sort() : undefined);
  await writeIfChanged(indexFile(), slimIndex(indexDoc), compactIndexText);
  if (dropped.length) await removeStockFiles(dropped);
  // price ranges of nine windows (pattern price-ranges-feed): fresh entries of this run, the published ones of every other stock
  // in the index; a stock that left the index leaves the file
  const rangesDoc = rangesDocument(await readJson(rangesFile()), freshRanges, companies.map((c) => String(c.ticker)), stamp());
  await writeIfChanged(rangesFile(), rangesDoc, (v) => rangesText(v as JsonRecord));
  console.log(`[ ranges    ] ${RANGES_FILE}: ${rangesDoc.counts.symbols} symbols, ${freshRanges.size} fresh`);
  // candles of five timeframes (pattern candles-feed): fresh entries of this run, the published ones of every other stock in the index
  const candlesDoc = candlesDocument(await readJson(candlesFile()), freshCandles, companies.map((c) => String(c.ticker)), stamp());
  await writeIfChanged(candlesFile(), candlesDoc, (v) => candlesText(v as JsonRecord));
  console.log(`[ candles   ] ${CANDLES_FILE}: ${candlesDoc.counts.symbols} symbols, ${freshCandles.size} fresh`);
  if (rotate) await writeIfChanged(stateFile(), { cursor: queue.length ? lastTicker : null, savedAt: stamp() });
  await writeScores().catch((error) => console.warn(`[ scores    ] ${SCORES_FILE} not written (the page computes the scores): ${error instanceof Error ? error.message : String(error)}`));
  await writeSectorsSafe();
  if (options.logos) {
    if (Date.now() - started > deadlineMs) console.log('[ logos     ] skipped: the run is past its soft deadline');
    else await refreshLogos(false);
  }
  const unchanged = results.length - updated;
  const health = runHealth({ refreshed: results.length, failed, degraded: degradedRows, held: heldStocks });
  const sourceCounts = Object.keys(degradedBy).map((source) => `${source} ${degradedBy[source].length}`).join(', ');
  const stale = staleTickers(companies);
  const oldValuation = results.filter((r) => r.valuationAsOf).map((r) => `${r.ticker} (${r.valuationAsOf})`).sort();
  if (oldValuation.length) console.log(`[ valuation ] no market cap at Yahoo, kept with its date (${oldValuation.length}): ${listNames(oldValuation)}`);
  console.log(`[ done      ] ${updated} updated, ${unchanged} unchanged, ${skipped} skipped, ${failed} failed, ${degradedRows} degraded (${sourceCounts}), ${spliced.length} spliced; index lists ${companies.length} companies`);
  for (const source of Object.keys(degradedBy)) if (degradedBy[source].length) console.log(`[ degraded  ] ${source}: ${listNames(degradedBy[source].slice().sort())}`);
  if (instanceReads.read || instanceReads.failed || instanceReads.waiting) console.log(`[ filings   ] reports missing from companyfacts: ${instanceReads.read} of ${MISSING_FILINGS.perRun} reads used, ${instanceReads.failed} failed, ${instanceReads.waiting} left for the next runs`);
  if (capexReads.read || capexReads.failed) console.log(`[ capex     ] reports read for a capex under an own tag: ${capexReads.read} of ${OWN_CAPEX.perRun}, ${capexReads.failed} failed`);
  if (spliced.length) console.log(`[ chart     ] spliced onto the published history (${spliced.length}): ${listNames(spliced.slice().sort())}`);
  if (stale.tickers.length) console.log(`[ stale     ] ${stale.tickers.length} stocks with a newest bar more than ${STALE_SESSIONS} weekdays before ${stale.asOf}: ${listNames(stale.tickers)}`);
  console.log(`[ health    ] ${health.line}`);
  const droppedLines = Array.from(new Set(dropped.filter((t) => !notStocks.has(t)).map((t) => offExchange.get(t) as string))).sort().map((why) => {
    const tickers = dropped.filter((t) => !notStocks.has(t) && offExchange.get(t) === why);
    return `OFF EXCHANGE (${why}, ${tickers.length}): ${listNames(tickers)}`;
  }).concat(Array.from(new Set(Array.from(notStocks.values()))).sort().map((kind) => {
    const tickers = Array.from(notStocks.keys()).filter((t) => notStocks.get(t) === kind).sort();
    return `NOT AN ORDINARY SHARE (${kind}, ${tickers.length}): ${listNames(tickers, 500)}`;
  }));
  for (const line of droppedLines) console.log(line);
  if (droppedLines.length && process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${droppedLines.join('\n\n')}\n\n`, 'utf8');
  if (delisted.length) console.log(`DELISTED (${delisted.length}): ${listNames(delisted)}`);
  if (added.length) {
    console.log(`NEW STOCKS (${added.length}): ${listNames(added)}`);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `NEW STOCKS (${added.length}): ${listNames(added)}\n`, 'utf8');
  }
  const checkLines = Object.keys(checkFails).filter((name) => checkFails[name].length).map((name) => `data check ${name}: ${checkFails[name].length} (${listNames(checkFails[name], 20)})`);
  for (const line of checkLines) console.log(`[ check     ] ${line}`);
  console.log(`[ check     ] ${adrCoverageLine(companies)}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Stocks data update\n\n- health: ${health.line}\n- updated: ${updated}\n- unchanged: ${unchanged}\n- skipped: ${skipped}\n- failed: ${failed}\n- degraded: ${degradedRows} (${sourceCounts})\n- spliced: ${spliced.length}${spliced.length ? ` (${listNames(spliced.slice().sort(), 50)})` : ''}\n- stale (newest bar more than ${STALE_SESSIONS} weekdays before ${stale.asOf ?? '-'}): ${stale.tickers.length}${stale.tickers.length ? ` (${listNames(stale.tickers, 50)})` : ''}\n- companies: ${companies.length}\n${checkLines.map((l) => `- ${l}\n`).join('')}\n`, 'utf8');
    if (failedRows.length) await appendFile(process.env.GITHUB_STEP_SUMMARY, `#### Failed stocks (${failedRows.length}${failedRows.length > 50 ? ', first 50' : ''})\n\n${failedRows.slice(0, 50).map((l) => `- ${l}\n`).join('')}\n`, 'utf8');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${adrCoverageLine(companies)}\n\n`, 'utf8');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, coverageMarkdown(companies), 'utf8');
  }
  let signals: number | null = null;
  if (options.signals) {
    const quiet = companies.map((row) => String(row.ticker)).filter((ticker) => !clean.has(ticker));
    signals = (await updateSignals(previousIndex, indexDoc, quiet, options.now)).added.length;
  }
  // publish first, then turn red (owner answer Q33 a): the workflow reads health=red after the publish and fails its last job
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `health=${health.red ? 'red' : 'ok'}\nhealth_line=${health.line}\n`, 'utf8');
  return { updated, unchanged, skipped, failed, rows: companies.length, signals, health, spliced: spliced.slice().sort(), stale: stale.tickers };
}

export type AdrCoverage = { adr: number; secIfrs: number; secUsGaap: number; yahoo: number; none: number };
/** Where the fundamentals of the ADR rows come from (plan 1.3): SEC ifrs-full, SEC us-gaap, the Yahoo fallback or nothing */
export function adrCoverage(companies: JsonRecord[]): AdrCoverage {
  const out: AdrCoverage = { adr: 0, secIfrs: 0, secUsGaap: 0, yahoo: 0, none: 0 };
  const ifrs = [FUNDAMENTALS_BASIS['sec-ifrs'], FUNDAMENTALS_BASIS['sec-ifrs+yahoo']];
  const usGaap = [FUNDAMENTALS_BASIS['sec-foreign'], FUNDAMENTALS_BASIS['sec-foreign+yahoo'], FUNDAMENTALS_BASIS.sec, FUNDAMENTALS_BASIS['sec+yahoo']];
  for (const c of companies) {
    if (c.metrics?.isAdr !== true) continue;
    out.adr += 1;
    const basis = String(c.fundamentalsBasis ?? '');
    if (ifrs.indexOf(basis) >= 0) out.secIfrs += 1;
    else if (usGaap.indexOf(basis) >= 0) out.secUsGaap += 1;
    else if (basis === FUNDAMENTALS_BASIS.yahoo) out.yahoo += 1;
    else out.none += 1;
  }
  return out;
}
export function adrCoverageLine(companies: JsonRecord[]): string {
  const c = adrCoverage(companies);
  return `ADR fundamentals: ${c.adr} ADRs, SEC ifrs-full ${c.secIfrs}, SEC us-gaap ${c.secUsGaap}, Yahoo fallback ${c.yahoo}, none ${c.none}`;
}

/** Coverage of every numeric metric (share of companies with a value), overall and per sector: the step summary table (plan 1.8) */
export function coverageMarkdown(companies: JsonRecord[]): string {
  if (!companies.length) return '';
  const sectors = Array.from(new Set(companies.map((c) => String(c.sector ?? 'Unknown')))).sort();
  const keys = METRIC_KEYS.filter((k) => !companies.some((c) => typeof c.metrics?.[k] === 'string' || typeof c.metrics?.[k] === 'boolean')); // numeric metrics only
  const share = (rows: JsonRecord[], k: string) => (rows.length ? `${Math.round((rows.filter((c) => typeof c.metrics?.[k] === 'number').length / rows.length) * 100)}` : '');
  const bySector = sectors.map((s) => companies.filter((c) => String(c.sector ?? 'Unknown') === s));
  const head = `| metric | all (${companies.length}) | ${sectors.map((s, i) => `${s} (${bySector[i].length})`).join(' | ')} |`;
  const rule = `|---|---|${sectors.map(() => '---').join('|')}|`;
  const lines = keys.map((k) => `| ${k} | ${share(companies, k)} | ${bySector.map((rows) => share(rows, k)).join(' | ')} |`);
  return `#### Metric coverage, % of companies with a value\n\n${head}\n${rule}\n${lines.join('\n')}\n\n`;
}

const USAGE = `
Stocks static data updater (Nasdaq, NYSE, Cboe)

Sources:
  universe      SEC company_tickers_exchange.json (ticker, CIK, exchange)
  fundamentals  SEC EDGAR XBRL companyfacts: 10-K and 10-Q facts, the 20-F and
                40-F of foreign issuers (us-gaap or ifrs-full, Yahoo FX rates
                convert amounts to USD); Yahoo fundamentals-timeseries fills
                gaps and covers issuers without usable SEC facts
  history       Yahoo Finance public chart API (daily, published as monthly rows
                with daily rows for the last 31 days)
  ranges        ranges.json: lowest and highest daily close of 1W, 1M, 1Q, 6M,
                1Y, 2Y, 3Y, 5Y, 10Y per stock, from the same daily chart
  candles       candles.json: the last three candles (D, W, M, Q, Y) of the
                daily closes and the old all-time high per stock, same chart
  snapshot      Yahoo Finance quoteSummary (market cap, TTM and forward valuation)

Configuration: scripts/update-data.config.json defaults < advanced JSON (workflow
only) < nonblank workflow inputs < environment variables below (all filters use
AND logic):
  MAX_FETCHES=0       all selected stocks; positive value is a resumable batch
  REQUEST_SLEEP=1     seconds between request starts per worker lane (SEC and Yahoo lanes apart, SEC at most 8 per second)
  CONCURRENCY=3       parallel workers, each with its own request lane
  MAX_RETRIES=2       retries after the initial request (integer >= 1)
  EXCHANGES=Nasdaq,NYSE,CBOE   listing exchanges to include, only these three
  TICKERS="AAPL MSFT"  ticker allowlist (BRK.B and BRK-B both work); blank = every stock on EXCHANGES
  MARKET_CAP=:        market cap range in USD, K/M/B/T suffixes allowed (10B:)
  DIVIDEND_YIELD=:    dividend yield percentage range
  PERFORMANCE_1D|3D|1W|WTD|2W|20D|1M|MTD|40D|60D|1Q|QTD|4M|6M|52W|YTD|1Y|3Y|5Y|10Y=min:max
                      price change ranges (%); D, 1W and 2W count daily candles, WTD, MTD, QTD are to date
                      (workflow: pass them in the advanced JSON, only YTD to 10Y are individual inputs)
  TOTAL_RETURN_YTD|1Y|3Y|5Y|10Y=min:max total return ranges (%)
  HISTORY_RANGE=max   Yahoo history range (max, 10y, 5y, ...)
  HISTORY_PAGE_SIZE=1000
  SKIP_YAHOO=false    keep the published market data, refresh SEC fundamentals only
  SEC_UA=             SEC User-Agent with your contact, required for a data run; default: the one line of
                      ~/.config/daggerok/sec-ua (investments/scripts/update-data.sh asks for it once), never a repo file;
                      the repository secret SEC_UA in CI
  VERBOSE=false
  USE_SYSTEM_CA=auto  TLS trust store: auto restarts once with --use-system-ca on an untrusted-certificate error | true | false

Watchlist: scripts/All.txt (else scripts/All.csv) marks the owner's stocks
(isMine, mineTickers in index.json) and puts them first in every full-universe
run; it never narrows the feed. A run without TICKERS covers every stock on
EXCHANGES, resuming after the saved rotation cursor.

A full-universe run (no TICKERS) drops a delisted stock from the index: gone from
the SEC exchange table and no price for 60 days. A stock off EXCHANGES (OTC, TXSE)
or in REMOVED_STOCKS or MOVED_STOCKS of this script leaves at once. A delisted folder stays until
  ./scripts/update-data.ts --prune
removes the folders of such stocks (run it by hand about once a quarter).

api/stocks is not in git: the update workflow publishes it as a GitHub Pages
artifact. Restore the published feed into an empty api/stocks (the workflow does
this when its Actions cache is empty; a local clone needs it once):
  ./scripts/update-data.ts --restore-from [url]
(default url ${PUBLISHED_FEED_URL}; refuses to overwrite a local index.json).
--if-newer (workflows, after the Actions cache) replaces it only when the site is newer.
-y or --yes replaces the local feed: api/stocks is removed once the published
index.json is fetched and checked, then restored:
  ./scripts/update-data.ts --restore-from -y

Publish: GitHub Pages serves the gh-pages branch. --publish builds the site with
the local api/stocks and force-pushes dist there as one commit (no Actions run;
refuses an index.json without companies, code or a feed older than the published
one, and a feed with less than 90% of the published companies; -y publishes
anyway). The workflows add --no-build:
  ./scripts/update-data.ts --signals && ./scripts/update-data.ts --publish
  bun run publish-local
--publish also writes ${FEED_DIGEST_FILE} (sha256 of the feed without our clock
fields) next to index.html. --feed-digest compares the local api/stocks with it
and writes publish=true|false to $GITHUB_OUTPUT: a data round whose feed equals
the published one builds and publishes nothing:
  ./scripts/update-data.ts --feed-digest [siteUrl]

Sectors: every data run and every --publish write api/stocks/sectors.json (P/E of the 11 sectors, the S&P 500 and the
Nasdaq-100 over time) by themselves: membership and the SPY and QQQ price history come from the published SPDR and Invesco
feeds, else the sibling clones, else the stored copy (a warning each time); every month-end that can be computed and is not
stored yet is added, stored points are never rewritten (after a change of the calculation method the next run computes
them again on their own dates). --sectors-backfill does the same locally without a data run:
  ./scripts/update-data.ts --sectors-backfill

Signals (plan stage 8): --signals also writes api/stocks/signals.json after the
run: preset entries and exits, new and removed flags, status, archetype and large
score changes against the index as it was before the run (last 12 weeks kept).
  ./scripts/update-data.ts --signals
The weekly issue text (signals of the last 7 days, links to the site):
  ./scripts/update-data.ts --signals-issue <dir> [siteUrl]

Logos: api/stocks/logos holds one small PNG or JPEG per ticker (Wikidata logo ->
Wikimedia Commons thumbnail; public domain, CC0, CC BY and CC BY-SA files only),
index.json for the apps, attribution.json with the source page of every file and
credits.html with the authors and licences of the CC BY ones. --logos adds one
short round after a data run (new and changed logos, at most 40 downloads);
--logos-only fills everything without a data run and can be stopped and started
again (--fresh reads the Wikidata list again at once):
  ./scripts/update-data.ts --signals --logos
  ./scripts/update-data.ts --logos-only

Examples:
  TICKERS="AAPL MSFT JPM" ./scripts/update-data.ts
  TICKERS= MARKET_CAP="10B:" DIVIDEND_YIELD="2:" ./scripts/update-data.ts
  TOTAL_RETURN_1Y="20:" ./scripts/update-data.ts
`;

// --- TLS trust store (identical in every ETF repo) ---
const SYSTEM_CA_MARKER = 'ETF_UPDATER_SYSTEM_CA';
const CERT_ERROR = /UNABLE_TO_GET_ISSUER_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE|SELF_SIGNED_CERT|CERT_HAS_EXPIRED|unable to get (?:local )?issuer certificate|self[- ]signed certificate|certificate has expired/i;

export function isCertError(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown; cause?: unknown } | null;
  return CERT_ERROR.test(`${String(e?.code ?? '')} ${String(e?.message ?? '')}`) || (e?.cause ? isCertError(e.cause) : false);
}

export function systemCaActive(env: Record<string, string | undefined> = process.env, execArgv: string[] = process.execArgv): boolean {
  return execArgv.includes('--use-system-ca') || env.NODE_USE_SYSTEM_CA === '1' || env[SYSTEM_CA_MARKER] === '1';
}

export function reexecWithSystemCa(): never {
  const child = Bun.spawnSync([process.execPath, '--use-system-ca', ...process.argv.slice(1)], {
    env: { ...process.env, [SYSTEM_CA_MARKER]: '1' },
    stdio: ['inherit', 'inherit', 'inherit'],
  });
  process.exit(child.exitCode ?? 1);
}

/** mode: auto (restart once on an untrusted-certificate error), true (restart now), false (never). */
export function installSystemCa(mode: string, reexec: () => never = reexecWithSystemCa, active: boolean = systemCaActive()): void {
  if (mode === 'false' || active) return;
  if (mode === 'true') reexec();
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
    try { return await realFetch(...args); }
    catch (error) {
      if (!isCertError(error)) throw error;
      console.error('[ notice    ] TLS certificate not trusted; restarting once with --use-system-ca');
      return reexec();
    }
  }) as typeof fetch;
}

export async function runtimeControls(env: Record<string, string | undefined> = process.env): Promise<Record<string, string>> {
  const file = JSON.parse(await readFile(fileURLToPath(CONFIG_FILE_URL), 'utf8'));
  return resolveControls(file, {}, {}, env);
}

// require.main === module instead of import.meta.main and a main() instead of top-level await: same IDE defaults as above
async function main(): Promise<void> {
  if (process.argv.some((arg) => ['-h', '--help', 'help'].includes(arg))) console.log(USAGE.trim());
  else if (process.argv.includes('--prune')) await pruneCompanies().then((removed) => console.log(`[ prune     ] removed ${removed.length} delisted folders${removed.length ? `: ${listNames(removed)}` : ''}`)).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
  else if (process.argv.includes('--signals-issue')) {
    const [dir, site] = process.argv.slice(process.argv.indexOf('--signals-issue') + 1);
    if (!dir || dir.startsWith('-')) { console.error('usage: ./scripts/update-data.ts --signals-issue <dir> [siteUrl]'); process.exitCode = 2; }
    else await writeSignalsIssue(dir, site && !site.startsWith('-') ? site : PUBLISHED_SITE_URL).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
  }
  else if (process.argv.includes('--feed-digest')) {
    const site = process.argv[process.argv.indexOf('--feed-digest') + 1];
    await compareWithPublished(site && !site.startsWith('-') ? site : PUBLISHED_SITE_URL).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
  }
  else if (process.argv.includes('--sectors-backfill')) {
    // local shortcut: sectors.json from the local feed, no data run (every data run and --publish do the same on their own)
    await writeSectors({ backfill: true }).then((done) => { if (!done) process.exitCode = 1; }).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
  }
  else if (process.argv.includes('--logos-only')) {
    const report = await refreshLogos(true, process.argv.includes('--fresh'));
    if (!report || report.stopped) process.exitCode = 1;
  }
  else if (process.argv.includes('--publish')) {
    try {
      const noBuild = process.argv.includes('--no-build');
      // the scores and sectors of this checkout's code over the local feed; with --no-build also into the built dist
      const also = noBuild ? new URL('../dist/api/stocks/', SCRIPTS_DIR) : undefined;
      await writeScores({ also })
        .catch((error) => console.warn(`[ scores    ] ${SCORES_FILE} not written (the page computes the scores): ${error instanceof Error ? error.message : String(error)}`));
      await writeSectorsSafe(also);
      const done = publishSite(!noBuild, process.argv.some((arg) => arg === '-y' || arg === '--yes'));
      console.log(`[ publish   ] ${PAGES_BRANCH} <- ${done.commit.slice(0, 9)} (${done.companies} companies): ${PUBLISHED_SITE_URL}`);
    } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
  }
  else if (process.argv.includes('--restore-from')) {
    const next = process.argv[process.argv.indexOf('--restore-from') + 1];
    const replace = process.argv.some((arg) => arg === '-y' || arg === '--yes');
    await restoreFeed(next && !next.startsWith('-') ? next : PUBLISHED_FEED_URL, 8, replace, process.argv.includes('--if-newer')).then((done) => console.log(done
      ? (done.files ? `[ restore   ] ${done.companies} companies, ${done.files} files -> ${fileURLToPath(API_ROOT)}` : `[ restore   ] the local feed (${done.companies} companies) is as new as the site: kept`)
      : '[ restore   ] no published feed yet (index.json 404): the update starts from an empty state')).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
  }
  else await runtimeControls().then((controls) => { installSystemCa(controls.USE_SYSTEM_CA ?? 'auto'); return run(controls, { signals: process.argv.includes('--signals'), logos: process.argv.includes('--logos') }); }).catch((error) => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
}

if (require.main === module) main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
