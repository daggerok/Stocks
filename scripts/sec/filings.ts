/// <reference lib="esnext" />
/**
 * Periodic reports that companyfacts does not carry (sectors plan step 5). The SEC companyfacts API misses whole 10-Q and 10-K
 * filings of some registrants (in 2026: AEP, Citigroup, Prologis, Duke and other filers with co-registrants; one report in the
 * middle for Dow, United Rentals, Cardinal Health), so their quarters stop or have a hole while the report itself is on EDGAR.
 * The rule: a layer that looks behind (`looksBehind`) is compared with the registrant's submissions index, and every periodic
 * XBRL report missing from the facts (`missingFilings`) is read from its own instance document (`instanceFacts`) into rows of
 * the companyfacts shape, merged in (`mergeFacts`) and parsed like the rest. The rows of a read report are kept in meta.json
 * (`packFacts`, `unpackFacts`) so the instance is downloaded once, and dropped when companyfacts has the report. Pure
 * functions, no IO
 */
import { WHOLE_REVENUE_TAGS } from './bank-revenue';
import { CAPEX_PROOF_TAGS } from './capex';
import { column, QUARTER_GAP, TAXONOMIES, type SecFundamentals } from './companyfacts';
import { DEBT_PRESENCE_TAGS, HELPER_IFRS, HELPER_TAGS, SEC_FIELDS, TAGS } from './tags';

type Json = Record<string, any>;
export type Filing = { accn: string; form: string; filed: string; reportDate: string };
/** One report read from its instance: `facts` are packed rows (see unpackFacts), `read` the date it was read */
export type StoredFiling = { form: string; filed: string; read?: string; facts: string[] };

const DAY = 86_400_000;
const days = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY;
/** A 10-Q is due 40 to 45 days after the quarter, a 10-K 60 to 90 days after the year, a 20-F four months after it */
export const BEHIND = { quarterDays: 91 + 50, yearEndDays: 91 + 95, annualOnlyDays: 365 + 130, recentQuarters: 8 };
/**
 * Limits of the instance reads. maxAgeDays: older reports are not looked for (two years of quarters and a late one).
 * perCompany: instances read for one company in one run (a year of reports; more heals over the next runs). perRun: instances
 * read in one run over all companies: an instance is two EDGAR requests and up to a few MB, and when companyfacts stalls for
 * many filers at once (the co-registrant filers of 2026) the backlog must heal over several runs instead of slowing one run
 * past its soft deadline. emptyRetryDays: a report whose instance gave no rows (no instance file in its index yet, an
 * instance of another layout) is read again after this many days, while it is still missing from companyfacts
 */
export const MISSING_FILINGS = { maxAgeDays: 800, perCompany: 4, perRun: 40, emptyRetryDays: 30 };

/** true when the report must be read from its instance: never read, or read with no rows at least emptyRetryDays ago */
export function needsRead(stored: StoredFiling | undefined, today: string): boolean {
  if (!stored) return true;
  if (Array.isArray(stored.facts) && stored.facts.length) return false;
  return !stored.read || days(stored.read, today) >= MISSING_FILINGS.emptyRetryDays;
}

/**
 * true when the layer should have a newer period by `today`, or has a hole in its latest quarters: the next quarter end plus
 * the filing deadline has passed (the quarter after Q3 is the fiscal year: the 10-K deadline), an annual-only filer is past
 * its next annual report, two of the latest quarters are more than a quarter apart, or one of them has no balance sheet while
 * the layer has one (a quarter rebuilt from the next report). Makes no request itself, but a true answer costs one submissions
 * request on every run, so it is asked of the layer with the kept reports merged in: a layer they complete is not behind
 */
export function looksBehind(sec: SecFundamentals | null, today: string): boolean {
  if (!sec) return false;
  const ends = (sec.quarters?.end ?? []) as Array<string | null>;
  const fyEnds = (sec.fy?.end ?? []) as Array<string | null>;
  const lastQuarter = typeof ends[0] === 'string' ? ends[0] : null;
  const lastYear = typeof fyEnds[0] === 'string' ? fyEnds[0] : null;
  const interim = ends.length > 0 && !sec.ttmIsAnnual;
  if (!interim) return !!lastYear && days(lastYear, today) > BEHIND.annualOnlyDays;
  const latest = lastYear && lastQuarter && lastYear > lastQuarter ? lastYear : (lastQuarter as string);
  const beforeYearEnd = sec.quarters.period?.[0] === 'Q3' && latest === lastQuarter;
  if (days(latest, today) > (beforeYearEnd ? BEHIND.yearEndDays : BEHIND.quarterDays)) return true;
  const assets = column(sec.quarters, 'assets');
  const hasBalance = assets.some((v) => v !== null);
  for (let i = 0; i < Math.min(ends.length, BEHIND.recentQuarters); i += 1) {
    if (hasBalance && assets[i] === null) return true;
    if (i > 0 && days(ends[i] as string, ends[i - 1] as string) > QUARTER_GAP.max) return true;
  }
  return false;
}

/** The XBRL reports of the read forms in a submissions index (`filings.recent`), newest first */
export function periodicFilings(submissions: Json, forms: string[]): Filing[] {
  const recent = submissions?.filings?.recent ?? {};
  const list: string[] = Array.isArray(recent.accessionNumber) ? recent.accessionNumber : [];
  const out: Filing[] = [];
  list.forEach((accn, i) => {
    const form = String(recent.form?.[i] ?? '');
    const xbrl = Number(recent.isXBRL?.[i] ?? 0) === 1 || Number(recent.isInlineXBRL?.[i] ?? 0) === 1;
    if (forms.indexOf(form) < 0 || !xbrl || !accn) return;
    out.push({ accn: String(accn), form, filed: String(recent.filingDate?.[i] ?? ''), reportDate: String(recent.reportDate?.[i] ?? '') });
  });
  return out.sort((a, b) => b.filed.localeCompare(a.filed) || b.accn.localeCompare(a.accn));
}

/**
 * Accession numbers of the reports a companyfacts document carries: those with a fact of the statements (us-gaap, ifrs-full). A
 * report with cover facts only (`dei`, `srt`: the 20-F of TSM filed 2026-04-16) is not carried. An amendment is, by any fact: many
 * of them restate no statement, so there is nothing to read
 */
export function factAccessions(facts: Json): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const taxonomies = facts?.facts ?? {};
  Object.keys(taxonomies).forEach((taxonomy) => {
    const statements = TAXONOMIES.indexOf(taxonomy) >= 0;
    const tags = taxonomies[taxonomy] ?? {};
    Object.keys(tags).forEach((tag) => {
      const units = tags[tag]?.units ?? {};
      Object.keys(units).forEach((unit) => { if (Array.isArray(units[unit])) for (const row of units[unit]) if (row?.accn && (statements || /\/A$/.test(String(row.form ?? '')))) out[String(row.accn)] = true; });
    });
  });
  return out;
}

/** Reports of the index that companyfacts does not carry (factAccessions), filed within MISSING_FILINGS.maxAgeDays before `today`, newest first */
export function missingFilings(submissions: Json, facts: Json, forms: string[], today: string): Filing[] {
  const have = factAccessions(facts);
  return periodicFilings(submissions, forms).filter((f) => !have[f.accn] && !!f.filed && days(f.filed, today) <= MISSING_FILINGS.maxAgeDays);
}

/** Every tag the parsers read (`taxonomy:Tag`): the rows of other tags are not kept */
export function readTags(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const add = (taxonomy: string, tags: string[] | undefined) => (tags ?? []).forEach((tag) => { out[`${taxonomy}:${tag}`] = true; });
  Object.keys(SEC_FIELDS).forEach((k) => { add('us-gaap', SEC_FIELDS[k].tags); add('ifrs-full', SEC_FIELDS[k].ifrs); });
  const helper: Record<string, string[]> = HELPER_TAGS;
  Object.keys(helper).forEach((k) => add('us-gaap', helper[k]));
  Object.keys(HELPER_IFRS).forEach((k) => add('ifrs-full', HELPER_IFRS[k]));
  Object.keys(DEBT_PRESENCE_TAGS).forEach((taxonomy) => add(taxonomy, DEBT_PRESENCE_TAGS[taxonomy]));
  Object.keys(WHOLE_REVENUE_TAGS).forEach((taxonomy) => add(taxonomy, WHOLE_REVENUE_TAGS[taxonomy]));
  add('us-gaap', CAPEX_PROOF_TAGS);
  const shared: Record<string, string[]> = TAGS;
  Object.keys(shared).forEach((k) => add('us-gaap', shared[k]));
  add('us-gaap', ['Depreciation', 'AmortizationOfIntangibleAssets', 'EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted']);
  return out;
}

type Context = { start: string | null; end: string; identifier: string; plain: boolean };

function contexts(xml: string): Record<string, Context> {
  const out: Record<string, Context> = {};
  const re = /<(?:[\w-]+:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?context>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const body = m[2];
    const start = /<(?:[\w-]+:)?startDate>\s*(\d{4}-\d\d-\d\d)/.exec(body);
    const end = /<(?:[\w-]+:)?endDate>\s*(\d{4}-\d\d-\d\d)/.exec(body) ?? /<(?:[\w-]+:)?instant>\s*(\d{4}-\d\d-\d\d)/.exec(body);
    const identifier = /<(?:[\w-]+:)?identifier\b[^>]*>\s*([^<\s]+)\s*</.exec(body);
    if (!end) continue;
    // a context with a segment or a scenario is a breakdown (a segment, a share class, a co-registrant), never the company total
    out[m[1]] = { start: start ? start[1] : null, end: end[1], identifier: identifier ? identifier[1] : '', plain: !/<(?:[\w-]+:)?(?:segment|scenario)\b/.test(body) };
  }
  return out;
}

/** Unit ids of an instance in the companyfacts spelling: USD, USD/shares, shares, pure */
function units(xml: string): Record<string, string> {
  const out: Record<string, string> = {};
  const name = (measure: string) => measure.replace(/^.*:/, '');
  const re = /<(?:[\w-]+:)?unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?unit>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const measures: string[] = [];
    const mre = /<(?:[\w-]+:)?measure>\s*([^<\s]+)\s*</g;
    let mm: RegExpExecArray | null;
    while ((mm = mre.exec(m[2]))) measures.push(name(mm[1]));
    if (/<(?:[\w-]+:)?divide\b/.test(m[2]) && measures.length === 2) out[m[1]] = `${measures[0]}/${measures[1]}`;
    else if (measures.length === 1) out[m[1]] = measures[0];
  }
  return out;
}

const sameCik = (identifier: string, cik: number) => /^\d+$/.test(identifier) && Number(identifier) === cik;

/**
 * The facts of one instance document as packed rows `taxonomy:Tag|unit|start|end|value` (start empty for a balance date): only
 * contexts without a segment (companyfacts holds no dimensional facts either), of the tags the parsers read, in the us-gaap and
 * ifrs-full namespaces. An instance of several registrants (a holding company and its utilities) keeps the contexts of `cik`
 * when it names it in any context
 */
export function instanceFacts(xml: string, cik: number, wanted: Record<string, boolean> = readTags()): string[] {
  return factLines(xml, cik, (taxonomy, tag) => TAXONOMIES.indexOf(taxonomy) >= 0 && !!wanted[`${taxonomy}:${tag}`]);
}

/** The amounts over a period one instance reports under the company's own tags (`cop:PaymentToAcquire...`), packed like instanceFacts; companyfacts has none of them */
export function ownTagFacts(xml: string, cik: number): string[] {
  return factLines(xml, cik, (taxonomy) => !/^(us-gaap|ifrs-full|dei|srt|ecd|country|exch|naics|sic|stpr|currency|cyd|xbrli|link|ix)$/.test(taxonomy))
    .filter((line) => { const [, unit, start] = line.split('|'); return !!start && /^[A-Z]{3}$/.test(unit); });
}

function factLines(xml: string, cik: number, keep: (taxonomy: string, tag: string) => boolean): string[] {
  const ctx = contexts(xml);
  const unit = units(xml);
  const own = Object.keys(ctx).some((id) => sameCik(ctx[id].identifier, cik));
  const seen: Record<string, boolean> = {};
  const out: string[] = [];
  const re = /<([\w-]+):([\w.-]+)\b([^>]*)>\s*(-?\d[\d.]*(?:[eE][-+]?\d+)?)\s*<\//g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (!keep(m[1], m[2])) continue;
    const c = ctx[(/\bcontextRef="([^"]+)"/.exec(m[3]) ?? [])[1] ?? ''];
    const u = unit[(/\bunitRef="([^"]+)"/.exec(m[3]) ?? [])[1] ?? ''];
    const val = Number(m[4]);
    if (!c || !c.plain || !u || !Number.isFinite(val) || (own && !sameCik(c.identifier, cik))) continue;
    const key = `${m[1]}:${m[2]}|${u}|${c.start ?? ''}|${c.end}`;
    if (seen[key]) continue;
    seen[key] = true;
    out.push(`${key}|${val}`);
  }
  return out.sort();
}

/** Packed rows of a report as a companyfacts document (rows carry the report's accession number, form and filing date) */
export function unpackFacts(accn: string, stored: StoredFiling): Json {
  const facts: Json = {};
  for (const line of stored.facts ?? []) {
    const [name, unit, start, end, value] = String(line).split('|');
    const [taxonomy, tag] = (name ?? '').split(':');
    const val = Number(value);
    if (!taxonomy || !tag || !unit || !end || !Number.isFinite(val)) continue;
    const node = (facts[taxonomy] ?? (facts[taxonomy] = {}))[tag] ?? (facts[taxonomy][tag] = { units: {} });
    (node.units[unit] ?? (node.units[unit] = [])).push({ ...(start ? { start } : {}), end, val, accn, form: stored.form, filed: stored.filed });
  }
  return { facts };
}

/**
 * `base` with the rows of `extra` appended tag by tag (both of the companyfacts shape); nothing is changed in place. The parsers
 * resolve a period present in both by the latest filing date, and on a tie the later row, so `extra` wins a tie
 */
export function mergeFacts(base: Json, extra: Json): Json {
  const out: Json = { ...base, facts: { ...(base?.facts ?? {}) } };
  const taxonomies = extra?.facts ?? {};
  Object.keys(taxonomies).forEach((taxonomy) => {
    const tags = taxonomies[taxonomy] ?? {};
    const target: Json = (out.facts[taxonomy] = { ...(out.facts[taxonomy] ?? {}) });
    Object.keys(tags).forEach((tag) => {
      const from = tags[tag]?.units ?? {};
      const node: Json = (target[tag] = { ...(target[tag] ?? {}), units: { ...(target[tag]?.units ?? {}) } });
      Object.keys(from).forEach((unit) => {
        if (Array.isArray(from[unit])) node.units[unit] = (Array.isArray(node.units[unit]) ? node.units[unit] : []).concat(from[unit]);
      });
    });
  });
  return out;
}
