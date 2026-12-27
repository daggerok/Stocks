/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { createUniverse, evaluatePresets, storeRows } from '.';
import { expandIndex, slimIndex } from './feed-index';
import { BASE_PRESET_DIR, loadPresets } from './load-presets';

const BASIS = 'closes without dividends';
const row = (ticker: string, over: Record<string, unknown> = {}, metrics: Record<string, unknown> = {}) => ({
  ticker, name: `${ticker} Inc.`, sector: 'Technology', currency: 'USD', ttmAsOf: null, ...over,
  metrics: { marketCap: 5e9, pe: null, debtToEquity: 0, isAdr: false, payFrequency: '', dividendYield: null, epsGrowth5yEst: null, returnsBasis: BASIS, ...metrics },
  isMine: false,
});
const doc = () => ({
  schemaVersion: 1, generatedAt: '2026-12-26T00:00:00Z', counts: { companies: 3 }, mineTickers: ['AAA'],
  companies: [row('AAA', { ttmAsOf: '2026-09-30' }, { pe: 12.5, dividendYield: 3 }), row('BBB', { sector: '' }, { pe: 0 }), row('CCC', { sector: null }, { marketCap: null, pe: 40 })],
});
const written = (value: unknown): any => JSON.parse(JSON.stringify(value));

describe('index.json without empty and constant values', () => {
  test('a row holds no null and no constant value; 0, false and an empty string stay', () => {
    const file = written(slimIndex(doc()));
    expect(file.companies[1]).toEqual({ ticker: 'BBB', name: 'BBB Inc.', sector: '', metrics: { marketCap: 5e9, pe: 0, debtToEquity: 0, isAdr: false, payFrequency: '' }, isMine: false });
    expect(file.shared).toEqual({ row: { currency: 'USD' }, metrics: { returnsBasis: BASIS } });
    // a field that is empty in every row is still named
    expect(file.columns.metrics).toEqual(['marketCap', 'pe', 'debtToEquity', 'isAdr', 'payFrequency', 'dividendYield', 'epsGrowth5yEst', 'returnsBasis']);
    expect(Object.keys(file)).toEqual(['schemaVersion', 'generatedAt', 'counts', 'mineTickers', 'columns', 'shared', 'companies']);
  });

  test('old -> new -> read gives the same rows in the same key order, and so the same presets', () => {
    const old = doc();
    const read = expandIndex(written(slimIndex(old))) as ReturnType<typeof doc>;
    expect(JSON.stringify(read)).toBe(JSON.stringify(old));
    const presets = loadPresets(BASE_PRESET_DIR);
    const engine = (companies: unknown[]) => storeRows(companies, new Set(['AAA']));
    expect(engine(read.companies)).toEqual(engine(old.companies));
    expect(evaluatePresets(createUniverse(engine(read.companies)), presets)).toEqual(evaluatePresets(createUniverse(engine(old.companies)), presets));
  });

  test('a file of the old form is read as it is', () => {
    const old = doc();
    expect(expandIndex(old)).toBe(old);
    expect(expandIndex({ companies: 'broken' })).toEqual({ companies: 'broken' });
  });

  test('the same data gives the same bytes, from either form, and the input is not changed', () => {
    const old = doc();
    const text = JSON.stringify(slimIndex(old));
    expect(JSON.stringify(old)).toBe(JSON.stringify(doc()));
    expect(JSON.stringify(slimIndex(JSON.parse(text)))).toBe(text);
    expect(JSON.stringify(slimIndex(expandIndex(JSON.parse(text))))).toBe(text);
  });

  test('a value that differs in one row, or is missing in one, stays in the rows', () => {
    const mixed = doc();
    mixed.companies[2].metrics.returnsBasis = 'older text';
    const file = written(slimIndex(mixed));
    expect(file.shared.metrics).toEqual({});
    expect(file.companies.map((r: any) => r.metrics.returnsBasis)).toEqual([BASIS, BASIS, 'older text']);
    mixed.companies[2].metrics.returnsBasis = null as unknown as string;
    expect(written(slimIndex(mixed)).shared.metrics).toEqual({});
    expect(JSON.stringify(expandIndex(written(slimIndex(mixed))))).toBe(JSON.stringify(mixed));
    // only the fields of SHARED_FIELDS move: every row keeps the exchange other tools read
    const same = { companies: [{ ticker: 'AAA', exchange: 'NYSE' }, { ticker: 'BBB', exchange: 'NYSE' }] };
    expect(written(slimIndex(same)).companies).toEqual(same.companies);
  });

  test('a row patched in the file by another tool: its null and its new field win over the defaults', () => {
    const file = written(slimIndex(doc()));
    Object.assign(file.companies[0], { ttmAsOf: null });
    file.companies[0].metrics = { ...file.companies[0].metrics, dividendYield: 4, added: 1 };
    const first = (expandIndex(file) as any).companies[0];
    expect([first.ttmAsOf, first.currency, first.metrics.dividendYield, first.metrics.added, first.metrics.returnsBasis]).toEqual([null, 'USD', 4, 1, BASIS]);
  });
});
