/// <reference types="bun" />
/**
 * @file The language switch, the Guide and the events of the screener panel
 */
import { getLocale, pick, setLocale, t } from '../core/i18n';
import { groupMetrics, MetricDef, REGISTRY } from '../core/metrics';
import { focusOpener } from '../core/phone-menu/phone-menu';
import { ruleBlocks } from '../core/scoring/buy-settings';
import { settingsGuideHtml } from '../core/scoring/buy-settings-view';
import { app, el, tickerPage } from './state';
import { late } from './late';
import { escapeHtml, L, applyControlTips } from './helpers';
import { GUIDE_SECTIONS, screener, renderScreener } from './screener';
import { syncSearchInput } from './rows';
import { renderMembersChip } from './members';
import { render } from './table';
import { renderTickerPage } from './ticker-page';
import { renderSignals, bindSignalsEvents } from './signals';
import { renderSectors, renderSectorsZoom, bindSectorsEvents } from './sectors';
import { ruleTools, renderSettings, bindSettingsEvents } from './settings';
import { onHashChange } from './screener-data';

// ---- language switch and guide ----

export function applyLanguage(): void {
  const locale = getLocale();
  document.documentElement.lang = locale;
  el.langSwitch.querySelectorAll('[data-lang]').forEach((button: any) => button.setAttribute('aria-pressed', String(button.dataset.lang === locale)));
  el.guideBtn.setAttribute('aria-label', t('guide.open.tip'));
  applyControlTips();
  el.guideTitle.textContent = t('guide.title');
  el.guideSearch.placeholder = t('guide.search');
  el.guideClose.title = t('guide.close');
  el.guideClose.setAttribute('aria-label', t('guide.close'));
  el.signalsBtn.textContent = t('signals.open');
  el.signalsTitle.textContent = t('signals.title');
  el.signalsClose.title = t('signals.close');
  el.signalsClose.setAttribute('aria-label', t('signals.close'));
  el.sectorsBtn.textContent = t('sectors.open');
  el.sectorsTitle.textContent = t('sectors.title');
  el.sectorsClose.title = t('sectors.close');
  el.sectorsClose.setAttribute('aria-label', t('sectors.close'));
  el.sectorsZoomClose.title = t('sectors.close');
  el.sectorsZoomClose.setAttribute('aria-label', t('sectors.close'));
  // the static texts of index.html carry their English text as the key: data-i18n (text), -title, -placeholder, -aria (aria-label)
  document.querySelectorAll('[data-i18n]').forEach((node: any) => { node.textContent = L(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((node: any) => { node.title = L(node.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node: any) => { node.placeholder = L(node.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-aria]').forEach((node: any) => { node.setAttribute('aria-label', L(node.dataset.i18nAria)); });
  [app.exchangeDd, app.sectorDd, app.columnsDd].forEach(dd => dd?.relabel());
  syncSearchInput();
  app.filtersSig = ''; // the exchange and sector summaries are texts of the current language
  late.applyTheme(); // the theme button's title is a text of the current language
}

export function switchLanguage(locale: string): void {
  setLocale(locale);
  screener.languageChanged();
  app.catalogTypeCache = null; // the shown texts of the text columns changed
  applyLanguage();
  renderScreener();
  late.syncScreenerToggle();
  renderGuide();
  renderSettings();
  renderSignals();
  renderSectors();
  renderSectorsZoom();
  renderMembersChip();
  render();
  if (tickerPage.ticker) renderTickerPage();
}

function paragraphs(text: string): string {
  return text.split('\n\n').map(part => `<p>${escapeHtml(part)}</p>`).join('');
}

function guideMetricHtml(m: MetricDef): string {
  return `<article class="guide-metric" id="guide-m-${escapeHtml(m.id)}" data-metric="${escapeHtml(m.id)}">
    <h4>${escapeHtml(pick(m.name))} <code>${escapeHtml(m.id)}</code>${m.source === 'planned' ? ` <span class="scr-flag">${escapeHtml(t('guide.planned'))}</span>` : ''}</h4>
    <p class="guide-short">${escapeHtml(pick(m.short))}</p>
    <p class="guide-formula"><span class="guide-label">${escapeHtml(t('guide.formula'))}:</span> <code>${escapeHtml(m.formula)}</code></p>
    ${paragraphs(pick(m.guide))}
    ${m.nullWhen ? `<p><span class="guide-label">${escapeHtml(t('guide.nullWhen'))}:</span> ${escapeHtml(pick(m.nullWhen))}</p>` : ''}
    ${m.sectorNotes ? `<p><span class="guide-label">${escapeHtml(t('guide.sectorNotes'))}:</span> ${escapeHtml(pick(m.sectorNotes))}</p>` : ''}
  </article>`;
}

export function renderGuide(): void {
  el.guidePanel.hidden = !app.guideOpen;
  if (!app.guideOpen) return;
  const query = String(el.guideSearch.value || '').trim().toLowerCase();
  const hit = (text: string) => !query || text.toLowerCase().includes(query);
  const sections = GUIDE_SECTIONS.filter(key => hit(`${t(`guide.s.${key}.title`)} ${t(`guide.s.${key}.body`)}`))
    .map(key => `<section class="guide-section" data-section="${key}"><h3>${escapeHtml(t(`guide.s.${key}.title`))}</h3>${paragraphs(t(`guide.s.${key}.body`))}</section>`).join('') + settingsGuideHtml(ruleBlocks(app.baseScoringConfig), ruleTools, hit);
  const groups = groupMetrics(REGISTRY.metrics.filter(m => m.appliesTo.indexOf('stock') >= 0)).map(group => { // stock metrics only: ETFs are in the hub
    const metrics = group.metrics.filter(m => hit([m.id, m.name.en, m.name.ru, pick(m.short), pick(m.guide), m.formula].join(' ')));
    return metrics.length ? `<section class="guide-group" data-group="${group.id}"><h3>${escapeHtml(pick(group.title))} <span class="scr-muted">${metrics.length}</span></h3>${metrics.map(guideMetricHtml).join('')}</section>` : '';
  }).join('');
  el.guideBody.innerHTML = sections || groups
    ? `${sections ? `<h2 class="guide-h2">${escapeHtml(t('guide.sections'))}</h2>${sections}` : ''}${groups ? `<h2 class="guide-h2">${escapeHtml(t('guide.metrics'))}</h2>${groups}` : ''}`
    : `<p class="scr-muted">${escapeHtml(t('guide.empty'))}</p>`;
}

function setGuideOpen(open: boolean): void {
  app.guideOpen = open;
  el.guideBtn.setAttribute('aria-expanded', String(open));
  renderGuide();
  if (open) el.guideSearch.focus();
  else focusOpener(el.guideBtn);
}

export function bindScreenerEvents(): void {
  screener.bindPanel(el.screenerPanel);
  el.langSwitch.addEventListener('click', (event: any) => {
    const button = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-lang]') : null;
    if (button) switchLanguage(button.dataset.lang);
  });
  el.guideBtn.addEventListener('click', () => setGuideOpen(!app.guideOpen));
  el.guideClose.addEventListener('click', () => setGuideOpen(false));
  el.guidePanel.addEventListener('click', (event: any) => { if (event.target === el.guidePanel) setGuideOpen(false); });
  el.guideSearch.addEventListener('input', () => renderGuide());
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && app.guideOpen) setGuideOpen(false); });
  window.addEventListener('hashchange', onHashChange);
  bindSettingsEvents();
  bindSignalsEvents();
  bindSectorsEvents();
}
