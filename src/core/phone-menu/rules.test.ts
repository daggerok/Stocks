import { describe, expect, test } from 'bun:test';
import { phoneTableHeight, tableWaitsForPage } from './rules';

describe('phone layout rules', () => {
  test('the table takes the window without what is below it, never under 240px', () => {
    expect(phoneTableHeight(844, 17)).toBe(807);
    expect(phoneTableHeight(200, 17)).toBe(240);
  });

  test('the table waits until the page is scrolled to its bottom', () => {
    expect(tableWaitsForPage(0, 844, 1400)).toBe(true);
    expect(tableWaitsForPage(400, 844, 1400)).toBe(true);
    expect(tableWaitsForPage(555, 844, 1400)).toBe(false);
    expect(tableWaitsForPage(0, 844, 844)).toBe(false);
  });
});
