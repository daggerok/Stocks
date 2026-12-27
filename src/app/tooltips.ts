/// <reference types="bun" />
/**
 * @file The tooltip of the whole page and the suggestions under the main search
 */
import { KEYS_ATTR } from '../core/focus/keys';
import { app, el, state, collator } from './state';
import { late } from './late';
import { escapeHtml, L } from './helpers';
import { SearchTerm, parseSearchTerms } from './feed';
import { isCatalogTab } from './catalog';
import { setCurrentQuery, updateSearchClearBtn } from './rows';
import { applyExchangeSelection, applySectorSelection } from './filters';

// ---- one custom tooltip for the whole app (top layer) -------------------------

/**
 * Replaces native `title` tooltips (which the layout can neither style nor keep
 * above popovers) with a single fixed element appended to <body> and sitting at
 * the highest z-index. Works by delegation, so rows and headers that re-render
 * need no wiring: on first hover or keyboard focus a `title` moves to `data-tip`
 * (and becomes the aria-label of an icon-only control). Shown after a short
 * hover delay, on a press and hold on a touch screen (a normal tap is never
 * held back) or immediately on keyboard focus, flipped above the element when
 * there is no room below, clamped to the viewport, hidden on Esc, scroll or press.
 */
export function initTooltips(): void {
  const tip = document.createElement('div');
  tip.id = 'hub-tooltip';
  tip.className = 'hub-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let current: any = null;
  let timer: any = 0;
  let pointerX = 0;
  let byHold = false; // shown by a press and hold: stays when the finger is lifted, until the next tap or a scroll

  const textOf = (node: any): string => {
    const title = node.getAttribute('title');
    if (title) {
      node.setAttribute('data-tip', title);
      node.removeAttribute('title');
      if (!node.hasAttribute('aria-label') && !(node.textContent || '').trim()) node.setAttribute('aria-label', title);
    }
    return node.getAttribute('data-tip') || '';
  };
  const targetOf = (node: any): any => (node && typeof node.closest === 'function' ? node.closest('[title], [data-tip]') : null);

  function hide(): void {
    clearTimeout(timer);
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    byHold = false;
    tip.classList.remove('is-open');
  }

  function show(node: any): void {
    const text = textOf(node);
    if (!text || !document.contains(node)) { hide(); return; }
    current = node;
    node.setAttribute('aria-describedby', 'hub-tooltip');
    // "head, empty line, lines": the head is bold (tipText); any other text is shown as it is
    const cut = text.indexOf('\n\n');
    tip.textContent = cut > 0 ? text.slice(cut + 1) : text;
    if (cut > 0) { const head = document.createElement('strong'); head.textContent = text.slice(0, cut); tip.prepend(head); }
    tip.style.left = '0px';
    tip.style.top = '0px';
    const rect = node.getBoundingClientRect();
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const anchor = rect.width > 240 && pointerX >= rect.left && pointerX <= rect.right ? pointerX : rect.left + rect.width / 2;
    const left = Math.max(8, Math.min(anchor - width / 2, window.innerWidth - width - 8));
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    tip.classList.add('is-open');
  }

  document.addEventListener('pointerover', (event: any) => {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    const node = targetOf(event.target);
    if (node === current && tip.classList.contains('is-open')) return;
    hide();
    if (node) { textOf(node); timer = setTimeout(() => show(node), 350); }
  });
  document.addEventListener('pointerout', (event: any) => {
    if (byHold) return;
    if (current && !current.contains(event.relatedTarget)) hide();
    else if (!current) clearTimeout(timer);
  });
  document.addEventListener('focusin', (event: any) => {
    const node = targetOf(event.target);
    if (node && document.documentElement.hasAttribute(KEYS_ATTR)) { hide(); show(node); } // the focus a click leaves behind shows nothing
  });
  document.addEventListener('focusout', () => { if (!byHold) hide(); });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape') hide(); });
  // Touch: press and hold shows the tooltip, a tap works at once as before; only the click that ends a hold is swallowed
  let holdX = 0;
  let holdY = 0;
  let held = false;
  document.addEventListener('pointerdown', (event: any) => {
    hide();
    held = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const node = targetOf(event.target);
    if (!node || (event.target.matches && event.target.matches('input:not([type=checkbox]), textarea, select'))) return; // a hold on a field selects its text
    holdX = pointerX = event.clientX;
    holdY = event.clientY;
    timer = setTimeout(() => { held = true; show(node); byHold = true; }, 500);
  });
  document.addEventListener('pointermove', (event: any) => {
    if (event.pointerType === 'touch' && !held && Math.hypot(event.clientX - holdX, event.clientY - holdY) > 10) clearTimeout(timer);
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, (event: any) => { if (event.pointerType === 'touch') clearTimeout(timer); }));
  document.addEventListener('contextmenu', event => { if (held) event.preventDefault(); });
  document.addEventListener('click', event => {
    if (!held) return;
    held = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  // A scroll hides an open tooltip but must not cancel one still waiting for its hover delay (layout code scrolls on its own).
  window.addEventListener('scroll', () => { if (tip.classList.contains('is-open')) hide(); }, { passive: true, capture: true });
  window.addEventListener('resize', hide);
}

// ---- facet suggestions under the main search input ---------------------------

type Suggestion = { kind: 'exchange' | 'sector'; id: string; label: string; count: number; selected: boolean };

/**
 * While the user types a word in the catalog search, offers the matching
 * exchange and sector values (with stock counts). Picking one adds it to the
 * same selection the checkbox dropdowns edit (or selects only it while nothing
 * is filtered yet; Shift+Enter or the "Only" button always means only it) and
 * removes the typed word. Down/Up move (nothing is active until then, so plain
 * typing and Enter are untouched), Enter picks, Esc closes.
 */
export function initSearchSuggest(): void {
  const input = el.searchInput;
  const panel = el.searchSuggest;
  let items: Suggestion[] = [];
  let term: SearchTerm | null = null;
  let active = -1;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'search-suggest');
  input.setAttribute('aria-expanded', 'false');

  const isOpen = () => !panel.hidden;
  function close(): void {
    items = [];
    active = -1;
    panel.hidden = true;
    panel.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function paint(): void {
    panel.innerHTML = items.map((item, i) => `
      <div class="dd-opt${i === active ? ' is-active' : ''}" role="option" id="sg-o${i}" data-i="${i}" aria-selected="${item.selected}">
        <span class="sg-kind sg-${item.kind}">${escapeHtml(item.kind === 'exchange' ? L('Exchange') : L('Sector'))}</span>
        <span class="dd-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
        <span class="dd-num" title="${escapeHtml(L('stocks'))}">${item.count}</span>
        <button type="button" class="dd-only" data-only tabindex="-1" aria-label="${escapeHtml(L('Only {name}', { name: item.label }))}">${escapeHtml(L('Only'))}</button>
      </div>`).join('') + `<div class="sg-hint">${escapeHtml(L('Enter adds to the selection, Shift+Enter shows only this'))}</div>`;
    if (active >= 0) input.setAttribute('aria-activedescendant', `sg-o${active}`);
    else input.removeAttribute('aria-activedescendant');
  }

  function update(): void {
    close();
    if (!isCatalogTab(state.activeTab) || !app.store || document.activeElement !== input) return;
    const terms = parseSearchTerms(input.value);
    const last = terms[terms.length - 1];
    if (!last || last.end !== input.value.trimEnd().length) return; // only the word being typed
    if (last.field && last.field !== 'exchange' && last.field !== 'sector') return;
    const needle = last.value;
    const rank = (label: string) => (label.toLowerCase().startsWith(needle) ? 0 : 1);
    const pool: Suggestion[] = [];
    if (!last.field || last.field === 'exchange') app.exchangeItems.filter(item => item.id).forEach(item => pool.push({ kind: 'exchange', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    if (!last.field || last.field === 'sector') app.sectorItems.filter(item => item.id).forEach(item => pool.push({ kind: 'sector', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    const matched = pool.filter(item => item.label.toLowerCase().includes(needle));
    const pick = (kind: string) => matched.filter(item => item.kind === kind).sort((a, b) => rank(a.label) - rank(b.label) || b.count - a.count || collator.compare(a.label, b.label)).slice(0, 5);
    items = [...pick('exchange'), ...pick('sector')];
    if (!items.length) return;
    term = last;
    paint();
    late.sizeSearchPanel(panel);
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  function choose(index: number, only: boolean): void {
    const item = items[index];
    if (!item || !term) return;
    const kindItems = item.kind === 'exchange' ? app.exchangeItems : app.sectorItems;
    const current = new Set(kindItems.filter(entry => entry.selected).map(entry => entry.id));
    const everything = current.size === kindItems.length;
    const next = only || everything ? new Set([item.id]) : new Set(Array.from(current).concat(item.id));
    const value = input.value;
    input.value = `${value.slice(0, term.start)}${value.slice(term.end)}`.replace(/\s{2,}/g, ' ').trimStart();
    setCurrentQuery(input.value.trim());
    updateSearchClearBtn();
    close();
    if (item.kind === 'exchange') applyExchangeSelection(next);
    else applySectorSelection(next);
    app.exchangeDd?.refresh();
    app.sectorDd?.refresh();
    input.focus();
  }

  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', () => close());
  input.addEventListener('keydown', (event: any) => {
    if (!isOpen()) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % items.length; paint(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = active <= 0 ? items.length - 1 : active - 1; paint(); }
    else if (event.key === 'Enter' && active >= 0) { event.preventDefault(); choose(active, event.shiftKey); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') close();
  });
  panel.addEventListener('mousedown', (event: any) => event.preventDefault()); // keep focus in the input
  panel.addEventListener('pointermove', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row && Number(row.dataset.i) !== active) { active = Number(row.dataset.i); paint(); }
  });
  panel.addEventListener('click', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row) choose(Number(row.dataset.i), Boolean(event.target.closest('[data-only]')));
  });
  el.searchClearBtn.addEventListener('click', close);
}
