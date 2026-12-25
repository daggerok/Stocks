/// <reference lib="esnext" />
/**
 * Data of the ticker page (plan stage 7) from a company's meta.json and the index rows, no DOM: the three statements with
 * year-over-year changes, the long-run series for the charts and the peers table. The SEC layer (`fundamentals.sec`, arrays by
 * field, newest first) is the source; a foreign issuer can switch to its USD view (`fundamentals.usd`); a feed without the SEC
 * layer falls back to the annual rows (`fundamentals.annual`) with fewer lines
 */
import { outdatedTtm, yearsApart } from '../fiscal';
import type { Text } from '../metrics';

type Json = Record<string, any>;
export type StatementId = 'income' | 'balance' | 'cashflow';
export type LineKind = 'amount' | 'perShare' | 'shares';
export type StatementLine = { key: string; label: Text; kind: LineKind };

export const STATEMENTS: Array<{ id: StatementId; title: Text; lines: StatementLine[] }> = [
  {
    id: 'income', title: { en: 'Income statement: what it earned', ru: 'Отчёт о прибылях: что заработала' }, lines: [
      { key: 'revenue', label: { en: 'Revenue', ru: 'Выручка' }, kind: 'amount' },
      { key: 'costOfRevenue', label: { en: 'Cost of revenue', ru: 'Себестоимость' }, kind: 'amount' },
      { key: 'grossProfit', label: { en: 'Gross profit', ru: 'Валовая прибыль' }, kind: 'amount' },
      { key: 'operatingIncome', label: { en: 'Operating income', ru: 'Операционная прибыль' }, kind: 'amount' },
      { key: 'interestExpense', label: { en: 'Interest expense', ru: 'Процентные расходы' }, kind: 'amount' },
      { key: 'pretaxIncome', label: { en: 'Pretax income', ru: 'Прибыль до налога' }, kind: 'amount' },
      { key: 'incomeTax', label: { en: 'Income tax', ru: 'Налог на прибыль' }, kind: 'amount' },
      { key: 'netIncome', label: { en: 'Net income', ru: 'Чистая прибыль' }, kind: 'amount' },
      { key: 'epsDiluted', label: { en: 'EPS, diluted', ru: 'EPS, разводнённая' }, kind: 'perShare' },
      { key: 'sharesDiluted', label: { en: 'Diluted shares', ru: 'Акции, разводнённые' }, kind: 'shares' },
    ],
  },
  {
    id: 'balance', title: { en: 'Balance sheet: what it owns and owes', ru: 'Баланс: что есть и что должна' }, lines: [
      { key: 'cash', label: { en: 'Cash and equivalents', ru: 'Денежные средства' }, kind: 'amount' },
      { key: 'shortTermInvestments', label: { en: 'Short-term investments', ru: 'Краткосрочные вложения' }, kind: 'amount' },
      { key: 'receivables', label: { en: 'Receivables', ru: 'Дебиторская задолженность' }, kind: 'amount' },
      { key: 'currentAssets', label: { en: 'Current assets', ru: 'Оборотные активы' }, kind: 'amount' },
      { key: 'assets', label: { en: 'Total assets', ru: 'Активы' }, kind: 'amount' },
      { key: 'currentLiabilities', label: { en: 'Current liabilities', ru: 'Краткосрочные обязательства' }, kind: 'amount' },
      { key: 'liabilities', label: { en: 'Total liabilities', ru: 'Обязательства' }, kind: 'amount' },
      { key: 'debt', label: { en: 'Debt', ru: 'Долг' }, kind: 'amount' },
      { key: 'equity', label: { en: 'Equity', ru: 'Капитал' }, kind: 'amount' },
    ],
  },
  {
    id: 'cashflow', title: { en: 'Cash flow statement: did the money arrive', ru: 'Отчёт о движении денег: пришли ли деньги' }, lines: [
      { key: 'cfo', label: { en: 'Operating cash flow', ru: 'Операционный поток' }, kind: 'amount' },
      { key: 'capex', label: { en: 'Capital expenditure', ru: 'Капзатраты (capex)' }, kind: 'amount' },
      { key: 'fcf', label: { en: 'Free cash flow', ru: 'Свободный поток' }, kind: 'amount' },
      { key: 'buybacks', label: { en: 'Buybacks', ru: 'Выкуп акций' }, kind: 'amount' },
      { key: 'dividendsPaid', label: { en: 'Dividends paid', ru: 'Выплаченные дивиденды' }, kind: 'amount' },
      { key: 'cfi', label: { en: 'Investing cash flow', ru: 'Инвестиционный поток' }, kind: 'amount' },
      { key: 'cff', label: { en: 'Financing cash flow', ru: 'Финансовый поток' }, kind: 'amount' },
    ],
  },
];

export type StatementTable = {
  source: 'sec' | 'sec-usd' | 'annual' | 'none';
  currency: string;
  /** column headers: 'TTM' first when the SEC layer has one, then fiscal year ends, newest first */
  periods: string[];
  /** true for the TTM column (it has no year-over-year change) */
  ttm: boolean[];
  /** the end of the 12 months of the TTM column (YYYY-MM-DD); null without that column */
  ttmEnd: string | null;
  values: Record<string, Array<number | null>>;
  /** change against the fiscal year before, percent; null for TTM, the oldest year, a missing year in between or a zero or missing base */
  yoy: Record<string, Array<number | null>>;
  /** a foreign issuer: the USD view exists */
  hasUsd: boolean;
};

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
const ALL_KEYS = STATEMENTS.reduce((keys: string[], s) => keys.concat(s.lines.map((l) => l.key)), []);
/** annual rows of older feeds: their keys for the statement lines (capex was published negative there) */
const ANNUAL_KEYS: Record<string, string> = { revenue: 'revenue', grossProfit: 'grossProfit', operatingIncome: 'operatingIncome', netIncome: 'netIncome', epsDiluted: 'eps', cfo: 'operatingCashFlow', capex: 'capex', fcf: 'fcf', dividendsPaid: 'dividendsPaid', assets: 'assets', cash: 'cash', debt: 'debt', equity: 'equity' };

/** The ticker of an address hash (ticker=AAPL); null for another hash and for one with a broken percent sign (ticker=%) */
export function tickerOfHash(hash: string): string | null {
  const m = /^ticker=([^&]+)$/.exec(hash);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return null; }
}

/** Year-over-year change in percent against the base's absolute value (a loss that shrinks is a positive change) */
export function yoyChange(value: number | null, base: number | null): number | null {
  if (value === null || base === null || base === 0) return null;
  return ((value - base) / Math.abs(base)) * 100;
}

/** The statements of `meta` with up to `years` fiscal years (plus TTM); `usd` picks the USD view of a foreign issuer when it exists */
export function statementTable(meta: Json | null, options: { years?: number; usd?: boolean } = {}): StatementTable {
  const years = options.years ?? 5;
  const f = meta && meta.fundamentals ? meta.fundamentals : {};
  const sec = f.sec && f.sec.fy && Array.isArray(f.sec.fy.end) ? f.sec : null;
  const hasUsd = !!(sec && sec.currency !== 'USD' && f.usd && f.usd.fy);
  const values: Record<string, Array<number | null>> = {};
  const periods: string[] = [];
  const ttm: boolean[] = [];
  let ttmEnd: string | null = null;
  let source: StatementTable['source'] = 'none';
  let currency = 'USD';
  if (sec) {
    const useUsd = hasUsd && options.usd === true;
    const fy: Json = useUsd ? f.usd.fy : sec.fy;
    const t: Json | null = useUsd ? f.usd.ttm : sec.ttm;
    source = useUsd ? 'sec-usd' : 'sec';
    currency = useUsd ? 'USD' : String(sec.currency || 'USD');
    const ends: Array<string | null> = sec.fy.end.slice(0, years);
    // quarters that stopped long before the last close are not the trailing twelve months
    const outdated = outdatedTtm(sec, meta && typeof meta.asOfDate === 'string' ? meta.asOfDate : null);
    const withTtm = !!(t && sec.ttm && sec.ttm.end && !sec.ttmIsAnnual && sec.ttm.end !== ends[0] && !outdated);
    if (withTtm) { periods.push('TTM'); ttm.push(true); ttmEnd = String(sec.ttm.end); }
    ends.forEach((end) => { periods.push(String(end)); ttm.push(false); });
    const pickValue = (key: string, source2: Json | null, i: number | null): number | null => {
      if (!source2) return null;
      const read = (k: string) => (i === null ? num(source2[k]) : num(Array.isArray(source2[k]) ? source2[k][i] : null));
      // share counts are not converted: read them from the reporting layer; the USD view's EPS is USD net income / diluted shares
      const own = key === 'epsDiluted' || key === 'sharesDiluted' ? (i === null ? num(sec.ttm[key]) : num(sec.fy[key] ? sec.fy[key][i] : null)) : read(key);
      if (key === 'fcf') { const cfo = read('cfo'), capex = read('capex'); return cfo !== null && capex !== null ? cfo - capex : null; }
      if (key === 'epsDiluted' && useUsd) { const ni = read('netIncome'), sh = pickValue('sharesDiluted', source2, i); return ni !== null && sh ? ni / sh : null; }
      return own;
    };
    ALL_KEYS.forEach((key) => {
      const row: Array<number | null> = [];
      if (withTtm) row.push(pickValue(key, t, null));
      ends.forEach((_, i) => row.push(pickValue(key, fy, i)));
      values[key] = row;
    });
  } else if (Array.isArray(f.annual) && f.annual.length) {
    source = 'annual';
    currency = meta && typeof meta.financialCurrency === 'string' ? meta.financialCurrency : 'USD';
    const rows: Json[] = f.annual.slice(0, years);
    rows.forEach((r) => { periods.push(String(r.end)); ttm.push(false); });
    ALL_KEYS.forEach((key) => {
      const annualKey = ANNUAL_KEYS[key];
      values[key] = rows.map((r) => {
        const v = annualKey ? num(r[annualKey]) : null;
        return key === 'capex' && v !== null ? Math.abs(v) : v;
      });
    });
  }
  const yoy: Record<string, Array<number | null>> = {};
  Object.keys(values).forEach((key) => {
    yoy[key] = values[key].map((v, i) => {
      if (ttm[i]) return null;
      const older = i + 1 < values[key].length && yearsApart(periods[i], periods[i + 1], 1) ? values[key][i + 1] : null;
      return yoyChange(v, older);
    });
  });
  return { source, currency, periods, ttm, ttmEnd, values, yoy, hasUsd };
}

export type ChartSeries = { key: string; label: Text; points: Array<{ period: string; value: number | null }> };

/**
 * Long-run series for the charts, oldest first, fiscal years only (10 at most): amounts (revenue, net income, operating cash
 * flow, free cash flow) and margins in percent of revenue (gross, operating, net, free cash flow)
 */
export function longRunSeries(meta: Json | null, usd = false): { currency: string; amounts: ChartSeries[]; margins: ChartSeries[] } {
  const table = statementTable(meta, { years: 10, usd });
  const idx = table.periods.map((_, i) => i).filter((i) => !table.ttm[i]).reverse();
  const series = (key: string, label: Text, value: (i: number) => number | null): ChartSeries => ({ key, label, points: idx.map((i) => ({ period: table.periods[i].slice(0, 4), value: value(i) })) });
  const v = (key: string) => (i: number) => (table.values[key] ? table.values[key][i] : null);
  const margin = (key: string) => (i: number) => { const rev = v('revenue')(i); const x = v(key)(i); return rev && x !== null && rev > 0 ? (x / rev) * 100 : null; };
  return {
    currency: table.currency,
    amounts: [
      series('revenue', { en: 'Revenue', ru: 'Выручка' }, v('revenue')),
      series('netIncome', { en: 'Net income', ru: 'Чистая прибыль' }, v('netIncome')),
      series('cfo', { en: 'Operating cash flow', ru: 'Операционный поток' }, v('cfo')),
      series('fcf', { en: 'Free cash flow', ru: 'Свободный поток' }, v('fcf')),
    ],
    margins: [
      series('grossMargin', { en: 'Gross margin', ru: 'Валовая маржа' }, margin('grossProfit')),
      series('operatingMargin', { en: 'Operating margin', ru: 'Операционная маржа' }, margin('operatingIncome')),
      series('netMargin', { en: 'Net margin', ru: 'Чистая маржа' }, margin('netIncome')),
      series('fcfMargin', { en: 'FCF margin', ru: 'Маржа FCF' }, margin('fcf')),
    ],
  };
}

/** Value range of the series with a little room, always including 0 (bars and lines of losses stay readable) */
export function chartScale(series: ChartSeries[]): { min: number; max: number } {
  let min = 0, max = 0;
  series.forEach((s) => s.points.forEach((p) => { if (p.value !== null) { min = Math.min(min, p.value); max = Math.max(max, p.value); } }));
  if (min === max) return { min: 0, max: 1 };
  const pad = (max - min) * 0.05;
  return { min: min < 0 ? min - pad : 0, max: max + pad };
}

export type PeerRow = {
  ticker: string; marketCap: number | null; revenue: number | null; netIncome: number | null; fcf: number | null;
  pe: number | null; peg: number | null; pegHist: number | null; pb: number | null; ps: number | null;
};

/**
 * One row of the peers table from an index row: market cap and the multiples as published (USD for every issuer); revenue, net
 * income and free cash flow are the published TTM amounts in USD (revenueTtm, netIncomeTtm, fcfTtm; owner answer N38). A row
 * published before them, or without an SEC layer, falls back to revenue = market cap / P/S and net income and FCF = that revenue
 * × the net and FCF margins (so a loss stays visible)
 */
export function peerRow(row: Json): PeerRow {
  const m: Json = row && row.metrics ? row.metrics : {};
  const cap = num(m.marketCap);
  const ps = num(m.ps);
  const derived = cap !== null && ps !== null && ps > 0 ? cap / ps : null;
  const part = (margin: unknown) => { const x = num(margin); return derived !== null && x !== null ? (derived * x) / 100 : null; };
  const revenue = num(m.revenueTtm) ?? derived;
  return { ticker: String(row.ticker), marketCap: cap, revenue, netIncome: num(m.netIncomeTtm) ?? part(m.netMargin), fcf: num(m.fcfTtm) ?? part(m.fcfMargin), pe: num(m.pe), peg: num(m.peg), pegHist: num(m.pegHist), pb: num(m.pb), ps };
}

/**
 * The rows the peers table compares X with: the members of X's first peer group, else the stocks of its industry by market cap
 * (at most `limit`), X first either way
 */
export function peerTickers(x: string, groups: Record<string, string[]>, rows: Json[], limit = 12): { tickers: string[]; basis: 'group' | 'industry' | 'none'; group: string | null } {
  const names = Object.keys(groups).sort().filter((name) => groups[name].indexOf(x) >= 0);
  const known: Record<string, Json> = {};
  rows.forEach((r) => { known[String(r.ticker)] = r; });
  if (names.length) {
    const members = groups[names[0]].filter((t) => t !== x && known[t]);
    return { tickers: [x].concat(members.slice(0, limit - 1)), basis: 'group', group: names[0] };
  }
  const self = known[x];
  const industry = self ? self.industry : null;
  if (!industry) return { tickers: [x], basis: 'none', group: null };
  const capOf = (r: Json) => num(r.metrics ? r.metrics.marketCap : null) ?? -1;
  const others = rows.filter((r) => r.industry === industry && r.ticker !== x).sort((a, b) => capOf(b) - capOf(a)).map((r) => String(r.ticker));
  return { tickers: [x].concat(others.slice(0, limit - 1)), basis: 'industry', group: null };
}

// ---- SEC charts of the fundamentals app: the four statement tabs of the ticker page ----
// owner 2026-12-04: "on our overview page I want to in addition fetch and show data from my fundamentals gh repo ...
// similarly to how we render data from Stocks/ETFs": the fundamentals app has an embed mode like the Stocks ticker page
// in accounts, so its charts and calculations stay in one place; the Overview tab frames it for the companies its
// published cache holds (data/fundamentals/index.json, a few hundred) and sizes the frame by the height it reports.
// Owner 2026-12-07: the charts get four tabs before Overview ("Income Statement, Cash Flow, Balance Sheet, Per Share &
// Other ... without navbar"), and the page is one scroll whose tabs follow it ("as we scroll, we will selecting tabs"):
// the frame comes without the company header (head=0) and reports where each of its sections starts

export const FUNDAMENTALS_URL = 'https://daggerok.github.io/fundamentals/';
/** the tickers of the published cache, `{ files: ["AAPL", "BRK-B", ...] }`, the same dash spelling as Stocks */
export const FUNDAMENTALS_INDEX = `${FUNDAMENTALS_URL}data/fundamentals/index.json`;
/** the origin the embedded page's messages come from */
export const FUNDAMENTALS_ORIGIN = new URL(FUNDAMENTALS_URL).origin;

/** the published tickers out of the cache's index.json, upper case; anything else gives none */
export function fundamentalsTickers(json: unknown): Set<string> {
  const files = json && typeof json === 'object' ? (json as { files?: unknown }).files : null;
  return new Set(Array.isArray(files) ? files.filter((f): f is string => typeof f === 'string' && f.length > 0).map(f => f.toUpperCase()) : []);
}

/** the embed mode of the fundamentals app for one ticker: annual charts, no company header, this page's theme and language, flat on the card colour of this page */
export const fundamentalsEmbedUrl = (ticker: string, dark: boolean, lang: string): string =>
  `${FUNDAMENTALS_URL}?t=${encodeURIComponent(ticker)}&embed=1&head=0&theme=${dark ? 'dark' : 'light'}&lang=${lang === 'ru' ? 'ru' : 'en'}&surface=flat`;

/** the statement tabs of the ticker page, one per section of the fundamentals app (its section keys), in its order */
export const STATEMENT_TABS = ['income', 'cash', 'balance', 'pershare'] as const;
export type StatementTab = (typeof STATEMENT_TABS)[number];

export type FundPeriod = 'Y' | 'Q' | 'TTM';
export type FundView = 'C' | 'T';
export type FundSwitches = {
  period: FundPeriod; view: FundView;
  periods: Array<{ id: FundPeriod; label: string; short: string; name: string; off: string | null }>;
  views: Array<{ id: FundView; label: string; name: string }>;
  labels: { period: string; view: string };
  hosted: boolean;
};
const FUND_PERIODS: readonly FundPeriod[] = ['Y', 'Q', 'TTM'];
const FUND_VIEWS: readonly FundView[] = ['C', 'T'];
const cut = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** the switches of a 'fundamentals:switches' message, cleaned, or null */
export function readFundSwitches(m: Record<string, unknown>): FundSwitches | null {
  if (!FUND_PERIODS.includes(m.period as FundPeriod) || !FUND_VIEWS.includes(m.view as FundView)) return null;
  if (!Array.isArray(m.periods) || !Array.isArray(m.views)) return null;
  const items = (list: unknown[], ids: readonly string[]): Array<Record<string, unknown>> | null => {
    const found = ids.map(id => list.find(x => !!x && typeof x === 'object' && (x as { id?: unknown }).id === id) as Record<string, unknown> | undefined);
    if (found.some(x => !x)) return null;
    if (list.filter(x => !!x && typeof x === 'object' && ids.includes((x as { id?: unknown }).id as string)).length !== ids.length) return null;
    return found as Array<Record<string, unknown>>;
  };
  const ps = items(m.periods, FUND_PERIODS);
  const vs = items(m.views, FUND_VIEWS);
  if (!ps || !vs) return null;
  const periods: FundSwitches['periods'] = [];
  for (const p of ps) {
    const label = cut(p.label, 40);
    if (!label) return null;
    const off = cut(p.off, 200);
    periods.push({ id: p.id as FundPeriod, label, short: cut(p.short, 40) || label, name: cut(p.name, 200) || label, off: off || null });
  }
  const views: FundSwitches['views'] = [];
  for (const v of vs) {
    const label = cut(v.label, 40);
    if (!label) return null;
    views.push({ id: v.id as FundView, label, name: cut(v.name, 200) || label });
  }
  const labels = m.labels && typeof m.labels === 'object' ? (m.labels as Record<string, unknown>) : {};
  return { period: m.period as FundPeriod, view: m.view as FundView, periods, views, labels: { period: cut(labels.period, 40), view: cut(labels.view, 40) }, hosted: m.hosted === true };
}

export type FundamentalsMessage =
  | { kind: 'switches'; ticker: string; switches: FundSwitches }
  | { kind: 'height'; ticker: string; height: number }
  | { kind: 'missing'; ticker: string }
  | { kind: 'sections'; ticker: string; tops: Partial<Record<StatementTab, number>> }
  | { kind: 'wheel'; ticker: string; deltaY: number }
  | { kind: 'touch'; ticker: string; phase: 'start' | 'move' | 'end' | 'cancel'; y: number };

/** a message of the embedded fundamentals page: its content height, where its sections start, or that it has no data */
export function readFundamentalsMessage(data: unknown): FundamentalsMessage | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as { type?: unknown; ticker?: unknown; height?: unknown; tops?: unknown; deltaY?: unknown; phase?: unknown; y?: unknown };
  const ticker = typeof m.ticker === 'string' ? m.ticker.toUpperCase() : '';
  if (m.type === 'fundamentals:height' && typeof m.height === 'number' && Number.isFinite(m.height) && m.height > 0) return { kind: 'height', ticker, height: Math.ceil(m.height) };
  if (m.type === 'fundamentals:switches') { const sw = readFundSwitches(m as Record<string, unknown>); return sw ? { kind: 'switches', ticker, switches: sw } : null; }
  if (m.type === 'fundamentals:missing') return { kind: 'missing', ticker };
  if (m.type === 'fundamentals:sections' && m.tops && typeof m.tops === 'object') {
    const raw = m.tops as Record<string, unknown>;
    const tops: Partial<Record<StatementTab, number>> = {};
    STATEMENT_TABS.forEach(key => { const v = raw[key]; if (typeof v === 'number' && Number.isFinite(v) && v >= 0) tops[key] = Math.floor(v); });
    return Object.keys(tops).length ? { kind: 'sections', ticker, tops } : null;
  }
  if (m.type === 'fundamentals:wheel' && typeof m.deltaY === 'number' && Number.isFinite(m.deltaY) && m.deltaY !== 0) return { kind: 'wheel', ticker, deltaY: m.deltaY };
  if (m.type === 'fundamentals:touch' && typeof m.y === 'number' && Number.isFinite(m.y) && (m.phase === 'start' || m.phase === 'move' || m.phase === 'end' || m.phase === 'cancel')) return { kind: 'touch', ticker, phase: m.phase, y: m.y };
  return null;
}

/** words to the fundamentals frame: who draws its period and view switches, and a click on them */
export const fundHost = (ticker: string, on: boolean) => ({ type: 'fundamentals:host' as const, ticker: ticker.toUpperCase(), switches: on ? ('host' as const) : ('own' as const) });
export type FundSet = { period?: FundPeriod; view?: FundView };
export const fundSet = (ticker: string, set: FundSet) => ({ type: 'fundamentals:set' as const, ticker: ticker.toUpperCase(), ...set });
/** a set out of anything: the known ids only, null when neither is there */
export function readFundSet(v: unknown): FundSet | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as { period?: unknown; view?: unknown };
  const out: FundSet = {};
  if (FUND_PERIODS.includes(m.period as FundPeriod)) out.period = m.period as FundPeriod;
  if (FUND_VIEWS.includes(m.view as FundView)) out.view = m.view as FundView;
  return out.period || out.view ? out : null;
}

/**
 * The tab the reader is on in a page of stacked sections (owner 2026-12-07: "as we scroll, we will selecting tabs, so
 * almost immediately on scroll down when new tab will appears"): the last section whose top has come up to `line` (a
 * third down the visible part, so the next tab lights up soon after its section shows), the last one once the page is
 * scrolled to its end, the first one above every section. `anchors`: each section and its top, in the same units as `line`
 */
export function activeAnchor(anchors: ReadonlyArray<{ key: string; top: number }>, line: number, atEnd: boolean): string | null {
  if (!anchors.length) return null;
  const sorted = anchors.slice().sort((a, b) => a.top - b.top);
  if (atEnd) return sorted[sorted.length - 1].key;
  let key = sorted[0].key;
  sorted.forEach(a => { if (a.top <= line) key = a.key; });
  return key;
}

// ---- embed mode: the ticker page tells the window around it how its loading goes ----
// owner 2026-12-08 (accounts' Fundamentals window): "when data is loading i dont know, it would be nice to show a spinner
// ... now it can appears and we dont know if it was loading or there are no data". In ?embed=1 the page posts
// { source: 'stocks-embed', ticker, state } to its parent each time the state changes, so the parent can show its own
// spinner until 'ready', a note for 'empty' and 'error'

export const EMBED_SOURCE = 'stocks-embed';
export const EMBED_STATES = ['loading', 'ready', 'empty', 'error'] as const;
export type EmbedState = (typeof EMBED_STATES)[number];
export type EmbedMessage = { source: typeof EMBED_SOURCE; ticker: string; state: EmbedState };

/** the message for the parent window: the ticker in upper case and one of the four states */
export const embedMessage = (ticker: string, state: EmbedState): EmbedMessage => ({ source: EMBED_SOURCE, ticker: ticker.toUpperCase(), state });

/**
 * The ticker the page shows now, for the host window to follow a company opened from inside the page (a peer, a similar
 * one, the search, back; owner 2026-12-09: "it should open new ticker if I click on new ticker"). `name` is empty until
 * the feed has it. Also sent for the ticker the host asked for: the host ignores an equal ticker and takes the name
 */
export type EmbedTickerMessage = { type: 'stocks:ticker'; ticker: string; name: string };
export const embedTicker = (ticker: string, name: string): EmbedTickerMessage => ({ type: 'stocks:ticker', ticker: ticker.toUpperCase(), name });

/**
 * Where the ticker page is: `feed` the stock feed (a cached copy counts as in), `inFeed` the feed lists the ticker,
 * `charts` the SEC charts frame of the first sections ('unknown' while the list of published tickers is asked, 'none'
 * when the page has no such frame or gave up on it), `firstPane` the first pane under the frame can draw. Ready means
 * the first section shows its data: the charts once the frame reports its height, else the first pane
 */
export function embedState(p: { feed: 'loading' | 'loaded' | 'failed'; inFeed: boolean; charts: 'unknown' | 'none' | 'loading' | 'drawn'; firstPane: boolean }): EmbedState {
  if (!p.inFeed) return p.feed === 'loading' ? 'loading' : p.feed === 'failed' ? 'error' : 'empty';
  if (p.charts === 'unknown' || p.charts === 'loading') return 'loading';
  if (p.charts === 'drawn') return 'ready';
  return p.firstPane ? 'ready' : 'loading';
}

// ---- the end of the page starts over (owner 2026-12-08: "when we r scrolled fully up, first what I want to see is our Chart tab ... or when fully down i want you to switch and start over") ----
// A deliberate pull past an edge: a wheel gesture that STARTS at the edge (EDGE.gapMs with no wheel before it) and
// adds up to the threshold, or a touch drag that started at the edge. A fling that only arrives at the edge never fires

export const EDGE = { wheelTop: 120, wheelBottom: 240, touch: 96, gapMs: 200, resetMs: 450 } as const;
export type Edge = 'top' | 'bottom';
export type EdgePull = { edge: Edge | null; pull: number; last: number; armed: boolean };
export const EDGE_START: EdgePull = { edge: null, pull: 0, last: -Infinity, armed: false };

/** one wheel event: the next state, the edge to leave through when the pull is deliberate, and the bar progress 0..1 */
export function edgeWheel(now: EdgePull, e: { deltaY: number; at: number; atTop: boolean; atBottom: boolean }): { next: EdgePull; fire: Edge | null; progress: number } {
  const edge: Edge | null = e.deltaY < 0 && e.atTop ? 'top' : e.deltaY > 0 && e.atBottom ? 'bottom' : null;
  if (!edge) return { next: { edge: null, pull: 0, last: e.at, armed: false }, fire: null, progress: 0 };
  const amount = Math.abs(e.deltaY);
  const fresh = e.at - now.last > EDGE.gapMs;
  let armed: boolean;
  let pull: number;
  if (fresh) { armed = true; pull = amount; }
  else if (now.armed && now.edge === edge) { armed = true; pull = now.pull + amount; }
  else { armed = false; pull = 0; }
  const threshold = edge === 'top' ? EDGE.wheelTop : EDGE.wheelBottom;
  if (armed && pull >= threshold) return { next: { edge, pull: 0, last: e.at, armed: false }, fire: edge, progress: 0 };
  return { next: { edge, pull, last: e.at, armed }, fire: null, progress: armed ? Math.min(1, pull / threshold) : 0 };
}

/** a touch drag (dy = current Y minus start Y): top when pulled down from the top, bottom when pulled up from the bottom */
export function edgeTouch(p: { startAtTop: boolean; startAtBottom: boolean; atTop: boolean; atBottom: boolean; dy: number }): { edge: Edge | null; progress: number } {
  if (p.startAtTop && p.atTop && p.dy > 0) return { edge: 'top', progress: Math.min(1, p.dy / EDGE.touch) };
  if (p.startAtBottom && p.atBottom && p.dy < 0) return { edge: 'bottom', progress: Math.min(1, -p.dy / EDGE.touch) };
  return { edge: null, progress: 0 };
}

/** the message that asks the parent window (accounts) to show its Chart */
export type EmbedGo = { source: typeof EMBED_SOURCE; ticker: string; go: 'chart'; from: 'tab' | 'top' | 'bottom' };
export const embedGo = (ticker: string, from: EmbedGo['from']): EmbedGo => ({ source: EMBED_SOURCE, ticker: ticker.toUpperCase(), go: 'chart', from });

/** the window around the frame (accounts) may draw the title and the tab strip itself: the frame announces its tabs, the host answers, the frame hides its own head */
export const HOST_SOURCE = 'stocks-host';
export type EmbedTab = { id: string; label: string };
export type EmbedTabs = { source: typeof EMBED_SOURCE; ticker: string; name: string; tabs: EmbedTab[]; active: string; hosted: boolean };
export const embedTabs = (ticker: string, name: string, tabs: EmbedTab[], active: string, hosted: boolean): EmbedTabs => ({
  source: EMBED_SOURCE,
  ticker: ticker.toUpperCase(),
  name,
  tabs,
  active: tabs.some(tab => tab.id === active) ? active : '',
  hosted,
});

/** the page's scroll for a host that draws the scrollbars itself (accounts): whole px, each 0..SCROLL_MAX */
export const SCROLL_MAX = 10_000_000;
export type EmbedScroll = { source: typeof EMBED_SOURCE; ticker: string; scroll: { top: number; height: number; clientHeight: number } };
const wholePx = (v: number): number => Math.min(SCROLL_MAX, Math.max(0, Math.round(Number.isFinite(v) ? v : 0)));
export const embedScroll = (ticker: string, top: number, height: number, clientHeight: number): EmbedScroll => ({
  source: EMBED_SOURCE,
  ticker: ticker.toUpperCase(),
  scroll: { top: wholePx(top), height: wholePx(height), clientHeight: wholePx(clientHeight) },
});

/** the switches of the SEC sections for the host's head (accounts), with whether the frame is busy with another company; null: no SEC sections for this ticker */
export type EmbedSwitches = { source: typeof EMBED_SOURCE; ticker: string; switches: (FundSwitches & { busy: boolean }) | null };
export const embedSwitches = (ticker: string, s: FundSwitches | null, busy: boolean): EmbedSwitches => ({ source: EMBED_SOURCE, ticker: ticker.toUpperCase(), switches: s ? { ...s, busy } : null });

/** who draws the switches of the SEC sections: the host that claimed them, this page in its own head, or the frame itself */
export function switchesBy(p: { shown: boolean; known: boolean; hosted: boolean; hostDraws: boolean; wide: boolean }): 'host' | 'self' | 'frame' {
  if (!p.shown || !p.known) return 'frame';
  if (p.hosted) return p.hostDraws ? 'host' : 'frame';
  return p.wide ? 'self' : 'frame';
}

export type HostMessage = { kind: 'head'; ticker: string; chain: boolean; bars: boolean; switches: boolean } | { kind: 'set'; ticker: string; set: FundSet } | { kind: 'tab'; ticker: string; tab: string } | { kind: 'scroll'; ticker: string; top: number };
/** One word of the host to the frame: { head: 'tabs' } (I draw the head) or { tab } (show this section); anything else is null.
 * { head: 'tabs', top: 'scroll' } = the host draws the head and scrolls its own window, so the page lets the scroll chain out at its top and counts no top pull
 * { head: 'tabs', bars: 'host' } = the host draws the scrollbars: the page says its scroll and takes { scroll: top } */
export function readHostMessage(data: unknown): HostMessage | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  if (m.source !== HOST_SOURCE || typeof m.ticker !== 'string' || !m.ticker) return null;
  const ticker = m.ticker.toUpperCase();
  if (m.head === 'tabs') return { kind: 'head', ticker, chain: m.top === 'scroll', bars: m.bars === 'host', switches: m.switches === 'host' };
  const set = readFundSet(m.set);
  if (set) return { kind: 'set', ticker, set };
  if (typeof m.tab === 'string' && /^[a-z]{1,20}$/.test(m.tab)) return { kind: 'tab', ticker, tab: m.tab };
  if (typeof m.scroll === 'number' && Number.isFinite(m.scroll) && m.scroll >= 0) return { kind: 'scroll', ticker, top: Math.min(SCROLL_MAX, Math.round(m.scroll)) };
  return null;
}

/** The host may be the site itself or a local dev server on any port */
export function hostAllowed(origin: string, own: string): boolean {
  return origin === own || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

/** The unit after the last ', ' of a field label ('FCF (TTM), $B' -> name 'FCF (TTM)', unit '$B'); no comma or a tail over 10 chars -> no unit */
export function splitUnit(label: string): { name: string; unit: string } {
  const at = label.lastIndexOf(', ');
  if (at < 0) return { name: label, unit: '' };
  const unit = label.slice(at + 2);
  if (unit.length > 10) return { name: label, unit: '' };
  return { name: label.slice(0, at), unit };
}
