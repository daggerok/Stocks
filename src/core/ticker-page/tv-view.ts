/// <reference lib="esnext" />
/**
 * The TradingView charts of the ticker page: one box per chosen interval, each with its own ⤢. A frame is made only when its box
 * comes near the screen and stays while its symbol, theme and language stay; a chart that cannot be shown (blocked, offline, a
 * symbol TradingView does not know) leaves a short text with a link, never an empty box. DOM only, the rules are in core/ticker/tv-chart
 */
import { t } from '../i18n';
import { TV_INTERVALS, TV_ORIGIN, tvCard, tvChartUrl, tvFrameUrl, TvInterval, tvReadyRequest, tvSignal } from '../ticker';
import { esc, zoomButtonHtml } from './html';

/** How long a frame may stay silent: after its load, and when no load comes at all (accounts measured 4.6 s and 9.8 s on a slow line);
    `drawn`: how long TradingView's own spinner may turn after that without a chart */
const WAITS = { ready: 8000, load: 20000, drawn: 12000 };
export type TvLook = { ticker: string; symbols: string[]; dark: boolean; lang: string; intervals: TvInterval[] };
type Pane = { box: any; key: string; stop: () => void; start: () => void };

export function createTvView(root: any, scroller: any, onSymbol: (symbol: string) => void): { show: (look: TvLook | null) => void; reset: () => void } {
  const panes: Partial<Record<TvInterval, Pane>> = {};
  let look: TvLook | null = null;
  const near = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    near?.unobserve(entry.target);
    TV_INTERVALS.forEach(iv => { const pane = panes[iv]; if (pane && pane.box === entry.target) pane.start(); });
  }), { root: scroller, rootMargin: '300px 0px' }) : null;

  function drop(iv: TvInterval): void {
    const pane = panes[iv];
    if (!pane) return;
    pane.stop();
    near?.unobserve(pane.box);
    pane.box.remove();
    delete panes[iv];
  }

  function add(now: TvLook, iv: TvInterval, key: string): void {
    const box = document.createElement('div');
    box.className = 'tp-tv-box tp-zoomable';
    box.dataset.tpTv = iv;
    box.dataset.state = 'loading';
    box.innerHTML = `<div class="tp-tv-frame"></div><div class="tp-tv-note scr-muted" role="status"></div><div class="tp-tv-shield" aria-hidden="true"><span>${esc(t('tp.tv.shield'))}</span></div>${zoomButtonHtml()}`;
    box.style.backgroundColor = tvCard(now.dark);
    box.style.colorScheme = now.dark ? 'dark' : 'light';
    const holder: any = box.querySelector('.tp-tv-frame'), note: any = box.querySelector('.tp-tv-note'), shield: any = box.querySelector('.tp-tv-shield');
    note.innerHTML = `<div class="busy-spinner"></div><span>${esc(t('tp.tv.loading', { ticker: now.ticker }))}</span>`;
    const timers: any[] = [];
    let frame: any = null, tries = 0, alive = false, started = false;

    const state = (next: 'loading' | 'ready' | 'failed', text = ''): void => {
      box.dataset.state = next;
      if (next === 'failed') note.innerHTML = `<span>${esc(text)}</span><a class="tp-link" href="${esc(tvChartUrl(now.symbols[0]))}" target="_blank" rel="noopener noreferrer">${esc(t('tp.tv.open'))} \u2197</a>`;
    };
    // silent after its wait: a frame that said nothing is blocked; one TradingView's page spoke from is shown with its own spinner for a
    // while more, and a chart that comes even later still takes the place of the text
    let drawn = false;
    const giveUp = (): void => {
      if (drawn || box.dataset.state !== 'loading') return;
      state(alive ? 'ready' : 'failed', t('tp.tv.failed'));
      if (alive) timers.push(setTimeout(() => { if (!drawn) state('failed', t('tp.tv.failed')); }, WAITS.drawn));
    };
    const load = (): void => {
      timers.splice(0).forEach(clearTimeout);
      alive = false;
      drawn = false;
      const id = `tp-tv-${iv}-${tries}`;
      frame = document.createElement('iframe');
      frame.id = id;
      frame.title = t('tp.tv.title', { ticker: now.ticker });
      frame.setAttribute('allowfullscreen', 'true');
      frame.setAttribute('scrolling', 'no');
      frame.addEventListener('load', () => {
        try { frame.contentWindow.postMessage(tvReadyRequest(id), TV_ORIGIN); } catch { /* another page stands in the frame: the wait below says so */ }
        timers.push(setTimeout(giveUp, WAITS.ready));
      }, { once: true });
      timers.push(setTimeout(giveUp, WAITS.load));
      frame.src = tvFrameUrl({ symbol: now.symbols[tries], interval: iv, dark: now.dark, lang: now.lang, id });
      holder.replaceChildren(frame);
    };
    const hear = (event: MessageEvent): void => {
      if (!frame || !event.source || event.source !== frame.contentWindow) return;
      const signal = tvSignal(event.data, event.origin, frame.id);
      if (!signal) return;
      alive = true;
      if (signal === 'drawn') { drawn = true; state('ready'); if (tries) onSymbol(now.symbols[tries]); }
      else if (signal === 'no-data') {
        tries += 1;
        if (tries < now.symbols.length) load();
        else state('failed', t('tp.tv.unknown', { ticker: now.ticker }));
      }
    };
    // a wheel over the chart scrolls the page until the chart is clicked; the shield comes back when the pointer leaves the chart
    shield.addEventListener('pointerdown', (event: any) => { if (event.button === 0) { event.preventDefault(); shield.hidden = true; } });
    const outside = (event: any): void => {
      if (!shield.hidden) return;
      const r = box.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) shield.hidden = false;
    };
    // a click inside the frame takes the keys away from the page, Esc too: the focus comes straight back
    const back = (): void => { setTimeout(() => { if (frame && document.activeElement === frame) { frame.blur(); window.focus(); } }, 0); };
    panes[iv] = {
      box, key,
      start: () => { if (started) return; started = true; window.addEventListener('message', hear); window.addEventListener('blur', back); document.addEventListener('pointermove', outside, true); load(); },
      stop: () => { timers.forEach(clearTimeout); window.removeEventListener('message', hear); window.removeEventListener('blur', back); document.removeEventListener('pointermove', outside, true); },
    };
    root.appendChild(box);
    if (near) near.observe(box); else panes[iv]?.start();
  }

  function show(next: TvLook | null): void {
    look = next;
    TV_INTERVALS.forEach(iv => {
      const at = next && next.symbols.length ? next.intervals.indexOf(iv) : -1;
      const key = next ? [next.symbols.join(), next.dark, next.lang].join('|') : '';
      if (at < 0 || !next) { drop(iv); return; }
      if (panes[iv]?.key !== key) { drop(iv); add(next, iv, key); }
      const pane = panes[iv];
      if (pane) pane.box.style.order = String(at); // the order of the clicks by CSS: a frame that moves in the page loads again
    });
  }

  return { show, reset: () => { const now = look; show(null); show(now); } };
}
