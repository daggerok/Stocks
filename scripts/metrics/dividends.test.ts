/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { type AnnualDps, DIVIDEND_FREQUENCY_KEYS, dividendHistory, dividendIrregular, forwardDividend, payFrequency, regularDividends, splitOneOffs } from './dividends';

/** Calendar-year sums from a list starting at `from`, newest first like market.annualDps; the current partial year 2026 is added */
const years = (from: number, values: number[], partial = 0.5): AnnualDps[] =>
  [{ year: 2026, dps: partial }].concat(values.map((dps, i) => ({ year: from + i, dps })).reverse()).filter((a) => a.dps > 0);

describe('dividend streak and cut', () => {
  test('a steady raiser: the streak counts the yearly increases, no cut', () => {
    // 2016..2025, rising every year: 9 increases (2017..2025 over the year before)
    expect(dividendHistory(years(2016, [1, 1.05, 1.1, 1.16, 1.22, 1.28, 1.35, 1.42, 1.5, 1.58]), '2026-11-07')).toEqual({ dividendStreak: 9, dividendCut10y: false, dividendCut5y: false, dividendCutYearsAgo: null, dividendYearsKnown: 9 });
    // a flat year ends the streak: 2023 = 2022
    expect(dividendHistory(years(2016, [1, 1.05, 1.1, 1.16, 1.22, 1.28, 1.35, 1.35, 1.5, 1.58]), '2026-11-07').dividendStreak).toBe(2);
  });

  test('a real cut fires, a small dip and a suspension behave as written', () => {
    expect(dividendHistory(years(2016, [1, 1.05, 1.1, 0.6, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]), '2026-11-07')).toEqual({ dividendStreak: 5, dividendCut10y: true, dividendCut5y: false, dividendCutYearsAgo: 7, dividendYearsKnown: 9 });
    // a 5% dip (currency of an ADR) is not a cut
    expect(dividendHistory(years(2016, [1, 1, 1, 0.95, 1, 1, 1, 1, 1, 1]), '2026-11-07').dividendCut10y).toBe(false);
    // payments stopped in 2024: a cut, and no streak for a non-payer in the last complete year
    expect(dividendHistory(years(2016, [1, 1, 1, 1, 1, 1, 1, 1, 0, 0], 0), '2026-11-07')).toEqual({ dividendStreak: null, dividendCut10y: true, dividendCut5y: true, dividendCutYearsAgo: 2, dividendYearsKnown: null });
  });

  test('special dividends and shifted payments do not count as cuts', () => {
    // a special dividend in 2020: 2021 goes back to the regular level, compared with 2019 it is an increase
    expect(dividendHistory(years(2016, [1, 1.05, 1.1, 1.15, 3, 1.2, 1.25, 1.3, 1.35, 1.4]), '2026-11-07')).toEqual({ dividendStreak: 9, dividendCut10y: false, dividendCut5y: false, dividendCutYearsAgo: null, dividendYearsKnown: 9 });
    // one December payment slipped into January: 2021 is short (3 of 4), 2022 long (5 of 4), not a cut
    expect(dividendHistory(years(2016, [1, 1, 1, 1, 1, 0.75, 1.25, 1, 1, 1]), '2026-11-07').dividendCut10y).toBe(false);
  });

  test('empty for a stock that never paid, unknown years before the first payment stop the streak', () => {
    expect(dividendHistory([], '2026-11-07')).toEqual({ dividendStreak: null, dividendCut10y: null, dividendCut5y: null, dividendCutYearsAgo: null, dividendYearsKnown: null });
    expect(dividendHistory([{ year: 2026, dps: 0.2 }], '2026-11-07')).toEqual({ dividendStreak: null, dividendCut10y: null, dividendCut5y: null, dividendCutYearsAgo: null, dividendYearsKnown: null }); // the partial year alone
    // 3 years of payments: 5 years cannot be judged, so no data and never "no cut"; a cut inside them is still a cut
    expect(dividendHistory(years(2023, [0.5, 0.6, 0.7]), '2026-11-07')).toEqual({ dividendStreak: 2, dividendCut10y: false, dividendCut5y: null, dividendCutYearsAgo: null, dividendYearsKnown: 2 });
    expect(dividendHistory(years(2022, [1, 0.5, 0.5, 0.5]), '2026-11-07')).toMatchObject({ dividendCut5y: true, dividendCutYearsAgo: 3 });
    // exactly 5 comparable years are enough, 4 are not
    expect(dividendHistory(years(2020, [1, 1, 1, 1, 1, 1]), '2026-11-07').dividendCut5y).toBe(false);
    expect(dividendHistory(years(2021, [1, 1, 1, 1, 1]), '2026-11-07').dividendCut5y).toBeNull();
  });
});

describe('irregular dividend', () => {
  test('a gap year between paying years in the current year and the 5 before it is irregular (FUTU)', () => {
    expect(dividendIrregular([{ year: 2026, dps: 2.6 }, { year: 2024, dps: 2 }], '2026-11-13')).toBe(true); // FUTU: 2024, nothing in 2025, 2026
    expect(dividendIrregular([{ year: 2025, dps: 1 }, { year: 2022, dps: 1 }], '2026-11-13')).toBe(true); // two gap years
  });

  test('regular, yearly, stopped and new payers are not irregular; a gap before the window does not count; no payment is empty', () => {
    expect(dividendIrregular(years(2016, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]), '2026-11-13')).toBe(false); // every year, the current one included
    expect(dividendIrregular(years(2016, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 0), '2026-11-13')).toBe(false); // a yearly payer not yet paid this year
    expect(dividendIrregular(years(2016, [1, 1, 1, 1, 1, 1, 1, 1, 0, 0], 0), '2026-11-13')).toBe(false); // stopped in 2024: a cut, not a gap
    expect(dividendIrregular([{ year: 2026, dps: 0.3 }, { year: 2025, dps: 0.5 }], '2026-11-13')).toBe(false); // just started
    expect(dividendIrregular([{ year: 2026, dps: 1 }, { year: 2025, dps: 1 }, { year: 2019, dps: 1 }], '2026-11-13')).toBe(false); // 2019 is outside 2021..2026
    expect(dividendIrregular([{ year: 2019, dps: 1 }], '2026-11-13')).toBeNull();
    expect(dividendIrregular([], '2026-11-13')).toBeNull();
  });
});

describe('payment frequency', () => {
  const ev = (dates: string[]) => dates.map((date) => ({ date, amount: 0.1 }));
  const monthly = (year: number, n: number, day = 15) => Array.from({ length: n }, (_x, i) => `${year + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  const AS_OF = '2026-11-13', OLD = '2000-01-03';

  test('months, not events: monthly with supplements (MAIN), quarterly with a December special, weekly, semiannual, annual', () => {
    expect(payFrequency(ev(monthly(2025, 22)), AS_OF, OLD)).toEqual({ paymentsPerYear: 12, payFrequency: 'monthly' }); // O
    expect(payFrequency(ev(monthly(2025, 22).concat(['2026-03-20', '2026-06-20', '2026-09-20', '2025-12-20'])), AS_OF, OLD)).toEqual({ paymentsPerYear: 16, payFrequency: 'monthly' }); // MAIN
    expect(payFrequency(ev(['2025-12-15', '2026-03-15', '2026-06-15', '2026-09-15']), AS_OF, OLD).payFrequency).toBe('quarterly');
    expect(payFrequency(ev(['2025-12-15', '2025-12-28', '2026-03-15', '2026-06-15', '2026-09-15']), AS_OF, OLD).payFrequency).toBe('quarterly');
    expect(payFrequency(ev(Array.from({ length: 53 }, (_x, i) => new Date(Date.UTC(2025, 10, 14) + i * 7 * 86400000).toISOString().slice(0, 10))), AS_OF, OLD).payFrequency).toBe('weekly');
    expect([payFrequency(ev(['2026-03-15', '2026-09-15']), AS_OF, OLD).payFrequency, payFrequency(ev(['2026-06-15']), AS_OF, OLD).payFrequency]).toEqual(['semiannual', 'annual']);
  });

  test('young payers, a switch to monthly, no events; the updater publishes both keys', () => {
    expect(payFrequency(ev(['2026-03-15', '2026-09-15']), AS_OF, '2026-01-02')).toEqual({ paymentsPerYear: 2, payFrequency: null }); // too young to tell
    expect(payFrequency(ev(['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01']), AS_OF, '2026-07-01').payFrequency).toBe('monthly'); // the last four in a row
    expect(payFrequency(ev(['2025-12-15', '2026-03-15', '2026-06-15', '2026-08-15', '2026-09-15', '2026-10-15', '2026-11-10']), AS_OF, OLD).payFrequency).toBe('monthly'); // HDV-style switch
    expect(payFrequency([], AS_OF, OLD)).toEqual({ paymentsPerYear: null, payFrequency: null });
    expect(payFrequency(ev(['2020-06-15']), AS_OF, OLD)).toEqual({ paymentsPerYear: null, payFrequency: null });
    expect(DIVIDEND_FREQUENCY_KEYS).toEqual(['paymentsPerYear', 'payFrequency']);
  });
});

describe('forward dividend (Q34 a: the last N regular payments)', () => {
  const AS_OF = '2026-12-08', OLD = '2000-01-03';
  const at = (pairs: Array<[string, number]>) => pairs.map(([date, amount]) => ({ date, amount }));
  const fwd = (pairs: Array<[string, number]>, asOf = AS_OF, first: string | null = OLD) => {
    const r = forwardDividend(at(pairs), asOf, first);
    return [Math.round(r.rate * 10000) / 10000, r.paymentsPerYear, r.payFrequency];
  };

  test('a 5th quarterly payment 363 days back and a 13th monthly one no longer count', () => {
    expect(fwd([['2025-12-10', 0.25], ['2026-03-11', 0.25], ['2026-06-10', 0.25], ['2026-09-10', 0.25], ['2026-12-02', 0.25]])).toEqual([1, 4, 'quarterly']);
    const monthly = Array.from({ length: 12 }, (_x, i): [string, number] => [`${2025 + Math.floor((i + 11) / 12)}-${String(((i + 11) % 12) + 1).padStart(2, '0')}-10`, 0.1]);
    expect(monthly[0][0]).toBe('2025-12-10');
    expect(fwd(monthly.concat([['2026-12-03', 0.1]]))).toEqual([1.2, 12, 'monthly']);
    // NVDA in the feed: 0.01 for years, then 0.25 three times; a new level, not specials
    expect(fwd([['2024-03-05', 0.004], ['2024-06-11', 0.01], ['2024-09-12', 0.01], ['2024-12-05', 0.01], ['2025-03-12', 0.01], ['2025-06-11', 0.01], ['2025-09-11', 0.01], ['2025-12-04', 0.01], ['2026-03-11', 0.01], ['2026-06-04', 0.25], ['2026-09-10', 0.25], ['2026-12-02', 0.25]])).toEqual([0.76, 4, 'quarterly']);
  });

  test('a special is left out (COST 30.00 next to 1.47), two big payments in a row are a new level', () => {
    const cost: Array<[string, number]> = [['2024-04-25', 1.16], ['2024-07-26', 1.16], ['2024-11-01', 1.16], ['2025-02-07', 1.16], ['2025-05-02', 1.3], ['2025-08-01', 1.3], ['2025-10-31', 1.3], ['2026-01-30', 1.3], ['2026-05-01', 1.47], ['2026-07-24', 1.47], ['2026-10-30', 1.47], ['2026-11-24', 30]];
    expect(fwd(cost)).toEqual([5.71, 4, 'quarterly']);
    expect(regularDividends(at(cost)).length).toBe(11);
    // a switch from quarterly 0.25 to yearly 1.20: the first big payment is followed by another, both are regular
    const switched = at([['2022-03-15', 0.25], ['2022-06-15', 0.25], ['2022-09-15', 0.25], ['2022-12-15', 0.25], ['2023-12-15', 1.2], ['2024-12-15', 1.2]]);
    expect(regularDividends(switched).length).toBe(6);
    // CME: the first-quarter regular payment and the yearly variable one share one ex-date; it counts at the usual amount
    const cme: Array<[string, number]> = [['2024-12-09', 1.15], ['2024-12-27', 5.8], ['2025-03-07', 1.25], ['2025-06-09', 1.25], ['2025-09-09', 1.25], ['2025-12-12', 1.25], ['2026-03-10', 7.45], ['2026-06-09', 1.3], ['2026-09-09', 1.3]];
    expect(fwd(cme)).toEqual([5.1, 4, 'quarterly']);
    // a monthly fund's December capital gain on the regular ex-date: the 12th payment at the usual 0.062
    const months = ['2026-01-20', '2026-02-13', '2026-03-13', '2026-04-15', '2026-05-15', '2026-06-15', '2026-07-15', '2026-08-14', '2026-09-15', '2026-10-15', '2026-11-13'];
    expect(fwd(months.map((date): [string, number] => [date, 0.062]).concat([['2026-12-04', 1.221]]))).toEqual([0.744, 12, 'monthly']);
    // fewer than three regular payments before it: nothing is special yet
    expect(regularDividends(at([['2026-01-15', 0.1], ['2026-04-15', 5]])).length).toBe(2);
  });

  test('a cut counts at its new level, a seasonal small payment is not a cut', () => {
    const half: Array<[string, number]> = [['2024-12-15', 0.5], ['2025-03-15', 0.5], ['2025-06-15', 0.5], ['2025-09-15', 0.5], ['2025-12-15', 0.5], ['2026-03-15', 0.5], ['2026-06-15', 0.5], ['2026-09-15', 0.5], ['2026-12-01', 0.25]];
    expect(fwd(half)).toEqual([1, 4, 'quarterly']);
    expect(fwd(half.concat([['2027-03-01', 0.25]]), '2027-03-05')).toEqual([1, 4, 'quarterly']);
    // interim 0.5 and final 1.0 every year: the interim is smaller than the final before it but not than last year's interim
    expect(fwd([['2024-05-15', 1], ['2024-11-15', 0.5], ['2025-05-15', 1], ['2025-11-15', 0.5], ['2026-05-15', 1], ['2026-11-15', 0.5]])).toEqual([1.5, 2, 'semiannual']);
    // FLO: two cuts in a row, 0.248 -> 0.125 -> 0.03; FSK 0.70 -> 0.48, 0.42, 0.44 -> 0.20: four payments at the newest level
    expect(fwd([['2025-02-28', 0.24], ['2025-06-05', 0.248], ['2025-09-05', 0.248], ['2025-11-28', 0.248], ['2026-03-06', 0.248], ['2026-06-12', 0.125], ['2026-09-11', 0.125], ['2026-12-04', 0.03]])).toEqual([0.12, 4, 'quarterly']);
    expect(fwd([['2025-03-19', 0.7], ['2025-06-18', 0.7], ['2025-09-17', 0.7], ['2025-12-03', 0.7], ['2026-03-18', 0.48], ['2026-06-17', 0.42], ['2026-09-16', 0.44], ['2026-12-01', 0.2]])).toEqual([0.8, 4, 'quarterly']);
    // AU: exactly 10% below a year ago (0.9 * 0.8 is 0.7200000000000001 in floats) is not a cut
    expect(fwd([['2025-03-15', 1], ['2025-06-15', 1], ['2025-09-15', 0.8], ['2025-12-15', 1], ['2026-03-15', 1.2], ['2026-06-15', 1.2], ['2026-09-15', 0.72]])).toEqual([4.12, 4, 'quarterly']);
    // BCSF: a small supplemental payment between two regular ones is not a cut
    expect(fwd([['2024-12-31', 0.45], ['2025-03-17', 0.45], ['2025-06-16', 0.45], ['2025-09-16', 0.45], ['2025-12-16', 0.45], ['2025-12-31', 0.15], ['2026-03-16', 0.42], ['2026-06-15', 0.42], ['2026-09-15', 0.42]])).toEqual([1.86, 5, 'quarterly']);
    // BBVA: a growing semiannual payer, the final dividend twice the interim one and above 3x the old median, stays regular
    const bbva: Array<[string, number]> = [['2021-04-27', 0.071], ['2021-10-08', 0.093], ['2022-04-06', 0.261], ['2022-10-07', 0.117], ['2023-04-03', 0.333], ['2023-10-06', 0.169], ['2024-04-08', 0.425], ['2024-10-09', 0.324], ['2025-04-09', 0.458], ['2025-11-06', 0.369], ['2026-04-09', 0.708], ['2026-10-14', 0.417]];
    expect([regularDividends(at(bbva)).length, ...fwd(bbva)]).toEqual([12, 1.125, 2, 'semiannual']);
    // BUD: a yearly payer adds an interim payment; the payment two back is 18 months earlier, so no cut
    expect(fwd([['2023-05-03', 0.824], ['2024-05-03', 0.872], ['2025-05-07', 1.128], ['2026-05-08', 1.174], ['2026-11-20', 0.446]])).toEqual([1.62, 2, 'semiannual']);
    // a raise is not a cut: the sum of the last four
    expect(fwd([['2025-03-15', 0.5], ['2025-06-15', 0.5], ['2025-09-15', 0.5], ['2025-12-15', 0.5], ['2026-03-15', 0.6], ['2026-06-15', 0.6], ['2026-09-15', 0.6], ['2026-11-15', 0.6]])).toEqual([2.4, 4, 'quarterly']);
  });

  test('a large payment of every year counts, a one-off does not (review B-26)', () => {
    const vea: Array<[string, number]> = [['2023-12-18', 0.61], ['2024-03-15', 0.287], ['2024-06-21', 0.461], ['2024-09-20', 0.144], ['2024-12-20', 0.713], ['2025-03-21', 0.242], ['2025-06-20', 0.441], ['2025-09-19', 0.287], ['2025-12-19', 1.04], ['2026-03-20', 0.109], ['2026-06-18', 0.377], ['2026-09-18', 0.178]];
    const vwo: Array<[string, number]> = [['2023-12-18', 0.865], ['2024-03-15', 0.039], ['2024-06-21', 0.17], ['2024-09-20', 0.134], ['2024-12-20', 1.066], ['2025-03-21', 0.047], ['2025-06-20', 0.139], ['2025-09-19', 0.28], ['2025-12-19', 1.033], ['2026-06-18', 0.071], ['2026-09-18', 0.114]];
    const faar: Array<[string, number]> = [['2023-12-15', 0.257], ['2024-03-21', 0.203], ['2024-06-27', 0.235], ['2024-09-26', 0.201], ['2024-12-17', 0.326], ['2025-03-27', 0.153], ['2025-06-26', 0.175], ['2025-09-25', 0.176], ['2025-12-16', 2.649], ['2026-03-26', 0.109], ['2026-06-25', 0.144], ['2026-09-24', 0.137], ['2026-12-11', 3.241]];
    const fbcv: Array<[string, number]> = [['2023-12-15', 0.129], ['2024-03-15', 0.128], ['2024-06-21', 0.148], ['2024-09-20', 0.145], ['2024-12-20', 0.131], ['2025-03-21', 0.14], ['2025-06-20', 0.155], ['2025-09-19', 0.127], ['2025-12-19', 0.629], ['2026-03-20', 0.141], ['2026-06-18', 0.12], ['2026-09-18', 0.115], ['2026-12-18', 4.378]];
    const ori: Array<[string, number]> = [['2024-03-07', 0.265], ['2024-06-07', 0.265], ['2024-09-06', 0.265], ['2024-12-06', 0.265], ['2025-01-03', 2], ['2025-03-10', 0.29], ['2025-06-06', 0.29], ['2025-09-05', 0.29], ['2025-12-05', 0.29], ['2026-01-02', 2.5], ['2026-03-09', 0.315], ['2026-06-05', 0.315], ['2026-09-04', 0.315], ['2026-12-04', 0.315]];
    const alit: Array<[string, number]> = [['2024-12-02', 0.8], ['2025-03-03', 0.8], ['2025-06-02', 0.8], ['2025-09-02', 0.8], ['2025-12-01', 0.8]];
    const DAY = '2026-12-24';
    // FAAR: two large Decembers, the newer one counts in full; ORI: next to the regular ones, a fifth payment
    expect(fwd(faar, DAY)).toEqual([3.631, 4, 'quarterly']);
    expect(fwd(ori, DAY)).toEqual([3.76, 5, 'quarterly']);
    // FBCV: 7 times the large payment of a year ago is a one-off
    expect(fwd(fbcv, DAY)).toEqual([0.5115, 4, 'quarterly']);
    // VEA, VWO: the December of 2025 is 370 days old and the one of 2026 not in the data yet: it stays, and the lower September
    // of VEA caps nothing: its payments are uneven every year
    expect(fwd(vea, DAY)).toEqual([1.704, 4, 'quarterly']);
    expect(fwd(vwo, DAY)).toEqual([1.218, 3, 'quarterly']);
    // the new December takes its place; without one it is out 31 days after its anniversary
    expect(fwd(vea.concat([['2026-12-28', 1.1]]), '2026-12-30')).toEqual([1.764, 4, 'quarterly']);
    expect(fwd(vea, '2027-01-25')).toEqual([0.664, 3, 'quarterly']);
    // ALIT stopped paying a year ago: nothing is held
    expect(fwd(alit, DAY)).toEqual([0, null, null]);
  });

  test('a semiannual payer with a small second payment has no cut, a steady one has', () => {
    const ezu: Array<[string, number]> = [['2023-12-20', 0.351], ['2024-06-11', 1.043], ['2024-12-17', 0.326], ['2025-06-16', 1.218], ['2025-12-16', 0.61], ['2026-06-15', 1.231], ['2026-12-15', 0.035]];
    const iefa: Array<[string, number]> = [['2023-12-20', 0.968], ['2024-06-11', 1.31], ['2024-12-17', 1.13], ['2025-06-16', 1.467], ['2025-12-16', 1.711], ['2026-06-15', 1.578], ['2026-12-15', 0.764]];
    const imvp: Array<[string, number]> = [['2023-12-18', 0.427], ['2024-12-23', 2.186], ['2025-12-22', 1.796], ['2026-06-22', 0.585], ['2026-12-21', 0.01]];
    const qfin: Array<[string, number]> = [['2023-09-15', 0.5], ['2024-04-15', 0.58], ['2024-09-13', 0.6], ['2025-04-23', 0.7], ['2025-09-08', 0.76], ['2026-04-15', 0.78], ['2026-09-08', 0.46]];
    const DAY = '2026-12-24';
    // EZU: a small December every year; IEFA: the large December of 2025 hides the season of one year, not the dip of 2024
    expect(fwd(ezu, DAY)).toEqual([1.266, 2, 'semiannual']);
    expect(fwd(iefa, DAY)).toEqual([2.342, 2, 'semiannual']);
    // IMVP: a yearly payer added a June payment, it has no older level
    expect(fwd(imvp, DAY)).toEqual([0.595, 2, 'semiannual']);
    // QFIN: steady for three years, then lower: a cut, two payments at the new level
    expect(fwd(qfin, DAY)).toEqual([0.92, 2, 'semiannual']);
  });

  test('a quarterly payer with uneven payments has a cut only at a new level, a steady one at once', () => {
    const ibie: Array<[string, number]> = [['2024-04-01', 0.187], ['2024-07-01', 0.479], ['2024-10-01', 0.212], ['2024-12-18', 0.199], ['2025-04-01', 0.265], ['2025-07-01', 0.254], ['2025-10-01', 0.26], ['2025-12-29', 0.283], ['2026-04-01', 0.062], ['2026-07-01', 0.67], ['2026-10-01', 0.1]];
    const tack: Array<[string, number]> = [['2023-12-20', 0.82], ['2024-03-20', 0.85], ['2024-06-20', 0.91], ['2024-09-20', 1.61], ['2024-12-20', 0.93], ['2025-03-20', 0.68], ['2025-06-20', 0.98], ['2025-09-20', 1.02], ['2025-12-29', 0.87], ['2026-03-20', 0.92], ['2026-06-20', 0.131], ['2026-09-20', 0.096]];
    const cag: Array<[string, number]> = [['2024-01-30', 0.35], ['2024-04-29', 0.35], ['2024-07-31', 0.35], ['2024-10-30', 0.35], ['2025-01-29', 0.35], ['2025-04-29', 0.35], ['2025-07-30', 0.35], ['2025-10-30', 0.35], ['2026-01-28', 0.35], ['2026-04-28', 0.35], ['2026-07-30', 0.175], ['2026-10-29', 0.175]];
    const DAY = '2026-12-24';
    // IBIE: a dip in most years, one small payment after a large one is no cut: the sum of the last four
    expect(fwd(ibie, DAY)).toEqual([1.115, 4, 'quarterly']);
    // TACK: uneven too, but two payments below every one of the 3 years before: 3 x 0.131 + 0.096
    expect(fwd(tack, DAY)).toEqual([0.489, 4, 'quarterly']);
    // one payment at the new level is not enough for an uneven payer
    expect(fwd(tack.slice(0, -1), '2026-07-01')).toEqual([2.941, 4, 'quarterly']);
    // CAG: steady, then half: a cut
    expect(fwd(cag, DAY)).toEqual([0.7, 4, 'quarterly']);
  });

  test('irregular, too young or stopped: the regular payments in the exclusive 12 calendar months', () => {
    // 2025-12-08 is the start day of the window and stays out
    expect(fwd([['2025-12-08', 0.4], ['2026-01-15', 0.1], ['2026-02-15', 0.1], ['2026-04-15', 0.1], ['2026-05-15', 0.1], ['2026-07-15', 0.1], ['2026-08-15', 0.1], ['2026-10-15', 0.1]])).toEqual([0.7, 7, 'irregular']);
    expect(fwd([['2026-03-15', 0.2], ['2026-09-15', 0.2]], AS_OF, '2026-01-02')).toEqual([0.4, 2, null]);
    // the last quarterly payment 268 days ago: the window never reaches before the 12 calendar months
    expect(fwd([['2025-03-15', 0.5], ['2025-06-15', 0.5], ['2025-09-15', 0.5], ['2025-12-15', 0.5], ['2026-03-15', 0.5]])).toEqual([1, 2, 'semiannual']);
    expect(fwd([['2024-06-15', 0.5]])).toEqual([0, null, null]);
    expect(fwd([])).toEqual([0, null, null]);
  });
});

describe('one-off dividends', () => {
  const DAY = '2026-12-24';
  const pays = (list: Array<[string, number]>) => list.map(([date, amount]) => ({ date, amount }));
  const flat = (close: number) => [{ date: '2020-01-02', close }];
  const sums = (list: Array<[string, number]>, close: number | null) => {
    const r = splitOneOffs(pays(list), close === null ? [] : flat(close), DAY, '2010-01-04');
    return [r.regular.length, r.payouts.length, Math.round(r.oneOffs.reduce((s, e) => s + e.amount, 0) * 100) / 100];
  };

  test('a special beside regular payments, and the part above the usual amount when it stands in place of one', () => {
    const q = (y: number, amount: number): Array<[string, number]> => [[`${y}-01-30`, amount], [`${y}-04-30`, amount], [`${y}-07-30`, amount], [`${y}-10-30`, amount]];
    expect(sums([...q(2025, 1.3), ...q(2026, 1.47), ['2026-11-24', 30]], 1000)).toEqual([8, 0, 30]); // COST
    const cme: Array<[string, number]> = [['2025-03-07', 1.25], ['2025-06-09', 1.25], ['2025-09-09', 1.25], ['2025-12-12', 1.25], ['2026-03-10', 7.45], ['2026-06-09', 1.3], ['2026-09-09', 1.3], ['2026-12-11', 1.3]];
    expect(sums(cme, 300)).toEqual([8, 0, 6.2]);
    // BKE: a large payment every January is no one-off
    expect(sums([['2024-10-15', 0.35], ['2025-01-15', 2.85], ...q(2025, 0.35).slice(1), ['2026-01-15', 3.35], ...q(2026, 0.35).slice(1)], 40)[2]).toBe(0);
  });

  test('a payout of capital by a payer without regular dividends, only with the closes', () => {
    expect(sums([['2026-03-26', 3.65]], 14)).toEqual([0, 1, 3.65]); // TASK
    expect(sums([['2026-03-26', 3.65]], null)).toEqual([1, 0, 0]);
    expect(sums([['2025-08-18', 3.1], ['2025-12-04', 4.1], ['2026-01-02', 5.1], ['2026-02-18', 6.75], ['2026-03-30', 3.3], ['2026-11-16', 1.5]], 14)).toEqual([0, 6, 23.85]); // NLOP
    expect(sums([['2026-05-04', 0.3]], 14)).toEqual([1, 0, 0]); // the first dividend of a normal size
  });

  test('a large dividend paid once a year is regular, a steady payer whose price fell too; above the price it is not shown', () => {
    expect(sums([['2025-12-08', 0.92], ['2026-11-23', 1.95]], 14)).toEqual([2, 0, 0]); // CHA
    expect(sums([['2025-03-10', 0.5], ['2025-05-19', 0.5], ['2025-08-18', 0.5], ['2025-11-17', 0.5], ['2026-03-09', 0.5], ['2026-05-18', 0.5], ['2026-08-17', 0.5], ['2026-11-16', 0.5]], 6)).toEqual([8, 0, 0]); // IEP
    expect(sums([['2026-11-23', 13.9]], 7)).toEqual([0, 1, 0]);
  });
});
