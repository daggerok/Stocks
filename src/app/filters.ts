/// <reference types="bun" />
/**
 * @file The filters bar: exchanges, sectors, the Columns menu and its sets
 */
import { uiIcon } from '../core/screener-ui';
import {
  groupStates, hiddenForSet, isSetActive, OwnSet, ownSetsFile, parseOwnSets, READY_SETS, removeOwnSet, saveOwnSet, SET_NAME_MAX, shownColumns, toggleGroup,
} from '../core/columns/sets';
import { tipText } from '../core/metrics/tips';
import { DASH, COLUMN_SETS_KEY } from './constants';
import { app, el, state, collator, DropdownItem } from './state';
import { lsSet, lsRemove, lsGetJson, escapeHtml, L, columnTipText } from './helpers';
import { renderBusy } from './feed';
import { hiddenExchangesSig, hiddenSectorsSig, menuColumns } from './catalog';
import { persistViewFilters } from './persistence';

export function applyExchangeSelection(selected: Set<string>): void {
  const known = app.exchangeItems.map(item => item.id);
  state.hiddenExchanges = new Set(known.filter(name => !selected.has(name)));
  persistViewFilters();
  renderBusy();
}

export function applySectorSelection(selected: Set<string>): void {
  state.hiddenSectors = new Set(app.sectorItems.map(item => item.id).filter(name => !selected.has(name)));
  persistViewFilters();
  renderBusy();
}

/** Other columns are shown: one column keeps the place of the table, a set or a group starts it at its first column */
function hideColumns(hidden: string[], fromStart = true): void {
  state.hiddenCols = new Set(hidden);
  persistViewFilters();
  renderBusy(true, fromStart ? () => { el.tableScroll.scrollLeft = 0; } : undefined);
}

export const applyColumnSelection = (selected: Set<string>): void => hideColumns(hiddenForSet(menuColumns(), Array.from(selected)), false);

export const restoreColumnSets = (): void => { app.ownColumnSets = parseOwnSets(lsGetJson(COLUMN_SETS_KEY, null)); };

function keepColumnSets(sets: OwnSet[]): void {
  app.ownColumnSets = sets;
  if (sets.length) lsSet(COLUMN_SETS_KEY, JSON.stringify(ownSetsFile(sets)));
  else lsRemove(COLUMN_SETS_KEY);
}

/** The part of the Columns menu above (phone) or beside (desktop) the list; data-k names a control, so the focus survives a redraw */
export function columnSetsHtml(): string {
  const columns = menuColumns(), hidden = Array.from(state.hiddenCols);
  const names = (shown: string[]): string => columns.filter(c => !c.locked && shown.indexOf(c.key) >= 0).map(c => c.label.slice(c.label.indexOf(' - ') + 3)).join(', ');
  const chip = (k: string, name: string, shown: string[], tip: string, inner = '', cls = ''): string => {
    const on = isSetActive(columns, hidden, shown);
    const button = `<button type="button"${inner ? '' : ` class="ui-chip${cls}"`} data-k="${escapeHtml(k)}" aria-pressed="${on}" title="${escapeHtml(tip)}">${escapeHtml(name)}</button>`;
    return inner ? `<span class="ui-chip${on ? ' is-on' : ''}">${button}${inner}</span>` : button;
  };
  const everything = shownColumns(columns, []);
  const sets = [chip('all', L('All columns'), everything, tipText(L('All columns'), [L('Shows every column again')]))]
    .concat(READY_SETS.map(s => chip(`ready:${s.id}`, L(s.name), s.shown, tipText(L(s.name), [L('Shows only these columns: {names}', { names: names(s.shown) })]))))
    .concat(app.ownColumnSets.map(s => chip(`own:${s.id}`, s.name, s.shown, tipText(s.name, [L('Your set. Shows only these columns: {names}', { names: names(s.shown) || DASH })]),
      `<button type="button" class="ui-x" data-k="del:${escapeHtml(s.id)}" aria-label="${escapeHtml(L('Remove the set {name}', { name: s.name }))}">${uiIcon('close', true)}</button>`)));
  const save = app.setNameDraft === null
    ? `<button type="button" class="ui-chip is-dashed" data-k="save" title="${escapeHtml(tipText(L('Save current'), [L('Keeps the columns you see now under your own name'), `${L('Example')}: ${L('hide what you do not need and save it as My income')}`]))}">+ ${escapeHtml(L('Save current'))}</button>`
    : `<span class="dd-set-form"><input type="text" class="ui-input ui-sm" data-k="name" maxlength="${SET_NAME_MAX}" autocomplete="off" spellcheck="false" value="${escapeHtml(app.setNameDraft)}" placeholder="${escapeHtml(L('Name of the set'))}" aria-label="${escapeHtml(L('Name of the set'))}" /><button type="button" class="dd-act" data-k="keep">${escapeHtml(L('Save'))}</button><button type="button" class="dd-act" data-k="cancel">${escapeHtml(L('Cancel'))}</button></span>`;
  const groups = groupStates(columns, hidden).map(g => `<label class="dd-group" title="${escapeHtml(tipText(L(g.group), [L('Shows or hides the whole group, the other columns stay as they are'), L('The knob in the middle: only a part of the group is shown')]))}">
      <input type="checkbox" role="switch" class="ui-switch" data-k="group:${escapeHtml(g.group)}" data-state="${g.state}"${g.state === 'on' ? ' checked' : ''} aria-label="${escapeHtml(L('{name}, {selected} of {total} shown', { name: L(g.group), selected: g.shown, total: g.total }))}" />
      <span class="dd-group-name">${escapeHtml(L(g.group))}</span><span class="dd-num">${g.shown}/${g.total}</span></label>`).join('');
  return `<div class="dd-side-title">${escapeHtml(L('Sets'))}</div><div class="dd-sets" role="group" aria-label="${escapeHtml(L('Sets'))}">${sets.join('')}${save}</div>
    <div class="dd-side-title">${escapeHtml(L('Groups'))}</div><div class="dd-groups themed-scroll" role="group" aria-label="${escapeHtml(L('Groups'))}">${groups}</div>`;
}

/** Events of that part; redraw(focus) draws the whole menu again and puts the focus on the control named focus */
export function bindColumnSets(side: any, redraw: (focus?: string) => void): void {
  const keep = (): void => {
    const next = saveOwnSet(app.ownColumnSets, app.setNameDraft || '', shownColumns(menuColumns(), Array.from(state.hiddenCols)), `s${Date.now().toString(36)}`);
    if (next === app.ownColumnSets) { redraw('name'); return; }
    keepColumnSets(next);
    app.setNameDraft = null;
    redraw('save');
  };
  const cancel = (): void => { app.setNameDraft = null; redraw('save'); };
  side.addEventListener('input', (event: any) => { if (event.target.dataset.k === 'name') app.setNameDraft = event.target.value; });
  side.addEventListener('keydown', (event: any) => {
    if (event.target.dataset.k !== 'name' || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') keep(); else cancel();
  });
  side.addEventListener('change', (event: any) => {
    const [kind, group] = String(event.target.dataset.k || '').split(':');
    if (kind !== 'group') return;
    hideColumns(toggleGroup(menuColumns(), Array.from(state.hiddenCols), group));
    redraw();
  });
  side.addEventListener('click', (event: any) => {
    const button = event.target.closest('button[data-k]');
    if (!button) return;
    const [kind, id] = String(button.dataset.k).split(':');
    const set = kind === 'ready' ? READY_SETS.filter(s => s.id === id)[0] : kind === 'own' ? app.ownColumnSets.filter(s => s.id === id)[0] : undefined;
    if (kind === 'all') hideColumns([]);
    else if (set) hideColumns(hiddenForSet(menuColumns(), set.shown));
    else if (kind === 'del') { keepColumnSets(removeOwnSet(app.ownColumnSets, id)); redraw('save'); return; }
    else if (kind === 'save') { app.setNameDraft = ''; redraw('name'); return; }
    else if (kind === 'keep') { keep(); return; }
    else if (kind === 'cancel') { cancel(); return; }
    redraw();
  });
}

function filterSummary(selected: number, total: number): string {
  return selected === total ? L('{selected} of {total}', { selected, total }) : L('{selected} selected', { selected });
}

export function columnItems(): DropdownItem[] {
  // One row per column, first to last as in the table; the number is the position and the group name is searchable
  return menuColumns().map((col, index) => ({ id: col.key, label: col.label, count: index + 1, selected: col.locked || !state.hiddenCols.has(col.key), locked: col.locked, tip: columnTipText(col.key) }));
}

export function renderFilters(): void {
  if (document.activeElement !== el.staleDays) el.staleDays.value = String(state.staleDays);
  el.staleToggle.checked = state.hideStale;

  const colsTotal = menuColumns().length;
  const colsShown = colsTotal - state.hiddenCols.size;
  el.columnsSummary.textContent = filterSummary(colsShown, colsTotal);
  el.columnsBadge.hidden = colsShown === colsTotal;
  el.columnsBadge.textContent = `${colsShown}/${colsTotal}`;
  el.columnsBtn.classList.toggle('is-filtered', colsShown < colsTotal);

  const sig = [app.store ? app.store.version : 0, hiddenExchangesSig(), app.blacklistVersion, hiddenSectorsSig()].join('|');
  if (sig === app.filtersSig) return;
  app.filtersSig = sig;
  const exchangeCounts = new Map<string, number>();
  const sectorCounts = new Map<string, number>();
  if (app.store) {
    for (let i = 0; i < app.store.n; i++) {
      if (state.blacklist.has(app.store.ticker[i])) continue;
      exchangeCounts.set(app.store.exchangeText[i], (exchangeCounts.get(app.store.exchangeText[i]) || 0) + 1);
      if (!state.hiddenExchanges.has(app.store.exchangeText[i])) sectorCounts.set(app.store.sectorText[i], (sectorCounts.get(app.store.sectorText[i]) || 0) + 1);
    }
  }
  app.exchangeItems = app.store ? app.store.exchanges.map(name => ({ id: name, label: name || L('(no exchange)'), count: exchangeCounts.get(name) || 0, selected: !state.hiddenExchanges.has(name) })) : [];
  app.exchangeItems.sort((a, b) => collator.compare(a.id || '~', b.id || '~'));
  app.sectorItems = app.store ? app.store.sectors.map(name => ({ id: name, label: name || L('(no sector)'), count: sectorCounts.get(name) || 0, selected: !state.hiddenSectors.has(name) })) : [];
  app.sectorItems.sort((a, b) => collator.compare(a.id || '~', b.id || '~'));
  const paint = (items: DropdownItem[], button: any, badge: any, summary: any): void => {
    const selected = items.filter(item => item.selected);
    const filtered = selected.length < items.length;
    button.classList.toggle('is-filtered', filtered);
    badge.hidden = !filtered;
    badge.textContent = `${selected.length}/${items.length}`;
    summary.textContent = items.length ? (selected.length === 1 ? selected[0].label : filterSummary(selected.length, items.length)) : '...';
  };
  paint(app.exchangeItems, el.exchangeBtn, el.exchangeBadge, el.exchangeSummary);
  paint(app.sectorItems, el.sectorBtn, el.sectorBadge, el.sectorSummary);
  app.exchangeDd?.refresh();
  app.sectorDd?.refresh();
}
