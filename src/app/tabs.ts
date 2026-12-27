/// <reference types="bun" />
/**
 * @file The navigation tabs, their counts and the sort of each tab
 */
import { ActiveTab, TabInfo, DETAIL_TABS } from './constants';
import { el, state, metaCache } from './state';
import { late } from './late';
import { L } from './helpers';
import { selectedKeys } from './feed';
import { getActiveStock, isCatalogTab, nonBlacklistedIds, allCatalogColumns } from './catalog';
import { persistTabSorts } from './persistence';
import { syncSearchInput, dividendRows } from './rows';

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

export function ensureValidTab(): void {
  if (state.loading && state.selected.size > 0) return; // restored tab waits for the feed
  if (!getAllTabIds().includes(state.activeTab)) {
    state.activeTab = 'All';
    applySortForTab(state.activeTab);
  }
}

export function applyRestoredTab(): void {
  if (state.loading && state.selected.size > 0) { syncSearchInput(); return; }
  if (!getAllTabIds().includes(state.activeTab)) state.activeTab = 'All';
  applySortForTab(state.activeTab);
  syncSearchInput();
}

export function renderTabs(): void {
  late.renderTabButtons(el.tabsBar, getTabs(), true);
  late.renderTabButtons(el.selectedTabsBar, getSelectedTabs(), false);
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

export function applySortForTab(tab: ActiveTab): void {
  const remembered = state.sortByTab[tab];
  // a stored catalog sort on a column that no longer exists falls back to the default
  if (remembered && (!isCatalogTab(tab) || allCatalogColumns().some(col => col.key === remembered.key))) {
    state.sortKey = remembered.key;
    state.sortDir = remembered.dir;
    return;
  }
  applyDefaultSortForTab(tab);
}

export function rememberSortForCurrentTab(): void {
  state.sortByTab[state.activeTab] = { key: state.sortKey, dir: state.sortDir };
  persistTabSorts();
}
