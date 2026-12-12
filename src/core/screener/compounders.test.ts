/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { COMPOUNDER_METRIC_KEYS } from '../../../scripts/metrics/compounder';
import { OWN_HISTORY_METRIC_KEYS } from '../../../scripts/metrics/own-history';
import { metricGroup, REGISTRY } from '../metrics';
import { COMPOUNDER_CRITERION_IDS } from '../scoring/buy-criteria';
import { COMPOUNDER_VALUE_FIELDS, compoundersRowsOf, mergeCompounders, presetReadsAny } from './compounders';
import { createUniverse, evaluatePreset } from './engine';
import { loadPresets } from './load-presets';
import { stockRow } from './rows';

const known = (f: string): boolean => !!REGISTRY.byId[f];
// made-up rows in the shape of the joined parts `values` and `levels` of compounders-scores
const TABLE = {
  fields: ['ticker', 'peOwn', 'capexToCfo5y', 'revenueWorstYear10y', 'opMarginDelta5y', 'notAMetricX', 'cOwnHistory10Y'],
  rows: [['AAAA', 31.5, 12, -4, 2.5, 7, 1], ['DEMO', null, 'x', Number.NaN, null, 1, -3]],
};
// a regular business that meets every feed condition of compounder-buyable
const FEED = { roic: 20, revenueGrowth5y: 9, epsGrowth5y: 11, fcfMargin: 25, fcfGrowth5y: 8, fcfToNi: 1.1 };

describe('compounders-scores in the screener', () => {
  test('the 26 value fields are the keys of the measure functions, registered with a group and the data repo note; the nine levels are buy columns', () => {
    expect(COMPOUNDER_VALUE_FIELDS).toEqual([...OWN_HISTORY_METRIC_KEYS, ...COMPOUNDER_METRIC_KEYS]);
    COMPOUNDER_VALUE_FIELDS.concat(COMPOUNDER_CRITERION_IDS).forEach((id) => {
      const def = REGISTRY.byId[id];
      expect(def.appliesTo).toContain('stock');
      expect(def.source).not.toBe('planned');
      expect(def.guide.en).toContain('compounders-scores');
      expect(def.guide.ru).toContain('compounders-scores');
    });
    expect(COMPOUNDER_CRITERION_IDS.map((id) => metricGroup(REGISTRY.byId[id]))).toEqual(COMPOUNDER_CRITERION_IDS.map(() => 'buy'));
    expect(Array.from(new Set(COMPOUNDER_VALUE_FIELDS.map((id) => metricGroup(REGISTRY.byId[id]))))).toEqual(['valuation', 'quality', 'growth']);
  });

  test('compoundersRowsOf keeps the registry fields and numbers only', () => {
    const rows = compoundersRowsOf(TABLE, known, '2026-12-11')!;
    expect(rows.fields).toEqual(['peOwn', 'capexToCfo5y', 'revenueWorstYear10y', 'opMarginDelta5y', 'cOwnHistory10Y']);
    expect(rows.byTicker.get('AAAA')).toEqual([31.5, 12, -4, 2.5, 1]);
    expect(rows.byTicker.get('DEMO')).toEqual([null, null, null, null, -3]);
    expect(rows.asOf).toBe('2026-12-11');
    expect(compoundersRowsOf({ fields: ['ticker', 'notAMetricX'], rows: [['AAAA', 1]] }, known)).toBeNull();
    expect(compoundersRowsOf({ fields: TABLE.fields, rows: [] }, known)).toBeNull();
  });

  test('mergeCompounders puts every field on the row, null for a ticker without a row, nothing without data', () => {
    const rows = compoundersRowsOf(TABLE, known);
    const a: Record<string, unknown> = { roic: 20 };
    expect(mergeCompounders(a, 'AAAA', rows)).toEqual([31.5, 12, -4, 2.5, 1]);
    expect(a).toEqual({ roic: 20, peOwn: 31.5, capexToCfo5y: 12, revenueWorstYear10y: -4, opMarginDelta5y: 2.5, cOwnHistory10Y: 1 });
    const z: Record<string, unknown> = {};
    mergeCompounders(z, 'ZZZZ', rows);
    expect(z).toEqual({ peOwn: null, capexToCfo5y: null, revenueWorstYear10y: null, opMarginDelta5y: null, cOwnHistory10Y: null });
    const none: Record<string, unknown> = { roic: 20 };
    expect(mergeCompounders(none, 'AAAA', null)).toBeNull();
    expect(none).toEqual({ roic: 20 });
  });

  test('compounder-buyable works over the merged rows: unavailable without the data repo, AAAA passes and DEMO fails with it', () => {
    const preset = loadPresets().find((p) => p.id === 'compounder-buyable')!;
    const feedRows = () => ['AAAA', 'DEMO'].map((ticker) => stockRow({ ticker, sector: 'Technology', industry: 'Software - Application', metrics: FEED }));
    const without = evaluatePreset(createUniverse(feedRows()), preset);
    expect(without.count).toBe(0);
    expect(without.unavailable).toContain('cOwnHistory10Y');
    const rows = compoundersRowsOf(TABLE, known);
    const merged = feedRows();
    merged.forEach((r) => mergeCompounders(r.metrics, r.ticker, rows));
    const withData = evaluatePreset(createUniverse(merged), preset);
    expect(withData.unavailable).toEqual([]);
    expect(Array.from(withData.pass)).toEqual([1, 0]);
    expect(presetReadsAny(preset, rows!.fields)).toBe(true);
    expect(presetReadsAny({ ...preset, conditions: preset.conditions.filter((c) => rows!.fields.indexOf(c.metric) < 0) }, rows!.fields)).toBe(false);
  });
});
