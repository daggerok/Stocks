/// <reference types="bun" />
/// <reference types="node" />
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPresets } from '../screener/load-presets';
import { parsePresetText } from '../screener/own';
import { stockRow } from '../screener/rows';
import { validatePreset } from '../screener/validate';
import { BUY_CONFIG, cutWithin, renameBuyIds, scoreStockRow, STOCK_DEFS, STOP_TITLES, yearsRu, type Config } from './buy-criteria';
import { acceptedValue, blockFields, buyConfigOf, labelRules, parseRules, presetWithRules, ruleBlocks, scoringConfigOf, withoutBlock, withRule, type RuleValues } from './buy-settings';
import { defaultsText, readRule, settingsGuideHtml, settingsHtml } from './buy-settings-view';
import { buildCriteriaSnapshot, criteriaText } from './buy-snapshot';
import type { ScoringConfig } from './types';
import { validateScoringConfig } from './validate';

const config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf8')) as ScoringConfig;
const blocks = ruleBlocks(config);
const fields = blocks.reduce((all: ReturnType<typeof blockFields>, b) => all.concat(blockFields(b)), []);
const set = (pairs: Array<[string, unknown]>): RuleValues => pairs.reduce((v: RuleValues, [id, value]) => withRule(v, config, id, value), {});
const payer = { ticker: 'Demo', name: 'Demo Corp', sector: 'Healthcare', industry: 'Drug Manufacturers - General', price: 100, metrics: { marketCap: 5e9, price: 100, pe: 18, roic: 13, dividendYield: 2.8, dividendCut10y: true, dividendCut5y: false, dividendCutYearsAgo: 7, dividendYearsKnown: 20, fcfVolatility5y: 20, fcfPayout: 40, pFcfPct5y: 85 } };
const run = (values: RuleValues, metrics: Record<string, unknown> = payer.metrics) => scoreStockRow('Demo', payer.sector, payer.industry, metrics, buyConfigOf(values));
const score = (r: ReturnType<typeof run>, id: string) => r.criteria.filter((c) => c.id === id)[0].score;

describe('defaults are the published rules', () => {
  test('no saved value: the same rules, the same criteria.json text, the same config object and presets', () => {
    const { stopsOff, ...rules } = buyConfigOf({});
    expect(rules as Config).toEqual(BUY_CONFIG);
    expect(stopsOff).toEqual([]);
    const text = (cfg?: Config) => criteriaText(buildCriteriaSnapshot([{ ...stockRow(payer, undefined, cfg), name: payer.name, price: payer.price }], '2026-12-27T00:00:00Z'));
    expect(text(buyConfigOf({}))).toBe(text());
    expect(scoringConfigOf(config, {})).toBe(config);
    loadPresets().forEach((p) => expect(presetWithRules(p, buyConfigOf({}))).toBe(p));
  });

  test('every setting put to its own default keeps nothing, so a default is never saved', () => {
    fields.forEach((f) => expect([f.id, withRule({}, config, f.id, f.def)]).toEqual([f.id, {}]));
    expect(new Set(fields.map((f) => f.id)).size).toBe(fields.length);
    fields.forEach((f) => expect([f.id, acceptedValue(f, f.def)]).toEqual([f.id, f.def]));
  });
});

describe('dividend cut window', () => {
  test('cutWithin: a cut inside, outside, and a history too short', () => {
    expect(cutWithin({ dividendCutYearsAgo: 7, dividendYearsKnown: 20 }, 5)).toBe(false);
    expect(cutWithin({ dividendCutYearsAgo: 7, dividendYearsKnown: 20 }, 7)).toBe(true);
    expect(cutWithin({ dividendCutYearsAgo: null, dividendYearsKnown: 3 }, 5)).toBeNull();
    expect(cutWithin({ dividendCutYearsAgo: 2, dividendYearsKnown: 3 }, 5)).toBe(true);
    expect(cutWithin({}, 5)).toBeNull();
  });

  test('the window drives the criterion, the stop and Balanced compounder together', () => {
    const five = run({}), ten = run(set([['cutYears', 10]]));
    expect([score(five, 'cNoCut5Y'), five.tags.indexOf('balancedCompounder5Y') >= 0, five.stops.map((s) => s.id)]).toEqual([1, true, []]);
    expect([score(ten, 'cNoCut5Y'), ten.tags.indexOf('balancedCompounder5Y') >= 0, ten.stops.map((s) => s.id)]).toEqual([-2, false, ['stopDividendCut5Y']]);
    const young = run({}, { ...payer.metrics, dividendCut10y: false, dividendCut5y: null, dividendCutYearsAgo: null, dividendYearsKnown: 3 });
    expect([score(young, 'cNoCut5Y'), young.tags.indexOf('balancedCompounder5Y') >= 0, young.stops.length]).toEqual([null, false, 0]);
  });

  test('the shown names carry the chosen window and come back', () => {
    const def = STOCK_DEFS.filter((d) => d.id === 'cNoCut5Y')[0];
    labelRules(buyConfigOf(set([['cutYears', 3]])));
    expect([def.name.en, def.name.ru, STOP_TITLES.stopDividendCut5Y.en]).toEqual(['No dividend cut in 3 years', 'Без снижения дивиденда за 3 года', 'Dividend cut in 3 years']);
    labelRules(buyConfigOf({}));
    expect([def.name.en, STOP_TITLES.stopDividendCut5Y.ru]).toEqual(['No dividend cut in 5 years', 'Снижение дивиденда за 5 лет']);
    expect([1, 3, 5, 11, 21, 22].map(yearsRu)).toEqual(['1 год', '3 года', '5 лет', '11 лет', '21 год', '22 года']);
  });
});

describe('the other buy rules', () => {
  test('expensive, ROIC bar, a stop switched off, rank weights', () => {
    expect(run(set([['expensivePct', 80]])).stops.map((s) => s.id)).toEqual(['stopExpensiveVsOwn5Y']);
    expect(run(set([['expensivePct', 80], ['on.stopExpensiveVsOwn5Y', false]])).stops).toEqual([]);
    expect([score(run({}), 'cRoic'), score(run(set([['roicHurdle', 13]])), 'cRoic')]).toEqual([1, 0]);
    const rank = (v: RuleValues) => stockRow(payer, undefined, buyConfigOf(v)).metrics.buyRank as number;
    const dividends = stockRow(payer).metrics.dividendsSum as number;
    expect(rank(set([['rank.dividends', 2]]))).toBe(rank({}) + dividends);
  });

  test('the yield band moves the tag and the preset; no data can pass a ready preset', () => {
    expect(run(set([['balancedYieldMax', 2.5]])).tags.indexOf('balancedCompounder5Y')).toBe(-1);
    const preset = loadPresets().filter((p) => p.id === 'balanced-compounder')[0];
    const mine = presetWithRules(preset, buyConfigOf(set([['balancedYieldMax', 2.5], ['cutYears', 7], ['noData', 'pass']])));
    expect(validatePreset(mine)).toEqual([]);
    expect(mine.title.en).toBe('Balanced compounder 7Y');
    expect(mine.conditions.filter((c) => c.metric === 'dividendYield')[0].value).toEqual([1.8, 2.5]);
    expect(mine.conditions.filter((c) => c.metric === 'cNoCut5Y')[0].missing).toBe('skip');
    expect(mine.conditions.filter((c) => c.metric === 'dividendYield')[0].missing).toBe('fail');
  });
});

describe('the scores 0-100', () => {
  test('changed values make a valid config, the loaded one is not touched', () => {
    const before = JSON.stringify(config);
    const kind = Object.keys(config.archetypes)[0];
    const c = scoringConfigOf(config, set([[`s.${kind}.dividend`, 60], [`s.${kind}.buy`, 80], ['s.minCap', 10], ['s.cutYears', 5], ['s.altman', 2.5], ['s.minShare', 30], ['s.good', 75]]));
    expect(validateScoringConfig(c)).toEqual([]);
    expect(JSON.stringify(config)).toBe(before);
    const w = c.archetypes[kind].scoreWeights;
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(c.archetypes[kind].buy).toBe(80);
    expect((c.buyCaps ?? [])[0].conditions[0].value).toBe(10e9);
    expect(JSON.stringify(c)).not.toContain('"dividendCut10y"');
    expect([c.minWeightShare, c.colors.good]).toEqual([0.3, 75]);
  });

  test('every field of the block changes the config', () => {
    blockFields(blocks.filter((b) => b.id === 'scores')[0]).forEach((f) => {
      const other = f.options ? f.options.filter((o) => o.value !== f.def)[0].value : (f.def as number) + (f.step as number) <= (f.max as number) ? (f.def as number) + (f.step as number) : (f.def as number) - (f.step as number);
      expect([f.id, JSON.stringify(scoringConfigOf(config, set([[f.id, other]]))) !== JSON.stringify(config)]).toEqual([f.id, true]);
    });
  });
});

describe('saved values', () => {
  test('junk, unknown ids and values outside the limits are dropped, pairs keep their order', () => {
    expect(parseRules('x', config)).toEqual({});
    expect(parseRules({ cutYears: 99, roicHurdle: '12', nope: 1, expensivePct: 80, noData: 'maybe' }, config)).toEqual({ expensivePct: 80 });
    expect(set([['balancedYieldMin', 4]])).toEqual({ balancedYieldMin: 4, balancedYieldMax: 4 });
    const kind = Object.keys(config.archetypes)[0];
    const saved = { [`s.${kind}.buy`]: 30, [`s.${kind}.reject`]: 20 };
    expect(parseRules(saved, config)).toEqual(saved);
    expect(parseRules(saved, null)).toEqual(saved); // kept until the config is loaded
  });

  test('a reset touches its block only', () => {
    const values = set([['cutYears', 7], ['expensivePct', 80]]);
    expect(withoutBlock(values, blocks.filter((b) => b.id === 'bars')[0])).toEqual({ expensivePct: 80 });
  });

  test('renamed ids: filters, chips and an imported preset read the new ids, words stay', () => {
    expect(renameBuyIds('{"catalog":{"cNoCut10Y":">0","balancedCompounder10Y":"Yes","dividendCut10y":"No"},"note":"my cNoCut10Y list"}'))
      .toBe('{"catalog":{"cNoCut5Y":">0","balancedCompounder5Y":"Yes","dividendCut10y":"No"},"note":"my cNoCut10Y list"}');
    const own = { ...loadPresets().filter((p) => p.id === 'balanced-compounder')[0], id: 'mine', conditions: [{ metric: 'cNoCut10Y', op: '>=', value: 1, missing: 'fail' }] };
    const parsed = parsePresetText(JSON.stringify(own));
    expect(parsed.errors).toEqual([]);
    expect(parsed.presets[0].conditions[0].metric).toBe('cNoCut5Y');
  });
});

describe('the window and the Guide', () => {
  const tools = { pick: (x: { en: string }) => x.en, L: (text: string, p?: Record<string, string | number>) => text.replace('{value}', String(p?.value ?? '')), escapeHtml: (v: unknown) => String(v) };
  test('one list feeds both: every setting has an input, and every row is in the Guide with its default', () => {
    const html = settingsHtml(blocks, {}, tools), guide = settingsGuideHtml(blocks, tools, () => true);
    fields.forEach((f) => expect(html).toContain(`data-rule="${f.id}"`));
    blocks.forEach((b) => b.rows.forEach((r) => {
      expect(guide).toContain(r.hint.en);
      expect(guide).toContain(defaultsText(r, tools));
      expect([r.id, r.hint.ru.length > 40, /[—–]/.test(r.hint.en + r.hint.ru)]).toEqual([r.id, true, false]);
    }));
    expect(html.match(/rule-mark"[^>]* hidden/g)?.length).toBe(blocks.reduce((n, b) => n + b.rows.length, 0));
  });
  test('an input is read in the type of its field and kept inside its limits', () => {
    const cut = fields.filter((f) => f.id === 'cutYears')[0];
    expect([readRule(cut, { value: '99' }), readRule(cut, { value: '' }), readRule(fields.filter((f) => f.id === 's.cutYears')[0], { value: '5' })]).toEqual([25, undefined, 5]);
  });
});
