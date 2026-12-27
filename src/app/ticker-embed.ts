/// <reference types="bun" />
/**
 * @file The ticker page as a window: opening, jump links, the frame of the SEC charts and the messages of embed mode
 */
import { getLocale, pick, t } from '../core/i18n';
import { REGISTRY } from '../core/metrics';
import { normalizeTicker, Universe } from '../core/screener';
import { createSimilarContext, SimilarContext } from '../core/similar';
import { ResearchKind } from '../core/research';
import {
  activeAnchor, EDGE, embedGo, embedMessage, embedScroll, embedSwitches, fundHost, fundSet, FundSet, FundSwitches, switchesBy, embedTicker, embedState, EmbedState,
  embedTabs, FUNDAMENTALS_INDEX, FUNDAMENTALS_ORIGIN, fundamentalsTickers, hostAllowed, readFundamentalsMessage, readHostMessage, STATEMENT_TABS, StatementTab,
  hasPayouts, PRICE_PERIODS, PricePoint, sectionOf, SectionId, shownSections, STATEMENTS_VIEWS, StatementsSource, statementsSource, statementsView, StatementsView,
  tvIntervals, tvSymbols,
} from '../core/ticker';
import { hasStatements } from '../core/ticker-page/statements';
import { closeZoom } from '../core/ticker-page/zoom';
import { EMBED, CHART_HOST, SIMILAR_KEY, TICKER_PAGE_KEY, FETCH_TIMEOUT_MS } from './constants';
import { app, el, state, metaCache, metaInFlight, tickerPage } from './state';
import { late } from './late';
import { lsSet, lsGetJson, escapeHtml, formatPercent, formatRatio, formatPoints, formatInteger, formatMoney } from './helpers';
import { stockRaw } from './feed';
import { screenerUniverse } from './screener';
import { research } from './research';

export const narrowPage = typeof matchMedia === 'function' ? matchMedia('(max-width:639.98px)') : null;
export const priceHistory: Record<string, PricePoint[] | 'failed'> = {}; // closes by ticker, read when the section comes near the screen
export const priceLoads = new Set<string>();
export const paneHtmls = new WeakMap<any, string>(); // what each slot of the page shows now

export function restoreTickerPageChoices(saved: any): void {
  const from = saved && typeof saved === 'object' ? saved : {};
  tickerPage.view = STATEMENTS_VIEWS.filter(v => v === from.view)[0] ?? null;
  tickerPage.period = PRICE_PERIODS.filter(p => p === from.period)[0] ?? '5Y';
  tickerPage.intervals = tvIntervals(from.intervals);
}

export function saveTickerPageChoices(): void {
  lsSet(TICKER_PAGE_KEY, JSON.stringify({ view: tickerPage.view, period: tickerPage.period, intervals: tickerPage.intervals }));
}

/** what each pane waits for before it draws: meta.json and the committed research files */
const PANE_NEEDS: Record<string, Array<'meta' | ResearchKind>> = { statements: ['meta'], dividends: ['meta'], dcf: ['meta', 'dcf'] };
export const tickerLoads = new Set<string>(); // `${ticker} ${kind}` research files in flight
// the scroll-spy: where the statement sections start inside the frame, and a section a tab click or a link asked for,
// kept in view (also when the frame above it grows) until the reader scrolls
export const tickerSpy: { tops: Partial<Record<StatementTab, number>>; jump: string; queued: boolean; relayout: boolean } = { tops: {}, jump: '', queued: false, relayout: false };
export const metaTried = new Set<string>(); // tickers whose meta.json the page already asked for (a failed load is not retried in a loop)

export function restoreSimilar(): void {
  const saved = lsGetJson(SIMILAR_KEY, null);
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.group === 'string' && /^[a-z][a-z0-9-]*$/.test(saved.group)) tickerPage.group = saved.group; // checked against similar.json when it is used
  if (Array.isArray(saved.custom)) tickerPage.custom = saved.custom.filter((m: unknown) => typeof m === 'string' && !!REGISTRY.byId[m]);
}

export function persistSimilar(): void {
  lsSet(SIMILAR_KEY, JSON.stringify({ group: tickerPage.group, custom: tickerPage.custom }));
}

export function similarContext(): { universe: Universe; ctx: SimilarContext } | null {
  const universe = screenerUniverse();
  if (!universe) return null;
  if (!app.similarCache || app.similarCache.universe !== universe) app.similarCache = { universe, ctx: createSimilarContext(universe.rows) };
  return app.similarCache;
}

export function similarMetrics(): string[] {
  if (tickerPage.group === 'custom') return tickerPage.custom;
  if (!app.similarConfig) return [];
  const group = app.similarConfig.groups.filter(g => g.id === tickerPage.group)[0] || app.similarConfig.groups[0];
  return group.metrics;
}

export function similarGroupTitle(): { en: string; ru: string } {
  const group = app.similarConfig ? app.similarConfig.groups.filter(g => g.id === tickerPage.group)[0] : undefined;
  return group ? group.title : { en: 'Own set', ru: 'Свой набор' };
}

export function metricLabel(metric: string): string {
  const def = REGISTRY.byId[metric];
  return def ? pick(def.name) : metric;
}

export function metricValueText(metric: string, value: number): string {
  const def = REGISTRY.byId[metric];
  const unit = def ? def.unit : 'ratio';
  if (unit === 'percent') return formatPercent(value);
  if (unit === 'pp') return formatPoints(value);
  if (unit === 'usd') return formatMoney(value);
  if (unit === 'count') return formatInteger(value);
  return formatRatio(value);
}

/** Opens the page of a ticker at its top (the first section), or at the section of `tab` */
export function openTickerPage(ticker: string, tab = ''): void {
  const next = normalizeTicker(ticker);
  if (next !== tickerPage.ticker) { tickerSpy.tops = {}; tickerPage.tab = EMBED ? 'overview' : 'chart'; }
  closeZoom();
  delete fundamentalsEmbed.gaveUp[next]; // what did not load last time is asked again
  if (priceHistory[next] === 'failed') delete priceHistory[next];
  tickerPage.ticker = next;
  tickerPage.picked = {};
  tickerPage.message = '';
  tickerPage.messageAt = '';
  tickerSpy.jump = sectionOf(tab) ? tab : '';
  el.tickerPage.hidden = false;
  el.tickerPageBody.scrollTop = 0;
  late.renderTickerPage();
  el.tickerPageClose.focus();
}

/** The TradingView symbols of the open ticker from the exchange of its row; none inside another app, which draws its own chart */
export function chartSymbols(ticker: string): string[] {
  const raw = stockRaw(ticker);
  return EMBED || !raw ? [] : tvSymbols(ticker, raw.exchange);
}

/** The sections of the open ticker; dividends and history stand until its meta.json says there are none */
export function tickerPageTabs(): SectionId[] {
  const ticker = String(tickerPage.ticker || '');
  const meta = metaCache.get(ticker);
  return shownSections({ chart: chartSymbols(ticker).length > 0, payouts: meta ? hasPayouts(meta) : !paneReady(ticker, 'dividends') });
}

export const paneOf = (id: string): any => el.tickerPageContent.querySelector(`[data-tp-pane="${id}"]`);

/** Where each shown section starts, in the scroll coordinates of #tp-body */
function tickerAnchors(): Array<{ key: string; top: number }> {
  const body = el.tickerPageBody;
  const base = body.getBoundingClientRect().top - body.scrollTop;
  return tickerPageTabs().map(key => ({ key, top: paneOf(key).getBoundingClientRect().top - base }));
}

/** The place inside a section an old tab id means: a statement in the frame or in the table, the peers table; null: the section itself */
function innerAnchor(id: string): number | null {
  const body = el.tickerPageBody;
  const base = body.getBoundingClientRect().top - body.scrollTop;
  const statement = STATEMENT_TABS.filter(key => key === id)[0];
  if (statement) {
    const head = paneOf('statements').querySelector('.tp-pane-head').offsetHeight; // it stays at the top of the section
    const frame = el.tickerPageFundamentalsFrame;
    const top = tickerSpy.tops[statement];
    if (fundamentalsShown()) return frame.style.opacity === '1' && typeof top === 'number' ? frame.getBoundingClientRect().top - base + top - head : null;
    const table = paneOf('statements').querySelector(`[data-statement="${statement === 'cash' ? 'cashflow' : statement === 'balance' ? 'balance' : 'income'}"]`);
    return table ? table.closest('.tp-table-wrap').getBoundingClientRect().top - base - head - 28 : null;
  }
  const peers = id === 'peers' ? el.tickerPageContent.querySelector('[data-tp-section="peers"]') : null;
  return peers ? peers.getBoundingClientRect().top - base : null;
}

/** Marks the tab of the section in view, without a redraw, and keeps it visible in the scrolling tab strip */
function markTickerTab(key: string): void {
  const was = tickerPage.tab;
  tickerPage.tab = key;
  const strip = el.tickerPageTabs;
  let button: any = null;
  strip.querySelectorAll('[data-tp-tab]').forEach((b: any) => {
    const on = b.dataset.tpTab === key;
    if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
    if (on) button = b;
  });
  if (was !== key) reportTabs();
  if (!button || strip.scrollWidth <= strip.clientWidth) return;
  const s = strip.getBoundingClientRect();
  const b = button.getBoundingClientRect();
  if (b.left < s.left) strip.scrollLeft -= s.left - b.left + 16;
  else if (b.right > s.right) strip.scrollLeft += b.right - s.right + 16;
}

/** Scrolls to the section of `id` (a section or an old tab id); false when the company has no such section */
export function jumpTickerPage(id: string, smooth: boolean): boolean {
  const section = sectionOf(id);
  const anchors = tickerAnchors();
  const anchor = anchors.filter(a => a.key === section)[0];
  if (!anchor) return false;
  markTickerTab(anchor.key);
  const body = el.tickerPageBody;
  const top = Math.max(0, Math.min(Math.round(innerAnchor(id) ?? (anchor === anchors[0] ? 0 : anchor.top)) - 8, body.scrollHeight - body.clientHeight));
  if (Math.abs(body.scrollTop - top) < 2) return true;
  if (smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) body.scrollTo({ top, behavior: 'smooth' });
  else body.scrollTop = top;
  return true;
}

/** The scroll-spy: the tab of the last section whose start passed a line a third down the view, the last one at the end */
function spyTickerPage(): void {
  const relayout = tickerSpy.relayout;
  tickerSpy.queued = false;
  tickerSpy.relayout = false;
  if (!tickerPage.ticker || el.tickerPage.hidden) return;
  if (tickerSpy.jump) { if (relayout) jumpTickerPage(tickerSpy.jump, false); markTickerTab(sectionOf(tickerSpy.jump) ?? ''); return; }
  const body = el.tickerPageBody;
  const key = activeAnchor(tickerAnchors(), body.scrollTop + body.clientHeight / 3, body.scrollTop + body.clientHeight >= body.scrollHeight - 2);
  if (key) markTickerTab(key);
}

/** `relayout`: something above may have moved (a redraw, the frame grew), so a section asked for is scrolled to again */
export function queueTickerSpy(relayout: boolean): void {
  if (relayout) tickerSpy.relayout = true;
  if (tickerSpy.queued) return;
  tickerSpy.queued = true;
  requestAnimationFrame(spyTickerPage);
}

// ---- the financial statements: where they come from is decided in core/ticker/statements-source.ts ----
// For a company of the fundamentals cache its SEC charts in one frame, which a redraw of the page never reloads; it waits invisible over the page colours
// until the embedded page reports its height (no white while it loads, owner 2026-12-04). A company the cache does not hold,
// or whose page has no data or does not answer, gets the statements of the feed. head=0: no company header, the page names it
const fundamentalsEmbed: { tickers: Set<string> | null; asked: boolean; missing: Record<string, boolean>; gaveUp: Record<string, boolean>; src: string } = { tickers: null, asked: false, missing: {}, gaveUp: {}, src: '' };

// the period and view switches the SEC frame said last; busy while it loads another company; `claimed`: the last word sent to it
const fundSwitches: { now: FundSwitches | null; busy: boolean; claimed: string } = { now: null, busy: false, claimed: '' };
export const wideHead = typeof matchMedia === 'function' ? matchMedia('(min-width:640px)') : null;
let switchesPosted = '';

function askFundamentalsTickers(): void {
  if (fundamentalsEmbed.asked) return;
  fundamentalsEmbed.asked = true;
  fetch(FUNDAMENTALS_INDEX, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    .then(r => (r.ok ? r.json() : null))
    .then(json => { fundamentalsEmbed.tickers = fundamentalsTickers(json); })
    .catch(() => { fundamentalsEmbed.tickers = new Set<string>(); })
    .then(() => { if (tickerPage.ticker && !el.tickerPage.hidden) late.renderTickerPage(); });
}

/** The source of the statements of the open ticker and the view shown now */
export function statementsNow(): { source: StatementsSource; view: StatementsView } {
  const ticker = String(tickerPage.ticker || '');
  const source = statementsSource({ ticker, cached: fundamentalsEmbed.tickers, failed: !!fundamentalsEmbed.missing[ticker] || !!fundamentalsEmbed.gaveUp[ticker], dark: document.documentElement.classList.contains('dark'), lang: getLocale() });
  const meta = metaCache.get(ticker);
  // without statements in the feed there is no table to choose
  return { source, view: statementsView(source.kind === 'frame' && meta !== undefined && !hasStatements(meta) ? null : tickerPage.view, source) };
}

/** The frame holds the statements on the page now */
export function fundamentalsShown(): boolean {
  const s = app.store;
  if (!tickerPage.ticker || !s || !s.keyIndex.has(tickerPage.ticker)) return false;
  const now = statementsNow();
  return now.source.kind === 'frame' && now.view === 'charts';
}

export function renderFundamentalsEmbed(on: boolean): void {
  try { renderFundamentalsEmbedNow(on); } finally { syncFundSwitches(); }
}

function renderFundamentalsEmbedNow(on: boolean): void {
  const ticker = tickerPage.ticker;
  if (on) askFundamentalsTickers();
  const shown = on && fundamentalsShown();
  el.tickerPageFundamentals.hidden = !shown;
  if (!shown || !ticker) return;
  const dark = document.documentElement.classList.contains('dark');
  const source = statementsNow().source;
  const src = source.kind === 'frame' ? source.url : '';
  if (!src || src === fundamentalsEmbed.src) return;
  fundamentalsEmbed.src = src;
  fundSwitches.busy = !!fundSwitches.now;
  fundSwitches.claimed = '';
  const frame = el.tickerPageFundamentalsFrame;
  frame.style.opacity = '0';
  frame.style.height = '';
  frame.style.colorScheme = dark ? 'dark' : 'light';
  frame.title = t('tp.fundamentals');
  el.tickerPageFundamentalsLoading.hidden = false;
  el.tickerPageFundamentalsLoading.textContent = t('tp.fundamentalsLoading', { ticker });
  frame.src = src;
  setTimeout(() => giveUpFundamentals(src, ticker), 2 * EMBED_GIVE_UP_MS); // when not even a load comes
}

// the embedded page's own messages only: its height, where its sections start, or that it has nothing for the ticker
window.addEventListener('message', event => {
  const frame = el.tickerPageFundamentalsFrame;
  if (event.source !== frame.contentWindow) return;
  const message = readFundamentalsMessage(event.data);
  if (!message) return;
  if (message.ticker && message.ticker !== tickerPage.ticker) return; // a late word of the previous ticker
  if (message.kind === 'wheel' || message.kind === 'touch') {
    // the reader's wheel and touch over the frame never reach #tp-body: the same deliberate pull as the page's own
    if (event.origin !== FUNDAMENTALS_ORIGIN || !app.framePull) return;
    if (message.kind === 'wheel') app.framePull.wheel(message.deltaY, event.timeStamp);
    else app.framePull.touch(message.phase, message.y);
    return;
  }
  if (message.kind === 'switches') {
    if (event.origin !== FUNDAMENTALS_ORIGIN) return;
    fundSwitches.now = message.switches;
    fundSwitches.busy = false;
    syncFundSwitches();
    return;
  }
  if (message.kind === 'height') {
    if (el.tickerPageFundamentals.hidden) return; // the table is shown: a hidden frame has no height of its own
    // the panes below move with the frame: when the reader is below it, the view keeps its place (overflow-anchor is off
    // on #tp-body, so this is the only correction in every browser)
    const body = el.tickerPageBody;
    const rect = frame.getBoundingClientRect();
    const below = rect.bottom <= body.getBoundingClientRect().top + 1;
    frame.style.height = `${message.height}px`;
    frame.style.opacity = '1';
    el.tickerPageFundamentalsLoading.hidden = true;
    if (tickerSpy.jump) jumpTickerPage(tickerSpy.jump, false); // before the next paint, so a link below the frame stands still
    else if (below) body.scrollTop += message.height - rect.height;
  } else if (message.kind === 'sections') {
    tickerSpy.tops = message.tops;
  } else {
    fundamentalsEmbed.missing[message.ticker || String(tickerPage.ticker)] = true;
    el.tickerPageFundamentals.hidden = true;
    fundSwitches.now = null; fundSwitches.busy = false; fundSwitches.claimed = '';
    late.renderTickerPage();
    return;
  }
  queueTickerSpy(true);
});

// the host's words (accounts): "I draw the head" and "show this section"; only from the parent window, own or local origin
window.addEventListener('message', event => {
  if (!CHART_HOST || event.source !== window.parent || !hostAllowed(event.origin, location.origin)) return;
  const message = readHostMessage(event.data);
  if (!message || message.ticker !== String(tickerPage.ticker || '').toUpperCase()) return;
  if (message.kind === 'head') { host = { ticker: message.ticker, origin: event.origin, chain: message.chain, bars: message.bars, switches: message.switches }; scrollPosted = ''; reportTabs(); switchesPosted = ''; syncFundSwitches(); return; }
  if (message.kind === 'set') { if (hostedNow() && host && host.switches) setFundSwitch(message.set); return; }
  if (message.kind === 'scroll') {
    if (!barsNow()) return;
    tickerSpy.jump = '';
    el.tickerPageBody.scrollTop = message.top; // the browser keeps it inside the page
    return;
  }
  if (hostedNow() && jumpTickerPage(message.tab, true)) tickerSpy.jump = message.tab; // a tab id from before the one page finds its section too
});

// ---- embed mode: how the loading goes, for the window around the frame and on the page itself ----
// owner 2026-12-08: "it would be nice to show a spinner ... now it can appears and we dont know if it was loading or there
// are no data". Each change goes to the parent as { source: 'stocks-embed', ticker, state } (core/ticker embedMessage) and
// the page shows its own spinner until the feed is in and the overview, its first section, is drawn. The SEC charts frame
// that has not reported its height 15 s after it loaded gives its place to the statements of the feed
const EMBED_GIVE_UP_MS = 15000;
let embedPosted = '';

function tickerPageEmbedState(ticker: string): EmbedState {
  const s = app.store;
  const inFeed = !!(s && s.keyIndex.has(ticker));
  return embedState({ feed: state.loading ? 'loading' : app.feedFailed ? 'failed' : 'loaded', inFeed });
}

let tickerPosted = '';

export function reportEmbed(): void {
  const ticker = tickerPage.ticker;
  if (!EMBED || !ticker) return;
  // the host window follows a company opened from inside the page: the ticker, and its name once the feed has it
  const known = app.store ? app.store.keyIndex.get(ticker) : undefined;
  const said = embedTicker(ticker, app.store && known !== undefined ? String(app.store.name[known] ?? '') : '');
  const saidKey = JSON.stringify(said);
  if (saidKey !== tickerPosted) { tickerPosted = saidKey; postToParent(said); }
  const now = tickerPageEmbedState(ticker);
  el.tickerPageBusy.hidden = now !== 'loading';
  el.tickerPageBusyLabel.textContent = t('tp.loading', { ticker });
  const key = `${ticker} ${now}`;
  if (key === embedPosted) return;
  embedPosted = key;
  postToParent(embedMessage(ticker, now)); // a ticker and a state only, nothing private
}

/** the last messages posted to the parent, read by the browser test */
export const embedLog: unknown[] = [];
function postToParent(message: unknown, target = '*'): void {
  embedLog.push(message);
  if (embedLog.length > 20) embedLog.shift();
  if (window.parent !== window) window.parent.postMessage(message, target);
}

// the window around the frame (accounts) may draw the title and the tab strip: the frame announces its tabs, the host
// answers { source: 'stocks-host', ticker, head: 'tabs' }, the frame hides its own head (html.tp-hosted) and confirms
// with hosted: true; a { tab } word of the host jumps to that section
let host: { ticker: string; origin: string; chain: boolean; bars: boolean; switches: boolean } | null = null;
let tabsPosted = '';

function hostedNow(): boolean {
  return CHART_HOST && !!host && host.ticker === String(tickerPage.ticker || '').toUpperCase();
}

/** the host scrolls its own window (top: 'scroll'): the page lets the scroll chain out at its top and counts no top pull */
export function chainNow(): boolean {
  return hostedNow() && !!host && host.chain;
}

/** the host draws the scrollbars (bars: 'host'): the page says its scroll, hides its own bar and takes scroll words */
function barsNow(): boolean {
  return hostedNow() && !!host && host.bars;
}

/** the last scroll said to the host, read by the browser test (kept out of embedLog: one per frame would push the rest out) */
let embedScrollLast: unknown = null;
let scrollPosted = '';
let scrollQueued = 0;

function reportScroll(): void {
  scrollQueued = 0;
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  if (!barsNow() || !host || !ticker) return;
  const body = el.tickerPageBody;
  const message = embedScroll(ticker, body.scrollTop, body.scrollHeight, body.clientHeight);
  const key = JSON.stringify(message);
  if (key === scrollPosted) return;
  scrollPosted = key;
  embedScrollLast = message;
  if (window.parent !== window) window.parent.postMessage(message, host.origin); // three numbers and the ticker, to the host's origin only
}

export function queueScroll(): void {
  if (!scrollQueued) scrollQueued = requestAnimationFrame(reportScroll);
}

function fundSwitchesBy(): 'host' | 'self' | 'frame' {
  return switchesBy({ shown: fundamentalsShown(), known: !!fundSwitches.now, hosted: hostedNow(), hostDraws: !!host && host.switches, wide: !wideHead || wideHead.matches });
}

/** tells the SEC frame who draws, draws this page's own group, tells the host */
export function syncFundSwitches(): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  const by = fundSwitchesBy();
  const s = fundSwitches.now;
  const frame = el.tickerPageFundamentalsFrame.contentWindow;
  // the frame hides its own row only when someone else draws it
  if (s && frame && ticker && !fundSwitches.busy) {
    const key = `${ticker} ${by !== 'frame'}`;
    if (key !== fundSwitches.claimed || s.hosted !== (by !== 'frame')) { fundSwitches.claimed = key; frame.postMessage(fundHost(ticker, by !== 'frame'), FUNDAMENTALS_ORIGIN); }
  }
  drawFundSwitches(by === 'self' && !!s && s.hosted ? s : null);
  if (hostedNow() && host) {
    const message = embedSwitches(ticker, fundamentalsShown() ? s : null, fundSwitches.busy);
    const key = JSON.stringify(message);
    if (key !== switchesPosted) { switchesPosted = key; postToParent(message, host.origin); }
  }
}

function drawFundSwitches(s: FundSwitches | null): void {
  const box = el.tickerPageSwitches;
  box.hidden = !s;
  if (!s) { box.innerHTML = ''; return; }
  const off = (text: string | null) => (fundSwitches.busy || text ? ' aria-disabled="true"' : '');
  const periods = s.periods.map(p => `<button type="button" data-tp-period="${p.id}" aria-pressed="${p.id === s.period}" title="${escapeHtml(p.off ? `${p.name}: ${p.off}` : p.name)}"${off(p.off)}>${escapeHtml(p.label)}</button>`).join('');
  const views = s.views.map(v => `<button type="button" data-tp-view="${v.id}" aria-pressed="${v.id === s.view}" title="${escapeHtml(v.name)}"${off(null)}>${escapeHtml(v.label)}</button>`).join('');
  box.innerHTML = `<span class="ui-seg sec-seg" role="group" aria-label="${escapeHtml(s.labels.period)}">${periods}</span><span class="ui-seg sec-seg" role="group" aria-label="${escapeHtml(s.labels.view)}">${views}</span>`;
}

export function setFundSwitch(set: FundSet): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  const frame = el.tickerPageFundamentalsFrame.contentWindow;
  if (frame && ticker && !fundSwitches.busy) frame.postMessage(fundSet(ticker, set), FUNDAMENTALS_ORIGIN);
}

export function reportTabs(): void {
  const ticker = String(tickerPage.ticker || '').toUpperCase();
  if (!CHART_HOST || !ticker) return;
  const hosted = hostedNow();
  if (document.documentElement.classList.contains('tp-hosted') !== hosted) {
    document.documentElement.classList.toggle('tp-hosted', hosted);
    queueTickerSpy(true);
  }
  document.documentElement.classList.toggle('tp-chain', chainNow());
  const bars = barsNow();
  if (document.documentElement.classList.contains('tp-bars') !== bars) {
    document.documentElement.classList.toggle('tp-bars', bars);
    scrollPosted = '';
    if (!bars) embedScrollLast = null;
  }
  if (bars) queueScroll();
  const s = app.store;
  const index = s ? s.keyIndex.get(ticker) : undefined;
  const known = !!s && index !== undefined;
  const message = embedTabs(ticker, known ? String(s.name[index] ?? '') : '', known ? tickerPageTabs().map(id => ({ id, label: t(`tp.tab.${id}`) })) : [], tickerPage.tab, hosted);
  const key = JSON.stringify(message);
  if (key === tabsPosted) return;
  tabsPosted = key;
  postToParent(message, host ? host.origin : '*');
}

/** the end of the page starts over: inside accounts the parent shows its Chart, on the Stocks site the page scrolls to its top */
export function wrapTickerPage(from: 'tab' | 'top' | 'bottom'): void {
  const ticker = tickerPage.ticker;
  const body = el.tickerPageBody;
  el.tickerPageTopBar.style.setProperty('--tp-pull', '0');
  el.tickerPageEndBar.style.setProperty('--tp-pull', '0');
  if (CHART_HOST) {
    if (ticker) postToParent(embedGo(ticker, from));
    if (from === 'bottom') setTimeout(() => { body.scrollTop = 0; queueTickerSpy(false); }, EDGE.resetMs);
    return;
  }
  if (from !== 'bottom') return;
  tickerSpy.jump = tickerPageTabs()[0] ?? ''; // a jump like a click on the first link, so a section that loads on the way does not stop it
  jumpTickerPage(tickerSpy.jump, true);
}

/** The frame at `src` stayed silent: the statements of the feed take its place */
function giveUpFundamentals(src: string, ticker: string): void {
  if (fundamentalsEmbed.src !== src || el.tickerPageFundamentalsFrame.style.opacity === '1') return;
  fundamentalsEmbed.gaveUp[ticker] = true;
  fundamentalsEmbed.src = '';
  if (tickerPage.ticker === ticker) late.renderTickerPage();
}

export function watchFundamentalsLoad(): void {
  el.tickerPageFundamentalsFrame.addEventListener('load', () => {
    const src = fundamentalsEmbed.src;
    const ticker = tickerPage.ticker;
    if (src && ticker) setTimeout(() => giveUpFundamentals(src, ticker), EMBED_GIVE_UP_MS);
  });
}

export function closeTickerPage(): void {
  if (EMBED) return;
  closeZoom();
  app.tvView?.show(null);
  tickerPage.ticker = null;
  el.tickerPage.hidden = true;
}

/** A pane draws once what it needs is in (a meta.json that failed counts as in: the pane says so) */
export function paneReady(ticker: string, pane: string): boolean {
  return (PANE_NEEDS[pane] || []).every(part => (part === 'meta'
    ? metaCache.has(ticker) || (metaTried.has(ticker) && !metaInFlight.has(ticker))
    : Object.prototype.hasOwnProperty.call(research.repo[part], ticker)));
}
