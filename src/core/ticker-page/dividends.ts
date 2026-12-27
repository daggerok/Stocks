/// <reference lib="esnext" />
/** The Dividends and price history section: dividend figures and bars, the latest payments, the price line and the returns */
import { t } from '../i18n';
import { dividendYears, historyPages, PricePeriod, pricePeriod, pricePeriods, PricePoint, recentPayments } from '../ticker';
import { dividendChart, figureHtml, priceSvg } from './charts';
import { DASH, esc, pageTip, segHtml } from './html';

/** The figures of the section: the yield is in the key figures of the overview, so it is not repeated */
const DIVIDEND_METRICS = ['dividendRate', 'paymentsPerYear', 'payoutRatio', 'fcfPayout', 'dividendGrowth', 'dividendGrowth3y', 'dividendGrowth5y', 'dividendStreak'];
const PRICE_METRICS = ['week52Low', 'week52High', 'athPrice'];
const RETURNS: Array<{ id: string; keys: Array<string | null> }> = [
  { id: 'price', keys: ['perf1y', 'perf3y', 'perf5y', 'perf10y'] }, { id: 'total', keys: ['tr1y', 'tr3y', 'tr5y', 'tr10y'] }, { id: 'year', keys: [null, 'cagr3y', 'cagr5y', 'cagr10y'] },
];

/** `points`: null while the history loads, 'failed' when it did not; `figure` draws one metric of the feed row, '' without a value */
export type PayoutsView = { ticker: string; meta: any; metrics: any; points: PricePoint[] | 'failed' | null; period: PricePeriod; narrow: boolean; figure: (key: string) => string; price: (v: number) => string };

const signed = (v: number): string => `<span class="${v >= 0 ? 'tp-good' : 'tp-bad'}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;

function priceFigure(o: PayoutsView): string {
  const title = t('tp.price.title');
  if (o.points === null) return figureHtml({ id: 'price', title, tip: pageTip('chart.price'), svg: `<div class="tp-chart-wait${o.narrow ? ' is-narrow' : ''}"><span class="scr-muted">${esc(t('tp.price.loading'))}</span></div>` });
  if (o.points === 'failed') return `<p class="scr-muted" id="tp-price-failed">${esc(t('tp.price.failed'))}</p>`;
  if (o.points.length < 2) return '';
  const periods = pricePeriods(o.points);
  const period = periods.indexOf(o.period) >= 0 ? o.period : 'All';
  const shown = pricePeriod(o.points, period);
  const own = o.metrics[`perf${period.toLowerCase()}`]; // the same figure as in the returns below: the monthly points start a few days off
  const change = typeof own === 'number' ? own : (shown[shown.length - 1].value / shown[0].value - 1) * 100;
  const pills = segHtml({ label: t('tp.price.period'), attr: 'data-tp-price', on: id => id === period, items: periods.map(p => ({ id: p, label: p === 'All' ? t('tp.price.all') : p })) });
  return figureHtml({ id: 'price', title, tip: pageTip('chart.price'), extra: `${pills}<span class="tp-num" id="tp-price-change">${signed(change)}</span>`, svg: priceSvg(shown, title, o.price, o.narrow) });
}

function returnsHtml(o: PayoutsView): string {
  const value = (key: string | null) => (key && typeof o.metrics[key] === 'number' ? signed(o.metrics[key]) : DASH);
  const rows = RETURNS.filter(r => r.keys.some(k => k && typeof o.metrics[k] === 'number'))
    .map(r => `<tr data-returns="${r.id}"><td title="${esc(pageTip(`returns.${r.id}`))}">${esc(t(`tp.returns.${r.id}`))}</td>${r.keys.map(k => `<td class="tp-num">${value(k)}</td>`).join('')}</tr>`).join('');
  return rows ? `<h3>${esc(t('tp.returns'))}</h3><div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table tp-returns" id="tp-returns"><thead><tr><th></th>${['1Y', '3Y', '5Y', '10Y'].map(p => `<th class="tp-num">${p}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>` : '';
}

function paymentsHtml(meta: any): string {
  const rows = recentPayments(meta);
  return rows.length ? `<details class="tp-payments" id="tp-payments"><summary title="${esc(pageTip('payments'))}">${esc(t('tp.div.payments', { count: rows.length }))}</summary><table class="scr-conds tp-table"><tbody>${rows.map(p => `<tr><td>${esc(p.date)}</td><td class="tp-num">$${p.amount.toFixed(4)}</td><td>${p.oneOff ? `<span class="scr-flag">${esc(t('tp.div.oneOff'))}</span>` : ''}</td></tr>`).join('')}</tbody></table></details>` : '';
}

export function payoutsHtml(o: PayoutsView): string {
  const years = dividendYears(o.meta);
  const pays = years.length > 0 || recentPayments(o.meta).length > 0;
  const grid = (keys: string[]) => { const cells = keys.map(o.figure).join(''); return cells ? `<div class="tp-grid">${cells}</div>` : ''; };
  const dividends = dividendChart({ years, title: t('tp.div.title'), tip: pageTip('chart.dividends'), narrow: o.narrow });
  const price = historyPages(o.meta).length ? priceFigure(o) : '';
  return `${pays ? grid(DIVIDEND_METRICS) : `<p class="scr-muted" id="tp-div-none">${esc(t('tp.div.none', { ticker: o.ticker }))}</p>`}
    <div class="tp-charts">${dividends}${price}</div>${paymentsHtml(o.meta)}${returnsHtml(o)}${grid(PRICE_METRICS)}`;
}
