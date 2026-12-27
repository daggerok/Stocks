/// <reference types="bun" />
/**
 * @file The Sectors page: sector P/E against its own history and the indexes
 */
import { pick, t } from '../core/i18n';
import { uiIcon } from '../core/screener-ui';
import { focusOpener } from '../core/phone-menu/phone-menu';
import {
  anchorMonths, axisTicks, barPct, checkDoc, Choices, colorOf, COMPARE_COLOR, deepestFallAt, drawdownAt, effectiveChoices, nextRung, LOOKBACK_PALETTE, parseColors,
  historySeries, HistoryPoint, ladderOf, membersTickers, pageModel, PageModel, parseChoices, QuarterGap, quarterGapOf, Row, SECTORS_FILE, SectorsDoc, Split,
  toggleLookback,
} from '../core/sectors';
import { DASH, SECTORS_VIEW_KEY, SECTORS_COLORS_KEY, INDEX_TIMEOUT_MS } from './constants';
import { app, el, tickerPage, signalsView, sectorsView } from './state';
import { lsSet, lsGetJson, escapeHtml, formatMoney, secName } from './helpers';
import { feedBase, fetchJson } from './feed';
import { syncMembersFilter, openMembersInTable } from './members';
import { openTickerPage } from './ticker-embed';
import { setSignalsOpen } from './signals';

const SECTORS_LOOKBACKS_PLACEHOLDER = ['1Q', '1Y', '2Y', '3Y', '5Y', '10Y']; // chips shown before the document is loaded; afterwards doc.config.lookbacks

// number formats of the page
function secPe(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(1); }
function secRatio(v: number | null | undefined): string { return v == null ? DASH : v.toFixed(2); }
function secPct(v: number | null | undefined): string { return v == null ? DASH : Math.round(v) + '%'; }
function secSigned(v: number | null | undefined): string { return v == null ? DASH : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
function secCoverage(v: number): string { return String(Math.floor(v * 1000 + 1e-6) / 10); }
function secGain(v: number | null | undefined): string { return v == null || v === 0 ? '' : v > 0 ? 'tp-good' : 'tp-bad'; }
/** The color of a lookback bar and swatch: the picked one, else its default; the other date of the two dates mode has its own */
function secColor(periods: string[], key: string): string {
  return key === 'compare' ? COMPARE_COLOR : colorOf(sectorsView.colors, key, Math.max(periods.indexOf(key), 0));
}

export function restoreSectors(): void {
  sectorsView.choices = parseChoices(lsGetJson(SECTORS_VIEW_KEY, null));
  sectorsView.colors = parseColors(lsGetJson(SECTORS_COLORS_KEY, null));
}

function persistSectors(): void {
  lsSet(SECTORS_VIEW_KEY, JSON.stringify(sectorsView.choices));
}

/** Opens the color popover of a period (null or the open one = closes it) */
function setSectorsColorPop(period: string | null): void {
  sectorsView.colorPop = period && sectorsView.colorPop !== period ? period : null;
  renderSectors();
  if (period) { const node: any = document.querySelector(`[data-sec-color="${period}"]`); if (node) node.focus(); }
}

/** Stores the picked color of a period; '' = back to the default */
function pickSectorsColor(period: string, hex: string): void {
  const next = { ...sectorsView.colors };
  if (hex) next[period] = hex; else delete next[period];
  sectorsView.colors = next;
  lsSet(SECTORS_COLORS_KEY, JSON.stringify(next));
  sectorsView.colorPop = null;
  renderSectors();
  renderSectorsZoom();
  const node: any = document.querySelector(`[data-sec-color="${period}"]`);
  if (node) node.focus();
}

function sectorsChoices(): Choices {
  return sectorsView.doc ? effectiveChoices(sectorsView.choices, sectorsView.doc) : sectorsView.choices;
}

function setSectorsChoices(patch: Partial<Choices>, focus = ''): void {
  sectorsView.choices = { ...sectorsChoices(), ...patch };
  persistSectors();
  renderSectors();
  renderSectorsZoom();
  if (focus) {
    const node: any = document.querySelector(focus);
    if (node) node.focus();
  }
}

export async function loadSectors(): Promise<void> {
  if (sectorsView.status === 'loading' || sectorsView.status === 'ready') return;
  sectorsView.status = 'loading';
  renderSectors();
  try {
    const check = checkDoc(await fetchJson(`${feedBase()}${SECTORS_FILE}`, INDEX_TIMEOUT_MS));
    if (check.ok) { sectorsView.doc = check.doc; sectorsView.status = 'ready'; }
    else { sectorsView.status = 'unknown'; sectorsView.reason = check.reason; sectorsView.value = check.value; }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sectorsView.status = /^404\b/.test(message) ? 'missing' : 'failed'; // no file yet: the first data run with sectors has not happened
    sectorsView.error = message;
  }
  renderSectors();
  renderSectorsZoom();
  syncMembersFilter();
}

/** <option> list of the date pickers: Today, then one <optgroup> per year (newest first) with its stored months */
function sectorsMonthOptions(doc: SectorsDoc | null, selected: string): string {
  const today = doc ? t('sectors.anchor.today', { date: doc.asOf }) : t('sectors.today');
  const head = `<option value=""${selected === '' ? ' selected' : ''}>${escapeHtml(today)}</option>`;
  if (!doc) return head;
  const years: Array<{ year: string; months: string[] }> = [];
  anchorMonths(doc).forEach(month => {
    const year = month.slice(0, 4);
    if (!years.length || years[years.length - 1].year !== year) years.push({ year, months: [] });
    years[years.length - 1].months.push(month);
  });
  return head + years.map(group => `<optgroup label="${group.year}">${group.months.map(month => `<option value="${month}"${month === selected ? ' selected' : ''}>${month}</option>`).join('')}</optgroup>`).join('');
}

function sectorsControlsHtml(model: PageModel | null): string {
  const doc = sectorsView.status === 'ready' ? sectorsView.doc : null;
  const ready = !!doc && !!model;
  const c = model ? model.choices : sectorsView.choices;
  const off = ready ? '' : ' disabled';
  const periods = doc ? doc.config.lookbacks : SECTORS_LOOKBACKS_PLACEHOLDER;
  const lookbacks = periods.map(period => {
    const label = `-${period}`;
    const lock = ready && !c.compare ? '' : ' disabled';
    const on = c.lookbacks.indexOf(period) >= 0;
    const colorTip = escapeHtml(t('sectors.color.tip', { label }));
    const pop = sectorsView.colorPop === period ? sectorsColorPopHtml(period) : '';
    return `<span class="sec-lb-chip ui-chip${on ? ' is-on' : ''}" data-on="${on}"><button type="button" class="sec-swatch-btn" data-sec-color="${escapeHtml(period)}" style="background:${secColor(periods, period)}" title="${colorTip}" aria-label="${colorTip}"${off}></button><button type="button" data-sec-lb="${escapeHtml(period)}" aria-pressed="${on}" title="${escapeHtml(t('sectors.lookback.tip', { label }))}"${lock}>${escapeHtml(label)}</button>${pop}</span>`;
  }).join('');
  const bases = doc ? doc.config.indexes.map(ix => ({ id: ix.id, name: pick(ix.name) })) : [{ id: 'sp500', name: 'S&P 500' }, { id: 'nasdaq100', name: 'Nasdaq-100' }];
  const index = (bases.filter(b => b.id === c.base)[0] ?? bases[0]).name;
  const period = doc ? doc.config.changePeriods[0] : '1M';
  const seg = (attr: string, value: string, pressed: boolean, label: string, title: string): string =>
    `<button type="button" data-sec-${attr}="${value}" aria-pressed="${pressed}" title="${escapeHtml(title)}"${off}>${escapeHtml(label)}</button>`;
  return `<div id="sec-controls" class="sec-controls">
  <span class="sec-group"><span id="sec-lookbacks-label" class="scr-label">${escapeHtml(t('sectors.lookbacks'))}</span>
    <span id="sec-lookbacks" role="group" aria-label="${escapeHtml(t('sectors.lookbacks'))}">${lookbacks}</span></span>
  <span class="sec-group"><label id="sec-anchor-label" class="scr-label" for="sec-anchor">${escapeHtml(t('sectors.anchor'))}</label>
    <select id="sec-anchor" class="ui-input ui-sm sec-select"${off}>${sectorsMonthOptions(doc, c.anchor)}</select>
    <button type="button" id="sec-today" class="dd-act" title="${escapeHtml(t('sectors.today.tip'))}"${ready && c.anchor !== '' ? '' : ' disabled'}>${escapeHtml(t('sectors.today'))}</button></span>
  <span class="sec-group">
    <label id="sec-compare-label" class="sec-group" title="${escapeHtml(t('sectors.compare.tip'))}"><input type="checkbox" role="switch" id="sec-compare" class="ui-switch"${c.compare ? ' checked' : ''}${off} /><span>${escapeHtml(t('sectors.compare'))}</span></label>
    <span id="sec-compare-with" class="scr-muted">${escapeHtml(t('sectors.compare.with'))}</span>
    <select id="sec-compare-to" class="ui-input ui-sm sec-select"${ready && c.compare ? '' : ' disabled'}>${sectorsMonthOptions(doc, c.compareTo)}</select></span>
  <span id="sec-measure" class="ui-seg sec-seg" role="group">
    ${seg('measure', 'trailing', c.measure === 'trailing', t('sectors.measure.trailing'), t('sectors.measure.trailing.tip'))}
    ${seg('measure', 'forward', c.measure === 'forward', t('sectors.measure.forward'), t('sectors.measure.forward.tip'))}</span>
  <span class="sec-group"><span id="sec-base-label" class="scr-label">${escapeHtml(t('sectors.base'))}</span>
    <span id="sec-base" class="ui-seg sec-seg" role="group" aria-labelledby="sec-base-label">
      ${bases.map(b => seg('base', escapeHtml(b.id), b.id === c.base, b.name, b.name)).join('')}</span></span>
  <span class="sec-group"><span id="sec-sort-label" class="scr-label">${escapeHtml(t('sectors.sort'))}</span>
    <span id="sec-sort" class="ui-seg sec-seg" role="group">
      ${seg('sort', 'relative', c.sort === 'relative', t('sectors.sort.relative', { index }), t('sectors.sort.relative.tip', { index }))}
      ${seg('sort', 'own', c.sort === 'own', t('sectors.sort.own'), t('sectors.sort.own.tip'))}
      ${seg('sort', 'change', c.sort === 'change', c.compare ? t('sectors.sort.change.compare') : t('sectors.sort.change', { period }), t('sectors.sort.change.tip'))}</span></span>
</div>`;
}

/** The palette of one period: the ten colors and Default */
function sectorsColorPopHtml(period: string): string {
  const now = (sectorsView.colors[period] ?? '').toLowerCase();
  const swatches = LOOKBACK_PALETTE.map(hex => `<button type="button" class="sec-pick${hex === now ? ' is-current' : ''}" data-sec-pick="${hex}" style="background:${hex}" title="${hex}" aria-label="${hex}"></button>`).join('');
  return `<span id="sec-color-pop" class="sec-color-pop ui-pop" role="group" data-period="${escapeHtml(period)}">${swatches}<button type="button" class="dd-act" data-sec-pick="">${escapeHtml(t('sectors.color.reset'))}</button></span>`;
}

function sectorsHelpHtml(c: Choices): string {
  const items = [1, 2, 3, 4, 5, 6, 7, 8].map(k => `<li>${escapeHtml(t('sectors.help.' + k))}</li>`).join('');
  return `<details id="sec-help" class="sec-help"${c.help ? ' open' : ''}><summary>${escapeHtml(t('sectors.help.title'))}</summary><ul>${items}</ul></details>`;
}

function sectorsMessage(): string {
  const status = sectorsView.status;
  if (status === 'missing') return t('sectors.none');
  if (status === 'failed') return t('sectors.failed', { error: sectorsView.error });
  if (status === 'unknown') {
    if (sectorsView.reason === 'schema') return t('sectors.unknown.schema', { value: sectorsView.value });
    if (sectorsView.reason === 'method') return t('sectors.unknown.method', { value: sectorsView.value });
    return t('sectors.unknown.shape');
  }
  return t('sectors.loading');
}

function sectorsStatusText(model: PageModel | null): string {
  if (!model) return '';
  const c = model.choices;
  if (c.compare) {
    const first = model.indexes.concat(model.sectors).filter(row => row.compare && row.compare.point)[0];
    const other = first && first.compare && first.compare.point ? first.compare.point.date : c.compareTo;
    return t('sectors.status.compare', { date: model.anchorDate, other });
  }
  return c.anchor === '' ? t('sectors.status.today', { date: model.anchorDate }) : t('sectors.status.past', { date: model.anchorDate });
}

// index strip
function sectorsIndexStripHtml(doc: SectorsDoc, model: PageModel): string {
  const cards = model.indexes.map(row => {
    const name = secName(doc, row.id);
    const a = row.anchor;
    const none = !a || !row.view;
    const cell = (kind: string, label: string, inner: string, title = ''): string =>
      `<div class="tp-kv" data-sec-kv="${kind}"${title ? ` title="${escapeHtml(title)}"` : ''}><span>${escapeHtml(label)}</span><strong>${inner}</strong></div>`;
    const pe = none ? DASH : a.pe == null ? escapeHtml(t('sectors.nm')) : secPe(a.pe);
    const forward = none ? DASH : secPe(a.forwardPe);
    let percentile = DASH;
    let percentileTitle = '';
    if (row.view) {
      const p = row.view.percentile;
      if (p.status === 'ok' && p.verdict && p.value != null) {
        const pct = Math.round(p.value);
        percentile = `<span class="ui-badge is-${p.verdict}" title="${escapeHtml(t('sectors.chip.own.tip', { pct, n: p.n, from: p.from ?? '' }))}">${escapeHtml(t('sectors.verdict.' + p.verdict) + ' ' + secPct(p.value))}</span>`;
      } else percentileTitle = t('sectors.chip.short.tip', { n: p.n, min: doc.config.minPointsForPercentile });
    }
    const past = model.choices.anchor !== '';
    const drawdown = drawdownAt(doc, row.id, model.choices.anchor);
    const fall = deepestFallAt(doc, row.id, model.choices.anchor);
    let drawdownCell: string;
    let ladder: string;
    if (drawdown && fall) {
      const fallPct = Math.abs(fall.pct).toFixed(1);
      drawdownCell = cell('drawdown', t('sectors.index.drawdown'), secSigned(drawdown.pct), t('sectors.index.drawdown.tip', { pct: Math.abs(drawdown.pct).toFixed(1), high: drawdown.high.toFixed(2), date: drawdown.highDate, last: drawdown.last.toFixed(2), lastDate: drawdown.lastDate }))
        + cell('deepest', t('sectors.index.deepest'), secSigned(fall.pct), t(fall.date === drawdown.lastDate ? 'sectors.index.deepest.tip.last' : 'sectors.index.deepest.tip', { pct: fallPct, date: fall.date, high: drawdown.highDate }));
      const next = nextRung(drawdown, doc.config.drawdownStepPct, drawdown.rungs.length);
      const noteArgs = { name, pct: Math.abs(drawdown.pct).toFixed(1), date: drawdown.highDate };
      const note = past ? t('sectors.ladder.note.past', { ...noteArgs, last: drawdown.lastDate }) : next ? t('sectors.ladder.note.next', { ...noteArgs, next: next.pct, price: next.price.toFixed(2) }) : t('sectors.ladder.note.all', noteArgs);
      ladder = ladderOf(drawdown, fall).map(rung => `<span class="sec-rung${rung.reached ? ' is-reached' : rung.passed ? ' is-passed' : ''}${rung.deepest ? ' is-deepest' : ''}" data-rung="${rung.pct}" title="${escapeHtml(rung.reached ? t('sectors.index.rung.reached', { pct: Math.abs(rung.pct) }) : rung.passed ? t('sectors.index.rung.passed', { pct: Math.abs(rung.pct), fall: fallPct, date: fall.date }) : t('sectors.index.rung.waiting'))}">${rung.reached ? '✓ ' : rung.passed ? '↩ ' : ''}${rung.pct}%</span>`).join('') + `<span class="sec-ladder-note scr-muted" data-sec-ladder-note>${escapeHtml(note)}</span>`;
    } else {
      const none = t('sectors.index.drawdown.past');
      drawdownCell = cell('drawdown', t('sectors.index.drawdown'), DASH, none) + cell('deepest', t('sectors.index.deepest'), DASH, none);
      ladder = [1, 2, 3].map(k => -k * doc.config.drawdownStepPct).map(pct => `<span class="sec-rung" data-rung="${pct}" title="${escapeHtml(none)}">${pct}%</span>`).join('') + `<span class="sec-ladder-note scr-muted" data-sec-ladder-note>${escapeHtml(none)}</span>`;
    }
    return `<article class="sec-index" data-sec-index="${escapeHtml(row.id)}">
    <header class="sec-index-head"><h3>${escapeHtml(name)}</h3><button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="zoom" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.zoom.open', { name }))}" aria-label="${escapeHtml(t('sectors.zoom.open', { name }))}">${uiIcon('expand', true)}</button></header>
    <div class="tp-grid">
      ${cell('pe', t('sectors.index.pe'), pe)}
      ${cell('forward', t('sectors.index.forward'), forward)}
      ${cell('percentile', t('sectors.index.percentile'), percentile, percentileTitle)}
      ${drawdownCell}
    </div>
    <div class="sec-ladder" data-sec-ladder="${escapeHtml(row.id)}"><span class="scr-muted" title="${escapeHtml(t('sectors.index.ladder.tip'))}">${escapeHtml(t('sectors.index.ladder'))}</span>${ladder}</div>
  </article>`;
  }).join('');
  return `<section id="sec-indexes" class="sec-indexes">${cards}</section>`;
}

// legend
function sectorsLegendHtml(doc: SectorsDoc, model: PageModel): string {
  const items = [`<span data-sec-legend="now"><i class="sec-swatch"></i>${escapeHtml(model.anchorDate)}</span>`];
  const first = model.indexes[0];
  if (first) first.marks.forEach(mark => items.push(`<span data-sec-legend="${escapeHtml(mark.key)}"><i class="sec-swatch" style="background:${secColor(doc.config.lookbacks, mark.key)}"></i>${escapeHtml(mark.label)}</span>`));
  model.refs.forEach((ref, k) => items.push(`<span data-sec-legend="${escapeHtml(ref.id)}"><i class="sec-ref-key${k > 0 ? ' sec-ref-2' : ''}"></i>${escapeHtml(secName(doc, ref.id) + ' ' + secPe(ref.value))}</span>`));
  return `<div id="sec-legend" class="sec-legend">${items.join('')}</div>`;
}

/** What the number of companies without four SEC quarters means, how they are counted, and how to read it */
function secGapTip(gap: QuarterGap): string {
  const parts = [t('sectors.gap.tip', { lacking: gap.lacking, members: gap.members }), t('sectors.gap.tip.annual', { annual: gap.annual, out: gap.leftOut })];
  if (gap.yahoo > 0) parts.push(t('sectors.gap.tip.yahoo', { yahoo: gap.yahoo }));
  parts.push(t('sectors.gap.tip.read'));
  return parts.join('\n');
}

// bars
function sectorChipsHtml(doc: SectorsDoc, model: PageModel, row: Row): string {
  const base = model.choices.base;
  if (row.state === 'no-point' || !row.view || !row.anchor) return '';
  const chips: string[] = [];
  const chip = (kind: string, cls: string, text: string, title: string): void => {
    chips.push(`<span class="ui-badge ${cls}" data-sec-chip="${kind}" title="${escapeHtml(title)}">${escapeHtml(text)}</span>`);
  };
  const min = doc.config.minPointsForPercentile;
  const ix = doc.config.indexes.filter(g => g.id === base)[0] ?? doc.config.indexes[0];
  const index = pick(ix.name);
  const rel = row.id === ix.id ? undefined : row.view.relative[ix.id];
  const relP = rel ? rel.percentile : null;
  if (rel && relP && relP.status === 'ok' && relP.verdict && relP.value != null) {
    const p = relP;
    const pct = Math.round(relP.value);
    chip('relative', 'is-' + p.verdict, t('sectors.chip.relative', { index, verdict: t('sectors.verdict.' + p.verdict), pct }), t('sectors.chip.relative.tip', { ratio: secRatio(rel.ratio), index, pct, n: p.n, from: p.from ?? '' }));
  } else if (rel && rel.percentile.status === 'short') {
    chip('relative', 'is-note', t('sectors.chip.relative.short', { index }), t('sectors.chip.short.tip', { n: rel.percentile.n, min }));
  }
  const own = row.view.percentile;
  if (own.status === 'ok' && own.verdict && own.value != null) {
    const pct = Math.round(own.value);
    chip('own', 'is-' + own.verdict, t('sectors.chip.own', { verdict: t('sectors.verdict.' + own.verdict), pct }), t('sectors.chip.own.tip', { pct, n: own.n, from: own.from ?? '' }));
  } else if (own.status === 'short') {
    chip('own', 'is-note', t('sectors.chip.own.short'), t('sectors.chip.short.tip', { n: own.n, min }));
  }
  const badge = row.view.earnings.badge;
  if (badge === 'peak' || badge === 'depressed') {
    const g = row.view.earnings.growth1y ?? 0;
    chip('earnings', 'is-note', t('sectors.chip.' + badge), t('sectors.chip.' + badge + '.tip', { growth: (g > 0 ? '+' : '') + g.toFixed(1) }));
  }
  if (row.state === 'low-coverage') {
    const pct = secCoverage(row.anchor.coverage);
    chip('coverage', 'is-note', t('sectors.chip.coverage', { pct, min: Math.round(doc.config.minCoverage * 100) }), t('sectors.chip.coverage.tip', { pct }));
  }
  if (row.anchor.basis === 'annual') chip('basis', 'is-note', t('sectors.chip.annual'), t('sectors.chip.annual.tip'));
  const gap = quarterGapOf(doc, row.id, model.choices.anchor);
  if (gap && gap.lacking > 0) chip('quarters', 'is-note', t(gap.leftOut > 0 ? 'sectors.chip.gap.out' : 'sectors.chip.gap', { lacking: gap.lacking, out: gap.leftOut }), secGapTip(gap));
  return chips.length ? `<div class="sec-chips">${chips.join('')}</div>` : '';
}

function sectorDetailHtml(doc: SectorsDoc, row: Row): string {
  const group = doc.sectors[row.id] ?? doc.indexes[row.id];
  const name = secName(doc, row.id);
  const open = !!sectorsView.expanded[row.id];
  const top = group ? group.now.top.slice(0, doc.config.topMembers) : [];
  const tickers = membersTickers(doc, row.id);
  const button = tickers
    ? `<button type="button" class="dd-act" data-sec-act="open-table" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.table.open.tip', { count: tickers.length, name }))}">${escapeHtml(t('sectors.table.open'))}</button>`
    : `<button type="button" class="dd-act" data-sec-act="open-table" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.table.open.none', { name }))}" disabled>${escapeHtml(t('sectors.table.open'))}</button>`;
  const head = `<div class="tp-row"><span class="scr-muted">${escapeHtml(t('sectors.top.title', { count: top.length, name, date: group ? group.now.date : '' }))}</span>${button}</div>`;
  const body = top.length
    ? `<table class="scr-conds tp-table sec-top"><thead><tr><th>${escapeHtml(t('sectors.top.ticker'))}</th><th class="tp-num">${escapeHtml(t('sectors.top.weight'))}</th><th class="tp-num">${escapeHtml(t('sectors.col.pe'))}</th><th class="tp-num">${escapeHtml(t('sectors.top.cap'))}</th></tr></thead><tbody>${top.map(m => `<tr><td><button type="button" class="tp-open tp-link" data-sec-ticker="${escapeHtml(m.ticker)}">${escapeHtml(m.ticker)}</button></td><td class="tp-num">${(m.weight * 100).toFixed(1)}%</td><td class="tp-num">${secPe(m.pe)}</td><td class="tp-num">${escapeHtml(formatMoney(m.cap))}</td></tr>`).join('')}</tbody></table>`
    : `<p class="scr-muted">${escapeHtml(t('sectors.top.none'))}</p>`;
  return `<div class="sec-detail" data-sec-detail="${escapeHtml(row.id)}"${open ? '' : ' hidden'}>${head}${body}</div>`;
}

function sectorRowHtml(doc: SectorsDoc, model: PageModel, row: Row): string {
  const name = secName(doc, row.id);
  const open = !!sectorsView.expanded[row.id];
  const refs = model.refs.map((ref, k) => {
    const p = barPct(ref.value, model.max);
    return p == null ? '' : `<i class="sec-ref${k > 0 ? ' sec-ref-2' : ''}" data-sec-ref="${escapeHtml(ref.id)}" data-pct="${p}" style="left:calc((100% - var(--sec-val-w)) * ${(p / 100).toFixed(4)})"></i>`;
  }).join('');
  const grid = axisTicks(model.max).map(v => `<i class="sec-grid" style="left:calc((100% - var(--sec-val-w)) * ${((barPct(v, model.max) ?? 0) / 100).toFixed(4)})"></i>`).join('');
  const lines: string[] = [];
  const p = barPct(row.value, model.max);
  if (row.value != null && p != null && row.anchor) {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now" data-pct="${p}" title="${escapeHtml(t('sectors.bar.now.tip', { value: secPe(row.value), date: row.anchor.date, coverage: secCoverage(row.anchor.coverage) }))}"><i class="sec-bar is-now" style="width:${p}%"></i><span class="sec-val">${secPe(row.value)}</span></div>`);
  } else if (row.state === 'no-point') {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now"><span class="sec-val">${escapeHtml(t('sectors.noPoint', { month: model.choices.anchor }))}</span></div>`);
  } else if (model.choices.measure === 'trailing' && row.anchor && row.anchor.pe == null) {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now" title="${escapeHtml(t('sectors.nm.tip'))}"><span class="sec-val">${escapeHtml(t('sectors.nm'))}</span></div>`);
  } else {
    lines.push(`<div class="sec-bar-line" data-sec-bar="now"><span class="sec-val">${DASH}</span></div>`);
  }
  if (row.state !== 'no-point') {
    row.marks.forEach(mark => {
      const color = secColor(doc.config.lookbacks, mark.key);
      const mp = barPct(mark.value, model.max);
      if (mark.value != null && mp != null) {
        lines.push(`<div class="sec-bar-line" data-sec-bar="${escapeHtml(mark.key)}" data-pct="${mp}" title="${escapeHtml(t('sectors.bar.mark.tip', { label: mark.label, value: secPe(mark.value), date: mark.date ?? '' }))}"><i class="sec-bar" style="width:${mp}%;background:${color}"></i><span class="sec-val">${escapeHtml(mark.label + ' ' + secPe(mark.value) + (mark.exact ? '' : '~'))}</span></div>`);
      } else {
        const text = row.compare && row.compare.mixed ? t('sectors.bar.mark.mixed', { label: mark.label }) : t('sectors.bar.mark.none', { label: mark.label });
        lines.push(`<div class="sec-bar-line is-empty" data-sec-bar="${escapeHtml(mark.key)}"><span class="sec-val">${escapeHtml(text)}</span></div>`);
      }
    });
  }
  return `<div class="sec-row" data-sec-row="${escapeHtml(row.id)}" data-sec-kind="${row.kind}" data-sec-state="${row.state}">
    <div class="sec-name">
      <div class="sec-name-line">
        <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="expand" data-id="${escapeHtml(row.id)}" aria-expanded="${open}" title="${escapeHtml(t('sectors.expand', { name }))}" aria-label="${escapeHtml(t('sectors.expand', { name }))}">${uiIcon(open ? 'chevron-down' : 'chevron-right', true)}</button>
        <span class="sec-title" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
        <button type="button" class="ui-btn ui-sm ui-icon is-ghost" data-sec-act="zoom" data-id="${escapeHtml(row.id)}" title="${escapeHtml(t('sectors.zoom.open', { name }))}" aria-label="${escapeHtml(t('sectors.zoom.open', { name }))}">${uiIcon('expand', true)}</button>
      </div>
      ${sectorChipsHtml(doc, model, row)}
    </div>
    <div class="sec-track">${grid}${refs}<div class="sec-plot">${lines.join('')}</div></div>
  </div>${sectorDetailHtml(doc, row)}`;
}

function sectorsChartHtml(doc: SectorsDoc, model: PageModel): string {
  const rows = model.indexes.concat(model.sectors).map(row => sectorRowHtml(doc, model, row)).join('');
  const refs = model.refs.map((ref, k) => {
    const p = barPct(ref.value, model.max);
    const name = secName(doc, ref.id);
    return p == null ? '' : `<span class="sec-ref-label" data-sec-ref-label="${escapeHtml(ref.id)}" data-pct="${p}" style="left:calc((100% - var(--sec-val-w)) * ${(p / 100).toFixed(4)})" title="${escapeHtml(t('sectors.ref.tip', { name }))}"><i class="sec-ref-key${k > 0 ? ' sec-ref-2' : ''}"></i>${escapeHtml(name + ' ' + secPe(ref.value))}</span>`;
  }).join('');
  const ticks = axisTicks(model.max).map((v, k) => `<span data-sec-tick="${v}" style="left:${barPct(v, model.max)}%;transform:translateX(${k === 0 ? 0 : -50}%)">${v}</span>`).join('');
  return `<div id="sec-chart" class="sec-chart"><div id="sec-refs-head" class="sec-refs-head"><div class="sec-refs-name"></div><div class="sec-refs-track">${refs}</div></div>${rows}</div><div class="sec-axis" id="sec-axis"><div class="sec-axis-name"></div><div class="sec-axis-track">${ticks}</div></div>`;
}

// table of numbers
type SecCell = { text: string; cls?: string; title?: string };
function sectorsTableHtml(doc: SectorsDoc, model: PageModel): string {
  const rows = model.indexes.concat(model.sectors);
  const cfg = doc.config;
  const fwdTip = (row: Row): string => row.view ? t('sectors.col.fwd.tip', { weeks: row.view.forward.weeks, change: cfg.forwardMinWeeksForChange, pct: cfg.forwardMinWeeksForPercentile }) : '';
  const splitCells = (key: string, headers: [string, string, string], pick3: (row: Row) => Split | null | undefined): Array<{ col: string; header: string; cell: (row: Row) => SecCell }> => {
    const parts: Array<['pe' | 'price' | 'earnings', 'peChangePct' | 'priceChangePct' | 'earningsChangePct']> = [['pe', 'peChangePct'], ['price', 'priceChangePct'], ['earnings', 'earningsChangePct']];
    return parts.map(([part, field], k) => ({
      col: `chg:${key}:${part}`,
      header: headers[k],
      cell: (row: Row): SecCell => {
        const s = pick3(row);
        return { text: secSigned(s ? s[field] : null), cls: part === 'pe' ? '' : secGain(s ? s[field] : null), title: s ? t('sectors.col.change.tip', { from: s.from, to: s.to }) : '' };
      },
    }));
  };
  const cols: Array<{ col: string; header: string; cell: (row: Row) => SecCell }> = [];
  cols.push({ col: 'sector', header: t('sectors.col.sector'), cell: row => ({ text: secName(doc, row.id) }) });
  cols.push({ col: 'pe', header: t('sectors.col.pe'), cell: row => ({ text: !row.anchor ? DASH : row.anchor.pe == null ? t('sectors.nm') : secPe(row.anchor.pe) }) });
  cols.push({ col: 'forward', header: t('sectors.col.forward'), cell: row => ({ text: secPe(row.anchor ? row.anchor.forwardPe : null) }) });
  cols.push({ col: 'ratio', header: t('sectors.col.ratio'), cell: row => ({ text: row.anchor && row.anchor.pe != null && row.anchor.pe > 0 && row.anchor.forwardPe != null && row.anchor.forwardPe > 0 ? secRatio(row.anchor.forwardPe / row.anchor.pe) : DASH }) });
  cfg.indexes.forEach(ix => {
    const index = pick(ix.name);
    cols.push({ col: `rel:${ix.id}`, header: t('sectors.col.rel', { index }), cell: row => ({ text: secRatio(row.view?.relative[ix.id]?.ratio) }) });
    cols.push({
      col: `relpct:${ix.id}`, header: t('sectors.col.relPct', { index }),
      cell: row => { const p = row.view?.relative[ix.id]?.percentile; return { text: p && p.status === 'ok' ? secPct(p.value) : DASH }; },
    });
  });
  cols.push({ col: 'own', header: t('sectors.col.own'), cell: row => ({ text: row.view && row.view.percentile.status === 'ok' ? secPct(row.view.percentile.value) : DASH }) });
  cols.push({ col: 'fwdChange', header: t('sectors.col.fwdChange'), cell: row => ({ text: secSigned(row.view?.forward.changePct), title: fwdTip(row) }) });
  cols.push({ col: 'fwdPct', header: t('sectors.col.fwdPct'), cell: row => ({ text: secPct(row.view?.forward.percentile), title: fwdTip(row) }) });
  if (model.choices.compare) {
    splitCells('compare', [t('sectors.col.compare.pe'), t('sectors.col.compare.price'), t('sectors.col.compare.earnings')], row => row.compare?.split).forEach(c => cols.push(c));
  } else {
    cfg.changePeriods.forEach(period => {
      splitCells(period, [t('sectors.col.change.pe', { period }), t('sectors.col.change.price', { period }), t('sectors.col.change.earnings', { period })], row => row.view?.changes[period]).forEach(c => cols.push(c));
    });
  }
  cols.push({ col: 'g1', header: t('sectors.col.growth1'), cell: row => ({ text: secSigned(row.view?.earnings.growth1y), cls: secGain(row.view?.earnings.growth1y) }) });
  cols.push({ col: 'g3', header: t('sectors.col.growth3'), cell: row => ({ text: secSigned(row.view?.earnings.growth3y), cls: secGain(row.view?.earnings.growth3y) }) });
  cols.push({ col: 'min', header: t('sectors.col.min'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.min) : DASH }) });
  cols.push({ col: 'median', header: t('sectors.col.median'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.median) : DASH }) });
  cols.push({ col: 'max', header: t('sectors.col.max'), cell: row => ({ text: row.view && row.view.range ? secPe(row.view.range.max) : DASH }) });
  cols.push({ col: 'coverage', header: t('sectors.col.coverage'), cell: row => ({ text: row.anchor ? secCoverage(row.anchor.coverage) + '%' : DASH }) });
  const gapCell = (row: Row, value: (gap: QuarterGap) => number): SecCell => {
    const gap = quarterGapOf(doc, row.id, model.choices.anchor);
    return gap ? { text: String(value(gap)), title: secGapTip(gap) } : { text: DASH, title: t('sectors.gap.past') };
  };
  cols.push({ col: 'noQuarters', header: t('sectors.col.noQuarters'), cell: row => gapCell(row, gap => gap.lacking) });
  cols.push({ col: 'leftOut', header: t('sectors.col.leftOut'), cell: row => gapCell(row, gap => gap.leftOut) });
  const firstMarks = model.indexes[0] ? model.indexes[0].marks : [];
  firstMarks.forEach((m0, k) => {
    cols.push({
      col: `mark:${m0.key}`, header: m0.label,
      cell: row => {
        const mark = row.marks[k];
        return mark && mark.value != null ? { text: secPe(mark.value) + (mark.exact ? '' : '~'), title: mark.date ?? '' } : { text: DASH };
      },
    });
  });
  const head = cols.map(c => `<th data-col="${escapeHtml(c.col)}"${c.col === 'sector' ? '' : ' class="tp-num"'}>${escapeHtml(c.header)}</th>`).join('');
  const body = rows.map(row => `<tr data-sec-row="${escapeHtml(row.id)}" data-sec-kind="${row.kind}">${cols.map(c => {
    const cell: SecCell = row.state === 'no-point' && c.col !== 'sector' ? { text: DASH } : c.cell(row);
    const cls = [c.col === 'sector' ? '' : 'tp-num', cell.cls ?? ''].filter(Boolean).join(' ');
    return `<td data-col="${escapeHtml(c.col)}"${cls ? ` class="${cls}"` : ''}${cell.title ? ` title="${escapeHtml(cell.title)}"` : ''}>${escapeHtml(cell.text)}</td>`;
  }).join('')}</tr>`).join('');
  return `<div class="scr-table-wrap themed-scroll tp-table-wrap sec-table-wrap"><table class="scr-conds tp-table sec-table" id="sec-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// notes
function sectorsNotesHtml(doc: SectorsDoc, model: PageModel): string {
  const cfg = doc.config;
  const rows = model.indexes.concat(model.sectors);
  const notes: Array<[string, string]> = [
    ['asof', t('sectors.note.asof', { date: doc.asOf, members: doc.membership.asOf ?? doc.asOf, method: model.methods.join(', ') })],
    ['percentile', t('sectors.note.percentile', { years: cfg.percentileWindowYears, cheap: cfg.cheapPct, expensive: cfg.expensivePct, min: cfg.minPointsForPercentile })],
    ['signals', t('sectors.note.signals')],
    ['forward', t('sectors.note.forward')],
  ];
  if (rows.some(row => row.marks.some(mark => mark.value != null && !mark.exact))) notes.push(['tilde', t('sectors.note.tilde')]);
  if (model.todayMembers > 0) notes.push(['members', t('sectors.note.members')]);
  if (doc.sectors['real-estate']) notes.push(['reit', t('sectors.note.reit')]);
  if (rows.some(row => row.otherMethods > 0)) notes.push(['methods', t('sectors.note.methods')]);
  return `<ul id="sec-notes" class="sec-notes scr-muted">${notes.map(([id, text]) => `<li data-sec-note="${id}">${escapeHtml(text)}</li>`).join('')}</ul>`;
}

export function renderSectors(): void {
  el.sectorsPage.hidden = !sectorsView.open;
  if (!sectorsView.open) return;
  const scroll = el.sectorsBody.scrollTop;
  const doc = sectorsView.status === 'ready' ? sectorsView.doc : null;
  const model = doc ? pageModel(doc, sectorsView.choices) : null;
  const head = `${sectorsControlsHtml(model)}<p id="sec-status" class="scr-muted sec-status">${escapeHtml(sectorsStatusText(model))}</p>${model ? sectorsHelpHtml(model.choices) : ''}`;
  el.sectorsBody.innerHTML = doc && model
    ? head + sectorsIndexStripHtml(doc, model) + sectorsLegendHtml(doc, model) + sectorsChartHtml(doc, model) + sectorsTableHtml(doc, model) + sectorsNotesHtml(doc, model)
    : `${head}<p class="scr-muted" id="sec-message">${escapeHtml(sectorsMessage())}</p>`;
  el.sectorsBody.scrollTop = scroll;
  layoutSectorsRefLabels();
  placeSectorsColorPop();
}

/** Two line names closer than 7rem would overlap: the first one goes to the left of its line, the second stays on the right */
function layoutSectorsRefLabels(): void {
  const labels: any[] = Array.from(el.sectorsBody.querySelectorAll('.sec-ref-label'));
  labels.forEach(label => label.classList.remove('is-left'));
  if (labels.length < 2) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  if (labels[1].getBoundingClientRect().left - labels[0].getBoundingClientRect().left < 7 * rem) labels[0].classList.add('is-left');
}

/** Keeps the open palette inside the page: shifts it left when it would stick out on the right */
function placeSectorsColorPop(): void {
  const pop: any = el.sectorsBody.querySelector('#sec-color-pop');
  if (!pop) return;
  const room = document.documentElement.clientWidth - 8;
  const over = pop.getBoundingClientRect().right - room;
  if (over > 0) pop.style.left = `${-over}px`;
}

export function setSectorsOpen(open: boolean): void {
  if (open && signalsView.open) setSignalsOpen(false);
  sectorsView.open = open;
  if (!open) { sectorsView.zoom = null; sectorsView.colorPop = null; renderSectorsZoom(); }
  el.sectorsBtn.setAttribute('aria-expanded', String(open));
  renderSectors();
  if (open) { void loadSectors(); el.sectorsClose.focus(); } else focusOpener(el.sectorsBtn);
}

// history chart (zoom)
function sectorHistorySvg(points: HistoryPoint[], opts: { series: string; digits: number; suffix: string; index: HistoryPoint[]; lines: Array<{ value: number; label: string }>; marks: Array<{ date: string; value: number; label: string }>; title: string }): string {
  if (points.length < 2) return `<p class="scr-muted" id="sec-zoom-message">${escapeHtml(t('sectors.zoom.none'))}</p>`;
  const W = 720, H = 280, L = 52, R = 64, T = 14, B = 26;
  const t0 = Date.parse(points[0].date);
  const t1 = Date.parse(points[points.length - 1].date);
  const x = (date: string): number => L + (Date.parse(date) - t0) * (W - L - R) / (t1 - t0);
  const first = points[0].date;
  const last = points[points.length - 1].date;
  const index = opts.index.filter(p => p.date >= first && p.date <= last);
  const values = points.map(p => p.value).concat(index.map(p => p.value), opts.lines.map(l => l.value));
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.06;
  lo -= pad;
  hi += pad;
  const y = (v: number): number => T + (hi - v) * (H - T - B) / (hi - lo);
  const f = (v: number): string => v.toFixed(1);
  const out: string[] = [];
  [lo + pad, (lo + hi) / 2, hi - pad].forEach(v => {
    out.push(`<line class="tp-grid-line" x1="${f(L)}" x2="${f(W - R)}" y1="${f(y(v))}" y2="${f(y(v))}"></line>`);
    out.push(`<text class="tp-tick" x="${f(L - 6)}" y="${f(y(v) + 3)}" text-anchor="end">${escapeHtml(v.toFixed(opts.digits) + opts.suffix)}</text>`);
  });
  const dateLabels: Array<[HistoryPoint, string]> = [[points[0], 'start'], [points[Math.floor(points.length / 2)], 'middle'], [points[points.length - 1], 'end']];
  dateLabels.forEach(([p, anchor]) => {
    out.push(`<text class="tp-tick" x="${f(x(p.date))}" y="${f(H - 8)}" text-anchor="${anchor}">${p.date.slice(0, 7)}</text>`);
  });
  opts.lines.forEach(line => {
    out.push(`<line class="sec-range-line" x1="${f(L)}" x2="${f(W - R)}" y1="${f(y(line.value))}" y2="${f(y(line.value))}"></line>`);
    out.push(`<text class="tp-tick" x="${f(W - R + 4)}" y="${f(y(line.value) + 3)}">${escapeHtml(line.label)}</text>`);
  });
  if (index.length >= 2) out.push(`<polyline class="sec-line is-index" points="${index.map(p => `${f(x(p.date))},${f(y(p.value))}`).join(' ')}"></polyline>`);
  const runs: Array<{ basis: string; pts: HistoryPoint[] }> = [];
  let run: { basis: string; pts: HistoryPoint[] } = { basis: points[0].basis, pts: [points[0]] };
  for (let i = 1; i < points.length; i++) {
    if (points[i].basis === run.basis) run.pts.push(points[i]);
    else { runs.push(run); run = { basis: points[i].basis, pts: [points[i - 1], points[i]] }; }
  }
  runs.push(run);
  runs.forEach(r => {
    if (r.pts.length >= 2) out.push(`<polyline class="sec-line${r.basis === 'annual' ? ' is-annual' : ''}" points="${r.pts.map(p => `${f(x(p.date))},${f(y(p.value))}`).join(' ')}"></polyline>`);
  });
  opts.marks.filter(m => m.date >= first).forEach(m => {
    out.push(`<circle class="sec-dot is-mark" r="4" cx="${f(x(m.date))}" cy="${f(y(m.value))}"></circle>`);
    out.push(`<text class="tp-tick" text-anchor="middle" x="${f(x(m.date))}" y="${f(y(m.value) - 8)}">${escapeHtml(m.label)}</text>`);
  });
  const end = points[points.length - 1];
  out.push(`<circle class="sec-dot" r="3.5" cx="${f(x(end.date))}" cy="${f(y(end.value))}"><title>${escapeHtml(end.date + ': ' + end.value.toFixed(opts.digits) + opts.suffix)}</title></circle>`);
  return `<svg class="sec-zoom-svg" viewBox="0 0 720 280" role="img" aria-label="${escapeHtml(opts.title)}" data-points="${points.length}" data-series="${escapeHtml(opts.series)}">${out.join('')}</svg>`;
}

export function setSectorsZoom(id: string | null): void {
  const was = sectorsView.zoom;
  sectorsView.zoom = id;
  renderSectorsZoom();
  if (id) el.sectorsZoomClose.focus();
  else if (was) {
    const node: any = document.querySelector(`[data-sec-act="zoom"][data-id="${was}"]`);
    if (node) node.focus();
  }
}

export function renderSectorsZoom(): void {
  const doc = sectorsView.doc;
  const id = sectorsView.zoom;
  el.sectorsZoom.hidden = !(id && sectorsView.status === 'ready' && doc);
  if (!id || sectorsView.status !== 'ready' || !doc) return;
  const c = sectorsChoices();
  const series = c.zoomSeries === 'rel:' + id ? 'pe' : c.zoomSeries;
  const name = secName(doc, id);
  el.sectorsZoomTitle.textContent = t('sectors.zoom.title', { name });
  const h = historySeries(doc, id, { ...c, zoomSeries: series });
  const row = pageModel(doc, sectorsView.choices).indexes.concat(pageModel(doc, sectorsView.choices).sectors).filter(r => r.id === id)[0];
  const firstIx = doc.config.indexes[0];
  const seg = (attr: string, value: string, pressed: boolean, label: string): string =>
    `<button type="button" data-sec-${attr}="${escapeHtml(value)}" aria-pressed="${pressed}" title="${escapeHtml(label)}">${escapeHtml(label)}</button>`;
  const seriesButtons = [
    seg('series', 'pe', series === 'pe', c.measure === 'forward' ? t('sectors.series.forward') : t('sectors.series.pe')),
    seg('series', 'yield', series === 'yield', t('sectors.series.yield')),
  ].concat(doc.config.indexes.filter(ix => ix.id !== id).map(ix => seg('series', 'rel:' + ix.id, series === 'rel:' + ix.id, t('sectors.series.rel', { index: pick(ix.name) })))).join('');
  const periodButtons = ['1Y', '5Y', '10Y', 'all'].map(p => seg('period', p, c.zoomPeriod === p, p === 'all' ? t('sectors.period.all') : p).replace(/ title="[^"]*"/, '')).join('');
  let digits = 1;
  let suffix = '';
  let index: HistoryPoint[] = [];
  let lines: Array<{ value: number; label: string }> = [];
  let marks: Array<{ date: string; value: number; label: string }> = [];
  let seriesLabel = c.measure === 'forward' ? t('sectors.series.forward') : t('sectors.series.pe');
  if (series === 'pe') {
    index = id === firstIx.id ? [] : historySeries(doc, firstIx.id, { ...c, zoomSeries: 'pe' }).points;
    if (c.measure === 'trailing' && row && row.view && row.view.range) {
      const r = row.view.range;
      lines = [
        { value: r.min, label: t('sectors.col.min') + ' ' + secPe(r.min) },
        { value: r.median, label: t('sectors.col.median') + ' ' + secPe(r.median) },
        { value: r.max, label: t('sectors.col.max') + ' ' + secPe(r.max) },
      ];
    }
    row?.marks.forEach(m => { if (m.value != null && m.date != null) marks.push({ date: m.date, value: m.value, label: m.label }); });
  } else if (series === 'yield') {
    suffix = '%';
    seriesLabel = t('sectors.series.yield');
  } else {
    digits = 2;
    const indexName = secName(doc, series.slice(4));
    lines = [{ value: 1, label: '1.00 = ' + indexName }];
    seriesLabel = t('sectors.series.rel', { index: indexName });
  }
  const legend = `${escapeHtml(seriesLabel)} <span class="tp-legend"><i style="background:var(--sec-now)"></i>${escapeHtml(name)}</span>${series === 'pe' && index.length ? ` <span class="tp-legend"><i style="background:var(--sec-lb-3)"></i>${escapeHtml(secName(doc, firstIx.id))}</span>` : ''}`;
  const svg = sectorHistorySvg(h.points, { series, digits, suffix, index, lines, marks, title: t('sectors.zoom.title', { name }) });
  const annual = h.points.some(p => p.basis === 'annual');
  el.sectorsZoomBody.innerHTML = `<div id="sec-zoom-controls" class="sec-controls">
  <span id="sec-zoom-series" class="ui-seg sec-seg" role="group">${seriesButtons}</span>
  <span id="sec-zoom-period" class="ui-seg sec-seg" role="group">${periodButtons}</span>
</div>
<figure class="tp-chart" id="sec-zoom-chart"><figcaption>${legend}</figcaption>${svg}</figure>
<p class="scr-muted" id="sec-zoom-caption">${h.points.length ? escapeHtml(t('sectors.zoom.caption', { count: h.points.length, from: h.from, to: h.to })) : ''}</p>
${h.hidden > 0 ? `<p class="scr-muted" id="sec-zoom-hidden">${escapeHtml(t('sectors.zoom.hidden', { count: h.hidden }))}</p>` : ''}
${annual ? `<p class="scr-muted" id="sec-zoom-annual">${escapeHtml(t('sectors.zoom.annual'))}</p>` : ''}`;
}

// events
function onSectorsClick(event: any): void {
  const target = event.target;
  if (target === el.sectorsPage) { setSectorsOpen(false); return; }
  if (target === el.sectorsZoom) { setSectorsZoom(null); return; }
  const hit = (selector: string): any => (target && typeof target.closest === 'function' ? target.closest(selector) : null);
  const doc = sectorsView.doc;
  let node: any;
  if (sectorsView.colorPop && !hit('#sec-color-pop') && !hit('[data-sec-color]')) { sectorsView.colorPop = null; renderSectors(); }
  if ((node = hit('[data-sec-pick]'))) { if (sectorsView.colorPop) pickSectorsColor(sectorsView.colorPop, node.dataset.secPick); }
  else if ((node = hit('[data-sec-color]'))) setSectorsColorPop(node.dataset.secColor);
  else if ((node = hit('[data-sec-base]'))) setSectorsChoices({ base: node.dataset.secBase }, `[data-sec-base="${node.dataset.secBase}"]`);
  else if ((node = hit('[data-sec-lb]'))) {
    if (!doc) return;
    const period = node.dataset.secLb;
    setSectorsChoices({ lookbacks: toggleLookback(sectorsChoices().lookbacks, period, doc.config.lookbacks) }, `[data-sec-lb="${period}"]`);
  } else if (hit('#sec-today')) setSectorsChoices({ anchor: '' }, '#sec-anchor');
  else if ((node = hit('[data-sec-measure]'))) setSectorsChoices({ measure: node.dataset.secMeasure === 'forward' ? 'forward' : 'trailing' }, `[data-sec-measure="${node.dataset.secMeasure}"]`);
  else if ((node = hit('[data-sec-sort]'))) {
    const sort = node.dataset.secSort === 'own' || node.dataset.secSort === 'change' ? node.dataset.secSort : 'relative';
    setSectorsChoices({ sort }, `[data-sec-sort="${sort}"]`);
  } else if ((node = hit('[data-sec-series]'))) setSectorsChoices({ zoomSeries: node.dataset.secSeries }, `[data-sec-series="${node.dataset.secSeries}"]`);
  else if ((node = hit('[data-sec-period]'))) setSectorsChoices({ zoomPeriod: node.dataset.secPeriod }, `[data-sec-period="${node.dataset.secPeriod}"]`);
  else if ((node = hit('[data-sec-act="expand"]'))) {
    const id = node.dataset.id;
    sectorsView.expanded[id] = !sectorsView.expanded[id];
    renderSectors();
    const again: any = document.querySelector(`[data-sec-act="expand"][data-id="${id}"]`);
    if (again) again.focus();
  } else if ((node = hit('[data-sec-act="zoom"]'))) setSectorsZoom(node.dataset.id);
  else if ((node = hit('[data-sec-act="open-table"]'))) openMembersInTable(node.dataset.id);
  else if ((node = hit('[data-sec-ticker]'))) openTickerPage(node.dataset.secTicker);
}

function onSectorsChange(event: any): void {
  const target = event.target;
  if (!target) return;
  if (target.id === 'sec-anchor') setSectorsChoices({ anchor: target.value }, '#sec-anchor');
  else if (target.id === 'sec-compare') setSectorsChoices({ compare: target.checked }, '#sec-compare');
  else if (target.id === 'sec-compare-to') setSectorsChoices({ compareTo: target.value }, '#sec-compare-to');
}

/** The help <details>: the toggle event does not bubble, so it is caught on the way down; only the choice is stored, nothing is redrawn */
function onSectorsToggle(event: any): void {
  const target = event.target;
  if (!target || target.id !== 'sec-help' || sectorsView.choices.help === target.open) return;
  sectorsView.choices = { ...sectorsView.choices, help: target.open };
  persistSectors();
}

export function bindSectorsEvents(): void {
  el.sectorsBtn.addEventListener('click', () => setSectorsOpen(!sectorsView.open));
  el.sectorsClose.addEventListener('click', () => setSectorsOpen(false));
  el.sectorsZoomClose.addEventListener('click', () => setSectorsZoom(null));
  el.sectorsPage.addEventListener('click', onSectorsClick);
  el.sectorsPage.addEventListener('change', onSectorsChange);
  el.sectorsPage.addEventListener('toggle', onSectorsToggle, true);
  window.addEventListener('resize', layoutSectorsRefLabels);
  el.sectorsZoom.addEventListener('click', onSectorsClick);
  // registered before the ticker page's handler: Esc closes the ticker page first, then the chart, then the page
  document.addEventListener('keydown', (event: any) => {
    if (event.key !== 'Escape' || app.guideOpen || tickerPage.ticker) return;
    if (sectorsView.colorPop) setSectorsColorPop(null);
    else if (sectorsView.zoom) setSectorsZoom(null);
    else if (sectorsView.open) setSectorsOpen(false);
  });
}
