/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { withProvenCapex } from './capex';
import { column, parseCompanyFacts, type SecFundamentals } from './companyfacts';
import { ownTagFacts, type Filing } from './filings';
import { addReport, endsWithoutCapex, nextReport, olderPages, provenOwnTags, withOwnTags, type OwnCapex } from './own-capex';
import { withOwnCapex } from '../update-data';

const KNOWN = 'PaymentsToAcquirePropertyPlantAndEquipment';
const OWN = 'cop:PaymentToAcquireProductiveAssets';
const SEGMENT = 'cop:SegmentCapitalExpenditures';
const row = (year: number, val: number) => ({ start: `${year}-01-01`, end: `${year}-12-31`, val: val * 1e6, form: '10-K', filed: `${year + 1}-02-10`, accn: `K-${year}` });
const usd = (amounts: Record<number, number>) => ({ units: { USD: Object.entries(amounts).map(([year, val]) => row(+year, val)) } });
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
const each = (val: number) => Object.fromEntries(YEARS.map((y) => [y, val]));
/** a company whose capex tag ends in 2022 */
const facts = (capex: Record<number, number> = { 2020: 40, 2021: 50, 2022: 60 }) => ({ facts: { 'us-gaap': { Revenues: usd(each(1000)), NetIncomeLoss: usd(each(100)), NetCashProvidedByUsedInOperatingActivities: usd(each(300)), [KNOWN]: usd(capex) } } });
const layer = (f: unknown): SecFundamentals => { const sec = parseCompanyFacts(f as Record<string, unknown>); if (!sec) throw new Error('no SEC layer'); return sec; };
const filing = (year: number, form = '10-K'): Filing => ({ accn: `K-${year}`, form, filed: `${year + 1}-02-10`, reportDate: `${year}-12-31` });
const LIST = YEARS.map((y) => filing(y));
/** an annual report: tag -> year -> amount in millions */
const instance = (amounts: Record<string, Record<number, number>>, extra = '') => `<xbrl><unit id="usd"><measure>iso4217:USD</measure></unit>${YEARS.map((y) => `<context id="c${y}"><entity><identifier scheme="cik">0000000042</identifier></entity><period><startDate>${y}-01-01</startDate><endDate>${y}-12-31</endDate></period></context>`).join('')}
${Object.entries(amounts).flatMap(([tag, years]) => Object.entries(years).map(([y, val]) => `<${tag} contextRef="c${y}" unitRef="usd">${val * 1e6}</${tag}>`)).join('')}${extra}</xbrl>`;
const NONE: OwnCapex = { reports: {}, closed: [] };
const FIRST = instance({ [OWN]: { 2021: 50, 2022: 60, 2023: 70 }, [SEGMENT]: { 2021: 50, 2022: 60, 2023: 77 }, 'cop:Other': { 2021: 50, 2022: 61, 2023: 5 } });
const capexOf = (f: unknown) => column(layer(f).fy, 'capex');

describe('capex under the company\'s own tag', () => {
  test('ownTagFacts: amounts over a period of the own tags, never a standard tag, a balance or a segment', () => {
    const extra = `<us-gaap:Revenues contextRef="c2023" unitRef="usd">1</us-gaap:Revenues><dei:Fee contextRef="c2023" unitRef="usd">2</dei:Fee>
<context id="s"><entity><identifier scheme="cik">0000000042</identifier><segment>x</segment></entity><period><startDate>2023-01-01</startDate><endDate>2023-12-31</endDate></period></context><cop:Seg contextRef="s" unitRef="usd">3</cop:Seg>
<context id="now"><entity><identifier scheme="cik">0000000042</identifier></entity><period><instant>2023-12-31</instant></period></context><cop:Balance contextRef="now" unitRef="usd">4</cop:Balance>`;
    expect(ownTagFacts(instance({ [OWN]: { 2023: 70 } }, extra), 42)).toEqual([`${OWN}|USD|2023-01-01|2023-12-31|70000000`]);
  });
  test('ends without capex: after the last known one, none for a filer that never had one', () => {
    expect(endsWithoutCapex(layer(facts()), facts(), null)).toEqual(['2025-12-31', '2024-12-31', '2023-12-31']);
    expect(endsWithoutCapex(layer(facts()), facts(), { reports: {}, closed: ['2024-12-31'] })).toEqual(['2025-12-31', '2023-12-31']);
    expect(endsWithoutCapex(layer(facts({})), facts({}), null)).toEqual([]);
    expect(endsWithoutCapex(layer(facts(each(9))), facts(each(9)), null)).toEqual([]);
  });
  test('the first report after the end proves the tag, the newest one fills the rest; known years stay', () => {
    const base = facts();
    const ends = endsWithoutCapex(layer(base), base, null);
    const first = nextReport(LIST, ends, base, NONE);
    expect(first?.accn).toBe('K-2023');
    let own = addReport(NONE, first!, FIRST, 42, base);
    expect(provenOwnTags(base, own)).toEqual([OWN, SEGMENT]); // the payment before the segment note
    const second = nextReport(LIST, ends, base, own);
    expect(second?.accn).toBe('K-2025');
    own = addReport(own, second!, instance({ [OWN]: { 2023: 70, 2024: 80, 2025: 90 }, 'cop:Other': { 2025: 5 } }), 42, base);
    expect(own.reports['K-2025'].facts.length).toBe(3);
    expect(nextReport(LIST, ends, base, own)).toBeNull(); // 2024 came with the report of 2025
    expect(capexOf(withOwnTags(base, own))).toEqual([90e6, 80e6, 70e6, 60e6, 50e6, 40e6]);
    expect(capexOf(base)).toEqual([null, null, null, 60e6, 50e6, 40e6]);
  });
  test('a restated amount under the own tag never replaces the known one', () => {
    const rows = { [KNOWN]: usd({ 2020: 40, 2021: 50, 2022: 60 }), [OWN]: usd({ 2020: 44, 2021: 50, 2022: 60, 2023: 70 }) };
    expect(withProvenCapex(rows)).toBe(rows); // 2 of 3 is below 80%
    const more = { [KNOWN]: usd({ 2018: 20, 2019: 30, 2020: 40, 2021: 50, 2022: 60 }), [OWN]: usd({ 2018: 22, 2019: 30, 2020: 40, 2021: 50, 2022: 60, 2023: 70 }) };
    expect(withProvenCapex(more)[KNOWN].units.USD.map((r: { val: number }) => r.val / 1e6)).toEqual([20, 30, 40, 50, 60, 70]);
  });
  test('no equal tag, or one common year: nothing is filled and no second annual report is read', () => {
    const base = facts();
    const ends = endsWithoutCapex(layer(base), base, null);
    [instance({ [OWN]: { 2021: 55, 2022: 60, 2023: 70 } }), instance({ [OWN]: { 2022: 60, 2023: 70 } }), ''].forEach((xml) => {
      const own = addReport(NONE, LIST[3], xml, 42, base);
      expect([provenOwnTags(base, own), nextReport(LIST, ends, base, own), capexOf(withOwnTags(base, own))[0]]).toEqual([[], null, null]);
    });
  });
  test('a line far below the depreciation is a part of the capex and is not taken, a small one beside it is', () => {
    const withWear = (tag: string, val: number) => { const f = facts(); return { facts: { 'us-gaap': { ...f.facts['us-gaap'], [tag]: usd(each(val)) } } }; };
    const tags = (f: ReturnType<typeof facts>) => provenOwnTags(f, addReport(NONE, LIST[3], FIRST, 42, f)); // 50, 60 and 70
    expect([tags(withWear('Depreciation', 2000)), tags(withWear('DepreciationDepletionAndAmortization', 2000))]).toEqual([[], []]);
    expect(tags(withWear('Depreciation', 600))).toEqual([OWN, SEGMENT]);
    const base = withWear('Depreciation', 2000);
    expect(nextReport(LIST, endsWithoutCapex(layer(base), base, null), base, addReport(NONE, LIST[3], FIRST, 42, base))).toBeNull();
  });
  test('without an annual report after the end the quarterly ones are read, at most three', () => {
    const base = facts();
    const quarters = ['2023-03-31', '2023-06-30', '2023-09-30', '2023-10-31'].map((end, i) => ({ accn: `Q${i}`, form: '10-Q', filed: end, reportDate: end }));
    const read: string[] = [];
    let own = NONE;
    for (let next = nextReport(quarters, ['2023-09-30'], base, own); next; next = nextReport(quarters, ['2023-09-30'], base, own)) { read.push(next.accn); own = addReport(own, next, '', 42, base); }
    expect(read).toEqual(['Q0', 'Q1', 'Q2']);
  });
  test('olderPages: the pages that reach past the last known capex', () => {
    const page = (name: string, filingTo: string) => ({ name, filingTo });
    expect(olderPages({ filings: { files: [page('CIK0000000042-submissions-001.json', '2021-05-01'), page('CIK0000000042-submissions-002.json', '2015-05-01'), page('../x', '2021-05-01')] } }, '2019-12-31')).toEqual(['CIK0000000042-submissions-001.json']);
    expect(olderPages({}, '2019-12-31')).toEqual([]);
  });
});

describe('withOwnCapex: the requests', () => {
  const REPORTS: Record<string, string> = { 'K-2023': FIRST, 'K-2025': instance({ [OWN]: { 2023: 70, 2024: 80, 2025: 90 } }) };
  let requests: string[] = [];
  const run = (f: Record<string, any>, kept: OwnCapex | null, reports: Record<string, string> = REPORTS, failing = '') => {
    requests = [];
    const ask = (url: string) => { requests.push(url); if (failing && url.includes(failing)) throw new Error('HTTP 500'); };
    return withOwnCapex(f, layer(f), 42, kept, [], 'COP', {
      json: async (url) => {
        ask(url);
        if (url.endsWith('index.json')) return { directory: { item: [{ name: 'x_htm.xml' }] } };
        return { filings: { recent: { accessionNumber: LIST.map((r) => r.accn), form: LIST.map((r) => r.form), filingDate: LIST.map((r) => r.filed), reportDate: LIST.map((r) => r.reportDate), isXBRL: LIST.map(() => 1) } } };
      },
      text: async (url) => { ask(url); return reports[Object.keys(reports).find((accn) => url.includes(`/${accn.replace('-', '')}/`)) ?? ''] ?? '<xbrl></xbrl>'; },
    });
  };
  test('two reports fill three years; the next run asks nothing and gives the same', async () => {
    const first = await run(facts(), null);
    expect([column(first.sec!.fy, 'capex'), first.sec!.ttm.capex, Object.keys(first.own!.reports), first.own!.closed, requests.length]).toEqual([[90e6, 80e6, 70e6, 60e6, 50e6, 40e6], 90e6, ['K-2023', 'K-2025'], [], 5]);
    const second = await run(facts(), first.own);
    expect([second.sec!.fy, second.own, requests]).toEqual([first.sec!.fy, first.own, []]);
  });
  test('a company without a proven tag is asked once', async () => {
    const first = await run(facts(), null, {});
    expect([first.own!.closed, first.sec!.ttm.capex, requests.length]).toEqual([['2023-12-31', '2024-12-31', '2025-12-31'], null, 3]);
    expect([(await run(facts(), first.own, {})).own, requests]).toEqual([first.own, []]);
  });
  test('a failed download keeps what was read and is asked again; a filer with its capex asks nothing', async () => {
    const failed = await run(facts(), null, REPORTS, '/K2025/');
    expect([Object.keys(failed.own!.reports), failed.own!.closed, failed.sec!.fy.capex.slice(0, 3)]).toEqual([['K-2023'], [], [null, null, 70e6]]);
    expect((await run(facts(), failed.own)).sec!.ttm.capex).toBe(90e6);
    expect([(await run(facts(each(9)), null)).own, requests]).toEqual([null, []]);
  });
});
