/// <reference types="bun" />
/**
 * @file The subtitle and the header summary
 */
import { REMOTE_BASE } from './constants';
import { app, el, state, collator } from './state';
import { escapeHtml, L } from './helpers';
import { API_MODE, selectedKeys } from './feed';
import { nonBlacklistedIds, tabLabel } from './catalog';
import { activateStock } from './selection';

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
  if (keys.length > 0 && app.store) {
    const everyone = nonBlacklistedIds();
    if (everyone.length === keys.length && everyone.every(id => state.selected.has(app.store ? app.store.ticker[id] : ''))) {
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
  const generated = app.generatedAt ? new Date(app.generatedAt).toLocaleString() : '';
  const total = app.store ? app.store.n : 0;
  const where = API_MODE === 'remote' || app.usingRemote ? L('read from GitHub Pages ({url})', { url: REMOTE_BASE }) : L('read from ./api/stocks/ next to this page, falling back to GitHub Pages when the folder is missing');
  el.subtitle.innerHTML = `
    <span class="block sm:inline">${escapeHtml(contextText)}${selectionItem}</span>
    <span class="block sm:inline">· ${escapeHtml(L('{count} stocks', { count: total.toLocaleString('en-US') }))}${generated ? ` · ${escapeHtml(L('feed updated {date}', { date: generated }))}` : ''}. ${escapeHtml(L('Data: static feed, {where}, generated from SEC EDGAR XBRL filings and Yahoo Finance. Independent, unofficial tool; not affiliated with any exchange or issuer.', { where }))}</span>
  `;
  el.subtitle.querySelectorAll('a[data-activate-stock]').forEach((link: any) => {
    link.addEventListener('click', () => activateStock(link.dataset.activateStock || ''));
  });
}

export function renderSubtitle(text?: string): void {
  renderSubtitleDetails(text);
  renderHeaderSummary(el.subtitle, selectedKeys(), state.activeKey, activateStock);
}
