/// <reference types="bun" />
/**
 * @file The Signals window
 */
import { getLocale, t } from '../core/i18n';
import { focusOpener } from '../core/phone-menu/phone-menu';
import { filterSignals, parseSignals, signalDates, signalNames, SIGNAL_TYPES, signalText, signalTypeName, SIGNALS_FILE } from '../core/signals';
import { INDEX_TIMEOUT_MS } from './constants';
import { app, el, tickerPage, signalsView, sectorsView } from './state';
import { late } from './late';
import { escapeHtml } from './helpers';
import { feedBase, fetchJson } from './feed';
import { scr } from './screener';
import { openTickerPage } from './ticker-embed';

async function loadSignals(): Promise<void> {
  if (signalsView.status === 'loading' || signalsView.status === 'ready') return;
  signalsView.status = 'loading';
  renderSignals();
  try {
    const doc = parseSignals(await fetchJson(`${feedBase()}${SIGNALS_FILE}`, INDEX_TIMEOUT_MS));
    signalsView.doc = doc;
    signalsView.status = doc ? 'ready' : 'missing';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    signalsView.status = /^404\b/.test(message) ? 'missing' : 'failed'; // no file yet: the first run with signals has not happened
    signalsView.error = message;
  }
  renderSignals();
}

function signalsSelect(id: string, value: string, all: string, options: Array<{ value: string; label: string }>): string {
  return `<select id="${id}" class="ui-input ui-sm">${[{ value: '', label: all }].concat(options).map(o => `<option value="${escapeHtml(o.value)}"${o.value === value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`;
}

export function renderSignals(): void {
  el.signalsPage.hidden = !signalsView.open;
  if (!signalsView.open) return;
  const locale = getLocale();
  const doc = signalsView.doc;
  if (signalsView.status !== 'ready' || !doc) {
    const text = signalsView.status === 'failed' ? t('signals.failed', { error: signalsView.error }) : signalsView.status === 'missing' ? t('signals.none') : t('signals.loading');
    el.signalsBody.innerHTML = `<p class="scr-muted" id="signals-message">${escapeHtml(text)}</p>`;
    return;
  }
  const dates = signalDates(doc);
  if (signalsView.date && dates.indexOf(signalsView.date) < 0) signalsView.date = '';
  const names = signalNames(scr.base.concat(scr.repoOwn), app.scoringConfig);
  const shown = filterSignals(doc.signals, { date: signalsView.date, type: signalsView.type });
  const filters = `<div class="sig-filters">
    <label class="scr-label">${escapeHtml(t('signals.date'))} ${signalsSelect('signals-date', signalsView.date, t('signals.allDates'), dates.map(d => ({ value: d, label: d })))}</label>
    <label class="scr-label">${escapeHtml(t('signals.type'))} ${signalsSelect('signals-type', signalsView.type, t('signals.allTypes'), SIGNAL_TYPES.map(type => ({ value: type, label: signalTypeName(type, locale) })))}</label>
    <span class="scr-muted" id="signals-count">${escapeHtml(t('signals.count', { count: shown.length, total: doc.signals.length, days: doc.retentionDays }))}${doc.pendingExits.length ? ` · ${escapeHtml(t('signals.pending', { count: doc.pendingExits.length }))}` : ''}</span>
  </div>`;
  const rows = shown.map(sig => `<tr data-signal-type="${sig.type}"><td>${escapeHtml(sig.date)}</td><td><button type="button" class="tp-open" data-sig-ticker="${escapeHtml(sig.ticker)}">${escapeHtml(sig.ticker)}</button></td><td>${escapeHtml(signalTypeName(sig.type, locale))}</td><td>${escapeHtml(signalText(sig, names, locale))}</td></tr>`).join('');
  el.signalsBody.innerHTML = `${filters}${shown.length
    ? `<div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="signals-table"><thead><tr><th>${escapeHtml(t('signals.date'))}</th><th>${escapeHtml(t('signals.ticker'))}</th><th>${escapeHtml(t('signals.type'))}</th><th>${escapeHtml(t('signals.signal'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<p class="scr-muted" id="signals-message">${escapeHtml(doc.signals.length ? t('signals.empty') : t('signals.none'))}</p>`}`;
}

export function setSignalsOpen(open: boolean): void {
  if (open && sectorsView.open) late.setSectorsOpen(false);
  signalsView.open = open;
  el.signalsBtn.setAttribute('aria-expanded', String(open));
  renderSignals();
  if (open) { void loadSignals(); el.signalsClose.focus(); } else focusOpener(el.signalsBtn);
}

export function bindSignalsEvents(): void {
  el.signalsBtn.addEventListener('click', () => setSignalsOpen(!signalsView.open));
  el.signalsClose.addEventListener('click', () => setSignalsOpen(false));
  el.signalsPage.addEventListener('click', (event: any) => {
    if (event.target === el.signalsPage) { setSignalsOpen(false); return; }
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-sig-ticker]') : null;
    if (button) openTickerPage(button.dataset.sigTicker);
  });
  el.signalsPage.addEventListener('change', (event: any) => {
    const target = event.target;
    if (!target) return;
    if (target.id === 'signals-date') signalsView.date = target.value;
    else if (target.id === 'signals-type') signalsView.type = target.value;
    else return;
    renderSignals();
  });
  // registered before the ticker page's handler: Esc closes the ticker page first, then the Signals view
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && signalsView.open && !tickerPage.ticker && !app.guideOpen) setSignalsOpen(false); });
}
