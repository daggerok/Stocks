/// <reference lib="esnext" />
/**
 * Quarters tagged with the dates of a year (2026-12-24). A 10-Q may tag a column of one quarter with the dates of the whole
 * fiscal year: the 10-Q of Colony Bankcorp (CBAN) of 2026-05-08 tags the first quarter of 2025 as 2025-01-01 to 2025-12-31, a
 * net income of 6.6M where the 10-K has 28.3M. The latest filing of a period wins (latestFiled), so the quarter replaced the year.
 * Such a row is dropped before anything is read. It is proven by two facts, a restated year has neither:
 * - an annual report carries the same period of the same tag, and no filing but a 10-Q or 6-K has this amount for it (Stagwell,
 *   STGW: an 8-K of 2020-08-31 repeats the restated 2017 of the 10-Q, there the quarter of a later 10-Q is the wrong row)
 * - the amount is the one of a quarter of the same tag that starts in that year or later and ends before the filing
 * Share counts stay: the average of a quarter may be the one of the year, and after a split the later filing is the right one
 */
import { withoutOtherQuarters } from './misdated-quarter';

type Row = { start?: string; end?: string; val?: number; form?: string; filed?: string };
type Json = any;

const CURRENCY = /^[A-Z]{3}$/;
const INTERIM_FORM = /^(10-Q|6-K)/;
const ANNUAL_FORM = /^(10-K|20-F|40-F)/;
const daysOf = (r: Row): number => (r.start && r.end ? (Date.parse(r.end) - Date.parse(r.start)) / 86_400_000 : 0);
const isYear = (r: Row): boolean => { const d = daysOf(r); return d >= 340 && d <= 380; };
const isQuarter = (r: Row): boolean => { const d = daysOf(r); return d >= 70 && d <= 120; };

/** the rows of one tag in one unit without the misdated quarters; the same array when there are none */
function cleaned(rows: Row[]): Row[] {
  const years = rows.filter((r) => isYear(r) && typeof r.val === 'number' && r.val !== 0);
  const settled = years.filter((r) => !INTERIM_FORM.test(String(r.form)));
  const suspects = years.filter((r) => INTERIM_FORM.test(String(r.form)) && settled.length > 0).filter((r) => {
    const same = settled.filter((a) => a.start === r.start && a.end === r.end);
    return same.some((a) => ANNUAL_FORM.test(String(a.form))) && same.every((a) => a.val !== r.val);
  });
  if (!suspects.length) return rows;
  const quarters = rows.filter(isQuarter);
  const misdated = new Set(suspects.filter((r) => quarters.some((q) => q.val === r.val && String(q.start) >= String(r.start) && String(q.end) < String(r.filed))));
  return misdated.size ? rows.filter((r) => !misdated.has(r)) : rows;
}

/** the companyfacts document without the quarters that are tagged as a year or as another quarter (misdated-quarter.ts, currency amounts only: a split moves per-share values, tax rates repeat); the same object when there are none */
export function withoutMisdatedQuarters(facts: Json): Json {
  let out = facts;
  Object.keys(facts?.facts ?? {}).forEach((taxonomy) => {
    const tags = facts.facts[taxonomy] ?? {};
    Object.keys(tags).forEach((tag) => {
      const units = tags[tag]?.units ?? {};
      Object.keys(units).forEach((unit) => {
        if (unit === 'shares' || !Array.isArray(units[unit])) return;
        const years = cleaned(units[unit]);
        const rows = CURRENCY.test(unit) ? withoutOtherQuarters(years) : years;
        if (rows === units[unit]) return;
        const before = out.facts[taxonomy];
        out = { ...out, facts: { ...out.facts, [taxonomy]: { ...before, [tag]: { ...before[tag], units: { ...before[tag].units, [unit]: rows } } } } };
      });
    });
  });
  return out;
}
