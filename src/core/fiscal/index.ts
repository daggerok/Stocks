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
