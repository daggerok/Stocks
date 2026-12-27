/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { keysAfter } from './keys';

test('Tab and a step along a menu turn the rings on, a pointer turns them off, other keys keep what was', () => {
  expect(keysAfter(false, 'Tab')).toBe(true);
  expect(keysAfter(false, 'ArrowDown', 'menuitem')).toBe(true);
  expect(keysAfter(false, 'ArrowDown', 'combobox')).toBe(false);
  expect(keysAfter(true, null)).toBe(false);
  [true, false].forEach((was) => ['Escape', 'Enter', ' ', 'a'].forEach((key) => expect(keysAfter(was, key)).toBe(was)));
});
