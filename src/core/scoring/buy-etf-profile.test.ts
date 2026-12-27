/// <reference lib="esnext" />
/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildEtfProfiles, ETF_BADGE_NAMES, ETF_BADGE_TIPS, ETF_EXECUTION_ROLES, ETF_INDEX_BENCHMARKS, ETF_PROFILE_FIELDS, ETF_STRATEGY_CATEGORIES,
  ETF_TAX_FORM_PROFILES, ETF_WEIGHTING_METHODS, etfProfilesText, resolveEtfProfile, validateEtfProfiles, type EtfProfileFile, type EtfTaxEntry,
} from './buy-etf-profile';

const read = (...path: string[]) => JSON.parse(readFileSync(join(__dirname, ...path), 'utf8'));
const profile = read('buy-etf-profile.json') as EtfProfileFile;
const taxMap = read('buy-etf-tax.json') as Record<string, EtfTaxEntry>;
const qdi = read('..', 'screener', 'qdi.json') as { values: Record<string, number> };
const lists = [ETF_STRATEGY_CATEGORIES, ETF_INDEX_BENCHMARKS, ETF_WEIGHTING_METHODS, ETF_TAX_FORM_PROFILES, ETF_EXECUTION_ROLES];

describe('ETF strategy badge lists', () => {
  test('lengths, unique ids, none inside another, every one named in both languages', () => {
    expect(lists.map((l) => l.length)).toEqual([13, 9, 6, 5, 3]);
    const ids: string[] = lists.flatMap((l) => [...l]);
    expect(new Set(ids).size).toBe(36);
    expect(ids.filter((a) => ids.some((b) => a !== b && b.includes(a)))).toEqual([]);
    expect(Object.keys(ETF_BADGE_NAMES).sort()).toEqual([...ids].sort());
    expect(ids.every((id) => !!ETF_BADGE_NAMES[id].en && !!ETF_BADGE_NAMES[id].ru)).toBe(true);
    expect(Object.keys(ETF_BADGE_TIPS).filter((id) => !ids.includes(id) || !ETF_BADGE_TIPS[id].en || !ETF_BADGE_TIPS[id].ru)).toEqual([]);
    expect(Object.keys(ETF_BADGE_TIPS).length).toBe(9);
  });
});

describe('ETF label file', () => {
  test('the shipped file is valid, 75 funds, every fund of the tax map', () => {
    expect(validateEtfProfiles(profile)).toEqual([]);
    expect(Object.keys(profile).length).toBe(75);
    expect(Object.keys(taxMap).filter((t) => !profile[t])).toEqual([]);
    expect(Object.keys(profile).filter((t) => !taxMap[t]).sort()).toEqual(['JEPI', 'PDBC', 'QQQ', 'SPY']);
  });

  test('every problem is one line that names the ticker and the field', () => {
    const cases: Array<[unknown, string]> = [
      [{ category: 'NOPE' }, 'category'],
      [{ category: 'BROAD_INDEX', tags: ['BROAD_INDEX'] }, 'tags'],
      [{ category: 'BROAD_INDEX', tags: ['COMMODITIES', 'COMMODITIES'] }, 'tags'],
      [{ category: 'BROAD_INDEX', taxCharacter: 'NO_K1_VERIFIED' }, 'taxCharacter'],
      [{ category: 'BROAD_INDEX', weighting: 'EQUAL_WEIGHTED', sources: { weighting: 'http://issuer.test/x' } }, 'https'],
      [{ category: 'BROAD_INDEX', sources: { role: 'https://issuer.test/x' } }, 'role'],
    ];
    for (const [entry, word] of cases) {
      const problems = validateEtfProfiles({ DEMO: entry });
      expect(problems.length).toBe(1);
      expect(problems[0]).toContain('DEMO');
      expect(problems[0]).toContain(word);
    }
    expect(validateEtfProfiles([]).length).toBe(1);
  });
});

describe('ETF profile resolver', () => {
  test('drafts stay drafts, tags follow the list order', () => {
    expect(resolveEtfProfile('LVHI', { category: 'LOW_VOLATILITY', tags: ['CURRENCY_HEDGED', 'INTERNATIONAL_EQUITY'], weighting: 'VOLATILITY_WEIGHTED', taxCharacter: 'FORM_1099_ORDINARY_FX', role: 'DRIP_COMPOUNDER' }, { taxForm: 'unknown', status: 'draft' }, null)).toEqual({
      ticker: 'LVHI', category: 'LOW_VOLATILITY', tags: ['INTERNATIONAL_EQUITY', 'CURRENCY_HEDGED'], benchmark: null,
      weighting: { id: 'VOLATILITY_WEIGHTED', verified: false }, tax: [{ id: 'FORM_1099_ORDINARY_FX', verified: false }], role: { id: 'DRIP_COMPOUNDER', verified: false },
    });
  });

  test('a source proves a claim, the tax map and the official share prove the tax badges', () => {
    const p = resolveEtfProfile('DEMO', { category: 'DIVIDEND_ARISTOCRATS', benchmark: 'SP500', weighting: 'EQUAL_WEIGHTED', sources: { weighting: 'https://issuer.test/demo' } }, { taxForm: '1099', status: 'verified' }, 100)!;
    expect(p.benchmark).toEqual({ id: 'SP500', verified: false });
    expect(p.weighting).toEqual({ id: 'EQUAL_WEIGHTED', verified: true });
    expect(p.tax).toEqual([{ id: 'NO_K1_VERIFIED', verified: true }, { id: 'FORM_1099_QUALIFIED_DIV', verified: true }]);
    expect(p.role).toBeNull();
  });

  test('the official share wins over the label', () => {
    const qualified = { category: 'HIGH_YIELD_VALUE', taxCharacter: 'FORM_1099_QUALIFIED_DIV' } as const;
    expect(resolveEtfProfile('1111', qualified, undefined, 77.22)!.tax).toEqual([]);
    expect(resolveEtfProfile('1111', qualified, undefined, null)!.tax).toEqual([{ id: 'FORM_1099_QUALIFIED_DIV', verified: false }]);
    expect(resolveEtfProfile('1111', { category: 'OPTIONS_INCOME', taxCharacter: 'FORM_1099_ORDINARY_FX' }, undefined, 95)!.tax).toEqual([{ id: 'FORM_1099_QUALIFIED_DIV', verified: true }]);
  });

  test('the owner rule, no entry, a draft tax entry, a K-1 fund', () => {
    expect(resolveEtfProfile('DEMO', { category: 'BROAD_INDEX', role: 'CORE_BENCHMARK' }, undefined, null)!.role).toEqual({ id: 'CORE_BENCHMARK', verified: true });
    expect(resolveEtfProfile('DEMO', undefined, { taxForm: '1099', status: 'verified' }, 100)).toBeNull();
    expect(resolveEtfProfile('DEMO', { category: 'BROAD_INDEX' }, { taxForm: '1099', status: 'draft' }, null)!.tax).toEqual([]);
    expect(resolveEtfProfile('DEMO', { category: 'COMMODITIES', taxCharacter: 'FORM_1099_ORDINARY_FX' }, { taxForm: 'k1', status: 'verified' }, 100)!.tax).toEqual([{ id: 'SCHEDULE_K1', verified: true }]);
    expect(resolveEtfProfile('DEMO', { category: 'COMMODITIES' }, { taxForm: 'k1', status: 'draft' }, null)!.tax).toEqual([{ id: 'SCHEDULE_K1', verified: false }]);
  });
});

describe('ETF profile file', () => {
  const s = buildEtfProfiles(
    { DEMO: { category: 'BROAD_INDEX' }, '1111': { category: 'OPTIONS_INCOME', role: 'OPTIONS_WHEEL_READY' } },
    { DEMO: { taxForm: '1099', status: 'verified' } }, { DEMO: 100 }, '2026-12-01T00:00:00Z');

  test('rows by ticker, all five lists with names and tooltips', () => {
    expect(s.fields).toEqual(ETF_PROFILE_FIELDS);
    expect(s.rows).toEqual([
      ['1111', 'OPTIONS_INCOME', [], null, false, null, false, [], [], 'OPTIONS_WHEEL_READY', false],
      ['DEMO', 'BROAD_INDEX', [], null, false, null, false, ['NO_K1_VERIFIED', 'FORM_1099_QUALIFIED_DIV'], [true, true], null, false],
    ]);
    expect(s.enums.category.length).toBe(13);
    expect(s.enums.category[0].id).toBe('BROAD_INDEX');
    expect(s.enums.tax[3].tip).not.toBeNull();
    expect(s.enums.category[0].tip).toBeNull();
  });

  test('the text parses back, is stable and has a size budget', () => {
    expect(JSON.parse(etfProfilesText(s))).toEqual(s);
    expect(etfProfilesText(s)).toBe(etfProfilesText(s));
    expect(() => etfProfilesText({ ...s, rows: [['D'.repeat(300000)]] })).toThrow('above the budget');
  });

  test('the shipped files', () => {
    const shipped = buildEtfProfiles(profile, taxMap, qdi.values, 'x');
    const row = (ticker: string) => Object.fromEntries(shipped.fields.map((f, i) => [f, shipped.rows.find((r) => r[0] === ticker)![i]]));
    expect(shipped.rows.length).toBe(75);
    expect([row('HDV').tax, row('HDV').taxVerified]).toEqual([['NO_K1_VERIFIED', 'FORM_1099_QUALIFIED_DIV'], [true, true]]);
    expect(row('FDVV').tax).toEqual(['NO_K1_VERIFIED']);
    expect([row('SCHD').tax, row('SCHD').taxVerified]).toEqual([['NO_K1_VERIFIED', 'FORM_1099_QUALIFIED_DIV'], [true, true]]);
    expect(row('LVHI').tax).toEqual(['NO_K1_VERIFIED']);
    expect([row('SPYM').role, row('SPYM').roleVerified]).toEqual(['CORE_BENCHMARK', true]);
    // neither is on the SEC list of registered fund series, so neither may claim "no K-1"
    expect([row('SPY').tax, row('BALT').tax].flat()).not.toContain('NO_K1_VERIFIED');
  });
});
