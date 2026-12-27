/// <reference lib="esnext" />
/** Small pieces every section of the ticker page is built from: strings only */
import { tipText } from '../metrics/tips';
import { pick, t } from '../i18n';
import { PAGE_TIPS } from './tips';

export const DASH = '\u2013';
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, c => ESCAPES[c]);

/** The tooltip of a control or a chart of the page (tips.ts) in the shared shape: name, what it is, an example, how to use it */
export function pageTip(id: string): string {
  const tip = PAGE_TIPS[id];
  return tip ? tipText(pick(tip.name), [pick(tip.does), `${t('ui.Example')}: ${pick(tip.example)}`, `${t('ui.How to use')}: ${pick(tip.use)}`]) : '';
}

/** A row of pills: `on` says which are pressed, `attr` is the data attribute a click is read from */
export function segHtml(o: { label: string; attr: string; items: Array<{ id: string; label: string; tip?: string }>; on: (id: string) => boolean }): string {
  return `<span class="ui-seg sec-seg" role="group" aria-label="${esc(o.label)}">${o.items.map(i => `<button type="button" ${o.attr}="${esc(i.id)}" aria-pressed="${o.on(i.id)}"${i.tip ? ` title="${esc(i.tip)}"` : ''}>${esc(i.label)}</button>`).join('')}</span>`;
}

/** ⤢ in the corner of ONE chart, never on a card that holds several (zoom.ts) */
export function zoomButtonHtml(): string {
  return `<button type="button" class="ui-btn ui-sm ui-icon is-ghost tp-zoom" data-tp-zoom aria-pressed="false" aria-label="${esc(t('tp.zoom'))}" title="${esc(pageTip('zoom'))}">\u2922</button>`;
}
