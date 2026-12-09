/// <reference types="bun" />
/// <reference types="node" />
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { indexFiles, recordState, RESEARCH_KINDS, researchFileName, researchRepoPath } from '.';

describe('research', () => {
  test('each user-data index.json lists exactly the files of its folder (the browser has no directory listing)', () => {
    RESEARCH_KINDS.forEach((kind) => {
      const dir = join(__dirname, '..', '..', '..', 'user-data', kind);
      const files = readdirSync(dir).filter((f) => f !== 'index.json' && !f.startsWith('.')).sort();
      expect(indexFiles(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))).slice().sort()).toEqual(files);
    });
    expect([researchFileName('dcf', 'GOOGL'), researchRepoPath('dcf', 'GOOGL')]).toEqual(['GOOGL.json', 'user-data/dcf/GOOGL.json']);
  });

  test('browser copy wins; exported when equal to the repo file or the last export', () => {
    expect(recordState(null, null, null)).toEqual({ text: null, source: 'none', exported: true });
    expect(recordState('a', null, null)).toEqual({ text: 'a', source: 'repo', exported: true });
    expect(recordState('a', 'b', null)).toEqual({ text: 'b', source: 'browser', exported: false });
    expect(recordState('a', 'b', 'b').exported).toBe(true);
    expect(recordState(null, 'a', null).exported).toBe(false);
  });
});
