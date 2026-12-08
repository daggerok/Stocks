/// <reference lib="esnext" />
/**
 * The sectors.json document. Every run rebuilds `now` and the views; the stored points are frozen: a run copies the points of the
 * previous document as they are and only appends
 * - a weekly point for the week whose Friday close has passed (the first round after it), the last weeklyKeep are kept
 * - a month-end point for every finished month after the last stored one (the first round of the new month)
 * - with `backfill`: every missing month-end since backfillAnnualFrom (annual basis) and backfillQuarterFrom (quarter basis) that
 *   reaches minCoverage, computed with today's members and marked so
 * The indexes are groups like the sectors (the reference lines of the page), and `now.relative` holds every group's P/E against each
 * index; for a past anchor `groupViewAt` gives the same from the stored rows
 * The forward P/E of a frozen point is the one recorded on that day (this run's when its data is not newer, else the previous
 * document's `now`); it cannot be rebuilt later. No clock value is stored: the same inputs give the same document
 * A change of the calculation bumps config `method`, and percentiles compare points of one method only. So a stored point of
 * another method is not frozen: the next run computes it again under the current method on its own date (basis kept, today's
 * members as in the backfill) and keeps its recorded forward P/E, which no method change touches. The whole history, weekly
 * points included, is then of the new method by itself, with no backfill and no second run
 */
import { aggregateAt, yahooDisagreements } from './aggregate';
import { addDays, daysBetween, lastFridayClose, monthEnd, monthEndsBetween } from './dates';
import { resolveMembers, unclassified } from './membership';
import { drawdownOf, drawdownsByMonth, isCovered, viewAt, type Benchmark } from './signal';
import type { Basis, Close, GroupDef, GroupDoc, Membership, SectorCompany, SectorPoint, SectorsConfig, SectorsDoc, View } from './types';

export type BuildInput = {
  previous: SectorsDoc | null;
  companies: Record<string, SectorCompany | undefined>;
  membership: Membership;
  config: SectorsConfig;
  /** New York wall clock of the run, `YYYY-MM-DDTHH:mm` (`nyDateTime(new Date())`) */
  nowNy: string;
  backfill?: boolean;
  /** closes of an index or its fund by group id, for the drawdown of the index strip */
  indexCloses?: Record<string, Close[] | undefined>;
};

/** Days a forward P/E recorded before a freeze date may be old (a weekend and a holiday) */
const FORWARD_MAX_AGE_DAYS = 4;

const publicConfig = (config: SectorsConfig): SectorsDoc['config'] => {
  const copy: Record<string, unknown> = { ...config };
  delete copy.reasons;
  return copy as SectorsDoc['config'];
};

const sortedInsert = (points: SectorPoint[], added: SectorPoint[]): SectorPoint[] => points.concat(added).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

export function buildSectorsDoc(input: BuildInput): SectorsDoc {
  const { previous, companies, membership, config, nowNy } = input;
  const today = nowNy.slice(0, 10);
  const missing: Record<string, true> = {};
  const disagree: Record<string, true> = {};
  let asOf = '';
  const resolved: Record<string, SectorCompany[]> = {};
  const defs = config.indexes.concat(config.sectors);
  for (const def of defs) {
    const r = resolveMembers(membership.groups[def.id] ?? [], companies);
    resolved[def.id] = r.members;
    r.missing.forEach((t) => { missing[t] = true; });
    r.members.forEach((c) => { if (c.asOf > asOf) asOf = c.asOf; });
  }
  if (!asOf) asOf = today;
  const lastMonthEnd = monthEnd(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1);
  const friday = lastFridayClose(nowNy, config.weeklyFreezeTimeNy);

  const group = (def: GroupDef, kind: 'indexes' | 'sectors'): GroupDoc => {
    const members = resolved[def.id];
    const before: GroupDoc | undefined = previous ? previous[kind][def.id] : undefined;
    const forwardOn = (date: string, nowForward: number | null): number | null => {
      if (asOf <= date) return nowForward;
      if (previous && before && previous.asOf <= date && daysBetween(previous.asOf, date) <= FORWARD_MAX_AGE_DAYS) return before.now.forwardPe;
      return null;
    };
    const current = aggregateAt(members, asOf, config, { basis: 'quarter', membership: 'then', yahooNow: true, forward: true });
    const frozen = (date: string, basis: Basis, kept: SectorPoint['membership']): SectorPoint => {
      if (date >= asOf) return { ...current.point, date, membership: kept };
      const point = aggregateAt(members, date, config, { basis, membership: kept }).point;
      return { ...point, forwardPe: forwardOn(date, current.point.forwardPe) };
    };

    const ofThisMethod = (p: SectorPoint): SectorPoint => (p.method === config.method ? p : { ...frozen(p.date, p.basis, 'today'), forwardPe: p.forwardPe });
    let monthly: SectorPoint[] = before ? before.monthly.map(ofThisMethod) : [];
    const has: Record<string, true> = {};
    monthly.forEach((p) => { has[p.date] = true; });
    const added: SectorPoint[] = [];
    if (input.backfill) {
      const quarterFrom = monthEnd(Number(config.backfillQuarterFrom.slice(0, 4)), Number(config.backfillQuarterFrom.slice(5, 7)));
      for (const date of monthEndsBetween(config.backfillAnnualFrom, lastMonthEnd)) {
        if (has[date]) continue;
        const point = frozen(date, date >= quarterFrom ? 'quarter' : 'annual', 'today');
        if (isCovered(point, config)) { added.push(point); has[date] = true; }
      }
    }
    // the finished months after the last stored one; the month that has just ended still has the members of its last day
    const lastStored = monthly.concat(added).reduce((max, p) => (p.date > max ? p.date : max), '');
    const fromMonth = lastStored ? addDays(lastStored, 1).slice(0, 7) : lastMonthEnd.slice(0, 7);
    for (const date of monthEndsBetween(fromMonth, addDays(lastMonthEnd, 1))) {
      if (!has[date]) { added.push(frozen(date, 'quarter', date === lastMonthEnd ? 'then' : 'today')); has[date] = true; }
    }
    monthly = sortedInsert(monthly, added);

    let weekly: SectorPoint[] = before ? before.weekly.map(ofThisMethod) : [];
    const weekStart = addDays(friday, -6);
    if (asOf >= weekStart && !weekly.some((p) => p.date >= weekStart && p.date <= friday)) weekly = sortedInsert(weekly, [frozen(friday, 'quarter', 'then')]);
    weekly = weekly.slice(Math.max(0, weekly.length - config.weeklyKeep));

    const view = viewAt({ monthly, weekly }, current.point, config);
    const now: GroupDoc['now'] = {
      ...current.point,
      forwardCoverage: current.forwardCoverage,
      sources: current.sources,
      sharesUnadjusted: current.sharesUnadjusted,
      top: current.top,
      percentile: view.percentile,
      earnings: view.earnings,
      changes: view.changes,
      forward: view.forward,
      relative: {},
    };
    const closes = input.indexCloses ? input.indexCloses[def.id] : undefined;
    const drawdown = closes ? drawdownOf(closes, config) : null;
    if (drawdown) now.drawdown = drawdown;
    if (kind === 'indexes') yahooDisagreements(members, asOf, config).forEach((t) => { disagree[t] = true; });
    const out: GroupDoc = { id: def.id, name: def.name, now, points: view.points, range: view.range, monthly, weekly };
    // a failed price feed keeps the published month-end drawdowns
    const byMonth = closes && closes.length ? drawdownsByMonth(closes, monthly.map((p) => p.date.slice(0, 7)), config) : before?.drawdownByMonth;
    if (byMonth && Object.keys(byMonth).length) out.drawdownByMonth = byMonth;
    return out;
  };

  const indexes: Record<string, GroupDoc> = {};
  const sectors: Record<string, GroupDoc> = {};
  config.indexes.forEach((def) => { indexes[def.id] = group(def, 'indexes'); });
  config.sectors.forEach((def) => { sectors[def.id] = group(def, 'sectors'); });
  // every group against every index but itself, once all points of this run are in place
  for (const g of Object.keys(indexes).map((id) => indexes[id]).concat(Object.keys(sectors).map((id) => sectors[id]))) {
    g.now.relative = viewAt(g, g.now, config, benchmarksOf(indexes, g.id)).relative;
  }
  return {
    schemaVersion: config.schemaVersion,
    method: config.method,
    asOf,
    config: publicConfig(config),
    membership: { asOf: membership.asOf ?? asOf, groups: membership.groups },
    indexes,
    sectors,
    diagnostics: { missing: Object.keys(missing).sort(), unclassified: unclassified(config, membership), yahooDisagree: Object.keys(disagree).sort() },
  };
}

/** The indexes as benchmarks on a date: today's points, or their month-end rows of an anchor month; an index without a point that day is left out */
function benchmarksOf(indexes: Record<string, GroupDoc>, except: string, date?: string): Record<string, Benchmark> {
  const out: Record<string, Benchmark> = {};
  for (const id of Object.keys(indexes)) {
    if (id === except) continue;
    const anchor = anchorOf(indexes[id], date);
    if (!date || anchor !== indexes[id].now) out[id] = { series: indexes[id], anchor };
  }
  return out;
}

/**
 * What the page shows for a sector or an index of the document on an anchor: today (no `date`) or a stored month-end (`YYYY-MM-DD` or
 * `YYYY-MM`), with the relative P/E against the indexes on the same date. Null when the group or the month is not stored
 */
export function groupViewAt(doc: SectorsDoc, groupId: string, date?: string): View | null {
  const g = doc.sectors[groupId] ?? doc.indexes[groupId];
  if (!g) return null;
  const anchor = anchorOf(g, date);
  if (date && anchor === g.now) return null;
  return viewAt(g, anchor, doc.config as SectorsConfig, benchmarksOf(doc.indexes, groupId, date ? anchor.date : undefined));
}

/** The point of a group to anchor a view on: today's (`date` omitted or not stored) or a stored month-end by date or `YYYY-MM` */
export function anchorOf(group: GroupDoc, date?: string): SectorPoint {
  const found = date ? group.monthly.filter((p) => p.date === date || p.date.slice(0, 7) === date)[0] : undefined;
  return found ?? group.now;
}
