/// <reference types="bun" />
/**
 * @file Small helpers: storage, escaping, number formats, translated labels and tooltips, copy and download
 */
import { format, Params, pick, t } from '../core/i18n';
import { REGISTRY } from '../core/metrics';
import { numberOrNull } from '../core/screener-ui';
import { CONTROL_TIPS } from '../core/controls/tips';
import { gridTip } from '../core/metrics/grid-tips';
import { columnTip, tipText } from '../core/metrics/tips';
import { holdTableScroll, isPhone } from '../core/phone-menu/phone-menu';
import { phoneTableHeight } from '../core/phone-menu/rules';
import { SectorsDoc } from '../core/sectors';
import { CellFormat, Col, DASH } from './constants';
import { app, el } from './state';

export function lsGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function lsSet(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* quota, private mode or blocked storage */ }
}

export function lsRemove(key: string): void {
  try { localStorage.removeItem(key); } catch { /* blocked storage */ }
}

export function lsGetJson(key: string, fallback: any): any {
  try {
    const raw = lsGet(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[char] || char));
}

export function numberCell(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? '' : String(parsed);
}

export function nanToNull(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

export function formatPercent(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `${parsed.toFixed(2)}%`;
}

export function formatRatio(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : parsed.toFixed(2);
}

export function formatPoints(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `${parsed > 0 ? '+' : ''}${parsed.toFixed(2)} pp`;
}

export function formatInteger(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : Math.round(parsed).toLocaleString('en-US');
}

/** `$` for USD or an unknown currency; any other currency prints the bare amount (named in the column header) so the column stays numeric. */
export function formatMoney(value: unknown, currency?: string | null): string {
  const parsed = numberOrNull(value);
  if (parsed === null) return DASH;
  const sign = parsed < 0 ? '-' : '';
  const unit = foreignCurrency(currency) ? '' : '$';
  const abs = Math.abs(parsed);
  if (abs >= 1e12) return `${sign}${unit}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${unit}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${unit}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${unit}${(abs / 1e3).toFixed(2)}K`;
  return `${sign}${unit}${abs.toFixed(2)}`;
}

/** The reporting currency when it is not USD (TSM: TWD, ASML: EUR), else an empty string. */
export function foreignCurrency(currency: unknown): string {
  const code = String(currency ?? '').trim().toUpperCase();
  return code && code !== 'USD' ? code : '';
}

export function formatPrice(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `$${parsed.toFixed(2)}`;
}

export function sanitizeTicker(value: unknown): string {
  return String(value ?? '').replace(/[^A-Za-z0-9.-]/g, '').toUpperCase().replace(/\./g, '-');
}

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

export function parseDateTs(value: unknown): number {
  if (typeof value !== 'string' || !/\d/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? NaN : parsed;
}

/**
 * A fixed English text of the page chrome in the current language: key `ui.<text>` of the dictionaries, `{name}` params filled.
 * English is the default; a text without an entry stays English (owner answer N7: the whole UI through t())
 */
export function L(text: string, params?: Params): string {
  const key = `ui.${text}`;
  const out = t(key, params);
  return out === key ? format(text, params) : out;
}

/** Header of a metric column: the registry name in the current language, else the translated fixed label */
export function colLabel(col: Col): string {
  const def = REGISTRY.byId[col.key === 'athDateTs' ? 'athDate' : col.key];
  return def ? pick(def.name) : L(col.label);
}

/** The one shape of every quick guide: the head, then what it is, an example and how to read or use it */
function quickTip(head: string, meaning: string, example: string, read: string, readLabel = 'How to read'): string {
  return tipText(head, [meaning, example && `${L('Example')}: ${example}`, read && `${L(readLabel)}: ${read}`]);
}

/** Tooltip of a table column by its key: header, Columns menu row and score badge show the same one (src/core/metrics/tips.ts) */
export function columnTipText(key: string): string {
  const tip = columnTip(key);
  return tip ? quickTip(pick(tip.name), pick(tip.meaning), pick(tip.example), pick(tip.read)) : key;
}

/** Tooltip of a sheet header of one stock by its English label (src/core/metrics/grid-tips.ts); Source and the like are table columns too */
export function gridTipText(header: string): string {
  const tip = gridTip(header);
  if (tip) return quickTip(L(header), pick(tip.meaning), pick(tip.example), pick(tip.read));
  return header === '#' ? columnTipText('#') : L(header);
}

/** Tooltip of a score badge: the score of this stock, what it means and where good and weak start */
export function scoreTipText(key: string, value: number, details = ''): string {
  const tip = columnTip(key);
  if (!tip || !Number.isFinite(value)) return '';
  const colors = app.scoringConfig ? app.scoringConfig.colors : { good: 70, bad: 40 };
  return tipText(`${pick(tip.name)}: ${formatInteger(value)}`, [pick(tip.meaning), L('How to read: from {good} is good (green), below {bad} is weak (red)', colors), details]);
}

/** The tooltips of the toolbar and the top panel in the current language (src/core/controls/tips.ts) */
export function applyControlTips(): void {
  Object.keys(CONTROL_TIPS).forEach(id => {
    const node = document.getElementById(id), tip = CONTROL_TIPS[id];
    if (node) node.title = quickTip(pick(tip.name), pick(tip.does), pick(tip.example), pick(tip.use), 'How to use');
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the legacy path.
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  textarea.remove();
  return ok;
}

export function downloadText(text: string, fileName: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000); // revoking at once can abort the download in Safari and Firefox
}

export function exportFileName(scope: string, extension: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `stocks-${scope.toLowerCase().replace(/\s+/g, '-')}-${stamp}.${extension}`;
}

export function setStatus(message: string, tone: 'info' | 'success' | 'error'): void {
  console.debug(`[${tone}] ${message}`);
}

export function formatByFmt(fmt: CellFormat | 'text', value: number): string {
  return fmt === 'pct' ? formatPercent(value) : fmt === 'x' ? formatRatio(value) : fmt === 'pp' ? formatPoints(value)
    : fmt === 'money' ? formatMoney(value) : fmt === 'price' ? formatPrice(value) : formatInteger(value);
}

// =========================================================================
// 11. Scroll fix: only the table scrolls
// =========================================================================

export function fitTableHeight(): void {
  const rect = el.tableScroll.getBoundingClientRect();
  // below the table: the border of its card, the bottom padding of main (one gutter) and the footer, so the footer ends at the bottom of the window
  const card = el.tableScroll.parentElement;
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  const below = (card ? parseFloat(getComputedStyle(card).borderBottomWidth) : 0) + (main ? parseFloat(getComputedStyle(main).paddingBottom) : 0) + (footer ? footer.getBoundingClientRect().height : 0);
  const max = isPhone() ? phoneTableHeight(window.innerHeight, below) : Math.max(240, window.innerHeight - rect.top - below);
  el.tableScroll.style.maxHeight = `${max}px`;
  holdTableScroll(el.tableScroll);
}

export function secName(doc: SectorsDoc, id: string): string {
  const group = doc.sectors[id] ?? doc.indexes[id];
  return group ? pick(group.name) : id;
}
