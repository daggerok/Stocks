/// <reference types="bun" />
/**
 * @file The search text of a tab and the filtering and sorting of plain rows
 */
import { numberOrNull } from '../core/screener-ui';
import { DASH } from './constants';
import { el, state } from './state';
import { late } from './late';
import { escapeHtml, normalizeSearchText, L, gridTipText } from './helpers';
import { isCatalogTab, tabLabel } from './catalog';
import { persistSearches } from './persistence';

export function currentQuery(): string {
  return state.queryByTab[state.activeTab] || '';
}

export function setCurrentQuery(value: string): void {
  if (value) state.queryByTab[state.activeTab] = value;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

export function saveActiveTabQuery(): void {
  const query = (el.searchInput.value || '').trim();
  if (query) state.queryByTab[state.activeTab] = query;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

export function updateSearchClearBtn(): void {
  el.searchClearBtn.classList.toggle('hidden', !el.searchInput.value);
}

export function syncSearchInput(): void {
  const query = currentQuery();
  if (document.activeElement !== el.searchInput && el.searchInput.value !== query) {
    el.searchInput.value = query;
  }
  late.syncSearchPlaceholder(isCatalogTab(state.activeTab) ? '' : tabLabel(state.activeTab));
  updateSearchClearBtn();
}

export function filterRows(rows: any[]): any[] {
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
export function sortRows(rows: any[]): any[] {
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

export function sortHeader(label: string, key: string, numeric = false, extraClass = '', badge = '', tip = ''): string {
  const active = state.sortKey === key;
  const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
  const align = numeric ? ' text-right' : '';
  const tooltip = tip || gridTipText(label);
  return `<th class="py-3.5 px-4${align}${extraClass ? ' ' + extraClass : ''}" title="${escapeHtml(tooltip)}"><div class="flex items-center gap-1.5${numeric ? ' justify-end' : ''}"><button data-sort="${escapeHtml(key)}" title="${escapeHtml(tooltip)}" class="uppercase tracking-wider hover:text-blue-600 dark:hover:text-blue-400 focus:outline-hidden focus-visible:text-blue-600 dark:focus-visible:text-blue-400">${escapeHtml(label)}${arrow}</button>${badge}</div></th>`;
}

export function dividendRows(meta: any): Array<{ raw: any[]; cells: string[] }> {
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
