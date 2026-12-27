/// <reference lib="esnext" />
/** The HTML of the Settings window and of its texts in the Guide, both from the one list of buy-settings.ts, and the in-place update of an open window: nothing is drawn again after a change, so the page does not jump. The host brings the language and the escaping */
import type { Text2 } from './buy-criteria';
import { blockFields, RULE_PARTS, ruleValue, type RuleBlock, type RuleField, type RuleRow, type RuleValue, type RuleValues } from './buy-settings';

export type RuleViewTools = {
  pick: (text: Text2) => string;
  /** a UI text by its English words */
  L: (text: string, params?: Record<string, string | number>) => string;
  escapeHtml: (value: unknown) => string;
};

/** A value in words: an option by its label, a switch as on or off, a number as it is */
export function ruleValueText(field: RuleField, value: RuleValue, tools: RuleViewTools): string {
  const option = (field.options ?? []).filter((o) => o.value === value)[0];
  if (option) return tools.pick(option.label);
  return typeof value === 'boolean' ? tools.L(value ? 'on' : 'off') : String(value);
}

/** "Valuation 1, Entry point 1": the defaults of a row */
export const defaultsText = (row: RuleRow, tools: RuleViewTools): string =>
  row.fields.map((f) => [f.cap ? `${tools.pick(f.cap)}:` : '', ruleValueText(f, f.def, tools)].filter(Boolean).join(' ')).join(', ');

const rowChanged = (row: RuleRow, values: RuleValues): boolean => row.fields.some((f) => f.id in values);
const blockChanged = (block: RuleBlock, values: RuleValues): boolean => blockFields(block).some((f) => f.id in values);

function fieldHtml(row: RuleRow, f: RuleField, values: RuleValues, tools: RuleViewTools): string {
  const { escapeHtml, pick, L } = tools;
  const value = ruleValue(values, f);
  const cap = f.cap ? pick(f.cap) : '';
  const common = `data-rule="${escapeHtml(f.id)}" aria-label="${escapeHtml([pick(row.name), cap].filter(Boolean).join(': '))}" title="${escapeHtml(L('Default: {value}', { value: ruleValueText(f, f.def, tools) }))}"`;
  const control = f.options
    ? `<select class="ui-input ui-sm" ${common}>${f.options.map((o) => `<option value="${escapeHtml(o.value)}"${o.value === value ? ' selected' : ''}>${escapeHtml(pick(o.label))}</option>`).join('')}</select>`
    : typeof f.def === 'boolean'
      ? `<input type="checkbox" role="switch" class="ui-switch" ${common}${value ? ' checked' : ''} />`
      : `<input type="number" class="ui-input ui-sm" ${common} value="${escapeHtml(value)}" min="${f.min}" max="${f.max}" step="${f.step}" inputmode="decimal" />`;
  return `<label class="rule-field"><span class="rule-cap">${escapeHtml(cap)}</span>${control}</label>`;
}

function rowHtml(row: RuleRow, values: RuleValues, tools: RuleViewTools): string {
  const { escapeHtml, pick, L } = tools;
  return `<div class="rule-row" data-rule-row="${escapeHtml(row.id)}"><h4><span title="${escapeHtml(pick(row.hint))}">${escapeHtml(pick(row.name))}</span> <span class="ui-badge is-accent rule-mark" title="${escapeHtml(L('Default: {value}', { value: defaultsText(row, tools) }))}"${rowChanged(row, values) ? '' : ' hidden'}>${escapeHtml(L('Changed'))}</span></h4>
    <p class="ui-hint">${escapeHtml(pick(row.hint))}</p><div class="rule-fields">${row.fields.map((f) => fieldHtml(row, f, values, tools)).join('')}</div></div>`;
}

/** The body of the window: both score blocks, each with what it is, its groups of settings and a reset per group */
export function settingsHtml(blocks: RuleBlock[], values: RuleValues, tools: RuleViewTools): string {
  const { escapeHtml, pick, L } = tools;
  return `<p class="ui-hint">${escapeHtml(L('Your rules act in this browser only and are applied at once. Published files and signals keep the defaults'))}</p>`
    + RULE_PARTS.map((part) => {
      const own = blocks.filter((b) => b.part === part.id);
      const body = own.length ? own.map((b) => `<section class="rule-block" data-rule-block="${b.id}"><div class="rule-head"><h3>${escapeHtml(pick(b.title))}</h3><button type="button" class="ui-btn ui-sm" data-rule-reset="${b.id}" title="${escapeHtml(L('Puts every setting of this group back to its default'))}"${blockChanged(b, values) ? '' : ' disabled'}>${escapeHtml(L('Reset to defaults'))}</button></div>
        <p class="ui-hint">${escapeHtml(pick(b.intro))}</p>${b.rows.map((r) => rowHtml(r, values, tools)).join('')}</section>`).join('') : `<p class="ui-hint">${escapeHtml(L('Loading…'))}</p>`;
      return `<h2 class="guide-h2">${escapeHtml(pick(part.title))}</h2><p>${escapeHtml(pick(part.intro))}</p>${body}`;
    }).join('');
}

/** Puts the values into the open window without drawing it again: inputs, the Changed marks and the reset buttons */
export function syncSettings(root: HTMLElement, blocks: RuleBlock[], values: RuleValues): void {
  blocks.forEach((b) => {
    const reset = root.querySelector<HTMLButtonElement>(`[data-rule-reset="${b.id}"]`);
    if (reset) reset.disabled = !blockChanged(b, values);
    b.rows.forEach((r) => {
      const mark = root.querySelector<HTMLElement>(`[data-rule-row="${r.id}"] .rule-mark`);
      if (mark) mark.hidden = !rowChanged(r, values);
      r.fields.forEach((f) => {
        const input = root.querySelector<HTMLInputElement>(`[data-rule="${f.id}"]`);
        if (!input) return;
        const value = ruleValue(values, f);
        if (typeof value === 'boolean') input.checked = value;
        else input.value = String(value);
      });
    });
  });
}

/** What an input of the window says, in the type of its field; a number that is not one gives undefined */
export function readRule(field: RuleField, input: { value: string; checked?: boolean }): RuleValue | undefined {
  if (typeof field.def === 'boolean') return input.checked === true;
  if (field.options) return field.options.map((o) => o.value).filter((v) => String(v) === input.value)[0];
  const n = input.value.trim() === '' ? NaN : Number(input.value);
  if (!isFinite(n)) return undefined;
  return Math.min(field.max as number, Math.max(field.min as number, n));
}

/** The settings as sections of the Guide: every rule with its hint and default. `hit` is the Guide's search */
export function settingsGuideHtml(blocks: RuleBlock[], tools: RuleViewTools, hit: (text: string) => boolean): string {
  const { escapeHtml, pick, L } = tools;
  return blocks.map((b) => {
    const rows = b.rows.filter((r) => hit([pick(b.title), pick(r.name), pick(r.hint)].join(' ')));
    return rows.length ? `<section class="guide-section" data-section="rules-${b.id}"><h3>${escapeHtml(`${L('Settings')}: ${pick(b.title)}`)}</h3><p>${escapeHtml(pick(b.intro))}</p>${rows.map((r) =>
      `<article class="guide-rule"><h4>${escapeHtml(pick(r.name))}</h4><p>${escapeHtml(pick(r.hint))}</p><p class="guide-formula"><span class="guide-label">${escapeHtml(L('Default: {value}', { value: defaultsText(r, tools) }))}</span></p></article>`).join('')}</section>` : '';
  }).join('');
}
