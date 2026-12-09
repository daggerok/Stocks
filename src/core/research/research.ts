/// <reference lib="esnext" />
/**
 * The owner's research data of the ticker page: the edited DCF inputs (user-data/dcf/<T>.json). They live in the browser and are exported to files with these exact names; the committed
 * files are the starting state (each folder has an index.json, the site has no directory listing). A browser copy wins and is
 * "not exported" until its text equals the repo file or the last export. No DOM
 */

export const RESEARCH_SCHEMA_VERSION = 1;
/** dcf: the edited DCF inputs of the ticker page (owner answer N39), file format in src/core/dcf */
export type ResearchKind = 'dcf';
export const RESEARCH_KINDS: ResearchKind[] = ['dcf'];

/** user-data/<kind>/<T>.json */
export const researchFileName = (kind: ResearchKind, ticker: string): string => `${ticker}.json`;
export const researchRepoPath = (kind: ResearchKind, ticker: string): string => `user-data/${kind}/${researchFileName(kind, ticker)}`;

/** The text a record shows: the browser copy when there is one, else the repo file; exported = equal to the repo or to the last export */
export function recordState(repoText: string | null, browserText: string | null, lastExported: string | null): { text: string | null; source: 'browser' | 'repo' | 'none'; exported: boolean } {
  if (browserText === null) return { text: repoText, source: repoText === null ? 'none' : 'repo', exported: true };
  return { text: browserText, source: 'browser', exported: browserText === repoText || browserText === lastExported };
}

/** The file list of a user-data folder index.json ({ schemaVersion, files }); anything else gives an empty list */
export function indexFiles(data: unknown): string[] {
  const files = data && typeof data === 'object' ? (data as { files?: unknown }).files : null;
  return Array.isArray(files) ? files.filter((f): f is string => typeof f === 'string') : [];
}
