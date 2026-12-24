/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { column, parseCompanyFacts, SEC_FORMS, type SecFundamentals } from './companyfacts';
import { factAccessions, instanceFacts, looksBehind, mergeFacts, MISSING_FILINGS, missingFilings, needsRead, periodicFilings, readTags, unpackFacts } from './filings';

const row = (start: string | null, end: string, val: number, form: string, filed: string, accn: string) => ({ ...(start ? { start } : {}), end, val, form, filed, accn });
const usd = (list: unknown[]) => ({ units: { USD: list } });
// calendar 2025 from the 10-K and the first quarter of 2026: companyfacts stops there, the 10-Q of the second quarter is missing
const lines = (value: number) => [
  row('2025-01-01', '2025-12-31', value * 4, '10-K', '2026-02-15', 'K-25'),
  row('2025-01-01', '2025-03-31', value, '10-Q', '2025-05-01', 'Q1-25'), row('2025-01-01', '2025-06-30', value * 2, '10-Q', '2025-08-01', 'Q2-25'), row('2025-04-01', '2025-06-30', value, '10-Q', '2025-08-01', 'Q2-25'),
  row('2025-01-01', '2025-09-30', value * 3, '10-Q', '2025-11-01', 'Q3-25'), row('2025-07-01', '2025-09-30', value, '10-Q', '2025-11-01', 'Q3-25'),
  row('2026-01-01', '2026-03-31', value + 1, '10-Q', '2026-05-01', 'Q1-26'),
];
const facts = () => ({ facts: { 'us-gaap': {
  Revenues: usd(lines(100)), NetIncomeLoss: usd(lines(10)),
  Assets: usd([row(null, '2025-03-31', 870, '10-Q', '2025-05-01', 'Q1-25'), row(null, '2025-06-30', 880, '10-Q', '2025-08-01', 'Q2-25'), row(null, '2025-09-30', 890, '10-Q', '2025-11-01', 'Q3-25'),
    row(null, '2025-12-31', 900, '10-K', '2026-02-15', 'K-25'), row(null, '2026-03-31', 910, '10-Q', '2026-05-01', 'Q1-26')]),
} } });
const layer = (f: unknown): SecFundamentals => { const sec = parseCompanyFacts(f as Record<string, unknown>); if (!sec) throw new Error('no SEC layer'); return sec; };
const INDEX = { filings: { recent: {
  accessionNumber: ['Q2-26', 'DEF-26', 'Q1-26', 'K-25', 'OLD'], form: ['10-Q', 'DEF 14A', '10-Q', '10-K', '10-Q'],
  filingDate: ['2026-08-01', '2026-04-10', '2026-05-01', '2026-02-15', '2023-05-01'], reportDate: ['2026-06-30', '', '2026-03-31', '2025-12-31', '2023-03-31'],
  isXBRL: [1, 0, 1, 1, 1], isInlineXBRL: [1, 0, 1, 1, 0],
} } };
// the instance of the missing 10-Q: the quarter, the half year, a balance date, and facts that must not be read
const context = (id: string, period: string, extra = '', cik = '0000000042') => `<context id="${id}"><entity><identifier scheme="http://www.sec.gov/CIK">${cik}</identifier>${extra}</entity><period>${period}</period></context>`;
const span = (start: string, end: string) => `<startDate>${start}</startDate><endDate>${end}</endDate>`;
const INSTANCE = `<?xml version="1.0"?><xbrl>
${context('q2', span('2026-04-01', '2026-06-30'))}${context('h1', span('2026-01-01', '2026-06-30'))}${context('now', '<instant>2026-06-30</instant>')}
${context('seg', span('2026-04-01', '2026-06-30'), '<segment><xbrldi:explicitMember dimension="us-gaap:StatementBusinessSegmentsAxis">x:RetailMember</xbrldi:explicitMember></segment>')}
${context('sub', span('2026-04-01', '2026-06-30'), '', '0000000077')}
<unit id="usd"><measure>iso4217:USD</measure></unit><unit id="eps"><divide><unitNumerator><measure>iso4217:USD</measure></unitNumerator><unitDenominator><measure>xbrli:shares</measure></unitDenominator></divide></unit><unit id="sh"><measure>xbrli:shares</measure></unit>
<us-gaap:Revenues contextRef="q2" unitRef="usd" decimals="-6" id="f1">102</us-gaap:Revenues><us-gaap:Revenues contextRef="h1" unitRef="usd" decimals="-6">203</us-gaap:Revenues>
<us-gaap:Revenues contextRef="seg" unitRef="usd" decimals="-6">60</us-gaap:Revenues><us-gaap:Revenues contextRef="sub" unitRef="usd" decimals="-6">55</us-gaap:Revenues>
<us-gaap:NetIncomeLoss contextRef="q2" unitRef="usd" decimals="-6">-12</us-gaap:NetIncomeLoss><us-gaap:NetIncomeLoss contextRef="h1" unitRef="usd" decimals="-6">-1</us-gaap:NetIncomeLoss>
<us-gaap:Assets contextRef="now" unitRef="usd" decimals="-6">920</us-gaap:Assets>
<us-gaap:EarningsPerShareDiluted contextRef="q2" unitRef="eps" decimals="2">-0.12</us-gaap:EarningsPerShareDiluted>
<us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding contextRef="q2" unitRef="sh" decimals="0">100</us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding>
<us-gaap:IncomeTaxesPaidNet contextRef="h1" unitRef="usd" decimals="-6">7</us-gaap:IncomeTaxesPaidNet><dei:EntityCommonStockSharesOutstanding contextRef="now" unitRef="sh" decimals="0">100</dei:EntityCommonStockSharesOutstanding>
<us-gaap:CommercialPaper contextRef="now" unitRef="usd" xsi:nil="true"/>
</xbrl>`;

describe('sec filings: reports companyfacts does not carry', () => {
  test('looksBehind: past the next filing deadline, a hole or a quarter without a balance sheet in the latest quarters; a current layer is not', () => {
    const sec = layer(facts()); // latest quarter 2026-03-31
    expect(looksBehind(sec, '2026-08-01')).toBe(false); // the 10-Q of June is due by the middle of August
    expect(looksBehind(sec, '2026-08-25')).toBe(true);
    expect(looksBehind(null, '2026-08-25')).toBe(false);
    // after Q3 the next report is the 10-K: 60 to 90 days after the year end
    const q3 = layer({ facts: { 'us-gaap': { Revenues: usd(lines(100).slice(1, 6)), NetIncomeLoss: usd(lines(10).slice(1, 6)) } } });
    expect(q3.quarters.end[0]).toBe('2025-09-30');
    expect([looksBehind(q3, '2026-03-01'), looksBehind(q3, '2026-04-10')]).toEqual([false, true]);
    // an annual-only filer (20-F): the next annual report is due four months after the year
    const annual = layer({ facts: { 'us-gaap': { Revenues: usd([row('2025-01-01', '2025-12-31', 400, '20-F', '2026-04-01', 'F-25')]) } } });
    expect([looksBehind(annual, '2027-04-01'), looksBehind(annual, '2027-06-01')]).toEqual([false, true]);
    // the third quarter is there, the second has no report: its row is rebuilt without a balance sheet
    const hole = facts();
    hole.facts['us-gaap'].Revenues.units.USD.push(row('2026-07-01', '2026-09-30', 104, '10-Q', '2026-11-01', 'Q3-26'), row('2026-01-01', '2026-09-30', 307, '10-Q', '2026-11-01', 'Q3-26'));
    hole.facts['us-gaap'].Assets.units.USD.push(row(null, '2026-09-30', 930, '10-Q', '2026-11-01', 'Q3-26'));
    const holed = layer(hole);
    expect(holed.quarters.end.slice(0, 3)).toEqual(['2026-09-30', '2026-06-30', '2026-03-31']);
    expect(column(holed.quarters, 'assets').slice(0, 3)).toEqual([930, null, 910]);
    expect(looksBehind(holed, '2026-11-15')).toBe(true);
  });

  test('missingFilings: XBRL reports of the read forms that no fact names, newest first, not older than the window', () => {
    expect(periodicFilings(INDEX, SEC_FORMS).map((f) => f.accn)).toEqual(['Q2-26', 'Q1-26', 'K-25', 'OLD']);
    expect(Object.keys(factAccessions(facts())).sort()).toEqual(['K-25', 'Q1-25', 'Q1-26', 'Q2-25', 'Q3-25']);
    expect(missingFilings(INDEX, facts(), SEC_FORMS, '2026-08-25')).toEqual([{ accn: 'Q2-26', form: '10-Q', filed: '2026-08-01', reportDate: '2026-06-30' }]);
    expect(missingFilings({}, facts(), SEC_FORMS, '2026-08-25')).toEqual([]);
  });

  test('missingFilings: a report with cover facts only is missing, an amendment with cover facts only is not', () => {
    const cover = (form: string) => ({ facts: { ...facts().facts, dei: { EntityCommonStockSharesOutstanding: { units: { shares: [row(null, '2026-07-20', 5, form, '2026-08-01', 'Q2-26')] } } }, srt: { Something: usd([row(null, '2026-06-30', 1, form, '2026-08-01', 'Q2-26')]) } } });
    const index = (form: string) => ({ filings: { recent: { ...INDEX.filings.recent, form: [form, ...INDEX.filings.recent.form.slice(1)] } } });
    expect(missingFilings(index('10-Q'), cover('10-Q'), SEC_FORMS, '2026-08-25').map((f) => f.accn)).toEqual(['Q2-26']);
    expect(missingFilings(index('10-Q/A'), cover('10-Q/A'), SEC_FORMS, '2026-08-25')).toEqual([]);
    const ifrs = { facts: { 'ifrs-full': { Assets: usd([row(null, '2026-06-30', 1, '10-Q', '2026-08-01', 'Q2-26')]) } } };
    expect(factAccessions(ifrs)).toEqual({ 'Q2-26': true });
  });

  test('needsRead: a report never read, or read with no rows emptyRetryDays ago; a report with rows never again', () => {
    expect(MISSING_FILINGS.emptyRetryDays).toBe(30);
    expect(needsRead(undefined, '2026-12-01')).toBe(true);
    expect(needsRead({ form: '10-Q', filed: '2026-11-02', read: '2026-11-03', facts: ['us-gaap:Assets|USD||2026-09-30|1'] }, '2030-01-01')).toBe(false);
    expect([needsRead({ form: '10-Q', filed: '2026-11-02', read: '2026-11-03', facts: [] }, '2026-12-02'), needsRead({ form: '10-Q', filed: '2026-11-02', read: '2026-11-03', facts: [] }, '2026-12-03')]).toEqual([false, true]);
    expect(needsRead({ form: '10-Q', filed: '2026-11-02', facts: [] }, '2026-11-03')).toBe(true); // no read date: read again
  });

  test('instanceFacts: company totals of the read tags only, never a segment, another registrant, another tag or an empty fact', () => {
    expect(instanceFacts(INSTANCE, 42)).toEqual([
      'us-gaap:Assets|USD||2026-06-30|920',
      'us-gaap:EarningsPerShareDiluted|USD/shares|2026-04-01|2026-06-30|-0.12',
      'us-gaap:NetIncomeLoss|USD|2026-01-01|2026-06-30|-1',
      'us-gaap:NetIncomeLoss|USD|2026-04-01|2026-06-30|-12',
      'us-gaap:Revenues|USD|2026-01-01|2026-06-30|203',
      'us-gaap:Revenues|USD|2026-04-01|2026-06-30|102',
      'us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding|shares|2026-04-01|2026-06-30|100',
    ]);
    // an instance that names the registrant nowhere keeps every context without a segment
    expect(instanceFacts(INSTANCE, 999).filter((line) => line.indexOf('Revenues|USD|2026-04-01') > 0)).toEqual(['us-gaap:Revenues|USD|2026-04-01|2026-06-30|102']);
    expect(readTags()['us-gaap:Revenues'] && readTags()['ifrs-full:Revenue'] && !readTags()['us-gaap:IncomeTaxesPaidNet']).toBe(true);
  });

  test('the report read from its instance gives the missing quarter, its balance sheet and the TTM; the facts are not changed in place', () => {
    const base = facts();
    const before = JSON.stringify(base);
    const stored = { form: '10-Q', filed: '2026-08-01', facts: instanceFacts(INSTANCE, 42) };
    const merged = mergeFacts(base, unpackFacts('Q2-26', stored));
    expect(JSON.stringify(base)).toBe(before);
    expect(factAccessions(merged)['Q2-26']).toBe(true);
    const sec = layer(merged);
    expect(sec.quarters.end.slice(0, 2)).toEqual(['2026-06-30', '2026-03-31']);
    expect([column(sec.quarters, 'revenue')[0], column(sec.quarters, 'netIncome')[0], column(sec.quarters, 'assets')[0], sec.quarters.filed[0]]).toEqual([102, -12, 920, '2026-08-01']);
    expect(sec.ttm.end).toBe('2026-06-30');
    expect(sec.ttm.netIncome).toBe(40 - 1 - 20);
    expect(looksBehind(sec, '2026-08-25')).toBe(false);
  });
});
