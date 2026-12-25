/// <reference types="bun" />
/// <reference lib="esnext" />
// The column filter engine of main.tsx (section 3b, the block shared with the ETF apps): cut out of the page and run as it is
import { describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type ColType = 'string' | 'date';
type Compiled = { ok: true; test: (num: number, text: string) => boolean } | { ok: false; error: string } | null;
const page = readFileSync(join(__dirname, 'main.tsx'), 'utf8');
const block = page.slice(page.indexOf('// 3b. Column types'), page.indexOf('// 4. Feed loading'));
const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(`const DAY_MS = 86400000;\n${block}`);
const engine = new Function(`${js}\nreturn { compileFilter, parseCellValue };`)() as {
  compileFilter: (input: string, type: ColType, now?: number) => Compiled;
  parseCellValue: (text: string, type: ColType) => number;
};
const kept = (filter: string, type: ColType, cells: string[], now?: number): string[] => {
  const compiled = engine.compileFilter(filter, type, now);
  if (!compiled || !compiled.ok) throw new Error(`${filter} does not compile`);
  return cells.filter(cell => compiled.test(engine.parseCellValue(cell, type), cell.toLowerCase()));
};

describe('column filter engine', () => {
  test('a regular expression with g or y matches every row, not every second one', () => {
    const rows = ['Apple one', 'Apple two', 'Apple three', 'plum'];
    ['/apple/', '/apple/g', '/apple/y', '/apple/gi'].forEach(filter => expect(kept(filter, 'string', rows)).toEqual(rows.slice(0, 3)));
  });

  test('-1m and -1y stop at the last day of a shorter month', () => {
    const march = Date.UTC(2026, 2, 31, 12);
    expect(kept('-1m', 'date', ['2026-02-27', '2026-02-28', '2026-03-03'], march)).toEqual(['2026-02-28']);
    expect(kept('-13m', 'date', ['2025-02-28', '2025-03-03'], march)).toEqual(['2025-02-28']);
    expect(kept('+1m', 'date', ['2027-01-30', '2027-01-31'], Date.UTC(2026, 11, 31))).toEqual(['2027-01-31']);
    expect(kept('-1y', 'date', ['2027-02-28', '2027-03-01'], Date.UTC(2028, 1, 29))).toEqual(['2027-02-28']);
    expect(kept('-2w', 'date', ['2026-03-17', '2026-03-18'], march)).toEqual(['2026-03-17']);
  });

  test('today is the day of the browser clock, not of UTC', () => {
    const zone = process.env.TZ;
    const days = ['2026-12-06', '2026-12-07', '2026-12-08'];
    try {
      process.env.TZ = 'America/New_York';
      setSystemTime(new Date('2026-12-08T01:30:00Z')); // 20:30 on December 7 in New York
      expect(kept('today', 'date', days)).toEqual(['2026-12-07']);
      expect(kept('yesterday', 'date', days)).toEqual(['2026-12-06']);
      process.env.TZ = 'Asia/Tokyo';
      setSystemTime(new Date('2026-12-07T23:00:00Z')); // 08:00 on December 8 in Tokyo
      expect(kept('today', 'date', days)).toEqual(['2026-12-08']);
    } finally {
      setSystemTime();
      if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
    }
  });
});
