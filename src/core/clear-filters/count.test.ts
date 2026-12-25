import { describe, expect, test } from 'bun:test';
import { countFilters, ShownFilters } from './count';

const none: ShownFilters = { catalog: true, columns: 0, search: '', chips: 0, members: false };

describe('countFilters', () => {
  test('nothing narrows the table', () => {
    expect(countFilters(none)).toBe(0);
    expect(countFilters({ ...none, search: '   ' })).toBe(0);
  });
  test('column filters, the search, each chip and the Members filter', () => {
    expect(countFilters({ ...none, columns: 2 })).toBe(2);
    expect(countFilters({ ...none, search: 'DEMO' })).toBe(1);
    expect(countFilters({ ...none, chips: 3 })).toBe(3);
    expect(countFilters({ ...none, members: true })).toBe(1);
    expect(countFilters({ catalog: true, columns: 1, search: 'DEMO', chips: 1, members: true })).toBe(4);
  });
  test('a detail sheet counts only its column filters and the search', () => {
    expect(countFilters({ catalog: false, columns: 2, search: 'DEMO', chips: 3, members: true })).toBe(3);
  });
});
