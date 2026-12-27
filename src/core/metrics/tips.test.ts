/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { METRICS } from '.';
import { columnTip, tipText } from './tips';

const LANGS = ['en', 'ru'] as const;
const PLAIN_KEYS = ['#', 'use', 'name', 'exchange', 'presets', 'basisCls', 'fyTs', 'ttmTs', 'perfTs', 'athDateTs'];
const stockIds = METRICS.filter((m) => m.appliesTo.indexOf('stock') >= 0 && m.id !== 'performanceAsOf').map((m) => m.id);

describe('column tooltips', () => {
  test('every stock metric and every plain column has a name, a meaning, an example and a reading in EN and RU', () => {
    expect(PLAIN_KEYS.concat(stockIds).filter((id) => !columnTip(id))).toEqual([]);
    const empty = PLAIN_KEYS.concat(stockIds).filter((id) => {
      const tip = columnTip(id);
      return !tip || LANGS.some((k) => [tip.name[k], tip.meaning[k], tip.example[k], tip.read[k]].some((x) => !x.trim()));
    });
    expect(empty).toEqual([]);
  });

  test('a quick guide, not the formula: short, with no arithmetic signs and no long dashes', () => {
    const bad = stockIds.filter((id) => {
      const tip = columnTip(id);
      return !tip || LANGS.some((k) => { const text = [tip.meaning[k], tip.example[k], tip.read[k]].join(' '); return text.length > 420 || /[×–—]|\S \/ \S/.test(text); });
    });
    expect(bad).toEqual([]);
  });

  test('the reading comes from the registry levels, the example of a buy criterion from its ladder', () => {
    expect(columnTip('pe')?.read.en).toBe('Lower is better: up to 15 is good, above 30 is a warning');
    expect(columnTip('roic')?.read.ru).toBe('Выше - лучше: от 15% хорошо, ниже 8% слабо');
    expect(columnTip('cPe')?.example.en).toBe('a value of 15 gives +2');
    expect(columnTip('revenueGrowth5y')?.example.en).toContain('$100 became $161 in 5 years');
    expect(columnTip('nope')).toBeNull();
  });

  test('the head stands before an empty line', () => {
    expect(tipText('P/E', ['one', '', 'two'])).toBe('P/E\n\none\ntwo');
  });
});
