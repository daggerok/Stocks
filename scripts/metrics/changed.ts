/** `changed=price,history(3)` of an updated progress line: the field groups of one stock that differ from its published files,
 *  the same text as the ETF brands print (etf-std output-block.ts). Pure: it compares parsed files and writes nothing */

export type PublishedStock = { meta: Record<string, unknown> | null; history: unknown[] };

const GROUPS = ['price', 'dividends', 'history', 'returns', 'other'];
const PRICE = ['price', 'asOfDate'];
const CLOCK = ['generatedAt', 'catalogReadAt', 'savedAt'];
const MARKET_GROUPS: Record<string, string> = {
  price: 'price', asOfDate: 'price', valuation: 'price', week52High: 'price', week52Low: 'price', swing: 'price',
  dividends: 'dividends', annualDps: 'dividends', recentDividends: 'dividends', returns: 'returns',
};
const DIVIDEND_METRIC = /^(dividend|paymentsPerYear|payFrequency)/;
const RETURN_METRIC = /^(perf|tr\d|cagr|ytd$|siAnn$|returnsBasis$)/;

/** Key order and clock stamps never count */
const text = (value: unknown): string =>
  JSON.stringify(value, (key, item) => {
    if (CLOCK.indexOf(key) >= 0) return undefined;
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const sorted: Record<string, unknown> = {};
    Object.keys(item).sort().forEach((name) => { sorted[name] = (item as Record<string, unknown>)[name]; });
    return sorted;
  }) ?? 'null';

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? value as Record<string, unknown> : {});

/** The keys of two objects whose values differ */
const differing = (a: unknown, b: unknown): string[] => {
  const x = record(a), y = record(b);
  return Object.keys({ ...x, ...y }).filter((key) => text(x[key]) !== text(y[key]));
};

/** How many rows of `rows` are not among `others` */
const missing = (rows: string[], others: string[]): number => {
  const left: Record<string, number> = {};
  others.forEach((row) => { left[row] = (left[row] ?? 0) + 1; });
  return rows.filter((row) => (left[row] ? (left[row]--, false) : true)).length;
};

/** Empty for a stock that was not published before. The history number counts the rows that are new or changed (or gone,
 *  when more). Metrics that are neither returns nor dividends follow from the price or the fundamentals, which are named by
 *  their own keys, so they count only when nothing else differs (`other`) */
export function changedGroups(before: PublishedStock, after: PublishedStock): string {
  if (!before.meta || !after.meta) return '';
  const found: Record<string, boolean> = {};
  let derived = false;
  differing(before.meta, after.meta).forEach((key) => {
    if (CLOCK.indexOf(key) >= 0) return;
    if (PRICE.indexOf(key) >= 0) found.price = true;
    else if (key === 'history') found.history = true;
    else if (key === 'market') differing(before.meta?.market, after.meta?.market).forEach((name) => { found[MARKET_GROUPS[name] ?? 'other'] = true; });
    else if (key === 'metrics') differing(before.meta?.metrics, after.meta?.metrics).forEach((name) => {
      if (DIVIDEND_METRIC.test(name)) found.dividends = true;
      else if (RETURN_METRIC.test(name)) found.returns = true;
      else derived = true;
    });
    else found.other = true;
  });
  const old = before.history.map(text), fresh = after.history.map(text);
  const rows = Math.max(missing(fresh, old), missing(old, fresh));
  if (rows) found.history = true;
  if (derived && !Object.keys(found).length) found.other = true;
  return GROUPS.filter((group) => found[group]).map((group) => (group === 'history' && rows ? `history(${rows})` : group)).join(',');
}
