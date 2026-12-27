/// <reference types="bun" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { CONTROL_TIPS } from './tips';

test('every described control is on the page, has all four parts in EN and RU and no second title in the markup', () => {
  const html = readFileSync(join(__dirname, '..', '..', 'index.html'), 'utf8');
  Object.keys(CONTROL_TIPS).forEach((id) => {
    const tag = (new RegExp(`<[a-z]+ [^>]*id="${id}"[^>]*>`).exec(html) ?? [''])[0];
    expect([id, tag !== '', /title=/.test(tag)]).toEqual([id, true, false]);
    const { name, does, example, use } = CONTROL_TIPS[id];
    [name, does, example, use].forEach((part) => { expect(part.en.trim()).not.toBe(''); expect(part.ru.trim()).not.toBe(''); });
  });
});
