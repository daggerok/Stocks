/// <reference types="bun" />
/**
 * @file The tables of a stock tab: fundamentals, dividends, history, overview
 */
import { numberOrNull } from '../core/screener-ui';
import { DASH, NUMERIC_HISTORY_HEADERS } from './constants';
import { ColType, ALL_COL_TYPES, parseCellValue, detectColType, compileFilter } from '../filter-engine';
import { COLS, dateColumnText } from './columns';
import { app, el, state, metaCache, sheetState } from './state';
import { late } from './late';
import { escapeHtml, formatPercent, formatRatio, formatPoints, formatInteger, formatMoney, foreignCurrency, formatPrice, L, colLabel, gridTipText } from './helpers';
import { loadMeta, ensureHistory } from './feed';
import { gridLabel, gridTipKey } from './screener';
import { StockRef, getActiveStock, allCatalogColumns, detectedCatalogType, typeOverrideFor, filterExpressionFor, isDetailTab } from './catalog';
import { persistColumnTypes } from './persistence';
import { currentQuery, filterRows, sortRows, sortHeader, dividendRows } from './rows';
import { renderSubtitle } from './subtitle';
import { typeBadgeHtml, filterRowHtml, indexHeader, bindSortHeaders } from './cells';

function detectedTypeFor(scope: string, key: string): ColType {
  if (scope === 'catalog') {
    const col = allCatalogColumns().find(item => item.key === key);
    return col ? detectedCatalogType(col) : 'string';
  }
  const info = gridTypeCache[scope];
  const index = Number(key.slice(1));
  return info && Number.isFinite(index) && info.detected[index] ? info.detected[index] : 'string';
}

/** Header badge click: next type in the cycle; Shift+click returns to auto-detection. */
export function cycleColumnType(scope: string, key: string, reset: boolean): void {
  const detected = detectedTypeFor(scope, key);
  const current = typeOverrideFor(scope, key) || detected;
  const next = reset ? detected : ALL_COL_TYPES[(ALL_COL_TYPES.indexOf(current) + 1) % ALL_COL_TYPES.length];
  const map = { ...(state.typeOverrides[scope] || {}) };
  if (next === detected) delete map[key];
  else map[key] = next;
  state.typeOverrides[scope] = map;
  persistColumnTypes();
  late.render();
}

export type GridCol = { label: string; key: string; numeric: boolean };

/** Renders a small sheet (detail tabs): rows are already filtered and sorted, `cells` hold the display strings. */
function renderGrid(cols: GridCol[], rows: any[], emptyMessage: string, scope = ''): void {
  const info = scope ? gridTypeCache[scope] : null;
  const badge = (col: GridCol, i: number): string => (info ? typeBadgeHtml(scope, col.key, info.types[i], info.detected[i]) : '');
  const filterRow = info && state.showFilters
    ? filterRowHtml(scope, cols.map((col, i) => ({ key: col.key, label: col.label, type: info.types[i], extraClass: '' })), '<th class="filter-cell"></th>')
    : '';
  el.tableHead.innerHTML = `
    <tr>
      ${indexHeader()}
      ${cols.map((col, i) => sortHeader(gridLabel(col.label), col.key, col.numeric, '', badge(col, i), gridTipText(gridTipKey(col.label)))).join('')}
    </tr>${filterRow}
  `;
  bindSortHeaders();
  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="${cols.length + 1}" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(emptyMessage)}</td></tr>`;
    return;
  }
  el.tableBody.innerHTML = rows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${gridRowNumber(row, index)}</td>
        ${cols.map((col, i) => {
          const cell = String(row.cells[i] ?? '');
          const link = /^https?:\/\//.test(cell)
            ? `<a class="text-blue-600 dark:text-blue-400 hover:underline" href="${escapeHtml(cell)}" target="_blank" rel="noopener noreferrer">${escapeHtml(L('open link'))}</a>`
            : escapeHtml(cell === '' ? DASH : cell);
          return `<td class="py-2.5 px-4 ${col.numeric ? 'text-right font-mono' : ''} text-slate-700 dark:text-slate-300">${link}</td>`;
        }).join('')}
      </tr>
    `).join('');
}

function renderEmptyDetail(message: string): void {
  el.tableHead.innerHTML = `<tr>${indexHeader()}<th class="py-3.5 px-4">${escapeHtml(L('Details'))}</th></tr>`;
  el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(message)}</td></tr>`;
  el.tickerCount.textContent = state.activeKey ? state.activeKey : L('{count} stocks', { count: 0 });
}

export function renderDetailTable(key: string): void {
  const activeStock = getActiveStock();
  if (!activeStock) {
    renderEmptyDetail(state.loading ? L('Loading the stock feed…') : L('Select a stock row to see its details.'));
    return;
  }
  if (key === 'overview') return renderOverviewTable(activeStock);
  const meta = metaCache.get(activeStock.key);
  if (meta === undefined) {
    renderEmptyDetail(L('Loading {ticker} {what}…', { ticker: activeStock.ticker, what: L(key) }));
    void loadMeta(activeStock.key).then(loaded => {
      if (!isDetailTab(state.activeTab) || state.activeKey !== activeStock.key) return;
      if (!loaded) renderEmptyDetail(L('Could not load {ticker} data: its meta.json is unavailable. Reload to retry.', { ticker: activeStock.ticker }));
      else late.render();
    });
    return;
  }
  if (meta === null) {
    renderEmptyDetail(L('{ticker} has no published per-stock files yet.', { ticker: activeStock.ticker }));
    return;
  }
  if (key === 'fundamentals') return renderFundamentalsTable(activeStock, meta);
  if (key === 'dividends') return renderDividendsTable(activeStock, meta);
  return renderHistoryTable(activeStock, meta);
}

/** Rows of a sheet exactly as the table shows them (filtered + sorted); also used by the exports. */
type GridTypes = { types: ColType[]; detected: ColType[] };

export const gridTypeCache: Record<string, GridTypes> = {};

/**
 * `source` builds the sheet's rows from `origin` (the meta or loaded rows they come from): the sorted baseline is rebuilt only when
 * the origin, the search or the sort change; the column filters then only drop rows from it (order kept, no re-sort).
 */
export function gridView(cols: GridCol[], origin: unknown, source: () => Array<{ raw: any[]; cells: string[] }>, scope = ''): any[] {
  // the row count is part of the key: history pages are appended to the same array (loadNextHistoryPage), so identity alone would miss them
  const sig = [scope, state.activeKey, state.sortKey, state.sortDir, currentQuery(), Array.isArray(origin) ? origin.length : -1].join('|');
  let cache = app.gridBaselineCache;
  if (!cache || cache.sig !== sig || cache.origin !== origin) {
    const items = source();
    const rows = sortRows(filterRows(items.map((item, sourceIndex) => {
      const row: Record<string, any> = { cells: item.cells, searchIndex: item.cells.join(' ').toLowerCase(), rank: sourceIndex };
      cols.forEach((col, i) => { row[col.key] = item.raw[i]; });
      return row;
    })));
    const rank = new Map<any, number>();
    rows.forEach((row, index) => rank.set(row, index + 1));
    cache = app.gridBaselineCache = { sig, origin, source: items, rows, rank };
  }
  const source0 = cache.source;
  let result = cache.rows;
  if (scope) {
    const detected = cols.map((col, i) => detectColType(source0.slice(0, 200).map(item => item.cells[i])));
    const types = cols.map((col, i) => typeOverrideFor(scope, col.key) || detected[i]);
    gridTypeCache[scope] = { types, detected };
    const active: Array<{ index: number; type: ColType; test: (num: number, text: string) => boolean }> = [];
    cols.forEach((col, index) => {
      const expression = filterExpressionFor(scope, col.key);
      if (!expression.trim()) return;
      const compiled = compileFilter(expression, types[index]);
      if (compiled && compiled.ok) active.push({ index, type: types[index], test: compiled.test });
    });
    if (active.length) {
      result = result.filter(row => active.every(filter => {
        const cell = String(row.cells[filter.index] ?? '');
        return filter.type === 'string' ? filter.test(NaN, cell.toLowerCase()) : filter.test(parseCellValue(cell, filter.type), '');
      }));
    }
  }
  return result;
}

/** Number shown in the # column of a sheet row: the sticky rank, or the row number of the shown rows. */
export function gridRowNumber(row: any, index: number): number {
  const rank = state.stickyRank && app.gridBaselineCache ? app.gridBaselineCache.rank.get(row) : undefined;
  return rank === undefined ? index + 1 : rank;
}

const FUNDAMENTAL_COLS: Array<{ label: string; key: string; fmt: 'money' | 'eps' }> = [
  { label: 'Revenue', key: 'revenue', fmt: 'money' },
  { label: 'Gross Profit', key: 'grossProfit', fmt: 'money' },
  { label: 'Operating Income', key: 'operatingIncome', fmt: 'money' },
  { label: 'EBITDA', key: 'ebitda', fmt: 'money' },
  { label: 'Net Income', key: 'netIncome', fmt: 'money' },
  { label: 'EPS', key: 'eps', fmt: 'eps' },
  { label: 'Operating CF', key: 'operatingCashFlow', fmt: 'money' },
  { label: 'CapEx', key: 'capex', fmt: 'money' },
  { label: 'FCF', key: 'fcf', fmt: 'money' },
  { label: 'Dividends Paid', key: 'dividendsPaid', fmt: 'money' },
  { label: 'Assets', key: 'assets', fmt: 'money' },
  { label: 'Cash', key: 'cash', fmt: 'money' },
  { label: 'Debt', key: 'debt', fmt: 'money' },
  { label: 'Equity', key: 'equity', fmt: 'money' },
];

export function fundamentalsGrid(meta: any): { cols: GridCol[]; rows: any[] } {
  const annual: any[] = meta && meta.fundamentals && Array.isArray(meta.fundamentals.annual) ? meta.fundamentals.annual : [];
  // annual rows are in the reporting currency (financialCurrency): a non-USD one is named in every amount header
  const currency = meta ? meta.financialCurrency : null;
  const foreign = foreignCurrency(currency);
  const cols: GridCol[] = [{ label: 'Period', key: 'c0', numeric: false }].concat(FUNDAMENTAL_COLS.map((col, i) => ({ label: foreign ? `${col.label} (${foreign})` : col.label, key: `c${i + 1}`, numeric: true })));
  const source = (): Array<{ raw: any[]; cells: string[] }> => annual.map(item => ({
    raw: [item.end].concat(FUNDAMENTAL_COLS.map(col => item[col.key])),
    cells: [String(item.end)].concat(FUNDAMENTAL_COLS.map(col => (col.fmt === 'eps' ? (numberOrNull(item[col.key])?.toFixed(2) ?? DASH) : formatMoney(item[col.key], currency)))),
  }));
  return { cols, rows: gridView(cols, annual, source, 'fundamentals') };
}

function renderFundamentalsTable(stock: StockRef, meta: any): void {
  const grid = fundamentalsGrid(meta);
  renderGrid(grid.cols, grid.rows, L('No annual fundamentals match your search and filters.'), 'fundamentals');
  el.tickerCount.textContent = stock.ticker;
  const foreign = foreignCurrency(meta && meta.financialCurrency ? meta.financialCurrency : stock.raw.financialCurrency);
  renderSubtitle(`${L('{ticker} fundamentals · one row per fiscal year, newest first', { ticker: stock.ticker })}${foreign ? `; ${L('amounts in {currency}', { currency: foreign })}` : ''}; ${stock.raw.fundamentalsBasis || L('source unavailable')}.`);
}

export const DIVIDEND_COLS: GridCol[] = [
  { label: 'Kind', key: 'c0', numeric: false },
  { label: 'Period', key: 'c1', numeric: false },
  { label: 'Amount', key: 'c2', numeric: true },
];

function renderDividendsTable(stock: StockRef, meta: any): void {
  const rows = gridView(DIVIDEND_COLS, meta, () => dividendRows(meta), 'dividends');
  renderGrid(DIVIDEND_COLS, rows, L('{ticker} has no dividends matching your search and filters.', { ticker: stock.ticker }), 'dividends');
  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(L('{ticker} dividends · the latest ex-dividend payments and dividends per share summed per calendar year, split adjusted (Yahoo Finance).', { ticker: stock.ticker }));
}

function renderHistoryTable(stock: StockRef, meta: any): void {
  const entry = sheetState.get(stock.key);
  if (!meta.history || !Array.isArray(meta.history.pages) || !meta.history.pages.length) {
    renderEmptyDetail(L('{ticker} has no published price history.', { ticker: stock.ticker }));
    return;
  }
  if (!entry) {
    renderEmptyDetail(L('Loading {ticker} {what}…', { ticker: stock.ticker, what: L('history') }));
    void ensureHistory(stock.key, meta.history).then(() => { if (state.activeTab === 'detail:history' && state.activeKey === stock.key) late.render(); });
    return;
  }
  const headers = entry.headers;
  const cols: GridCol[] = headers.map((header, i) => ({ label: header || `Col ${i + 1}`, key: `c${i}`, numeric: NUMERIC_HISTORY_HEADERS.includes(header) }));
  const rows = gridView(cols, entry.rows, () => entry.rows.map(row => ({ raw: row, cells: row })), 'history');
  renderGrid(cols, rows, entry.loading ? L('No rows match your search and filters (still loading…).') : L('No rows match your search and filters.'), 'history');
  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(`${L('{ticker} history · {loaded} of {total} rows loaded', { ticker: stock.ticker, loaded: entry.rows.length.toLocaleString('en-US'), total: (entry.manifest.totalRows || 0).toLocaleString('en-US') })}${entry.manifest.asOf ? ` (${L('as of {date}', { date: entry.manifest.asOf })})` : ''}; ${L('month-end closes, daily rows for the last 31 days.')}`);
}

function overviewRows(stock: StockRef): Array<{ section: string; metric: string; value: unknown }> {
  const raw = stock.raw;
  const meta = metaCache.get(stock.key);
  const metrics = raw.metrics || {};
  const rows: Array<{ section: string; metric: string; value: unknown }> = [
    { section: 'Company', metric: 'Ticker', value: stock.ticker },
    { section: 'Company', metric: 'Company', value: stock.name },
    { section: 'Company', metric: 'Exchange', value: raw.exchange },
    { section: 'Company', metric: 'Sector', value: raw.sector },
    { section: 'Company', metric: 'Industry', value: raw.industry },
    { section: 'Company', metric: 'SEC CIK', value: raw.cik },
    { section: 'Company', metric: 'Price Currency', value: raw.currency },
    { section: 'Company', metric: 'Financials Currency', value: raw.financialCurrency },
    { section: 'Price', metric: 'Price', value: formatPrice(raw.price) },
    { section: 'Price', metric: 'Price As Of', value: raw.asOfDate },
    { section: 'Price', metric: 'Market Cap', value: formatMoney(metrics.marketCap) },
    { section: 'Price', metric: 'Valuation As Of', value: numberOrNull(metrics.marketCap) === null ? DASH : raw.valuationAsOf || raw.asOfDate },
  ];
  const FIXED_OVERVIEW_ROWS = rows.length;
  COLS.forEach(col => {
    const id = stock.id;
    const value = app.store && app.store.num[col.key] ? app.store.num[col.key][id] : NaN;
    let shown: string;
    if (col.fmt === 'basis') shown = String(raw.fundamentalsBasis || DASH);
    else if (col.fmt === 'date') shown = dateColumnText(col.key, raw) || DASH;
    else if (col.fmt === 'text') shown = (app.store ? app.store.text[col.key][id] : '') || DASH;
    else shown = col.fmt === 'pct' ? formatPercent(value) : col.fmt === 'x' ? formatRatio(value) : col.fmt === 'pp' ? formatPoints(value)
      : col.fmt === 'money' ? formatMoney(value) : col.fmt === 'price' ? formatPrice(value) : formatInteger(value);
    rows.push({ section: L(col.group), metric: colLabel(col), value: col.fmt === 'text' && shown !== DASH ? L(shown) : shown });
  });
  const fixedFrom = rows.length; // the fixed rows below and the company and price rows above are English texts to translate
  rows.push({ section: 'Data', metric: 'Returns Basis', value: metrics.returnsBasis });
  if (meta && meta.sources) {
    rows.push(
      { section: 'Data', metric: 'Universe', value: meta.sources.universe },
      { section: 'Data', metric: 'Fundamentals', value: meta.sources.fundamentals },
      { section: 'Data', metric: 'Market Data', value: meta.sources.market },
      { section: 'Data', metric: 'Snapshot', value: meta.sources.snapshot },
    );
  }
  if (meta && meta.history) rows.push({ section: 'Data', metric: 'History Rows', value: meta.history.totalRows });
  rows.forEach((row, i) => { if (i < FIXED_OVERVIEW_ROWS || i >= fixedFrom) { row.section = L(row.section); row.metric = L(row.metric); } });
  return rows;
}

/** Overview rows exactly as the table shows them (filtered + sorted). */
export function overviewView(stock: StockRef): any[] {
  return sortRows(filterRows(overviewRows(stock).map((item, index) => ({
    section: item.section,
    metric: item.metric,
    value: item.value === null || item.value === undefined || item.value === '' ? DASH : item.value,
    rank: index,
    searchIndex: `${item.section} ${item.metric} ${item.value}`.toLowerCase(),
  }))));
}

function renderOverviewTable(stock: StockRef): void {
  if (!metaCache.has(stock.key)) void loadMeta(stock.key).then(meta => { if (meta && state.activeKey === stock.key && state.activeTab === 'detail:overview') late.render(); });
  const rows = overviewView(stock);
  el.tableHead.innerHTML = `
    <tr>
      ${indexHeader()}
      ${sortHeader(L('Section'), 'section', false, '', '', gridTipText('Section'))}
      ${sortHeader(L('Metric'), 'metric', false, '', '', gridTipText('Metric'))}
      ${sortHeader(L('Value'), 'value', false, '', '', gridTipText('Value'))}
    </tr>
  `;
  bindSortHeaders();

  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="4" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(L('No overview metrics match your search.'))}</td></tr>`;
  } else {
    el.tableBody.innerHTML = rows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${index + 1}</td>
        <td class="py-2.5 px-4 text-slate-500 dark:text-slate-400">${escapeHtml(row.section)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium">${escapeHtml(row.metric)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-mono">${
          /^https?:\/\//.test(String(row.value))
            ? `<a class="text-blue-600 dark:text-blue-400 hover:underline" href="${escapeHtml(row.value)}" target="_blank" rel="noopener noreferrer">${escapeHtml(L('open link'))}</a>`
            : escapeHtml(row.value)
        }</td>
      </tr>
    `).join('');
  }

  el.tickerCount.textContent = stock.ticker;
  renderSubtitle(L('{ticker} overview · {count} metrics. Fundamentals describe the latest fiscal year, valuation multiples a trailing snapshot; see Data for sources and as-of dates.', { ticker: stock.ticker, count: rows.length }));
}
