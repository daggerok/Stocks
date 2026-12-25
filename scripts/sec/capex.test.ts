/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { withProvenCapex } from './capex';
import { parseCompanyFacts } from './companyfacts';
import { readTags } from './filings';
import { buildAnnualRows } from '../update-data';

const KNOWN = 'PaymentsToAcquirePropertyPlantAndEquipment';
const PRODUCTIVE = 'PaymentsToAcquireProductiveAssets';
const FLIGHT = 'PaymentsForFlightEquipment';
const OTHER = 'PaymentsToAcquireOtherProductiveAssets';
const MACHINERY = 'PaymentsToAcquireMachineryAndEquipment';
const OTHER_PPE = 'PaymentsToAcquireOtherPropertyPlantAndEquipment';
const SEGMENT = 'SegmentExpenditureAdditionToLongLivedAssets';

type Years = Record<number, Record<string, number>>; // amounts in millions, one annual report a year
const tagsOf = (years: Years): any => {
  const tags: any = {};
  Object.entries(years).forEach(([year, amounts]) => Object.entries(amounts).forEach(([tag, val]) => {
    ((tags[tag] ??= { units: { USD: [] } }).units.USD).push({ start: `${year}-01-01`, end: `${year}-12-31`, val: val * 1e6, form: '10-K', filed: `${+year + 1}-02-10`, accn: `a${year}` });
  }));
  return tags;
};
/** year -> capex in millions after the fill */
const capex = (years: Years): Record<string, number> => Object.fromEntries((withProvenCapex(tagsOf(years))[KNOWN]?.units.USD ?? []).map((r: any) => [r.end.slice(0, 4), r.val / 1e6]));

describe('capex under another tag', () => {
  const delta: Years = {
    2022: { [KNOWN]: 6366, [FLIGHT]: 4495, [OTHER]: 1871 },
    2023: { [KNOWN]: 5323, [FLIGHT]: 3645, [OTHER]: 1678 },
    2024: { [FLIGHT]: 3700, [OTHER]: 1440 },
  };
  test('Delta: the sum of two tags, in the layer and in the annual rows', () => {
    expect(capex(delta)).toEqual({ 2022: 6366, 2023: 5323, 2024: 5140 });
    const facts = { facts: { 'us-gaap': tagsOf(Object.fromEntries(Object.entries(delta).map(([y, a]) => [y, { NetIncomeLoss: 100, Revenues: 9000, NetCashProvidedByUsedInOperatingActivities: 8000, ...a }]))) } };
    expect(parseCompanyFacts(facts)!.fy.capex.slice(0, 3)).toEqual([5140e6, 5323e6, 6366e6]);
    expect(buildAnnualRows(facts).map((r) => r.fcf)).toEqual([2860e6, 2677e6, 1634e6]);
  });
  test('a sum needs both parts in the same report', () => {
    expect(capex({ ...delta, 2024: { [FLIGHT]: 3700 } })).toEqual({ 2022: 6366, 2023: 5323 });
  });
  test('AAON: one tag that is the whole capex, one common period of five off', () => {
    const years: Years = { 2025: { [MACHINERY]: 138.1 } };
    [50, 60, 70, 80, 90].forEach((v, i) => { years[2020 + i] = { [KNOWN]: v, [MACHINERY]: i === 1 ? 55 : v }; });
    expect(capex(years)[2025]).toBe(138.1);
    years[2020][MACHINERY] = 45; // three of five
    expect(capex(years)[2025]).toBeUndefined();
  });
  test('a tag that is a part of the capex, was equal once only or not in the last two periods, or was never seen beside it, fills nothing', () => {
    expect(capex({ 2022: { [KNOWN]: 100, [OTHER_PPE]: 30 }, 2023: { [KNOWN]: 110, [OTHER_PPE]: 35 }, 2024: { [OTHER_PPE]: 40 } })[2024]).toBeUndefined();
    expect(capex({ 2023: { [KNOWN]: 100, [OTHER_PPE]: 100 }, 2024: { [OTHER_PPE]: 40 } })[2024]).toBeUndefined();
    const years: Years = { 2025: { [OTHER_PPE]: 40 } };
    [10, 11, 12, 13, 14, 15].forEach((v, i) => { years[2019 + i] = { [KNOWN]: v, [OTHER_PPE]: i === 5 ? 9 : v }; });
    expect(capex(years)[2025]).toBeUndefined();
    const alone = tagsOf({ 2024: { [OTHER_PPE]: 40 } });
    expect(withProvenCapex(alone)).toBe(alone);
  });
  test('a period with a known tag stays as reported, whichever known tag it is', () => {
    const years: Years = { 2021: { [KNOWN]: 10, [MACHINERY]: 10 }, 2022: { [KNOWN]: 11, [MACHINERY]: 11 }, 2023: { [KNOWN]: 12, [MACHINERY]: 12 }, 2024: { [KNOWN]: 13, [MACHINERY]: 13 }, 2025: { [PRODUCTIVE]: 20, [MACHINERY]: 20 } };
    const tags = tagsOf(years);
    expect(withProvenCapex(tags)).toBe(tags);
    years[2020] = { [KNOWN]: 99, [MACHINERY]: 9 };
    expect(capex(years)).toEqual({ 2020: 99, 2021: 10, 2022: 11, 2023: 12, 2024: 13 });
  });
  test('a payment goes before the segment note, which fills the rest', () => {
    const both = (v: number) => ({ [KNOWN]: v, [OTHER_PPE]: v, [SEGMENT]: v });
    expect(capex({ 2021: both(10), 2022: both(11), 2023: { [OTHER_PPE]: 35.4, [SEGMENT]: 32.3 }, 2024: { [SEGMENT]: 40 } })).toEqual({ 2021: 10, 2022: 11, 2023: 35.4, 2024: 40 });
  });
  const row = (start: string, end: string, val: number) => ({ start, end, val, form: '10-Q', filed: '2024-11-01', accn: 'q' });
  const filled = (known: any[], segment: any[]) => {
    const proof = [row('2022-01-01', '2022-12-31', 50), row('2023-01-01', '2023-12-31', 60)];
    return withProvenCapex({ [KNOWN]: { units: { USD: proof.concat(known) } }, [SEGMENT]: { units: { USD: proof.concat(segment) } } })[KNOWN].units.USD.slice(2 + known.length).map((r: any) => [r.start, r.end, r.val]);
  };
  test('a quarter that is the difference of two reported year to dates is not replaced', () => {
    const known = [row('2024-01-01', '2024-03-31', 10), row('2024-01-01', '2024-06-30', 25)];
    expect(filled(known, [row('2024-04-01', '2024-06-30', 19), row('2024-07-01', '2024-09-30', 20)])).toEqual([['2024-07-01', '2024-09-30', 20]]);
    expect(filled(known.slice(1), [row('2024-04-01', '2024-06-30', 19)])).toEqual([['2024-04-01', '2024-06-30', 19]]);
  });
  test('a year to date below an earlier one of the same year is not taken', () => {
    const known = [row('2024-01-01', '2024-06-30', 25)];
    expect(filled(known, [row('2024-01-01', '2024-09-30', 22)])).toEqual([]);
    expect(filled(known, [row('2024-01-01', '2024-09-30', 31)])).toEqual([['2024-01-01', '2024-09-30', 31]]);
  });
  test('a quarter that does not fit into the reported year is not taken', () => {
    const third = [row('2024-07-01', '2024-09-30', 9)];
    expect(filled([row('2024-01-01', '2024-06-30', 25), row('2024-01-01', '2024-12-31', 30)], third)).toEqual([]);
    expect(filled([row('2024-01-01', '2024-12-31', 8)], third)).toEqual([]);
    expect(filled([row('2024-01-01', '2024-06-30', 25), row('2024-01-01', '2024-12-31', 40)], third)).toEqual([['2024-07-01', '2024-09-30', 9]]);
  });
  test('a report read from its instance keeps these tags', () => {
    expect(readTags()[`us-gaap:${FLIGHT}`] && readTags()[`us-gaap:${SEGMENT}`]).toBe(true);
  });
});
