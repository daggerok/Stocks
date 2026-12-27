/// <reference types="bun" />
import { getLocale, pick, setLocale, t } from './core/i18n';
import { groupMetrics, isNumericMetric, MetricDef, REGISTRY } from './core/metrics';
import { normalizeTicker, Universe, cleanTickers, groupName, groupsOf, setGroup } from './core/screener';
import { iconButtonHtml, iconFileHtml, isUiIcon, numberInput, numberOrNull, uiIcon } from './core/screener-ui';
import { createClearFiltersPill } from './core/clear-filters/pill';
import { trackKeys } from './core/focus/keys';
import { focusOpener, holdTableScroll, setupPhoneMenu } from './core/phone-menu/phone-menu';
import { createSimilarContext, filterFromX, SIMILAR_CONFIG_URL, SimilarContext, SimilarResult, similarTo, validateSimilarConfig } from './core/similar';
import {
  cents, dcf, DCF_DOC_FULL_VERSION, DCF_DOC_SCHEMA_VERSION, DCF_GAP_PCT, DCF_SBC_WARN_PCT, DcfDoc, dcfDocText, DcfEdit, DcfFeedInputs, DcfFields, dcfFieldsOf, DcfInput,
  dcfInputsFromMeta, DcfNumberField, dcfOwnNumbers, DcfResult, editDcfDoc, EPS_SOURCES, FCF_SOURCES, impliedGrowthOfFeed, REVERSE_DCF_MAX, REVERSE_DCF_MIN,
  marginOfSafety, parseDcfDoc, SCENARIO_NAMES, scenarioInput, valueGap,
} from './core/dcf';
import { indexFiles, recordState, RESEARCH_KINDS, researchFileName, ResearchKind } from './core/research';
import {
  activeAnchor, EDGE, EDGE_START, EdgePull, edgeTouch, edgeWheel, embedGo, embedMessage, embedScroll, embedSwitches, fundHost, fundSet, FundSet, FundSwitches,
  switchesBy, embedTicker, embedState, EmbedState, embedTabs, FUNDAMENTALS_INDEX, FUNDAMENTALS_ORIGIN, fundamentalsTickers, hostAllowed, peerRow, peerTickers,
  readFundamentalsMessage, readHostMessage, splitUnit, STATEMENT_TABS, StatementTab, hasPayouts, historyPages, PRICE_PERIODS, PricePoint, pricePoints, sectionOf,
  SectionId, shownIntervals, shownSections, STATEMENTS_VIEWS, StatementsSource, statementsSource, statementsView, StatementsView, tickerLink, toggleInterval, TvInterval,
  TV_INTERVALS, tvChartUrl, tvIntervals, tvSymbols,
} from './core/ticker';
import { pageTip, segHtml } from './core/ticker-page/html';
import { payoutsHtml } from './core/ticker-page/dividends';
import { feedStatementsHtml, hasStatements, viewSwitchHtml } from './core/ticker-page/statements';
import { createTvView } from './core/ticker-page/tv-view';
import { closeZoom, restoreZoom, toggleZoom } from './core/ticker-page/zoom';
import { SCORING_CONFIG_URL, validateScoringConfig } from './core/scoring';
import { groupWord, GROUP_TITLES, Judged, redFlagsOf, STOCK_DEFS, STOCK_GROUPS, STOP_ICONS, STOP_TITLES } from './core/scoring/buy-criteria';
import { blockFields, buyConfigOf, labelRules, parseRules, ruleBlocks, RuleField, RuleValues, scoringConfigOf, withoutBlock, withRule } from './core/scoring/buy-settings';
import { readRule, settingsGuideHtml, settingsHtml, syncSettings } from './core/scoring/buy-settings-view';
import { filterSignals, parseSignals, signalDates, signalNames, SIGNAL_TYPES, signalText, signalTypeName, SIGNALS_FILE } from './core/signals';
import {
  anchorMonths, axisTicks, barPct, checkDoc, Choices, colorOf, COMPARE_COLOR, deepestFallAt, drawdownAt, effectiveChoices, nextRung, LOOKBACK_PALETTE, parseColors,
  historySeries, HistoryPoint, ladderOf, membersTickers, pageModel, PageModel, parseChoices, QuarterGap, quarterGapOf, Row, SECTORS_FILE, SectorsDoc, Split,
  toggleLookback,
} from './core/sectors';
import {
  TabInfo, CellFormat, DASH, EMBED, CHART_HOST, SCORE_SETTINGS_KEY, SELECTED_KEY, BLACKLIST_KEY, CLEAR_CHOICES_KEY, ACTIVE_KEY, FILTERS_KEY, SORTS_KEY, SITE_STATE_KEY,
  VIEW_FILTERS_KEY, COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY, SHOW_FILTERS_KEY, STICKY_RANK_KEY, SCREENER_KEYS, SIMILAR_KEY, SECTORS_VIEW_KEY, SECTORS_COLORS_KEY,
  MEMBERS_FILTER_KEY, COLUMN_SETS_KEY, RESEARCH_KEY, TICKER_PAGE_KEY, DCF_KEY, SEARCH_DEBOUNCE_MS, INDEX_TIMEOUT_MS, FETCH_TIMEOUT_MS, DEFAULT_STALE_DAYS, VIEW_KEY,
} from './app/constants';
import { COLS } from './app/columns';
import { app, el, state, metaCache, metaInFlight, settledViewTabs, restoringViewTabs, filterTimers, tickerPage, signalsView, sectorsView } from './app/state';
import { wire } from './app/late';
import {
  lsSet, lsRemove, lsGetJson, escapeHtml, formatPercent, formatRatio, formatPoints, formatInteger, formatMoney, formatPrice, L, columnTipText, applyControlTips,
  downloadText, formatByFmt, fitTableHeight, secName,
} from './app/helpers';
import { feedBase, fetchJson, loadCompounders, renderBusy, loadCatalog, stockRaw, loadMeta, fetchPage, loadNextHistoryPage, maybeLoadMoreRows } from './app/feed';
import {
  GUIDE_SECTIONS, screener, scr, renderScreener, optionHtml, applyPeers, takenIds, persistOwn, effectivePreset, rebuildStore, screenerUniverse, scoringRowOf,
  scoringTexts, scoringText, scoringSortArray, scoreBadgeHtml, loadScoresSnapshot, BUY_WORDS, BUY_DEF_NAME, BUY_DEF_ICON, buyLabel, buyResultOf, buyClass, buyInt,
} from './app/screener';
import {
  isCatalogTab, nonBlacklistedIds, BASE_FILTER_COLUMNS, SCORE_COLUMN_KEYS, menuColumns, catalogFilterColumns, detectedCatalogType, filterExpressionFor, sortIds,
  catalogIds,
} from './app/catalog';
import {
  persistViewFilters, persistSearches, persistSiteState, restoreTabSorts, restoreSelectedStocks, renameSavedIds, restoreBlacklist, restoreViewFilters,
  restoreColumnFilters, restoreSiteState, restoreSearches,
} from './app/persistence';
import { setCurrentQuery, saveActiveTabQuery, updateSearchClearBtn, syncSearchInput } from './app/rows';
import { applyRestoredTab, applySortForTab } from './app/tabs';
import { restoreMembersFilter, renderMembersChip, syncMembersFilter, openMembersInTable, clearMembersFilter } from './app/members';
import { createDropdown } from './app/dropdown';
import { applyExchangeSelection, applySectorSelection, applyColumnSelection, restoreColumnSets, columnSetsHtml, bindColumnSets, columnItems, renderFilters } from './app/filters';
import { initTooltips, initSearchSuggest } from './app/tooltips';
import { prefetchActiveMeta, toggleStock, toggleAllStocks, blacklistTickers, submitBlacklistInput, clearBlacklist, renderBlacklistPanel } from './app/selection';
import { renderSubtitle } from './app/subtitle';
import { oldValuationHtml } from './app/cells';
import { scheduleCatalogWindow, PREFETCH_AT, scrolledShare } from './app/table-window';
import { cycleColumnType, gridTypeCache } from './app/grids';
import { copyTickers, exportCsv, exportTxt } from './app/actions';
import { render, patchSelectionInPlace, scheduleFilter, flushFilter, clearShownFilters } from './app/table';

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

// The page is plain TypeScript in modules (src/app/), without React (owner 2026-12-26). This file keeps the startup, the wiring and the
// shared ui-std blocks: their tools look for them here

// ---- the calls that go up between the modules (app/late.ts); first, before any of them can run ----

wire({
  toCsv, applyRestoredTab, renderTabButtons, render, patchSelectionInPlace, renderSubtitle, prefetchActiveMeta, renderScreener, rebuildStore,
  reportEmbed, renderTickerPage, setSectorsOpen, setSectorsZoom, range52wCellHtml, syncScreenerToggle, syncSearchPlaceholder, sizeSearchPanel,
});

const THEME_KEY = 'stocks-theme';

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
  const allSelected = app.store !== null && everyone.length > 0 && everyone.every(id => state.selected.has(app.store ? app.store.ticker[id] : ''));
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
  syncAllSwitch(container, app.store === null ? 0 : everyone.filter(id => state.selected.has(app.store ? app.store.ticker[id] : '')).length, everyone.length);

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
  { id: 'column-sets', label: 'Own column sets', keys: [COLUMN_SETS_KEY], reset: () => { app.ownColumnSets = []; } },
  { id: 'stale', label: 'Hide stale returns', keys: [VIEW_FILTERS_KEY], reset: () => { state.hideStale = false; state.staleDays = DEFAULT_STALE_DAYS; } },
  { id: 'filters', label: 'Column filters and types', keys: [COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY], reset: () => { state.filters = {}; state.typeOverrides = {}; } },
  { id: 'filters-toggle', label: 'Filters on/off', keys: [SHOW_FILTERS_KEY], reset: () => { state.showFilters = true; } },
  { id: 'sticky-rank', label: 'Sticky #', keys: [STICKY_RANK_KEY], reset: () => { state.stickyRank = false; } },
  { id: 'views', label: 'Scroll positions (remembered table views)', keys: [VIEW_KEY], reset: () => { app.savedViews = {}; settledViewTabs.clear(); restoringViewTabs.clear(); clearTimeout(app.saveViewTimer); } },
  { id: 'blacklist', label: 'Blacklist', keys: [BLACKLIST_KEY], reset: () => { state.blacklist.clear(); app.blacklistVersion += 1; } },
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
  [app.exchangeDd, app.sectorDd, app.columnsDd].forEach(dd => dd?.close());
  filterTimers.forEach(timer => clearTimeout(timer));
  filterTimers.clear();
  // caches keyed by the state that was just reset: rebuilt on the next render
  app.viewCache = null;
  app.baselineCache = null;
  app.gridBaselineCache = null;
  app.catalogFilterCache = null;
  app.catalogChunkSig = '';
  app.filtersSig = '';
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
  app.exchangeDd = createDropdown({
    trigger: el.exchangeBtn,
    panel: el.exchangePanel,
    title: () => L('Exchanges'),
    noun: () => L('exchanges'),
    unit: () => L('stocks'),
    getItems: () => app.exchangeItems,
    onChange: applyExchangeSelection,
  });
  app.sectorDd = createDropdown({
    trigger: el.sectorBtn,
    panel: el.sectorPanel,
    title: () => L('Sectors'),
    noun: () => L('sectors'),
    unit: () => L('stocks'),
    getItems: () => app.sectorItems,
    onChange: applySectorSelection,
  });
  app.columnsDd = createDropdown({
    trigger: el.columnsBtn,
    panel: el.columnsPanel,
    title: () => L('Columns'),
    noun: () => L('columns'),
    unit: () => L('column position'),
    getItems: columnItems,
    onChange: applyColumnSelection,
    side: { html: columnSetsHtml, bind: bindColumnSets, closed: () => { app.setNameDraft = null; } },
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
  app.clearFiltersPill = createClearFiltersPill(el.clearFiltersBtn, clearShownFilters);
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

/** The scoring config next to the page; an invalid or missing one leaves the scoring columns empty with a warning. `before` (scores.json, peers) is awaited first */
async function loadScoringConfig(before: Promise<unknown> = Promise.resolve()): Promise<void> {
  try {
    const [config] = await Promise.all([fetchJson(SCORING_CONFIG_URL), before]);
    const problems = validateScoringConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    app.baseScoringConfig = config;
    app.ruleValues = parseRules(app.ruleValues, app.baseScoringConfig);
    app.scoringConfig = scoringConfigOf(config, app.ruleValues);
    renderSettings();
  } catch (error) {
    console.warn(`Scoring config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  app.screenUniverse = null;
  if (app.store) rebuildStore(); // new store version: the score columns are filled and their types detected again
}

/** The Similar to X config next to the page; an invalid or missing one leaves the Similar section with a notice */
async function loadSimilarConfig(): Promise<void> {
  try {
    const config = await fetchJson(SIMILAR_CONFIG_URL);
    const problems = validateSimilarConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    app.similarConfig = config;
  } catch (error) {
    console.warn(`Similar config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (tickerPage.ticker) renderTickerPage();
}

async function loadScreenerData(): Promise<void> {
  await Promise.all([loadScoringConfig(Promise.all([loadScoresSnapshot(), screener.loadRepoPeers()])), loadSimilarConfig()]);
  await screener.loadPresets();
  app.screenUniverse = null;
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
  if (!app.similarCache || app.similarCache.universe !== universe) app.similarCache = { universe, ctx: createSimilarContext(universe.rows) };
  return app.similarCache;
}

function similarMetrics(): string[] {
  if (tickerPage.group === 'custom') return tickerPage.custom;
  if (!app.similarConfig) return [];
  const group = app.similarConfig.groups.filter(g => g.id === tickerPage.group)[0] || app.similarConfig.groups[0];
  return group.metrics;
}

function similarGroupTitle(): { en: string; ru: string } {
  const group = app.similarConfig ? app.similarConfig.groups.filter(g => g.id === tickerPage.group)[0] : undefined;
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
  const s = app.store;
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
  const s = app.store;
  const inFeed = !!(s && s.keyIndex.has(ticker));
  return embedState({ feed: state.loading ? 'loading' : app.feedFailed ? 'failed' : 'loaded', inFeed });
}

let tickerPosted = '';

function reportEmbed(): void {
  const ticker = tickerPage.ticker;
  if (!EMBED || !ticker) return;
  // the host window follows a company opened from inside the page: the ticker, and its name once the feed has it
  const known = app.store ? app.store.keyIndex.get(ticker) : undefined;
  const said = embedTicker(ticker, app.store && known !== undefined ? String(app.store.name[known] ?? '') : '');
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
  const s = app.store;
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
  const config = app.similarConfig;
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
  const s = app.store;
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
  const s = app.store;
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
  const metrics = (app.store && app.store.raw[index].metrics) || {};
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
  const s = app.store;
  const universe = screenerUniverse();
  const index = ticker && s ? s.keyIndex.get(ticker) : undefined;
  if (!ticker || !universe || index === undefined) return '';
  if (!app.similarConfig) return '';
  const preset = filterFromX(universe.rows[index], similarMetrics(), { group: tickerPage.group, tolerance: app.similarConfig.tolerance, groupTitle: similarGroupTitle(), taken: takenIds() });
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
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && tickerPage.ticker && !app.guideOpen && !closeZoom()) closeTickerPage(); });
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
  const s = app.store;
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
  const s = app.store;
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
  const raw = app.store ? app.store.raw[id] ?? null : null;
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
  const s = app.store;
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
  const implied = impliedGrowthOfFeed(feed, numberOrNull(app.store ? app.store.raw[id].metrics.marketCap : null), fields.wacc, fields.terminalGrowth);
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
  const s = app.store;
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
  const names = signalNames(scr.base.concat(scr.repoOwn), app.scoringConfig);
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
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && signalsView.open && !tickerPage.ticker && !app.guideOpen) setSignalsOpen(false); });
}
const SECTORS_LOOKBACKS_PLACEHOLDER = ['1Q', '1Y', '2Y', '3Y', '5Y', '10Y']; // chips shown before the document is loaded; afterwards doc.config.lookbacks

// number formats of the page
function secPe(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(1); }
function secRatio(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(2); }
function secPct(v: number | null | undefined): string { return v == null ? DASH : Math.round(v) + '%'; }
function secSigned(v: number | null | undefined): string { return v == null ? DASH : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
function secCoverage(v: number): string { return String(Math.floor(v * 1000 + 1e-6) / 10); }
function secGain(v: number | null | undefined): string { return v == null || v === 0 ? '' : v > 0 ? 'tp-good' : 'tp-bad'; }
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
    if (event.key !== 'Escape' || app.guideOpen || tickerPage.ticker) return;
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
  [app.exchangeDd, app.sectorDd, app.columnsDd].forEach(dd => dd?.relabel());
  syncSearchInput();
  app.filtersSig = ''; // the exchange and sector summaries are texts of the current language
  applyTheme(); // the theme button's title is a text of the current language
}

function switchLanguage(locale: string): void {
  setLocale(locale);
  screener.languageChanged();
  app.catalogTypeCache = null; // the shown texts of the text columns changed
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
  app.ruleValues = parseRules(lsGetJson(SCORE_SETTINGS_KEY, {}), null);
  app.buyRules = buyConfigOf(app.ruleValues);
  labelRules(app.buyRules);
}

/** New rules: saved, then every row, score, preset, count and the open ticker page are computed again; the table and the window keep their place */
function setRules(next: RuleValues): void {
  if (JSON.stringify(next) === JSON.stringify(app.ruleValues)) return;
  app.ruleValues = next;
  if (Object.keys(next).length) lsSet(SCORE_SETTINGS_KEY, JSON.stringify(next));
  else lsRemove(SCORE_SETTINGS_KEY);
  app.buyRules = buyConfigOf(next);
  labelRules(app.buyRules);
  if (app.baseScoringConfig) app.scoringConfig = scoringConfigOf(app.baseScoringConfig, next);
  if (app.settingsOpen) syncSettings(el.settingsBody, ruleBlocks(app.baseScoringConfig), app.ruleValues);
  screener.rulesChanged();
  app.screenUniverse = null;
  if (app.store) rebuildStore();
  renderGuide();
}

function renderSettings(): void {
  el.settingsPanel.hidden = !app.settingsOpen;
  if (app.settingsOpen) el.settingsBody.innerHTML = settingsHtml(ruleBlocks(app.baseScoringConfig), app.ruleValues, ruleTools);
}

function setSettingsOpen(open: boolean): void {
  app.settingsOpen = open;
  el.settingsBtn.setAttribute('aria-expanded', String(open));
  renderSettings();
  if (open) el.settingsClose.focus({ preventScroll: true });
  else focusOpener(el.settingsBtn);
}

function bindSettingsEvents(): void {
  el.settingsBtn.addEventListener('click', () => setSettingsOpen(!app.settingsOpen));
  el.settingsClose.addEventListener('click', () => setSettingsOpen(false));
  el.settingsPanel.addEventListener('click', (event: any) => { if (event.target === el.settingsPanel) setSettingsOpen(false); });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && app.settingsOpen) setSettingsOpen(false); });
  el.settingsBody.addEventListener('change', (event: any) => {
    const blocks = ruleBlocks(app.baseScoringConfig);
    const id = event.target.dataset ? event.target.dataset.rule : undefined;
    const field = blocks.reduce((all: RuleField[], b) => all.concat(blockFields(b)), []).filter(f => f.id === id)[0];
    if (!field) return;
    const next = withRule(app.ruleValues, app.baseScoringConfig, field.id, readRule(field, event.target));
    syncSettings(el.settingsBody, blocks, next); // an unreadable number goes back to the saved one
    setTimeout(() => setRules(next), 0); // the window shows the change before the rows are computed again
  });
  el.settingsBody.addEventListener('click', (event: any) => {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-rule-reset]') : null;
    const block = button ? ruleBlocks(app.baseScoringConfig).filter(b => b.id === button.dataset.ruleReset)[0] : undefined;
    if (block) setRules(withoutBlock(app.ruleValues, block));
  });
}

function renderGuide(): void {
  el.guidePanel.hidden = !app.guideOpen;
  if (!app.guideOpen) return;
  const query = String(el.guideSearch.value || '').trim().toLowerCase();
  const hit = (text: string) => !query || text.toLowerCase().includes(query);
  const sections = GUIDE_SECTIONS.filter(key => hit(`${t(`guide.s.${key}.title`)} ${t(`guide.s.${key}.body`)}`))
    .map(key => `<section class="guide-section" data-section="${key}"><h3>${escapeHtml(t(`guide.s.${key}.title`))}</h3>${paragraphs(t(`guide.s.${key}.body`))}</section>`).join('') + settingsGuideHtml(ruleBlocks(app.baseScoringConfig), ruleTools, hit);
  const groups = groupMetrics(REGISTRY.metrics.filter(m => m.appliesTo.indexOf('stock') >= 0)).map(group => { // stock metrics only: ETFs are in the hub
    const metrics = group.metrics.filter(m => hit([m.id, m.name.en, m.name.ru, pick(m.short), pick(m.guide), m.formula].join(' ')));
    return metrics.length ? `<section class="guide-group" data-group="${group.id}"><h3>${escapeHtml(pick(group.title))} <span class="scr-muted">${metrics.length}</span></h3>${metrics.map(guideMetricHtml).join('')}</section>` : '';
  }).join('');
  el.guideBody.innerHTML = sections || groups
    ? `${sections ? `<h2 class="guide-h2">${escapeHtml(t('guide.sections'))}</h2>${sections}` : ''}${groups ? `<h2 class="guide-h2">${escapeHtml(t('guide.metrics'))}</h2>${groups}` : ''}`
    : `<p class="scr-muted">${escapeHtml(t('guide.empty'))}</p>`;
}

function setGuideOpen(open: boolean): void {
  app.guideOpen = open;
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
  el.guideBtn.addEventListener('click', () => setGuideOpen(!app.guideOpen));
  el.guideClose.addEventListener('click', () => setGuideOpen(false));
  el.guidePanel.addEventListener('click', (event: any) => { if (event.target === el.guidePanel) setGuideOpen(false); });
  el.guideSearch.addEventListener('input', () => renderGuide());
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && app.guideOpen) setGuideOpen(false); });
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
  void loadCatalog().then(() => { if (app.membersFilter) void loadSectors(); }).catch(error => {
    const message = error instanceof Error ? error.message : String(error);
    state.loading = false;
    app.feedFailed = !app.store;
    reportEmbed();
    app.busyCount = 0;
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
Object.defineProperty(window, 'store', { get: () => app.store });
// scoring hooks (plan stage 5)
Object.assign(window, { scoringText, scoringSortArray, sortIds });
// signals hooks (plan stage 8)
Object.assign(window, { signalsView, setSignalsOpen, renderSignals });
// sectors page hooks (sector P/E plan step 4, stocks-sectors-uitest.ts)
Object.assign(window, { sectorsView, setSectorsOpen, setSectorsZoom, renderSectors, openMembersInTable, clearMembersFilter });
Object.defineProperty(window, 'membersFilter', { get: () => app.membersFilter });
Object.defineProperty(window, 'membersSet', { get: () => app.membersSet });
Object.defineProperty(window, 'scoringConfig', { get: () => app.scoringConfig });
Object.defineProperty(window, 'scoringResult', { get: () => app.scoringResult });
Object.defineProperty(window, 'scoresApplied', { get: () => app.scoresApplied }); // scores.json used for this store version (perf plan stage 2)
