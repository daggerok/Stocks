/// <reference types="bun" />
/**
 * @file Header and body cells of the tables
 */
import { pick, t } from '../core/i18n';
import { businessType, isNotApplicable, notApplicableReason } from '../core/screener';
import { numberOrNull, uiIcon } from '../core/screener-ui';
import { oldValuationDate } from '../core/metrics/valuation-date';
import { redFlagsOf, redFlagsText } from '../core/scoring/buy-criteria';
import { Col, DASH, BUY_SIGNED_KEYS } from './constants';
import { ColType, COL_TYPE_LABELS, COL_TYPE_NAMES, COL_TYPE_CLASSES, COL_TYPE_PLACEHOLDERS, COL_TYPE_HELP, compileFilter } from '../filter-engine';
import { COLS, dateColumnText, ASC_FIRST_KEYS } from './columns';
import { app, el, state } from './state';
import { late } from './late';
import { escapeHtml, formatInteger, formatMoney, formatPrice, L, columnTipText, formatByFmt } from './helpers';
import { BASIS_BADGES, renderBusy } from './feed';
import { presetBadgesHtml, scoreBadgeHtml, scoringCellsHtml, BUY_DEF_NAME, buyLabel, buyResultOf, buyInt } from './screener';
import { isCatalogTab, isStaleId, BASE_FILTER_COLUMNS, SCORE_COLUMN_KEYS, MANDATORY_COLUMN, filterExpressionFor, catalogIds, catalogRowNumber, detailTabKey } from './catalog';
import { rememberSortForCurrentTab } from './tabs';
import { toggleVisibleSelection } from './selection';

/** Header badge with the column type (auto-detected or set by the user); click cycles the type, Shift+click returns to auto-detection. */
export function typeBadgeHtml(scope: string, key: string, type: ColType, detected: ColType): string {
  const overridden = type !== detected;
  const title = overridden
    ? L('Column type: {type} (set by you, detected: {detected}). Click to cycle the type, Shift+click to return to auto-detection.', { type: L(COL_TYPE_NAMES[type]), detected: L(COL_TYPE_NAMES[detected]) })
    : L('Column type: {type} (auto-detected). Click to cycle the type, Shift+click to return to auto-detection.', { type: L(COL_TYPE_NAMES[type]) });
  return `<button type="button" data-type-col="${escapeHtml(key)}" data-filter-scope="${escapeHtml(scope)}" title="${escapeHtml(title)}" class="type-badge ${COL_TYPE_CLASSES[type]}${overridden ? ' is-override' : ''}">${COL_TYPE_LABELS[type]}</button>`;
}

type FilterCell = { key: string; label: string; type: ColType; extraClass: string };

/** The row of filter inputs under the column headers, one per column; a column whose expression does not parse shows the error in red. */
export function filterRowHtml(scope: string, cells: FilterCell[], leading: string): string {
  return `<tr class="filter-row">${leading}${cells.map(cell => {
    const expression = filterExpressionFor(scope, cell.key);
    const active = expression.trim() !== '';
    const compiled = active ? compileFilter(expression, cell.type) : null;
    const error = compiled && !compiled.ok ? compiled.error : '';
    const help = `${error ? L('Cannot apply this filter: {error}.', { error }) + '\n' : ''}${COL_TYPE_HELP[cell.type].split('\n').map(line => L(line)).join('\n')}`;
    return `<th class="filter-cell${cell.extraClass ? ' ' + cell.extraClass : ''}"><div class="filter-wrap"><input type="text" data-filter-col="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" value="${escapeHtml(expression)}" placeholder="${escapeHtml(COL_TYPE_PLACEHOLDERS[cell.type])}" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(L('Filter {name}', { name: cell.label }))}" title="${escapeHtml(help)}" class="filter-input${active ? ' is-active' : ''}${error ? ' is-invalid' : ''}" />${active ? `<button type="button" data-clear-filter="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" class="filter-clear" title="${escapeHtml(L('Clear this filter'))}" aria-label="${escapeHtml(L('Clear the {name} filter', { name: cell.label }))}">${uiIcon('close', true)}</button>` : ''}</div></th>`;
  }).join('')}</tr>`;
}

const STICKY_RANK_TIP = 'Sticky rank: the position of the row in the table sorted by the current column, before the column filters. Column filters only hide rows, so the numbers keep gaps (1, 4, 7...); the sort, the search and the top panel (Watchlist, exchanges, sectors, blacklist, hide stale) rank again. Sticky # off: 1..N of the shown rows.';

export function indexHeader(): string {
  return `<th class="py-3.5 px-4 w-12 text-center" title="${escapeHtml(state.stickyRank && currentFilterScope() ? L(STICKY_RANK_TIP) : columnTipText('#'))}">#</th>`;
}

export function useHeader(): string {
  const ids = catalogIds();
  const keys = app.store ? app.store.ticker : [];
  const allSelected = ids.length > 0 && ids.every(id => state.selected.has(keys[id]));
  return `<th class="catalog-sticky-col catalog-sticky-use py-3.5 px-4 w-20 text-center" title="${escapeHtml(columnTipText('use'))}">
    <div class="inline-flex items-center justify-center gap-1">
      <input type="checkbox" id="select-all-checkbox" ${allSelected ? 'checked' : ''} class="ui-check" title="${escapeHtml(L('Select / Deselect all visible stocks'))}" />
      <span>${escapeHtml(L('Use'))}</span>
    </div>
  </th>`;
}

export function bindSortHeaders(): void {
  el.tableHead.querySelectorAll('button[data-sort]').forEach((button: any) => {
    button.addEventListener('click', () => {
      const key = button.dataset.sort || 'rank';
      if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else {
        state.sortKey = key;
        state.sortDir = ASC_FIRST_KEYS.includes(key) ? 'asc' : 'desc';
      }
      rememberSortForCurrentTab();
      renderBusy(false);
    });
  });
}

export function bindSelectAllCheckbox(): void {
  const checkbox = el.tableHead.querySelector('#select-all-checkbox');
  if (!checkbox) return;
  checkbox.addEventListener('change', (event: any) => {
    event.stopPropagation();
    toggleVisibleSelection(Boolean(event.target.checked));
  });
  checkbox.addEventListener('click', (event: any) => event.stopPropagation());
}

function sourceBadge(id: number): string {
  if (!app.store) return '';
  const cls = app.store.num.basisCls[id];
  const badge = BASIS_BADGES[Number.isFinite(cls) ? String(cls) : 'none'];
  const row = app.store.raw[id];
  const title = `${row.fundamentalsBasis || L('unavailable')}${row.fundamentalsAsOf ? ` (${L('fiscal year ended {date}', { date: row.fundamentalsAsOf })})` : ''}`;
  return `<span class="src-badge ${badge.cls}" title="${escapeHtml(title)}">${badge.label}</span>`;
}

/** The day of a kept market cap or multiple beside its value; empty when it is as new as the price */
export function oldValuationHtml(raw: any, key: string): string {
  const day = numberOrNull((raw?.metrics || {})[key]) === null ? null : oldValuationDate(raw, key);
  return day ? ` <small class="old-valuation" title="${escapeHtml(L('Yahoo gives no new market cap of this company. This number is from {date}, the price is newer', { date: day }))}">${escapeHtml(day)}</small>` : '';
}

export function visibleCols(): Col[] {
  return COLS.filter(col => !state.hiddenCols.has(col.key));
}

function cellHtml(col: Col, id: number): string {
  const s = app.store;
  if (!s) return '';
  const numCls = 'py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300';
  if (col.key === 'redFlags') {
    const flags = redFlagsOf(buyResultOf(s.raw[id]));
    const shown = redFlagsText(flags, j => buyLabel(j.id));
    const full = flags.map(j => `${pick(BUY_DEF_NAME[j.id])} ${buyInt(j.score ?? 0)}: ${pick(j.why)}`).join('\n');
    return `<td class="py-2.5 px-4 text-slate-700 dark:text-slate-300"${full ? ` title="${escapeHtml(full)}"` : ''}>${escapeHtml(shown) || DASH}</td>`;
  }
  if (col.fmt === 'basis') return `<td class="py-2.5 px-4">${sourceBadge(id)}</td>`;
  if (col.fmt === 'text') return `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">${escapeHtml(s.text[col.key][id] ? L(s.text[col.key][id]) : DASH)}</td>`;
  if (col.fmt === 'date') {
    const text = dateColumnText(col.key, s.raw[id]);
    const stale = col.key === 'perfTs' && isStaleId(id);
    const tip = stale ? ` title="${escapeHtml(text ? L('The last price is older than {days} days', { days: state.staleDays }) : L('Return as-of date is unknown'))}"` : '';
    return `<td class="py-2.5 px-4 font-mono ${stale ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}"${tip}>${escapeHtml(text || DASH)}</td>`;
  }
  if (col.key === 'range52w') {
    // the shared 52-week range cell (bar and tooltip); a stock's range is the lowest and highest daily close, measured on the price
    const m = s.raw[id].metrics || {};
    return late.range52wCellHtml({ range52w: m.range52w, week52Low: m.week52Low, week52High: m.week52High, range52wClose: m.price, range52wAsOf: m.performanceAsOf || s.raw[id].asOfDate, range52wBasis: 'Close' }, numCls);
  }
  if (SCORE_COLUMN_KEYS.includes(col.key)) return `<td class="${numCls}">${scoreBadgeHtml(col.key, id)}</td>`;
  if (BUY_SIGNED_KEYS.includes(col.key)) {
    const v = s.num[col.key][id];
    if (!Number.isFinite(v)) return `<td class="${numCls}">${DASH}</td>`;
    return `<td class="${numCls}"><span class="${v > 0 ? 'tp-good' : v < 0 ? 'tp-bad' : ''}">${v > 0 ? '+' : ''}${formatInteger(v)}</span></td>`;
  }
  // a metric that does not apply to the business type (FCF of a bank, P/E of a REIT): grey, the reason in the tooltip (owner 2026-11-19)
  const naType = businessType(s.industryText[id] || null, s.raw[id].metrics);
  if (isNotApplicable(naType, col.key)) {
    const reason = notApplicableReason(naType, col.key);
    return `<td class="${numCls} cell-na" title="${escapeHtml(reason ? pick(reason) : '')}">${formatByFmt(col.fmt, s.num[col.key][id])}</td>`;
  }
  return `<td class="${numCls}">${formatByFmt(col.fmt, s.num[col.key][id])}${oldValuationHtml(s.raw[id], col.key)}</td>`;
}

export function stockRowHtml(id: number, index: number, cols: Col[]): string {
  const s = app.store;
  if (!s) return '';
  const key = s.ticker[id];
  const selected = state.selected.has(key);
  const numCls = 'py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300';
  return `
        <tr data-key="${escapeHtml(key)}" class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30 ${selected ? 'selected-row' : ''}">
          <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${catalogRowNumber(id, index)}</td>
          <td class="catalog-sticky-col catalog-sticky-use py-2.5 px-4 text-center">
            <div class="inline-flex items-center justify-center gap-1.5">
              <input data-checkbox="${escapeHtml(key)}" type="checkbox" ${selected ? 'checked' : ''} class="ui-check" aria-label="${escapeHtml(L('Use {ticker}', { ticker: key }))}" />
              <button data-blacklist="${escapeHtml(key)}" class="row-x" title="${escapeHtml(L('Blacklist {ticker} - hide it from All Stocks', { ticker: key }))}">${uiIcon('close', true)}</button>
            </div>
          </td>
          <td class="catalog-sticky-col catalog-sticky-ticker py-2.5 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400"><button type="button" class="tp-open" data-page="${escapeHtml(key)}" title="${escapeHtml(t('tp.open.tip', { ticker: key }))}">${escapeHtml(key)}</button></td>
          ${state.hiddenCols.has('name') ? '' : `<td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium" title="${escapeHtml(s.name[id])}">${escapeHtml(s.name[id])}</td>`}
          ${state.hiddenCols.has('exchange') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300">${escapeHtml(s.exchangeText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('sector') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300">${escapeHtml(s.sectorText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('industry') ? '' : `<td class="py-2.5 px-4 text-slate-600 dark:text-slate-300" title="${escapeHtml(s.industryText[id])}">${escapeHtml(s.industryText[id] || DASH)}</td>`}
          ${state.hiddenCols.has('price') ? '' : `<td class="${numCls}">${formatPrice(s.num.price[id])}</td>`}
          ${state.hiddenCols.has('marketCap') ? '' : `<td class="${numCls}">${formatMoney(s.num.marketCap[id])}${oldValuationHtml(s.raw[id], 'marketCap')}</td>`}
          ${state.hiddenCols.has('presets') ? '' : `<td class="py-2 px-4 scr-badges">${presetBadgesHtml(id)}</td>`}
          ${scoringCellsHtml(id)}
          ${cols.map(col => cellHtml(col, id)).join('')}
        </tr>
      `;
}

const FIXED_COLUMNS = 3; // #, Use, Ticker

export function catalogColspan(): number {
  return FIXED_COLUMNS + BASE_FILTER_COLUMNS.filter(col => col.key !== MANDATORY_COLUMN && !state.hiddenCols.has(col.key)).length + visibleCols().length;
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// ---- column filters: scope, commit, type overrides, toolbar -------------------------------------

/** Which set of filters belongs to the shown table: the catalog tabs, or one of the detail sheets (none for the overview). */
export function currentFilterScope(): string {
  if (isCatalogTab(state.activeTab)) return 'catalog';
  const key = detailTabKey(state.activeTab);
  return state.activeTab.startsWith('detail:') && (key === 'fundamentals' || key === 'dividends' || key === 'history') ? key : '';
}
