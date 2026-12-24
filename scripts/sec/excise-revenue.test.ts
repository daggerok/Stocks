/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { netOfExcise } from './excise-revenue';
import { parseCompanyFacts } from './companyfacts';
import { buildAnnualRows } from '../update-data';

const EXC = 'RevenueFromContractWithCustomerExcludingAssessedTax';
const INC = 'RevenueFromContractWithCustomerIncludingAssessedTax';
const TAX = 'ExciseAndSalesTaxes';
const COST = 'CostOfGoodsAndServicesSold';

type Report = { year: number; filed?: number; from?: string; to?: string; amounts: Record<string, number> }; // amounts in millions, one filing
const tagsOf = (reports: Report[]): any => {
  const tags: any = {};
  reports.forEach(({ year, filed = year + 1, from = '01-01', to = '12-31', amounts }) => Object.entries(amounts).forEach(([tag, val]) => {
    ((tags[tag] ??= { units: { USD: [] } }).units.USD).push({ start: `${year}-${from}`, end: `${year}-${to}`, val: val * 1e6, form: '10-K', filed: `${filed}-02-10`, accn: `a${filed}` });
  }));
  return tags;
};
const values = (tags: any, tag: string): number[] => tags[tag].units.USD.map((r: any) => r.val / 1e6);
const yearly = (reports: Report[]): Array<number | null> => {
  const tags = tagsOf(reports.map((r) => ({ ...r, amounts: { NetIncomeLoss: 100, ...r.amounts } })));
  return (parseCompanyFacts({ facts: { 'us-gaap': tags } })!.fy.revenue as Array<number | null>).map((v) => (v === null ? null : v / 1e6)); // newest first
};

describe('revenue net of excise taxes', () => {
  // Philip Morris: both tags, one gross tag alone with the excise, then the net one alone
  const pm: Report[] = [
    { year: 2017, amounts: { SalesRevenueNet: 78098, [TAX]: 49350, CostOfGoodsSold: 10432, GrossProfit: 18316 } },
    { year: 2020, amounts: { [INC]: 76047, [EXC]: 28694, [TAX]: 47353, [COST]: 9569, GrossProfit: 19125 } },
    { year: 2021, amounts: { Revenues: 31405, [COST]: 10030, GrossProfit: 21375 } },
  ];
  test('Philip Morris: one definition over the years, in the layer and in the annual rows', () => {
    expect(yearly(pm).filter((v) => v !== null)).toEqual([31405, 28694, 28748]);
    const facts = { facts: { 'us-gaap': tagsOf(pm.map((r) => ({ ...r, amounts: { NetIncomeLoss: 100, ...r.amounts } }))) } };
    expect(buildAnnualRows(facts).map((r) => r.revenue)).toEqual([31405e6, 28694e6, 28748e6]);
  });
  test('Molson Coors: the tags the other way round, a net amount is not reduced again', () => {
    const tags = netOfExcise(tagsOf([
      { year: 2017, filed: 2018, amounts: { SalesRevenueGoodsNet: 11002.8, [TAX]: 2468.7, CostOfGoodsSold: 6217.2, GrossProfit: 4785.6 } },
      { year: 2025, amounts: { [EXC]: 13040.3, [INC]: 11140.8, [TAX]: 1899.5, [COST]: 6800, GrossProfit: 4340.8 } },
    ]));
    expect(values(tags, 'SalesRevenueGoodsNet')).toEqual([11002.8]);
    expect(values(tags, EXC)).toEqual([11140.8]);
    expect(values(tags, INC)).toEqual([11140.8]);
  });
  test('Altria: years without the tagged excise follow cost + gross profit', () => {
    expect(yearly([
      { year: 2019, amounts: { [EXC]: 25110, [TAX]: 5314, [COST]: 7085, GrossProfit: 12711 } },
      { year: 2020, amounts: { [EXC]: 26153, [COST]: 7818, GrossProfit: 13023 } },
    ])).toEqual([20841, 19796]);
  });
  test('a lone gross quarter inside an annual report goes away, the same amount of another filing is put right', () => {
    const tags = netOfExcise(tagsOf([
      { year: 2016, to: '03-31', filed: 2016, amounts: { SalesRevenueNet: 16788, [TAX]: 10705, CostOfGoodsSold: 2096, GrossProfit: 3987 } },
      { year: 2016, amounts: { SalesRevenueNet: 74953, [TAX]: 48268, CostOfGoodsSold: 9391, GrossProfit: 17294 } },
      { year: 2016, to: '03-31', amounts: { SalesRevenueNet: 16788, GrossProfit: 3987 } },
      { year: 2016, from: '10-01', amounts: { SalesRevenueNet: 19189, GrossProfit: 4472 } },
    ]));
    expect(values(tags, 'SalesRevenueNet')).toEqual([6083, 26685, 6083]);
  });
});

describe('nothing changes without a proof', () => {
  const same = (reports: Report[]) => { const tags = tagsOf(reports); expect(netOfExcise(tags)).toBe(tags); };
  test('Inter Parfums: the Excluding tag is a part of the revenue, no excise', () => same([{ year: 2018, amounts: { [INC]: 539, [EXC]: 71.5, [COST]: 200, GrossProfit: 339 } }]));
  test('Liberty Global: two tags with no tagged excise between them', () => same([{ year: 2020, amounts: { [INC]: 11980, [EXC]: 11500 } }]));
  test('Chevron: other income close to the excise', () => same([{ year: 2017, amounts: { Revenues: 141722, [INC]: 134674, [TAX]: 7189, [COST]: 75765 } }]));
  test('Kornit: a cost tagged as the excise, the revenue is cost + gross profit', () => same([{ year: 2017, amounts: { Revenues: 114.1, [INC]: 12.1, [TAX]: 46.5, CostOfRevenue: 60, [COST]: 13.5, GrossProfit: 54.1 } }]));
  test('a surtax of 2% of the sales', () => same([{ year: 2017, amounts: { Revenues: 100, [EXC]: 98, [TAX]: 2 } }]));
  test('a gap larger than the excise explains stays, the proven year is put right', () => {
    const tags = netOfExcise(tagsOf([
      { year: 2019, amounts: { Revenues: 100, [TAX]: 10, [COST]: 40, GrossProfit: 50 } },
      { year: 2020, amounts: { Revenues: 160, [COST]: 67, GrossProfit: 54 } },
    ]));
    expect(values(tags, 'Revenues')).toEqual([90, 160]);
  });
});
