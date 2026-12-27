/// <reference lib="esnext" />
/** The charts of the ticker page as SVG strings, each with its own ⤢. A narrow screen gets a narrower drawing, so its texts stay readable */
import { pick, t } from '../i18n';
import { chartScale, ChartSeries } from '../ticker';
import type { DividendYear, PricePoint } from '../ticker';
import { esc, zoomButtonHtml } from './html';

export const CHART_COLORS = ['#2563eb', '#16a34a', '#d97706', '#db2777'];
export type ChartBox = { W: number; H: number; L: number; R: number; T: number; B: number };
export const chartBox = (narrow: boolean): ChartBox => (narrow ? { W: 360, H: 220, L: 50, R: 12, T: 16, B: 26 } : { W: 720, H: 260, L: 64, R: 14, T: 16, B: 28 });

/** One chart: title, legend or notes, the drawing and ⤢ */
export function figureHtml(o: { id: string; title: string; tip: string; extra?: string; svg: string }): string {
  return `<figure class="tp-chart tp-zoomable" data-tp-chart="${o.id}"><figcaption><span title="${esc(o.tip)}">${esc(o.title)}</span>${o.extra ?? ''}${zoomButtonHtml()}</figcaption>${o.svg}</figure>`;
}

const svgHtml = (b: ChartBox, title: string, inner: string): string => `<svg viewBox="0 0 ${b.W} ${b.H}" role="img" aria-label="${esc(title)}">${inner}</svg>`;

function gridHtml(b: ChartBox, scale: { min: number; max: number }, label: (v: number) => string, y: (v: number) => number): string {
  const ticks = [scale.min, (scale.min + scale.max) / 2, scale.max].concat(scale.min < 0 ? [0] : []);
  return ticks.map(v => `<line x1="${b.L}" x2="${b.W - b.R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="${v === 0 ? 'tp-axis' : 'tp-grid-line'}"/><text x="${b.L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="tp-tick">${esc(label(v))}</text>`).join('');
}

/** Yearly lines (statements); '' with fewer than two years or no value at all */
export function linesChart(o: { id: string; series: ChartSeries[]; label: (v: number) => string; title: string; tip: string; narrow: boolean }): string {
  const series = o.series.filter(s => s.points.some(p => p.value !== null));
  const periods = series.length ? series[0].points.map(p => p.period) : [];
  if (periods.length < 2) return '';
  const b = chartBox(o.narrow);
  const scale = chartScale(series);
  const x = (i: number) => b.L + (i * (b.W - b.L - b.R)) / (periods.length - 1);
  const y = (v: number) => b.T + ((scale.max - v) * (b.H - b.T - b.B)) / (scale.max - scale.min);
  const xs = periods.map((p, i) => `<text x="${x(i).toFixed(1)}" y="${b.H - 8}" text-anchor="middle" class="tp-tick">${esc(o.narrow ? `'${p.slice(2)}` : p)}</text>`).join('');
  const color = (s: ChartSeries) => CHART_COLORS[o.series.indexOf(s)];
  const lines = series.map(s => {
    const parts: string[][] = [[]];
    s.points.forEach((p, i) => { if (p.value === null) parts.push([]); else parts[parts.length - 1].push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`); });
    const dots = s.points.map((p, i) => (p.value === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3" fill="${color(s)}"><title>${esc(`${pick(s.label)} ${p.period}: ${o.label(p.value)}`)}</title></circle>`)).join('');
    return parts.filter(part => part.length > 1).map(part => `<polyline points="${part.join(' ')}" fill="none" stroke="${color(s)}" stroke-width="2"/>`).join('') + dots;
  }).join('');
  const legend = series.map(s => `<span class="tp-legend"><i style="background:${color(s)}"></i>${esc(pick(s.label))}</span>`).join('');
  return figureHtml({ id: o.id, title: o.title, tip: o.tip, extra: legend, svg: svgHtml(b, o.title, gridHtml(b, scale, o.label, y) + xs + lines) });
}

/** Dividends per share by year, the amount on every bar, the current year pale */
export function dividendChart(o: { years: DividendYear[]; title: string; tip: string; narrow: boolean }): string {
  if (!o.years.length) return '';
  const b = { ...chartBox(o.narrow), L: 8, R: 8, T: 22 };
  const max = Math.max(...o.years.map(d => d.dps)) || 1;
  const step = (b.W - b.L - b.R) / Math.max(o.years.length, 5);
  const digits = max >= 10 ? 1 : 2;
  const bars = o.years.map((d, i) => {
    const h = (d.dps / max) * (b.H - b.T - b.B);
    const x = b.L + i * step, mid = (x + step / 2).toFixed(1), top = b.H - b.B - h;
    return `<g><title>${esc(`${d.year}: $${d.dps.toFixed(4)}${d.current ? ` (${t('tp.div.current')})` : ''}`)}</title><rect x="${(x + step * 0.14).toFixed(1)}" y="${top.toFixed(1)}" width="${(step * 0.72).toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" rx="2" class="tp-bar${d.current ? ' is-now' : ''}"/>
      <text x="${mid}" y="${(top - 5).toFixed(1)}" text-anchor="middle" class="tp-tick">${d.dps.toFixed(digits)}</text><text x="${mid}" y="${b.H - 8}" text-anchor="middle" class="tp-tick">${o.narrow ? `'${d.year.slice(2)}` : d.year}</text></g>`;
  }).join('');
  return figureHtml({ id: 'dividends', title: o.title, tip: o.tip, svg: svgHtml(b, o.title, `<line x1="${b.L}" x2="${b.W - b.R}" y1="${b.H - b.B}" y2="${b.H - b.B}" class="tp-axis"/>${bars}`) });
}

const DAY = 86400000;
/** The points a pointer can stop at: at most `limit`, evenly picked, always with the last one */
export function hoverPoints<P>(points: P[], limit = 160): P[] {
  const every = Math.ceil(points.length / limit);
  return points.filter((_, i) => (points.length - 1 - i) % every === 0);
}

/** Closes over a period, x by the calendar (monthly points, then daily ones); a point under the pointer names its day and price */
export function priceSvg(points: PricePoint[], title: string, label: (v: number) => string, narrow: boolean): string {
  const b = chartBox(narrow);
  const at = (p: PricePoint) => Date.parse(p.date) / DAY;
  const from = at(points[0]), span = Math.max(1, at(points[points.length - 1]) - from);
  const low = Math.min(...points.map(p => p.value)), high = Math.max(...points.map(p => p.value));
  const pad = (high - low) * 0.06 || high * 0.05;
  const scale = { min: Math.max(0, low - pad), max: high + pad };
  const x = (p: PricePoint) => b.L + ((at(p) - from) / span) * (b.W - b.L - b.R);
  const y = (v: number) => b.T + ((scale.max - v) * (b.H - b.T - b.B)) / (scale.max - scale.min);
  const years = Math.max(1, Math.round(span / 365.25));
  const every = Math.ceil(years / (narrow ? 5 : 9));
  const first = Number(points[0].date.slice(0, 4)) + 1, last = Number(points[points.length - 1].date.slice(0, 4));
  const xs = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i).filter(yr => (last - yr) % every === 0)
    .map(yr => ({ yr, px: b.L + ((Date.parse(`${yr}-01-01`) / DAY - from) / span) * (b.W - b.L - b.R) }))
    .map(m => `<line x1="${m.px.toFixed(1)}" x2="${m.px.toFixed(1)}" y1="${b.T}" y2="${b.H - b.B}" class="tp-grid-line"/><text x="${Math.min(m.px, b.W - b.R - 12).toFixed(1)}" y="${b.H - 8}" text-anchor="middle" class="tp-tick">${m.yr}</text>`).join('');
  const stops = hoverPoints(points);
  const hits = stops.map((p, i) => {
    const left = i ? (x(stops[i - 1]) + x(p)) / 2 : b.L, right = i < stops.length - 1 ? (x(p) + x(stops[i + 1])) / 2 : b.W - b.R;
    return `<g class="tp-hit"><title>${esc(`${p.date}: ${label(p.value)}`)}</title><rect x="${left.toFixed(1)}" y="${b.T}" width="${Math.max(0.5, right - left).toFixed(1)}" height="${b.H - b.T - b.B}"/><circle cx="${x(p).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.5"/></g>`;
  }).join('');
  return svgHtml(b, title, `${gridHtml(b, scale, label, y)}${xs}<polyline points="${points.map(p => `${x(p).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" class="tp-price-line"/>${hits}`);
}
