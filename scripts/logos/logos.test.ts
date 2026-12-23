/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import {
  COMMONS_API, byLicenceUrl, creditsPage, fileTitle, imageSize, joinLogos, licenceOk, LOGOS_UA, parseBindings, parseState, pickLogos, runLogos, SPARQL_URL, thumbUrlOk, tickerKey,
  type Company, type LogosIo, type LogosState, type WikiRow,
} from './logos';

const PNG_120x40 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 120, 0, 0, 0, 40, 8, 6, 0, 0, 0]);
const JPEG_120x120 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 120, 0, 120, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]);
const GIF = new Uint8Array(26);
GIF.set(new TextEncoder().encode('GIF89a'));

const HOUR = 3600 * 1000;
const FILE = (title: string) => `https://commons.wikimedia.org/wiki/${title.replace(/ /g, '_')}`;

type Info = { sha1: string; license: string; copyrighted: string; thumb: string };
const free = (sha1: string, thumb: string): Info => ({ sha1, license: 'pd', copyrighted: 'False', thumb });

/** A fake world: the logos folder, the clock and the three sources */
function world() {
  const files = new Map<string, Uint8Array>();
  const requests: Array<{ url: string; userAgent: string; body: string }> = [];
  const sleeps: number[] = [];
  const logs: string[] = [];
  const w = {
    files, requests, sleeps, logs,
    clock: Date.UTC(2026, 11, 23, 4, 0, 0),
    maxInFlight: 0,
    map: [] as WikiRow[],
    infos: {} as Record<string, Info>,
    thumbs: {} as Record<string, Uint8Array>,
    /** answers given before the normal ones, by the start of the address */
    first: [] as Array<{ url: string; status: number; headers?: Record<string, string>; body?: string }>,
    text: (name: string): string => new TextDecoder().decode(files.get(name)),
    json: (name: string): any => JSON.parse(w.text(name)),
    thumbRequests: () => requests.filter((r) => r.url !== SPARQL_URL && r.url !== COMMONS_API).map((r) => r.url),
    titles: () => requests.filter((r) => r.url === COMMONS_API).map((r) => new URLSearchParams(r.body).get('titles')),
    images: () => Array.from(files.keys()).filter((name) => /\.(png|jpg)$/.test(name)).sort(),
    clear: () => { requests.length = 0; sleeps.length = 0; },
    run: (companies: Company[], all: boolean) => runLogos(io, companies, { all }),
  };
  const uri = (title: string): string => `http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(title.slice('File:'.length))}`;
  const answer = (url: string, body: string): Response => {
    const at = w.first.findIndex((r) => url.startsWith(r.url));
    if (at >= 0) { const [r] = w.first.splice(at, 1); return new Response(r.body ?? '', { status: r.status, headers: r.headers }); }
    if (url === SPARQL_URL) {
      const listings = decodeURIComponent(body).includes('P414');
      const bindings = w.map.map((r) => ({
        item: { value: `http://www.wikidata.org/entity/${r.item}` }, cik: { value: String(r.cik) },
        ...(r.logo ? { logo: { value: uri(r.logo) } } : {}), ...(listings ? { ticker: { value: `X${r.item}` } } : {}),
      }));
      return Response.json({ results: { bindings } });
    }
    if (url === COMMONS_API) {
      const pages = (new URLSearchParams(body).get('titles') ?? '').split('|').map((title) => {
        const info = w.infos[title];
        if (!info) return { title, missing: true };
        return { title, imageinfo: [{ thumburl: info.thumb, descriptionurl: FILE(title), sha1: info.sha1, extmetadata: { License: { value: info.license }, Copyrighted: { value: info.copyrighted }, LicenseShortName: { value: 'Public domain' }, Artist: { value: '<b>Demo</b> Co' } } }] };
      });
      return Response.json({ query: { pages } });
    }
    return w.thumbs[url] ? new Response(w.thumbs[url] as unknown as BodyInit) : new Response('', { status: 404 });
  };
  let inFlight = 0;
  const io: LogosIo = {
    fetch: async (url, init) => {
      const body = String(init?.body ?? '');
      requests.push({ url, userAgent: new Headers(init?.headers).get('user-agent') ?? '', body });
      inFlight += 1;
      w.maxInFlight = Math.max(w.maxInFlight, inFlight);
      await Promise.resolve();
      inFlight -= 1;
      return answer(url, body);
    },
    sleep: async (ms) => { sleeps.push(ms); w.clock += ms; },
    now: () => w.clock,
    read: (name) => files.get(name) ?? null,
    write: (name, bytes) => { files.set(name, bytes); },
    remove: (name) => { files.delete(name); },
    list: () => Array.from(files.keys()).sort(),
    log: (line) => { logs.push(line); },
  };
  return w;
}

const FOUR: Company[] = [{ ticker: 'AAAA', cik: 1 }, { ticker: 'BBBB', cik: 2 }, { ticker: 'CCCC', cik: 3 }, { ticker: 'DDDD', cik: 4 }];
function fourWorld() {
  const w = world();
  w.map = [{ item: 'Q1', cik: 1, logo: 'File:A.svg' }, { item: 'Q2', cik: 2, logo: 'File:B.svg' }, { item: 'Q3', cik: 3, logo: 'File:C.gif' }, { item: 'Q4', cik: 4, logo: 'File:A.svg' }];
  w.infos = {
    'File:A.svg': free('a1', 'https://thumb.wikimedia.org/a.png'),
    'File:B.svg': { sha1: 'b1', license: 'cc-by-nc-4.0', copyrighted: 'True', thumb: 'https://thumb.wikimedia.org/b.png' },
    'File:C.gif': free('c1', 'https://thumb.wikimedia.org/c.gif'),
  };
  w.thumbs = { 'https://thumb.wikimedia.org/a.png': PNG_120x40, 'https://thumb.wikimedia.org/b.png': PNG_120x40, 'https://thumb.wikimedia.org/c.gif': GIF };
  return w;
}
const FIRST_REPORT = { stored: 2, added: 2, changed: 0, dropped: 0, rejected: 2, pending: 0, stopped: null };

describe('logos: join', () => {
  test('ticker spelling and Commons titles', () => {
    expect(tickerKey('brk.b')).toBe('BRK-B');
    expect(tickerKey(' BF/B ')).toBe('BF-B');
    expect(fileTitle('http://commons.wikimedia.org/wiki/Special:FilePath/Demo%20Co_logo.svg')).toBe('File:Demo Co logo.svg');
    expect(fileTitle('https://example.org/x.svg')).toBeNull();
    expect(parseBindings({ results: 'x' })).toEqual([]);
  });

  test('CIK first, the ticker only when the item names no other CIK, never a guess', () => {
    const companies = ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'BRK-B'].map((ticker, i) => ({ ticker, cik: i + 1 }));
    const byCik: WikiRow[] = [
      { item: 'Q1', cik: 1, logo: 'File:A.svg' }, { item: 'Q21', cik: 2, logo: 'File:B1.svg' }, { item: 'Q22', cik: 2, logo: 'File:B2.svg' },
      { item: 'Q6', cik: 6, logo: 'File:Brk.svg', icon: 'File:Brk icon.svg' },
    ];
    const listings: WikiRow[] = [
      { item: 'Q22', ticker: 'BBBB', cik: 2, logo: 'File:B2.svg' }, { item: 'Q3', ticker: 'CCCC', logo: 'File:C.svg' }, { item: 'Q4', ticker: 'DDDD', cik: 99, logo: 'File:D.svg' },
      { item: 'Q51', ticker: 'EEEE', logo: 'File:E1.svg' }, { item: 'Q52', ticker: 'EEEE', logo: 'File:E2.svg' }, { item: 'Q6', ticker: 'BRK-B', cik: 6, logo: 'File:Brk.svg', icon: 'File:Brk icon.svg' },
    ];
    expect(joinLogos(companies, listings, byCik, {})).toEqual({
      wanted: {
        AAAA: { item: 'Q1', title: 'File:A.svg', how: 'cik' }, BBBB: { item: 'Q22', title: 'File:B2.svg', how: 'cik+ticker' },
        CCCC: { item: 'Q3', title: 'File:C.svg', how: 'ticker' }, 'BRK-B': { item: 'Q6', title: 'File:Brk icon.svg', how: 'cik' },
      },
      counts: { cik: 2, cikTicker: 1, ticker: 1, otherCik: 1, ambiguous: 1 },
    });
  });

  test('two logos on one item: the first by name, or the one in use', () => {
    const byCik: WikiRow[] = [{ item: 'Q1', cik: 1, logo: 'File:Z.svg' }, { item: 'Q1', cik: 1, logo: 'File:A.svg' }];
    const title = (current: Record<string, { title: string }>) => joinLogos([{ ticker: 'AAAA', cik: 1 }], [], byCik, current).wanted.AAAA.title;
    expect(title({})).toBe('File:A.svg');
    expect(title({ AAAA: { title: 'File:Z.svg' } })).toBe('File:Z.svg');
  });
});

describe('logos: files', () => {
  test('public domain, CC0, CC BY and CC BY-SA only', () => {
    expect(licenceOk({ License: 'pd', Copyrighted: 'False' })).toBe(true);
    expect(licenceOk({ License: 'PD', Copyrighted: 'false' })).toBe(true);
    expect(licenceOk({ License: 'cc0', Copyrighted: 'True' })).toBe(true);
    expect(licenceOk({ License: 'pd', Copyrighted: 'True' })).toBe(false);
    for (const License of ['cc-by-4.0', 'cc-by-sa-4.0', 'cc-by-sa-3.0-de', 'CC-BY-2.5']) expect(licenceOk({ License, Copyrighted: 'True' })).toBe(true);
    for (const License of ['cc-by-nc-4.0', 'cc-by-nd-4.0', 'cc-by-nc-sa-3.0', 'gfdl', 'fair use']) expect(licenceOk({ License, Copyrighted: 'True' })).toBe(false);
    expect(byLicenceUrl('cc-by-sa-3.0-de', '')).toBe('https://creativecommons.org/licenses/by-sa/3.0/de/');
    expect(byLicenceUrl('cc-by-4.0', 'http://creativecommons.org/licenses/by/4.0')).toBe('https://creativecommons.org/licenses/by/4.0');
    expect(byLicenceUrl('pd', '')).toBeNull();
    expect(licenceOk({})).toBe(false);
  });

  test('the type and the size come from the bytes', () => {
    expect(imageSize(PNG_120x40)).toEqual({ type: 'png', width: 120, height: 40 });
    expect(imageSize(JPEG_120x120)).toEqual({ type: 'jpeg', width: 120, height: 120 });
    for (const bytes of [GIF, new TextEncoder().encode('<svg xmlns='), new Uint8Array(0), PNG_120x40.slice(0, 8)]) expect(imageSize(bytes)).toBeNull();
  });

  test('thumbnails only over https from Wikimedia', () => {
    expect(thumbUrlOk('https://thumb.wikimedia.org/a.png')).toBe(true);
    expect(thumbUrlOk('https://upload.wikimedia.org/a.png')).toBe(true);
    for (const url of ['http://upload.wikimedia.org/a.png', 'https://example.org/a.png', '']) expect(thumbUrlOk(url)).toBe(false);
  });

  test('a restore keeps the newer logos folder', () => {
    const at = (day: string) => JSON.stringify({ generatedAt: `2026-12-${day}T00:00:00Z` });
    expect(pickLogos(null, null)).toBe('restored');
    expect(pickLogos(at('20'), null)).toBe('local');
    expect(pickLogos(null, at('20'))).toBe('restored');
    expect(pickLogos(at('20'), at('21'))).toBe('restored');
    expect(pickLogos(at('20'), at('20'))).toBe('local');
    expect(pickLogos('not json', at('20'))).toBe('restored');
  });

  test('a broken state is empty and a foreign file name never gets out of it', () => {
    const empty: LogosState = { schemaVersion: 1, rules: 2, checkedAt: null, wanted: {}, files: {}, rejected: {} };
    expect(parseState(null)).toEqual(empty);
    expect(parseState('{"schemaVersion":2}')).toEqual(empty);
    expect(parseState('{"schemaVersion":1,"checkedAt":null,"wanted":{},"files":{"AAAA":{"file":"../x.png"}},"rejected":{}}')).toEqual(empty);
  });
});

describe('logos: credits', () => {
  test('a CC BY-SA file is stored and credited, its author text is never markup', async () => {
    const w = fourWorld();
    w.infos['File:B.svg'].license = 'cc-by-sa-4.0';
    expect(await w.run(FOUR, true)).toMatchObject({ added: 3, rejected: 1 });
    expect(w.json('state.json').files.BBBB.by).toEqual({ url: 'https://creativecommons.org/licenses/by-sa/4.0/', credit: 'Demo Co' });
    const page = w.text('credits.html');
    expect(page).toContain('<a href="https://commons.wikimedia.org/wiki/File:B.svg" rel="noopener noreferrer">B.svg</a> by Demo Co, ');
    expect(page).toContain('(BBBB)');
    expect(page).not.toContain('AAAA');
    const stored = { ...w.json('state.json').files.BBBB, by: { url: 'https://creativecommons.org/licenses/by-sa/4.0/', credit: '<img src=x>' } };
    expect(creditsPage({ BBBB: stored })).toContain('by &lt;img src=x&gt;');
  });

  test('a file rejected for its licence under the earlier rules is asked again at once', async () => {
    const w = fourWorld();
    await w.run(FOUR, true);
    const old = w.json('state.json');
    delete old.rules;
    w.files.set('state.json', new TextEncoder().encode(JSON.stringify(old)));
    w.infos['File:B.svg'].license = 'cc-by-4.0';
    expect(await w.run(FOUR, false)).toMatchObject({ added: 1, stored: 3 });
    expect(w.json('state.json').rejected['File:C.gif']).toMatchObject({ reason: 'type' });
  });
});

describe('logos: round', () => {
  test('first fill: files, index, attribution, state; one request at a time', async () => {
    const w = fourWorld();
    expect(await w.run(FOUR, true)).toEqual(FIRST_REPORT);
    expect(w.images()).toEqual(['AAAA.png', 'DDDD.png']);
    expect(w.files.get('AAAA.png')).toEqual(PNG_120x40);
    expect(w.files.get('DDDD.png')).toEqual(PNG_120x40);
    expect(w.json('index.json')).toMatchObject({ generatedAt: '2026-12-23T04:00:05Z', count: 2, rows: [['AAAA', 'AAAA.png', 120, 40], ['DDDD', 'DDDD.png', 120, 40]] });
    expect(w.json('attribution.json').rows[0]).toEqual(['AAAA', 'AAAA.png', 'File:A.svg', 'https://commons.wikimedia.org/wiki/File:A.svg', 'Public domain', 'Demo Co', 'Q1']);
    expect(w.json('state.json').rejected).toMatchObject({ 'File:B.svg': { reason: 'licence' }, 'File:C.gif': { reason: 'type' } });
    expect(w.requests.map((r) => r.url)).toEqual([SPARQL_URL, SPARQL_URL, COMMONS_API, 'https://thumb.wikimedia.org/a.png', 'https://thumb.wikimedia.org/c.gif']);
    expect(w.titles()).toEqual(['File:A.svg|File:B.svg|File:C.gif']);
    expect(w.requests.every((r) => r.userAgent === LOGOS_UA)).toBe(true);
    expect(w.maxInFlight).toBe(1);
  });

  test('an hour later nothing is downloaded and the published texts stay as they are', async () => {
    const w = fourWorld();
    await w.run(FOUR, true);
    const texts = [w.text('index.json'), w.text('attribution.json')];
    w.clear();
    w.clock += HOUR;
    expect((await w.run(FOUR, false)).added).toBe(0);
    expect(w.requests.map((r) => r.url)).toEqual([COMMONS_API]);
    expect([w.text('index.json'), w.text('attribution.json')]).toEqual(texts);
  });

  test('a new logo replaces the old file, a company that left drops its file', async () => {
    const w = fourWorld();
    await w.run(FOUR, true);
    w.clock += 8 * 24 * HOUR;
    w.map[0] = { item: 'Q1', cik: 1, logo: 'File:A2.svg' };
    w.infos['File:A2.svg'] = free('a2', 'https://thumb.wikimedia.org/a2.jpg');
    w.thumbs['https://thumb.wikimedia.org/a2.jpg'] = JPEG_120x120;
    expect(await w.run(FOUR, false)).toMatchObject({ changed: 1, added: 0, dropped: 0 });
    expect(w.images()).toEqual(['AAAA.jpg', 'DDDD.png']);
    expect(w.json('index.json').rows[0]).toEqual(['AAAA', 'AAAA.jpg', 120, 120]);
    expect(await w.run(FOUR.slice(3), false)).toMatchObject({ dropped: 1 });
    expect(w.images()).toEqual(['DDDD.png']);
    expect(w.json('index.json').rows).toEqual([['DDDD', 'DDDD.png', 120, 40]]);
  });

  test('the recheck takes a new version of a file and drops one whose licence changed', async () => {
    const w = fourWorld();
    await w.run(FOUR, true);
    w.infos['File:A.svg'] = free('a9', 'https://thumb.wikimedia.org/a9.jpg');
    w.thumbs['https://thumb.wikimedia.org/a9.jpg'] = JPEG_120x120;
    expect(await w.run(FOUR, false)).toMatchObject({ changed: 2, dropped: 0 });
    expect(w.images()).toEqual(['AAAA.jpg', 'DDDD.jpg']);
    w.infos['File:A.svg'].license = 'cc-by-nd-4.0';
    expect(await w.run(FOUR, false)).toMatchObject({ stored: 0, dropped: 2, rejected: 1 });
    expect(w.images()).toEqual([]);
  });

  test('429 waits as told; four in a row end the run, the next one continues', async () => {
    const w = fourWorld();
    w.first = [{ url: COMMONS_API, status: 429, headers: { 'Retry-After': '7' } }];
    expect(await w.run(FOUR, true)).toEqual(FIRST_REPORT);
    expect(w.sleeps).toContain(7000);

    const next = fourWorld();
    next.map[2] = { item: 'Q3', cik: 3, logo: 'File:C.svg' };
    next.infos['File:C.svg'] = free('c2', 'https://thumb.wikimedia.org/c.png');
    next.thumbs['https://thumb.wikimedia.org/c.png'] = PNG_120x40;
    next.first = [1, 2, 3, 4].map(() => ({ url: 'https://thumb.wikimedia.org/c.png', status: 429 }));
    expect(await next.run(FOUR, true)).toMatchObject({ added: 2, pending: 1, stopped: 'rate limited' });
    expect(Object.keys(next.json('state.json').files)).toEqual(['AAAA', 'DDDD']);
    next.clear();
    expect(await next.run(FOUR, true)).toMatchObject({ stored: 3, added: 1, pending: 0, stopped: null });
    expect(next.titles()[0]).toBe('File:C.svg');
    expect(next.thumbRequests()).toEqual(['https://thumb.wikimedia.org/c.png']);
  });

  test('a broken Wikidata answer never drops stored logos', async () => {
    const w = fourWorld();
    await w.run(FOUR, true);
    w.clock += 8 * 24 * HOUR;
    w.map = [];
    expect(await w.run(FOUR, false)).toMatchObject({ stored: 2, dropped: 0, stopped: null });
    const empty = world();
    empty.first = [{ url: SPARQL_URL, status: 500 }];
    expect(await empty.run(FOUR, false)).toMatchObject({ stored: 0, stopped: 'no Wikidata map' });
    expect(empty.requests).toHaveLength(1);
  });

  test('a file Commons cannot render does not hold up the files after it', async () => {
    const w = fourWorld();
    w.infos['File:B.svg'] = free('b1', 'https://thumb.wikimedia.org/b.png');
    w.first = [{ url: 'https://thumb.wikimedia.org/a.png', status: 500 }];
    expect(await w.run(FOUR, true)).toMatchObject({ added: 1, pending: 2, stopped: null });
    expect(w.images()).toEqual(['BBBB.png']);
    w.first = [{ url: 'https://thumb.wikimedia.org/a.png', status: 403 }];
    expect(await w.run(FOUR, true)).toMatchObject({ added: 0, pending: 2, stopped: 'HTTP 403' });
  });

  test('a bounded round stops at its download budget and keeps the gaps', async () => {
    const w = world();
    const companies = Array.from({ length: 45 }, (_, i) => ({ ticker: `T${String(i + 1).padStart(2, '0')}`, cik: i + 1 }));
    w.map = companies.map((c) => ({ item: `Q${c.cik}`, cik: c.cik, logo: `File:${c.ticker}.svg` }));
    for (const c of companies) {
      w.infos[`File:${c.ticker}.svg`] = free(c.ticker, `https://thumb.wikimedia.org/${c.ticker}.png`);
      w.thumbs[`https://thumb.wikimedia.org/${c.ticker}.png`] = PNG_120x40;
    }
    expect(await w.run(companies, false)).toMatchObject({ added: 40, pending: 5, stopped: 'download budget' });
    expect(w.thumbRequests()).toHaveLength(40);
    expect(w.sleeps[0]).toBe(2000);
    expect(w.sleeps.filter((ms) => ms === 1000)).toHaveLength(39);
  });

  test('a file over the size cap or from another host is rejected', async () => {
    const w = fourWorld();
    w.thumbs['https://thumb.wikimedia.org/a.png'] = new Uint8Array(70000);
    w.infos['File:C.gif'].thumb = 'https://example.org/c.png';
    expect(await w.run(FOUR, false)).toMatchObject({ stored: 0, rejected: 3, pending: 0, stopped: null });
    expect(w.json('state.json').rejected).toMatchObject({ 'File:A.svg': { reason: 'too-large' }, 'File:C.gif': { reason: 'type' } });
    expect(w.images()).toEqual([]);
    expect(w.requests.some((r) => r.url.startsWith('https://example.org/'))).toBe(false);
  });
});
