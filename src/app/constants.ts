/// <reference types="bun" />
/**
 * @file Constants of the page: embed mode, storage keys, timeouts, feed addresses, labels of the growth and margin columns
 */
import { showIn } from '../core/i18n';
import { screenerStorageKeys } from '../core/screener-ui';
import { BUY_CRITERION_IDS, COMPOUNDER_CRITERION_IDS, BUY_SUM_IDS } from '../core/scoring/buy-criteria';

// =========================================================================
// 1. Types, constants, column registry & tooltips
// =========================================================================

export type ActiveTab = string;
export type SortDirection = 'asc' | 'desc';
export type TabInfo = { id: ActiveTab; label: string; count: number | string; disabled?: boolean };
export type CellFormat = 'pct' | 'x' | 'pp' | 'money' | 'price' | 'int' | 'basis' | 'date' | 'text';
export type Col = { key: string; label: string; group: string; fmt: CellFormat };

export const DASH = '–'; // placeholder for null / unavailable values, never 0
// Embed mode (accounts' Fundamentals window, owner 2026-12-01: "make Stocks ticker page embed mode for the fundamentals
// window"): ?embed=1 with #ticker=<T> shows only the ticker page over the whole frame, which never closes (the window
// around it has its own ✕); ?theme=dark|light is its theme and ?lang=en|ru its language (owner 2026-12-02: "why we see
// russian lang on opened modal when our lang is en?"), the saved theme and language are not changed
const PAGE_QUERY = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const EMBED = PAGE_QUERY.get('embed') === '1';
/** inside accounts' deck: the Stocks page may send its parent back to the Chart (?chart=1) */
export const CHART_HOST = EMBED && PAGE_QUERY.get('chart') === '1';
if (EMBED && PAGE_QUERY.get('lang')) showIn(PAGE_QUERY.get('lang') ?? '');
export const SCORE_SETTINGS_KEY = 'stocks-score-settings'; // the user's own rules of the buy criteria and the scores, only values that differ from the defaults; Clear resets them
export const SELECTED_KEY = 'stocks-selected';
export const BLACKLIST_KEY = 'stocks-blacklisted';
export const CLEAR_CHOICES_KEY = 'stocks-clear-choices'; // what the Clear dialog had ticked at the last OK (not reset by Clear itself)
export const ACTIVE_KEY = 'stocks-active';
export const FILTERS_KEY = 'stocks-tab-filters';
export const SORTS_KEY = 'stocks-tab-sorts';
export const SITE_STATE_KEY = 'stocks-site-state';
export const VIEW_FILTERS_KEY = 'stocks-view-filters';
export const COLUMN_FILTERS_KEY = 'stocks-column-filters';
export const COLUMN_TYPES_KEY = 'stocks-column-types';
export const SHOW_FILTERS_KEY = 'stocks-show-filters';
export const STICKY_RANK_KEY = 'stocks-sticky-rank';
export const SCREENER_STORAGE_PREFIX = 'stocks';
// stocks-screener (chosen chips and edits: Clear resets it), stocks-screener-variants (horizons) and stocks-screener-pickers (chip choices: Clear resets them),
// stocks-own-presets and stocks-peers (data: Clear keeps them); written by the screener panel of src/core/screener-ui
export const SCREENER_KEYS = screenerStorageKeys(SCREENER_STORAGE_PREFIX);
export const SIMILAR_KEY = 'stocks-similar'; // the metric group and own set of Similar to X (a convenience: Clear keeps it)
export const SECTORS_VIEW_KEY = 'stocks-sectors-view'; // choices of the Sectors page (periods, date, two dates, sort, chart); Clear resets them
export const SECTORS_COLORS_KEY = 'stocks-sectors-colors'; // the colors the owner picked for the lookback bars of the Sectors page; Clear resets them
export const MEMBERS_FILTER_KEY = 'stocks-members-filter'; // the members filter of the table set from the Sectors page; Clear resets it
export const COLUMN_SETS_KEY = 'stocks-column-sets'; // the own sets of the Columns menu; Clear removes them
export const RESEARCH_KEY = 'stocks-research'; // DCF inputs saved in this browser (data: Clear keeps them)
export const TICKER_PAGE_KEY = 'stocks-ticker-page'; // choices of the ticker page: chart intervals, charts or table of the statements, period of the price history
export const DCF_KEY = 'stocks-dcf'; // DCF inputs of the first ticker page version, moved into the research data (kind dcf) on load
export const FILTER_DEBOUNCE_MS = 250;
export const SEARCH_DEBOUNCE_MS = 200;
export const FONT_WAIT_MS = 2500; // longest the first render waits for the web font
export const RESTORE_WAIT_MS = 3000; // longest the spinner waits for a saved view to be put back
export const LOCAL_BASE = './api/stocks/';
export const REMOTE_BASE = 'https://daggerok.github.io/Stocks/api/stocks/';
export const INDEX_TIMEOUT_MS = 30000;
export const FETCH_TIMEOUT_MS = 30000; // meta.json and history pages (headers and body)
export const CATALOG_WINDOW = 60; // catalog rows in the DOM at least (more on a tall viewport, see catalogWindowRows and the window block above catalogSpacerHtml)
export const CATALOG_MARGIN = 20; // rows between the viewport and an end of the window at which the window moves
export const CATALOG_STEP = 20; // the window moves in whole steps of this many rows
export const DEFAULT_STALE_DAYS = 10;
export const IDB_NAME = 'stocks';
export const IDB_STORE = 'indexes';
export const DAY_MS = 86400000;

export const DETAIL_TABS: Array<{ key: string; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'fundamentals', label: 'Fundamentals' },
  { key: 'dividends', label: 'Dividends' },
  { key: 'history', label: 'History' },
];

export const NUMERIC_HISTORY_HEADERS = ['Close', 'Adj Close', 'Volume'];

export const GROWTH_NAMES: Array<[string, string]> = [
  ['revenue', 'Revenue'],
  ['eps', 'EPS'],
  ['fcf', 'FCF'],
  ['ebitda', 'EBITDA'],
  ['capex', 'CapEx'],
  ['assets', 'Assets'],
  ['debt', 'Debt'],
];
export const MARGIN_NAMES: Array<[string, string]> = [
  ['netMargin', 'Net Margin'],
  ['grossMargin', 'Gross Margin'],
  ['ebitdaMargin', 'EBITDA Margin'],
  ['fcfMargin', 'FCF Margin'],
];

// the buy criteria (src/core/scoring/buy-criteria.ts): integers, group sums, derived values and flags, computed per row by stockRow
export const BUY_FMT: Record<string, CellFormat> = {
  payoutForType: 'pct', fcfPerShareGrowth5y: 'pct', divVsFcfGap5y: 'pp', chowder5y: 'pp', chowderMargin5y: 'pp',
  redFlags: 'text', yieldTrap1Y5Y: 'text', balancedCompounder5Y: 'text', capitalAccelerator10Y: 'text', moatProxy3Y: 'text',
};
/** Columns that show a signed integer, green above 0 and red below it */
export const BUY_SIGNED_KEYS: string[] = BUY_CRITERION_IDS.concat(BUY_SUM_IDS, ['buyRank'], COMPOUNDER_CRITERION_IDS);

// ---- remember the view per tab across page loads and tab switches ----

export const VIEW_KEY = 'stocks-view';
