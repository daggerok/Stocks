/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { ANNUAL_FORMS, column, parseCompanyFacts, SEC_FORMS } from './companyfacts';
import { mergeFacts } from './filings';
import { continuesFrom, hasNoAnnualReport, lineageOf, predecessorCandidates, submitterCiks } from './predecessor';

const row = (start: string | null, end: string, val: number, form: string, filed: string, accn: string) => ({ ...(start ? { start } : {}), end, val, form, filed, accn });
const usd = (list: unknown[]) => ({ units: { USD: list } });
// the old registrant (CIK 34): fiscal years 2024 and 2025 and the first quarter of 2026
const old = (scale = 1) => ({ facts: { 'us-gaap': {
  Revenues: usd([row('2024-01-01', '2024-12-31', 380 * scale, '10-K', '2025-02-15', '0000000034-25-000001'), row('2025-01-01', '2025-12-31', 400 * scale, '10-K', '2026-02-15', '0000000034-26-000001'),
    row('2025-01-01', '2025-06-30', 190 * scale, '10-Q', '2025-08-01', '0000000034-25-000009'), row('2025-04-01', '2025-06-30', 98 * scale, '10-Q', '2025-08-01', '0000000034-25-000009'),
    row('2026-01-01', '2026-03-31', 101 * scale, '10-Q', '2026-05-01', '0000000034-26-000005')]),
  NetIncomeLoss: usd([row('2025-01-01', '2025-12-31', 40 * scale, '10-K', '2026-02-15', '0000000034-26-000001'), row('2025-04-01', '2025-06-30', 9 * scale, '10-Q', '2025-08-01', '0000000034-25-000009'), row('2026-01-01', '2026-03-31', 10 * scale, '10-Q', '2026-05-01', '0000000034-26-000005')]),
  Assets: usd([row(null, '2025-12-31', 900 * scale, '10-K', '2026-02-15', '0000000034-26-000001')]),
} } });
// the successor (CIK 2115): its facts start with the second quarter of 2026, the first report still submitted under the old number
const successor = () => ({ facts: { 'us-gaap': {
  Revenues: usd([row('2026-04-01', '2026-06-30', 102, '10-Q', '2026-08-03', '0000000034-26-000093'), row('2026-01-01', '2026-06-30', 203, '10-Q', '2026-08-03', '0000000034-26-000093'),
    row('2025-04-01', '2025-06-30', 98, '10-Q', '2026-08-03', '0000000034-26-000093'), row('2025-01-01', '2025-06-30', 190, '10-Q', '2026-08-03', '0000000034-26-000093'),
    row('2026-07-01', '2026-09-30', 103, '10-Q', '2026-11-02', '0000002115-26-000020'), row('2026-01-01', '2026-09-30', 306, '10-Q', '2026-11-02', '0000002115-26-000020')]),
  NetIncomeLoss: usd([row('2026-04-01', '2026-06-30', 11, '10-Q', '2026-08-03', '0000000034-26-000093'), row('2025-04-01', '2025-06-30', 9, '10-Q', '2026-08-03', '0000000034-26-000093'),
    row('2026-07-01', '2026-09-30', 12, '10-Q', '2026-11-02', '0000002115-26-000020'), row('2026-01-01', '2026-09-30', 33, '10-Q', '2026-11-02', '0000002115-26-000020')]),
  Assets: usd([row(null, '2025-12-31', 900, '10-Q', '2026-08-03', '0000000034-26-000093'), row(null, '2026-09-30', 950, '10-Q', '2026-11-02', '0000002115-26-000020')]),
  // a prospectus filed by an agent is not a periodic report
  Liabilities: usd([row(null, '2026-06-30', 500, '424B2', '2026-09-25', '0001193125-26-401391')]),
} } });

describe('sec predecessor: a registrant that continues another one under a new CIK', () => {
  test('candidates: the submitter of the first reports of a registrant without an annual report, the published CIK when the ticker moved; none asked twice', () => {
    expect(hasNoAnnualReport(successor(), ANNUAL_FORMS)).toBe(true);
    expect(hasNoAnnualReport(old(), ANNUAL_FORMS)).toBe(false);
    expect(submitterCiks(successor(), 2115, SEC_FORMS)).toEqual([34]);
    expect(predecessorCandidates(successor(), 2115, 2115, lineageOf(null), SEC_FORMS, ANNUAL_FORMS)).toEqual([34]);
    expect(predecessorCandidates(successor(), 2115, 2115, lineageOf({ predecessors: [34] }), SEC_FORMS, ANNUAL_FORMS)).toEqual([]);
    expect(predecessorCandidates(successor(), 2115, 2115, lineageOf({ rejected: [34] }), SEC_FORMS, ANNUAL_FORMS)).toEqual([]);
    // a registrant with annual reports of its own asks nobody, unless the feed published the ticker under another CIK
    expect(predecessorCandidates(old(), 34, 34, lineageOf(null), SEC_FORMS, ANNUAL_FORMS)).toEqual([]);
    expect(predecessorCandidates(old(), 34, 7, lineageOf(null), SEC_FORMS, ANNUAL_FORMS)).toEqual([7]);
    expect(lineageOf({ predecessors: [34, 'x'], rejected: null })).toEqual({ predecessors: [34], rejected: [] });
  });

  test('continuesFrom: the periods both report agree; another company (a reused ticker, a parent) does not continue', () => {
    expect(continuesFrom(successor(), old())).toBe(true);
    expect(continuesFrom(successor(), old(3))).toBe(false); // the same periods, other amounts
    expect(continuesFrom(successor(), { facts: { 'us-gaap': { Revenues: usd([row('2019-01-01', '2019-12-31', 5, '10-K', '2020-02-15', 'x')]) } } })).toBe(false); // nothing shared
    expect(continuesFrom(successor(), {})).toBe(false);
  });

  test('with the predecessor facts under its own the successor has its fiscal years, every quarter and a TTM again', () => {
    const alone = parseCompanyFacts(successor());
    expect(alone ? [alone.fy.end.length, alone.ttm.netIncome] : null).toEqual([0, null]);
    const sec = parseCompanyFacts(mergeFacts(old(), successor()));
    if (!sec) throw new Error('no SEC layer');
    expect(sec.fy.end).toEqual(['2025-12-31', '2024-12-31']);
    expect(sec.quarters.end.slice(0, 3)).toEqual(['2026-09-30', '2026-06-30', '2026-03-31']);
    expect(column(sec.quarters, 'netIncome').slice(0, 3)).toEqual([12, 11, 10]);
    expect(sec.ttm.basis).toBe('fy2025+ytd-q3');
  });
});
