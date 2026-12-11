/// <reference lib="esnext" />
/**
 * Buy criteria, the filters and the order of the rows (plan buy-scorecards-f7ee2b56, sections 2.6 and 7.3): `passes` applies the
 * conditions of a preset to the values of one row, `rankOf` sums the chosen terms, `orderRows` and `sectorCheaper` are used by
 * reports and the snapshot. Kept apart from buy-criteria.ts because it imports the engine, which imports the metric registry,
 * which imports the criteria definitions
 */
import { compare } from '../screener/engine';
import type { Condition } from '../screener/types';

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
const isMissing = (v: unknown): boolean => v === null || v === undefined || v === '' || (typeof v === 'number' && !isFinite(v));
export function passes(values: Record<string, unknown>, conditions: Condition[]): boolean {
  for (const c of conditions) {
    if (c.enabled === false) continue;
    const v = values[c.metric];
    if (isMissing(v)) { if (c.missing === 'skip') continue; return false; }
    if (!compare(v, c.op, c.value)) return false;
  }
  return true;
}
export function rankOf(values: Record<string, unknown>, terms: Array<{ metric: string; weight: number }>): number {
  return terms.reduce((a, t) => a + t.weight * (num(values[t.metric]) ?? 0), 0);
}
const nullLast = (a: number | null, b: number | null): number => (a === null && b === null ? 0 : a === null ? 1 : b === null ? -1 : a - b);
export function orderRows<T extends { ticker: string; rank: number; stopped: boolean; range52w: number | null; pFcfPct5y: number | null }>(rows: T[]): T[] {
  return rows.slice().sort((a, b) => (a.stopped === b.stopped ? 0 : a.stopped ? 1 : -1) || b.rank - a.rank || nullLast(a.range52w, b.range52w) || nullLast(a.pFcfPct5y, b.pFcfPct5y) || a.ticker.localeCompare(b.ticker));
}
/** Share (0-100, rounded) of the stocks of the same sector with a value (at least 5) whose value is strictly higher: "cheaper than 71% of its sector" */
export function sectorCheaper(rows: Array<{ sector: string | null; value: number | null }>): Array<number | null> {
  const by: Record<string, number[]> = {};
  rows.forEach((r) => { if (r.sector && r.value !== null) (by[r.sector] ||= []).push(r.value); });
  return rows.map((r) => {
    if (!r.sector || r.value === null) return null;
    const g = by[r.sector];
    if (!g || g.length < 5) return null;
    return Math.round((g.filter((x) => x > (r.value as number)).length / g.length) * 100);
  });
}
