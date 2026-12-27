/// <reference types="bun" />
/**
 * @file The column registry of the stocks table and the types of its columns
 */
import { metricGroup, REGISTRY } from '../core/metrics';
import { isReitIndustry, businessType, dilutionFlags, BUSINESS_RULES, COMPOUNDER_VALUE_FIELDS } from '../core/screener';
import { COMPOUNDER_CRITERION_IDS, BUY_METRIC_IDS } from '../core/scoring/buy-criteria';
import { CellFormat, Col, GROWTH_NAMES, MARGIN_NAMES, BUY_FMT } from './constants';

function buildColumns(): Col[] {
  const cols: Col[] = [];
  const add = (key: string, label: string, group: string, fmt: CellFormat) => { cols.push({ key, label, group, fmt }); };
  // the five scores and the total score (src/core/scoring, plan stage 5): computed in the page, colored by the config thresholds
  add('statusScore', 'Total score', 'Scores', 'int');
  add('scoreCheap', 'Cheap', 'Scores', 'int');
  add('scoreQuality', 'Quality', 'Scores', 'int');
  add('scoreSafety', 'Safety', 'Scores', 'int');
  add('scoreDividend', 'Dividend', 'Scores', 'int');
  add('scoreEntry', 'Entry', 'Scores', 'int');
  add('pe', 'P/E', 'Valuation', 'x');
  add('forwardPe', 'Fwd P/E', 'Valuation', 'x');
  add('ps', 'P/S', 'Valuation', 'x');
  add('forwardPs', 'Fwd P/S', 'Valuation', 'x');
  add('pFcf', 'P/FCF', 'Valuation', 'x');
  add('evEbitda', 'EV/EBITDA', 'Valuation', 'x');
  add('fcfToEbitda', 'FCF/EBITDA', 'Valuation', 'pct');
  add('pb', 'P/B', 'Valuation', 'x');
  add('dividendYield', 'Dividend Yield', 'Dividends', 'pct');
  add('dividendGrowth', 'Div Growth 1Y', 'Dividends', 'pct');
  add('dividendGrowth3y', 'Div Growth 3Y', 'Dividends', 'pct');
  add('dividendGrowth5y', 'Div Growth 5Y', 'Dividends', 'pct');
  add('payoutRatio', 'Payout Ratio', 'Dividends', 'pct');
  add('fcfPayout', 'FCF Payout', 'Dividends', 'pct');
  add('quickRatio', 'Quick Ratio', 'Balance sheet', 'x');
  add('currentRatio', 'Current Ratio', 'Balance sheet', 'x');
  add('debtToEquity', 'D/E', 'Balance sheet', 'x');
  add('netDebtToEbitda', 'NetDebt/EBITDA', 'Balance sheet', 'x');
  add('roic', 'ROIC', 'Balance sheet', 'pct');
  [['Growth 1Y', '', '1Y'], ['Growth 3Y CAGR', '3y', '3Y'], ['Growth 5Y CAGR', '5y', '5Y']].forEach(([group, suffix, tag]) => {
    GROWTH_NAMES.forEach(([name, label]) => add(`${name}Growth${suffix}`, `${label} ${tag}`, group, 'pct'));
  });
  MARGIN_NAMES.forEach(([key, label]) => add(key, label, 'Margins', 'pct'));
  [['Margin change 1Y', '', '1Y'], ['Margin change 3Y', '3y', '3Y']].forEach(([group, suffix, tag]) => {
    MARGIN_NAMES.forEach(([key, label]) => {
      add(`${key}Delta${suffix.replace('y', 'y')}`, `${label.replace(' Margin', '')} Δ ${tag}`, group, 'pp');
    });
  });
  [['perf1d', '1D'], ['perf3d', '3D'], ['perf1w', '1W'], ['perfWtd', 'WTD'], ['perf2w', '2W'], ['perf20d', '20D'], ['perf1m', '1M'], ['perfMtd', 'MTD'], ['perf40d', '40D'], ['perf60d', '60D'],
    ['perf1q', '1Q'], ['perfQtd', 'QTD'], ['perf4m', '4M'], ['perf6m', '6M'], ['perf52w', '52W'],
    ['perfYtd', 'YTD'], ['perf1y', '1Y'], ['perf3y', '3Y'], ['perf5y', '5Y'], ['perf10y', '10Y']].forEach(([key, tag]) => {
    add(key, `Perf ${tag}`, 'Performance', 'pct');
  });
  [['ytd', 'YTD Return'], ['tr1y', 'TR 1Y'], ['tr3y', 'TR 3Y'], ['tr5y', 'TR 5Y'], ['tr10y', 'TR 10Y']].forEach(([key, label]) => {
    add(key, label, 'Total return', 'pct');
  });
  [['cagr3y', 'CAGR 3Y'], ['cagr5y', 'CAGR 5Y'], ['cagr10y', 'CAGR 10Y'], ['siAnn', 'SI Ann.']].forEach(([key, label]) => {
    add(key, label, 'Total return', 'pct');
  });
  add('enterpriseValue', 'EV', 'Market', 'money');
  add('beta', 'Beta', 'Market', 'x');
  add('range52w', '52W Range', 'Market', 'pct');
  add('week52High', '52W High', 'Market', 'price');
  add('week52Low', '52W Low', 'Market', 'price');
  // price and swing metrics (scripts/metrics/swing.ts): split-adjusted, not dividend-adjusted daily closes
  add('pctFrom52wHigh', 'From 52W High', 'Swings', 'pct');
  add('pctFromAth', 'From ATH', 'Swings', 'pct');
  add('athPrice', 'ATH', 'Swings', 'price');
  add('volatility1y', 'Volatility 1Y', 'Swings', 'pct');
  add('sigmaFromMean60d', 'Sigma 60D', 'Swings', 'x');
  add('high60d', '60D High', 'Swings', 'price');
  add('low60d', '60D Low', 'Swings', 'price');
  add('sharesOutstanding', 'Shares', 'Market', 'int');
  // every other registry metric of a stock is a column too (owner answers N8, N16, N23: no metric only in the screener; all visible):
  // label from the registry, texts and flags as text columns, dates as date columns
  const reg = (key: string, group: string, fmt: CellFormat, id = key) => {
    const def = REGISTRY.byId[id];
    add(key, def ? def.name.en : id, group, fmt);
  };
  [['revenueTtm', 'money'], ['netIncomeTtm', 'money'], ['fcfTtm', 'money'], ['peg', 'x'], ['pegHist', 'x'], ['pegGrowthSource', 'text'], ['forwardToTtmPe', 'x'],
    ['epsGrowthNextYearEst', 'pct'], ['epsGrowth5yEst', 'pct'], ['epsRevision30d', 'pct'], ['pePct5y', 'pct'], ['pFcfPct5y', 'pct'], ['fcfYield', 'pct'], ['fcfAfterSbcYield', 'pct'], ['pbExAoci', 'x'], ['pFfo', 'x'], ['netBuybackYield', 'pct'], ['shareholderYield', 'pct'], ['impliedGrowth', 'pct'], ['impliedGrowthGap', 'pp'], ['pTbv', 'x'], ['navPerShare', 'price'], ['pNav', 'x']].forEach(([key, fmt]) => reg(key, 'Valuation', fmt as CellFormat));
  [['roe', 'pct'], ['roa', 'pct'], ['operatingMargin', 'pct'], ['marginNote', 'text'], ['grossMarginSlope3y', 'pp'], ['operatingMarginSlope3y', 'pp'], ['cfoToNi', 'x'], ['fcfToNi', 'x'], ['niVolatility5y', 'pp'], ['fcfVolatility5y', 'pp'],
    ['capexToCfo', 'pct'], ['capexToRevenue', 'pct'], ['capexToRevenueDelta3y', 'pp'], ['epsNiGrowthGap3y', 'pp'], ['sharesChange3y', 'pct'], ['sharesChange5y', 'pct'], ['dilutionOkSector', 'text'], ['dilutionOkPerShare', 'text'], ['dilutionOkStrict', 'text'], ['ffoApprox', 'money'],
    ['sbcToFcf', 'pct'], ['sbcToRevenue', 'pct'], ['buybackToSbc', 'x'], ['acquisitionsToCfo3y', 'pct'], ['taxRate3y', 'pct'], ['roic3yTax', 'pct'], ['rotce', 'pct'], ['efficiencyRatio', 'pct']].forEach(([key, fmt]) => reg(key, 'Quality', fmt as CellFormat));
  [['interestCoverage', 'x'], ['interestCoverageNote', 'text'], ['cashRunwayMonths', 'int'], ['altmanZ', 'x'], ['altmanVariant', 'text'], ['piotroskiF', 'int'], ['fcfNegativeYears', 'int'],
    ['balanceYoyMaxChange', 'pct'], ['balanceYoyMaxLine', 'text'], ['leaseAdjNetDebtToEbitdar', 'x'], ['leasesToDebt', 'pct']].forEach(([key, fmt]) => reg(key, 'Safety', fmt as CellFormat));
  [['dividendRate', 'price'], ['oneOffDividends12M', 'price'], ['ffoPayoutApprox', 'pct'], ['yieldVsAvg5y', 'x'], ['dividendStreak', 'int'], ['dividendCut10y', 'text'], ['dividendCut5y', 'text'], ['dividendCutYearsAgo', 'int'], ['dividendYearsKnown', 'int'], ['dividendIrregular', 'text'], ['paymentsPerYear', 'int'], ['payFrequency', 'text']].forEach(([key, fmt]) => reg(key, 'Dividends', fmt as CellFormat));
  [['niGrowth3y', 'pct'], ['niGrowth5y', 'pct'], ['cfoGrowth3y', 'pct'], ['ffoGrowth3y', 'pct']].forEach(([key, fmt]) => reg(key, 'Growth', fmt as CellFormat));
  reg('athDateTs', 'Swings', 'date', 'athDate');
  reg('athBasis', 'Swings', 'text');
  reg('flagCount', 'Scores', 'int');
  [['isMine', 'text'], ['isAdr', 'text'], ['country', 'text'], ['isReit', 'text'], ['businessType', 'text'], ['ttmIsAnnual', 'text'], ['returnsBasis', 'text']].forEach(([key, fmt]) => reg(key, 'Data', fmt as CellFormat));
  BUY_METRIC_IDS.forEach(id => reg(id, 'Buy criteria', BUY_FMT[id] ?? 'int'));
  // the compounder measures and criteria of the data repo compounders-scores (plan compounder-tools S-C3), merged into the rows by loadCompounders
  const UNIT_FMT: Record<string, CellFormat> = { percent: 'pct', pp: 'pp', ratio: 'x', count: 'int' };
  const COMPOUNDER_COLUMN_GROUP: Record<string, string> = { valuation: 'Valuation', quality: 'Quality', growth: 'Growth' };
  COMPOUNDER_VALUE_FIELDS.forEach(id => {
    const def = REGISTRY.byId[id];
    const group = def ? COMPOUNDER_COLUMN_GROUP[metricGroup(def)] || 'Quality' : 'Quality';
    reg(id, group, (def && UNIT_FMT[def.unit]) || 'x');
  });
  COMPOUNDER_CRITERION_IDS.forEach(id => reg(id, 'Buy criteria', 'int'));
  add('basisCls', 'Source', 'Data', 'basis');
  add('fyTs', 'FY As Of', 'Data', 'date');
  add('ttmTs', 'TTM As Of', 'Data', 'date');
  add('perfTs', 'Return As Of', 'Data', 'date');
  return cols;
}

export const COLS: Col[] = buildColumns();
export const NUMERIC_KEYS = COLS.filter(col => col.fmt !== 'basis' && col.fmt !== 'date' && col.fmt !== 'text').map(col => col.key);
/** Date columns: the row value each shows (sorted and filtered by its timestamp in store.num) */
export const DATE_COLUMN_VALUE: Record<string, (row: any, metrics: any) => unknown> = {
  fyTs: row => row.fundamentalsAsOf, ttmTs: row => row.ttmAsOf, perfTs: (_row, metrics) => metrics.performanceAsOf, athDateTs: (_row, metrics) => metrics.athDate,
};
export const DATE_KEYS = COLS.filter(col => col.fmt === 'date').map(col => col.key);
export const TEXT_KEYS = COLS.filter(col => col.fmt === 'text').map(col => col.key);
/** The text a text column shows: booleans as Yes and No, row fields for isMine and isReit */
export function textColumnValue(key: string, row: any, metrics: any): string {
  const industry = typeof row.industry === 'string' ? row.industry : null;
  if (key === 'businessType') return BUSINESS_RULES[businessType(industry, metrics)].title.en; // shown through L() like the other texts
  if (key === 'dilutionOkSector' || key === 'dilutionOkPerShare' || key === 'dilutionOkStrict') {
    const flag = dilutionFlags(metrics, businessType(industry, metrics))[key];
    return flag === null ? '' : flag ? 'Yes' : 'No';
  }
  const value = key === 'isMine' ? row.isMine : key === 'isReit' ? (metrics.isReit ?? isReitIndustry(typeof row.industry === 'string' ? row.industry : null)) : metrics[key];
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

export function dateColumnText(key: string, row: any): string {
  const get = DATE_COLUMN_VALUE[key];
  const value = get ? get(row, row && row.metrics ? row.metrics : {}) : null;
  return typeof value === 'string' ? value : '';
}

export const STRING_SORT_KEYS = ['ticker', 'name', 'exchange', 'sector', 'industry'];
export const ASC_FIRST_KEYS = ['ticker', 'name', 'exchange', 'sector', 'industry', 'section', 'metric', 'kind'];

// ---- column filters of the catalog: column model, detected types, compiled expressions -------

export type CatalogColumn = { key: string; label: string; kind: 'text' | 'num' | 'basis' | 'date'; fmt: CellFormat | 'text' };
