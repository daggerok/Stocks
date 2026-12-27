/// <reference types="bun" />
/**
 * @file Copy tickers, CSV and TXT export
 */
import { pick, t } from '../core/i18n';
import { tickersText } from '../core/export/tickers';
import { Col, DASH, NUMERIC_HISTORY_HEADERS } from './constants';
import { COLS, dateColumnText } from './columns';
import { app, el, state, collator, metaCache, sheetState } from './state';
import { late } from './late';
import { numberCell, nanToNull, L, colLabel, copyText, downloadText, exportFileName } from './helpers';
import { SCORING_TEXT_KEYS, passedPresets, scoringText } from './screener';
import { getActiveStock, catalogIds, catalogRowNumber, isDetailTab } from './catalog';
import { dividendRows } from './rows';
import { GridCol, gridView, gridRowNumber, fundamentalsGrid, DIVIDEND_COLS, overviewView } from './grids';

// =========================================================================
// 10. Actions & exports (CSV, TXT, Copy Tickers)
// =========================================================================

function exportCell(col: Col, id: number): string {
  const s = app.store;
  if (!s) return '';
  if (col.fmt === 'basis') return String(s.raw[id].fundamentalsBasis || '');
  if (col.fmt === 'date') return dateColumnText(col.key, s.raw[id]);
  if (col.fmt === 'text') return s.text[col.key][id] ? L(s.text[col.key][id]) : '';
  return numberCell(nanToNull(s.num[col.key][id]));
}

/** Rows are exactly the visible (filtered + sorted) table rows; `warning` is set when they are not the whole data. */
function currentExportRows(): { headers: string[]; rows: string[][]; scope: string; warning?: string } {
  const stock = getActiveStock();
  if (state.activeTab === 'detail:overview') {
    const rows = stock ? overviewView(stock) : [];
    return {
      headers: ['#', 'Section', 'Metric', 'Value'],
      rows: rows.map((row, index) => [String(index + 1), row.section, row.metric, row.value === DASH ? '' : String(row.value ?? '')]),
      scope: stock ? `${stock.ticker}-overview` : 'overview',
    };
  }
  if (state.activeTab === 'detail:fundamentals') {
    const grid = stock ? fundamentalsGrid(metaCache.get(stock.key)) : { cols: [], rows: [] };
    return { headers: ['#', ...grid.cols.map(col => col.label)], rows: grid.rows.map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]), scope: stock ? `${stock.ticker}-fundamentals` : 'fundamentals' };
  }
  if (state.activeTab === 'detail:dividends') {
    const meta = stock ? metaCache.get(stock.key) : null;
    return { headers: ['#', ...DIVIDEND_COLS.map(col => col.label)], rows: gridView(DIVIDEND_COLS, meta, () => (meta ? dividendRows(meta) : []), 'dividends').map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]), scope: stock ? `${stock.ticker}-dividends` : 'dividends' };
  }
  if (state.activeTab === 'detail:history') {
    const entry = stock ? sheetState.get(stock.key) : null;
    if (entry) {
      const cols: GridCol[] = entry.headers.map((header, i) => ({ label: header, key: `c${i}`, numeric: NUMERIC_HISTORY_HEADERS.includes(header) }));
      const partial = entry.nextPage < entry.manifest.pages.length;
      return {
        headers: ['#', ...entry.headers],
        rows: gridView(cols, entry.rows, () => entry.rows.map(row => ({ raw: row, cells: row })), 'history').map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.cells]),
        scope: stock ? `${stock.ticker}-history` : 'history',
        warning: partial ? L('Only {loaded} of {total} rows are loaded (scroll the table to load more). Export the loaded rows only?', { loaded: entry.rows.length.toLocaleString('en-US'), total: (entry.manifest.totalRows || 0).toLocaleString('en-US') }) : undefined,
      };
    }
    return { headers: [], rows: [], scope: 'history' };
  }

  const s = app.store;
  const ids = catalogIds();
  return {
    headers: ['#', L('Selected'), L('Ticker'), L('Company'), L('Exchange'), L('Sector'), L('Industry'), `${L('Price')} ($)`, `${L('Market Cap')} ($)`, t('screener.badges'), ...SCORING_TEXT_KEYS.map(key => t(`scoring.col.${key}`)), ...COLS.map(col => (col.fmt === 'pct' ? `${colLabel(col)} (%)` : col.fmt === 'pp' ? `${colLabel(col)} (${L('pp')})` : colLabel(col)))],
    rows: s ? ids.map((id, index) => [
      String(catalogRowNumber(id, index)),
      state.selected.has(s.ticker[id]) ? L('yes') : L('no'),
      s.ticker[id],
      s.name[id],
      s.exchangeText[id],
      s.sectorText[id],
      s.industryText[id],
      numberCell(nanToNull(s.num.price[id])),
      numberCell(nanToNull(s.num.marketCap[id])),
      passedPresets(id).map(p => pick(p.title)).join('; '),
      ...SCORING_TEXT_KEYS.map(key => scoringText(key, id)),
      ...COLS.map(col => exportCell(col, id)),
    ]) : [],
    scope: state.activeTab === 'watchlist' ? 'watchlist' : 'stocks',
  };
}

export function copyTickers(): void {
  let values: string[] = [];
  if (isDetailTab(state.activeTab)) { const stock = getActiveStock(); values = stock ? [stock.ticker] : []; } // detail sheets have no ticker column: copy the shown stock's ticker
  else values = catalogIds().map(id => (app.store ? app.store.ticker[id] : ''));
  values = values.sort((a, b) => collator.compare(a, b));
  if (!values.length) return;
  void copyText(values.join(', ')).then(ok => {
    const oldText = el.copyBtn.textContent;
    el.copyBtn.textContent = ok ? L('Copied!') : L('Copy failed');
    setTimeout(() => { el.copyBtn.textContent = oldText || L('Copy Tickers'); }, 1000);
  });
}

/** False when the rows are incomplete and the user declined the warning. */
function confirmExport(warning?: string): boolean {
  return !warning || typeof confirm !== 'function' || confirm(warning);
}

export function exportCsv(): void {
  const exportData = currentExportRows();
  if (!exportData.rows.length || !confirmExport(exportData.warning)) return;
  downloadText(
    '﻿' + late.toCsv([exportData.headers, ...exportData.rows.map(row => row.map(cell => String(cell ?? '')))]), // BOM: Excel reads UTF-8
    exportFileName(exportData.scope, 'csv'),
    'text/csv;charset=utf-8;',
  );
}

/** Export .txt is off on a detail tab: none of those tables has a Ticker column. The tooltip says why. */
export function renderTableActions(): void {
  if (el.resetBtn.disabled) return; // the catalog is not loaded yet
  const txt = el.exportTxtBtn;
  const off = isDetailTab(state.activeTab);
  const key = off ? 'This table has no Ticker column' : 'Download only the tickers of the shown rows as a text file, one per line, in the shown order, each once';
  txt.disabled = off;
  txt.dataset.i18nTitle = key; // applyLanguage translates it again
  txt.title = L(key);
}

let tableActionNoteTimer: ReturnType<typeof setTimeout> | undefined;

function tableActionNote(message: string): void {
  let note = document.getElementById('table-action-note');
  if (!note) {
    note = document.createElement('div');
    note.id = 'table-action-note';
    note.setAttribute('role', 'status');
    note.className = 'fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 text-sm shadow-lg';
    document.body.appendChild(note);
  }
  note.textContent = message;
  note.hidden = false;
  clearTimeout(tableActionNoteTimer);
  tableActionNoteTimer = setTimeout(() => { note.hidden = true; }, 6000);
}

export function exportTxt(): void {
  if (isDetailTab(state.activeTab)) return;
  const text = tickersText(catalogIds().map(id => (app.store ? app.store.ticker[id] : '')));
  if (!text) { tableActionNote(L('The shown rows have no tickers, so nothing was saved.')); return; }
  downloadText(text, exportFileName(state.activeTab === 'watchlist' ? 'watchlist' : 'stocks', 'txt'), 'text/plain;charset=utf-8;');
}
