/// <reference types="bun" />
/**
 * @file What is saved in this browser and how it is read back
 */
import { withoutOldDefault } from '../core/columns/sets';
import { renameBuyIds } from '../core/scoring/buy-criteria';
import {
  SortDirection, SELECTED_KEY, BLACKLIST_KEY, ACTIVE_KEY, FILTERS_KEY, SORTS_KEY, SITE_STATE_KEY, VIEW_FILTERS_KEY, COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY,
  SHOW_FILTERS_KEY, STICKY_RANK_KEY, SCREENER_KEYS, SIMILAR_KEY, COLUMN_SETS_KEY,
} from './constants';
import { ColType, ALL_COL_TYPES } from '../filter-engine';
import { state } from './state';
import { lsGet, lsSet, lsRemove, lsGetJson } from './helpers';
import { menuColumns } from './catalog';

// =========================================================================
// 12. State persistence (every storage access is wrapped in try/catch)
// =========================================================================

export function persistSelection(): void {
  lsSet(SELECTED_KEY, JSON.stringify(Array.from(state.selected)));
  if (state.activeKey) lsSet(ACTIVE_KEY, state.activeKey);
  else lsRemove(ACTIVE_KEY);
}

export function persistBlacklist(): void {
  lsSet(BLACKLIST_KEY, JSON.stringify(Array.from(state.blacklist)));
}

export function persistViewFilters(): void {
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

export function persistColumnFilters(): void {
  const clean: Record<string, Record<string, string>> = {};
  Object.keys(state.filters).forEach(scope => {
    const map = state.filters[scope] || {};
    const keys = Object.keys(map).filter(key => typeof map[key] === 'string' && map[key].trim() !== '');
    if (keys.length) clean[scope] = Object.fromEntries(keys.map(key => [key, map[key]]));
  });
  if (Object.keys(clean).length) lsSet(COLUMN_FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_FILTERS_KEY);
}

export function persistColumnTypes(): void {
  const clean: Record<string, Record<string, ColType>> = {};
  Object.keys(state.typeOverrides).forEach(scope => { if (Object.keys(state.typeOverrides[scope] || {}).length) clean[scope] = state.typeOverrides[scope]; });
  if (Object.keys(clean).length) lsSet(COLUMN_TYPES_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_TYPES_KEY);
}

export function persistSearches(): void {
  const clean = cleanFilterMap(state.queryByTab);
  if (Object.keys(clean).length > 0) lsSet(FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(FILTERS_KEY);
}

export function persistSiteState(): void {
  lsSet(SITE_STATE_KEY, JSON.stringify({ activeTab: state.activeTab }));
}

export function persistTabSorts(): void {
  lsSet(SORTS_KEY, JSON.stringify(state.sortByTab));
}

export function restoreTabSorts(): void {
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

export function restoreSelectedStocks(): void {
  state.selected = new Set(stringList(lsGetJson(SELECTED_KEY, [])));
  const savedActive = lsGet(ACTIVE_KEY) || '';
  state.activeKey = savedActive && state.selected.has(savedActive) ? savedActive : (Array.from(state.selected)[0] || null);
}

/** The buy criteria renamed on 2026-12-27 with their window (10 -> 5 years) keep the user's filters, columns, sort, chips and own presets */
export function renameSavedIds(): void {
  [VIEW_FILTERS_KEY, COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY, SORTS_KEY, SIMILAR_KEY, COLUMN_SETS_KEY, SCREENER_KEYS.screener, SCREENER_KEYS.own].forEach(key => {
    const saved = lsGet(key);
    const renamed = saved === null ? null : renameBuyIds(saved);
    if (renamed !== null && renamed !== saved) lsSet(key, renamed);
  });
}

export function restoreBlacklist(): void {
  state.blacklist = new Set(stringList(lsGetJson(BLACKLIST_KEY, [])));
}

export function restoreViewFilters(): void {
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

export function restoreColumnFilters(): void {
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

export function restoreSiteState(): string | null {
  const saved = lsGetJson(SITE_STATE_KEY, null);
  return saved && typeof saved === 'object' && typeof saved.activeTab === 'string' && saved.activeTab ? saved.activeTab : null;
}

export function restoreSearches(): void {
  const saved = lsGetJson(FILTERS_KEY, {});
  state.queryByTab = saved && typeof saved === 'object' && !Array.isArray(saved) ? cleanFilterMap(saved) : {};
}
