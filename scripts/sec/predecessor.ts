/// <reference lib="esnext" />
/**
 * A registrant that continues another one under a new CIK (sectors plan step 5). After a holding company reorganization the
 * ticker moves to a new registrant (Exxon Mobil, 2026: CIK 34088 -> 2115436) whose companyfacts start with its first report,
 * so every fiscal year and all but the latest quarters were gone. The rule: the candidates are the CIK the ticker had in the
 * published feed and, for a registrant without an annual report of its own, the CIKs that submitted its periodic reports
 * (the accession number of a report starts with the submitter's CIK, and the first reports of a successor are submitted under
 * the predecessor's). A candidate is the predecessor only when the periods both report agree (`continuesFrom`): a filing agent
 * has no companyfacts and a reused ticker or a parent company reports other numbers. The predecessor's facts are then merged
 * under the successor's (scripts/sec/filings.ts `mergeFacts`). Pure functions, no IO
 */
import { TAGS } from './tags';

type Json = Record<string, any>;
/** Stored in meta.json `fundamentals.lineage`: the CIKs whose facts continue into this registrant and the ones checked and refused */
export type Lineage = { predecessors: number[]; rejected: number[] };

/** Lines every registrant tags: the periods of these that both registrants report decide */
const IDENTITY_TAGS = [...TAGS.assets, 'Liabilities', 'LiabilitiesAndStockholdersEquity', ...TAGS.equity, ...TAGS.netIncome, ...TAGS.revenue, ...TAGS.ocf, ...TAGS.operatingIncome];
export const CONTINUITY = { minShared: 3, minAgreeShare: 0.9, tolerance: 0.005 };

const rowsOf = (facts: Json, tag: string): Array<{ unit: string; row: Json }> => {
  const out: Array<{ unit: string; row: Json }> = [];
  const units = facts?.facts?.['us-gaap']?.[tag]?.units ?? facts?.facts?.['ifrs-full']?.[tag]?.units ?? {};
  Object.keys(units).forEach((unit) => { if (Array.isArray(units[unit])) for (const row of units[unit]) out.push({ unit, row }); });
  return out;
};

/** true when no fact of the document comes from one of `annualForms`: a registrant before its first annual report */
export function hasNoAnnualReport(facts: Json, annualForms: string[]): boolean {
  return !IDENTITY_TAGS.some((tag) => rowsOf(facts, tag).some((x) => annualForms.indexOf(String(x.row?.form)) >= 0));
}

/** CIKs other than `cik` at the head of the accession numbers of the registrant's reports of `forms` */
export function submitterCiks(facts: Json, cik: number, forms: string[]): number[] {
  const out: number[] = [];
  IDENTITY_TAGS.forEach((tag) => rowsOf(facts, tag).forEach((x) => {
    const head = /^(\d{10})-/.exec(String(x.row?.accn ?? ''));
    if (!head || forms.indexOf(String(x.row?.form)) < 0) return;
    const other = Number(head[1]);
    if (other !== cik && out.indexOf(other) < 0) out.push(other);
  }));
  return out.sort((a, b) => a - b);
}

/**
 * true when `earlier` is the same business before `own`: of the periods of the identity lines both documents report (same tag,
 * unit, start and end) at least CONTINUITY.minShared exist and CONTINUITY.minAgreeShare of them carry the same amount
 */
export function continuesFrom(own: Json, earlier: Json): boolean {
  let shared = 0;
  let agree = 0;
  IDENTITY_TAGS.forEach((tag) => {
    const theirs: Record<string, number[]> = {};
    rowsOf(earlier, tag).forEach((x) => { if (typeof x.row?.val === 'number') (theirs[`${x.unit}|${x.row.start ?? ''}|${x.row.end}`] ?? (theirs[`${x.unit}|${x.row.start ?? ''}|${x.row.end}`] = [])).push(x.row.val); });
    const done: Record<string, boolean> = {};
    rowsOf(own, tag).forEach((x) => {
      const key = `${x.unit}|${x.row?.start ?? ''}|${x.row?.end}`;
      if (done[key] || !theirs[key] || typeof x.row?.val !== 'number') return;
      done[key] = true;
      shared += 1;
      const val: number = x.row.val;
      if (theirs[key].some((v) => Math.abs(v - val) <= CONTINUITY.tolerance * Math.max(Math.abs(v), Math.abs(val)))) agree += 1;
    });
  });
  return shared >= CONTINUITY.minShared && agree / shared >= CONTINUITY.minAgreeShare;
}

/** The lineage read from a published meta.json, empty when it has none */
export function lineageOf(stored: unknown): Lineage {
  const s = (stored ?? {}) as Partial<Lineage>;
  const list = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : []);
  return { predecessors: list(s.predecessors), rejected: list(s.rejected) };
}

/** CIKs to check now: the ticker's published CIK when it changed, the submitters of a registrant without an annual report; none twice */
export function predecessorCandidates(facts: Json, cik: number, publishedCik: unknown, lineage: Lineage, forms: string[], annualForms: string[]): number[] {
  const out: number[] = [];
  const add = (c: number) => { if (c > 0 && c !== cik && out.indexOf(c) < 0 && lineage.predecessors.indexOf(c) < 0 && lineage.rejected.indexOf(c) < 0) out.push(c); };
  if (typeof publishedCik === 'number' && Number.isFinite(publishedCik)) add(publishedCik);
  if (hasNoAnnualReport(facts, annualForms)) submitterCiks(facts, cik, forms).forEach(add);
  return out;
}
