/// <reference lib="esnext" />
/**
 * Buy criteria (plan buy-scorecards-f7ee2b56, sections 2 to 4): integers per criterion, group sums, hard stops, tags and the rank
 * of one stock row. Pure: no fs, no DOM, no engine import (the registry imports the definitions of this file). The filters and
 * the order of rows are in buy-order.ts
 */
import { businessType, isNotApplicable } from '../screener/business';
import { combineVerdicts, verdictFromMetrics, verdictScore, type OwnHistoryVerdict } from './own-history';

export type Score = number | null;
export type Word = 'great' | 'good' | 'so-so' | 'weak' | 'bad';
export type Text2 = { en: string; ru: string };
export type Judged = { id: string; group: string; score: Score; na: 'not-applicable' | 'no-data' | null; value: number | string | boolean | null; why: Text2 };
export type GroupScore = { id: string; sum: number | null; judged: number; word: Word | null };
export type Levels = { dir: 'low' | 'high'; bounds: number[]; first: number; rest: number };
export type CriterionDef = { icon?: string; id: string; group: string; reads: string[]; name: Text2; tip: Text2; levels?: string; substitute?: boolean };
export type AnnualRow = { end?: string; revenue: number | null; grossProfit: number | null; operatingIncome: number | null; fcf?: number | null; debt: number | null; equity: number | null; cash: number | null; taxRate: number | null };
/** The rules the user can set in Settings (buy-settings.ts); a config without them takes the defaults of BUY_CONFIG */
export type BuyRules = {
  /** weight of each group sum in the rank */
  rankWeights: Record<string, number>;
  /** a filter or preset condition on a criterion: does a row without data fail it or pass it */
  noData: 'fail' | 'pass';
  /** window of the dividend cut, in complete calendar years: the criterion, the stop and the tag Balanced compounder */
  cutYears: number;
  /** stop "expensive": percentile in the own 5 year history from which it fires */
  expensivePct: number;
  trapYield: number; trapFall: number; trapVsAvg: number;
  outpaceGap: number; outpacePayout: number;
  marginFall: number; payoutMax: number; fcfNegativeYears: number;
  balancedYieldMin: number; balancedYieldMax: number; balancedFcfVolatility: number; balancedCover: number;
};
export type Config = { roicHurdle: number; chowderHurdle: number; chowderHurdleUtilitiesTelecom: number; minMarketCap: number; topN: number; stopsOff?: string[] } & Partial<BuyRules>;
export type StockInput = { ticker: string; sector: string | null; industry: string | null; metrics: Record<string, unknown>; meta?: { evEbitda: number | null; annual: AnnualRow[] } | null; moat?: string | null };
export type EtfInput = { ticker: string; name: string; category: string; terValue: number | null; metrics: Record<string, unknown>; methodClass: string | null; taxForm: '1099' | 'k1' | 'unknown'; taxVerified: boolean; qualifiedDividendPct: number | null; qualifiedBasis?: string | null };
/** `compounder`: the nine compounder criteria of a stock (COMPOUNDER_DEFS), judged apart from `criteria`: no group sum, rank or red flag reads them. ETF results have none */
export type Result = { criteria: Judged[]; compounder?: Judged[]; groups: GroupScore[]; tags: string[]; stops: Array<{ id: string; why: Text2 }>; derived: Record<string, number | null>; btype: string };

/** The names of the groups in both languages (the ticker page and the registry texts) */
export const GROUP_TITLES: Record<string, Text2> = {
  valuation: { en: 'Valuation', ru: 'Оценка' }, entry: { en: 'Entry point', ru: 'Точка входа' }, quality: { en: 'Quality', ru: 'Качество' },
  growth: { en: 'Growth', ru: 'Рост' }, dividends: { en: 'Dividends', ru: 'Дивиденды' }, safety: { en: 'Safety and debt', ru: 'Надёжность и долг' }, moat: { en: 'Moat', ru: 'Ров' },
};
export const STOCK_GROUPS = ['valuation', 'entry', 'quality', 'growth', 'dividends', 'safety', 'moat'];
export const ETF_GROUPS = ['etfMethod', 'etfReturn', 'etfIncome', 'etfCostRisk'];
export const STOP_TITLES: Record<string, Text2> = {
  stopYieldTrap1Y5Y: { en: 'Yield trap (1Y price fall or yield vs own 5Y average)', ru: 'Ловушка доходности (падение цены за 1 год или доходность к своей средней за 5 лет)' },
  stopDividendCut5Y: { en: 'Dividend cut in 5 years', ru: 'Снижение дивиденда за 5 лет' },
  stopDivOutpacesFcf5Y: { en: 'Dividend outpaces FCF (5Y)', ru: 'Дивиденд растёт быстрее FCF (5 лет)' },
  stopMarginsFalling3Y: { en: 'Margins falling (3Y slope)', ru: 'Маржи падают (наклон за 3 года)' },
  stopPayoutAboveFcf: { en: 'Payout above cash flow', ru: 'Выплаты выше потока' },
  stopFcfNegative2Y: { en: 'Negative FCF 2+ years in a row', ru: 'Отрицательный FCF 2+ лет подряд' },
  stopExpensiveVsOwn5Y: { en: 'Expensive vs own 5Y history', ru: 'Дорого к своей истории 5Y' },
  stopK1: { en: 'K-1 tax form', ru: 'Налоговая форма K-1' },
  stopNavErosion: { en: 'NAV erosion of an income fund (price return a year, longest of 5Y, 3Y, 1Y)', ru: 'Эрозия NAV фонда дохода (доходность цены в год, самый длинный из 5, 3, 1 года)' },
};

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
const f = (n: number): string => String(Math.round(n * 100) / 100);
const sg = (n: number): string => (n > 0 ? `+${n}` : String(n));
const WORDS_RU: Record<Word, string> = { great: 'отлично', good: 'хорошо', 'so-so': 'так себе', weak: 'слабо', bad: 'плохо' };

/** "1 year", "5 years" */
export const yearsEn = (n: number): string => `${n} year${n === 1 ? '' : 's'}`;
/** "1 год", "3 года", "5 лет" */
export const yearsRu = (n: number): string => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'год' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'года' : 'лет'}`;

/**
 * Was the dividend cut in the last `years` complete calendar years: true, false, or null when no cut was found but the history is
 * too short to judge the whole window (no data, never "no cut")
 */
export function cutWithin(m: Record<string, unknown>, years: number): boolean | null {
  const ago = num(m.dividendCutYearsAgo), known = num(m.dividendYearsKnown);
  if (ago !== null && ago <= years) return true;
  return known !== null && known >= years ? false : null;
}

// ---- 2.1, 2.2 ----
function stepIdx(value: number, l: Levels): number {
  for (let i = 0; i < l.bounds.length; i++) if (l.dir === 'low' ? value <= l.bounds[i] : value >= l.bounds[i]) return i;
  return -1;
}
export function step(value: number | null, l: Levels): Score {
  if (value === null || !isFinite(value)) return null;
  const i = stepIdx(value, l);
  return i < 0 ? l.rest : l.first - i;
}
export function word(score: Score): Word | null {
  if (score === null) return null;
  return score >= 2 ? 'great' : score === 1 ? 'good' : score === 0 ? 'so-so' : score === -1 ? 'weak' : 'bad';
}
export function groupWord(sum: number | null, judged: number): Word | null {
  if (sum === null || judged === 0) return null;
  const a = sum / judged;
  return a >= 1.5 ? 'great' : a >= 0.5 ? 'good' : a > -0.5 ? 'so-so' : a > -1.5 ? 'weak' : 'bad';
}
export const levelsText = (l: Levels): string => `${l.dir}: ${l.bounds.join(', ')} (${sg(l.first)}..${sg(l.first - l.bounds.length + 1)}), else ${l.rest}`;
const low = (bounds: number[], first: number, rest: number): Levels => ({ dir: 'low', bounds, first, rest });
const high = (bounds: number[], first: number, rest: number): Levels => ({ dir: 'high', bounds, first, rest });
const L7 = (b: number[]) => low(b, 3, -3);
const H7 = (b: number[]) => high(b, 3, -3);
const L5 = (b: number[]) => low(b, 2, -2);
const H5 = (b: number[]) => high(b, 2, -2);

function band(v: number, l: Levels): Text2 {
  const i = stepIdx(v, l);
  const b = i >= 0 ? l.bounds[i] : l.bounds[l.bounds.length - 1];
  if (l.dir === 'low') return i >= 0 ? { en: `up to ${b}`, ru: `до ${b}` } : { en: `above ${b}`, ru: `выше ${b}` };
  return i >= 0 ? { en: `from ${b}`, ru: `от ${b}` } : { en: `below ${b}`, ru: `ниже ${b}` };
}
function explain(name: Text2, v: number, score: number, l: Levels, note?: Text2): Text2 {
  const b = band(v, l);
  const w = word(score) as Word;
  return { en: `${name.en} ${f(v)}: ${b.en}, ${w} (${sg(score)})${note ? ', ' + note.en : ''}`, ru: `${name.ru} ${f(v)}: ${b.ru}, ${WORDS_RU[w]} (${sg(score)})${note ? ', ' + note.ru : ''}` };
}

// ---- Specs ----
type Out = { score: number; value: number | string | boolean | null; en: string; ru: string };
type Ctx = { m: Record<string, unknown>; bt: string; d: Record<string, number | null>; cfg: Config & BuyRules; cut: boolean | null; sector: string | null; industry: string | null; input: StockInput };
type Spec = {
  def: CriterionDef;
  levelsOf?: (c: Ctx) => Levels;
  value?: (c: Ctx) => number | null;
  naIf?: (c: Ctx) => boolean;
  noData?: boolean;
  custom?: (c: Ctx) => Out | null;
  fallback?: (c: Ctx) => Out | null;
  cap?: (c: Ctx, score: number) => { score: number; note: Text2 } | null;
  levelsStatic?: Levels;
};
const T = (en: string, ru: string): Text2 => ({ en, ru });
const mk = (id: string, group: string, name: Text2, tip: Text2, reads: string[], levels: Levels | null, extra: Partial<Spec> = {}): Spec => ({
  ...extra,
  def: { id, group, reads, name, tip, levels: levels ? levelsText(levels) : undefined, substitute: extra.def?.substitute },
  levelsStatic: levels ?? undefined,
});

const isTelecom = (c: Ctx) => c.industry === 'Telecom Services';
const payer = (c: Ctx) => (num(c.m.dividendYield) ?? 0) > 0;

function marginTrend(id: string, kind: 'gross' | 'operating', name: Text2, tip: Text2): Spec {
  const slope = `${kind}MarginSlope3y`;
  const lv = high([3, 0.5, -1, -3], 2, -2);
  return mk(id, 'quality', name, tip, kind === 'gross' ? [slope, 'grossMargin'] : [slope], lv, {
    value: (c) => c.d[`${kind}MarginDelta5y`] ?? (num(c.m[slope]) === null ? null : (num(c.m[slope]) as number) * 3),
    cap: (c, s) => { const d10 = c.d[`${kind}MarginDelta10y`]; return d10 !== null && d10 < -3 && s > -1 ? { score: -1, note: T(`10 year change ${f(d10)} caps it at -1`, `изменение за 10 лет ${f(d10)} ограничивает до -1`) } : null; },
  });
}
const growth = (id: string, en: string, ru: string, key: string, lv: Levels, tip: Text2): Spec => mk(id, 'growth', T(en, ru), tip, [key], lv);
const divGrowth = (id: string, en: string, ru: string, key: string): Spec =>
  mk(id, 'dividends', T(en, ru), T('Dividend growth per share, higher is better', 'Рост дивиденда на акцию, больше - лучше'), [key], H7([15, 10, 6, 3, 0, -5]));
function diff(id: string, group: string, name: Text2, tip: Text2, a: string, b: string, lv: Levels): Spec {
  return mk(id, group, name, tip, [a, b], lv, {
    custom: (c) => {
      const x = num(c.m[a]), y = num(c.m[b]);
      if (x === null || y === null) return null;
      const v = x - y; const s = step(v, lv) as number;
      const e = explain(name, v, s, lv);
      return { score: s, value: v, en: `${e.en} (${f(x)} - ${f(y)})`, ru: `${e.ru} (${f(x)} - ${f(y)})` };
    },
  });
}
function threeState(id: string, group: string, name: Text2, tip: Text2, keys: string[], strong: number): Spec {
  return mk(id, group, name, tip, keys, null, {
    custom: (c) => {
      const v = keys.map((k) => num(c.m[k]));
      if (v.some((x) => x === null)) return null;
      const xs = v as number[];
      const neg = xs.filter((x) => x < 0).length;
      const s = xs.every((x) => x >= strong) ? 2 : neg === 0 ? 1 : neg === 1 && keys.length === 3 ? -1 : neg === 1 ? -1 : -2;
      const txt = keys.map((k, i) => `${k} ${f(xs[i])}`).join(', ');
      const w = word(s) as Word;
      return { score: s, value: neg, en: `${name.en}: ${txt}, ${w} (${sg(s)})`, ru: `${name.ru}: ${txt}, ${WORDS_RU[w]} (${sg(s)})` };
    },
  });
}

const lvDE = low([0.3, 0.7, 1.2, 2, 3], 2, -3);
const lvDE2 = low([0.8, 1.5, 2.5, 3.5], 1, -3);
const lvND = low([0, 1, 2, 3, 4, 5], 3, -3);
const lvND2 = low([2, 3.5, 5, 6, 7], 2, -3);
const lvIC = high([20, 10, 6, 4, 2.5, 1.5], 3, -3);
const lvIC2 = high([6, 4, 3, 2, 1.5], 2, -3);
const lvCover = low([40, 60, 75, 90, 100], 2, -3);
const lvCoverReit = low([70, 80, 85, 100], 2, -2);
const lvCoverProfit = low([35, 60, 75, 90, 100], 2, -3);
const lvChow = high([4, 0, -3, -6], 2, -2);
const lvGap = low([-5, 0, 3, 8], 2, -2);
const lvQuick = high([1.5, 1, 0.7, 0.5], 2, -2);
const lvDebtE = low([-5, 0, 5, 15], 2, -2);
const lvRoic = (h: number) => high([h + 11, h + 6, h + 3, h, h - 3, h - 9], 3, -3);
const VERDICT_TEXT: Record<OwnHistoryVerdict, Text2> = {
  notExpensive: T('not above 25, the history rule does not apply', 'не выше 25, правило истории не применяется'),
  expensiveDerating: T('above 25, but the multiple falls while the business grows', 'выше 25, но мультипликатор падает, а бизнес растёт'),
  alwaysExpensive: T('above 25 in most of its own months and near its own median', 'выше 25 в большинстве своих месяцев и около своей медианы'),
  expensiveUnclear: T('above 25 and none of the allowed cases', 'выше 25 и ни один из допустимых случаев'),
  aboveOwnHistory: T('well above its own median and most of its own months', 'заметно выше своей медианы и большинства своих месяцев'),
  notEnoughHistory: T('not judged', 'не оценено'),
};
const round2 = (v: number | null): number | null => (v === null ? null : Math.round(v * 100) / 100);
/** the verdict of one multiple against its own 10 years; growth = 5 year growth of the multiple's own denominator per share */
const ownVerdict = (kind: 'pe' | 'pFcf', c: Ctx): OwnHistoryVerdict =>
  verdictFromMetrics(kind, c.m, kind === 'pe' ? num(c.m.epsGrowth5y) ?? num(c.m.niGrowth5y) : round2(c.d.fcfPerShareGrowth5y) ?? num(c.m.fcfGrowth5y));
/** One own-history criterion: the integer is the verdict (+2, +1, 0, -1, -3), several multiples give the worst of the judged ones */
function ownHistory(id: string, name: Text2, tip: Text2, kinds: Array<'pe' | 'pFcf'>): Spec {
  const reads = kinds.reduce((all: string[], k) => all.concat([`${k}Own`, `${k}Pct10y`, `${k}VsMedian10y`, `${k}ExpensiveShare10y`, `${k}Trend10y`]), []);
  return mk(id, 'valuation', name, tip, reads, null, {
    custom: (c) => {
      const v = combineVerdicts(kinds.map((k) => ownVerdict(k, c)));
      const s = verdictScore(v);
      if (s === null) return null;
      const now = kinds.map((k) => { const x = num(c.m[`${k}Own`]); return x === null ? '' : `${k === 'pe' ? 'P/E' : 'P/FCF'} ${f(x)}`; }).filter((t) => t.length > 0).join(', ');
      return { score: s, value: v, en: `${name.en}: ${now}: ${VERDICT_TEXT[v].en} (${sg(s)})`, ru: `${name.ru}: ${now}: ${VERDICT_TEXT[v].ru} (${sg(s)})` };
    },
  });
}

const roicYear = (a: AnnualRow): number | null => {
  const oi = num(a.operatingIncome), eq = num(a.equity);
  if (oi === null || eq === null) return null;
  const t = num(a.taxRate);
  const tax = t !== null && t >= 0 && t <= 0.5 ? t : 0.21;
  const den = (num(a.debt) ?? 0) + eq - (num(a.cash) ?? 0);
  return den > 0 ? (oi * (1 - tax)) / den * 100 : null;
};
const marginAt = (a: AnnualRow | undefined, key: 'grossProfit' | 'operatingIncome'): number | null => {
  if (!a) return null;
  const r = num(a.revenue), p = num(a[key]);
  return r !== null && r > 0 && p !== null ? (p / r) * 100 : null;
};
const delta = (annual: AnnualRow[], n: number, key: 'grossProfit' | 'operatingIncome'): number | null => {
  const a = marginAt(annual[0], key), b = marginAt(annual[n], key);
  return a === null || b === null ? null : a - b;
};

export function derivedStock(input: StockInput, config: Config): Record<string, number | null> {
  const m = input.metrics;
  const bt = businessType(input.industry, m);
  const d: Record<string, number | null> = {};
  d.payoutForType = bt === 'reit' ? num(m.ffoPayoutApprox) : bt === 'regular' || bt === 'midstream' ? num(m.fcfPayout) : num(m.payoutRatio);
  const y0 = num(m.dividendYield);
  const fg = num(m.fcfGrowth5y), sc = num(m.sharesChange5y), dg = num(m.dividendGrowth5y);
  d.fcfPerShareGrowth5y = fg === null || sc === null ? null : ((1 + fg / 100) / (1 + sc / 100) - 1) * 100;
  d.divVsFcfGap5y = (bt === 'regular' || bt === 'midstream') && dg !== null && d.fcfPerShareGrowth5y !== null ? dg - d.fcfPerShareGrowth5y : null;
  d.chowder5y = y0 !== null && dg !== null ? y0 + dg : null;
  d.chowderHurdle = input.sector === 'Utilities' || input.industry === 'Telecom Services' ? config.chowderHurdleUtilitiesTelecom : config.chowderHurdle;
  const y = num(m.dividendYield);
  d.chowderMargin5y = y !== null && dg !== null ? y + dg - d.chowderHurdle : null;
  const an = input.meta?.annual ?? [];
  let rmin: number | null = null;
  if (an.length >= 5) {
    const ys = an.slice(0, 5).map(roicYear);
    rmin = ys.some((v) => v === null) ? null : Math.min(...(ys as number[]));
  }
  d.roicMin5y = rmin;
  d.grossMarginDelta5y = delta(an, 5, 'grossProfit');
  d.grossMarginDelta10y = delta(an, 10, 'grossProfit');
  d.operatingMarginDelta5y = delta(an, 5, 'operatingIncome');
  d.operatingMarginDelta10y = delta(an, 10, 'operatingIncome');
  d.evEbitdaAny = num(m.evEbitda) ?? num(input.meta?.evEbitda);
  return d;
}

const SPECS: Spec[] = [
  // 3.1 valuation
  mk('cPe', 'valuation', T('P/E', 'P/E'), T('Price per dollar of yearly profit. Green = cheaper', 'Цена за доллар годовой прибыли. Зелёный = дешевле'), ['pe'], L7([10, 15, 20, 25, 35, 50]), {
    fallback: (c) => { const n = num(c.m.netIncomeTtm); return n !== null && n <= 0 ? { score: -3, value: 'loss', en: 'P/E: net income is not positive (loss), bad (-3)', ru: 'P/E: чистая прибыль не положительна (убыток), плохо (-3)' } : null; },
  }),
  mk('cForwardPe', 'valuation', T('Forward P/E', 'Прогнозный P/E'), T('Price per dollar of expected profit. Green = cheaper', 'Цена за доллар ожидаемой прибыли. Зелёный = дешевле'), ['forwardPe'], L7([8, 12, 16, 20, 28, 40])),
  mk('cPs', 'valuation', T('P/S', 'P/S'), T('Price per dollar of sales. Green = cheaper', 'Цена за доллар выручки. Зелёный = дешевле'), ['ps'], L7([1, 2, 3, 5, 8, 12])),
  mk('cForwardPs', 'valuation', T('Forward P/S', 'Прогнозный P/S'), T('Price per dollar of expected sales', 'Цена за доллар ожидаемой выручки'), ['forwardPs'], L7([1, 2, 3, 5, 8, 12])),
  mk('cPFcf', 'valuation', T('P/FCF', 'P/FCF'), T('Price per dollar of free cash flow. Green = cheaper', 'Цена за доллар свободного потока. Зелёный = дешевле'), ['pFcf'], L7([10, 15, 20, 25, 35, 50]), {
    fallback: (c) => { const n = num(c.m.fcfTtm); return n !== null && n <= 0 && (c.bt === 'regular' || c.bt === 'midstream') ? { score: -3, value: 'negative FCF', en: 'P/FCF: free cash flow is not positive, bad (-3)', ru: 'P/FCF: свободный поток не положителен, плохо (-3)' } : null; },
  }),
  mk('cPb', 'valuation', T('P/B', 'P/B'), T('Price per dollar of book value', 'Цена за доллар балансовой стоимости'), ['pb'], L7([1, 1.5, 3, 5, 8, 12])),
  mk('cEvEbitda', 'valuation', T('EV/EBITDA', 'EV/EBITDA'), T('Enterprise value per dollar of EBITDA', 'Стоимость предприятия за доллар EBITDA'), ['evEbitda'], L7([6, 9, 12, 15, 20, 28]), {
    value: (c) => c.d.evEbitdaAny,
    def: { substitute: false } as CriterionDef,
  }),
  mk('cPeg', 'valuation', T('PEG', 'PEG'), T('P/E divided by growth', 'P/E, делённый на рост'), ['peg'], L7([0.5, 1, 1.5, 2, 3, 4])),
  mk('cPeVsOwn5y', 'valuation', T('P/E vs own 5Y', 'P/E к своей истории 5Y'), T('Share of the last 5 years (monthly) when P/E was below today', 'Доля 5 лет, когда P/E был ниже сегодняшнего'), ['pePct5y'], L7([10, 25, 40, 60, 75, 90])),
  mk('cPFfo', 'valuation', T('P/FFO', 'P/FFO'), T('REIT price per dollar of funds from operations', 'Цена REIT за доллар FFO'), ['pFfo'], L7([10, 13, 16, 19, 23, 28]), { naIf: (c) => c.bt !== 'reit' }),
  // 3.2 entry
  mk('cPFcfVsOwn5y', 'entry', T('P/FCF vs own 5Y', 'P/FCF к своей истории 5Y'), T('Where today\'s P/FCF sits in its own 5 year range. Green = near its lows', 'Где сегодняшний P/FCF в своём диапазоне 5 лет. Зелёный = у минимумов'), ['pFcfPct5y'], L7([10, 25, 40, 60, 75, 90])),
  mk('cEvEbitdaVsOwn5y', 'entry', T('EV/EBITDA vs own 5Y', 'EV/EBITDA к своей истории 5Y'), T('Not in the data yet (phase S2)', 'Данных пока нет (фаза S2)'), ['evEbitdaPct5y'], L7([10, 25, 40, 60, 75, 90])),
  mk('cRange52w', 'entry', T('52W range', 'Диапазон 52W'), T('0 = at the 52 week low, 100 = at the high. Green = lower', '0 = у минимума 52 недель, 100 = у максимума. Зелёный = ниже'), ['range52w'], L7([10, 25, 40, 60, 75, 90])),
  mk('cFromAth', 'entry', T('From ATH', 'От рекорда'), T('Percent below the all time high', 'Процент ниже исторического максимума'), ['pctFromAth'], low([-40, -25, -12, -5, -2], 3, -2)),
  mk('cYieldVsOwn5y', 'entry', T('Yield vs own 5Y', 'Доходность к своей 5Y'), T('Today\'s yield over its 5 year average, payers only', 'Сегодняшняя доходность к среднему за 5 лет, только плательщики'), ['yieldVsAvg5y'], high([1.3, 1.1, 0.9, 0.75], 2, -2), { naIf: (c) => !payer(c) }),
  // 3.3 quality
  mk('cRoic', 'quality', T('ROIC', 'ROIC'), T('Return on invested capital against a hurdle (substitute for WACC)', 'Доходность вложенного капитала против порога (замена WACC)'), ['roic'], lvRoic(9), {
    def: { substitute: true } as CriterionDef,
    levelsOf: (c) => lvRoic(c.cfg.roicHurdle),
    value: (c) => (c.bt === 'bank' || c.bt === 'insurer' ? null : num(c.m.roic)),
  }),
  mk('cRoicStable5Y', 'quality', T('Lowest ROIC of 5Y', 'Худший ROIC за 5 лет'), T('The weakest year of the last five', 'Самый слабый год из последних пяти'), ['roicMin5y'], high([12, 9, 6, 0], 2, -2), { value: (c) => c.d.roicMin5y }),
  mk('cRoe', 'quality', T('ROE', 'ROE'), T('Return on equity. Capped at +1 when debt to equity is above 2', 'Доходность капитала. Не выше +1 при долге к капиталу больше 2'), ['roe'], H7([25, 18, 12, 8, 4, 0]), {
    cap: (c, s) => { const de = num(c.m.debtToEquity); return de !== null && de > 2 && s > 1 ? { score: 1, note: T(`debt to equity ${f(de)} caps it at +1`, `долг к капиталу ${f(de)} ограничивает до +1`) } : null; },
  }),
  mk('cFcfMargin', 'quality', T('FCF margin', 'Маржа FCF'), T('Free cash flow per dollar of sales', 'Свободный поток на доллар выручки'), ['fcfMargin'], H7([25, 15, 10, 5, 0, -10])),
  mk('cCashConversion', 'quality', T('FCF to net income', 'FCF к прибыли'), T('Profit backed by cash', 'Прибыль, подкреплённая деньгами'), ['fcfToNi'], H5([1.2, 0.9, 0.6, 0.3])),
  marginTrend('cGrossMarginTrend5Y', 'gross', T('Gross margin trend 5Y', 'Тренд валовой маржи 5 лет'), T('Pricing power: gross margin change over 5 years (else 3 year slope x 3); a 10 year fall of more than 3 points caps it at -1', 'Ценовая власть: изменение валовой маржи за 5 лет (иначе наклон за 3 года x 3); падение за 10 лет больше 3 п.п. ограничивает до -1')),
  marginTrend('cOperatingMarginTrend5Y', 'operating', T('Operating margin trend 5Y', 'Тренд операционной маржи 5 лет'), T('Operating margin change over 5 years (else 3 year slope x 3); a 10 year fall of more than 3 points caps it at -1', 'Изменение операционной маржи за 5 лет (иначе наклон за 3 года x 3); падение за 10 лет больше 3 п.п. ограничивает до -1')),
  mk('cFcfStability5Y', 'quality', T('FCF stability 5Y', 'Стабильность FCF 5 лет'), T('Volatility of free cash flow over 5 years, lower is better', 'Волатильность свободного потока за 5 лет, меньше - лучше'), ['fcfVolatility5y'], L5([20, 35, 60, 100])),
  // 3.4 growth
  growth('cRevenue5y', 'Revenue growth 5Y', 'Рост выручки 5Y', 'revenueGrowth5y', H7([20, 12, 7, 3, 0, -5]), T('Yearly revenue growth over 5 years', 'Годовой рост выручки за 5 лет')),
  growth('cRevenue3y', 'Revenue growth 3Y', 'Рост выручки 3Y', 'revenueGrowth3y', H7([20, 12, 7, 3, 0, -5]), T('Yearly revenue growth over 3 years', 'Годовой рост выручки за 3 года')),
  growth('cEps5y', 'EPS growth 5Y', 'Рост EPS 5Y', 'epsGrowth5y', H7([20, 12, 7, 3, 0, -8]), T('Yearly EPS growth over 5 years', 'Годовой рост EPS за 5 лет')),
  growth('cFcf5y', 'FCF growth 5Y', 'Рост FCF 5Y', 'fcfGrowth5y', H7([20, 12, 7, 3, 0, -8]), T('Yearly growth of total free cash flow over 5 years', 'Годовой рост свободного потока за 5 лет')),
  diff('cRevenueAccel1Yv3Y', 'growth', T('Revenue speeding up (1Y vs 3Y)', 'Ускорение выручки (1 год к 3 годам)'), T('Last 1 year growth minus 3 year growth', 'Рост за 1 год минус рост за 3 года'), 'revenueGrowth', 'revenueGrowth3y', H5([5, 1.5, -1.5, -5])),
  diff('cEpsAccel3Yv5Y', 'growth', T('EPS speeding up (3Y vs 5Y)', 'Ускорение EPS (3 года к 5 годам)'), T('3 year EPS growth minus 5 year growth', 'Рост EPS за 3 года минус за 5 лет'), 'epsGrowth3y', 'epsGrowth5y', H5([5, 1.5, -1.5, -5])),
  growth('cForwardEps1Y', 'Expected EPS growth (next 1Y)', 'Ожидаемый рост EPS (следующий 1 год)', 'epsGrowthNextYearEst', H5([20, 10, 4, 0]), T('Analyst estimate of next year EPS growth', 'Оценка аналитиков роста EPS на год вперёд')),
  threeState('cSteadyGrowth1Y3Y5Y', 'growth', T('Steady growth (1Y, 3Y, 5Y)', 'Ровный рост (1, 3, 5 лет)'), T('Revenue growth of 1, 3 and 5 years all positive', 'Рост выручки за 1, 3 и 5 лет везде положителен'), ['revenueGrowth', 'revenueGrowth3y', 'revenueGrowth5y'], 3),
  // 3.5 dividends
  mk('cYield', 'dividends', T('Dividend yield', 'Дивидендная доходность'), T('Not monotonic on purpose: above 6 is suspect', 'Нарочно не монотонно: выше 6 подозрительно'), ['dividendYield'], null, {
    custom: (c) => {
      const y = num(c.m.dividendYield);
      if (y === null) return null;
      const s = y > 8 ? -2 : y > 6 ? -1 : y > 4 ? 1 : y >= 2 ? 2 : y >= 1.25 ? 1 : y >= 0.7 ? 0 : -1;
      const w = word(s) as Word;
      const band = y > 8 ? 'above 8' : y > 6 ? 'above 6 to 8' : y > 4 ? 'above 4 to 6' : y >= 2 ? '2 to 4' : y >= 1.25 ? '1.25 to below 2' : y >= 0.7 ? '0.7 to below 1.25' : 'below 0.7';
      return { score: s, value: y, en: `Dividend yield ${f(y)}: ${band}, ${w} (${sg(s)})`, ru: `Дивидендная доходность ${f(y)}: ${band}, ${WORDS_RU[w]} (${sg(s)})` };
    },
  }),
  divGrowth('cDivGrowth1y', 'Dividend growth 1Y', 'Рост дивиденда 1Y', 'dividendGrowth'),
  divGrowth('cDivGrowth3y', 'Dividend growth 3Y', 'Рост дивиденда 3Y', 'dividendGrowth3y'),
  divGrowth('cDivGrowth5y', 'Dividend growth 5Y', 'Рост дивиденда 5Y', 'dividendGrowth5y'),
  mk('cStreak', 'dividends', T('Dividend streak (years in a row)', 'Серия роста дивиденда (лет подряд)'), T('Complete calendar years of increases in a row, counted back from the last complete year', 'Полных календарных лет подряд с ростом, считая назад от последнего полного года'), ['dividendStreak'], high([25, 10, 5, 1], 3, -1)),
  mk('cNoCut5Y', 'dividends', T('No dividend cut in 5 years', 'Без снижения дивиденда за 5 лет'), T('No cut in 5 years: +1, a cut: -2 and a stop. A shorter dividend history is no data', 'Без снижения за 5 лет: +1, снижение: -2 и стоп. Если история дивидендов короче, это «нет данных»'), ['dividendCut5y'], null, {
    custom: (c) => {
      if (c.cut === null) return null;
      const en = yearsEn(c.cfg.cutYears), ru = yearsRu(c.cfg.cutYears);
      return c.cut ? { score: -2, value: true, en: `Dividend was cut in ${en}, bad (-2)`, ru: `Дивиденд снижали за ${ru}, плохо (-2)` } : { score: 1, value: false, en: `No dividend cut in ${en}, good (+1)`, ru: `Без снижения дивиденда за ${ru}, хорошо (+1)` };
    },
  }),
  mk('cPayout', 'dividends', T('Payout ratio', 'Выплата от прибыли'), T('Dividends over net income, lower is safer', 'Дивиденды к чистой прибыли, меньше - надёжнее'), ['payoutRatio'], L5([35, 60, 75, 90, 110])),
  mk('cDivCover', 'dividends', T('Dividend cover', 'Покрытие дивиденда'), T('Payout from cash flow (REIT: FFO payout, a substitute for AFFO)', 'Выплата от потока (REIT: выплата от FFO, замена AFFO)'), ['payoutForType'], null, {
    def: { substitute: true } as CriterionDef,
    custom: (c) => {
      const v = c.d.payoutForType;
      const name = T('Dividend cover (payout from cash flow)', 'Покрытие дивиденда (выплата от потока)');
      if (v === null) {
        const fcf = num(c.m.fcfTtm);
        if ((c.bt === 'regular' || c.bt === 'midstream') && c.m.fcfPayout == null && fcf !== null && fcf <= 0) return { score: -3, value: 'negative FCF', en: 'Dividend cover: a payer with no positive free cash flow, bad (-3)', ru: 'Покрытие дивиденда: плательщик без положительного свободного потока, плохо (-3)' };
        return null;
      }
      const lv = c.bt === 'reit' ? lvCoverReit : c.bt === 'regular' || c.bt === 'midstream' ? lvCover : lvCoverProfit;
      const s = step(v, lv) as number;
      const e = explain(name, v, s, lv, c.bt === 'reit' ? T('FFO payout, substitute for AFFO', 'выплата от FFO, замена AFFO') : undefined);
      return { score: s, value: v, ...e };
    },
  }),
  mk('cChowder5Y', 'dividends', T('Chowder margin 5Y', 'Маржа Chowder 5 лет'), T('Yield + 5Y dividend growth minus a hurdle of 12 (8 for utilities and telecom)', 'Доходность + рост дивиденда 5Y минус порог 12 (8 для коммунальных и телекома)'), ['chowderMargin5y'], lvChow, { value: (c) => c.d.chowderMargin5y }),
  mk('cDivVsFcf5Y', 'dividends', T('Dividend vs FCF growth 5Y', 'Рост дивиденда против FCF 5 лет'), T('Dividend growth minus FCF per share growth over 5 years: the dividend must not outpace cash flow', 'Рост дивиденда минус рост FCF на акцию за 5 лет: дивиденд не должен обгонять поток'), ['divVsFcfGap5y'], lvGap, { value: (c) => c.d.divVsFcfGap5y }),
  mk('cFcfTrend3Y5Y', 'dividends', T('FCF trend 3Y-5Y', 'Динамика FCF 3Y-5Y'), T('FCF growth over 3 and 5 years', 'Рост FCF за 3 и 5 лет'), ['fcfGrowth3y', 'fcfGrowth5y'], null, {
    custom: (c) => {
      const a = num(c.m.fcfGrowth3y), b = num(c.m.fcfGrowth5y);
      if (a === null || b === null) return null;
      const neg = (a < 0 ? 1 : 0) + (b < 0 ? 1 : 0);
      const s = a >= 5 && b >= 5 ? 2 : neg === 0 ? 1 : neg === 1 ? -1 : -2;
      const w = word(s) as Word;
      return { score: s, value: neg, en: `FCF trend 3Y ${f(a)}, 5Y ${f(b)}: ${w} (${sg(s)})`, ru: `Динамика FCF 3Y ${f(a)}, 5Y ${f(b)}: ${WORDS_RU[w]} (${sg(s)})` };
    },
  }),
  // 3.6 safety
  mk('cDebtToEquity', 'safety', T('Debt to equity', 'Долг к капиталу'), T('Lower is safer', 'Меньше - надёжнее'), ['debtToEquity'], lvDE, {
    levelsOf: (c) => (c.bt === 'reit' || c.bt === 'utility' || c.bt === 'midstream' ? lvDE2 : lvDE),
  }),
  mk('cNetDebtToEbitda', 'safety', T('Net debt to EBITDA', 'Чистый долг к EBITDA'), T('Years of EBITDA to repay net debt (else lease adjusted)', 'Лет EBITDA на погашение чистого долга (иначе с учётом аренды)'), ['netDebtToEbitda'], lvND, {
    value: (c) => num(c.m.netDebtToEbitda) ?? num(c.m.leaseAdjNetDebtToEbitdar),
    levelsOf: (c) => (c.bt === 'reit' || c.bt === 'utility' || c.bt === 'midstream' || isTelecom(c) ? lvND2 : lvND),
  }),
  mk('cInterestCoverage', 'safety', T('Interest coverage', 'Покрытие процентов'), T('Operating profit over interest, higher is safer', 'Операционная прибыль к процентам, больше - надёжнее'), ['interestCoverage'], lvIC, {
    levelsOf: (c) => (c.bt === 'reit' || c.bt === 'utility' || c.bt === 'midstream' ? lvIC2 : lvIC),
    fallback: (c) => (c.m.interestCoverageNote === 'no debt' ? { score: 3, value: 'no debt', en: 'Interest coverage: no debt, great (+3)', ru: 'Покрытие процентов: долга нет, отлично (+3)' } : null),
  }),
  mk('cQuickRatio', 'safety', T('Quick ratio', 'Быстрая ликвидность'), T('Liquid assets over short-term debts', 'Ликвидные активы к краткосрочным долгам'), ['quickRatio'], lvQuick, { naIf: (c) => c.bt === 'reit' }),
  mk('cDebtVsEbitda3Y', 'safety', T('Debt vs earnings growth 3Y', 'Долг против роста прибыли 3 года'), T('Debt growth 3Y minus EBITDA (else operating cash flow) growth 3Y', 'Рост долга 3Y минус рост EBITDA (иначе операционного потока) 3Y'), ['debtGrowth3y', 'ebitdaGrowth3y'], lvDebtE, {
    naIf: (c) => c.bt === 'bank' || c.bt === 'insurer',
    custom: (c) => {
      const dg = num(c.m.debtGrowth3y);
      const eg = num(c.m.ebitdaGrowth3y) ?? num(c.m.cfoGrowth3y);
      if (dg === null || eg === null) return null;
      const v = dg - eg; const s = step(v, lvDebtE) as number;
      const e = explain(T('Debt growth minus earnings growth', 'Рост долга минус рост прибыли'), v, s, lvDebtE);
      return { score: s, value: v, en: `${e.en} (${f(dg)} - ${f(eg)})`, ru: `${e.ru} (${f(dg)} - ${f(eg)})` };
    },
  }),
  mk('cCreditProxy', 'safety', T('Credit proxy', 'Кредитный прокси'), T('Interest coverage with net debt to EBITDA: a substitute, not an agency rating', 'Покрытие процентов с чистым долгом к EBITDA: замена, не рейтинг агентства'), ['interestCoverage'], null, {
    def: { substitute: true } as CriterionDef,
    custom: (c) => {
      const ic = num(c.m.interestCoverage);
      if (ic === null) return null;
      const nd = num(c.m.netDebtToEbitda) ?? num(c.m.leaseAdjNetDebtToEbitdar);
      let s: number;
      if (nd !== null) s = ic >= 10 && nd <= 1.5 ? 2 : ic >= 4 && nd <= 3 ? 1 : ic >= 2.5 && nd <= 4 ? 0 : ic >= 1.5 ? -1 : -2;
      else s = ic >= 10 ? 1 : ic >= 4 ? 0 : ic >= 2.5 ? -1 : -2;
      const w = word(s) as Word;
      const t = nd === null ? 'net debt unknown' : `net debt to EBITDA ${f(nd)}`;
      return { score: s, value: ic, en: `Credit proxy: interest coverage ${f(ic)}, ${t}: ${w} (${sg(s)}), a substitute for a rating`, ru: `Кредитный прокси: покрытие процентов ${f(ic)}, ${nd === null ? 'чистый долг неизвестен' : `чистый долг к EBITDA ${f(nd)}`}: ${WORDS_RU[w]} (${sg(s)}), замена рейтингу` };
    },
  }),
  mk('cCreditRating', 'safety', T('Credit rating', 'Кредитный рейтинг'), T('Owner-tagged rating (phase S1), no data yet', 'Рейтинг по меткам владельца (фаза S1), данных пока нет'), ['creditRating'], null, { noData: true }),
  mk('cMaturityWall2Y', 'safety', T('Debt maturity wall (2Y)', 'Стена погашений (2 года)'), T('Share of debt due in 2 years (phase S3), no data yet', 'Доля долга к погашению за 2 года (фаза S3), данных пока нет'), ['debtDue2yShare'], low([10, 20, 25, 30, 40], 2, -3)),
  // 3.7 moat
  mk('cMoat', 'moat', T('Moat', 'Ров'), T('Owner-tagged market structure: monopoly, duopoly, oligopoly, none', 'Рыночная структура по меткам владельца: монополия, дуополия, олигополия, нет'), ['moat'], null, {
    custom: (c) => {
      const t = c.input.moat;
      if (!t) return null;
      const s = t === 'monopoly' ? 3 : t === 'duopoly' ? 2 : t === 'oligopoly' ? 1 : t === 'none' ? 0 : null;
      if (s === null) return null;
      return { score: s, value: t, en: `Moat: owner tag ${t} (${sg(s)})`, ru: `Ров: метка владельца ${t} (${sg(s)})` };
    },
  }),
];
/** The nine compounder criteria (plan compounder-tools-da4f86e6, S-C2). Kept out of SPECS on purpose: scoreStock judges them into Result.compounder, so criteria.json (fields, defs, group sums, rank, red flags) and its budget (5 MB since 2026-12-20) do not change; the compounders-scores levels part publishes them */
const COMPOUNDER_SPECS: Spec[] = [
  ownHistory('cOwnHistoryPe10Y', T('P/E by own 10Y rule', 'P/E по правилу своей истории 10Y'), T('+2 not above 25; +1 above 25 but falling while EPS grows; 0 always this expensive; -1 expensive, unclear; -3 well above its own 10 years', '+2 не выше 25; +1 выше 25, но падает при росте EPS; 0 всегда так дорого; -1 дорого, неясно; -3 заметно выше своих 10 лет'), ['pe']),
  ownHistory('cOwnHistoryPFcf10Y', T('P/FCF by own 10Y rule', 'P/FCF по правилу своей истории 10Y'), T('+2 not above 25; +1 above 25 but falling while FCF per share grows; 0 always this expensive; -1 expensive, unclear; -3 well above its own 10 years', '+2 не выше 25; +1 выше 25, но падает при росте FCF на акцию; 0 всегда так дорого; -1 дорого, неясно; -3 заметно выше своих 10 лет'), ['pFcf']),
  ownHistory('cOwnHistory10Y', T('Own 10Y history rule', 'Правило своей истории 10Y'), T('The worse of the P/E and P/FCF verdicts against the own 10 years. 0 or more = allowed by the rule', 'Худший из вердиктов P/E и P/FCF к своим 10 годам. 0 и больше = правило допускает'), ['pe', 'pFcf']),
  mk('cRoicStable10Y', 'quality', T('Lowest ROIC of 10Y', 'Худший ROIC за 10 лет'), T('The weakest year of the last ten', 'Самый слабый год из последних десяти'), ['roicMin10y'], high([12, 9, 6, 0], 2, -2)),
  mk('cRoce', 'quality', T('ROCE', 'ROCE'), T('Operating profit on assets minus current liabilities, latest fiscal year', 'Операционная прибыль на активы минус краткосрочные обязательства, последний финансовый год'), ['roce'], H7([25, 18, 12, 8, 4, 0])),
  mk('cCapexToCfo5Y', 'quality', T('Capex share of cash flow 5Y', 'Доля капзатрат в потоке за 5 лет'), T('Capex of 5 fiscal years over their operating cash flow. Green = capital light', 'Капзатраты 5 финансовых лет к их операционному потоку. Зелёный = лёгкий по капиталу'), ['capexToCfo5y'], low([10, 20, 35, 50], 2, -2)),
  mk('cCapexToRevenue5Y', 'quality', T('Capex share of revenue 5Y', 'Доля капзатрат в выручке за 5 лет'), T('Capex of 5 fiscal years over their revenue. Green = capital light', 'Капзатраты 5 финансовых лет к их выручке. Зелёный = лёгкий по капиталу'), ['capexToRevenue5y'], low([3, 6, 10, 15], 2, -2)),
  mk('cRevenueResilience10Y', 'moat', T('Worst revenue year of 10Y', 'Худший год выручки за 10 лет'), T('The weakest yearly revenue change of the last ten fiscal years. Green = revenue never fell', 'Самое слабое годовое изменение выручки за десять финансовых лет. Зелёный = выручка не падала'), ['revenueWorstYear10y'], high([0, -5, -10, -20], 2, -2)),
  mk('cEbitResilience10Y', 'moat', T('Worst operating income year of 10Y', 'Худший год операционной прибыли за 10 лет'), T('The weakest yearly operating income change of the last ten fiscal years', 'Самое слабое годовое изменение операционной прибыли за десять финансовых лет'), ['ebitWorstYear10y'], high([0, -10, -20, -35], 2, -2)),
];
// the specs' own level objects (a spec with levelsOf computes them per row)
/** One emoji per criterion (owner 2026-12-11), unique across stock criteria, ETF criteria and stops, so a red flag reads at a glance */
export const CRITERION_ICONS: Record<string, string> = {
  cPe: '💰', cForwardPe: '🔮', cPs: '🛒', cForwardPs: '🛍️', cPFcf: '💵', cPb: '📚', cEvEbitda: '🏢', cPeg: '⚖️', cPeVsOwn5y: '📆', cPFfo: '🏘️',
  cPFcfVsOwn5y: '🕰️', cEvEbitdaVsOwn5y: '⏳', cRange52w: '🎚️', cFromAth: '🏔️', cYieldVsOwn5y: '🔁',
  cRoic: '🎯', cRoicStable5Y: '🧱', cRoe: '🏦', cFcfMargin: '🧮', cCashConversion: '💱', cGrossMarginTrend5Y: '📉', cOperatingMarginTrend5Y: '📊', cFcfStability5Y: '🪨',
  cRevenue5y: '📈', cRevenue3y: '🚀', cEps5y: '🌱', cFcf5y: '🌳', cRevenueAccel1Yv3Y: '⚡', cEpsAccel3Yv5Y: '🔥', cForwardEps1Y: '🔭', cSteadyGrowth1Y3Y5Y: '🪜',
  cYield: '🪙', cDivGrowth1y: '🌿', cDivGrowth3y: '🍀', cDivGrowth5y: '🌲', cStreak: '🏆', cNoCut5Y: '✂️', cPayout: '🥧', cDivCover: '🛡️', cChowder5Y: '🍲', cDivVsFcf5Y: '🏃', cFcfTrend3Y5Y: '🌊',
  cDebtToEquity: '💸', cNetDebtToEbitda: '🧾', cInterestCoverage: '🔗', cQuickRatio: '💧', cDebtVsEbitda3Y: '⛓️', cCreditProxy: '🧪', cCreditRating: '🅰️', cMaturityWall2Y: '🧗',
  cMoat: '🏰',
  cOwnHistoryPe10Y: '📜', cOwnHistoryPFcf10Y: '🗂️', cOwnHistory10Y: '🧐', cRoicStable10Y: '🏛️', cRoce: '⚙️', cCapexToCfo5Y: '🏗️', cCapexToRevenue5Y: '🔧', cRevenueResilience10Y: '☔', cEbitResilience10Y: '⛑️',
  eMethod: '🧭', eTax: '📋', eQualified: '🎟️', eRule72: '⏱️', eVsSpy: '🥇', eVsQqq: '🥈', eNavErosion: '🕳️', eDivGrowth: '🌾', eStreak: '🔢', eNoCut10Y: '🪡', eCost: '🏷️', eDrawdown: '🌋',
};
export const STOP_ICONS: Record<string, string> = {
  stopYieldTrap1Y5Y: '🪤', stopDividendCut5Y: '🔪', stopDivOutpacesFcf5Y: '🚨', stopMarginsFalling3Y: '🔻', stopPayoutAboveFcf: '🧨', stopFcfNegative2Y: '🩸', stopExpensiveVsOwn5Y: '🎈',
  stopK1: '📑', stopNavErosion: '⛏️',
};
export const STOCK_DEFS: CriterionDef[] = SPECS.map((s) => ({ ...s.def, icon: CRITERION_ICONS[s.def.id] }));
/** The nine compounder criteria in the shape of STOCK_DEFS (not part of it, so criteria.json keeps its columns) */
export const COMPOUNDER_DEFS: CriterionDef[] = COMPOUNDER_SPECS.map((s) => ({ ...s.def, icon: CRITERION_ICONS[s.def.id] }));
/** The ladder of each criterion that has a fixed one, by id (criterion-levels.ts puts them into words) */
export const CRITERION_LADDERS: Record<string, Levels | undefined> = Object.fromEntries(SPECS.concat(COMPOUNDER_SPECS).map((s) => [s.def.id, s.levelsStatic]));
/** The ladders a criterion picks by the business type */
export const LADDERS = { cover: lvCover, coverReit: lvCoverReit, coverProfit: lvCoverProfit, debt: lvDE, debtHeavy: lvDE2, netDebt: lvND, netDebtHeavy: lvND2, interest: lvIC, interestHeavy: lvIC2 };
/** The lowest and highest integer a criterion can give: from its fixed levels, -3..+3 when the levels depend on the row */
const rangesOf = (specs: Spec[]): Record<string, [number, number]> => Object.fromEntries(specs.map((s) => {
  const l = s.levelsStatic;
  return [s.def.id, l ? [Math.min(l.rest, l.first - l.bounds.length + 1), l.first] : [-3, 3]];
}));
export const STOCK_RANGES: Record<string, [number, number]> = rangesOf(SPECS);
export const COMPOUNDER_RANGES: Record<string, [number, number]> = rangesOf(COMPOUNDER_SPECS);

function judge(spec: Spec, c: Ctx): Judged {
  const id = spec.def.id, group = spec.def.group, name = spec.def.name;
  const mkJ = (score: Score, na: Judged['na'], value: Judged['value'], why: Text2): Judged => ({ id, group, score, na, value, why });
  const notApplicable = (why: Text2) => mkJ(null, 'not-applicable', null, why);
  if (group === 'dividends' && !payer(c)) return notApplicable(T(`${name.en}: not applicable, no dividend`, `${name.ru}: неприменимо, дивиденда нет`));
  if (spec.def.reads.some((r) => isNotApplicable(c.bt, r)) || (spec.naIf && spec.naIf(c)))
    return notApplicable(T(`${name.en}: not applicable to this business type (${c.bt})`, `${name.ru}: неприменимо к этому типу бизнеса (${c.bt})`));
  const nodata = () => mkJ(null, 'no-data', null, T(`${name.en}: no data`, `${name.ru}: нет данных`));
  if (spec.noData) return nodata();
  if (spec.custom) {
    const o = spec.custom(c);
    return o ? mkJ(o.score, null, o.value, T(o.en, o.ru)) : nodata();
  }
  const v = spec.value ? spec.value(c) : num(c.m[spec.def.reads[0]]);
  if (v === null) {
    const fb = spec.fallback ? spec.fallback(c) : null;
    return fb ? mkJ(fb.score, null, fb.value, T(fb.en, fb.ru)) : nodata();
  }
  const lv = spec.levelsOf ? spec.levelsOf(c) : (spec.levelsStatic as Levels);
  let s = step(v, lv) as number;
  let note: Text2 | undefined;
  const cap = spec.cap ? spec.cap(c, s) : null;
  if (cap) { s = cap.score; note = cap.note; }
  if (spec.def.id === 'cEvEbitda' && num(c.m.evEbitda) === null) note = T('Yahoo snapshot of the company file', 'снимок Yahoo из файла компании');
  return mkJ(s, null, v, explain(name, v, s, lv, note));
}

function groupsOf(criteria: Judged[], ids: string[]): GroupScore[] {
  return ids.map((id) => {
    const js = criteria.filter((j) => j.group === id && j.score !== null);
    const sum = js.length ? js.reduce((a, j) => a + (j.score as number), 0) : null;
    return { id, sum, judged: js.length, word: groupWord(sum, js.length) };
  });
}

function stockStops(c: Ctx, cfg: Config & BuyRules): Array<{ id: string; why: Text2 }> {
  const m = c.m, d = c.d, out: Array<{ id: string; why: Text2 }> = [];
  const add = (id: string, en: string, ru: string) => { if (!(cfg.stopsOff ?? []).includes(id)) out.push({ id, why: T(en, ru) }); };
  const y = num(m.dividendYield), p1 = num(m.perf1y), yv = num(m.yieldVsAvg5y);
  if (y !== null && y >= cfg.trapYield && ((p1 !== null && p1 <= -cfg.trapFall) || (yv !== null && yv >= cfg.trapVsAvg))) add('stopYieldTrap1Y5Y', `yield ${f(y)}% is high because the price fell (1Y ${p1 === null ? 'n/a' : f(p1)}%, yield vs own average ${yv === null ? 'n/a' : f(yv)})`, `доходность ${f(y)}% высока, потому что цена упала (1Y ${p1 === null ? 'н/д' : f(p1)}%, доходность к средней ${yv === null ? 'н/д' : f(yv)})`);
  if (c.cut === true) add('stopDividendCut5Y', `the dividend was cut in the last ${yearsEn(cfg.cutYears)}`, `дивиденд снижали за ${yearsRu(cfg.cutYears)}`);
  const gap = d.divVsFcfGap5y, fp = num(m.fcfPayout);
  if (gap !== null && gap > cfg.outpaceGap && fp !== null && fp >= cfg.outpacePayout) add('stopDivOutpacesFcf5Y', `dividend grows ${f(gap)} points a year faster than FCF per share over 5 years while FCF payout is ${f(fp)}%`, `дивиденд растёт на ${f(gap)} п.п. в год быстрее FCF на акцию за 5 лет при выплате ${f(fp)}% потока`);
  const gs = num(m.grossMarginSlope3y), os = num(m.operatingMarginSlope3y);
  if (gs !== null && os !== null && gs <= -cfg.marginFall && os <= -cfg.marginFall) add('stopMarginsFalling3Y', `gross margin ${f(gs)} and operating margin ${f(os)} points a year (3 year slope)`, `валовая маржа ${f(gs)} и операционная ${f(os)} п.п. в год (наклон за 3 года)`);
  const po = d.payoutForType;
  if (po !== null && po > cfg.payoutMax) add('stopPayoutAboveFcf', `payout ${f(po)}% of cash flow (FFO or net income by type) is above ${f(cfg.payoutMax)}%`, `выплата ${f(po)}% потока (FFO или прибыли по типу) выше ${f(cfg.payoutMax)}%`);
  const nn = num(m.fcfNegativeYears);
  if ((c.bt === 'regular' || c.bt === 'midstream') && nn !== null && nn >= cfg.fcfNegativeYears) add('stopFcfNegative2Y', `FCF was negative ${yearsEn(nn)} in a row (${yearsEn(cfg.fcfNegativeYears)} or more is a stop)`, `FCF был отрицательным ${yearsRu(nn)} подряд (${yearsRu(cfg.fcfNegativeYears)} и больше - стоп)`);
  const ex = num(m.pFcfPct5y) ?? num(m.pePct5y);
  if (ex !== null && ex >= cfg.expensivePct) add('stopExpensiveVsOwn5Y', `valuation is in the top ${f(100 - ex)}% of its own 5 year history (${f(ex)})`, `оценка в верхних ${f(100 - ex)}% своей истории за 5 лет (${f(ex)})`);
  return out;
}

export function scoreStock(input: StockInput, given: Config): Result {
  const config = { ...BUY_CONFIG, ...given };
  const m = input.metrics;
  const cut = config.cutYears === BUY_CONFIG.cutYears ? (typeof m.dividendCut5y === 'boolean' ? m.dividendCut5y : null) : cutWithin(m, config.cutYears);
  const bt = businessType(input.industry, m);
  const d = derivedStock(input, config);
  const c: Ctx = { m, bt, d, cfg: config, cut, sector: input.sector, industry: input.industry, input };
  const criteria = SPECS.map((s) => judge(s, c));
  const groups = groupsOf(criteria, STOCK_GROUPS);
  const score = (id: string): Score => criteria.find((j) => j.id === id)?.score ?? null;
  const stops = stockStops(c, config);
  const tags: string[] = [];
  const y = num(m.dividendYield), vol = num(m.fcfVolatility5y), dg = num(m.dividendGrowth5y);
  const cover = score('cDivCover');
  if (y !== null && y >= config.balancedYieldMin && y <= config.balancedYieldMax && vol !== null && vol <= config.balancedFcfVolatility && cut === false && cover !== null && cover >= config.balancedCover) tags.push('balancedCompounder5Y');
  if (y !== null && y >= 0.7 && y <= 1.25 && dg !== null && dg >= 10 && m.dividendCut10y === false) tags.push('capitalAccelerator10Y');
  const yt = stockStops(c, { ...config, stopsOff: [] }).some((s) => s.id === 'stopYieldTrap1Y5Y');
  if (yt) tags.push('yieldTrap1Y5Y');
  const gm = num(m.grossMargin), roic = num(m.roic), slope = num(m.grossMarginSlope3y);
  if (gm !== null && gm >= 50 && roic !== null && roic >= 15 && slope !== null && slope >= -0.3) tags.push('moatProxy3Y');
  tags.push('maturityUnknown');
  return { criteria, compounder: COMPOUNDER_SPECS.map((s) => judge(s, c)), groups, tags, stops, derived: d, btype: bt };
}

// ---- ETF (section 4) ----
const ETF_METHOD_SCORE: Record<string, number> = { 'dividend-growth-10y': 3, 'quality-dividend': 2, 'high-yield-screened': 1, 'high-yield-broad': 0, 'yield-only': -2 };
const lvCost = low([0.1, 0.2, 0.4, 0.6, 0.8], 2, -3);
const lvDD = high([-15, -20, -25, -35, -45], 2, -3);
const lvR72 = high([14.4, 12, 9, 7.2, 5, 3], 3, -3);
const lvNav = high([3, 0, -2, -5], 2, -2);
const lvQual = high([90, 60, 30, 10], 2, -2);
const lvEDiv = high([15, 10, 6, 3, 0, -5], 3, -3);
const lvEStreak = high([10, 5, 1], 2, -1);

const ETF_DEF_LIST: CriterionDef[] = [
  { id: 'eMethod', group: 'etfMethod', reads: ['methodClass'], name: T('Methodology', 'Методология'), tip: T('How the index picks stocks: 10 years of dividend growth is best, yield only is weakest', 'Как индекс отбирает акции: 10 лет роста дивиденда - лучше всего, только доходность - хуже всего') },
  { id: 'eTax', group: 'etfMethod', reads: ['taxForm'], name: T('Tax form', 'Налоговая форма'), tip: T('1099 verified is +1, K-1 is -3 and a stop', '1099 подтверждена +1, K-1 это -3 и стоп') },
  { id: 'eQualified', group: 'etfMethod', reads: ['qualifiedDividendPct'], name: T('Qualified dividends', 'Квалифицированные дивиденды'), tip: T('Share of the dividend taxed at the lower rate', 'Доля дивиденда с пониженной ставкой налога'), levels: levelsText(lvQual) },
  { id: 'eRule72', group: 'etfReturn', reads: ['cagr5y', 'cagr3y', 'tr1y'], name: T('Years to double (rule of 72, longest of 5Y, 3Y, 1Y)', 'Лет до удвоения (правило 72, самый длинный из 5, 3, 1 года)'), tip: T('72 divided by the yearly total return of the longest horizon available: 5 years, else 3, else 1', '72 делить на годовую полную доходность самого длинного доступного горизонта: 5 лет, иначе 3, иначе 1'), levels: levelsText(lvR72) },
  { id: 'eVsSpy', group: 'etfReturn', reads: ['vsSpy1y', 'vsSpy3y', 'vsSpy5y'], name: T('vs SPY (1Y, 3Y, 5Y)', 'Против SPY (1, 3, 5 лет)'), tip: T('Horizons of 1, 3 and 5 years won minus lost against SPY (tie band 0.25 points)', 'Горизонтов выиграно минус проиграно у SPY (ничья в пределах 0.25 п.п.)') },
  { id: 'eVsQqq', group: 'etfReturn', reads: ['vsQqq1y', 'vsQqq3y', 'vsQqq5y'], name: T('vs QQQ (1Y, 3Y, 5Y)', 'Против QQQ (1, 3, 5 лет)'), tip: T('Horizons of 1, 3 and 5 years won minus lost against QQQ (tie band 0.25 points)', 'Горизонтов выиграно минус проиграно у QQQ (ничья в пределах 0.25 п.п.)') },
  { id: 'eNavErosion', group: 'etfIncome', reads: ['perf5y', 'perf3y', 'perf1y'], name: T('NAV erosion (longest of 5Y, 3Y, 1Y)', 'Эрозия NAV (самый длинный из 5, 3, 1 года)'), tip: T('Yearly price return of an income fund over the longest horizon available (5 years, else 3, else 1); below -2 is a stop', 'Годовая доходность цены фонда дохода; ниже -2 это стоп'), levels: levelsText(lvNav) },
  { id: 'eDivGrowth', group: 'etfIncome', reads: ['dividendGrowth5y', 'dividendGrowth3y'], name: T('Dividend growth (5Y, else 3Y)', 'Рост дивиденда (5 лет, иначе 3 года)'), tip: T('Yearly dividend growth over 5 years, else 3, funds with a yield of 1 or more', 'Годовой рост дивиденда, фонды с доходностью от 1'), levels: levelsText(lvEDiv) },
  { id: 'eStreak', group: 'etfIncome', reads: ['dividendStreak'], name: T('Dividend streak (years in a row)', 'Серия роста дивиденда (лет подряд)'), tip: T('Complete calendar years of increases in a row', 'Полных календарных лет подряд с ростом'), levels: levelsText(lvEStreak) },
  { id: 'eNoCut10Y', group: 'etfIncome', reads: ['dividendCut10y'], name: T('No dividend cut (10Y)', 'Без снижения дивиденда (10 лет)'), tip: T('No cut in 10 years', 'Без снижения за 10 лет') },
  { id: 'eCost', group: 'etfCostRisk', reads: ['terValue'], name: T('Expense ratio', 'Комиссия'), tip: T('Net expense ratio, lower is better', 'Чистая комиссия, меньше - лучше'), levels: levelsText(lvCost) },
  { id: 'eDrawdown', group: 'etfCostRisk', reads: ['maxDrawdown5y', 'maxDrawdown3y', 'maxDrawdown1y'], name: T('Max drawdown (longest of 5Y, 3Y, 1Y)', 'Максимальная просадка (самый длинный из 5, 3, 1 года)'), tip: T('Worst fall of the longest horizon available (5 years, else 3, else 1), smaller is better', 'Худшее падение самого длинного горизонта, меньше - лучше'), levels: levelsText(lvDD) },
];
export const ETF_DEFS: CriterionDef[] = ETF_DEF_LIST.map((d) => ({ ...d, icon: CRITERION_ICONS[d.id] }));

export function derivedEtf(input: EtfInput): Record<string, number | null> {
  const m = input.metrics;
  const d: Record<string, number | null> = {};
  const c5 = num(m.cagr5y), c3 = num(m.cagr3y), t1 = num(m.tr1y);
  d.trCagr = c5 ?? c3 ?? t1;
  d.trHorizon = c5 !== null ? 5 : c3 !== null ? 3 : t1 !== null ? 1 : null;
  d.yearsToDouble = d.trCagr !== null && d.trCagr > 0 ? 72 / d.trCagr : null;
  const p = [['perf5y', 5], ['perf3y', 3], ['perf1y', 1]] as const;
  d.priceCagr = null; d.priceHorizon = null;
  for (const [k, y] of p) {
    const v = num(m[k]);
    if (v !== null && 1 + v / 100 > 0) { d.priceCagr = (Math.pow(1 + v / 100, 1 / y) - 1) * 100; d.priceHorizon = y; break; }
  }
  d.ddHorizon = num(m.maxDrawdown5y) !== null ? 5 : num(m.maxDrawdown3y) !== null ? 3 : num(m.maxDrawdown1y) !== null ? 1 : null;
  d.drawdown = num(m.maxDrawdown5y) ?? num(m.maxDrawdown3y) ?? num(m.maxDrawdown1y);
  return d;
}

export function scoreEtf(input: EtfInput, config: Config): Result {
  const m = input.metrics;
  const d = derivedEtf(input);
  const defOf = (id: string) => ETF_DEFS.find((x) => x.id === id) as CriterionDef;
  const J = (id: string, score: Score, na: Judged['na'], value: Judged['value'], why: Text2): Judged => ({ id, group: defOf(id).group, score, na, value, why });
  const nd = (id: string) => J(id, null, 'no-data', null, T(`${defOf(id).name.en}: no data`, `${defOf(id).name.ru}: нет данных`));
  const na = (id: string, en: string, ru: string) => J(id, null, 'not-applicable', null, T(`${defOf(id).name.en}: not applicable, ${en}`, `${defOf(id).name.ru}: неприменимо, ${ru}`));
  const criteria: Judged[] = [];
  const yld = num(m.dividendYield);
  // eMethod
  if (!input.methodClass) criteria.push(nd('eMethod'));
  else if (!(input.methodClass in ETF_METHOD_SCORE)) criteria.push(na('eMethod', `class ${input.methodClass}`, `класс ${input.methodClass}`));
  else { const s = ETF_METHOD_SCORE[input.methodClass]; criteria.push(J('eMethod', s, null, input.methodClass, T(`Methodology class ${input.methodClass}: ${sg(s)}`, `Класс методологии ${input.methodClass}: ${sg(s)}`))); }
  // eTax
  if (input.taxForm === 'k1') criteria.push(J('eTax', -3, null, 'k1', T('Tax form K-1: bad (-3) and a stop', 'Налоговая форма K-1: плохо (-3) и стоп')));
  else if (input.taxForm === '1099' && input.taxVerified) criteria.push(J('eTax', 1, null, '1099', T('Tax form 1099 (verified): good (+1)', 'Налоговая форма 1099 (подтверждена): хорошо (+1)')));
  else criteria.push(J('eTax', null, 'no-data', null, T('Tax form unverified', 'Налоговая форма не проверена')));
  // eQualified
  const q = input.qualifiedDividendPct;
  if (q === null) criteria.push(nd('eQualified'));
  else { const s = step(q, lvQual) as number; criteria.push(J('eQualified', s, null, q, explain(defOf('eQualified').name, q, s, lvQual, T(input.qualifiedBasis === 'official' ? 'official value' : 'class estimate', input.qualifiedBasis === 'official' ? 'официальное значение' : 'оценка по классу')))); }
  // eRule72
  if (d.trCagr === null) criteria.push(nd('eRule72'));
  else {
    const s = step(d.trCagr, lvR72) as number;
    const yrs = d.yearsToDouble === null ? 'never' : `${f(d.yearsToDouble)} years`;
    const e = explain(defOf('eRule72').name, d.trCagr, s, lvR72, T(`${yrs} to double, ${d.trHorizon} year horizon`, `${d.yearsToDouble === null ? 'не удвоится' : f(d.yearsToDouble) + ' лет до удвоения'}, горизонт ${d.trHorizon} л.`));
    criteria.push(J('eRule72', s, null, d.trCagr, e));
  }
  // eVsSpy, eVsQqq
  for (const [id, key, label] of [['eVsSpy', 'vsSpy', 'SPY'], ['eVsQqq', 'vsQqq', 'QQQ']] as const) {
    const vals = ([1, 3, 5] as const).map((y) => ({ y, v: num(m[`${key}${y}y`]) })).filter((x) => x.v !== null) as Array<{ y: number; v: number }>;
    if (!vals.length) { criteria.push(nd(id)); continue; }
    const wins = vals.filter((x) => x.v > 0.25).length, losses = vals.filter((x) => x.v < -0.25).length;
    const s = wins - losses;
    const w = word(s) as Word;
    const txt = vals.map((x) => `${x.y}Y ${f(x.v)}`).join(', ');
    criteria.push(J(id, s, null, s, T(`vs ${label}: ${txt} (${wins} won, ${losses} lost): ${w} (${sg(s)})`, `против ${label}: ${txt} (${wins} выиграно, ${losses} проиграно): ${WORDS_RU[w]} (${sg(s)})`)));
  }
  // eNavErosion
  const income = input.methodClass === 'covered-call' || (yld !== null && yld >= 6);
  if (!income) criteria.push(na('eNavErosion', 'not an income fund', 'не фонд дохода'));
  else if (d.priceCagr === null) criteria.push(nd('eNavErosion'));
  else {
    const s = step(d.priceCagr, lvNav) as number;
    const tc = d.trCagr !== null && d.trHorizon === d.priceHorizon ? ` ; total return ${f(d.trCagr)} minus price ${f(d.priceCagr)}` : '';
    const e = explain(T('Price return a year', 'Доходность цены в год'), d.priceCagr, s, lvNav, T(`${d.priceHorizon} year horizon${tc}`, `горизонт ${d.priceHorizon} л.`));
    criteria.push(J('eNavErosion', s, null, d.priceCagr, e));
  }
  // eDivGrowth
  if (yld === null || yld < 1) criteria.push(na('eDivGrowth', 'yield below 1', 'доходность ниже 1'));
  else {
    const g = num(m.dividendGrowth5y) ?? num(m.dividendGrowth3y);
    if (g === null) criteria.push(nd('eDivGrowth'));
    else { const s = step(g, lvEDiv) as number; criteria.push(J('eDivGrowth', s, null, g, explain(defOf('eDivGrowth').name, g, s, lvEDiv))); }
  }
  // eStreak, eNoCut10Y
  const st = num(m.dividendStreak);
  if (st === null) criteria.push(nd('eStreak'));
  else { const s = step(st, lvEStreak) as number; criteria.push(J('eStreak', s, null, st, explain(defOf('eStreak').name, st, s, lvEStreak))); }
  if (typeof m.dividendCut10y !== 'boolean') criteria.push(nd('eNoCut10Y'));
  else criteria.push(m.dividendCut10y ? J('eNoCut10Y', -1, null, true, T('Dividend was cut in 10 years: weak (-1)', 'Дивиденд снижали за 10 лет: слабо (-1)')) : J('eNoCut10Y', 1, null, false, T('No dividend cut in 10 years: good (+1)', 'Без снижения дивиденда за 10 лет: хорошо (+1)')));
  // eCost
  if (input.terValue === null) criteria.push(nd('eCost'));
  else { const s = step(input.terValue, lvCost) as number; criteria.push(J('eCost', s, null, input.terValue, explain(defOf('eCost').name, input.terValue, s, lvCost))); }
  // eDrawdown
  if (d.drawdown === null) criteria.push(nd('eDrawdown'));
  else { const s = step(d.drawdown, lvDD) as number; criteria.push(J('eDrawdown', s, null, d.drawdown, explain(T(`Max drawdown ${d.ddHorizon}Y`, `Макс. просадка ${d.ddHorizon}л`), d.drawdown, s, lvDD))); }

  const stops: Result['stops'] = [];
  const off = config.stopsOff ?? [];
  if (input.taxForm === 'k1' && !off.includes('stopK1')) stops.push({ id: 'stopK1', why: T('tax form K-1', 'налоговая форма K-1') });
  if (income && d.priceCagr !== null && d.priceCagr < -2 && !off.includes('stopNavErosion'))
    stops.push({ id: 'stopNavErosion', why: T(`income fund with a price return of ${f(d.priceCagr)}% a year (${d.priceHorizon} year horizon)`, `фонд дохода с доходностью цены ${f(d.priceCagr)}% в год (горизонт ${d.priceHorizon} л.)`) });
  return { criteria, groups: groupsOf(criteria, ETF_GROUPS), tags: [], stops, derived: d, btype: 'etf' };
}

// ---- the values a row carries into the screener (registry ids), the defaults of the page ----

/** The default rules, the ones criteria.json is published with (owner 2026-12-27: dividend cut in 5 years, Balanced compounder 1.8 to 3%); nothing is switched off by default. The page changes them per browser with buy-settings.ts */
export const BUY_CONFIG: Config & BuyRules = {
  roicHurdle: 9, chowderHurdle: 12, chowderHurdleUtilitiesTelecom: 8, minMarketCap: 2e9, topN: 50,
  rankWeights: Object.fromEntries(STOCK_GROUPS.map((g) => [g, 1])), noData: 'fail', cutYears: 5, expensivePct: 90,
  trapYield: 6, trapFall: 20, trapVsAvg: 1.3, outpaceGap: 5, outpacePayout: 60, marginFall: 1, payoutMax: 100, fcfNegativeYears: 2,
  balancedYieldMin: 1.8, balancedYieldMax: 3, balancedFcfVolatility: 35, balancedCover: 0,
};
/** Ids renamed on 2026-12-27 with their window (10 -> 5 years): the page renames them in saved filters, columns and own presets, criteria.json keeps the old criterion column */
export const RENAMED_BUY_IDS: Record<string, string> = { cNoCut10Y: 'cNoCut5Y', balancedCompounder10Y: 'balancedCompounder5Y' };
/** Renames the ids in a saved JSON text; only whole quoted names, so a title or a note keeps its words */
export const renameBuyIds = (json: string): string => Object.keys(RENAMED_BUY_IDS).reduce((text, id) => text.split(`"${id}"`).join(`"${RENAMED_BUY_IDS[id]}"`), json);
/** Owner-tagged market structure, `{ "V": "duopoly" }`; empty until the owner tags (plan 3.7, question Q11: a constant, not a file) */
export const MOAT_TAGS: Record<string, string> = {};
/** Owner-tagged credit ratings, `{ "V": "AA-" }`; empty until the owner tags, cCreditRating stays "no data" meanwhile */
export const CREDIT_RATINGS: Record<string, string> = {};
/** The default rank terms of plan 2.6: the seven group sums, weight 1 each */
export const DEFAULT_RANK_TERMS: Array<{ metric: string; weight: number }> = STOCK_GROUPS.map((g) => ({ metric: `${g}Sum`, weight: 1 }));
export const BUY_CRITERION_IDS: string[] = STOCK_DEFS.map((d) => d.id);
export const COMPOUNDER_CRITERION_IDS: string[] = COMPOUNDER_DEFS.map((d) => d.id);
export const BUY_SUM_IDS: string[] = STOCK_GROUPS.map((g) => `${g}Sum`);
export const BUY_DERIVED_IDS = ['payoutForType', 'fcfPerShareGrowth5y', 'divVsFcfGap5y', 'chowder5y', 'chowderMargin5y'];
/** The base presets that belong to the buy criteria (screener/presets/<id>.json); criteria.json carries them for accounts */
export const BUY_PRESET_IDS = ['balanced-compounder', 'capital-accelerator', 'safe-dividend-no-yield-trap', 'cheap-quality-entry', 'compounder-quality', 'compounder-buyable'];
export const BUY_TAG_IDS = ['yieldTrap1Y5Y', 'balancedCompounder5Y', 'capitalAccelerator10Y', 'moatProxy3Y'];
/** Every id of `metrics` that scoreStock adds to a stock row (the registry has an entry for each) */
export const BUY_METRIC_IDS: string[] = [...BUY_CRITERION_IDS, ...BUY_SUM_IDS, ...BUY_DERIVED_IDS, ...BUY_TAG_IDS, 'buyRank', 'buyStops', 'redFlagCount', 'redFlags'];
/** Owner 2026-12-11: no overall total score. The rank and the group sums are columns the owner can switch on; they are hidden by default and no preset, filter or stop uses them */
export const BUY_HIDDEN_BY_DEFAULT: string[] = ['buyRank', 'redFlagCount', 'redFlags', ...BUY_SUM_IDS];

/** The rank of plan 2.6: the sum of the group sums times their weights (1 each by default), an empty group counts 0 */
export const buyRankOf = (r: Result, weights: Record<string, number> = {}): number => Math.round(r.groups.reduce((a, g) => a + (g.sum ?? 0) * (weights[g.id] ?? 1), 0) * 100) / 100;

/** The criteria with an integer of -1 or lower, worst first (ties in criteria order); not applicable and no data are not counted */
export function redFlagsOf(r: Result): Judged[] {
  return r.criteria.filter((j) => j.score !== null && j.score <= -1).sort((a, b) => (a.score as number) - (b.score as number));
}

/** "P/E -3, PEG -2": the red flags worst first, the names through the caller (English text for the column value, `pick` for the page) */
export function redFlagsText(flags: Judged[], name: (j: Judged) => string): string {
  return flags.map((j) => `${name(j)} ${j.score}`).join(', ');
}

/** The metrics a stock row gets: criterion integers (null = no data or not applicable), group sums, derived values, tags as booleans, rank and the number of active stops. `withCompounder` adds the nine compounder integers (the gate and compounders-scores read them; the screener row adapter leaves them out and the page merges the published part levels of compounders-scores instead, src/core/screener/compounders.ts) */
export function buyMetrics(r: Result, withCompounder = true, config: Config = BUY_CONFIG): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  r.criteria.forEach((j) => { out[j.id] = j.score; });
  if (withCompounder) (r.compounder ?? []).forEach((j) => { out[j.id] = j.score; });
  r.groups.forEach((g) => { out[`${g.id}Sum`] = g.sum; });
  BUY_DERIVED_IDS.forEach((id) => { out[id] = r.derived[id] ?? null; });
  BUY_TAG_IDS.forEach((id) => { out[id] = r.tags.indexOf(id) >= 0; });
  out.buyRank = buyRankOf(r, config.rankWeights);
  out.buyStops = r.stops.length;
  const flags = redFlagsOf(r);
  out.redFlagCount = flags.length;
  out.redFlags = redFlagsText(flags, (j) => { const d = STOCK_DEFS.filter((x) => x.id === j.id)[0]; return d ? `${d.icon} ${d.name.en}` : j.id; });
  return out;
}

/** The scoring of one stock row of the feed: its `metrics` and the owner's tags (no company file: the Yahoo EV/EBITDA and the annual rows are phase S2) */
export function scoreStockRow(ticker: string, sector: string | null, industry: string | null, metrics: Record<string, unknown>, config: Config = BUY_CONFIG): Result {
  return scoreStock({ ticker, sector, industry, metrics, moat: MOAT_TAGS[ticker] ?? null }, config);
}
