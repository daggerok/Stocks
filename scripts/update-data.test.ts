/// <reference types="bun" />
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLOSED_END_FUNDS } from './metrics/share-kind';
import {
  MOVED_STOCKS, REMOVED_STOCKS, MAX_PERIOD1, keptAnnualDps, keptValuation,
  annualSeries, buildAnnualRows, compactIndexText, completeMetrics, CONTROL_NAMES, dividendMetrics, fundamentalsMetrics, installSystemCa, isCertError, mergeAnnual,
  isOperatingTicker, normalizeTicker, parseChart, periodEve, parseRange, parseRanges, parseRetryAfter, parseSecTickers, parseSummary, parseYahooAnnual, priceReturns, readConfig, resolveControls,
  indexDocument, parseWatchlist, range52wPosition, pruneCompanies, publishableCompanies, publishedSite, publishPushArgs, publishRefusal, codeIsOlder, resolveWatchlist, restoreFeed, run, takeHeld, writeSignalsIssue, runtimeControls, sampleHistory, useApiRoot, useRetryBackoff, useWatchlistDir, valuationMetrics, withMetricKeys, type ChartDay, type Snapshot,
  coverageMarkdown, metaText, scaleCheck, bookRatio, FEED_SCHEMA_VERSION, adrCoverage, adrFlag, annualRowsFromSec, FUNDAMENTALS_BASIS, SCALE_TOLERANCE_ANNUAL_PCT, staleForeignLayer,
  restateAnnualEps, isSecUrl, secContactFile, secContactFromFile, useBrandSources, writeSectors, newPacing, reserveRequest, SEC_MAX_PER_SECOND, feedDigest, publishDecision,
  runHealth, staleTickers, weekdaysBetween, outputColumns,
  cliFlags, CLI_FLAGS_HELP, sameHistoryPage,
  rowFromMeta, withDividendCuts, withoutFalseZeroDividends,
} from './update-data.ts';
import { minusMonths } from './metrics/ranges';
import { parseCompanyFacts } from './sec/companyfacts';
import { MISSING_FILINGS } from './sec/filings';
import { parseCriteriaSnapshot } from '../src/core/scoring/buy-snapshot';
import { applyScoresSnapshot, computeScoring, parseScoresSnapshot, stocksScoresKey } from '../src/core/scoring';
import { loadScoringConfig } from '../src/core/scoring/load-config';
import { expandIndex } from '../src/core/screener/feed-index';
import { createUniverse, feedMineSet, mergePeers, parsePeersText, storeRows } from '../src/core/screener';

// ---------------------------------------------------------------------------
// tiny inline samples (no network, no fixtures)
// ---------------------------------------------------------------------------

const YEARS = [2021, 2022, 2023, 2024, 2025, 2026];
const fact = (end: string, val: number, extra: Record<string, unknown> = {}) => ({ start: `${Number(end.slice(0, 4)) - 1}-${end.slice(5)}`, end, val, form: '10-K', filed: `${end.slice(0, 4)}-12-31`, ...extra });
const inst = (end: string, val: number) => ({ end, val, form: '10-K', filed: `${end.slice(0, 4)}-12-31` });
const units = (list: unknown[], unit = 'USD') => ({ units: { [unit]: list } });
const flowSeries = (base: number, growth = 1.1) => YEARS.map((y, i) => fact(`${y}-12-31`, base * growth ** i));
const instantSeries = (value: number) => YEARS.map((y) => inst(`${y}-12-31`, value));

function syntheticFacts(): any {
  return {
    facts: {
      'us-gaap': {
        // an older tag and a newer one: the merge must take both eras
        SalesRevenueNet: units(flowSeries(100).slice(0, 2)),
        RevenueFromContractWithCustomerExcludingAssessedTax: units(flowSeries(100)),
        OperatingIncomeLoss: units(flowSeries(20)),
        DepreciationDepletionAndAmortization: units(flowSeries(5)),
        NetIncomeLoss: units(flowSeries(15)),
        NetCashProvidedByUsedInOperatingActivities: units(flowSeries(25)),
        PaymentsToAcquirePropertyPlantAndEquipment: units(flowSeries(5)),
        PaymentsOfDividends: units(flowSeries(6)),
        EarningsPerShareDiluted: units(flowSeries(2), 'USD/shares'),
        Assets: units(YEARS.map((y, i) => inst(`${y}-12-31`, 200 * 1.1 ** i))),
        AssetsCurrent: units(instantSeries(100)),
        LiabilitiesCurrent: units(instantSeries(50)),
        CashAndCashEquivalentsAtCarryingValue: units(instantSeries(30)),
        LongTermDebtNoncurrent: units(instantSeries(60)),
        StockholdersEquity: units(instantSeries(120)),
      },
    },
  };
}

/** The synthetic company as a foreign issuer: ifrs-full synonyms, EUR, the annual 20-F, values in millions */
const IFRS_NAMES: Record<string, string> = {
  RevenueFromContractWithCustomerExcludingAssessedTax: 'Revenue', OperatingIncomeLoss: 'ProfitLossFromOperatingActivities', DepreciationDepletionAndAmortization: 'DepreciationAndAmortisationExpense',
  NetIncomeLoss: 'ProfitLossAttributableToOwnersOfParent', NetCashProvidedByUsedInOperatingActivities: 'CashFlowsFromUsedInOperatingActivities',
  PaymentsToAcquirePropertyPlantAndEquipment: 'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', PaymentsOfDividends: 'DividendsPaidClassifiedAsFinancingActivities',
  EarningsPerShareDiluted: 'DilutedEarningsLossPerShare', Assets: 'Assets', AssetsCurrent: 'CurrentAssets', LiabilitiesCurrent: 'CurrentLiabilities',
  CashAndCashEquivalentsAtCarryingValue: 'CashAndCashEquivalents', LongTermDebtNoncurrent: 'LongtermBorrowings', StockholdersEquity: 'EquityAttributableToOwnersOfParent',
};
function ifrsFacts(): any {
  const ifrs: Record<string, unknown> = {};
  const usGaap = syntheticFacts().facts['us-gaap'];
  Object.keys(IFRS_NAMES).forEach((tag) => {
    const [unit, rows] = Object.entries<any[]>(usGaap[tag].units)[0];
    const perShare = unit === 'USD/shares';
    ifrs[IFRS_NAMES[tag]] = { units: { [perShare ? 'EUR/shares' : 'EUR']: rows.map((r) => ({ ...r, form: '20-F', val: perShare ? r.val : r.val * 1e6 })) } };
  });
  return { facts: { 'ifrs-full': ifrs } };
}

/** Every USD value multiplied (a filing tagged in thousands by mistake) */
function scaled(facts: any, factor: number): any {
  if (factor === 1) return facts;
  for (const node of Object.values<any>(facts.facts['us-gaap'])) for (const row of node.units.USD ?? []) row.val *= factor;
  return facts;
}

/** Every field Yahoo fundamentals-timeseries could fill is present in every SEC year. */
function completeFacts(): any {
  const facts = syntheticFacts();
  Object.assign(facts.facts['us-gaap'], {
    GrossProfit: units(flowSeries(40)),
    AccountsReceivableNetCurrent: units(instantSeries(10)),
    IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest: units(flowSeries(18)),
    IncomeTaxExpenseBenefit: units(flowSeries(3)),
  });
  return facts;
}

const SNAPSHOT: Snapshot = {
  quoteType: 'EQUITY', name: 'X', sector: 'Tech', industry: 'Software', currency: 'USD', financialCurrency: 'USD', marketCap: 1e12, enterpriseValue: 1e12, sharesOutstanding: 1, beta: 1,
  pe: 20, forwardPe: 18, ps: 5, forwardRevenue: 2e11, evEbitda: 10, pb: 3, freeCashflow: 1e11, ebitda: 2e11,
};

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
const file = () => JSON.parse(read('scripts/update-data.config.json'));

// ---------------------------------------------------------------------------

describe('controls', () => {
  test('precedence is file < advanced < nonblank inputs < env; blank input inherits, empty env wins', () => {
    const r = resolveControls({ CONCURRENCY: '2', TICKERS: 'AAPL' }, { CONCURRENCY: '3' }, { CONCURRENCY: '4', TICKERS: '' }, { CONCURRENCY: '5', VERBOSE: '' });
    expect(r.CONCURRENCY).toBe('5');
    expect(r.TICKERS).toBe('AAPL');
    expect(r.VERBOSE).toBe('');
    expect(resolveControls({ CONCURRENCY: 2 }, { CONCURRENCY: 3 }, { CONCURRENCY: '4' }).CONCURRENCY).toBe('4');
    expect(resolveControls({ TICKERS: 'AAPL' }, { TICKERS: '' }, { TICKERS: '' }).TICKERS).toBe('');
    expect(resolveControls({ TICKERS: 'AAPL' }, {}, {}, { TICKERS: '' }).TICKERS).toBe('');
    expect(resolveControls({ SKIP_YAHOO: true }, {}, {}, { SKIP_YAHOO: 'false' }).SKIP_YAHOO).toBe('false');
    expect(resolveControls({ MARKET_CAP: '1B:' }, {}, {}, { UNRELATED: 'x', PATH: '/bin' }).MARKET_CAP).toBe('1B:');
    // the scheduled path (no inputs, empty advanced, no env) equals the config defaults
    expect(resolveControls(file(), JSON.parse('{}'), {}, {})).toEqual(Object.fromEntries(Object.entries(file()).map(([k, v]) => [k, String(v)])));
  });

  test('validation is strict: ranges, integers, booleans, HISTORY_RANGE, scalars and CR/LF/NUL', () => {
    for (const value of [{ UNKNOWN: 1 }, { SEC_UA: 'x\nEVIL=yes' }, { CONCURRENCY: 0 }, { MAX_RETRIES: 0 }, { MAX_RETRIES: -1 }, { MAX_FETCHES: 1.5 }, { REQUEST_SLEEP: '-1' }, { VERBOSE: 'maybe' }, { SKIP_YAHOO: 'maybe' }, { MARKET_CAP: '1:2:3' }, { DIVIDEND_YIELD: '5:1' }, { PERFORMANCE_1Y: 'a:b' }, { TOTAL_RETURN_5Y: '9:1' }, { HISTORY_RANGE: 'forever' }, { USE_SYSTEM_CA: 'maybe' }, { TICKERS: ['AAPL'] }, { TICKERS: { a: 1 } }, null, []]) {
      expect(() => resolveControls(value)).toThrow();
    }
    expect(() => resolveControls({}, {}, { TICKERS: 'A\nB' })).toThrow('multiline');
    expect(() => resolveControls({}, {}, {}, { SEC_UA: 'x\0bad' })).toThrow();
    expect(() => resolveControls({}, 'not an object')).toThrow();
    expect(() => readConfig({ EXCHANGES: ' ' })).toThrow('EXCHANGES');
    expect(() => readConfig({ EXCHANGES: 'NYSE,OTC' })).toThrow('OTC is not one of');
  });

  test('defaults, ranges with suffixes, ticker normalization and the SEC contact only from the environment', () => {
    const config = readConfig(resolveControls(file()));
    expect(config.maxFetches).toBe(0);
    expect(config.historyRange).toBe('max');
    expect(config.skipYahoo).toBe(false);
    expect(config.tickers).toBeNull(); // blank = the whole universe
    expect(config.concurrency).toBe(24);
    expect(Array.from(readConfig({ TICKERS: 'aapl, brk.b;MSFT' }).tickers ?? []).sort()).toEqual(['AAPL', 'BRK-B', 'MSFT']);
    expect(config.marketCap).toEqual({});
    expect(config.performance).toEqual({});
    expect(config.secUa).toBe(''); // no built-in contact: the config default is blank
    expect(readConfig(resolveControls(file(), {}, {}, { SEC_UA: ' Test Agent test@invalid.test ' })).secUa).toBe('Test Agent test@invalid.test');
    const home = mkdtempSync(join(tmpdir(), 'stocks-sec-ua-')); // the default: one line of ~/.config/daggerok/sec-ua, never the real file in tests
    try {
      const path = join(home, 'sec-ua');
      expect(secContactFromFile()).toBe(''); // bun test sets NODE_ENV=test: nothing is read
      expect(secContactFromFile(path)).toBe(''); // missing
      writeFileSync(path, ' Test Agent test@invalid.test \n');
      expect(secContactFromFile(path)).toBe('Test Agent test@invalid.test');
      writeFileSync(path, 'Test Agent test@invalid.test\nsecond line\n');
      expect(() => secContactFromFile(path)).toThrow('one line expected');
      expect(secContactFile()?.endsWith(join('.config', 'daggerok', 'sec-ua'))).toBe(true);
    } finally { rmSync(home, { recursive: true, force: true }); }
    expect(parseRange('10B:')).toEqual({ min: 1e10, max: undefined });
    expect(parseRange(':500M')).toEqual({ min: undefined, max: 5e8 });
    expect(parseRanges({ PERFORMANCE_1Y: '10:', PERFORMANCE_5Y: ':' }, 'PERFORMANCE')).toEqual({ '1Y': { min: 10, max: undefined } });
    expect(resolveControls(file(), { PERFORMANCE_20D: '10:' }).PERFORMANCE_20D).toBe('10:');
    expect(parseRanges({ PERFORMANCE_WTD: '2:', PERFORMANCE_20D: ':-5', TOTAL_RETURN_20D: '1:' }, 'PERFORMANCE')).toEqual({ WTD: { min: 2, max: undefined }, '20D': { min: undefined, max: -5 } });
    expect(normalizeTicker('brk.b')).toBe('BRK-B');
    expect(resolveControls(file()).USE_SYSTEM_CA).toBe('auto');
    expect(resolveControls(file(), {}, {}, { USE_SYSTEM_CA: 'TRUE' }).USE_SYSTEM_CA).toBe('true');
  });

  test('config keys, CONTROL_NAMES and --help stay in sync', async () => {
    expect(Object.keys(file()).sort()).toEqual([...CONTROL_NAMES].sort());
    for (const value of Object.values(file())) expect(typeof value).toBe('string');
    expect((await runtimeControls({ REQUEST_SLEEP: '0', TICKERS: 'AAPL MSFT' })).TICKERS).toBe('AAPL MSFT');
    const help = spawnSync('bun', [join(__dirname, 'update-data.ts'), '--help'], { encoding: 'utf8' }).stdout;
    for (const name of CONTROL_NAMES) {
      const tenor = name.match(/^(PERFORMANCE|TOTAL_RETURN)_/);
      expect(help).toMatch(tenor ? new RegExp(`${tenor[1]}_([0-9A-Z]+\\|)*${name.slice(tenor[0].length)}[|=]`) : new RegExp(name));
    }
  });
  test('cli flags set their env vars', () => { expect(cliFlags(['-l', '3', '-p', '2']).env).toEqual({ MAX_FETCHES: '3', CONCURRENCY: '2' }); expect(CLI_FLAGS_HELP).toContain('--limit'); expect(CLI_FLAGS_HELP).toContain('for tests'); });
});

// ---------------------------------------------------------------------------

describe('parsing', () => {
  test('SEC ticker table: normalized dotted tickers, rows without an exchange are dropped', () => {
    const table = parseSecTickers({ fields: ['cik', 'name', 'ticker', 'exchange'], data: [[1067983, 'BERKSHIRE', 'BRK.B', 'NYSE'], [5, 'NOEX', 'ZZZ', null]] });
    expect(table.get('BRK-B')?.exchange).toBe('NYSE');
    expect(table.has('ZZZ')).toBe(false);
    expect(() => parseSecTickers({ fields: ['cik'], data: [] })).toThrow('unexpected shape');
    for (const ticker of ['BAC-PB', 'XYZ-WT', 'ABC-WS', 'ABC-R', 'SPAC-UN', 'SPAC-U']) expect(isOperatingTicker(ticker)).toBe(false);
    for (const ticker of ['AAPL', 'BRK-B', 'BF-B', 'LEN-A']) expect(isOperatingTicker(ticker)).toBe(true);
  });

  test('watchlist: txt tokens, csv first cells, exchange prefixes and dots normalized, header and blanks ignored', () => {
    expect(parseWatchlist('NVDA\nBRK.B\n\nNYSE:TTE TTE, aapl\n')).toEqual(['NVDA', 'BRK-B', 'TTE', 'AAPL']);
    expect(parseWatchlist('Symbol,Name\r\n"BRK.B",Berkshire\r\nNYSE:OR,Osisko\r\n', true)).toEqual(['BRK-B', 'OR']);
    expect(parseWatchlist(' \n\n')).toEqual([]);
    expect(parseWatchlist('BRK/A brk.b BRK-B')).toEqual(['BRK-A', 'BRK-B']);
    const known = ['BRK-A', 'BRK-B', 'AMP', 'AB', 'A-B', 'X-YZ', 'XY-Z'];
    expect(Array.from(resolveWatchlist(['BRKA', 'BRK-B', 'AMP', 'AB', 'XYZ', 'VOO'], known, {}))).toEqual(['BRK-A', 'BRK-B', 'AMP', 'AB', 'XYZ', 'VOO']); // exact wins, ambiguous and unknown stay
    expect(Array.from(resolveWatchlist(['XYZ', 'AB', 'FB'], known, { 'XY-Z': ['XYZ'], 'A-B': ['AB'], META: ['FB'] }))).toEqual(['XY-Z', 'A-B', 'META']); // the alias table wins over everything
    expect(resolveWatchlist(['BRKB'], [])).toEqual(new Set(['BRK-B'])); // TICKER_ALIASES is the default
  });

  test('XBRL: a 10-K with a scale error does not replace the annual values of two earlier ones (INVE, IPAR), a restatement does', () => {
    const year = { start: '2021-01-01', end: '2021-12-31' };
    const rows = (vals: number[], period: { start?: string; end: string }) => ({ units: { USD: vals.map((val, i) => ({ ...period, val, form: i === 3 ? '10-K/A' : '10-K', filed: `202${i + 2}-03-01` })) } });
    const facts = { facts: { 'us-gaap': {
      NetIncomeLoss: rows([1620000, 1620000, 1620000, 1620000000000], year),
      Revenues: rows([103769000, 103769000, 103800000], year),
      CashAndCashEquivalentsAtCarryingValue: rows([159613000, 159613000, 159613000000], { end: '2021-12-31' }),
    } } };
    const row = buildAnnualRows(facts)[0];
    expect([row.netIncome, row.revenue, row.cash]).toEqual([1620000, 103800000, 159613000]);
  });

  test('XBRL: the latest years stay when the revenue tag stops (BFH net of interest, LHX unknown tag)', () => {
    const facts = (tags: Record<string, number[]>) => ({ facts: { 'us-gaap': Object.fromEntries(Object.entries(tags).map(([tag, years]) =>
      [tag, { units: { USD: years.map((y) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val: y, form: '10-K', filed: `${y + 1}-02-20` })) } }])) } });
    const bfh = buildAnnualRows(facts({ Revenues: [2020], RevenuesNetOfInterestExpense: [2024, 2025], NetIncomeLoss: [2020, 2024, 2025] }));
    expect(bfh.map((r) => [r.end, r.revenue])).toEqual([['2025-12-31', 2025], ['2024-12-31', 2024], ['2020-12-31', 2020]]);
    const lhx = buildAnnualRows(facts({ Revenues: [2024], NetIncomeLoss: [2024, 2025] }));
    expect(lhx.map((r) => [r.end, r.revenue, r.netIncome])).toEqual([['2025-12-31', null, 2025], ['2024-12-31', 2024, 2024]]);
  });

  test('XBRL: annual 10-K facts only, tags merged across eras, D&A fallback, derived EBITDA and FCF', () => {
    const facts = syntheticFacts();
    facts.facts['us-gaap'].SalesRevenueNet.units.USD.push({ start: '2026-01-01', end: '2026-03-31', val: 1, form: '10-Q', filed: '2026-04-30' });
    const merged = annualSeries(facts, ['RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet'], 'flow');
    expect(Array.from(merged.keys())).toHaveLength(6);
    expect(merged.has('2026-03-31')).toBe(false);
    const rows = buildAnnualRows(facts);
    expect(rows[0].end).toBe('2026-12-31');
    expect(rows[0].ebitda).toBeCloseTo(25 * 1.1 ** 5, 6);
    expect(rows[0].fcf).toBeCloseTo(20 * 1.1 ** 5, 6);
    delete facts.facts['us-gaap'].DepreciationDepletionAndAmortization;
    expect(buildAnnualRows(facts)[0].ebitda).toBeNull();
    facts.facts['us-gaap'].Depreciation = units(flowSeries(3, 1));
    facts.facts['us-gaap'].AmortizationOfIntangibleAssets = units(flowSeries(2, 1));
    expect(buildAnnualRows(facts)[0].ebitda).toBeCloseTo(20 * 1.1 ** 5 + 5, 6);
    expect(buildAnnualRows({ facts: { ifrs: {} } })).toEqual([]);
  });

  test('Yahoo payloads: chart days and dividends, quoteSummary snapshot, annual statements', () => {
    const chart = parseChart({ chart: { result: [{ meta: { regularMarketPrice: 70, currency: 'USD', fullExchangeName: 'NasdaqGS' }, timestamp: [1577923200, 1578009600], indicators: { quote: [{ close: [10, null], volume: [5, 6] }], adjclose: [{ adjclose: [9, null] }] }, events: { dividends: { 1577923200: { amount: 0.5 } } } }] } });
    expect(chart.days).toEqual([{ date: '2020-01-02', close: 10, adjClose: 9, volume: 5 }]);
    expect(chart.dividends).toEqual([{ date: '2020-01-02', amount: 0.5 }]);
    const snap = parseSummary({ quoteSummary: { result: [{ price: { quoteType: 'EQUITY', longName: 'Mock', currency: 'USD', marketCap: { raw: 2e9 } }, summaryDetail: { trailingPE: { raw: 15 } }, defaultKeyStatistics: { forwardPE: { raw: 12 } }, financialData: { financialCurrency: 'USD', freeCashflow: { raw: 1e8 } }, earningsTrend: { trend: [{ period: '+1y', revenueEstimate: { avg: { raw: 1e9 } } }] }, assetProfile: { sector: 'Tech' } }] } });
    expect(snap).toMatchObject({ quoteType: 'EQUITY', marketCap: 2e9, pe: 15, forwardPe: 12, forwardRevenue: 1e9, sector: 'Tech', ebitda: null });
    const annual = parseYahooAnnual({ timeseries: { result: [{ meta: { type: ['annualCapitalExpenditure'] }, annualCapitalExpenditure: [{ asOfDate: '2025-09-30', reportedValue: { raw: -12 } }] }] } });
    expect(annual.get('2025-09-30')).toEqual({ capex: 12 });
    expect(() => parseChart({})).toThrow('no result');
  });

  test('Yahoo chart: a close of 0 or below is dropped, an adjusted close of 0 or below is missing, the price is of the last bar\'s day', () => {
    // 2025-12-03, 2025-12-04 and 2026-12-04 at 14:30 UTC; ACHV-like meta: a regularMarketPrice of another day than the last bar
    const stamps = [1764772200, 1764858600, 1796394600];
    const payload = (meta: Record<string, unknown>, close: unknown[], adjclose: unknown[]) => ({ chart: { result: [{ meta, timestamp: stamps, indicators: { quote: [{ close, volume: [1, 2, 3] }], adjclose: [{ adjclose }] } }] } });
    const avzo = parseChart(payload({ firstTradeDate: 1764772200 }, [0, 4.4, 5.87], [-1.2, -0.5, 5.87]));
    expect(avzo.days).toEqual([{ date: '2025-12-04', close: 4.4, adjClose: null, volume: 2 }, { date: '2026-12-04', close: 5.87, adjClose: 5.87, volume: 3 }]);
    expect(avzo.firstTradeDate).toBe('2025-12-03');
    expect(priceReturns(avzo.days)).toMatchObject({ perf1y: 33.41, tr1y: null }); // the price return stands, the total return has no base
    // N3: 6.78 with a regularMarketTime of 2026-12-08 next to a last bar of 2026-12-04 -> the last close; the same day -> Yahoo's price
    const achv = (time: number) => parseChart(payload({ regularMarketPrice: 6.78, regularMarketTime: time }, [4, 4.5, 5.869999885559082], [4, 4.5, 5.869999885559082])).price;
    expect([achv(1796760000), achv(1796418000), achv(Number.NaN)]).toEqual([5.87, 6.78, 5.87]);
    expect(parseChart(payload({}, [null, null, null], [null, null, null]))).toMatchObject({ days: [], price: null, firstTradeDate: null });
  });

  test('SEC layer inputs: split events, Yahoo TTM revenue for the scale check, meta.json with one-line value arrays', () => {
    const chart = parseChart({ chart: { result: [{ meta: {}, timestamp: [1598880600], indicators: { quote: [{ close: [129] }] }, events: { splits: { 1598880600: { numerator: 4, denominator: 1 }, 1: { numerator: 0, denominator: 1 } } } }] } });
    expect(chart.splits).toEqual([{ date: '2020-08-31', ratio: 4 }]);
    expect(parseSummary({ quoteSummary: { result: [{ financialData: { totalRevenue: { raw: 4.2e11 } } }] } }).totalRevenue).toBe(4.2e11);
    const trend = { earningsTrend: { trend: [{ period: '+1y', growth: { raw: 0.1 }, earningsEstimate: { avg: { raw: 10.5 } }, epsTrend: { current: { raw: 10.5 }, '30daysAgo': { raw: 10 } } }] } };
    expect(parseSummary({ quoteSummary: { result: [trend] } }).estimates).toMatchObject({ epsNextYear: 10.5, growthNextYear: 10, growth5y: null, trendNextYear: { current: 10.5, d30: 10 } });
    expect(scaleCheck(416e9, 400e9)).toEqual({ ok: true, diffPct: 4, scaleError: false });
    // a definition difference (COF: SEC revenue 78% above Yahoo's) is reported, never withheld; only a scale error withholds
    expect(scaleCheck(178, 100)).toEqual({ ok: false, diffPct: 78, scaleError: false });
    expect(scaleCheck(60, 100)).toEqual({ ok: false, diffPct: 40, scaleError: false });
    expect(scaleCheck(416e12, 400e9)).toMatchObject({ ok: false, scaleError: true }); // a ×1000 tagging error
    expect(scaleCheck(416e6, 400e9)).toMatchObject({ ok: false, scaleError: true }); // values in thousands
    expect([scaleCheck(500, 100)?.scaleError, scaleCheck(501, 100)?.scaleError, scaleCheck(20, 100)?.scaleError, scaleCheck(19.9, 100)?.scaleError]).toEqual([false, true, false, true]); // SCALE_ERROR_RATIO 5
    expect([scaleCheck(null, 1), scaleCheck(-1, 1), scaleCheck(1, 0)]).toEqual([null, null, null]);
    expect(bookRatio(3022569000, 1844989184, 0.68)).toBe(1.11); // WAFD
    expect(bookRatio(7654000000, 6949886464, 0.94)).toBe(1.04); // WAL
    expect([bookRatio(null, 1, 1), bookRatio(-5, 1, 1), bookRatio(1, null, 1), bookRatio(1, 1, null), bookRatio(1, 1, 0)]).toEqual([null, null, null, null, null]);
    // a bank tags only its fee income as revenue: 96% below Yahoo, book equity agrees, not a scale error
    expect(scaleCheck(31633000, 770e6, 20, 1.11)).toEqual({ ok: false, diffPct: 95.89, scaleError: false, bookRatio: 1.11 });
    // far above Yahoo stays a scale error whatever the book says, without the key
    expect(scaleCheck(416e12, 400e9, 20, 1)).toEqual({ ok: false, diffPct: 103900, scaleError: true });
    expect(scaleCheck(416e6, 400e9, 20, 0)).toMatchObject({ scaleError: true, bookRatio: 0 });
    expect(scaleCheck(178, 100, 20, 1000)).toEqual({ ok: false, diffPct: 78, scaleError: false }); // revenue within 5x: the witness is not read
    expect([scaleCheck(10, 100, 20, 5)?.scaleError, scaleCheck(10, 100, 20, 5.01)?.scaleError, scaleCheck(10, 100, 20, 0.2)?.scaleError, scaleCheck(10, 100, 20, 0.19)?.scaleError]).toEqual([false, true, false, true]);
    const text = metaText({ a: 1, list: [1, null, 'x'], rows: [{ b: [] }], skip: undefined, empty: {} });
    expect(text).toBe('{\n  "a": 1,\n  "list": [1,null,"x"],\n  "rows": [\n    {\n      "b": []\n    }\n  ],\n  "empty": {}\n}\n');
    expect(JSON.parse(text)).toEqual({ a: 1, list: [1, null, 'x'], rows: [{ b: [] }], empty: {} });
    const coverage = coverageMarkdown([{ sector: 'Tech', metrics: { pe: 10, athBasis: 'daily closes' } }, { sector: 'Tech', metrics: { pe: null } }, { sector: null, metrics: { pe: 5 } }]);
    expect(coverage).toContain('| metric | all (3) | Tech (2) | Unknown (1) |');
    expect(coverage).toContain('| pe | 67 | 50 | 100 |');
    expect(coverage).not.toContain('| athBasis |'); // text metrics have no coverage row
  });

  test('Yahoo only fills gaps and adds missing years, it never overrides SEC', () => {
    const sec = buildAnnualRows(syntheticFacts()).map((r) => ({ ...r, capex: null }));
    const merged = mergeAnnual(sec, new Map([['2026-12-28', { capex: 999, revenue: 1.005 * 100 * 1.1 ** 5 }], ['2027-12-31', { revenue: 7 }]]));
    expect(merged.source).toBe('sec+yahoo');
    expect(merged.rows[1].capex).toBe(999);
    expect(merged.rows[1].revenue).toBeCloseTo(100 * 1.1 ** 5, 6);
    expect(merged.rows[0]).toMatchObject({ end: '2027-12-31', revenue: 7 });
    expect(mergeAnnual([], new Map()).source).toBe('sec');
    expect(mergeAnnual([], new Map([['2025-12-31', { revenue: 1 }]])).source).toBe('yahoo');
  });

  const answer = (lines: Record<string, number>, date = '2025-12-31') => ({ timeseries: { result: Object.keys(lines).map((type) => ({ meta: { type: [type] }, [type]: [{ asOfDate: date, currencyCode: 'USD', reportedValue: { raw: lines[type] } }] })) } });
  test('Yahoo leaves revenue and EBITDA empty: they are added up from its other lines, never from annualOperatingRevenue', () => {
    const maker = parseYahooAnnual(answer({ annualNetIncome: 10, annualGrossProfit: 40, annualCostOfRevenue: 60, annualOperatingRevenue: 240, annualTotalOperatingIncomeAsReported: 15, annualReconciledDepreciation: 5 }));
    expect(maker.get('2025-12-31')).toMatchObject({ revenue: 100, ebitda: 20, netIncome: 10 });
    expect(parseYahooAnnual(answer({ annualNetIncome: 7, annualNetInterestIncome: 14, annualNonInterestIncome: 15 })).get('2025-12-31')).toEqual({ netIncome: 7, revenue: 29 });
    expect(parseYahooAnnual(answer({ annualNetIncome: 5, annualNetInterestIncome: -2, annualNonInterestIncome: 1 })).get('2025-12-31')).toEqual({ netIncome: 5 }); // an insurer
    expect(parseYahooAnnual(answer({ annualNetIncome: 5, annualGrossProfit: 40, annualOperatingRevenue: 240 })).get('2025-12-31')?.revenue).toBeUndefined();
  });

  test('a year both sources have tells whether Yahoo means the same line: revenue refused when one differs, EBITDA without one that agrees', () => {
    const base = buildAnnualRows(syntheticFacts())[0];
    const row = (end: string, revenue: number | null, ebitda: number | null) => ({ ...base, end, revenue, ebitda });
    const sec = [row('2025-12-31', null, null), row('2024-12-31', 100, 20), row('2023-12-31', 90, 18)];
    const newest = (revenue: number, ebitda: number) => mergeAnnual(sec, new Map([['2025-12-31', { revenue: 110, ebitda: 22 }], ['2024-12-31', { revenue, ebitda }]])).rows[0];
    expect(newest(101, 20.1)).toMatchObject({ revenue: 110, ebitda: 22 });
    expect(newest(88, 20)).toMatchObject({ revenue: null, ebitda: 22 });
    expect(newest(100, 30)).toMatchObject({ revenue: 110, ebitda: null });
    expect(mergeAnnual([row('2025-12-31', null, null)], new Map([['2025-12-31', { revenue: 110, ebitda: 22 }]])).rows[0]).toMatchObject({ revenue: 110, ebitda: null });
  });
});

describe('parsing 2', () => {
  test('foreign issuer (plan 1.3): annual rows from the 20-F layer in its currency, Yahoo points of another currency dropped', () => {
    const sec = parseCompanyFacts(ifrsFacts());
    if (!sec) throw new Error('no SEC layer');
    expect([sec.currency, sec.taxonomy, sec.annualForm, sec.ttmIsAnnual]).toEqual(['EUR', 'ifrs-full', '20-F', true]);
    expect(buildAnnualRows(ifrsFacts())).toEqual([]); // the 10-K reader sees nothing
    const rows = annualRowsFromSec(sec);
    expect(rows.map((r) => r.end)).toEqual(['2026-12-31', '2025-12-31', '2024-12-31', '2023-12-31', '2022-12-31', '2021-12-31']);
    expect(rows[0]).toMatchObject({ revenue: 161051000, netIncome: 24157650, ebitda: 32210200 + 8052550, operatingCashFlow: 40262750, capex: 8052550, fcf: 40262750 - 8052550, cash: 30000000, debt: 60000000 });
    expect(fundamentalsMetrics(rows).revenueGrowth).toBe(10); // growth in EUR
    const yahoo = { timeseries: { result: [{ meta: { type: ['annualTotalRevenue'] }, annualTotalRevenue: [
      { asOfDate: '2025-12-31', currencyCode: 'EUR', reportedValue: { raw: 5 } }, { asOfDate: '2024-12-31', currencyCode: 'USD', reportedValue: { raw: 6 } }, { asOfDate: '2023-12-31', reportedValue: { raw: 7 } },
    ] }] } };
    expect(Array.from(parseYahooAnnual(yahoo, 'EUR').keys())).toEqual(['2025-12-31', '2023-12-31']);
    expect(parseYahooAnnual(yahoo).size).toBe(3);
  });

  test('ADR flag, a stale foreign layer, the wider scale tolerance of an annual TTM and the ADR coverage count', () => {
    expect([adrFlag('Taiwan', '20-F'), adrFlag('Canada', '40-F'), adrFlag('United States', '20-F'), adrFlag('Germany', '10-K'), adrFlag(null, '20-F')]).toEqual([true, false, false, false, null]);
    const sec = parseCompanyFacts(ifrsFacts());
    if (!sec) throw new Error('no SEC layer');
    expect([staleForeignLayer(sec, '2028-03-31'), staleForeignLayer(sec, '2028-04-01')]).toEqual([false, true]); // 15 months = 456 days after 2026-12-31
    expect(scaleCheck(130, 100)).toEqual({ ok: false, diffPct: 30, scaleError: false });
    expect(scaleCheck(130, 100, SCALE_TOLERANCE_ANNUAL_PCT)).toEqual({ ok: true, diffPct: 30, scaleError: false });
    expect(scaleCheck(130000, 100, SCALE_TOLERANCE_ANNUAL_PCT)).toMatchObject({ ok: false, scaleError: true }); // a ×1000 error still fails
    const row = (isAdr: boolean | null, basis: string) => ({ metrics: { isAdr }, fundamentalsBasis: basis });
    expect(adrCoverage([row(true, FUNDAMENTALS_BASIS['sec-ifrs']), row(true, FUNDAMENTALS_BASIS['sec-foreign+yahoo']), row(true, FUNDAMENTALS_BASIS.yahoo), row(true, 'no annual fundamentals available'), row(false, FUNDAMENTALS_BASIS.yahoo), row(null, FUNDAMENTALS_BASIS.sec)]))
      .toEqual({ adr: 4, secIfrs: 1, secUsGaap: 1, yahoo: 1, none: 1 });
  });
});

// ---------------------------------------------------------------------------

describe('metrics', () => {
  test('growth, margins, ratios, ROIC and payout from annual rows; null for what is not there', () => {
    const m = fundamentalsMetrics(buildAnnualRows(syntheticFacts()));
    expect(m).toMatchObject({ revenueGrowth: 10, revenueGrowth3y: 10, revenueGrowth5y: 10, netMargin: 15, netMarginDelta: 0, currentRatio: 2, quickRatio: 0.6, debtToEquity: 0.5, payoutRatio: 40 });
    expect(m.netDebtToEbitda).toBeCloseTo(30 / (25 * 1.1 ** 5), 2);
    expect(m.roic).not.toBeNull();
    const bank = fundamentalsMetrics(mergeAnnual([], new Map([['2025-12-31', { revenue: 100, netIncome: 30 }]])).rows);
    expect(bank.ebitdaMargin).toBeNull();
    expect(bank.fcfPayout).toBeNull();
    expect(bank.netMargin).toBe(30);
    expect(bank.revenueGrowth).toBeNull();
    const gap = buildAnnualRows(syntheticFacts());
    gap.splice(1, 1); // the previous row is not the prior fiscal year
    expect(fundamentalsMetrics(gap).revenueGrowth).toBeNull();
    // N18: a 4:1 split after FY-1: the 10-K facts of the older years keep the old share basis, the SEC layer restates them
    const rows = buildAnnualRows(syntheticFacts());
    const preSplit = rows.map((r, i) => (i === 0 ? r : { ...r, eps: (r.eps as number) * 4 }));
    expect((fundamentalsMetrics(preSplit).epsGrowth3y as number) < 0).toBe(true);
    const layer = parseCompanyFacts(syntheticFacts());
    if (!layer) throw new Error('no SEC layer');
    const restated = fundamentalsMetrics(restateAnnualEps(preSplit, layer));
    expect([restated.epsGrowth, restated.epsGrowth3y, restated.epsGrowth5y]).toEqual([m.epsGrowth, m.epsGrowth3y, m.epsGrowth5y]);
    expect([m.epsGrowth, m.epsGrowth3y, m.epsGrowth5y]).toEqual([10, 10, 10]);
    expect(restateAnnualEps(preSplit, null)).toBe(preSplit);
  });

  test('returns: performance from closes, total return from adjusted closes, horizons the history cannot reach are null', () => {
    const days: ChartDay[] = [];
    for (let i = 0; i <= 900; i += 1) days.push({ date: new Date(Date.UTC(2023, 0, 1) + i * 86_400_000).toISOString().slice(0, 10), close: 100 + i * 0.1, adjClose: 90 + i * 0.12, volume: 1 });
    const r = priceReturns(days);
    expect(r.perf1y).not.toBeNull();
    expect(r.tr1y).toBeGreaterThan(r.perf1y as number);
    expect(r.perf5y).toBeNull();
    expect(r.tr10y).toBeNull();
    expect(r.cagr3y).toBeNull();
    expect(priceReturns([]).tr1y).toBeNull();
  });

  test('1Y to 10Y anchor on the same calendar date (ST10); a base or end of 0 or below gives no return (ST1)', () => {
    // close = 100 on the anchor candidates, 125 on the last day: the anchor shows in the return
    const day = (date: string, close: number, adjClose: number | null = close): ChartDay => ({ date, close, adjClose, volume: 1 });
    const days = [day('2016-12-02', 50), day('2016-12-05', 40), day('2023-12-04', 80), day('2025-12-03', 90), day('2025-12-04', 100), day('2026-12-04', 125)];
    // a 365.25-day year anchored on 2025-12-03 (90 -> 38.89); the calendar year on 2025-12-04; 10Y: 2016-12-04 is a Sunday -> Friday 12-02
    expect(priceReturns(days)).toMatchObject({ perf1y: 25, tr1y: 25, perf3y: 56.25, perf10y: 150, tr10y: 150, cagr3y: 16.04 });
    // Feb 29: one year back is Feb 28
    expect(priceReturns([day('2027-02-26', 90), day('2027-02-28', 100), day('2028-02-29', 110)]).perf1y).toBe(10);
    // AVZO: a negative adjusted close at the anchor or at the end -> null, never -263.96; the price returns stay
    expect(priceReturns([day('2025-12-04', 10, null), day('2026-12-04', 12)])).toMatchObject({ perf1y: 20, tr1y: null, ytd: null });
    expect(priceReturns([day('2025-12-04', 10), day('2026-12-04', 12, null)])).toMatchObject({ perf1y: 20, tr1y: null, ytd: null });
  });

  test('short horizons: D counts daily candles, 1W and 2W are 5 and 10 candles, 1M and 1Q are the closest candle 1 and 3 months back, WTD, MTD and QTD start before the current calendar period, 4M to 52W are calendar windows', () => {
    // weekdays only, 2026-07-03 is a holiday, the last candle is Thursday 2026-08-27; close = position + 1, so a return points back to its anchor candle
    const all: ChartDay[] = [];
    for (let t = Date.UTC(2025, 5, 2); t <= Date.UTC(2026, 7, 27); t += 86_400_000) {
      const date = new Date(t).toISOString().slice(0, 10);
      if ([0, 6].includes(new Date(t).getUTCDay()) || date === '2026-07-03') continue;
      all.push({ date, close: all.length + 1, adjClose: all.length + 1, volume: 1 });
    }
    const anchors = (days: ChartDay[]) => {
      const r = priceReturns(days);
      const last = days[days.length - 1].close;
      const keys = ['perf1d', 'perf3d', 'perf1w', 'perfWtd', 'perf2w', 'perf20d', 'perf1m', 'perfMtd', 'perf40d', 'perf60d', 'perf1q', 'perfQtd', 'perf4m', 'perf6m', 'perf52w'];
      return Object.fromEntries(keys.map((k) => [k, r[k] === null ? null : days.find((d) => d.close === Math.round(last / (1 + r[k] / 100)))?.date]));
    };
    expect(anchors(all)).toEqual({
      perf1d: '2026-08-26', perf3d: '2026-08-24', perf1w: '2026-08-20', perfWtd: '2026-08-21', perf2w: '2026-08-13', perf20d: '2026-07-30', perf1m: '2026-07-27', perfMtd: '2026-07-31',
      perf40d: '2026-07-01', perf60d: '2026-06-03', perf1q: '2026-05-27', perfQtd: '2026-06-30', perf4m: '2026-04-27', perf6m: '2026-02-27', perf52w: '2025-08-28',
    });
    // the holiday is skipped by D windows and falls back to the day before for calendar anchors
    const july = all.slice(0, all.findIndex((d) => d.date === '2026-07-10') + 1);
    expect(anchors(july)).toMatchObject({ perf3d: '2026-07-07', perf1w: '2026-07-02', perfWtd: '2026-07-02', perf2w: '2026-06-25', perf20d: '2026-06-11' });
    // 1M and 1Q on a weekend: a Saturday target takes Friday, a Sunday one Monday
    const upTo = (date: string) => all.slice(0, all.findIndex((d) => d.date === date) + 1);
    expect([anchors(upTo('2026-06-16')).perf1m, anchors(upTo('2026-06-17')).perf1m]).toEqual(['2026-05-15', '2026-05-18']);
    expect([anchors(upTo('2026-05-28')).perf1q, anchors(upTo('2026-08-17')).perf1q]).toEqual(['2026-02-27', '2026-05-18']);
    // a 10-day listing: what it cannot reach is null, never 0
    expect(anchors(all.slice(-10))).toMatchObject({ perf1d: '2026-08-26', perf1w: '2026-08-20', perfWtd: '2026-08-21', perf20d: null, perf1m: null, perfMtd: null, perf1q: null, perfQtd: null, perf52w: null });
    expect(Object.values(priceReturns([])).every((v) => v === null)).toBe(true);
    expect([minusMonths('2026-10-31', 1), minusMonths('2026-05-31', 3), minusMonths('2028-03-31', 1), minusMonths('2026-01-15', 2)]).toEqual(['2026-09-30', '2026-02-28', '2028-02-29', '2025-11-15']);
    expect([periodEve('2026-10-12', 'week'), periodEve('2026-10-18', 'week'), periodEve('2026-01-20', 'month'), periodEve('2026-10-15', 'quarter'), periodEve('2026-03-05', 'quarter')])
      .toEqual(['2026-10-11', '2026-10-11', '2025-12-31', '2026-09-30', '2025-12-31']);
  });

  test('dividends: yield, growth, the honest zero of a non-payer; multiples drop when currencies differ', () => {
    const d = [2021, 2022, 2023, 2024].flatMap((y) => [1, 4, 7, 10].map((m) => ({ date: `${y}-${String(m).padStart(2, '0')}-15`, amount: 0.25 * (1 + (y - 2021) * 0.1) })));
    const r = dividendMetrics(d, 100, '2025-03-01');
    expect(r.metrics.dividendGrowth).toBeCloseTo(8.33, 1);
    expect(r.metrics.dividendGrowth3y).toBeCloseTo(9.14, 1);
    expect(r.metrics.dividendGrowth5y).toBeNull();
    expect(dividendMetrics([], 100, '2025-03-01').metrics.dividendYield).toBe(0);
    // Q34 a: the last four regular payments, the special left out (COST 2026-12-08: was 35.71 and 3.29% with five events)
    const cost = [['2025-05-02', 1.3], ['2025-08-01', 1.3], ['2025-10-31', 1.3], ['2026-01-30', 1.3], ['2026-05-01', 1.47], ['2026-07-24', 1.47], ['2026-10-30', 1.47], ['2026-11-24', 30]] as const;
    const fwd = dividendMetrics(cost.map(([date, amount]) => ({ date, amount })), 1085.86, '2026-12-08', '1986-07-09').metrics;
    expect([fwd.dividendRate, fwd.dividendYield, fwd.paymentsPerYear, fwd.payFrequency]).toEqual([5.71, 0.53, 4, 'quarterly']);
    // N20: 30 complete calendar years and the current one are kept, so 35 years of raises give a streak of 29
    const long = Array.from({ length: 36 }, (_x, i) => ({ date: `${1990 + i}-06-15`, amount: 1 + i * 0.1 }));
    const kept = dividendMetrics(long, 100, '2025-07-01');
    expect([kept.annual.length, kept.annual[0].year, kept.annual[kept.annual.length - 1].year, kept.metrics.dividendStreak]).toEqual([31, 2025, 1995, 29]);
    const adr = valuationMetrics({ ...SNAPSHOT, financialCurrency: 'TWD' });
    expect(adr.pe).toBeNull();
    expect(adr.pFcf).toBeNull();
    expect(adr.marketCap).toBe(1e12);
    expect(adr.fcfToEbitda).toBe(50);
    const us = valuationMetrics(SNAPSHOT);
    expect(us.pFcf).toBe(10);
    expect(us.forwardPs).toBe(5);
  });

  test('impossible Yahoo values are missing: beta, a yield above the price, returns across a reverse split it did not restate', () => {
    const beta = (sd: number, ks?: number) => parseSummary({ quoteSummary: { result: [{ summaryDetail: { beta: { raw: sd } }, defaultKeyStatistics: ks === undefined ? {} : { beta: { raw: ks } } }] } }).beta;
    expect([beta(-162238.88), beta(-162238.88, 1.4), beta(15.82), beta(-3.1)]).toEqual([null, 1.4, 15.82, -3.1]); // ELOX, NAKA
    // GMEX: one payment restated for six reverse splits; a large but possible yield stays (IEP)
    expect(dividendMetrics([{ date: '2025-12-30', amount: 8618.4 }], 0.465, '2026-12-24').metrics).toMatchObject({ dividendYield: null, dividendRate: null });
    // with the closes a lone payout of capital is no yield at all: 0, and it is shown on its own (TASK)
    const lone = (days: Array<{ date: string; close: number }>) => dividendMetrics([{ date: '2026-03-26', amount: 3.65 }], 9.9, '2026-12-24', '2021-06-11', days).metrics;
    expect(lone([])).toMatchObject({ dividendYield: 36.87, dividendRate: 3.65, oneOffDividends12M: null, payFrequency: 'annual' });
    expect(lone([{ date: '2026-03-25', close: 14 }])).toMatchObject({ dividendYield: 0, dividendRate: null, oneOffDividends12M: 3.65, payFrequency: null });
    const iep = ['2026-03-09', '2026-05-18', '2026-08-17', '2026-11-16'].map((date) => ({ date, amount: 0.5 }));
    expect(dividendMetrics(iep, 2.6, '2026-12-24').metrics).toMatchObject({ dividendYield: 76.92, dividendRate: 2 });
    const day = (date: string, close: number, adjClose = close): ChartDay => ({ date, close, adjClose, volume: 1 });
    // DHY as Yahoo sends it, before oneUnit (scripts/metrics/unit.ts): 2026 restated only, the split it lists is of September 2026
    const dhy = [day('2016-12-23', 2.59, 0.0004), day('2025-12-24', 2, 1.7948), day('2025-12-31', 2, 1.7948), day('2026-01-02', 20.1, 18.04), day('2026-12-23', 16.14), day('2026-12-24', 16.12)];
    const split = [{ date: '2026-09-30', ratio: 0.1 }];
    expect(priceReturns(dhy, split)).toMatchObject({ perf1d: -0.12, perf1y: null, perf10y: null, tr1y: null, ytd: null, tr10y: null, cagr10y: null, siAnn: null });
    // ZBAO +2909% in a day without a listed split; DRUG +1446% is a real day, its split was the year before
    expect(priceReturns([day('2026-10-09', 0.11), day('2026-10-12', 3.31)]).perf1d).toBeNull();
    const drug = [day('2024-10-14', 2.49), day('2024-10-15', 38.49)];
    expect(priceReturns(drug).perf1d).toBe(1445.78);
  });

  test('payout: 0 dividends in a year the stock paid in is unknown, a year without payments keeps 0', () => {
    const year = (end: string, dividendsPaid: number | null) => ({ end, netIncome: 100, fcf: 50, dividendsPaid }) as unknown as Parameters<typeof withoutFalseZeroDividends>[0][number];
    const cig = [year('2025-12-31', 0), year('2024-12-31', 30), year('2023-12-31', 0)];
    const rows = withoutFalseZeroDividends(cig, [{ date: '2025-06-30', amount: 0.038 }, { date: '2024-06-30', amount: 0.05 }]);
    expect(rows.map((r) => r.dividendsPaid)).toEqual([null, 30, 0]);
    expect(fundamentalsMetrics(rows)).toMatchObject({ payoutRatio: null, fcfPayout: null });
    // FTW: the first payment came after the fiscal year
    expect(fundamentalsMetrics(withoutFalseZeroDividends([year('2025-12-31', 0)], [{ date: '2026-05-04', amount: 0.1 }]))).toMatchObject({ payoutRatio: 0, fcfPayout: 0 });
  });

  test('every row has the same key set; returnsBasis and performanceAsOf travel together', () => {
    const a = completeMetrics({ marketCap: 1, pe: 2 }, '2026-10-02');
    const b = completeMetrics({}, null);
    expect(Object.keys(a)).toEqual(Object.keys(b));
    expect(b.marketCap).toBeNull();
    expect(Object.keys(b)).toEqual(expect.arrayContaining(['perf1d', 'perf1w', 'perfWtd', 'perf1m', 'perfMtd', 'perf40d', 'perf1q', 'perfQtd', 'perf52w']));
    expect(a.returnsBasis.length).toBeGreaterThan(10);
    expect(b.returnsBasis).toBe(a.returnsBasis);
    expect([a.performanceAsOf, b.performanceAsOf]).toEqual(['2026-10-02', null]);
    // 52-week range position: 0 at the low, 100 at the high, clamped, null without a usable range
    expect(Object.keys(b)).toContain('range52w');
    expect([range52wPosition(150, 100, 200), range52wPosition(100, 100, 200), range52wPosition(201, 100, 200), range52wPosition(99, 100, 200)]).toEqual([50, 0, 100, 0]);
    expect([range52wPosition(150, null, 200), range52wPosition(150, 200, 200), range52wPosition(null, 100, 200)]).toEqual([null, null, null]);
    // a kept row published before the swing metrics existed gets them as null, in the same key order as a fresh row
    const old: Record<string, unknown> = { ...a };
    delete old.athPrice;
    delete old.volatility1y;
    const kept = withMetricKeys({ ticker: 'OLD', metrics: old });
    expect(Object.keys(kept.metrics)).toEqual(Object.keys(a));
    expect([kept.metrics.athPrice, kept.metrics.volatility1y, kept.metrics.pe]).toEqual([null, null, 2]);
  });

  test('published history: monthly rows with daily rows for the last 31 days, volume summed, nothing lost', () => {
    const long: ChartDay[] = [];
    for (let i = 0; i <= 9 * 365; i += 1) long.push({ date: new Date(Date.UTC(2017, 0, 1) + i * 86_400_000).toISOString().slice(0, 10), close: i, adjClose: i, volume: 1 });
    const { rows, dailyFrom } = sampleHistory(long);
    const monthly = rows.filter((r) => r.date < (dailyFrom as string));
    expect(new Set(monthly.map((r) => r.date.slice(0, 7))).size).toBe(monthly.length);
    expect(monthly.length).toBeGreaterThan(100);
    expect(monthly.length).toBeLessThan(112);
    expect(rows.length - monthly.length).toBeLessThanOrEqual(31);
    expect(rows.reduce((s, r) => s + r.volume, 0)).toBe(long.length);
    expect(monthly[1].close).toBe(long.filter((r) => r.date.startsWith(monthly[1].date.slice(0, 7))).pop()?.close as number);
    expect(rows[rows.length - 1].date).toBe(long[long.length - 1].date);
    expect(sampleHistory([])).toEqual({ rows: [], dailyFrom: null });
  });
});

// ---------------------------------------------------------------------------

describe('pipeline', () => {
  const realFetch = globalThis.fetch;
  let dir: string;
  let restore: URL;
  let restoreBrands: ReturnType<typeof useBrandSources>;
  let restoreWatchlist: URL;
  let failChartFor = '';
  let failSummaryFor = '';
  let noCapFor = ''; // Yahoo's summary answers without a market cap
  let failSecFor = '';
  let chartLength = 400;
  let chartSkip = 0; // candles missing at the start: a truncated Yahoo answer
  let retrySkip: number | null = null; // the same for a request with an explicit period1 (null: as trimmed as the max answer)
  let oldUnitUntil = 0; // the candles before this one are in the share unit before a 1:30 reverse split
  let newSplit = 1; // a split on the last candle: every close before and after it is restated by it
  let splitListed = false; // and Yahoo lists that split
  let firstTradeDaysBefore: number | null = null; // meta.firstTradeDate this many days before the first candle (null: not sent)
  const chartUrls: string[] = [];
  let yahooRevenue = 0; // financialData.totalRevenue of the snapshot (0: not reported)
  let yahooPb = 0; // defaultKeyStatistics.priceToBook of the snapshot (0: not reported)
  let secScale = 1; // a tagging error that multiplies every SEC value
  let failTtm = false; // the trailing series of Yahoo do not answer
  let foreignBbb = false; // BBB as a German 20-F filer in EUR (plan 1.3)

  // one series (close 50 + 0.05 i at candle i, every 3 days from 2020-01-02); a trimmed answer drops its first `skip` candles
  const chartPayload = (url = '') => {
    const skip = retrySkip !== null && !/[?&]period1=-/.test(url) ? retrySkip : chartSkip;
    const start = Date.parse('2020-01-02T00:00:00Z') / 1000;
    const timestamp = Array.from({ length: chartLength - skip }, (_, i) => start + (i + skip) * 86_400 * 3);
    const old = (i: number) => i + skip < oldUnitUntil;
    const close = timestamp.map((_, i) => (50 + (i + skip) * 0.05) / (old(i) ? 30 : 1) / newSplit);
    const meta: Record<string, unknown> = { regularMarketPrice: 70, currency: 'USD', fullExchangeName: 'NasdaqGS' };
    if (firstTradeDaysBefore !== null) meta.firstTradeDate = timestamp[0] - firstTradeDaysBefore * 86_400;
    return { chart: { result: [{ meta, timestamp, indicators: { quote: [{ close, volume: close.map((_, i) => (old(i) ? 300 : 10)) }], adjclose: [{ adjclose: close }] }, events: { dividends: skip <= 300 ? { [String(timestamp[300 - skip])]: { amount: 0.5 } } : {}, ...(splitListed ? { splits: { [String(timestamp[oldUnitUntil - skip])]: { numerator: 1, denominator: 30 } } } : {}) } }] } };
  };
  const summary = (type: string) => ({ quoteSummary: { result: [{ price: { quoteType: type, longName: 'Mock Corp', currency: 'USD', marketCap: { raw: 2e9 } }, summaryDetail: { trailingPE: { raw: 15 }, fiftyTwoWeekHigh: { raw: 99 }, fiftyTwoWeekLow: { raw: 1 } }, defaultKeyStatistics: { forwardPE: { raw: 12 } }, financialData: { financialCurrency: 'USD', freeCashflow: { raw: 1e8 }, ebitda: { raw: 4e8 } }, earningsTrend: { trend: [{ period: '+1y', revenueEstimate: { avg: { raw: 1e9 } } }] }, assetProfile: { sector: 'Tech', industry: 'Software' } }] } });

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    await new Promise((r) => setTimeout(r, 2)); // every response takes longer than the 1 ms deadline of the rotation test
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes('company_tickers_exchange')) return json({ fields: ['cik', 'name', 'ticker', 'exchange'], data: [[1, 'AAA INC', 'AAA', 'Nasdaq'], [2, 'BBB INC', 'BBB', 'NYSE'], [3, 'CCC FUND', 'CCC', 'NYSE'], [4, 'DDD OTC', 'DDD', 'OTC'], [5, 'EEE WARRANT', 'EEE', 'Nasdaq'], [6, 'FFF TRUST', 'FFF', 'NYSE'], [7, 'GGG PREFERRED', 'GGG-PA', 'NYSE']] });
    if (url.startsWith('https://fc.yahoo.com')) return new Response('', { status: 404, headers: { 'set-cookie': 'A3=abc; Path=/' } });
    if (url.includes('getcrumb')) return new Response('crumb123', { status: 200 });
    if (url.includes('quoteSummary')) {
      if (failSummaryFor && url.includes(`/${failSummaryFor}?`)) return new Response('boom', { status: 500 });
      const body = summary(url.includes('/CCC') ? 'ETF' : 'EQUITY');
      if (url.includes('/EEE')) delete (body.quoteSummary.result[0].price as any).marketCap; // a warrant has no market cap
      if (url.includes('/FFF')) (body.quoteSummary.result[0].assetProfile as any).industry = 'Asset Management';
      if (noCapFor && url.includes(`/${noCapFor}?`)) { delete (body.quoteSummary.result[0].price as any).marketCap; (body.quoteSummary.result[0].summaryDetail as any).trailingPE = { raw: 99 }; }
      if (yahooRevenue) (body.quoteSummary.result[0].financialData as any).totalRevenue = { raw: yahooRevenue };
      if (yahooPb) (body.quoteSummary.result[0].defaultKeyStatistics as any).priceToBook = { raw: yahooPb };
      if (foreignBbb && url.includes('/BBB?')) {
        (body.quoteSummary.result[0].financialData as any).financialCurrency = 'EUR';
        (body.quoteSummary.result[0].assetProfile as any).country = 'Germany';
        (body.quoteSummary.result[0].financialData as any).totalRevenue = { raw: 161_100_000 };
        (body.quoteSummary.result[0].defaultKeyStatistics as any).forwardEps = { raw: 5.6 };
        (body.quoteSummary.result[0].earningsTrend.trend[0] as any).earningsEstimate = { avg: { raw: 5 }, growth: { raw: 0.1 }, earningsCurrency: 'EUR' };
      }
      return json(body);
    }
    if (url.includes('/v8/finance/chart/EURUSD%3DX')) { // EURUSD 1.1 every day from 2019 on
      const from = Date.parse('2019-01-01T00:00:00Z') / 1000;
      const timestamp = Array.from({ length: 3300 }, (_, i) => from + i * 86_400);
      return json({ chart: { result: [{ meta: { currency: 'USD' }, timestamp, indicators: { quote: [{ close: timestamp.map(() => 1.1) }] } }] } });
    }
    if (url.includes('/v8/finance/chart/')) { chartUrls.push(url); return failChartFor && url.includes(`/${failChartFor}?`) ? new Response('boom', { status: 500 }) : json(chartPayload(url)); }
    if (url.includes('fundamentals-timeseries') && url.includes('trailingNetIncome')) {
      if (failTtm) return new Response('boom', { status: 500 });
      const point = (type: string, value: number) => ({ meta: { type: [type] }, [type]: [{ asOfDate: '2022-12-31', currencyCode: 'EUR', reportedValue: { raw: value } }] });
      return json({ timeseries: { result: [point('trailingOperatingRevenue', 160_000_000), point('trailingNetIncome', 24_000_000), point('trailingCapitalExpenditure', -4_000_000)] } });
    }
    if (url.includes('fundamentals-timeseries')) return json({ timeseries: { result: [] } });
    if (url.includes('companyfacts') && failSecFor && url.includes(failSecFor)) return new Response('boom', { status: 500 });
    if (url.includes('companyfacts') && foreignBbb && url.includes('CIK0000000002')) return json(ifrsFacts());
    if (url.includes('companyfacts')) return url.includes('CIK0000000006') ? new Response('nope', { status: 404 }) : json(scaled(syntheticFacts(), secScale)); // FFF has no XBRL facts
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'stocks-'));
    restore = useApiRoot(new URL(`${pathToFileURL(dir).href}/`));
    restoreBrands = useBrandSources({ reposDir: join(dir, 'no-clones') }); // sectors.json never reads the sibling clones of this machine
    restoreWatchlist = useWatchlistDir(new URL(`${pathToFileURL(dir).href}/`)); // never the repo's scripts/All.txt
    globalThis.fetch = mockFetch;
    failChartFor = '';
    failSummaryFor = '';
    noCapFor = '';
    failSecFor = '';
    chartLength = 400;
    chartSkip = 0;
    retrySkip = null;
    oldUnitUntil = 0;
    splitListed = false;
    newSplit = 1;
    firstTradeDaysBefore = null;
    chartUrls.length = 0;
    yahooRevenue = 0;
    yahooPb = 0;
    secScale = 1;
    foreignBbb = false;
    failTtm = false;
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    useApiRoot(restore);
    useBrandSources(restoreBrands);
    useWatchlistDir(restoreWatchlist);
    await rm(dir, { recursive: true, force: true });
  });

  const controls = (extra: Record<string, string> = {}) => ({ REQUEST_SLEEP: '0', MAX_RETRIES: '1', TICKERS: '', SEC_UA: 'Test Agent test@invalid.test', ...extra });
  const readIndex = async (): Promise<any> => expandIndex(JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')));
  const readText = (path: string) => readFile(join(dir, path), 'utf8');

  test('publishes the contract; funds, warrants, preferreds, fund-like filers and other exchanges are left out', async () => {
    // no built-in SEC contact: a blank SEC_UA stops the run before any request or write
    let requests = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => { requests += 1; return mockFetch(input); }) as typeof fetch;
    await expect(run(controls({ SEC_UA: ' ' }))).rejects.toThrow('SEC_UA is blank');
    expect(requests).toBe(0);
    expect(await readdir(dir)).toEqual([]);
    globalThis.fetch = mockFetch;
    expect(await run(controls())).toMatchObject({ updated: 2, skipped: 3, failed: 0 });
    const index = await readIndex();
    expect(index.companies.map((c: any) => c.ticker)).toEqual(['AAA', 'BBB']);
    const metrics = index.companies[0].metrics;
    for (const key of ['marketCap', 'pe', 'forwardPe', 'ps', 'forwardPs', 'pFcf', 'evEbitda', 'fcfToEbitda', 'dividendYield', 'roic', 'revenueGrowth', 'tr1y', 'perf1y']) expect(metrics).toHaveProperty(key);
    expect(metrics.forwardPs).toBe(2);
    // swing metrics from the full daily series: closes 50 + 0.05 i (i = 0..399); the price is the last close 69.95, Yahoo's regularMarketPrice 70 has no
    // regularMarketTime of that day (N3); the last 60 closes are 67..69.95
    expect([metrics.athPrice, metrics.athDate, metrics.athBasis, metrics.pctFromAth]).toEqual([69.95, '2023-04-13', 'daily closes since 2020-01-02', 0]);
    expect([metrics.high60d, metrics.low60d, metrics.sigmaFromMean60d]).toEqual([69.95, 67, 1.69]);
    expect(metrics.volatility1y).toBeGreaterThan(0);
    expect(metrics.performanceAsOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([...(await readdir(join(dir, 'companies', 'AAA', 'history')))].sort()).toEqual(['001.json']);
    expect((await readdir(join(dir, 'companies'))).sort()).toEqual(['AAA', 'BBB']); // skipped stocks (EEE no market cap, FFF no SEC facts) leave no history behind
  });

  test('a ticker published from TradingView is left alone on GitHub for 60 minutes', async () => {
    const actions = process.env.GITHUB_ACTIONS;
    const stamp = (minutes: number) => writeFile(join(dir, 'tradingview.json'), JSON.stringify({ version: 1, tickers: { AAA: new Date(Date.now() - minutes * 60_000).toISOString() } }));
    try {
      delete process.env.GITHUB_ACTIONS;
      await run(controls());
      const published = await readText('companies/AAA/meta.json');
      chartLength = 410; // every stock has new closes from here on
      process.env.GITHUB_ACTIONS = 'true';
      await stamp(59);
      expect(await run(controls())).toMatchObject({ updated: 1, rows: 2, health: { processed: 1, line: expect.stringContaining('1 processed and 1 held') } });
      expect(await readText('companies/AAA/meta.json')).toBe(published);
      await stamp(61);
      expect(await run(controls())).toMatchObject({ updated: 1, rows: 2 });
      expect(await readText('companies/AAA/meta.json')).not.toBe(published);
      // on the owner's machine a young stamp holds nothing
      delete process.env.GITHUB_ACTIONS;
      await stamp(1);
      chartLength = 420;
      expect(await run(controls())).toMatchObject({ updated: 2 });
    } finally {
      if (actions === undefined) delete process.env.GITHUB_ACTIONS;
      else process.env.GITHUB_ACTIONS = actions;
    }
  });

  test('a line says updated only when a file of the stock changed, else unchanged; both count as processed', async () => {
    const lines: string[] = [];
    const realLog = console.log;
    const summaryFile = join(dir, 'summary.md');
    const realSummary = process.env.GITHUB_STEP_SUMMARY;
    console.log = (...parts: unknown[]) => { lines.push(parts.join(' ')); };
    process.env.GITHUB_STEP_SUMMARY = summaryFile;
    const statuses = () => lines.filter((l) => /\] (AAA|BBB) /.test(l)).map((l) => l.replace(/^\[.*?\] /, '').slice(0, 21)).sort();
    const again = async (extra: Record<string, string> = {}) => { lines.length = 0; await rm(summaryFile, { force: true }); return run(controls(extra)); };
    try {
      expect(await again()).toMatchObject({ updated: 2, unchanged: 0 });
      expect(statuses()).toEqual(['AAA    updated   cap ', 'BBB    updated   cap ']);
      expect(await again()).toMatchObject({ updated: 0, unchanged: 2, skipped: 3, health: { processed: 2, red: false } });
      expect(statuses()).toEqual(['AAA    unchanged cap ', 'BBB    unchanged cap ']);
      expect(lines.find((l) => l.startsWith('[ done'))).toContain('] 0 updated, 2 unchanged, 3 skipped, 0 failed, ');
      expect(await readFile(summaryFile, 'utf8')).toContain('- updated: 0\n- unchanged: 2\n- skipped: 3\n');
      // a published value differs for one stock only
      const file = join(dir, 'companies', 'AAA', 'meta.json');
      const meta = JSON.parse(await readFile(file, 'utf8'));
      await writeFile(file, JSON.stringify({ ...meta, price: 1 }));
      expect(await again()).toMatchObject({ updated: 1, unchanged: 1 });
      expect(statuses()).toEqual(['AAA    updated   cap ', 'BBB    unchanged cap ']);
      // a stale history page that goes away is a change too
      await writeFile(join(dir, 'companies', 'BBB', 'history', '009.json'), '{}');
      expect(await again()).toMatchObject({ updated: 1, unchanged: 1 });
      expect(statuses()).toEqual(['AAA    unchanged cap ', 'BBB    updated   cap ']);
    } finally {
      console.log = realLog;
      if (realSummary === undefined) delete process.env.GITHUB_STEP_SUMMARY; else process.env.GITHUB_STEP_SUMMARY = realSummary;
    }
  });

  test('a filtered one-ticker run and a market cap filter never shrink the index', async () => {
    await run(controls());
    expect((await run(controls({ TICKERS: 'AAA' }))).rows).toBe(2);
    const history = await readText('companies/AAA/history/001.json');
    chartLength = 401; // a new candle: a filtered-out stock keeps its history with its meta
    const filtered = await run(controls({ MARKET_CAP: '10B:' }));
    expect(filtered.updated).toBe(0);
    expect((await readIndex()).companies).toHaveLength(2);
    expect(await readText('companies/AAA/history/001.json')).toBe(history);
  });

  test('a delisted stock (not in the SEC table, no price for 60 days) leaves the index on a full run only; --prune removes its folder', async () => {
    const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
    await run(controls());
    const index = await readIndex();
    // ZZB: gone from the SEC table yesterday (a transient gap); ZZC: delisted, still in the index; ZZD: delisted, already out of the index
    index.companies.push({ ticker: 'ZZB', asOfDate: day(1) }, { ticker: 'ZZC', asOfDate: day(90) });
    await writeFile(join(dir, 'index.json'), JSON.stringify(index));
    const ranges = JSON.parse(await readText('ranges.json'));
    ranges.ranges.ZZC = { ...ranges.ranges.AAA, asOf: day(90) };
    await writeFile(join(dir, 'ranges.json'), JSON.stringify(ranges));
    const rangeTickers = async () => Object.keys(JSON.parse(await readText('ranges.json')).ranges);
    const candleTickers = async () => Object.keys(JSON.parse(await readText('candles.json')).candles);
    for (const ticker of ['ZZC', 'ZZD']) {
      await mkdir(join(dir, 'companies', ticker), { recursive: true });
      await writeFile(join(dir, 'companies', ticker, 'meta.json'), JSON.stringify({ ticker, asOfDate: day(90) }));
    }
    // ZZB is frozen with quarters that ended long ago: its 12-month values go, the row stays
    const frozen = JSON.parse(await readText('companies/AAA/meta.json'));
    Object.assign(frozen, { ticker: 'ZZB', asOfDate: day(1), ttmAsOf: day(400) });
    Object.assign(frozen.fundamentals.sec, { annualForm: '10-K', ttmIsAnnual: false });
    frozen.fundamentals.sec.ttm.end = day(400);
    Object.assign(frozen.metrics, { revenueTtm: 5, pe: 3, ttmIsAnnual: false });
    await mkdir(join(dir, 'companies', 'ZZB'), { recursive: true });
    await writeFile(join(dir, 'companies', 'ZZB', 'meta.json'), JSON.stringify(frozen));
    const withZzb = await readIndex();
    withZzb.companies = withZzb.companies.map((c: any) => (c.ticker === 'ZZB' ? rowFromMeta(frozen) : c));
    await writeFile(join(dir, 'index.json'), JSON.stringify(withZzb));
    const tickers = async () => (await readIndex()).companies.map((c: any) => c.ticker);
    await run(controls({ TICKERS: 'AAA' })); // a TICKERS run never shrinks the index and never brings ZZD back
    expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZB', 'ZZC']);
    expect(await rangeTickers()).toEqual(['AAA', 'BBB', 'ZZC']);
    expect(await candleTickers()).toEqual(['AAA', 'BBB']);
    expect(await run(controls())).toMatchObject({ rows: 3 });
    expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZB']);
    const zzb = (await readIndex()).companies.find((c: any) => c.ticker === 'ZZB');
    expect([zzb.metrics.revenueTtm, zzb.metrics.pe, zzb.metrics.marketCap]).toEqual([null, null, frozen.metrics.marketCap]);
    expect(JSON.parse(await readText('companies/ZZB/meta.json')).metrics).toMatchObject({ revenueTtm: null, pe: null });
    expect(await rangeTickers()).toEqual(['AAA', 'BBB']); // the delisted stock leaves ranges.json with the index
    expect(await candleTickers()).toEqual(['AAA', 'BBB']); // and candles.json
    expect(await pruneCompanies()).toEqual(['ZZC', 'ZZD']);
    const left = (await readdir(join(dir, 'companies'))).sort();
    expect(left.filter((t) => t.startsWith('ZZ'))).toEqual(['ZZB']); // listed, so kept
    expect(left).toContain('AAA');
    expect(await pruneCompanies()).toEqual([]); // listed stocks and folders without meta.json are never removed
  });

  describe('off the valid exchanges', () => {
    const today = new Date().toISOString().slice(0, 10);
    // published before: DDD (OTC in the SEC table), ZZO (not in the table, OTC at Yahoo), ZZN (not in the table, Yahoo fails)
    const publish = async (tickers: string[]) => {
      await run(controls());
      const index = await readIndex();
      for (const ticker of tickers) {
        index.companies.push({ ticker, asOfDate: today });
        await mkdir(join(dir, 'companies', ticker), { recursive: true });
        await writeFile(join(dir, 'companies', ticker, 'meta.json'), JSON.stringify({ ticker, asOfDate: today }));
      }
      await writeFile(join(dir, 'index.json'), JSON.stringify(index));
      const ranges = JSON.parse(await readText('ranges.json'));
      for (const ticker of tickers) ranges.ranges[ticker] = { ...ranges.ranges.AAA };
      await writeFile(join(dir, 'ranges.json'), JSON.stringify(ranges));
      const signal = (ticker: string) => ({ at: `${today}T00:00:00.000Z`, ticker, type: 'flag-new', id: 'x' });
      await writeFile(join(dir, 'signals.json'), JSON.stringify({ schemaVersion: 1, generatedAt: '', retentionDays: 90, pendingExits: [], signals: ['AAA'].concat(tickers).map(signal) }));
    };
    const tickers = async () => (await readIndex()).companies.map((c: any) => c.ticker);
    const folders = async () => (await readdir(join(dir, 'companies'))).sort();
    const otc = (names: string[]) => {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/chart/ZZN?')) return new Response('boom', { status: 500 });
        if (names.some((t) => url.includes(`/chart/${t}?`))) {
          const body = chartPayload(url);
          (body.chart.result[0].meta as any).fullExchangeName = 'OTC Markets OTCPK';
          return new Response(JSON.stringify(body), { status: 200 });
        }
        return mockFetch(input);
      }) as typeof fetch;
    };

    test('a full run drops the row, its folder, ranges and signals; a TICKERS run and a failed source drop nothing', async () => {
      await publish(['DDD', 'ZZN', 'ZZO']);
      otc(['ZZO']);
      await run(controls({ TICKERS: 'AAA' }));
      expect(await tickers()).toEqual(['AAA', 'BBB', 'DDD', 'ZZN', 'ZZO']);
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZN']);
      expect(await folders()).toEqual(['AAA', 'BBB', 'ZZN']);
      expect(Object.keys(JSON.parse(await readText('ranges.json')).ranges)).toEqual(['AAA', 'BBB', 'ZZN']);
      expect(JSON.parse(await readText('signals.json')).signals.map((s: any) => s.ticker)).toEqual(['AAA', 'ZZN']);
      const before = await readText('index.json');
      await run(controls());
      expect(await readText('index.json')).toBe(before);
    });

    test('a stock the SEC table still has on Nasdaq goes when its Yahoo chart says OTC, and is not published again', async () => {
      await run(controls());
      otc(['AAA']);
      await run(controls({ TICKERS: 'AAA' }));
      expect(await tickers()).toEqual(['AAA', 'BBB']);
      await run(controls());
      await run(controls());
      expect(await tickers()).toEqual(['BBB']);
      expect(await folders()).toEqual(['BBB']);
    });

    test('a stock gone from the SEC table goes when its CIK is there on OTC only; a listed one and a blank exchange keep it', async () => {
      await publish(['ZZK', 'ZZL', 'ZZM']);
      const index = await readIndex();
      for (const row of index.companies) if (row.ticker.startsWith('ZZ')) row.cik = { ZZK: 50, ZZL: 51, ZZM: 52 }[row.ticker as 'ZZK'];
      await writeFile(join(dir, 'index.json'), JSON.stringify(index));
      const data = [[1, 'AAA INC', 'AAA', 'Nasdaq'], [2, 'BBB INC', 'BBB', 'NYSE'], [50, 'K', 'ZZKQ', 'OTC'], [50, 'K', 'ZZKWQ', 'OTC'], [51, 'L', 'ZZLWF', 'OTC'], [51, 'L', 'ZZL-PA', 'Nasdaq'], [52, 'M', 'ZZMWF', 'OTC'], [52, 'M', 'ZZM', null]];
      globalThis.fetch = (async (input: RequestInfo | URL) => (String(input).includes('company_tickers_exchange')
        ? new Response(JSON.stringify({ fields: ['cik', 'name', 'ticker', 'exchange'], data }), { status: 200 }) : mockFetch(input))) as typeof fetch;
      await run(controls({ TICKERS: 'AAA' }));
      expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZK', 'ZZL', 'ZZM']);
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZL', 'ZZM']);
      expect(await folders()).toEqual(['AAA', 'BBB', 'ZZL', 'ZZM']);
    });

    const secTable = (data: unknown[][]) => {
      globalThis.fetch = (async (input: RequestInfo | URL) => (String(input).includes('company_tickers_exchange')
        ? new Response(JSON.stringify({ fields: ['cik', 'name', 'ticker', 'exchange'], data: [[1, 'AAA INC', 'AAA', 'Nasdaq'], [2, 'BBB INC', 'BBB', 'NYSE']].concat(data as never) }), { status: 200 }) : mockFetch(input))) as typeof fetch;
    };
    const setCiks = async (ciks: Record<string, number>) => {
      const index = await readIndex();
      for (const row of index.companies) if (ciks[row.ticker]) row.cik = ciks[row.ticker];
      await writeFile(join(dir, 'index.json'), JSON.stringify(index));
    };

    test('a stock of REMOVED_STOCKS leaves the feed and is not read again, although the SEC table has it on NYSE', async () => {
      await publish(['BIPC', 'CABO']);
      await setCiks({ BIPC: REMOVED_STOCKS.BIPC.cik, CABO: REMOVED_STOCKS.CABO.cik });
      secTable([[REMOVED_STOCKS.CABO.cik, 'CABLE', 'CABO', 'NYSE']]);
      await run(controls({ TICKERS: 'CABO' }));
      expect(await tickers()).toEqual(['AAA', 'BBB', 'BIPC', 'CABO']);
      chartUrls.length = 0;
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB']);
      expect(await folders()).toEqual(['AAA', 'BBB']);
      expect(chartUrls.filter((url) => url.includes('/CABO?'))).toEqual([]);
    });

    test('another company under a removed or an old ticker is read as any other', async () => {
      secTable([[60, 'NEW CABLE', 'CABO', 'NYSE'], [61, 'NEW BOLD', 'BOLD', 'Nasdaq']]);
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB', 'BOLD', 'CABO']);
    });

    test('an old ticker of MOVED_STOCKS is read under the new one and leaves no second row or folder', async () => {
      await publish(['BKH', 'BOLD']);
      await setCiks({ BKH: MOVED_STOCKS.BKH.cik, BOLD: MOVED_STOCKS.BOLD.cik });
      secTable([[MOVED_STOCKS.BOLD.cik, 'SERAPHA', 'BOLD', 'Nasdaq']]);
      await run(controls());
      // BKH stays: its new ticker HZN is not in the feed
      expect(await tickers()).toEqual(['AAA', 'AATD', 'BBB', 'BKH']);
      expect(await folders()).toEqual(['AAA', 'AATD', 'BBB', 'BKH']);
      secTable([[MOVED_STOCKS.BOLD.cik, 'SERAPHA', 'AATD', 'Nasdaq'], [MOVED_STOCKS.BKH.cik, 'BRIGHT HORIZON', 'HZN', 'NYSE']]);
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'AATD', 'BBB', 'HZN']);
      expect(await folders()).toEqual(['AAA', 'AATD', 'BBB', 'HZN']);
    });

    test('closed-end funds and warrants leave the feed and are not read; a TICKERS run drops nothing', async () => {
      await publish(['ADX', 'AAAWW', 'ZZZ']);
      await setCiks({ ADX: CLOSED_END_FUNDS.ADX, AAAWW: 1 });
      secTable([[CLOSED_END_FUNDS.ADX, 'ADAMS FUND', 'ADX', 'NYSE'], [1, 'AAA INC', 'AAAWW', 'Nasdaq']]);
      await run(controls({ TICKERS: 'ADX' }));
      expect(await tickers()).toEqual(['AAA', 'AAAWW', 'ADX', 'BBB', 'ZZZ']);
      chartUrls.length = 0;
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB', 'ZZZ']);
      expect(await folders()).toEqual(['AAA', 'BBB', 'ZZZ']);
      expect(chartUrls.filter((url) => /\/(ADX|AAAWW)\?/.test(url))).toEqual([]);
    });

    test('a proven stock is published without a market cap, a note is not', async () => {
      noCapFor = 'VII';
      secTable([[70, 'VIKING', 'VII', 'NYSE'], [70, 'VIKING', 'VII-UN', 'NYSE'], [71, 'NOTES', 'EEEN', 'NYSE']]);
      await run(controls());
      const row = (await readIndex()).companies.find((c: any) => c.ticker === 'VII');
      expect([row.metrics.marketCap, row.price > 0, row.valuationAsOf]).toEqual([null, true, null]);
      expect(await tickers()).toEqual(['AAA', 'BBB', 'VII']);
    });

    test('no ticker is both removed and moved, and no new ticker is a removed or an old one', () => {
      const old = Object.keys(MOVED_STOCKS);
      const gone = Object.keys(REMOVED_STOCKS);
      expect(old.filter((t) => gone.includes(t))).toEqual([]);
      expect(old.map((t) => MOVED_STOCKS[t].to).filter((t) => gone.includes(t) || old.includes(t))).toEqual([]);
      expect(new Set(old.map((t) => MOVED_STOCKS[t].to)).size).toBe(old.length);
    });

    test('a truncated SEC table or most of the feed off the exchanges at once drops nothing', async () => {
      const many = Array.from({ length: 12 }, (_, i) => `ZZ${String.fromCharCode(65 + i)}`);
      await publish(many);
      otc(many);
      chartUrls.length = 0;
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB'].concat(many));
      const rows = many.map((t, i) => [100 + i, t, t, 'OTC']).concat([[1, 'AAA INC', 'AAA', 'Nasdaq'], [2, 'BBB INC', 'BBB', 'NYSE']]);
      const broken = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL) => (String(input).includes('company_tickers_exchange')
        ? new Response(JSON.stringify({ fields: ['cik', 'name', 'ticker', 'exchange'], data: rows }), { status: 200 }) : broken(input))) as typeof fetch;
      await run(controls());
      expect(await tickers()).toEqual(['AAA', 'BBB'].concat(many));
    });
  });

  test('ranges.json: the price ranges of the daily closes; a one-ticker run refreshes that ticker and keeps every other entry', async () => {
    await run(controls());
    const first = JSON.parse(await readText('ranges.json'));
    expect([first.windows, first.counts, Object.keys(first.ranges)]).toEqual([['1W', '1M', '1Q', '6M', '1Y', '2Y', '3Y', '5Y', '10Y'], { symbols: 2 }, ['AAA', 'BBB']]);
    // closes 50 + 0.05 i every 3 days from 2020-01-02 (i = 0..399): 1W starts at candle 397, 1Y at 278 like the 52 weeks, 3Y at 34 (on its start day), 5Y and 10Y are too long
    const aaa = first.ranges.AAA;
    expect([aaa.asOf, aaa.close, aaa.since, aaa.low[4], aaa.high[4], aaa.low[0]]).toEqual(['2023-04-13', 69.95, '2020-01-02', 63.9, 69.95, 69.85]);
    expect([aaa.low.slice(6), aaa.high.slice(7)]).toEqual([[51.7, null, null], [null, null]]);
    first.ranges.BBB = { ...first.ranges.BBB, asOf: '2000-01-01' }; // a marker: the published entry of a stock this run does not refresh
    await writeFile(join(dir, 'ranges.json'), JSON.stringify(first));
    chartLength = 401;
    await run(controls({ TICKERS: 'AAA' }));
    const next = JSON.parse(await readText('ranges.json'));
    expect([next.ranges.AAA.asOf, next.ranges.BBB, next.counts]).toEqual(['2023-04-16', first.ranges.BBB, { symbols: 2 }]);
  });

  test('candles.json: the candles of the daily closes; a one-ticker run refreshes that ticker and keeps every other entry', async () => {
    await run(controls());
    const first = JSON.parse(await readText('candles.json'));
    expect([first.timeframes, first.counts, Object.keys(first.candles)]).toEqual([['D', 'W', 'M', 'Q', 'Y'], { symbols: 2 }, ['AAA', 'BBB']]);
    const aaa = first.candles.AAA;
    // asOf is the mock's last bar, 2023-04-13 (a Thursday); the three daily candles are the last three bars (every 3 days)
    expect([aaa.asOf, aaa.close, aaa.since]).toEqual(['2023-04-13', 69.95, '2020-01-02']);
    expect(aaa.D.map((c: any) => c[0])).toEqual(['2023-04-07', '2023-04-10', '2023-04-13']);
    expect(aaa.W.map((c: any) => c[0])).toEqual(['2023-03-27', '2023-04-03', '2023-04-10']); // Mondays
    expect(aaa.M.map((c: any) => c[0])).toEqual(['2023-02-01', '2023-03-01', '2023-04-01']);
    expect(aaa.Q[2][0]).toBe('2023-04-01');
    expect(aaa.Y[2][0]).toBe('2023-01-01');
    for (const tf of ['D', 'W', 'M', 'Q', 'Y']) for (const c of aaa[tf]) if (c) expect(c[1] <= c[3] && c[3] <= c[2]).toBe(true);
    expect(aaa.W[2]).toEqual(['2023-04-10', 69.9, 69.95, 69.95]);
    first.candles.BBB = { ...first.candles.BBB, asOf: '2000-01-01' }; // a marker: the published entry of a stock this run does not refresh
    await writeFile(join(dir, 'candles.json'), JSON.stringify(first));
    chartLength = 401;
    await run(controls({ TICKERS: 'AAA' }));
    const next = JSON.parse(await readText('candles.json'));
    expect([next.candles.AAA.asOf, next.candles.BBB, next.counts]).toEqual(['2023-04-16', first.candles.BBB, { symbols: 2 }]);
  });

  test('a second identical run writes nothing (zero diff, stamps move only with content)', async () => {
    await run(controls());
    const stamped = { ...JSON.parse(await readText('index.json')), generatedAt: '2000-01-01T00:00:00Z' };
    await writeFile(join(dir, 'index.json'), `${JSON.stringify(stamped, null, 2)}\n`);
    const meta = await readText('companies/AAA/meta.json');
    const ranges = await readText('ranges.json');
    const candles = await readText('candles.json');
    await run(controls());
    expect((await readIndex()).generatedAt).toBe('2000-01-01T00:00:00Z');
    expect(await readText('companies/AAA/meta.json')).toBe(meta);
    expect(await readText('ranges.json')).toBe(ranges);
    expect(await readText('candles.json')).toBe(candles);
  });

  test('scores.json: every run writes the scoring the page would compute for the stock rows; a rerun writes nothing', async () => {
    await run(controls());
    const index = await readIndex();
    const text = await readText('scores.json');
    const snapshot = parseScoresSnapshot(JSON.parse(text));
    expect(snapshot).not.toBeNull();
    const config = loadScoringConfig();
    const peers = mergePeers(parsePeersText(readFileSync(join(__dirname, '..', 'user-data', 'peers.json'), 'utf8')).groups, {});
    const rows = storeRows(index.companies, feedMineSet(index.companies, index.mineTickers ?? null));
    const key = stocksScoresKey(config, peers, { generatedAt: index.generatedAt, companies: index.companies.length });
    const applied = snapshot ? applyScoresSnapshot(snapshot, rows, config, key) : null;
    expect(applied?.result.rows).toEqual(computeScoring(createUniverse(rows, { peers }), config).rows);
    expect(JSON.parse(text)).not.toHaveProperty('etfs'); // stocks only: the ETFs hub scores its funds itself
    await run(controls());
    expect(await readText('scores.json')).toBe(text);
  });

  test('criteria.json: every run writes the buy criteria of every stock row next to scores.json; a rerun writes nothing', async () => {
    await run(controls());
    const index = await readIndex();
    const text = await readText('criteria.json');
    const snapshot = parseCriteriaSnapshot(JSON.parse(text));
    expect(snapshot).not.toBeNull();
    expect(snapshot?.generatedAt).toBe(index.generatedAt);
    expect(snapshot?.rows.map((r) => r[0])).toEqual(index.companies.map((c: { ticker: string }) => c.ticker));
    expect(snapshot?.presets.map((p) => p.id).sort()).toEqual(['balanced-compounder', 'capital-accelerator', 'cheap-quality-entry', 'compounder-buyable', 'compounder-quality', 'safe-dividend-no-yield-trap']);
    await run(controls());
    expect(await readText('criteria.json')).toBe(text);
  });

  test('--signals: compares with the index before the run, a rerun writes the same file, a stock with a failed source is quiet', async () => {
    const now = new Date(Date.UTC(2026, 10, 12));
    expect(await run(controls())).toMatchObject({ signals: null });
    await expect(readText('signals.json')).rejects.toThrow(); // only with --signals
    // the published AAA had debt to equity 3 (flag high-debt); the fresh SEC facts give 0.5 with the same fiscal year ends
    const index = await readIndex();
    index.companies[0].metrics.debtToEquity = 3;
    await writeFile(join(dir, 'index.json'), compactIndexText(index));
    expect(await run(controls(), { signals: true, now })).toMatchObject({ signals: 1 });
    const doc = JSON.parse(await readText('signals.json'));
    expect(doc.signals).toEqual([{ date: '2026-11-12', ticker: 'AAA', type: 'flag-removed', key: 'high-debt', from: null, to: null, restated: true }]);
    const text = await readText('signals.json');
    expect(await run(controls(), { signals: true, now })).toMatchObject({ signals: 0 });
    expect(await readText('signals.json')).toBe(text);
    // the weekly issue text: the signals of the last 7 days with links to the ticker pages
    expect(await writeSignalsIssue(join(dir, 'issue'), 'https://site.test/Stocks/', now)).toBe(1);
    expect(await readText('issue/title.txt')).toBe('Signals for 2026-11-06 - 2026-11-12\n');
    expect(await readText('issue/body.md')).toContain('- 2026-11-12 [AAA](https://site.test/Stocks/#ticker=AAA) flag removed: Debt to equity above 2 (restated past periods)');
    const again = await readIndex();
    again.companies[0].metrics.debtToEquity = 3;
    await writeFile(join(dir, 'index.json'), compactIndexText(again));
    failSummaryFor = 'AAA';
    expect(await run(controls(), { signals: true, now })).toMatchObject({ updated: 0, unchanged: 2, signals: 0 });
  });

  test('rotation: a bounded run resumes after its cursor, a deadline run saves it, TICKERS runs never move it', async () => {
    const cursor = async () => JSON.parse(await readText('update-state.json')).cursor;
    await run(controls({ MAX_FETCHES: '1' }));
    expect((await readIndex()).companies.map((c: any) => c.ticker)).toEqual(['AAA']);
    expect(await cursor()).toBe('AAA');
    await run(controls({ TICKERS: 'AAA' }));
    expect(await cursor()).toBe('AAA');
    await run(controls({ MAX_FETCHES: '1' }));
    expect((await readIndex()).companies.map((c: any) => c.ticker)).toEqual(['AAA', 'BBB']);
    await run(controls({ MAX_FETCHES: '1' })); // the rest of the universe is skipped stocks, the cursor wraps around
    await rm(join(dir, 'update-state.json'), { force: true });
    await run(controls({ CONCURRENCY: '1' }), { deadlineMs: 1 }); // stops after the first stock, cursor kept for the next run
    expect(await cursor()).not.toBeNull();
    await run(controls());
    expect(await cursor()).toBeNull();
  });

  test('compactIndexText writes one company per line and parses back', () => {
    const doc = indexDocument([{ ticker: 'A', metrics: { pe: 1 } }, { ticker: 'B', metrics: { pe: null } }]);
    const text = compactIndexText(doc);
    expect(JSON.parse(text)).toEqual(doc);
    expect(text.split('\n').filter((line) => line.startsWith('{"ticker"')).length).toBe(2);
  });

  test('the published index is one company per line; meta.json stays pretty-printed', async () => {
    await run(controls());
    const text = await readText('index.json');
    expect(text.split('\n').filter((line) => line.startsWith('{"ticker"')).map((line) => JSON.parse(line.replace(/,$/, '')).ticker)).toEqual(['AAA', 'BBB']);
    expect(text).not.toContain('\n  ');
    expect(await readText('companies/AAA/meta.json')).toContain('\n  "ticker": "AAA"');
    await run(controls());
    expect(await readText('index.json')).toBe(text); // the compact file is still a zero-diff rerun
  });

  test('index.json has no empty value in a row; a run over a file of the old form writes the same bytes', async () => {
    await run(controls());
    const text = await readText('index.json');
    const file = JSON.parse(text);
    const values = file.companies.flatMap((row: any) => Object.values(row).concat(Object.values(row.metrics)));
    expect(values.filter((value: unknown) => value === null)).toEqual([]);
    expect(file.shared.row).toEqual({ currency: 'USD' });
    expect(file.companies.some((row: any) => 'currency' in row)).toBe(false);
    const full = await readIndex();
    expect(Object.keys(full.companies[0].metrics)).toEqual(file.columns.metrics);
    await writeFile(join(dir, 'index.json'), compactIndexText(full)); // as published before
    await run(controls());
    const again = JSON.parse(await readText('index.json'));
    expect({ ...again, generatedAt: file.generatedAt }).toEqual(file);
    expect((await readIndex()).companies).toEqual(full.companies);
  });

  test('watchlist: All.txt only marks isMine and lists mineTickers, it never removes a stock; its stocks go first in a bounded run', async () => {
    await run(controls());
    const tickers = async () => (await readIndex()).companies.map((c: any) => c.ticker);
    expect(await tickers()).toEqual(['AAA', 'BBB']);
    expect((await readIndex()).companies.map((c: any) => c.isMine)).toEqual([false, false]); // no list: nothing is the owner's
    expect((await readIndex()).mineTickers).toBeUndefined();
    await writeFile(join(dir, 'All.txt'), 'NASDAQ:bbb\nVOO\n'); // VOO is an ETF, absent from the SEC table
    expect(await run(controls())).toMatchObject({ updated: 0, unchanged: 2, failed: 0, rows: 2 }); // the whole universe, not only the list (plan 1.1)
    expect(await tickers()).toEqual(['AAA', 'BBB']);
    expect((await readIndex()).companies.map((c: any) => c.isMine)).toEqual([false, true]); // the "Mine" preset reads isMine
    expect((await readIndex()).mineTickers).toEqual(['BBB', 'VOO']); // ETFs of the list come in mineTickers
    expect((await readdir(join(dir, 'companies'))).sort()).toEqual(['AAA', 'BBB']);
    // a bounded run refreshes the owner's stocks first and leaves the rotation cursor where it was
    const cursor = async () => JSON.parse(await readText('update-state.json')).cursor;
    await writeFile(join(dir, 'update-state.json'), JSON.stringify({ cursor: null }));
    expect(await run(controls({ MAX_FETCHES: '1' }))).toMatchObject({ updated: 0, unchanged: 1, rows: 2 });
    expect(await cursor()).toBeNull(); // BBB went first; refreshing AAA would have moved the cursor to AAA
    expect(await run(controls({ MAX_FETCHES: '2' }))).toMatchObject({ updated: 0, unchanged: 2 });
    expect(await cursor()).toBe('AAA'); // the rotation part goes on after AAA next time
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 0, unchanged: 1, rows: 2 }); // TICKERS outside the list run too
    await writeFile(join(dir, 'All.txt'), ' \n\n');
    await writeFile(join(dir, 'All.csv'), 'Symbol\nAAA\n'); // an empty All.txt falls through to All.csv
    await run(controls());
    expect((await readIndex()).companies.map((c: any) => [c.ticker, c.isMine])).toEqual([['AAA', true], ['BBB', false]]);
  });

  test('the SEC layer: arrays by field and schemaVersion in meta.json; only a scale error against Yahoo\'s revenue withholds the new SEC values', async () => {
    await run(controls());
    const index = await readIndex();
    expect([index.schemaVersion, index.companies[0].ttmAsOf, index.companies[0].fundamentalsAsOf]).toEqual([FEED_SCHEMA_VERSION, '2026-12-31', '2026-12-31']);
    const meta = JSON.parse(await readText('companies/AAA/meta.json'));
    expect(meta.schemaVersion).toBe(FEED_SCHEMA_VERSION);
    expect(meta.fundamentals.sec.fy.end).toEqual(['2026-12-31', '2025-12-31', '2024-12-31', '2023-12-31', '2022-12-31', '2021-12-31']);
    expect(meta.fundamentals.sec.fy.revenue[0]).toBe(161); // 100 × 1.1^5, whole dollars
    expect(meta.fundamentals.sec.ttm).toMatchObject({ end: '2026-12-31', period: 'TTM', basis: 'fy', revenue: 161 });
    expect(meta.fundamentals.checks.scale).toBeNull(); // the mock snapshot reports no revenue
    expect(index.companies[0].metrics.operatingMargin).toBe(19.88); // operating income 20 × 1.1^5 over revenue 100 × 1.1^5, whole dollars: 32 / 161
    expect(await readText('companies/AAA/meta.json')).toContain('"end": ["2026-12-31","2025-12-31"');
    // the next filing comes in thousands by mistake: SEC is 1000× Yahoo's revenue, the published SEC values stay
    secScale = 1000;
    yahooRevenue = 161.051; // 100 × 1.1^5
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    const after = JSON.parse(await readText('companies/AAA/meta.json'));
    expect(after.fundamentals.sec).toEqual(meta.fundamentals.sec);
    expect(after.fundamentals.annual).toEqual(meta.fundamentals.annual);
    expect(after.fundamentals.checks.scale).toEqual({ ok: false, diffPct: 99900, scaleError: true });
    // a definition difference (SEC revenue 78% above Yahoo's, as COF in the 2026-11-12 full run) is only reported: the new SEC values are published
    secScale = 1.78;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    const differs = JSON.parse(await readText('companies/AAA/meta.json'));
    expect(differs.fundamentals.checks.scale).toMatchObject({ ok: false, scaleError: false });
    expect(differs.fundamentals.sec.fy.revenue[0]).toBe(Math.round(161.051 * 1.78)); // not the published 161
    secScale = 1;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1 });
    expect(JSON.parse(await readText('companies/AAA/meta.json')).fundamentals.checks.scale).toEqual({ ok: true, diffPct: 0.03, scaleError: false }); // SEC stores whole dollars: 161
    // a partial revenue (a bank's fee income): SEC is 1/20 of Yahoo's revenue while book equity agrees - published, only reported
    secScale = 2;
    yahooRevenue = 161.051 * 40;
    yahooPb = 2e9 / 240; // market cap 2e9 over SEC equity 120 × 2
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    const partial = JSON.parse(await readText('companies/AAA/meta.json'));
    expect(partial.fundamentals.checks.scale).toEqual({ ok: false, diffPct: 95, scaleError: false, bookRatio: 1 });
    expect(partial.fundamentals.sec.fy.revenue[0]).toBe(322);
    // the same company with equity 1000 times too small (book witness off): the published values stay
    yahooPb = 2e9 / 240 * 1000;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    const off = JSON.parse(await readText('companies/AAA/meta.json'));
    expect(off.fundamentals.checks.scale).toMatchObject({ scaleError: true });
    expect(off.fundamentals.sec).toEqual(partial.fundamentals.sec);
  });

  test('a foreign issuer: ifrs-full 20-F in EUR, growth in EUR, P/E over market cap in USD, isAdr and country', async () => {
    foreignBbb = true;
    expect(await run(controls())).toMatchObject({ updated: 2, failed: 0 });
    const row = (await readIndex()).companies.find((c: any) => c.ticker === 'BBB');
    const meta = JSON.parse(await readText('companies/BBB/meta.json'));
    expect([meta.fundamentals.sec.currency, meta.fundamentals.sec.taxonomy, meta.fundamentals.usd.pair, meta.fundamentals.usd.rates.ttm]).toEqual(['EUR', 'ifrs-full', 'EURUSD=X', { flow: 1.1, balance: 1.1 }]);
    expect(row.fundamentalsBasis).toBe(FUNDAMENTALS_BASIS['sec-ifrs']);
    expect([row.metrics.isAdr, row.metrics.country, row.metrics.ttmIsAnnual]).toEqual([true, 'Germany', true]);
    expect(row.metrics.pe).toBe(Math.round((2e9 / (24157650 * 1.1)) * 100) / 100); // market cap / NI in USD (75.26), not Yahoo's 15
    expect(row.metrics.pb).toBe(Math.round((2e9 / (120e6 * 1.1)) * 100) / 100);
    expect([row.metrics.revenueGrowth, row.metrics.niGrowth3y, row.metrics.pePct5y]).toEqual([10, 10, null]); // EUR growth; no own-history P/E for an ADR
    const aaa = (await readIndex()).companies.find((c: any) => c.ticker === 'AAA');
    expect([aaa.metrics.pe, aaa.metrics.isAdr, aaa.metrics.ttmIsAnnual, aaa.fundamentalsBasis]).toEqual([15, null, true, FUNDAMENTALS_BASIS.sec]); // a US filer keeps Yahoo's P/E; the mock has no country
  });

  test('a foreign issuer: forward P/E and PEG from the EUR estimate, the last 12 months from Yahoo survive a failed request', async () => {
    foreignBbb = true;
    await run(controls());
    const meta = async (t: string) => JSON.parse(await readText(`companies/${t}/meta.json`));
    const first = await meta('BBB');
    expect([first.metrics.forwardPe, first.metrics.peg, first.metrics.pegGrowthSource]).toEqual([Math.round((first.price / 5.5) * 100) / 100, Math.round((first.metrics.forwardPe / 10) * 100) / 100, 'next-year']);
    expect(first.fundamentals.yahooTtm).toEqual({ end: '2022-12-31', currency: 'EUR', revenue: 161_100_000, netIncome: 24_000_000, capex: 4_000_000 });
    const us = await meta('AAA');
    expect([us.metrics.forwardPe, us.fundamentals.yahooTtm]).toEqual([12, undefined]); // a US filer keeps Yahoo's own multiple
    failTtm = true;
    await run(controls());
    expect((await meta('BBB')).fundamentals.yahooTtm).toEqual(first.fundamentals.yahooTtm);
  });

  test('a failed source keeps the stock exactly as published', async () => {
    await run(controls());
    const before = { meta: await readText('companies/AAA/meta.json'), row: (await readIndex()).companies[0], ranges: await readText('ranges.json'), candles: await readText('candles.json') };
    failChartFor = 'AAA';
    expect(await run(controls())).toMatchObject({ updated: 0, unchanged: 1, failed: 1 });
    expect(await readText('companies/AAA/meta.json')).toBe(before.meta);
    expect((await readIndex()).companies[0]).toEqual(before.row);
    expect(await readText('ranges.json')).toBe(before.ranges); // AAA keeps its published price ranges
    expect(await readText('candles.json')).toBe(before.candles); // and its candles
    // a truncated `max` answer that cannot join the published history (5 candles, fewer than 20 common days) counts as a
    // failed source too: the history is never shrunk, and the run with every stock failed turns red
    failChartFor = '';
    chartSkip = 395;
    const red = await run(controls());
    expect(red).toMatchObject({ updated: 0, failed: 2, health: { red: true, processed: 2, failed: 2 } });
    expect(await readText('companies/AAA/meta.json')).toBe(before.meta);
    expect((await readIndex()).companies[0]).toEqual(before.row);
  });

  test('closes before a reverse split Yahoo did not restate: rescaled when it lists the split, else left out everywhere', async () => {
    const read = async () => {
      const meta = JSON.parse(await readText('companies/AAA/meta.json'));
      const history = JSON.parse(await readText('companies/AAA/history/001.json')).rows as Array<Record<string, string>>;
      return { meta, history, ranges: JSON.parse(await readText('ranges.json')).ranges.AAA, candles: JSON.parse(await readText('candles.json')).candles.AAA };
    };
    await run(controls());
    const right = await read(); // the same stock with every close in one unit
    oldUnitUntil = 390;
    await run(controls());
    const cut = await read();
    expect([cut.meta.market.week52Low, cut.meta.market.swing.athPrice, cut.meta.market.swing.athBasis]).toEqual([69.5, 69.95, 'daily closes since 2023-03-17']);
    expect([cut.history[0].Date, cut.history[0].Close, cut.ranges.since, cut.ranges.low[4], cut.candles.since, cut.candles.Y[1]]).toEqual(['2023-03-17', '69.5', '2023-03-17', null, '2023-03-17', null]);
    expect([cut.meta.metrics.perf1y, cut.meta.metrics.volatility1y, cut.meta.metrics.dividendYield]).toEqual([null, null, right.meta.metrics.dividendYield]);
    splitListed = true;
    await run(controls());
    const scaled = await read();
    expect([scaled.meta.market, scaled.history, scaled.ranges, scaled.candles]).toEqual([right.meta.market, right.history, right.ranges, right.candles]);
  });

  test('no market cap at Yahoo: the published valuation stays with its date, the price goes on', async () => {
    await run(controls());
    const first = (await readIndex()).companies[0];
    expect([first.ticker, first.valuationAsOf]).toEqual(['AAA', null]); // as new as the price
    for (const source of ['cap', 'summary']) {
      noCapFor = source === 'cap' ? 'AAA' : '';
      failSummaryFor = source === 'summary' ? 'AAA' : '';
      chartLength += 1;
      await run(controls());
      const row = (await readIndex()).companies[0];
      expect([row.valuationAsOf, row.metrics.marketCap, row.metrics.pe]).toEqual([first.asOfDate, 2e9, 15]);
      expect(row.asOfDate > first.asOfDate).toBe(true);
    }
    failSummaryFor = '';
    await run(controls());
    const row = (await readIndex()).companies[0];
    expect(row.valuationAsOf).toBeNull();
    // only the share count depends on a split, and only on one after the published day: the next run changes nothing
    const split = [{ date: '2026-06-01', ratio: 4 }];
    expect(keptValuation({ marketCap: 100, sharesOutstanding: 10 }, split, '2026-05-29')).toEqual({ marketCap: 100, sharesOutstanding: 40 });
    expect(keptValuation({ marketCap: 100, sharesOutstanding: 40 }, split, '2026-06-01')).toEqual({ marketCap: 100, sharesOutstanding: 40 });
  });

  test('a split after Yahoo dropped the oldest closes: the kept rows and dividend years are recomputed once', async () => {
    await run(controls());
    const read = async () => JSON.parse(await readText('companies/AAA/history/001.json')).rows as Array<Record<string, string>>;
    const published = await read();
    chartSkip = 100;
    newSplit = 2; // 2:1 the day after the last published close, Yahoo restates the closes it still sends
    chartLength = 401;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ spliced: ['AAA'], failed: 0 });
    const rows = await read();
    expect(rows.slice(0, 9).map((r) => Number(r.Close))).toEqual(published.slice(0, 9).map((r) => Math.round((Number(r.Close) / 2) * 1e4) / 1e4));
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 0, unchanged: 1, spliced: ['AAA'] });
    expect(await read()).toEqual(rows);
    // the dividends of the years the chart no longer has take the same factor and join the others
    const years = keptAnnualDps([{ year: 2025, dps: 2 }, { year: 2024, dps: 1 }, { year: 2023, dps: 0.8 }], '2024-05-01', 0.5);
    expect(years).toEqual([{ year: 2024, dps: 0.5 }, { year: 2023, dps: 0.4 }]);
    const dps = dividendMetrics([{ date: '2024-10-01', amount: 0.2 }, { date: '2025-10-01', amount: 1 }], 50, '2026-01-10', '2024-05-01', [], years).annual;
    expect(dps).toEqual([{ year: 2025, dps: 1 }, { year: 2024, dps: 0.5 }, { year: 2023, dps: 0.4 }]);
  });

  test('a trimmed Yahoo chart is asked again from the published start, then spliced onto the published rows and updated', async () => {
    await run(controls());
    const history = async () => JSON.parse(await readText('companies/AAA/history/001.json')).rows as Array<Record<string, string>>;
    const published = await history();
    // Yahoo dropped the first 100 candles (300 days) of its max answer for good, also when asked from the published start
    chartSkip = 100;
    chartLength = 401; // and a new candle
    chartUrls.length = 0;
    const spliced = await run(controls({ TICKERS: 'AAA' }));
    expect(spliced).toMatchObject({ updated: 1, failed: 0, spliced: ['AAA'], health: { red: false } });
    expect(chartUrls.filter((u) => u.includes('/AAA?')).map((u) => /period1=(-?\d+)/.exec(u)?.[1])).toEqual([String(MAX_PERIOD1), String(Date.parse(`${published[0].Date}T00:00:00Z`) / 1000 - 7 * 86_400)]);
    expect(published[0].Date).toBe('2020-01-29'); // the last candle of January 2020
    const rows = await history();
    expect(rows[0]).toEqual(published[0]); // the published rows before the fresh start are kept as they were (ratio 1)
    expect(rows.slice(0, 9)).toEqual(published.slice(0, 9)); // 2020-01 .. 2020-09: before the first fresh candle 2020-10-28
    expect(rows[rows.length - 1].Date).toBe('2023-04-16'); // the new candle
    const meta = JSON.parse(await readText('companies/AAA/meta.json'));
    expect([meta.metrics.athBasis, meta.asOfDate]).toEqual(['daily closes since 2020-01-29', '2023-04-16']);
    expect(meta.metrics.volatility1y).toBeGreaterThan(0); // from the fresh daily candles only
    // a rerun on the same answer writes nothing
    const before = await readText('companies/AAA/meta.json');
    await run(controls({ TICKERS: 'AAA' }));
    expect(await readText('companies/AAA/meta.json')).toBe(before);
    // when the request from the published start answers in full, no splice is needed
    retrySkip = 0;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    expect((await history())[0].Date).toBe('2020-01-29');
  });

  test('a first publish from a max chart that starts more than 31 days after its firstTradeDate fails (M10); published stocks splice as before', async () => {
    firstTradeDaysBefore = 40; // ACHV: Yahoo served bars from 2026-11-11 only
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 0, failed: 1 });
    expect(await readdir(dir).then((names) => names.includes('companies'))).toBe(false); // nothing published, no history behind
    firstTradeDaysBefore = 31; // a listing day off by up to a month (the first bar of a weekend or holiday listing) is a full chart
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 1, failed: 0 });
    expect((await readIndex()).companies.map((c: any) => c.ticker)).toEqual(['AAA']);
    // once published, the guard is the published history (joinTruncatedChart), not firstTradeDate
    firstTradeDaysBefore = 400;
    expect(await run(controls({ TICKERS: 'AAA' }))).toMatchObject({ updated: 0, unchanged: 1, failed: 0 });
  });

  test('the 52-week range comes from the closes, with or without a quoteSummary; a failed SEC download keeps the fundamentals basis', async () => {
    await run(controls());
    const meta = JSON.parse(await readText('companies/AAA/meta.json'));
    meta.fundamentalsBasis = 'Yahoo fundamentals-timeseries annual statements (no usable SEC history); valuation multiples from the Yahoo quoteSummary TTM snapshot';
    await writeFile(join(dir, 'companies', 'AAA', 'meta.json'), JSON.stringify(meta));
    failSummaryFor = 'AAA';
    failSecFor = 'CIK0000000001';
    expect(await run(controls())).toMatchObject({ updated: 0, unchanged: 2, failed: 0 });
    const after = JSON.parse(await readText('companies/AAA/meta.json'));
    // closes are 50 + 0.05 i every 3 days: the last 52 weeks start at candle 278 and end at candle 399
    expect([after.metrics.week52Low, after.metrics.week52High]).toEqual([63.9, 69.95]);
    expect(after.fundamentalsBasis).toBe(meta.fundamentalsBasis);
    expect(after.fundamentals.annual).toEqual(meta.fundamentals.annual);
    const bbb = JSON.parse(await readText('companies/BBB/meta.json'));
    expect(bbb.fundamentalsBasis).toMatch(/^SEC EDGAR/); // the stock whose sources answered is not touched
    expect([bbb.metrics.week52Low, bbb.metrics.week52High]).toEqual([63.9, 69.95]); // never Yahoo's intraday fiftyTwoWeekLow 1 and High 99 (ST11)
    expect([bbb.metrics.pctFrom52wHigh, after.metrics.pctFrom52wHigh]).toEqual([0, 0]); // the price is the last close, the top of the closes
    // SKIP_YAHOO: the swing metrics travel with the published market data, nothing is recomputed or lost
    const swingKeys = ['athPrice', 'athDate', 'athBasis', 'pctFromAth', 'volatility1y', 'sigmaFromMean60d', 'high60d', 'low60d', 'pctFrom52wHigh'];
    const pick = (m: any) => swingKeys.map((k) => m[k]);
    expect(await run(controls({ SKIP_YAHOO: 'true' }))).toMatchObject({ updated: 0, unchanged: 2 }); // the unpublished candidates have no market data to keep and fail
    expect(pick(JSON.parse(await readText('companies/AAA/meta.json')).metrics)).toEqual(pick(after.metrics));
  });

  // --- sectors.json (sector P/E plan, step 2): a hand made company, mocked SPDR and Invesco feeds, no network and no published api/
  const SPDR_SITE = 'https://brand.test/SPDR/';
  const INVESCO_SITE = 'https://brand.test/Invesco/';
  const NOW = new Date('2026-12-07T15:00:00Z');
  let brandFeed: Record<string, string> = {};
  const brandFetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    return url in brandFeed ? new Response(brandFeed[url], { status: 200 }) : new Response('not found', { status: 404 });
  }) as typeof fetch;
  const rowsOf = (rows: unknown[]) => JSON.stringify({ rows });
  const useBrandMocks = () => {
    useBrandSources({ sites: { spdr: SPDR_SITE, invesco: INVESCO_SITE }, reposDir: join(dir, 'no-clones') });
    globalThis.fetch = brandFetch;
    brandFeed = {
      [`${SPDR_SITE}api/spdr/funds/SPY/holdings/001.json`]: rowsOf([{ Ticker: 'AAA' }]),
      [`${SPDR_SITE}api/spdr/funds/XLK/holdings/001.json`]: rowsOf([{ Ticker: 'AAA' }]),
      [`${SPDR_SITE}api/spdr/funds/SPY/history/001.json`]: rowsOf([{ Date: '04-Dec-2026', NAV: '90' }, { Date: '03-Dec-2026', NAV: '100' }]),
      [`${INVESCO_SITE}api/invesco/funds/QQQ/holdings/001.json`]: rowsOf([{ Ticker: 'AAA', 'Asset Category': 'Common Stock' }]),
      [`${INVESCO_SITE}api/invesco/funds/QQQ/history/001.json`]: rowsOf([{ Date: 'Dec 03 2026', Close: '200' }, { Date: 'Dec 04 2026', Close: '150' }]),
    };
  };
  /** AAA: calendar quarters from `fromYear`, net income 100 a quarter, 100 shares, closes at 10 on every month-end */
  const writeCompany = async (fromYear: number) => {
    const quarters: any = { end: [], period: [], filed: [], netIncome: [], sharesDiluted: [] };
    for (let year = 2026; year >= fromYear; year--) {
      for (let q = 4; q >= 1; q--) {
        const end = new Date(Date.UTC(year, q * 3, 0)).toISOString().slice(0, 10);
        if (end > '2026-09-30') continue;
        quarters.end.push(end); quarters.period.push(`Q${q}`); quarters.filed.push(new Date(Date.parse(end) + 30 * 86_400_000).toISOString().slice(0, 10));
        quarters.netIncome.push(100); quarters.sharesDiluted.push(100);
      }
    }
    const rows: Array<{ Date: string; Close: string }> = [];
    for (let year = 2018; year <= 2026; year++) for (let m = 1; m <= 12; m++) {
      const d = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
      if (d < '2026-12-01') rows.push({ Date: d, Close: '10' });
    }
    rows.push({ Date: '2026-12-04', Close: '10' });
    await mkdir(join(dir, 'companies', 'AAA', 'history'), { recursive: true });
    await writeFile(join(dir, 'companies', 'AAA', 'history', '001.json'), JSON.stringify({ rows }));
    await writeFile(join(dir, 'companies', 'AAA', 'meta.json'), JSON.stringify({ cik: 1, asOfDate: '2026-12-04', metrics: { marketCap: 1000, pe: 20, forwardPe: 18 }, fundamentals: { annual: [], sec: { quarters } } }));
  };
  const readSectors = async () => JSON.parse(await readText('sectors.json'));

  test('sectors.json: written from the feed, a second run writes nothing, SPY and QQQ give the drawdown', async () => {
    useBrandMocks();
    await writeCompany(2024);
    const done = await writeSectors({ now: NOW });
    expect(done).toMatchObject({ written: true });
    const doc = await readSectors();
    expect(doc.membership.groups.sp500).toEqual(['AAA']);
    expect(doc.sectors['information-technology'].monthly.length).toBeGreaterThan(5);
    expect(doc.indexes.sp500.now.drawdown).toMatchObject({ pct: -10, highDate: '2026-12-03', lastDate: '2026-12-04' }); // SPDR rows newest first
    expect(doc.indexes.nasdaq100.now.drawdown).toMatchObject({ pct: -25, high: 200, last: 150 }); // Invesco rows oldest first
    expect((await writeSectors({ now: NOW }))?.written).toBe(false);
  });

  test('sectors.json: --publish --no-build writes it into the built dist too', async () => {
    useBrandMocks();
    await writeCompany(2024);
    const also = pathToFileURL(join(dir, 'dist-copy') + '/');
    await writeSectors({ now: NOW, also });
    expect(await readText('dist-copy/sectors.json')).toBe(await readText('sectors.json'));
  });

  test('sectors.json: every write adds the months that became computable, a frozen month stays byte-identical', async () => {
    useBrandMocks();
    await writeCompany(2025);
    await writeSectors({ now: NOW });
    const first = await readSectors();
    const monthlyBefore = first.sectors['information-technology'].monthly;
    // the feed gains older quarters (a fixed SEC source): no flag, no manual backfill, the next write fills the gap
    await writeCompany(2022);
    expect((await writeSectors({ now: NOW }))?.written).toBe(true);
    const second = await readSectors();
    const monthlyAfter = second.sectors['information-technology'].monthly;
    expect(monthlyAfter.length).toBeGreaterThan(monthlyBefore.length);
    expect(monthlyAfter[0].date < monthlyBefore[0].date).toBe(true);
    for (const point of monthlyBefore) expect(JSON.stringify(monthlyAfter.find((p: any) => p.date === point.date))).toBe(JSON.stringify(point));
    // gaps in the middle of a stored document are filled too, and the neighbours are not touched
    const gap = monthlyAfter[monthlyAfter.length - 3].date;
    second.sectors['information-technology'].monthly = monthlyAfter.filter((p: any) => p.date !== gap);
    await writeFile(join(dir, 'sectors.json'), JSON.stringify(second));
    await writeSectors({ now: NOW });
    const third = (await readSectors()).sectors['information-technology'].monthly;
    expect(third.map((p: any) => p.date)).toEqual(monthlyAfter.map((p: any) => p.date));
    for (const point of monthlyAfter.filter((p: any) => p.date !== gap)) expect(JSON.stringify(third.find((p: any) => p.date === point.date))).toBe(JSON.stringify(point));
  });

  test('sectors.json: a failed brand feed falls back to the sibling clone, then to the stored membership, each with a warning', async () => {
    useBrandMocks();
    await writeCompany(2024);
    await writeSectors({ now: NOW });
    const stored = (await readSectors()).membership;
    brandFeed = {}; // the published brand feeds are gone
    const fund = (repo: string, funds: string, name: string) => join(dir, 'no-clones', repo, funds, name);
    await mkdir(join(fund('SPDR', 'api/spdr/funds', 'SPY'), 'holdings'), { recursive: true });
    await writeFile(join(fund('SPDR', 'api/spdr/funds', 'SPY'), 'holdings', '001.json'), rowsOf([{ Ticker: 'AAA' }, { Ticker: 'ZZZ' }]));
    const warn = console.warn;
    const lines: string[] = [];
    console.warn = (...args: unknown[]) => { lines.push(args.join(' ')); };
    try {
      const done = await writeSectors({ now: NOW });
      expect((await readSectors()).membership.groups.sp500).toEqual(['AAA', 'ZZZ']); // the sibling clone
      expect((await readSectors()).membership.groups.nasdaq100).toEqual(stored.groups.nasdaq100); // nothing gave it: the stored list
      expect(done?.warnings.join('\n')).toContain('membership of QQQ');
      expect(done?.warnings.join('\n')).toContain('QQQ price history');
      expect(done?.warnings.join('\n')).toContain('not in the stock feed');
      expect(lines.join('\n')).toContain('WARNING membership of QQQ');
    } finally { console.warn = warn; }
  });

  test('sectors.json: no sp500 membership anywhere writes nothing', async () => {
    useBrandMocks();
    brandFeed = {};
    expect(await writeSectors({ now: NOW })).toBeNull();
    await expect(readText('sectors.json')).rejects.toThrow();
  });

  test('sectors.json: a data run writes it by itself and restore brings it back', async () => {
    useBrandMocks();
    const brands = brandFeed;
    globalThis.fetch = (async (input: RequestInfo | URL) => (String(input) in brands ? brandFetch(input) : mockFetch(input))) as typeof fetch;
    await run(controls());
    expect(await readSectors()).toMatchObject({ schemaVersion: 1 });
    const text = await readText('sectors.json');
    const SITE = 'https://feed.test/api/stocks/';
    const files: Record<string, string> = { [`${SITE}index.json`]: await readText('index.json'), [`${SITE}sectors.json`]: text, [`${SITE}companies/AAA/meta.json`]: '{"ticker":"AAA"}', [`${SITE}companies/BBB/meta.json`]: '{"ticker":"BBB"}' };
    globalThis.fetch = (async (input: RequestInfo | URL) => (String(input) in files ? new Response(files[String(input)], { status: 200 }) : new Response('nf', { status: 404 }))) as typeof fetch;
    await rm(join(dir, 'sectors.json'));
    await restoreFeed(SITE, 1, true);
    expect(await readText('sectors.json')).toBe(text);
  });

  test('a data run with --logos never fails on the logos source', async () => {
    await run(controls());
    const tickers = (await readIndex()).companies.map((c: any) => c.ticker);
    let asked = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (new URL(String(input)).host !== 'query.wikidata.org') return mockFetch(input);
      asked += 1;
      return new Response('boom', { status: 500 });
    }) as typeof fetch;
    const exitCode = process.exitCode;
    expect(await run(controls(), { logos: true })).toMatchObject({ updated: 0, unchanged: 2, failed: 0 });
    expect(asked).toBe(1);
    expect((await readIndex()).companies.map((c: any) => c.ticker)).toEqual(tickers);
    expect(process.exitCode).toBe(exitCode);
    expect((await readdir(join(dir, 'logos'))).filter((name) => /\.(png|jpg)$/.test(name))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------

describe('network', () => {
  const realFetch = globalThis.fetch;
  let dir: string;
  let restore: URL;
  let restoreBrands: ReturnType<typeof useBrandSources>;
  let restoreWatchlist: URL;
  let inFlight = 0;
  let peak = 0;
  const seen: Array<{ url: string; signal: unknown }> = [];
  let companyFactsStatus = 200;
  let companyFactsRetryAfter = '';
  let completeSec = false;
  let cookieFailures = 0; // the first N fc.yahoo.com answers carry no cookie (a failed Yahoo session)
  let clockJumpOnChart = ''; // a ticker whose chart request moves the clock 6 minutes ahead

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, signal: init?.signal });
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    inFlight -= 1;
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes('company_tickers_exchange')) return json({ fields: ['cik', 'name', 'ticker', 'exchange'], data: [[1, 'AAA', 'AAA', 'Nasdaq'], [2, 'BBB', 'BBB', 'NYSE'], [3, 'CCC', 'CCC', 'NYSE']] });
    if (url.startsWith('https://fc.yahoo.com')) return cookieFailures-- > 0 ? new Response('', { status: 404 }) : new Response('', { status: 404, headers: { 'set-cookie': 'A3=abc; Path=/' } });
    if (url.includes('getcrumb')) return new Response('crumb123', { status: 200 });
    if (url.includes('quoteSummary')) return json({ quoteSummary: { result: [{ price: { quoteType: 'EQUITY', currency: 'USD', marketCap: { raw: 1e9 } } }] } });
    if (clockJumpOnChart && url.includes(`/v8/finance/chart/${clockJumpOnChart}?`)) setSystemTime(new Date(Date.now() + 6 * 60_000));
    if (url.includes('/v8/finance/chart/')) return json({ chart: { result: [{ meta: {}, timestamp: [1577923200], indicators: { quote: [{ close: [10], volume: [1] }], adjclose: [{ adjclose: [10] }] } }] } });
    if (url.includes('fundamentals-timeseries')) return json({ timeseries: { result: [] } });
    if (url.includes('companyfacts')) return companyFactsStatus === 200 ? json(completeSec ? completeFacts() : syntheticFacts()) : new Response('nope', { status: companyFactsStatus, headers: companyFactsRetryAfter ? { 'retry-after': companyFactsRetryAfter } : {} });
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'stocks-net-'));
    restore = useApiRoot(new URL(`${pathToFileURL(dir).href}/`));
    restoreBrands = useBrandSources({ reposDir: join(dir, 'no-clones') }); // sectors.json never reads the sibling clones of this machine
    restoreWatchlist = useWatchlistDir(new URL(`${pathToFileURL(dir).href}/`));
    globalThis.fetch = mockFetch;
    inFlight = 0;
    peak = 0;
    seen.length = 0;
    companyFactsStatus = 200;
    companyFactsRetryAfter = '';
    completeSec = false;
    cookieFailures = 0;
    clockJumpOnChart = '';
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    setSystemTime();
    useApiRoot(restore);
    useBrandSources(restoreBrands);
    useWatchlistDir(restoreWatchlist);
    await rm(dir, { recursive: true, force: true });
  });

  const controls = (extra: Record<string, string> = {}) => ({ REQUEST_SLEEP: '0', MAX_RETRIES: '1', TICKERS: '', SEC_UA: 'Test Agent test@invalid.test', ...extra });

  test('every request carries an abort signal (timeout covers headers and body)', async () => {
    await run(controls({ TICKERS: 'AAA' }));
    expect(seen.length).toBeGreaterThan(4);
    for (const call of seen) expect(call.signal instanceof AbortSignal).toBe(true);
  });

  test('retries are bounded by MAX_RETRIES and only transient statuses are retried', async () => {
    companyFactsStatus = 503;
    expect(await run(controls({ TICKERS: 'AAA', MAX_RETRIES: '1' }))).toMatchObject({ failed: 1 });
    expect(seen.filter((c) => c.url.includes('companyfacts')).length).toBe(2);
    seen.length = 0;
    companyFactsStatus = 404;
    await run(controls({ TICKERS: 'AAA', MAX_RETRIES: '3' }));
    expect(seen.filter((c) => c.url.includes('companyfacts')).length).toBe(1);
  });

  test('Retry-After: delta-seconds and HTTP-date are parsed and capped, junk and past dates are ignored', () => {
    const now = Date.parse('Wed, 21 Oct 2026 07:28:00 GMT');
    expect(parseRetryAfter('7', now)).toBe(7_000);
    expect(parseRetryAfter(' 600 ', now)).toBe(120_000);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:30 GMT', now)).toBe(30_000);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:27:00 GMT', now)).toBe(0);
    for (const junk of [null, '', '0', 'soon']) expect(parseRetryAfter(junk, now)).toBe(0);
  });

  test('a retry waits for Retry-After when it is longer than the backoff', async () => {
    companyFactsStatus = 503;
    companyFactsRetryAfter = '2'; // the backoff alone would wait 0.8 s
    const started = Date.now();
    expect(await run(controls({ TICKERS: 'AAA', MAX_RETRIES: '1' }))).toMatchObject({ failed: 1 });
    expect(seen.filter((c) => c.url.includes('companyfacts')).length).toBe(2);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1_900);
  });

  test('Yahoo fundamentals-timeseries is requested only when the 4 latest SEC years have a gap it could fill', async () => {
    const timeseries = () => seen.filter((c) => c.url.includes('fundamentals-timeseries')).length;
    await run(controls({ TICKERS: 'AAA' })); // the synthetic SEC facts have no gross profit, receivables or tax rate
    expect(timeseries()).toBe(1);
    seen.length = 0;
    completeSec = true;
    await run(controls({ TICKERS: 'AAA' }));
    expect(timeseries()).toBe(0);
    expect(seen.filter((c) => c.url.includes('companyfacts')).length).toBe(1);
  });

  test('a failed Yahoo session is not cached for the whole run: retried after 5 minutes, not before', async () => {
    const sessionOpens = () => seen.filter((c) => c.url.startsWith('https://fc.yahoo.com')).length;
    cookieFailures = 1; // inside the retry window nobody reopens the session: no snapshot, no market cap, every stock skipped
    expect(await run(controls({ CONCURRENCY: '1' }))).toMatchObject({ updated: 0, skipped: 3 });
    expect(sessionOpens()).toBe(1);
    seen.length = 0;
    await rm(dir, { recursive: true, force: true });
    cookieFailures = 1;
    clockJumpOnChart = 'AAA'; // the clock passes the retry window while AAA is processed: BBB reopens the session
    expect(await run(controls({ CONCURRENCY: '1' }))).toMatchObject({ updated: 2, skipped: 1 });
    expect(sessionOpens()).toBe(2);
  });

  test('concurrency is real: peak 1 at CONCURRENCY=1, more at 3', async () => {
    await run(controls({ CONCURRENCY: '1' }));
    expect(peak).toBe(1);
    await rm(dir, { recursive: true, force: true });
    peak = 0;
    await run(controls({ CONCURRENCY: '3' }));
    expect(peak).toBeGreaterThan(1);
  });

  test('SEC and Yahoo have their own lanes and SEC never exceeds SEC_MAX_PER_SECOND (fake clock)', () => {
    const pacing = newPacing(24);
    const sec = Array.from({ length: 10 }, () => reserveRequest(pacing, 0, true, 1000));
    expect(sec).toEqual(sec.map((_, i) => i * (1000 / SEC_MAX_PER_SECOND))); // 24 free lanes, still 8 per second
    expect(Array.from({ length: 24 }, () => reserveRequest(pacing, 0, false, 1000))).toEqual(new Array(24).fill(0)); // Yahoo is not held up by SEC
    expect(reserveRequest(pacing, 0, false, 1000)).toBe(1000); // a lane waits REQUEST_SLEEP
    const one = newPacing(1);
    expect([reserveRequest(one, 0, true, 1000), reserveRequest(one, 0, true, 1000)]).toEqual([0, 1000]); // CONCURRENCY=1: REQUEST_SLEEP wins over the SEC gate
    const off = newPacing(1);
    expect([reserveRequest(off, 5, true, 0), reserveRequest(off, 5, true, 0)]).toEqual([5, 5]); // REQUEST_SLEEP=0: no pacing
    expect([isSecUrl('https://data.sec.gov/api/xbrl/companyfacts/CIK1.json'), isSecUrl('https://www.sec.gov/files/x.json'), isSecUrl('https://query1.finance.yahoo.com/v8/finance/chart/SEC'), isSecUrl('https://notsec.gov/x')]).toEqual([true, true, false, false]);
  });

  test('HISTORY_RANGE shrinks the Yahoo request with explicit period1 and period2', async () => {
    const periods = async (range: string) => {
      seen.length = 0;
      await run(controls({ TICKERS: 'AAA', HISTORY_RANGE: range }));
      const url = new URL(seen.find((c) => c.url.includes('/v8/finance/chart/'))?.url as string);
      return { p1: Number(url.searchParams.get('period1')), p2: Number(url.searchParams.get('period2')) };
    };
    const max = await periods('max');
    expect(max.p1).toBe(MAX_PERIOD1); // KO and IBM have closes since 1962, 0 is 1970-01-01
    const five = await periods('5y');
    expect(five.p1).toBeGreaterThan(0);
    expect(five.p2 - five.p1).toBeGreaterThan(4.9 * 365 * 86400);
    expect(five.p2 - five.p1).toBeLessThan(5.1 * 365 * 86400);
  });

  test('TLS: only untrusted-certificate errors restart with the system CA, once, in auto mode', async () => {
    expect(isCertError({ code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' })).toBe(true);
    expect(isCertError(Object.assign(new Error('fetch failed'), { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } }))).toBe(true);
    expect(isCertError({ code: 'ECONNRESET', message: 'socket hang up' })).toBe(false);
    expect(isCertError(null)).toBe(false);
    let calls = 0;
    const reexec = () => { calls += 1; return undefined as never; };
    installSystemCa('false', reexec, false);
    expect(globalThis.fetch).toBe(mockFetch);
    installSystemCa('auto', reexec, true);
    expect(globalThis.fetch).toBe(mockFetch);
    globalThis.fetch = (async () => { throw Object.assign(new Error('fetch failed'), { code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' }); }) as unknown as typeof fetch;
    const failing = globalThis.fetch;
    installSystemCa('auto', reexec, false);
    expect(globalThis.fetch).not.toBe(failing);
    await globalThis.fetch('https://example.invalid/');
    expect(calls).toBe(1);
  });
});

describe('network 2', () => {
  const realFetch = globalThis.fetch;
  const SITE = 'https://feed.test/api/stocks/';
  let dir = '';
  let restore: URL;
  let site: Record<string, string> = {};
  const serve = (async (input: URL | RequestInfo) => {
    const url = String(input instanceof Request ? input.url : input);
    return url in site ? new Response(site[url], { status: 200 }) : new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'stocks-restore-'));
    restore = useApiRoot(new URL(`${pathToFileURL(dir).href}/`));
    globalThis.fetch = serve;
    const meta = (ticker: string, pages: string[]) => `{\n  "ticker": "${ticker}",\n  "history": {"pages": ${JSON.stringify(pages)}}\n}\n`;
    site = {
      [`${SITE}index.json`]: '{\n"companies": [\n{"ticker":"AAA"},\n{"ticker":"BRK-B"}\n]\n}\n',
      [`${SITE}update-state.json`]: '{"cursor": "AAA"}\n',
      [`${SITE}signals.json`]: '{"schemaVersion": 1, "signals": []}\n',
      [`${SITE}companies/AAA/meta.json`]: meta('AAA', ['history/001.json', 'history/002.json']),
      [`${SITE}companies/AAA/history/001.json`]: '{"page": 1}\n',
      [`${SITE}companies/AAA/history/002.json`]: '{"page": 2}\n',
      [`${SITE}companies/BRK-B/meta.json`]: meta('BRK-B', ['history/001.json']),
      [`${SITE}companies/BRK-B/history/001.json`]: '{"page": 1}\n',
    };
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    useApiRoot(restore);
    await rm(dir, { recursive: true, force: true });
  });

  test('--restore-from copies the published feed byte for byte and never overwrites a local index', async () => {
    expect(await restoreFeed(SITE, 2)).toEqual({ companies: 2, files: 8 });
    for (const [url, text] of Object.entries(site)) expect(await readFile(join(dir, url.slice(SITE.length)), 'utf8')).toBe(text);
    await expect(restoreFeed(SITE)).rejects.toThrow('exists');
  });

  test('--restore-from -y replaces a local feed, but only after the published index was fetched and checked', async () => {
    await writeFile(join(dir, 'index.json'), '{"companies": [{"ticker": "OLD"}]}');
    await mkdir(join(dir, 'companies', 'OLD'), { recursive: true });
    const full = site;
    site = {};
    expect(await restoreFeed(SITE, 2, true)).toBeNull();
    expect(await readFile(join(dir, 'index.json'), 'utf8')).toContain('OLD');
    site = { ...full, [`${SITE}index.json`]: '{"companies": []}' };
    await expect(restoreFeed(SITE, 2, true)).rejects.toThrow('lists no companies');
    expect(await readFile(join(dir, 'index.json'), 'utf8')).toContain('OLD');
    site = full;
    expect(await restoreFeed(SITE, 2, true)).toEqual({ companies: 2, files: 8 });
    for (const [url, text] of Object.entries(site)) expect(await readFile(join(dir, url.slice(SITE.length)), 'utf8')).toBe(text);
    expect(await readdir(join(dir, 'companies'))).not.toContain('OLD');
  });

  test('--restore-from: no published feed is an empty start, a broken feed fails before index.json is written', async () => {
    const full = site;
    site = {};
    expect(await restoreFeed(SITE)).toBeNull();
    site = { ...full };
    delete site[`${SITE}companies/AAA/history/002.json`];
    await expect(restoreFeed(SITE)).rejects.toThrow('history/002.json');
    expect((await readdir(dir)).sort()).not.toContain('index.json');
    site = { ...full, [`${SITE}companies/AAA/meta.json`]: '{"ticker": "AAA", "history": {"pages": ["../../x.json"]}}' };
    await rm(join(dir, 'companies'), { recursive: true, force: true });
    await expect(restoreFeed(SITE)).rejects.toThrow('unexpected history pages');
    // the other worker finished its company before the restore failed: no write lands later (it went to the real api/stocks
    // once the test had restored API_ROOT)
    expect(await readFile(join(dir, 'companies', 'BRK-B', 'meta.json'), 'utf8')).toBe(site[`${SITE}companies/BRK-B/meta.json`]);
  });

  test('--publish refuses a missing, broken or empty index.json and counts the companies of a good one', () => {
    expect(() => publishableCompanies('index.json', null)).toThrow('is missing');
    expect(() => publishableCompanies('index.json', '{')).toThrow('not valid JSON');
    expect(() => publishableCompanies('index.json', '{"companies": []}')).toThrow('lists no companies');
    expect(publishableCompanies('index.json', '{"companies": [{"ticker": "AAA"}, {"ticker": "BBB"}]}')).toBe(2);
  });

  test('--publish refuses older code, an older feed and a feed that lost many companies', () => {
    const published = { tip: 'a'.repeat(40), code: 'abc1234', companies: 6000, generatedAt: '2026-12-24T11:00:00Z' };
    const next = { olderCode: false, companies: 6000, generatedAt: '2026-12-24T11:00:00Z' };
    expect(publishRefusal(next, published)).toBeNull();
    expect(publishRefusal({ ...next, generatedAt: '2026-12-24T12:00:00Z', companies: 5400 }, published)).toBeNull();
    expect(publishRefusal({ ...next, companies: 1 }, null)).toBeNull();
    expect(publishRefusal({ ...next, olderCode: true }, published)).toContain('newer code (abc1234)');
    expect(publishRefusal({ ...next, generatedAt: '2026-12-24T10:00:00Z' }, published)).toContain('published feed is newer');
    expect(publishRefusal({ ...next, companies: 5399 }, published)).toContain('5399 companies, the published one 6000');
  });

  test('--publish reads the published site from git, sees older code and never overwrites a publish that landed in between', async () => {
    const base = await mkdtemp(join(tmpdir(), 'publish-order-'));
    try {
      const work = join(base, 'work');
      const git = (...args: string[]) => {
        const out = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: work, encoding: 'utf8' });
        return { ok: out.status === 0, out: out.stdout.trim() };
      };
      await mkdir(join(work, 'api', 'stocks'), { recursive: true });
      spawnSync('git', ['init', '-q', '--bare', join(base, 'origin.git')]);
      git('init', '-q', '-b', 'main');
      git('remote', 'add', 'origin', join(base, 'origin.git'));
      git('commit', '-q', '--allow-empty', '-m', 'old code');
      const old = git('rev-parse', 'HEAD').out;
      git('commit', '-q', '--allow-empty', '-m', 'new code');
      const fresh = git('rev-parse', 'HEAD').out;
      git('push', '-q', 'origin', 'main');
      await writeFile(join(work, 'api', 'stocks', 'index.json'), '{"generatedAt": "2026-12-24T11:00:00Z", "companies": [{"ticker": "AAA"}, {"ticker": "BBB"}]}');
      git('add', '.');
      const tree = git('write-tree').out;
      const deploy = (code: string) => git('commit-tree', tree, '-m', `deploy: site from ${code.slice(0, 7)} with 2 companies`).out;

      expect(publishedSite(work)).toBeNull();
      const first = deploy(old);
      expect(git(...publishPushArgs(first, null)).ok).toBe(true);
      const seen = publishedSite(work);
      expect(seen).toEqual({ tip: first, code: old.slice(0, 7), companies: 2, generatedAt: '2026-12-24T11:00:00Z' });
      expect(codeIsOlder(work, seen!.code)).toBe(false);

      // a code deploy lands while the data run still holds the first tip
      const second = deploy(fresh);
      expect(git(...publishPushArgs(second, seen)).ok).toBe(true);
      const late = git('commit-tree', tree, '-m', 'late').out;
      expect(git(...publishPushArgs(late, seen)).ok).toBe(false);
      expect(git(...publishPushArgs(late, null)).ok).toBe(false);
      expect(publishedSite(work)!.tip).toBe(second);

      expect(codeIsOlder(work, fresh.slice(0, 7))).toBe(false);
      git('reset', '-q', '--hard', old);
      expect(codeIsOlder(work, fresh.slice(0, 7))).toBe(true);
      expect(codeIsOlder(work, 'fffffff')).toBe(false);
      git('remote', 'set-url', 'origin', join(base, 'missing.git'));
      expect(() => publishedSite(work)).toThrow('cannot read gh-pages');
    } finally { await rm(base, { recursive: true, force: true }); }
  });

  test('--restore-from --if-newer keeps a local feed as new as the site and replaces an older one', async () => {
    const newer = (stamp: string) => site[`${SITE}index.json`].replace('{\n', `{\n"generatedAt": "${stamp}",\n`);
    site = { ...site, [`${SITE}index.json`]: newer('2026-11-13T00:00:00Z') };
    await writeFile(join(dir, 'index.json'), '{"generatedAt": "2026-11-13T00:00:00Z", "companies": [{"ticker": "OLD"}]}');
    expect(await restoreFeed(SITE, 2, false, true)).toEqual({ companies: 1, files: 0 });
    expect(await readFile(join(dir, 'index.json'), 'utf8')).toContain('OLD');
    await writeFile(join(dir, 'index.json'), '{"generatedAt": "2026-11-12T00:00:00Z", "companies": [{"ticker": "OLD"}]}');
    expect(await restoreFeed(SITE, 2, false, true)).toEqual({ companies: 2, files: 8 });
    expect(await readFile(join(dir, 'index.json'), 'utf8')).toContain('BRK-B');
  });

  test('--restore-from keeps the local logos when the restored feed has none', async () => {
    await mkdir(join(dir, 'logos'), { recursive: true });
    await writeFile(join(dir, 'index.json'), '{"companies": [{"ticker": "OLD"}]}');
    await writeFile(join(dir, 'logos', 'index.json'), '{"schemaVersion":1,"generatedAt":"2026-12-20T00:00:00Z","rows":[["AAA","AAA.png",120,40]]}');
    await writeFile(join(dir, 'logos', 'AAA.png'), 'png-bytes');
    expect(await restoreFeed(SITE, 2, true)).toEqual({ companies: 2, files: 8 });
    expect(await readFile(join(dir, 'logos', 'AAA.png'), 'utf8')).toBe('png-bytes');
    expect(await readFile(join(dir, 'index.json'), 'utf8')).toBe(site[`${SITE}index.json`]);
    expect(existsSync(`${dir}.logos-keep`)).toBe(false);
  });
});

describe('pipeline 2', () => {
  test('the feed digest ignores our clock fields and key order, and sees every value and file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'stocks-digest-'));
    try {
      const feed = async (name: string, index: string, meta: string, extra: Record<string, string> = {}) => {
        const root = join(dir, name);
        await mkdir(join(root, 'companies', 'AAA'), { recursive: true });
        await writeFile(join(root, 'index.json'), index);
        await writeFile(join(root, 'companies', 'AAA', 'meta.json'), meta);
        for (const [file, text] of Object.entries(extra)) await writeFile(join(root, file), text);
        return feedDigest(root);
      };
      const base = await feed('a', '{"generatedAt": "2026-12-01T00:00:00Z", "companies": [{"ticker": "AAA", "price": 1}]}', '{"ticker": "AAA", "x": {"savedAt": "1", "v": 2}}');
      expect(base.files).toBe(2);
      expect(await feed('b', '{\n"companies": [{"price": 1, "ticker": "AAA"}],\n"generatedAt": "2026-12-07T00:00:00Z"\n}\n', '{"x": {"v": 2, "savedAt": "2"}, "ticker": "AAA"}')).toEqual(base);
      expect((await feed('c', '{"generatedAt": "2026-12-01T00:00:00Z", "companies": [{"ticker": "AAA", "price": 2}]}', '{"ticker": "AAA", "x": {"savedAt": "1", "v": 2}}')).digest).not.toBe(base.digest);
      expect((await feed('d', '{"generatedAt": "2026-12-01T00:00:00Z", "companies": [{"ticker": "AAA", "price": 1}]}', '{"ticker": "AAA", "x": {"savedAt": "1", "v": 2}}', { 'signals.json': '{"signals": []}' })).files).toBe(3);
      expect(feedDigest(join(dir, 'missing')).files).toBe(0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('run health: red above 20% failed or degraded stocks; stale stocks lag the newest bar by more than 5 weekdays', () => {
    expect(runHealth({ refreshed: 80, failed: 10, degraded: 8 })).toMatchObject({ red: false, processed: 90, share: 0.2 });
    expect(runHealth({ refreshed: 80, failed: 10, degraded: 9 })).toMatchObject({ red: true, line: 'RED: 10 failed and 9 degraded of 90 processed stocks = 21.1% (red above 20%)' });
    expect(runHealth({ refreshed: 0, failed: 0, degraded: 0 })).toMatchObject({ red: false, share: 0 });
    // held after a TradingView publish: not missing (run 51747840262 was 28.4% red with 782 processed)
    expect(runHealth({ refreshed: 560, failed: 222, degraded: 0, held: 5217 })).toMatchObject({ red: false, processed: 782, line: 'ok: 222 failed and 0 degraded of 782 processed and 5217 held stocks = 3.7% (red above 20%)' });
    // real failures stay red: above 20% of all, or most of a large fetched rest
    expect(runHealth({ refreshed: 0, failed: 1300, degraded: 0, held: 4700 }).red).toBe(true);
    expect(runHealth({ refreshed: 0, failed: 782, degraded: 0, held: 5217 }).red).toBe(true);
    expect([weekdaysBetween('2026-12-04', '2026-12-07'), weekdaysBetween('2026-12-01', '2026-12-08'), weekdaysBetween('2026-12-08', '2026-12-08')]).toEqual([1, 5, 0]);
    const rows = [{ ticker: 'NEW', asOfDate: '2026-12-08' }, { ticker: 'OK', asOfDate: '2026-12-01' }, { ticker: 'OLD', asOfDate: '2026-11-30' }, { ticker: 'OLDER', asOfDate: '2026-10-01' }, { ticker: 'NONE', asOfDate: null }];
    expect(staleTickers(rows)).toEqual({ asOf: '2026-12-08', tickers: ['OLDER', 'OLD'] });
    expect(staleTickers([])).toEqual({ asOf: null, tickers: [] });
  });

  test('a round builds and publishes only when its feed differs from the published one', () => {
    const local = { digest: 'a'.repeat(64), files: 3 };
    expect(publishDecision(local, 'a'.repeat(64))).toEqual({ publish: false, line: 'feed digest aaaaaaaaaaaa (3 files) equals the published one: no build, no publish' });
    expect(publishDecision(local, 'b'.repeat(64)).publish).toBe(true);
    expect(publishDecision(local, null, 'HTTP 404')).toEqual({ publish: true, line: 'feed digest aaaaaaaaaaaa (3 files), the published digest is unreadable (HTTP 404): build and publish' });
  });
});

// ---------------------------------------------------------------------------

// Feed stability (sectors plan step 5): the SEC history of a successor registrant and a report companyfacts does not carry
describe('pipeline: sec sources', () => {
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  let dir: string;
  let restore: URL;
  let restoreWatchlist: URL;
  let restoreBackoff: number;
  let requests: Record<string, number> = {};
  let warnings: string[] = [];
  let factsHaveTheReport = false;
  let lastDay = '2026-12-01'; // the last close: the run's today
  let yahooRevenue: number | null = null;
  let emptyInstance = false;
  let noteListed = false; // ANOTE: a note of the same registrant, before NEW in the queue, with no market cap at Yahoo
  // a source that answers 404, 429 or times out, by request kind (submissions, index, instance, old)
  let failing: Record<string, '404' | '429' | 'timeout' | undefined> = {};

  const row = (start: string | null, end: string, val: number, form: string, filed: string, accn: string) => ({ ...(start ? { start } : {}), end, val, form, filed, accn });
  const OLD = '0000000034', OWN = '0000002115';
  const MISSING = `${OWN}-26-000020`; // the 10-Q of September 2026: on EDGAR, not in companyfacts
  const ANNUAL = `${OWN}-27-000005`; // the 10-K of 2026, filed 2027-02-20: on EDGAR, not in companyfacts
  // the old registrant: fiscal years 2024 and 2025 with their quarters, the first quarter of 2026
  const yearRows = (y: number, value: number, accn: string) => [
    row(`${y}-01-01`, `${y}-12-31`, value * 4, '10-K', `${y + 1}-02-15`, `${accn}1`), row(`${y}-01-01`, `${y}-03-31`, value, '10-Q', `${y}-05-01`, `${accn}2`),
    row(`${y}-01-01`, `${y}-06-30`, value * 2, '10-Q', `${y}-08-01`, `${accn}3`), row(`${y}-04-01`, `${y}-06-30`, value, '10-Q', `${y}-08-01`, `${accn}3`),
    row(`${y}-01-01`, `${y}-09-30`, value * 3, '10-Q', `${y}-11-01`, `${accn}4`), row(`${y}-07-01`, `${y}-09-30`, value, '10-Q', `${y}-11-01`, `${accn}4`),
  ];
  const oldLine = (value: number) => [...yearRows(2024, value, `${OLD}-24-00000`), ...yearRows(2025, value, `${OLD}-25-00000`), row('2026-01-01', '2026-03-31', value, '10-Q', '2026-05-01', `${OLD}-26-000005`)];
  // the successor: its first report (June 2026) still submitted under the old number, with last year's comparatives
  const ownLine = (value: number) => [
    row('2026-04-01', '2026-06-30', value, '10-Q', '2026-08-03', `${OLD}-26-000093`), row('2026-01-01', '2026-06-30', value * 2, '10-Q', '2026-08-03', `${OLD}-26-000093`),
    row('2025-04-01', '2025-06-30', value, '10-Q', '2026-08-03', `${OLD}-26-000093`), row('2025-01-01', '2025-06-30', value * 2, '10-Q', '2026-08-03', `${OLD}-26-000093`),
    ...(factsHaveTheReport ? [row('2026-07-01', '2026-09-30', value, '10-Q', '2026-11-02', MISSING), row('2026-01-01', '2026-09-30', value * 3, '10-Q', '2026-11-02', MISSING)] : []),
  ];
  const balance = (list: Array<[string, string, string, string]>) => units(list.map(([end, form, filed, accn]) => row(null, end, 5e9, form, filed, accn)));
  // a balance sheet at every quarter end: a layer with the kept reports merged in has no hole
  const oldBalance = (y: number): Array<[string, string, string, string]> => [[`${y}-03-31`, '10-Q', `${y}-05-01`, `${OLD}-${y % 100}-000002`], [`${y}-06-30`, '10-Q', `${y}-08-01`, `${OLD}-${y % 100}-000003`], [`${y}-09-30`, '10-Q', `${y}-11-01`, `${OLD}-${y % 100}-000004`], [`${y}-12-31`, '10-K', `${y + 1}-02-15`, `${OLD}-${y % 100}-000001`]];
  const oldFacts = () => ({ facts: { 'us-gaap': { Revenues: units(oldLine(1e9)), NetIncomeLoss: units(oldLine(1e8)), Assets: balance([...oldBalance(2024), ...oldBalance(2025), ['2026-03-31', '10-Q', '2026-05-01', `${OLD}-26-000005`]]) } } });
  const ownFacts = () => ({ facts: { 'us-gaap': { Revenues: units(ownLine(1e9)), NetIncomeLoss: units(ownLine(1e8)), Assets: balance([['2025-12-31', '10-Q', '2026-08-03', `${OLD}-26-000093`], ['2026-06-30', '10-Q', '2026-08-03', `${OLD}-26-000093`], ...(factsHaveTheReport ? [['2026-09-30', '10-Q', '2026-11-02', MISSING] as [string, string, string, string]] : [])]),
    // the diluted share count of the latest quarter (without it the updater asks the instance for the share classes, N36)
    ...(factsHaveTheReport ? { WeightedAverageNumberOfDilutedSharesOutstanding: units([row('2026-07-01', '2026-09-30', 1e8, '10-Q', '2026-11-02', MISSING)], 'shares') } : {}) } } });
  const context = (id: string, period: string) => `<context id="${id}"><entity><identifier scheme="http://www.sec.gov/CIK">${OWN}</identifier></entity><period>${period}</period></context>`;
  const instance = (from: string, to: string, months: number) => `<xbrl>${context('q', `<startDate>${addMonths(to, -2)}</startDate><endDate>${to}</endDate>`)}${context('ytd', `<startDate>${from}</startDate><endDate>${to}</endDate>`)}${context('now', `<instant>${to}</instant>`)}
<unit id="usd"><measure>iso4217:USD</measure></unit><unit id="shares"><measure>xbrli:shares</measure></unit>
<us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding contextRef="q" unitRef="shares">100000000</us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding><us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding contextRef="ytd" unitRef="shares">100000000</us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding>
<us-gaap:Revenues contextRef="q" unitRef="usd">1000000000</us-gaap:Revenues><us-gaap:Revenues contextRef="ytd" unitRef="usd">${months / 3}000000000</us-gaap:Revenues>
<us-gaap:NetIncomeLoss contextRef="q" unitRef="usd">100000000</us-gaap:NetIncomeLoss><us-gaap:NetIncomeLoss contextRef="ytd" unitRef="usd">${months / 3}00000000</us-gaap:NetIncomeLoss>
<us-gaap:Assets contextRef="now" unitRef="usd">5000000000</us-gaap:Assets></xbrl>`;
  const addMonths = (end: string, delta: number) => { const d = new Date(`${end}T00:00:00Z`); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + delta); return d.toISOString().slice(0, 10).replace(/-\d\d$/, '-01'); };
  const listed = () => [
    ...(lastDay >= '2027-02-20' ? [{ accn: ANNUAL, form: '10-K', filed: '2027-02-20', report: '2026-12-31' }] : []),
    { accn: MISSING, form: '10-Q', filed: '2026-11-02', report: '2026-09-30' }, { accn: `${OLD}-26-000093`, form: '10-Q', filed: '2026-08-03', report: '2026-06-30' },
  ];

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    const count = (kind: string) => { requests[kind] = (requests[kind] ?? 0) + 1; };
    const answer = (kind: string, ok: () => Response): Response => {
      count(kind);
      const failure = failing[kind];
      if (failure === 'timeout') throw new DOMException('The operation timed out.', 'TimeoutError');
      if (failure) return new Response('', { status: Number(failure) });
      return ok();
    };
    if (url.includes('company_tickers_exchange')) return json({ fields: ['cik', 'name', 'ticker', 'exchange'], data: [...(noteListed ? [[2115, 'NEW HOLDINGS', 'ANOTE', 'NYSE']] : []), [2115, 'NEW HOLDINGS', 'NEW', 'NYSE']] });
    if (url.startsWith('https://fc.yahoo.com')) return new Response('', { status: 404, headers: { 'set-cookie': 'A3=abc; Path=/' } });
    if (url.includes('getcrumb')) return new Response('crumb123', { status: 200 });
    if (url.includes('quoteSummary')) return json({ quoteSummary: { result: [{ price: { quoteType: 'EQUITY', longName: 'New Holdings', currency: 'USD', ...(url.includes('ANOTE') ? {} : { marketCap: { raw: 2e9 } }) }, summaryDetail: { trailingPE: { raw: 15 } }, defaultKeyStatistics: {}, financialData: { financialCurrency: 'USD', ...(yahooRevenue ? { totalRevenue: { raw: yahooRevenue } } : {}) }, assetProfile: { sector: 'Energy', industry: 'Oil & Gas Integrated' } }] } });
    if (url.includes('/v8/finance/chart/')) { // a candle every third day from 2023-08-25 to lastDay
      const start = Date.parse('2023-08-25T00:00:00Z') / 1000;
      const end = Date.parse(`${lastDay}T00:00:00Z`) / 1000;
      const timestamp = Array.from({ length: Math.floor((end - start) / (86_400 * 3)) + 1 }, (_, i) => end - Math.floor((end - start) / (86_400 * 3)) * 86_400 * 3 + i * 86_400 * 3);
      const close = timestamp.map((_, i) => 50 + i * 0.05);
      return json({ chart: { result: [{ meta: { regularMarketPrice: 70, currency: 'USD', fullExchangeName: 'NYSE' }, timestamp, indicators: { quote: [{ close, volume: close.map(() => 10) }], adjclose: [{ adjclose: close }] } }] } });
    }
    if (url.includes('fundamentals-timeseries')) return json({ timeseries: { result: [] } });
    if (url.includes(`companyfacts/CIK${OWN}`)) { count('own'); return json(ownFacts()); }
    if (url.includes(`companyfacts/CIK${OLD}`)) return answer('old', () => json(oldFacts()));
    if (url.includes(`submissions/CIK${OWN}`)) {
      return answer('submissions', () => {
        const list = listed();
        return json({ filings: { recent: { accessionNumber: list.map((f) => f.accn), form: list.map((f) => f.form), filingDate: list.map((f) => f.filed), reportDate: list.map((f) => f.report), isXBRL: list.map(() => 1), isInlineXBRL: list.map(() => 1) } } });
      });
    }
    for (const [accn, name, body] of [[MISSING, 'new-20260930', () => instance('2026-01-01', '2026-09-30', 9)], [ANNUAL, 'new-20261231', () => instance('2026-01-01', '2026-12-31', 12)]] as Array<[string, string, () => string]>) {
      const folder = `/Archives/edgar/data/2115/${accn.replace(/-/g, '')}/`;
      if (url.endsWith(`${folder}index.json`)) return answer('index', () => json({ directory: { item: [{ name: `${name}.htm` }, { name: `${name}_htm.xml` }] } }));
      if (url.endsWith(`${folder}${name}_htm.xml`)) return answer('instance', () => new Response(emptyInstance ? '<xbrl></xbrl>' : body(), { status: 200 }));
    }
    if (url.includes('sec.gov')) count(`other ${url}`); // brand feeds of the sectors step answer 404 and are not counted
    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'stocks-sec-'));
    restore = useApiRoot(new URL(`${pathToFileURL(dir).href}/`));
    restoreWatchlist = useWatchlistDir(new URL(`${pathToFileURL(dir).href}/`));
    restoreBackoff = useRetryBackoff(0);
    globalThis.fetch = mockFetch;
    console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')); };
    requests = {};
    warnings = [];
    factsHaveTheReport = false;
    lastDay = '2026-12-01';
    yahooRevenue = null;
    emptyInstance = false;
    noteListed = false;
    failing = {};
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    useApiRoot(restore);
    useWatchlistDir(restoreWatchlist);
    useRetryBackoff(restoreBackoff);
    await rm(dir, { recursive: true, force: true });
  });
  const controls = { REQUEST_SLEEP: '0', MAX_RETRIES: '1', TICKERS: '', SEC_UA: 'Test Agent test@invalid.test', VERBOSE: 'true' };
  const metaFile = () => readFile(join(dir, 'companies', 'NEW', 'meta.json'), 'utf8');
  const fundamentals = async () => JSON.parse(await metaFile()).fundamentals;

  test('a successor CIK takes the history of its predecessor, a 10-Q missing from companyfacts is read from its instance once; a rerun writes nothing and asks nothing', async () => {
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const text = await metaFile();
    const meta = JSON.parse(text);
    expect(meta.cik).toBe(2115);
    expect(meta.fundamentals.lineage).toEqual({ predecessors: [34], rejected: [] });
    expect(Object.keys(meta.fundamentals.filings)).toEqual([MISSING]);
    expect(meta.fundamentals.filings[MISSING]).toMatchObject({ form: '10-Q', filed: '2026-11-02', read: '2026-12-01' });
    const sec = meta.fundamentals.sec;
    expect(sec.fy.end).toEqual(['2025-12-31', '2024-12-31']);
    expect(sec.quarters.end.slice(0, 5)).toEqual(['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31', '2025-09-30']);
    expect(sec.quarters.netIncome.slice(0, 5)).toEqual([1e8, 1e8, 1e8, 1e8, 1e8]);
    expect([sec.ttm.end, sec.ttm.netIncome, sec.quarters.assets[0]]).toEqual(['2026-09-30', 4e8, 5e9]);
    expect(meta.fundamentals.annual.map((r: any) => r.end)).toEqual(['2025-12-31', '2024-12-31']);
    expect(requests).toEqual({ own: 1, old: 1, submissions: 1, index: 1, instance: 1 });
    // the next run: the predecessor is known and read, the kept report completes the layer, so no submissions request; nothing is written
    expect(await run(controls)).toMatchObject({ updated: 0, unchanged: 1, failed: 0 });
    expect(await metaFile()).toBe(text);
    expect(requests).toEqual({ own: 2, old: 2, submissions: 1, index: 1, instance: 1 });
    // companyfacts catches up: the kept report leaves the feed, the numbers stay
    factsHaveTheReport = true;
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const caught = JSON.parse(await metaFile());
    expect(caught.fundamentals.filings).toBeUndefined();
    expect(caught.fundamentals.sec.quarters.netIncome.slice(0, 5)).toEqual([1e8, 1e8, 1e8, 1e8, 1e8]);
    expect([requests.submissions, requests.instance]).toEqual([1, 1]);
  });

  const failures: Array<['submissions' | 'index' | 'instance', '404' | '429' | 'timeout']> = [];
  (['submissions', 'index', 'instance'] as const).forEach((kind) => (['404', '429', 'timeout'] as const).forEach((failure) => failures.push([kind, failure])));
  test.each(failures)('a %s request that fails with %s: nothing thrown, a note, the published state kept; the next run reads the report', async (kind, failure) => {
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const published = await fundamentals();
    // the 10-K of 2026 is filed and missing from companyfacts too: the layer is behind again
    lastDay = '2027-04-20';
    failing = { [kind]: failure };
    warnings = [];
    requests = {};
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const kept = await fundamentals();
    expect([kept.sec, kept.filings, kept.lineage, kept.annual]).toEqual([published.sec, published.filings, published.lineage, published.annual]);
    expect(requests[kind]).toBe(failure === '404' ? 1 : 2); // a 404 is final, a 429 or a timeout is retried once (MAX_RETRIES 1)
    expect(warnings.some((line) => line.indexOf('[ sec       ] NEW:') === 0 && line.indexOf(failure === 'timeout' ? 'timed out' : failure) > 0)).toBe(true);
    failing = {};
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const healed = await fundamentals();
    expect(Object.keys(healed.filings).sort()).toEqual([MISSING, ANNUAL].sort());
    expect(healed.sec.fy.end[0]).toBe('2026-12-31');
  });

  test('a failed read of a known predecessor keeps the published fundamentals, their lineage and kept reports', async () => {
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const published = await fundamentals();
    failing = { old: '429' };
    warnings = [];
    lastDay = '2026-12-02';
    await run(controls);
    const kept = await fundamentals();
    expect([kept.sec, kept.annual, kept.lineage, kept.filings]).toEqual([published.sec, published.annual, published.lineage, published.filings]);
    expect(warnings.some((line) => line.indexOf('predecessor CIK 34') > 0 && line.indexOf('keeping previous fundamentals') > 0)).toBe(true);
  });

  test('the instance reads of a run are capped over all companies; the rest is read on the next run', async () => {
    const limit = MISSING_FILINGS.perRun;
    MISSING_FILINGS.perRun = 1;
    try {
      lastDay = '2027-04-20'; // two reports are missing: the 10-Q of September and the 10-K of 2026
      expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
      expect(Object.keys((await fundamentals()).filings)).toEqual([ANNUAL]); // newest first
      expect(requests.instance).toBe(1);
      expect(warnings.some((line) => line.indexOf('left for the next run (1 instance reads a run)') > 0)).toBe(true);
      expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
      expect(Object.keys((await fundamentals()).filings).sort()).toEqual([MISSING, ANNUAL].sort());
      expect(requests.instance).toBe(2);
    } finally { MISSING_FILINGS.perRun = limit; }
  });

  test('a note of the same CIK without a market cap, earlier in the queue, asks the SEC nothing: the stock gets the only read of the run', async () => {
    const limit = MISSING_FILINGS.perRun;
    MISSING_FILINGS.perRun = 1;
    noteListed = true;
    try {
      expect(await run({ ...controls, CONCURRENCY: '1' })).toMatchObject({ updated: 1, skipped: 1, failed: 0 });
      expect(Object.keys((await fundamentals()).filings)).toEqual([MISSING]);
      expect(requests).toEqual({ own: 1, old: 1, submissions: 1, index: 1, instance: 1 });
    } finally { MISSING_FILINGS.perRun = limit; }
  });

  test('a failed read gives its place back: the next report is read in the same run; as many failures as reads stop the reads', async () => {
    const limit = MISSING_FILINGS.perRun;
    lastDay = '2027-04-20'; // two reports are missing, the 10-K of 2026 is asked first
    const mocked = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => (String(input).includes(ANNUAL.replace(/-/g, '')) ? new Response('', { status: 404 }) : mocked(input))) as typeof fetch;
    const lines: string[] = [];
    const realLog = console.log;
    console.log = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
    try {
      MISSING_FILINGS.perRun = 1; // one failure allowed: it was used by the 10-K
      await run(controls);
      expect((await fundamentals()).filings).toBeUndefined();
      expect(lines.some((line) => line.includes('0 of 1 reads used, 1 failed, 2 left for the next runs'))).toBe(true);
      MISSING_FILINGS.perRun = 2;
      await run(controls);
      expect(Object.keys((await fundamentals()).filings)).toEqual([MISSING]);
      expect(lines.some((line) => line.includes('1 of 2 reads used, 1 failed, 1 left for the next runs'))).toBe(true);
    } finally { MISSING_FILINGS.perRun = limit; console.log = realLog; }
  });

  test('an instance with no rows is kept empty and read again after emptyRetryDays, not before', async () => {
    emptyInstance = true;
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    expect((await fundamentals()).filings[MISSING]).toEqual({ form: '10-Q', filed: '2026-11-02', read: '2026-12-01', facts: [] });
    emptyInstance = false;
    lastDay = '2026-12-15';
    await run(controls);
    expect([requests.submissions, requests.instance]).toEqual([2, 1]); // still behind, the empty report waits
    lastDay = '2026-12-31';
    await run(controls);
    const healed = await fundamentals();
    expect([requests.instance, healed.filings[MISSING].read, healed.filings[MISSING].facts.length > 0, healed.sec.quarters.end[0]]).toEqual([2, '2026-12-31', true, '2026-09-30']);
  });

  test('quarters that stopped more than 200 days before the close give no 12-month sums; the layer and its date stay, a read report heals them', async () => {
    failing = { submissions: '404' }; // the September report stays unread
    lastDay = '2027-01-16'; // 200 days after June
    await run(controls);
    const row = async () => (expandIndex(JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'))).companies as any[])[0];
    const fresh = await row();
    expect([fresh.ttmAsOf, fresh.metrics.revenueTtm, fresh.metrics.netIncomeTtm, fresh.metrics.pe]).toEqual(['2026-06-30', 4e9, 4e8, 15]);
    lastDay = '2027-01-17';
    await run(controls);
    const old = await row();
    expect([old.ttmAsOf, old.metrics.revenueTtm, old.metrics.netIncomeTtm, old.metrics.pe, old.metrics.roa]).toEqual(['2026-06-30', null, null, null, null]);
    expect([(await fundamentals()).sec.ttm.revenue, old.metrics.netMargin]).toEqual([4e9, fresh.metrics.netMargin]); // the fiscal year margin stays
    failing = {};
    await run(controls);
    expect([(await row()).ttmAsOf, (await row()).metrics.revenueTtm]).toEqual(['2026-09-30', 4e9]);
  });

  test('a scale error withholds the new values: the published layer comes back with its own lineage and kept reports', async () => {
    expect(await run(controls)).toMatchObject({ updated: 1, failed: 0 });
    const published = await fundamentals();
    expect(Object.keys(published.filings)).toEqual([MISSING]);
    // companyfacts catches up (this run's layer has no kept report) while Yahoo reports a revenue 100 times larger
    factsHaveTheReport = true;
    yahooRevenue = published.sec.ttm.revenue * 100;
    await run(controls);
    const kept = await fundamentals();
    expect(kept.checks.scale.scaleError).toBe(true);
    expect([kept.sec, kept.filings, kept.lineage]).toEqual([published.sec, published.filings, published.lineage]);
  });

  test('annual revenue: the total beside its contract part (a REIT), like the SEC layer', () => {
    const facts = { facts: { 'us-gaap': {
      RevenueFromContractWithCustomerExcludingAssessedTax: units([fact('2025-12-31', 200)]),
      Revenues: units([fact('2025-12-31', 2800)]),
    } } };
    expect(buildAnnualRows(facts)[0].revenue).toBe(2800);
    expect(annualSeries(facts, ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues'], 'flow').get('2025-12-31')).toBe(200); // other lines keep the order of their tags
  });

  test('annual revenue: a larger contract amount from the notes loses to the Revenues total of the same 10-K (AUC 2021-07), like the SEC layer', () => {
    const rows = (contract: number, total: number, newestTag = 'Revenues') => buildAnnualRows({ facts: { 'us-gaap': {
      RevenueFromContractWithCustomerExcludingAssessedTax: units([fact('2024-12-31', contract)].concat(newestTag === 'Revenues' ? [] : [fact('2025-12-31', 500)])),
      Revenues: units([fact('2024-12-31', total)].concat(newestTag === 'Revenues' ? [fact('2025-12-31', 500)] : [])),
    } } }).map((r) => r.revenue);
    expect(rows(2400000, 936935)).toEqual([500, 936935]);
    expect(rows(2400000, 500000)).toEqual([500, 2400000]); // under a quarter: a part or a scale error
    expect(rows(2400000, 936935, 'contract')).toEqual([500, 2400000]); // the filer no longer tags Revenues: no proof that it is the total
  });

  test('annual revenue of a bank: its lease income is not its revenue, a lessor keeps it', () => {
    const lessor = { facts: { 'us-gaap': { OperatingLeaseLeaseIncome: units([fact('2025-12-31', 1520)]), NetIncomeLoss: units([fact('2025-12-31', 400)]) } } };
    expect(buildAnnualRows(lessor)[0].revenue).toBe(1520);
    const bank = { facts: { 'us-gaap': { ...lessor.facts['us-gaap'], InterestAndDividendIncomeOperating: units([fact('2025-12-31', 9000)]), NetCashProvidedByUsedInOperatingActivities: units([fact('2025-12-31', 900)]) } } };
    expect(buildAnnualRows(bank).map((r) => [r.end, r.revenue])).toEqual([['2025-12-31', null]]);
  });
});

describe('output columns', () => {
  test('brackets go, counter keeps its slash column, a word tag becomes the status, no tag gets blank columns', () => {
    expect(outputColumns('[   25/51   ] TROW   updated   cap')).toBe('  25/51   TROW   updated   cap');
    expect(outputColumns('[ 3053/7118 ] HBNB   updated   cap')).toBe('3053/7118 HBNB   updated   cap');
    expect(outputColumns('[           ]        done      x')).toBe(`${' '.repeat(17)}done      x`);
    expect(outputColumns('[ done      ] 10 funds')).toBe(`${' '.repeat(17)}done      10 funds`);
    expect(outputColumns('[ catalog   ] a')).toBe(`${' '.repeat(17)}catalog   a`);
    expect(outputColumns('hello')).toBe(`${' '.repeat(27)}hello`);
    expect(outputColumns('[main 1a2b3c4] msg')).toBe(`${' '.repeat(27)}[main 1a2b3c4] msg`);
  });
});

describe('a run that overlapped a --publish from TradingView', () => {
  test('takes the held ticker from the published commit and leaves the others as fetched', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'held-'));
    try {
      const now = new Date('2026-12-24T12:00:00Z');
      const write = async (root: string, aaa: number, bbb: number, stamp: string | null) => {
        const put = async (file: string, value: unknown) => { await mkdir(join(root, file, '..'), { recursive: true }); await writeFile(join(root, file), JSON.stringify(value)); };
        const both = { AAA: [aaa], BBB: [bbb] };
        await put('index.json', { generatedAt: '2026-12-24T11:59:00Z', companies: [{ ticker: 'AAA', price: aaa }, { ticker: 'BBB', price: bbb }] });
        await put('companies/AAA/meta.json', { price: aaa });
        await put('companies/BBB/meta.json', { price: bbb });
        await put('ranges.json', { generatedAt: '', counts: { symbols: 2 }, ranges: both });
        await put('candles.json', { generatedAt: '', counts: { symbols: 2 }, candles: both });
        if (stamp) await put('tradingview.json', { version: 1, tickers: { AAA: stamp } });
      };
      const repo = join(dir, 'repo');
      const feed = join(dir, 'feed');
      await write(join(repo, 'api', 'stocks'), 200, 10, '2026-12-24T11:50:00Z');
      for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'site']]) expect(spawnSync('git', args, { cwd: repo }).status).toBe(0);
      await write(feed, 100, 11, null);
      expect(takeHeld(feed, 'HEAD', repo, new Date('2026-12-24T13:00:00Z'))).toEqual([]);
      expect(takeHeld(feed, 'HEAD', repo, now)).toEqual(['AAA']);
      const read = async (file: string) => JSON.parse(await readFile(join(feed, file), 'utf8'));
      expect((await read('index.json')).companies).toEqual([{ ticker: 'AAA', price: 200 }, { ticker: 'BBB', price: 11 }]);
      expect([(await read('companies/AAA/meta.json')).price, (await read('companies/BBB/meta.json')).price]).toEqual([200, 11]);
      expect([(await read('ranges.json')).ranges, (await read('candles.json')).candles]).toEqual([{ AAA: [200], BBB: [11] }, { AAA: [200], BBB: [11] }]);
      expect((await read('tradingview.json')).tickers).toEqual({ AAA: '2026-12-24T11:50:00Z' });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});

describe('sameHistoryPage', () => {
  const row = (date: string, close: string, adj: string) => ({ Date: date, Close: close, 'Adj Close': adj, Volume: '10' });
  const page = (...rows: unknown[]) => ({ ticker: 'KO', page: 1, pageSize: 1000, totalRows: rows.length, rows });
  const published = JSON.stringify(page(row('2020-01-31', '50', '4.7143'), row('2020-02-28', '80', '75.4321')));
  const fresh = (first: string, second: string, close = '80') => page(row('2020-01-31', '50', first), row('2020-02-28', close, second));

  test('an adjusted close that moved in its 4th decimal is the published one', () => {
    expect(sameHistoryPage(published, fresh('4.7144', '75.432'))).toBe(true);
    expect(sameHistoryPage(published, fresh('4.7142', '75.4322'))).toBe(true);
  });

  test('a dividend, a split, a corrected close, a new or missing value are changes', () => {
    expect(sameHistoryPage(published, fresh('4.6907', '75.0549'))).toBe(false); // a 0.5% dividend
    expect(sameHistoryPage(published, fresh('4.7146', '75.4321'))).toBe(false);
    expect(sameHistoryPage(published, fresh('2.3572', '37.716'))).toBe(false); // a 2:1 split
    expect(sameHistoryPage(published, fresh('4.7143', '75.4321', '80.01'))).toBe(false);
    expect(sameHistoryPage(published, fresh('', '75.4321'))).toBe(false);
    expect(sameHistoryPage(published, page(row('2020-01-31', '50', '4.7143')))).toBe(false);
    expect(sameHistoryPage('not json', fresh('4.7143', '75.4321'))).toBe(false);
  });
});

test('a published row without the 5 year cut fields gets them from the yearly dividends of its meta.json, once', async () => {
  const meta = { market: { annualDps: [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].map((year) => ({ year, dps: year < 2019 ? 2 : 1 })) } };
  let reads = 0;
  const read = async () => { reads += 1; return meta; };
  const row = { ticker: 'Demo', asOfDate: '2026-12-24', metrics: { pe: 10, dividendCut10y: true } };
  const filled = await withDividendCuts(row, read);
  expect(filled.metrics).toEqual({ pe: 10, dividendCut10y: true, dividendCut5y: false, dividendCutYearsAgo: 7, dividendYearsKnown: 7 });
  expect(await withDividendCuts(filled, read)).toBe(filled);
  expect(reads).toBe(1);
  const bare = { ticker: 'Demo', metrics: { pe: 10 } };
  expect(await withDividendCuts(bare, async () => null)).toBe(bare);
});
