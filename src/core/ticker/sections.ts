/// <reference lib="esnext" />
/**
 * The sections of the ticker page in their one order (owner 2026-12-26): the TradingView chart, the overview with the scores, the
 * financial statements, dividends and price history, similar companies, DCF. The page is one scroll, a jump link per section. The
 * tabs the page had before (and the ids links and accounts may still send) lead to the section that took their block. Pure: no DOM
 */
export const SECTIONS = ['chart', 'overview', 'statements', 'dividends', 'similar', 'dcf'] as const;
export type SectionId = (typeof SECTIONS)[number];

/** Tab ids of the page before 2026-12-27 and the section that holds their block now */
const MOVED: Record<string, SectionId> = { income: 'statements', cash: 'statements', balance: 'statements', pershare: 'statements', charts: 'statements', peers: 'similar', history: 'dividends', fundamentals: 'statements' };

/** The section of a tab id, old or new; null for an unknown one */
export function sectionOf(id: string): SectionId | null {
  const own = SECTIONS.filter(s => s === id)[0];
  return own ?? (Object.prototype.hasOwnProperty.call(MOVED, id) ? MOVED[id] : null);
}

/** The sections a company shows: no chart inside another app (accounts draws its own) or without a symbol, no empty dividends and history */
export function shownSections(has: { chart: boolean; payouts: boolean }): SectionId[] {
  return SECTIONS.filter(s => (s === 'chart' ? has.chart : s === 'dividends' ? has.payouts : true));
}

/** The ticker and the section of an address hash: `ticker=AAPL`, `ticker=AAPL&tab=dividends`; null for another hash and for a broken percent sign */
export function tickerLink(hash: string): { ticker: string; tab: string } | null {
  const m = /^ticker=([^&]+)(?:&tab=([a-z]{1,20}))?$/.exec(hash);
  if (!m) return null;
  try { return { ticker: decodeURIComponent(m[1]), tab: m[2] && sectionOf(m[2]) ? m[2] : '' }; } catch { return null; }
}
