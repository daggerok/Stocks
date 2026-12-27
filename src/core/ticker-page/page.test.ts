/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { dividendChart, hoverPoints, linesChart, priceSvg } from './charts';
import { payoutsHtml, PayoutsView } from './dividends';
import { esc, pageTip } from './html';
import { feedStatementsHtml, hasStatements } from './statements';
import { PAGE_TIPS } from './tips';

const money = (v: number | null) => (v === null ? '-' : `$${v}`);
const META = { asOfDate: '2026-12-24', financialCurrency: 'USD', fundamentals: { annual: [{ end: '2025-12-31', revenue: 120, netIncome: 12 }, { end: '2024-12-31', revenue: 100, netIncome: 10 }] } };
const view = (over: Partial<PayoutsView>): string => payoutsHtml({ ticker: 'DEMO', meta: { ...META, history: { pages: ['history/001.json'] } }, metrics: {}, points: null, period: '5Y', narrow: false, figure: () => '', price: v => `$${v}`, ...over });

test('every tooltip of the page has its four parts in EN and RU and the shared shape', () => {
  Object.keys(PAGE_TIPS).forEach(id => {
    const { name, does, example, use } = PAGE_TIPS[id];
    [name, does, example, use].forEach(part => { expect(part.en.trim()).not.toBe(''); expect(part.ru.trim()).not.toBe(''); });
    expect(pageTip(id).split('\n')).toHaveLength(5);
  });
  expect([pageTip('nope'), esc('<a "b">')]).toEqual(['', '&lt;a &quot;b&quot;&gt;']);
});

describe('statements of the feed', () => {
  test('charts or the table, never both; lines without a value are left out; no statements is one short line', () => {
    const table = feedStatementsHtml({ meta: META, view: 'table', usd: false, money, narrow: false });
    const charts = feedStatementsHtml({ meta: META, view: 'charts', usd: false, money, narrow: false });
    expect([/<table/.test(table), /<svg/.test(table), /<table/.test(charts), /<svg/.test(charts)]).toEqual([true, false, false, true]);
    expect([/data-line="revenue"/.test(table), /data-line="capex"/.test(table), /\+20\.0%/.test(table)]).toEqual([true, false, true]);
    expect(/<svg|<table/.test(feedStatementsHtml({ meta: {}, view: 'table', usd: false, money, narrow: false }))).toBe(false);
    expect([hasStatements(META), hasStatements(null)]).toEqual([true, false]);
  });

  test('every chart has its own full screen button', () => {
    const charts = feedStatementsHtml({ meta: META, view: 'charts', usd: false, money, narrow: true });
    expect((charts.match(/data-tp-zoom/g) ?? []).length).toBe((charts.match(/<svg/g) ?? []).length);
  });
});

describe('charts', () => {
  test('a chart with nothing to draw is not drawn', () => {
    const empty = [{ key: 'a', label: { en: 'A', ru: 'А' }, points: [{ period: '2024', value: null }, { period: '2025', value: null }] }];
    expect([linesChart({ id: 'x', series: empty, label: String, title: 'X', tip: '', narrow: false }), dividendChart({ years: [], title: 'X', tip: '', narrow: false })]).toEqual(['', '']);
  });

  test('the price line keeps every close, the pointer gets a readable number of them with the last one', () => {
    const points = Array.from({ length: 700 }, (_, i) => ({ date: new Date(Date.UTC(1968, i, 28)).toISOString().slice(0, 10), value: 10 + i }));
    expect(hoverPoints(points).length).toBeLessThanOrEqual(160);
    expect(hoverPoints(points).pop()).toEqual(points[699]);
    expect((/polyline points="([^"]+)"/.exec(priceSvg(points, 'P', String, false)) ?? ['', ''])[1].split(' ')).toHaveLength(700);
    expect(/NaN|Infinity/.test(priceSvg(points.slice(0, 2).map(p => ({ ...p, value: 5 })), 'P', String, true))).toBe(false);
  });
});

describe('dividends and price', () => {
  test('a waiting price chart keeps its room, a failed one is a line of text, no history draws nothing', () => {
    expect(/tp-chart-wait/.test(view({}))).toBe(true);
    expect([/tp-chart-wait|<svg/.test(view({ points: 'failed' })), /tp-price-failed/.test(view({ points: 'failed' }))]).toEqual([false, true]);
    expect(/<figure/.test(view({ meta: META }))).toBe(false);
  });

  test('returns: only the lines with a value, a dash for a missing period', () => {
    const html = view({ metrics: { perf1y: 12.34, perf3y: -5 } });
    expect([/data-returns="price"/.test(html), /data-returns="total"/.test(html), html.includes('+12.3%'), html.includes('-5.0%')]).toEqual([true, false, true, true]);
    expect(/tp-returns/.test(view({}))).toBe(false);
  });
});
