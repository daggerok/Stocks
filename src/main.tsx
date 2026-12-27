/// <reference types="bun" />
import { format, getLocale, Params, pick, setLocale, showIn, t } from './core/i18n';
import { groupMetrics, isNumericMetric, MetricDef, metricGroup, REGISTRY } from './core/metrics';
import {
  createUniverse, normalizeTicker, ScreenerRow, isReitIndustry, stockRow, Universe, feedMineSet, businessType, dilutionFlags, isNotApplicable, notApplicableReason, BUSINESS_RULES,
  cleanTickers, groupName, groupsOf, peersKey, setGroup,
  COMPOUNDERS_ITEM, COMPOUNDERS_PARTS, COMPOUNDER_VALUE_FIELDS, CompoundersRows, compoundersRowsOf, mergeCompounders, presetReadsAny,
} from './core/screener';
import { expandIndex } from './core/screener/feed-index';
import { apiMode, dataBases, joinParts, loadDataset } from 'scores-core/loader';
import { createScreenerUi, iconButtonHtml, iconFileHtml, isUiIcon, numberInput, numberOrNull, screenerStorageKeys, uiIcon } from './core/screener-ui';
import { countFilters } from './core/clear-filters/count';
import { ClearFiltersPill, createClearFiltersPill } from './core/clear-filters/pill';
import { groupStates, hiddenForSet, isSetActive, MenuColumn, OwnSet, ownSetsFile, parseOwnSets, READY_SETS, removeOwnSet, saveOwnSet, SET_NAME_MAX, shownColumns, toggleGroup, withoutOldDefault } from './core/columns/sets';
import { CONTROL_TIPS } from './core/controls/tips';
import { KEYS_ATTR, trackKeys } from './core/focus/keys';
import { gridTip } from './core/metrics/grid-tips';
import { oldValuationDate } from './core/metrics/valuation-date';
import { columnTip, tipText } from './core/metrics/tips';
import { focusOpener, holdTableScroll, isPhone, setupPhoneMenu } from './core/phone-menu/phone-menu';
import { phoneTableHeight } from './core/phone-menu/rules';
import { createSimilarContext, filterFromX, SIMILAR_CONFIG_URL, SimilarConfig, SimilarContext, SimilarResult, similarTo, validateSimilarConfig } from './core/similar';
import {
  cents, dcf, DCF_DOC_FULL_VERSION, DCF_DOC_SCHEMA_VERSION, DCF_GAP_PCT, DCF_SBC_WARN_PCT, DcfDoc, dcfDocText, DcfEdit, DcfFeedInputs, DcfFields, dcfFieldsOf, DcfInput, dcfInputsFromMeta, DcfNumberField, dcfOwnNumbers, DcfResult, editDcfDoc, EPS_SOURCES, FCF_SOURCES, impliedGrowthOfFeed, REVERSE_DCF_MAX, REVERSE_DCF_MIN, EpsSource, marginOfSafety, parseDcfDoc, SCENARIO_NAMES, scenarioInput, valueGap,
} from './core/dcf';
import {
  indexFiles, recordState, RESEARCH_KINDS, RESEARCH_SCHEMA_VERSION, researchFileName, ResearchKind,
} from './core/research';
import { activeAnchor, EDGE, EDGE_START, EdgePull, edgeTouch, edgeWheel, embedGo, embedMessage, embedScroll, embedSwitches, fundHost, fundSet, FundSet, FundSwitches, switchesBy, embedTicker, embedState, EmbedState, embedTabs, FUNDAMENTALS_INDEX, FUNDAMENTALS_ORIGIN, fundamentalsTickers, hostAllowed, peerRow, peerTickers, readFundamentalsMessage, readHostMessage, splitUnit, STATEMENT_TABS, StatementTab, hasPayouts, historyPages, PRICE_PERIODS, PricePeriod, PricePoint, pricePoints, sectionOf, SectionId, shownIntervals, shownSections, STATEMENTS_VIEWS, StatementsSource, statementsSource, statementsView, StatementsView, tickerLink, toggleInterval, TvInterval, TV_INTERVALS, tvChartUrl, tvIntervals, tvSymbols } from './core/ticker';
import { pageTip, segHtml } from './core/ticker-page/html';
import { payoutsHtml } from './core/ticker-page/dividends';
import { feedStatementsHtml, hasStatements, viewSwitchHtml } from './core/ticker-page/statements';
import { createTvView } from './core/ticker-page/tv-view';
import { closeZoom, restoreZoom, toggleZoom } from './core/ticker-page/zoom';
import { tickersText } from './core/export/tickers';
import {
  archetypeText, computeScoring, flagTexts, RowScoring, SCORE_IDS, SCORE_METRICS, SCORING_CONFIG_URL, ScoringConfig, ScoringResult, statusText,
  totalScoreText, validateScoringConfig, whyText, withScoreMetrics,
  AppliedScores, applyScoresSnapshot, parseScoresSnapshot, presetHash, SCORES_FILE, ScoresSnapshot, snapshotPresetResult, stocksScoresKey,
} from './core/scoring';
import {
  BUY_CRITERION_IDS, COMPOUNDER_CRITERION_IDS, BUY_METRIC_IDS, BUY_SUM_IDS, groupWord, GROUP_TITLES, Judged, redFlagsOf, redFlagsText, scoreStockRow, STOCK_DEFS, STOCK_GROUPS, STOP_ICONS, STOP_TITLES,
  renameBuyIds,
} from './core/scoring/buy-criteria';
import {
  blockFields, buyConfigOf, isCriterion, labelRules, parseRules, presetWithRules, ruleBlocks, RuleField, RuleValues, scoringConfigOf, withoutBlock, withRule,
} from './core/scoring/buy-settings';
import { readRule, settingsGuideHtml, settingsHtml, syncSettings } from './core/scoring/buy-settings-view';
import { filterSignals, parseSignals, signalDates, signalNames, SIGNAL_TYPES, SignalsDoc, signalText, signalTypeName, SIGNALS_FILE } from './core/signals';
import {
  anchorMonths, axisTicks, barPct, checkDoc, Choices, colorOf, COMPARE_COLOR, columnsAfterClose, deepestFallAt, drawdownAt, effectiveChoices, nextRung, LOOKBACK_PALETTE, parseColors, historySeries, HistoryPoint, ladderOf, membersTickers, MembersFilter, pageModel, PageModel, parseChoices, parseMembersFilter, presetHidden, QuarterGap, quarterGapOf,
  Row, SECTORS_FILE, SectorsDoc, Split, toggleLookback,
} from './core/sectors';

/**
 * @file Stocks Application
 * One page over the static stock feed (api/stocks/**) generated by
 * scripts/update-data.ts: a searchable catalog of Nasdaq, NYSE and Cboe stocks
 * with valuation, dividend, balance sheet, growth, margin and return columns,
 * a Watchlist of the stocks you tick, and per-stock detail tabs (Overview,
 * Fundamentals, Dividends, History). Same look, feel and interaction model as
 * the ETFs apps. No build step, no bundler.
 *
 * Babel standalone note: the inline pipeline strips type annotations, but it
 * does not accept every TypeScript-only expression. Follow the sibling dev
 * style: plain `byId()` instead of DOM casts, no `as` casts, no non-null
 * `!`, no interfaces or enums.
 */

// =========================================================================
// 1. Types, constants, column registry & tooltips
// =========================================================================

type ActiveTab = string;
type SortDirection = 'asc' | 'desc';
type TabInfo = { id: ActiveTab; label: string; count: number | string; disabled?: boolean };
type CellFormat = 'pct' | 'x' | 'pp' | 'money' | 'price' | 'int' | 'basis' | 'date' | 'text';
type Col = { key: string; label: string; group: string; fmt: CellFormat };

const DASH = '–'; // placeholder for null / unavailable values, never 0
const THEME_KEY = 'stocks-theme';
// Embed mode (accounts' Fundamentals window, owner 2026-12-01: "make Stocks ticker page embed mode for the fundamentals
// window"): ?embed=1 with #ticker=<T> shows only the ticker page over the whole frame, which never closes (the window
// around it has its own ✕); ?theme=dark|light is its theme and ?lang=en|ru its language (owner 2026-12-02: "why we see
// russian lang on opened modal when our lang is en?"), the saved theme and language are not changed
const PAGE_QUERY = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const EMBED = PAGE_QUERY.get('embed') === '1';
/** inside accounts' deck: the Stocks page may send its parent back to the Chart (?chart=1) */
const CHART_HOST = EMBED && PAGE_QUERY.get('chart') === '1';
if (EMBED && PAGE_QUERY.get('lang')) showIn(PAGE_QUERY.get('lang') ?? '');
const SCORE_SETTINGS_KEY = 'stocks-score-settings'; // the user's own rules of the buy criteria and the scores, only values that differ from the defaults; Clear resets them
const SELECTED_KEY = 'stocks-selected';
const BLACKLIST_KEY = 'stocks-blacklisted';
const CLEAR_CHOICES_KEY = 'stocks-clear-choices'; // what the Clear dialog had ticked at the last OK (not reset by Clear itself)
const ACTIVE_KEY = 'stocks-active';
const FILTERS_KEY = 'stocks-tab-filters';
const SORTS_KEY = 'stocks-tab-sorts';
const SITE_STATE_KEY = 'stocks-site-state';
const VIEW_FILTERS_KEY = 'stocks-view-filters';
const COLUMN_FILTERS_KEY = 'stocks-column-filters';
const COLUMN_TYPES_KEY = 'stocks-column-types';
const SHOW_FILTERS_KEY = 'stocks-show-filters';
const STICKY_RANK_KEY = 'stocks-sticky-rank';
const SCREENER_STORAGE_PREFIX = 'stocks';
// stocks-screener (chosen chips and edits: Clear resets it), stocks-screener-variants (horizons) and stocks-screener-pickers (chip choices: Clear resets them),
// stocks-own-presets and stocks-peers (data: Clear keeps them); written by the screener panel of src/core/screener-ui
const SCREENER_KEYS = screenerStorageKeys(SCREENER_STORAGE_PREFIX);
const SIMILAR_KEY = 'stocks-similar'; // the metric group and own set of Similar to X (a convenience: Clear keeps it)
const SECTORS_VIEW_KEY = 'stocks-sectors-view'; // choices of the Sectors page (periods, date, two dates, sort, chart); Clear resets them
const SECTORS_COLORS_KEY = 'stocks-sectors-colors'; // the colors the owner picked for the lookback bars of the Sectors page; Clear resets them
const MEMBERS_FILTER_KEY = 'stocks-members-filter'; // the members filter of the table set from the Sectors page; Clear resets it
const COLUMN_SETS_KEY = 'stocks-column-sets'; // the own sets of the Columns menu; Clear removes them
const RESEARCH_KEY = 'stocks-research'; // DCF inputs saved in this browser (data: Clear keeps them)
const TICKER_PAGE_KEY = 'stocks-ticker-page'; // choices of the ticker page: chart intervals, charts or table of the statements, period of the price history
const DCF_KEY = 'stocks-dcf'; // DCF inputs of the first ticker page version, moved into the research data (kind dcf) on load
const FILTER_DEBOUNCE_MS = 250;
const SEARCH_DEBOUNCE_MS = 200;
const FONT_WAIT_MS = 2500; // longest the first render waits for the web font
const RESTORE_WAIT_MS = 3000; // longest the spinner waits for a saved view to be put back
const LOCAL_BASE = './api/stocks/';
const REMOTE_BASE = 'https://daggerok.github.io/Stocks/api/stocks/';
const INDEX_TIMEOUT_MS = 30000;
const FETCH_TIMEOUT_MS = 30000; // meta.json and history pages (headers and body)
const CATALOG_WINDOW = 60; // catalog rows in the DOM at least (more on a tall viewport, see catalogWindowRows and the window block above catalogSpacerHtml)
const CATALOG_MARGIN = 20; // rows between the viewport and an end of the window at which the window moves
const CATALOG_STEP = 20; // the window moves in whole steps of this many rows
const DEFAULT_STALE_DAYS = 10;
const IDB_NAME = 'stocks';
const IDB_STORE = 'indexes';
const DAY_MS = 86400000;

const DETAIL_TABS: Array<{ key: string; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'fundamentals', label: 'Fundamentals' },
  { key: 'dividends', label: 'Dividends' },
  { key: 'history', label: 'History' },
];

const NUMERIC_HISTORY_HEADERS = ['Close', 'Adj Close', 'Volume'];

const GROWTH_NAMES: Array<[string, string]> = [
  ['revenue', 'Revenue'],
  ['eps', 'EPS'],
  ['fcf', 'FCF'],
  ['ebitda', 'EBITDA'],
  ['capex', 'CapEx'],
  ['assets', 'Assets'],
  ['debt', 'Debt'],
];
const MARGIN_NAMES: Array<[string, string]> = [
  ['netMargin', 'Net Margin'],
  ['grossMargin', 'Gross Margin'],
  ['ebitdaMargin', 'EBITDA Margin'],
  ['fcfMargin', 'FCF Margin'],
];

// the buy criteria (src/core/scoring/buy-criteria.ts): integers, group sums, derived values and flags, computed per row by stockRow
const BUY_FMT: Record<string, CellFormat> = {
  payoutForType: 'pct', fcfPerShareGrowth5y: 'pct', divVsFcfGap5y: 'pp', chowder5y: 'pp', chowderMargin5y: 'pp',
  redFlags: 'text', yieldTrap1Y5Y: 'text', balancedCompounder5Y: 'text', capitalAccelerator10Y: 'text', moatProxy3Y: 'text',
};
/** Columns that show a signed integer, green above 0 and red below it */
const BUY_SIGNED_KEYS: string[] = BUY_CRITERION_IDS.concat(BUY_SUM_IDS, ['buyRank'], COMPOUNDER_CRITERION_IDS);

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

const COLS: Col[] = buildColumns();
const NUMERIC_KEYS = COLS.filter(col => col.fmt !== 'basis' && col.fmt !== 'date' && col.fmt !== 'text').map(col => col.key);
/** Date columns: the row value each shows (sorted and filtered by its timestamp in store.num) */
const DATE_COLUMN_VALUE: Record<string, (row: any, metrics: any) => unknown> = {
  fyTs: row => row.fundamentalsAsOf, ttmTs: row => row.ttmAsOf, perfTs: (_row, metrics) => metrics.performanceAsOf, athDateTs: (_row, metrics) => metrics.athDate,
};
const DATE_KEYS = COLS.filter(col => col.fmt === 'date').map(col => col.key);
const TEXT_KEYS = COLS.filter(col => col.fmt === 'text').map(col => col.key);
/** The text a text column shows: booleans as Yes and No, row fields for isMine and isReit */
function textColumnValue(key: string, row: any, metrics: any): string {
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
function dateColumnText(key: string, row: any): string {
  const get = DATE_COLUMN_VALUE[key];
  const value = get ? get(row, row && row.metrics ? row.metrics : {}) : null;
  return typeof value === 'string' ? value : '';
}
const STRING_SORT_KEYS = ['ticker', 'name', 'exchange', 'sector', 'industry'];
const ASC_FIRST_KEYS = ['ticker', 'name', 'exchange', 'sector', 'industry', 'section', 'metric', 'kind'];


// =========================================================================
// 2. DOM references, application state & compact catalog store
// =========================================================================

function byId(id: string): any {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}

const el = {
  themeToggle: byId('theme-toggle'),
  tickerCount: byId('ticker-count'),
  subtitle: byId('app-subtitle'),
  loadWarning: byId('load-warning'),
  searchInput: byId('search-input'),
  searchClearBtn: byId('search-clear-btn'),
  searchSuggest: byId('search-suggest'),
  tabsBar: byId('tabs-bar'),
  selectedTabsPanel: byId('selected-tabs-panel'),
  selectedTabsBar: byId('selected-tabs-bar'),
  copyBtn: byId('copy-btn'),
  exportCsvBtn: byId('export-csv-btn'),
  exportTxtBtn: byId('export-txt-btn'),
  resetBtn: byId('reset-btn'),
  blacklistBtn: byId('blacklist-btn'),
  blacklistPanel: byId('blacklist-panel'),
  blacklistInput: byId('blacklist-input'),
  blacklistAddBtn: byId('blacklist-add-btn'),
  blacklistClearBtn: byId('blacklist-clear-btn'),
  blacklistChips: byId('blacklist-chips'),
  blacklistEmpty: byId('blacklist-empty'),
  exchangeBtn: byId('exchange-btn'),
  exchangePanel: byId('exchange-panel'),
  exchangeSummary: byId('exchange-summary'),
  exchangeBadge: byId('exchange-badge'),
  sectorBtn: byId('sector-btn'),
  sectorPanel: byId('sector-panel'),
  sectorSummary: byId('sector-summary'),
  sectorBadge: byId('sector-badge'),
  columnsBtn: byId('columns-btn'),
  columnsPanel: byId('columns-panel'),
  columnsSummary: byId('columns-summary'),
  columnsBadge: byId('columns-badge'),
  filtersBtn: byId('filters-btn'),
  filtersSummary: byId('filters-summary'),
  filtersBadge: byId('filters-badge'),
  clearFiltersBtn: byId('clear-filters-btn'),
  rankBtn: byId('rank-btn'),
  rankSummary: byId('rank-summary'),
  staleToggle: byId('stale-toggle'),
  staleDays: byId('stale-days'),
  loadProgress: byId('load-progress'),
  tableHead: byId('table-head'),
  tableBody: byId('table-body'),
  tableScroll: byId('table-scroll'),
  busyOverlay: byId('busy-overlay'),
  busyLabel: byId('busy-label'),
  staticLoadSentinel: byId('static-load-sentinel'),
  staticLoadStatus: byId('static-load-status'),
  screenerPanel: byId('screener-panel'),
  langSwitch: byId('lang-switch'),
  settingsBtn: byId('settings-btn'),
  settingsPanel: byId('settings-panel'),
  settingsBody: byId('settings-body'),
  settingsClose: byId('settings-close'),
  guideBtn: byId('guide-btn'),
  guidePanel: byId('guide-panel'),
  guideTitle: byId('guide-title'),
  guideSearch: byId('guide-search'),
  guideClose: byId('guide-close'),
  guideBody: byId('guide-body'),
  signalsBtn: byId('signals-btn'),
  signalsPage: byId('signals-page'),
  signalsTitle: byId('signals-title'),
  signalsClose: byId('signals-close'),
  signalsBody: byId('signals-body'),
  sectorsBtn: byId('sectors-btn'),
  sectorsPage: byId('sectors-page'),
  sectorsTitle: byId('sectors-title'),
  sectorsClose: byId('sectors-close'),
  sectorsBody: byId('sectors-body'),
  sectorsZoom: byId('sectors-zoom'),
  sectorsZoomTitle: byId('sectors-zoom-title'),
  sectorsZoomClose: byId('sectors-zoom-close'),
  sectorsZoomBody: byId('sectors-zoom-body'),
  membersChip: byId('members-chip'),
  membersChipName: byId('members-chip-name'),
  tickerPage: byId('ticker-page'),
  tickerPageTitle: byId('tp-title'),
  tickerPageTabs: byId('tp-tabs'),
  tickerPageClose: byId('tp-close'),
  tickerPageBody: byId('tp-body'),
  tickerPageEnd: byId('tp-end'),
  tickerPageEndText: byId('tp-end-text'),
  tickerPageEndBtn: byId('tp-end-btn'),
  tickerPageEndBar: byId('tp-end-bar'),
  tickerPageTopBar: byId('tp-top-bar'),
  tickerPageContent: byId('tp-content'),
  tickerPageNone: byId('tp-none'),
  tickerPageTv: byId('tp-tv'),
  tickerPageFundamentals: byId('tp-fundamentals'),
  tickerPageFundamentalsLoading: byId('tp-fundamentals-loading'),
  tickerPageFundamentalsFrame: byId('tp-fundamentals-frame'),
  tickerPageSwitches: byId('tp-switches'),
  tickerPageBusy: byId('tp-busy'),
  tickerPageBusyLabel: byId('tp-busy-label'),
};

type AppState = {
  selected: Set<string>; // tickers
  blacklist: Set<string>;
  hiddenExchanges: Set<string>;
  hiddenSectors: Set<string>; // sectors unchecked in the sector filter ('' is the "no sector" bucket)
  hiddenCols: Set<string>; // columns unchecked in the Columns menu (keys of COLS); empty by default = every column shown
  hideStale: boolean;
  staleDays: number;
  filters: Record<string, Record<string, string>>; // scope (catalog, fundamentals, dividends, history) -> column key -> filter expression
  typeOverrides: Record<string, Record<string, ColType>>; // scope -> column key -> type chosen with the header badge
  showFilters: boolean;
  stickyRank: boolean; // # = rank in the sorted table before the column filters (gaps when filters hide rows) instead of 1..N
  activeTab: ActiveTab;
  activeKey: string | null;
  queryByTab: Record<string, string>;
  sortKey: string;
  sortDir: SortDirection;
  sortByTab: Record<string, { key: string; dir: SortDirection }>;
  loading: boolean;
};

const state: AppState = {
  selected: new Set(),
  blacklist: new Set(),
  hiddenExchanges: new Set(),
  hiddenSectors: new Set(),
  hiddenCols: new Set(), // every column is shown until the user hides some (owner 2026-12-26)
  hideStale: false,
  staleDays: DEFAULT_STALE_DAYS,
  filters: {},
  typeOverrides: {},
  showFilters: true,
  stickyRank: false,
  activeTab: 'All',
  activeKey: null,
  queryByTab: {},
  sortKey: 'statusScore',
  sortDir: 'desc',
  sortByTab: {},
  loading: true,
};

type SearchField = 'ticker' | 'name' | 'exchange' | 'sector' | 'industry' | 'basis';

/**
 * Compact in-memory catalog. Sortable numerics live in Float64Arrays (NaN =
 * unavailable); exchange and sector are small integer dictionary ids. The raw
 * feed rows stay referenced only for the overview tab and display strings.
 */
type Store = {
  version: number;
  n: number;
  raw: any[];
  exchangeId: Uint8Array;
  exchanges: string[];
  sectorId: Uint16Array;
  sectors: string[];
  num: Record<string, Float64Array>;
  /** texts of the text columns (TEXT_KEYS) */
  text: Record<string, string[]>;
  ticker: string[];
  name: string[];
  exchangeText: string[];
  sectorText: string[];
  industryText: string[];
  search: string[];
  fields: Record<SearchField, string[]>;
  keyIndex: Map<string, number>;
  rankCache: Record<string, Float64Array>;
  /** the engine rows of the raw rows, same order (a result index is a store id); they carry the buy criteria */
  engine: ScreenerRow[];
};

let store: Store | null = null;
let storeVersion = 0;
let generatedAt = '';
let usingRemote = false;
let feedFailed = false; // the stock feed could not be read and no cached copy stood in (embed mode reports it as an error)
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

let catalogChunkSig = '';
let catalogRenderedCount = 0; // end (exclusive) of the mounted window of catalogVisibleIds
let catalogRenderedFrom = 0; // start of the mounted window: above it a spacer row stands for the rows that are not mounted
let catalogRowHeight = 41; // px of one catalog row, measured after every render (the spacer is catalogRenderedFrom rows tall)
let catalogViewRows = 14; // catalog rows the table viewport shows, read where the layout is read anyway (captureViewAnchor, scrolling)
let catalogVisibleIds: number[] = [];
let viewCache: { sig: string; ids: number[] } | null = null;
let baselineCache: { sig: string; ids: number[]; rank: Int32Array } | null = null;
let blacklistVersion = 0;
let filtersSig = '';

type SheetEntry = { headers: string[]; rows: string[][]; nextPage: number; manifest: any; loading: boolean };

const metaCache: Map<string, any> = new Map();
const metaInFlight: Map<string, Promise<any>> = new Map();
const metaFailures = new Set<string>();
const sheetState: Map<string, SheetEntry> = new Map();

// =========================================================================
// 3. Theme, storage & small helpers
// =========================================================================

// ---- ui-std theme: start (ui-std theme-block.tsx, ported by theme.ts) ----
// Pattern theme-toggle (.claude/docs/patterns/theme-toggle): one button cycles light -> dark -> system -> light.
// system follows the OS setting live and carries an "A" on the icon; the icon is the theme in use (sun = light, moon = dark).
// ?theme=dark|light in the address wins until the first click and is never saved (a page shown in a frame takes its host's theme).
// The boot script in index.html repeats themeIsDark() before the first paint; ui-std theme.test.ts keeps both in step
const DEFAULT_THEME_MODE = 'system';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function isThemeMode(value: unknown): boolean {
  return value === 'light' || value === 'dark' || value === 'system';
}

function nextThemeMode(mode: string): string {
  return mode === 'light' ? 'dark' : mode === 'dark' ? 'system' : 'light';
}

function isDarkTheme(mode: string, systemDark: boolean): boolean {
  return mode === 'system' ? systemDark : mode === 'dark';
}

function themeIcon(mode: string, systemDark: boolean): { icon: string; auto: boolean } {
  return { icon: isDarkTheme(mode, systemDark) ? '🌙' : '☀️', auto: mode === 'system' };
}

function themeTitle(mode: string, systemDark: boolean): string {
  if (mode === 'light') return 'Light theme. Click: dark theme';
  if (mode === 'dark') return 'Dark theme. Click: system theme';
  return systemDark ? 'System theme, now dark. Click: light theme' : 'System theme, now light. Click: light theme';
}

function forcedTheme(search: string): string | null {
  let value: string | null = null;
  try { value = new URLSearchParams(search).get('theme'); } catch { value = null; }
  return value === 'dark' || value === 'light' ? value : null;
}

function readThemeMode(): string {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isThemeMode(value) ? String(value) : DEFAULT_THEME_MODE;
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

function saveThemeMode(mode: string): void {
  try { localStorage.setItem(THEME_KEY, mode); } catch { /* blocked storage: the choice lives until reload */ }
}

/** Every `data-ui-icon` of index.html becomes its drawing (src/core/screener-ui/icons.ts), so a sign is drawn in one place */
function drawIcons(): void {
  document.querySelectorAll<HTMLElement>('[data-ui-icon]').forEach(slot => {
    const name = slot.dataset.uiIcon;
    if (isUiIcon(name)) slot.innerHTML = uiIcon(name, slot.dataset.small !== undefined);
  });
}

const themeState = { mode: DEFAULT_THEME_MODE, systemDark: false, forced: forcedTheme(location.search) };
// called with the new look after it changed (Stocks redraws its ticker page and the frame inside it)
const themeListeners: Array<(dark: boolean) => void> = [];
// an app with translations replaces it (Stocks: text => t(text)); the English title is the key
let themeWords: (text: string) => string = text => text;

function themeIsDark(): boolean {
  return themeState.forced ? themeState.forced === 'dark' : isDarkTheme(themeState.mode, themeState.systemDark);
}

function paintTheme(dark: boolean): void {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.backgroundColor = dark ? '#0f172a' : '#f8fafc';
  root.style.colorScheme = dark ? 'dark' : 'light';
}

function applyTheme(): void {
  const dark = themeIsDark();
  const root = document.documentElement;
  const changed = root.classList.contains('dark') !== dark;
  paintTheme(dark);
  root.dataset.themeMode = themeState.mode;
  const button = el.themeToggle;
  const icon = themeState.forced ? { icon: dark ? '🌙' : '☀️', auto: false } : themeIcon(themeState.mode, themeState.systemDark);
  const title = themeWords(themeState.forced ? (dark ? 'Dark theme. Click: system theme' : 'Light theme. Click: dark theme') : themeTitle(themeState.mode, themeState.systemDark));
  button.innerHTML = uiIcon(icon.icon === '🌙' ? 'moon' : 'sun');
  if (icon.auto) {
    const badge = document.createElement('span');
    badge.className = 'theme-auto';
    badge.setAttribute('aria-hidden', 'true');
    badge.setAttribute('data-auto', '');
    badge.textContent = 'A';
    button.appendChild(badge);
  }
  button.title = title;
  button.setAttribute('aria-label', title);
  button.setAttribute('data-theme-button', themeState.forced ? themeState.forced : themeState.mode);
  if (changed) themeListeners.forEach(listener => listener(dark));
}

function cycleTheme(): void {
  themeState.mode = themeState.forced ? nextThemeMode(themeState.forced) : nextThemeMode(themeState.mode);
  themeState.forced = null;
  saveThemeMode(themeState.mode);
  applyTheme();
}

function setupTheme(): void {
  themeState.mode = readThemeMode();
  let query: MediaQueryList | null = null;
  try { query = window.matchMedia(DARK_QUERY); } catch { query = null; }
  if (query) {
    themeState.systemDark = query.matches;
    query.addEventListener('change', event => { themeState.systemDark = event.matches; applyTheme(); });
  }
  // another tab of this app, or the investments shell, saved a mode under this app's key: follow it, write nothing
  window.addEventListener('storage', event => {
    if (event.key !== THEME_KEY || themeState.forced) return;
    themeState.mode = isThemeMode(event.newValue) ? String(event.newValue) : DEFAULT_THEME_MODE;
    applyTheme();
  });
  // paper is always light
  window.addEventListener('beforeprint', () => paintTheme(false));
  window.addEventListener('afterprint', () => applyTheme());
  el.themeToggle.addEventListener('click', cycleTheme);
  applyTheme();
}
// ---- ui-std theme: end ----

function lsGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function lsSet(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* quota, private mode or blocked storage */ }
}

function lsRemove(key: string): void {
  try { localStorage.removeItem(key); } catch { /* blocked storage */ }
}

function lsGetJson(key: string, fallback: any): any {
  try {
    const raw = lsGet(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[char] || char));
}

function numberCell(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? '' : String(parsed);
}

function nanToNull(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

function formatPercent(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `${parsed.toFixed(2)}%`;
}

function formatRatio(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : parsed.toFixed(2);
}

function formatPoints(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `${parsed > 0 ? '+' : ''}${parsed.toFixed(2)} pp`;
}

function formatInteger(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : Math.round(parsed).toLocaleString('en-US');
}

/** `$` for USD or an unknown currency; any other currency prints the bare amount (named in the column header) so the column stays numeric. */
function formatMoney(value: unknown, currency?: string | null): string {
  const parsed = numberOrNull(value);
  if (parsed === null) return DASH;
  const sign = parsed < 0 ? '-' : '';
  const unit = foreignCurrency(currency) ? '' : '$';
  const abs = Math.abs(parsed);
  if (abs >= 1e12) return `${sign}${unit}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${unit}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${unit}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${unit}${(abs / 1e3).toFixed(2)}K`;
  return `${sign}${unit}${abs.toFixed(2)}`;
}

/** The reporting currency when it is not USD (TSM: TWD, ASML: EUR), else an empty string. */
function foreignCurrency(currency: unknown): string {
  const code = String(currency ?? '').trim().toUpperCase();
  return code && code !== 'USD' ? code : '';
}

function formatPrice(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `$${parsed.toFixed(2)}`;
}

function sanitizeTicker(value: unknown): string {
  return String(value ?? '').replace(/[^A-Za-z0-9.-]/g, '').toUpperCase().replace(/\./g, '-');
}

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

function parseDateTs(value: unknown): number {
  if (typeof value !== 'string' || !/\d/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? NaN : parsed;
}

/**
 * A fixed English text of the page chrome in the current language: key `ui.<text>` of the dictionaries, `{name}` params filled.
 * English is the default; a text without an entry stays English (owner answer N7: the whole UI through t())
 */
function L(text: string, params?: Params): string {
  const key = `ui.${text}`;
  const out = t(key, params);
  return out === key ? format(text, params) : out;
}

/** Header of a metric column: the registry name in the current language, else the translated fixed label */
function colLabel(col: Col): string {
  const def = REGISTRY.byId[col.key === 'athDateTs' ? 'athDate' : col.key];
  return def ? pick(def.name) : L(col.label);
}

/** The one shape of every quick guide: the head, then what it is, an example and how to read or use it */
function quickTip(head: string, meaning: string, example: string, read: string, readLabel = 'How to read'): string {
  return tipText(head, [meaning, example && `${L('Example')}: ${example}`, read && `${L(readLabel)}: ${read}`]);
}

/** Tooltip of a table column by its key: header, Columns menu row and score badge show the same one (src/core/metrics/tips.ts) */
function columnTipText(key: string): string {
  const tip = columnTip(key);
  return tip ? quickTip(pick(tip.name), pick(tip.meaning), pick(tip.example), pick(tip.read)) : key;
}

/** Tooltip of a sheet header of one stock by its English label (src/core/metrics/grid-tips.ts); Source and the like are table columns too */
function gridTipText(header: string): string {
  const tip = gridTip(header);
  if (tip) return quickTip(L(header), pick(tip.meaning), pick(tip.example), pick(tip.read));
  return header === '#' ? columnTipText('#') : L(header);
}

/** Tooltip of a score badge: the score of this stock, what it means and where good and weak start */
function scoreTipText(key: string, value: number, details = ''): string {
  const tip = columnTip(key);
  if (!tip || !Number.isFinite(value)) return '';
  const colors = scoringConfig ? scoringConfig.colors : { good: 70, bad: 40 };
  return tipText(`${pick(tip.name)}: ${formatInteger(value)}`, [pick(tip.meaning), L('How to read: from {good} is good (green), below {bad} is weak (red)', colors), details]);
}

/** The tooltips of the toolbar and the top panel in the current language (src/core/controls/tips.ts) */
function applyControlTips(): void {
  Object.keys(CONTROL_TIPS).forEach(id => {
    const node = document.getElementById(id), tip = CONTROL_TIPS[id];
    if (node) node.title = quickTip(pick(tip.name), pick(tip.does), pick(tip.example), pick(tip.use), 'How to use');
  });
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the legacy path.
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  textarea.remove();
  return ok;
}

function downloadText(text: string, fileName: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000); // revoking at once can abort the download in Safari and Firefox
}

const PLAIN_NUMBER = /^[+-]?[$€£¥]?(\d[\d,]*\.?\d*|\.\d+)(e[+-]?\d+)?[%x]?$/i; // -5, -1,234.50, -$1,234.50, -9.28E-7, +1.2%, -2x

/** Spreadsheet formula injection guard: a text cell that starts with = + - @ TAB or CR gets a leading apostrophe (plain numbers and the - or -- of an empty cell are left alone). */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) && !/^--?$/.test(value) && !PLAIN_NUMBER.test(value) ? `'${value}` : value;
}

function toCsv(rows: string[][]): string {
  return rows
    .map(row => row.map(cell => {
      const value = neutralizeFormula(String(cell ?? ''));
      return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(','))
    .join('\r\n');
}

function exportFileName(scope: string, extension: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `stocks-${scope.toLowerCase().replace(/\s+/g, '-')}-${stamp}.${extension}`;
}

function setStatus(message: string, tone: 'info' | 'success' | 'error'): void {
  console.debug(`[${tone}] ${message}`);
}

// =========================================================================
// 3b. Column types, auto-detection and the column filter engine (pure, no DOM)
// =========================================================================

/**
 * Every column of a table has a type that decides how its cells are compared:
 * text, number, percentage, money, date, date and time, or time of day. The type
 * is detected from a sample of the cell texts (80% of the filled cells must
 * agree) and can be overridden per column with the badge in the header.
 *
 * Filter expressions (one input under every column header):
 *   - the same grammar in every mode: space = AND, comma = OR, a leading ! = NOT,
 *     the words and, && = AND and or, || = OR between conditions (owner 2026-12-08; "or" in quotes is the word),
 *     ? = the value is empty or unavailable, !? = it has a value
 *   - text: word (contains), "two words", =exact, ^starts, ends$, /regex/
 *   - number, percentage, money: ranges 10..50 / ..50 / 10.. (both ends included; the short form of
 *     >=10 <=50), an end left out with > before the start or < before the end: >10..50, 10..<50,
 *     >10..<50 (= >10 <50), ..<50 (owner 2026-12-08); a trailing + or - is an open range with its end
 *     included: 10+ = 10.., 50- = ..50, so 10+ 50- = 10..50 (owner 2026-12-08); >10 >=10 <50 <=50 =22 !=22,
 *     K M B T suffixes (>10B), an optional $ or %
 *   - date, date and time: the same operators and ranges over dates written as 2024,
 *     2024-06, 2024-06-15 or 2024-06-15T14:30; a partial date is the whole period
 *     (=2024 is the whole year), keywords today, yesterday, tomorrow, now and relative
 *     offsets -7d, +2w, -3m, -1y
 *   - time: >09:30, 09:30..16:00, =12:00 (ranges of dates and times take > and <, + and - the same way)
 *   Values that are unavailable match only ? and negated conditions.
 */
type ColType = 'string' | 'number' | 'percent' | 'currency' | 'date' | 'datetime' | 'time';

const ALL_COL_TYPES: ColType[] = ['string', 'number', 'percent', 'currency', 'date', 'datetime', 'time'];

const COL_TYPE_LABELS: Record<ColType, string> = { string: 'ABC', number: '123', percent: '%', currency: '$', date: 'D', datetime: 'DT', time: 'T' };

const COL_TYPE_NAMES: Record<ColType, string> = { string: 'text', number: 'number', percent: 'percentage', currency: 'money', date: 'date', datetime: 'date and time', time: 'time of day' };

const COL_TYPE_CLASSES: Record<ColType, string> = {
  string: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
  number: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300',
  percent: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
  currency: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
  date: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300',
  datetime: 'bg-fuchsia-100 dark:bg-fuchsia-900/50 text-fuchsia-700 dark:text-fuchsia-300',
  time: 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300',
};

const COL_TYPE_PLACEHOLDERS: Record<ColType, string> = {
  string: 'apple !pie', number: '10..50', percent: '5..20', currency: '>1B', date: '>2024-06', datetime: '>2024-06-01T09:30', time: '09:30..16:00',
};

/**
 * The help of a filter (the title of its input and the Guide), one example a line with what it does after " - "
 * (owner 2026-12-07: "each example we can put as a separate line in tooltip, so it will be clean that comma is not a
 * divider for filter examples"): a comma appears only inside an example, where it is part of that one filter (OR)
 */
const COL_TYPE_HELP: Record<ColType, string> = {
  string: [
    'Text filter, one example a line:',
    'apple pie - a space = AND: both words',
    'apple,pear - a comma = OR: either word',
    'apple and pie - and or && = a space (AND)',
    'apple or pear - or or || = a comma (OR)',
    '"or" - the word or itself (quoted)',
    '!apple - without the word (NOT)',
    '"apple pie" - the exact phrase',
    '=apple - exactly this text',
    '^app - starts with',
    'pie$ - ends with',
    '/^a.*e$/ - a regular expression',
    '? - empty',
    '!? - has a value',
  ].join('\n'),
  number: [
    'Number filter, one example a line:',
    '10..50 - from 10 to 50 (10 and 50 included)',
    '..50 - up to 50 (50 included)',
    '10.. - from 10 (10 included)',
    '10+ - 10 and above (same as 10..)',
    '50- - 50 and below (same as ..50)',
    '10+ 50- - a space = AND: same as 10..50',
    '>10..50 - above 10 up to 50 (10 left out)',
    '10..<50 - from 10 below 50 (50 left out)',
    '..<50 - below 50',
    '>10 - above 10 (also >= < <= =22 !=22)',
    '>1.5K - suffixes K M B T',
    '>10 <50 - a space = AND: above 10 and below 50 (10 and 50 excluded)',
    '<10,>50 - a comma = OR: below 10 or above 50',
    '>10 and <50 - and or && = a space (AND)',
    '<10 or >50 - or or || = a comma (OR)',
    '!10..50 - NOT: outside 10 to 50',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  percent: [
    'Percentage filter, one example a line:',
    '10..15 - from 10% to 15% (10% and 15% included)',
    '>10..15 - above 10% up to 15% (10% left out)',
    '5+ - 5% and above (5% included)',
    '0- - 0% and below (0% included)',
    '..<0 - below 0%',
    '>5 - above 5%',
    '=12.5 - rounds like the shown value',
    '>5 <20 - a space = AND: above 5% and below 20% (5% and 20% excluded)',
    '<0,>10 - a comma = OR: below 0% or above 10%',
    '!10..15 - NOT: outside 10% to 15%',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  currency: [
    'Money filter, one example a line:',
    '10..20 - from $10 to $20 ($10 and $20 included)',
    '>10..<20 - above $10 and below $20 (both left out)',
    '..500M - up to 500 million (500 million included)',
    '1B+ - 1 billion and above (1 billion included)',
    '500M- - 500 million and below (same as ..500M)',
    '>1B - above 1 billion (suffixes K M B T)',
    '>$1B - the same: the $ is optional',
    '>10 <50 - a space = AND: above $10 and below $50 ($10 and $50 excluded)',
    '<10,>50 - a comma = OR: below $10 or above $50',
    '!10..20 - NOT: outside $10 to $20',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  date: [
    'Date filter, one example a line:',
    '>2024-06-01 - after the day',
    '2024 - the whole year',
    '2024-06 - the whole month',
    '2024-01..2024-06 - from January to June 2024',
    '2024-01..<2024-06 - from January until June 2024 (June left out)',
    '2024-06+ - from June 2024 on (June included)',
    '2024- - up to the end of 2024',
    'today - also yesterday',
    '-7d.. - the last 7 days (d w m y = days weeks months years; + ahead)',
    '>2024-01 <2024-07 - a space = AND: both hold',
    '2024-01,2024-03 - a comma = OR: January or March',
    '!2024 - NOT: outside 2024',
    '? - empty',
  ].join('\n'),
  datetime: [
    'Date and time filter, one example a line:',
    '>2024-06-01T09:30 - after that minute',
    '2024-06-01 - the whole day',
    '2024-01..2024-06 - from January to June 2024',
    '2024-06-01+ - from that day on (the day included)',
    'today - the whole day of today',
    '-7d.. - the last 7 days',
    '>2024-06-01T09:30 <2024-06-01T16:00 - a space = AND: both hold',
    '2024-06-01,2024-06-03 - a comma = OR: either day',
    '!today - NOT: any day but today',
    '? - empty',
  ].join('\n'),
  time: [
    'Time filter, one example a line:',
    '09:30..16:00 - from 09:30 to 16:00 (both minutes included)',
    '09:30..<16:00 - from 09:30 until 16:00 (16:00 left out)',
    '16:00+ - from 16:00 on (16:00 included)',
    '09:30- - up to 09:30 (09:30 included)',
    '>09:30 - after 09:30',
    '=12:00 - the whole minute',
    '>09:30 <16:00 - a space = AND: both hold',
    '<09:30,>16:00 - a comma = OR: before 09:30 or after 16:00',
    '!12:00 - NOT: any minute but 12:00',
    '? - empty',
  ].join('\n'),
};

const EMPTY_CELLS = new Set(['', '-', '--', '–', '—', 'n/a', 'na', 'null', 'none', 'nan']);
const TYPE_SAMPLE_SIZE = 60;
const TYPE_AGREEMENT = 0.8;
const MONTH_ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MAGNITUDES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

function isEmptyCell(value: string): boolean {
  return EMPTY_CELLS.has(value.trim().toLowerCase());
}

function monthFromName(name: string): number {
  const lower = name.toLowerCase().replace(/\.$/, '');
  const abbr = MONTH_ABBR.indexOf(lower === 'sept' ? 'sep' : lower);
  return abbr >= 0 ? abbr : MONTH_FULL.indexOf(lower);
}

/** UTC milliseconds of a calendar date; NaN when the date does not exist (2024-02-30). */
function utcMs(year: number, month: number, day: number): number {
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? time : NaN;
}

/** Date in one of the common written forms, as UTC midnight milliseconds; NaN when the text is not a date. */
function parseDatePart(text: string): number {
  const value = text.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value);
  if (m) return utcMs(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value); // US month/day/year unless the first number cannot be a month
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = m[3].length === 2 ? (Number(m[3]) < 70 ? 2000 : 1900) + Number(m[3]) : Number(m[3]);
    return first > 12 ? utcMs(year, second, first) : utcMs(year, first, second);
  }
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  if (m) return utcMs(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[-\s]([A-Za-z]{3,9})\.?[-\s,]*(\d{4})$/.exec(value);
  if (m && monthFromName(m[2]) >= 0) return utcMs(Number(m[3]), monthFromName(m[2]) + 1, Number(m[1]));
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(value);
  if (m && monthFromName(m[1]) >= 0) return utcMs(Number(m[3]), monthFromName(m[1]) + 1, Number(m[2]));
  return NaN;
}

/** Time of day in seconds since midnight (24-hour or AM/PM); NaN when the text is not a time. */
function parseTimePart(text: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*([AaPp][Mm])?$/.exec(text.trim());
  if (!m) return NaN;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = m[3] === undefined ? 0 : Number(m[3]);
  if (m[5]) {
    if (hours < 1 || hours > 12) return NaN;
    hours = (hours % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59 || seconds > 59) return NaN;
  return hours * 3600 + minutes * 60 + seconds + (m[4] ? Number(`0.${m[4]}`) : 0);
}

type Temporal = { kind: 'date' | 'datetime' | 'time'; value: number };

/** A date (UTC midnight ms), a date with a time (UTC ms, an offset such as Z or +02:00 is honored) or a time of day (seconds). */
function parseTemporal(raw: string): Temporal | null {
  const text = raw.trim();
  if (!text) return null;
  const time = parseTimePart(text);
  if (Number.isFinite(time)) return { kind: 'time', value: time };
  const date = parseDatePart(text);
  if (Number.isFinite(date)) return { kind: 'date', value: date };
  const m = /^(.+?)(?:T|\s+)(\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:\s*[AaPp][Mm])?)\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (!m) return null;
  const day = parseDatePart(m[1]);
  const clock = parseTimePart(m[2]);
  if (!Number.isFinite(day) || !Number.isFinite(clock)) return null;
  let ms = day + clock * 1000;
  if (m[3] && m[3] !== 'Z') {
    const digits = m[3].slice(1).replace(':', '');
    ms -= (m[3][0] === '-' ? -1 : 1) * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2))) * 60000;
  }
  return { kind: 'datetime', value: ms };
}

type Magnitude = { value: number; decimals: number; scale: number; percent: boolean; currency: boolean };

/** $1,234.50, (12.5), -3.2%, 5B, +1.2 pp, 12x: the number with the precision and the unit it was written with. */
function parseMagnitude(raw: string): Magnitude | null {
  let text = raw.trim();
  let negative = false;
  const paren = /^\((.*)\)$/.exec(text);
  if (paren) { negative = true; text = paren[1].trim(); }
  // scientific notation has one digit before the point and a short exponent, so a CUSIP such as 03783E100 stays text
  const m = /^([+-]?)\s*([$€£¥]?)\s*([+-]?)\s*(?:(\d(?:\.\d+)?)e([+-]?\d{1,2})|(\d[\d,]*(?:\.\d*)?|\.\d+)\s*([kmbt])?)\s*(%|pp|bp|x)?$/i.exec(text);
  if (!m) return null;
  if (m[1] === '-' || m[3] === '-') negative = !negative;
  const digits = m[4] ?? m[6].replace(/,/g, '');
  const scale = m[5] ? 10 ** Number(m[5]) : m[7] ? MAGNITUDES[m[7].toLowerCase()] : 1;
  const value = m[5] ? Number(`${digits}e${m[5]}`) : Number(digits) * scale;
  if (!Number.isFinite(value)) return null;
  return { value: negative ? -value : value, decimals: digits.includes('.') ? digits.length - digits.indexOf('.') - 1 : 0, scale, percent: m[8] === '%', currency: m[2] !== '' };
}

/** The sortable and filterable number behind a cell text for its column type; NaN when there is none. */
function parseCellValue(text: string, type: ColType): number {
  if (type === 'string') return NaN;
  if (type === 'number' || type === 'percent' || type === 'currency') {
    const magnitude = parseMagnitude(text);
    return magnitude ? magnitude.value : NaN;
  }
  const temporal = parseTemporal(text);
  if (!temporal) return NaN;
  if (type === 'time') return temporal.kind === 'time' ? temporal.value : NaN;
  if (temporal.kind === 'time') return NaN;
  if (type === 'date') return Math.floor(temporal.value / 86400000) * 86400000;
  return temporal.value;
}

/** Detects the type of a column from sample cell texts: 80% of the filled cells must agree, otherwise text. */
function detectColType(samples: string[]): ColType {
  const values = samples.map(sample => String(sample ?? '').trim()).filter(value => !isEmptyCell(value)).slice(0, TYPE_SAMPLE_SIZE);
  if (!values.length) return 'string';
  const need = Math.ceil(values.length * TYPE_AGREEMENT);
  const count = { date: 0, datetime: 0, time: 0, percent: 0, currency: 0, number: 0 };
  values.forEach(value => {
    const temporal = parseTemporal(value);
    if (temporal) { count[temporal.kind] += 1; return; }
    const magnitude = parseMagnitude(value);
    if (!magnitude) return;
    if (magnitude.percent) count.percent += 1;
    else if (magnitude.currency) count.currency += 1;
    else count.number += 1;
  });
  if (count.date + count.datetime >= need) return count.datetime > 0 ? 'datetime' : 'date';
  if (count.time >= need) return 'time';
  if (count.percent >= need) return 'percent';
  if (count.currency >= need || count.currency + count.number >= need && count.currency > 0) return 'currency';
  if (count.number >= need) return 'number';
  return 'string';
}

// ---- filter expressions ---------------------------------------------------------

/**
 * A comma inside a number of a numeric column, 1,000 or $1,234.50, is part of it, not an OR: one to three digits before, three after.
 * `5, 100` with a space is still 5 or 100, and `10..50,100..200` two ranges
 */
function isThousandsComma(before: string, rest: string): boolean {
  if (!/(^|\.\.|[^\d.,])[1-9]\d{0,2}(,\d{3})*$/.test(before) || !/^,\d{3}(?!\d)/.test(rest)) return false;
  return !(before.includes('..') && /^[\d,.]*?\.\./.test(rest));
}

type FilterToken = { op: string; text: string; neg: boolean; quoted: boolean; regex: boolean; flags: string };

/**
 * Splits an expression into AND tokens grouped by commas (OR groups); quotes keep spaces, !/>= prefixes may precede a quote.
 * A bare and or && is a space (AND), a bare or or || a comma (OR), any case (owner 2026-12-08: "instead of ' ' just
 * space ' and ' or ' && ' and instead of ', ' just ' or ' or ' || '"); quoted ("or") they are the words themselves
 */
function tokenizeFilter(input: string, type: ColType = 'string'): FilterToken[][] {
  const numeric = type === 'number' || type === 'percent' || type === 'currency';
  const groups: FilterToken[][] = [[]];
  let i = 0;
  const length = input.length;
  while (i < length) {
    const char = input[i];
    if (char === ' ' || char === '\t') { i += 1; continue; }
    if (char === ',') { groups.push([]); i += 1; continue; }
    let neg = false;
    if (char === '!') { neg = true; i += 1; }
    let prefix = '';
    const op = /^(>=|<=|!=|==|=|>|<|\^)/.exec(input.slice(i));
    if (op) { prefix = op[1]; i += prefix.length; }
    let text = '';
    let quoted = false;
    let regex = false;
    let flags = '';
    if (input[i] === '"' || input[i] === "'") {
      const quote = input[i];
      quoted = true;
      i += 1;
      while (i < length && input[i] !== quote) { text += input[i]; i += 1; }
      if (i < length) i += 1;
    } else if (input[i] === '/' && prefix === '') {
      const end = input.indexOf('/', i + 1);
      if (end > i) {
        regex = true;
        text = input.slice(i + 1, end);
        i = end + 1;
        while (i < length && /[a-z]/i.test(input[i])) { flags += input[i]; i += 1; }
      }
    }
    if (!quoted && !regex) {
      while (i < length && input[i] !== ' ' && input[i] !== '\t' && (input[i] !== ',' || numeric && isThousandsComma(text, input.slice(i)))) { text += input[i]; i += 1; }
    }
    const word = !neg && prefix === '' && !quoted && !regex ? text.toLowerCase() : '';
    if (word === 'and' || word === '&&') continue;
    if (word === 'or' || word === '||') { groups.push([]); continue; }
    const token = { op: prefix, text, neg, quoted, regex, flags };
    if (token.text !== '' || token.op !== '' || token.neg || token.quoted || token.regex) groups[groups.length - 1].push(token);
  }
  return groups.filter(group => group.length > 0);
}

type Interval = { lo: number; hi: number };
type Condition =
  | { kind: 'empty'; neg: boolean }
  | { kind: 'text'; mode: 'contains' | 'exact' | 'starts' | 'ends' | 'regex'; value: string; re: RegExp | null; neg: boolean }
  | { kind: 'cmp'; op: '=' | '>' | '>=' | '<' | '<=' | 'range'; a: Interval | null; b: Interval | null; aOpen: boolean; bOpen: boolean; temporal: boolean; neg: boolean };

type CompiledFilter = { ok: true; test: (num: number, text: string) => boolean } | { ok: false; error: string };

function startOfUtcDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/**
 * The wall clock of the browser as UTC milliseconds, the way a written date or time is read: at 20:30 in New York the
 * words today, yesterday and now mean the New York day and hour, not the UTC ones (already tomorrow there)
 */
function wallClockNow(at: Date = new Date()): number {
  return at.getTime() - at.getTimezoneOffset() * 60000;
}

/** A UTC midnight moved by whole months; a day the month does not have is its last day (March 31 minus 1 month is February 28). */
function shiftMonths(ms: number, months: number): number {
  const date = new Date(ms);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

/** A written date or time as the half-open interval [lo, hi) it denotes (2024 is the whole year); null when it is not valid for the column type. */
function temporalInterval(text: string, type: ColType, now: number): Interval | null {
  const word = text.trim().toLowerCase();
  if (type === 'time') {
    if (word === 'now') { const t = (now % DAY_MS) / 1000; return { lo: t, hi: t + 1 }; }
    const t = parseTimePart(word);
    if (!Number.isFinite(t)) return null;
    return { lo: t, hi: t + (/^\d{1,2}:\d{2}(?:\s*[ap]m)?$/.test(word) ? 60 : 1) };
  }
  const today = startOfUtcDay(now);
  if (word === 'now') return { lo: now, hi: now + 1 };
  if (word === 'today') return { lo: today, hi: today + DAY_MS };
  if (word === 'yesterday') return { lo: today - DAY_MS, hi: today };
  if (word === 'tomorrow') return { lo: today + DAY_MS, hi: today + 2 * DAY_MS };
  const relative = /^([+-]?)(\d+)\s*([dwmy])$/.exec(word);
  if (relative) {
    const amount = (relative[1] === '-' ? -1 : 1) * Number(relative[2]);
    const unit = relative[3];
    const lo = unit === 'd' ? today + amount * DAY_MS : unit === 'w' ? today + amount * 7 * DAY_MS : shiftMonths(today, unit === 'm' ? amount : amount * 12);
    return { lo, hi: lo + DAY_MS };
  }
  let m = /^(\d{4})$/.exec(word);
  if (m) return { lo: utcMs(Number(m[1]), 1, 1), hi: utcMs(Number(m[1]) + 1, 1, 1) };
  m = /^(\d{4})[-/.](\d{1,2})$/.exec(word);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month < 1 || month > 12) return null;
    return { lo: utcMs(year, month, 1), hi: month === 12 ? utcMs(year + 1, 1, 1) : utcMs(year, month + 1, 1) };
  }
  const temporal = parseTemporal(text);
  if (!temporal || temporal.kind === 'time') return null;
  if (temporal.kind === 'date') return { lo: temporal.value, hi: temporal.value + DAY_MS };
  if (type === 'date') { const day = startOfUtcDay(temporal.value); return { lo: day, hi: day + DAY_MS }; }
  return { lo: temporal.value, hi: temporal.value + (/\d{1,2}:\d{2}:\d{2}/.test(text) ? 1000 : 60000) };
}

/** A written number as an interval: [value - half, value + half) for equality (matches the precision it was written with), the exact point otherwise. */
function numericInterval(text: string): Interval | null {
  const magnitude = parseMagnitude(text);
  if (!magnitude) return null;
  const half = 0.5 * 10 ** -magnitude.decimals * magnitude.scale;
  return { lo: magnitude.value - half, hi: magnitude.value + half };
}

function pointOf(interval: Interval): number {
  return (interval.lo + interval.hi) / 2;
}

function compileCondition(token: FilterToken, type: ColType, now: number): Condition | string {
  const text = token.text;
  if (!token.quoted && !token.regex && token.op === '' && text === '?') return { kind: 'empty', neg: token.neg };
  if (type === 'string') {
    if (token.regex) {
      const flags = token.flags.replace(/[gy]/g, ''); // g and y keep a position between cells and skip matches
      try { return { kind: 'text', mode: 'regex', value: text, re: new RegExp(text, flags === '' ? 'i' : flags), neg: token.neg }; } catch { return `invalid regular expression /${text}/`; }
    }
    const lower = text.toLowerCase();
    if (token.op === '=' || token.op === '==') return { kind: 'text', mode: 'exact', value: lower, re: null, neg: token.neg };
    if (token.op === '^') return { kind: 'text', mode: 'starts', value: lower, re: null, neg: token.neg };
    if (token.op === '' && !token.quoted && lower.length > 1 && lower.endsWith('$')) return { kind: 'text', mode: 'ends', value: lower.slice(0, -1), re: null, neg: token.neg };
    return { kind: 'text', mode: 'contains', value: token.op + lower, re: null, neg: token.neg };
  }
  const temporal = type === 'date' || type === 'datetime' || type === 'time';
  const literal = (value: string): Interval | null => (temporal ? temporalInterval(value, type, now) : numericInterval(value));
  // a trailing + or - is an open range with its end included (owner 2026-12-08: "for 10.. should be 10+ and for <10
  // should be 10-", then 10- = ..10 so + and - differ only in direction): 10+ = 10.., 10- = ..10; with .. it is a range end
  const open = token.op === '' && !text.includes('..') ? /^(.+?)([+-])$/.exec(text) : null;
  if (open) {
    const end = literal(open[1]);
    if (!end) return `cannot read "${open[1]}" as ${COL_TYPE_NAMES[type]}`;
    return { kind: 'cmp', op: 'range', a: open[2] === '+' ? end : null, b: open[2] === '-' ? end : null, aOpen: false, bOpen: false, temporal, neg: token.neg };
  }
  // a range: both ends included, > before the start or < before the end leaves that end out (owner 2026-12-08:
  // ">5..9 ... more than 5 to 9 including or ..<6 ... until 6"); >= and <= are the included ends written out
  const range = token.op === '' || token.op === '>' || token.op === '>=' ? /^(.*?)\.\.(.*)$/.exec(text) : null;
  if (range && (range[1] !== '' || range[2] !== '')) {
    if (token.op !== '' && range[1] === '') return `"${token.op}" needs a start before ..`;
    const endOp = /^(<=|<)/.exec(range[2]);
    const end = endOp ? range[2].slice(endOp[1].length) : range[2];
    if (endOp && end === '') return `"${endOp[1]}" needs an end after ..`;
    const a = range[1] === '' ? null : literal(range[1]);
    const b = end === '' ? null : literal(end);
    if (range[1] !== '' && !a) return `cannot read "${range[1]}" as ${COL_TYPE_NAMES[type]}`;
    if (end !== '' && !b) return `cannot read "${end}" as ${COL_TYPE_NAMES[type]}`;
    return { kind: 'cmp', op: 'range', a, b, aOpen: token.op === '>', bOpen: endOp !== null && endOp[1] === '<', temporal, neg: token.neg };
  }
  const interval = literal(text);
  if (!interval) return `cannot read "${text}" as ${COL_TYPE_NAMES[type]}`;
  const op = token.op === '' || token.op === '==' ? '=' : token.op;
  if (op === '=' || op === '>' || op === '>=' || op === '<' || op === '<=') return { kind: 'cmp', op, a: interval, b: null, aOpen: false, bOpen: false, temporal, neg: token.neg };
  return `unknown operator "${token.op}"`;
}

function evalCondition(condition: Condition, type: ColType, num: number, text: string): boolean {
  if (condition.kind === 'empty') {
    const empty = type === 'string' ? isEmptyCell(text) : Number.isNaN(num);
    return condition.neg ? !empty : empty;
  }
  if (condition.kind === 'text') {
    let hit: boolean;
    if (condition.mode === 'exact') hit = text === condition.value;
    else if (condition.mode === 'starts') hit = text.startsWith(condition.value);
    else if (condition.mode === 'ends') hit = text.endsWith(condition.value);
    else if (condition.mode === 'regex' && condition.re) hit = condition.re.test(text);
    else hit = text.includes(condition.value);
    return condition.neg ? !hit : hit;
  }
  if (Number.isNaN(num)) return condition.neg;
  const a = condition.a;
  const b = condition.b;
  let hit = false;
  if (condition.op === 'range') {
    // a date or time end is a whole period: an included start counts from its first moment, a left out one after its last
    const afterStart = a === null || (condition.temporal ? num >= (condition.aOpen ? a.hi : a.lo) : condition.aOpen ? num > pointOf(a) : num >= pointOf(a));
    const beforeEnd = b === null || (condition.temporal ? num < (condition.bOpen ? b.lo : b.hi) : condition.bOpen ? num < pointOf(b) : num <= pointOf(b));
    hit = afterStart && beforeEnd;
  } else if (a) {
    if (condition.op === '=') hit = num >= a.lo && num < a.hi;
    else if (condition.temporal) hit = condition.op === '>' ? num >= a.hi : condition.op === '>=' ? num >= a.lo : condition.op === '<' ? num < a.lo : num < a.hi;
    else hit = condition.op === '>' ? num > pointOf(a) : condition.op === '>=' ? num >= pointOf(a) : condition.op === '<' ? num < pointOf(a) : num <= pointOf(a);
  }
  return condition.neg ? !hit : hit;
}

/** Compiles a filter expression for a column type. `text` passed to test() must be lower-case; `num` is NaN when unavailable. Null for an empty expression. */
function compileFilter(input: string, type: ColType, now: number = wallClockNow()): CompiledFilter | null {
  if (input.trim() === '') return null;
  const groups = tokenizeFilter(input, type);
  if (!groups.length) return null;
  const compiled: Condition[][] = [];
  for (const group of groups) {
    const conditions: Condition[] = [];
    for (const token of group) {
      const condition = compileCondition(token, type, now);
      if (typeof condition === 'string') return { ok: false, error: condition };
      conditions.push(condition);
    }
    compiled.push(conditions);
  }
  return { ok: true, test: (num: number, text: string) => compiled.some(group => group.every(condition => evalCondition(condition, type, num, text))) };
}

// =========================================================================
// 4. Feed loading, IndexedDB cache & store build
// =========================================================================

/**
 * The app lives in the same repository as its data, so the feed is read from
 * ./api/stocks/ (local `bunx serve .` and GitHub Pages alike). ?api=remote
 * reads the published GitHub Pages feed, ?api=local never falls back. In the
 * default mode a missing local feed (for example after `bunx degit`) falls
 * back to GitHub Pages.
 */
function resolveApiMode(): 'remote' | 'local' | 'auto' {
  try {
    const forced = new URLSearchParams(location.search).get('api');
    if (forced === 'remote' || forced === 'local') return forced;
  } catch {
    /* fall through to auto */
  }
  return 'auto';
}

const API_MODE = resolveApiMode();

function feedBase(): string {
  return API_MODE === 'remote' || usingRemote ? REMOTE_BASE : LOCAL_BASE;
}

async function fetchJson(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<any> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-cache', signal: controller ? controller.signal : undefined });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

let idbPromise: Promise<any> | null = null;

function openDb(): Promise<any> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        try { request.result.createObjectStore(IDB_STORE); } catch { /* already exists */ }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function idbGet(key: string): Promise<any> {
  return openDb().then(db => new Promise(resolve => {
    if (!db) { resolve(null); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

function idbPut(key: string, value: any): Promise<void> {
  return openDb().then(db => new Promise<void>(resolve => {
    if (!db) { resolve(); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  }));
}

/** Cache key: origin + api mode (local and remote data differ). */
function cacheKey(): string {
  return `${location.origin}|${API_MODE}`;
}

/** Fundamentals source class: 1 SEC, 2 SEC with Yahoo gap fill, 3 Yahoo only, NaN none. */
function classifyBasis(text: unknown): number {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t) return NaN;
  if (t.startsWith('sec edgar xbrl annual 10-k facts with gaps')) return 2;
  if (t.startsWith('sec edgar')) return 1;
  if (t.startsWith('yahoo')) return 3;
  return NaN;
}

const BASIS_BADGES: Record<string, { label: string; cls: string }> = {
  '1': { label: 'SEC', cls: 'src-official' },
  '2': { label: 'SEC+Y', cls: 'src-mixed' },
  '3': { label: 'Yahoo', cls: 'src-estimate' },
  none: { label: 'n/a', cls: 'src-none' },
};

function basisSearchWords(cls: number): string {
  if (cls === 1) return 'sec edgar xbrl filings';
  if (cls === 2) return 'sec edgar xbrl filings yahoo mixed';
  if (cls === 3) return 'yahoo';
  return '';
}

// ---- main search syntax: words are ANDed; field:value / field:"two words" restrict a word to one field ----

type SearchTerm = { field: SearchField | ''; value: string; start: number; end: number };

const SEARCH_FIELD_ALIASES: Record<string, SearchField> = {
  ticker: 'ticker', symbol: 'ticker', name: 'name', company: 'name', exchange: 'exchange',
  sector: 'sector', industry: 'industry', basis: 'basis', source: 'basis',
};

/** Splits the search text into terms; unknown prefixes stay part of a plain word, quotes keep spaces together. */
function parseSearchTerms(text: string): SearchTerm[] {
  const terms: SearchTerm[] = [];
  const re = /(?:([A-Za-z]+):)?(?:"([^"]*)"?|(\S+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const alias = match[1] ? SEARCH_FIELD_ALIASES[match[1].toLowerCase()] : undefined;
    let field: SearchTerm['field'] = alias || '';
    let value = match[2] !== undefined ? match[2] : (match[3] ?? '');
    if (match[1] && !alias) { field = ''; value = `${match[1]}:${value}`; }
    value = value.trim().toLowerCase();
    if (value) terms.push({ field, value, start: match.index, end: match.index + match[0].length });
  }
  return terms;
}

function buildStore(rows: any[]): Store {
  const items: any[] = [];
  const seen = new Set<string>();
  rows.forEach(row => {
    if (!row || typeof row.ticker !== 'string' || !row.ticker || seen.has(row.ticker)) return;
    seen.add(row.ticker);
    items.push(row);
  });
  items.sort((x, y) => collator.compare(x.ticker, y.ticker));

  const n = items.length;
  const num: Record<string, Float64Array> = {};
  const newArray = (): Float64Array => new Float64Array(n).fill(NaN);
  [...NUMERIC_KEYS, 'marketCap', 'price', 'basisCls', ...DATE_KEYS].forEach(key => { num[key] = newArray(); });
  const text: Record<string, string[]> = {};
  TEXT_KEYS.forEach(key => { text[key] = new Array(n).fill(''); });
  const exchangeDict = new Map<string, number>();
  const sectorDict = new Map<string, number>();
  const result: Store = {
    version: ++storeVersion,
    n,
    raw: items,
    exchangeId: new Uint8Array(n),
    exchanges: [],
    sectorId: new Uint16Array(n),
    sectors: [],
    num,
    text,
    ticker: new Array(n),
    name: new Array(n),
    exchangeText: new Array(n),
    sectorText: new Array(n),
    industryText: new Array(n),
    search: new Array(n),
    fields: { ticker: new Array(n), name: new Array(n), exchange: new Array(n), sector: new Array(n), industry: new Array(n), basis: new Array(n) },
    keyIndex: new Map(),
    rankCache: {},
    engine: new Array(n),
  };
  const mine = feedMineSet(stockCompanies, mineTickers);

  for (let i = 0; i < n; i++) {
    const row = items[i];
    const metrics = row.metrics && typeof row.metrics === 'object' ? row.metrics : {};
    const exchange = String(row.exchange || '');
    const sector = String(row.sector || '');
    let eid = exchangeDict.get(exchange);
    if (eid === undefined) { eid = result.exchanges.length; result.exchanges.push(exchange); exchangeDict.set(exchange, eid); }
    let sid = sectorDict.get(sector);
    if (sid === undefined) { sid = result.sectors.length; result.sectors.push(sector); sectorDict.set(sector, sid); }
    result.exchangeId[i] = eid;
    result.sectorId[i] = sid;
    result.ticker[i] = row.ticker;
    result.name[i] = String(row.name || '');
    result.exchangeText[i] = exchange;
    result.sectorText[i] = sector;
    result.industryText[i] = String(row.industry || '');
    NUMERIC_KEYS.concat(['marketCap', 'price']).forEach(key => {
      const value = numberOrNull(metrics[key]);
      if (value !== null) num[key][i] = value;
    });
    if (!Number.isFinite(num.price[i])) { const price = numberOrNull(row.price); if (price !== null) num.price[i] = price; }
    DATE_KEYS.forEach(key => { num[key][i] = parseDateTs(DATE_COLUMN_VALUE[key](row, metrics)); });
    TEXT_KEYS.forEach(key => { text[key][i] = textColumnValue(key, row, metrics); });
    const engineRow = stockRow(row, mine, buyRules);
    result.engine[i] = engineRow;
    BUY_METRIC_IDS.forEach(key => {
      const value = engineRow.metrics[key];
      if (typeof value === 'boolean' && text[key]) text[key][i] = value ? 'Yes' : 'No';
      else if (typeof value === 'string' && text[key]) text[key][i] = value;
      else if (num[key]) { const n = numberOrNull(value); if (n !== null) num[key][i] = n; }
    });
    num.basisCls[i] = classifyBasis(row.fundamentalsBasis);
    const basisWords = basisSearchWords(num.basisCls[i]);
    result.fields.ticker[i] = String(row.ticker).toLowerCase();
    result.fields.name[i] = result.name[i].toLowerCase();
    result.fields.exchange[i] = exchange.toLowerCase();
    result.fields.sector[i] = sector.toLowerCase();
    result.fields.industry[i] = result.industryText[i].toLowerCase();
    result.fields.basis[i] = `${BASIS_BADGES[Number.isFinite(num.basisCls[i]) ? String(num.basisCls[i]) : 'none'].label} ${basisWords}`.toLowerCase();
    result.search[i] = [row.ticker, row.name, exchange, sector, row.industry, basisWords, row.cik].map(value => String(value ?? '').toLowerCase()).join(' ');
    result.keyIndex.set(row.ticker, i);
  }
  mergeCompounderColumns(result);
  return result;
}

/** The compounder measures and criteria of compounders-scores (S-C3) on every row: on the engine row for the presets, in the columns for the table */
function mergeCompounderColumns(s: Store): void {
  const rows = compounderRows;
  if (!rows) return;
  for (let i = 0; i < s.n; i++) {
    const merged = mergeCompounders(s.engine[i].metrics, s.ticker[i], rows);
    if (merged) rows.fields.forEach((key, k) => { const v = merged[k]; if (s.num[key]) s.num[key][i] = v === null ? NaN : v; });
  }
}

/** `data`: index.json as served or cached, with or without its empty values (feed-index.ts) */
function applyIndex(data: any): void {
  generatedAt = data.generatedAt || '';
  const companies = expandIndex(data).companies;
  stockCompanies = Array.isArray(companies) ? companies : [];
  mineTickers = Array.isArray(data.mineTickers) ? data.mineTickers.map(String) : null;
  rebuildStore();
}

function onStoreChanged(): void {
  if (!store) return;
  const active = state.activeKey;
  if (!active || !state.selected.has(active) || !store.keyIndex.has(active)) state.activeKey = selectedKeys()[0] || null;
  el.searchInput.disabled = false;
  [el.copyBtn, el.exportCsvBtn, el.exportTxtBtn, el.resetBtn].forEach(button => { button.disabled = false; });
  applyRestoredTab();
  render();
  prefetchActiveMeta();
  if (tickerPage.ticker) renderTickerPage(); // a #ticker= link opened before the feed arrived
}

/**
 * The compounder measures of every stock (plan compounder-tools S-C3) from the data repo compounders-scores, read with the loader
 * of the pinned core scores-core: the folder next to the page first (on Pages the same origin), then
 * https://daggerok.github.io/compounders-scores/api/; ?api=local or ?api=remote picks one, as for the feed. Not answering is
 * quiet: the columns stay empty and the compounder presets report the fields as unavailable. Merged into the store once it arrives
 */
let compounderRows: CompoundersRows | null = null;
async function loadCompounders(): Promise<void> {
  try {
    const here = /^https?:/.test(location.href) ? location.href : undefined;
    const loaded = await loadDataset(dataBases(COMPOUNDERS_ITEM, apiMode(location.search)), COMPOUNDERS_ITEM, { parts: COMPOUNDERS_PARTS },
      (url, init) => fetch(url, { ...init, cache: 'no-cache' }), INDEX_TIMEOUT_MS, here);
    if (!loaded) { console.info('compounders-scores: not available, the compounder columns stay empty'); return; }
    const asOfPrice = loaded.index.asOf ? loaded.index.asOf.price : null;
    const price = typeof asOfPrice === 'string' ? asOfPrice : loaded.index.generatedAt;
    const rows = compoundersRowsOf(joinParts(loaded, COMPOUNDERS_PARTS), field => !!REGISTRY.byId[field], price);
    if (!rows) return;
    compounderRows = rows;
    console.info(`compounders-scores: ${rows.byTicker.size} stocks, ${rows.fields.length} fields, prices of ${price}`);
    const s = store;
    if (!s) return; // buildStore merges them when the feed arrives
    // merged into the rows in place (no second stockRow and buy criteria pass over every stock), then a new store version
    mergeCompounderColumns(s);
    s.version = ++storeVersion;
    screenUniverse = null;
    viewCache = null;
    baselineCache = null;
    renderScreener();
    render();
  } catch (error) {
    console.info(`compounders-scores: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function readIndex(base: string): Promise<any> {
  const loaded = await fetchJson(`${base}index.json`, INDEX_TIMEOUT_MS);
  if (!loaded || !Array.isArray(loaded.companies)) throw new Error('malformed index.json');
  return loaded;
}

// ---- busy overlay: spinner over the table while data loads or more rows are mounted ----

let busyCount = 0;

function setBusy(on: boolean, label = '', instant = false): void {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  if (on && label) el.busyLabel.textContent = label;
  if (on && busyCount === 1) el.busyOverlay.classList.toggle('is-instant', instant); // instant: no 150 ms grace period, for work that is known to be slow
  el.busyOverlay.hidden = busyCount === 0;
}

/** Shows the spinner, lets it paint, then runs the (synchronous, blocking) work. */
function withBusy(label: string, work: () => void, instant = false): void {
  setBusy(true, label, instant);
  requestAnimationFrame(() => setTimeout(() => {
    try {
      work();
      void el.tableScroll.offsetHeight; // style + layout of the new rows happen now, under the spinner
    } finally {
      // hide only after a restored view (rows re-mounted, scrolled) is in place and the frame with the new rows has been produced
      void Promise.race([viewRestoreDone, delay(RESTORE_WAIT_MS)]).then(() => {
        void el.tableScroll.offsetHeight;
        requestAnimationFrame(() => setTimeout(() => setBusy(false), 0));
      });
    }
  }, 0));
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** A user action that re-renders the whole table: the spinner shows while it runs (and only if it takes longer than a blink). */
function renderBusy(keepRows = true, after?: () => void): void {
  withBusy(L('Updating the table…'), () => {
    render(keepRows);
    if (after) after();
  });
}

/**
 * Inter comes from Google Fonts one weight at a time, the first time text of that weight is laid out. Loaded after the table
 * is shown, each weight re-lays-out every cell ("Fonts changed", thousands of nodes), a pause in the first scroll. Requesting
 * all weights up front, while the spinner is up, moves that cost under the spinner (capped, so a slow font host cannot hold the page).
 */
function loadFonts(): Promise<unknown> {
  if (!document.fonts || typeof document.fonts.load !== 'function') return Promise.resolve();
  const weights = ['300', '400', '500', '600', '700'];
  const loading = Promise.all(weights.map(weight => document.fonts.load(`${weight} 14px Inter`))).catch(() => undefined);
  return Promise.race([loading, new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
}

/** The glyphs of the catalog outside Latin-1 (Greek, Cyrillic, Latin Extended...): each script is a separate Inter file the browser fetches only when such a glyph is first laid out. */
function nonLatinText(): string {
  const chars = new Set<string>();
  // the column headers carry glyphs such as the Greek delta of the year-over-year columns
  for (const col of COLS) for (const ch of `${col.group}${col.label}`) if (ch.charCodeAt(0) > 0xff) chars.add(ch);
  if (store) {
    for (let id = 0; id < store.n; id++) {
      for (const ch of `${store.name[id]}${store.industryText[id]}${store.sectorText[id]}`) if (ch.charCodeAt(0) > 0xff) chars.add(ch);
    }
  }
  return Array.from(chars).join('');
}

/** Loads the Inter subsets that cover the given text, for the weights the table uses, before the rows are laid out. */
function loadFontsForText(text: string): Promise<unknown> {
  if (!text || !document.fonts || typeof document.fonts.load !== 'function') return Promise.resolve();
  const loading = Promise.all(['400', '500', '600', '700'].map(weight => document.fonts.load(`${weight} 14px Inter`, text))).catch(() => undefined);
  return Promise.race([loading, new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
}

/** Resolves once the browser has produced the next frame. */
function nextPaint(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

/**
 * Startup: the cached index first (first paint), then the network copy is
 * revalidated; the table is rebuilt only when generatedAt moved.
 */
async function loadCatalog(): Promise<void> {
  setBusy(true, L('Loading the stock feed…'));
  const fontsReady = loadFonts();
  el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(L('Loading the stock catalog…'))}</td></tr>`;
  const cached = await Promise.race([
    idbGet(cacheKey()),
    new Promise<any>(resolve => setTimeout(() => resolve(null), 1500)),
  ]);
  const hasCache = Boolean(cached && cached.data && Array.isArray(cached.data.companies));
  if (hasCache) {
    usingRemote = cached.remote === true;
    applyIndex(cached.data);
  }
  renderLoadProgress();

  try {
    let data: any = null;
    if (API_MODE === 'remote') {
      data = await readIndex(REMOTE_BASE);
    } else {
      try {
        data = await readIndex(LOCAL_BASE);
        usingRemote = false;
      } catch (localError) {
        if (API_MODE === 'local') throw localError;
        data = await readIndex(REMOTE_BASE);
        usingRemote = true;
      }
    }
    if (!(hasCache && cached.data.generatedAt && cached.data.generatedAt === data.generatedAt)) {
      void idbPut(cacheKey(), { generatedAt: data.generatedAt || null, savedAt: Date.now(), remote: usingRemote, data });
      applyIndex(data);
    }
    el.loadWarning.hidden = true;
  } catch (error) {
    const message = error instanceof Error ? (error.name === 'AbortError' ? 'timeout' : error.message) : String(error);
    console.warn(`Stock feed unavailable: ${message}`);
    el.loadWarning.hidden = false;
    el.loadWarning.textContent = hasCache ? L('showing cached data') : L('feed unavailable');
    el.loadWarning.title = message;
    if (!hasCache) {
      feedFailed = true;
      state.loading = false;
      el.tickerCount.textContent = L('Error');
      el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-rose-500 dark:text-rose-300">${escapeHtml(L('Unable to load the stock feed: {message}. Serve this folder (bunx serve . -p 1234) after running ./scripts/update-data.ts, or open the published site.', { message }))}</td></tr>`;
    }
  }
  state.loading = false;
  if (!store) onStoreChanged();
  if (tickerPage.ticker && !el.tickerPageNone.hidden) renderTickerPage(); // not in the feed: the page says so once the feed is in
  reportEmbed();
  renderLoadProgress();
  renderSubtitle();
  await fontsReady; // the rows are laid out once, with the final font metrics
  await loadFontsForText(nonLatinText());
  render();
  await Promise.race([viewRestoreDone, delay(RESTORE_WAIT_MS)]); // the saved scroll position is put back under the spinner, not after it
  void el.tableScroll.offsetHeight; // layout of the final rows now, under the spinner
  await nextPaint(); // and the frame that shows them, so the first scroll does not wait for it
  setBusy(false);
}

function renderLoadProgress(): void {
  if (state.loading) el.loadProgress.textContent = `${L('Loading the stock feed…')}${store ? ` ${L('{count} stocks from cache', { count: store.n.toLocaleString('en-US') })}` : ''}`;
  else el.loadProgress.textContent = usingRemote ? L('remote (github.io)') : '';
  el.loadProgress.hidden = !el.loadProgress.textContent;
}

// =========================================================================
// 5. Lazy per-stock data (meta.json, paginated history)
// =========================================================================

function stockRaw(key: string): any {
  if (!store) return null;
  const id = store.keyIndex.get(key);
  return id === undefined ? null : store.raw[id];
}

function selectedKeys(): string[] {
  if (!store) return [];
  const present = store.keyIndex;
  return Array.from(state.selected).filter(key => present.has(key));
}

/** meta.json requests are deduplicated while in flight; failed fetches are not cached so they can retry. */
async function loadMeta(key: string): Promise<any> {
  if (metaCache.has(key)) return metaCache.get(key);
  const inflight = metaInFlight.get(key);
  if (inflight) return inflight;
  const known = stockRaw(key);
  if (!known) return null;
  if (known.dataFile === null) { // no per-stock files published
    metaCache.set(key, null);
    return null;
  }
  const request = (async () => {
    try {
      const meta = await fetchJson(`${feedBase()}companies/${encodeURIComponent(key)}/meta.json`);
      if (!meta || typeof meta !== 'object') throw new Error('malformed meta.json');
      metaFailures.delete(key);
      metaCache.set(key, meta);
      return meta;
    } catch (error) {
      metaFailures.add(key);
      console.warn(`Failed to load meta.json for ${key}:`, error);
      return null;
    }
  })();
  metaInFlight.set(key, request.finally(() => metaInFlight.delete(key)));
  return metaInFlight.get(key);
}

async function fetchPage(key: string, pagePath: string): Promise<{ headers: string[]; rows: string[][] }> {
  const path = String(pagePath).replace(/^\.?\//, '');
  const page = await fetchJson(`${feedBase()}companies/${encodeURIComponent(key)}/${path}`);
  if (!page || typeof page !== 'object') throw new Error('malformed page');
  const headers: string[] = Array.isArray(page.headers) ? page.headers : [];
  const rows: any[] = Array.isArray(page.rows) ? page.rows : [];
  return { headers, rows: rows.map(row => headers.map(header => String(row[header] ?? ''))) };
}

/** Loads the first page of the history sheet and prepares lazy appending. */
async function ensureHistory(key: string, manifest: any): Promise<void> {
  if (sheetState.has(key) || !manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) return;
  sheetState.set(key, { headers: [], rows: [], nextPage: 0, manifest, loading: false });
  await loadNextHistoryPage();
}

/** blocking: the spinner covers the table while the page loads (the reader is waiting at the end); a prefetch runs without it. */
async function loadNextHistoryPage(blocking = true): Promise<void> {
  const key = state.activeKey;
  if (!key) return;
  const entry = sheetState.get(key);
  if (!entry || entry.loading || entry.nextPage >= entry.manifest.pages.length) return;
  entry.loading = true;
  renderStaticLoadSentinel();
  if (blocking) setBusy(true, L('Loading more rows…'));
  try {
    const page = await fetchPage(key, entry.manifest.pages[entry.nextPage]);
    if (!entry.headers.length && page.headers.length) entry.headers = page.headers;
    for (let i = 0; i < page.rows.length; i++) entry.rows.push(page.rows[i]); // in place: no O(n) copy per page (gridView keys its cache on the row count too)
    entry.nextPage += 1;
    if (state.activeKey === key && state.activeTab === 'detail:history') render();
  } catch (error) {
    console.error(`Failed to load ${key} history page:`, error);
  } finally {
    entry.loading = false;
    renderStaticLoadSentinel();
    if (blocking) setBusy(false);
  }
}

function maybeLoadMoreRows(): void {
  if (state.activeTab === 'detail:history') void loadNextHistoryPage();
}

function renderStaticLoadSentinel(): void {
  const entry = state.activeTab === 'detail:history' && state.activeKey ? sheetState.get(state.activeKey) : null;
  if (!entry) {
    el.staticLoadSentinel.classList.add('hidden');
    return;
  }
  const more = entry.nextPage < entry.manifest.pages.length;
  el.staticLoadSentinel.classList.toggle('hidden', !more);
  el.staticLoadStatus.textContent = entry.loading ? L('Loading more rows…') : more ? L('Scroll or click to load more rows…') : '';
}

// =========================================================================
// 6. Navigation tabs, filters & catalog view (filter + sort over typed arrays)
// =========================================================================

type StockRef = { key: string; id: number; ticker: string; name: string; raw: any };

function stockRefById(id: number): StockRef | null {
  if (!store) return null;
  return { key: store.ticker[id], id, ticker: store.ticker[id], name: store.name[id], raw: store.raw[id] };
}

function getActiveStock(): StockRef | null {
  const key = state.activeKey;
  if (!key || !store || !state.selected.has(key)) return null;
  const id = store.keyIndex.get(key);
  return id === undefined ? null : stockRefById(id);
}

function isCatalogTab(tab: ActiveTab): boolean {
  return tab === 'All' || tab === 'watchlist';
}

function catalogQuery(): string {
  return state.queryByTab[state.activeTab] || '';
}

function hiddenExchangesSig(): string {
  return Array.from(state.hiddenExchanges).sort().join(',');
}

function hiddenSectorsSig(): string {
  return Array.from(state.hiddenSectors).sort().join(',');
}

function hiddenColsSig(): string {
  return Array.from(state.hiddenCols).sort().join(',');
}

function isStaleId(id: number): boolean {
  if (!store) return true;
  const ts = store.num.perfTs[id];
  return !(ts >= Date.now() - state.staleDays * DAY_MS); // NaN (unknown date) counts as stale
}

/** Exchange filter + blacklist only: the scope of the sector counts. */
function baseIds(): number[] {
  if (!store) return [];
  const out: number[] = [];
  for (let i = 0; i < store.n; i++) {
    if (state.hiddenExchanges.has(store.exchangeText[i])) continue;
    if (state.blacklist.has(store.ticker[i])) continue;
    out.push(i);
  }
  return out;
}

function nonBlacklistedIds(): number[] {
  if (!store) return [];
  const out: number[] = [];
  for (let i = 0; i < store.n; i++) if (!state.blacklist.has(store.ticker[i])) out.push(i);
  return out;
}

// ---- column filters of the catalog: column model, detected types, compiled expressions -------

type CatalogColumn = { key: string; label: string; kind: 'text' | 'num' | 'basis' | 'date'; fmt: CellFormat | 'text' };

const BASE_FILTER_COLUMNS: CatalogColumn[] = [
  { key: 'ticker', label: 'Ticker', kind: 'text', fmt: 'text' },
  { key: 'name', label: 'Company', kind: 'text', fmt: 'text' },
  { key: 'exchange', label: 'Exchange', kind: 'text', fmt: 'text' },
  { key: 'sector', label: 'Sector', kind: 'text', fmt: 'text' },
  { key: 'industry', label: 'Industry', kind: 'text', fmt: 'text' },
  { key: 'price', label: 'Price', kind: 'num', fmt: 'price' },
  { key: 'marketCap', label: 'Market Cap', kind: 'num', fmt: 'money' },
  { key: 'presets', label: 'Presets', kind: 'text', fmt: 'text' },
  { key: 'archetype', label: 'Archetype', kind: 'text', fmt: 'text' },
  { key: 'status', label: 'Status', kind: 'text', fmt: 'text' },
  { key: 'why', label: 'Why', kind: 'text', fmt: 'text' },
  { key: 'flags', label: 'Flags', kind: 'text', fmt: 'text' },
];

/** Text columns of the scoring (src/core/scoring): their texts follow the language switch */
const SCORING_TEXT_KEYS = ['archetype', 'status', 'why', 'flags'];
const SCORE_COLUMN_KEYS = ['statusScore', 'scoreCheap', 'scoreQuality', 'scoreSafety', 'scoreDividend', 'scoreEntry'];

/** Ticker (and the # and Use cells in front of it) can never be hidden; every other column is optional. */
const MANDATORY_COLUMN = 'ticker';

/** One row of the Columns menu per column, first to last as in the table; Use and Ticker are listed but locked. */
function menuColumns(): MenuColumn[] {
  return [{ key: 'use', label: `${L('Stock')} - ${L('Use')}`, locked: true, group: 'Stock' }]
    .concat(BASE_FILTER_COLUMNS.map(col => ({ key: col.key, label: `${L('Stock')} - ${baseColLabel(col)}`, locked: col.key === MANDATORY_COLUMN, group: 'Stock' })))
    .concat(COLS.map(col => ({ key: col.key, label: `${L(col.group)} - ${colLabel(col)}`, locked: false, group: col.group })));
}

/** Header of a base column in the current language (screener and scoring columns keep their own keys) */
function baseColLabel(col: CatalogColumn): string {
  if (col.key === 'presets') return t('screener.badges');
  if (SCORING_TEXT_KEYS.includes(col.key)) return t(`scoring.col.${col.key}`);
  return L(col.label);
}

/** Every catalog column in display order, shown or not: the filters work on all of them. */
function allCatalogColumns(): CatalogColumn[] {
  return BASE_FILTER_COLUMNS.map(col => ({ ...col, label: baseColLabel(col) })).concat(COLS.map(col => ({ key: col.key, label: colLabel(col), kind: col.fmt === 'basis' ? 'basis' : col.fmt === 'date' ? 'date' : col.fmt === 'text' ? 'text' : 'num', fmt: col.fmt })));
}

/** The columns of the catalog table in display order: the fixed ones and the columns checked in the Columns menu. */
function catalogFilterColumns(): CatalogColumn[] {
  return allCatalogColumns().filter(col => !state.hiddenCols.has(col.key));
}

/** Lower-case text of a catalog cell, exactly what the table shows. */
function catalogCellText(col: CatalogColumn, id: number): string {
  const s = store;
  if (!s) return '';
  if (col.key === 'presets') return passedPresets(id).map(p => pick(p.title)).join(' ').toLowerCase();
  if (SCORING_TEXT_KEYS.includes(col.key)) return scoringText(col.key, id).toLowerCase();
  if (s.text[col.key]) return (s.text[col.key][id] ? L(s.text[col.key][id]) : '').toLowerCase();
  if (col.kind === 'text') return col.key === 'ticker' ? s.fields.ticker[id] : col.key === 'name' ? s.fields.name[id] : col.key === 'exchange' ? s.fields.exchange[id] : col.key === 'sector' ? s.fields.sector[id] : s.fields.industry[id];
  if (col.kind === 'basis') { const cls = s.num.basisCls[id]; return BASIS_BADGES[Number.isFinite(cls) ? String(cls) : 'none'].label.toLowerCase(); }
  if (col.kind === 'date') return dateColumnText(col.key, s.raw[id]).toLowerCase();
  const value = s.num[col.key][id];
  return Number.isFinite(value) ? formatByFmt(col.fmt, value).toLowerCase() : '';
}

let catalogTypeCache: { version: number; types: Map<string, ColType> } | null = null;

/** Type of a catalog column detected from the texts the table shows. */
function detectedCatalogType(col: CatalogColumn): ColType {
  const s = store;
  if (!s) return 'string';
  if (!catalogTypeCache || catalogTypeCache.version !== s.version) catalogTypeCache = { version: s.version, types: new Map() };
  const cached = catalogTypeCache.types.get(col.key);
  if (cached) return cached;
  const samples: string[] = [];
  for (let i = 0; i < s.n && samples.length < TYPE_SAMPLE_SIZE; i++) {
    const text = catalogCellText(col, i);
    if (!isEmptyCell(text)) samples.push(text);
  }
  const type = detectColType(samples);
  catalogTypeCache.types.set(col.key, type);
  return type;
}

function typeOverrideFor(scope: string, key: string): ColType | undefined {
  const map = state.typeOverrides[scope];
  return map ? map[key] : undefined;
}

function filterExpressionFor(scope: string, key: string): string {
  const map = state.filters[scope];
  return map && typeof map[key] === 'string' ? map[key] : '';
}

function catalogColumnType(col: CatalogColumn): ColType {
  return typeOverrideFor('catalog', col.key) || detectedCatalogType(col);
}

type ActiveFilter = { col: CatalogColumn; type: ColType; test: (num: number, text: string) => boolean };

let catalogFilterCache: { sig: string; list: ActiveFilter[] } | null = null;

function catalogFilterSig(): string {
  return [store ? store.version : 0, JSON.stringify(state.filters.catalog || {}), JSON.stringify(state.typeOverrides.catalog || {}), Math.floor(Date.now() / DAY_MS)].join('|');
}

/** Compiled filters of all catalog columns, also the hidden ones; an expression that does not parse is ignored (the input shows the error). */
function activeCatalogFilters(): ActiveFilter[] {
  const sig = catalogFilterSig();
  if (catalogFilterCache && catalogFilterCache.sig === sig) return catalogFilterCache.list;
  const list: ActiveFilter[] = [];
  allCatalogColumns().forEach(col => {
    const expression = filterExpressionFor('catalog', col.key);
    if (!expression.trim()) return;
    const type = catalogColumnType(col);
    const compiled = compileFilter(expression, type);
    if (!compiled || !compiled.ok) return;
    // Settings, "A stock without data in a filter": passes unless the expression itself says what a dash does
    const passEmpty = buyRules.noData === 'pass' && isCriterion(col.key) && expression.indexOf('?') < 0;
    list.push({ col, type, test: passEmpty ? (num, text) => Number.isNaN(num) || compiled.test(num, text) : compiled.test });
  });
  catalogFilterCache = { sig, list };
  return list;
}

/** Ids that pass the top panel (Watchlist, exchanges, sectors, blacklist, hide stale, search): the baseline of the sticky rank. */
function filterCatalogIds(): number[] {
  if (!store) return [];
  const s = store;
  const terms = parseSearchTerms(catalogQuery());
  const watchlist = state.activeTab === 'watchlist';
  const staleCut = Date.now() - state.staleDays * DAY_MS;
  const mask = screenMask();
  const members = membersSet;
  const out: number[] = [];
  for (let i = 0; i < s.n; i++) {
    if (!passesScreener(i, mask)) continue; // security type and screener chips
    if (watchlist && !state.selected.has(s.ticker[i])) continue;
    if (state.hiddenExchanges.has(s.exchangeText[i])) continue;
    if (state.blacklist.has(s.ticker[i])) continue;
    if (state.hiddenSectors.has(s.sectorText[i])) continue;
    if (members && !members.has(s.ticker[i])) continue;
    if (state.hideStale && !(s.num.perfTs[i] >= staleCut)) continue; // unknown date is stale too
    if (terms.length) {
      let ok = true;
      for (let t = 0; t < terms.length; t++) {
        const term = terms[t];
        const text = term.field ? s.fields[term.field][i] : s.search[i];
        if (!text.includes(term.value)) { ok = false; break; }
      }
      if (!ok) continue;
    }
    out.push(i);
  }
  return out;
}

function passesCatalogFilters(id: number, columnFilters: ActiveFilter[]): boolean {
  const s = store;
  if (!s) return false;
  for (let f = 0; f < columnFilters.length; f++) {
    const filter = columnFilters[f];
    const numeric = filter.type !== 'string' && filter.col.kind !== 'text' && filter.col.kind !== 'basis';
    if (!filter.test(numeric ? s.num[filter.col.key][id] : NaN, filter.type === 'string' ? catalogCellText(filter.col, id) : '')) return false;
  }
  return true;
}

/** Sort key -> Float64Array (numeric columns directly, text columns via cached ranks); NaN sorts last. */
function sortArrayFor(key: string): Float64Array | null {
  if (!store) return null;
  const s = store;
  if (SCORE_COLUMN_KEYS.includes(key)) screenerUniverse(); // the score columns are filled by the scoring of the current store
  if (s.num[key]) return s.num[key];
  if (key === 'presets') return presetCountArray(); // number of presets passed, moves with every screener edit (never in rankCache)
  if (SCORING_TEXT_KEYS.includes(key)) return scoringSortArray(key);
  if (!STRING_SORT_KEYS.includes(key) && !s.text[key]) return null;
  const cached = s.rankCache[key];
  if (cached) return cached;
  const texts = s.text[key] ? s.text[key] : key === 'ticker' ? s.ticker : key === 'name' ? s.name : key === 'exchange' ? s.exchangeText : key === 'sector' ? s.sectorText : s.industryText;
  const order = Array.from({ length: s.n }, (_, i) => i).sort((a, b) => collator.compare(texts[a], texts[b]) || a - b);
  const ranks = new Float64Array(s.n).fill(NaN);
  let rank = -1;
  let last: string | null = null;
  for (let k = 0; k < order.length; k++) {
    const id = order[k];
    const text = texts[id];
    if (!text) continue;
    if (last === null || collator.compare(last, text) !== 0) { rank += 1; last = text; }
    ranks[id] = rank;
  }
  s.rankCache[key] = ranks;
  return ranks;
}

/** Null / unavailable values ALWAYS sort last, in both directions. */
function sortIds(ids: number[], key: string, dir: SortDirection): number[] {
  const array = key === 'rank' ? null : sortArrayFor(key);
  if (!array) return ids;
  const direction = dir === 'asc' ? 1 : -1;
  return ids.slice().sort((a, b) => {
    const x = array[a];
    const y = array[b];
    const xn = x !== x;
    const yn = y !== y;
    if (xn || yn) return xn && yn ? a - b : xn ? 1 : -1;
    if (x === y) return a - b;
    return (x < y ? -1 : 1) * direction;
  });
}

/**
 * Sorted baseline of the sticky rank (top panel applied, column filters not), memoized as ONE entry:
 * rank[id] = 1-based position of the stock in it (0 = not in the baseline).
 */
function catalogBaseline(): { ids: number[]; rank: Int32Array } {
  const s = store;
  if (!s) return { ids: [], rank: new Int32Array(0) };
  const sig = [
    s.version, state.activeTab, hiddenExchangesSig(), hiddenSectorsSig(), blacklistVersion, catalogQuery(),
    state.hideStale ? state.staleDays : 'off', state.sortKey, state.sortDir,
    state.activeTab === 'watchlist' ? Array.from(state.selected).sort().join(',') : '',
    state.hideStale ? Math.floor(Date.now() / DAY_MS) : '',
    screener.sig(), scr.type,
    membersSig(),
  ].join('|');
  if (baselineCache && baselineCache.sig === sig) return baselineCache;
  const ids = sortIds(filterCatalogIds(), state.sortKey, state.sortDir);
  const rank = new Int32Array(s.n);
  for (let i = 0; i < ids.length; i++) rank[ids[i]] = i + 1;
  baselineCache = { sig, ids, rank };
  return baselineCache;
}

/** Filtered + sorted catalog ids: the column filters only drop ids from the sorted baseline (order kept, no re-sort). */
function catalogIds(): number[] {
  if (!store) return [];
  const base = catalogBaseline();
  const sig = `${baselineCache ? baselineCache.sig : ''}|${catalogFilterSig()}`;
  if (viewCache && viewCache.sig === sig) return viewCache.ids;
  const columnFilters = activeCatalogFilters();
  const ids = columnFilters.length ? base.ids.filter(id => passesCatalogFilters(id, columnFilters)) : base.ids;
  viewCache = { sig, ids };
  return ids;
}

/** Number shown in the # column: the sticky rank (of the baseline catalogIds() just used), or the row number of the shown rows. */
function catalogRowNumber(id: number, index: number): number {
  return state.stickyRank && baselineCache ? baselineCache.rank[id] : index + 1;
}

function getTabs(): TabInfo[] {
  return [{ id: 'All', label: L('All Stocks'), count: nonBlacklistedIds().length }];
}

function getSelectedTabs(): TabInfo[] {
  const tabs: TabInfo[] = [];
  const activeStock = getActiveStock();
  if (activeStock) {
    const hasFiles = activeStock.raw.dataFile !== null; // dataFile null: no per-stock meta.json, only the overview
    DETAIL_TABS.filter(tab => hasFiles || tab.key === 'overview').forEach(tab => {
      tabs.push({
        id: `detail:${tab.key}`,
        label: tab.key === 'overview' ? `${activeStock.ticker} ${L(tab.label)}` : L(tab.label),
        count: getDetailCount(tab.key),
      });
    });
  }
  // The second panel is always shown (no layout jump on the first or last selection): without an active stock its tabs are disabled placeholders.
  if (!activeStock) DETAIL_TABS.forEach(tab => tabs.push({ id: `detail:${tab.key}`, label: L(tab.label), count: 0, disabled: true }));
  const picked = selectedKeys().length;
  tabs.push({ id: 'watchlist', label: L('Watchlist'), count: picked, disabled: picked === 0 });
  return tabs;
}

function getAllTabIds(): ActiveTab[] {
  return [...getTabs(), ...getSelectedTabs()].filter(tab => !tab.disabled).map(tab => tab.id);
}

function getDetailCount(key: string): number {
  const activeStock = getActiveStock();
  if (!activeStock) return 0;
  const meta = metaCache.get(activeStock.key);
  if (key === 'fundamentals') return meta && meta.fundamentals && Array.isArray(meta.fundamentals.annual) ? meta.fundamentals.annual.length : 0;
  if (key === 'dividends') return meta && meta.market ? dividendRows(meta).length : 0;
  if (key === 'history') return meta && meta.history ? Number(meta.history.totalRows) || 0 : 0;
  return 0;
}

function ensureValidTab(): void {
  if (state.loading && state.selected.size > 0) return; // restored tab waits for the feed
  if (!getAllTabIds().includes(state.activeTab)) {
    state.activeTab = 'All';
    applySortForTab(state.activeTab);
  }
}

function applyRestoredTab(): void {
  if (state.loading && state.selected.size > 0) { syncSearchInput(); return; }
  if (!getAllTabIds().includes(state.activeTab)) state.activeTab = 'All';
  applySortForTab(state.activeTab);
  syncSearchInput();
}

function renderTabs(): void {
  renderTabButtons(el.tabsBar, getTabs(), true);
  renderTabButtons(el.selectedTabsBar, getSelectedTabs(), false);
}

// ---- ui-std switch: start (ui-std switch-block.tsx, ported by switch.ts) ----
// Pattern switch-toggle (.claude/docs/patterns/switch-toggle): the All pill holds a switch (input role="switch" class="ui-switch").
// Some but not all selected -> mixed: the native indeterminate property puts the knob in the middle; a click turns it on (selects all).
// role="switch" has no mixed value, so the accessible name carries the count. allSwitchLabel is replaced by an app with its own words (Stocks)
type AllState = 'on' | 'mixed' | 'off';
/** The state of a "select all" switch from the number of selected items out of total. */
function allState(selected: number, total: number): AllState {
  if (total <= 0 || selected <= 0) return 'off';
  return selected >= total ? 'on' : 'mixed';
}
let allSwitchLabel: (label: string, selected: number, total: number) => string = (label, selected, total) => `${label}, ${selected} of ${total} selected`;
/** After the pills are drawn: mixed state and accessible name of #select-all-toggle in container (nothing when it has none). */
function syncAllSwitch(container: any, selected: number, total: number): void {
  const input = container.querySelector('#select-all-toggle');
  if (!input) return;
  const button = container.querySelector('button[data-tab="All"]');
  const label = String(button ? button.textContent : '').replace(/\s*\(\d[\d,.]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
  input.indeterminate = allState(selected, total) === 'mixed';
  input.setAttribute('aria-label', allSwitchLabel(label, selected, total));
}
// ---- ui-std switch: end ----
function renderTabButtons(container: any, tabs: TabInfo[], alwaysShow: boolean): void {
  container.classList.toggle('hidden', !alwaysShow && tabs.length <= 1);
  // All Stocks pill switch: on iff EVERY non-blacklisted stock is selected.
  const everyone = nonBlacklistedIds();
  const allSelected = store !== null && everyone.length > 0 && everyone.every(id => state.selected.has(store ? store.ticker[id] : ''));
  container.innerHTML = tabs.map(tab => {
    const isActive = tab.id === state.activeTab;
    if (tab.id === 'All') {
      return `
        <div class="ui-btn ui-group${isActive ? ' is-on' : ''}">
          <input type="checkbox" role="switch" id="select-all-toggle" ${allSelected ? 'checked' : ''} class="ui-switch" title="${escapeHtml(L('Select / Deselect all stocks'))}" />
          <button data-tab="All">
            ${escapeHtml(tab.label)} (${tab.count})
          </button>
        </div>
      `;
    }
    return `
      <button
        data-tab="${escapeHtml(tab.id)}"
        ${tab.disabled ? 'disabled aria-disabled="true"' : ''}
        class="ui-chip${isActive ? ' is-current' : ''}">
        ${escapeHtml(tab.label)}<span${container === el.selectedTabsBar ? ' class="lg:max-xl:hidden"' : ''}> (${tab.count})</span>
      </button>
    `;
  }).join('');
  syncAllSwitch(container, store === null ? 0 : everyone.filter(id => state.selected.has(store ? store.ticker[id] : '')).length, everyone.length);

  container.querySelectorAll('button[data-tab]').forEach((button: any) => {
    button.addEventListener('click', () => {
      const next = button.dataset.tab || 'All';
      if (state.activeTab && state.activeTab !== next) saveActiveTabQuery();
      state.activeTab = next;
      applySortForTab(state.activeTab);
      syncSearchInput();
      persistSiteState();
      renderBusy(true, maybeLoadMoreRows);
    });
  });

  const selectAllToggle = container.querySelector('#select-all-toggle');
  if (selectAllToggle) {
    selectAllToggle.addEventListener('change', (event: any) => {
      event.stopPropagation();
      toggleAllStocks(Boolean(event.target.checked));
    });
    selectAllToggle.addEventListener('click', (event: any) => event.stopPropagation());
  }
}

function applyDefaultSortForTab(tab: ActiveTab): void {
  if (isCatalogTab(tab)) {
    state.sortKey = 'statusScore'; // the total score, highest first, empty last (owner 2026-11-15; was market cap)
    state.sortDir = 'desc';
  } else if (tab === 'detail:overview') {
    state.sortKey = 'rank';
    state.sortDir = 'asc';
  } else {
    // Fundamentals, Dividends and History show the newest period first.
    state.sortKey = 'c0';
    state.sortDir = 'desc';
  }
}

function applySortForTab(tab: ActiveTab): void {
  const remembered = state.sortByTab[tab];
  // a stored catalog sort on a column that no longer exists falls back to the default
  if (remembered && (!isCatalogTab(tab) || allCatalogColumns().some(col => col.key === remembered.key))) {
    state.sortKey = remembered.key;
    state.sortDir = remembered.dir;
    return;
  }
  applyDefaultSortForTab(tab);
}

function rememberSortForCurrentTab(): void {
  state.sortByTab[state.activeTab] = { key: state.sortKey, dir: state.sortDir };
  persistTabSorts();
}

function tabLabel(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  if (match) {
    const found = DETAIL_TABS.find(item => item.key === match[1]);
    return found ? L(found.label) : tab;
  }
  return tab === 'watchlist' ? L('Watchlist') : L('All Stocks');
}

function isDetailTab(tab: ActiveTab): boolean {
  return /^detail:(overview|fundamentals|dividends|history)$/.test(tab);
}

function detailTabKey(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  return match ? match[1] : 'overview';
}

// ---- filters bar: exchange, sector and column multi-selects, hide stale prices --------

let exchangeDd: Dropdown | null = null;
let sectorDd: Dropdown | null = null;
let columnsDd: Dropdown | null = null;
let exchangeItems: DropdownItem[] = [];
let sectorItems: DropdownItem[] = [];

function applyExchangeSelection(selected: Set<string>): void {
  const known = exchangeItems.map(item => item.id);
  state.hiddenExchanges = new Set(known.filter(name => !selected.has(name)));
  persistViewFilters();
  renderBusy();
}

function applySectorSelection(selected: Set<string>): void {
  state.hiddenSectors = new Set(sectorItems.map(item => item.id).filter(name => !selected.has(name)));
  persistViewFilters();
  renderBusy();
}

/** Other columns are shown: one column keeps the place of the table, a set or a group starts it at its first column */
function hideColumns(hidden: string[], fromStart = true): void {
  state.hiddenCols = new Set(hidden);
  persistViewFilters();
  renderBusy(true, fromStart ? () => { el.tableScroll.scrollLeft = 0; } : undefined);
}

const applyColumnSelection = (selected: Set<string>): void => hideColumns(hiddenForSet(menuColumns(), Array.from(selected)), false);

// ---- Columns menu: ready and own sets, switches of whole groups (rules in src/core/columns/sets.ts) ----

let ownColumnSets: OwnSet[] = [];
let setNameDraft: string | null = null; // the typed name while the "save the current one" field is open

const restoreColumnSets = (): void => { ownColumnSets = parseOwnSets(lsGetJson(COLUMN_SETS_KEY, null)); };

function keepColumnSets(sets: OwnSet[]): void {
  ownColumnSets = sets;
  if (sets.length) lsSet(COLUMN_SETS_KEY, JSON.stringify(ownSetsFile(sets)));
  else lsRemove(COLUMN_SETS_KEY);
}

/** The part of the Columns menu above (phone) or beside (desktop) the list; data-k names a control, so the focus survives a redraw */
function columnSetsHtml(): string {
  const columns = menuColumns(), hidden = Array.from(state.hiddenCols);
  const names = (shown: string[]): string => columns.filter(c => !c.locked && shown.indexOf(c.key) >= 0).map(c => c.label.slice(c.label.indexOf(' - ') + 3)).join(', ');
  const chip = (k: string, name: string, shown: string[], tip: string, inner = '', cls = ''): string => {
    const on = isSetActive(columns, hidden, shown);
    const button = `<button type="button"${inner ? '' : ` class="ui-chip${cls}"`} data-k="${escapeHtml(k)}" aria-pressed="${on}" title="${escapeHtml(tip)}">${escapeHtml(name)}</button>`;
    return inner ? `<span class="ui-chip${on ? ' is-on' : ''}">${button}${inner}</span>` : button;
  };
  const everything = shownColumns(columns, []);
  const sets = [chip('all', L('All columns'), everything, tipText(L('All columns'), [L('Shows every column again')]))]
    .concat(READY_SETS.map(s => chip(`ready:${s.id}`, L(s.name), s.shown, tipText(L(s.name), [L('Shows only these columns: {names}', { names: names(s.shown) })]))))
    .concat(ownColumnSets.map(s => chip(`own:${s.id}`, s.name, s.shown, tipText(s.name, [L('Your set. Shows only these columns: {names}', { names: names(s.shown) || DASH })]),
      `<button type="button" class="ui-x" data-k="del:${escapeHtml(s.id)}" aria-label="${escapeHtml(L('Remove the set {name}', { name: s.name }))}">${uiIcon('close', true)}</button>`)));
  const save = setNameDraft === null
    ? `<button type="button" class="ui-chip is-dashed" data-k="save" title="${escapeHtml(tipText(L('Save current'), [L('Keeps the columns you see now under your own name'), `${L('Example')}: ${L('hide what you do not need and save it as My income')}`]))}">+ ${escapeHtml(L('Save current'))}</button>`
    : `<span class="dd-set-form"><input type="text" class="ui-input ui-sm" data-k="name" maxlength="${SET_NAME_MAX}" autocomplete="off" spellcheck="false" value="${escapeHtml(setNameDraft)}" placeholder="${escapeHtml(L('Name of the set'))}" aria-label="${escapeHtml(L('Name of the set'))}" /><button type="button" class="dd-act" data-k="keep">${escapeHtml(L('Save'))}</button><button type="button" class="dd-act" data-k="cancel">${escapeHtml(L('Cancel'))}</button></span>`;
  const groups = groupStates(columns, hidden).map(g => `<label class="dd-group" title="${escapeHtml(tipText(L(g.group), [L('Shows or hides the whole group, the other columns stay as they are'), L('The knob in the middle: only a part of the group is shown')]))}">
      <input type="checkbox" role="switch" class="ui-switch" data-k="group:${escapeHtml(g.group)}" data-state="${g.state}"${g.state === 'on' ? ' checked' : ''} aria-label="${escapeHtml(L('{name}, {selected} of {total} shown', { name: L(g.group), selected: g.shown, total: g.total }))}" />
      <span class="dd-group-name">${escapeHtml(L(g.group))}</span><span class="dd-num">${g.shown}/${g.total}</span></label>`).join('');
  return `<div class="dd-side-title">${escapeHtml(L('Sets'))}</div><div class="dd-sets" role="group" aria-label="${escapeHtml(L('Sets'))}">${sets.join('')}${save}</div>
    <div class="dd-side-title">${escapeHtml(L('Groups'))}</div><div class="dd-groups themed-scroll" role="group" aria-label="${escapeHtml(L('Groups'))}">${groups}</div>`;
}

/** Events of that part; redraw(focus) draws the whole menu again and puts the focus on the control named focus */
function bindColumnSets(side: any, redraw: (focus?: string) => void): void {
  const keep = (): void => {
    const next = saveOwnSet(ownColumnSets, setNameDraft || '', shownColumns(menuColumns(), Array.from(state.hiddenCols)), `s${Date.now().toString(36)}`);
    if (next === ownColumnSets) { redraw('name'); return; }
    keepColumnSets(next);
    setNameDraft = null;
    redraw('save');
  };
  const cancel = (): void => { setNameDraft = null; redraw('save'); };
  side.addEventListener('input', (event: any) => { if (event.target.dataset.k === 'name') setNameDraft = event.target.value; });
  side.addEventListener('keydown', (event: any) => {
    if (event.target.dataset.k !== 'name' || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') keep(); else cancel();
  });
  side.addEventListener('change', (event: any) => {
    const [kind, group] = String(event.target.dataset.k || '').split(':');
    if (kind !== 'group') return;
    hideColumns(toggleGroup(menuColumns(), Array.from(state.hiddenCols), group));
    redraw();
  });
  side.addEventListener('click', (event: any) => {
    const button = event.target.closest('button[data-k]');
    if (!button) return;
    const [kind, id] = String(button.dataset.k).split(':');
    const set = kind === 'ready' ? READY_SETS.filter(s => s.id === id)[0] : kind === 'own' ? ownColumnSets.filter(s => s.id === id)[0] : undefined;
    if (kind === 'all') hideColumns([]);
    else if (set) hideColumns(hiddenForSet(menuColumns(), set.shown));
    else if (kind === 'del') { keepColumnSets(removeOwnSet(ownColumnSets, id)); redraw('save'); return; }
    else if (kind === 'save') { setNameDraft = ''; redraw('name'); return; }
    else if (kind === 'keep') { keep(); return; }
    else if (kind === 'cancel') { cancel(); return; }
    redraw();
  });
}

function filterSummary(selected: number, total: number): string {
  return selected === total ? L('{selected} of {total}', { selected, total }) : L('{selected} selected', { selected });
}

function columnItems(): DropdownItem[] {
  // One row per column, first to last as in the table; the number is the position and the group name is searchable
  return menuColumns().map((col, index) => ({ id: col.key, label: col.label, count: index + 1, selected: col.locked || !state.hiddenCols.has(col.key), locked: col.locked, tip: columnTipText(col.key) }));
}

function renderFilters(): void {
  if (document.activeElement !== el.staleDays) el.staleDays.value = String(state.staleDays);
  el.staleToggle.checked = state.hideStale;

  const colsTotal = menuColumns().length;
  const colsShown = colsTotal - state.hiddenCols.size;
  el.columnsSummary.textContent = filterSummary(colsShown, colsTotal);
  el.columnsBadge.hidden = colsShown === colsTotal;
  el.columnsBadge.textContent = `${colsShown}/${colsTotal}`;
  el.columnsBtn.classList.toggle('is-filtered', colsShown < colsTotal);

  const sig = [store ? store.version : 0, hiddenExchangesSig(), blacklistVersion, hiddenSectorsSig()].join('|');
  if (sig === filtersSig) return;
  filtersSig = sig;
  const exchangeCounts = new Map<string, number>();
  const sectorCounts = new Map<string, number>();
  if (store) {
    for (let i = 0; i < store.n; i++) {
      if (state.blacklist.has(store.ticker[i])) continue;
      exchangeCounts.set(store.exchangeText[i], (exchangeCounts.get(store.exchangeText[i]) || 0) + 1);
      if (!state.hiddenExchanges.has(store.exchangeText[i])) sectorCounts.set(store.sectorText[i], (sectorCounts.get(store.sectorText[i]) || 0) + 1);
    }
  }
  exchangeItems = store ? store.exchanges.map(name => ({ id: name, label: name || L('(no exchange)'), count: exchangeCounts.get(name) || 0, selected: !state.hiddenExchanges.has(name) })) : [];
  exchangeItems.sort((a, b) => collator.compare(a.id || '~', b.id || '~'));
  sectorItems = store ? store.sectors.map(name => ({ id: name, label: name || L('(no sector)'), count: sectorCounts.get(name) || 0, selected: !state.hiddenSectors.has(name) })) : [];
  sectorItems.sort((a, b) => collator.compare(a.id || '~', b.id || '~'));
  const paint = (items: DropdownItem[], button: any, badge: any, summary: any): void => {
    const selected = items.filter(item => item.selected);
    const filtered = selected.length < items.length;
    button.classList.toggle('is-filtered', filtered);
    badge.hidden = !filtered;
    badge.textContent = `${selected.length}/${items.length}`;
    summary.textContent = items.length ? (selected.length === 1 ? selected[0].label : filterSummary(selected.length, items.length)) : '...';
  };
  paint(exchangeItems, el.exchangeBtn, el.exchangeBadge, el.exchangeSummary);
  paint(sectorItems, el.sectorBtn, el.sectorBadge, el.sectorSummary);
  exchangeDd?.refresh();
  sectorDd?.refresh();
}

// ---- filter dropdowns: one reusable MultiSelect (exchanges, sectors, columns) -------

type DropdownItem = { id: string; label: string; count: number; selected: boolean; badges?: string; locked?: boolean; tip?: string }; // locked: always selected, cannot be toggled

type Dropdown = { refresh(): void; open(query?: string): void; close(restoreFocus?: boolean): void; isOpen(): boolean; relabel(): void };

type DropdownConfig = {
  trigger: any;
  panel: any;
  title(): string; // "Exchanges" in the current language
  noun(): string; // "exchanges", used in the search placeholder and the empty state
  unit(): string; // what the row number counts: "stocks" or "columns"
  getItems(): DropdownItem[];
  /** Receives the complete new selection; the owner persists it and re-renders. */
  onChange(selected: Set<string>): void;
  /** Extra part of the panel (the sets and group switches of the Columns menu): drawn again with the list, bound once */
  side?: { html(): string; bind(node: any, redraw: (focus?: string) => void): void; closed(): void };
};

const DD_TICK = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';

/**
 * Accessible multi-select popover. Layout, top to bottom: search field (first
 * line, autofocused), bulk actions (All / Clear / Toggle / Reset),
 * counts + "Selected only", the scrollable option list. The selection lives in
 * the owner's state and is independent of the search text: the search only
 * decides which rows are visible, bulk actions touch only the visible rows and
 * merge with the rest, Reset restores "everything selected".
 * Keyboard (focus stays in the search input; combobox + aria-activedescendant):
 * Up/Down/PageUp/PageDown move, Enter toggles the active row (Shift+Enter =
 * Only), Space toggles while the search is empty, Ctrl/Cmd+A selects all visible,
 * Esc clears the search, then closes and refocuses the trigger. Typing on the
 * closed trigger opens the list with that text as the query. Under 640px the
 * panel is a bottom sheet with a backdrop (see .dd-panel in index.html).
 */
function createDropdown(cfg: DropdownConfig): Dropdown {
  const { trigger, panel } = cfg;
  const uid = panel.id;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.setAttribute('role', 'dialog');
  panel.innerHTML = `
    <div class="dd-search">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.5 13.5 3.5 3.5"/></svg>
      <input type="text" class="dd-input" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${uid}-list" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <button type="button" class="dd-qclear" hidden tabindex="-1">${uiIcon('close', true)}</button>
      <button type="button" class="dd-close">${uiIcon('close')}</button>
    </div>
    ${cfg.side ? '<div class="dd-side"></div>' : ''}
    <div class="dd-actions" role="group">
      <button type="button" class="dd-act" data-act="all"></button>
      <button type="button" class="dd-act" data-act="none"></button>
      <button type="button" class="dd-act" data-act="toggle"></button>
      <button type="button" class="dd-act" data-act="reset"></button>
    </div>
    <div class="dd-meta">
      <span class="dd-count" aria-live="polite"></span>
      <button type="button" class="dd-seltoggle" aria-pressed="false"></button>
    </div>
    <div class="dd-list themed-scroll" id="${uid}-list" tabindex="-1" role="listbox" aria-multiselectable="true"></div>`;
  /** The fixed texts of the panel in the current language (called again by the language switch) */
  function relabel(): void {
    const set = (selector: string, text: string | null, attrs: Record<string, string> = {}) => {
      const node: any = panel.querySelector(selector);
      if (!node) return;
      if (text !== null) node.textContent = text;
      Object.keys(attrs).forEach(name => node.setAttribute(name, attrs[name]));
    };
    panel.setAttribute('aria-label', cfg.title());
    set('.dd-input', null, { placeholder: L('Search {noun}...', { noun: cfg.noun() }), 'aria-label': L('Search {noun}', { noun: cfg.noun() }) });
    set('.dd-qclear', null, { 'aria-label': L('Clear search') });
    set('.dd-close', null, { 'aria-label': L('Close {title}', { title: cfg.title() }) });
    set('.dd-actions', null, { 'aria-label': L('Bulk actions for the shown {noun}', { noun: cfg.noun() }) });
    set('[data-act="all"]', L('All'), { title: L('Select every shown row (Ctrl/Cmd+A)') });
    set('[data-act="none"]', L('Clear'), { title: L('Deselect every shown row') });
    set('[data-act="toggle"]', L('Toggle'), { title: L('Invert the selection of the shown rows') });
    set('[data-act="reset"]', L('Reset'), { title: L('Back to the default: everything selected, whatever the search') });
    set('.dd-seltoggle', L('Selected only'), { title: L('Show only the rows selected so far') });
    set('.dd-list', null, { 'aria-label': cfg.title() });
  }
  relabel();
  const backdrop = document.createElement('div');
  backdrop.className = 'dd-backdrop';
  // Portal both to <body>: no ancestor stacking context or overflow can cover or clip the popover.
  document.body.appendChild(backdrop);
  document.body.appendChild(panel);
  const input: any = panel.querySelector('.dd-input');
  const list: any = panel.querySelector('.dd-list');
  const count: any = panel.querySelector('.dd-count');
  const qClear: any = panel.querySelector('.dd-qclear');
  const selToggle: any = panel.querySelector('.dd-seltoggle');

  let isOpen = false;
  let query = '';
  let selectedOnly = false;
  let activeId: string | null = null;
  let shown: DropdownItem[] = [];
  let closeTimer: any = 0;

  const optionId = (index: number) => `${uid}-o${index}`;
  const inRoot = (node: any) => Boolean(node && (panel.contains(node) || trigger.contains(node) || backdrop.contains(node)));

  function matches(item: DropdownItem): boolean {
    if (selectedOnly && !item.selected) return false;
    const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const text = normalizeSearchText(item.label);
    return tokens.every(token => text.includes(token));
  }

  function paintActive(scroll: boolean): void {
    const rows: any[] = Array.from(list.querySelectorAll('.dd-opt'));
    let activeEl: any = null;
    rows.forEach(row => {
      const on = row.dataset.id === activeId;
      row.classList.toggle('is-active', on);
      if (on) activeEl = row;
    });
    if (activeEl) input.setAttribute('aria-activedescendant', activeEl.id);
    else input.removeAttribute('aria-activedescendant');
    if (scroll && activeEl) {
      const top = activeEl.offsetTop - list.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top - 6;
      else if (top + activeEl.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + activeEl.offsetHeight - list.clientHeight + 6;
    }
  }

  const side: any = panel.querySelector('.dd-side');
  /** Draws the extra part again; the focus and the scroll of its parts stay */
  function drawSide(focus = ''): void {
    if (!cfg.side || !side) return;
    const key = focus || (side.contains(document.activeElement) ? (document.activeElement as any).dataset.k : '');
    const parts = ['.dd-sets', '.dd-groups'];
    const scrolls = parts.map(p => { const node = side.querySelector(p); return node ? [node.scrollLeft, node.scrollTop] : [0, 0]; });
    side.innerHTML = cfg.side.html();
    parts.forEach((p, i) => { const node = side.querySelector(p); if (node) { node.scrollLeft = scrolls[i][0]; node.scrollTop = scrolls[i][1]; } });
    side.querySelectorAll('[data-state="mixed"]').forEach((input: any) => { input.indeterminate = true; });
    if (key) (Array.from(side.querySelectorAll('[data-k]')) as any[]).filter(node => node.dataset.k === key).forEach(node => node.focus({ preventScroll: !focus }));
  }
  if (cfg.side && side) {
    panel.classList.add('has-side');
    cfg.side.bind(side, (focus = '') => { refresh(); if (focus) drawSide(focus); });
  }

  function refresh(): void {
    drawSide();
    const all = cfg.getItems();
    shown = all.filter(matches);
    if (!shown.some(item => item.id === activeId)) activeId = shown.length ? shown[0].id : null;
    const keepScroll = list.scrollTop;
    list.innerHTML = shown.length
      ? shown.map((item, i) => `
        <div class="dd-opt${item.count === 0 ? ' dd-zero' : ''}${item.locked ? ' dd-locked' : ''}" role="option" id="${optionId(i)}" data-id="${escapeHtml(item.id)}" aria-selected="${item.selected}"${item.locked ? ` aria-disabled="true" title="${escapeHtml(L('Always shown'))}"` : ''}>
          <span class="dd-check">${DD_TICK}</span>
          <span class="dd-name" title="${escapeHtml(item.tip || item.label)}">${escapeHtml(item.label)}</span>
          ${item.badges || ''}
          <span class="dd-num" title="${escapeHtml(cfg.unit())}">${item.count}</span>
          ${item.locked ? `<span class="dd-only dd-only-ghost" aria-hidden="true">${escapeHtml(L('Only'))}</span>` : `<button type="button" class="dd-only" data-only tabindex="-1" aria-label="${escapeHtml(L('Only {name}', { name: item.label }))}">${escapeHtml(L('Only'))}</button>`}
        </div>`).join('')
      : `<div class="dd-empty">${escapeHtml(selectedOnly && !query.trim() ? L('Nothing selected') : L('No {noun} match “{query}”', { noun: cfg.noun(), query: query.trim() }))}</div>`;
    list.scrollTop = keepScroll;
    const selectedTotal = all.filter(item => item.selected).length;
    const narrowed = Boolean(query.trim()) || selectedOnly;
    count.textContent = `${L('{selected} of {total} selected', { selected: selectedTotal, total: all.length })}${narrowed ? ` · ${L('{selected} of {total} shown', { selected: shown.filter(item => item.selected).length, total: shown.length })}` : ''}`;
    qClear.hidden = !query;
    selToggle.setAttribute('aria-pressed', String(selectedOnly));
    selToggle.classList.toggle('is-on', selectedOnly);
    paintActive(false);
  }

  function apply(op: 'all' | 'none' | 'toggle' | 'reset' | 'flip' | 'only', id = ''): void {
    const all = cfg.getItems();
    let next = new Set(all.filter(item => item.selected).map(item => item.id));
    const visible = shown.map(item => item.id);
    if (op === 'all') visible.forEach(v => next.add(v));
    else if (op === 'none') visible.forEach(v => next.delete(v));
    else if (op === 'toggle') visible.forEach(v => { if (next.has(v)) next.delete(v); else next.add(v); });
    else if (op === 'reset') next = new Set(all.map(item => item.id));
    else if (op === 'flip') { if (next.has(id)) next.delete(id); else next.add(id); }
    else if (op === 'only') next = new Set([id]);
    all.forEach(item => { if (item.locked) next.add(item.id); }); // locked rows stay selected whatever the operation
    cfg.onChange(next);
    refresh();
  }

  function place(): void {
    panel.style.left = '';
    panel.style.top = '';
    panel.style.bottom = '';
    panel.style.maxHeight = '';
    if (window.matchMedia('(max-width: 639px)').matches) return; // bottom sheet, positioned by CSS
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const natural = panel.offsetHeight;
    const below = window.innerHeight - rect.bottom - 16;
    const above = rect.top - 16;
    const flip = below < Math.min(natural, 360) && above > below;
    panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    panel.style.maxHeight = `${Math.max(180, flip ? above : below) - 8}px`;
    if (flip) {
      panel.style.top = 'auto';
      panel.style.bottom = `${window.innerHeight - rect.top + 8}px`;
      panel.style.transformOrigin = 'bottom left';
    } else {
      panel.style.top = `${rect.bottom + 8}px`;
      panel.style.transformOrigin = 'top left';
    }
  }

  function open(initialQuery = ''): void {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(closeTimer);
    query = initialQuery;
    selectedOnly = false;
    input.value = initialQuery;
    const firstSelected = cfg.getItems().find(item => item.selected && matches(item));
    activeId = firstSelected ? firstSelected.id : null;
    refresh();
    panel.hidden = false;
    place();
    void panel.offsetWidth; // reflow so the transition starts from the closed state
    panel.classList.add('is-open');
    backdrop.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
    const row: any = Array.from(list.querySelectorAll('.dd-opt')).find((r: any) => r.dataset.id === activeId);
    if (row) list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - list.clientHeight / 3);
    paintActive(false);
  }

  function close(restoreFocus = false): void {
    if (!isOpen) return;
    isOpen = false;
    panel.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    cfg.side?.closed();
    if (restoreFocus) trigger.focus({ preventScroll: true });
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { if (!isOpen) panel.hidden = true; }, reduceMotion() ? 0 : 200);
  }

  function move(delta: number): void {
    if (!shown.length) return;
    const index = shown.findIndex(item => item.id === activeId);
    const next = index < 0 ? (delta > 0 ? 0 : shown.length - 1) : (index + delta + shown.length) % shown.length;
    activeId = shown[next].id;
    paintActive(true);
  }

  function setQuery(value: string): void {
    query = value;
    list.scrollTop = 0;
    refresh();
  }

  trigger.addEventListener('click', () => { if (isOpen) close(); else open(); });
  trigger.addEventListener('keydown', (event: any) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(); }
    else if (event.key.length === 1 && event.key !== ' ') { event.preventDefault(); open(event.key); }
  });
  input.addEventListener('input', () => setQuery(input.value));
  input.addEventListener('keydown', (event: any) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      apply('all');
      return;
    }
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); move(1); break;
      case 'ArrowUp': event.preventDefault(); move(-1); break;
      case 'PageDown': event.preventDefault(); move(8); break;
      case 'PageUp': event.preventDefault(); move(-8); break;
      case 'Enter':
        event.preventDefault();
        if (activeId !== null && shown.some(item => item.id === activeId)) apply(event.shiftKey ? 'only' : 'flip', activeId);
        break;
      case ' ':
        if (!input.value && activeId !== null) { event.preventDefault(); apply('flip', activeId); }
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        if (input.value) { input.value = ''; setQuery(''); } else close(true);
        break;
      default:
    }
  });
  panel.addEventListener('keydown', (event: any) => {
    if (event.key === 'Escape' && event.target !== input) { event.preventDefault(); event.stopPropagation(); close(true); }
  });
  list.addEventListener('mousedown', (event: any) => event.preventDefault()); // keep focus in the search field
  list.addEventListener('pointermove', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row && row.dataset.id !== activeId) { activeId = row.dataset.id; paintActive(false); }
  });
  list.addEventListener('click', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (!row) return;
    apply(event.target.closest('[data-only]') ? 'only' : 'flip', row.dataset.id);
  });
  qClear.addEventListener('mousedown', (event: any) => event.preventDefault());
  qClear.addEventListener('click', () => { input.value = ''; setQuery(''); input.focus(); });
  panel.querySelector('.dd-close').addEventListener('click', () => close(true));
  backdrop.addEventListener('click', () => close());
  selToggle.addEventListener('click', () => { selectedOnly = !selectedOnly; list.scrollTop = 0; refresh(); input.focus({ preventScroll: true }); });
  panel.querySelectorAll('[data-act]').forEach((button: any) => {
    button.addEventListener('click', () => apply(button.dataset.act));
  });
  panel.addEventListener('focusout', (event: any) => {
    if (isOpen && event.relatedTarget && !inRoot(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', (event: any) => {
    if (isOpen && !inRoot(event.target)) close();
  });
  window.addEventListener('resize', () => { if (isOpen) place(); });
  window.addEventListener('scroll', () => { if (isOpen) place(); }, { passive: true, capture: true });
  // The panel lives at the end of <body>, so Tab at its edges hands focus back to the page order around the trigger.
  panel.addEventListener('keydown', (event: any) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(panel.querySelectorAll('input, button')).filter((node: any) => node.tabIndex >= 0 && node.offsetParent !== null);
    if (!focusable.length) return;
    const edge = event.shiftKey ? focusable[0] : focusable[focusable.length - 1];
    if (event.target !== edge) return;
    event.preventDefault();
    close();
    if (event.shiftKey) { trigger.focus({ preventScroll: true }); return; }
    const page = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
      .filter((node: any) => !panel.contains(node) && node.tabIndex >= 0 && !node.disabled && (node.offsetParent !== null || node === trigger));
    const next: any = page[page.indexOf(trigger) + 1];
    if (next) next.focus();
  });

  return { refresh, open, close, isOpen: () => isOpen, relabel: () => { relabel(); if (isOpen) refresh(); } };
}

// ---- one custom tooltip for the whole app (top layer) -------------------------

/**
 * Replaces native `title` tooltips (which the layout can neither style nor keep
 * above popovers) with a single fixed element appended to <body> and sitting at
 * the highest z-index. Works by delegation, so rows and headers that re-render
 * need no wiring: on first hover or keyboard focus a `title` moves to `data-tip`
 * (and becomes the aria-label of an icon-only control). Shown after a short
 * hover delay, on a press and hold on a touch screen (a normal tap is never
 * held back) or immediately on keyboard focus, flipped above the element when
 * there is no room below, clamped to the viewport, hidden on Esc, scroll or press.
 */
function initTooltips(): void {
  const tip = document.createElement('div');
  tip.id = 'hub-tooltip';
  tip.className = 'hub-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let current: any = null;
  let timer: any = 0;
  let pointerX = 0;
  let byHold = false; // shown by a press and hold: stays when the finger is lifted, until the next tap or a scroll

  const textOf = (node: any): string => {
    const title = node.getAttribute('title');
    if (title) {
      node.setAttribute('data-tip', title);
      node.removeAttribute('title');
      if (!node.hasAttribute('aria-label') && !(node.textContent || '').trim()) node.setAttribute('aria-label', title);
    }
    return node.getAttribute('data-tip') || '';
  };
  const targetOf = (node: any): any => (node && typeof node.closest === 'function' ? node.closest('[title], [data-tip]') : null);

  function hide(): void {
    clearTimeout(timer);
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    byHold = false;
    tip.classList.remove('is-open');
  }

  function show(node: any): void {
    const text = textOf(node);
    if (!text || !document.contains(node)) { hide(); return; }
    current = node;
    node.setAttribute('aria-describedby', 'hub-tooltip');
    // "head, empty line, lines": the head is bold (tipText); any other text is shown as it is
    const cut = text.indexOf('\n\n');
    tip.textContent = cut > 0 ? text.slice(cut + 1) : text;
    if (cut > 0) { const head = document.createElement('strong'); head.textContent = text.slice(0, cut); tip.prepend(head); }
    tip.style.left = '0px';
    tip.style.top = '0px';
    const rect = node.getBoundingClientRect();
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const anchor = rect.width > 240 && pointerX >= rect.left && pointerX <= rect.right ? pointerX : rect.left + rect.width / 2;
    const left = Math.max(8, Math.min(anchor - width / 2, window.innerWidth - width - 8));
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    tip.classList.add('is-open');
  }

  document.addEventListener('pointerover', (event: any) => {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    const node = targetOf(event.target);
    if (node === current && tip.classList.contains('is-open')) return;
    hide();
    if (node) { textOf(node); timer = setTimeout(() => show(node), 350); }
  });
  document.addEventListener('pointerout', (event: any) => {
    if (byHold) return;
    if (current && !current.contains(event.relatedTarget)) hide();
    else if (!current) clearTimeout(timer);
  });
  document.addEventListener('focusin', (event: any) => {
    const node = targetOf(event.target);
    if (node && document.documentElement.hasAttribute(KEYS_ATTR)) { hide(); show(node); } // the focus a click leaves behind shows nothing
  });
  document.addEventListener('focusout', () => { if (!byHold) hide(); });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape') hide(); });
  // Touch: press and hold shows the tooltip, a tap works at once as before; only the click that ends a hold is swallowed
  let holdX = 0;
  let holdY = 0;
  let held = false;
  document.addEventListener('pointerdown', (event: any) => {
    hide();
    held = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const node = targetOf(event.target);
    if (!node || (event.target.matches && event.target.matches('input:not([type=checkbox]), textarea, select'))) return; // a hold on a field selects its text
    holdX = pointerX = event.clientX;
    holdY = event.clientY;
    timer = setTimeout(() => { held = true; show(node); byHold = true; }, 500);
  });
  document.addEventListener('pointermove', (event: any) => {
    if (event.pointerType === 'touch' && !held && Math.hypot(event.clientX - holdX, event.clientY - holdY) > 10) clearTimeout(timer);
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, (event: any) => { if (event.pointerType === 'touch') clearTimeout(timer); }));
  document.addEventListener('contextmenu', event => { if (held) event.preventDefault(); });
  document.addEventListener('click', event => {
    if (!held) return;
    held = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  // A scroll hides an open tooltip but must not cancel one still waiting for its hover delay (layout code scrolls on its own).
  window.addEventListener('scroll', () => { if (tip.classList.contains('is-open')) hide(); }, { passive: true, capture: true });
  window.addEventListener('resize', hide);
}

// ---- facet suggestions under the main search input ---------------------------

type Suggestion = { kind: 'exchange' | 'sector'; id: string; label: string; count: number; selected: boolean };

/**
 * While the user types a word in the catalog search, offers the matching
 * exchange and sector values (with stock counts). Picking one adds it to the
 * same selection the checkbox dropdowns edit (or selects only it while nothing
 * is filtered yet; Shift+Enter or the "Only" button always means only it) and
 * removes the typed word. Down/Up move (nothing is active until then, so plain
 * typing and Enter are untouched), Enter picks, Esc closes.
 */
function initSearchSuggest(): void {
  const input = el.searchInput;
  const panel = el.searchSuggest;
  let items: Suggestion[] = [];
  let term: SearchTerm | null = null;
  let active = -1;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'search-suggest');
  input.setAttribute('aria-expanded', 'false');

  const isOpen = () => !panel.hidden;
  function close(): void {
    items = [];
    active = -1;
    panel.hidden = true;
    panel.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function paint(): void {
    panel.innerHTML = items.map((item, i) => `
      <div class="dd-opt${i === active ? ' is-active' : ''}" role="option" id="sg-o${i}" data-i="${i}" aria-selected="${item.selected}">
        <span class="sg-kind sg-${item.kind}">${escapeHtml(item.kind === 'exchange' ? L('Exchange') : L('Sector'))}</span>
        <span class="dd-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
        <span class="dd-num" title="${escapeHtml(L('stocks'))}">${item.count}</span>
        <button type="button" class="dd-only" data-only tabindex="-1" aria-label="${escapeHtml(L('Only {name}', { name: item.label }))}">${escapeHtml(L('Only'))}</button>
      </div>`).join('') + `<div class="sg-hint">${escapeHtml(L('Enter adds to the selection, Shift+Enter shows only this'))}</div>`;
    if (active >= 0) input.setAttribute('aria-activedescendant', `sg-o${active}`);
    else input.removeAttribute('aria-activedescendant');
  }

  function update(): void {
    close();
    if (!isCatalogTab(state.activeTab) || !store || document.activeElement !== input) return;
    const terms = parseSearchTerms(input.value);
    const last = terms[terms.length - 1];
    if (!last || last.end !== input.value.trimEnd().length) return; // only the word being typed
    if (last.field && last.field !== 'exchange' && last.field !== 'sector') return;
    const needle = last.value;
    const rank = (label: string) => (label.toLowerCase().startsWith(needle) ? 0 : 1);
    const pool: Suggestion[] = [];
    if (!last.field || last.field === 'exchange') exchangeItems.filter(item => item.id).forEach(item => pool.push({ kind: 'exchange', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    if (!last.field || last.field === 'sector') sectorItems.filter(item => item.id).forEach(item => pool.push({ kind: 'sector', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    const matched = pool.filter(item => item.label.toLowerCase().includes(needle));
    const pick = (kind: string) => matched.filter(item => item.kind === kind).sort((a, b) => rank(a.label) - rank(b.label) || b.count - a.count || collator.compare(a.label, b.label)).slice(0, 5);
    items = [...pick('exchange'), ...pick('sector')];
    if (!items.length) return;
    term = last;
    paint();
    sizeSearchPanel(panel);
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  function choose(index: number, only: boolean): void {
    const item = items[index];
    if (!item || !term) return;
    const kindItems = item.kind === 'exchange' ? exchangeItems : sectorItems;
    const current = new Set(kindItems.filter(entry => entry.selected).map(entry => entry.id));
    const everything = current.size === kindItems.length;
    const next = only || everything ? new Set([item.id]) : new Set(Array.from(current).concat(item.id));
    const value = input.value;
    input.value = `${value.slice(0, term.start)}${value.slice(term.end)}`.replace(/\s{2,}/g, ' ').trimStart();
    setCurrentQuery(input.value.trim());
    updateSearchClearBtn();
    close();
    if (item.kind === 'exchange') applyExchangeSelection(next);
    else applySectorSelection(next);
    exchangeDd?.refresh();
    sectorDd?.refresh();
    input.focus();
  }

  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', () => close());
  input.addEventListener('keydown', (event: any) => {
    if (!isOpen()) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % items.length; paint(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = active <= 0 ? items.length - 1 : active - 1; paint(); }
    else if (event.key === 'Enter' && active >= 0) { event.preventDefault(); choose(active, event.shiftKey); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') close();
  });
  panel.addEventListener('mousedown', (event: any) => event.preventDefault()); // keep focus in the input
  panel.addEventListener('pointermove', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row && Number(row.dataset.i) !== active) { active = Number(row.dataset.i); paint(); }
  });
  panel.addEventListener('click', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row) choose(Number(row.dataset.i), Boolean(event.target.closest('[data-only]')));
  });
  el.searchClearBtn.addEventListener('click', close);
}

// =========================================================================
// 7. Table rendering, sorting & tooltips
// =========================================================================

function render(keepRows = true): void {
  const anchor = captureViewAnchor();
  ensureValidTab();
  updateSearchClearBtn();
  renderTabs();
  renderFilters();
  renderBlacklistPanel();
  animateTableUpdate();
  if (isDetailTab(state.activeTab)) renderDetailTable(detailTabKey(state.activeTab));
  else renderCatalogTable(keepRows && anchor.tab === state.activeTab ? anchor : null);
  renderFilterControls();
  renderTableActions();
  fitTableHeight();
  syncHeadHeight();
  renderStaticLoadSentinel();
  restoreViewAnchor(anchor, keepRows);
  applySavedView();
  lastRenderedTab = state.activeTab;
}

let suppressTableAnimation = false;

function animateTableUpdate(): void {
  if (suppressTableAnimation) return;
  el.tableBody.classList.remove('table-content-enter');
  void el.tableBody.offsetWidth; // reflow to restart the animation
  el.tableBody.classList.add('table-content-enter');
}

// ---- keep the view where it was across re-renders (filter or search removed, columns changed) ----

type ViewAnchor = { tab: string; top: number; left: number; cols: number; col: number; colOffset: number; rows: { key: string; offset: number }[] };
let lastRenderedTab = '';

/** The refresh animation of the table body moves every row by a few px for a moment: measure without it. */
function tbodyShift(): number {
  try { return new DOMMatrix(getComputedStyle(el.tableBody).transform).m42; } catch { return 0; }
}

/** Right edge of the sticky leading columns: the first horizontally scrolling column starts here. */
function stickyEdge(): number {
  const box = el.tableScroll;
  const origin = box.getBoundingClientRect().left + box.clientLeft;
  let edge = origin;
  // from the CSS offset and width, not from the rect: a cell that has not stuck yet sits further right
  el.tableHead.querySelectorAll('tr:first-child th[class*="sticky-col"]').forEach((th: any) => {
    const left = parseFloat(getComputedStyle(th).left);
    if (Number.isFinite(left)) edge = Math.max(edge, origin + left + th.offsetWidth);
  });
  return edge;
}

/** Remembers the rows visible under the sticky header (with their offsets) and the first visible scrolling column. */
function captureViewAnchor(): ViewAnchor {
  const box = el.tableScroll;
  const boxRect = box.getBoundingClientRect();
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  const anchor: ViewAnchor = { tab: lastRenderedTab, top: box.scrollTop, left: box.scrollLeft, cols: 0, col: -1, colOffset: 0, rows: [] };
  catalogViewRows = Math.max(1, Math.ceil(box.clientHeight / catalogRowHeight));
  const shift = tbodyShift();
  for (const tr of Array.from(el.tableBody.rows) as any[]) {
    const rect = tr.getBoundingClientRect();
    if (rect.bottom <= headBottom + 1) continue; // a sliver under the head is not the row the reader sees (scrollTop is whole px, rows are not)
    if (rect.top >= boxRect.bottom || anchor.rows.length >= 40) break;
    const key = tr.dataset.key || tr.dataset.ticker;
    if (key) anchor.rows.push({ key, offset: rect.top - shift - headBottom });
  }
  const cells = Array.from(el.tableHead.querySelectorAll('tr:first-child th')) as any[];
  const edge = stickyEdge();
  anchor.cols = cells.length;
  anchor.col = cells.findIndex(th => !/sticky-col/.test(th.className) && th.getBoundingClientRect().right > edge + 1);
  if (anchor.col >= 0) anchor.colOffset = cells[anchor.col].getBoundingClientRect().left - edge;
  return anchor;
}

/** Puts the first remembered row that still exists back at its old offset and the same column at its old place; falls back to the top when none of the visible rows survived. */
function restoreViewAnchor(anchor: ViewAnchor, keepRows: boolean): void {
  if (anchor.tab !== state.activeTab) return;
  const box = el.tableScroll;
  if (keepRows && isCatalogTab(state.activeTab)) {
    // the anchor row may sit outside the mounted window (a saved view): mount a window around it (not every row above it).
    // render() already mounted its window around the anchor, so there this finds the row mounted and mounts nothing
    const at = catalogAnchorIndex(anchor);
    if (at >= 0 && (at >= catalogRenderedCount || at < catalogRenderedFrom)) mountCatalogWindow(catalogAnchorTop(anchor, at));
  }
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  if (keepRows && anchor.rows.length) {
    const byKey = new Map<string, any>();
    for (const tr of Array.from(el.tableBody.rows) as any[]) {
      const key = tr.dataset.key || tr.dataset.ticker;
      if (key) byKey.set(key, tr);
    }
    const hit = anchor.rows.find(row => byKey.has(row.key));
    box.scrollTop = hit ? box.scrollTop + byKey.get(hit.key).getBoundingClientRect().top - tbodyShift() - headBottom - hit.offset : 0;
  } else if (!keepRows) box.scrollTop = anchor.top;
  const cells = Array.from(el.tableHead.querySelectorAll('tr:first-child th')) as any[];
  if (anchor.col >= 0 && cells.length === anchor.cols) box.scrollLeft += cells[anchor.col].getBoundingClientRect().left - stickyEdge() - anchor.colOffset;
  else box.scrollLeft = anchor.left;
}

// ---- remember the view per tab across page loads and tab switches ----

const VIEW_KEY = THEME_KEY.replace(/-theme$/, '') + '-view';
type SavedView = Pick<ViewAnchor, 'rows' | 'col' | 'colOffset' | 'cols'>;
let savedViews: Record<string, SavedView> = {};
try {
  const stored = JSON.parse(lsGet(VIEW_KEY) || '{}');
  if (stored && typeof stored === 'object') savedViews = stored;
} catch { /* unreadable storage: start from the top */ }
const settledViewTabs = new Set<string>();
let saveViewTimer: any = 0;

/**
 * A tab is restored once its rows exist and the feed is loaded
 * and their height has stopped changing for a few frames: right after the first render the CDN styles are not applied yet,
 * so positions measured then would be wrong.
 */
const restoringViewTabs = new Set<string>();

/**
 * Resolves when the saved view of the tab being rendered has been put back (or at once when there is nothing to restore).
 * The loading spinner waits for it: the restore re-mounts rows and scrolls, and without the spinner that was a lag right after it.
 */
let viewRestoreDone: Promise<void> = Promise.resolve();
let finishViewRestore: () => void = () => {};

function applySavedView(): void {
  const tab = state.activeTab;
  if (!!state.loading || !el.tableBody.querySelector('tr[data-key], tr[data-ticker]')) return;
  const first = !settledViewTabs.has(tab);
  if (!first && lastRenderedTab === tab) return;
  if (restoringViewTabs.has(tab)) return;
  const saved = savedViews[tab];
  if (!saved || !Array.isArray(saved.rows)) { settledViewTabs.add(tab); return; }
  restoringViewTabs.add(tab);
  viewRestoreDone = new Promise<void>(resolve => { finishViewRestore = resolve; });
  let lastHeight = -1;
  let stable = 0;
  let frames = 0;
  const step = (): void => {
    if (state.activeTab !== tab) { restoringViewTabs.delete(tab); finishViewRestore(); return; }
    const row: any = el.tableBody.querySelector('tr[data-key], tr[data-ticker]');
    const height = row ? row.getBoundingClientRect().height : -1;
    stable = height === lastHeight ? stable + 1 : 0;
    lastHeight = height;
    if (stable < 3 && ++frames < 120) { requestAnimationFrame(step); return; }
    restoringViewTabs.delete(tab);
    settledViewTabs.add(tab);
    restoreViewAnchor({ tab, top: 0, left: 0, cols: saved.cols, col: saved.col, colOffset: saved.colOffset, rows: saved.rows }, true);
    finishViewRestore();
  };
  requestAnimationFrame(step);
}

function saveView(): void {
  const tab = state.activeTab;
  if (!settledViewTabs.has(tab)) return;
  const anchor = captureViewAnchor();
  if (!anchor.rows.length) return;
  savedViews[tab] = { cols: anchor.cols, col: anchor.col, colOffset: anchor.colOffset, rows: anchor.rows.slice(0, 5) };
  lsSet(VIEW_KEY, JSON.stringify(savedViews));
}

el.tableScroll.addEventListener('scroll', () => { clearTimeout(saveViewTimer); saveViewTimer = setTimeout(saveView, 250); }, { passive: true });
window.addEventListener('pagehide', saveView);

function currentQuery(): string {
  return state.queryByTab[state.activeTab] || '';
}

function setCurrentQuery(value: string): void {
  if (value) state.queryByTab[state.activeTab] = value;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

function saveActiveTabQuery(): void {
  const query = (el.searchInput.value || '').trim();
  if (query) state.queryByTab[state.activeTab] = query;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

function updateSearchClearBtn(): void {
  el.searchClearBtn.classList.toggle('hidden', !el.searchInput.value);
}

function syncSearchInput(): void {
  const query = currentQuery();
  if (document.activeElement !== el.searchInput && el.searchInput.value !== query) {
    el.searchInput.value = query;
  }
  syncSearchPlaceholder(isCatalogTab(state.activeTab) ? '' : tabLabel(state.activeTab));
  updateSearchClearBtn();
}

function filterRows(rows: any[]): any[] {
  const tokens = normalizeSearchText(currentQuery()).split(/\s+/).filter(Boolean);
  if (!tokens.length) return rows;
  return rows.filter(row => {
    const text = String(row.searchIndex || '');
    return tokens.every(token => text.includes(token));
  });
}

function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || value === DASH || value === '—' || value === '-' || (typeof value === 'number' && Number.isNaN(value));
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const an = numberOrNull(a);
  const bn = numberOrNull(b);
  if (an !== null && bn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(a))) return an - bn;
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
}

/** Generic sort for the small tabs (detail sheets); empty values always sort last. */
function sortRows(rows: any[]): any[] {
  if (state.sortKey === 'rank') return rows;
  const direction = state.sortDir === 'asc' ? 1 : -1;
  const key = state.sortKey;
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    const ae = isEmptyValue(av);
    const be = isEmptyValue(bv);
    if (ae || be) return ae && be ? 0 : ae ? 1 : -1;
    return compareValues(av, bv) * direction;
  });
}

function sortHeader(label: string, key: string, numeric = false, extraClass = '', badge = '', tip = ''): string {
  const active = state.sortKey === key;
  const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
  const align = numeric ? ' text-right' : '';
  const tooltip = tip || gridTipText(label);
  return `<th class="py-3.5 px-4${align}${extraClass ? ' ' + extraClass : ''}" title="${escapeHtml(tooltip)}"><div class="flex items-center gap-1.5${numeric ? ' justify-end' : ''}"><button data-sort="${escapeHtml(key)}" title="${escapeHtml(tooltip)}" class="uppercase tracking-wider hover:text-blue-600 dark:hover:text-blue-400 focus:outline-hidden focus-visible:text-blue-600 dark:focus-visible:text-blue-400">${escapeHtml(label)}${arrow}</button>${badge}</div></th>`;
}

/** Header badge with the column type (auto-detected or set by the user); click cycles the type, Shift+click returns to auto-detection. */
function typeBadgeHtml(scope: string, key: string, type: ColType, detected: ColType): string {
  const overridden = type !== detected;
  const title = overridden
    ? L('Column type: {type} (set by you, detected: {detected}). Click to cycle the type, Shift+click to return to auto-detection.', { type: L(COL_TYPE_NAMES[type]), detected: L(COL_TYPE_NAMES[detected]) })
    : L('Column type: {type} (auto-detected). Click to cycle the type, Shift+click to return to auto-detection.', { type: L(COL_TYPE_NAMES[type]) });
  return `<button type="button" data-type-col="${escapeHtml(key)}" data-filter-scope="${escapeHtml(scope)}" title="${escapeHtml(title)}" class="type-badge ${COL_TYPE_CLASSES[type]}${overridden ? ' is-override' : ''}">${COL_TYPE_LABELS[type]}</button>`;
}

type FilterCell = { key: string; label: string; type: ColType; extraClass: string };

/** The row of filter inputs under the column headers, one per column; a column whose expression does not parse shows the error in red. */
function filterRowHtml(scope: string, cells: FilterCell[], leading: string): string {
  return `<tr class="filter-row">${leading}${cells.map(cell => {
    const expression = filterExpressionFor(scope, cell.key);
    const active = expression.trim() !== '';
    const compiled = active ? compileFilter(expression, cell.type) : null;
    const error = compiled && !compiled.ok ? compiled.error : '';
    const help = `${error ? L('Cannot apply this filter: {error}.', { error }) + '\n' : ''}${COL_TYPE_HELP[cell.type].split('\n').map(line => L(line)).join('\n')}`;
    return `<th class="filter-cell${cell.extraClass ? ' ' + cell.extraClass : ''}"><div class="filter-wrap"><input type="text" data-filter-col="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" value="${escapeHtml(expression)}" placeholder="${escapeHtml(COL_TYPE_PLACEHOLDERS[cell.type])}" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(L('Filter {name}', { name: cell.label }))}" title="${escapeHtml(help)}" class="filter-input${active ? ' is-active' : ''}${error ? ' is-invalid' : ''}" />${active ? `<button type="button" data-clear-filter="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" class="filter-clear" title="${escapeHtml(L('Clear this filter'))}" aria-label="${escapeHtml(L('Clear the {name} filter', { name: cell.label }))}">${uiIcon('close', true)}</button>` : ''}</div></th>`;
  }).join('')}</tr>`;
}
const STICKY_RANK_TIP = 'Sticky rank: the position of the row in the table sorted by the current column, before the column filters. Column filters only hide rows, so the numbers keep gaps (1, 4, 7...); the sort, the search and the top panel (Watchlist, exchanges, sectors, blacklist, hide stale) rank again. Sticky # off: 1..N of the shown rows.';

function indexHeader(): string {
  return `<th class="py-3.5 px-4 w-12 text-center" title="${escapeHtml(state.stickyRank && currentFilterScope() ? L(STICKY_RANK_TIP) : columnTipText('#'))}">#</th>`;
}

function useHeader(): string {
  const ids = catalogIds();
  const keys = store ? store.ticker : [];
  const allSelected = ids.length > 0 && ids.every(id => state.selected.has(keys[id]));
  return `<th class="catalog-sticky-col catalog-sticky-use py-3.5 px-4 w-20 text-center" title="${escapeHtml(columnTipText('use'))}">
    <div class="inline-flex items-center justify-center gap-1">
      <input type="checkbox" id="select-all-checkbox" ${allSelected ? 'checked' : ''} class="ui-check" title="${escapeHtml(L('Select / Deselect all visible stocks'))}" />
      <span>${escapeHtml(L('Use'))}</span>
    </div>
  </th>`;
}

function bindSortHeaders(): void {
  el.tableHead.querySelectorAll('button[data-sort]').forEach((button: any) => {
    button.addEventListener('click', () => {
      const key = button.dataset.sort || 'rank';
      if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else {
        state.sortKey = key;
        state.sortDir = ASC_FIRST_KEYS.includes(key) ? 'asc' : 'desc';
      }
      rememberSortForCurrentTab();
      renderBusy(false);
    });
  });
}

function bindSelectAllCheckbox(): void {
  const checkbox = el.tableHead.querySelector('#select-all-checkbox');
  if (!checkbox) return;
  checkbox.addEventListener('change', (event: any) => {
    event.stopPropagation();
    toggleVisibleSelection(Boolean(event.target.checked));
  });
  checkbox.addEventListener('click', (event: any) => event.stopPropagation());
}

function sourceBadge(id: number): string {
  if (!store) return '';
  const cls = store.num.basisCls[id];
  const badge = BASIS_BADGES[Number.isFinite(cls) ? String(cls) : 'none'];
  const row = store.raw[id];
  const title = `${row.fundamentalsBasis || L('unavailable')}${row.fundamentalsAsOf ? ` (${L('fiscal year ended {date}', { date: row.fundamentalsAsOf })})` : ''}`;
  return `<span class="src-badge ${badge.cls}" title="${escapeHtml(title)}">${badge.label}</span>`;
}

function formatByFmt(fmt: CellFormat | 'text', value: number): string {
  return fmt === 'pct' ? formatPercent(value) : fmt === 'x' ? formatRatio(value) : fmt === 'pp' ? formatPoints(value)
    : fmt === 'money' ? formatMoney(value) : fmt === 'price' ? formatPrice(value) : formatInteger(value);
}

/** The day of a kept market cap or multiple beside its value; empty when it is as new as the price */
function oldValuationHtml(raw: any, key: string): string {
  const day = numberOrNull((raw?.metrics || {})[key]) === null ? null : oldValuationDate(raw, key);
  return day ? ` <small class="old-valuation" title="${escapeHtml(L('Yahoo gives no new market cap of this company. This number is from {date}, the price is newer', { date: day }))}">${escapeHtml(day)}</small>` : '';
}

function visibleCols(): Col[] {
  return COLS.filter(col => !state.hiddenCols.has(col.key));
}

function cellHtml(col: Col, id: number): string {
  const s = store;
  if (!s) return '';
  const numCls = 'py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300';
  if (col.key === 'redFlags') {
    const flags = redFlagsOf(buyResultOf(s.raw[id]));
    const shown = redFlagsText(flags, j => buyLabel(j.id));
    const full = flags.map(j => `${pick(BUY_DEF_NAME[j.id])} ${buyInt(j.score ?? 0)}: ${pick(j.why)}`).join('\n');
    return `<td class="py-2.5 px-4 text-slate-700 dark:text-slate-300"${full ? ` title="${escapeHtml(full)}"` : ''}>${escapeHtml(shown) || DASH}</td>`;
  }
  if (col.fmt === 'basis') return `<td class="py-2.5 px-4">${sourceBadge(id)}</td>`;
  if (col.fmt === 'text') return `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">${escapeHtml(s.text[col.key][id] ? L(s.text[col.key][id]) : DASH)}</td>`;
  if (col.fmt === 'date') {
    const text = dateColumnText(col.key, s.raw[id]);
    const stale = col.key === 'perfTs' && isStaleId(id);
    const tip = stale ? ` title="${escapeHtml(text ? L('The last price is older than {days} days', { days: state.staleDays }) : L('Return as-of date is unknown'))}"` : '';
    return `<td class="py-2.5 px-4 font-mono ${stale ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}"${tip}>${escapeHtml(text || DASH)}</td>`;
  }
  if (col.key === 'range52w') {
    // the shared 52-week range cell (bar and tooltip); a stock's range is the lowest and highest daily close, measured on the price
    const m = s.raw[id].metrics || {};
    return range52wCellHtml({ range52w: m.range52w, week52Low: m.week52Low, week52High: m.week52High, range52wClose: m.price, range52wAsOf: m.performanceAsOf || s.raw[id].asOfDate, range52wBasis: 'Close' }, numCls);
  }
  if (SCORE_COLUMN_KEYS.includes(col.key)) return `<td class="${numCls}">${scoreBadgeHtml(col.key, id)}</td>`;
  if (BUY_SIGNED_KEYS.includes(col.key)) {
    const v = s.num[col.key][id];
    if (!Number.isFinite(v)) return `<td class="${numCls}">${DASH}</td>`;
    return `<td class="${numCls}"><span class="${v > 0 ? 'tp-good' : v < 0 ? 'tp-bad' : ''}">${v > 0 ? '+' : ''}${formatInteger(v)}</span></td>`;
  }
  // a metric that does not apply to the business type (FCF of a bank, P/E of a REIT): grey, the reason in the tooltip (owner 2026-11-19)
  const naType = businessType(s.industryText[id] || null, s.raw[id].metrics);
  if (isNotApplicable(naType, col.key)) {
    const reason = notApplicableReason(naType, col.key);
    return `<td class="${numCls} cell-na" title="${escapeHtml(reason ? pick(reason) : '')}">${formatByFmt(col.fmt, s.num[col.key][id])}</td>`;
  }
  return `<td class="${numCls}">${formatByFmt(col.fmt, s.num[col.key][id])}${oldValuationHtml(s.raw[id], col.key)}</td>`;
}

function stockRowHtml(id: number, index: number, cols: Col[]): string {
  const s = store;
  if (!s) return '';
  const key = s.ticker[id];
  const selected = state.selected.has(key);
  const numCls = 'py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300';
  return `
        <tr data-key="${escapeHtml(key)}" class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30 ${selected ? 'selected-row' : ''}">
          <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${catalogRowNumber(id, index)}</td>
          <td class="catalog-sticky-col catalog-sticky-use py-2.5 px-4 text-center">
            <div class="inline-flex items-center justify-center gap-1.5">
              <input data-checkbox="${escapeHtml(key)}" type="checkbox" ${selected ? 'checked' : ''} class="ui-check" aria-label="${escapeHtml(L('Use {ticker}', { ticker: key }))}" />
              <button data-blacklist="${escapeHtml(key)}" class="row-x" title="${escapeHtml(L('Blacklist {ticker} - hide it from All Stocks', { ticker: key }))}">${uiIcon('close', true)}</button>
            </div>
          </td>
          <td class="catalog-sticky-col catalog-sticky-ticker py-2.5 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400"><button type="button" class="tp-open" data-page="${escapeHtml(key)}" title="${escapeHtml(t('tp.open.tip', { ticker: key }))}">${escapeHtml(key)}</button></td>
          ${state.hiddenCols.has('name') ? '' : `<td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium" title="${escapeHtml(s.name[id])}">${escapeHtml(s.name[id])}</td>`}
          ${state.hiddenCols.has('exchange') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300">${escapeHtml(s.exchangeText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('sector') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300">${escapeHtml(s.sectorText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('industry') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300" title="${escapeHtml(s.industryText[id])}">${escapeHtml(s.industryText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('price') ? '' : `<td class="${numCls}">${formatPrice(s.num.price[id])}</td>`}
          ${state.hiddenCols.has('marketCap') ? '' : `<td class="${numCls}">${formatMoney(s.num.marketCap[id])}${oldValuationHtml(s.raw[id], 'marketCap')}</td>`}
          ${state.hiddenCols.has('presets') ? '' : `<td class="py-2 px-4 scr-badges">${presetBadgesHtml(id)}</td>`}
          ${scoringCellsHtml(id)}
          ${cols.map(col => cellHtml(col, id)).join('')}
        </tr>
      `;
}

const FIXED_COLUMNS = 3; // #, Use, Ticker

function catalogColspan(): number {
  return FIXED_COLUMNS + BASE_FILTER_COLUMNS.filter(col => col.key !== MANDATORY_COLUMN && !state.hiddenCols.has(col.key)).length + visibleCols().length;
}

/**
 * The catalog keeps at most CATALOG_WINDOW rows in the DOM, however long the list is. Rows before and after the window are one
 * spacer row each (as tall as the rows they stand for), so the scrollbar and the scroll offsets stay true. Mounting costs about
 * 6 microseconds per cell and every mounted row is laid out again with each change, so a DOM that only grows (1400 rows = 0.9 s per
 * rebuild) gets slower the further the reader scrolls; a fixed window costs the same at row 50 and at row 5000.
 */
function catalogSpacerHtml(side: 'top' | 'bottom', rows: number): string {
  return `<tr id="catalog-${side}-spacer" aria-hidden="true"><td colspan="${catalogColspan()}" style="height:${Math.round(rows * catalogRowHeight)}px;padding:0;border:0"></td></tr>`;
}

function catalogWindowHtml(from: number, to: number, cols: Col[]): string {
  const ids = catalogVisibleIds;
  let html = from > 0 ? catalogSpacerHtml('top', from) : '';
  for (let i = from; i < to; i++) html += stockRowHtml(ids[i], i, cols);
  if (to < ids.length) html += catalogSpacerHtml('bottom', ids.length - to);
  return html;
}

/**
 * The median height of the mounted rows: a few rows wrap to two or three lines (long flags, names), and with a window of 60 rows
 * the first row alone can be such a row; a spacer sized by it would put the rows far away from where the scroll offset looks for them.
 */
function measureCatalogRowHeight(): void {
  const heights = (Array.from(el.tableBody.querySelectorAll('tr[data-key]')) as HTMLElement[]).map(row => row.getBoundingClientRect().height).sort((a, b) => a - b);
  const height = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  if (height <= 10 || Math.abs(height - catalogRowHeight) < 0.5) return;
  catalogRowHeight = height;
  // the spacers were sized with the old height (another list, a language with longer texts): resize them, or the scroll offset
  // would point at rows far from the mounted window and the next scroll would jump
  const len = catalogVisibleIds.length;
  const top = el.tableBody.querySelector('#catalog-top-spacer td') as HTMLElement | null;
  const bottom = el.tableBody.querySelector('#catalog-bottom-spacer td') as HTMLElement | null;
  if (top) top.style.height = `${Math.round(catalogRenderedFrom * height)}px`;
  if (bottom) bottom.style.height = `${Math.round(Math.max(0, len - catalogRenderedCount) * height)}px`;
}

/** Replaces the mounted rows with [from, to) from scratch (a jump, a new sort or filter, a restored position). */
function mountCatalogRows(from: number, to: number): void {
  catalogRenderedFrom = from;
  catalogRenderedCount = to;
  el.tableBody.innerHTML = catalogWindowHtml(from, to, visibleCols());
  measureCatalogRowHeight();
  rememberCatalogColumnWidths();
}

/**
 * Rows in the window: CATALOG_WINDOW, more on a viewport so tall that the window would move on every step of scrolling
 * (the viewport plus a margin on both sides must fit with room to spare).
 */
function catalogWindowRows(): number {
  return Math.max(CATALOG_WINDOW, Math.ceil((catalogViewRows + 2 * CATALOG_MARGIN + 2) / CATALOG_STEP) * CATALOG_STEP);
}

/** Start of the window that puts row `at` at the top of a viewport in the middle of the window (what ensureCatalogWindow keeps while scrolling). */
function catalogWindowFrom(at: number): number {
  const size = catalogWindowRows();
  const around = Math.max(0, Math.floor((size - catalogViewRows) / 2));
  return Math.max(0, Math.min(catalogVisibleIds.length - size, at - around));
}

/** Position in catalogVisibleIds of the first remembered row of the anchor that is still listed, -1 when none is. */
function catalogAnchorIndex(anchor: ViewAnchor): number {
  if (!store || !anchor.rows.length) return -1;
  const wanted = new Map<string, number>();
  anchor.rows.forEach((row, i) => { if (!wanted.has(row.key)) wanted.set(row.key, i); });
  let best = -1;
  let bestRank = Infinity;
  const ids = catalogVisibleIds;
  for (let i = 0; i < ids.length; i++) {
    const rank = wanted.get(store.ticker[ids[i]]);
    if (rank !== undefined && rank < bestRank) { best = i; bestRank = rank; if (rank === 0) break; }
  }
  return best;
}

/** Position of the row that will stand at the top of the viewport once row `at` is back at its remembered offset: the rows above it may have left the list. */
function catalogAnchorTop(anchor: ViewAnchor, at: number): number {
  const key = store ? store.ticker[catalogVisibleIds[at]] : '';
  const row = anchor.rows.find(item => item.key === key);
  return row ? Math.max(0, at - Math.max(0, Math.ceil(row.offset / catalogRowHeight))) : at;
}

/** Mounts the window around one row of the catalog (a saved scroll position). */
function mountCatalogWindow(center: number): void {
  const from = catalogWindowFrom(center);
  mountCatalogRows(from, Math.min(catalogVisibleIds.length, from + catalogWindowRows()));
}

/**
 * Moves the window to [newFrom, newTo): rows that leave are removed, rows that enter are added at that end, the rows in
 * between stay (no rebuild); the row at the top of the viewport is kept at the same place on the screen.
 */
function slideCatalogWindow(newFrom: number, newTo: number): void {
  const oldFrom = catalogRenderedFrom;
  const oldTo = catalogRenderedCount;
  if (newFrom === oldFrom && newTo === oldTo) return;
  if (newTo <= oldFrom || newFrom >= oldTo) { mountCatalogRows(newFrom, newTo); return; } // nothing in common: a jump
  const ids = catalogVisibleIds;
  const cols = visibleCols();
  const tbody = el.tableBody;
  const rows = Array.from(tbody.querySelectorAll('tr[data-key]')) as HTMLElement[]; // rows[k] is the row oldFrom + k
  const kept = rows.slice(Math.max(0, newFrom - oldFrom), Math.min(rows.length, newTo - oldFrom));
  if (!kept.length) { mountCatalogRows(newFrom, newTo); return; }
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  const anchor = kept.find(row => row.getBoundingClientRect().bottom > headBottom) || kept[0];
  const anchorTop = anchor.getBoundingClientRect().top;
  for (let i = oldFrom; i < Math.min(newFrom, oldTo); i++) rows[i - oldFrom].remove();
  for (let i = Math.max(newTo, oldFrom); i < oldTo; i++) rows[i - oldFrom].remove();
  if (newFrom < oldFrom) {
    let html = '';
    for (let i = newFrom; i < oldFrom; i++) html += stockRowHtml(ids[i], i, cols);
    kept[0].insertAdjacentHTML('beforebegin', html);
  }
  if (newTo > oldTo) {
    let html = '';
    for (let i = oldTo; i < newTo; i++) html += stockRowHtml(ids[i], i, cols);
    kept[kept.length - 1].insertAdjacentHTML('afterend', html);
  }
  const top = tbody.querySelector('#catalog-top-spacer') as HTMLElement | null;
  const bottom = tbody.querySelector('#catalog-bottom-spacer') as HTMLElement | null;
  if (newFrom > 0) {
    if (top) (top.firstElementChild as HTMLElement).style.height = `${Math.round(newFrom * catalogRowHeight)}px`;
    else tbody.insertAdjacentHTML('afterbegin', catalogSpacerHtml('top', newFrom));
  } else if (top) top.remove();
  if (newTo < ids.length) {
    if (bottom) (bottom.firstElementChild as HTMLElement).style.height = `${Math.round((ids.length - newTo) * catalogRowHeight)}px`;
    else tbody.insertAdjacentHTML('beforeend', catalogSpacerHtml('bottom', ids.length - newTo));
  } else if (bottom) bottom.remove();
  catalogRenderedFrom = newFrom;
  catalogRenderedCount = newTo;
  el.tableScroll.scrollTop += anchor.getBoundingClientRect().top - anchorTop;
  rememberCatalogColumnWidths();
}

/**
 * Position of the row at the top of the viewport. Read from the mounted rows while they cover the viewport's top: rows that wrap are
 * taller than catalogRowHeight, so the scroll offset alone is some rows off. Outside the mounted rows (a jump) the offset decides.
 */
function catalogTopRow(): number {
  const rows = el.tableBody.querySelectorAll('tr[data-key]');
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  if (rows.length && rows[0].getBoundingClientRect().top <= headBottom + 1 && rows[rows.length - 1].getBoundingClientRect().bottom > headBottom + 1) {
    let low = 0;
    let high = rows.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[middle].getBoundingClientRect().bottom > headBottom + 1) high = middle;
      else low = middle + 1;
    }
    return catalogRenderedFrom + low;
  }
  return Math.max(0, Math.min(catalogVisibleIds.length - 1, Math.floor(el.tableScroll.scrollTop / catalogRowHeight)));
}

/** Called while scrolling: when the viewport gets within CATALOG_MARGIN rows of an end of the window, the window moves (in steps) to keep the viewport in its middle. */
function ensureCatalogWindow(): void {
  if (!isCatalogTab(state.activeTab)) return;
  const len = catalogVisibleIds.length;
  if (!len) return;
  const box = el.tableScroll;
  const first = catalogTopRow();
  const visible = Math.ceil(box.clientHeight / catalogRowHeight);
  catalogViewRows = Math.max(1, visible);
  const size = catalogWindowRows();
  const last = Math.min(len - 1, first + visible);
  const needAbove = catalogRenderedFrom > 0 && first - CATALOG_MARGIN < catalogRenderedFrom;
  const needBelow = catalogRenderedCount < len && last + CATALOG_MARGIN >= catalogRenderedCount;
  if (!needAbove && !needBelow) return;
  const around = Math.floor((size - visible) / 2);
  let newFrom = Math.max(0, Math.floor((first - around) / CATALOG_STEP) * CATALOG_STEP);
  const newTo = Math.min(len, newFrom + size);
  if (newTo - newFrom < size) newFrom = Math.max(0, newTo - size);
  slideCatalogWindow(newFrom, newTo);
}

let catalogWindowFrame = 0;

function scheduleCatalogWindow(): void {
  if (catalogWindowFrame) return;
  catalogWindowFrame = requestAnimationFrame(() => {
    catalogWindowFrame = 0;
    ensureCatalogWindow();
  });
}

/**
 * Column widths come from the mounted rows (automatic table layout), so rows scrolling in and out would make the columns
 * breathe. A column only ever grows: the widest width seen is kept as its minimum for as long as the column exists.
 */
const catalogColumnWidths = new Map<string, number>();

function catalogColumnKey(th: HTMLElement): string {
  const sorter = th.querySelector('button[data-sort]') as HTMLElement | null;
  return sorter && sorter.dataset.sort ? sorter.dataset.sort : '';
}

function applyCatalogColumnWidths(): void {
  el.tableHead.querySelectorAll('tr:first-child th').forEach((cell: Element) => {
    const th = cell as HTMLElement;
    const width = catalogColumnWidths.get(catalogColumnKey(th));
    if (width) th.style.minWidth = `${width}px`;
  });
}

function rememberCatalogColumnWidths(): void {
  // all reads first, then the writes: a style write between two reads makes every next read lay the whole table out again
  const grown: Array<[HTMLElement, number]> = [];
  el.tableHead.querySelectorAll('tr:first-child th').forEach((cell: Element) => {
    const th = cell as HTMLElement;
    const key = catalogColumnKey(th);
    if (!key) return;
    const width = th.getBoundingClientRect().width;
    if (width > (catalogColumnWidths.get(key) || 0) + 0.5) {
      catalogColumnWidths.set(key, width);
      grown.push([th, width]);
    }
  });
  for (const [th, width] of grown) th.style.minWidth = `${width}px`;
}

/** History pages: how far the bottom of the viewport is through the rows (0 = the top, 1 = the bottom). */
const PREFETCH_AT = 0.5;

function scrolledShare(): number {
  const box = el.tableScroll;
  return box.scrollHeight > 0 ? (box.scrollTop + box.clientHeight) / box.scrollHeight : 0;
}

/** `anchor`: the view render() keeps; a new list mounts its window around the anchor row at once (one mount per render, not a second one in restoreViewAnchor). */
function renderCatalogTable(anchor: ViewAnchor | null = null): void {
  const ids = catalogIds();
  catalogVisibleIds = ids;
  const cols = visibleCols();
  const sig = [state.activeTab, state.sortKey, state.sortDir, catalogQuery(), hiddenSectorsSig(), hiddenExchangesSig(), hiddenColsSig(), state.hideStale, state.staleDays, store ? store.version : 0, blacklistVersion, catalogFilterSig(), screener.sig(), scr.type].join('|');
  const fresh = sig !== catalogChunkSig;
  if (fresh) {
    catalogChunkSig = sig;
    catalogRenderedFrom = 0;
    catalogRenderedCount = catalogWindowRows();
  }
  if (anchor) {
    // a new list puts the window around the anchor row, so the scroll that brings the row back does not move the window again
    const at = catalogAnchorIndex(anchor);
    if (at >= 0 && (fresh || at < catalogRenderedFrom || at >= Math.min(ids.length, catalogRenderedCount))) {
      catalogRenderedFrom = catalogWindowFrom(catalogAnchorTop(anchor, at));
      catalogRenderedCount = catalogRenderedFrom + catalogWindowRows();
    }
  }
  const mounted = Math.min(ids.length, catalogRenderedCount);
  const mountedFrom = Math.min(catalogRenderedFrom, mounted);

  const filterColumns = catalogFilterColumns();
  const badgeFor = (col: CatalogColumn): string => typeBadgeHtml('catalog', col.key, catalogColumnType(col), detectedCatalogType(col));
  const headerRow = `<tr>
      ${indexHeader()}
      ${useHeader()}
      ${filterColumns.map(col => {
        const base = BASE_FILTER_COLUMNS.some(item => item.key === col.key);
        const numeric = col.kind === 'num';
        return sortHeader(col.label, col.key, numeric, col.key === 'ticker' ? 'catalog-sticky-col catalog-sticky-ticker' : '', badgeFor(col), columnTipText(col.key));
      }).join('')}
    </tr>`;
  const filterLeading = `<th class="filter-cell"></th><th class="filter-cell catalog-sticky-col catalog-sticky-use"><div class="flex items-center justify-center gap-1 text-slate-400 dark:text-slate-500 text-[0.65rem] uppercase tracking-wider"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h18l-7 8v6l-4 2v-8z"/></svg>filter</div></th>`;
  const filterRow = state.showFilters
    ? filterRowHtml('catalog', filterColumns.map(col => ({ key: col.key, label: col.label, type: catalogColumnType(col), extraClass: col.key === 'ticker' ? 'catalog-sticky-col catalog-sticky-ticker' : '' })), filterLeading)
    : '';
  el.tableHead.innerHTML = headerRow + filterRow;
  applyCatalogColumnWidths();
  bindSortHeaders();
  bindSelectAllCheckbox();

  if (!ids.length) {
    const message = !store || (store.n === 0 && state.loading)
      ? L('Loading the stock catalog…')
      : store.n === 0
        ? L('The stock feed is empty. Run ./scripts/update-data.ts first.')
        : state.activeTab === 'watchlist' ? L('No selected stocks match your search and filters.')
          : Object.keys(scr.chips).length ? L('No {what} match your search, screener presets and filters.', { what: L('stocks') })
            : L('No {what} match your search and filters.', { what: L('stocks') });
    el.tableBody.innerHTML = `<tr><td colspan="${catalogColspan()}" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(message)}</td></tr>`;
  } else {
    el.tableBody.innerHTML = catalogWindowHtml(mountedFrom, mounted, cols);
  }

  measureCatalogRowHeight();
  rememberCatalogColumnWidths();
  renderCatalogStatus(ids);
  renderSubtitle();
}

function renderCatalogStatus(ids: number[]): void {
  const selected = selectedKeys().length;
  const queryText = catalogQuery() ? ` matching “${catalogQuery()}”` : '';
  const rankText = state.stickyRank && ids.length ? ` # = rank among ${catalogBaseline().ids.length.toLocaleString('en-US')} before the column filters.` : '';
  setStatus(`Showing ${ids.length} stock${ids.length === 1 ? '' : 's'}${queryText}.${selected ? ` ${selected} selected.` : ' No stocks selected yet.'}${rankText}`, selected ? 'success' : 'info');
  el.tickerCount.textContent = L('{count} stocks', { count: ids.length.toLocaleString('en-US') });
}

/**
 * Selecting a stock on a catalog tab whose rows do not depend on the selection (everything but the watchlist)
 * changes one row, the Use-all checkbox, the tabs and the status line: patch those in place instead of
 * rebuilding and re-laying-out every mounted row. Returns false when a full render is needed.
 */
function patchSelectionInPlace(key: string): boolean {
  if (!isCatalogTab(state.activeTab) || state.activeTab === 'watchlist' || !store) return false;
  const tab = state.activeTab;
  ensureValidTab();
  if (state.activeTab !== tab) return false;
  const selected = state.selected.has(key);
  const row = el.tableBody.querySelector(`tr[data-key="${CSS.escape(key)}"]`) as HTMLElement | null;
  if (row) {
    row.classList.toggle('selected-row', selected);
    const box = row.querySelector('input[data-checkbox]') as HTMLInputElement | null;
    if (box) box.checked = selected;
  }
  const useAll = el.tableHead.querySelector('#select-all-checkbox') as HTMLInputElement | null;
  if (useAll) {
    const keys = store.ticker;
    useAll.checked = catalogVisibleIds.length > 0 && catalogVisibleIds.every(id => state.selected.has(keys[id]));
  }
  renderTabs();
  renderCatalogStatus(catalogVisibleIds);
  renderSubtitle();
  return true;
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// ---- column filters: scope, commit, type overrides, toolbar -------------------------------------

/** Which set of filters belongs to the shown table: the catalog tabs, or one of the detail sheets (none for the overview). */
function currentFilterScope(): string {
  if (isCatalogTab(state.activeTab)) return 'catalog';
  const key = detailTabKey(state.activeTab);
  return state.activeTab.startsWith('detail:') && (key === 'fundamentals' || key === 'dividends' || key === 'history') ? key : '';
}

function activeFilterCount(scope: string): number {
  const keys = scope === 'catalog' ? allCatalogColumns().map(col => col.key) : Object.keys(state.filters[scope] || {});
  return keys.filter(key => filterExpressionFor(scope, key).trim() !== '').length;
}

function renderFilterControls(): void {
  const scope = currentFilterScope();
  const count = scope ? activeFilterCount(scope) : 0;
  el.filtersBtn.disabled = !scope;
  el.filtersBtn.setAttribute('aria-pressed', String(state.showFilters));
  el.filtersBtn.classList.toggle('is-filtered', count > 0);
  el.filtersSummary.textContent = state.showFilters ? L('on') : L('off');
  el.filtersBadge.hidden = count === 0;
  el.filtersBadge.textContent = String(count);
  renderClearFilters();
  el.rankBtn.disabled = !scope; // the overview has no column filters: its # is always 1..N
  el.rankBtn.setAttribute('aria-pressed', String(state.stickyRank));
  el.rankBtn.classList.toggle('is-filtered', state.stickyRank && Boolean(scope));
  el.rankSummary.textContent = state.stickyRank ? L('on') : L('off');
}

let clearFiltersPill: ClearFiltersPill | null = null;

/** Everything that narrows the shown table: what the pill counts and clearShownFilters() takes out */
function renderClearFilters(): void {
  const scope = currentFilterScope();
  const n = countFilters({
    catalog: isCatalogTab(state.activeTab),
    columns: scope ? activeFilterCount(scope) : 0,
    search: currentQuery(),
    chips: Object.keys(scr.chips).length,
    members: membersFilter !== null,
  });
  clearFiltersPill?.update(n, L('Clear Filters'), L('Clear all {n} filters', { n }));
}

/** The second header row sticks right below the first one: tell the CSS how tall the first row is. */
function syncHeadHeight(): void {
  const first = el.tableHead.querySelector('tr');
  if (first) el.tableScroll.style.setProperty('--head-h', `${first.getBoundingClientRect().height}px`);
}

/** Re-renders the table after a filter change and puts the caret back into the filter input that was being edited. */
function rerenderKeepingFilterFocus(busy: boolean): void {
  if (busy) withBusy('Updating the table…', rerenderKeepingFilterFocusNow);
  else rerenderKeepingFilterFocusNow();
}

function rerenderKeepingFilterFocusNow(): void {
  const active: any = document.activeElement;
  const key = active && active.dataset ? active.dataset.filterCol : undefined;
  const scope = active && active.dataset ? active.dataset.filterScope : undefined;
  const caret = key !== undefined && typeof active.selectionStart === 'number' ? active.selectionStart : 0;
  suppressTableAnimation = true;
  render();
  suppressTableAnimation = false;
  if (key === undefined) return;
  const next: any = Array.from(el.tableHead.querySelectorAll('input[data-filter-col]')).find((node: any) => node.dataset.filterCol === key && node.dataset.filterScope === scope);
  if (next) { next.focus(); try { next.setSelectionRange(caret, caret); } catch { /* not a text input */ } }
}

const filterTimers: Map<string, any> = new Map();

function setFilter(scope: string, key: string, value: string, busy = false): void {
  const next = { ...(state.filters[scope] || {}) };
  if (value.trim() === '') delete next[key];
  else next[key] = value;
  state.filters[scope] = next;
  persistColumnFilters();
  rerenderKeepingFilterFocus(busy);
}

/** Typing applies the filter after a short pause (FILTER_DEBOUNCE_MS), also when the input loses focus meanwhile; Enter applies it at once (a re-render on blur-sm would swallow the click on a header). */
function scheduleFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) clearTimeout(pending);
  filterTimers.set(id, setTimeout(() => { filterTimers.delete(id); if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value, true); }, FILTER_DEBOUNCE_MS));
}

function flushFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) { clearTimeout(pending); filterTimers.delete(id); }
  if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value);
}

/** Column filters of the shown table and the tab's search; on a catalog tab the screener chips and the Members filter too.
 * Own presets and edits, sort, exchanges, sectors, hide stale and the selection stay */
function clearShownFilters(): void {
  filterTimers.forEach(timer => clearTimeout(timer));
  filterTimers.clear();
  const scope = currentFilterScope();
  if (scope) {
    state.filters[scope] = {};
    persistColumnFilters();
  }
  el.searchInput.value = '';
  setCurrentQuery('');
  updateSearchClearBtn();
  if (isCatalogTab(state.activeTab)) {
    dropMembersFilter();
    if (Object.keys(scr.chips).length) {
      screener.clearChips(); // re-renders the table itself
      return;
    }
  }
  renderBusy();
}

function detectedTypeFor(scope: string, key: string): ColType {
  if (scope === 'catalog') {
    const col = allCatalogColumns().find(item => item.key === key);
    return col ? detectedCatalogType(col) : 'string';
  }
  const info = gridTypeCache[scope];
  const index = Number(key.slice(1));
  return info && Number.isFinite(index) && info.detected[index] ? info.detected[index] : 'string';
}

/** Header badge click: next type in the cycle; Shift+click returns to auto-detection. */
function cycleColumnType(scope: string, key: string, reset: boolean): void {
  const detected = detectedTypeFor(scope, key);
  const current = typeOverrideFor(scope, key) || detected;
  const next = reset ? detected : ALL_COL_TYPES[(ALL_COL_TYPES.indexOf(current) + 1) % ALL_COL_TYPES.length];
  const map = { ...(state.typeOverrides[scope] || {}) };
  if (next === detected) delete map[key];
  else map[key] = next;
  state.typeOverrides[scope] = map;
  persistColumnTypes();
  render();
}

type GridCol = { label: string; key: string; numeric: boolean };

/** Renders a small sheet (detail tabs): rows are already filtered and sorted, `cells` hold the display strings. */
function renderGrid(cols: GridCol[], rows: any[], emptyMessage: string, scope = ''): void {
  const info = scope ? gridTypeCache[scope] : null;
  const badge = (col: GridCol, i: number): string => (info ? typeBadgeHtml(scope, col.key, info.types[i], info.detected[i]) : '');
  const filterRow = info && state.showFilters
    ? filterRowHtml(scope, cols.map((col, i) => ({ key: col.key, label: col.label, type: info.types[i], extraClass: '' })), '<th class="filter-cell"></th>')
    : '';
  el.tableHead.innerHTML = `
    <tr>
      ${indexHeader()}
      ${cols.map((col, i) => sortHeader(gridLabel(col.label), col.key, col.numeric, '', badge(col, i), gridTipText(gridTipKey(col.label)))).join('')}
    </tr>${filterRow}
  `;
  bindSortHeaders();
  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="${cols.length + 1}" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(emptyMessage)}</td></tr>`;
    return;
  }
  el.tableBody.innerHTML = rows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${gridRowNumber(row, index)}</td>
        ${cols.map((col, i) => {
          const cell = String(row.cells[i] ?? '');
          const link = /^https?:\/\//.test(cell)
            ? `<a class="text-blue-600 dark:text-blue-400 hover:underline" href="${escapeHtml(cell)}" target="_blank" rel="noopener noreferrer">${escapeHtml(L('open link'))}</a>`
            : escapeHtml(cell === '' ? DASH : cell);
          return `<td class="py-2.5 px-4 ${col.numeric ? 'text-right font-mono' : ''} text-slate-700 dark:text-slate-300">${link}</td>`;
        }).join('')}
      </tr>
    `).join('');
}

function renderEmptyDetail(message: string): void {
  el.tableHead.innerHTML = `<tr>${indexHeader()}<th class="py-3.5 px-4">${escapeHtml(L('Details'))}</th></tr>`;
  el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(message)}</td></tr>`;
  el.tickerCount.textContent = state.activeKey ? state.activeKey : L('{count} stocks', { count: 0 });
}

function renderDetailTable(key: string): void {
  const activeStock = getActiveStock();
  if (!activeStock) {
    renderEmptyDetail(state.loading ? L('Loading the stock feed…') : L('Select a stock row to see its details.'));
    return;
  }
  if (key === 'overview') return renderOverviewTable(activeStock);
  const meta = metaCache.get(activeStock.key);
  if (meta === undefined) {
    renderEmptyDetail(L('Loading {ticker} {what}…', { ticker: activeStock.ticker, what: L(key) }));
    void loadMeta(activeStock.key).then(loaded => {
      if (!isDetailTab(state.activeTab) || state.activeKey !== activeStock.key) return;
      if (!loaded) renderEmptyDetail(L('Could not load {ticker} data: its meta.json is unavailable. Reload to retry.', { ticker: activeStock.ticker }));
      else render();
    });
    return;
  }
  if (meta === null) {
    renderEmptyDetail(L('{ticker} has no published per-stock files yet.', { ticker: activeStock.ticker }));
    return;
  }
  if (key === 'fundamentals') return renderFundamentalsTable(activeStock, meta);
  if (key === 'dividends') return renderDividendsTable(activeStock, meta);
  return renderHistoryTable(activeStock, meta);
}

/** Rows of a sheet exactly as the table shows them (filtered + sorted); also used by the exports. */
type GridTypes = { types: ColType[]; detected: ColType[] };

const gridTypeCache: Record<string, GridTypes> = {};

/** ONE cached baseline of the shown sheet: its rows after the search, sorted, before the column filters, with the rank of each row. */
let gridBaselineCache: { sig: string; origin: unknown; source: Array<{ raw: any[]; cells: string[] }>; rows: any[]; rank: Map<any, number> } | null = null;

/**
 * `source` builds the sheet's rows from `origin` (the meta or loaded rows they come from): the sorted baseline is rebuilt only when
 * the origin, the search or the sort change; the column filters then only drop rows from it (order kept, no re-sort).
 */
function gridView(cols: GridCol[], origin: unknown, source: () => Array<{ raw: any[]; cells: string[] }>, scope = ''): any[] {
  // the row count is part of the key: history pages are appended to the same array (loadNextHistoryPage), so identity alone would miss them
  const sig = [scope, state.activeKey, state.sortKey, state.sortDir, currentQuery(), Array.isArray(origin) ? origin.length : -1].join('|');
  let cache = gridBaselineCache;
  if (!cache || cache.sig !== sig || cache.origin !== origin) {
    const items = source();
    const rows = sortRows(filterRows(items.map((item, sourceIndex) => {
      const row: Record<string, any> = { cells: item.cells, searchIndex: item.cells.join(' ').toLowerCase(), rank: sourceIndex };
      cols.forEach((col, i) => { row[col.key] = item.raw[i]; });
      return row;
    })));
    const rank = new Map<any, number>();
    rows.forEach((row, index) => rank.set(row, index + 1));
    cache = gridBaselineCache = { sig, origin, source: items, rows, rank };
  }
  const source0 = cache.source;
  let result = cache.rows;
  if (scope) {
    const detected = cols.map((col, i) => detectColType(source0.slice(0, 200).map(item => item.cells[i])));
    const types = cols.map((col, i) => typeOverrideFor(scope, col.key) || detected[i]);
    gridTypeCache[scope] = { types, detected };
    const active: Array<{ index: number; type: ColType; test: (num: number, text: string) => boolean }> = [];
    cols.forEach((col, index) => {
      const expression = filterExpressionFor(scope, col.key);
      if (!expression.trim()) return;
      const compiled = compileFilter(expression, types[index]);
      if (compiled && compiled.ok) active.push({ index, type: types[index], test: compiled.test });
    });
    if (active.length) {
      result = result.filter(row => active.every(filter => {
        const cell = String(row.cells[filter.index] ?? '');
        return filter.type === 'string' ? filter.test(NaN, cell.toLowerCase()) : filter.test(parseCellValue(cell, filter.type), '');
      }));
    }
  }
  return result;
}

/** Number shown in the # column of a sheet row: the sticky rank, or the row number of the shown rows. */
function gridRowNumber(row: any, index: number): number {
  const rank = state.stickyRank && gridBaselineCache ? gridBaselineCache.rank.get(row) : undefined;
  return rank === undefined ? index + 1 : rank;
}

const FUNDAMENTAL_COLS: Array<{ label: string; key: string; fmt: 'money' | 'eps' }> = [
  { label: 'Revenue', key: 'revenue', fmt: 'money' },
  { label: 'Gross Profit', key: 'grossProfit', fmt: 'money' },
  { label: 'Operating Income', key: 'operatingIncome', fmt: 'money' },
  { label: 'EBITDA', key: 'ebitda', fmt: 'money' },
  { label: 'Net Income', key: 'netIncome', fmt: 'money' },
  { label: 'EPS', key: 'eps', fmt: 'eps' },
  { label: 'Operating CF', key: 'operatingCashFlow', fmt: 'money' },
  { label: 'CapEx', key: 'capex', fmt: 'money' },
  { label: 'FCF', key: 'fcf', fmt: 'money' },
  { label: 'Dividends Paid', key: 'dividendsPaid', fmt: 'money' },
  { label: 'Assets', key: 'assets', fmt: 'money' },
  { label: 'Cash', key: 'cash', fmt: 'money' },
  { label: 'Debt', key: 'debt', fmt: 'money' },
  { label: 'Equity', key: 'equity', fmt: 'money' },
];

function fundamentalsGrid(meta: any): { cols: GridCol[]; rows: any[] } {
  const annual: any[] = meta && meta.fundamentals && Array.isArray(meta.fundamentals.annual) ? meta.fundamentals.annual : [];
  // annual rows are in the reporting currency (financialCurrency): a non-USD one is named in every amount header
  const currency = meta ? meta.financialCurrency : null;
  const foreign = foreignCurrency(currency);
  const cols: GridCol[] = [{ label: 'Period', key: 'c0', numeric: false }].concat(FUNDAMENTAL_COLS.map((col, i) => ({ label: foreign ? `${col.label} (${foreign})` : col.label, key: `c${i + 1}`, numeric: true })));
  const source = (): Array<{ raw: any[]; cells: string[] }> => annual.map(item => ({
    raw: [item.end].concat(FUNDAMENTAL_COLS.map(col => item[col.key])),
    cells: [String(item.end)].concat(FUNDAMENTAL_COLS.map(col => (col.fmt === 'eps' ? (numberOrNull(item[col.key])?.toFixed(2) ?? DASH) : formatMoney(item[col.key], currency)))),
  }));
  return { cols, rows: gridView(cols, annual, source, 'fundamentals') };
}

function renderFundamentalsTable(stock: StockRef, meta: any): void {
  const grid = fundamentalsGrid(meta);
  renderGrid(grid.cols, grid.rows, L('No annual fundamentals match your search and filters.'), 'fundamentals');
  el.tickerCount.textContent = stock.ticker;
  const foreign = foreignCurrency(meta && meta.financialCurrency ? meta.financialCurrency : stock.raw.financialCurrency);
  renderSubtitle(`${L('{ticker} fundamentals · one row per fiscal year, newest first', { ticker: stock.ticker })}${foreign ? `; ${L('amounts in {currency}', { currency: foreign })}` : ''}; ${stock.raw.fundamentalsBasis || L('source unavailable')}.`);
}

function dividendRows(meta: any): Array<{ raw: any[]; cells: string[] }> {
  const market = meta && meta.market ? meta.market : {};
  const out: Array<{ raw: any[]; cells: string[] }> = [];
  (Array.isArray(market.recentDividends) ? market.recentDividends : []).forEach((item: any) => {
    const kind = numberOrNull(item.oneOff) !== null ? 'One-off payment' : 'Payment'; // not in the yield
    out.push({ raw: [kind, item.date, item.amount], cells: [L(kind), String(item.date), numberOrNull(item.amount)?.toFixed(4) ?? DASH] });
  });
  (Array.isArray(market.annualDps) ? market.annualDps : []).forEach((item: any) => {
    out.push({ raw: ['Year', String(item.year), item.dps], cells: [L('Year'), String(item.year), numberOrNull(item.dps)?.toFixed(4) ?? DASH] });
  });
  return out;
}

const DIVIDEND_COLS: GridCol[] = [
  { label: 'Kind', key: 'c0', numeric: false },
  { label: 'Period', key: 'c1', numeric: false },
  { label: 'Amount', key: 'c2', numeric: true },
];

function renderDividendsTable(stock: StockRef, meta: any): void {
  const rows = gridView(DIVIDEND_COLS, meta, () => dividendRows(meta), 'dividends');
  renderGrid(DIVIDEND_COLS, rows, L('{ticker} has no dividends matching your search and filters.', { ticker: stock.ticker }), 'dividends');
  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(L('{ticker} dividends · the latest ex-dividend payments and dividends per share summed per calendar year, split adjusted (Yahoo Finance).', { ticker: stock.ticker }));
}

function renderHistoryTable(stock: StockRef, meta: any): void {
  const entry = sheetState.get(stock.key);
  if (!meta.history || !Array.isArray(meta.history.pages) || !meta.history.pages.length) {
    renderEmptyDetail(L('{ticker} has no published price history.', { ticker: stock.ticker }));
    return;
  }
  if (!entry) {
    renderEmptyDetail(L('Loading {ticker} {what}…', { ticker: stock.ticker, what: L('history') }));
    void ensureHistory(stock.key, meta.history).then(() => { if (state.activeTab === 'detail:history' && state.activeKey === stock.key) render(); });
    return;
  }
  const headers = entry.headers;
  const cols: GridCol[] = headers.map((header, i) => ({ label: header || `Col ${i + 1}`, key: `c${i}`, numeric: NUMERIC_HISTORY_HEADERS.includes(header) }));
  const rows = gridView(cols, entry.rows, () => entry.rows.map(row => ({ raw: row, cells: row })), 'history');
  renderGrid(cols, rows, entry.loading ? L('No rows match your search and filters (still loading…).') : L('No rows match your search and filters.'), 'history');
  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(`${L('{ticker} history · {loaded} of {total} rows loaded', { ticker: stock.ticker, loaded: entry.rows.length.toLocaleString('en-US'), total: (entry.manifest.totalRows || 0).toLocaleString('en-US') })}${entry.manifest.asOf ? ` (${L('as of {date}', { date: entry.manifest.asOf })})` : ''}; ${L('month-end closes, daily rows for the last 31 days.')}`);
}

function overviewRows(stock: StockRef): Array<{ section: string; metric: string; value: unknown }> {
  const raw = stock.raw;
  const meta = metaCache.get(stock.key);
  const metrics = raw.metrics || {};
  const rows: Array<{ section: string; metric: string; value: unknown }> = [
    { section: 'Company', metric: 'Ticker', value: stock.ticker },
    { section: 'Company', metric: 'Company', value: stock.name },
    { section: 'Company', metric: 'Exchange', value: raw.exchange },
    { section: 'Company', metric: 'Sector', value: raw.sector },
    { section: 'Company', metric: 'Industry', value: raw.industry },
    { section: 'Company', metric: 'SEC CIK', value: raw.cik },
    { section: 'Company', metric: 'Price Currency', value: raw.currency },
    { section: 'Company', metric: 'Financials Currency', value: raw.financialCurrency },
    { section: 'Price', metric: 'Price', value: formatPrice(raw.price) },
    { section: 'Price', metric: 'Price As Of', value: raw.asOfDate },
    { section: 'Price', metric: 'Market Cap', value: formatMoney(metrics.marketCap) },
    { section: 'Price', metric: 'Valuation As Of', value: numberOrNull(metrics.marketCap) === null ? DASH : raw.valuationAsOf || raw.asOfDate },
  ];
  const FIXED_OVERVIEW_ROWS = rows.length;
  COLS.forEach(col => {
    const id = stock.id;
    const value = store && store.num[col.key] ? store.num[col.key][id] : NaN;
    let shown: string;
    if (col.fmt === 'basis') shown = String(raw.fundamentalsBasis || DASH);
    else if (col.fmt === 'date') shown = dateColumnText(col.key, raw) || DASH;
    else if (col.fmt === 'text') shown = (store ? store.text[col.key][id] : '') || DASH;
    else shown = col.fmt === 'pct' ? formatPercent(value) : col.fmt === 'x' ? formatRatio(value) : col.fmt === 'pp' ? formatPoints(value)
      : col.fmt === 'money' ? formatMoney(value) : col.fmt === 'price' ? formatPrice(value) : formatInteger(value);
    rows.push({ section: L(col.group), metric: colLabel(col), value: col.fmt === 'text' && shown !== DASH ? L(shown) : shown });
  });
  const fixedFrom = rows.length; // the fixed rows below and the company and price rows above are English texts to translate
  rows.push({ section: 'Data', metric: 'Returns Basis', value: metrics.returnsBasis });
  if (meta && meta.sources) {
    rows.push(
      { section: 'Data', metric: 'Universe', value: meta.sources.universe },
      { section: 'Data', metric: 'Fundamentals', value: meta.sources.fundamentals },
      { section: 'Data', metric: 'Market Data', value: meta.sources.market },
      { section: 'Data', metric: 'Snapshot', value: meta.sources.snapshot },
    );
  }
  if (meta && meta.history) rows.push({ section: 'Data', metric: 'History Rows', value: meta.history.totalRows });
  rows.forEach((row, i) => { if (i < FIXED_OVERVIEW_ROWS || i >= fixedFrom) { row.section = L(row.section); row.metric = L(row.metric); } });
  return rows;
}

/** Overview rows exactly as the table shows them (filtered + sorted). */
function overviewView(stock: StockRef): any[] {
  return sortRows(filterRows(overviewRows(stock).map((item, index) => ({
    section: item.section,
    metric: item.metric,
    value: item.value === null || item.value === undefined || item.value === '' ? DASH : item.value,
    rank: index,
    searchIndex: `${item.section} ${item.metric} ${item.value}`.toLowerCase(),
  }))));
}

function renderOverviewTable(stock: StockRef): void {
  if (!metaCache.has(stock.key)) void loadMeta(stock.key).then(meta => { if (meta && state.activeKey === stock.key && state.activeTab === 'detail:overview') render(); });
  const rows = overviewView(stock);
  el.tableHead.innerHTML = `
    <tr>
      ${indexHeader()}
      ${sortHeader(L('Section'), 'section', false, '', '', gridTipText('Section'))}
      ${sortHeader(L('Metric'), 'metric', false, '', '', gridTipText('Metric'))}
      ${sortHeader(L('Value'), 'value', false, '', '', gridTipText('Value'))}
    </tr>
  `;
  bindSortHeaders();

  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="4" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(L('No overview metrics match your search.'))}</td></tr>`;
  } else {
    el.tableBody.innerHTML = rows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${index + 1}</td>
        <td class="py-2.5 px-4 text-slate-500 dark:text-slate-400">${escapeHtml(row.section)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium">${escapeHtml(row.metric)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-mono">${
          /^https?:\/\//.test(String(row.value))
            ? `<a class="text-blue-600 dark:text-blue-400 hover:underline" href="${escapeHtml(row.value)}" target="_blank" rel="noopener noreferrer">${escapeHtml(L('open link'))}</a>`
            : escapeHtml(row.value)
        }</td>
      </tr>
    `).join('');
  }

  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(L('{ticker} overview · {count} metrics. Fundamentals describe the latest fiscal year, valuation multiples a trailing snapshot; see Data for sources and as-of dates.', { ticker: stock.ticker, count: rows.length }));
}

// =========================================================================
// 8. Subtitle & header summary
// =========================================================================

const SUBTITLE_TICKER_CAP = 12; // upper bound, the real number is what fits before the tabs
let subtitleRefit: (() => void) | null = null;
let subtitleObserved = false;

function renderHeaderSummary(subtitle: HTMLElement, keys: Iterable<string>, activeKey: string | null, activate: (key: string) => void): void {
  const panel = document.getElementById('app-summary');
  if (!panel) return;
  // Move existing nodes: provenance links and their handlers remain intact.
  panel.replaceChildren(...Array.from(subtitle.childNodes));
  subtitle.replaceChildren();
  const selected = Array.from(keys).sort((a, b) => collator.compare(a, b));
  if (!selected.length) return;
  const paint = (count: number): void => {
    subtitle.replaceChildren();
    subtitle.append(document.createTextNode(`${L('{selected} selected', { selected: selected.length })}: `));
    selected.slice(0, count).forEach((key, index) => {
      if (index) subtitle.append(document.createTextNode(', '));
      const link = document.createElement('a');
      link.href = '#';
      link.dataset.headerStock = key;
      link.title = L('View {ticker} details', { ticker: key });
      link.className = `font-semibold ${key === activeKey ? 'text-blue-700 dark:text-blue-300 underline' : 'text-blue-600 dark:text-blue-400 hover:underline'}`;
      link.textContent = key;
      link.addEventListener('click', event => { event.preventDefault(); activate(key); });
      subtitle.append(link);
    });
    if (selected.length > count) subtitle.append(document.createTextNode(` ${L('and {count} more', { count: selected.length - count })}`));
  };
  // as many tickers as fit on the title row before the tabs (the line never wraps, see the ellipsis in index.html)
  subtitleRefit = () => {
    let count = Math.min(selected.length, SUBTITLE_TICKER_CAP);
    paint(count);
    if (!subtitle.clientWidth) return;
    while (count > 1 && subtitle.scrollWidth > subtitle.clientWidth) {
      count -= 1;
      paint(count);
    }
    // not even one ticker fits: only the count, never a cut-off word
    if (subtitle.scrollWidth > subtitle.clientWidth) subtitle.replaceChildren(document.createTextNode(L('{selected} selected', { selected: selected.length })));
  };
  subtitleRefit();
  if (!subtitleObserved && typeof ResizeObserver === 'function') {
    subtitleObserved = true;
    new ResizeObserver(() => { if (subtitleRefit) subtitleRefit(); }).observe(subtitle);
  }
}

function renderSubtitleDetails(text?: string): void {
  const baseText = text ? String(text) : L('Search every stock, select stocks via the “Use” checkbox, then open the Watchlist tab.');
  const contextText = text ? baseText : `${baseText} ${tabLabel(state.activeTab)}: ${el.tickerCount.textContent || ''}.`;
  const keys = selectedKeys();
  let selectionItem = '';
  if (keys.length > 0 && store) {
    const everyone = nonBlacklistedIds();
    if (everyone.length === keys.length && everyone.every(id => state.selected.has(store ? store.ticker[id] : ''))) {
      selectionItem = ` · ${L('All {count} stocks selected', { count: everyone.length })}`;
    } else if (keys.length <= 12) {
      const badges = keys.sort((a, b) => collator.compare(a, b)).map(key => {
        const isActive = key === state.activeKey;
        return `<a href="javascript:void(0)" data-activate-stock="${escapeHtml(key)}" title="${escapeHtml(L('View {ticker} details', { ticker: key }))}" class="font-semibold ${isActive ? 'text-blue-700 dark:text-blue-300 underline' : 'text-blue-600 dark:text-blue-400 hover:underline'}">${escapeHtml(key)}</a>`;
      }).join(', ');
      selectionItem = ` · ${escapeHtml(L('{selected} selected', { selected: keys.length }))}: ${badges}`;
    } else {
      selectionItem = ` · ${escapeHtml(L('{selected} selected', { selected: keys.length }))}`;
    }
  }
  const generated = generatedAt ? new Date(generatedAt).toLocaleString() : '';
  const total = store ? store.n : 0;
  const where = API_MODE === 'remote' || usingRemote ? L('read from GitHub Pages ({url})', { url: REMOTE_BASE }) : L('read from ./api/stocks/ next to this page, falling back to GitHub Pages when the folder is missing');
  el.subtitle.innerHTML = `
    <span class="block sm:inline">${escapeHtml(contextText)}${selectionItem}</span>
    <span class="block sm:inline">· ${escapeHtml(L('{count} stocks', { count: total.toLocaleString('en-US') }))}${generated ? ` · ${escapeHtml(L('feed updated {date}', { date: generated }))}` : ''}. ${escapeHtml(L('Data: static feed, {where}, generated from SEC EDGAR XBRL filings and Yahoo Finance. Independent, unofficial tool; not affiliated with any exchange or issuer.', { where }))}</span>
  `;
  el.subtitle.querySelectorAll('a[data-activate-stock]').forEach((link: any) => {
    link.addEventListener('click', () => activateStock(link.dataset.activateStock || ''));
  });
}

function renderSubtitle(text?: string): void {
  renderSubtitleDetails(text);
  renderHeaderSummary(el.subtitle, selectedKeys(), state.activeKey, activateStock);
}

// =========================================================================
// 9. Selection & blacklist (keyed by ticker)
// =========================================================================

function updateActiveStockFallback(): void {
  const keys = selectedKeys();
  if (!state.activeKey || !keys.includes(state.activeKey)) state.activeKey = keys[0] || null;
}

/** Shared trailer for every selection writer: keeps localStorage, tabs and subtitle in sync. */
function afterSelectionChange(): void {
  updateActiveStockFallback();
  persistSelection();
  ensureValidTab();
  renderBusy(true, prefetchActiveMeta);
}

/** Loads the active stock's meta.json in the background so the detail tab counts fill in. */
function prefetchActiveMeta(): void {
  const key = state.activeKey;
  if (!key || metaCache.has(key)) return;
  void loadMeta(key).then(meta => { if (meta && state.activeKey === key) renderTabs(); });
}

function toggleStock(key: string): void {
  if (!store || !store.keyIndex.has(key)) return;
  if (state.selected.has(key)) {
    state.selected.delete(key);
  } else {
    state.selected.add(key);
    state.activeKey = key;
  }
  updateActiveStockFallback();
  persistSelection();
  if (patchSelectionInPlace(key)) prefetchActiveMeta();
  else afterSelectionChange();
  const activeKey = state.activeKey;
  if (activeKey && state.activeTab.startsWith('detail:')) {
    void loadMeta(activeKey).then(meta => {
      if (meta && state.activeKey === activeKey && state.activeTab.startsWith('detail:')) render();
    });
  }
}

function toggleVisibleSelection(selectAll: boolean): void {
  if (!store) return;
  catalogIds().forEach(id => {
    const key = store ? store.ticker[id] : '';
    if (selectAll) state.selected.add(key);
    else state.selected.delete(key);
  });
  afterSelectionChange();
}

/** All Stocks pill checkbox: every non-blacklisted stock, from any tab. */
function toggleAllStocks(selectAll: boolean): void {
  if (!store) return;
  nonBlacklistedIds().forEach(id => {
    const key = store ? store.ticker[id] : '';
    if (selectAll) state.selected.add(key);
    else state.selected.delete(key);
  });
  afterSelectionChange();
}

function activateStock(key: string): void {
  if (!key || !state.selected.has(key)) return;
  state.activeKey = key;
  persistSelection();
  render();
  maybeLoadMoreRows();
}

/**
 * Everything the Clear dialog can reset. Each item has a stable id (the remembered choice is stored by id), the saved keys that
 * are removed (a reload shows the first-visit view) and reset(), which puts the state back to its default. The theme is not
 * listed, so it is always kept.
 */
type ResetItem = { id: string; label: string; keys: string[]; reset(): void };
const RESET_ITEMS: ResetItem[] = [
  { id: 'selection', label: 'Selected stocks (Watchlist)', keys: [SELECTED_KEY, ACTIVE_KEY], reset: () => { state.selected.clear(); state.activeKey = null; } },
  { id: 'searches', label: 'Searches', keys: [FILTERS_KEY], reset: () => { state.queryByTab = {}; } },
  { id: 'sort', label: 'Sort order (back to Total score)', keys: [SORTS_KEY], reset: () => { state.sortByTab = {}; } },
  { id: 'tab', label: 'Open tab', keys: [SITE_STATE_KEY], reset: () => { state.activeTab = 'All'; } },
  { id: 'exchange-sector', label: 'Exchange and sector selection', keys: [VIEW_FILTERS_KEY], reset: () => { state.hiddenExchanges = new Set(); state.hiddenSectors = new Set(); } },
  { id: 'members-filter', label: 'Members filter from the Sectors page (the columns come back)', keys: [MEMBERS_FILTER_KEY], reset: () => clearMembersFilter() },
  { id: 'columns', label: 'Shown columns', keys: [VIEW_FILTERS_KEY], reset: () => { state.hiddenCols = new Set(); } },
  { id: 'column-sets', label: 'Own column sets', keys: [COLUMN_SETS_KEY], reset: () => { ownColumnSets = []; } },
  { id: 'stale', label: 'Hide stale returns', keys: [VIEW_FILTERS_KEY], reset: () => { state.hideStale = false; state.staleDays = DEFAULT_STALE_DAYS; } },
  { id: 'filters', label: 'Column filters and types', keys: [COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY], reset: () => { state.filters = {}; state.typeOverrides = {}; } },
  { id: 'filters-toggle', label: 'Filters on/off', keys: [SHOW_FILTERS_KEY], reset: () => { state.showFilters = true; } },
  { id: 'sticky-rank', label: 'Sticky #', keys: [STICKY_RANK_KEY], reset: () => { state.stickyRank = false; } },
  { id: 'views', label: 'Scroll positions (remembered table views)', keys: [VIEW_KEY], reset: () => { savedViews = {}; settledViewTabs.clear(); restoringViewTabs.clear(); clearTimeout(saveViewTimer); } },
  { id: 'blacklist', label: 'Blacklist', keys: [BLACKLIST_KEY], reset: () => { state.blacklist.clear(); blacklistVersion += 1; } },
  { id: 'screener', label: 'Screener: chosen presets and edits (own presets are kept)', keys: [SCREENER_KEYS.screener], reset: () => screener.reset() },
  { id: 'screener-variants', label: 'Screener horizons (Stable growth 1Y to 10Y)', keys: [SCREENER_KEYS.variants], reset: () => screener.resetVariants() },
  { id: 'screener-pickers', label: 'Screener chip choices (benchmark, horizon, level)', keys: [SCREENER_KEYS.pickers], reset: () => screener.resetPickers() },
  { id: 'screener-collapsed', label: 'Screener panel collapsed (back to shown)', keys: [SCREENER_KEYS.collapsed], reset: () => screener.resetCollapsed() },
  { id: 'screener-shown', label: 'Screener panel shown (back to hidden)', keys: [SCREENER_KEYS.shown], reset: () => screener.resetHidden() },
  { id: 'score-settings', label: 'Settings: your rules of the buy criteria and the scores', keys: [SCORE_SETTINGS_KEY], reset: () => setRules({}) },
  { id: 'ticker-page', label: 'Company page: chart intervals, charts or table, price period', keys: [TICKER_PAGE_KEY], reset: () => { restoreTickerPageChoices(null); if (tickerPage.ticker) renderTickerPage(); } },
  { id: 'sectors-view', label: 'Sectors page: periods, colors, date, two dates, sort and chart choices', keys: [SECTORS_VIEW_KEY, SECTORS_COLORS_KEY], reset: () => { sectorsView.choices = parseChoices(null); sectorsView.colors = {}; sectorsView.colorPop = null; sectorsView.expanded = {}; renderSectors(); renderSectorsZoom(); } },
];

/** The three items that live in one saved key: removing the key for one of them would also forget the others. */
const VIEW_FILTER_ITEM_IDS = ['exchange-sector', 'columns', 'stale'];

/** Which items were ticked the last time OK was pressed; an item never seen before is ticked. */
function loadClearChoices(): Record<string, boolean> {
  const saved = lsGetJson(CLEAR_CHOICES_KEY, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, boolean> : {};
}

/** Resets the chosen items to the first-visit state at once. */
function applyClear(ids: Set<string>): void {
  const picked = RESET_ITEMS.filter(item => ids.has(item.id));
  if (!picked.length) return;
  picked.forEach(item => item.reset());
  picked.forEach(item => { if (item.keys[0] !== VIEW_FILTERS_KEY) item.keys.forEach(lsRemove); });
  if (VIEW_FILTER_ITEM_IDS.some(id => ids.has(id))) {
    if (VIEW_FILTER_ITEM_IDS.every(id => ids.has(id))) lsRemove(VIEW_FILTERS_KEY);
    else persistViewFilters();
  }
  [exchangeDd, sectorDd, columnsDd].forEach(dd => dd?.close());
  filterTimers.forEach(timer => clearTimeout(timer));
  filterTimers.clear();
  // caches keyed by the state that was just reset: rebuilt on the next render
  viewCache = null;
  baselineCache = null;
  gridBaselineCache = null;
  catalogFilterCache = null;
  catalogChunkSig = '';
  filtersSig = '';
  applySortForTab(state.activeTab);
  if (ids.has('searches')) el.searchInput.value = '';
  syncSearchInput();
  if (ids.has('views')) {
    el.tableScroll.scrollTop = 0;
    el.tableScroll.scrollLeft = 0;
  }
  renderBusy(false);
}

/**
 * The Clear button: a dialog in the style of the app lists what can be reset (all ticked the first time, afterwards as
 * it was left at the last OK). Enter is OK, Esc or a click outside is Cancel, Cancel changes and remembers nothing.
 */
function clearSelectionAndSearch(): void {
  if (document.getElementById('clear-dialog')) return;
  const saved = loadClearChoices();
  const opener = document.activeElement as HTMLElement | null;
  const backdrop = document.createElement('div');
  backdrop.id = 'clear-dialog';
  backdrop.className = 'clear-backdrop ui-modal-backdrop';
  backdrop.innerHTML = `
    <div class="clear-modal ui-modal ui-modal-sm" role="dialog" aria-modal="true" aria-labelledby="clear-title">
      <div class="ui-modal-head"><h2 id="clear-title" class="ui-modal-title">${escapeHtml(L('Clear'))}</h2></div>
      <div class="ui-modal-body">
      <p class="ui-hint">${escapeHtml(L('Choose what to reset to the first-visit view. Your choice is remembered for the next time.'))}</p>
      <div class="clear-tools">
        <button type="button" class="dd-act" data-clear-all>${escapeHtml(L('All'))}</button>
        <button type="button" class="dd-act" data-clear-none>${escapeHtml(L('None'))}</button>
      </div>
      <div class="clear-list">
        ${RESET_ITEMS.map(item => `<label class="clear-row dd-opt"><input type="checkbox" data-clear-id="${item.id}" class="ui-check" ${saved[item.id] === false ? '' : 'checked'} /><span>${escapeHtml(L(item.label))}</span></label>`).join('')}
      </div>
      </div>
      <div class="ui-modal-foot">
        <button type="button" class="ui-btn" data-clear-cancel>${escapeHtml(L('Cancel'))}<kbd>Esc</kbd></button>
        <button type="button" class="ui-btn is-danger-solid" data-clear-ok>${escapeHtml(L('OK'))}<kbd>Enter</kbd></button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  const boxes = Array.from(backdrop.querySelectorAll('input[data-clear-id]')) as HTMLInputElement[];
  const okBtn = backdrop.querySelector('[data-clear-ok]') as HTMLButtonElement;
  const syncOk = (): void => { okBtn.disabled = !boxes.some(box => box.checked); };
  const close = (): void => {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    if (opener && typeof opener.focus === 'function') opener.focus();
  };
  const ok = (): void => {
    if (okBtn.disabled) return;
    const choices: Record<string, boolean> = {};
    boxes.forEach(box => { choices[box.dataset.clearId || ''] = box.checked; });
    lsSet(CLEAR_CHOICES_KEY, JSON.stringify(choices));
    close();
    applyClear(new Set(Object.keys(choices).filter(id => choices[id])));
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Enter') {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-clear-cancel], [data-clear-all], [data-clear-none]')) return; // Enter on a focused button presses that button
      event.preventDefault();
      event.stopPropagation();
      ok();
    } else if (event.key === 'Tab') {
      const focusable = Array.from(backdrop.querySelectorAll('input, button:not(:disabled)')) as HTMLElement[];
      const index = focusable.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (index <= 0 ? focusable.length - 1 : index - 1) : (index === focusable.length - 1 ? 0 : index + 1);
      event.preventDefault();
      focusable[next].focus();
    }
  };
  document.addEventListener('keydown', onKey, true);
  backdrop.addEventListener('mousedown', event => { if (event.target === backdrop) close(); });
  backdrop.addEventListener('change', syncOk);
  (backdrop.querySelector('[data-clear-all]') as HTMLElement).addEventListener('click', () => { boxes.forEach(box => { box.checked = true; }); syncOk(); });
  (backdrop.querySelector('[data-clear-none]') as HTMLElement).addEventListener('click', () => { boxes.forEach(box => { box.checked = false; }); syncOk(); });
  (backdrop.querySelector('[data-clear-cancel]') as HTMLElement).addEventListener('click', close);
  okBtn.addEventListener('click', ok);
  syncOk();
  okBtn.focus();
}

function blacklistTickers(rawTickers: string[]): void {
  if (!store) return;
  rawTickers
    .flatMap(raw => String(raw || '').split(/[\s,;]+/))
    .map(sanitizeTicker)
    .filter(Boolean)
    .forEach(ticker => { if (store && store.keyIndex.has(ticker)) state.blacklist.add(ticker); });
  blacklistVersion += 1;
  Array.from(state.selected).forEach(key => { if (state.blacklist.has(key)) state.selected.delete(key); });
  if (state.activeKey && state.blacklist.has(state.activeKey)) state.activeKey = selectedKeys()[0] || null;
  persistBlacklist();
  persistSelection();
  ensureValidTab();
  render();
}

function submitBlacklistInput(): void {
  blacklistTickers([el.blacklistInput.value || '']);
  el.blacklistInput.value = '';
  fitTableHeight();
}

function unblacklistKey(key: string): void {
  state.blacklist.delete(key);
  blacklistVersion += 1;
  persistBlacklist();
  render();
}

function clearBlacklist(): void {
  state.blacklist.clear();
  blacklistVersion += 1;
  persistBlacklist();
  render();
}

function renderBlacklistPanel(): void {
  el.blacklistChips.innerHTML = '';
  const keys = Array.from(state.blacklist).sort((a, b) => collator.compare(a, b));
  keys.forEach(key => {
    const chip = document.createElement('span');
    chip.className = 'ui-chip is-danger';
    const id = store ? store.keyIndex.get(key) : undefined;
    chip.title = id !== undefined && store ? store.name[id] : key;
    chip.innerHTML = `${escapeHtml(key)}<button data-unblacklist="${escapeHtml(key)}" class="ui-x" title="${escapeHtml(L('Remove {ticker} from blacklist', { ticker: key }))}">${uiIcon('close', true)}</button>`;
    el.blacklistChips.appendChild(chip);
  });
  el.blacklistEmpty.classList.toggle('hidden', keys.length > 0);
  el.blacklistChips.querySelectorAll('button[data-unblacklist]').forEach((button: any) => {
    button.addEventListener('click', () => unblacklistKey(button.dataset.unblacklist || ''));
  });
  syncBlacklistPanelHeight();
}

function syncBlacklistPanelHeight(): void {
  el.blacklistPanel.style.maxHeight = el.blacklistPanel.classList.contains('is-visible')
    ? `${el.blacklistPanel.scrollHeight}px`
    : '';
}

// =========================================================================
// 10. Actions & exports (CSV, TXT, Copy Tickers)
// =========================================================================

function exportCell(col: Col, id: number): string {
  const s = store;
  if (!s) return '';
  if (col.fmt === 'basis') return String(s.raw[id].fundamentalsBasis || '');
  if (col.fmt === 'date') return dateColumnText(col.key, s.raw[id]);
  if (col.fmt === 'text') return s.text[col.key][id] ? L(s.text[col.key][id]) : '';
  return numberCell(nanToNull(s.num[col.key][id]));
}

/** Rows are exactly the visible (filtered + sorted) table rows; `warning` is set when they are not the whole data. */
function currentExportRows(): { headers: string[]; rows: string[][]; scope: string; warning?: string } {
  const stock = getActiveStock();
  if (state.activeTab === 'detail:overview') {
    const rows = stock ? overviewView(stock) : [];
    return {
      headers: ['#', 'Section', 'Metric', 'Value'],
      rows: rows.map((row, index) => [String(index + 1), row.section, row.metric, row.value === DASH ? '' : String(row.value ?? '')]),
      scope: stock ? `${stock.ticker}-overview` : 'overview',
    };
  }
  if (state.activeTab === 'detail:fundamentals') {
    const grid = stock ? fundamentalsGrid(metaCache.get(stock.key)) : { cols: [], rows: [] };
    return { headers: ['#', ...grid.cols.map(col => col.label)], rows: grid.rows.map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]), scope: stock ? `${stock.ticker}-fundamentals` : 'fundamentals' };
  }
  if (state.activeTab === 'detail:dividends') {
    const meta = stock ? metaCache.get(stock.key) : null;
    return { headers: ['#', ...DIVIDEND_COLS.map(col => col.label)], rows: gridView(DIVIDEND_COLS, meta, () => (meta ? dividendRows(meta) : []), 'dividends').map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]), scope: stock ? `${stock.ticker}-dividends` : 'dividends' };
  }
  if (state.activeTab === 'detail:history') {
    const entry = stock ? sheetState.get(stock.key) : null;
    if (entry) {
      const cols: GridCol[] = entry.headers.map((header, i) => ({ label: header, key: `c${i}`, numeric: NUMERIC_HISTORY_HEADERS.includes(header) }));
      const partial = entry.nextPage < entry.manifest.pages.length;
      return {
        headers: ['#', ...entry.headers],
        rows: gridView(cols, entry.rows, () => entry.rows.map(row => ({ raw: row, cells: row })), 'history').map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]),
        scope: stock ? `${stock.ticker}-history` : 'history',
        warning: partial ? L('Only {loaded} of {total} rows are loaded (scroll the table to load more). Export the loaded rows only?', { loaded: entry.rows.length.toLocaleString('en-US'), total: (entry.manifest.totalRows || 0).toLocaleString('en-US') }) : undefined,
      };
    }
    return { headers: [], rows: [], scope: 'history' };
  }

  const s = store;
  const ids = catalogIds();
  return {
    headers: ['#', L('Selected'), L('Ticker'), L('Company'), L('Exchange'), L('Sector'), L('Industry'), `${L('Price')} ($)`, `${L('Market Cap')} ($)`, t('screener.badges'), ...SCORING_TEXT_KEYS.map(key => t(`scoring.col.${key}`)), ...COLS.map(col => (col.fmt === 'pct' ? `${colLabel(col)} (%)` : col.fmt === 'pp' ? `${colLabel(col)} (${L('pp')})` : colLabel(col)))],
    rows: s ? ids.map((id, index) => [
      String(catalogRowNumber(id, index)),
      state.selected.has(s.ticker[id]) ? L('yes') : L('no'),
      s.ticker[id],
      s.name[id],
      s.exchangeText[id],
      s.sectorText[id],
      s.industryText[id],
      numberCell(nanToNull(s.num.price[id])),
      numberCell(nanToNull(s.num.marketCap[id])),
      passedPresets(id).map(p => pick(p.title)).join('; '),
      ...SCORING_TEXT_KEYS.map(key => scoringText(key, id)),
      ...COLS.map(col => exportCell(col, id)),
    ]) : [],
    scope: state.activeTab === 'watchlist' ? 'watchlist' : 'stocks',
  };
}

function copyTickers(): void {
  let values: string[] = [];
  if (isDetailTab(state.activeTab)) { const stock = getActiveStock(); values = stock ? [stock.ticker] : []; } // detail sheets have no ticker column: copy the shown stock's ticker
  else values = catalogIds().map(id => (store ? store.ticker[id] : ''));
  values = values.sort((a, b) => collator.compare(a, b));
  if (!values.length) return;
  void copyText(values.join(', ')).then(ok => {
    const oldText = el.copyBtn.textContent;
    el.copyBtn.textContent = ok ? L('Copied!') : L('Copy failed');
    setTimeout(() => { el.copyBtn.textContent = oldText || L('Copy Tickers'); }, 1000);
  });
}

/** False when the rows are incomplete and the user declined the warning. */
function confirmExport(warning?: string): boolean {
  return !warning || typeof confirm !== 'function' || confirm(warning);
}

function exportCsv(): void {
  const exportData = currentExportRows();
  if (!exportData.rows.length || !confirmExport(exportData.warning)) return;
  downloadText(
    '﻿' + toCsv([exportData.headers, ...exportData.rows.map(row => row.map(cell => String(cell ?? '')))]), // BOM: Excel reads UTF-8
    exportFileName(exportData.scope, 'csv'),
    'text/csv;charset=utf-8;',
  );
}

/** Export .txt is off on a detail tab: none of those tables has a Ticker column. The tooltip says why. */
function renderTableActions(): void {
  if (el.resetBtn.disabled) return; // the catalog is not loaded yet
  const txt = el.exportTxtBtn;
  const off = isDetailTab(state.activeTab);
  const key = off ? 'This table has no Ticker column' : 'Download only the tickers of the shown rows as a text file, one per line, in the shown order, each once';
  txt.disabled = off;
  txt.dataset.i18nTitle = key; // applyLanguage translates it again
  txt.title = L(key);
}

let tableActionNoteTimer: ReturnType<typeof setTimeout> | undefined;

function tableActionNote(message: string): void {
  let note = document.getElementById('table-action-note');
  if (!note) {
    note = document.createElement('div');
    note.id = 'table-action-note';
    note.setAttribute('role', 'status');
    note.className = 'fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 text-sm shadow-lg';
    document.body.appendChild(note);
  }
  note.textContent = message;
  note.hidden = false;
  clearTimeout(tableActionNoteTimer);
  tableActionNoteTimer = setTimeout(() => { note.hidden = true; }, 6000);
}

function exportTxt(): void {
  if (isDetailTab(state.activeTab)) return;
  const text = tickersText(catalogIds().map(id => (store ? store.ticker[id] : '')));
  if (!text) { tableActionNote(L('The shown rows have no tickers, so nothing was saved.')); return; }
  downloadText(text, exportFileName(state.activeTab === 'watchlist' ? 'watchlist' : 'stocks', 'txt'), 'text/plain;charset=utf-8;');
}

// =========================================================================
// 11. Scroll fix: only the table scrolls
// =========================================================================

function fitTableHeight(): void {
  const rect = el.tableScroll.getBoundingClientRect();
  // below the table: the border of its card, the bottom padding of main (one gutter) and the footer, so the footer ends at the bottom of the window
  const card = el.tableScroll.parentElement;
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  const below = (card ? parseFloat(getComputedStyle(card).borderBottomWidth) : 0) + (main ? parseFloat(getComputedStyle(main).paddingBottom) : 0) + (footer ? footer.getBoundingClientRect().height : 0);
  const max = isPhone() ? phoneTableHeight(window.innerHeight, below) : Math.max(240, window.innerHeight - rect.top - below);
  el.tableScroll.style.maxHeight = `${max}px`;
  holdTableScroll(el.tableScroll);
}

// =========================================================================
// 12. State persistence (every storage access is wrapped in try/catch)
// =========================================================================

function persistSelection(): void {
  lsSet(SELECTED_KEY, JSON.stringify(Array.from(state.selected)));
  if (state.activeKey) lsSet(ACTIVE_KEY, state.activeKey);
  else lsRemove(ACTIVE_KEY);
}

function persistBlacklist(): void {
  lsSet(BLACKLIST_KEY, JSON.stringify(Array.from(state.blacklist)));
}

function persistViewFilters(): void {
  lsSet(VIEW_FILTERS_KEY, JSON.stringify({
    hiddenExchanges: Array.from(state.hiddenExchanges),
    hiddenSectors: Array.from(state.hiddenSectors),
    hiddenCols: Array.from(state.hiddenCols),
    allShown: true, // saved after every column became shown by default, see restoreViewFilters
    hideStale: state.hideStale,
    staleDays: state.staleDays,
  }));
}

function cleanFilterMap(source: Record<string, unknown>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [tab, query] of Object.entries(source)) {
    if (typeof query === 'string' && query.length > 0) clean[tab] = query;
  }
  return clean;
}

function persistColumnFilters(): void {
  const clean: Record<string, Record<string, string>> = {};
  Object.keys(state.filters).forEach(scope => {
    const map = state.filters[scope] || {};
    const keys = Object.keys(map).filter(key => typeof map[key] === 'string' && map[key].trim() !== '');
    if (keys.length) clean[scope] = Object.fromEntries(keys.map(key => [key, map[key]]));
  });
  if (Object.keys(clean).length) lsSet(COLUMN_FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_FILTERS_KEY);
}

function persistColumnTypes(): void {
  const clean: Record<string, Record<string, ColType>> = {};
  Object.keys(state.typeOverrides).forEach(scope => { if (Object.keys(state.typeOverrides[scope] || {}).length) clean[scope] = state.typeOverrides[scope]; });
  if (Object.keys(clean).length) lsSet(COLUMN_TYPES_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_TYPES_KEY);
}

function persistSearches(): void {
  const clean = cleanFilterMap(state.queryByTab);
  if (Object.keys(clean).length > 0) lsSet(FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(FILTERS_KEY);
}

function persistSiteState(): void {
  lsSet(SITE_STATE_KEY, JSON.stringify({ activeTab: state.activeTab }));
}

function persistTabSorts(): void {
  lsSet(SORTS_KEY, JSON.stringify(state.sortByTab));
}

function restoreTabSorts(): void {
  const saved = lsGetJson(SORTS_KEY, {});
  const sorts: Record<string, { key: string; dir: SortDirection }> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    Object.keys(saved).forEach(tab => {
      const entry = saved[tab];
      if (entry && typeof entry.key === 'string' && entry.key !== '' && (entry.dir === 'asc' || entry.dir === 'desc')) {
        sorts[tab] = { key: entry.key, dir: entry.dir };
      }
    });
  }
  state.sortByTab = sorts;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string' && item.length > 0) : [];
}

function restoreSelectedStocks(): void {
  state.selected = new Set(stringList(lsGetJson(SELECTED_KEY, [])));
  const savedActive = lsGet(ACTIVE_KEY) || '';
  state.activeKey = savedActive && state.selected.has(savedActive) ? savedActive : (Array.from(state.selected)[0] || null);
}

/** The buy criteria renamed on 2026-12-27 with their window (10 -> 5 years) keep the user's filters, columns, sort, chips and own presets */
function renameSavedIds(): void {
  [VIEW_FILTERS_KEY, COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY, SORTS_KEY, SIMILAR_KEY, COLUMN_SETS_KEY, SCREENER_KEYS.screener, SCREENER_KEYS.own].forEach(key => {
    const saved = lsGet(key);
    const renamed = saved === null ? null : renameBuyIds(saved);
    if (renamed !== null && renamed !== saved) lsSet(key, renamed);
  });
}

function restoreBlacklist(): void {
  state.blacklist = new Set(stringList(lsGetJson(BLACKLIST_KEY, [])));
}

function restoreViewFilters(): void {
  const saved = lsGetJson(VIEW_FILTERS_KEY, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
  if (Array.isArray(saved.hiddenExchanges)) state.hiddenExchanges = new Set(saved.hiddenExchanges.filter((name: unknown) => typeof name === 'string'));
  if (Array.isArray(saved.hiddenSectors)) state.hiddenSectors = new Set(saved.hiddenSectors.filter((name: unknown) => typeof name === 'string'));
  if (Array.isArray(saved.hiddenCols)) state.hiddenCols = new Set(saved.hiddenCols.filter((key: unknown) => typeof key === 'string' && menuColumns().some(col => col.key === key && !col.locked)));
  if (saved.allShown !== true) state.hiddenCols = new Set(withoutOldDefault(Array.from(state.hiddenCols)));
  state.hideStale = saved.hideStale === true;
  const days = Number(saved.staleDays);
  if (Number.isFinite(days) && days >= 1 && days <= 3650) state.staleDays = Math.floor(days);
}

function restoreColumnFilters(): void {
  const saved = lsGetJson(COLUMN_FILTERS_KEY, {});
  const filters: Record<string, Record<string, string>> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    Object.keys(saved).forEach(scope => {
      const map = saved[scope];
      if (!map || typeof map !== 'object' || Array.isArray(map)) return;
      const clean: Record<string, string> = {};
      Object.keys(map).forEach(key => { if (typeof map[key] === 'string' && map[key].trim() !== '') clean[key] = map[key]; });
      if (Object.keys(clean).length) filters[scope] = clean;
    });
  }
  state.filters = filters;
  const savedTypes = lsGetJson(COLUMN_TYPES_KEY, {});
  const overrides: Record<string, Record<string, ColType>> = {};
  if (savedTypes && typeof savedTypes === 'object' && !Array.isArray(savedTypes)) {
    Object.keys(savedTypes).forEach(scope => {
      const map = savedTypes[scope];
      if (!map || typeof map !== 'object' || Array.isArray(map)) return;
      const clean: Record<string, ColType> = {};
      Object.keys(map).forEach(key => { if (ALL_COL_TYPES.includes(map[key])) clean[key] = map[key]; });
      if (Object.keys(clean).length) overrides[scope] = clean;
    });
  }
  state.typeOverrides = overrides;
  state.showFilters = lsGet(SHOW_FILTERS_KEY) !== 'false';
  state.stickyRank = lsGet(STICKY_RANK_KEY) === 'true'; // off unless chosen: anything else stored reads as off
}

function restoreSiteState(): string | null {
  const saved = lsGetJson(SITE_STATE_KEY, null);
  return saved && typeof saved === 'object' && typeof saved.activeTab === 'string' && saved.activeTab ? saved.activeTab : null;
}

function restoreSearches(): void {
  const saved = lsGetJson(FILTERS_KEY, {});
  state.queryByTab = saved && typeof saved === 'object' && !Array.isArray(saved) ? cleanFilterMap(saved) : {};
}

// =========================================================================
// 13. Bootstrap lifecycle
// =========================================================================

function bindEvents(): void {
  el.membersChip.addEventListener('click', () => clearMembersFilter());
  // The query is stored at once; the table is rebuilt after a short pause in typing, under the spinner (a rebuild costs 0.1-0.8 s at 1000+ mounted rows).
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  el.searchInput.addEventListener('input', () => {
    setCurrentQuery(el.searchInput.value.trim());
    updateSearchClearBtn();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderBusy(), SEARCH_DEBOUNCE_MS);
  });

  el.searchClearBtn.addEventListener('click', () => {
    el.searchInput.value = '';
    delete state.queryByTab[state.activeTab];
    persistSearches();
    updateSearchClearBtn();
    if (typeof el.searchInput.focus === 'function') el.searchInput.focus();
    renderBusy();
  });

  el.copyBtn.addEventListener('click', copyTickers);
  el.exportCsvBtn.addEventListener('click', exportCsv);
  el.exportTxtBtn.addEventListener('click', exportTxt);
  el.resetBtn.addEventListener('click', clearSelectionAndSearch);

  el.blacklistBtn.addEventListener('click', () => {
    const visible = el.blacklistPanel.classList.toggle('is-visible');
    el.blacklistBtn.setAttribute('aria-expanded', String(visible));
    renderBlacklistPanel();
    fitTableHeight();
  });
  el.blacklistAddBtn.addEventListener('click', submitBlacklistInput);
  el.blacklistInput.addEventListener('keydown', (event: any) => {
    if (event.key === 'Enter') submitBlacklistInput();
  });
  el.blacklistClearBtn.addEventListener('click', clearBlacklist);

  initTooltips();
  initSearchSuggest();

  // Filters bar: exchange, sector and column multi-select popovers, hide stale prices.
  exchangeDd = createDropdown({
    trigger: el.exchangeBtn,
    panel: el.exchangePanel,
    title: () => L('Exchanges'),
    noun: () => L('exchanges'),
    unit: () => L('stocks'),
    getItems: () => exchangeItems,
    onChange: applyExchangeSelection,
  });
  sectorDd = createDropdown({
    trigger: el.sectorBtn,
    panel: el.sectorPanel,
    title: () => L('Sectors'),
    noun: () => L('sectors'),
    unit: () => L('stocks'),
    getItems: () => sectorItems,
    onChange: applySectorSelection,
  });
  columnsDd = createDropdown({
    trigger: el.columnsBtn,
    panel: el.columnsPanel,
    title: () => L('Columns'),
    noun: () => L('columns'),
    unit: () => L('column position'),
    getItems: columnItems,
    onChange: applyColumnSelection,
    side: { html: columnSetsHtml, bind: bindColumnSets, closed: () => { setNameDraft = null; } },
  });
  el.staleToggle.addEventListener('change', () => {
    state.hideStale = Boolean(el.staleToggle.checked);
    persistViewFilters();
    renderBusy();
  });
  el.staleDays.addEventListener('input', () => {
    const days = Math.floor(Number(el.staleDays.value));
    if (!Number.isFinite(days) || days < 1 || days > 3650) return;
    state.staleDays = days;
    persistViewFilters();
    render();
  });

  // Delegated table events (the catalog mounts hundreds of rows).
  el.tableBody.addEventListener('change', (event: any) => {
    const target = event.target;
    if (target && target.dataset && target.dataset.checkbox) {
      event.stopPropagation();
      toggleStock(target.dataset.checkbox);
    }
  });
  el.tableBody.addEventListener('click', (event: any) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const blacklistButton = target.closest('button[data-blacklist]');
    if (blacklistButton) {
      event.stopPropagation();
      blacklistTickers([blacklistButton.dataset.blacklist || '']);
      return;
    }
    const pageButton = target.closest('button[data-page]');
    if (pageButton) {
      event.stopPropagation();
      openTickerPage(pageButton.dataset.page || '');
    }
  });

  // Column filters and type badges live in the table header (delegated: the header is rebuilt on every render).
  el.filtersBtn.addEventListener('click', () => {
    state.showFilters = !state.showFilters;
    lsSet(SHOW_FILTERS_KEY, String(state.showFilters));
    renderBusy();
  });
  el.rankBtn.addEventListener('click', () => {
    state.stickyRank = !state.stickyRank;
    lsSet(STICKY_RANK_KEY, String(state.stickyRank));
    renderBusy();
  });
  clearFiltersPill = createClearFiltersPill(el.clearFiltersBtn, clearShownFilters);
  el.tableHead.addEventListener('input', (event: any) => {
    const target = event.target;
    if (target && target.dataset && target.dataset.filterCol !== undefined) scheduleFilter(target.dataset.filterScope, target.dataset.filterCol, target.value);
  });
  el.tableHead.addEventListener('keydown', (event: any) => {
    const target = event.target;
    if (!target || !target.dataset || target.dataset.filterCol === undefined) return;
    if (event.key === 'Enter') { event.preventDefault(); flushFilter(target.dataset.filterScope, target.dataset.filterCol, target.value); }
    else if (event.key === 'Escape' && target.value !== '') { event.preventDefault(); event.stopPropagation(); flushFilter(target.dataset.filterScope, target.dataset.filterCol, ''); }
  });
  el.tableHead.addEventListener('click', (event: any) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const clear = target.closest('button[data-clear-filter]');
    if (clear) { event.stopPropagation(); flushFilter(clear.dataset.filterScope, clear.dataset.clearFilter, ''); return; }
    const badge = target.closest('button[data-type-col]');
    if (badge) { event.stopPropagation(); cycleColumnType(badge.dataset.filterScope, badge.dataset.typeCol, Boolean(event.shiftKey)); }
  });

  // Paginated history: append more rows as the sentinel scrolls into view.
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) maybeLoadMoreRows();
      },
      { root: el.tableScroll, rootMargin: '600px 0px' },
    );
    observer.observe(el.staticLoadSentinel);
  }
  el.staticLoadSentinel.addEventListener('click', () => maybeLoadMoreRows());
  el.tableScroll.addEventListener('scroll', () => {
    const distanceToBottom = el.tableScroll.scrollHeight - el.tableScroll.scrollTop - el.tableScroll.clientHeight;
    if (isCatalogTab(state.activeTab)) {
      scheduleCatalogWindow();
      return;
    }
    if (state.activeTab === 'detail:history') {
      if (distanceToBottom < 600) void loadNextHistoryPage();
      else if (scrolledShare() > PREFETCH_AT) void loadNextHistoryPage(false); // prefetch the next page while the reader is still halfway through this one
    }
  }, { passive: true });

  window.addEventListener('resize', fitTableHeight);
  window.addEventListener('scroll', () => holdTableScroll(el.tableScroll), { passive: true });
  window.addEventListener('load', fitTableHeight);
  if (document.fonts && document.fonts.ready) void document.fonts.ready.then(fitTableHeight); // the first fit ran before the fonts were in
  if (typeof ResizeObserver === 'function') {
    // a block above the table that shrinks after the first fit does not change the page height (min-h-screen), only its own size tells
    const above = new ResizeObserver(() => fitTableHeight());
    document.querySelectorAll('main > *, #top-panels > *').forEach(child => { if (!child.contains(el.tableScroll)) above.observe(child, { box: 'border-box' }); });
  }
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => fitTableHeight()).observe(document.body);
  }
}

// =========================================================================
// 14. Screener, language switch and guide (plan stages 2 and 4; engine, presets and texts live in src/core)
// Stocks screens stocks only: ETFs are screened in the ETFs hub over its own brand feeds (owner 2026-11-16, hub plan H4)
// =========================================================================

const GUIDE_SECTIONS = ['search', 'columns', 'tips', 'presets', 'scopes', 'missing', 'swings', 'buy', 'scores', 'archetypes', 'sectors', 'sectorpe', 'flags', 'thresholds', 'own', 'company', 'peers', 'similar', 'dcf', 'tenk', 'method', 'owndata', 'theme'];

let stockCompanies: any[] = []; // rows of api/stocks/index.json
let mineTickers: string[] | null = null; // the owner's list as the feed publishes it (index.json mineTickers), null before the feed has it
let screenUniverse: { version: number; universe: Universe } | null = null;
let baseScoringConfig: ScoringConfig | null = null; // src/core/scoring/config.json as dist/scoring.json, null until loaded or when invalid
let scoringConfig: ScoringConfig | null = null; // the same with the user's rules over it (Settings); the same object without them, so scores.json stays usable
let ruleValues: RuleValues = {}; // the user's rules, only what differs from the defaults
let buyRules = buyConfigOf(ruleValues); // the rules of the buy criteria the rows, the ticker page and the presets use
let settingsOpen = false;
let similarConfig: SimilarConfig | null = null; // src/core/similar/config.json as dist/similar.json (owner answer N33), null until loaded or when invalid
let scoringResult: ScoringResult | null = null; // one entry per store row, rebuilt with the universe
let scoresSnapshot: ScoresSnapshot | null = null; // api/stocks/scores.json (perf plan stage 2), null when missing or unreadable
let scoresApplied: { version: number; applied: AppliedScores } | null = null; // the snapshot used for this store version: base preset bits
let scoresKeyCache: { config: ScoringConfig | null; peers: string; feed: string; key: string } | null = null;
let scoringRows: any[] = []; // the engine rows the result was computed on (the Why and Flags texts read their metrics)
let scoringTextCache: { sig: string; texts: Record<string, string[]>; tips: Record<string, string[]>; sorts: Record<string, Float64Array> } | null = null;
let guideOpen = false;

/**
 * The screener panel (src/core/screener-ui) over the stock rows: no type switch (an old stored ETFs or All choice falls back to
 * stocks), only the base presets that can match a stock, the stocks-screener-* keys, scores.json as the scores provider
 */
const screener = createScreenerUi({
  storagePrefix: SCREENER_STORAGE_PREFIX,
  panelId: 'screener-panel',
  types: ['stock'],
  presetFilter: p => p.appliesTo.indexOf('stock') >= 0,
  presetsUrl: './presets/',
  ownPresetsUrl: './user-data/presets/',
  peersUrl: './user-data/peers.json',
  t, pick, getLocale, escapeHtml, copyText, downloadText,
  storageGetJson: lsGetJson,
  storageSet: lsSet,
  fetchJson: url => fetchJson(url),
  universe: () => screenerUniverse(),
  rowsVersion: () => (store ? store.version : 0),
  rowCount: () => (store ? store.n : 0),
  presetRules: p => presetWithRules(p, buyRules),
  snapshotResult: (universe, p) => {
    if (Object.keys(ruleValues).some(id => id.indexOf('s.') !== 0)) return null; // its bits were computed with the default buy rules
    const s = store;
    const used = scoresApplied && s && scoresApplied.version === s.version ? scoresApplied.applied : null;
    const pass = used ? used.pass[p.id] : undefined;
    if (compounderRows && presetReadsAny(p, compounderRows.fields)) return null; // scores.json bits were computed without compounders-scores
    return pass && used && used.hashes[p.id] === presetHash(p) ? snapshotPresetResult(universe, p, pass) : null;
  },
  knownTickers: () => knownStockTickers(),
  rerender: () => render(),
  typeChosen: () => { /* one type, no switch */ },
  statusParts: () => screenerStatusParts(),
  peersChanging: () => { screenUniverse = null; similarCache = null; },
  peersChanged: () => { if (tickerPage.ticker) renderTickerPage(); },
  onHide: () => syncScreenerToggle(),
});
const scr = screener.scr;
const renderScreener = screener.render;
const {
  screenMask, passedPresets, presetCountArray, presetBadgesHtml, effectivePreset, takenIds, persistOwn, applyPeers, optionHtml,
} = screener;

/** Stock tickers of the loaded feed (an unknown peer ticker is kept with a warning) */
function knownStockTickers(): string[] {
  const s = store;
  if (!s) return [];
  return s.ticker.slice();
}

function rebuildStore(): void {
  store = buildStore(stockCompanies);
  viewCache = null;
  baselineCache = null;
  renderScreener(); // chip counts and the funnel read the new rows (before the table, whose Presets column needs the results)
  onStoreChanged();
}

/** The engine's universe over the store rows (same order, so a result index is a store id); rebuilt when the store changes */
function screenerUniverse(): Universe | null {
  const s = store;
  if (!s) return null;
  if (screenUniverse && screenUniverse.version === s.version) return screenUniverse.universe;
  // Mine: the feed's isMine flags and mineTickers once the updater publishes them; before that the stock feed IS the owner's list
  const rows = s.engine; // built with the store, with the buy criteria
  let universe: Universe | null = null;
  scoringResult = null;
  scoresApplied = null;
  scoringRows = rows;
  const config = scoringConfig;
  if (config) {
    try {
      // scores, archetype, status and flags of every row (from scores.json when its key matches, else computed here), then a
      // universe whose rows carry them as metrics (presets can filter on them)
      const applied = scoresFromSnapshot(rows, config);
      const result = applied ? applied.result : computeScoring(createUniverse(rows, { peers: scr.peers }), config);
      if (applied) scoresApplied = { version: s.version, applied };
      universe = createUniverse(withScoreMetrics(rows, result), { peers: scr.peers });
      scoringResult = result;
      SCORE_IDS.forEach(id => { const column = s.num[SCORE_METRICS[id]]; result.rows.forEach((r, i) => { const v = r.scores[id]; column[i] = v === null ? NaN : v; }); });
      result.rows.forEach((r, i) => { s.num.statusScore[i] = r.statusScore === null ? NaN : r.statusScore; });
    } catch (error) {
      console.warn('Scoring failed:', error instanceof Error ? error.message : error);
    }
  }
  if (!universe) universe = createUniverse(rows, { peers: scr.peers });
  scoringTextCache = null;
  screenUniverse = { version: s.version, universe };
  return screenUniverse.universe;
}

/** The key of the stock part of scores.json for what the page loaded: config, effective peer groups, index generatedAt and size */
function stocksKeyNow(config: ScoringConfig): string {
  const peers = peersKey(scr.peers);
  const feed = `${generatedAt}|${stockCompanies.length}`;
  const c = scoresKeyCache;
  if (c && c.config === config && c.peers === peers && c.feed === feed) return c.key;
  const key = stocksScoresKey(config, scr.peers, { generatedAt, companies: stockCompanies.length });
  scoresKeyCache = { config, peers, feed, key };
  return key;
}

/** The scoring of the store rows from scores.json, or null when the file is missing or its key differs (then the page computes it) */
function scoresFromSnapshot(rows: any[], config: ScoringConfig): AppliedScores | null {
  const snapshot = scoresSnapshot;
  if (!snapshot) return null;
  const stocksKey = stocksKeyNow(config);
  return applyScoresSnapshot(snapshot, rows, config, stocksKey);
}

/** The screener chips keep this store id */
/** The status line of the panel next to SCREENER: how many stocks pass the chosen chips (before the exchange, sector, search and column filters), as in the ETFs hub */
function screenerStatusParts(): string[] {
  if (!store || !Object.keys(scr.chips).length) return [];
  const mask = screenMask();
  if (!mask) return [];
  let passed = 0;
  for (let i = 0; i < store.n; i++) passed += mask[i] === 1 ? 1 : 0;
  return [L('{passed} of {total} stocks pass', { passed: passed.toLocaleString('en-US'), total: store.n.toLocaleString('en-US') })];
}

function passesScreener(id: number, mask: Uint8Array | null): boolean {
  return !!store && (!mask || mask[id] === 1);
}

/** A sheet header (fundamentals, dividends, history) in the current language; "Revenue (EUR)" keeps the currency */
function gridLabel(label: string): string {
  const match = /^(.*) \(([A-Z]{3})\)$/.exec(label);
  return match ? `${L(match[1])} (${match[2]})` : L(label);
}
const gridTipKey = (label: string): string => label.replace(/ \([A-Z]{3}\)$/, '');

// ---- scoring columns: five scores, archetype, status, Why and flags (plan stage 5; logic and texts in src/core/scoring) ----

function scoringRowOf(id: number): RowScoring | null {
  screenerUniverse(); // computes the scoring of the current store
  return scoringResult && scoringResult.rows[id] ? scoringResult.rows[id] : null;
}

/** Texts, tooltips and sort keys of the scoring text columns for every row, cached per store and language */
function scoringTexts(): { texts: Record<string, string[]>; tips: Record<string, string[]>; sorts: Record<string, Float64Array> } {
  screenerUniverse();
  const s = store;
  const config = scoringConfig;
  const result = scoringResult;
  const locale = getLocale();
  const sig = `${s ? s.version : 0}|${locale}|${result ? 1 : 0}`;
  if (scoringTextCache && scoringTextCache.sig === sig) return scoringTextCache;
  const n = s ? s.n : 0;
  const texts: Record<string, string[]> = { archetype: [], status: [], why: [], flags: [] };
  const tips: Record<string, string[]> = { why: [], flags: [], statusScore: [] };
  const sorts: Record<string, Float64Array> = {};
  SCORING_TEXT_KEYS.forEach(key => { sorts[key] = new Float64Array(n).fill(NaN); });
  const archetypes = config ? Object.keys(config.archetypes) : [];
  for (let i = 0; i < n; i++) {
    const r = result ? result.rows[i] : null;
    const row = scoringRows[i];
    if (!config || !r || !row) { SCORING_TEXT_KEYS.forEach(key => { texts[key][i] = ''; }); tips.why[i] = ''; tips.flags[i] = ''; tips.statusScore[i] = ''; continue; }
    texts.archetype[i] = archetypeText(config, r.archetype, locale);
    texts.status[i] = statusText(r.status, locale);
    texts.why[i] = whyText(config, r, row, locale);
    const flags = flagTexts(config, r, row, locale);
    texts.flags[i] = flags.map(f => f.title).join(', ');
    tips.why[i] = texts.why[i].split('; ').join('\n');
    tips.flags[i] = flags.map(f => f.detail).join('\n');
    tips.statusScore[i] = totalScoreText(config, r, row, locale); // the sum behind the Total score cell
    sorts.archetype[i] = archetypes.indexOf(r.archetype);
    sorts.status[i] = r.status === 'buy' ? 0 : r.status === 'watch' ? 1 : r.status === 'rejected' ? 2 : NaN;
    sorts.why[i] = r.statusScore === null ? NaN : r.statusScore;
    sorts.flags[i] = row.type === 'stock' ? r.flags.length : NaN;
  }
  scoringTextCache = { sig, texts, tips, sorts };
  return scoringTextCache;
}

function scoringText(key: string, id: number): string {
  const list = scoringTexts().texts[key];
  return list && list[id] ? list[id] : '';
}

function scoringSortArray(key: string): Float64Array {
  return scoringTexts().sorts[key];
}

/** A score 0-100 colored by the thresholds of the config: green from colors.good, red below colors.bad */
function scoreBadgeHtml(key: string, id: number): string {
  const value = store && store.num[key] ? store.num[key][id] : NaN;
  if (!Number.isFinite(value)) return DASH;
  const tip = scoreTipText(key, value, key === 'statusScore' ? scoringTexts().tips.statusScore[id] || '' : '');
  const colors = scoringConfig ? scoringConfig.colors : { good: 70, bad: 40 };
  const cls = value >= colors.good ? 'is-good' : value < colors.bad ? 'is-bad' : 'is-mid';
  return `<span class="scr-score ${cls}" title="${escapeHtml(tip)}">${formatInteger(value)}</span>`;
}

function scoringCellsHtml(id: number): string {
  const r = scoringRowOf(id);
  const cache = scoringTexts();
  const cell = (key: string, inner: string, cls: string, tip: string) => (state.hiddenCols.has(key) ? '' : `<td class="py-2.5 px-4 ${cls}"${tip ? ` title="${escapeHtml(tip)}"` : ''}>${inner || DASH}</td>`);
  const status = r && r.status ? `<span class="scr-status is-${r.status}">${escapeHtml(cache.texts.status[id])}</span>` : '';
  return cell('archetype', escapeHtml(cache.texts.archetype[id] || ''), 'text-slate-600 dark:text-slate-300', '')
    + cell('status', status, 'whitespace-nowrap', '')
    + cell('why', escapeHtml(cache.texts.why[id] || ''), 'scr-why text-slate-600 dark:text-slate-300', cache.tips.why[id] || '')
    + cell('flags', escapeHtml(cache.texts.flags[id] || ''), 'scr-flags text-rose-600 dark:text-rose-400', cache.tips.flags[id] || '');
}

// ---- loading: base presets, own presets and peers are static files next to the page ----

/** scores.json next to index.json (perf plan stage 2); missing, unreadable or stale it is simply not used */
async function loadScoresSnapshot(): Promise<void> {
  const read = async (base: string) => parseScoresSnapshot(await fetchJson(`${base}${SCORES_FILE}`, INDEX_TIMEOUT_MS));
  try {
    scoresSnapshot = await read(API_MODE === 'remote' ? REMOTE_BASE : LOCAL_BASE);
  } catch {
    if (API_MODE !== 'auto') return;
    try { scoresSnapshot = await read(REMOTE_BASE); } catch { /* the page computes the scores */ }
  }
}

/** The scoring config next to the page; an invalid or missing one leaves the scoring columns empty with a warning. `before` (scores.json, peers) is awaited first */
async function loadScoringConfig(before: Promise<unknown> = Promise.resolve()): Promise<void> {
  try {
    const [config] = await Promise.all([fetchJson(SCORING_CONFIG_URL), before]);
    const problems = validateScoringConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    baseScoringConfig = config;
    ruleValues = parseRules(ruleValues, baseScoringConfig);
    scoringConfig = scoringConfigOf(config, ruleValues);
    renderSettings();
  } catch (error) {
    console.warn(`Scoring config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  screenUniverse = null;
  if (store) rebuildStore(); // new store version: the score columns are filled and their types detected again
}

/** The Similar to X config next to the page; an invalid or missing one leaves the Similar section with a notice */
async function loadSimilarConfig(): Promise<void> {
  try {
    const config = await fetchJson(SIMILAR_CONFIG_URL);
    const problems = validateSimilarConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    similarConfig = config;
  } catch (error) {
    console.warn(`Similar config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (tickerPage.ticker) renderTickerPage();
}

async function loadScreenerData(): Promise<void> {
  await Promise.all([loadScoringConfig(Promise.all([loadScoresSnapshot(), screener.loadRepoPeers()])), loadSimilarConfig()]);
  await screener.loadPresets();
  screenUniverse = null;
  const message = screener.applyHashPreset();
  screener.changed(message);
  renderSignals(); // preset and flag names of the signals
}

function onHashChange(): void {
  if (applyHashView()) return;
  const message = screener.applyHashPreset();
  if (!message) return;
  screener.changed(message);
}

// ---- ticker page: an overlay opened from the ticker cell of the table (plan stages 6 and 7) ----

type TickerPageState = {
  ticker: string | null;
  tab: string;
  group: string; // a similar.json group id or 'custom'
  custom: string[];
  picked: Record<string, boolean>; // hits ticked for "Add to peer group"
  message: string;
  messageAt: string; // the pane the message belongs to
  usd: boolean; // statements and charts of a foreign issuer in USD
  view: StatementsView | null; // the statements as charts or as a table; null: the fuller one of the company
  period: PricePeriod; // of the price history
  intervals: TvInterval[]; // of the TradingView charts, in the order they were clicked
};

// One long page (sections and their order: core/ticker/sections.ts): the jump links follow the scroll and a link scrolls to its
// section. The panes stand in index.html and keep their place, each redraw fills only what changed, so no frame loads again
const tickerPage: TickerPageState = { ticker: null, tab: 'chart', group: 'business', custom: [], picked: {}, message: '', messageAt: '', usd: false, view: null, period: '5Y', intervals: ['D'] };
const narrowPage = typeof matchMedia === 'function' ? matchMedia('(max-width:639.98px)') : null;
const priceHistory: Record<string, PricePoint[] | 'failed'> = {}; // closes by ticker, read when the section comes near the screen
const priceLoads = new Set<string>();
const paneHtmls = new WeakMap<any, string>(); // what each slot of the page shows now
let tvView: ReturnType<typeof createTvView> | null = null;
let payoutsNear: IntersectionObserver | null = null;

function restoreTickerPageChoices(saved: any): void {
  const from = saved && typeof saved === 'object' ? saved : {};
  tickerPage.view = STATEMENTS_VIEWS.filter(v => v === from.view)[0] ?? null;
  tickerPage.period = PRICE_PERIODS.filter(p => p === from.period)[0] ?? '5Y';
  tickerPage.intervals = tvIntervals(from.intervals);
}

function saveTickerPageChoices(): void {
  lsSet(TICKER_PAGE_KEY, JSON.stringify({ view: tickerPage.view, period: tickerPage.period, intervals: tickerPage.intervals }));
}
/** what each pane waits for before it draws: meta.json and the committed research files */
const PANE_NEEDS: Record<string, Array<'meta' | ResearchKind>> = { statements: ['meta'], dividends: ['meta'], dcf: ['meta', 'dcf'] };
const tickerLoads = new Set<string>(); // `${ticker} ${kind}` research files in flight
// the scroll-spy: where the statement sections start inside the frame, and a section a tab click or a link asked for,
// kept in view (also when the frame above it grows) until the reader scrolls
const tickerSpy: { tops: Partial<Record<StatementTab, number>>; jump: string; queued: boolean; relayout: boolean } = { tops: {}, jump: '', queued: false, relayout: false };
const metaTried = new Set<string>(); // tickers whose meta.json the page already asked for (a failed load is not retried in a loop)
let similarCache: { universe: Universe; ctx: SimilarContext } | null = null;
let lastSimilar: { ticker: string; metrics: string[]; result: SimilarResult } | null = null;

function restoreSimilar(): void {
  const saved = lsGetJson(SIMILAR_KEY, null);
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.group === 'string' && /^[a-z][a-z0-9-]*$/.test(saved.group)) tickerPage.group = saved.group; // checked against similar.json when it is used
  if (Array.isArray(saved.custom)) tickerPage.custom = saved.custom.filter((m: unknown) => typeof m === 'string' && !!REGISTRY.byId[m]);
}

function persistSimilar(): void {
  lsSet(SIMILAR_KEY, JSON.stringify({ group: tickerPage.group, custom: tickerPage.custom }));
}

function similarContext(): { universe: Universe; ctx: SimilarContext } | null {
  const universe = screenerUniverse();
  if (!universe) return null;
  if (!similarCache || similarCache.universe !== universe) similarCache = { universe, ctx: createSimilarContext(universe.rows) };
  return similarCache;
}

function similarMetrics(): string[] {
  if (tickerPage.group === 'custom') return tickerPage.custom;
  if (!similarConfig) return [];
  const group = similarConfig.groups.filter(g => g.id === tickerPage.group)[0] || similarConfig.groups[0];
  return group.metrics;
}

function similarGroupTitle(): { en: string; ru: string } {
  const group = similarConfig ? similarConfig.groups.filter(g => g.id === tickerPage.group)[0] : undefined;
  return group ? group.title : { en: 'Own set', ru: 'Свой набор' };
}

function metricLabel(metric: string): string {
  const def = REGISTRY.byId[metric];
  return def ? pick(def.name) : metric;
}

function metricValueText(metric: string, value: number): string {
  const def = REGISTRY.byId[metric];
  const unit = def ? def.unit : 'ratio';
  if (unit === 'percent') return formatPercent(value);
  if (unit === 'pp') return formatPoints(value);
  if (unit === 'usd') return formatMoney(value);
  if (unit === 'count') return formatInteger(value);
  return formatRatio(value);
}

/** Opens the page of a ticker at its top (the first section), or at the section of `tab` */
function openTickerPage(ticker: string, tab = ''): void {
  const next = normalizeTicker(ticker);
  if (next !== tickerPage.ticker) { tickerSpy.tops = {}; tickerPage.tab = EMBED ? 'overview' : 'chart'; }
  closeZoom();
  delete fundamentalsEmbed.gaveUp[next]; // what did not load last time is asked again
  if (priceHistory[next] === 'failed') delete priceHistory[next];
  tickerPage.ticker = next;
  tickerPage.picked = {};
  tickerPage.message = '';
  tickerPage.messageAt = '';
  tickerSpy.jump = sectionOf(tab) ? tab : '';
  el.tickerPage.hidden = false;
  el.tickerPageBody.scrollTop = 0;
  renderTickerPage();
  el.tickerPageClose.focus();
}

/** The TradingView symbols of the open ticker from the exchange of its row; none inside another app, which draws its own chart */
function chartSymbols(ticker: string): string[] {
  const raw = stockRaw(ticker);
  return EMBED || !raw ? [] : tvSymbols(ticker, raw.exchange);
}

/** The sections of the open ticker; dividends and history stand until its meta.json says there are none */
function tickerPageTabs(): SectionId[] {
  const ticker = String(tickerPage.ticker || '');
  const meta = metaCache.get(ticker);
  return shownSections({ chart: chartSymbols(ticker).length > 0, payouts: meta ? hasPayouts(meta) : !paneReady(ticker, 'dividends') });
}

const paneOf = (id: string): any => el.tickerPageContent.querySelector(`[data-tp-pane="${id}"]`);

/** Where each shown section starts, in the scroll coordinates of #tp-body */
function tickerAnchors(): Array<{ key: string; top: number }> {
  const body = el.tickerPageBody;
  const base = body.getBoundingClientRect().top - body.scrollTop;
  return tickerPageTabs().map(key => ({ key, top: paneOf(key).getBoundingClientRect().top - base }));
}

/** The place inside a section an old tab id means: a statement in the frame or in the table, the peers table; null: the section itself */
function innerAnchor(id: string): number | null {
  const body = el.tickerPageBody;
  const base = body.getBoundingClientRect().top - body.scrollTop;
  const statement = STATEMENT_TABS.filter(key => key === id)[0];
  if (statement) {
    const head = paneOf('statements').querySelector('.tp-pane-head').offsetHeight; // it stays at the top of the section
    const frame = el.tickerPageFundamentalsFrame;
    const top = tickerSpy.tops[statement];
    if (fundamentalsShown()) return frame.style.opacity === '1' && typeof top === 'number' ? frame.getBoundingClientRect().top - base + top - head : null;
    const table = paneOf('statements').querySelector(`[data-statement="${statement === 'cash' ? 'cashflow' : statement === 'balance' ? 'balance' : 'income'}"]`);
    return table ? table.closest('.tp-table-wrap').getBoundingClientRect().top - base - head - 28 : null;
  }
  const peers = id === 'peers' ? el.tickerPageContent.querySelector('[data-tp-section="peers"]') : null;
  return peers ? peers.getBoundingClientRect().top - base : null;
}

/** Marks the tab of the section in view, without a redraw, and keeps it visible in the scrolling tab strip */
function markTickerTab(key: string): void {
  const was = tickerPage.tab;
  tickerPage.tab = key;
  const strip = el.tickerPageTabs;
  let button: any = null;
  strip.querySelectorAll('[data-tp-tab]').forEach((b: any) => {
    const on = b.dataset.tpTab === key;
    if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
    if (on) button = b;
  });
  if (was !== key) reportTabs();
  if (!button || strip.scrollWidth <= strip.clientWidth) return;
  const s = strip.getBoundingClientRect();
  const b = button.getBoundingClientRect();
  if (b.left < s.left) strip.scrollLeft -= s.left - b.left + 16;
  else if (b.right > s.right) strip.scrollLeft += b.right - s.right + 16;
}

/** Scrolls to the section of `id` (a section or an old tab id); false when the company has no such section */
function jumpTickerPage(id: string, smooth: boolean): boolean {
  const section = sectionOf(id);
  const anchors = tickerAnchors();
  const anchor = anchors.filter(a => a.key === section)[0];
  if (!anchor) return false;
  markTickerTab(anchor.key);
  const body = el.tickerPageBody;
  const top = Math.max(0, Math.min(Math.round(innerAnchor(id) ?? (anchor === anchors[0] ? 0 : anchor.top)) - 8, body.scrollHeight - body.clientHeight));
  if (Math.abs(body.scrollTop - top) < 2) return true;
  if (smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) body.scrollTo({ top, behavior: 'smooth' });
  else body.scrollTop = top;
  return true;
}

/** The scroll-spy: the tab of the last section whose start passed a line a third down the view, the last one at the end */
function spyTickerPage(): void {
  const relayout = tickerSpy.relayout;
  tickerSpy.queued = false;
  tickerSpy.relayout = false;
  if (!tickerPage.ticker || el.tickerPage.hidden) return;
  if (tickerSpy.jump) { if (relayout) jumpTickerPage(tickerSpy.jump, false); markTickerTab(sectionOf(tickerSpy.jump) ?? ''); return; }
  const body = el.tickerPageBody;
  const key = activeAnchor(tickerAnchors(), body.scrollTop + body.clientHeight / 3, body.scrollTop + body.clientHeight >= body.scrollHeight - 2);
  if (key) markTickerTab(key);
}

/** `relayout`: something above may have moved (a redraw, the frame grew), so a section asked for is scrolled to again */
function queueTickerSpy(relayout: boolean): void {
  if (relayout) tickerSpy.relayout = true;
  if (tickerSpy.queued) return;
  tickerSpy.queued = true;
  requestAnimationFrame(spyTickerPage);
}

// ---- the financial statements: where they come from is decided in core/ticker/statements-source.ts ----
// For a company of the fundamentals cache its SEC charts in one frame, which a redraw of the page never reloads; it waits invisible over the page colours
// until the embedded page reports its height (no white while it loads, owner 2026-12-04). A company the cache does not hold,
// or whose page has no data or does not answer, gets the statements of the feed. head=0: no company header, the page names it
const fundamentalsEmbed: { tickers: Set<string> | null; asked: boolean; missing: Record<string, boolean>; gaveUp: Record<string, boolean>; src: string } = { tickers: null, asked: false, missing: {}, gaveUp: {}, src: '' };

// the period and view switches the SEC frame said last; busy while it loads another company; `claimed`: the last word sent to it
const fundSwitches: { now: FundSwitches | null; busy: boolean; claimed: string } = { now: null, busy: false, claimed: '' };
const wideHead = typeof matchMedia === 'function' ? matchMedia('(min-width:640px)') : null;
let switchesPosted = '';

function askFundamentalsTickers(): void {
  if (fundamentalsEmbed.asked) return;
  fundamentalsEmbed.asked = true;
  fetch(FUNDAMENTALS_INDEX, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    .then(r => (r.ok ? r.json() : null))
    .then(json => { fundamentalsEmbed.tickers = fundamentalsTickers(json); })
    .catch(() => { fundamentalsEmbed.tickers = new Set<string>(); })
    .then(() => { if (tickerPage.ticker && !el.tickerPage.hidden) renderTickerPage(); });
}

/** The source of the statements of the open ticker and the view shown now */
function statementsNow(): { source: StatementsSource; view: StatementsView } {
  const ticker = String(tickerPage.ticker || '');
  const source = statementsSource({ ticker, cached: fundamentalsEmbed.tickers, failed: !!fundamentalsEmbed.missing[ticker] || !!fundamentalsEmbed.gaveUp[ticker], dark: document.documentElement.classList.contains('dark'), lang: getLocale() });
  const meta = metaCache.get(ticker);
  // without statements in the feed there is no table to choose
  return { source, view: statementsView(source.kind === 'frame' && meta !== undefined && !hasStatements(meta) ? null : tickerPage.view, source) };
}

/** The frame holds the statements on the page now */
function fundamentalsShown(): boolean {
  const s = store;
  if (!tickerPage.ticker || !s || !s.keyIndex.has(tickerPage.ticker)) return false;
  const now = statementsNow();
  return now.source.kind === 'frame' && now.view === 'charts';
}

function renderFundamentalsEmbed(on: boolean): void {
  try { renderFundamentalsEmbedNow(on); } finally { syncFundSwitches(); }
}

function renderFundamentalsEmbedNow(on: boolean): void {
  const ticker = tickerPage.ticker;
  if (on) askFundamentalsTickers();
  const shown = on && fundamentalsShown();
  el.tickerPageFundamentals.hidden = !shown;
  if (!shown || !ticker) return;
  const dark = document.documentElement.classList.contains('dark');
  const source = statementsNow().source;
  const src = source.kind === 'frame' ? source.url : '';
  if (!src || src === fundamentalsEmbed.src) return;
  fundamentalsEmbed.src = src;
  fundSwitches.busy = !!fundSwitches.now;
  fundSwitches.claimed = '';
  const frame = el.tickerPageFundamentalsFrame;
  frame.style.opacity = '0';
  frame.style.height = '';
  frame.style.colorScheme = dark ? 'dark' : 'light';
  frame.title = t('tp.fundamentals');
  el.tickerPageFundamentalsLoading.hidden = false;
  el.tickerPageFundamentalsLoading.textContent = t('tp.fundamentalsLoading', { ticker });
  frame.src = src;
  setTimeout(() => giveUpFundamentals(src, ticker), 2 * EMBED_GIVE_UP_MS); // when not even a load comes
}

// the embedded page's own messages only: its height, where its sections start, or that it has nothing for the ticker
window.addEventListener('message', event => {
  const frame = el.tickerPageFundamentalsFrame;
  if (event.source !== frame.contentWindow) return;
  const message = readFundamentalsMessage(event.data);
  if (!message) return;
  if (message.ticker && message.ticker !== tickerPage.ticker) return; // a late word of the previous ticker
  if (message.kind === 'wheel' || message.kind === 'touch') {
    // the reader's wheel and touch over the frame never reach #tp-body: the same deliberate pull as the page's own
    if (event.origin !== FUNDAMENTALS_ORIGIN || !framePull) return;
    if (message.kind === 'wheel') framePull.wheel(message.deltaY, event.timeStamp);
    else framePull.touch(message.phase, message.y);
    return;
  }
  if (message.kind === 'switches') {
    if (event.origin !== FUNDAMENTALS_ORIGIN) return;
    fundSwitches.now = message.switches;
    fundSwitches.busy = false;
    syncFundSwitches();
    return;
  }
  if (message.kind === 'height') {
    if (el.tickerPageFundamentals.hidden) return; // the table is shown: a hidden frame has no height of its own
    // the panes below move with the frame: when the reader is below it, the view keeps its place (overflow-anchor is off
    // on #tp-body, so this is the only correction in every browser)
    const body = el.tickerPageBody;
    const rect = frame.getBoundingClientRect();
    const below = rect.bottom <= body.getBoundingClientRect().top + 1;
    frame.style.height = `${message.height}px`;
    frame.style.opacity = '1';
    el.tickerPageFundamentalsLoading.hidden = true;
    if (tickerSpy.jump) jumpTickerPage(tickerSpy.jump, false); // before the next paint, so a link below the frame stands still
    else if (below) body.scrollTop += message.height - rect.height;
  } else if (message.kind === 'sections') {
    tickerSpy.tops = message.tops;
  } else {
    fundamentalsEmbed.missing[message.ticker || String(tickerPage.ticker)] = true;
    el.tickerPageFundamentals.hidden = true;
    fundSwitches.now = null; fundSwitches.busy = false; fundSwitches.claimed = '';
    renderTickerPage();
    return;
  }
  queueTickerSpy(true);
});

// the host's words (accounts): "I draw the head" and "show this section"; only from the parent window, own or local origin
window.addEventListener('message', event => {
  if (!CHART_HOST || event.source !== window.parent || !hostAllowed(event.origin, location.origin)) return;
  const message = readHostMessage(event.data);
  if (!message || message.ticker !== String(tickerPage.ticker || '').toUpperCase()) return;
  if (message.kind === 'head') { host = { ticker: message.ticker, origin: event.origin, chain: message.chain, bars: message.bars, switches: message.switches }; scrollPosted = ''; reportTabs(); switchesPosted = ''; syncFundSwitches(); return; }
  if (message.kind === 'set') { if (hostedNow() && host && host.switches) setFundSwitch(message.set); return; }
  if (message.kind === 'scroll') {
    if (!barsNow()) return;
    tickerSpy.jump = '';
    el.tickerPageBody.scrollTop = message.top; // the browser keeps it inside the page
    return;
  }
  if (hostedNow() && jumpTickerPage(message.tab, true)) tickerSpy.jump = message.tab; // a tab id from before the one page finds its section too
});

// ---- embed mode: how the loading goes, for the window around the frame and on the page itself ----
// owner 2026-12-08: "it would be nice to show a spinner ... now it can appears and we dont know if it was loading or there
// are no data". Each change goes to the parent as { source: 'stocks-embed', ticker, state } (core/ticker embedMessage) and
// the page shows its own spinner until the feed is in and the overview, its first section, is drawn. The SEC charts frame
// that has not reported its height 15 s after it loaded gives its place to the statements of the feed
const EMBED_GIVE_UP_MS = 15000;
let embedPosted = '';

function tickerPageEmbedState(ticker: string): EmbedState {
  const s = store;
  const inFeed = !!(s && s.keyIndex.has(ticker));
  return embedState({ feed: state.loading ? 'loading' : feedFailed ? 'failed' : 'loaded', inFeed });
}

let tickerPosted = '';

function reportEmbed(): void {
  const ticker = tickerPage.ticker;
  if (!EMBED || !ticker) return;
  // the host window follows a company opened from inside the page: the ticker, and its name once the feed has it
  const known = store ? store.keyIndex.get(ticker) : undefined;
  const said = embedTicker(ticker, store && known !== undefined ? String(store.name[known] ?? '') : '');
  const saidKey = JSON.stringify(said);
  if (saidKey !== tickerPosted) { tickerPosted = saidKey; postToParent(said); }
  const now = tickerPageEmbedState(ticker);
  el.tickerPageBusy.hidden = now !== 'loading';
  el.tickerPageBusyLabel.textContent = t('tp.loading', { ticker });
  const key = `${ticker} ${now}`;
  if (key === embedPosted) return;
  embedPosted = key;
  postToParent(embedMessage(ticker, now)); // a ticker and a state only, nothing private
}

/** the last messages posted to the parent, read by the browser test */
const embedLog: unknown[] = [];
function postToParent(message: unknown, target = '*'): void {
  embedLog.push(message);
  if (embedLog.length > 20) embedLog.shift();
  if (window.parent !== window) window.parent.postMessage(message, target);
}

// the window around the frame (accounts) may draw the title and the tab strip: the frame announces its tabs, the host
// answers { source: 'stocks-host', ticker, head: 'tabs' }, the frame hides its own head (html.tp-hosted) and confirms
// with hosted: true; a { tab } word of the host jumps to that section
let host: { ticker: string; origin: string; chain: boolean; bars: boolean; switches: boolean } | null = null;
let tabsPosted = '';

function hostedNow(): boolean {
  return CHART_HOST && !!host && host.ticker === String(tickerPage.ticker || '').toUpperCase();
}

/** the host scrolls its own window (top: 'scroll'): the page lets the scroll chain out at its top and counts no top pull */
function chainNow(): boolean {
  return hostedNow() && !!host && host.chain;
}

/** the host draws the scrollbars (bars: 'host'): the page says its scroll, hides its own bar and takes scroll words */
function barsNow(): boolean {
  return hostedNow() && !!host && host.bars;
}

/** the last scroll said to the host, read by the browser test (kept out of embedLog: one per frame would push the rest out) */
let embedScrollLast: unknown = null;
let scrollPosted = '';
let scrollQueued = 0;

function reportScroll(): void {
  scrollQueued = 0;
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  if (!barsNow() || !host || !ticker) return;
  const body = el.tickerPageBody;
  const message = embedScroll(ticker, body.scrollTop, body.scrollHeight, body.clientHeight);
  const key = JSON.stringify(message);
  if (key === scrollPosted) return;
  scrollPosted = key;
  embedScrollLast = message;
  if (window.parent !== window) window.parent.postMessage(message, host.origin); // three numbers and the ticker, to the host's origin only
}

function queueScroll(): void {
  if (!scrollQueued) scrollQueued = requestAnimationFrame(reportScroll);
}

function fundSwitchesBy(): 'host' | 'self' | 'frame' {
  return switchesBy({ shown: fundamentalsShown(), known: !!fundSwitches.now, hosted: hostedNow(), hostDraws: !!host && host.switches, wide: !wideHead || wideHead.matches });
}

/** tells the SEC frame who draws, draws this page's own group, tells the host */
function syncFundSwitches(): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  const by = fundSwitchesBy();
  const s = fundSwitches.now;
  const frame = el.tickerPageFundamentalsFrame.contentWindow;
  // the frame hides its own row only when someone else draws it
  if (s && frame && ticker && !fundSwitches.busy) {
    const key = `${ticker} ${by !== 'frame'}`;
    if (key !== fundSwitches.claimed || s.hosted !== (by !== 'frame')) { fundSwitches.claimed = key; frame.postMessage(fundHost(ticker, by !== 'frame'), FUNDAMENTALS_ORIGIN); }
  }
  drawFundSwitches(by === 'self' && !!s && s.hosted ? s : null);
  if (hostedNow() && host) {
    const message = embedSwitches(ticker, fundamentalsShown() ? s : null, fundSwitches.busy);
    const key = JSON.stringify(message);
    if (key !== switchesPosted) { switchesPosted = key; postToParent(message, host.origin); }
  }
}

function drawFundSwitches(s: FundSwitches | null): void {
  const box = el.tickerPageSwitches;
  box.hidden = !s;
  if (!s) { box.innerHTML = ''; return; }
  const off = (text: string | null) => (fundSwitches.busy || text ? ' aria-disabled="true"' : '');
  const periods = s.periods.map(p => `<button type="button" data-tp-period="${p.id}" aria-pressed="${p.id === s.period}" title="${escapeHtml(p.off ? `${p.name}: ${p.off}` : p.name)}"${off(p.off)}>${escapeHtml(p.label)}</button>`).join('');
  const views = s.views.map(v => `<button type="button" data-tp-view="${v.id}" aria-pressed="${v.id === s.view}" title="${escapeHtml(v.name)}"${off(null)}>${escapeHtml(v.label)}</button>`).join('');
  box.innerHTML = `<span class="ui-seg sec-seg" role="group" aria-label="${escapeHtml(s.labels.period)}">${periods}</span><span class="ui-seg sec-seg" role="group" aria-label="${escapeHtml(s.labels.view)}">${views}</span>`;
}

function setFundSwitch(set: FundSet): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  const frame = el.tickerPageFundamentalsFrame.contentWindow;
  if (frame && ticker && !fundSwitches.busy) frame.postMessage(fundSet(ticker, set), FUNDAMENTALS_ORIGIN);
}

function reportTabs(): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  if (!CHART_HOST || !ticker) return;
  const hosted = hostedNow();
  if (document.documentElement.classList.contains('tp-hosted') !== hosted) {
    document.documentElement.classList.toggle('tp-hosted', hosted);
    queueTickerSpy(true);
  }
  document.documentElement.classList.toggle('tp-chain', chainNow());
  const bars = barsNow();
  if (document.documentElement.classList.contains('tp-bars') !== bars) {
    document.documentElement.classList.toggle('tp-bars', bars);
    scrollPosted = '';
    if (!bars) embedScrollLast = null;
  }
  if (bars) queueScroll();
  const s = store;
  const index = s ? s.keyIndex.get(ticker) : undefined;
  const known = !!s && index !== undefined;
  const message = embedTabs(ticker, known ? String(s.name[index] ?? '') : '', known ? tickerPageTabs().map(id => ({ id, label: t(`tp.tab.${id}`) })) : [], tickerPage.tab, hosted);
  const key = JSON.stringify(message);
  if (key === tabsPosted) return;
  tabsPosted = key;
  postToParent(message, host ? host.origin : '*');
}

/** the end of the page starts over: inside accounts the parent shows its Chart, on the Stocks site the page scrolls to its top */
function wrapTickerPage(from: 'tab' | 'top' | 'bottom'): void {
  const ticker = tickerPage.ticker;
  const body = el.tickerPageBody;
  el.tickerPageTopBar.style.setProperty('--tp-pull', '0');
  el.tickerPageEndBar.style.setProperty('--tp-pull', '0');
  if (CHART_HOST) {
    if (ticker) postToParent(embedGo(ticker, from));
    if (from === 'bottom') setTimeout(() => { body.scrollTop = 0; queueTickerSpy(false); }, EDGE.resetMs);
    return;
  }
  if (from !== 'bottom') return;
  tickerSpy.jump = tickerPageTabs()[0] ?? ''; // a jump like a click on the first link, so a section that loads on the way does not stop it
  jumpTickerPage(tickerSpy.jump, true);
}

/** The frame at `src` stayed silent: the statements of the feed take its place */
function giveUpFundamentals(src: string, ticker: string): void {
  if (fundamentalsEmbed.src !== src || el.tickerPageFundamentalsFrame.style.opacity === '1') return;
  fundamentalsEmbed.gaveUp[ticker] = true;
  fundamentalsEmbed.src = '';
  if (tickerPage.ticker === ticker) renderTickerPage();
}

function watchFundamentalsLoad(): void {
  el.tickerPageFundamentalsFrame.addEventListener('load', () => {
    const src = fundamentalsEmbed.src;
    const ticker = tickerPage.ticker;
    if (src && ticker) setTimeout(() => giveUpFundamentals(src, ticker), EMBED_GIVE_UP_MS);
  });
}

function closeTickerPage(): void {
  if (EMBED) return;
  closeZoom();
  tvView?.show(null);
  tickerPage.ticker = null;
  el.tickerPage.hidden = true;
}

function similarTabHtml(ticker: string, index: number): string {
  const ctx = similarContext();
  if (!ctx) return '';
  const config = similarConfig;
  if (!config) return `<section class="tp-section" data-tp-section="similar"><h3>${escapeHtml(t('similar.title', { ticker }))}</h3><p class="scr-muted">${escapeHtml(t('similar.noConfig'))}</p></section>`;
  if (tickerPage.group !== 'custom' && !config.groups.some(g => g.id === tickerPage.group)) tickerPage.group = config.groups[0].id;
  const metrics = similarMetrics();
  const result = similarTo(ctx.ctx, index, metrics, config);
  lastSimilar = { ticker, metrics, result };
  const pickedKnown = Object.keys(tickerPage.picked).some(key => result.hits.some(hit => hit.ticker === key));
  if (!pickedKnown) result.hits.slice(0, 3).forEach(hit => { tickerPage.picked[hit.ticker] = true; }); // the three closest are picked to start with
  const seg = config.groups.map(g => ({ id: g.id, label: pick(g.title) })).concat([{ id: 'custom', label: t('similar.custom') }])
    .map(item => `<button type="button" class="ui-chip" data-tp-act="group" data-value="${item.id}" aria-pressed="${tickerPage.group === item.id}">${escapeHtml(item.label)}</button>`).join('');
  const custom = tickerPage.group === 'custom'
    ? `<input type="text" id="tp-custom" class="ui-input ui-sm tp-custom" list="tp-metric-list" value="${escapeHtml(tickerPage.custom.join(', '))}" placeholder="${escapeHtml(t('similar.custom.placeholder'))}" title="${escapeHtml(t('similar.custom.tip'))}" aria-label="${escapeHtml(t('similar.custom'))}" />
       <datalist id="tp-metric-list">${REGISTRY.metrics.filter(isNumericMetric).map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(pick(m.name))}</option>`).join('')}</datalist>`
    : '';
  const scopeText = result.scope === 'sector'
    ? t('similar.scope.sector', { sector: result.sector || '', count: result.groupRows })
    : t('similar.scope.market', { count: result.groupRows, min: config.minSectorRows });
  const info = result.usable.length
    ? `${scopeText}; ${t('similar.using', { count: result.usable.length, metrics: result.usable.map(metricLabel).join(', ') })}; ${t('similar.needed', { count: result.needed })}${result.skipped.length ? `; ${t('similar.skipped', { ticker, metrics: result.skipped.map(metricLabel).join(', ') })}` : ''}`
    : scopeText;
  const s = store;
  const rows = result.hits.map((hit, k) => `<tr data-hit="${escapeHtml(hit.ticker)}">
      <td><input type="checkbox" class="ui-check" data-tp-pick="${escapeHtml(hit.ticker)}" ${tickerPage.picked[hit.ticker] ? 'checked' : ''} aria-label="${escapeHtml(`${t('similar.col.pick')} ${hit.ticker}`)}" /></td>
      <td class="tp-num">${k + 1}</td>
      <td><button type="button" class="tp-link" data-tp-open="${escapeHtml(hit.ticker)}">${escapeHtml(hit.ticker)}</button></td>
      <td>${escapeHtml(s ? s.name[hit.index] : '')}</td>
      <td class="tp-num tp-sim">${hit.similarity.toFixed(1)}%</td>
      <td class="tp-num">${hit.common}</td>
      <td class="tp-diff">${hit.differences.map(d => escapeHtml(`${metricLabel(d.metric)} ${metricValueText(d.metric, d.x)} vs ${metricValueText(d.metric, d.y)} (${t(d.gap > 0 ? 'similar.higher' : 'similar.lower')})`)).join('<br>')}</td>
    </tr>`).join('');
  const names = Object.keys(scr.peers).sort();
  const inGroups = groupsOf(scr.peers, ticker);
  const groupSelect = `<select id="tp-peer-group" class="ui-input ui-sm" aria-label="${escapeHtml(t('similar.addTo'))}">${names.map(name => optionHtml(name, name, inGroups.indexOf(name) >= 0 && inGroups[0] === name)).join('')}${optionHtml('', t('similar.groupNew'), !names.length)}</select>
    <input type="text" id="tp-peer-name" class="ui-input ui-sm" placeholder="${escapeHtml(t('similar.groupName'))}" aria-label="${escapeHtml(t('similar.groupName'))}" value="${escapeHtml(names.length ? '' : `${ticker} peers`)}" />`;
  const pct = Math.round(config.tolerance * 100);
  return `<section class="tp-section" data-tp-section="similar">
    <div class="tp-row"><h3>${escapeHtml(t('similar.title', { ticker }))}</h3>
      <span class="scr-label">${escapeHtml(t('similar.group'))}</span><div class="tp-pills" role="group">${seg}</div>${custom}</div>
    <p class="scr-muted" id="tp-similar-info">${escapeHtml(info)}</p>
    <p class="scr-muted">${escapeHtml(inGroups.length ? t('similar.inGroups', { ticker, names: inGroups.join(', ') }) : t('similar.noGroups', { ticker }))}</p>
    ${result.hits.length ? `<div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="tp-similar-table">
      <thead><tr><th>${escapeHtml(t('similar.col.pick'))}</th><th class="tp-num">#</th><th>${escapeHtml(t('similar.col.ticker'))}</th><th>${escapeHtml(t('similar.col.name'))}</th><th class="tp-num" title="${escapeHtml(t('similar.col.similarity.tip'))}">${escapeHtml(t('similar.col.similarity'))}</th><th class="tp-num">${escapeHtml(t('similar.col.common'))}</th><th>${escapeHtml(t('similar.col.diff', { ticker }))}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>` : `<p class="scr-error">${escapeHtml(t('similar.none', { ticker }))}</p>`}
    <div class="scr-ed-foot">
      ${groupSelect}
      <button type="button" class="dd-act" data-tp-act="add-peers" title="${escapeHtml(t('similar.addTo.tip', { ticker }))}">${escapeHtml(t('similar.addTo'))}</button>
      <button type="button" class="dd-act" data-tp-act="make-filter" title="${escapeHtml(t('similar.filter.tip', { ticker, pct }))}" ${result.usable.length ? '' : 'disabled'}>${escapeHtml(t('similar.filter', { ticker }))}</button>
      ${tickerPage.message && tickerPage.messageAt === 'similar' ? `<span class="scr-muted" id="tp-message">${escapeHtml(tickerPage.message)}</span>` : ''}
    </div>
  </section>`;
}

/** Fills a slot when its content changed (`always`: a form whose typed text may differ from what it shows) */
function fillSlot(name: string, html: string, always = false): void {
  const slot: any = el.tickerPageContent.querySelector(`[data-tp-slot="${name}"]`);
  if (!always && paneHtmls.get(slot) === html) return;
  paneHtmls.set(slot, html);
  slot.innerHTML = html;
}

/** Remembers the section at the top of the view; the returned step puts it back where it was after the page above it changed */
function holdTickerPlace(): () => void {
  const body = el.tickerPageBody;
  const scroll = body.scrollTop;
  const line = body.getBoundingClientRect().top + 1;
  const pane = tickerPageTabs().map(paneOf).filter(p => !p.hidden && p.getBoundingClientRect().top <= line).pop();
  const top = pane ? pane.getBoundingClientRect().top : 0;
  return () => { if (body.scrollTop !== scroll) body.scrollTop = scroll; if (pane && !pane.hidden && scroll > 0 && !tickerSpy.jump) { const moved = pane.getBoundingClientRect().top - top; if (moved) body.scrollTop += moved; } };
}

function renderTickerPage(): void {
  const ticker = tickerPage.ticker;
  if (!ticker) return;
  const s = store;
  const index = s ? s.keyIndex.get(ticker) : undefined;
  el.tickerPageTitle.textContent = index === undefined || !s ? ticker : `${ticker} · ${s.name[index]}`;
  el.tickerPageClose.title = t('tp.close');
  el.tickerPageClose.setAttribute('aria-label', t('tp.close'));
  const none = index === undefined || !s;
  el.tickerPageNone.hidden = !none;
  if (none) {
    el.tickerPageTabs.innerHTML = '';
    el.tickerPageTabs.dataset.tabs = '';
    el.tickerPageEnd.hidden = true;
    el.tickerPageNone.textContent = t(state.loading ? 'tp.loading' : 'tp.noStock', { ticker });
    el.tickerPageContent.querySelectorAll('[data-tp-pane]').forEach((pane: any) => { pane.hidden = true; });
    tvView?.show(null);
    renderFundamentalsEmbed(false);
    reportEmbed();
    reportTabs();
    return;
  }
  ensureTickerPageData(ticker);
  const place = holdTickerPlace();
  const tabs = tickerPageTabs();
  if (!tabs.some(tab => tab === tickerPage.tab)) tickerPage.tab = tabs[0];
  const tabsKey = `${getLocale()} ${tabs.join(' ')}`;
  if (el.tickerPageTabs.dataset.tabs !== tabsKey) { // drawn again only when they change, so the strip keeps its scroll
    el.tickerPageTabs.dataset.tabs = tabsKey;
    const chartPill = CHART_HOST ? `<button type="button" role="tab" class="ui-chip" data-tp-go="chart" aria-selected="false">${escapeHtml(t('tp.tab.chart'))}</button>` : '';
    el.tickerPageTabs.innerHTML = chartPill + tabs.map(tab => `<button type="button" role="tab" class="ui-chip" data-tp-tab="${tab}" aria-selected="${tickerPage.tab === tab}">${escapeHtml(t(`tp.tab.${tab}`))}</button>`).join('');
  }
  el.tickerPageContent.querySelectorAll('[data-tp-pane]').forEach((pane: any) => {
    pane.hidden = !tabs.some(tab => tab === pane.dataset.tpPane);
    pane.querySelector('.tp-pane-title').textContent = t(`tp.title.${pane.dataset.tpPane}`);
  });
  const focused: any = document.activeElement;
  const focusKey = focused && focused.dataset && el.tickerPageBody.contains(focused) ? tickerFocusKey(focused) : '';
  const meta = metaCache.has(ticker) ? metaCache.get(ticker) : null;
  const loading = `<p class="scr-muted">${escapeHtml(t('tp.loading', { ticker }))}</p>`;
  renderTickerChart(ticker);
  fillSlot('overview', overviewTabHtml(ticker, index));
  renderStatements(ticker, meta, loading);
  fillSlot('dividends', !paneReady(ticker, 'dividends') ? loading : meta ? payoutsPaneHtml(ticker, index, meta) : '');
  fillSlot('similar', peersTabHtml(ticker, index) + similarTabHtml(ticker, index), true);
  const message = tickerPage.message && tickerPage.messageAt === 'dcf' ? `<p class="scr-muted" id="tp-message">${escapeHtml(tickerPage.message)}</p>` : '';
  fillSlot('dcf', paneReady(ticker, 'dcf') ? message + dcfTabHtml(ticker, index, meta) : loading, true);
  restoreZoom(el.tickerPageContent);
  el.tickerPageEnd.hidden = false;
  el.tickerPageEndText.textContent = t(CHART_HOST ? 'tp.end.chart' : 'tp.end.top');
  el.tickerPageEndBtn.textContent = t(CHART_HOST ? 'tp.end.btn.chart' : 'tp.end.btn.top');
  place();
  if (focusKey) { const again: any = el.tickerPageBody.querySelector(focusKey); if (again && again !== document.activeElement && typeof again.focus === 'function') again.focus({ preventScroll: true }); }
  queueTickerSpy(true);
  reportEmbed();
  reportTabs();
}

/** What finds the focused control again after a redraw: a DCF field or a pill of the page */
function tickerFocusKey(node: any): string {
  const kept: Array<[string, string]> = [['dcf', 'data-dcf'], ['tpStatements', 'data-tp-statements'], ['tpPrice', 'data-tp-price'], ['tpInterval', 'data-tp-interval']];
  const own = kept.filter(k => node.dataset[k[0]])[0];
  return own ? `[${own[1]}="${node.dataset[own[0]]}"]` : '';
}

/** The TradingView chart with its intervals; the frames follow the theme and the language and load near the screen (ticker-page/tv-view.ts) */
function renderTickerChart(ticker: string): void {
  const symbols = chartSymbols(ticker);
  if (!tvView) tvView = createTvView(el.tickerPageTv, el.tickerPageBody, symbol => { const link: any = document.getElementById('tp-tv-open'); if (link) link.href = tvChartUrl(symbol); });
  if (!symbols.length) { fillSlot('chart', ''); tvView.show(null); return; }
  const shown = shownIntervals(tickerPage.intervals);
  fillSlot('chart', `${segHtml({ label: t('tp.tv.intervals'), attr: 'data-tp-interval', on: id => tickerPage.intervals.some(iv => iv === id), items: TV_INTERVALS.map(iv => ({ id: iv, label: t(`tp.tv.${iv}`), tip: pageTip(`tv.${iv}`) })) })}
    <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-tp-act="tv-reset" aria-label="${escapeHtml(t('tp.tv.reset'))}" title="${escapeHtml(pageTip('tv.reset'))}">\u21ba</button>
    <a id="tp-tv-open" class="tp-link" href="${escapeHtml(tvChartUrl(symbols[0]))}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(pageTip('tv.open'))}">TradingView \u2197</a>`);
  tvView.show({ ticker, symbols, dark: document.documentElement.classList.contains('dark'), lang: getLocale(), intervals: shown });
}

/** The financial statements, once: the frame, the charts or the table of the feed */
function renderStatements(ticker: string, meta: any, loading: string): void {
  renderFundamentalsEmbed(true);
  const now = statementsNow();
  const ready = paneReady(ticker, 'statements');
  const wait = now.source.kind === 'wait' && now.view === 'charts';
  fillSlot('statements-view', !wait && ready && hasStatements(meta) ? viewSwitchHtml(now.view, now.source.kind === 'frame') : '');
  fillSlot('statements', fundamentalsShown() ? '' : wait || !ready ? loading
    : meta ? feedStatementsHtml({ meta, view: now.view, usd: tickerPage.usd, money: formatMoney, narrow: !!narrowPage && narrowPage.matches }) : `<p class="scr-muted">${escapeHtml(t('tp.noMeta', { ticker }))}</p>`);
}

/** One figure of the feed row with its name and tooltip; '' when the stock has none */
function figureOf(metrics: any, key: string): string {
  const value = numberOrNull(metrics[key]);
  if (value === null) return '';
  const shown = ['dividendRate', 'week52Low', 'week52High', 'athPrice'].indexOf(key) >= 0 ? formatPrice(value) : metricValueText(key, value);
  const day = key === 'athPrice' && metrics.athDate ? ` <small>${escapeHtml(metrics.athDate)}</small>` : '';
  return `<div class="tp-kv" title="${escapeHtml(columnTipText(key))}"><span>${escapeHtml(metricLabel(key))}</span><strong>${escapeHtml(shown)}${day}</strong></div>`;
}

function payoutsPaneHtml(ticker: string, index: number, meta: any): string {
  const metrics = (store && store.raw[index].metrics) || {};
  const points = priceHistory[ticker] ?? null;
  if (points === null && historyPages(meta).length) watchPayouts();
  return payoutsHtml({ ticker, meta, metrics, points, period: tickerPage.period, narrow: !!narrowPage && narrowPage.matches, figure: key => figureOf(metrics, key), price: formatPrice });
}

/** The price history is read once the section is near the screen */
function watchPayouts(): void {
  const pane = paneOf('dividends');
  if (typeof IntersectionObserver !== 'function') { void loadPriceHistory(); return; }
  if (!payoutsNear) payoutsNear = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) void loadPriceHistory(); }, { root: el.tickerPageBody, rootMargin: '800px 0px' });
  payoutsNear.unobserve(pane);
  payoutsNear.observe(pane);
}

async function loadPriceHistory(): Promise<void> {
  const ticker = tickerPage.ticker;
  const pages = ticker ? historyPages(metaCache.get(ticker) ?? null) : [];
  if (!ticker || !pages.length || priceHistory[ticker] || priceLoads.has(ticker)) return;
  priceLoads.add(ticker);
  try {
    const parts = await Promise.all(pages.map(page => fetchPage(ticker, page)));
    priceHistory[ticker] = parts.reduce((all: PricePoint[], part) => all.concat(pricePoints(part.headers, part.rows)), []).sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch (error) {
    console.warn(`Failed to load the price history of ${ticker}:`, error);
    priceHistory[ticker] = 'failed';
  } finally { priceLoads.delete(ticker); }
  if (tickerPage.ticker === ticker) renderTickerPage();
}

/** Adds X and the picked hits to the chosen group, or to a new group named in the input */
function addSimilarToPeers(): string[] {
  const ticker = tickerPage.ticker;
  if (!ticker) return [];
  const select: any = document.getElementById('tp-peer-group');
  const nameInput: any = document.getElementById('tp-peer-name');
  const typed = groupName(nameInput ? nameInput.value : '');
  const name = typed || groupName(select ? select.value : '');
  tickerPage.messageAt = 'similar';
  if (!name) { tickerPage.message = t('peers.badName'); renderTickerPage(); return []; }
  const picked = lastSimilar && lastSimilar.ticker === ticker ? lastSimilar.result.hits.filter(hit => tickerPage.picked[hit.ticker]).map(hit => hit.ticker) : [];
  const next = cleanTickers((scr.peers[name] || []).concat([ticker], picked));
  tickerPage.message = t('similar.added', { name, tickers: next.join(', ') });
  applyPeers(setGroup(scr.peersOverlay, scr.peersRepo, name, next), tickerPage.message);
  return next;
}

/** "Make a filter from X": a new own preset, chosen and opened in the screener; the page closes so the table shows it */
function makeFilterFromTicker(): string {
  const ticker = tickerPage.ticker;
  const s = store;
  const universe = screenerUniverse();
  const index = ticker && s ? s.keyIndex.get(ticker) : undefined;
  if (!ticker || !universe || index === undefined) return '';
  if (!similarConfig) return '';
  const preset = filterFromX(universe.rows[index], similarMetrics(), { group: tickerPage.group, tolerance: similarConfig.tolerance, groupTitle: similarGroupTitle(), taken: takenIds() });
  if (!preset) return '';
  scr.browserOwn = scr.browserOwn.concat([preset]);
  persistOwn();
  scr.chips[preset.id] = 'in';
  scr.expanded = preset.id;
  closeTickerPage();
  screener.changed(t('similar.filtered', { ticker, title: pick(preset.title) }));
  return preset.id;
}

function onTickerPageClick(event: any): void {
  const target = event.target;
  if (!target || typeof target.closest !== 'function') return;
  if (target === el.tickerPage) { closeTickerPage(); return; }
  if (target.closest('[data-tp-go]')) { wrapTickerPage('tab'); return; }
  const sw = target.closest('[data-tp-period],[data-tp-view]');
  if (sw) { if (sw.getAttribute('aria-disabled') !== 'true') setFundSwitch(sw.dataset.tpPeriod ? { period: sw.dataset.tpPeriod } : { view: sw.dataset.tpView }); return; }
  const tab = target.closest('[data-tp-tab]');
  if (tab) { tickerSpy.jump = tab.dataset.tpTab; jumpTickerPage(tickerSpy.jump, true); return; }
  const zoom = target.closest('[data-tp-zoom]');
  if (zoom) { toggleZoom(zoom); return; }
  const choice = target.closest('[data-tp-statements],[data-tp-price],[data-tp-interval]');
  if (choice) {
    const d = choice.dataset;
    if (d.tpStatements) tickerPage.view = STATEMENTS_VIEWS.filter(v => v === d.tpStatements)[0] ?? null;
    else if (d.tpPrice) tickerPage.period = PRICE_PERIODS.filter(p => p === d.tpPrice)[0] ?? tickerPage.period;
    else tickerPage.intervals = TV_INTERVALS.filter(iv => iv === d.tpInterval).reduce((all: TvInterval[], iv) => toggleInterval(all, iv), tickerPage.intervals);
    saveTickerPageChoices();
    renderTickerPage();
    return;
  }
  const open = target.closest('[data-tp-open]');
  if (open) { openTickerPage(open.dataset.tpOpen); return; }
  const button = target.closest('[data-tp-act]');
  if (!button) return;
  const act = button.dataset.tpAct;
  if (act === 'wrap') wrapTickerPage('bottom');
  else if (act === 'tv-reset') tvView?.reset();
  else if (act === 'group') { tickerPage.group = button.dataset.value; tickerPage.picked = {}; persistSimilar(); renderTickerPage(); }
  else if (act === 'add-peers') addSimilarToPeers();
  else if (act === 'make-filter') makeFilterFromTicker();
  else if (act === 'usd') { tickerPage.usd = !tickerPage.usd; renderTickerPage(); }
  else if (act === 'dcf-reset' && tickerPage.ticker) { delete research.browser.dcf[tickerPage.ticker]; persistResearch(); renderTickerPage(); }
  else if ((act === 'research-export' || act === 'research-delete') && tickerPage.ticker) {
    const kind = RESEARCH_KINDS.filter(k => k === button.dataset.kind)[0];
    if (kind && act === 'research-export') exportResearch(kind, tickerPage.ticker);
    else if (kind) { delete research.browser[kind][tickerPage.ticker]; persistResearch(); renderTickerPage(); }
  }
}

function onTickerPageChange(event: any): void {
  const target = event.target;
  if (!target) return;
  if (target.dataset && target.dataset.tpPick) { tickerPage.picked[target.dataset.tpPick] = !!target.checked; return; }
  if (target.dataset && target.dataset.researchImport) {
    const kind = RESEARCH_KINDS.filter(k => k === target.dataset.researchImport)[0];
    if (kind) void importResearchFiles(kind, target.files).finally(() => { target.value = ''; });
    return;
  }
  if (target.dataset && target.dataset.dcf) { onDcfInput(target); return; }
  if (target.id === 'tp-custom') {
    tickerPage.custom = String(target.value || '').split(/[\s,;]+/).map(m => m.trim()).filter(m => !!REGISTRY.byId[m]).filter((m, k, all) => all.indexOf(m) === k);
    persistSimilar();
    renderTickerPage();
  }
}

/** set by bindEdgePull: the wheel and the touch over the SEC charts frame (its messages) feed the same pull as the page's own */
let framePull: { wheel: (deltaY: number, at: number) => void; touch: (phase: 'start' | 'move' | 'end' | 'cancel', y: number) => void } | null = null;

/** a deliberate pull past the top (inside accounts only) or the end of the page; the bars grow with the pull */
function bindEdgePull(): void {
  const body = el.tickerPageBody;
  const bars = { top: el.tickerPageTopBar, bottom: el.tickerPageEndBar };
  const setBar = (edge: 'top' | 'bottom' | null, progress: number) => {
    bars.top.style.setProperty('--tp-pull', String(edge === 'top' ? progress : 0));
    bars.bottom.style.setProperty('--tp-pull', String(edge === 'bottom' ? progress : 0));
  };
  const atTop = () => CHART_HOST && !chainNow() && body.scrollTop <= 0;
  const atBottom = () => body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
  let pull: EdgePull = EDGE_START;
  const feedWheel = (deltaY: number, at: number) => {
    const active: any = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(active.tagName) >= 0) return;
    if (document.documentElement.classList.contains('tp-zooming')) return;
    const result = edgeWheel(pull, { deltaY, at, atTop: atTop(), atBottom: atBottom() });
    pull = result.next;
    setBar(result.next.edge, result.progress);
    if (result.fire) wrapTickerPage(result.fire);
  };
  body.addEventListener('wheel', (event: any) => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('textarea, select, .scr-table-wrap')) return;
    feedWheel(event.deltaY, event.timeStamp);
  }, { passive: true });
  let start: { y: number; top: boolean; bottom: boolean } | null = null;
  body.addEventListener('touchstart', (event: any) => {
    const touch = event.touches && event.touches[0];
    start = touch ? { y: touch.clientY, top: atTop(), bottom: atBottom() } : null;
  }, { passive: true });
  const touchState = (event: any) => {
    const touch = event.touches && event.touches[0] ? event.touches[0] : event.changedTouches && event.changedTouches[0];
    if (!start || !touch) return { edge: null, progress: 0 };
    return edgeTouch({ startAtTop: start.top, startAtBottom: start.bottom, atTop: atTop(), atBottom: atBottom(), dy: touch.clientY - start.y });
  };
  body.addEventListener('touchmove', (event: any) => { const r = touchState(event); setBar(r.edge, r.progress); }, { passive: true });
  body.addEventListener('touchend', (event: any) => {
    const r = touchState(event);
    start = null;
    setBar(null, 0);
    if (r.edge && r.progress >= 1) wrapTickerPage(r.edge);
  }, { passive: true });
  body.addEventListener('touchcancel', () => { start = null; setBar(null, 0); }, { passive: true });
  framePull = {
    wheel: feedWheel,
    touch: (phase, y) => {
      if (phase === 'start') { start = { y, top: atTop(), bottom: atBottom() }; return; }
      if (phase === 'cancel') { start = null; setBar(null, 0); return; }
      const r = start ? edgeTouch({ startAtTop: start.top, startAtBottom: start.bottom, atTop: atTop(), atBottom: atBottom(), dy: y - start.y }) : { edge: null, progress: 0 };
      if (phase === 'move') { setBar(r.edge, r.progress); return; }
      start = null;
      setBar(null, 0);
      if (r.edge && r.progress >= 1) wrapTickerPage(r.edge);
    },
  };
}

function bindTickerPageEvents(): void {
  el.tickerPage.addEventListener('click', onTickerPageClick);
  if (wideHead) wideHead.addEventListener('change', syncFundSwitches);
  if (narrowPage) narrowPage.addEventListener('change', () => { if (tickerPage.ticker) renderTickerPage(); });
  el.tickerPage.addEventListener('change', onTickerPageChange);
  el.tickerPageClose.addEventListener('click', closeTickerPage);
  watchFundamentalsLoad();
  el.tickerPageBody.addEventListener('scroll', () => { queueTickerSpy(false); queueScroll(); }, { passive: true });
  // the page grows as its sections load and with the window: the host's bar follows
  if (typeof ResizeObserver === 'function') {
    const sized = new ResizeObserver(queueScroll);
    [el.tickerPageBody, document.getElementById('tp-content'), document.getElementById('tp-end')].forEach(node => { if (node) sized.observe(node); });
  }
  bindEdgePull();
  const own = () => { tickerSpy.jump = ''; };
  ['wheel', 'touchstart', 'pointerdown'].forEach(type => el.tickerPageBody.addEventListener(type, own, { passive: true }));
  el.tickerPage.addEventListener('keydown', (event: any) => {
    const tag = event.target && event.target.tagName;
    if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].indexOf(event.key) >= 0 && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') own();
  });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && tickerPage.ticker && !guideOpen && !closeZoom()) closeTickerPage(); });
}

// ---- ticker page sections of plan stage 7: overview, statements, long-run charts, peers, DCF ----

type ResearchStore = {
  index: Record<ResearchKind, string[] | null>; // file lists of user-data/<kind>/index.json, null until loaded
  repo: Record<ResearchKind, Record<string, string | null>>; // committed texts by ticker (null: not in the repo), loaded on demand
  browser: Record<ResearchKind, Record<string, string>>; // texts saved in this browser (they win)
  exported: Record<string, string>; // '<kind>/<T>' -> text of the last export or import
};

const research: ResearchStore = {
  index: { dcf: null },
  repo: { dcf: {} },
  browser: { dcf: {} }, // dcf: the edited DCF inputs per ticker (user-data/dcf/<T>.json, owner answer N39)
  exported: {},
};

function restoreResearch(): void {
  const saved = lsGetJson(RESEARCH_KEY, null);
  if (saved && typeof saved === 'object') {
    RESEARCH_KINDS.forEach(kind => {
      const texts = saved[kind];
      if (texts && typeof texts === 'object') Object.keys(texts).forEach(ticker => { if (typeof texts[ticker] === 'string') research.browser[kind][ticker] = texts[ticker]; });
    });
    if (saved.exported && typeof saved.exported === 'object') Object.keys(saved.exported).forEach(key => { if (typeof saved.exported[key] === 'string') research.exported[key] = saved.exported[key]; });
  }
  // DCF inputs saved before they became research data: each ticker becomes a dcf record once, then the old key goes
  const dcfState = lsGetJson(DCF_KEY, null);
  if (dcfState && typeof dcfState === 'object') {
    Object.keys(dcfState).forEach(ticker => {
      const f = dcfState[ticker];
      if (!f || typeof f !== 'object' || research.browser.dcf[ticker]) return;
      const parsed = parseDcfDoc(JSON.stringify({ epsSource: 'reported', ...f, schemaVersion: DCF_DOC_FULL_VERSION, ticker }), ticker);
      if (parsed.doc) research.browser.dcf[ticker] = dcfDocText(parsed.doc);
    });
    persistResearch();
    lsRemove(DCF_KEY);
  }
}

function persistResearch(): void {
  lsSet(RESEARCH_KEY, JSON.stringify({ schemaVersion: 1, dcf: research.browser.dcf, exported: research.exported }));
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

/** The committed file of a ticker (user-data/<kind>/), read once: the folder index first, the file only when the index lists it */
async function loadRepoResearch(kind: ResearchKind, ticker: string): Promise<void> {
  if (Object.prototype.hasOwnProperty.call(research.repo[kind], ticker)) return;
  if (research.index[kind] === null) {
    try { research.index[kind] = indexFiles(await fetchJson(`./user-data/${kind}/index.json`)); } catch (error) {
      research.index[kind] = [];
      console.warn(`user-data/${kind}/index.json unavailable:`, error);
    }
  }
  const file = researchFileName(kind, ticker);
  const files = research.index[kind] || [];
  let text: string | null = null;
  if (files.indexOf(file) >= 0) {
    try { text = await fetchText(`./user-data/${kind}/${encodeURIComponent(file)}`); } catch (error) { console.warn(`user-data/${kind}/${file} unavailable:`, error); }
  }
  research.repo[kind][ticker] = text;
}

function researchRecord(kind: ResearchKind, ticker: string): { text: string | null; source: 'browser' | 'repo' | 'none'; exported: boolean } {
  const repo = Object.prototype.hasOwnProperty.call(research.repo[kind], ticker) ? research.repo[kind][ticker] : null;
  const browser = Object.prototype.hasOwnProperty.call(research.browser[kind], ticker) ? research.browser[kind][ticker] : null;
  return recordState(repo, browser, research.exported[`${kind}/${ticker}`] ?? null);
}

function saveResearch(kind: ResearchKind, ticker: string, text: string): void {
  research.browser[kind][ticker] = text;
  persistResearch();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The file of a record: the saved inputs, or no own inputs at all when nothing was changed */
function researchText(kind: ResearchKind, ticker: string): string {
  return dcfDocText(savedDcfDoc(ticker) ?? { schemaVersion: DCF_DOC_SCHEMA_VERSION, ticker });
}

/** Downloads the file of a record under its user-data name; returns what was downloaded */
function exportResearch(kind: ResearchKind, ticker: string): { fileName: string; text: string } {
  const text = researchText(kind, ticker);
  const fileName = researchFileName(kind, ticker);
  downloadText(text, fileName, 'application/json');
  research.exported[`${kind}/${ticker}`] = text;
  persistResearch();
  renderTickerPage();
  return { fileName, text };
}

/** Reads an exported file of the open ticker; the kind comes from the file name or the content */
function importResearchText(kind: ResearchKind, ticker: string, text: string): string[] {
  let canonical = '';
  let errors: string[] = [];
  if (kind === 'dcf') { const parsed = parseDcfDoc(text, ticker); errors = parsed.errors; if (parsed.doc) canonical = dcfDocText(parsed.doc); }
  const file = researchFileName(kind, ticker);
  tickerPage.messageAt = kind;
  if (!canonical) tickerPage.message = t('research.importFailed', { errors: errors.join('; ') });
  else {
    saveResearch(kind, ticker, canonical);
    research.exported[`${kind}/${ticker}`] = canonical;
    persistResearch();
    tickerPage.message = t('research.imported', { file });
  }
  renderTickerPage();
  return errors;
}

async function importResearchFiles(kind: ResearchKind, files: any): Promise<void> {
  const ticker = tickerPage.ticker;
  const list: any[] = files ? Array.from(files) : [];
  for (const file of list) if (ticker) importResearchText(kind, ticker, await file.text());
}

function researchToolsHtml(kind: ResearchKind, ticker: string): string {
  const record = researchRecord(kind, ticker);
  const file = researchFileName(kind, ticker);
  const folder = `user-data/${kind}/`;
  const where = record.source === 'browser' ? t('research.saved') : record.source === 'repo' ? t('research.fromRepo') : '';
  return `<span class="scr-ed-actions">
    ${where ? `<span class="scr-muted">${escapeHtml(where)}</span>` : ''}
    ${record.exported ? '' : `<span class="scr-flag" data-research-flag="${kind}" title="${escapeHtml(t('screener.notExported.tip'))}">${escapeHtml(t('screener.notExported'))}</span>`}
    ${iconButtonHtml('export', t('research.export.tip', { file, folder }), `data-tp-act="research-export" data-kind="${kind}"`)}
    ${iconFileHtml('import', t('research.import.tip', { file }), `<input type="file" data-research-import="${kind}" accept=".json,application/json" hidden />`)}
    ${record.source === 'browser' ? `<button type="button" class="dd-act" data-tp-act="research-delete" data-kind="${kind}" title="${escapeHtml(t('research.delete.tip'))}">${escapeHtml(t('research.delete'))}</button>` : ''}
  </span>`;
}

// ---- overview ----

const OVERVIEW_KEYS: Array<{ key: string; fmt: CellFormat }> = [
  { key: 'price', fmt: 'price' }, { key: 'marketCap', fmt: 'money' }, { key: 'pe', fmt: 'x' }, { key: 'forwardPe', fmt: 'x' }, { key: 'peg', fmt: 'x' }, { key: 'pb', fmt: 'x' },
  { key: 'ps', fmt: 'x' }, { key: 'dividendYield', fmt: 'pct' }, { key: 'roic', fmt: 'pct' }, { key: 'grossMargin', fmt: 'pct' }, { key: 'netMargin', fmt: 'pct' },
  { key: 'fcfMargin', fmt: 'pct' }, { key: 'revenueGrowth3y', fmt: 'pct' }, { key: 'epsGrowth3y', fmt: 'pct' }, { key: 'debtToEquity', fmt: 'x' }, { key: 'pctFromAth', fmt: 'pct' },
];

/** The words of an integer or a group average, as the ticker page and the registry say them */
const BUY_WORDS: Record<string, string> = { great: 'Great', good: 'Good', 'so-so': 'So-so', weak: 'Weak', bad: 'Bad' };
const BUY_DEF_NAME: Record<string, { en: string; ru: string }> = Object.fromEntries(STOCK_DEFS.map(d => [d.id, d.name]));
const BUY_DEF_ICON: Record<string, string> = Object.fromEntries(STOCK_DEFS.map(d => [d.id, d.icon ?? '']));
/** "icon name" of a criterion in the chosen language */
const buyLabel = (id: string): string => `${BUY_DEF_ICON[id]} ${pick(BUY_DEF_NAME[id])}`;
/** The scoring of one raw feed row (a ticker page, a red flags cell) */
function buyResultOf(raw: any) {
  const metrics = raw.metrics && typeof raw.metrics === 'object' ? raw.metrics : {};
  return scoreStockRow(normalizeTicker(raw.ticker), typeof raw.sector === 'string' ? raw.sector : null, typeof raw.industry === 'string' ? raw.industry : null, metrics, buyRules);
}
const buyClass = (v: number): string => (v > 0 ? 'tp-good' : v < 0 ? 'tp-bad' : '');
const buyInt = (v: number): string => (v > 0 ? `+${v}` : String(v));

/** The card "Buy criteria" under Scores: stops on top in red, then the groups with their sums and every criterion as an integer, a color and a why line */
function buyCriteriaHtml(raw: any): string {
  const result = buyResultOf(raw);
  const stops = result.stops.length
    ? result.stops.map(stop => `<span class="ui-badge is-bad" title="${escapeHtml(pick(STOP_TITLES[stop.id]))}">${STOP_ICONS[stop.id]} ${escapeHtml(pick(STOP_TITLES[stop.id]))}: ${escapeHtml(pick(stop.why))}</span>`).join('')
    : `<span class="bc-nostop">${escapeHtml(L('No active stops'))}</span>`;
  const flags = redFlagsOf(result);
  const flagChips = flags.length
    ? flags.map(j => `<span class="ui-badge is-bad" title="${escapeHtml(`${pick(BUY_DEF_NAME[j.id])}: ${pick(j.why)}`)}">${escapeHtml(buyLabel(j.id))} ${buyInt(j.score ?? 0)}</span>`).join('')
    : `<span class="bc-nostop">${escapeHtml(L('No red flags'))}</span>`;
  const criterion = (j: Judged): string => {
    const name = pick(BUY_DEF_NAME[j.id]);
    const value = j.score === null ? `<span class="bc-int bc-na">${DASH}</span>` : `<span class="bc-int ${buyClass(j.score)}">${buyInt(j.score)}</span>`;
    return `<div class="bc-row" title="${escapeHtml(pick(j.why))}"><span class="bc-name">${escapeHtml(BUY_DEF_ICON[j.id])} ${escapeHtml(name)}</span>${value}<span class="bc-why">${escapeHtml(pick(j.why))}</span></div>`;
  };
  const groups = STOCK_GROUPS.map(g => {
    const group = result.groups.filter(x => x.id === g)[0];
    const sum = group && group.sum !== null ? `<strong class="${buyClass(group.sum)}">${buyInt(group.sum)}</strong> (${group.judged})` : DASH;
    const w = group ? groupWord(group.sum, group.judged) : null;
    const rows = result.criteria.filter(j => j.group === g).map(criterion).join('');
    return `<div class="bc-group"><div class="bc-head"><span>${escapeHtml(pick(GROUP_TITLES[g]))}</span><span class="bc-sum">${sum}${w ? ` ${escapeHtml(L(BUY_WORDS[w]))}` : ''}</span></div>${rows}</div>`;
  }).join('');
  return `<h3>${escapeHtml(L('Buy criteria'))}</h3><div class="bc" id="tp-buy">
    <div class="bc-stops"><span>${escapeHtml(L('Buy stops'))}</span>${stops}</div>
    <div class="bc-stops"><span>${escapeHtml(L('Red flags'))}</span>${flagChips}</div>${groups}
    <details class="bc-legend"><summary>${escapeHtml(L('Icon legend'))}</summary><div>${STOCK_DEFS.map(d => `<span title="${escapeHtml(pick(d.name))}">${d.icon} ${escapeHtml(pick(d.name))}</span>`).concat(Object.keys(STOP_ICONS).filter(id => STOP_TITLES[id] && id !== 'stopK1' && id !== 'stopNavErosion').map(id => `<span>${STOP_ICONS[id]} ${escapeHtml(pick(STOP_TITLES[id]))}</span>`)).join('')}</div></details>
    <div class="bc-note">${escapeHtml(L('Buy criteria are integers from -3 (worst) to +3 (best), 0 is so-so; a stop overrides any sum'))}</div>
  </div>`;
}

function overviewTabHtml(ticker: string, id: number): string {
  const s = store;
  if (!s) return '';
  const raw = s.raw[id];
  const metrics = raw.metrics || {};
  const value = (key: string, fmt: CellFormat) => {
    const v = key === 'price' ? numberOrNull(raw.price) ?? numberOrNull(metrics.price) : numberOrNull(metrics[key]);
    return v === null ? DASH : formatByFmt(fmt, v);
  };
  const figures = OVERVIEW_KEYS.map(k => `<div class="tp-kv" title="${escapeHtml(columnTipText(k.key))}"><span>${escapeHtml(t(`tp.k.${k.key}`))}</span><strong>${escapeHtml(value(k.key, k.fmt))}${oldValuationHtml(raw, k.key)}</strong></div>`).join('')
    + `<div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.k.sector'))}</span><strong>${escapeHtml([raw.sector, raw.industry].filter(Boolean).join(' · ') || DASH)}</strong></div>`;
  const scoring = scoringRowOf(id);
  const texts = scoringTexts().texts;
  const scores = SCORE_COLUMN_KEYS.map(key => `<div class="tp-kv"><span title="${escapeHtml(columnTipText(key))}">${escapeHtml(metricLabel(key))}</span>${scoreBadgeHtml(key, id)}</div>`).join('');
  const status = scoring && scoring.status ? `<span class="scr-status is-${scoring.status}">${escapeHtml(texts.status[id])}</span>` : DASH;
  return `<section class="tp-section" data-tp-section="overview">
    <h3>${escapeHtml(t('tp.key'))}</h3><div class="tp-grid">${figures}</div>
    <h3>${escapeHtml(t('tp.scores'))}</h3><div class="tp-grid" id="tp-scores">${scores}</div>
    <div class="tp-grid tp-grid-text">
      <div class="tp-kv"><span>${escapeHtml(t('tp.archetype'))}</span><strong>${escapeHtml(texts.archetype[id] || DASH)}</strong></div>
      <div class="tp-kv"><span>${escapeHtml(t('tp.status'))}</span>${status}</div>
      <div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.why'))}</span><strong>${escapeHtml(texts.why[id] || DASH)}</strong></div>
      <div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.flags'))}</span><strong class="${texts.flags[id] ? 'tp-bad' : ''}">${escapeHtml(texts.flags[id] || t('tp.noFlags'))}</strong></div>
    </div>
    ${buyCriteriaHtml(raw)}
  </section>`;
}

// ---- peers table ----

function peersTabHtml(ticker: string, id: number): string {
  const s = store;
  if (!s) return '';
  const chosen = peerTickers(ticker, scr.peers, s.raw);
  const basis = chosen.basis === 'group' ? t('tp.peers.basis.group', { name: chosen.group || '' }) : chosen.basis === 'industry' ? t('tp.peers.basis.industry', { industry: s.raw[id].industry || '' }) : t('tp.peers.basis.none');
  const rows = chosen.tickers.map(tk => {
    const index = s.keyIndex.get(tk);
    if (index === undefined) return '';
    const r = peerRow(s.raw[index]);
    const x = (v: number | null) => (v === null ? DASH : formatRatio(v));
    return `<tr data-peer="${escapeHtml(tk)}"${tk === ticker ? ' class="tp-self"' : ''}><td>${tk === ticker ? escapeHtml(tk) : `<button type="button" class="tp-link" data-tp-open="${escapeHtml(tk)}">${escapeHtml(tk)}</button>`}</td><td>${escapeHtml(s.name[index])}</td>
      <td class="tp-num">${formatMoney(r.marketCap)}</td><td class="tp-num">${formatMoney(r.revenue)}</td><td class="tp-num">${formatMoney(r.netIncome)}</td><td class="tp-num">${formatMoney(r.fcf)}</td>
      <td class="tp-num">${x(r.pe)}</td><td class="tp-num">${x(r.peg)}</td><td class="tp-num">${x(r.pegHist)}</td><td class="tp-num">${x(r.pb)}</td><td class="tp-num">${x(r.ps)}</td></tr>`;
  }).join('');
  return `<section class="tp-section" data-tp-section="peers"><h3>${escapeHtml(t('tp.peers.title'))}</h3><p class="scr-muted">${escapeHtml(basis)}. ${escapeHtml(t('tp.peers.note'))}</p>
    <div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="tp-peers-table"><thead><tr><th>${escapeHtml(t('similar.col.ticker'))}</th><th>${escapeHtml(t('similar.col.name'))}</th>
    ${([['marketCap', t('tp.k.marketCap')], ['revenueTtm', t('tp.peers.revenue')], ['netIncomeTtm', t('tp.peers.ni')], ['fcfTtm', t('tp.peers.fcf')], ['pe', 'P/E'], ['peg', 'PEG'], ['pegHist', t('tp.peers.pegHist')], ['pb', 'P/B'], ['ps', 'P/S']]).map(c => `<th class="tp-num" title="${escapeHtml(columnTipText(c[0]))}">${escapeHtml(c[1])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

// ---- DCF ----

/** What the feed gives a ticker today: the inputs read from meta.json and the metrics behind the starting growth */
function dcfFeedOf(id: number, meta: any): { feed: DcfFeedInputs; metrics: any } {
  const raw = store ? store.raw[id] ?? null : null;
  return { feed: dcfInputsFromMeta(meta, raw), metrics: raw ? raw.metrics : null };
}

/** The saved inputs of a ticker (this browser, else user-data/dcf/<T>.json), null when there are none or the file is broken */
function savedDcfDoc(ticker: string): DcfDoc | null {
  const record = researchRecord('dcf', ticker);
  const parsed = record.text ? parseDcfDoc(record.text, ticker) : null;
  return parsed && parsed.doc ? parsed.doc : null;
}

function dcfFields(ticker: string, id: number, meta: any): { fields: DcfFields; feed: DcfFeedInputs; own: DcfNumberField[] } {
  const { feed, metrics } = dcfFeedOf(id, meta);
  const saved = savedDcfDoc(ticker);
  return { feed, fields: dcfFieldsOf(saved, feed, metrics), own: dcfOwnNumbers(saved, feed, metrics) };
}

function dcfInputOf(fields: DcfFields, kind: 'fcf' | 'eps'): DcfInput {
  const common = { g1: fields.g1, g2: fields.g2, wacc: fields.wacc, terminalGrowth: fields.terminalGrowth };
  return kind === 'fcf'
    ? { kind, base: fields.fcf ?? NaN, netDebt: (fields.netDebt ?? 0) + (fields.claims ?? 0), shares: fields.shares ?? NaN, ...common }
    : { kind, base: (fields.epsSource === 'operating' ? fields.epsOperating : fields.eps) ?? NaN, ...common };
}

/** The DCF of the open ticker as the page shows it: both flows, base and scenarios (the browser test reads it) */
function dcfView(ticker: string): { fcf: DcfResult; eps: DcfResult; scenarios: Record<string, { fcf: number | null; eps: number | null }>; price: number | null; gap: { gap: number | null; flagged: boolean } } | null {
  const s = store;
  const id = s ? s.keyIndex.get(ticker) : undefined;
  if (!s || id === undefined) return null;
  const meta = metaCache.get(ticker);
  const fields = dcfFields(ticker, id, meta === undefined ? null : meta).fields;
  const fcf = dcf(dcfInputOf(fields, 'fcf'));
  const eps = dcf(dcfInputOf(fields, 'eps'));
  const per = (r: DcfResult) => (r.ok ? r.perShare : null);
  const scenarios: Record<string, { fcf: number | null; eps: number | null }> = {};
  SCENARIO_NAMES.forEach(name => {
    scenarios[name] = { fcf: per(dcf(scenarioInput(dcfInputOf(fields, 'fcf'), name))), eps: per(dcf(scenarioInput(dcfInputOf(fields, 'eps'), name))) };
  });
  return { fcf, eps, scenarios, price: numberOrNull(s.raw[id].price), gap: valueGap(per(fcf), per(eps)) };
}

// one field of the ticker page: label above, control with its unit inside (ui-style-spec 2.2); the label text is escaped here, the control is ready markup
function fieldHtml(o: { label: string; control: string; unit?: string }): string {
  const label = escapeHtml(o.label);
  return `<label class="tp-fld"><span class="tp-fld-label" title="${label}">${label}</span><span class="tp-fld-box">${o.control}${o.unit ? `<span class="tp-fld-unit" aria-hidden="true">${escapeHtml(o.unit)}</span>` : ''}</span></label>`;
}

function dcfNumberInput(field: string, value: number | null, label: string, scale: number, step: string): string {
  const shown = value === null ? '' : String(Number((value / scale).toPrecision(10)));
  const { name, unit } = splitUnit(label);
  const control = `<input type="number" inputmode="decimal" step="${step}" class="ui-input" data-dcf="${field}" data-scale="${scale}" value="${escapeHtml(shown)}" aria-label="${escapeHtml(label)}" style="--tp-unit:${unit.length}ch" />`;
  return fieldHtml({ label: name, control, unit });
}

function dcfResultHtml(r: DcfResult, price: number | null, kind: 'fcf' | 'eps', title: string): string {
  if (!r.ok) return `<div class="tp-dcf-col" data-dcf-result="${kind}"><h4>${escapeHtml(title)}</h4><p class="scr-error" data-dcf-error="${r.error}">${escapeHtml(t(`dcf.err.${r.error}`))}</p></div>`;
  const mos = marginOfSafety(r.perShare, price);
  const money = (v: number) => (kind === 'fcf' ? formatMoney(v) : `$${cents(v).toFixed(2)}`);
  const years = r.years.map(y => `<tr><td>${y.year}</td><td class="tp-num">${y.growth}%</td><td class="tp-num">${escapeHtml(money(y.flow))}</td><td class="tp-num">${y.factor.toFixed(6)}</td><td class="tp-num">${escapeHtml(money(y.pv))}</td></tr>`).join('');
  return `<div class="tp-dcf-col" data-dcf-result="${kind}"><h4>${escapeHtml(title)}</h4>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.perShare'))}</span><strong class="tp-big" data-dcf-value="${kind}">$${cents(r.perShare).toFixed(2)}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.mos', { price: price === null ? DASH : `$${price.toFixed(2)}` }))}</span><strong class="${mos !== null && mos >= 0 ? 'tp-good' : 'tp-bad'}">${mos === null ? DASH : `${cents(mos).toFixed(2)}%`}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.sumPv'))}</span><strong>${escapeHtml(money(r.sumPv))}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.pvTerminal'))}</span><strong>${escapeHtml(money(r.pvTerminal))}</strong></div>
    ${kind === 'fcf' ? `<div class="tp-kv"><span>${escapeHtml(t('dcf.value'))}</span><strong>${escapeHtml(money(r.value))}</strong></div><div class="tp-kv"><span>${escapeHtml(t('dcf.equity'))}</span><strong>${escapeHtml(money(r.equity))}</strong></div>` : ''}
    <details><summary>${escapeHtml(t('dcf.years'))}</summary><table class="scr-conds tp-table"><thead><tr><th>${escapeHtml(t('dcf.year'))}</th><th class="tp-num">${escapeHtml(t('dcf.growth'))}</th><th class="tp-num">${escapeHtml(t('dcf.flow'))}</th><th class="tp-num">${escapeHtml(t('dcf.factor'))}</th><th class="tp-num">${escapeHtml(t('dcf.pv'))}</th></tr></thead><tbody>${years}</tbody></table></details>
  </div>`;
}

const DCF_LABELS: Record<DcfNumberField, string> = { g1: 'dcf.g1', g2: 'dcf.g2', wacc: 'dcf.wacc', terminalGrowth: 'dcf.tg', fcf: 'dcf.fcfBase', eps: 'dcf.epsBase', epsOperating: 'dcf.epsOperatingBase', netDebt: 'dcf.netDebt', claims: 'dcf.claims', shares: 'dcf.shares' };

function dcfTabHtml(ticker: string, id: number, meta: any): string {
  const { fields, feed, own } = dcfFields(ticker, id, meta);
  const view = dcfView(ticker);
  if (!view) return '';
  const price = view.price;
  const pct = (v: number | null) => (v === null ? DASH : `${v.toFixed(1)}%`);
  const scenarioRows = SCENARIO_NAMES.map(name => {
    const sc = view.scenarios[name];
    const cell = (v: number | null) => (v === null ? DASH : `$${cents(v).toFixed(2)}`);
    const mos = (v: number | null) => { const m = marginOfSafety(v, price); return m === null ? DASH : `${cents(m).toFixed(1)}%`; };
    return `<tr data-scenario="${name}"><td>${escapeHtml(t(`dcf.scenario.${name}`))}</td><td class="tp-num">${cell(sc.fcf)}</td><td class="tp-num">${mos(sc.fcf)}</td><td class="tp-num">${cell(sc.eps)}</td><td class="tp-num">${mos(sc.eps)}</td></tr>`;
  }).join('');
  // the reverse DCF: what growth the market cap asks for, FCF after SBC, with the WACC and terminal growth of this tab (read only)
  const implied = impliedGrowthOfFeed(feed, numberOrNull(store ? store.raw[id].metrics.marketCap : null), fields.wacc, fields.terminalGrowth);
  const impliedParams = { wacc: String(fields.wacc), tg: String(fields.terminalGrowth), min: String(REVERSE_DCF_MIN), max: String(REVERSE_DCF_MAX) };
  const impliedLine = implied.g1 !== null ? t('dcf.implied', { ...impliedParams, g1: String(implied.g1) }) : implied.bound === 'above' ? t('dcf.implied.above', impliedParams) : implied.bound === 'below' ? t('dcf.implied.below', impliedParams) : t('dcf.implied.none');
  const sbcShare = feed.sbc !== null && feed.fcf !== null && feed.fcf > 0 ? (feed.sbc / feed.fcf) * 100 : null;
  const sbcChip = sbcShare !== null && sbcShare > DCF_SBC_WARN_PCT ? `<p class="scr-flag" id="tp-dcf-sbc">${escapeHtml(t('dcf.sbcChip', { share: sbcShare.toFixed(1), threshold: DCF_SBC_WARN_PCT }))}</p>` : '';
  const epsFlowTitle = fields.epsSource === 'operating' ? t('dcf.flow.epsOperating') : t('dcf.flow.eps');
  const gap = view.gap.gap === null ? '' : view.gap.flagged
    ? `<p class="scr-flag tp-gap" id="tp-dcf-gap">${escapeHtml(t('dcf.gap', { gap: view.gap.gap.toFixed(1) }))}</p>`
    : `<p class="scr-muted" id="tp-dcf-gap">${escapeHtml(t('dcf.noGap', { threshold: DCF_GAP_PCT }))}</p>`;
  return `<section class="tp-section" data-tp-section="dcf">
    <div class="tp-row"><button type="button" class="dd-act" data-tp-act="dcf-reset">${escapeHtml(t('dcf.reset'))}</button>${researchToolsHtml('dcf', ticker)}</div>
    <p class="scr-muted">${escapeHtml(t('dcf.basis', { basis: feed.basis }))}${feed.foreign ? ` · ${escapeHtml(t('dcf.foreign'))}` : ''}</p>
    ${own.length ? `<p class="scr-muted" id="tp-dcf-own">${escapeHtml(t('dcf.own', { fields: own.map(field => splitUnit(t(DCF_LABELS[field])).name).join('; ') }))}</p>` : ''}
    <p class="scr-muted" id="tp-eps-operating">${escapeHtml(feed.epsOperating === null ? t('dcf.epsOperating.none') : t('dcf.epsOperating.info', { value: `$${cents(feed.epsOperating).toFixed(2)}`, tax: pct(feed.taxRate), reported: feed.eps === null ? DASH : `$${cents(feed.eps).toFixed(2)}` }))}</p>
    <div class="tp-form" data-tp-form="dcf">
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-growth" data-tp-group="growth"><div class="tp-group-title" id="tp-g-dcf-growth">${escapeHtml(t('dcf.group.growth'))}</div><div class="tp-fields">
        ${dcfNumberInput('g1', fields.g1, t('dcf.g1'), 1, 'any')}${dcfNumberInput('g2', fields.g2, t('dcf.g2'), 1, 'any')}${dcfNumberInput('wacc', fields.wacc, t('dcf.wacc'), 1, 'any')}${dcfNumberInput('terminalGrowth', fields.terminalGrowth, t('dcf.tg'), 1, 'any')}
      </div></div>
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-fcf" data-tp-group="fcf"><div class="tp-group-title" id="tp-g-dcf-fcf">${escapeHtml(t('dcf.group.fcf'))}</div><div class="tp-fields">
        ${fieldHtml({ label: t('dcf.fcfSource'), control: `<select class="ui-input" data-dcf="fcfSource" title="${escapeHtml(t('dcf.fcfSource.tip'))}">${FCF_SOURCES.map(src => optionHtml(src, t(`dcf.fcfSource.${src}`), fields.fcfSource === src)).join('')}</select>` })}
        ${dcfNumberInput('fcf', fields.fcf, t('dcf.fcfBase'), 1e9, 'any')}${dcfNumberInput('netDebt', fields.netDebt, t('dcf.netDebt'), 1e9, 'any')}${dcfNumberInput('claims', fields.claims, t('dcf.claims'), 1e9, 'any')}${dcfNumberInput('shares', fields.shares, t('dcf.shares'), 1e6, 'any')}
      </div></div>
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-eps" data-tp-group="eps"><div class="tp-group-title" id="tp-g-dcf-eps">${escapeHtml(t('dcf.group.eps'))}</div><div class="tp-fields">
        ${fieldHtml({ label: t('dcf.epsSource'), control: `<select class="ui-input" data-dcf="epsSource" title="${escapeHtml(t('dcf.epsSource.tip'))}">${EPS_SOURCES.map(src => optionHtml(src, t(`dcf.epsSource.${src}`), fields.epsSource === src)).join('')}</select>` })}
        ${fields.epsSource === 'operating' ? dcfNumberInput('epsOperating', fields.epsOperating, t('dcf.epsOperatingBase'), 1, 'any') : dcfNumberInput('eps', fields.eps, t('dcf.epsBase'), 1, 'any')}
      </div></div>
    </div>
    ${sbcChip}
    <p class="scr-muted" id="tp-capex">${escapeHtml(t('dcf.capex', { revenue: pct(feed.capexToRevenue), cfo: pct(feed.capexToCfo) }))}</p>
    <div class="tp-group-title">${escapeHtml(t('dcf.group.results'))}</div>
    <div class="tp-dcf">${dcfResultHtml(view.fcf, price, 'fcf', t('dcf.flow.fcf'))}${dcfResultHtml(view.eps, price, 'eps', epsFlowTitle)}</div>
    ${gap}
    <h4 title="${escapeHtml(t('dcf.scenario.tip'))}">${escapeHtml(t('dcf.scenarios'))}</h4>
    <table class="scr-conds tp-table" id="tp-scenarios"><thead><tr><th></th><th class="tp-num">${escapeHtml(t('dcf.flow.fcf'))}</th><th class="tp-num">MoS</th><th class="tp-num">${escapeHtml(epsFlowTitle)}</th><th class="tp-num">MoS</th></tr></thead><tbody>${scenarioRows}</tbody></table>
    <p class="scr-muted" id="tp-dcf-implied" data-implied="${implied.g1 === null ? '' : implied.g1}">${escapeHtml(impliedLine)}</p>
  </section>`;
}

function onDcfInput(target: any): void {
  const ticker = tickerPage.ticker;
  const s = store;
  const id = ticker && s ? s.keyIndex.get(ticker) : undefined;
  if (!ticker || id === undefined) return;
  const meta = metaCache.get(ticker);
  const field = String(target.dataset.dcf);
  const n = numberInput(String(target.value || ''));
  const scaled = n === null ? null : n * Number(target.dataset.scale || 1);
  let edit: DcfEdit | null = null;
  if (field === 'epsSource') { const src = EPS_SOURCES.filter(x => x === target.value)[0]; if (src) edit = { field, value: src }; }
  else if (field === 'fcfSource') { const src = FCF_SOURCES.filter(x => x === target.value)[0]; if (src) edit = { field, value: src }; }
  else if (field === 'g1' || field === 'g2' || field === 'wacc' || field === 'terminalGrowth') { if (scaled !== null) edit = { field, value: scaled }; }
  else if (field === 'fcf' || field === 'eps' || field === 'epsOperating' || field === 'netDebt' || field === 'claims' || field === 'shares') edit = { field, value: scaled };
  if (edit) {
    const { feed, metrics } = dcfFeedOf(id, meta === undefined ? null : meta);
    saveResearch('dcf', ticker, dcfDocText(editDcfDoc(savedDcfDoc(ticker), ticker, edit, feed, metrics)));
  }
  renderTickerPage();
}

/** Loads what the panes need (meta.json, the committed research files) at once; the page draws again when they are in */
function ensureTickerPageData(ticker: string): void {
  const waits: Array<Promise<unknown>> = [];
  RESEARCH_KINDS.forEach(kind => {
    const key = `${ticker} ${kind}`;
    if (Object.prototype.hasOwnProperty.call(research.repo[kind], ticker) || tickerLoads.has(key)) return;
    tickerLoads.add(key);
    waits.push(loadRepoResearch(kind, ticker).catch(() => undefined).then(() => { tickerLoads.delete(key); }));
  });
  if (!metaCache.has(ticker) && !metaTried.has(ticker)) { metaTried.add(ticker); waits.push(loadMeta(ticker).catch(() => undefined)); }
  if (waits.length) void Promise.all(waits).then(() => { if (tickerPage.ticker === ticker) renderTickerPage(); });
}

/** A pane draws once what it needs is in (a meta.json that failed counts as in: the pane says so) */
function paneReady(ticker: string, pane: string): boolean {
  return (PANE_NEEDS[pane] || []).every(part => (part === 'meta'
    ? metaCache.has(ticker) || (metaTried.has(ticker) && !metaInFlight.has(ticker))
    : Object.prototype.hasOwnProperty.call(research.repo[part], ticker)));
}

// ---- signals (plan stage 8): api/stocks/signals.json written by the updater, filtered by date and type, tickers open their page ----

type SignalsView = { open: boolean; status: 'idle' | 'loading' | 'ready' | 'missing' | 'failed'; doc: SignalsDoc | null; error: string; date: string; type: string };
const signalsView: SignalsView = { open: false, status: 'idle', doc: null, error: '', date: '', type: '' };

async function loadSignals(): Promise<void> {
  if (signalsView.status === 'loading' || signalsView.status === 'ready') return;
  signalsView.status = 'loading';
  renderSignals();
  try {
    const doc = parseSignals(await fetchJson(`${feedBase()}${SIGNALS_FILE}`, INDEX_TIMEOUT_MS));
    signalsView.doc = doc;
    signalsView.status = doc ? 'ready' : 'missing';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    signalsView.status = /^404\b/.test(message) ? 'missing' : 'failed'; // no file yet: the first run with signals has not happened
    signalsView.error = message;
  }
  renderSignals();
}

function signalsSelect(id: string, value: string, all: string, options: Array<{ value: string; label: string }>): string {
  return `<select id="${id}" class="ui-input ui-sm">${[{ value: '', label: all }].concat(options).map(o => `<option value="${escapeHtml(o.value)}"${o.value === value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`;
}

function renderSignals(): void {
  el.signalsPage.hidden = !signalsView.open;
  if (!signalsView.open) return;
  const locale = getLocale();
  const doc = signalsView.doc;
  if (signalsView.status !== 'ready' || !doc) {
    const text = signalsView.status === 'failed' ? t('signals.failed', { error: signalsView.error }) : signalsView.status === 'missing' ? t('signals.none') : t('signals.loading');
    el.signalsBody.innerHTML = `<p class="scr-muted" id="signals-message">${escapeHtml(text)}</p>`;
    return;
  }
  const dates = signalDates(doc);
  if (signalsView.date && dates.indexOf(signalsView.date) < 0) signalsView.date = '';
  const names = signalNames(scr.base.concat(scr.repoOwn), scoringConfig);
  const shown = filterSignals(doc.signals, { date: signalsView.date, type: signalsView.type });
  const filters = `<div class="sig-filters">
    <label class="scr-label">${escapeHtml(t('signals.date'))} ${signalsSelect('signals-date', signalsView.date, t('signals.allDates'), dates.map(d => ({ value: d, label: d })))}</label>
    <label class="scr-label">${escapeHtml(t('signals.type'))} ${signalsSelect('signals-type', signalsView.type, t('signals.allTypes'), SIGNAL_TYPES.map(type => ({ value: type, label: signalTypeName(type, locale) })))}</label>
    <span class="scr-muted" id="signals-count">${escapeHtml(t('signals.count', { count: shown.length, total: doc.signals.length, days: doc.retentionDays }))}${doc.pendingExits.length ? ` · ${escapeHtml(t('signals.pending', { count: doc.pendingExits.length }))}` : ''}</span>
  </div>`;
  const rows = shown.map(sig => `<tr data-signal-type="${sig.type}"><td>${escapeHtml(sig.date)}</td><td><button type="button" class="tp-open" data-sig-ticker="${escapeHtml(sig.ticker)}">${escapeHtml(sig.ticker)}</button></td><td>${escapeHtml(signalTypeName(sig.type, locale))}</td><td>${escapeHtml(signalText(sig, names, locale))}</td></tr>`).join('');
  el.signalsBody.innerHTML = `${filters}${shown.length
    ? `<div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="signals-table"><thead><tr><th>${escapeHtml(t('signals.date'))}</th><th>${escapeHtml(t('signals.ticker'))}</th><th>${escapeHtml(t('signals.type'))}</th><th>${escapeHtml(t('signals.signal'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<p class="scr-muted" id="signals-message">${escapeHtml(doc.signals.length ? t('signals.empty') : t('signals.none'))}</p>`}`;
}

function setSignalsOpen(open: boolean): void {
  if (open && sectorsView.open) setSectorsOpen(false);
  signalsView.open = open;
  el.signalsBtn.setAttribute('aria-expanded', String(open));
  renderSignals();
  if (open) { void loadSignals(); el.signalsClose.focus(); } else focusOpener(el.signalsBtn);
}

/** #signals opens the Signals view, #sectors the Sectors page, #ticker=AAPL the ticker page, #ticker=AAPL&tab=dividends at a section; true when the hash was one of them */
function applyHashView(): boolean {
  const hash = String(location.hash || '').replace(/^#/, '');
  const link = tickerLink(hash);
  if (hash !== 'signals' && hash !== 'sectors' && !link) return false;
  if (link) openTickerPage(link.ticker, link.tab);
  else if (hash === 'sectors') setSectorsOpen(true);
  else setSignalsOpen(true);
  return true;
}

function bindSignalsEvents(): void {
  el.signalsBtn.addEventListener('click', () => setSignalsOpen(!signalsView.open));
  el.signalsClose.addEventListener('click', () => setSignalsOpen(false));
  el.signalsPage.addEventListener('click', (event: any) => {
    if (event.target === el.signalsPage) { setSignalsOpen(false); return; }
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-sig-ticker]') : null;
    if (button) openTickerPage(button.dataset.sigTicker);
  });
  el.signalsPage.addEventListener('change', (event: any) => {
    const target = event.target;
    if (!target) return;
    if (target.id === 'signals-date') signalsView.date = target.value;
    else if (target.id === 'signals-type') signalsView.type = target.value;
    else return;
    renderSignals();
  });
  // registered before the ticker page's handler: Esc closes the ticker page first, then the Signals view
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && signalsView.open && !tickerPage.ticker && !guideOpen) setSignalsOpen(false); });
}

// ---- sectors page (sector P/E plan step 4): api/stocks/sectors.json, drawn from src/core/sectors/view.ts ----

type SectorsViewState = {
  open: boolean;
  status: 'idle' | 'loading' | 'ready' | 'missing' | 'failed' | 'unknown';
  doc: SectorsDoc | null;
  error: string;            // message of a failed load
  reason: string;           // 'shape' | 'schema' | 'method' of an unknown document
  value: string;            // the schema or method value that was not understood
  choices: Choices;         // as stored; the page draws effectiveChoices(choices, doc)
  colors: Record<string, string>;    // period -> #rrggbb picked by the owner (stored apart, SECTORS_COLORS_KEY)
  colorPop: string | null;  // period whose color popover is open (not stored)
  expanded: Record<string, boolean>; // group id -> the top members are shown (not stored)
  zoom: string | null;      // group id of the open history chart
};
const sectorsView: SectorsViewState = { open: false, status: 'idle', doc: null, error: '', reason: '', value: '', choices: parseChoices(null), colors: {}, colorPop: null, expanded: {}, zoom: null };
const SECTORS_LOOKBACKS_PLACEHOLDER = ['1Q', '1Y', '2Y', '3Y', '5Y', '10Y']; // chips shown before the document is loaded; afterwards doc.config.lookbacks
let membersFilter: MembersFilter | null = null; // { group, colsBefore }: the group the table is narrowed to and the hidden columns from before it
let membersSet: Set<string> | null = null;      // tickers of that group once sectors.json is loaded; null = the filter does not narrow anything

// number formats of the page
function secPe(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(1); }
function secRatio(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(2); }
function secPct(v: number | null | undefined): string { return v == null ? DASH : Math.round(v) + '%'; }
function secSigned(v: number | null | undefined): string { return v == null ? DASH : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
function secCoverage(v: number): string { return String(Math.floor(v * 1000 + 1e-6) / 10); }
function secGain(v: number | null | undefined): string { return v == null || v === 0 ? '' : v > 0 ? 'tp-good' : 'tp-bad'; }
function secName(doc: SectorsDoc, id: string): string {
  const group = doc.sectors[id] ?? doc.indexes[id];
  return group ? pick(group.name) : id;
}
/** The color of a lookback bar and swatch: the picked one, else its default; the other date of the two dates mode has its own */
function secColor(periods: string[], key: string): string {
  return key === 'compare' ? COMPARE_COLOR : colorOf(sectorsView.colors, key, Math.max(periods.indexOf(key), 0));
}

function restoreSectors(): void {
  sectorsView.choices = parseChoices(lsGetJson(SECTORS_VIEW_KEY, null));
  sectorsView.colors = parseColors(lsGetJson(SECTORS_COLORS_KEY, null));
}

function persistSectors(): void {
  lsSet(SECTORS_VIEW_KEY, JSON.stringify(sectorsView.choices));
}

/** Opens the color popover of a period (null or the open one = closes it) */
function setSectorsColorPop(period: string | null): void {
  sectorsView.colorPop = period && sectorsView.colorPop !== period ? period : null;
  renderSectors();
  if (period) { const node: any = document.querySelector(`[data-sec-color="${period}"]`); if (node) node.focus(); }
}

/** Stores the picked color of a period; '' = back to the default */
function pickSectorsColor(period: string, hex: string): void {
  const next = { ...sectorsView.colors };
  if (hex) next[period] = hex; else delete next[period];
  sectorsView.colors = next;
  lsSet(SECTORS_COLORS_KEY, JSON.stringify(next));
  sectorsView.colorPop = null;
  renderSectors();
  renderSectorsZoom();
  const node: any = document.querySelector(`[data-sec-color="${period}"]`);
  if (node) node.focus();
}

function sectorsChoices(): Choices {
  return sectorsView.doc ? effectiveChoices(sectorsView.choices, sectorsView.doc) : sectorsView.choices;
}

function setSectorsChoices(patch: Partial<Choices>, focus = ''): void {
  sectorsView.choices = { ...sectorsChoices(), ...patch };
  persistSectors();
  renderSectors();
  renderSectorsZoom();
  if (focus) {
    const node: any = document.querySelector(focus);
    if (node) node.focus();
  }
}

async function loadSectors(): Promise<void> {
  if (sectorsView.status === 'loading' || sectorsView.status === 'ready') return;
  sectorsView.status = 'loading';
  renderSectors();
  try {
    const check = checkDoc(await fetchJson(`${feedBase()}${SECTORS_FILE}`, INDEX_TIMEOUT_MS));
    if (check.ok) { sectorsView.doc = check.doc; sectorsView.status = 'ready'; }
    else { sectorsView.status = 'unknown'; sectorsView.reason = check.reason; sectorsView.value = check.value; }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sectorsView.status = /^404\b/.test(message) ? 'missing' : 'failed'; // no file yet: the first data run with sectors has not happened
    sectorsView.error = message;
  }
  renderSectors();
  renderSectorsZoom();
  syncMembersFilter();
}

/** <option> list of the date pickers: Today, then one <optgroup> per year (newest first) with its stored months */
function sectorsMonthOptions(doc: SectorsDoc | null, selected: string): string {
  const today = doc ? t('sectors.anchor.today', { date: doc.asOf }) : t('sectors.today');
  const head = `<option value=""${selected === '' ? ' selected' : ''}>${escapeHtml(today)}</option>`;
  if (!doc) return head;
  const years: Array<{ year: string; months: string[] }> = [];
  anchorMonths(doc).forEach(month => {
    const year = month.slice(0, 4);
    if (!years.length || years[years.length - 1].year !== year) years.push({ year, months: [] });
    years[years.length - 1].months.push(month);
  });
  return head + years.map(group => `<optgroup label="${group.year}">${group.months.map(month => `<option value="${month}"${month === selected ? ' selected' : ''}>${month}</option>`).join('')}</optgroup>`).join('');
}

function sectorsControlsHtml(model: PageModel | null): string {
  const doc = sectorsView.status === 'ready' ? sectorsView.doc : null;
  const ready = !!doc && !!model;
  const c = model ? model.choices : sectorsView.choices;
  const off = ready ? '' : ' disabled';
  const periods = doc ? doc.config.lookbacks : SECTORS_LOOKBACKS_PLACEHOLDER;
  const lookbacks = periods.map(period => {
    const label = `-${period}`;
    const lock = ready && !c.compare ? '' : ' disabled';
    const on = c.lookbacks.indexOf(period) >= 0;
    const colorTip = escapeHtml(t('sectors.color.tip', { label }));
    const pop = sectorsView.colorPop === period ? sectorsColorPopHtml(period) : '';
    return `<span class="sec-lb-chip ui-chip${on ? ' is-on' : ''}" data-on="${on}"><button type="button" class="sec-swatch-btn" data-sec-color="${escapeHtml(period)}" style="background:${secColor(periods, period)}" title="${colorTip}" aria-label="${colorTip}"${off}></button><button type="button" data-sec-lb="${escapeHtml(period)}" aria-pressed="${on}" title="${escapeHtml(t('sectors.lookback.tip', { label }))}"${lock}>${escapeHtml(label)}</button>${pop}</span>`;
  }).join('');
  const bases = doc ? doc.config.indexes.map(ix => ({ id: ix.id, name: pick(ix.name) })) : [{ id: 'sp500', name: 'S&P 500' }, { id: 'nasdaq100', name: 'Nasdaq-100' }];
  const index = (bases.filter(b => b.id === c.base)[0] ?? bases[0]).name;
  const period = doc ? doc.config.changePeriods[0] : '1M';
  const seg = (attr: string, value: string, pressed: boolean, label: string, title: string): string =>
    `<button type="button" data-sec-${attr}="${value}" aria-pressed="${pressed}" title="${escapeHtml(title)}"${off}>${escapeHtml(label)}</button>`;
  return `<div id="sec-controls" class="sec-controls">
  <span class="sec-group"><span id="sec-lookbacks-label" class="scr-label">${escapeHtml(t('sectors.lookbacks'))}</span>
    <span id="sec-lookbacks" role="group" aria-label="${escapeHtml(t('sectors.lookbacks'))}">${lookbacks}</span></span>
  <span class="sec-group"><label id="sec-anchor-label" class="scr-label" for="sec-anchor">${escapeHtml(t('sectors.anchor'))}</label>
    <select id="sec-anchor" class="ui-input ui-sm sec-select"${off}>${sectorsMonthOptions(doc, c.anchor)}</select>
    <button type="button" id="sec-today" class="dd-act" title="${escapeHtml(t('sectors.today.tip'))}"${ready && c.anchor !== '' ? '' : ' disabled'}>${escapeHtml(t('sectors.today'))}</button></span>
  <span class="sec-group">
    <label id="sec-compare-label" class="sec-group" title="${escapeHtml(t('sectors.compare.tip'))}"><input type="checkbox" role="switch" id="sec-compare" class="ui-switch"${c.compare ? ' checked' : ''}${off} /><span>${escapeHtml(t('sectors.compare'))}</span></label>
    <span id="sec-compare-with" class="scr-muted">${escapeHtml(t('sectors.compare.with'))}</span>
    <select id="sec-compare-to" class="ui-input ui-sm sec-select"${ready && c.compare ? '' : ' disabled'}>${sectorsMonthOptions(doc, c.compareTo)}</select></span>
  <span id="sec-measure" class="ui-seg sec-seg" role="group">
    ${seg('measure', 'trailing', c.measure === 'trailing', t('sectors.measure.trailing'), t('sectors.measure.trailing.tip'))}
    ${seg('measure', 'forward', c.measure === 'forward', t('sectors.measure.forward'), t('sectors.measure.forward.tip'))}</span>
  <span class="sec-group"><span id="sec-base-label" class="scr-label">${escapeHtml(t('sectors.base'))}</span>
    <span id="sec-base" class="ui-seg sec-seg" role="group" aria-labelledby="sec-base-label">
      ${bases.map(b => seg('base', escapeHtml(b.id), b.id === c.base, b.name, b.name)).join('')}</span></span>
  <span class="sec-group"><span id="sec-sort-label" class="scr-label">${escapeHtml(t('sectors.sort'))}</span>
    <span id="sec-sort" class="ui-seg sec-seg" role="group">
      ${seg('sort', 'relative', c.sort === 'relative', t('sectors.sort.relative', { index }), t('sectors.sort.relative.tip', { index }))}
      ${seg('sort', 'own', c.sort === 'own', t('sectors.sort.own'), t('sectors.sort.own.tip'))}
      ${seg('sort', 'change', c.sort === 'change', c.compare ? t('sectors.sort.change.compare') : t('sectors.sort.change', { period }), t('sectors.sort.change.tip'))}</span></span>
</div>`;
}

/** The palette of one period: the ten colors and Default */
function sectorsColorPopHtml(period: string): string {
  const now = (sectorsView.colors[period] ?? '').toLowerCase();
  const swatches = LOOKBACK_PALETTE.map(hex => `<button type="button" class="sec-pick${hex === now ? ' is-current' : ''}" data-sec-pick="${hex}" style="background:${hex}" title="${hex}" aria-label="${hex}"></button>`).join('');
  return `<span id="sec-color-pop" class="sec-color-pop ui-pop" role="group" data-period="${escapeHtml(period)}">${swatches}<button type="button" class="dd-act" data-sec-pick="">${escapeHtml(t('sectors.color.reset'))}</button></span>`;
}

function sectorsHelpHtml(c: Choices): string {
  const items = [1, 2, 3, 4, 5, 6, 7, 8].map(k => `<li>${escapeHtml(t('sectors.help.' + k))}</li>`).join('');
  return `<details id="sec-help" class="sec-help"${c.help ? ' open' : ''}><summary>${escapeHtml(t('sectors.help.title'))}</summary><ul>${items}</ul></details>`;
}

function sectorsMessage(): string {
  const status = sectorsView.status;
  if (status === 'missing') return t('sectors.none');
  if (status === 'failed') return t('sectors.failed', { error: sectorsView.error });
  if (status === 'unknown') {
    if (sectorsView.reason === 'schema') return t('sectors.unknown.schema', { value: sectorsView.value });
    if (sectorsView.reason === 'method') return t('sectors.unknown.method', { value: sectorsView.value });
    return t('sectors.unknown.shape');
  }
  return t('sectors.loading');
}

function sectorsStatusText(model: PageModel | null): string {
  if (!model) return '';
  const c = model.choices;
  if (c.compare) {
    const first = model.indexes.concat(model.sectors).filter(row => row.compare && row.compare.point)[0];
    const other = first && first.compare && first.compare.point ? first.compare.point.date : c.compareTo;
    return t('sectors.status.compare', { date: model.anchorDate, other });
  }
  return c.anchor === '' ? t('sectors.status.today', { date: model.anchorDate }) : t('sectors.status.past', { date: model.anchorDate });
}

// index strip
function sectorsIndexStripHtml(doc: SectorsDoc, model: PageModel): string {
  const cards = model.indexes.map(row => {
    const name = secName(doc, row.id);
    const a = row.anchor;
    const none = !a || !row.view;
    const cell = (kind: string, label: string, inner: string, title = ''): string =>
      `<div class="tp-kv" data-sec-kv="${kind}"${title ? ` title="${escapeHtml(title)}"` : ''}><span>${escapeHtml(label)}</span><strong>${inner}</strong></div>`;
    const pe = none ? DASH : a.pe == null ? escapeHtml(t('sectors.nm')) : secPe(a.pe);
    const forward = none ? DASH : secPe(a.forwardPe);
    let percentile = DASH;
    let percentileTitle = '';
    if (row.view) {
      const p = row.view.percentile;
      if (p.status === 'ok' && p.verdict && p.value != null) {
        const pct = Math.round(p.value);
        percentile = `<span class="ui-badge is-${p.verdict}" title="${escapeHtml(t('sectors.chip.own.tip', { pct, n: p.n, from: p.from ?? '' }))}">${escapeHtml(t('sectors.verdict.' + p.verdict) + ' ' + secPct(p.value))}</span>`;
      } else percentileTitle = t('sectors.chip.short.tip', { n: p.n, min: doc.config.minPointsForPercentile });
    }
    const past = model.choices.anchor !== '';
    const drawdown = drawdownAt(doc, row.id, model.choices.anchor);
    const fall = deepestFallAt(doc, row.id, model.choices.anchor);
    let drawdownCell: string;
    let ladder: string;
    if (drawdown && fall) {
      const fallPct = Math.abs(fall.pct).toFixed(1);
      drawdownCell = cell('drawdown', t('sectors.index.drawdown'), secSigned(drawdown.pct), t('sectors.index.drawdown.tip', { pct: Math.abs(drawdown.pct).toFixed(1), high: drawdown.high.toFixed(2), date: drawdown.highDate, last: drawdown.last.toFixed(2), lastDate: drawdown.lastDate }))
        + cell('deepest', t('sectors.index.deepest'), secSigned(fall.pct), t(fall.date === drawdown.lastDate ? 'sectors.index.deepest.tip.last' : 'sectors.index.deepest.tip', { pct: fallPct, date: fall.date, high: drawdown.highDate }));
      const next = nextRung(drawdown, doc.config.drawdownStepPct, drawdown.rungs.length);
      const noteArgs = { name, pct: Math.abs(drawdown.pct).toFixed(1), date: drawdown.highDate };
      const note = past ? t('sectors.ladder.note.past', { ...noteArgs, last: drawdown.lastDate }) : next ? t('sectors.ladder.note.next', { ...noteArgs, next: next.pct, price: next.price.toFixed(2) }) : t('sectors.ladder.note.all', noteArgs);
      ladder = ladderOf(drawdown, fall).map(rung => `<span class="sec-rung${rung.reached ? ' is-reached' : rung.passed ? ' is-passed' : ''}${rung.deepest ? ' is-deepest' : ''}" data-rung="${rung.pct}" title="${escapeHtml(rung.reached ? t('sectors.index.rung.reached', { pct: Math.abs(rung.pct) }) : rung.passed ? t('sectors.index.rung.passed', { pct: Math.abs(rung.pct), fall: fallPct, date: fall.date }) : t('sectors.index.rung.waiting'))}">${rung.reached ? '✓ ' : rung.passed ? '↩ ' : ''}${rung.pct}%</span>`).join('') + `<span class="sec-ladder-note scr-muted" data-sec-ladder-note>${escapeHtml(note)}</span>`;
    } else {
      const none = t('sectors.index.drawdown.past');
      drawdownCell = cell('drawdown', t('sectors.index.drawdown'), DASH, none) + cell('deepest', t('sectors.index.deepest'), DASH, none);
      ladder = [1, 2, 3].map(k => -k * doc.config.drawdownStepPct).map(pct => `<span class="sec-rung" data-rung="${pct}" title="${escapeHtml(none)}">${pct}%</span>`).join('') + `<span class="sec-ladder-note scr-muted" data-sec-ladder-note>${escapeHtml(none)}</span>`;
    }
    return `<article class="sec-index" data-sec-index="${escapeHtml(row.id)}">
    <header class="sec-index-head"><h3>${escapeHtml(name)}</h3><button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="zoom" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.zoom.open', { name }))}" aria-label="${escapeHtml(t('sectors.zoom.open', { name }))}">${uiIcon('expand', true)}</button></header>
    <div class="tp-grid">
      ${cell('pe', t('sectors.index.pe'), pe)}
      ${cell('forward', t('sectors.index.forward'), forward)}
      ${cell('percentile', t('sectors.index.percentile'), percentile, percentileTitle)}
      ${drawdownCell}
    </div>
    <div class="sec-ladder" data-sec-ladder="${escapeHtml(row.id)}"><span class="scr-muted" title="${escapeHtml(t('sectors.index.ladder.tip'))}">${escapeHtml(t('sectors.index.ladder'))}</span>${ladder}</div>
  </article>`;
  }).join('');
  return `<section id="sec-indexes" class="sec-indexes">${cards}</section>`;
}

// legend
function sectorsLegendHtml(doc: SectorsDoc, model: PageModel): string {
  const items = [`<span data-sec-legend="now"><i class="sec-swatch"></i>${escapeHtml(model.anchorDate)}</span>`];
  const first = model.indexes[0];
  if (first) first.marks.forEach(mark => items.push(`<span data-sec-legend="${escapeHtml(mark.key)}"><i class="sec-swatch" style="background:${secColor(doc.config.lookbacks, mark.key)}"></i>${escapeHtml(mark.label)}</span>`));
  model.refs.forEach((ref, k) => items.push(`<span data-sec-legend="${escapeHtml(ref.id)}"><i class="sec-ref-key${k > 0 ? ' sec-ref-2' : ''}"></i>${escapeHtml(secName(doc, ref.id) + ' ' + secPe(ref.value))}</span>`));
  return `<div id="sec-legend" class="sec-legend">${items.join('')}</div>`;
}

/** What the number of companies without four SEC quarters means, how they are counted, and how to read it */
function secGapTip(gap: QuarterGap): string {
  const parts = [t('sectors.gap.tip', { lacking: gap.lacking, members: gap.members }), t('sectors.gap.tip.annual', { annual: gap.annual, out: gap.leftOut })];
  if (gap.yahoo > 0) parts.push(t('sectors.gap.tip.yahoo', { yahoo: gap.yahoo }));
  parts.push(t('sectors.gap.tip.read'));
  return parts.join('\n');
}

// bars
function sectorChipsHtml(doc: SectorsDoc, model: PageModel, row: Row): string {
  const base = model.choices.base;
  if (row.state === 'no-point' || !row.view || !row.anchor) return '';
  const chips: string[] = [];
  const chip = (kind: string, cls: string, text: string, title: string): void => {
    chips.push(`<span class="ui-badge ${cls}" data-sec-chip="${kind}" title="${escapeHtml(title)}">${escapeHtml(text)}</span>`);
  };
  const min = doc.config.minPointsForPercentile;
  const ix = doc.config.indexes.filter(g => g.id === base)[0] ?? doc.config.indexes[0];
  const index = pick(ix.name);
  const rel = row.id === ix.id ? undefined : row.view.relative[ix.id];
  const relP = rel ? rel.percentile : null;
  if (rel && relP && relP.status === 'ok' && relP.verdict && relP.value != null) {
    const p = relP;
    const pct = Math.round(relP.value);
    chip('relative', 'is-' + p.verdict, t('sectors.chip.relative', { index, verdict: t('sectors.verdict.' + p.verdict), pct }), t('sectors.chip.relative.tip', { ratio: secRatio(rel.ratio), index, pct, n: p.n, from: p.from ?? '' }));
  } else if (rel && rel.percentile.status === 'short') {
    chip('relative', 'is-note', t('sectors.chip.relative.short', { index }), t('sectors.chip.short.tip', { n: rel.percentile.n, min }));
  }
  const own = row.view.percentile;
  if (own.status === 'ok' && own.verdict && own.value != null) {
    const pct = Math.round(own.value);
    chip('own', 'is-' + own.verdict, t('sectors.chip.own', { verdict: t('sectors.verdict.' + own.verdict), pct }), t('sectors.chip.own.tip', { pct, n: own.n, from: own.from ?? '' }));
  } else if (own.status === 'short') {
    chip('own', 'is-note', t('sectors.chip.own.short'), t('sectors.chip.short.tip', { n: own.n, min }));
  }
  const badge = row.view.earnings.badge;
  if (badge === 'peak' || badge === 'depressed') {
    const g = row.view.earnings.growth1y ?? 0;
    chip('earnings', 'is-note', t('sectors.chip.' + badge), t('sectors.chip.' + badge + '.tip', { growth: (g > 0 ? '+' : '') + g.toFixed(1) }));
  }
  if (row.state === 'low-coverage') {
    const pct = secCoverage(row.anchor.coverage);
    chip('coverage', 'is-note', t('sectors.chip.coverage', { pct, min: Math.round(doc.config.minCoverage * 100) }), t('sectors.chip.coverage.tip', { pct }));
  }
  if (row.anchor.basis === 'annual') chip('basis', 'is-note', t('sectors.chip.annual'), t('sectors.chip.annual.tip'));
  const gap = quarterGapOf(doc, row.id, model.choices.anchor);
  if (gap && gap.lacking > 0) chip('quarters', 'is-note', t(gap.leftOut > 0 ? 'sectors.chip.gap.out' : 'sectors.chip.gap', { lacking: gap.lacking, out: gap.leftOut }), secGapTip(gap));
  return chips.length ? `<div class="sec-chips">${chips.join('')}</div>` : '';
}

function sectorDetailHtml(doc: SectorsDoc, row: Row): string {
  const group = doc.sectors[row.id] ?? doc.indexes[row.id];
  const name = secName(doc, row.id);
  const open = !!sectorsView.expanded[row.id];
  const top = group ? group.now.top.slice(0, doc.config.topMembers) : [];
  const tickers = membersTickers(doc, row.id);
  const button = tickers
    ? `<button type="button" class="dd-act" data-sec-act="open-table" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.table.open.tip', { count: tickers.length, name }))}">${escapeHtml(t('sectors.table.open'))}</button>`
    : `<button type="button" class="dd-act" data-sec-act="open-table" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.table.open.none', { name }))}" disabled>${escapeHtml(t('sectors.table.open'))}</button>`;
  const head = `<div class="tp-row"><span class="scr-muted">${escapeHtml(t('sectors.top.title', { count: top.length, name, date: group ? group.now.date : '' }))}</span>${button}</div>`;
  const body = top.length
    ? `<table class="scr-conds tp-table sec-top"><thead><tr><th>${escapeHtml(t('sectors.top.ticker'))}</th><th class="tp-num">${escapeHtml(t('sectors.top.weight'))}</th><th class="tp-num">${escapeHtml(t('sectors.col.pe'))}</th><th class="tp-num">${escapeHtml(t('sectors.top.cap'))}</th></tr></thead><tbody>${top.map(m => `<tr><td><button type="button" class="tp-open tp-link" data-sec-ticker="${escapeHtml(m.ticker)}">${escapeHtml(m.ticker)}</button></td><td class="tp-num">${(m.weight * 100).toFixed(1)}%</td><td class="tp-num">${secPe(m.pe)}</td><td class="tp-num">${escapeHtml(formatMoney(m.cap))}</td></tr>`).join('')}</tbody></table>`
    : `<p class="scr-muted">${escapeHtml(t('sectors.top.none'))}</p>`;
  return `<div class="sec-detail" data-sec-detail="${escapeHtml(row.id)}"${open ? '' : ' hidden'}>${head}${body}</div>`;
}

function sectorRowHtml(doc: SectorsDoc, model: PageModel, row: Row): string {
  const name = secName(doc, row.id);
  const open = !!sectorsView.expanded[row.id];
  const refs = model.refs.map((ref, k) => {
    const p = barPct(ref.value, model.max);
    return p == null ? '' : `<i class="sec-ref${k > 0 ? ' sec-ref-2' : ''}" data-sec-ref="${escapeHtml(ref.id)}" data-pct="${p}" style="left:calc((100% - var(--sec-val-w)) * ${(p / 100).toFixed(4)})"></i>`;
  }).join('');
  const grid = axisTicks(model.max).map(v => `<i class="sec-grid" style="left:calc((100% - var(--sec-val-w)) * ${((barPct(v, model.max) ?? 0) / 100).toFixed(4)})"></i>`).join('');
  const lines: string[] = [];
  const p = barPct(row.value, model.max);
  if (row.value != null && p != null && row.anchor) {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now" data-pct="${p}" title="${escapeHtml(t('sectors.bar.now.tip', { value: secPe(row.value), date: row.anchor.date, coverage: secCoverage(row.anchor.coverage) }))}"><i class="sec-bar is-now" style="width:${p}%"></i><span class="sec-val">${secPe(row.value)}</span></div>`);
  } else if (row.state === 'no-point') {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now"><span class="sec-val">${escapeHtml(t('sectors.noPoint', { month: model.choices.anchor }))}</span></div>`);
  } else if (model.choices.measure === 'trailing' && row.anchor && row.anchor.pe == null) {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now" title="${escapeHtml(t('sectors.nm.tip'))}"><span class="sec-val">${escapeHtml(t('sectors.nm'))}</span></div>`);
  } else {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now"><span class="sec-val">${DASH}</span></div>`);
  }
  if (row.state !== 'no-point') {
    row.marks.forEach(mark => {
      const color = secColor(doc.config.lookbacks, mark.key);
      const mp = barPct(mark.value, model.max);
      if (mark.value != null && mp != null) {
        lines.push(`<div class="sec-bar-line" data-sec-bar="${escapeHtml(mark.key)}" data-pct="${mp}" title="${escapeHtml(t('sectors.bar.mark.tip', { label: mark.label, value: secPe(mark.value), date: mark.date ?? '' }))}"><i class="sec-bar" style="width:${mp}%;background:${color}"></i><span class="sec-val">${escapeHtml(mark.label + ' ' + secPe(mark.value) + (mark.exact ? '' : '~'))}</span></div>`);
      } else {
        const text = row.compare && row.compare.mixed ? t('sectors.bar.mark.mixed', { label: mark.label }) : t('sectors.bar.mark.none', { label: mark.label });
        lines.push(`<div class="sec-bar-line is-empty" data-sec-bar="${escapeHtml(mark.key)}"><span class="sec-val">${escapeHtml(text)}</span></div>`);
      }
    });
  }
  return `<div class="sec-row" data-sec-row="${escapeHtml(row.id)}" data-sec-kind="${row.kind}" data-sec-state="${row.state}">
    <div class="sec-name">
      <div class="sec-name-line">
        <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="expand" data-id="${escapeHtml(row.id)}" aria-expanded="${open}" title="${escapeHtml(t('sectors.expand', { name }))}" aria-label="${escapeHtml(t('sectors.expand', { name }))}">${uiIcon(open ? 'chevron-down' : 'chevron-right', true)}</button>
        <span class="sec-title" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="zoom" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.zoom.open', { name }))}" aria-label="${escapeHtml(t('sectors.zoom.open', { name }))}">${uiIcon('expand', true)}</button>
      </div>
      ${sectorChipsHtml(doc, model, row)}
    </div>
    <div class="sec-track">${grid}${refs}<div class="sec-plot">${lines.join('')}</div></div>
  </div>${sectorDetailHtml(doc, row)}`;
}

function sectorsChartHtml(doc: SectorsDoc, model: PageModel): string {
  const rows = model.indexes.concat(model.sectors).map(row => sectorRowHtml(doc, model, row)).join('');
  const refs = model.refs.map((ref, k) => {
    const p = barPct(ref.value, model.max);
    const name = secName(doc, ref.id);
    return p == null ? '' : `<span class="sec-ref-label" data-sec-ref-label="${escapeHtml(ref.id)}" data-pct="${p}" style="left:calc((100% - var(--sec-val-w)) * ${(p / 100).toFixed(4)})" title="${escapeHtml(t('sectors.ref.tip', { name }))}"><i class="sec-ref-key${k > 0 ? ' sec-ref-2' : ''}"></i>${escapeHtml(name + ' ' + secPe(ref.value))}</span>`;
  }).join('');
  const ticks = axisTicks(model.max).map((v, k) => `<span data-sec-tick="${v}" style="left:${barPct(v, model.max)}%;transform:translateX(${k === 0 ? 0 : -50}%)">${v}</span>`).join('');
  return `<div id="sec-chart" class="sec-chart"><div id="sec-refs-head" class="sec-refs-head"><div class="sec-refs-name"></div><div class="sec-refs-track">${refs}</div></div>${rows}</div><div class="sec-axis" id="sec-axis"><div class="sec-axis-name"></div><div class="sec-axis-track">${ticks}</div></div>`;
}

// table of numbers
type SecCell = { text: string; cls?: string; title?: string };
function sectorsTableHtml(doc: SectorsDoc, model: PageModel): string {
  const rows = model.indexes.concat(model.sectors);
  const cfg = doc.config;
  const fwdTip = (row: Row): string => row.view ? t('sectors.col.fwd.tip', { weeks: row.view.forward.weeks, change: cfg.forwardMinWeeksForChange, pct: cfg.forwardMinWeeksForPercentile }) : '';
  const splitCells = (key: string, headers: [string, string, string], pick3: (row: Row) => Split | null | undefined): Array<{ col: string; header: string; cell: (row: Row) => SecCell }> => {
    const parts: Array<['pe' | 'price' | 'earnings', 'peChangePct' | 'priceChangePct' | 'earningsChangePct']> = [['pe', 'peChangePct'], ['price', 'priceChangePct'], ['earnings', 'earningsChangePct']];
    return parts.map(([part, field], k) => ({
      col: `chg:${key}:${part}`,
      header: headers[k],
      cell: (row: Row): SecCell => {
        const s = pick3(row);
        return { text: secSigned(s ? s[field] : null), cls: part === 'pe' ? '' : secGain(s ? s[field] : null), title: s ? t('sectors.col.change.tip', { from: s.from, to: s.to }) : '' };
      },
    }));
  };
  const cols: Array<{ col: string; header: string; cell: (row: Row) => SecCell }> = [];
  cols.push({ col: 'sector', header: t('sectors.col.sector'), cell: row => ({ text: secName(doc, row.id) }) });
  cols.push({ col: 'pe', header: t('sectors.col.pe'), cell: row => ({ text: !row.anchor ? DASH : row.anchor.pe == null ? t('sectors.nm') : secPe(row.anchor.pe) }) });
  cols.push({ col: 'forward', header: t('sectors.col.forward'), cell: row => ({ text: secPe(row.anchor ? row.anchor.forwardPe : null) }) });
  cols.push({ col: 'ratio', header: t('sectors.col.ratio'), cell: row => ({ text: row.anchor && row.anchor.pe != null && row.anchor.pe > 0 && row.anchor.forwardPe != null && row.anchor.forwardPe > 0 ? secRatio(row.anchor.forwardPe / row.anchor.pe) : DASH }) });
  cfg.indexes.forEach(ix => {
    const index = pick(ix.name);
    cols.push({ col: `rel:${ix.id}`, header: t('sectors.col.rel', { index }), cell: row => ({ text: secRatio(row.view?.relative[ix.id]?.ratio) }) });
    cols.push({
      col: `relpct:${ix.id}`, header: t('sectors.col.relPct', { index }),
      cell: row => { const p = row.view?.relative[ix.id]?.percentile; return { text: p && p.status === 'ok' ? secPct(p.value) : DASH }; },
    });
  });
  cols.push({ col: 'own', header: t('sectors.col.own'), cell: row => ({ text: row.view && row.view.percentile.status === 'ok' ? secPct(row.view.percentile.value) : DASH }) });
  cols.push({ col: 'fwdChange', header: t('sectors.col.fwdChange'), cell: row => ({ text: secSigned(row.view?.forward.changePct), title: fwdTip(row) }) });
  cols.push({ col: 'fwdPct', header: t('sectors.col.fwdPct'), cell: row => ({ text: secPct(row.view?.forward.percentile), title: fwdTip(row) }) });
  if (model.choices.compare) {
    splitCells('compare', [t('sectors.col.compare.pe'), t('sectors.col.compare.price'), t('sectors.col.compare.earnings')], row => row.compare?.split).forEach(c => cols.push(c));
  } else {
    cfg.changePeriods.forEach(period => {
      splitCells(period, [t('sectors.col.change.pe', { period }), t('sectors.col.change.price', { period }), t('sectors.col.change.earnings', { period })], row => row.view?.changes[period]).forEach(c => cols.push(c));
    });
  }
  cols.push({ col: 'g1', header: t('sectors.col.growth1'), cell: row => ({ text: secSigned(row.view?.earnings.growth1y), cls: secGain(row.view?.earnings.growth1y) }) });
  cols.push({ col: 'g3', header: t('sectors.col.growth3'), cell: row => ({ text: secSigned(row.view?.earnings.growth3y), cls: secGain(row.view?.earnings.growth3y) }) });
  cols.push({ col: 'min', header: t('sectors.col.min'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.min) : DASH }) });
  cols.push({ col: 'median', header: t('sectors.col.median'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.median) : DASH }) });
  cols.push({ col: 'max', header: t('sectors.col.max'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.max) : DASH }) });
  cols.push({ col: 'coverage', header: t('sectors.col.coverage'), cell: row => ({ text: row.anchor ? secCoverage(row.anchor.coverage) + '%' : DASH }) });
  const gapCell = (row: Row, value: (gap: QuarterGap) => number): SecCell => {
    const gap = quarterGapOf(doc, row.id, model.choices.anchor);
    return gap ? { text: String(value(gap)), title: secGapTip(gap) } : { text: DASH, title: t('sectors.gap.past') };
  };
  cols.push({ col: 'noQuarters', header: t('sectors.col.noQuarters'), cell: row => gapCell(row, gap => gap.lacking) });
  cols.push({ col: 'leftOut', header: t('sectors.col.leftOut'), cell: row => gapCell(row, gap => gap.leftOut) });
  const firstMarks = model.indexes[0] ? model.indexes[0].marks : [];
  firstMarks.forEach((m0, k) => {
    cols.push({
      col: `mark:${m0.key}`, header: m0.label,
      cell: row => {
        const mark = row.marks[k];
        return mark && mark.value != null ? { text: secPe(mark.value) + (mark.exact ? '' : '~'), title: mark.date ?? '' } : { text: DASH };
      },
    });
  });
  const head = cols.map(c => `<th data-col="${escapeHtml(c.col)}"${c.col === 'sector' ? '' : ' class="tp-num"'}>${escapeHtml(c.header)}</th>`).join('');
  const body = rows.map(row => `<tr data-sec-row="${escapeHtml(row.id)}" data-sec-kind="${row.kind}">${cols.map(c => {
    const cell: SecCell = row.state === 'no-point' && c.col !== 'sector' ? { text: DASH } : c.cell(row);
    const cls = [c.col === 'sector' ? '' : 'tp-num', cell.cls ?? ''].filter(Boolean).join(' ');
    return `<td data-col="${escapeHtml(c.col)}"${cls ? ` class="${cls}"` : ''}${cell.title ? ` title="${escapeHtml(cell.title)}"` : ''}>${escapeHtml(cell.text)}</td>`;
  }).join('')}</tr>`).join('');
  return `<div class="scr-table-wrap themed-scroll tp-table-wrap sec-table-wrap"><table class="scr-conds tp-table sec-table" id="sec-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// notes
function sectorsNotesHtml(doc: SectorsDoc, model: PageModel): string {
  const cfg = doc.config;
  const rows = model.indexes.concat(model.sectors);
  const notes: Array<[string, string]> = [
    ['asof', t('sectors.note.asof', { date: doc.asOf, members: doc.membership.asOf ?? doc.asOf, method: model.methods.join(', ') })],
    ['percentile', t('sectors.note.percentile', { years: cfg.percentileWindowYears, cheap: cfg.cheapPct, expensive: cfg.expensivePct, min: cfg.minPointsForPercentile })],
    ['signals', t('sectors.note.signals')],
    ['forward', t('sectors.note.forward')],
  ];
  if (rows.some(row => row.marks.some(mark => mark.value != null && !mark.exact))) notes.push(['tilde', t('sectors.note.tilde')]);
  if (model.todayMembers > 0) notes.push(['members', t('sectors.note.members')]);
  if (doc.sectors['real-estate']) notes.push(['reit', t('sectors.note.reit')]);
  if (rows.some(row => row.otherMethods > 0)) notes.push(['methods', t('sectors.note.methods')]);
  return `<ul id="sec-notes" class="sec-notes scr-muted">${notes.map(([id, text]) => `<li data-sec-note="${id}">${escapeHtml(text)}</li>`).join('')}</ul>`;
}

function renderSectors(): void {
  el.sectorsPage.hidden = !sectorsView.open;
  if (!sectorsView.open) return;
  const scroll = el.sectorsBody.scrollTop;
  const doc = sectorsView.status === 'ready' ? sectorsView.doc : null;
  const model = doc ? pageModel(doc, sectorsView.choices) : null;
  const head = `${sectorsControlsHtml(model)}<p id="sec-status" class="scr-muted sec-status">${escapeHtml(sectorsStatusText(model))}</p>${model ? sectorsHelpHtml(model.choices) : ''}`;
  el.sectorsBody.innerHTML = doc && model
    ? head + sectorsIndexStripHtml(doc, model) + sectorsLegendHtml(doc, model) + sectorsChartHtml(doc, model) + sectorsTableHtml(doc, model) + sectorsNotesHtml(doc, model)
    : `${head}<p class="scr-muted" id="sec-message">${escapeHtml(sectorsMessage())}</p>`;
  el.sectorsBody.scrollTop = scroll;
  layoutSectorsRefLabels();
  placeSectorsColorPop();
}

/** Two line names closer than 7rem would overlap: the first one goes to the left of its line, the second stays on the right */
function layoutSectorsRefLabels(): void {
  const labels: any[] = Array.from(el.sectorsBody.querySelectorAll('.sec-ref-label'));
  labels.forEach(label => label.classList.remove('is-left'));
  if (labels.length < 2) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  if (labels[1].getBoundingClientRect().left - labels[0].getBoundingClientRect().left < 7 * rem) labels[0].classList.add('is-left');
}

/** Keeps the open palette inside the page: shifts it left when it would stick out on the right */
function placeSectorsColorPop(): void {
  const pop: any = el.sectorsBody.querySelector('#sec-color-pop');
  if (!pop) return;
  const room = document.documentElement.clientWidth - 8;
  const over = pop.getBoundingClientRect().right - room;
  if (over > 0) pop.style.left = `${-over}px`;
}

function setSectorsOpen(open: boolean): void {
  if (open && signalsView.open) setSignalsOpen(false);
  sectorsView.open = open;
  if (!open) { sectorsView.zoom = null; sectorsView.colorPop = null; renderSectorsZoom(); }
  el.sectorsBtn.setAttribute('aria-expanded', String(open));
  renderSectors();
  if (open) { void loadSectors(); el.sectorsClose.focus(); } else focusOpener(el.sectorsBtn);
}

// history chart (zoom)
function sectorHistorySvg(points: HistoryPoint[], opts: { series: string; digits: number; suffix: string; index: HistoryPoint[]; lines: Array<{ value: number; label: string }>; marks: Array<{ date: string; value: number; label: string }>; title: string }): string {
  if (points.length < 2) return `<p class="scr-muted" id="sec-zoom-message">${escapeHtml(t('sectors.zoom.none'))}</p>`;
  const W = 720, H = 280, L = 52, R = 64, T = 14, B = 26;
  const t0 = Date.parse(points[0].date);
  const t1 = Date.parse(points[points.length - 1].date);
  const x = (date: string): number => L + (Date.parse(date) - t0) * (W - L - R) / (t1 - t0);
  const first = points[0].date;
  const last = points[points.length - 1].date;
  const index = opts.index.filter(p => p.date >= first && p.date <= last);
  const values = points.map(p => p.value).concat(index.map(p => p.value), opts.lines.map(l => l.value));
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.06;
  lo -= pad;
  hi += pad;
  const y = (v: number): number => T + (hi - v) * (H - T - B) / (hi - lo);
  const f = (v: number): string => v.toFixed(1);
  const out: string[] = [];
  [lo + pad, (lo + hi) / 2, hi - pad].forEach(v => {
    out.push(`<line class="tp-grid-line" x1="${f(L)}" x2="${f(W - R)}" y1="${f(y(v))}" y2="${f(y(v))}"></line>`);
    out.push(`<text class="tp-tick" x="${f(L - 6)}" y="${f(y(v) + 3)}" text-anchor="end">${escapeHtml(v.toFixed(opts.digits) + opts.suffix)}</text>`);
  });
  const dateLabels: Array<[HistoryPoint, string]> = [[points[0], 'start'], [points[Math.floor(points.length / 2)], 'middle'], [points[points.length - 1], 'end']];
  dateLabels.forEach(([p, anchor]) => {
    out.push(`<text class="tp-tick" x="${f(x(p.date))}" y="${f(H - 8)}" text-anchor="${anchor}">${p.date.slice(0, 7)}</text>`);
  });
  opts.lines.forEach(line => {
    out.push(`<line class="sec-range-line" x1="${f(L)}" x2="${f(W - R)}" y1="${f(y(line.value))}" y2="${f(y(line.value))}"></line>`);
    out.push(`<text class="tp-tick" x="${f(W - R + 4)}" y="${f(y(line.value) + 3)}">${escapeHtml(line.label)}</text>`);
  });
  if (index.length >= 2) out.push(`<polyline class="sec-line is-index" points="${index.map(p => `${f(x(p.date))},${f(y(p.value))}`).join(' ')}"></polyline>`);
  const runs: Array<{ basis: string; pts: HistoryPoint[] }> = [];
  let run: { basis: string; pts: HistoryPoint[] } = { basis: points[0].basis, pts: [points[0]] };
  for (let i = 1; i < points.length; i++) {
    if (points[i].basis === run.basis) run.pts.push(points[i]);
    else { runs.push(run); run = { basis: points[i].basis, pts: [points[i - 1], points[i]] }; }
  }
  runs.push(run);
  runs.forEach(r => {
    if (r.pts.length >= 2) out.push(`<polyline class="sec-line${r.basis === 'annual' ? ' is-annual' : ''}" points="${r.pts.map(p => `${f(x(p.date))},${f(y(p.value))}`).join(' ')}"></polyline>`);
  });
  opts.marks.filter(m => m.date >= first).forEach(m => {
    out.push(`<circle class="sec-dot is-mark" r="4" cx="${f(x(m.date))}" cy="${f(y(m.value))}"></circle>`);
    out.push(`<text class="tp-tick" text-anchor="middle" x="${f(x(m.date))}" y="${f(y(m.value) - 8)}">${escapeHtml(m.label)}</text>`);
  });
  const end = points[points.length - 1];
  out.push(`<circle class="sec-dot" r="3.5" cx="${f(x(end.date))}" cy="${f(y(end.value))}"><title>${escapeHtml(end.date + ': ' + end.value.toFixed(opts.digits) + opts.suffix)}</title></circle>`);
  return `<svg class="sec-zoom-svg" viewBox="0 0 720 280" role="img" aria-label="${escapeHtml(opts.title)}" data-points="${points.length}" data-series="${escapeHtml(opts.series)}">${out.join('')}</svg>`;
}

function setSectorsZoom(id: string | null): void {
  const was = sectorsView.zoom;
  sectorsView.zoom = id;
  renderSectorsZoom();
  if (id) el.sectorsZoomClose.focus();
  else if (was) {
    const node: any = document.querySelector(`[data-sec-act="zoom"][data-id="${was}"]`);
    if (node) node.focus();
  }
}

function renderSectorsZoom(): void {
  const doc = sectorsView.doc;
  const id = sectorsView.zoom;
  el.sectorsZoom.hidden = !(id && sectorsView.status === 'ready' && doc);
  if (!id || sectorsView.status !== 'ready' || !doc) return;
  const c = sectorsChoices();
  const series = c.zoomSeries === 'rel:' + id ? 'pe' : c.zoomSeries;
  const name = secName(doc, id);
  el.sectorsZoomTitle.textContent = t('sectors.zoom.title', { name });
  const h = historySeries(doc, id, { ...c, zoomSeries: series });
  const row = pageModel(doc, sectorsView.choices).indexes.concat(pageModel(doc, sectorsView.choices).sectors).filter(r => r.id === id)[0];
  const firstIx = doc.config.indexes[0];
  const seg = (attr: string, value: string, pressed: boolean, label: string): string =>
    `<button type="button" data-sec-${attr}="${escapeHtml(value)}" aria-pressed="${pressed}" title="${escapeHtml(label)}">${escapeHtml(label)}</button>`;
  const seriesButtons = [
    seg('series', 'pe', series === 'pe', c.measure === 'forward' ? t('sectors.series.forward') : t('sectors.series.pe')),
    seg('series', 'yield', series === 'yield', t('sectors.series.yield')),
  ].concat(doc.config.indexes.filter(ix => ix.id !== id).map(ix => seg('series', 'rel:' + ix.id, series === 'rel:' + ix.id, t('sectors.series.rel', { index: pick(ix.name) })))).join('');
  const periodButtons = ['1Y', '5Y', '10Y', 'all'].map(p => seg('period', p, c.zoomPeriod === p, p === 'all' ? t('sectors.period.all') : p).replace(/ title="[^"]*"/, '')).join('');
  let digits = 1;
  let suffix = '';
  let index: HistoryPoint[] = [];
  let lines: Array<{ value: number; label: string }> = [];
  let marks: Array<{ date: string; value: number; label: string }> = [];
  let seriesLabel = c.measure === 'forward' ? t('sectors.series.forward') : t('sectors.series.pe');
  if (series === 'pe') {
    index = id === firstIx.id ? [] : historySeries(doc, firstIx.id, { ...c, zoomSeries: 'pe' }).points;
    if (c.measure === 'trailing' && row && row.view && row.view.range) {
      const r = row.view.range;
      lines = [
        { value: r.min, label: t('sectors.col.min') + ' ' + secPe(r.min) },
        { value: r.median, label: t('sectors.col.median') + ' ' + secPe(r.median) },
        { value: r.max, label: t('sectors.col.max') + ' ' + secPe(r.max) },
      ];
    }
    row?.marks.forEach(m => { if (m.value != null && m.date != null) marks.push({ date: m.date, value: m.value, label: m.label }); });
  } else if (series === 'yield') {
    suffix = '%';
    seriesLabel = t('sectors.series.yield');
  } else {
    digits = 2;
    const indexName = secName(doc, series.slice(4));
    lines = [{ value: 1, label: '1.00 = ' + indexName }];
    seriesLabel = t('sectors.series.rel', { index: indexName });
  }
  const legend = `${escapeHtml(seriesLabel)} <span class="tp-legend"><i style="background:var(--sec-now)"></i>${escapeHtml(name)}</span>${series === 'pe' && index.length ? ` <span class="tp-legend"><i style="background:var(--sec-lb-3)"></i>${escapeHtml(secName(doc, firstIx.id))}</span>` : ''}`;
  const svg = sectorHistorySvg(h.points, { series, digits, suffix, index, lines, marks, title: t('sectors.zoom.title', { name }) });
  const annual = h.points.some(p => p.basis === 'annual');
  el.sectorsZoomBody.innerHTML = `<div id="sec-zoom-controls" class="sec-controls">
  <span id="sec-zoom-series" class="ui-seg sec-seg" role="group">${seriesButtons}</span>
  <span id="sec-zoom-period" class="ui-seg sec-seg" role="group">${periodButtons}</span>
</div>
<figure class="tp-chart" id="sec-zoom-chart"><figcaption>${legend}</figcaption>${svg}</figure>
<p class="scr-muted" id="sec-zoom-caption">${h.points.length ? escapeHtml(t('sectors.zoom.caption', { count: h.points.length, from: h.from, to: h.to })) : ''}</p>
${h.hidden > 0 ? `<p class="scr-muted" id="sec-zoom-hidden">${escapeHtml(t('sectors.zoom.hidden', { count: h.hidden }))}</p>` : ''}
${annual ? `<p class="scr-muted" id="sec-zoom-annual">${escapeHtml(t('sectors.zoom.annual'))}</p>` : ''}`;
}

// members filter of the table
function membersSig(): string {
  return membersFilter && membersSet ? membersFilter.group + ':' + Array.from(membersSet).sort().join(',') : '';
}

function membersPreset(): string[] {
  return presetHidden(menuColumns().map(col => col.key), menuColumns().filter(col => col.locked).map(col => col.key));
}

function restoreMembersFilter(): void {
  membersFilter = parseMembersFilter(lsGetJson(MEMBERS_FILTER_KEY, null));
  if (membersFilter && (lsGetJson(VIEW_FILTERS_KEY, {}) || {}).allShown !== true) membersFilter = { ...membersFilter, colsBefore: withoutOldDefault(membersFilter.colsBefore) };
  renderMembersChip();
}

function renderMembersChip(): void {
  el.membersChip.hidden = !membersFilter;
  if (!membersFilter) return;
  const doc = sectorsView.doc;
  const name = doc && (doc.sectors[membersFilter.group] || doc.indexes[membersFilter.group]) ? secName(doc, membersFilter.group) : membersFilter.group;
  el.membersChipName.textContent = name;
  el.membersChip.classList.toggle('is-off', !membersSet && ['missing', 'failed', 'unknown', 'ready'].indexOf(sectorsView.status) >= 0);
  const tip = membersSet ? t('members.tip', { name, count: membersSet.size }) : t('members.off.tip');
  el.membersChip.title = tip;
  el.membersChip.setAttribute('aria-label', tip);
}

function syncMembersFilter(): void {
  const before = membersSig();
  const tickers = membersFilter ? membersTickers(sectorsView.doc, membersFilter.group) : null;
  membersSet = tickers ? new Set(tickers) : null;
  renderMembersChip();
  if (membersSig() !== before) renderBusy();
}

function openMembersInTable(id: string): void {
  const tickers = membersTickers(sectorsView.doc, id);
  if (!tickers) return;
  const before = membersFilter ? membersFilter.colsBefore : Array.from(state.hiddenCols);
  membersFilter = { group: id, colsBefore: before };
  lsSet(MEMBERS_FILTER_KEY, JSON.stringify(membersFilter));
  state.hiddenCols = new Set(membersPreset());
  persistViewFilters();
  if (state.activeTab !== 'All') { saveActiveTabQuery(); state.activeTab = 'All'; applySortForTab('All'); persistSiteState(); }
  if (sectorsView.zoom) setSectorsZoom(null);
  setSectorsOpen(false);
  syncMembersFilter();
  renderBusy(true, maybeLoadMoreRows);
}

function clearMembersFilter(): void {
  if (!membersFilter) return;
  dropMembersFilter();
  renderBusy();
}

/** Takes the Members filter out without a render */
function dropMembersFilter(): void {
  if (!membersFilter) return;
  const valid = new Set(menuColumns().filter(col => !col.locked).map(col => col.key));
  state.hiddenCols = new Set(columnsAfterClose(Array.from(state.hiddenCols), membersPreset(), membersFilter.colsBefore).filter(key => valid.has(key)));
  membersFilter = null;
  membersSet = null;
  lsRemove(MEMBERS_FILTER_KEY);
  persistViewFilters();
  renderMembersChip();
}

// events
function onSectorsClick(event: any): void {
  const target = event.target;
  if (target === el.sectorsPage) { setSectorsOpen(false); return; }
  if (target === el.sectorsZoom) { setSectorsZoom(null); return; }
  const hit = (selector: string): any => (target && typeof target.closest === 'function' ? target.closest(selector) : null);
  const doc = sectorsView.doc;
  let node: any;
  if (sectorsView.colorPop && !hit('#sec-color-pop') && !hit('[data-sec-color]')) { sectorsView.colorPop = null; renderSectors(); }
  if ((node = hit('[data-sec-pick]'))) { if (sectorsView.colorPop) pickSectorsColor(sectorsView.colorPop, node.dataset.secPick); }
  else if ((node = hit('[data-sec-color]'))) setSectorsColorPop(node.dataset.secColor);
  else if ((node = hit('[data-sec-base]'))) setSectorsChoices({ base: node.dataset.secBase }, `[data-sec-base="${node.dataset.secBase}"]`);
  else if ((node = hit('[data-sec-lb]'))) {
    if (!doc) return;
    const period = node.dataset.secLb;
    setSectorsChoices({ lookbacks: toggleLookback(sectorsChoices().lookbacks, period, doc.config.lookbacks) }, `[data-sec-lb="${period}"]`);
  } else if (hit('#sec-today')) setSectorsChoices({ anchor: '' }, '#sec-anchor');
  else if ((node = hit('[data-sec-measure]'))) setSectorsChoices({ measure: node.dataset.secMeasure === 'forward' ? 'forward' : 'trailing' }, `[data-sec-measure="${node.dataset.secMeasure}"]`);
  else if ((node = hit('[data-sec-sort]'))) {
    const sort = node.dataset.secSort === 'own' || node.dataset.secSort === 'change' ? node.dataset.secSort : 'relative';
    setSectorsChoices({ sort }, `[data-sec-sort="${sort}"]`);
  } else if ((node = hit('[data-sec-series]'))) setSectorsChoices({ zoomSeries: node.dataset.secSeries }, `[data-sec-series="${node.dataset.secSeries}"]`);
  else if ((node = hit('[data-sec-period]'))) setSectorsChoices({ zoomPeriod: node.dataset.secPeriod }, `[data-sec-period="${node.dataset.secPeriod}"]`);
  else if ((node = hit('[data-sec-act="expand"]'))) {
    const id = node.dataset.id;
    sectorsView.expanded[id] = !sectorsView.expanded[id];
    renderSectors();
    const again: any = document.querySelector(`[data-sec-act="expand"][data-id="${id}"]`);
    if (again) again.focus();
  } else if ((node = hit('[data-sec-act="zoom"]'))) setSectorsZoom(node.dataset.id);
  else if ((node = hit('[data-sec-act="open-table"]'))) openMembersInTable(node.dataset.id);
  else if ((node = hit('[data-sec-ticker]'))) openTickerPage(node.dataset.secTicker);
}

function onSectorsChange(event: any): void {
  const target = event.target;
  if (!target) return;
  if (target.id === 'sec-anchor') setSectorsChoices({ anchor: target.value }, '#sec-anchor');
  else if (target.id === 'sec-compare') setSectorsChoices({ compare: target.checked }, '#sec-compare');
  else if (target.id === 'sec-compare-to') setSectorsChoices({ compareTo: target.value }, '#sec-compare-to');
}

/** The help <details>: the toggle event does not bubble, so it is caught on the way down; only the choice is stored, nothing is redrawn */
function onSectorsToggle(event: any): void {
  const target = event.target;
  if (!target || target.id !== 'sec-help' || sectorsView.choices.help === target.open) return;
  sectorsView.choices = { ...sectorsView.choices, help: target.open };
  persistSectors();
}

function bindSectorsEvents(): void {
  el.sectorsBtn.addEventListener('click', () => setSectorsOpen(!sectorsView.open));
  el.sectorsClose.addEventListener('click', () => setSectorsOpen(false));
  el.sectorsZoomClose.addEventListener('click', () => setSectorsZoom(null));
  el.sectorsPage.addEventListener('click', onSectorsClick);
  el.sectorsPage.addEventListener('change', onSectorsChange);
  el.sectorsPage.addEventListener('toggle', onSectorsToggle, true);
  window.addEventListener('resize', layoutSectorsRefLabels);
  el.sectorsZoom.addEventListener('click', onSectorsClick);
  // registered before the ticker page's handler: Esc closes the ticker page first, then the chart, then the page
  document.addEventListener('keydown', (event: any) => {
    if (event.key !== 'Escape' || guideOpen || tickerPage.ticker) return;
    if (sectorsView.colorPop) setSectorsColorPop(null);
    else if (sectorsView.zoom) setSectorsZoom(null);
    else if (sectorsView.open) setSectorsOpen(false);
  });
}

// ---- language switch and guide ----

function applyLanguage(): void {
  const locale = getLocale();
  document.documentElement.lang = locale;
  el.langSwitch.querySelectorAll('[data-lang]').forEach((button: any) => button.setAttribute('aria-pressed', String(button.dataset.lang === locale)));
  el.guideBtn.setAttribute('aria-label', t('guide.open.tip'));
  applyControlTips();
  el.guideTitle.textContent = t('guide.title');
  el.guideSearch.placeholder = t('guide.search');
  el.guideClose.title = t('guide.close');
  el.guideClose.setAttribute('aria-label', t('guide.close'));
  el.signalsBtn.textContent = t('signals.open');
  el.signalsTitle.textContent = t('signals.title');
  el.signalsClose.title = t('signals.close');
  el.signalsClose.setAttribute('aria-label', t('signals.close'));
  el.sectorsBtn.textContent = t('sectors.open');
  el.sectorsTitle.textContent = t('sectors.title');
  el.sectorsClose.title = t('sectors.close');
  el.sectorsClose.setAttribute('aria-label', t('sectors.close'));
  el.sectorsZoomClose.title = t('sectors.close');
  el.sectorsZoomClose.setAttribute('aria-label', t('sectors.close'));
  // the static texts of index.html carry their English text as the key: data-i18n (text), -title, -placeholder, -aria (aria-label)
  document.querySelectorAll('[data-i18n]').forEach((node: any) => { node.textContent = L(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((node: any) => { node.title = L(node.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node: any) => { node.placeholder = L(node.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-aria]').forEach((node: any) => { node.setAttribute('aria-label', L(node.dataset.i18nAria)); });
  [exchangeDd, sectorDd, columnsDd].forEach(dd => dd?.relabel());
  syncSearchInput();
  filtersSig = ''; // the exchange and sector summaries are texts of the current language
  applyTheme(); // the theme button's title is a text of the current language
}

function switchLanguage(locale: string): void {
  setLocale(locale);
  screener.languageChanged();
  catalogTypeCache = null; // the shown texts of the text columns changed
  applyLanguage();
  renderScreener();
  syncScreenerToggle();
  renderGuide();
  renderSettings();
  renderSignals();
  renderSectors();
  renderSectorsZoom();
  renderMembersChip();
  render();
  if (tickerPage.ticker) renderTickerPage();
}

function paragraphs(text: string): string {
  return text.split('\n\n').map(part => `<p>${escapeHtml(part)}</p>`).join('');
}

function guideMetricHtml(m: MetricDef): string {
  return `<article class="guide-metric" id="guide-m-${escapeHtml(m.id)}" data-metric="${escapeHtml(m.id)}">
    <h4>${escapeHtml(pick(m.name))} <code>${escapeHtml(m.id)}</code>${m.source === 'planned' ? ` <span class="scr-flag">${escapeHtml(t('guide.planned'))}</span>` : ''}</h4>
    <p class="guide-short">${escapeHtml(pick(m.short))}</p>
    <p class="guide-formula"><span class="guide-label">${escapeHtml(t('guide.formula'))}:</span> <code>${escapeHtml(m.formula)}</code></p>
    ${paragraphs(pick(m.guide))}
    ${m.nullWhen ? `<p><span class="guide-label">${escapeHtml(t('guide.nullWhen'))}:</span> ${escapeHtml(pick(m.nullWhen))}</p>` : ''}
    ${m.sectorNotes ? `<p><span class="guide-label">${escapeHtml(t('guide.sectorNotes'))}:</span> ${escapeHtml(pick(m.sectorNotes))}</p>` : ''}
  </article>`;
}

// ---- Settings: the user's own rules of both score blocks (src/core/scoring/buy-settings.ts) ----

const ruleTools = { pick, L, escapeHtml };

/** Reads the saved rules; the scores part is checked again once its config is loaded */
function restoreRules(): void {
  ruleValues = parseRules(lsGetJson(SCORE_SETTINGS_KEY, {}), null);
  buyRules = buyConfigOf(ruleValues);
  labelRules(buyRules);
}

/** New rules: saved, then every row, score, preset, count and the open ticker page are computed again; the table and the window keep their place */
function setRules(next: RuleValues): void {
  if (JSON.stringify(next) === JSON.stringify(ruleValues)) return;
  ruleValues = next;
  if (Object.keys(next).length) lsSet(SCORE_SETTINGS_KEY, JSON.stringify(next));
  else lsRemove(SCORE_SETTINGS_KEY);
  buyRules = buyConfigOf(next);
  labelRules(buyRules);
  if (baseScoringConfig) scoringConfig = scoringConfigOf(baseScoringConfig, next);
  if (settingsOpen) syncSettings(el.settingsBody, ruleBlocks(baseScoringConfig), ruleValues);
  screener.rulesChanged();
  screenUniverse = null;
  if (store) rebuildStore();
  renderGuide();
}

function renderSettings(): void {
  el.settingsPanel.hidden = !settingsOpen;
  if (settingsOpen) el.settingsBody.innerHTML = settingsHtml(ruleBlocks(baseScoringConfig), ruleValues, ruleTools);
}

function setSettingsOpen(open: boolean): void {
  settingsOpen = open;
  el.settingsBtn.setAttribute('aria-expanded', String(open));
  renderSettings();
  if (open) el.settingsClose.focus({ preventScroll: true });
  else focusOpener(el.settingsBtn);
}

function bindSettingsEvents(): void {
  el.settingsBtn.addEventListener('click', () => setSettingsOpen(!settingsOpen));
  el.settingsClose.addEventListener('click', () => setSettingsOpen(false));
  el.settingsPanel.addEventListener('click', (event: any) => { if (event.target === el.settingsPanel) setSettingsOpen(false); });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && settingsOpen) setSettingsOpen(false); });
  el.settingsBody.addEventListener('change', (event: any) => {
    const blocks = ruleBlocks(baseScoringConfig);
    const id = event.target.dataset ? event.target.dataset.rule : undefined;
    const field = blocks.reduce((all: RuleField[], b) => all.concat(blockFields(b)), []).filter(f => f.id === id)[0];
    if (!field) return;
    const next = withRule(ruleValues, baseScoringConfig, field.id, readRule(field, event.target));
    syncSettings(el.settingsBody, blocks, next); // an unreadable number goes back to the saved one
    setTimeout(() => setRules(next), 0); // the window shows the change before the rows are computed again
  });
  el.settingsBody.addEventListener('click', (event: any) => {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-rule-reset]') : null;
    const block = button ? ruleBlocks(baseScoringConfig).filter(b => b.id === button.dataset.ruleReset)[0] : undefined;
    if (block) setRules(withoutBlock(ruleValues, block));
  });
}

function renderGuide(): void {
  el.guidePanel.hidden = !guideOpen;
  if (!guideOpen) return;
  const query = String(el.guideSearch.value || '').trim().toLowerCase();
  const hit = (text: string) => !query || text.toLowerCase().includes(query);
  const sections = GUIDE_SECTIONS.filter(key => hit(`${t(`guide.s.${key}.title`)} ${t(`guide.s.${key}.body`)}`))
    .map(key => `<section class="guide-section" data-section="${key}"><h3>${escapeHtml(t(`guide.s.${key}.title`))}</h3>${paragraphs(t(`guide.s.${key}.body`))}</section>`).join('') + settingsGuideHtml(ruleBlocks(baseScoringConfig), ruleTools, hit);
  const groups = groupMetrics(REGISTRY.metrics.filter(m => m.appliesTo.indexOf('stock') >= 0)).map(group => { // stock metrics only: ETFs are in the hub
    const metrics = group.metrics.filter(m => hit([m.id, m.name.en, m.name.ru, pick(m.short), pick(m.guide), m.formula].join(' ')));
    return metrics.length ? `<section class="guide-group" data-group="${group.id}"><h3>${escapeHtml(pick(group.title))} <span class="scr-muted">${metrics.length}</span></h3>${metrics.map(guideMetricHtml).join('')}</section>` : '';
  }).join('');
  el.guideBody.innerHTML = sections || groups
    ? `${sections ? `<h2 class="guide-h2">${escapeHtml(t('guide.sections'))}</h2>${sections}` : ''}${groups ? `<h2 class="guide-h2">${escapeHtml(t('guide.metrics'))}</h2>${groups}` : ''}`
    : `<p class="scr-muted">${escapeHtml(t('guide.empty'))}</p>`;
}

function setGuideOpen(open: boolean): void {
  guideOpen = open;
  el.guideBtn.setAttribute('aria-expanded', String(open));
  renderGuide();
  if (open) el.guideSearch.focus();
  else focusOpener(el.guideBtn);
}

function bindScreenerEvents(): void {
  screener.bindPanel(el.screenerPanel);
  el.langSwitch.addEventListener('click', (event: any) => {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-lang]') : null;
    if (button) switchLanguage(button.dataset.lang);
  });
  el.guideBtn.addEventListener('click', () => setGuideOpen(!guideOpen));
  el.guideClose.addEventListener('click', () => setGuideOpen(false));
  el.guidePanel.addEventListener('click', (event: any) => { if (event.target === el.guidePanel) setGuideOpen(false); });
  el.guideSearch.addEventListener('input', () => renderGuide());
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && guideOpen) setGuideOpen(false); });
  window.addEventListener('hashchange', onHashChange);
  bindSettingsEvents();
  bindSignalsEvents();
  bindSectorsEvents();
}

function init(): void {
  trackKeys(document);
  drawIcons();
  renameSavedIds();
  restoreRules();
  restoreSelectedStocks();
  restoreBlacklist();
  restoreViewFilters();
  restoreColumnSets();
  restoreColumnFilters();
  const savedTab = restoreSiteState();
  if (savedTab) state.activeTab = savedTab;
  restoreSearches();
  restoreTabSorts();
  screener.restore();
  screener.restorePeers();
  restoreSimilar();
  restoreTickerPageChoices(lsGetJson(TICKER_PAGE_KEY, null));
  restoreSectors();
  restoreMembersFilter();
  restoreResearch();
  applySortForTab(state.activeTab);
  themeWords = text => t('ui.' + text);
  allSwitchLabel = (label, selected, total) => L('{label}, {selected} of {total} selected', { label, selected, total });
  themeListeners.push(() => { if (tickerPage.ticker && !el.tickerPage.hidden) renderTickerPage(); });
  setupTheme();
  bindEvents();
  bindScreenerEvents();
  bindTickerPageEvents();
  applyLanguage();
  renderScreener();
  syncSearchInput();
  fitTableHeight();
  renderFilters();
  renderSubtitle();
  void loadScreenerData();
  void loadCompounders();
  applyHashView();
  void loadCatalog().then(() => { if (membersFilter) void loadSectors(); }).catch(error => {
    const message = error instanceof Error ? error.message : String(error);
    state.loading = false;
    feedFailed = !store;
    reportEmbed();
    busyCount = 0;
    el.busyOverlay.hidden = true;
    el.tickerCount.textContent = 'Error';
    el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-rose-500 dark:text-rose-300">${escapeHtml(`Unable to load the stock feed: ${message}`)}</td></tr>`;
  });
}

// ---- 52-week range (owner 2026-10-29): index.json metrics week52Low, week52High, range52w, range52wClose, range52wAsOf, range52wSince, range52wBasis ----
// Shared block of .claude/tools/etfs/ui-std/range52w-block.tsx: never edit it in one repo. CSS: range52w.css.

/** A finite number or null (local copy, so the block needs nothing else from the app). */
function range52wNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/[$,%\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/** The three sortable row fields from a row's metrics: spread them into the flattened table row. */
function range52wRowFields(metrics: any): { range52w: number | null; week52Low: number | null; week52High: number | null } {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  return { range52w: range52wNumber(m.range52w), week52Low: range52wNumber(m.week52Low), week52High: range52wNumber(m.week52High) };
}

/** `42.25%` (the `%` type of the column filters), or an em dash. */
function range52wText(value: unknown): string {
  const parsed = range52wNumber(value);
  return parsed === null ? '—' : `${parsed.toFixed(2)}%`;
}

/** A 52-week low or high as a share price: `$25.29`, `$1,234.50`, or an em dash. */
function range52wPriceText(value: unknown): string {
  const parsed = range52wNumber(value);
  return parsed === null ? '—' : `$${parsed.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Tooltip: what the percent means, the close it is measured on, the range, the basis, and the note for a young fund. */
function range52wTitle(metrics: any): string {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const position = range52wNumber(m.range52w);
  if (position === null) return '52-week range: not available (no price history, or the price did not move)';
  const lines = [
    `52-week range: ${range52wText(position)} (0% = at the 52-week low, 100% = at the 52-week high)`,
    `Close ${range52wPriceText(m.range52wClose)}${m.range52wAsOf ? ` on ${m.range52wAsOf}` : ''}`,
    `Low ${range52wPriceText(m.week52Low)}, high ${range52wPriceText(m.week52High)} (daily ${m.range52wBasis ? String(m.range52wBasis).toLowerCase() : 'close'} prices)`,
  ];
  if (m.range52wSince) lines.push(`Less than 52 weeks of history: range since ${m.range52wSince}`);
  return lines.join('\n');
}

/** The table cell: the percent as text (so sorting, filters and exports keep working) over a thin bar of the same value. */
function range52wCellHtml(metrics: any, tdClass: string): string {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const position = range52wNumber(m.range52w);
  // a fund with less than 52 weeks of history gets an amber bar instead of a blue one; the text stays the bare percent
  const young = position !== null && m.range52wSince ? ' range52w-young' : '';
  const bar = position === null ? '' : ` range52w-cell${young}" style="--range52w:${Math.min(100, Math.max(0, position))}%`;
  return `<td class="${tdClass}${bar}" title="${escapeHtml(range52wTitle(m))}">${range52wText(position)}</td>`;
}
// ---- end of 52-week range ----

/**
 * Actions menu (owner 2026-11-14): the action buttons of the toolbar (Copy Tickers, Upload / Drop N-PORT XML where the app has it,
 * Export .csv, Export .txt, Clear, Blacklist) live in one ☰ menu at the right end of the toolbar (owner 2026-11-15; right of the
 * search on a phone). The buttons keep their ids
 * and their own click handlers: the menu only moves them into its panel, so Clear still opens its dialog, Export still downloads
 * and the file input still opens. Enter, Space or ArrowDown on ☰ opens the menu and focuses the first enabled item, the arrows,
 * Home and End move, Esc or Tab closes it (Esc returns focus to ☰), a click outside closes it. An item closes the menu when
 * clicked, except Copy Tickers (`data-am-keep`) so its "Copied!" feedback stays visible. Dragging a file over ☰ opens the menu
 * so the file can be dropped on the upload item. The panel moves to <body> (position: fixed under ☰, like the dropdown panels),
 * so no card or sticky wrapper clips it; its right edge lines up with the right edge of ☰ and it never leaves the window.
 */
function setupActionsMenu(): void {
  const trigger = document.getElementById('actions-btn');
  const panel = document.getElementById('actions-panel');
  if (!trigger || !panel || panel.dataset.amReady) return;
  panel.dataset.amReady = '1';
  document.body.appendChild(panel);
  const items = (): HTMLElement[] => Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"], [role="switch"]'));
  const enabled = (): HTMLElement[] => items().filter(item => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true');
  const isOpen = (): boolean => !panel.hidden;
  const place = (): void => {
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(rect.bottom + 6)}px`;
    panel.style.maxHeight = `${Math.max(160, Math.round(window.innerHeight - rect.bottom - 16))}px`;
  };
  const focusItem = (index: number): void => {
    const list = enabled();
    if (!list.length) return;
    const i = ((index % list.length) + list.length) % list.length;
    list[i].focus();
  };
  const open = (focusFirst: boolean): void => {
    if (isOpen()) return;
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    place();
    requestAnimationFrame(() => panel.classList.add('is-open'));
    if (focusFirst) focusItem(0);
  };
  const close = (returnFocus: boolean): void => {
    if (!isOpen()) return;
    panel.classList.remove('is-open');
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  };
  items().forEach(item => { item.tabIndex = -1; });
  trigger.addEventListener('click', () => { if (isOpen()) close(false); else open(false); });
  trigger.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (isOpen()) focusItem(0); else open(true);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      open(false);
      focusItem(-1);
    } else if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      close(true);
    }
  });
  trigger.addEventListener('dragenter', () => open(false));
  panel.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'number' && event.key !== 'Escape') return; // typing the Hide stale days on a phone
    const list = enabled();
    const current = document.activeElement instanceof HTMLElement ? list.indexOf(document.activeElement) : -1;
    if (event.key === 'ArrowDown') { event.preventDefault(); focusItem(current + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); focusItem(current < 0 ? -1 : current - 1); }
    else if (event.key === 'Home') { event.preventDefault(); focusItem(0); }
    else if (event.key === 'End') { event.preventDefault(); focusItem(-1); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
    else if (event.key === 'Tab') close(true);
    else if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLElement && event.target.tagName !== 'BUTTON') {
      event.preventDefault();
      event.target.click(); // the upload item is a div: Enter and Space press it like a button
    }
  });
  // capture: the menu closes (focus back on ☰) before the item's own handler runs, so a dialog it opens returns focus to ☰
  panel.addEventListener('click', (event: MouseEvent) => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[role="menuitem"]') : null;
    if (!item || item.hasAttribute('data-am-keep')) return;
    close(true);
  }, true);
  document.addEventListener('mousedown', (event: MouseEvent) => {
    const target = event.target instanceof Node ? event.target : null;
    if (isOpen() && target && !panel.contains(target) && !trigger.contains(target)) close(false);
  });
  window.addEventListener('resize', () => { if (isOpen()) place(); });
  window.addEventListener('scroll', () => { if (isOpen()) place(); }, true);
}
setupActionsMenu();
const actionsPanel = document.getElementById('actions-panel');
if (actionsPanel) setupPhoneMenu(actionsPanel);

/**
 * The 🔍 button right before ☰ (owner 2026-11-16): hides and shows the whole screener panel with a slide, its SCREENER title only collapses
 * the panel to the head row (owner 2026-11-17); pressed (light blue) while the panel is shown. Hiding never changes the filtering: while
 * hidden the button label names the presets that still filter
 */
function syncScreenerToggle(): void {
  const button = document.getElementById('screener-toggle-btn');
  if (!button) return;
  const open = !screener.isHidden();
  const label = screener.hideLabel();
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
}
function setupScreenerToggle(): void {
  const button = document.getElementById('screener-toggle-btn');
  if (button) button.addEventListener('click', () => screener.toggleHidden());
  syncScreenerToggle();
}
setupScreenerToggle();

// ---- ui-std search hint: start (ui-std search-hint-block.tsx and the app part, ported by search-hint.ts) ----
// =========================================================================
// ui-std search hint (owner 2026-12-05: "do that in the way, that all our repos will be doing stuff similarly which are using the same
// solution template"; design .claude/reports/2026-12-05-search-hint-design.md): the empty search says only `Search <things>...`, and the
// manual is a hint panel under it that opens when the empty field gets the focus on a catalog tab (click, Tab or the `/` key): what the
// search looks in, examples that run when chosen, the field names (hub, Stocks) and a row that opens the 📖 Guide. Shared block
// .claude/tools/etfs/ui-std/search-hint-block.tsx, ported by search-hint.ts; the app part right below it (search-hint-brand.tsx,
// search-hint-hub.tsx or search-hint-stocks.tsx) says what this app searches: SEARCH_THINGS, searchHintContent(), openSearchGuide()
// =========================================================================

type SearchExample = { q: string; note: string };
type SearchHintContent = { sentence: string; examples: SearchExample[]; fields: string[]; more: string };

// ---- search hint: pure (ui-std/search-hint.test.ts cuts this part out and runs it) ----

/** The placeholder: `Search <things>...` on a catalog tab (tab ''), else `Search <tab label>...`. */
function searchPlaceholder(things: string, tab: string): string {
  return tab ? `Search ${tab}...` : `Search ${things}...`;
}

/** The accessible name of the field: the placeholder without its trailing dots. */
function searchLabel(placeholder: string): string {
  return String(placeholder || '').replace(/(\.\.\.|…)\s*$/, '').trim();
}

/** The placeholder text is whole inside the field: text <= field - left padding - right padding - 2 px of borders. */
function placeholderFits(textPx: number, fieldPx: number, padLeftPx: number, padRightPx: number): boolean {
  return textPx <= fieldPx - padLeftPx - padRightPx - 2;
}

/** Width of the hint and suggestion panels: never narrower than the field, else the room to the toolbar's right edge, at most maxPx. */
function searchPanelWidth(fieldPx: number, barInnerPx: number, maxPx: number): number {
  return Math.max(fieldPx, Math.min(barInnerPx, maxPx));
}

/** The hint panel shows while the field is empty, focused and on a catalog tab. */
function hintShown(value: string, catalogTab: boolean, focused: boolean): boolean {
  return value === '' && catalogTab && focused;
}

/** The next active option for a key (ArrowDown and ArrowUp wrap, Home, End); -1 means none. */
function hintMove(active: number, count: number, key: string): number {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return active < 0 || active >= count - 1 ? 0 : active + 1;
  if (key === 'ArrowUp') return active <= 0 ? count - 1 : active - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return active;
}

// ---- search hint: end of pure ----

// an app with translations replaces these (Stocks: text => L(text)); the English text is the key
let searchHintWords: (text: string) => string = text => text;
let searchHintPlaceholder: (things: string, tab: string) => string = searchPlaceholder;
const searchHintState = { open: false, active: -1, catalog: true, timer: 0 };
const SEARCH_HINT_GUIDE = '📖 Guide: search, column filters and types';
const SEARCH_HINT_FOOT = '↑ ↓ choose, Enter fills the search, Esc closes, / jumps to the search';

function searchHintInput(): any {
  return document.getElementById('search-input');
}

/** The screen reader description of the field (#search-help): the sentence of the panel, the fields, the arrow key. */
function searchHelpText(): string {
  if (!searchHintState.catalog) return searchHintWords('Keeps the rows of this tab that contain the typed text');
  const content = searchHintContent();
  const fields = content.fields.length ? ` ${searchHintWords('Fields')}: ${content.fields.join(' ')}.` : '';
  return `${content.sentence}.${fields} ${searchHintWords('Press the down arrow for examples')}`;
}

/** Placeholder and accessible name for the active tab (tab '' = a catalog tab); off the catalog the hint closes. */
function syncSearchPlaceholder(tab: string): void {
  const input = searchHintInput();
  if (!input) return;
  const text = searchHintPlaceholder(SEARCH_THINGS, tab);
  input.placeholder = text;
  input.setAttribute('aria-label', searchLabel(text));
  searchHintState.catalog = !tab;
  const help = document.getElementById('search-help');
  if (help) help.textContent = searchHelpText();
  if (searchHintState.open && !searchHintState.catalog) setSearchHintOpen(false);
  else if (searchHintState.open) renderSearchHint();
}

/** Sets panel.style.width by searchPanelWidth: the field, the room from the field's left edge to the toolbar's inner right edge, 26rem. */
function sizeSearchPanel(panel: any): void {
  const input = searchHintInput();
  if (!input || !panel) return;
  const field = input.getBoundingClientRect();
  let room = field.width;
  const bar: any = input.closest ? input.closest('.am-bar') : null;
  if (bar) {
    const box = bar.getBoundingClientRect();
    const style = getComputedStyle(bar);
    room = box.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0) - field.left;
  }
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  panel.style.width = `${Math.round(searchPanelWidth(field.width, room, 26 * rem) * 100) / 100}px`;
}

function searchHintCount(): number {
  return searchHintContent().examples.length + 1;
}

/** The active option: class, aria-selected and aria-activedescendant. */
function paintSearchHintActive(): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  const rows: any[] = Array.prototype.slice.call(panel.querySelectorAll('[role="option"]'));
  rows.forEach((row, i) => {
    const on = i === searchHintState.active;
    row.classList.toggle('is-active', on);
    row.setAttribute('aria-selected', String(on));
  });
  const active = rows[searchHintState.active];
  if (active) {
    input.setAttribute('aria-activedescendant', active.id);
    if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  } else input.removeAttribute('aria-activedescendant');
}

/** The panel: the sentence, the fields line, the listbox (the examples and the Guide row), the more line, the keyboard footer. */
function renderSearchHint(): void {
  const panel: any = document.getElementById('search-hint');
  if (!panel) return;
  const content = searchHintContent();
  const options = content.examples.map((example, i) => `<div class="dd-opt sh-opt" role="option" id="sh-o${i}" data-sh="${i}" aria-selected="false"><span class="sh-q">${escapeHtml(example.q)}</span><span class="sh-note">${escapeHtml(example.note)}</span></div>`).join('')
    + `<div class="dd-opt sh-opt sh-guide" role="option" id="sh-o${content.examples.length}" data-sh="${content.examples.length}" aria-selected="false"><span class="sh-note sh-left">${escapeHtml(searchHintWords(SEARCH_HINT_GUIDE))}</span></div>`;
  const fields = content.fields.length
    ? `<p class="sh-text">${escapeHtml(searchHintWords('Fields'))}: ${content.fields.map(field => `<span class="sh-field">${escapeHtml(field)}</span>`).join(' ')}</p>`
    : '';
  panel.innerHTML = `<p class="sh-text">${escapeHtml(content.sentence)}</p>${fields}`
    + `<div id="search-hint-list" role="listbox" aria-label="${escapeHtml(searchHintWords('Search examples'))}">${options}</div>`
    + `${content.more ? `<p class="sh-text">${escapeHtml(content.more)}</p>` : ''}<p class="sh-foot">${escapeHtml(searchHintWords(SEARCH_HINT_FOOT))}</p>`;
  paintSearchHintActive();
}

function setSearchHintOpen(open: boolean): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  if (open) {
    if (searchHintState.open) { sizeSearchPanel(panel); return; }
    searchHintState.open = true;
    searchHintState.active = -1;
    renderSearchHint();
    panel.hidden = false;
    panel.classList.add('is-open');
    sizeSearchPanel(panel);
    input.setAttribute('aria-controls', 'search-hint-list');
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    return;
  }
  if (!searchHintState.open) return;
  searchHintState.open = false;
  searchHintState.active = -1;
  panel.hidden = true;
  panel.classList.remove('is-open');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', document.getElementById('search-suggest') ? 'search-suggest' : 'search-hint-list');
  input.removeAttribute('aria-activedescendant');
}

/** Opens or closes the panel for the state of the field now. */
function syncSearchHint(): void {
  const input = searchHintInput();
  if (!input) return;
  setSearchHintOpen(hintShown(String(input.value), searchHintState.catalog, document.activeElement === input && !input.disabled));
}

// after the other listeners of the same event: the hub's and Stocks' suggestions close themselves (aria-expanded false) on focus and input
function scheduleSearchHint(): void {
  window.clearTimeout(searchHintState.timer);
  searchHintState.timer = window.setTimeout(syncSearchHint, 0);
}

/** An example goes into the field and runs like typed text; the last row opens the Guide. */
function chooseSearchHint(index: number): void {
  const input = searchHintInput();
  const content = searchHintContent();
  if (!input || index < 0 || index > content.examples.length) return;
  setSearchHintOpen(false);
  if (index === content.examples.length) { openSearchGuide(); return; }
  input.value = content.examples[index].q;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.focus();
}

/** A dialog or modal is open: `/` then stays with it. */
function searchHintDialogOpen(): boolean {
  const dialogs: any[] = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]'));
  return dialogs.some(dialog => !dialog.hidden && !dialog.closest('[hidden]') && dialog.getClientRects().length > 0);
}

function setupSearchHint(): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', document.getElementById('search-suggest') ? 'search-suggest' : 'search-hint-list');
  input.removeAttribute('title');
  const help = document.getElementById('search-help');
  if (help) help.textContent = searchHelpText();
  input.addEventListener('focus', scheduleSearchHint);
  input.addEventListener('click', scheduleSearchHint);
  input.addEventListener('input', scheduleSearchHint);
  input.addEventListener('blur', () => setSearchHintOpen(false));
  input.addEventListener('keydown', (event: any) => {
    if (!searchHintState.open) {
      // the description promises it: the down arrow on the empty field opens the examples with the first one active
      if (event.key === 'ArrowDown' && hintShown(String(input.value), searchHintState.catalog, true) && !input.disabled) {
        event.preventDefault();
        setSearchHintOpen(true);
        searchHintState.active = 0;
        paintSearchHintActive();
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      searchHintState.active = hintMove(searchHintState.active, searchHintCount(), event.key);
      paintSearchHintActive();
    } else if (event.key === 'Enter' && searchHintState.active >= 0) {
      event.preventDefault();
      chooseSearchHint(searchHintState.active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setSearchHintOpen(false);
    } else if (event.key === 'Tab') setSearchHintOpen(false);
  });
  panel.addEventListener('mousedown', (event: any) => event.preventDefault()); // the focus stays in the field
  panel.addEventListener('pointermove', (event: any) => {
    const row = event.target && event.target.closest ? event.target.closest('[data-sh]') : null;
    if (row && Number(row.getAttribute('data-sh')) !== searchHintState.active) { searchHintState.active = Number(row.getAttribute('data-sh')); paintSearchHintActive(); }
  });
  panel.addEventListener('click', (event: any) => {
    const row = event.target && event.target.closest ? event.target.closest('[data-sh]') : null;
    if (row) chooseSearchHint(Number(row.getAttribute('data-sh')));
  });
  window.addEventListener('resize', () => { if (searchHintState.open) sizeSearchPanel(panel); });
  // `/` anywhere outside a field or an open dialog jumps to the search (inside a column filter it stays a character: /regex/)
  document.addEventListener('keydown', (event: any) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const target: any = event.target;
    const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (input.disabled || searchHintDialogOpen()) return;
    event.preventDefault();
    input.focus();
    scheduleSearchHint();
  });
}

// ---- ui-std search hint, the app part of Stocks (ui-std/search-hint-stocks.tsx): what Stocks searches, every text through L() ----

const SEARCH_THINGS = 'stocks';
searchHintWords = text => L(text);
searchHintPlaceholder = (things, tab) => (tab ? L('Search {tab}...', { tab }) : L('Search stocks...'));

function searchHintContent(): SearchHintContent {
  return {
    sentence: L('Looks in ticker, company, exchange, sector, industry and source. Every word must match, in any order'),
    examples: [
      { q: 'aapl', note: L('a ticker') },
      { q: 'bank america', note: L('both words, any order') },
      { q: 'exchange:nyse', note: L('one field only') },
      { q: 'sector:"financial services"', note: L('quotes keep words together') },
      { q: 'exchange:nasdaq apple', note: L('a field and a word') },
    ],
    fields: ['ticker:', 'name:', 'exchange:', 'sector:', 'industry:', 'basis:'],
    more: L('Numbers and ranges: the filter row under the headers'),
  };
}

/** The Guide row of the hint: Stocks' own 📖 Guide with `search` in its search box. */
function openSearchGuide(): void {
  el.guideBtn.click();
  el.guideSearch.value = 'search';
  el.guideSearch.dispatchEvent(new Event('input', { bubbles: true }));
}

setupSearchHint();
// ---- ui-std search hint: end ----

// ---- ui-std scroll-fade: start (ui-std scroll-fade-block.tsx, ported by scroll-fade.ts) ----
// Content fades out where it scrolls under a still edge: the table under its head and above the bottom, the lists of the dropdowns, the bodies of the windows
// (pattern scroll-edge-fade, owner 2026-12-25). CSS: scroll-fade.css. Never edit it in one repo

const SCROLL_FADE_BOXES = '#table-scroll, .ui-modal-body, .guide-body, .scr-table-wrap, .dd-list';

/** Which edges of a box hide something: a scroll lands on whole pixels, so a rest of a pixel is the end. */
function scrollFadeEdges(top: number, view: number, full: number): { under: boolean; more: boolean } {
  return { under: top > 1, more: full - view - top > 1 };
}

function setupScrollFade(): void {
  const mark = (box: any): void => {
    const { under, more } = scrollFadeEdges(box.scrollTop, box.clientHeight, box.scrollHeight);
    box.toggleAttribute('data-under', under);
    box.toggleAttribute('data-more', more);
  };
  // the head stuck in the box and its own scrollbars stay sharp
  const measure = (box: any): void => {
    const head: any = box.querySelector(':scope > table > thead');
    const style = getComputedStyle(box);
    const px = (value: string): number => parseFloat(value) || 0;
    box.style.setProperty('--stuck-head', `${head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0}px`);
    box.style.setProperty('--stuck-foot', `${Math.max(0, box.offsetHeight - box.clientHeight - px(style.borderTopWidth) - px(style.borderBottomWidth))}px`);
    box.style.setProperty('--bar-w', `${Math.max(0, box.offsetWidth - box.clientWidth - px(style.borderLeftWidth) - px(style.borderRightWidth))}px`);
    mark(box);
  };
  const sizes = new ResizeObserver(() => schedule());
  let waiting = false;
  const scan = (): void => {
    waiting = false;
    document.querySelectorAll(SCROLL_FADE_BOXES).forEach((box: any) => {
      if (!box.hasAttribute('data-scroll-fade')) {
        box.setAttribute('data-scroll-fade', '');
        sizes.observe(box);
        const table = box.querySelector(':scope > table');
        if (table) sizes.observe(table);
      }
      measure(box);
    });
  };
  const schedule = (): void => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(scan);
  };
  // one listener for every box: a scroll does not bubble, but it is captured
  document.addEventListener('scroll', (event: any) => {
    if (event.target instanceof Element && event.target.hasAttribute('data-scroll-fade')) mark(event.target);
  }, { capture: true, passive: true });
  document.addEventListener('toggle', schedule, true); // a folded part of a window opens
  // rows that slide in make the box longer for a moment, and no size changes when they land
  document.addEventListener('animationend', schedule, true);
  document.addEventListener('transitionend', schedule, true);
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
}

setupScrollFade();
// ---- ui-std scroll-fade: end ----

init();

// ---- header summary popover: hover, focus or click on the stock count opens it ----

(() => {
  const trigger = document.getElementById('ticker-count');
  const panel = document.getElementById('app-summary');
  if (!trigger || !panel) return;
  document.body.appendChild(panel); // top layer: the header's stacking context must not put it under later panels
  let pinned = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  const position = (): void => {
    const rect = trigger.getBoundingClientRect();
    panel.style.left = `${Math.max(16, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 16))}px`;
    panel.style.top = `${Math.max(16, Math.min(rect.bottom + 8, innerHeight - panel.offsetHeight - 16))}px`;
  };
  const show = (): void => {
    clearTimeout(closeTimer);
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    position();
  };
  const hide = (): void => {
    clearTimeout(closeTimer);
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };
  const scheduleHide = (): void => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      const focused = document.activeElement;
      if (!pinned && !trigger.matches(':hover') && !panel.matches(':hover') &&
          focused !== trigger && !panel.contains(focused)) hide();
    }, 150);
  };
  trigger.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') show(); });
  panel.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  trigger.addEventListener('pointerleave', scheduleHide);
  panel.addEventListener('pointerleave', scheduleHide);
  trigger.addEventListener('focus', show);
  panel.addEventListener('focusin', show);
  trigger.addEventListener('blur', scheduleHide);
  panel.addEventListener('focusout', scheduleHide);
  trigger.addEventListener('click', () => { pinned = !pinned; if (pinned) show(); else hide(); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    pinned = false;
    if (panel.contains(document.activeElement)) trigger.focus();
    hide();
  });
  document.addEventListener('pointerdown', event => {
    const target = event.target as Node;
    if (!trigger.contains(target) && !panel.contains(target)) { pinned = false; hide(); }
  });
  addEventListener('resize', () => { if (!panel.hidden) position(); });
  addEventListener('scroll', () => { if (!panel.hidden) position(); }, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!panel.hidden) position(); }).observe(panel);
})();

// ---- browser test hooks: the module scope hides these from the page, the UI tests in ../ETFs/.claude/tools/ui-std reach them through window ----

/**
 * Registry metrics of a stock without a table column (owner answers N8, N16, N23: must stay empty; the columns browser test reads it).
 * type has no column since hub plan H4: every row is a stock
 */
function metricsWithoutColumn(): string[] {
  const shown = new Set(COLS.map(col => col.key).concat(BASE_FILTER_COLUMNS.map(col => col.key), ['marketCap', 'price', 'size', 'performanceAsOf', 'athDate', 'type']));
  return REGISTRY.metrics.filter(m => m.appliesTo.indexOf('stock') >= 0 && m.source !== 'planned' && !shown.has(m.id)).map(m => m.id);
}
Object.assign(window, { state, render, catalogIds, catalogFilterColumns, detectedCatalogType, filterExpressionFor, gridTypeCache, menuColumns, metricsWithoutColumn });
// screener hooks of stocks-screener-uitest.ts
Object.assign(window, { scr, screener, exportPreset: screener.exportPreset, importPresetText: screener.importPresetText, presetShareUrl: screener.presetShareUrl, presetResults: screener.presetResults, effectivePreset, switchLanguage, applyClear });
// peers and ticker page hooks (plan stages 6 and 7, stocks-ticker-uitest.ts)
Object.assign(window, { tickerPage, openTickerPage, closeTickerPage, exportPeers: screener.exportPeers, importPeersText: screener.importPeersText, addSimilarToPeers, makeFilterFromTicker, screenerUniverse });
Object.assign(window, { embedLog, wrapTickerPage, renderTickerPage, dcfView, dcfFields, exportResearch, importResearchText, research, metaCache, tickerSpy });
Object.defineProperty(window, 'lastSimilar', { get: () => lastSimilar });
Object.defineProperty(window, 'store', { get: () => store });
// scoring hooks (plan stage 5)
Object.assign(window, { scoringText, scoringSortArray, sortIds });
// signals hooks (plan stage 8)
Object.assign(window, { signalsView, setSignalsOpen, renderSignals });
// sectors page hooks (sector P/E plan step 4, stocks-sectors-uitest.ts)
Object.assign(window, { sectorsView, setSectorsOpen, setSectorsZoom, renderSectors, openMembersInTable, clearMembersFilter });
Object.defineProperty(window, 'membersFilter', { get: () => membersFilter });
Object.defineProperty(window, 'membersSet', { get: () => membersSet });
Object.defineProperty(window, 'scoringConfig', { get: () => scoringConfig });
Object.defineProperty(window, 'scoringResult', { get: () => scoringResult });
Object.defineProperty(window, 'scoresApplied', { get: () => scoresApplied }); // scores.json used for this store version (perf plan stage 2)
