/** Fiscal year ends of the statement rows: the one rule of the updater and of the ticker page. No DOM */

const DAY_MS = 86_400_000;

/**
 * true when `newer` ends `years` fiscal years after `older` (ISO dates, within 0.2 of a year, so a 53-week year fits): a row
 * of a feed with a missing year is not the year before. An unreadable date is never that many years apart
 */
export function yearsApart(newer: string, older: string, years: number): boolean {
  const gap = (Date.parse(`${newer}T00:00:00Z`) - Date.parse(`${older}T00:00:00Z`)) / DAY_MS / 365.25;
  return Math.abs(gap - years) <= 0.2;
}

/**
 * A 12-month sum is of the last 12 months only while its newest quarter ended at most this many days before the close. The longest
 * regular wait is from the end of the third quarter to the 10-K: 92 days of the fourth quarter, 90 to file, 15 of a late notice
 */
export const MAX_QUARTER_AGE_DAYS = 200;
/** The same for an issuer of annual 20-F or 40-F reports: many publish half years or no interim XBRL at all */
export const STALE_ANNUAL_TTM_DAYS = 365;

type TtmLayer = { annualForm?: string | null; ttmIsAnnual?: boolean; ttm?: { end?: unknown } | null };
/** A registrant whose TTM may be a fiscal year or end at a half year: 20-F and 40-F filers, and every annual-only TTM */
const yearly = (sec: TtmLayer): boolean => sec.ttmIsAnnual === true || sec.annualForm === '20-F' || sec.annualForm === '40-F';

/** true when the TTM of the SEC layer ends too long before `asOf` (the last close) to price the company by it */
export function staleTtm(sec: TtmLayer | null | undefined, asOf: string | null): boolean {
  const end = sec && sec.ttm && typeof sec.ttm.end === 'string' ? sec.ttm.end : null;
  if (!sec || !end || !asOf) return false;
  return (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${end}T00:00:00Z`)) / DAY_MS > (yearly(sec) ? STALE_ANNUAL_TTM_DAYS : MAX_QUARTER_AGE_DAYS);
}

/** true for a stale TTM of a filer of quarterly reports: its amounts are not of the last 12 months either, nothing of it is shown */
export function outdatedTtm(sec: TtmLayer | null | undefined, asOf: string | null): boolean {
  return !!sec && !yearly(sec) && staleTtm(sec, asOf);
}
