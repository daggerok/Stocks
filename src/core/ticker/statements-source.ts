/// <reference lib="esnext" />
/**
 * Where the Financial statements section takes its numbers from, the ONE place to change when the statements of every company come
 * from the repo `fundamentals-data`: today the charts of the fundamentals app in a frame for the companies its cache holds, else the
 * statements of the company's own meta.json. The section shows one view at a time, so no number stands on the page twice:
 * `charts` (the frame, or the long-run charts of the feed) or `table` (five years and TTM with the change over a year). Pure: no DOM
 */
import { fundamentalsEmbedUrl } from './ticker';

export type StatementsView = 'charts' | 'table';
export const STATEMENTS_VIEWS: readonly StatementsView[] = ['charts', 'table'];
export type StatementsSource = { kind: 'wait' } | { kind: 'frame'; url: string } | { kind: 'feed' };

/** `cached`: the companies of the fundamentals cache, null while they are asked for; `failed`: its page has nothing for this one or never answered */
export function statementsSource(p: { ticker: string; cached: Set<string> | null; failed: boolean; dark: boolean; lang: string }): StatementsSource {
  if (p.failed) return { kind: 'feed' };
  if (!p.cached) return { kind: 'wait' };
  return p.cached.has(p.ticker) ? { kind: 'frame', url: fundamentalsEmbedUrl(p.ticker, p.dark, p.lang) } : { kind: 'feed' };
}

/** The view shown: the one chosen, else the fuller one of the source (the frame has every line as a chart, the feed has them in the table) */
export function statementsView(chosen: StatementsView | null, source: StatementsSource): StatementsView {
  return chosen ?? (source.kind === 'feed' ? 'table' : 'charts');
}
