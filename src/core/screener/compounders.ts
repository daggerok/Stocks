/// <reference lib="esnext" />
/**
 * The compounder measures of every stock (plan compounder-tools S-C3) come from the data repo compounders-scores (pattern
 * data-repo), not from the feed: its part `values` (26 measures of the own 10 years and of the business) and its part `levels`
 * (the integers of the nine compounder criteria, judged there with this repo's scoring/buy-criteria.ts). The page loads them
 * with the loader of the pinned core scores-core and merges them into the screener rows here. Pure, no DOM, no fetch
 */
import type { Preset } from './types';

/** The data repo and its item: one name */
export const COMPOUNDERS_ITEM = 'compounders-scores';
/** The parts the screener merges into its rows */
export const COMPOUNDERS_PARTS = ['values', 'levels'];
/** The 26 fields of the part `values`, the keys of scripts/metrics/own-history.ts and compounder.ts (a test holds them equal); the registry marks their texts */
export const COMPOUNDER_VALUE_FIELDS = [
  'peOwn', 'pFcfOwn', 'evEbit', 'evSales', 'pePct10y', 'peVsMedian10y', 'peExpensiveShare10y', 'peTrend10y', 'pFcfPct10y', 'pFcfVsMedian10y', 'pFcfExpensiveShare10y', 'pFcfTrend10y',
  'capexToCfo5y', 'capexToRevenue5y', 'revenueWorstYear10y', 'revenueDownYears10y', 'ebitWorstYear10y', 'opMarginDelta5y', 'opMarginDelta10y', 'incrementalEbitMargin5y', 'grossMarginStdev10y', 'opMarginStdev10y', 'roce', 'roicMin10y', 'revenueGrowth10y', 'franchiseChecks10y',
];

/** A table of the joined parts: the key field first, then the fields of the parts */
export type CompoundersTable = { fields: string[]; rows: unknown[][] };
/** What the rows get: the merged fields (in the order of the table) and the numbers of each ticker; `asOf` is the price day the values are computed at */
export type CompoundersRows = { fields: string[]; byTicker: Map<string, Array<number | null>>; asOf: string };

const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * The rows to merge out of the joined table: only the fields `known` accepts (the metric registry), each cell a finite number
 * or null. Null when the table has no such field or no row
 */
export function compoundersRowsOf(table: CompoundersTable, known: (field: string) => boolean, asOf = ''): CompoundersRows | null {
  const cols: number[] = [];
  table.fields.forEach((f, k) => { if (k > 0 && known(f)) cols.push(k); });
  if (!cols.length || !table.rows.length) return null;
  const byTicker = new Map<string, Array<number | null>>();
  table.rows.forEach((r) => { if (typeof r[0] === 'string' && r[0]) byTicker.set(r[0], cols.map((k) => numOrNull(r[k]))); });
  return { fields: cols.map((k) => table.fields[k]), byTicker, asOf };
}

/**
 * Puts the measures of `ticker` on a row's metrics: every merged field, null for a ticker the data repo has no row for, so a
 * preset finds the field available and its `missing` rule decides. Returns the numbers put (null when there are no rows)
 */
export function mergeCompounders(metrics: Record<string, unknown>, ticker: string, rows: CompoundersRows | null): Array<number | null> | null {
  if (!rows) return null;
  const values = rows.byTicker.get(ticker) ?? rows.fields.map(() => null);
  rows.fields.forEach((f, k) => { metrics[f] = values[k]; });
  return values;
}

/** Whether a preset reads a merged field: then its pass bits in scores.json, computed without the data repo, are not used */
export function presetReadsAny(preset: Preset, fields: readonly string[]): boolean {
  return preset.conditions.some((c) => fields.indexOf(c.metric) >= 0);
}
