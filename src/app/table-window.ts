/// <reference types="bun" />
/**
 * @file The mounted window of the catalog rows: only what is near the viewport is in the DOM
 */
import { Col, CATALOG_WINDOW, CATALOG_MARGIN, CATALOG_STEP } from './constants';
import { app, el, state, ViewAnchor } from './state';
import { isCatalogTab } from './catalog';
import { visibleCols, stockRowHtml, catalogColspan } from './cells';

/**
 * The catalog keeps at most CATALOG_WINDOW rows in the DOM, however long the list is. Rows before and after the window are one
 * spacer row each (as tall as the rows they stand for), so the scrollbar and the scroll offsets stay true. Mounting costs about
 * 6 microseconds per cell and every mounted row is laid out again with each change, so a DOM that only grows (1400 rows = 0.9 s per
 * rebuild) gets slower the further the reader scrolls; a fixed window costs the same at row 50 and at row 5000.
 */
function catalogSpacerHtml(side: 'top' | 'bottom', rows: number): string {
  return `<tr id="catalog-${side}-spacer" aria-hidden="true"><td colspan="${catalogColspan()}" style="height:${Math.round(rows * app.catalogRowHeight)}px;padding:0;border:0"></td></tr>`;
}

export function catalogWindowHtml(from: number, to: number, cols: Col[]): string {
  const ids = app.catalogVisibleIds;
  let html = from > 0 ? catalogSpacerHtml('top', from) : '';
  for (let i = from; i < to; i++) html += stockRowHtml(ids[i], i, cols);
  if (to < ids.length) html += catalogSpacerHtml('bottom', ids.length - to);
  return html;
}

/**
 * The median height of the mounted rows: a few rows wrap to two or three lines (long flags, names), and with a window of 60 rows
 * the first row alone can be such a row; a spacer sized by it would put the rows far away from where the scroll offset looks for them.
 */
export function measureCatalogRowHeight(): void {
  const heights = (Array.from(el.tableBody.querySelectorAll('tr[data-key]')) as HTMLElement[]).map(row => row.getBoundingClientRect().height).sort((a, b) => a - b);
  const height = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  if (height <= 10 || Math.abs(height - app.catalogRowHeight) < 0.5) return;
  app.catalogRowHeight = height;
  // the spacers were sized with the old height (another list, a language with longer texts): resize them, or the scroll offset
  // would point at rows far from the mounted window and the next scroll would jump
  const len = app.catalogVisibleIds.length;
  const top = el.tableBody.querySelector('#catalog-top-spacer td') as HTMLElement | null;
  const bottom = el.tableBody.querySelector('#catalog-bottom-spacer td') as HTMLElement | null;
  if (top) top.style.height = `${Math.round(app.catalogRenderedFrom * height)}px`;
  if (bottom) bottom.style.height = `${Math.round(Math.max(0, len - app.catalogRenderedCount) * height)}px`;
}

/** Replaces the mounted rows with [from, to) from scratch (a jump, a new sort or filter, a restored position). */
function mountCatalogRows(from: number, to: number): void {
  app.catalogRenderedFrom = from;
  app.catalogRenderedCount = to;
  el.tableBody.innerHTML = catalogWindowHtml(from, to, visibleCols());
  measureCatalogRowHeight();
  rememberCatalogColumnWidths();
}

/**
 * Rows in the window: CATALOG_WINDOW, more on a viewport so tall that the window would move on every step of scrolling
 * (the viewport plus a margin on both sides must fit with room to spare).
 */
export function catalogWindowRows(): number {
  return Math.max(CATALOG_WINDOW, Math.ceil((app.catalogViewRows + 2 * CATALOG_MARGIN + 2) / CATALOG_STEP) * CATALOG_STEP);
}

/** Start of the window that puts row `at` at the top of a viewport in the middle of the window (what ensureCatalogWindow keeps while scrolling). */
export function catalogWindowFrom(at: number): number {
  const size = catalogWindowRows();
  const around = Math.max(0, Math.floor((size - app.catalogViewRows) / 2));
  return Math.max(0, Math.min(app.catalogVisibleIds.length - size, at - around));
}

/** Position in catalogVisibleIds of the first remembered row of the anchor that is still listed, -1 when none is. */
export function catalogAnchorIndex(anchor: ViewAnchor): number {
  if (!app.store || !anchor.rows.length) return -1;
  const wanted = new Map<string, number>();
  anchor.rows.forEach((row, i) => { if (!wanted.has(row.key)) wanted.set(row.key, i); });
  let best = -1;
  let bestRank = Infinity;
  const ids = app.catalogVisibleIds;
  for (let i = 0; i < ids.length; i++) {
    const rank = wanted.get(app.store.ticker[ids[i]]);
    if (rank !== undefined && rank < bestRank) { best = i; bestRank = rank; if (rank === 0) break; }
  }
  return best;
}

/** Position of the row that will stand at the top of the viewport once row `at` is back at its remembered offset: the rows above it may have left the list. */
export function catalogAnchorTop(anchor: ViewAnchor, at: number): number {
  const key = app.store ? app.store.ticker[app.catalogVisibleIds[at]] : '';
  const row = anchor.rows.find(item => item.key === key);
  return row ? Math.max(0, at - Math.max(0, Math.ceil(row.offset / app.catalogRowHeight))) : at;
}

/** Mounts the window around one row of the catalog (a saved scroll position). */
export function mountCatalogWindow(center: number): void {
  const from = catalogWindowFrom(center);
  mountCatalogRows(from, Math.min(app.catalogVisibleIds.length, from + catalogWindowRows()));
}

/**
 * Moves the window to [newFrom, newTo): rows that leave are removed, rows that enter are added at that end, the rows in
 * between stay (no rebuild); the row at the top of the viewport is kept at the same place on the screen.
 */
function slideCatalogWindow(newFrom: number, newTo: number): void {
  const oldFrom = app.catalogRenderedFrom;
  const oldTo = app.catalogRenderedCount;
  if (newFrom === oldFrom && newTo === oldTo) return;
  if (newTo <= oldFrom || newFrom >= oldTo) { mountCatalogRows(newFrom, newTo); return; } // nothing in common: a jump
  const ids = app.catalogVisibleIds;
  const cols = visibleCols();
  const tbody = el.tableBody;
  const rows = Array.from(tbody.querySelectorAll('tr[data-key]')) as HTMLElement[]; // rows[k] is the row oldFrom + k
  const kept = rows.slice(Math.max(0, newFrom - oldFrom), Math.min(rows.length, newTo - oldFrom));
  if (!kept.length) { mountCatalogRows(newFrom, newTo); return; }
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  const anchor = kept.find(row => row.getBoundingClientRect().bottom > headBottom) || kept[0];
  const anchorTop = anchor.getBoundingClientRect().top;
  for (let i = oldFrom; i < Math.min(newFrom, oldTo); i++) rows[i - oldFrom].remove();
  for (let i = Math.max(newTo, oldFrom); i < oldTo; i++) rows[i - oldFrom].remove();
  if (newFrom < oldFrom) {
    let html = '';
    for (let i = newFrom; i < oldFrom; i++) html += stockRowHtml(ids[i], i, cols);
    kept[0].insertAdjacentHTML('beforebegin', html);
  }
  if (newTo > oldTo) {
    let html = '';
    for (let i = oldTo; i < newTo; i++) html += stockRowHtml(ids[i], i, cols);
    kept[kept.length - 1].insertAdjacentHTML('afterend', html);
  }
  const top = tbody.querySelector('#catalog-top-spacer') as HTMLElement | null;
  const bottom = tbody.querySelector('#catalog-bottom-spacer') as HTMLElement | null;
  if (newFrom > 0) {
    if (top) (top.firstElementChild as HTMLElement).style.height = `${Math.round(newFrom * app.catalogRowHeight)}px`;
    else tbody.insertAdjacentHTML('afterbegin', catalogSpacerHtml('top', newFrom));
  } else if (top) top.remove();
  if (newTo < ids.length) {
    if (bottom) (bottom.firstElementChild as HTMLElement).style.height = `${Math.round((ids.length - newTo) * app.catalogRowHeight)}px`;
    else tbody.insertAdjacentHTML('beforeend', catalogSpacerHtml('bottom', ids.length - newTo));
  } else if (bottom) bottom.remove();
  app.catalogRenderedFrom = newFrom;
  app.catalogRenderedCount = newTo;
  el.tableScroll.scrollTop += anchor.getBoundingClientRect().top - anchorTop;
  rememberCatalogColumnWidths();
}

/**
 * Position of the row at the top of the viewport. Read from the mounted rows while they cover the viewport's top: rows that wrap are
 * taller than catalogRowHeight, so the scroll offset alone is some rows off. Outside the mounted rows (a jump) the offset decides.
 */
function catalogTopRow(): number {
  const rows = el.tableBody.querySelectorAll('tr[data-key]');
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  if (rows.length && rows[0].getBoundingClientRect().top <= headBottom + 1 && rows[rows.length - 1].getBoundingClientRect().bottom > headBottom + 1) {
    let low = 0;
    let high = rows.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[middle].getBoundingClientRect().bottom > headBottom + 1) high = middle;
      else low = middle + 1;
    }
    return app.catalogRenderedFrom + low;
  }
  return Math.max(0, Math.min(app.catalogVisibleIds.length - 1, Math.floor(el.tableScroll.scrollTop / app.catalogRowHeight)));
}

/** Called while scrolling: when the viewport gets within CATALOG_MARGIN rows of an end of the window, the window moves (in steps) to keep the viewport in its middle. */
function ensureCatalogWindow(): void {
  if (!isCatalogTab(state.activeTab)) return;
  const len = app.catalogVisibleIds.length;
  if (!len) return;
  const box = el.tableScroll;
  const first = catalogTopRow();
  const visible = Math.ceil(box.clientHeight / app.catalogRowHeight);
  app.catalogViewRows = Math.max(1, visible);
  const size = catalogWindowRows();
  const last = Math.min(len - 1, first + visible);
  const needAbove = app.catalogRenderedFrom > 0 && first - CATALOG_MARGIN < app.catalogRenderedFrom;
  const needBelow = app.catalogRenderedCount < len && last + CATALOG_MARGIN >= app.catalogRenderedCount;
  if (!needAbove && !needBelow) return;
  const around = Math.floor((size - visible) / 2);
  let newFrom = Math.max(0, Math.floor((first - around) / CATALOG_STEP) * CATALOG_STEP);
  const newTo = Math.min(len, newFrom + size);
  if (newTo - newFrom < size) newFrom = Math.max(0, newTo - size);
  slideCatalogWindow(newFrom, newTo);
}

let catalogWindowFrame = 0;

export function scheduleCatalogWindow(): void {
  if (catalogWindowFrame) return;
  catalogWindowFrame = requestAnimationFrame(() => {
    catalogWindowFrame = 0;
    ensureCatalogWindow();
  });
}

/**
 * Column widths come from the mounted rows (automatic table layout), so rows scrolling in and out would make the columns
 * breathe. A column only ever grows: the widest width seen is kept as its minimum for as long as the column exists.
 */
const catalogColumnWidths = new Map<string, number>();

function catalogColumnKey(th: HTMLElement): string {
  const sorter = th.querySelector('button[data-sort]') as HTMLElement | null;
  return sorter && sorter.dataset.sort ? sorter.dataset.sort : '';
}

export function applyCatalogColumnWidths(): void {
  el.tableHead.querySelectorAll('tr:first-child th').forEach((cell: Element) => {
    const th = cell as HTMLElement;
    const width = catalogColumnWidths.get(catalogColumnKey(th));
    if (width) th.style.minWidth = `${width}px`;
  });
}

export function rememberCatalogColumnWidths(): void {
  // all reads first, then the writes: a style write between two reads makes every next read lay the whole table out again
  const grown: Array<[HTMLElement, number]> = [];
  el.tableHead.querySelectorAll('tr:first-child th').forEach((cell: Element) => {
    const th = cell as HTMLElement;
    const key = catalogColumnKey(th);
    if (!key) return;
    const width = th.getBoundingClientRect().width;
    if (width > (catalogColumnWidths.get(key) || 0) + 0.5) {
      catalogColumnWidths.set(key, width);
      grown.push([th, width]);
    }
  });
  for (const [th, width] of grown) th.style.minWidth = `${width}px`;
}

/** History pages: how far the bottom of the viewport is through the rows (0 = the top, 1 = the bottom). */
export const PREFETCH_AT = 0.5;

export function scrolledShare(): number {
  const box = el.tableScroll;
  return box.scrollHeight > 0 ? (box.scrollTop + box.clientHeight) / box.scrollHeight : 0;
}
