/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { column, fiscalYearOf, latestFiled, parseCompanyFacts, shareScale, usualSize, withShareScale, type SecFundamentals } from './companyfacts';
import { FY_TTM_ONLY } from './tags';

// A slice of Apple's companyfacts (CIK 0000320193, real values): fiscal year 2025 ends 2025-09-27, 10-Q income lines carry
// the 3-month and the year-to-date facts, the cash flow statement only the year-to-date ones
const K = (start: string, end: string, val: number, filed = '2025-10-31', form = '10-K') => ({ start, end, val, form, filed });
const Q = (start: string, end: string, val: number, filed: string) => ({ start, end, val, form: '10-Q', filed });
const I = (end: string, val: number, filed = '2025-10-31', form = '10-K') => ({ end, val, form, filed });
const FY24 = ['2023-10-01', '2024-09-28'] as const;
const FY25 = ['2024-09-29', '2025-09-27'] as const;
const Q1 = '2024-12-28', H1 = '2025-03-29', M9 = '2025-06-28';
const FILED = { q1: '2025-01-31', h1: '2025-05-02', m9: '2025-08-01', next: '2026-01-30' };
const NEXT_Q1 = ['2025-09-28', '2025-12-27'] as const;

function apple(): any {
  const usd = (list: unknown[]) => ({ units: { USD: list } });
  return {
    facts: {
      'us-gaap': {
        RevenueFromContractWithCustomerExcludingAssessedTax: usd([
          K(...FY24, 383000000000, '2024-11-01'), // an earlier value of FY2024, restated by the next filing
          K(...FY24, 391035000000, '2025-10-31'),
          K(...FY25, 416161000000),
          Q(FY25[0], Q1, 124300000000, FILED.q1),
          Q(FY25[0], H1, 219659000000, FILED.h1), Q('2024-12-29', H1, 95359000000, FILED.h1),
          Q(FY25[0], M9, 313695000000, FILED.m9), Q('2025-03-30', M9, 94036000000, FILED.m9),
          Q(...NEXT_Q1, 143756000000, FILED.next), Q(FY25[0], Q1, 124300000000, FILED.next),
        ]),
        NetIncomeLoss: usd([
          K(...FY24, 93736000000), K(...FY25, 112010000000),
          Q(FY25[0], Q1, 36330000000, FILED.q1),
          Q(FY25[0], H1, 61110000000, FILED.h1), Q('2024-12-29', H1, 24780000000, FILED.h1),
          Q(FY25[0], M9, 84544000000, FILED.m9), Q('2025-03-30', M9, 23434000000, FILED.m9),
          Q(...NEXT_Q1, 42097000000, FILED.next),
        ]),
        NetCashProvidedByUsedInOperatingActivities: usd([
          K(...FY24, 118254000000), K(...FY25, 111482000000),
          Q(FY25[0], Q1, 29935000000, FILED.q1), Q(FY25[0], H1, 53887000000, FILED.h1), Q(FY25[0], M9, 81754000000, FILED.m9),
          Q(...NEXT_Q1, 53925000000, FILED.next),
        ]),
        EarningsPerShareDiluted: { units: { 'USD/shares': [K(...FY24, 6.08), K(...FY25, 7.46), Q(FY25[0], Q1, 2.4, FILED.q1), Q(...NEXT_Q1, 2.84, FILED.next)] } },
        WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [K(...FY24, 15408095000), K(...FY25, 15004697000), Q(...NEXT_Q1, 14810356000, FILED.next)] } },
        Assets: usd([I('2025-09-27', 359241000000), I('2025-12-27', 379297000000, FILED.next, '10-Q')]),
        Liabilities: usd([I('2025-09-27', 285508000000), I('2025-12-27', 291107000000, FILED.next, '10-Q')]),
        StockholdersEquity: usd([I('2025-09-27', 73733000000), I('2025-12-27', 88190000000, FILED.next, '10-Q')]),
        // a 20-F style fact and a non-SEC form are ignored
        GrossProfit: usd([{ start: FY25[0], end: FY25[1], val: 1, form: '8-K', filed: '2025-10-31' }]),
      },
    },
  };
}

describe('sec companyfacts', () => {
  test('Apple FY2025 matches the 10-K: revenue 416.2B, NI 112.0B, diluted EPS 7.46, diluted shares 15.00B, CFO 111.5B; restatements take the latest filing', () => {
    const sec = parseCompanyFacts(apple());
    if (!sec) throw new Error('no SEC layer');
    const i = sec.fy.end.indexOf('2025-09-27');
    expect([sec.fy.fiscalYear[i], sec.fy.period[i], sec.fy.start[i]]).toEqual([2025, 'FY', '2024-09-29']);
    expect(column(sec.fy, 'revenue')[i]).toBe(416161000000);
    expect(column(sec.fy, 'netIncome')[i]).toBe(112010000000);
    expect(column(sec.fy, 'epsDiluted')[i]).toBe(7.46);
    expect(column(sec.fy, 'sharesDiluted')[i]).toBe(15004697000);
    expect(column(sec.fy, 'cfo')[i]).toBe(111482000000);
    expect(column(sec.fy, 'revenue')[sec.fy.end.indexOf('2024-09-28')]).toBe(391035000000); // the 2025 filing restated 383.0B
    expect(column(sec.fy, 'grossProfit')[i]).toBeNull(); // an 8-K fact is not a period value
    expect(sec.units.revenue).toBe('USD');
    expect(sec.units.epsDiluted).toBe('USD/shares');
  });

  test('usualSize: the median amount of a tag without signs and zeros', () => {
    expect(usualSize([-5, 0, 7000, 6].map((val) => ({ val })))).toBe(6);
    expect(usualSize([{ val: 0 }])).toBe(0);
  });

  test('latestFiled: a filing 1000 or 1000000 times off two earlier ones does not replace them, any other restatement does', () => {
    const at = (vals: number[], unit = 'USD', others: number[] = []) => {
      const facts = vals.map((val, i) => ({ val, filed: `202${i}-02-01` }));
      return latestFiled(facts, unit, [...facts, ...others.map((val) => ({ val }))]).val;
    };
    expect(at([1620000, 1620000, 1620000, 1620000000000])).toBe(1620000); // INVE
    expect(at([159613000, 159613000, 159613000000])).toBe(159613000); // IPAR
    expect(at([159613000, 159613000, 159613])).toBe(159613000); // too small as well
    expect(at([-4200000, -4200000, -4200000000])).toBe(-4200000);
    expect(at([383000000, 383000000, 391035000])).toBe(391035000); // a usual restatement
    expect(at([1000, 1000, 100000])).toBe(100000); // 100 times is no scale a filer types in
    expect(at([5000, 5000, -5000000])).toBe(-5000000);
    expect(at([5000, 5000, 0])).toBe(0);
    expect(at([5000, 5000000])).toBe(5000000); // one earlier filing proves nothing
    expect(at([5000, 5000, 5000000])).toBe(5000);
    expect(at([5000, 5000, 5000000, 5000000])).toBe(5000000); // as many filings carry it
    expect(at([5000, 5000, 5100, 5000000])).toBe(5000); // the amount of the latest filing without its error, not another one
    expect(at([178517, 178517, 178517, 178517000], 'USD', [194673000, 99000000, 84399557, 0, 113000000])).toBe(178517000); // BGSF: a correction
    const later = [{ val: 11900000, filed: '2024-02-21' }];
    const lease = [12036, 12036, 12036000].map((val, i) => ({ val, filed: `202${i + 1}-02-17` }));
    const before = [11585, 11000, 12500, 9800].map((val) => ({ val, filed: '2021-02-17' }));
    expect(latestFiled(lease, 'USD', [...lease, ...before, ...later]).val).toBe(12036000); // CDE: later filings keep the corrected size
    expect(latestFiled(lease, 'USD', [...lease, ...before]).val).toBe(12036); // the last filing so far: every fact of the tag counts
    const goodwill = [59588, 59588, 59588000].map((val, i) => ({ val, filed: `202${i + 1}-02-17` }));
    const usual = [55193000, 29142000, 32545000].map((val) => ({ val, filed: '2020-02-17' }));
    expect(latestFiled(goodwill, 'USD', [...goodwill, ...usual, { val: 59588, filed: '2024-05-09' }]).val).toBe(59588000); // BGSF: mistyped again later
    expect(at([57000, 57000, 57354000], 'USD', [])).toBe(57354000); // TVTX: 0.6% beyond the scale
    expect(at([-5665000, -5665000, -5714459000], 'USD', [])).toBe(-5714459000); // BANC: a restatement 1009 times larger
    expect(at([5000000, 5000000, 5000], 'shares')).toBe(5000); // a reverse split
    expect(at([0.005, 0.005, 5], 'USD/shares')).toBe(5);
    const oneFiling = [{ val: 7000, filed: '2024-02-01' }, { val: 7000, filed: '2024-02-01' }, { val: 7000000, filed: '2025-02-01' }];
    expect(latestFiled(oneFiling, 'USD', oneFiling).val).toBe(7000000); // one filing that repeats its value is one witness
  });

  test('a scale error of one filing changes neither a flow nor a balance line, nor the filing date of the period', () => {
    const facts = apple();
    const gaap = facts.facts['us-gaap'];
    const clean = parseCompanyFacts(apple());
    gaap.NetIncomeLoss.units.USD.push(K(...FY25, 112010000000, '2026-10-30'), K(...FY25, 112010000000000000, '2027-04-29', '10-K/A'));
    gaap.Assets.units.USD.push(I('2025-09-27', 359241000000, '2026-01-30', '10-Q'), I('2025-09-27', 359241000000000, '2026-05-01', '10-Q'));
    const sec = parseCompanyFacts(facts);
    if (!sec || !clean) throw new Error('no SEC layer');
    expect(column(sec.fy, 'netIncome')).toEqual(column(clean.fy, 'netIncome'));
    expect(column(sec.fy, 'assets')).toEqual(column(clean.fy, 'assets'));
    expect(sec.ttm.netIncome).toBe(clean.ttm.netIncome);
    expect(sec.fy.filed[0]).toBe('2027-04-29');
  });

  test('quarters: 3-month facts, year-to-date differences, Q4 = FY - 9M; the four quarters sum to the fiscal year', () => {
    const sec = parseCompanyFacts(apple());
    if (!sec) throw new Error('no SEC layer');
    const q = (end: string, key: string) => column(sec.quarters, key)[sec.quarters.end.indexOf(end)];
    expect(sec.quarters.period.slice(0, 5)).toEqual(['Q1', 'Q4', 'Q3', 'Q2', 'Q1']);
    expect(sec.quarters.fiscalYear.slice(0, 5)).toEqual([2026, 2025, 2025, 2025, 2025]);
    expect([q(Q1, 'revenue'), q(H1, 'revenue'), q(M9, 'revenue'), q('2025-09-27', 'revenue')]).toEqual([124300000000, 95359000000, 94036000000, 102466000000]);
    expect([q(Q1, 'cfo'), q(H1, 'cfo'), q(M9, 'cfo'), q('2025-09-27', 'cfo')]).toEqual([29935000000, 23952000000, 27867000000, 29728000000]); // cash flow from YTD only
    const ni = [Q1, H1, M9, '2025-09-27'].map((e) => q(e, 'netIncome') as number);
    expect(ni.reduce((s, v) => s + v, 0)).toBe(112010000000);
    expect(q('2025-09-27', 'epsDiluted')).toBeNull(); // a per-share Q4 is not derived
    expect(sec.checks.quarterSum).toEqual({ ok: true, diffPct: 0 });
  });

  // Tractor Supply FY2025 (CIK 0000916365, real values): the 10-K tags the year again with the dates of the fourth quarter
  const TSCO = ['2024-12-29', '2025-12-27'] as const;
  const tsco = (nineMonths: unknown[], q4 = 1096087000) => ({
    facts: { 'us-gaap': { NetIncomeLoss: { units: { USD: [K(...TSCO, 1096087000, '2026-02-19'), K('2025-09-28', TSCO[1], q4, '2026-02-19'), ...nineMonths] } } } },
  });
  const tscoYtd = [
    Q(TSCO[0], '2025-03-29', 179369000, '2025-05-01'),
    Q(TSCO[0], '2025-06-28', 609412000, '2025-07-31'), Q('2025-03-30', '2025-06-28', 430043000, '2025-07-31'),
    Q(TSCO[0], '2025-09-27', 868680000, '2025-10-30'), Q('2025-06-29', '2025-09-27', 259268000, '2025-10-30'),
  ];

  test('the amount of the year tagged as the fourth quarter (Tractor Supply 2025) is not the quarter: Q4 = FY - 9M', () => {
    const sec = parseCompanyFacts(tsco(tscoYtd));
    expect(sec?.quarters.end).toEqual(['2025-12-27', '2025-09-27', '2025-06-28', '2025-03-29']);
    expect(sec?.quarters.netIncome).toEqual([227407000, 259268000, 430043000, 179369000]);
    expect(sec?.fy.netIncome).toEqual([1096087000]);
    expect(sec?.ttm.netIncome).toBe(1096087000);
  });

  test('the same without year-to-date facts of nine months: the three quarters are the nine months', () => {
    const sec = parseCompanyFacts(tsco(tscoYtd.filter((f) => f.start !== TSCO[0] || f.end === '2025-03-29')));
    expect(sec?.quarters.netIncome).toEqual([227407000, 259268000, 430043000, 179369000]);
  });

  test('a fourth quarter equal to the year stays when the first nine months are empty or nobody reports them', () => {
    const empty = tscoYtd.map((f) => ({ ...f, val: 0 }));
    expect(parseCompanyFacts(tsco(empty))?.quarters.netIncome).toEqual([1096087000, 0, 0, 0]);
    expect(parseCompanyFacts(tsco([]))?.quarters.netIncome[0]).toBe(1096087000);
  });

  test('a fourth quarter close to the year and not equal to it stays as reported', () => {
    expect(parseCompanyFacts(tsco(tscoYtd, 1096086000))?.quarters.netIncome[0]).toBe(1096086000);
  });

  test('TTM = last fiscal year + current year-to-date - the same year-to-date a year earlier; balance lines of the last quarter', () => {
    const sec = parseCompanyFacts(apple());
    if (!sec) throw new Error('no SEC layer');
    expect([sec.ttm.end, sec.ttm.period, sec.ttm.fiscalYear]).toEqual(['2025-12-27', 'TTM', 2026]);
    expect(sec.ttm.revenue).toBe(416161000000 + 143756000000 - 124300000000);
    expect(sec.ttm.netIncome).toBe(112010000000 + 42097000000 - 36330000000);
    expect(sec.ttm.cfo).toBe(111482000000 + 53925000000 - 29935000000);
    expect(sec.ttm.epsDiluted).toBe(7.9); // 7.46 + 2.84 - 2.40
    expect(sec.ttm.sharesDiluted).toBe(14810356000);
    expect(sec.ttm.assets).toBe(379297000000);
    expect(sec.checks.balance).toEqual({ ok: true, diffPct: 0 });
  });

  test('a split after the filing date restates share counts and per-share values; no us-gaap facts give null', () => {
    const facts = apple();
    facts.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares.push(K('2019-09-29', '2020-09-26', 4474590000, '2020-10-30'));
    facts.facts['us-gaap'].EarningsPerShareDiluted.units['USD/shares'].push(K('2019-09-29', '2020-09-26', 13.0, '2020-08-01')); // filed before the 4:1 split
    facts.facts['us-gaap'].NetIncomeLoss.units.USD.push(K('2019-09-29', '2020-09-26', 57411000000, '2020-10-30'));
    const sec = parseCompanyFacts(facts, { splits: [{ date: '2020-08-31', ratio: 4 }] });
    if (!sec) throw new Error('no SEC layer');
    const i = sec.fy.end.indexOf('2020-09-26');
    expect(column(sec.fy, 'sharesDiluted')[i]).toBe(4474590000); // filed after the split: already restated
    expect(column(sec.fy, 'epsDiluted')[i]).toBe(3.25);
    expect(parseCompanyFacts({ facts: { 'ifrs-full': {} } })).toBeNull();
    expect(parseCompanyFacts(null as unknown as Record<string, unknown>)).toBeNull();
  });

  test('fiscal year label by end date: a 52/53-week year ending in early January belongs to the year before', () => {
    expect(fiscalYearOf('2025-09-27')).toBe(2025);
    expect(fiscalYearOf('2023-01-01')).toBe(2022);
    expect(fiscalYearOf('2023-01-31')).toBe(2023);
  });
});

// A slice of TSM's companyfacts (CIK 0001046179, real values of the 20-F filed 2025-04-17): ifrs-full in TWD plus a USD
// convenience translation of the latest year, no quarterly XBRL
const F = (start: string | null, end: string, val: number, filed = '2025-04-17', form = '20-F') => (start ? { start, end, val, form, filed } : { end, val, form, filed });
const Y22 = ['2022-01-01', '2022-12-31'] as const;
const Y23 = ['2023-01-01', '2023-12-31'] as const;
const Y24 = ['2024-01-01', '2024-12-31'] as const;

function tsm(): any {
  const twd = (list: unknown[], usd?: unknown) => ({ units: usd ? { TWD: list, USD: [usd] } : { TWD: list } });
  return {
    facts: {
      'ifrs-full': {
        Revenue: twd([F(...Y22, 2263891300000), F(...Y23, 2161735800000), F(...Y24, 2894307700000)], F(...Y24, 88268000000)),
        ProfitLossAttributableToOwnersOfParent: twd([F(...Y22, 992923400000), F(...Y23, 851740000000), F(...Y24, 1158380200000)], F(...Y24, 35327200000)),
        ProfitLoss: twd([F(...Y23, 851027700000), F(...Y24, 1157523900000)]), // includes minorities: the parent's line wins
        CashFlowsFromUsedInOperatingActivities: twd([F(...Y23, 1241967300000), F(...Y24, 1826177100000)]),
        PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities: twd([F(...Y23, 949816800000), F(...Y24, 956006500000)]),
        Assets: twd([F(null, Y23[1], 5532196600000), F(null, Y24[1], 6691764700000)], F(null, Y24[1], 204079400000)),
        EquityAttributableToOwnersOfParent: twd([F(null, Y23[1], 3429522400000), F(null, Y24[1], 4244266500000)]),
        DilutedEarningsLossPerShare: { units: { 'TWD/shares': [F(...Y23, 32.85), F(...Y24, 44.67)], 'USD/shares': [F(...Y24, 1.36)] } },
        AdjustedWeightedAverageShares: { units: { shares: [F(...Y23, 25929300000), F(...Y24, 25929700000)] } },
        // no Borrowings total: debt = long-term + current portion + bonds (non-current and current)
        LongtermBorrowings: twd([F(null, Y24[1], 31824400000)]),
        CurrentPortionOfLongtermBorrowings: twd([F(null, Y24[1], 59857900000)]),
        NoncurrentPortionOfNoncurrentBondsIssued: twd([F(null, Y24[1], 926604500000)]),
        CurrentBondsIssuedAndCurrentPortionOfNoncurrentBondsIssued: twd([F(null, Y24[1], 57148000000)]),
      },
    },
  };
}

describe('sec companyfacts: ifrs-full and 20-F (plan 1.3)', () => {
  test('ifrs-full mapping: TSM FY2024 in TWD from the 20-F, the USD convenience translation is not the reporting currency', () => {
    const sec = parseCompanyFacts(tsm());
    if (!sec) throw new Error('no SEC layer');
    expect([sec.currency, sec.taxonomy, sec.annualForm]).toEqual(['TWD', 'ifrs-full', '20-F']);
    expect(sec.fy.end).toEqual(['2024-12-31', '2023-12-31', '2022-12-31']);
    expect(column(sec.fy, 'revenue')).toEqual([2894307700000, 2161735800000, 2263891300000]);
    expect(column(sec.fy, 'netIncome')[0]).toBe(1158380200000);
    expect([column(sec.fy, 'cfo')[0], column(sec.fy, 'capex')[0], column(sec.fy, 'epsDiluted')[0], column(sec.fy, 'sharesDiluted')[0]]).toEqual([1826177100000, 956006500000, 44.67, 25929700000]);
    expect([column(sec.fy, 'assets')[0], column(sec.fy, 'equity')[0]]).toEqual([6691764700000, 4244266500000]);
    expect(column(sec.fy, 'debt')[0]).toBe(31824400000 + 59857900000 + 926604500000 + 57148000000);
    expect([sec.units.revenue, sec.units.epsDiluted, sec.units.sharesDiluted]).toEqual(['TWD', 'TWD/shares', 'shares']);
  });

  test('ttmIsAnnual: an issuer without quarterly XBRL gets TTM = the last fiscal year; a 10-K and 10-Q filer does not', () => {
    const sec = parseCompanyFacts(tsm());
    if (!sec) throw new Error('no SEC layer');
    expect([sec.ttmIsAnnual, sec.ttm.basis, sec.ttm.end, sec.quarters.end.length]).toEqual([true, 'fy', '2024-12-31', 0]);
    expect([sec.ttm.revenue, sec.ttm.netIncome, sec.ttm.assets]).toEqual([2894307700000, 1158380200000, 6691764700000]);
    const us = parseCompanyFacts(apple());
    expect([us?.ttmIsAnnual, us?.currency, us?.taxonomy, us?.annualForm]).toEqual([false, 'USD', 'us-gaap', '10-K']);
  });

  test('us-gaap and ifrs-full join into one series (Toyota moved to IFRS in FY2021); a shared period takes the latest filed (N27)', () => {
    // real values (JPY): us-gaap 20-F up to FY2020 (year to 2020-03-31), ifrs-full from the 20-F filed 2021-06-24, which restated FY2020
    const jpy = (list: unknown[]) => ({ units: { JPY: list } });
    const facts = {
      facts: {
        'us-gaap': { NetIncomeLoss: jpy([F('2018-04-01', '2019-03-31', 1882873000000, '2019-06-21'), F('2019-04-01', '2020-03-31', 2076183000000, '2020-06-24')]) },
        'ifrs-full': {
          ProfitLossAttributableToOwnersOfParent: jpy([F('2019-04-01', '2020-03-31', 2036140000000, '2021-06-24'), F('2020-04-01', '2021-03-31', 2245261000000, '2021-06-24'), F('2021-04-01', '2022-03-31', 2850110000000, '2022-06-23')]),
          Revenue: jpy([F('2020-04-01', '2021-03-31', 27214594000000, '2021-06-24'), F('2021-04-01', '2022-03-31', 31379507000000, '2022-06-23')]),
        },
      },
    };
    const sec = parseCompanyFacts(facts);
    if (!sec) throw new Error('no SEC layer');
    expect([sec.currency, sec.taxonomy, sec.ttmIsAnnual]).toEqual(['JPY', 'ifrs-full', true]);
    expect(sec.fy.end).toEqual(['2022-03-31', '2021-03-31', '2020-03-31', '2019-03-31']);
    // FY2020: the IFRS restatement filed 2021-06-24 wins over the US GAAP value filed 2020-06-24 (owner answer N27)
    expect(column(sec.fy, 'netIncome')).toEqual([2850110000000, 2245261000000, 2036140000000, 1882873000000]);
    // a tie on the filing date keeps us-gaap
    (facts.facts['ifrs-full'].ProfitLossAttributableToOwnersOfParent.units.JPY[0] as { filed: string }).filed = '2020-06-24';
    expect(column(parseCompanyFacts(facts)?.fy, 'netIncome')[2]).toBe(2076183000000);
    expect(parseCompanyFacts(facts, { taxonomies: ['us-gaap'] })?.fy.end).toEqual(['2020-03-31', '2019-03-31']);
  });
});

describe('sec companyfacts: debt-free issuers (N13)', () => {
  test('no debt tag in any filing: debt 0 at every period; a debt tag at another date or a debt-only tag keeps null', () => {
    const free = parseCompanyFacts(apple()); // the sample tags no debt line at all
    expect([free?.ttm.debt, column(free?.fy, 'debt')]).toEqual([0, [0, 0]]);
    const some = apple();
    some.facts['us-gaap'].LongTermDebtNoncurrent = { units: { USD: [I('2025-09-27', 78328000000)] } };
    const withDebt = parseCompanyFacts(some);
    expect([withDebt?.ttm.debt, column(withDebt?.fy, 'debt')]).toEqual([null, [78328000000, null]]); // the 10-Q date has no debt fact
    const evidence = apple();
    evidence.facts['us-gaap'].DebtInstrumentFaceAmount = { units: { USD: [I('2025-09-27', 1000000000)] } };
    expect(parseCompanyFacts(evidence)?.ttm.debt).toBeNull();
    // a debt line tagged 0, or debt that ended more than 3 years before the last fiscal year end, is no debt today (Arista: notes
    // repaid in 2014); the old period keeps its own value
    const old = apple();
    old.facts['us-gaap'].LongTermDebtNoncurrent = { units: { USD: [I('2014-06-30', 0, '2014-08-01', '10-Q')] } };
    old.facts['us-gaap'].LongTermDebtCurrent = { units: { USD: [I('2013-12-31', 98793000, '2014-03-01')] } };
    expect(parseCompanyFacts(old)?.ttm.debt).toBe(0);
  });
});

describe('sec companyfacts: total revenue tag', () => {
  test('RegulatedAndUnregulatedOperatingRevenue (NextEra) wins over the contract revenue note; a company without it keeps its tag', () => {
    const usd = (list: unknown[]) => ({ units: { USD: list } });
    const nee = { facts: { 'us-gaap': {
      RegulatedAndUnregulatedOperatingRevenue: usd([K(...FY25, 27410000000), K(...FY24, 24750000000)]),
      RevenueFromContractWithCustomerExcludingAssessedTax: usd([K(...FY25, 25800000000)]), // the contract note only, no 2024 value
    } } };
    const secNee = parseCompanyFacts(nee);
    if (!secNee) throw new Error('no SEC layer');
    expect(column(secNee.fy, 'revenue')[secNee.fy.end.indexOf('2025-09-27')]).toBe(27410000000);
    expect(column(secNee.fy, 'revenue')[secNee.fy.end.indexOf('2024-09-28')]).toBe(24750000000);
    const other = { facts: { 'us-gaap': { RevenueFromContractWithCustomerExcludingAssessedTax: usd([K(...FY25, 25800000000)]) } } };
    const secOther = parseCompanyFacts(other);
    if (!secOther) throw new Error('no SEC layer');
    expect(column(secOther.fy, 'revenue')[secOther.fy.end.indexOf('2025-09-27')]).toBe(25800000000);
  });
});

describe('sec companyfacts: valuation inputs (audit 2026-12-05, F5 F6)', () => {
  const usd = (list: unknown[]) => ({ units: { USD: list } });
  const withTags = (extra: Record<string, unknown>) => {
    const facts = apple();
    Object.assign(facts.facts['us-gaap'], extra);
    return facts;
  };
  const fy25 = (sec: ReturnType<typeof parseCompanyFacts>, key: string) => column(sec?.fy, key)[(sec?.fy.end ?? []).indexOf('2025-09-27')];

  test('Apple share-based compensation and tax withheld on vested shares; no issuance tag stays null, never 0', () => {
    const sec = parseCompanyFacts(withTags({
      ShareBasedCompensation: usd([K(...FY24, 11688000000), K(...FY25, 12863000000)]),
      PaymentsRelatedToTaxWithholdingForShareBasedCompensation: usd([K(...FY25, 5960000000)]),
    }));
    expect(fy25(sec, 'sbc')).toBe(12863000000);
    expect(column(sec?.fy, 'sbc')[(sec?.fy.end ?? []).indexOf('2024-09-28')]).toBe(11688000000);
    expect(fy25(sec, 'sbcTaxWithheld')).toBe(5960000000);
    expect(fy25(sec, 'stockIssued')).toBeNull();
    expect(sec?.ttm.stockIssued).toBeNull();
  });

  test('operating lease liability from its two parts, the total tag wins when also given; finance leases the same', () => {
    const parts = {
      OperatingLeaseLiabilityCurrent: usd([I('2025-09-27', 1579000000)]),
      OperatingLeaseLiabilityNoncurrent: usd([I('2025-09-27', 10911000000)]),
      FinanceLeaseLiabilityCurrent: usd([I('2025-09-27', 538000000)]),
      FinanceLeaseLiabilityNoncurrent: usd([I('2025-09-27', 692000000)]),
    };
    const sec = parseCompanyFacts(withTags(parts));
    expect(fy25(sec, 'operatingLeaseLiability')).toBe(12490000000);
    expect(fy25(sec, 'financeLeaseLiability')).toBe(1230000000);
    const total = parseCompanyFacts(withTags({ ...parts, OperatingLeaseLiability: usd([I('2025-09-27', 12490000000)]) }));
    expect(fy25(total, 'operatingLeaseLiability')).toBe(12490000000);
    const oneSide = parseCompanyFacts(withTags({ OperatingLeaseLiabilityNoncurrent: usd([I('2025-09-27', 700)]) }));
    expect(fy25(oneSide, 'operatingLeaseLiability')).toBe(700); // a missing part counts 0
  });

  test('double-count guard: debt from LongTermDebtAndCapitalLeaseObligations already holds the finance leases', () => {
    const only = parseCompanyFacts(withTags({
      LongTermDebtAndCapitalLeaseObligations: usd([I('2025-09-27', 500)]),
      FinanceLeaseLiability: usd([I('2025-09-27', 80)]),
    }));
    expect([fy25(only, 'financeLeaseLiability'), fy25(only, 'debt')]).toEqual([0, 500]);
    const both = parseCompanyFacts(withTags({
      LongTermDebtAndCapitalLeaseObligations: usd([I('2025-09-27', 500)]),
      LongTermDebtNoncurrent: usd([I('2025-09-27', 420)]),
      FinanceLeaseLiability: usd([I('2025-09-27', 80)]),
    }));
    expect([fy25(both, 'financeLeaseLiability'), fy25(both, 'debt')]).toEqual([80, 420]);
    // both tags with the same value (GOOG 2024: bonds only, finance leases 1,677M outside): the leases are kept
    const same = parseCompanyFacts(withTags({
      LongTermDebtAndCapitalLeaseObligations: usd([I('2025-09-27', 500)]),
      LongTermDebtNoncurrent: usd([I('2025-09-27', 500)]),
      FinanceLeaseLiability: usd([I('2025-09-27', 80)]),
    }));
    expect([fy25(same, 'financeLeaseLiability'), fy25(same, 'debt')]).toEqual([80, 500]);
  });

  test('the 13 new keys are in fy, ttm and units and absent from quarters; existing fields do not move', () => {
    const base = parseCompanyFacts(apple());
    const sec = parseCompanyFacts(withTags({ ShareBasedCompensation: usd([K(...FY25, 12863000000), Q(...NEXT_Q1, 3000000000, FILED.next)]) }));
    if (!sec || !base) throw new Error('no SEC layer');
    FY_TTM_ONLY.forEach((k) => {
      expect(k in sec.fy).toBe(true);
      expect(k in sec.ttm).toBe(true);
      expect(k in sec.units).toBe(true);
      expect(k in sec.quarters).toBe(false);
    });
    expect(FY_TTM_ONLY.length).toBe(13);
    expect(sec.fy.end).toEqual(base.fy.end);
    expect(sec.quarters.end).toEqual(base.quarters.end);
    expect(column(sec.quarters, 'revenue')).toEqual(column(base.quarters, 'revenue'));
    expect(sec.ttm.revenue).toBe(base.ttm.revenue);
  });

  test('a late filing of a new tag does not change the filed column of existing periods', () => {
    const base = parseCompanyFacts(apple());
    const late = parseCompanyFacts(withTags({ ShareBasedCompensation: usd([K(...FY25, 12863000000, '2026-06-01'), Q(...NEXT_Q1, 3000000000, '2026-06-01')]) }));
    expect(late?.fy.filed).toEqual(base?.fy.filed);
    expect(late?.quarters.filed).toEqual(base?.quarters.filed);
    expect(late?.ttm.filed).toEqual(base?.ttm.filed);
  });

  test('IFRS: lease liabilities from current + noncurrent (NVO 2025, DKK millions), share-based payments', () => {
    const dkk = (list: unknown[]) => ({ units: { DKK: list } });
    const facts = { facts: { 'ifrs-full': {
      Revenue: dkk([F(...Y24, 309064000000)]),
      ProfitLossAttributableToOwnersOfParent: dkk([F(...Y24, 100987000000)]),
      CurrentLeaseLiabilities: dkk([F(null, Y24[1], 1336000000)]),
      NoncurrentLeaseLiabilities: dkk([F(null, Y24[1], 7236000000)]),
      AdjustmentsForSharebasedPayments: dkk([F(...Y24, 1435000000)]),
    } } };
    const sec = parseCompanyFacts(facts);
    expect(column(sec?.fy, 'financeLeaseLiability')[0]).toBe(8572000000);
    expect(column(sec?.fy, 'sbc')[0]).toBe(1435000000);
  });
});

// Feed stability (sectors plan step 5): one small sample per class of failure found in the feed, each a generic rule
describe('sec companyfacts: feed stability', () => {
  const usd = (list: unknown[]) => ({ units: { USD: list } });
  const layer = (gaap: Record<string, unknown>) => {
    const sec = parseCompanyFacts({ facts: { 'us-gaap': gaap } });
    if (!sec) throw new Error('no SEC layer');
    return sec;
  };
  const quarter = (sec: ReturnType<typeof layer>, end: string, key: string) => column(sec.quarters, key)[sec.quarters.end.indexOf(end)];
  // calendar 2025 with its four quarters, then two quarters of 2026: `value` per quarter, 3-month and year-to-date facts
  const year = (y: number, value: number, upTo = 4, filedYear = y) => {
    const ends = [`${y}-03-31`, `${y}-06-30`, `${y}-09-30`, `${y}-12-31`];
    const starts = [`${y}-01-01`, `${y}-04-01`, `${y}-07-01`, `${y}-10-01`];
    const filed = [`${filedYear}-05-01`, `${filedYear}-08-01`, `${filedYear}-11-01`, `${filedYear + 1}-02-15`];
    const rows: unknown[] = [];
    for (let i = 0; i < upTo; i += 1) {
      if (i === 3) { rows.push(K(starts[0], ends[3], value * 4, filed[3])); continue; }
      rows.push(Q(starts[0], ends[i], value * (i + 1), filed[i]));
      if (i > 0) rows.push(Q(starts[i], ends[i], value, filed[i]));
    }
    return rows;
  };

  test('cash equivalents are the cash only when they equal the total of the cash flow statement (IPAR since 2023), not when they are a part of it (HOV)', () => {
    const facts = apple();
    const gaap = facts.facts['us-gaap'];
    const at = (val: number) => ({ units: { USD: [I(FY25[1], val)] } });
    const cash = () => column(parseCompanyFacts(facts)!.fy, 'cash')[0];
    ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'CashCashEquivalentsAndShortTermInvestments'].forEach((tag) => delete gaap[tag]);
    const total = 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations';
    gaap.CashEquivalentsAtCarryingValue = at(12000000);
    expect(cash()).toBeNull(); // no total to compare with
    gaap[total] = at(338682000);
    expect(cash()).toBeNull();
    gaap[total] = at(158091000);
    gaap.CashEquivalentsAtCarryingValue = at(158091000);
    expect(cash()).toBe(158091000);
    gaap.CashAndCashEquivalentsAtCarryingValue = at(125000000);
    expect(cash()).toBe(125000000);
  });

  test('a trailing twelve months of a 10-Q is not a fiscal year (Amazon cash flows); nor a 12-month period that overlaps the fiscal years', () => {
    const rolling = ['2025-03-31', '2025-06-30', '2025-09-30'].map((end, i) => Q(`2024-0${4 + 3 * i}-01`, end, 500 + i, `2025-0${5 + 3 * i}-01`));
    const sec = layer({
      NetIncomeLoss: usd([...year(2024, 10), ...year(2025, 20), ...year(2026, 30, 2)]),
      NetCashProvidedByUsedInOperatingActivities: usd([K('2024-01-01', '2024-12-31', 400, '2025-02-15'), K('2025-01-01', '2025-12-31', 480, '2026-02-15'), Q('2025-01-01', '2025-03-31', 100, '2025-05-01'), Q('2025-01-01', '2025-06-30', 210, '2025-08-01'), Q('2025-01-01', '2025-09-30', 330, '2025-11-01'), ...rolling]),
      // an acquired business reported for its own year inside the 10-K
      Revenues: usd([K('2024-01-01', '2024-12-31', 1000, '2025-02-15'), K('2025-01-01', '2025-12-31', 1100, '2026-02-15'), K('2024-07-01', '2025-06-30', 77, '2026-02-15')]),
    });
    expect(sec.fy.end).toEqual(['2025-12-31', '2024-12-31']);
    expect(sec.quarters.end).toEqual(['2026-06-30', '2026-03-31', '2025-12-31', '2025-09-30', '2025-06-30', '2025-03-31', '2024-12-31', '2024-09-30', '2024-06-30', '2024-03-31']);
    expect(sec.quarters.period.slice(0, 6)).toEqual(['Q2', 'Q1', 'Q4', 'Q3', 'Q2', 'Q1']);
    expect(column(sec.quarters, 'cfo').slice(2, 6)).toEqual([150, 120, 110, 100]);
    expect(sec.ttm.basis).toBe('fy2025+ytd-q2');
    expect(sec.ttm.netIncome).toBe(80 + 60 - 40);
  });

  test('one quarter end under two dates (calendar dates in the 10-K table, 52/53-week dates in the 10-Q) is one quarter', () => {
    const weeks = (value: number) => [K('2025-01-01', '2025-12-31', value * 4, '2026-02-15'), Q('2025-01-01', '2025-03-29', value, '2025-05-01'), Q('2025-03-30', '2025-06-28', value, '2025-08-01'), Q('2025-01-01', '2025-06-28', value * 2, '2025-08-01'), Q('2025-06-29', '2025-09-27', value, '2025-11-01'), Q('2025-01-01', '2025-09-27', value * 3, '2025-11-01')];
    const sec = layer({
      Revenues: usd(weeks(100)),
      OperatingIncomeLoss: usd(weeks(20)),
      // the 10-K repeats the quarters of the year on calendar dates, for this line only
      NetIncomeLoss: usd([K('2025-01-01', '2025-12-31', 40, '2026-02-15'), K('2025-01-01', '2025-03-31', 10, '2026-02-15'), K('2025-04-01', '2025-06-30', 11, '2026-02-15'), K('2025-07-01', '2025-09-30', 12, '2026-02-15')]),
    });
    expect(sec.quarters.end).toEqual(['2025-12-31', '2025-09-27', '2025-06-28', '2025-03-29']);
    expect(column(sec.quarters, 'netIncome')).toEqual([7, 12, 11, 10]);
    expect(column(sec.quarters, 'revenue')).toEqual([100, 100, 100, 100]);
  });

  test('net income of a filer that tags only the line after preferred dividends (Booking); the parent line wins, noncontrolling interests last', () => {
    const common = layer({ Revenues: usd(year(2025, 100)), NetIncomeLossAvailableToCommonStockholdersBasic: usd(year(2025, 9)) });
    expect(column(common.quarters, 'netIncome')).toEqual([9, 9, 9, 9]);
    expect(column(common.fy, 'netIncome')).toEqual([36]);
    const all = layer({ Revenues: usd(year(2025, 100)), NetIncomeLoss: usd(year(2025, 10)), NetIncomeLossAvailableToCommonStockholdersBasic: usd(year(2025, 9)), ProfitLoss: usd(year(2025, 12)) });
    expect(column(all.fy, 'netIncome')).toEqual([40]);
    const noParentLine = layer({ Revenues: usd(year(2025, 100)), NetIncomeLossAvailableToCommonStockholdersBasic: usd(year(2025, 9)), ProfitLoss: usd(year(2025, 12)) });
    expect(column(noParentLine.fy, 'netIncome')).toEqual([36]);
  });

  test('total revenue beside its contract part (American Tower), rental income alone (Camden); a later filing wins over a larger older amount', () => {
    const reit = layer({ Revenues: usd(year(2025, 2800)), RevenueFromContractWithCustomerExcludingAssessedTax: usd(year(2025, 200)), NetIncomeLoss: usd(year(2025, 800)) });
    expect(column(reit.quarters, 'revenue')).toEqual([2800, 2800, 2800, 2800]);
    expect(reit.ttm.revenue).toBe(11200);
    const rental = layer({ OperatingLeaseLeaseIncome: usd(year(2025, 380)), RevenueFromContractWithCustomerExcludingAssessedTax: usd(year(2025, 4)), NetIncomeLoss: usd(year(2025, 100)) });
    expect(column(rental.fy, 'revenue')).toEqual([1520]);
    // a bank (Fifth Third: lease income 85M, interest income about 9B): its lease income is never its revenue
    const bank = layer({ OperatingLeaseLeaseIncome: usd(year(2025, 21)), InterestAndDividendIncomeOperating: usd(year(2025, 2300)), NetIncomeLoss: usd(year(2025, 550)) });
    expect([bank.ttm.revenue, column(bank.fy, 'revenue')[0], column(bank.quarters, 'revenue')[0]]).toEqual([null, null, null]);
    const bankWithTotal = layer({ RevenuesNetOfInterestExpense: usd(year(2025, 2200)), OperatingLeaseLeaseIncome: usd(year(2025, 21)), InterestAndDividendIncomeOperating: usd(year(2025, 2300)), NetIncomeLoss: usd(year(2025, 550)) });
    expect(column(bankWithTotal.fy, 'revenue')).toEqual([8800]);
    // 2024 was reported as 1000 under the old tag, then restated to 900 (a sold business) under the new one
    const restated = layer({ SalesRevenueNet: usd([K('2024-01-01', '2024-12-31', 1000, '2025-02-15')]), RevenueFromContractWithCustomerExcludingAssessedTax: usd([K('2024-01-01', '2024-12-31', 900, '2026-02-15'), K('2025-01-01', '2025-12-31', 950, '2026-02-15')]) });
    expect(column(restated.fy, 'revenue')).toEqual([950, 900]);
  });

  test('inside one filing the Revenues total wins over a larger other tag (Mastercard 2018, 2019) only when the newest annual period carries Revenues and the total is at least a quarter of the other amount', () => {
    const fy = (sec: ReturnType<typeof layer>, end: string) => column(sec.fy, 'revenue')[sec.fy.end.indexOf(end)];
    const total = (v2024: number) => usd([K('2024-01-01', '2024-12-31', v2024, '2026-02-15'), K('2025-01-01', '2025-12-31', 110, '2026-02-15')]);
    const contract = usd([K('2024-01-01', '2024-12-31', 150, '2026-02-15'), K('2025-01-01', '2025-12-31', 110, '2026-02-15')]);
    const withTotal = layer({ Revenues: total(100), RevenueFromContractWithCustomerExcludingAssessedTax: contract });
    expect(fy(withTotal, '2024-12-31')).toBe(100);
    const oldTotal = layer({ Revenues: usd([K('2024-01-01', '2024-12-31', 100, '2026-02-15')]), RevenueFromContractWithCustomerExcludingAssessedTax: contract });
    expect(fy(oldTotal, '2024-12-31')).toBe(150);
    // a total under a quarter of the other amount is a part, whichever tag is read first (General Electric 2016: 2.6B beside 30.3B)
    const part = layer({ Revenues: total(30), SalesRevenueNet: usd([K('2024-01-01', '2024-12-31', 150, '2026-02-15')]) });
    expect(fy(part, '2024-12-31')).toBe(150);
    const partFirst = layer({ Revenues: total(30), RevenueFromContractWithCustomerExcludingAssessedTax: usd([K('2024-01-01', '2024-12-31', 150, '2026-02-15')]) });
    expect(fy(partFirst, '2024-12-31')).toBe(150);
    // exactly a quarter still wins
    const atFloor = layer({ Revenues: total(40), SalesRevenueNet: usd([K('2024-01-01', '2024-12-31', 160, '2026-02-15')]) });
    expect(fy(atFloor, '2024-12-31')).toBe(40);
  });

  test('a foreign filer in its own currency (FinVolution, 20-F in CNY): a Revenues value 1000 times too small in the same filing is a scale error and loses', () => {
    const cny = (list: unknown[]) => ({ units: { CNY: list } });
    const F = (y: number, val: number) => K(`${y}-01-01`, `${y}-12-31`, val, '2026-04-29', '20-F');
    const sec = layer({
      Revenues: cny([F(2023, 12547445), F(2024, 13065824), F(2025, 13569483)]),
      RevenueFromContractWithCustomerExcludingAssessedTax: cny([F(2023, 12547445000), F(2024, 13065824000), F(2025, 13569483000)]),
    });
    expect([sec.currency, sec.annualForm]).toEqual(['CNY', '20-F']);
    expect(sec.fy.end).toEqual(['2025-12-31', '2024-12-31', '2023-12-31']);
    expect(column(sec.fy, 'revenue')).toEqual([13569483000, 13065824000, 12547445000]);
  });

  test('the Revenues total wins in quarterly filings too, so four quarters add up to the year (ConocoPhillips 2020); a part in the quarterly table of a 10-K does not (General Electric 2016)', () => {
    // the other tag is larger in the first quarter only: 130 beside 100
    const other = year(2025, 90).map((r: any) => (r.end === '2025-03-31' ? { ...r, val: 130 } : r));
    const sec = layer({ Revenues: usd(year(2025, 100)), RevenueFromContractWithCustomerExcludingAssessedTax: usd(other) });
    expect(column(sec.quarters, 'revenue')).toEqual([100, 100, 100, 100]);
    expect(column(sec.fy, 'revenue')).toEqual([400]);
    // the fourth quarter in the table of the 10-K: 9 under Revenues beside 95 under SalesRevenueNet
    const table = layer({ Revenues: usd([...year(2025, 100), K('2025-10-01', '2025-12-31', 9, '2026-02-15')]), SalesRevenueNet: usd([K('2025-10-01', '2025-12-31', 95, '2026-02-15')]) });
    expect(table.quarters.end).toEqual(['2025-12-31', '2025-09-30', '2025-06-30', '2025-03-31']);
    expect(quarter(table, '2025-12-31', 'revenue')).toBe(95);
    expect(column(table.fy, 'revenue')).toEqual([400]);
  });

  test('a registrant before its first annual report (a spin-off): fiscal years start with its year-to-date facts, Q1 = half year - Q2', () => {
    const sec = layer({
      Revenues: usd([Q('2026-04-01', '2026-06-30', 110, '2026-08-05'), Q('2026-01-01', '2026-06-30', 210, '2026-08-05'), Q('2026-07-01', '2026-09-30', 120, '2026-10-28'), Q('2026-01-01', '2026-09-30', 330, '2026-10-28')]),
      NetIncomeLoss: usd([Q('2026-04-01', '2026-06-30', 11, '2026-08-05'), Q('2026-07-01', '2026-09-30', 12, '2026-10-28'), Q('2026-01-01', '2026-09-30', 33, '2026-10-28')]),
    });
    expect(sec.fy.end).toEqual([]);
    expect(sec.quarters.end).toEqual(['2026-09-30', '2026-06-30', '2026-03-31']);
    expect(sec.quarters.period).toEqual(['Q3', 'Q2', 'Q1']);
    expect(column(sec.quarters, 'revenue')).toEqual([120, 110, 100]);
    expect(column(sec.quarters, 'netIncome')).toEqual([12, 11, 10]); // nine months - Q3 - Q2
    expect(sec.ttm.netIncome).toBeNull(); // three quarters are not a year
  });

  test('a quarter whose own 10-Q is not in the facts is rebuilt from the next report: year-to-date minus its 3 months', () => {
    const rows = (value: number) => [K('2025-01-01', '2025-12-31', value * 4, '2026-02-15'), Q('2026-01-01', '2026-03-31', value, '2026-05-01'), Q('2026-07-01', '2026-09-30', value + 2, '2026-11-01'), Q('2026-01-01', '2026-09-30', value * 3 + 3, '2026-11-01')];
    const sec = layer({ Revenues: usd(rows(100)), NetIncomeLoss: usd(rows(10)) });
    expect(sec.quarters.end.slice(0, 3)).toEqual(['2026-09-30', '2026-06-30', '2026-03-31']);
    expect(column(sec.quarters, 'netIncome').slice(0, 3)).toEqual([12, 11, 10]);
    expect(sec.quarters.start[1]).toBe('2026-04-01');
  });

  test('a stub after a fiscal year change (FedEx: May years, June 2026 alone, then calendar quarters): the quarter is its 3 months, TTM the four quarters', () => {
    const may = (value: number) => [
      K('2024-06-01', '2025-05-31', value * 4, '2025-07-20'), K('2025-06-01', '2026-05-31', value * 4, '2026-07-20'),
      Q('2025-06-01', '2025-08-31', value, '2025-09-18'), Q('2025-06-01', '2025-11-30', value * 2, '2025-12-18'), Q('2025-09-01', '2025-11-30', value, '2025-12-18'),
      Q('2025-06-01', '2026-02-28', value * 3, '2026-03-19'), Q('2025-12-01', '2026-02-28', value, '2026-03-19'),
      // the first report on the new calendar: the stub month, the quarter, both together, and last year recast
      Q('2026-06-01', '2026-06-30', value * 5, '2026-10-28'), Q('2026-07-01', '2026-09-30', value + 1, '2026-10-28'), Q('2026-06-01', '2026-09-30', value * 6 + 1, '2026-10-28'),
      Q('2025-06-01', '2025-06-30', 1, '2026-10-28'), Q('2025-07-01', '2025-09-30', value - 1, '2026-10-28'), Q('2025-06-01', '2025-09-30', value, '2026-10-28'),
    ];
    const sec = layer({ Revenues: usd(may(100)), NetIncomeLoss: usd(may(10)), NetCashProvidedByUsedInOperatingActivities: usd(may(20).filter((r: any) => r.start.slice(5) === '06-01')) });
    expect(sec.quarters.end.slice(0, 5)).toEqual(['2026-09-30', '2026-05-31', '2026-02-28', '2025-11-30', '2025-08-31']);
    expect(sec.quarters.start[0]).toBe('2026-07-01');
    expect(column(sec.quarters, 'netIncome').slice(0, 5)).toEqual([11, 10, 10, 10, 10]);
    expect(column(sec.quarters, 'cfo')[0]).toBe(121 - 100); // four months as reported minus the stub month
    expect(sec.ttm.basis).toBe('4q');
    expect([sec.ttm.end, sec.ttm.netIncome, sec.ttm.revenue]).toEqual(['2026-09-30', 41, 401]);
  });

  test('the first year after a fiscal year change (Ferguson: July years, five months, calendar 2026): new quarters from the new start, the rest of the old year is no quarter', () => {
    const rows = (value: number) => [
      K('2024-08-01', '2025-07-31', value * 4, '2025-09-25'),
      Q('2025-02-01', '2025-04-30', value, '2025-06-05'), Q('2024-08-01', '2025-04-30', value * 3, '2025-06-05'),
      Q('2025-08-01', '2025-10-31', value, '2025-12-05'),
      { start: '2025-08-01', end: '2025-12-31', val: value * 1.5, form: '10-KT', filed: '2026-02-25' },
      Q('2026-01-01', '2026-03-31', value + 1, '2026-05-05'),
      Q('2026-04-01', '2026-06-30', value + 2, '2026-08-05'), Q('2026-01-01', '2026-06-30', value * 2 + 3, '2026-08-05'),
      // last year recast to the calendar, inside the old fiscal year
      Q('2025-01-01', '2025-03-31', value - 1, '2026-05-05'), Q('2025-04-01', '2025-06-30', value - 2, '2026-08-05'), Q('2025-01-01', '2025-06-30', value * 2 - 3, '2026-08-05'),
    ];
    const sec = layer({ Revenues: usd(rows(100)), NetIncomeLoss: usd(rows(10)), OperatingIncomeLoss: usd(rows(20)) });
    expect(sec.quarters.end).toEqual(['2026-06-30', '2026-03-31', '2025-10-31', '2025-07-31', '2025-04-30']);
    expect(sec.quarters.period).toEqual(['Q2', 'Q1', 'Q1', 'Q4', 'Q3']);
    expect(column(sec.quarters, 'netIncome')).toEqual([12, 11, 10, 10, 10]);
    expect(sec.ttm.netIncome).toBeNull(); // two quarters of the new calendar and a hole before them: no trailing year yet
  });
});

describe('sec companyfacts: share counts typed in millions or thousands', () => {
  // Demo Corp (made up): 711.1 million diluted shares, typed as 711.1 from fiscal 2025 on, the way McDonald's files since 2021
  function demo(): any {
    const usd = (list: unknown[]) => ({ units: { USD: list } });
    return {
      facts: {
        'us-gaap': {
          Revenues: usd([K(...FY24, 30000000000), K(...FY25, 31000000000)]),
          NetIncomeLoss: usd([K(...FY24, 7400000000), K(...FY25, 8000000000)]),
          EarningsPerShareDiluted: { units: { 'USD/shares': [K(...FY24, 10.29), K(...FY25, 11.25)] } },
          WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [K(...FY24, 719100000), K(...FY25, 711.1)] } },
          Assets: usd([I('2025-09-27', 50000000000)]),
        },
      },
    };
  }

  test('Demo: the count typed in millions becomes shares in the fiscal years and the TTM, the count in shares stays', () => {
    const sec = parseCompanyFacts(demo());
    if (!sec) throw new Error('no SEC layer');
    expect(sec.fy.end).toEqual(['2025-09-27', '2024-09-28']);
    expect(column(sec.fy, 'sharesDiluted')).toEqual([711000000, 719100000]);
    expect(sec.ttm.sharesDiluted).toBe(711000000);
  });

  test('shareScale: how many times |net income / EPS| is the count, null when the EPS cannot tell', () => {
    expect(shareScale(8000000000, 11.25, 711)).toBe(1e6);
    expect(shareScale(-24615000, -2.47, 9961)).toBe(1e3);
    expect(shareScale(8000000000, 11.25, 711100000)).toBe(1);
    expect(shareScale(14125000, 3.95, 3587229000)).toBe(1e-3);
    expect(shareScale(8000000000, 11.25, 7111)).toBe(null); // 100 times off: no scale a filer types in
    expect([shareScale(null, 11.25, 711), shareScale(8000000000, null, 711), shareScale(0, 11.25, 711), shareScale(8000000000, 0, 711), shareScale(8000000000, 11.25, null)]).toEqual([null, null, null, null, null]);
  });

  test('withShareScale: quarters in thousands, a TTM without its own EPS takes the scale of its quarter, a second pass changes nothing', () => {
    const layer = {
      currency: 'USD', units: {}, checks: { balance: null, grossProfit: null, quarterSum: null },
      fy: { end: ['2025-12-31'], netIncome: [-119700000], epsDiluted: [-43.49], sharesDiluted: [2753] },
      quarters: { end: ['2026-09-30', '2026-06-30', '2025-12-31'], netIncome: [678500000, -24615000, -9000000], epsDiluted: [19.27, -2.47, null], sharesDiluted: [35209, 9961, null] },
      ttm: { end: '2026-09-30', netIncome: 507300000, epsDiluted: 6.34, sharesDiluted: 35209 },
    } as unknown as SecFundamentals;
    const out = withShareScale(layer);
    expect(column(out.quarters, 'sharesDiluted')).toEqual([35209000, 9961000, null]);
    expect(column(out.fy, 'sharesDiluted')).toEqual([2753000]);
    expect(out.ttm.sharesDiluted).toBe(35209000);
    expect(withShareScale(out)).toBe(out);
    expect(column(layer.quarters, 'sharesDiluted')).toEqual([35209, 9961, null]); // the input is not changed
  });

  type Row = [end: string, netIncome: number | null, eps: number | null, shares: number | null];
  /** a layer with these quarters (newest first), its TTM count copied from the newest quarter */
  const quartersOf = (rows: Row[], ttm: { netIncome: number; epsDiluted: number | null } = { netIncome: 0, epsDiluted: null }): SecFundamentals => ({
    currency: 'USD', units: {}, checks: { balance: null, grossProfit: null, quarterSum: null }, fy: { end: [] },
    quarters: { end: rows.map((r) => r[0]), netIncome: rows.map((r) => r[1]), epsDiluted: rows.map((r) => r[2]), sharesDiluted: rows.map((r) => r[3]) },
    ttm: { end: rows[0][0], ...ttm, sharesDiluted: rows[0][3] },
  } as unknown as SecFundamentals);
  const counts = (sec: SecFundamentals) => column(withShareScale(sec).quarters, 'sharesDiluted');

  test('withShareScale: a count 1000 times too many goes down by its EPS, the TTM with it (F&M Bank)', () => {
    const sec = quartersOf([
      ['2026-09-30', 2643000, 0.74, 3587229000], ['2026-06-30', 5369000, 1.5, 3584485000], ['2025-12-31', 2888000, null, null],
      ['2024-09-30', 792000, 0.23, 3519182], ['2024-06-30', 3015000, 0.86, 3517122],
    ], { netIncome: 14125000, epsDiluted: 3.95 });
    const out = withShareScale(sec);
    expect(column(out.quarters, 'sharesDiluted')).toEqual([3587229, 3584485, null, 3519182, 3517122]);
    expect(out.ttm.sharesDiluted).toBe(3587229);
    expect(withShareScale(out)).toBe(out);
  });

  test('withShareScale: without an EPS the proven counts next to it decide (Horace Mann)', () => {
    expect(counts(quartersOf([['2018-03-31', 16000000, 0.38, 41600000], ['2017-09-30', 26551000, null, 41575000000], ['2017-03-31', 15318000, 0.37, 41342000]]))).toEqual([41600000, 41575000, 41342000]);
    // nobody proves a count within 400 days: it stays
    expect(counts(quartersOf([['2020-03-31', 16000000, null, 41600000000], ['2017-03-31', 15318000, 0.37, 41342000]]))).toEqual([41600000000, 41342000]);
  });

  test('withShareScale: a count and an EPS mistyped together are restated by the nearby counts, the TTM too (Taboola)', () => {
    const sec = quartersOf([
      ['2026-09-30', 18365000, 60, 285802613000], ['2026-06-30', 4317000, 0.01, 291392907000], ['2026-03-31', 59066000, 0.2, 288764244], ['2025-03-31', -8750000, -0.03, 341960999],
    ], { netIncome: 131883000, epsDiluted: 300.13 });
    expect(counts(sec)).toEqual([285802613, 291392907, 288764244, 341960999]);
    expect(withShareScale(sec).ttm.sharesDiluted).toBe(285802613);
  });

  test('withShareScale: a right count next to a mistyped EPS or net income stays (BioCryst)', () => {
    const rows: Row[] = [['2020-06-30', -30000000, -0.2, 150000000], ['2019-12-31', -108900000, -940, 115600000], ['2019-06-30', -33000000, -0.3, 110100000]];
    expect(withShareScale(quartersOf(rows))).toEqual(quartersOf(rows));
    const bank: Row[] = [['2021-06-30', 3220000, 0.93, 3413305], ['2021-03-31', 3801, 1.11, 3433192], ['2020-09-30', 2206000, 0.65, 3404378]];
    expect(withShareScale(quartersOf(bank))).toEqual(quartersOf(bank));
  });

  test('withShareScale: a real split, a share class, an IPO and a wiped out company keep their counts', () => {
    const same = (rows: Row[]) => { const sec = quartersOf(rows); expect(withShareScale(sec)).toBe(sec); };
    // 50 for 1, not restated by the caller
    same([['2024-06-30', 1300000000, 0.95, 1370000000], ['2024-03-31', 350000000, null, 1370000000], ['2023-12-31', 280000000, 10.2, 27400000]]);
    // a small class next to the count of the company, no EPS anywhere (Molson Coors A)
    same([['2026-06-30', 400000000, null, 2563000], ['2026-03-31', 380000000, null, 2563034], ['2025-12-31', 300000000, null, 213000000]]);
    // founders' shares before the listing
    same([['2021-06-30', -9000000, -0.09, 100000000], ['2021-03-31', -8000000, -0.08, 100000000], ['2020-12-31', -500000, null, 100000]]);
    // the EPS fits no scale but is nearer to the reported count than to the restated one
    same([['2025-12-31', -30074000, -3376, 2922], ['2024-12-31', -69005000, -8317392, 6], ['2023-12-31', -98501000, -12380952, 6]]);
  });
});

describe('sec companyfacts: a half-year report without a first quarter', () => {
  const F = (start: string, end: string, val: number, form: string, filed: string) => ({ start, end, val, form, filed });
  const flows = (y24: number, y25: number, h25: number, h26: number | null) => ({ units: { EUR: [
    F('2024-01-01', '2024-12-31', y24, '20-F', '2025-03-13'), F('2025-01-01', '2025-12-31', y25, '20-F', '2026-03-12'),
    ...(h26 === null ? [] : [F('2025-01-01', '2025-06-30', h25, '6-K', '2026-07-28'), F('2026-01-01', '2026-06-30', h26, '6-K', '2026-07-28')]),
  ] } });
  const demo = (cfoHalf: number | null) => ({ facts: { 'ifrs-full': {
    Revenue: flows(1000, 1100, 500, 580), ProfitLossAttributableToOwnersOfParent: flows(100, 120, 50, 65), CashFlowsFromUsedInOperatingActivities: flows(150, 160, 70, cfoHalf),
    Assets: { units: { EUR: [{ end: '2025-12-31', val: 5000, form: '20-F', filed: '2026-03-12' }, { end: '2026-06-30', val: 5200, form: '6-K', filed: '2026-07-28' }] } },
  } } });

  test('the TTM is the last fiscal year + this half year - the half year before, the balance is of the half year', () => {
    const sec = parseCompanyFacts(demo(90));
    expect([sec?.ttm.end, sec?.ttm.basis, sec?.ttmIsAnnual, sec?.quarters.end.length]).toEqual(['2026-06-30', 'fy2025+ytd-q2', false, 0]);
    expect([sec?.ttm.revenue, sec?.ttm.netIncome, sec?.ttm.cfo, sec?.ttm.assets]).toEqual([1180, 135, 180, 5200]);
  });

  test('a half year that misses a flow of the fiscal year (no cash flow statement) keeps the fiscal year', () => {
    const sec = parseCompanyFacts(demo(null));
    expect([sec?.ttm.end, sec?.ttm.basis, sec?.ttm.revenue, sec?.ttm.cfo]).toEqual(['2025-12-31', 'fy', 1100, 160]);
  });
});
