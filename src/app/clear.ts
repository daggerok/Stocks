/// <reference types="bun" />
/**
 * @file The Clear dialog: what can be reset and how
 */
import { parseChoices } from '../core/sectors';
import {
  SCORE_SETTINGS_KEY, SELECTED_KEY, BLACKLIST_KEY, CLEAR_CHOICES_KEY, ACTIVE_KEY, FILTERS_KEY, SORTS_KEY, SITE_STATE_KEY, VIEW_FILTERS_KEY, COLUMN_FILTERS_KEY,
  COLUMN_TYPES_KEY, SHOW_FILTERS_KEY, STICKY_RANK_KEY, SCREENER_KEYS, SECTORS_VIEW_KEY, SECTORS_COLORS_KEY, MEMBERS_FILTER_KEY, COLUMN_SETS_KEY, TICKER_PAGE_KEY,
  DEFAULT_STALE_DAYS, VIEW_KEY,
} from './constants';
import { app, el, state, settledViewTabs, restoringViewTabs, filterTimers, tickerPage, sectorsView } from './state';
import { lsSet, lsRemove, lsGetJson, escapeHtml, L } from './helpers';
import { renderBusy } from './feed';
import { screener } from './screener';
import { persistViewFilters } from './persistence';
import { syncSearchInput } from './rows';
import { applySortForTab } from './tabs';
import { clearMembersFilter } from './members';
import { restoreTickerPageChoices } from './ticker-embed';
import { renderTickerPage } from './ticker-page';
import { renderSectors, renderSectorsZoom } from './sectors';
import { setRules } from './settings';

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
export function applyClear(ids: Set<string>): void {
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
export function clearSelectionAndSearch(): void {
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
