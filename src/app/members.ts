/// <reference types="bun" />
/**
 * @file The members filter: the table narrowed to one group of the Sectors page
 */
import { t } from '../core/i18n';
import { withoutOldDefault } from '../core/columns/sets';
import { columnsAfterClose, membersTickers, parseMembersFilter, presetHidden } from '../core/sectors';
import { VIEW_FILTERS_KEY, MEMBERS_FILTER_KEY } from './constants';
import { app, el, state, sectorsView } from './state';
import { late } from './late';
import { lsSet, lsRemove, lsGetJson, secName } from './helpers';
import { renderBusy, maybeLoadMoreRows } from './feed';
import { menuColumns, membersSig } from './catalog';
import { persistViewFilters, persistSiteState } from './persistence';
import { saveActiveTabQuery } from './rows';
import { applySortForTab } from './tabs';

function membersPreset(): string[] {
  return presetHidden(menuColumns().map(col => col.key), menuColumns().filter(col => col.locked).map(col => col.key));
}

export function restoreMembersFilter(): void {
  app.membersFilter = parseMembersFilter(lsGetJson(MEMBERS_FILTER_KEY, null));
  if (app.membersFilter && (lsGetJson(VIEW_FILTERS_KEY, {}) || {}).allShown !== true) app.membersFilter = { ...app.membersFilter, colsBefore: withoutOldDefault(app.membersFilter.colsBefore) };
  renderMembersChip();
}

export function renderMembersChip(): void {
  el.membersChip.hidden = !app.membersFilter;
  if (!app.membersFilter) return;
  const doc = sectorsView.doc;
  const name = doc && (doc.sectors[app.membersFilter.group] || doc.indexes[app.membersFilter.group]) ? secName(doc, app.membersFilter.group) : app.membersFilter.group;
  el.membersChipName.textContent = name;
  el.membersChip.classList.toggle('is-off', !app.membersSet && ['missing', 'failed', 'unknown', 'ready'].indexOf(sectorsView.status) >= 0);
  const tip = app.membersSet ? t('members.tip', { name, count: app.membersSet.size }) : t('members.off.tip');
  el.membersChip.title = tip;
  el.membersChip.setAttribute('aria-label', tip);
}

export function syncMembersFilter(): void {
  const before = membersSig();
  const tickers = app.membersFilter ? membersTickers(sectorsView.doc, app.membersFilter.group) : null;
  app.membersSet = tickers ? new Set(tickers) : null;
  renderMembersChip();
  if (membersSig() !== before) renderBusy();
}

export function openMembersInTable(id: string): void {
  const tickers = membersTickers(sectorsView.doc, id);
  if (!tickers) return;
  const before = app.membersFilter ? app.membersFilter.colsBefore : Array.from(state.hiddenCols);
  app.membersFilter = { group: id, colsBefore: before };
  lsSet(MEMBERS_FILTER_KEY, JSON.stringify(app.membersFilter));
  state.hiddenCols = new Set(membersPreset());
  persistViewFilters();
  if (state.activeTab !== 'All') { saveActiveTabQuery(); state.activeTab = 'All'; applySortForTab('All'); persistSiteState(); }
  if (sectorsView.zoom) late.setSectorsZoom(null);
  late.setSectorsOpen(false);
  syncMembersFilter();
  renderBusy(true, maybeLoadMoreRows);
}

export function clearMembersFilter(): void {
  if (!app.membersFilter) return;
  dropMembersFilter();
  renderBusy();
}

/** Takes the Members filter out without a render */
export function dropMembersFilter(): void {
  if (!app.membersFilter) return;
  const valid = new Set(menuColumns().filter(col => !col.locked).map(col => col.key));
  state.hiddenCols = new Set(columnsAfterClose(Array.from(state.hiddenCols), membersPreset(), app.membersFilter.colsBefore).filter(key => valid.has(key)));
  app.membersFilter = null;
  app.membersSet = null;
  lsRemove(MEMBERS_FILTER_KEY);
  persistViewFilters();
  renderMembersChip();
}
