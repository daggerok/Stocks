/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { parseCompanyFacts } from './companyfacts';
import { withoutMisdatedQuarters } from './misdated';
import { withoutOtherQuarters } from './misdated-quarter';

type Row = { start: string; end: string; val: number; form: string; filed: string; accn: string };
const row = (start: string, end: string, val: number, filed: string, form = '10-Q'): Row => ({ start, end, val, form, filed, accn: filed });
const doc = (tags: Record<string, Row[]>, unit = 'USD') => ({ facts: { 'us-gaap': Object.fromEntries(Object.entries(tags).map(([tag, rows]) => [tag, { units: { [unit]: rows } }])) } });
const quarters = (facts: Record<string, any>): Record<string, number | null> => {
  const q = parseCompanyFacts(facts)!.quarters;
  return Object.fromEntries(q.end.map((end, i) => [String(end), q.netIncome[i] as number | null]));
};

/** H&R Block, fiscal year to June: the 10-Q of 2026-11-09 has its own quarter under the dates of January to March as well */
const hrb = (late: Row[]) => [
  row('2025-07-01', '2025-09-30', -165.819e6, '2025-11-06'), row('2025-07-01', '2025-12-31', -407.985e6, '2026-02-05'), row('2025-10-01', '2025-12-31', -242.166e6, '2026-02-05'),
  row('2025-07-01', '2026-03-31', 439.916e6, '2026-05-06'), row('2026-01-01', '2026-03-31', 847.901e6, '2026-05-06'),
  row('2025-07-01', '2026-06-30', 733.596e6, '2026-08-14', '10-K'), row('2026-07-01', '2026-09-30', -188.478e6, '2026-11-09'), ...late,
];
const HRB_LATE = row('2026-01-01', '2026-03-31', -188.478e6, '2026-11-09');

describe('an amount of another quarter in a later filing', () => {
  test('HRB: the earlier amount stays and the last four quarters add up again', () => {
    const q = quarters(doc({ NetIncomeLoss: hrb([HRB_LATE]) }));
    expect(q['2026-03-31']).toBe(847.901e6);
    expect(Math.round(q['2026-09-30']! + q['2026-06-30']! + q['2026-03-31']! + q['2025-12-31']!)).toBe(710.937e6);
  });
  test('a usual restatement wins, also when it moves one quarter only', () => {
    const rows = hrb([row('2026-01-01', '2026-03-31', 840e6, '2026-11-09')]);
    expect(withoutOtherQuarters(rows)).toBe(rows);
    expect(quarters(doc({ NetIncomeLoss: rows }))['2026-03-31']).toBe(840e6);
  });
  test('an amount another filing repeats is no slip', () => {
    const rows = hrb([HRB_LATE, row('2026-01-01', '2026-03-31', -188.478e6, '2027-02-08')]);
    expect(withoutOtherQuarters(rows)).toBe(rows);
  });
  test('an equal amount of one digit is chance', () => {
    const rows = hrb([]).map((r) => (r.start === '2026-07-01' ? { ...r, val: 8e8 } : r)).concat(row('2026-01-01', '2026-03-31', 8e8, '2026-11-09'));
    expect(withoutOtherQuarters(rows)).toBe(rows);
  });
  test('a filing that changes the year too is a restatement (TRU)', () => {
    const y = (end: string, val: number, filed: string, form?: string) => row('2020-01-01', end, val, filed, form);
    const table = (year: number) => [
      row('2020-01-01', '2020-03-31', 136.8, '2020-04-28'), y('2020-06-30', 260.7, '2020-07-28'), row('2020-04-01', '2020-06-30', 123.9, '2020-07-28'),
      y('2020-09-30', 423, '2020-10-27'), row('2020-07-01', '2020-09-30', 162.3, '2020-10-27'), y('2020-12-31', 567.9, '2021-02-16', '10-K'), row('2020-10-01', '2020-12-31', 144.9, '2021-02-16', '10-K'),
      row('2020-07-01', '2020-09-30', 144.9, '2022-02-22', '10-K'), y('2020-12-31', year, '2022-02-22', '10-K'),
    ].map((r) => ({ ...r, val: Math.round(r.val * 1e6) }));
    const restated = table(500.3);
    expect(withoutOtherQuarters(restated)).toBe(restated);
    expect(withoutOtherQuarters(table(567.9))).toHaveLength(8);
  });
  test('nine months that are the quarter itself after a reverse merger stay (NAKA)', () => {
    const rows = [row('2025-01-01', '2025-06-30', -3433232, '2025-08-05'), row('2025-01-01', '2025-09-30', -13838754, '2025-11-19'), row('2025-07-01', '2025-09-30', -10405522, '2025-11-19'),
      row('2025-01-01', '2025-09-30', -29755000, '2026-11-12'), row('2025-07-01', '2025-09-30', -29755000, '2026-11-12')];
    expect(withoutOtherQuarters(rows)).toBe(rows);
  });
  test('DJCO: a quarterly table in the reverse order goes as a whole, a fourth quarter only it has too', () => {
    const K = '2019-12-12';
    const rows = (fourth: Row[]) => [
      row('2017-10-01', '2017-12-31', 14739e3, '2018-02-08'), row('2017-10-01', '2018-03-31', 14506.6e3, '2018-05-08'), row('2018-01-01', '2018-03-31', -232.4e3, '2018-05-08'),
      row('2017-10-01', '2018-06-30', 13534.6e3, '2018-08-08'), row('2018-04-01', '2018-06-30', -972e3, '2018-08-08'), row('2017-10-01', '2018-09-30', 8200.6e3, '2018-12-12', '10-K'), ...fourth,
      row('2017-10-01', '2017-12-31', -5334e3, K, '10-K'), row('2018-01-01', '2018-03-31', -972e3, K, '10-K'), row('2018-04-01', '2018-06-30', -232.4e3, K, '10-K'), row('2018-07-01', '2018-09-30', 14739e3, K, '10-K'),
    ];
    [rows([row('2018-07-01', '2018-09-30', -5334e3, '2018-12-12', '10-K')]), rows([])].forEach((list) => {
      expect(quarters(doc({ NetIncomeLoss: list }))).toEqual({ '2017-12-31': 14739e3, '2018-03-31': -232.4e3, '2018-06-30': -972e3, '2018-09-30': -5334e3 });
    });
  });
});

describe('the year to date and the quarter carried over from the quarter before', () => {
  const Q2 = [row('2022-01-01', '2022-06-30', 1238.9e6, '2023-07-27'), row('2022-04-01', '2022-06-30', 520.8e6, '2023-07-27')];
  const LATE = [row('2022-01-01', '2022-09-30', 1238.9e6, '2023-11-02'), row('2022-07-01', '2022-09-30', 520.8e6, '2023-11-02')];
  const YEAR = row('2022-01-01', '2022-12-31', 2307.2e6, '2023-02-23', '10-K');
  test('AEP: the other profit tag gives the third quarter, the fourth is the rest of the year', () => {
    const all = [row('2022-01-01', '2022-03-31', 718.1e6, '2022-04-28'), row('2022-01-01', '2022-06-30', 1238.9e6, '2022-07-27'), row('2022-01-01', '2022-09-30', 1922.2e6, '2022-10-27'), row('2022-07-01', '2022-09-30', 683.3e6, '2022-10-27')];
    const q = quarters(doc({ NetIncomeLoss: [...Q2, ...LATE, YEAR], ProfitLoss: all }));
    expect(q).toMatchObject({ '2022-06-30': 520.8e6, '2022-09-30': 683.3e6, '2022-12-31': 385e6 });
  });
  test('no other amount: the third quarter stays empty rather than wrong', () => {
    const q = quarters(doc({ NetIncomeLoss: [...Q2, ...LATE, YEAR], Revenues: [row('2022-07-01', '2022-09-30', 5e9, '2022-10-27'), { ...YEAR, val: 19e9 }] }));
    expect(q['2022-09-30'] ?? null).toBeNull();
  });
  test('a year to date that moves on, and rounded crumbs, stay', () => {
    const moved = [...Q2, { ...LATE[0], val: 1759.7e6 }, LATE[1]];
    const crumbs = [...Q2, ...LATE].map((r) => ({ ...r, val: r.val > 1e9 ? 2e5 : 1e5 }));
    [moved, crumbs].forEach((rows) => expect(withoutOtherQuarters(rows)).toBe(rows));
  });
});

test('currency amounts only: tax rates and per-share values stay', () => {
  ['pure', 'USD/shares', 'shares'].forEach((unit) => { const facts = doc({ NetIncomeLoss: hrb([HRB_LATE]) }, unit); expect(withoutMisdatedQuarters(facts)).toBe(facts); });
});
