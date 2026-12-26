/// <reference lib="esnext" />
/**
 * Quarters tagged with the dates of a year (2026-12-24). A 10-Q may tag a column of one quarter with the dates of the whole
 * fiscal year: the 10-Q of Colony Bankcorp (CBAN) of 2026-05-08 tags the first quarter of 2025 as 2025-01-01 to 2025-12-31, a
 * net income of 6.6M where the 10-K has 28.3M. The latest filing of a period wins (latestFiled), so the quarter replaced the year.
 * Such a row is dropped before anything is read. It is proven by two facts, a restated year has not both:
 * - an annual report carries the same period of the same tag, and no filing but a 10-Q or 6-K has this amount for it (Stagwell,
 *   STGW: an 8-K of 2020-08-31 repeats the restated 2017 of the 10-Q, there the quarter of a later 10-Q is the wrong row)
 * - the amount is the one of a quarter of the same tag that starts in that year or later and ends before the filing
 * A year quoted in the text of a 10-Q goes the same way (2026-12-25): the 10-Q of Mentari (MTRI) of 2026-11-03 tags "$1.7 million"
 * as the net loss of the year to 2025-06-30, two 10-Ks have 8,162,133. The first fact holds, and the amount is rounded at least
 * TEXT_ZEROS digits more than every one of the annual reports. A year recast in a 10-Q is not a text, two facts tell it:
 * - it keeps the rounding of its own filing: Infleqtion (INFQ) recast 2025 in thousands after a 10-K in dollars, so an amount
 *   of a text is rounder than most amounts of the same 10-Q too
 * - it comes as a column of the year, 43 amounts and more, where one may end in zeros by chance (Grupo Galicia, GGAL). The
 *   filings that quote a year in the text have 9 amounts of it at most (5,916 companies, 2026-12-25)
 * Share counts stay: the average of a quarter may be the one of the year, and after a split the later filing is the right one
 */
import { withoutOtherQuarters } from './misdated-quarter';
import { withoutDisprovenRevenue } from './proven-revenue';
import { TAGS } from './tags';

type Row = { start?: string; end?: string; val?: number; form?: string; filed?: string; accn?: string };
type Json = any;

const CURRENCY = /^[A-Z]{3}$/;
const INTERIM_FORM = /^(10-Q|6-K)/;
const ANNUAL_FORM = /^(10-K|20-F|40-F)/;
const daysOf = (r: Row): number => (r.start && r.end ? (Date.parse(r.end) - Date.parse(r.start)) / 86_400_000 : 0);
const isYear = (r: Row): boolean => { const d = daysOf(r); return d >= 340 && d <= 380; };
const isQuarter = (r: Row): boolean => { const d = daysOf(r); return d >= 70 && d <= 120; };

/** a text rounds to 100 thousand what a statement gives in dollars or thousands */
const TEXT_ZEROS = 2;
const zerosOf = (val: number): number => /0*$/.exec(String(Math.abs(val)))![0].length;
/** an amount of a text beside the amounts of the statements */
const isRounded = (val: number, annual: Row[]): boolean => annual.every((a) => zerosOf(val) >= zerosOf(Number(a.val)) + TEXT_ZEROS);
/** a filing with this many amounts of one year has a column of it */
const COLUMN = 20;

/** the amounts of one filing in one currency, over all tags */
function filingAmounts(facts: Json, accn: string | undefined, unit: string): Row[] {
  const out: Row[] = [];
  Object.values<Json>(facts?.facts ?? {}).forEach((tags) => Object.values<Json>(tags ?? {}).forEach((tag) => {
    (tag?.units?.[unit] ?? []).forEach((r: Row) => { if (r.accn === accn && r.val) out.push(r); });
  }));
  return out;
}

/** the row is rounder than most amounts of its filing, and the filing has no column of its year */
function isQuote(row: Row, filing: Row[]): boolean {
  const finer = filing.filter((r) => isRounded(Number(row.val), [r])).length;
  return finer * 2 > filing.length && filing.filter((r) => r.start === row.start && r.end === row.end).length < COLUMN;
}

/** the rows of one tag in one unit without the misdated quarters and the years of a text (filingOf: a currency only); the same array when there are none */
function cleaned(rows: Row[], filingOf: ((r: Row) => Row[]) | null): Row[] {
  const years = rows.filter((r) => isYear(r) && typeof r.val === 'number' && r.val !== 0);
  const settled = years.filter((r) => !INTERIM_FORM.test(String(r.form)));
  const sameYear = (r: Row) => settled.filter((a) => a.start === r.start && a.end === r.end);
  const suspects = years.filter((r) => INTERIM_FORM.test(String(r.form)) && settled.length > 0).filter((r) => {
    const same = sameYear(r);
    return same.some((a) => ANNUAL_FORM.test(String(a.form))) && same.every((a) => a.val !== r.val);
  });
  if (!suspects.length) return rows;
  const quarters = rows.filter(isQuarter);
  const annualOf = (r: Row) => sameYear(r).filter((a) => ANNUAL_FORM.test(String(a.form)));
  const wrong = new Set(suspects.filter((r) => (filingOf && isRounded(Number(r.val), annualOf(r)) && isQuote(r, filingOf(r))) || quarters.some((q) => q.val === r.val && String(q.start) >= String(r.start) && String(q.end) < String(r.filed))));
  return wrong.size ? rows.filter((r) => !wrong.has(r)) : rows;
}

/**
 * A year tagged with the dates of its last quarter (2026-12-25): the 10-K of L3Harris (LHX) of 2026-02-12 tags the revenue
 * 21,865M and the cost of revenue of the year as 2025-10-04 to 2026-01-02, so the year had neither and the fourth quarter had
 * the amounts of the year. Such a row of a 10-K gets the start of its fiscal year, when all of this holds:
 * - a year of a net income tag of the same filing ends where the quarter ends
 * - no tag of the line (revenue, cost of revenue) has another amount for a year that ends there. The same amount does not count
 *   against it: the next 10-K repeats the year under its right dates, and a quarter is not the year after nine months with an amount
 * - nine months of the same tag, more than zero, end right before the quarter starts, and the amount is larger than theirs
 * - the same filing has the year before under the same tag, and the amount is between half and twice of it
 */
const LINES = [[...TAGS.revenue, 'RevenuesNetOfInterestExpense'], TAGS.costOfRevenue];
const NINE_MONTHS = { min: 240, max: 300 };
/** two dates this close are the same date (a 52/53-week year) */
const NEAR_DAYS = 4;
const PRIOR_YEAR = { min: 0.5, max: 2 };
const near = (a?: string, b?: string): boolean => Math.abs(Date.parse(String(a)) - Date.parse(String(b))) / 86_400_000 <= NEAR_DAYS;
/** the second date is the day before the first one */
const after = (start?: string, end?: string): boolean => near(start, new Date(Date.parse(String(end)) + 86_400_000 || 0).toISOString().slice(0, 10));

function withRedatedYears(facts: Json): Json {
  const tags = facts?.facts?.['us-gaap'];
  if (!tags) return facts;
  const rowsOf = (tag: string, unit: string): Row[] => tags[tag]?.units?.[unit] ?? [];
  let out = facts;
  LINES.forEach((line) => line.forEach((tag) => {
    Object.keys(tags[tag]?.units ?? {}).forEach((unit) => {
      let changed = false;
      const rows = rowsOf(tag, unit).map((q): Row => {
        if (!String(q.form).startsWith('10-K') || !isQuarter(q) || typeof q.val !== 'number') return q;
        const val = q.val;
        if (!TAGS.netIncome.some((t) => rowsOf(t, unit).some((r) => r.accn === q.accn && isYear(r) && near(r.end, q.end)))) return q;
        if (line.some((t) => rowsOf(t, unit).some((r) => isYear(r) && near(r.end, q.end) && r.val !== val))) return q;
        const nine = rowsOf(tag, unit).find((r) => {
          const days = daysOf(r);
          return days >= NINE_MONTHS.min && days <= NINE_MONTHS.max && after(q.start, r.end) && Number(r.val) > 0 && val > Number(r.val);
        });
        if (!nine) return q;
        const prior = rowsOf(tag, unit).some((r) => r.accn === q.accn && isYear(r) && after(nine.start, r.end)
          && Number(r.val) > 0 && val >= PRIOR_YEAR.min * Number(r.val) && val <= PRIOR_YEAR.max * Number(r.val));
        if (!prior) return q;
        changed = true;
        return { ...q, start: nine.start };
      });
      if (!changed) return;
      const before = out.facts['us-gaap'];
      out = { ...out, facts: { ...out.facts, 'us-gaap': { ...before, [tag]: { ...before[tag], units: { ...before[tag].units, [unit]: rows } } } } };
    });
  }));
  return out;
}

/**
 * A part of the revenue tagged as the year (2026-12-25): a 10-Q may give a part of the last year (a segment, a customer, a
 * quarter) the dates of the whole year under another revenue tag. The 10-Q of ABVC of 2026-11-10 has 296,000 for 2024 under
 * RevenueFromContractWithCustomerIncludingAssessedTax, its 10-Ks have 509,589 under Revenues, and across the revenue tags the
 * latest filing wins (taxonomySeries). Such a row of a 10-Q or 6-K is dropped when all of this holds:
 * - the annual reports have a larger amount for the same year under another revenue tag, and this amount under none of them
 * - the filing has less than PART_COLUMN amounts of the year: a year recast in a 10-Q comes with its other lines and stays
 *   (AH Realty Trust, AHRT: 16 and 17 amounts in the 10-Q of 2026-05-07; the parts that replaced a year have 4 at most, 5,882 companies)
 * A later annual report does the same with a year it has no column of (2026-12-26): the 10-K of AUC of 2024-11-13 gives 20,785 for
 * the year to 2022-07-31, the only income amount of that year in it, two 10-Ks before it have 1,667,310 under Revenues. There the
 * annual reports filed before it are the witnesses, the filing itself has no larger revenue of the year, and it has less than
 * ANNUAL_PART_COLUMN amounts of the year. A restated year comes with its net income and more: the filings of 5,787 companies that
 * lower a year this way have 3 amounts at most (8 parts, none a restatement) or 7 and more (The9, NCTY: 7 in the 20-F of 2024-04-15)
 */
const PART_COLUMN = 10;
const ANNUAL_PART_COLUMN = 5;
function withoutPartYears(facts: Json): Json {
  const tags = facts?.facts?.['us-gaap'];
  if (!tags) return facts;
  const line = LINES[0].filter((tag) => tags[tag]);
  const yearsOf = (tag: string, unit: string): Row[] => (tags[tag].units?.[unit] ?? []).filter((r: Row) => isYear(r) && typeof r.val === 'number');
  let out = facts;
  line.forEach((tag) => Object.keys(tags[tag].units ?? {}).forEach((unit) => {
    const wrong = new Set(yearsOf(tag, unit).filter((r) => {
      const late = ANNUAL_FORM.test(String(r.form));
      if (!late && !INTERIM_FORM.test(String(r.form))) return false;
      const reports = line.flatMap((t) => yearsOf(t, unit).filter((a) => ANNUAL_FORM.test(String(a.form)) && a.start === r.start && a.end === r.end).map((a) => ({ t, val: Number(a.val), accn: a.accn, filed: String(a.filed) })));
      if (late && reports.some((a) => a.accn === r.accn && a.val > Number(r.val))) return false;
      const annual = late ? reports.filter((a) => a.filed < String(r.filed)) : reports;
      if (annual.some((a) => a.val === r.val) || !annual.some((a) => a.t !== tag && a.val > Math.abs(Number(r.val)))) return false;
      return filingAmounts(facts, r.accn, unit).filter((o) => o.start === r.start && o.end === r.end).length < (late ? ANNUAL_PART_COLUMN : PART_COLUMN);
    }));
    if (!wrong.size) return;
    const before = out.facts['us-gaap'];
    const rows = before[tag].units[unit].filter((r: Row) => !wrong.has(r));
    out = { ...out, facts: { ...out.facts, 'us-gaap': { ...before, [tag]: { ...before[tag], units: { ...before[tag].units, [unit]: rows } } } } };
  }));
  return out;
}

/** the companyfacts document without the years of a text and the quarters that are tagged as a year or as another quarter (misdated-quarter.ts, currency amounts only: a split moves per-share values, tax rates repeat); the same object when there are none. A year under the dates of its last quarter gets its own dates (withRedatedYears), a part of the revenue is no year (withoutPartYears), an amount beside a proven total revenue is none (withoutDisprovenRevenue, first: a wrong large amount is no witness for the other steps) */
export function withoutMisdatedQuarters(reported: Json): Json {
  const facts = withoutDisprovenRevenue(reported);
  let out = facts;
  Object.keys(facts?.facts ?? {}).forEach((taxonomy) => {
    const tags = facts.facts[taxonomy] ?? {};
    Object.keys(tags).forEach((tag) => {
      const units = tags[tag]?.units ?? {};
      Object.keys(units).forEach((unit) => {
        if (unit === 'shares' || !Array.isArray(units[unit])) return;
        const years = cleaned(units[unit], CURRENCY.test(unit) ? (r) => filingAmounts(facts, r.accn, unit) : null);
        const rows = CURRENCY.test(unit) ? withoutOtherQuarters(years) : years;
        if (rows === units[unit]) return;
        const before = out.facts[taxonomy];
        out = { ...out, facts: { ...out.facts, [taxonomy]: { ...before, [tag]: { ...before[tag], units: { ...before[tag].units, [unit]: rows } } } } };
      });
    });
  });
  return withRedatedYears(withoutPartYears(out));
}
