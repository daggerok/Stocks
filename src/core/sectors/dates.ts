/// <reference lib="esnext" />
/** Calendar helpers of the sector P/E core: `YYYY-MM-DD` strings in UTC, periods as `<n>M`, `<n>Q` or `<n>Y` */

export const DAY_MS = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, days: number): string => iso(Date.parse(date) + days * DAY_MS);
/** Whole days from `a` to `b` (positive when `b` is later) */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
/** Last day of a month, `month` 1-12 (0 and 13 roll into the neighbour years) */
export const monthEnd = (year: number, month: number): string => iso(Date.UTC(year, month, 0));
export const isMonthEnd = (date: string): boolean => addDays(date, 1).slice(8) === '01';

export type Period = { n: number; unit: 'M' | 'Q' | 'Y'; months: number };
const PERIOD_RE = /^([1-9]\d*)([MQY])$/;

export function parsePeriod(text: string): Period | null {
  const m = PERIOD_RE.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2] as Period['unit'];
  return { n, unit, months: n * (unit === 'M' ? 1 : unit === 'Q' ? 3 : 12) };
}

/** The date one period before `date`: a month-end stays a month-end, any other day keeps its number or takes the last day of a shorter month */
export function shiftBack(date: string, period: string): string {
  const p = parsePeriod(period);
  if (!p) throw new Error(`bad period ${period}: expected <n>M, <n>Q or <n>Y`);
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7)) - p.months;
  const last = monthEnd(year, month);
  if (isMonthEnd(date)) return last;
  const day = Math.min(Number(date.slice(8)), Number(last.slice(8)));
  return last.slice(0, 8) + String(day).padStart(2, '0');
}

/** Month-ends from the month `fromMonth` (`YYYY-MM`) on, strictly before `before` */
export function monthEndsBetween(fromMonth: string, before: string): string[] {
  const out: string[] = [];
  let year = Number(fromMonth.slice(0, 4));
  let month = Number(fromMonth.slice(5, 7));
  for (;;) {
    const end = monthEnd(year, month);
    if (end >= before) return out;
    out.push(end);
    if (month === 12) { year++; month = 1; } else month++;
  }
}

/** New York wall clock of an instant as `YYYY-MM-DDTHH:mm` (what the document builder takes as the run time) */
export function nyDateTime(at: Date): string {
  const parts: Record<string, string> = {};
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(at)
    .forEach((p) => { parts[p.type] = p.value; });
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** The latest Friday whose close (`time`, `HH:mm` New York) is not after `nowNy` */
export function lastFridayClose(nowNy: string, time: string): string {
  let day = nowNy.slice(0, 10);
  for (;;) {
    if (new Date(Date.parse(day)).getUTCDay() === 5 && `${day}T${time}` <= nowNy) return day;
    day = addDays(day, -1);
  }
}
