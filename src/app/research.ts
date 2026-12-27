/// <reference types="bun" />
/**
 * @file DCF inputs saved in this browser or committed in user-data, their export and import
 */
import { t } from '../core/i18n';
import { iconButtonHtml, iconFileHtml } from '../core/screener-ui';
import { DCF_DOC_FULL_VERSION, DCF_DOC_SCHEMA_VERSION, DcfDoc, dcfDocText, parseDcfDoc } from '../core/dcf';
import { indexFiles, recordState, RESEARCH_KINDS, researchFileName, ResearchKind } from '../core/research';
import { RESEARCH_KEY, DCF_KEY, FETCH_TIMEOUT_MS } from './constants';
import { tickerPage } from './state';
import { late } from './late';
import { lsSet, lsRemove, lsGetJson, escapeHtml, downloadText } from './helpers';
import { fetchJson } from './feed';

// ---- ticker page sections of plan stage 7: overview, statements, long-run charts, peers, DCF ----

type ResearchStore = {
  index: Record<ResearchKind, string[] | null>; // file lists of user-data/<kind>/index.json, null until loaded
  repo: Record<ResearchKind, Record<string, string | null>>; // committed texts by ticker (null: not in the repo), loaded on demand
  browser: Record<ResearchKind, Record<string, string>>; // texts saved in this browser (they win)
  exported: Record<string, string>; // '<kind>/<T>' -> text of the last export or import
};

export const research: ResearchStore = {
  index: { dcf: null },
  repo: { dcf: {} },
  browser: { dcf: {} }, // dcf: the edited DCF inputs per ticker (user-data/dcf/<T>.json, owner answer N39)
  exported: {},
};

export function restoreResearch(): void {
  const saved = lsGetJson(RESEARCH_KEY, null);
  if (saved && typeof saved === 'object') {
    RESEARCH_KINDS.forEach(kind => {
      const texts = saved[kind];
      if (texts && typeof texts === 'object') Object.keys(texts).forEach(ticker => { if (typeof texts[ticker] === 'string') research.browser[kind][ticker] = texts[ticker]; });
    });
    if (saved.exported && typeof saved.exported === 'object') Object.keys(saved.exported).forEach(key => { if (typeof saved.exported[key] === 'string') research.exported[key] = saved.exported[key]; });
  }
  // DCF inputs saved before they became research data: each ticker becomes a dcf record once, then the old key goes
  const dcfState = lsGetJson(DCF_KEY, null);
  if (dcfState && typeof dcfState === 'object') {
    Object.keys(dcfState).forEach(ticker => {
      const f = dcfState[ticker];
      if (!f || typeof f !== 'object' || research.browser.dcf[ticker]) return;
      const parsed = parseDcfDoc(JSON.stringify({ epsSource: 'reported', ...f, schemaVersion: DCF_DOC_FULL_VERSION, ticker }), ticker);
      if (parsed.doc) research.browser.dcf[ticker] = dcfDocText(parsed.doc);
    });
    persistResearch();
    lsRemove(DCF_KEY);
  }
}

export function persistResearch(): void {
  lsSet(RESEARCH_KEY, JSON.stringify({ schemaVersion: 1, dcf: research.browser.dcf, exported: research.exported }));
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

/** The committed file of a ticker (user-data/<kind>/), read once: the folder index first, the file only when the index lists it */
export async function loadRepoResearch(kind: ResearchKind, ticker: string): Promise<void> {
  if (Object.prototype.hasOwnProperty.call(research.repo[kind], ticker)) return;
  if (research.index[kind] === null) {
    try { research.index[kind] = indexFiles(await fetchJson(`./user-data/${kind}/index.json`)); } catch (error) {
      research.index[kind] = [];
      console.warn(`user-data/${kind}/index.json unavailable:`, error);
    }
  }
  const file = researchFileName(kind, ticker);
  const files = research.index[kind] || [];
  let text: string | null = null;
  if (files.indexOf(file) >= 0) {
    try { text = await fetchText(`./user-data/${kind}/${encodeURIComponent(file)}`); } catch (error) { console.warn(`user-data/${kind}/${file} unavailable:`, error); }
  }
  research.repo[kind][ticker] = text;
}

function researchRecord(kind: ResearchKind, ticker: string): { text: string | null; source: 'browser' | 'repo' | 'none'; exported: boolean } {
  const repo = Object.prototype.hasOwnProperty.call(research.repo[kind], ticker) ? research.repo[kind][ticker] : null;
  const browser = Object.prototype.hasOwnProperty.call(research.browser[kind], ticker) ? research.browser[kind][ticker] : null;
  return recordState(repo, browser, research.exported[`${kind}/${ticker}`] ?? null);
}

export function saveResearch(kind: ResearchKind, ticker: string, text: string): void {
  research.browser[kind][ticker] = text;
  persistResearch();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The file of a record: the saved inputs, or no own inputs at all when nothing was changed */
function researchText(kind: ResearchKind, ticker: string): string {
  return dcfDocText(savedDcfDoc(ticker) ?? { schemaVersion: DCF_DOC_SCHEMA_VERSION, ticker });
}

/** Downloads the file of a record under its user-data name; returns what was downloaded */
export function exportResearch(kind: ResearchKind, ticker: string): { fileName: string; text: string } {
  const text = researchText(kind, ticker);
  const fileName = researchFileName(kind, ticker);
  downloadText(text, fileName, 'application/json');
  research.exported[`${kind}/${ticker}`] = text;
  persistResearch();
  late.renderTickerPage();
  return { fileName, text };
}

/** Reads an exported file of the open ticker; the kind comes from the file name or the content */
export function importResearchText(kind: ResearchKind, ticker: string, text: string): string[] {
  let canonical = '';
  let errors: string[] = [];
  if (kind === 'dcf') { const parsed = parseDcfDoc(text, ticker); errors = parsed.errors; if (parsed.doc) canonical = dcfDocText(parsed.doc); }
  const file = researchFileName(kind, ticker);
  tickerPage.messageAt = kind;
  if (!canonical) tickerPage.message = t('research.importFailed', { errors: errors.join('; ') });
  else {
    saveResearch(kind, ticker, canonical);
    research.exported[`${kind}/${ticker}`] = canonical;
    persistResearch();
    tickerPage.message = t('research.imported', { file });
  }
  late.renderTickerPage();
  return errors;
}

export async function importResearchFiles(kind: ResearchKind, files: any): Promise<void> {
  const ticker = tickerPage.ticker;
  const list: any[] = files ? Array.from(files) : [];
  for (const file of list) if (ticker) importResearchText(kind, ticker, await file.text());
}

export function researchToolsHtml(kind: ResearchKind, ticker: string): string {
  const record = researchRecord(kind, ticker);
  const file = researchFileName(kind, ticker);
  const folder = `user-data/${kind}/`;
  const where = record.source === 'browser' ? t('research.saved') : record.source === 'repo' ? t('research.fromRepo') : '';
  return `<span class="scr-ed-actions">
    ${where ? `<span class="scr-muted">${escapeHtml(where)}</span>` : ''}
    ${record.exported ? '' : `<span class="scr-flag" data-research-flag="${kind}" title="${escapeHtml(t('screener.notExported.tip'))}">${escapeHtml(t('screener.notExported'))}</span>`}
    ${iconButtonHtml('export', t('research.export.tip', { file, folder }), `data-tp-act="research-export" data-kind="${kind}"`)}
    ${iconFileHtml('import', t('research.import.tip', { file }), `<input type="file" data-research-import="${kind}" accept=".json,application/json" hidden />`)}
    ${record.source === 'browser' ? `<button type="button" class="dd-act" data-tp-act="research-delete" data-kind="${kind}" title="${escapeHtml(t('research.delete.tip'))}">${escapeHtml(t('research.delete'))}</button>` : ''}
  </span>`;
}

/** The saved inputs of a ticker (this browser, else user-data/dcf/<T>.json), null when there are none or the file is broken */
export function savedDcfDoc(ticker: string): DcfDoc | null {
  const record = researchRecord('dcf', ticker);
  const parsed = record.text ? parseDcfDoc(record.text, ticker) : null;
  return parsed && parsed.doc ? parsed.doc : null;
}
