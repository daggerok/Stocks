/// <reference types="bun" />
/**
 * @file The ticker page: drawing its sections, clicks and the pull at its edges
 */
import { getLocale, pick, t } from '../core/i18n';
import { isNumericMetric, REGISTRY } from '../core/metrics';
import { cleanTickers, groupName, groupsOf, setGroup } from '../core/screener';
import { numberOrNull } from '../core/screener-ui';
import { filterFromX, similarTo } from '../core/similar';
import { RESEARCH_KINDS } from '../core/research';
import {
  EDGE_START, EdgePull, edgeTouch, edgeWheel, historyPages, PRICE_PERIODS, PricePoint, pricePoints, shownIntervals, STATEMENTS_VIEWS, toggleInterval, TvInterval,
  TV_INTERVALS, tvChartUrl,
} from '../core/ticker';
import { pageTip, segHtml } from '../core/ticker-page/html';
import { payoutsHtml } from '../core/ticker-page/dividends';
import { feedStatementsHtml, hasStatements, viewSwitchHtml } from '../core/ticker-page/statements';
import { createTvView } from '../core/ticker-page/tv-view';
import { closeZoom, restoreZoom, toggleZoom } from '../core/ticker-page/zoom';
import { CHART_HOST } from './constants';
import { app, el, state, metaCache, tickerPage } from './state';
import { escapeHtml, formatMoney, formatPrice, columnTipText } from './helpers';
import { loadMeta, fetchPage } from './feed';
import { screener, scr, optionHtml, applyPeers, takenIds, persistOwn, screenerUniverse } from './screener';
import { research, persistResearch, loadRepoResearch, exportResearch, importResearchFiles } from './research';
import { dcfTabHtml, onDcfInput } from './dcf';
import {
  narrowPage, priceHistory, priceLoads, paneHtmls, saveTickerPageChoices, tickerLoads, tickerSpy, metaTried, persistSimilar, similarContext, similarMetrics,
  similarGroupTitle, metricLabel, metricValueText, openTickerPage, chartSymbols, tickerPageTabs, paneOf, jumpTickerPage, queueTickerSpy, wideHead, statementsNow,
  fundamentalsShown, renderFundamentalsEmbed, reportEmbed, chainNow, queueScroll, syncFundSwitches, setFundSwitch, reportTabs, wrapTickerPage, watchFundamentalsLoad,
  closeTickerPage, paneReady,
} from './ticker-embed';
import { overviewTabHtml, peersTabHtml } from './ticker-tabs';

function similarTabHtml(ticker: string, index: number): string {
  const ctx = similarContext();
  if (!ctx) return '';
  const config = app.similarConfig;
  if (!config) return `<section class="tp-section" data-tp-section="similar"><h3>${escapeHtml(t('similar.title', { ticker }))}</h3><p class="scr-muted">${escapeHtml(t('similar.noConfig'))}</p></section>`;
  if (tickerPage.group !== 'custom' && !config.groups.some(g => g.id === tickerPage.group)) tickerPage.group = config.groups[0].id;
  const metrics = similarMetrics();
  const result = similarTo(ctx.ctx, index, metrics, config);
  app.lastSimilar = { ticker, metrics, result };
  const pickedKnown = Object.keys(tickerPage.picked).some(key => result.hits.some(hit => hit.ticker === key));
  if (!pickedKnown) result.hits.slice(0, 3).forEach(hit => { tickerPage.picked[hit.ticker] = true; }); // the three closest are picked to start with
  const seg = config.groups.map(g => ({ id: g.id, label: pick(g.title) })).concat([{ id: 'custom', label: t('similar.custom') }])
    .map(item => `<button type="button" class="ui-chip" data-tp-act="group" data-value="${item.id}" aria-pressed="${tickerPage.group === item.id}">${escapeHtml(item.label)}</button>`).join('');
  const custom = tickerPage.group === 'custom'
    ? `<input type="text" id="tp-custom" class="ui-input ui-sm tp-custom" list="tp-metric-list" value="${escapeHtml(tickerPage.custom.join(', '))}" placeholder="${escapeHtml(t('similar.custom.placeholder'))}" title="${escapeHtml(t('similar.custom.tip'))}" aria-label="${escapeHtml(t('similar.custom'))}" />
       <datalist id="tp-metric-list">${REGISTRY.metrics.filter(isNumericMetric).map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(pick(m.name))}</option>`).join('')}</datalist>`
    : '';
  const scopeText = result.scope === 'sector'
    ? t('similar.scope.sector', { sector: result.sector || '', count: result.groupRows })
    : t('similar.scope.market', { count: result.groupRows, min: config.minSectorRows });
  const info = result.usable.length
    ? `${scopeText}; ${t('similar.using', { count: result.usable.length, metrics: result.usable.map(metricLabel).join(', ') })}; ${t('similar.needed', { count: result.needed })}${result.skipped.length ? `; ${t('similar.skipped', { ticker, metrics: result.skipped.map(metricLabel).join(', ') })}` : ''}`
    : scopeText;
  const s = app.store;
  const rows = result.hits.map((hit, k) => `<tr data-hit="${escapeHtml(hit.ticker)}">
      <td><input type="checkbox" class="ui-check" data-tp-pick="${escapeHtml(hit.ticker)}" ${tickerPage.picked[hit.ticker] ? 'checked' : ''} aria-label="${escapeHtml(`${t('similar.col.pick')} ${hit.ticker}`)}" /></td>
      <td class="tp-num">${k + 1}</td>
      <td><button type="button" class="tp-link" data-tp-open="${escapeHtml(hit.ticker)}">${escapeHtml(hit.ticker)}</button></td>
      <td>${escapeHtml(s ? s.name[hit.index] : '')}</td>
      <td class="tp-num tp-sim">${hit.similarity.toFixed(1)}%</td>
      <td class="tp-num">${hit.common}</td>
      <td class="tp-diff">${hit.differences.map(d => escapeHtml(`${metricLabel(d.metric)} ${metricValueText(d.metric, d.x)} vs ${metricValueText(d.metric, d.y)} (${t(d.gap > 0 ? 'similar.higher' : 'similar.lower')})`)).join('<br>')}</td>
    </tr>`).join('');
  const names = Object.keys(scr.peers).sort();
  const inGroups = groupsOf(scr.peers, ticker);
  const groupSelect = `<select id="tp-peer-group" class="ui-input ui-sm" aria-label="${escapeHtml(t('similar.addTo'))}">${names.map(name => optionHtml(name, name, inGroups.indexOf(name) >= 0 && inGroups[0] === name)).join('')}${optionHtml('', t('similar.groupNew'), !names.length)}</select>
    <input type="text" id="tp-peer-name" class="ui-input ui-sm" placeholder="${escapeHtml(t('similar.groupName'))}" aria-label="${escapeHtml(t('similar.groupName'))}" value="${escapeHtml(names.length ? '' : `${ticker} peers`)}" />`;
  const pct = Math.round(config.tolerance * 100);
  return `<section class="tp-section" data-tp-section="similar">
    <div class="tp-row"><h3>${escapeHtml(t('similar.title', { ticker }))}</h3>
      <span class="scr-label">${escapeHtml(t('similar.group'))}</span><div class="tp-pills" role="group">${seg}</div>${custom}</div>
    <p class="scr-muted" id="tp-similar-info">${escapeHtml(info)}</p>
    <p class="scr-muted">${escapeHtml(inGroups.length ? t('similar.inGroups', { ticker, names: inGroups.join(', ') }) : t('similar.noGroups', { ticker }))}</p>
    ${result.hits.length ? `<div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="tp-similar-table">
      <thead><tr><th>${escapeHtml(t('similar.col.pick'))}</th><th class="tp-num">#</th><th>${escapeHtml(t('similar.col.ticker'))}</th><th>${escapeHtml(t('similar.col.name'))}</th><th class="tp-num" title="${escapeHtml(t('similar.col.similarity.tip'))}">${escapeHtml(t('similar.col.similarity'))}</th><th class="tp-num">${escapeHtml(t('similar.col.common'))}</th><th>${escapeHtml(t('similar.col.diff', { ticker }))}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>` : `<p class="scr-error">${escapeHtml(t('similar.none', { ticker }))}</p>`}
    <div class="scr-ed-foot">
      ${groupSelect}
      <button type="button" class="dd-act" data-tp-act="add-peers" title="${escapeHtml(t('similar.addTo.tip', { ticker }))}">${escapeHtml(t('similar.addTo'))}</button>
      <button type="button" class="dd-act" data-tp-act="make-filter" title="${escapeHtml(t('similar.filter.tip', { ticker, pct }))}" ${result.usable.length ? '' : 'disabled'}>${escapeHtml(t('similar.filter', { ticker }))}</button>
      ${tickerPage.message && tickerPage.messageAt === 'similar' ? `<span class="scr-muted" id="tp-message">${escapeHtml(tickerPage.message)}</span>` : ''}
    </div>
  </section>`;
}

/** Fills a slot when its content changed (`always`: a form whose typed text may differ from what it shows) */
function fillSlot(name: string, html: string, always = false): void {
  const slot: any = el.tickerPageContent.querySelector(`[data-tp-slot="${name}"]`);
  if (!always && paneHtmls.get(slot) === html) return;
  paneHtmls.set(slot, html);
  slot.innerHTML = html;
}

/** Remembers the section at the top of the view; the returned step puts it back where it was after the page above it changed */
function holdTickerPlace(): () => void {
  const body = el.tickerPageBody;
  const scroll = body.scrollTop;
  const line = body.getBoundingClientRect().top + 1;
  const pane = tickerPageTabs().map(paneOf).filter(p => !p.hidden && p.getBoundingClientRect().top <= line).pop();
  const top = pane ? pane.getBoundingClientRect().top : 0;
  return () => { if (body.scrollTop !== scroll) body.scrollTop = scroll; if (pane && !pane.hidden && scroll > 0 && !tickerSpy.jump) { const moved = pane.getBoundingClientRect().top - top; if (moved) body.scrollTop += moved; } };
}

export function renderTickerPage(): void {
  const ticker = tickerPage.ticker;
  if (!ticker) return;
  const s = app.store;
  const index = s ? s.keyIndex.get(ticker) : undefined;
  el.tickerPageTitle.textContent = index === undefined || !s ? ticker : `${ticker} · ${s.name[index]}`;
  el.tickerPageClose.title = t('tp.close');
  el.tickerPageClose.setAttribute('aria-label', t('tp.close'));
  const none = index === undefined || !s;
  el.tickerPageNone.hidden = !none;
  if (none) {
    el.tickerPageTabs.innerHTML = '';
    el.tickerPageTabs.dataset.tabs = '';
    el.tickerPageEnd.hidden = true;
    el.tickerPageNone.textContent = t(state.loading ? 'tp.loading' : 'tp.noStock', { ticker });
    el.tickerPageContent.querySelectorAll('[data-tp-pane]').forEach((pane: any) => { pane.hidden = true; });
    app.tvView?.show(null);
    renderFundamentalsEmbed(false);
    reportEmbed();
    reportTabs();
    return;
  }
  ensureTickerPageData(ticker);
  const place = holdTickerPlace();
  const tabs = tickerPageTabs();
  if (!tabs.some(tab => tab === tickerPage.tab)) tickerPage.tab = tabs[0];
  const tabsKey = `${getLocale()} ${tabs.join(' ')}`;
  if (el.tickerPageTabs.dataset.tabs !== tabsKey) { // drawn again only when they change, so the strip keeps its scroll
    el.tickerPageTabs.dataset.tabs = tabsKey;
    const chartPill = CHART_HOST ? `<button type="button" role="tab" class="ui-chip" data-tp-go="chart" aria-selected="false">${escapeHtml(t('tp.tab.chart'))}</button>` : '';
    el.tickerPageTabs.innerHTML = chartPill + tabs.map(tab => `<button type="button" role="tab" class="ui-chip" data-tp-tab="${tab}" aria-selected="${tickerPage.tab === tab}">${escapeHtml(t(`tp.tab.${tab}`))}</button>`).join('');
  }
  el.tickerPageContent.querySelectorAll('[data-tp-pane]').forEach((pane: any) => {
    pane.hidden = !tabs.some(tab => tab === pane.dataset.tpPane);
    pane.querySelector('.tp-pane-title').textContent = t(`tp.title.${pane.dataset.tpPane}`);
  });
  const focused: any = document.activeElement;
  const focusKey = focused && focused.dataset && el.tickerPageBody.contains(focused) ? tickerFocusKey(focused) : '';
  const meta = metaCache.has(ticker) ? metaCache.get(ticker) : null;
  const loading = `<p class="scr-muted">${escapeHtml(t('tp.loading', { ticker }))}</p>`;
  renderTickerChart(ticker);
  fillSlot('overview', overviewTabHtml(ticker, index));
  renderStatements(ticker, meta, loading);
  fillSlot('dividends', !paneReady(ticker, 'dividends') ? loading : meta ? payoutsPaneHtml(ticker, index, meta) : '');
  fillSlot('similar', peersTabHtml(ticker, index) + similarTabHtml(ticker, index), true);
  const message = tickerPage.message && tickerPage.messageAt === 'dcf' ? `<p class="scr-muted" id="tp-message">${escapeHtml(tickerPage.message)}</p>` : '';
  fillSlot('dcf', paneReady(ticker, 'dcf') ? message + dcfTabHtml(ticker, index, meta) : loading, true);
  restoreZoom(el.tickerPageContent);
  el.tickerPageEnd.hidden = false;
  el.tickerPageEndText.textContent = t(CHART_HOST ? 'tp.end.chart' : 'tp.end.top');
  el.tickerPageEndBtn.textContent = t(CHART_HOST ? 'tp.end.btn.chart' : 'tp.end.btn.top');
  place();
  if (focusKey) { const again: any = el.tickerPageBody.querySelector(focusKey); if (again && again !== document.activeElement && typeof again.focus === 'function') again.focus({ preventScroll: true }); }
  queueTickerSpy(true);
  reportEmbed();
  reportTabs();
}

/** What finds the focused control again after a redraw: a DCF field or a pill of the page */
function tickerFocusKey(node: any): string {
  const kept: Array<[string, string]> = [['dcf', 'data-dcf'], ['tpStatements', 'data-tp-statements'], ['tpPrice', 'data-tp-price'], ['tpInterval', 'data-tp-interval']];
  const own = kept.filter(k => node.dataset[k[0]])[0];
  return own ? `[${own[1]}="${node.dataset[own[0]]}"]` : '';
}

/** The TradingView chart with its intervals; the frames follow the theme and the language and load near the screen (ticker-page/tv-view.ts) */
function renderTickerChart(ticker: string): void {
  const symbols = chartSymbols(ticker);
  if (!app.tvView) app.tvView = createTvView(el.tickerPageTv, el.tickerPageBody, symbol => { const link: any = document.getElementById('tp-tv-open'); if (link) link.href = tvChartUrl(symbol); });
  if (!symbols.length) { fillSlot('chart', ''); app.tvView.show(null); return; }
  const shown = shownIntervals(tickerPage.intervals);
  fillSlot('chart', `${segHtml({ label: t('tp.tv.intervals'), attr: 'data-tp-interval', on: id => tickerPage.intervals.some(iv => iv === id), items: TV_INTERVALS.map(iv => ({ id: iv, label: t(`tp.tv.${iv}`), tip: pageTip(`tv.${iv}`) })) })}
    <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-tp-act="tv-reset" aria-label="${escapeHtml(t('tp.tv.reset'))}" title="${escapeHtml(pageTip('tv.reset'))}">\u21ba</button>
    <a id="tp-tv-open" class="tp-link" href="${escapeHtml(tvChartUrl(symbols[0]))}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(pageTip('tv.open'))}">TradingView \u2197</a>`);
  app.tvView.show({ ticker, symbols, dark: document.documentElement.classList.contains('dark'), lang: getLocale(), intervals: shown });
}

/** The financial statements, once: the frame, the charts or the table of the feed */
function renderStatements(ticker: string, meta: any, loading: string): void {
  renderFundamentalsEmbed(true);
  const now = statementsNow();
  const ready = paneReady(ticker, 'statements');
  const wait = now.source.kind === 'wait' && now.view === 'charts';
  fillSlot('statements-view', !wait && ready && hasStatements(meta) ? viewSwitchHtml(now.view, now.source.kind === 'frame') : '');
  fillSlot('statements', fundamentalsShown() ? '' : wait || !ready ? loading
    : meta ? feedStatementsHtml({ meta, view: now.view, usd: tickerPage.usd, money: formatMoney, narrow: !!narrowPage && narrowPage.matches }) : `<p class="scr-muted">${escapeHtml(t('tp.noMeta', { ticker }))}</p>`);
}

/** One figure of the feed row with its name and tooltip; '' when the stock has none */
function figureOf(metrics: any, key: string): string {
  const value = numberOrNull(metrics[key]);
  if (value === null) return '';
  const shown = ['dividendRate', 'week52Low', 'week52High', 'athPrice'].indexOf(key) >= 0 ? formatPrice(value) : metricValueText(key, value);
  const day = key === 'athPrice' && metrics.athDate ? ` <small>${escapeHtml(metrics.athDate)}</small>` : '';
  return `<div class="tp-kv" title="${escapeHtml(columnTipText(key))}"><span>${escapeHtml(metricLabel(key))}</span><strong>${escapeHtml(shown)}${day}</strong></div>`;
}

function payoutsPaneHtml(ticker: string, index: number, meta: any): string {
  const metrics = (app.store && app.store.raw[index].metrics) || {};
  const points = priceHistory[ticker] ?? null;
  if (points === null && historyPages(meta).length) watchPayouts();
  return payoutsHtml({ ticker, meta, metrics, points, period: tickerPage.period, narrow: !!narrowPage && narrowPage.matches, figure: key => figureOf(metrics, key), price: formatPrice });
}

/** The price history is read once the section is near the screen */
function watchPayouts(): void {
  const pane = paneOf('dividends');
  if (typeof IntersectionObserver !== 'function') { void loadPriceHistory(); return; }
  if (!app.payoutsNear) app.payoutsNear = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) void loadPriceHistory(); }, { root: el.tickerPageBody, rootMargin: '800px 0px' });
  app.payoutsNear.unobserve(pane);
  app.payoutsNear.observe(pane);
}

async function loadPriceHistory(): Promise<void> {
  const ticker = tickerPage.ticker;
  const pages = ticker ? historyPages(metaCache.get(ticker) ?? null) : [];
  if (!ticker || !pages.length || priceHistory[ticker] || priceLoads.has(ticker)) return;
  priceLoads.add(ticker);
  try {
    const parts = await Promise.all(pages.map(page => fetchPage(ticker, page)));
    priceHistory[ticker] = parts.reduce((all: PricePoint[], part) => all.concat(pricePoints(part.headers, part.rows)), []).sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch (error) {
    console.warn(`Failed to load the price history of ${ticker}:`, error);
    priceHistory[ticker] = 'failed';
  } finally { priceLoads.delete(ticker); }
  if (tickerPage.ticker === ticker) renderTickerPage();
}

/** Adds X and the picked hits to the chosen group, or to a new group named in the input */
export function addSimilarToPeers(): string[] {
  const ticker = tickerPage.ticker;
  if (!ticker) return [];
  const select: any = document.getElementById('tp-peer-group');
  const nameInput: any = document.getElementById('tp-peer-name');
  const typed = groupName(nameInput ? nameInput.value : '');
  const name = typed || groupName(select ? select.value : '');
  tickerPage.messageAt = 'similar';
  if (!name) { tickerPage.message = t('peers.badName'); renderTickerPage(); return []; }
  const picked = app.lastSimilar && app.lastSimilar.ticker === ticker ? app.lastSimilar.result.hits.filter(hit => tickerPage.picked[hit.ticker]).map(hit => hit.ticker) : [];
  const next = cleanTickers((scr.peers[name] || []).concat([ticker], picked));
  tickerPage.message = t('similar.added', { name, tickers: next.join(', ') });
  applyPeers(setGroup(scr.peersOverlay, scr.peersRepo, name, next), tickerPage.message);
  return next;
}

/** "Make a filter from X": a new own preset, chosen and opened in the screener; the page closes so the table shows it */
export function makeFilterFromTicker(): string {
  const ticker = tickerPage.ticker;
  const s = app.store;
  const universe = screenerUniverse();
  const index = ticker && s ? s.keyIndex.get(ticker) : undefined;
  if (!ticker || !universe || index === undefined) return '';
  if (!app.similarConfig) return '';
  const preset = filterFromX(universe.rows[index], similarMetrics(), { group: tickerPage.group, tolerance: app.similarConfig.tolerance, groupTitle: similarGroupTitle(), taken: takenIds() });
  if (!preset) return '';
  scr.browserOwn = scr.browserOwn.concat([preset]);
  persistOwn();
  scr.chips[preset.id] = 'in';
  scr.expanded = preset.id;
  closeTickerPage();
  screener.changed(t('similar.filtered', { ticker, title: pick(preset.title) }));
  return preset.id;
}

function onTickerPageClick(event: any): void {
  const target = event.target;
  if (!target || typeof target.closest !== 'function') return;
  if (target === el.tickerPage) { closeTickerPage(); return; }
  if (target.closest('[data-tp-go]')) { wrapTickerPage('tab'); return; }
  const sw = target.closest('[data-tp-period],[data-tp-view]');
  if (sw) { if (sw.getAttribute('aria-disabled') !== 'true') setFundSwitch(sw.dataset.tpPeriod ? { period: sw.dataset.tpPeriod } : { view: sw.dataset.tpView }); return; }
  const tab = target.closest('[data-tp-tab]');
  if (tab) { tickerSpy.jump = tab.dataset.tpTab; jumpTickerPage(tickerSpy.jump, true); return; }
  const zoom = target.closest('[data-tp-zoom]');
  if (zoom) { toggleZoom(zoom); return; }
  const choice = target.closest('[data-tp-statements],[data-tp-price],[data-tp-interval]');
  if (choice) {
    const d = choice.dataset;
    if (d.tpStatements) tickerPage.view = STATEMENTS_VIEWS.filter(v => v === d.tpStatements)[0] ?? null;
    else if (d.tpPrice) tickerPage.period = PRICE_PERIODS.filter(p => p === d.tpPrice)[0] ?? tickerPage.period;
    else tickerPage.intervals = TV_INTERVALS.filter(iv => iv === d.tpInterval).reduce((all: TvInterval[], iv) => toggleInterval(all, iv), tickerPage.intervals);
    saveTickerPageChoices();
    renderTickerPage();
    return;
  }
  const open = target.closest('[data-tp-open]');
  if (open) { openTickerPage(open.dataset.tpOpen); return; }
  const button = target.closest('[data-tp-act]');
  if (!button) return;
  const act = button.dataset.tpAct;
  if (act === 'wrap') wrapTickerPage('bottom');
  else if (act === 'tv-reset') app.tvView?.reset();
  else if (act === 'group') { tickerPage.group = button.dataset.value; tickerPage.picked = {}; persistSimilar(); renderTickerPage(); }
  else if (act === 'add-peers') addSimilarToPeers();
  else if (act === 'make-filter') makeFilterFromTicker();
  else if (act === 'usd') { tickerPage.usd = !tickerPage.usd; renderTickerPage(); }
  else if (act === 'dcf-reset' && tickerPage.ticker) { delete research.browser.dcf[tickerPage.ticker]; persistResearch(); renderTickerPage(); }
  else if ((act === 'research-export' || act === 'research-delete') && tickerPage.ticker) {
    const kind = RESEARCH_KINDS.filter(k => k === button.dataset.kind)[0];
    if (kind && act === 'research-export') exportResearch(kind, tickerPage.ticker);
    else if (kind) { delete research.browser[kind][tickerPage.ticker]; persistResearch(); renderTickerPage(); }
  }
}

function onTickerPageChange(event: any): void {
  const target = event.target;
  if (!target) return;
  if (target.dataset && target.dataset.tpPick) { tickerPage.picked[target.dataset.tpPick] = !!target.checked; return; }
  if (target.dataset && target.dataset.researchImport) {
    const kind = RESEARCH_KINDS.filter(k => k === target.dataset.researchImport)[0];
    if (kind) void importResearchFiles(kind, target.files).finally(() => { target.value = ''; });
    return;
  }
  if (target.dataset && target.dataset.dcf) { onDcfInput(target); return; }
  if (target.id === 'tp-custom') {
    tickerPage.custom = String(target.value || '').split(/[\s,;]+/).map(m => m.trim()).filter(m => !!REGISTRY.byId[m]).filter((m, k, all) => all.indexOf(m) === k);
    persistSimilar();
    renderTickerPage();
  }
}

/** a deliberate pull past the top (inside accounts only) or the end of the page; the bars grow with the pull */
function bindEdgePull(): void {
  const body = el.tickerPageBody;
  const bars = { top: el.tickerPageTopBar, bottom: el.tickerPageEndBar };
  const setBar = (edge: 'top' | 'bottom' | null, progress: number) => {
    bars.top.style.setProperty('--tp-pull', String(edge === 'top' ? progress : 0));
    bars.bottom.style.setProperty('--tp-pull', String(edge === 'bottom' ? progress : 0));
  };
  const atTop = () => CHART_HOST && !chainNow() && body.scrollTop <= 0;
  const atBottom = () => body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
  let pull: EdgePull = EDGE_START;
  const feedWheel = (deltaY: number, at: number) => {
    const active: any = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(active.tagName) >= 0) return;
    if (document.documentElement.classList.contains('tp-zooming')) return;
    const result = edgeWheel(pull, { deltaY, at, atTop: atTop(), atBottom: atBottom() });
    pull = result.next;
    setBar(result.next.edge, result.progress);
    if (result.fire) wrapTickerPage(result.fire);
  };
  body.addEventListener('wheel', (event: any) => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('textarea, select, .scr-table-wrap')) return;
    feedWheel(event.deltaY, event.timeStamp);
  }, { passive: true });
  let start: { y: number; top: boolean; bottom: boolean } | null = null;
  body.addEventListener('touchstart', (event: any) => {
    const touch = event.touches && event.touches[0];
    start = touch ? { y: touch.clientY, top: atTop(), bottom: atBottom() } : null;
  }, { passive: true });
  const touchState = (event: any) => {
    const touch = event.touches && event.touches[0] ? event.touches[0] : event.changedTouches && event.changedTouches[0];
    if (!start || !touch) return { edge: null, progress: 0 };
    return edgeTouch({ startAtTop: start.top, startAtBottom: start.bottom, atTop: atTop(), atBottom: atBottom(), dy: touch.clientY - start.y });
  };
  body.addEventListener('touchmove', (event: any) => { const r = touchState(event); setBar(r.edge, r.progress); }, { passive: true });
  body.addEventListener('touchend', (event: any) => {
    const r = touchState(event);
    start = null;
    setBar(null, 0);
    if (r.edge && r.progress >= 1) wrapTickerPage(r.edge);
  }, { passive: true });
  body.addEventListener('touchcancel', () => { start = null; setBar(null, 0); }, { passive: true });
  app.framePull = {
    wheel: feedWheel,
    touch: (phase, y) => {
      if (phase === 'start') { start = { y, top: atTop(), bottom: atBottom() }; return; }
      if (phase === 'cancel') { start = null; setBar(null, 0); return; }
      const r = start ? edgeTouch({ startAtTop: start.top, startAtBottom: start.bottom, atTop: atTop(), atBottom: atBottom(), dy: y - start.y }) : { edge: null, progress: 0 };
      if (phase === 'move') { setBar(r.edge, r.progress); return; }
      start = null;
      setBar(null, 0);
      if (r.edge && r.progress >= 1) wrapTickerPage(r.edge);
    },
  };
}

export function bindTickerPageEvents(): void {
  el.tickerPage.addEventListener('click', onTickerPageClick);
  if (wideHead) wideHead.addEventListener('change', syncFundSwitches);
  if (narrowPage) narrowPage.addEventListener('change', () => { if (tickerPage.ticker) renderTickerPage(); });
  el.tickerPage.addEventListener('change', onTickerPageChange);
  el.tickerPageClose.addEventListener('click', closeTickerPage);
  watchFundamentalsLoad();
  el.tickerPageBody.addEventListener('scroll', () => { queueTickerSpy(false); queueScroll(); }, { passive: true });
  // the page grows as its sections load and with the window: the host's bar follows
  if (typeof ResizeObserver === 'function') {
    const sized = new ResizeObserver(queueScroll);
    [el.tickerPageBody, document.getElementById('tp-content'), document.getElementById('tp-end')].forEach(node => { if (node) sized.observe(node); });
  }
  bindEdgePull();
  const own = () => { tickerSpy.jump = ''; };
  ['wheel', 'touchstart', 'pointerdown'].forEach(type => el.tickerPageBody.addEventListener(type, own, { passive: true }));
  el.tickerPage.addEventListener('keydown', (event: any) => {
    const tag = event.target && event.target.tagName;
    if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].indexOf(event.key) >= 0 && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') own();
  });
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape' && tickerPage.ticker && !app.guideOpen && !closeZoom()) closeTickerPage(); });
}

/** Loads what the panes need (meta.json, the committed research files) at once; the page draws again when they are in */
function ensureTickerPageData(ticker: string): void {
  const waits: Array<Promise<unknown>> = [];
  RESEARCH_KINDS.forEach(kind => {
    const key = `${ticker} ${kind}`;
    if (Object.prototype.hasOwnProperty.call(research.repo[kind], ticker) || tickerLoads.has(key)) return;
    tickerLoads.add(key);
    waits.push(loadRepoResearch(kind, ticker).catch(() => undefined).then(() => { tickerLoads.delete(key); }));
  });
  if (!metaCache.has(ticker) && !metaTried.has(ticker)) { metaTried.add(ticker); waits.push(loadMeta(ticker).catch(() => undefined)); }
  if (waits.length) void Promise.all(waits).then(() => { if (tickerPage.ticker === ticker) renderTickerPage(); });
}
