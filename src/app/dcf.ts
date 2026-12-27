/// <reference types="bun" />
/**
 * @file The DCF section of the ticker page
 */
import { t } from '../core/i18n';
import { numberInput, numberOrNull } from '../core/screener-ui';
import {
  cents, dcf, DCF_GAP_PCT, DCF_SBC_WARN_PCT, dcfDocText, DcfEdit, DcfFeedInputs, DcfFields, dcfFieldsOf, DcfInput, dcfInputsFromMeta, DcfNumberField, dcfOwnNumbers,
  DcfResult, editDcfDoc, EPS_SOURCES, FCF_SOURCES, impliedGrowthOfFeed, REVERSE_DCF_MAX, REVERSE_DCF_MIN, marginOfSafety, SCENARIO_NAMES, scenarioInput, valueGap,
} from '../core/dcf';
import { splitUnit } from '../core/ticker';
import { DASH } from './constants';
import { app, metaCache, tickerPage } from './state';
import { late } from './late';
import { escapeHtml, formatMoney } from './helpers';
import { optionHtml } from './screener';
import { saveResearch, researchToolsHtml, savedDcfDoc } from './research';

// ---- DCF ----

/** What the feed gives a ticker today: the inputs read from meta.json and the metrics behind the starting growth */
function dcfFeedOf(id: number, meta: any): { feed: DcfFeedInputs; metrics: any } {
  const raw = app.store ? app.store.raw[id] ?? null : null;
  return { feed: dcfInputsFromMeta(meta, raw), metrics: raw ? raw.metrics : null };
}

export function dcfFields(ticker: string, id: number, meta: any): { fields: DcfFields; feed: DcfFeedInputs; own: DcfNumberField[] } {
  const { feed, metrics } = dcfFeedOf(id, meta);
  const saved = savedDcfDoc(ticker);
  return { feed, fields: dcfFieldsOf(saved, feed, metrics), own: dcfOwnNumbers(saved, feed, metrics) };
}

function dcfInputOf(fields: DcfFields, kind: 'fcf' | 'eps'): DcfInput {
  const common = { g1: fields.g1, g2: fields.g2, wacc: fields.wacc, terminalGrowth: fields.terminalGrowth };
  return kind === 'fcf'
    ? { kind, base: fields.fcf ?? NaN, netDebt: (fields.netDebt ?? 0) + (fields.claims ?? 0), shares: fields.shares ?? NaN, ...common }
    : { kind, base: (fields.epsSource === 'operating' ? fields.epsOperating : fields.eps) ?? NaN, ...common };
}

/** The DCF of the open ticker as the page shows it: both flows, base and scenarios (the browser test reads it) */
export function dcfView(ticker: string): { fcf: DcfResult; eps: DcfResult; scenarios: Record<string, { fcf: number | null; eps: number | null }>; price: number | null; gap: { gap: number | null; flagged: boolean } } | null {
  const s = app.store;
  const id = s ? s.keyIndex.get(ticker) : undefined;
  if (!s || id === undefined) return null;
  const meta = metaCache.get(ticker);
  const fields = dcfFields(ticker, id, meta === undefined ? null : meta).fields;
  const fcf = dcf(dcfInputOf(fields, 'fcf'));
  const eps = dcf(dcfInputOf(fields, 'eps'));
  const per = (r: DcfResult) => (r.ok ? r.perShare : null);
  const scenarios: Record<string, { fcf: number | null; eps: number | null }> = {};
  SCENARIO_NAMES.forEach(name => {
    scenarios[name] = { fcf: per(dcf(scenarioInput(dcfInputOf(fields, 'fcf'), name))), eps: per(dcf(scenarioInput(dcfInputOf(fields, 'eps'), name))) };
  });
  return { fcf, eps, scenarios, price: numberOrNull(s.raw[id].price), gap: valueGap(per(fcf), per(eps)) };
}

// one field of the ticker page: label above, control with its unit inside (ui-style-spec 2.2); the label text is escaped here, the control is ready markup
function fieldHtml(o: { label: string; control: string; unit?: string }): string {
  const label = escapeHtml(o.label);
  return `<label class="tp-fld"><span class="tp-fld-label" title="${label}">${label}</span><span class="tp-fld-box">${o.control}${o.unit ? `<span class="tp-fld-unit" aria-hidden="true">${escapeHtml(o.unit)}</span>` : ''}</span></label>`;
}

function dcfNumberInput(field: string, value: number | null, label: string, scale: number, step: string): string {
  const shown = value === null ? '' : String(Number((value / scale).toPrecision(10)));
  const { name, unit } = splitUnit(label);
  const control = `<input type="number" inputmode="decimal" step="${step}" class="ui-input" data-dcf="${field}" data-scale="${scale}" value="${escapeHtml(shown)}" aria-label="${escapeHtml(label)}" style="--tp-unit:${unit.length}ch" />`;
  return fieldHtml({ label: name, control, unit });
}

function dcfResultHtml(r: DcfResult, price: number | null, kind: 'fcf' | 'eps', title: string): string {
  if (!r.ok) return `<div class="tp-dcf-col" data-dcf-result="${kind}"><h4>${escapeHtml(title)}</h4><p class="scr-error" data-dcf-error="${r.error}">${escapeHtml(t(`dcf.err.${r.error}`))}</p></div>`;
  const mos = marginOfSafety(r.perShare, price);
  const money = (v: number) => (kind === 'fcf' ? formatMoney(v) : `$${cents(v).toFixed(2)}`);
  const years = r.years.map(y => `<tr><td>${y.year}</td><td class="tp-num">${y.growth}%</td><td class="tp-num">${escapeHtml(money(y.flow))}</td><td class="tp-num">${y.factor.toFixed(6)}</td><td class="tp-num">${escapeHtml(money(y.pv))}</td></tr>`).join('');
  return `<div class="tp-dcf-col" data-dcf-result="${kind}"><h4>${escapeHtml(title)}</h4>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.perShare'))}</span><strong class="tp-big" data-dcf-value="${kind}">$${cents(r.perShare).toFixed(2)}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.mos', { price: price === null ? DASH : `$${price.toFixed(2)}` }))}</span><strong class="${mos !== null && mos >= 0 ? 'tp-good' : 'tp-bad'}">${mos === null ? DASH : `${cents(mos).toFixed(2)}%`}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.sumPv'))}</span><strong>${escapeHtml(money(r.sumPv))}</strong></div>
    <div class="tp-kv"><span>${escapeHtml(t('dcf.pvTerminal'))}</span><strong>${escapeHtml(money(r.pvTerminal))}</strong></div>
    ${kind === 'fcf' ? `<div class="tp-kv"><span>${escapeHtml(t('dcf.value'))}</span><strong>${escapeHtml(money(r.value))}</strong></div><div class="tp-kv"><span>${escapeHtml(t('dcf.equity'))}</span><strong>${escapeHtml(money(r.equity))}</strong></div>` : ''}
    <details><summary>${escapeHtml(t('dcf.years'))}</summary><table class="scr-conds tp-table"><thead><tr><th>${escapeHtml(t('dcf.year'))}</th><th class="tp-num">${escapeHtml(t('dcf.growth'))}</th><th class="tp-num">${escapeHtml(t('dcf.flow'))}</th><th class="tp-num">${escapeHtml(t('dcf.factor'))}</th><th class="tp-num">${escapeHtml(t('dcf.pv'))}</th></tr></thead><tbody>${years}</tbody></table></details>
  </div>`;
}

const DCF_LABELS: Record<DcfNumberField, string> = { g1: 'dcf.g1', g2: 'dcf.g2', wacc: 'dcf.wacc', terminalGrowth: 'dcf.tg', fcf: 'dcf.fcfBase', eps: 'dcf.epsBase', epsOperating: 'dcf.epsOperatingBase', netDebt: 'dcf.netDebt', claims: 'dcf.claims', shares: 'dcf.shares' };

export function dcfTabHtml(ticker: string, id: number, meta: any): string {
  const { fields, feed, own } = dcfFields(ticker, id, meta);
  const view = dcfView(ticker);
  if (!view) return '';
  const price = view.price;
  const pct = (v: number | null) => (v === null ? DASH : `${v.toFixed(1)}%`);
  const scenarioRows = SCENARIO_NAMES.map(name => {
    const sc = view.scenarios[name];
    const cell = (v: number | null) => (v === null ? DASH : `$${cents(v).toFixed(2)}`);
    const mos = (v: number | null) => { const m = marginOfSafety(v, price); return m === null ? DASH : `${cents(m).toFixed(1)}%`; };
    return `<tr data-scenario="${name}"><td>${escapeHtml(t(`dcf.scenario.${name}`))}</td><td class="tp-num">${cell(sc.fcf)}</td><td class="tp-num">${mos(sc.fcf)}</td><td class="tp-num">${cell(sc.eps)}</td><td class="tp-num">${mos(sc.eps)}</td></tr>`;
  }).join('');
  // the reverse DCF: what growth the market cap asks for, FCF after SBC, with the WACC and terminal growth of this tab (read only)
  const implied = impliedGrowthOfFeed(feed, numberOrNull(app.store ? app.store.raw[id].metrics.marketCap : null), fields.wacc, fields.terminalGrowth);
  const impliedParams = { wacc: String(fields.wacc), tg: String(fields.terminalGrowth), min: String(REVERSE_DCF_MIN), max: String(REVERSE_DCF_MAX) };
  const impliedLine = implied.g1 !== null ? t('dcf.implied', { ...impliedParams, g1: String(implied.g1) }) : implied.bound === 'above' ? t('dcf.implied.above', impliedParams) : implied.bound === 'below' ? t('dcf.implied.below', impliedParams) : t('dcf.implied.none');
  const sbcShare = feed.sbc !== null && feed.fcf !== null && feed.fcf > 0 ? (feed.sbc / feed.fcf) * 100 : null;
  const sbcChip = sbcShare !== null && sbcShare > DCF_SBC_WARN_PCT ? `<p class="scr-flag" id="tp-dcf-sbc">${escapeHtml(t('dcf.sbcChip', { share: sbcShare.toFixed(1), threshold: DCF_SBC_WARN_PCT }))}</p>` : '';
  const epsFlowTitle = fields.epsSource === 'operating' ? t('dcf.flow.epsOperating') : t('dcf.flow.eps');
  const gap = view.gap.gap === null ? '' : view.gap.flagged
    ? `<p class="scr-flag tp-gap" id="tp-dcf-gap">${escapeHtml(t('dcf.gap', { gap: view.gap.gap.toFixed(1) }))}</p>`
    : `<p class="scr-muted" id="tp-dcf-gap">${escapeHtml(t('dcf.noGap', { threshold: DCF_GAP_PCT }))}</p>`;
  return `<section class="tp-section" data-tp-section="dcf">
    <div class="tp-row"><button type="button" class="dd-act" data-tp-act="dcf-reset">${escapeHtml(t('dcf.reset'))}</button>${researchToolsHtml('dcf', ticker)}</div>
    <p class="scr-muted">${escapeHtml(t('dcf.basis', { basis: feed.basis }))}${feed.foreign ? ` · ${escapeHtml(t('dcf.foreign'))}` : ''}</p>
    ${own.length ? `<p class="scr-muted" id="tp-dcf-own">${escapeHtml(t('dcf.own', { fields: own.map(field => splitUnit(t(DCF_LABELS[field])).name).join('; ') }))}</p>` : ''}
    <p class="scr-muted" id="tp-eps-operating">${escapeHtml(feed.epsOperating === null ? t('dcf.epsOperating.none') : t('dcf.epsOperating.info', { value: `$${cents(feed.epsOperating).toFixed(2)}`, tax: pct(feed.taxRate), reported: feed.eps === null ? DASH : `$${cents(feed.eps).toFixed(2)}` }))}</p>
    <div class="tp-form" data-tp-form="dcf">
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-growth" data-tp-group="growth"><div class="tp-group-title" id="tp-g-dcf-growth">${escapeHtml(t('dcf.group.growth'))}</div><div class="tp-fields">
        ${dcfNumberInput('g1', fields.g1, t('dcf.g1'), 1, 'any')}${dcfNumberInput('g2', fields.g2, t('dcf.g2'), 1, 'any')}${dcfNumberInput('wacc', fields.wacc, t('dcf.wacc'), 1, 'any')}${dcfNumberInput('terminalGrowth', fields.terminalGrowth, t('dcf.tg'), 1, 'any')}
      </div></div>
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-fcf" data-tp-group="fcf"><div class="tp-group-title" id="tp-g-dcf-fcf">${escapeHtml(t('dcf.group.fcf'))}</div><div class="tp-fields">
        ${fieldHtml({ label: t('dcf.fcfSource'), control: `<select class="ui-input" data-dcf="fcfSource" title="${escapeHtml(t('dcf.fcfSource.tip'))}">${FCF_SOURCES.map(src => optionHtml(src, t(`dcf.fcfSource.${src}`), fields.fcfSource === src)).join('')}</select>` })}
        ${dcfNumberInput('fcf', fields.fcf, t('dcf.fcfBase'), 1e9, 'any')}${dcfNumberInput('netDebt', fields.netDebt, t('dcf.netDebt'), 1e9, 'any')}${dcfNumberInput('claims', fields.claims, t('dcf.claims'), 1e9, 'any')}${dcfNumberInput('shares', fields.shares, t('dcf.shares'), 1e6, 'any')}
      </div></div>
      <div class="tp-group" role="group" aria-labelledby="tp-g-dcf-eps" data-tp-group="eps"><div class="tp-group-title" id="tp-g-dcf-eps">${escapeHtml(t('dcf.group.eps'))}</div><div class="tp-fields">
        ${fieldHtml({ label: t('dcf.epsSource'), control: `<select class="ui-input" data-dcf="epsSource" title="${escapeHtml(t('dcf.epsSource.tip'))}">${EPS_SOURCES.map(src => optionHtml(src, t(`dcf.epsSource.${src}`), fields.epsSource === src)).join('')}</select>` })}
        ${fields.epsSource === 'operating' ? dcfNumberInput('epsOperating', fields.epsOperating, t('dcf.epsOperatingBase'), 1, 'any') : dcfNumberInput('eps', fields.eps, t('dcf.epsBase'), 1, 'any')}
      </div></div>
    </div>
    ${sbcChip}
    <p class="scr-muted" id="tp-capex">${escapeHtml(t('dcf.capex', { revenue: pct(feed.capexToRevenue), cfo: pct(feed.capexToCfo) }))}</p>
    <div class="tp-group-title">${escapeHtml(t('dcf.group.results'))}</div>
    <div class="tp-dcf">${dcfResultHtml(view.fcf, price, 'fcf', t('dcf.flow.fcf'))}${dcfResultHtml(view.eps, price, 'eps', epsFlowTitle)}</div>
    ${gap}
    <h4 title="${escapeHtml(t('dcf.scenario.tip'))}">${escapeHtml(t('dcf.scenarios'))}</h4>
    <table class="scr-conds tp-table" id="tp-scenarios"><thead><tr><th></th><th class="tp-num">${escapeHtml(t('dcf.flow.fcf'))}</th><th class="tp-num">MoS</th><th class="tp-num">${escapeHtml(epsFlowTitle)}</th><th class="tp-num">MoS</th></tr></thead><tbody>${scenarioRows}</tbody></table>
    <p class="scr-muted" id="tp-dcf-implied" data-implied="${implied.g1 === null ? '' : implied.g1}">${escapeHtml(impliedLine)}</p>
  </section>`;
}

export function onDcfInput(target: any): void {
  const ticker = tickerPage.ticker;
  const s = app.store;
  const id = ticker && s ? s.keyIndex.get(ticker) : undefined;
  if (!ticker || id === undefined) return;
  const meta = metaCache.get(ticker);
  const field = String(target.dataset.dcf);
  const n = numberInput(String(target.value || ''));
  const scaled = n === null ? null : n * Number(target.dataset.scale || 1);
  let edit: DcfEdit | null = null;
  if (field === 'epsSource') { const src = EPS_SOURCES.filter(x => x === target.value)[0]; if (src) edit = { field, value: src }; }
  else if (field === 'fcfSource') { const src = FCF_SOURCES.filter(x => x === target.value)[0]; if (src) edit = { field, value: src }; }
  else if (field === 'g1' || field === 'g2' || field === 'wacc' || field === 'terminalGrowth') { if (scaled !== null) edit = { field, value: scaled }; }
  else if (field === 'fcf' || field === 'eps' || field === 'epsOperating' || field === 'netDebt' || field === 'claims' || field === 'shares') edit = { field, value: scaled };
  if (edit) {
    const { feed, metrics } = dcfFeedOf(id, meta === undefined ? null : meta);
    saveResearch('dcf', ticker, dcfDocText(editDcfDoc(savedDcfDoc(ticker), ticker, edit, feed, metrics)));
  }
  late.renderTickerPage();
}
