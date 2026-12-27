/// <reference types="bun" />
/**
 * @file The overview and peers sections of the ticker page
 */
import { pick, t } from '../core/i18n';
import { numberOrNull } from '../core/screener-ui';
import { peerRow, peerTickers } from '../core/ticker';
import { groupWord, GROUP_TITLES, Judged, redFlagsOf, STOCK_DEFS, STOCK_GROUPS, STOP_ICONS, STOP_TITLES } from '../core/scoring/buy-criteria';
import { CellFormat, DASH } from './constants';
import { app } from './state';
import { escapeHtml, formatRatio, formatMoney, L, columnTipText, formatByFmt } from './helpers';
import { scr, scoringRowOf, scoringTexts, scoreBadgeHtml, BUY_WORDS, BUY_DEF_NAME, BUY_DEF_ICON, buyLabel, buyResultOf, buyClass, buyInt } from './screener';
import { SCORE_COLUMN_KEYS } from './catalog';
import { oldValuationHtml } from './cells';
import { metricLabel } from './ticker-embed';

// ---- overview ----

const OVERVIEW_KEYS: Array<{ key: string; fmt: CellFormat }> = [
  { key: 'price', fmt: 'price' }, { key: 'marketCap', fmt: 'money' }, { key: 'pe', fmt: 'x' }, { key: 'forwardPe', fmt: 'x' }, { key: 'peg', fmt: 'x' }, { key: 'pb', fmt: 'x' },
  { key: 'ps', fmt: 'x' }, { key: 'dividendYield', fmt: 'pct' }, { key: 'roic', fmt: 'pct' }, { key: 'grossMargin', fmt: 'pct' }, { key: 'netMargin', fmt: 'pct' },
  { key: 'fcfMargin', fmt: 'pct' }, { key: 'revenueGrowth3y', fmt: 'pct' }, { key: 'epsGrowth3y', fmt: 'pct' }, { key: 'debtToEquity', fmt: 'x' }, { key: 'pctFromAth', fmt: 'pct' },
];

/** The card "Buy criteria" under Scores: stops on top in red, then the groups with their sums and every criterion as an integer, a color and a why line */
function buyCriteriaHtml(raw: any): string {
  const result = buyResultOf(raw);
  const stops = result.stops.length
    ? result.stops.map(stop => `<span class="ui-badge is-bad" title="${escapeHtml(pick(STOP_TITLES[stop.id]))}">${STOP_ICONS[stop.id]} ${escapeHtml(pick(STOP_TITLES[stop.id]))}: ${escapeHtml(pick(stop.why))}</span>`).join('')
    : `<span class="bc-nostop">${escapeHtml(L('No active stops'))}</span>`;
  const flags = redFlagsOf(result);
  const flagChips = flags.length
    ? flags.map(j => `<span class="ui-badge is-bad" title="${escapeHtml(`${pick(BUY_DEF_NAME[j.id])}: ${pick(j.why)}`)}">${escapeHtml(buyLabel(j.id))} ${buyInt(j.score ?? 0)}</span>`).join('')
    : `<span class="bc-nostop">${escapeHtml(L('No red flags'))}</span>`;
  const criterion = (j: Judged): string => {
    const name = pick(BUY_DEF_NAME[j.id]);
    const value = j.score === null ? `<span class="bc-int bc-na">${DASH}</span>` : `<span class="bc-int ${buyClass(j.score)}">${buyInt(j.score)}</span>`;
    return `<div class="bc-row" title="${escapeHtml(pick(j.why))}"><span class="bc-name">${escapeHtml(BUY_DEF_ICON[j.id])} ${escapeHtml(name)}</span>${value}<span class="bc-why">${escapeHtml(pick(j.why))}</span></div>`;
  };
  const groups = STOCK_GROUPS.map(g => {
    const group = result.groups.filter(x => x.id === g)[0];
    const sum = group && group.sum !== null ? `<strong class="${buyClass(group.sum)}">${buyInt(group.sum)}</strong> (${group.judged})` : DASH;
    const w = group ? groupWord(group.sum, group.judged) : null;
    const rows = result.criteria.filter(j => j.group === g).map(criterion).join('');
    return `<div class="bc-group"><div class="bc-head"><span>${escapeHtml(pick(GROUP_TITLES[g]))}</span><span class="bc-sum">${sum}${w ? ` ${escapeHtml(L(BUY_WORDS[w]))}` : ''}</span></div>${rows}</div>`;
  }).join('');
  return `<h3>${escapeHtml(L('Buy criteria'))}</h3><div class="bc" id="tp-buy">
    <div class="bc-stops"><span>${escapeHtml(L('Buy stops'))}</span>${stops}</div>
    <div class="bc-stops"><span>${escapeHtml(L('Red flags'))}</span>${flagChips}</div>${groups}
    <details class="bc-legend"><summary>${escapeHtml(L('Icon legend'))}</summary><div>${STOCK_DEFS.map(d => `<span title="${escapeHtml(pick(d.name))}">${d.icon} ${escapeHtml(pick(d.name))}</span>`).concat(Object.keys(STOP_ICONS).filter(id => STOP_TITLES[id] && id !== 'stopK1' && id !== 'stopNavErosion').map(id => `<span>${STOP_ICONS[id]} ${escapeHtml(pick(STOP_TITLES[id]))}</span>`)).join('')}</div></details>
    <div class="bc-note">${escapeHtml(L('Buy criteria are integers from -3 (worst) to +3 (best), 0 is so-so; a stop overrides any sum'))}</div>
  </div>`;
}

export function overviewTabHtml(ticker: string, id: number): string {
  const s = app.store;
  if (!s) return '';
  const raw = s.raw[id];
  const metrics = raw.metrics || {};
  const value = (key: string, fmt: CellFormat) => {
    const v = key === 'price' ? numberOrNull(raw.price) ?? numberOrNull(metrics.price) : numberOrNull(metrics[key]);
    return v === null ? DASH : formatByFmt(fmt, v);
  };
  const figures = OVERVIEW_KEYS.map(k => `<div class="tp-kv" title="${escapeHtml(columnTipText(k.key))}"><span>${escapeHtml(t(`tp.k.${k.key}`))}</span><strong>${escapeHtml(value(k.key, k.fmt))}${oldValuationHtml(raw, k.key)}</strong></div>`).join('')
    + `<div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.k.sector'))}</span><strong>${escapeHtml([raw.sector, raw.industry].filter(Boolean).join(' · ') || DASH)}</strong></div>`;
  const scoring = scoringRowOf(id);
  const texts = scoringTexts().texts;
  const scores = SCORE_COLUMN_KEYS.map(key => `<div class="tp-kv"><span title="${escapeHtml(columnTipText(key))}">${escapeHtml(metricLabel(key))}</span>${scoreBadgeHtml(key, id)}</div>`).join('');
  const status = scoring && scoring.status ? `<span class="scr-status is-${scoring.status}">${escapeHtml(texts.status[id])}</span>` : DASH;
  return `<section class="tp-section" data-tp-section="overview">
    <h3>${escapeHtml(t('tp.key'))}</h3><div class="tp-grid">${figures}</div>
    <h3>${escapeHtml(t('tp.scores'))}</h3><div class="tp-grid" id="tp-scores">${scores}</div>
    <div class="tp-grid tp-grid-text">
      <div class="tp-kv"><span>${escapeHtml(t('tp.archetype'))}</span><strong>${escapeHtml(texts.archetype[id] || DASH)}</strong></div>
      <div class="tp-kv"><span>${escapeHtml(t('tp.status'))}</span>${status}</div>
      <div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.why'))}</span><strong>${escapeHtml(texts.why[id] || DASH)}</strong></div>
      <div class="tp-kv tp-kv-wide"><span>${escapeHtml(t('tp.flags'))}</span><strong class="${texts.flags[id] ? 'tp-bad' : ''}">${escapeHtml(texts.flags[id] || t('tp.noFlags'))}</strong></div>
    </div>
    ${buyCriteriaHtml(raw)}
  </section>`;
}

// ---- peers table ----

export function peersTabHtml(ticker: string, id: number): string {
  const s = app.store;
  if (!s) return '';
  const chosen = peerTickers(ticker, scr.peers, s.raw);
  const basis = chosen.basis === 'group' ? t('tp.peers.basis.group', { name: chosen.group || '' }) : chosen.basis === 'industry' ? t('tp.peers.basis.industry', { industry: s.raw[id].industry || '' }) : t('tp.peers.basis.none');
  const rows = chosen.tickers.map(tk => {
    const index = s.keyIndex.get(tk);
    if (index === undefined) return '';
    const r = peerRow(s.raw[index]);
    const x = (v: number | null) => (v === null ? DASH : formatRatio(v));
    return `<tr data-peer="${escapeHtml(tk)}"${tk === ticker ? ' class="tp-self"' : ''}><td>${tk === ticker ? escapeHtml(tk) : `<button type="button" class="tp-link" data-tp-open="${escapeHtml(tk)}">${escapeHtml(tk)}</button>`}</td><td>${escapeHtml(s.name[index])}</td>
      <td class="tp-num">${formatMoney(r.marketCap)}</td><td class="tp-num">${formatMoney(r.revenue)}</td><td class="tp-num">${formatMoney(r.netIncome)}</td><td class="tp-num">${formatMoney(r.fcf)}</td>
      <td class="tp-num">${x(r.pe)}</td><td class="tp-num">${x(r.peg)}</td><td class="tp-num">${x(r.pegHist)}</td><td class="tp-num">${x(r.pb)}</td><td class="tp-num">${x(r.ps)}</td></tr>`;
  }).join('');
  return `<section class="tp-section" data-tp-section="peers"><h3>${escapeHtml(t('tp.peers.title'))}</h3><p class="scr-muted">${escapeHtml(basis)}. ${escapeHtml(t('tp.peers.note'))}</p>
    <div class="scr-table-wrap themed-scroll tp-table-wrap"><table class="scr-conds tp-table" id="tp-peers-table"><thead><tr><th>${escapeHtml(t('similar.col.ticker'))}</th><th>${escapeHtml(t('similar.col.name'))}</th>
    ${([['marketCap', t('tp.k.marketCap')], ['revenueTtm', t('tp.peers.revenue')], ['netIncomeTtm', t('tp.peers.ni')], ['fcfTtm', t('tp.peers.fcf')], ['pe', 'P/E'], ['peg', 'PEG'], ['pegHist', t('tp.peers.pegHist')], ['pb', 'P/B'], ['ps', 'P/S']]).map(c => `<th class="tp-num" title="${escapeHtml(columnTipText(c[0]))}">${escapeHtml(c[1])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
