/// <reference lib="esnext" />
/**
 * When Yahoo gives no market cap of a company, the feed keeps the last one with the day it is from (`valuationAsOf`), while the
 * price goes on (owner 2026-12-26). The app shows that day beside every number that rests on it. Pure, no DOM.
 */
const CAP_METRICS = new Set(['marketCap', 'enterpriseValue', 'pe', 'forwardPe', 'ps', 'forwardPs', 'pFcf', 'pFcfOwn', 'evEbitda', 'evEbit', 'evSales', 'pb', 'pbExAoci', 'pTbv', 'pNav', 'pFfo', 'peg', 'pegHist', 'forwardToTtmPe']);

/** The day the metric of a feed row is from when that is before the day of its price, else null (also for a feed without the field) */
export function oldValuationDate(row: { valuationAsOf?: unknown; asOfDate?: unknown } | null | undefined, key: string): string | null {
  const { valuationAsOf: from, asOfDate: price } = row ?? {};
  return CAP_METRICS.has(key) && typeof from === 'string' && typeof price === 'string' && from !== '' && from < price ? from : null;
}
