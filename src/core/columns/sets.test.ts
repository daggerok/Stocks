/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { REGISTRY } from '../metrics';
import { BUY_SUM_IDS } from '../scoring/buy-criteria';
import {
  cleanName, groupStates, hiddenForSet, isSetActive, MenuColumn, OLD_HIDDEN_DEFAULT, ownSetsFile, parseOwnSets, READY_SETS, removeOwnSet, saveOwnSet, shownColumns, toggleGroup, withoutOldDefault,
} from './sets';

const col = (key: string, group: string, locked = false): MenuColumn => ({ key, label: key, group, locked });
// the Valuation group stands in two places of the table, as the real one does
const COLS = [col('use', 'Stock', true), col('ticker', 'Stock', true), col('name', 'Stock'), col('pe', 'Valuation'), col('beta', 'Market'), col('ps', 'Valuation')];

describe('column groups', () => {
  test('a group counts its columns wherever they stand, without the locked ones', () => {
    expect(groupStates(COLS, ['pe'])).toEqual([
      { group: 'Stock', shown: 1, total: 1, state: 'on' }, { group: 'Valuation', shown: 1, total: 2, state: 'mixed' }, { group: 'Market', shown: 1, total: 1, state: 'on' },
    ]);
    expect(groupStates(COLS, ['pe', 'ps'])[1].state).toBe('off');
  });
  test('a switch changes only its group: partly on turns on, on turns off, off turns on', () => {
    expect(toggleGroup(COLS, ['pe', 'beta'], 'Valuation')).toEqual(['beta']);
    expect(toggleGroup(COLS, ['beta'], 'Valuation')).toEqual(['beta', 'pe', 'ps']);
    expect(toggleGroup(COLS, ['beta', 'pe', 'ps'], 'Valuation')).toEqual(['beta']);
    expect(toggleGroup(COLS, [], 'Stock')).toEqual(['name']);
  });
});

describe('column sets', () => {
  test('a set replaces the shown columns and never hides a locked one', () => {
    const hidden = hiddenForSet(COLS, ['pe', 'gone']);
    expect(hidden).toEqual(['name', 'beta', 'ps']);
    expect(isSetActive(COLS, hidden, ['pe', 'gone'])).toBe(true);
    expect(shownColumns(COLS, hidden)).toEqual(['pe']);
  });
  test('a set is active only while the shown columns are exactly its own', () => {
    expect(isSetActive(COLS, ['name', 'beta'], ['pe'])).toBe(false);
    expect(isSetActive(COLS, ['name', 'beta', 'ps', 'pe'], ['pe'])).toBe(false);
  });
  test('the ready sets name known columns once and differ from each other', () => {
    const base = ['name', 'exchange', 'sector', 'industry', 'price', 'marketCap', 'presets', 'archetype', 'status', 'why', 'flags'];
    READY_SETS.forEach((s) => {
      expect(s.shown.filter((key) => !REGISTRY.byId[key] && base.indexOf(key) < 0)).toEqual([]);
      expect(s.shown.filter((key, i) => s.shown.indexOf(key) !== i)).toEqual([]);
    });
    expect(READY_SETS.map((s) => s.name)).toEqual(['Valuation', 'Growth', 'Quality', 'Dividends', 'Swings', 'Scores']);
  });
});

describe('own column sets', () => {
  test('saving adds, the same name replaces in place, an empty name does nothing, removing takes one out', () => {
    const one = saveOwnSet([], '  My   set ', ['pe'], 'a');
    expect(one).toEqual([{ id: 'a', name: 'My set', shown: ['pe'] }]);
    const two = saveOwnSet(one, 'Other', ['ps'], 'b');
    expect(saveOwnSet(two, 'my SET', ['beta'], 'c')).toEqual([{ id: 'a', name: 'my SET', shown: ['beta'] }, { id: 'b', name: 'Other', shown: ['ps'] }]);
    expect(saveOwnSet(two, '   ', ['pe'], 'd')).toBe(two);
    expect(removeOwnSet(two, 'a').map((s) => s.id)).toEqual(['b']);
    expect(cleanName('x'.repeat(60)).length).toBe(40);
  });
  test('a saved file comes back; broken entries are dropped', () => {
    const sets = [{ id: 'a', name: 'My set', shown: ['pe'] }];
    expect(parseOwnSets(JSON.parse(JSON.stringify(ownSetsFile(sets))))).toEqual(sets);
    expect(parseOwnSets({ sets: [null, { id: 'x' }, { id: 'a', name: '', shown: [] }, { id: 'b', name: 'B', shown: [1] }] })).toEqual([]);
    [null, 'x', [], { sets: 1 }].forEach((bad) => expect(parseOwnSets(bad)).toEqual([]));
  });
  test('only the untouched old default is opened up', () => {
    expect(OLD_HIDDEN_DEFAULT.slice(3).sort()).toEqual(BUY_SUM_IDS.slice().sort());
    expect(withoutOldDefault(OLD_HIDDEN_DEFAULT.slice().reverse())).toEqual([]);
    expect(withoutOldDefault(OLD_HIDDEN_DEFAULT.concat('pe'))).toContain('buyRank');
    expect(withoutOldDefault(['pe'])).toEqual(['pe']);
  });
});
