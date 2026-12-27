/// <reference lib="esnext" />
/** The Financial statements section drawn from the feed: the table of five years or the long-run charts, never both at once */
import { getLocale, pick, t } from '../i18n';
import { longRunSeries, statementTable, STATEMENTS, StatementsView } from '../ticker';
import { linesChart } from './charts';
import { DASH, esc, pageTip, segHtml } from './html';

type Money = (value: number | null, currency?: string) => string;

/** Charts or table; the detailed page of the SEC charts has a table of its own, so there the two buttons are named by what they hold */
export function viewSwitchHtml(view: StatementsView, detailed: boolean): string {
  return segHtml({ label: t('tp.view'), attr: 'data-tp-statements', on: id => id === view, items: [{ id: 'charts', label: t(detailed ? 'tp.view.detailed' : 'tp.view.charts'), tip: pageTip(detailed ? 'view.detailed' : 'view.charts') }, { id: 'table', label: t(detailed ? 'tp.view.years' : 'tp.view.table'), tip: pageTip('view.table') }] });
}

function cell(kind: string, value: number | null, currency: string, money: Money): string {
  if (value === null) return DASH;
  if (kind === 'perShare') return value.toFixed(2);
  if (kind === 'shares') return `${(value / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })}M`;
  return money(value, currency);
}

/** Two buttons for a foreign issuer: the currency of its reports or USD */
function usdButton(meta: any, usd: boolean, has: boolean, currency: string): string {
  const local = meta && meta.fundamentals && meta.fundamentals.sec ? String(meta.fundamentals.sec.currency) : currency;
  return has ? `<button type="button" class="dd-act" data-tp-act="usd" aria-pressed="${usd}">${esc(usd ? t('tp.st.local', { currency: local }) : t('tp.st.usd'))}</button>` : '';
}

function tableHtml(meta: any, usd: boolean, money: Money): string {
  const table = statementTable(meta, { years: 5, usd });
  const locale = getLocale();
  const heads = table.periods.map((p, i) => `<th class="tp-num">${esc(p)}${table.ttm[i] && table.ttmEnd ? `<div class="tp-period-end">${esc(table.ttmEnd)}</div>` : ''}</th>`).join('');
  const blocks = STATEMENTS.map(st => {
    const rows = st.lines.filter(line => table.values[line.key].some(v => v !== null)).map(line => `<tr data-line="${line.key}"><td>${esc(pick(line.label, locale))}</td>${table.values[line.key].map((v, i) => {
      const yoy = table.yoy[line.key][i];
      return `<td class="tp-num">${esc(cell(line.kind, v, table.currency, money))}${yoy === null ? '' : `<div class="tp-yoy ${yoy >= 0 ? 'is-up' : 'is-down'}">${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%</div>`}</td>`;
    }).join('')}</tr>`).join('');
    return rows ? `<h3>${esc(pick(st.title, locale))}</h3><div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" data-statement="${st.id}"><thead><tr><th>${esc(t('tp.st.line'))}</th>${heads}</tr></thead><tbody>${rows}</tbody></table></div>` : '';
  }).join('');
  return `<div class="tp-row"><p class="scr-muted">${esc(t(`tp.st.source.${table.source}`, { currency: table.currency }))}; ${esc(t('tp.st.yoy'))}</p>${usdButton(meta, usd, table.hasUsd, table.currency)}</div>${blocks}`;
}

function chartsHtml(meta: any, usd: boolean, money: Money, narrow: boolean): string {
  const data = longRunSeries(meta, usd);
  const charts = linesChart({ id: 'amounts', series: data.amounts, label: v => money(v, data.currency), title: t('tp.ch.amounts', { currency: data.currency }), tip: pageTip('chart.amounts'), narrow })
    + linesChart({ id: 'margins', series: data.margins, label: v => `${v.toFixed(0)}%`, title: t('tp.ch.margins'), tip: pageTip('chart.margins'), narrow });
  const button = usdButton(meta, usd, statementTable(meta, { years: 1 }).hasUsd, data.currency);
  return `${button ? `<div class="tp-row">${button}</div>` : ''}${charts ? `<div class="tp-charts">${charts}</div>` : `<p class="scr-muted">${esc(t('tp.ch.none'))}</p>`}`;
}

/** The section from a company's meta.json; one short line when it has no statements at all */
export function feedStatementsHtml(o: { meta: any; view: StatementsView; usd: boolean; money: Money; narrow: boolean }): string {
  if (statementTable(o.meta).source === 'none') return `<p class="scr-muted" id="tp-st-none">${esc(t('tp.st.source.none'))}</p>`;
  return o.view === 'table' ? tableHtml(o.meta, o.usd, o.money) : chartsHtml(o.meta, o.usd, o.money, o.narrow);
}
export const hasStatements = (meta: any): boolean => statementTable(meta).source !== 'none';
