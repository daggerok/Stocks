/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { loadPresets } from '../screener/load-presets';
import { stockRow } from '../screener/rows';
import { BUY_PRESET_IDS } from './buy-criteria';
import { buildCriteriaSnapshot, CRITERIA_FIELDS, CRITERIA_MAX_BYTES, criteriaText, parseCriteriaSnapshot } from './buy-snapshot';

const NOW = '2026-12-11T01:41:11Z';
const demo = { ticker: 'Demo', name: 'Demo Corp', sector: 'Healthcare', industry: 'Drug Manufacturers - General', price: 100, metrics: { marketCap: 5e9, price: 100, shareholderYield: 3.1234567, pe: 18, pFcf: 22, dividendYield: 2.2, dividendCut10y: false, dividendCut5y: false, fcfVolatility5y: 20, fcfPayout: 40, range52w: 30, pFcfPct5y: 95 } };
const bank = { ticker: '1111', name: 'Bank 1111', sector: 'Financial Services', industry: 'Banks - Diversified', price: 50, metrics: { marketCap: 9e9, pe: 12.67, pb: 2.29, roe: 17.72, payoutRatio: 29.14, dividendYield: 1.97, dividendStreak: 15, dividendCut10y: false, fcfNegativeYears: 3 } };
const rows = [demo, bank].map((c) => ({ ...stockRow(c), name: c.name, price: c.price }));
const at = (row: unknown[], id: string): unknown => row[CRITERIA_FIELDS.indexOf(id)];

describe('criteria snapshot', () => {
  test('round trip: build, text, parse gives equal rows and the same text again', () => {
    const snap = buildCriteriaSnapshot(rows, NOW, { presets: loadPresets().filter((p) => BUY_PRESET_IDS.indexOf(p.id) >= 0), priceAsOf: '2026-12-10' });
    const text = criteriaText(snap);
    const back = parseCriteriaSnapshot(JSON.parse(text));
    expect(back).toEqual(snap);
    expect(criteriaText(buildCriteriaSnapshot(rows, NOW, { presets: snap.presets, priceAsOf: '2026-12-10' }))).toBe(text);
    expect(snap.presets.length).toBe(6);
    expect(snap.asOf).toEqual({ feed: NOW, price: '2026-12-10' });
    expect(snap.rows.every((r) => r.length === snap.fields.length)).toBe(true);
    expect(text.split('\n').length).toBeGreaterThan(snap.rows.length); // one row per line
  });

  test('every column is written once: no repeated field name', () => {
    expect(new Set(CRITERIA_FIELDS).size).toBe(CRITERIA_FIELDS.length);
    ['payoutForType', 'divVsFcfGap5y', 'chowderMargin5y'].forEach((id) => expect(CRITERIA_FIELDS.filter((f) => f === id).length).toBe(1));
  });

  test('shareholderYield is a header column once, rounded, null when the row has none', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    expect(CRITERIA_FIELDS.filter((f) => f === 'shareholderYield').length).toBe(1);
    expect(snap.fields.indexOf('shareholderYield')).toBe(snap.fields.indexOf('dividendYield') + 1);
    expect(at(snap.rows[0], 'shareholderYield')).toBe(3.1234567);
    expect(at(snap.rows[1], 'shareholderYield')).toBeNull();
  });

  test('a snapshot of two made-up rows: each row is as wide as the field list', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    expect(snap.rows.length).toBe(2);
    expect(snap.rows[0].length).toBe(snap.fields.length);
    expect(snap.rows[1].length).toBe(snap.fields.length);
  });

  test('the row carries header values, integers, tags and stops', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    const d = snap.rows.filter((r) => r[0] === 'DEMO')[0];
    expect(at(d, 'name')).toBe('Demo Corp');
    expect(at(d, 'businessType')).toBe('regular');
    expect(at(d, 'cPe')).toBe(1); // P/E 18 is within 20
    expect(at(d, 'tags')).toEqual(['balancedCompounder5Y']);
    expect(at(d, 'redFlagCount')).toBe((at(d, 'redFlags') as string[]).length);
    expect(at(d, 'stops')).toEqual(['stopExpensiveVsOwn5Y']); // pFcfPct5y 95 is in the top 10% of its own 5 years
  });

  test('a bank row carries businessType bank, no safety group and no FCF stop', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    const b = snap.rows.filter((r) => r[0] === '1111')[0];
    expect(at(b, 'businessType')).toBe('bank');
    expect(at(b, 'safetyJudged')).toBe(0);
    expect(at(b, 'safetySum')).toBeNull();
    expect(at(b, 'cPFcf')).toBeNull();
    expect(at(b, 'stops')).toEqual([]);
  });

  test('criteriaVersion 3: ids, stops and tags carry their time window, the old ids are gone', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    expect([snap.schemaVersion, snap.criteriaVersion]).toEqual([1, 3]);
    const ids = snap.defs.map((d) => d.id).concat(snap.stops.map((s) => s.id), CRITERIA_FIELDS);
    ['cNoCut5Y', 'stopDividendCut5Y', 'cChowder5Y', 'chowder5y', 'chowderMargin5y'].forEach((id) => expect(ids).toContain(id));
    ['cNoCut', 'stopDividendCut', 'cChowder', 'chowder', 'chowderMargin', 'cFcfStability', 'stopYieldTrap'].forEach((id) => expect(ids).not.toContain(id));
    expect(snap.defs.filter((d) => d.id === 'cNoCut5Y')[0].name.en).toBe('No dividend cut in 5 years');
    // the 10 year column of version 2 stays readable for accounts, outside defs and stops
    expect(at(snap.rows.filter((r) => r[0] === 'DEMO')[0], 'cNoCut10Y')).toBe(1);
    expect(at(snap.rows.filter((r) => r[0] === 'DEMO')[0], 'dividendCut10y')).toBe(false);
    expect(snap.defs.some((d) => d.id === 'cNoCut10Y') || snap.stops.some((s) => s.id === 'stopDividendCut10Y')).toBe(false);
  });

  test('defs and stops carry an icon', () => {
    const snap = buildCriteriaSnapshot(rows, NOW);
    expect(snap.defs.every((d) => d.icon.length > 0)).toBe(true);
    expect(snap.stops.every((s) => s.icon.length > 0)).toBe(true);
  });

  test('a file over the budget (5 MB) throws, a parse of another shape gives null', () => {
    const huge = buildCriteriaSnapshot([{ ...rows[0], name: 'x'.repeat(CRITERIA_MAX_BYTES + 10) }], NOW);
    expect(() => criteriaText(huge)).toThrow(/above the budget/);
    const snap = buildCriteriaSnapshot(rows, NOW);
    expect(parseCriteriaSnapshot({ ...snap, schemaVersion: 2 })).toBeNull();
    expect(parseCriteriaSnapshot({ ...snap, fields: snap.fields.slice(1) })).toBeNull();
    expect(parseCriteriaSnapshot({ ...snap, rows: [[1, 2]] })).toBeNull();
    expect(parseCriteriaSnapshot(null)).toBeNull();
  });
});
