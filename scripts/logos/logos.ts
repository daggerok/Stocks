/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
/**
 * Ticker logos (api/stocks/logos/): one small PNG or JPEG per ticker. Wikidata names the logo file of a company (joined by SEC
 * CIK, by ticker only when the Wikidata item names no other CIK: a wrong logo is worse than no logo), Wikimedia Commons renders
 * it 120 px wide. Public domain, CC0, CC BY and CC BY-SA files only; an SVG is never stored, it could run script on the origin of
 * the site
 *
 * index.json is the file apps read, attribution.json names the source page of every file, credits.html gives the authors and
 * licences the CC BY and CC BY-SA files ask for, state.json lets a stopped run continue.
 * The module touches neither the disk nor the network itself: everything goes through LogosIo, one request at a time
 */

export const LOGOS_UA = 'stocks-ticker-logos/1.0 (https://github.com/daggerok/Stocks; Bun)';
/** raised when licenceOk accepts more: the files rejected for their licence before are looked at again at once */
export const LICENCE_RULES = 2;
export const SPARQL_URL = 'https://query.wikidata.org/sparql';
export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
export const THUMB_HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org'];
export const LOGO_WIDTH = 120; // a standard Wikimedia thumbnail step
export const MAX_LOGO_BYTES = 65536;
export const MAX_LOGO_SIDE = 512;
export const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
export const MAP_GAP_MS = 7 * 24 * 3600 * 1000; // the Wikidata map is read again after 7 days
export const REJECT_GAP_MS = 90 * 24 * 3600 * 1000; // a rejected file is looked at again after 90 days
export const TITLES_PER_REQUEST = 50;
export const ROUND_DOWNLOADS = 40;
export const ROUND_RECHECKS = 50;
export const ROUND_MS = 120000;
export const API_GAP_MS = 2000;
export const SLOW_API_GAP_MS = 5000; // after an API answer slower than 1 s
export const THUMB_GAP_MS = 1000;
export const RETRY_WAIT_S = 30; // when 429 or 503 carries no Retry-After
export const MAX_RETRY_WAIT_S = 120;
export const TRIES = 4;
export const REQUEST_TIMEOUT_MS = 90000;

const NETWORK_WAIT_S = 5; // after a network error, and after a maxlag answer
const STATE_EVERY = 25; // state.json is written after this many stored files
const MAX_FAILED_THUMBS = 3; // thumbnails in a row the server failed to render: the source is down, stop
const LOGO_TICKER = /^[A-Z0-9][A-Z0-9.-]{0,15}$/;

export type Company = { ticker: string; cik: number };
/** One SPARQL binding; logo and icon are Commons titles */
export type WikiRow = { item: string; ticker?: string; cik?: number; logo?: string; icon?: string };
export type Wanted = { item: string; title: string; how: 'cik' | 'cik+ticker' | 'ticker' };
export type Stored = { file: string; title: string; page: string; license: string; artist: string; item: string; how: string; sha1: string; bytes: number; width: number; height: number; checkedAt: string; by?: ByLicence };
/** only for a CC BY or CC BY-SA file: the licence address and the authors to name */
export type ByLicence = { url: string; credit: string };
export type Rejected = { reason: 'licence' | 'type' | 'too-large' | 'size' | 'missing'; sha1: string; checkedAt: string };
/** wanted and files by ticker, rejected by Commons title */
export type LogosState = { schemaVersion: 1; rules: number; checkedAt: string | null; wanted: Record<string, Wanted>; files: Record<string, Stored>; rejected: Record<string, Rejected> };
export type LogosReport = { stored: number; added: number; changed: number; dropped: number; rejected: number; pending: number; stopped: string | null };
export type LogosIo = {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  read: (name: string) => Uint8Array | null; // a file of the logos folder, null when missing
  write: (name: string, bytes: Uint8Array) => void; // atomic: temp file, then rename
  remove: (name: string) => void;
  list: () => string[]; // file names of the folder, sorted, [] when it is missing
  log: (line: string) => void;
};

// P414 stock exchange (Q13677 NYSE, Q82059 Nasdaq), P249 ticker symbol, P582 end time, P154 logo image, P8972 small logo or icon,
// P5531 Central Index Key
const LISTINGS_QUERY = `SELECT ?item ?ticker ?cik ?logo ?icon WHERE {
  VALUES ?ex { wd:Q13677 wd:Q82059 }
  ?item p:P414 ?st . ?st ps:P414 ?ex ; pq:P249 ?ticker .
  FILTER NOT EXISTS { ?st pq:P582 ?end }
  OPTIONAL { ?item wdt:P154 ?logo }
  OPTIONAL { ?item wdt:P8972 ?icon }
  OPTIONAL { ?item wdt:P5531 ?cik }
}`;
const CIK_QUERY = `SELECT ?item ?cik ?logo ?icon WHERE {
  ?item wdt:P5531 ?cik .
  OPTIONAL { ?item wdt:P154 ?logo }
  OPTIONAL { ?item wdt:P8972 ?icon }
  FILTER(BOUND(?logo) || BOUND(?icon))
}`;

// ---------------------------------------------------------------------------
// pure rules
// ---------------------------------------------------------------------------

export const tickerKey = (t: string): string => t.trim().toUpperCase().replace(/[./ ]/g, '-');

/** `File:<name>` of a Wikidata file address, null for any other text */
export function fileTitle(url: string): string | null {
  const mark = 'Special:FilePath/';
  const at = url.indexOf(mark);
  if (at < 0) return null;
  try {
    const name = decodeURIComponent(url.slice(at + mark.length)).replace(/_/g, ' ').trim();
    return name ? `File:${name}` : null;
  } catch { return null; }
}

/** The rows of a SPARQL JSON answer; a foreign shape gives [] */
export function parseBindings(json: unknown): WikiRow[] {
  const bindings = (json as any)?.results?.bindings;
  if (!Array.isArray(bindings)) return [];
  const out: WikiRow[] = [];
  for (const binding of bindings) {
    const value = (name: string): string => (typeof binding?.[name]?.value === 'string' ? binding[name].value : '');
    const item = value('item').split('/').pop() ?? '';
    if (!item) continue;
    const row: WikiRow = { item };
    const cik = Number(value('cik'));
    const logo = fileTitle(value('logo'));
    const icon = fileTitle(value('icon'));
    if (value('ticker')) row.ticker = tickerKey(value('ticker'));
    if (Number.isFinite(cik) && cik > 0) row.cik = cik;
    if (logo) row.logo = logo;
    if (icon) row.icon = icon;
    out.push(row);
  }
  return out;
}

type Item = { item: string; logos: string[]; icons: string[]; ciks: number[]; tickers: string[] };

function foldItems(rows: WikiRow[]): Item[] {
  const byId: Record<string, Item> = {};
  const add = <T>(list: T[], value: T | undefined): void => { if (value !== undefined && !list.includes(value)) list.push(value); };
  for (const row of rows) {
    const item = byId[row.item] ?? (byId[row.item] = { item: row.item, logos: [], icons: [], ciks: [], tickers: [] });
    add(item.logos, row.logo);
    add(item.icons, row.icon);
    add(item.ciks, row.cik);
    add(item.tickers, row.ticker);
  }
  const items = Object.keys(byId).sort().map((id) => byId[id]).filter((item) => item.logos.length || item.icons.length);
  for (const item of items) { item.logos.sort(); item.icons.sort(); }
  return items;
}

/** The logo of every company that has one; `current` keeps the title in use while Wikidata still lists it (no flapping) */
export function joinLogos(companies: Company[], listings: WikiRow[], byCik: WikiRow[], current: Record<string, { title: string }>): { wanted: Record<string, Wanted>; counts: { cik: number; cikTicker: number; ticker: number; otherCik: number; ambiguous: number } } {
  const cikItems: Record<string, Item[]> = {};
  const tickerItems: Record<string, Item[]> = {};
  for (const item of foldItems(listings.concat(byCik))) {
    for (const cik of item.ciks) (cikItems[cik] ?? (cikItems[cik] = [])).push(item);
    for (const ticker of item.tickers) (tickerItems[ticker] ?? (tickerItems[ticker] = [])).push(item);
  }
  const wanted: Record<string, Wanted> = {};
  const counts = { cik: 0, cikTicker: 0, ticker: 0, otherCik: 0, ambiguous: 0 };
  for (const company of companies) {
    const viaCik = cikItems[company.cik] ?? [];
    const viaTicker = tickerItems[tickerKey(company.ticker)] ?? [];
    let item: Item | null = null;
    let how: Wanted['how'] = 'cik';
    if (viaCik.length === 1) {
      item = viaCik[0];
      counts.cik += 1;
    } else if (viaCik.length > 1) {
      const both = viaCik.filter((candidate) => viaTicker.includes(candidate));
      if (both.length === 1) { item = both[0]; how = 'cik+ticker'; counts.cikTicker += 1; } else counts.ambiguous += 1;
    } else if (viaTicker.length) {
      const free = viaTicker.filter((candidate) => !candidate.ciks.length || candidate.ciks.includes(company.cik));
      if (free.length === 1) { item = free[0]; how = 'ticker'; counts.ticker += 1; } else if (free.length) counts.ambiguous += 1; else counts.otherCik += 1;
    }
    if (!item) continue;
    const titles = item.icons.length ? item.icons : item.logos;
    const kept = current[company.ticker]?.title;
    wanted[company.ticker] = { item: item.item, title: kept !== undefined && titles.includes(kept) ? kept : titles[0], how };
  }
  return { wanted, counts };
}

// cc-by-4.0, cc-by-sa-3.0-de, never -nc or -nd
const CC_BY = /^cc-by(-sa)?-([1-4]\.[05])(?:-([a-z]{2}))?(?:$|[-,])/;

/** Public domain (and marked as not copyrighted), CC0, CC BY or CC BY-SA; the last two are named in credits.html */
export function licenceOk(meta: { License?: string; Copyrighted?: string }): boolean {
  const license = String(meta.License ?? '').trim().toLowerCase();
  if (CC_BY.test(license)) return !/-(nc|nd)(-|$)/.test(license);
  return license.startsWith('cc0') || (license.startsWith('pd') && String(meta.Copyrighted ?? '').trim().toLowerCase() === 'false');
}

/** The licence address of a CC BY or CC BY-SA file: the one Commons states, else built from the code; null for other licences */
export function byLicenceUrl(license: string, stated: string): string | null {
  const match = CC_BY.exec(license.trim().toLowerCase());
  if (!match) return null;
  const url = stated.trim().replace(/^http:/, 'https:');
  if (url.startsWith('https://creativecommons.org/')) return url;
  return `https://creativecommons.org/licenses/by${match[1] ?? ''}/${match[2]}/${match[3] ? `${match[3]}/` : ''}`;
}

/** Type and size from the bytes themselves, null for anything that is not a PNG or a JPEG */
export function imageSize(bytes: Uint8Array): { type: 'png' | 'jpeg'; width: number; height: number } | null {
  const u16 = (at: number): number => bytes[at] * 256 + bytes[at + 1];
  const u32 = (at: number): number => u16(at) * 65536 + u16(at + 2);
  const startsWith = (at: number, want: number[]): boolean => want.every((value, i) => bytes[at + i] === value);
  if (startsWith(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return bytes.length >= 24 && startsWith(12, [0x49, 0x48, 0x44, 0x52]) ? { type: 'png', width: u32(16), height: u32(20) } : null;
  }
  if (!startsWith(0, [0xff, 0xd8])) return null;
  let at = 2;
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at += 1; continue; } // a fill byte
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { type: 'jpeg', width: u16(at + 7), height: u16(at + 5) };
    const length = u16(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}

export function thumbUrlOk(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && THUMB_HOSTS.includes(parsed.host);
  } catch { return false; }
}

export const logoFile = (ticker: string, type: 'png' | 'jpeg'): string => `${ticker}.${type === 'png' ? 'png' : 'jpg'}`;

export const emptyState = (): LogosState => ({ schemaVersion: 1, rules: LICENCE_RULES, checkedAt: null, wanted: {}, files: {}, rejected: {} });

/** A missing, broken or foreign file gives the empty state; an entry whose file is not named after its ticker is left out */
export function parseState(text: string | null): LogosState {
  let raw: any = null;
  try { raw = JSON.parse(text ?? ''); } catch { return emptyState(); }
  const isRecord = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isRecord(raw) || raw.schemaVersion !== 1 || !isRecord(raw.wanted) || !isRecord(raw.files) || !isRecord(raw.rejected)) return emptyState();
  const files: Record<string, Stored> = {};
  for (const ticker of Object.keys(raw.files)) {
    const file = raw.files[ticker]?.file;
    if (LOGO_TICKER.test(ticker) && (file === logoFile(ticker, 'png') || file === logoFile(ticker, 'jpeg'))) files[ticker] = raw.files[ticker];
  }
  const rejected: Record<string, Rejected> = {};
  for (const title of Object.keys(raw.rejected)) if (raw.rules === LICENCE_RULES || raw.rejected[title]?.reason !== 'licence') rejected[title] = raw.rejected[title];
  return { schemaVersion: 1, rules: LICENCE_RULES, checkedAt: typeof raw.checkedAt === 'string' ? raw.checkedAt : null, wanted: raw.wanted, files, rejected };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Milliseconds since an ISO stamp; an unreadable stamp is infinitely old */
const ageMs = (stamp: string | null | undefined, nowMs: number): number => { const at = Date.parse(String(stamp ?? '')); return Number.isFinite(at) ? nowMs - at : Infinity; };

export function planRound(state: LogosState, tickers: string[], nowMs: number): { fetch: string[]; recheck: string[]; drop: string[] } {
  const listed: Record<string, true> = {};
  for (const ticker of tickers) listed[ticker] = true;
  const stored = Object.keys(state.files).sort();
  const drop = stored.filter((ticker) => !listed[ticker] || !state.wanted[ticker]);
  const fetch = Object.keys(listed).sort().filter((ticker) => {
    const title = state.wanted[ticker]?.title;
    if (title === undefined || title === state.files[ticker]?.title) return false;
    const rejected = state.rejected[title];
    return !rejected || ageMs(rejected.checkedAt, nowMs) >= REJECT_GAP_MS;
  });
  const recheck = stored.filter((ticker) => !drop.includes(ticker) && !fetch.includes(ticker))
    .sort((a, b) => byText(state.files[a].checkedAt, state.files[b].checkedAt) || byText(a, b));
  return { fetch, recheck, drop };
}

/** Rows equal to the previous ones keep the previous stamp, so an unchanged round leaves the text as it was */
function keptStamp(rows: unknown[], previous: unknown, stamp: string): string {
  const prev = previous as { rows?: unknown; generatedAt?: unknown } | null | undefined;
  return typeof prev?.generatedAt === 'string' && JSON.stringify(prev.rows) === JSON.stringify(rows) ? prev.generatedAt : stamp;
}

export function indexDocument(files: Record<string, Stored>, previous: unknown, stamp: string) {
  const rows = Object.keys(files).sort().map((ticker) => [ticker, files[ticker].file, files[ticker].width, files[ticker].height]);
  return {
    schemaVersion: 1, generatedAt: keptStamp(rows, previous, stamp),
    source: 'Wikidata (P154, P8972) and Wikimedia Commons thumbnails; public domain, CC0, CC BY and CC BY-SA files; see credits.html',
    width: LOGO_WIDTH, count: rows.length, fields: ['ticker', 'file', 'width', 'height'], rows,
  };
}

export function attributionDocument(files: Record<string, Stored>, previous: unknown, stamp: string) {
  const rows = Object.keys(files).sort().map((ticker) => { const f = files[ticker]; return [ticker, f.file, f.title, f.page, f.license, f.artist, f.item]; });
  return {
    schemaVersion: 1, generatedAt: keptStamp(rows, previous, stamp),
    notice: 'Logos are trademarks of their owners and are shown only to identify the listed company; no affiliation or endorsement. Image files: Wikimedia Commons, resized, each under the licence named here; authors and licence links in credits.html',
    fields: ['ticker', 'file', 'title', 'page', 'license', 'artist', 'item'], rows,
  };
}

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (url: string, text: string): string => (url.startsWith('https://') ? `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(text)}</a>` : escapeHtml(text));

/** credits.html: title, authors, source, licence and the change made, for every CC BY and CC BY-SA file. No stamp: same files, same text */
export function creditsPage(files: Record<string, Stored>): string {
  const byTitle: Record<string, { file: Stored; tickers: string[] }> = {};
  for (const ticker of Object.keys(files).sort()) {
    const file = files[ticker];
    if (file.by) (byTitle[file.title] ?? (byTitle[file.title] = { file, tickers: [] })).tickers.push(ticker);
  }
  const items = Object.keys(byTitle).sort().map((title) => {
    const { file, tickers } = byTitle[title];
    const by = file.by as ByLicence;
    return `<li>${link(file.page, title.replace(/^File:/, ''))} by ${escapeHtml(by.credit || 'the author named on the file page')}, ${link(by.url, file.license)} (${escapeHtml(tickers.join(', '))})</li>`;
  });
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Logo credits</title>',
    '<style>:root{color-scheme:light dark}body{font:14px/1.5 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;overflow-wrap:anywhere}li{margin:.3rem 0}</style>',
    '</head>',
    '<body>',
    '<h1>Logo credits</h1>',
    `<p>Company logos from Wikimedia Commons under Creative Commons licences. Change made to every file: resized to ${LOGO_WIDTH} px wide as PNG or JPEG. Copies under a ShareAlike licence are offered under the same licence. No warranty is given, and no author endorses this site. Logos are trademarks of their owners and only identify the listed company</p>`,
    '<p>The other logos are public domain or CC0: <a href="attribution.json">source of every file</a></p>',
    '<ul>',
    ...items,
    '</ul>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export const documentText = (doc: unknown): string => `${JSON.stringify(doc)}\n`;

/** Which logos folder survives a restore: the one with the newer index.json, the local one on a tie */
export function pickLogos(localIndexText: string | null, restoredIndexText: string | null): 'local' | 'restored' {
  if (localIndexText === null) return 'restored';
  if (restoredIndexText === null) return 'local';
  const stampOf = (text: string): string | null => { try { return String(JSON.parse(text)?.generatedAt ?? ''); } catch { return null; } };
  const local = stampOf(localIndexText);
  const restored = stampOf(restoredIndexText);
  if (local === null) return 'restored';
  return restored === null || local >= restored ? 'local' : 'restored';
}

export const logosLine = (r: LogosReport): string => `${r.stored} stored (+${r.added} new, ${r.changed} changed, ${r.dropped} dropped), ${r.rejected} rejected, ${r.pending} pending${r.stopped ? `; stopped: ${r.stopped}` : ''}`;

// ---------------------------------------------------------------------------
// requests, never two at once
// ---------------------------------------------------------------------------

/** Ends the work of a run on purpose: a spent budget or a limit */
class Stop extends Error {}
class StatusError extends Error {
  constructor(readonly status: number) { super(`HTTP ${status}`); }
}
/** The answer asks to come back later */
class Again { constructor(readonly seconds: number) {} }

type Kind = 'api' | 'thumb';
type Session = { io: LogosIo; lastStart: Record<Kind, number | null>; slowApi: boolean; guard: () => void };
type FileInfo = { thumb: string; page: string; sha1: string; license: string; artist: string; ok: boolean; by?: ByLicence };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function retryAfterSeconds(response: Response): number {
  const text = response.headers.get('retry-after');
  const seconds = text === null || !text.trim() ? NaN : Number(text);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds, MAX_RETRY_WAIT_S) : RETRY_WAIT_S;
}

async function request<T>(session: Session, kind: Kind, url: string, init: RequestInit & { headers?: Record<string, string> }, read: (response: Response) => Promise<T | Again>): Promise<T> {
  const { io } = session;
  let problem = '';
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    const last = session.lastStart[kind];
    const gap = kind === 'thumb' ? THUMB_GAP_MS : session.slowApi ? SLOW_API_GAP_MS : API_GAP_MS;
    const wait = last === null ? 0 : last + gap - io.now();
    if (wait > 0) await io.sleep(wait);
    session.guard();
    const started = io.now();
    session.lastStart[kind] = started;
    let waitSeconds = NETWORK_WAIT_S;
    try {
      const response = await io.fetch(url, { ...init, headers: { ...init.headers, 'User-Agent': LOGOS_UA }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (response.status === 429 || response.status === 503) {
        waitSeconds = retryAfterSeconds(response);
        problem = 'rate limited';
      } else if (!response.ok) {
        throw new StatusError(response.status);
      } else {
        const value = await read(response);
        if (!(value instanceof Again)) return value;
        waitSeconds = value.seconds;
        problem = 'rate limited';
      }
    } catch (error) {
      if (error instanceof StatusError || error instanceof SyntaxError || error instanceof Stop) throw error;
      problem = messageOf(error); // the network: try again
    } finally {
      if (kind === 'api') session.slowApi = io.now() - started > 1000;
    }
    if (attempt < TRIES) await io.sleep(waitSeconds * 1000);
  }
  throw new Error(problem);
}

async function sparql(session: Session, query: string): Promise<WikiRow[]> {
  const rows = await request(session, 'api', SPARQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
    body: `query=${encodeURIComponent(query)}`,
  }, async (response) => parseBindings(await response.json()));
  // both lists hold thousands of rows: an empty one is a broken answer, and joining it would drop every logo
  if (!rows.length) throw new Error('Wikidata answered no rows');
  return rows;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
const plainText = (html: unknown, max = 200): string => String(html ?? '').replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#(\d{1,6})|(amp|lt|gt|quot|nbsp));/g, (_, code, name) => (code ? String.fromCodePoint(Number(code)) : ENTITIES[name]))
  .replace(/\s+/g, ' ').trim().slice(0, max);

/** The file facts by asked title: null for a file Commons does not have, no entry when the answer left the title out */
async function imageInfo(session: Session, titles: string[]): Promise<Record<string, FileInfo | null>> {
  const body = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1', maxlag: '5', prop: 'imageinfo', titles: titles.slice().sort().join('|'),
    iiprop: 'url|size|mime|sha1|extmetadata', iiextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Copyrighted|Artist|Attribution|Credit', iiurlwidth: String(LOGO_WIDTH),
  }).toString();
  const json: any = await request(session, 'api', COMMONS_API, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }, async (response) => {
    const answer: any = await response.json();
    return answer?.error?.code === 'maxlag' ? new Again(NETWORK_WAIT_S) : answer;
  });
  if (!Array.isArray(json?.query?.pages)) throw new Error(`Commons: ${json?.error?.code ?? 'unexpected answer'}`);
  const renamed: Record<string, string> = {};
  for (const move of [].concat(json.query.normalized ?? [], json.query.redirects ?? []) as Array<{ from: string; to: string }>) renamed[move.from] = move.to;
  const pages: Record<string, any> = {};
  for (const page of json.query.pages) pages[String(page?.title)] = page;
  const out: Record<string, FileInfo | null> = {};
  for (const title of titles) {
    let name = title;
    for (let hop = 0; hop < 5 && renamed[name] !== undefined && renamed[name] !== name; hop += 1) name = renamed[name];
    const page = pages[name];
    const info = page?.imageinfo?.[0];
    if (info) {
      const meta = (key: string, max?: number): string => plainText(info.extmetadata?.[key]?.value, max);
      const licenceUrl = byLicenceUrl(meta('License'), meta('LicenseUrl', 500));
      out[title] = {
        thumb: String(info.thumburl ?? ''), page: String(info.descriptionurl ?? ''), sha1: String(info.sha1 ?? ''),
        license: meta('LicenseShortName') || meta('License'), artist: meta('Artist'), ok: licenceOk({ License: meta('License'), Copyrighted: meta('Copyrighted') }),
        // the attribution text the author asks for, else the author, else the credit line of the file page
        ...(licenceUrl ? { by: { url: licenceUrl, credit: meta('Attribution', 500) || meta('Artist', 500) || meta('Credit', 500) } } : {}),
      };
    } else if (page && !json.continue) out[title] = null; // with `continue` the answer was cut: the title is asked again later
  }
  return out;
}

type Image = { bytes: Uint8Array; type: 'png' | 'jpeg'; width: number; height: number };

async function thumbnail(session: Session, url: string): Promise<Image | Rejected['reason']> {
  if (!thumbUrlOk(url)) return 'type';
  return request<Image | Rejected['reason']>(session, 'thumb', url, {}, async (response) => {
    if (response.url && !thumbUrlOk(response.url)) return 'type';
    if (Number(response.headers.get('content-length') ?? 0) > MAX_LOGO_BYTES) { await response.body?.cancel(); return 'too-large'; }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_LOGO_BYTES) return 'too-large';
    const size = imageSize(bytes);
    if (!size) return 'type';
    if (Math.min(size.width, size.height) < 1 || Math.max(size.width, size.height) > MAX_LOGO_SIDE) return 'size';
    return { bytes, type: size.type, width: size.width, height: size.height };
  });
}

// ---------------------------------------------------------------------------
// one run
// ---------------------------------------------------------------------------

const isoStamp = (ms: number): string => `${new Date(ms).toISOString().slice(0, 19)}Z`;

/**
 * One round: the Wikidata map when it is due, then new and changed logos, then a recheck of the oldest stored ones. `all` has no
 * budget (the first fill), else at most ROUND_DOWNLOADS downloads, ROUND_RECHECKS rechecks and ROUND_MS. Never throws for the
 * source: the reason is in `stopped` and the next run continues from state.json
 */
export async function runLogos(io: LogosIo, companies: Company[], options: { all: boolean; fresh?: boolean }): Promise<LogosReport> {
  const started = io.now();
  const stamp = (): string => isoStamp(io.now());
  const readText = (name: string): string | null => { const bytes = io.read(name); return bytes === null ? null : new TextDecoder().decode(bytes); };
  const readDocument = (name: string): unknown => { try { return JSON.parse(readText(name) ?? ''); } catch { return null; } };
  const writeText = (name: string, text: string): void => { if (readText(name) !== text) io.write(name, new TextEncoder().encode(text)); };

  const state = parseState(readText('state.json'));
  const saveState = (): void => writeText('state.json', documentText(state));
  const report: LogosReport = { stored: 0, added: 0, changed: 0, dropped: 0, rejected: 0, pending: 0, stopped: null };
  const session: Session = {
    io, lastStart: { api: null, thumb: null }, slowApi: false,
    guard: () => { if (!options.all && io.now() - started > ROUND_MS) throw new Stop('time budget'); },
  };
  let downloads = 0;
  let failedThumbs = 0;
  let unsaved = 0;

  const present = io.list();
  for (const ticker of Object.keys(state.files)) if (!present.includes(state.files[ticker].file)) delete state.files[ticker];

  const drop = (ticker: string): void => {
    io.remove(state.files[ticker].file);
    delete state.files[ticker];
    report.dropped += 1;
  };
  const reject = (title: string, reason: Rejected['reason'], sha1: string): void => {
    state.rejected[title] = { reason, sha1, checkedAt: stamp() };
    report.rejected += 1;
  };
  /** Downloads one file for every ticker that wants it. False: the server failed on this file, it stays for a later run */
  const store = async (title: string, info: FileInfo, tickers: string[]): Promise<boolean> => {
    if (!options.all && downloads >= ROUND_DOWNLOADS) throw new Stop('download budget');
    if (thumbUrlOk(info.thumb)) downloads += 1;
    let image: Image | Rejected['reason'];
    try {
      image = await thumbnail(session, info.thumb);
      failedThumbs = 0;
    } catch (error) {
      if (!(error instanceof StatusError)) throw error;
      // one file that Commons cannot render must not end every run at the same place; a 403 is a block and ends it
      if ([400, 404, 410].includes(error.status)) image = 'missing';
      else {
        failedThumbs += 1;
        if (error.status < 500 || failedThumbs >= MAX_FAILED_THUMBS) throw error;
        io.log(`[ logos     ] ${title}: ${error.message}, left for a later run`);
        return false;
      }
    }
    if (typeof image === 'string') { reject(title, image, info.sha1); return true; }
    for (const ticker of tickers) {
      const old = state.files[ticker];
      const total = Object.keys(state.files).reduce((sum, key) => sum + (key === ticker ? 0 : state.files[key].bytes), 0);
      if (total + image.bytes.length > MAX_TOTAL_BYTES) throw new Stop('total size limit');
      const file = logoFile(ticker, image.type);
      io.write(file, image.bytes);
      const other = logoFile(ticker, image.type === 'png' ? 'jpeg' : 'png');
      if (io.list().includes(other)) io.remove(other);
      const wanted = state.wanted[ticker];
      state.files[ticker] = { file, title, page: info.page, license: info.license, artist: info.artist, item: wanted.item, how: wanted.how, sha1: info.sha1, bytes: image.bytes.length, width: image.width, height: image.height, checkedAt: stamp(), ...(info.by ? { by: info.by } : {}) };
      if (old) report.changed += 1; else report.added += 1;
      unsaved += 1;
      if (unsaved >= STATE_EVERY) { saveState(); unsaved = 0; }
    }
    delete state.rejected[title];
    return true;
  };

  let pending: string[] = [];
  try {
    if (options.fresh || ageMs(state.checkedAt, io.now()) > MAP_GAP_MS) {
      try {
        const listings = await sparql(session, LISTINGS_QUERY);
        const byCik = await sparql(session, CIK_QUERY);
        state.wanted = joinLogos(companies, listings, byCik, state.files).wanted;
        state.checkedAt = stamp();
        saveState();
      } catch (error) {
        io.log(`[ logos     ] the Wikidata list was not read: ${messageOf(error)}`);
        if (!Object.keys(state.wanted).length) throw new Stop('no Wikidata map');
      }
    }

    const plan = planRound(state, companies.map((company) => company.ticker), io.now());
    plan.drop.forEach(drop);
    pending = plan.fetch;

    const byTitle: Record<string, string[]> = {};
    for (const ticker of plan.fetch) { const title = state.wanted[ticker].title; (byTitle[title] ?? (byTitle[title] = [])).push(ticker); }
    const titles = Object.keys(byTitle);
    try {
      for (let at = 0; at < titles.length; at += TITLES_PER_REQUEST) {
        if (!options.all && downloads >= ROUND_DOWNLOADS) throw new Stop('download budget');
        const batch = titles.slice(at, at + TITLES_PER_REQUEST);
        const infos = await imageInfo(session, batch);
        for (const title of batch) {
          const info = infos[title];
          if (info === undefined) continue;
          if (info === null) reject(title, 'missing', '');
          else if (!info.ok) reject(title, 'licence', info.sha1);
          else if (!(await store(title, info, byTitle[title]))) continue;
          pending = pending.filter((ticker) => !byTitle[title].includes(ticker));
        }
      }
    } catch (error) {
      // the download budget and the size limit end the downloads only, the recheck still runs
      if (!(error instanceof Stop) || error.message === 'time budget') throw error;
      report.stopped = error.message;
    }

    const recheck: Record<string, string[]> = {};
    for (const ticker of plan.recheck.slice(0, ROUND_RECHECKS)) { const title = state.files[ticker].title; (recheck[title] ?? (recheck[title] = [])).push(ticker); }
    const oldTitles = Object.keys(recheck);
    if (oldTitles.length) {
      const infos = await imageInfo(session, oldTitles);
      for (const title of oldTitles) {
        const info = infos[title];
        const tickers = recheck[title];
        if (info === undefined) continue;
        if (info === null || !info.ok) {
          reject(title, info === null ? 'missing' : 'licence', info?.sha1 ?? '');
          tickers.forEach(drop);
          continue;
        }
        const stale = tickers.filter((ticker) => state.files[ticker].sha1 !== info.sha1);
        for (const ticker of tickers) {
          if (stale.includes(ticker)) continue;
          // the same picture may get another licence or author on its page: the credits follow
          const file = state.files[ticker];
          Object.assign(file, { page: info.page, license: info.license, artist: info.artist, checkedAt: stamp() });
          if (info.by) file.by = info.by; else delete file.by;
        }
        if (!stale.length || !(await store(title, info, stale))) continue;
        if (state.rejected[title]) stale.forEach(drop); // the new version of the file is not usable
      }
    }
  } catch (error) {
    report.stopped = messageOf(error);
  }

  const listed: Record<string, Stored> = {};
  for (const company of companies) if (state.files[company.ticker]) listed[company.ticker] = state.files[company.ticker];
  writeText('index.json', documentText(indexDocument(listed, readDocument('index.json'), stamp())));
  writeText('attribution.json', documentText(attributionDocument(listed, readDocument('attribution.json'), stamp())));
  writeText('credits.html', creditsPage(listed));
  saveState();
  report.stored = Object.keys(state.files).length;
  report.pending = pending.length;
  return report;
}
