/// <reference lib="esnext" />
/** Sections of the guide and the metric picker: every registry entry belongs to exactly one, in this order */
import { BUY_METRIC_IDS, COMPOUNDER_CRITERION_IDS } from '../scoring/buy-criteria';
import type { MetricDef, Text } from './types';

export type MetricGroup = 'valuation' | 'quality' | 'safety' | 'dividends' | 'growth' | 'price' | 'etf' | 'fields' | 'scores' | 'buy';

export const METRIC_GROUPS: ReadonlyArray<{ id: MetricGroup; title: Text }> = [
  { id: 'valuation', title: { en: 'Valuation', ru: 'Оценка' } },
  { id: 'quality', title: { en: 'Quality: returns, margins, cash', ru: 'Качество: доходность капитала, маржи, деньги' } },
  { id: 'safety', title: { en: 'Safety: liquidity, debt, risk', ru: 'Надёжность: ликвидность, долг, риск' } },
  { id: 'dividends', title: { en: 'Dividends', ru: 'Дивиденды' } },
  { id: 'growth', title: { en: 'Growth', ru: 'Рост' } },
  { id: 'price', title: { en: 'Price, returns and swings', ru: 'Цена, доходность и свинги' } },
  { id: 'etf', title: { en: 'ETF issuer data', ru: 'Данные эмитентов ETF' } },
  { id: 'fields', title: { en: 'Fields: ticker, type, sector, size', ru: 'Поля: тикер, тип, сектор, размер' } },
  { id: 'buy', title: { en: 'Buy criteria: integers -3 to +3, stops, rank', ru: 'Критерии покупки: целые от -3 до +3, стопы, ранг' } },
  { id: 'scores', title: { en: 'Scores, archetype, status and flags', ru: 'Оценки, архетип, статус и флаги' } },
];

const LISTS: Record<string, MetricGroup> = {};
const put = (group: MetricGroup, ids: string[]) => ids.forEach((id) => { LISTS[id] = group; });
put('valuation', ['marketCap', 'enterpriseValue', 'revenueTtm', 'netIncomeTtm', 'fcfTtm', 'sharesOutstanding', 'pe', 'forwardPe', 'ps', 'forwardPs', 'pFcf', 'evEbitda', 'pb', 'pTbv', 'pbExAoci', 'pFfo', 'navPerShare', 'pNav', 'peg', 'pegGrowthSource', 'pegHist', 'forwardToTtmPe', 'epsGrowthNextYearEst', 'epsGrowth5yEst', 'epsRevision30d', 'pePct5y', 'pFcfPct5y', 'peOwn', 'pFcfOwn', 'evEbit', 'evSales', 'pePct10y', 'peVsMedian10y', 'peExpensiveShare10y', 'peTrend10y', 'pFcfPct10y', 'pFcfVsMedian10y', 'pFcfExpensiveShare10y', 'pFcfTrend10y']);
put('quality', ['roic', 'roe', 'roa', 'rotce', 'efficiencyRatio', 'fcfToEbitda', 'operatingMargin', 'marginNote', 'grossMarginSlope3y', 'operatingMarginSlope3y', 'cfoToNi', 'fcfToNi', 'niVolatility5y', 'fcfVolatility5y', 'capexToCfo', 'capexToRevenue', 'capexToRevenueDelta3y', 'ffoApprox', 'capexToCfo5y', 'capexToRevenue5y', 'revenueWorstYear10y', 'revenueDownYears10y', 'ebitWorstYear10y', 'opMarginDelta5y', 'opMarginDelta10y', 'incrementalEbitMargin5y', 'grossMarginStdev10y', 'opMarginStdev10y', 'roce', 'roicMin10y', 'franchiseChecks10y']);
put('valuation', ['fcfYield', 'fcfAfterSbcYield', 'netBuybackYield', 'shareholderYield', 'impliedGrowth', 'impliedGrowthGap']);
put('safety', ['leaseAdjNetDebtToEbitdar', 'leasesToDebt']);
put('growth', ['revenueGrowth10y']);
put('quality', ['taxRate3y', 'roic3yTax', 'sbcToFcf', 'sbcToRevenue', 'buybackToSbc', 'acquisitionsToCfo3y']);
put('safety', ['currentRatio', 'quickRatio', 'debtToEquity', 'netDebtToEbitda', 'interestCoverage', 'interestCoverageNote', 'cashRunwayMonths', 'altmanZ', 'altmanVariant', 'piotroskiF', 'beta']);
put('dividends', ['dividendYield', 'dividendRate', 'oneOffDividends12M', 'payoutRatio', 'fcfPayout', 'ffoPayoutApprox', 'yieldVsAvg5y']);
put('quality', ['epsNiGrowthGap3y', 'sharesChange3y', 'sharesChange5y', 'dilutionOkStrict', 'dilutionOkPerShare', 'dilutionOkSector']);
put('safety', ['fcfNegativeYears', 'balanceYoyMaxChange', 'balanceYoyMaxLine']);
put('dividends', ['dividendStreak', 'dividendCut10y', 'dividendCut5y', 'dividendCutYearsAgo', 'dividendYearsKnown', 'dividendIrregular']);
// benchmark plan 4.4: the ETF benchmark metrics are price metrics (the etf fallback would take them), the payment and tax keys dividends
put('price', ['perfSi', 'maxDrawdown1y', 'maxDrawdown3y', 'maxDrawdown5y', 'maxDrawdown10y', 'benchmarkAsOf'].concat(...['Spy', 'Qqq'].map((b) => ['1y', '3y', '5y', '10y'].map((h) => `vs${b}${h}`).concat([`beta1y${b}`, `corr1y${b}`, `upCapture3y${b}`, `downCapture3y${b}`, `relStrength3m${b}`, `stressReturn${b}`, `stressBasis${b}`]))));
put('dividends', ['paymentsPerYear', 'payFrequency', 'qualifiedDividendPct', 'qualifiedDividendYear', 'qualifiedDividendBasis']);
put('fields', ['indexFamily', 'indexVariant', 'isGeared']);
put('buy', BUY_METRIC_IDS);
put('buy', COMPOUNDER_CRITERION_IDS);
put('scores', ['scoreCheap', 'scoreQuality', 'scoreSafety', 'scoreDividend', 'scoreEntry', 'statusScore', 'archetype', 'status', 'why', 'flags', 'flagCount']);
put('fields', ['ticker', 'type', 'sector', 'industry', 'isMine', 'size', 'isAdr', 'country', 'ttmIsAnnual', 'isReit', 'businessType']);

export function metricGroup(def: MetricDef): MetricGroup {
  const listed = LISTS[def.id];
  if (listed) return listed;
  if (/^dividendGrowth/.test(def.id)) return 'dividends';
  if (/Margin(Delta(3y)?)?$/.test(def.id)) return 'quality';
  if (/Growth(3y|5y)?$/.test(def.id)) return 'growth';
  if (def.appliesTo.length === 1 && def.appliesTo[0] === 'etf') return 'etf';
  return 'price';
}

/** The entries of each group in registry order */
export function groupMetrics(metrics: readonly MetricDef[]): Array<{ id: MetricGroup; title: Text; metrics: MetricDef[] }> {
  return METRIC_GROUPS.map((g) => ({ id: g.id, title: g.title, metrics: metrics.filter((m) => metricGroup(m) === g.id) }));
}
