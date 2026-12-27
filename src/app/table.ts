/// <reference types="bun" />
/**
 * @file The catalog table, the redraw of the page and the column filter controls
 */
import { countFilters } from '../core/clear-filters/count';
import { FILTER_DEBOUNCE_MS } from './constants';
import { CatalogColumn } from './columns';
import { app, el, state, ViewAnchor, filterTimers } from './state';
import { escapeHtml, L, columnTipText, setStatus, fitTableHeight } from './helpers';
import { withBusy, renderBusy, selectedKeys, renderStaticLoadSentinel } from './feed';
import { screener, scr } from './screener';
import {
  isCatalogTab, catalogQuery, hiddenExchangesSig, hiddenSectorsSig, hiddenColsSig, BASE_FILTER_COLUMNS, allCatalogColumns, catalogFilterColumns, detectedCatalogType,
  filterExpressionFor, catalogColumnType, catalogFilterSig, catalogBaseline, catalogIds, isDetailTab, detailTabKey,
} from './catalog';
import { persistColumnFilters } from './persistence';
import { currentQuery, setCurrentQuery, updateSearchClearBtn, sortHeader } from './rows';
import { ensureValidTab, renderTabs } from './tabs';
import { dropMembersFilter } from './members';
import { renderFilters } from './filters';
import { renderBlacklistPanel } from './selection';
import { renderSubtitle } from './subtitle';
import { typeBadgeHtml, filterRowHtml, indexHeader, useHeader, bindSortHeaders, bindSelectAllCheckbox, visibleCols, catalogColspan, currentFilterScope } from './cells';
import {
  catalogWindowHtml, measureCatalogRowHeight, catalogWindowRows, catalogWindowFrom, catalogAnchorIndex, catalogAnchorTop, applyCatalogColumnWidths,
  rememberCatalogColumnWidths,
} from './table-window';
import { captureViewAnchor, restoreViewAnchor, applySavedView } from './view';
import { renderDetailTable } from './grids';
import { renderTableActions } from './actions';

// =========================================================================
// 7. Table rendering, sorting & tooltips
// =========================================================================

export function render(keepRows = true): void {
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
  app.lastRenderedTab = state.activeTab;
}

let suppressTableAnimation = false;

function animateTableUpdate(): void {
  if (suppressTableAnimation) return;
  el.tableBody.classList.remove('table-content-enter');
  void el.tableBody.offsetWidth; // reflow to restart the animation
  el.tableBody.classList.add('table-content-enter');
}

/** `anchor`: the view render() keeps; a new list mounts its window around the anchor row at once (one mount per render, not a second one in restoreViewAnchor). */
function renderCatalogTable(anchor: ViewAnchor | null = null): void {
  const ids = catalogIds();
  app.catalogVisibleIds = ids;
  const cols = visibleCols();
  const sig = [state.activeTab, state.sortKey, state.sortDir, catalogQuery(), hiddenSectorsSig(), hiddenExchangesSig(), hiddenColsSig(), state.hideStale, state.staleDays, app.store ? app.store.version : 0, app.blacklistVersion, catalogFilterSig(), screener.sig(), scr.type].join('|');
  const fresh = sig !== app.catalogChunkSig;
  if (fresh) {
    app.catalogChunkSig = sig;
    app.catalogRenderedFrom = 0;
    app.catalogRenderedCount = catalogWindowRows();
  }
  if (anchor) {
    // a new list puts the window around the anchor row, so the scroll that brings the row back does not move the window again
    const at = catalogAnchorIndex(anchor);
    if (at >= 0 && (fresh || at < app.catalogRenderedFrom || at >= Math.min(ids.length, app.catalogRenderedCount))) {
      app.catalogRenderedFrom = catalogWindowFrom(catalogAnchorTop(anchor, at));
      app.catalogRenderedCount = app.catalogRenderedFrom + catalogWindowRows();
    }
  }
  const mounted = Math.min(ids.length, app.catalogRenderedCount);
  const mountedFrom = Math.min(app.catalogRenderedFrom, mounted);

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
    const message = !app.store || (app.store.n === 0 && state.loading)
      ? L('Loading the stock catalog…')
      : app.store.n === 0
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
export function patchSelectionInPlace(key: string): boolean {
  if (!isCatalogTab(state.activeTab) || state.activeTab === 'watchlist' || !app.store) return false;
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
    const keys = app.store.ticker;
    useAll.checked = app.catalogVisibleIds.length > 0 && app.catalogVisibleIds.every(id => state.selected.has(keys[id]));
  }
  renderTabs();
  renderCatalogStatus(app.catalogVisibleIds);
  renderSubtitle();
  return true;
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

/** Everything that narrows the shown table: what the pill counts and clearShownFilters() takes out */
function renderClearFilters(): void {
  const scope = currentFilterScope();
  const n = countFilters({
    catalog: isCatalogTab(state.activeTab),
    columns: scope ? activeFilterCount(scope) : 0,
    search: currentQuery(),
    chips: Object.keys(scr.chips).length,
    members: app.membersFilter !== null,
  });
  app.clearFiltersPill?.update(n, L('Clear Filters'), L('Clear all {n} filters', { n }));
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

function setFilter(scope: string, key: string, value: string, busy = false): void {
  const next = { ...(state.filters[scope] || {}) };
  if (value.trim() === '') delete next[key];
  else next[key] = value;
  state.filters[scope] = next;
  persistColumnFilters();
  rerenderKeepingFilterFocus(busy);
}

/** Typing applies the filter after a short pause (FILTER_DEBOUNCE_MS), also when the input loses focus meanwhile; Enter applies it at once (a re-render on blur-sm would swallow the click on a header). */
export function scheduleFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) clearTimeout(pending);
  filterTimers.set(id, setTimeout(() => { filterTimers.delete(id); if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value, true); }, FILTER_DEBOUNCE_MS));
}

export function flushFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) { clearTimeout(pending); filterTimers.delete(id); }
  if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value);
}

/** Column filters of the shown table and the tab's search; on a catalog tab the screener chips and the Members filter too.
 * Own presets and edits, sort, exchanges, sectors, hide stale and the selection stay */
export function clearShownFilters(): void {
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
