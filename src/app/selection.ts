/// <reference types="bun" />
/**
 * @file Selection (Watchlist) and blacklist
 */
import { uiIcon } from '../core/screener-ui';
import { app, el, state, collator, metaCache } from './state';
import { late } from './late';
import { escapeHtml, sanitizeTicker, L, fitTableHeight } from './helpers';
import { renderBusy, selectedKeys, loadMeta, maybeLoadMoreRows } from './feed';
import { nonBlacklistedIds, catalogIds } from './catalog';
import { persistSelection, persistBlacklist } from './persistence';
import { ensureValidTab, renderTabs } from './tabs';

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
export function prefetchActiveMeta(): void {
  const key = state.activeKey;
  if (!key || metaCache.has(key)) return;
  void loadMeta(key).then(meta => { if (meta && state.activeKey === key) renderTabs(); });
}

export function toggleStock(key: string): void {
  if (!app.store || !app.store.keyIndex.has(key)) return;
  if (state.selected.has(key)) {
    state.selected.delete(key);
  } else {
    state.selected.add(key);
    state.activeKey = key;
  }
  updateActiveStockFallback();
  persistSelection();
  if (late.patchSelectionInPlace(key)) prefetchActiveMeta();
  else afterSelectionChange();
  const activeKey = state.activeKey;
  if (activeKey && state.activeTab.startsWith('detail:')) {
    void loadMeta(activeKey).then(meta => {
      if (meta && state.activeKey === activeKey && state.activeTab.startsWith('detail:')) late.render();
    });
  }
}

export function toggleVisibleSelection(selectAll: boolean): void {
  if (!app.store) return;
  catalogIds().forEach(id => {
    const key = app.store ? app.store.ticker[id] : '';
    if (selectAll) state.selected.add(key);
    else state.selected.delete(key);
  });
  afterSelectionChange();
}

/** All Stocks pill checkbox: every non-blacklisted stock, from any tab. */
export function toggleAllStocks(selectAll: boolean): void {
  if (!app.store) return;
  nonBlacklistedIds().forEach(id => {
    const key = app.store ? app.store.ticker[id] : '';
    if (selectAll) state.selected.add(key);
    else state.selected.delete(key);
  });
  afterSelectionChange();
}

export function activateStock(key: string): void {
  if (!key || !state.selected.has(key)) return;
  state.activeKey = key;
  persistSelection();
  late.render();
  maybeLoadMoreRows();
}

export function blacklistTickers(rawTickers: string[]): void {
  if (!app.store) return;
  rawTickers
    .flatMap(raw => String(raw || '').split(/[\s,;]+/))
    .map(sanitizeTicker)
    .filter(Boolean)
    .forEach(ticker => { if (app.store && app.store.keyIndex.has(ticker)) state.blacklist.add(ticker); });
  app.blacklistVersion += 1;
  Array.from(state.selected).forEach(key => { if (state.blacklist.has(key)) state.selected.delete(key); });
  if (state.activeKey && state.blacklist.has(state.activeKey)) state.activeKey = selectedKeys()[0] || null;
  persistBlacklist();
  persistSelection();
  ensureValidTab();
  late.render();
}

export function submitBlacklistInput(): void {
  blacklistTickers([el.blacklistInput.value || '']);
  el.blacklistInput.value = '';
  fitTableHeight();
}

function unblacklistKey(key: string): void {
  state.blacklist.delete(key);
  app.blacklistVersion += 1;
  persistBlacklist();
  late.render();
}

export function clearBlacklist(): void {
  state.blacklist.clear();
  app.blacklistVersion += 1;
  persistBlacklist();
  late.render();
}

export function renderBlacklistPanel(): void {
  el.blacklistChips.innerHTML = '';
  const keys = Array.from(state.blacklist).sort((a, b) => collator.compare(a, b));
  keys.forEach(key => {
    const chip = document.createElement('span');
    chip.className = 'ui-chip is-danger';
    const id = app.store ? app.store.keyIndex.get(key) : undefined;
    chip.title = id !== undefined && app.store ? app.store.name[id] : key;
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
