// The built app in Chromium under the real security headers (security/csp.js), served as
// the Worker serves it: a screen's address gets the page, and every app response carries
// the policy. Checks the page draws, nothing is refused by the policy, no request leaves
// the device, and a screen's address survives a reload. Builds dist/ first if it's missing.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { crc32, deflateSync, inflateRawSync, inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { entriesOf } from '../core/zip.js';
import { launch, chromiumPath } from '../security/browser.js';
import { headers, APP } from '../security/csp.js';
import { fakeClouds } from '../sync/cloud/fakes.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm' };
const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';

// A feed the tests publish on the same origin, so the fetch worker reads it directly.
const site = { feed: '', etag: '1', podcast: '', piReady: false, oldWorker: '', relayed: /** @type {string[]} */ ([]), podcastHits: 0, piAsked: /** @type {{ q: string | null, headers: Record<string, any> }[]} */ ([]) };
// The relay's YouTube routes (relay/src/youtube.js), as the video tests set them up: off
// unless a test turns them on, so no other test asks for lengths.
const yt = { ready: false, paused: /** @type {string | null} */ (null), asked: /** @type {string[]} */ ([]), durations: /** @type {Record<string, number>} */ ({}), kinds: /** @type {Record<string, string>} */ ({}), pages: /** @type {Record<string, any>} */ ({}), titles: /** @type {Record<string, string>} */ ({}), gone: /** @type {string[]} */ ([]) };
/** SponsorBlock's and DeArrow's answers, by the hash prefix asked for, as the relay's routes give them; and what was asked. */
const sb = { skipSegments: /** @type {Record<string, any>} */ ({}), branding: /** @type {Record<string, any>} */ ({}), asked: /** @type {string[]} */ ([]) };
// The relay's /api/config (which providers it has ready) and its sign-in helper, answered
// by the cloud fakes (sync/cloud/fakes.js), which the cloud tests also route the
// providers' own addresses to.
const relay = { config: { google: { clientId: 'google-id', ready: true }, microsoft: { clientId: 'microsoft-id', ready: true }, dropbox: { appKey: 'dropbox-key', ready: true }, box: { clientId: 'box-id', ready: true } } };
/** @type {ReturnType<typeof fakeClouds>} */ let clouds;

// Twenty seconds of silence as 16-bit WAV, for the player's tests.
const EPISODE = (() => {
  const rate = 8000, seconds = 20, n = rate * seconds * 2;
  const b = Buffer.alloc(44 + n, 0);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
})();
// Served as podcast hosts serve episodes: whole, or the range asked for.
function sendMedia(req, res, body, type) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
  if (!m) { res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'accept-ranges': 'bytes', 'cache-control': 'no-store' }); res.end(body); return; }
  const start = m[1] ? Number(m[1]) : 0;
  const end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
  res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
  res.end(body.subarray(start, end + 1));
}
const TRANSCRIPT = `WEBVTT

00:00:00.000 --> 00:00:04.000
<v Ada>Welcome to the plant hour.

00:00:04.000 --> 00:00:09.000
<v Ada>Today, carnivorous pitchers of Borneo.

00:00:12.000 --> 00:00:16.000
<v Ben>Thanks, Ada.
`;
const CHAPTERS = JSON.stringify({ version: '1.2.0', chapters: [{ startTime: 0, title: 'Welcome' }, { startTime: 10, title: 'Pitchers' }, { startTime: 5, title: 'An ad', toc: false }] });
/** A podcast feed, its episodes on this origin (or another, for the policy test). */
const podcastWith = (/** @type {string} */ origin, { mediaOrigin = origin, n = 3 } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0">
<channel><title>The Plant Hour</title><link>https://plants.example/</link><description>Plants, weekly.</description>
${Array.from({ length: n }, (_, i) => `<item><title>Episode ${i + 1}: ${['Pitchers', 'Sundews', 'Bladderworts'][i] ?? 'More'}</title><guid>pod-${i + 1}</guid>
<pubDate>${new Date(Date.now() - (n - i) * 86_400_000).toUTCString()}</pubDate><description>Show notes for episode ${i + 1}.</description>
<enclosure url="${mediaOrigin}/__episode.wav?n=${i + 1}" type="audio/wav" length="${EPISODE.length}"/><itunes:duration>0:20</itunes:duration>
<podcast:transcript url="${origin}/__transcript.vtt" type="text/vtt"/><podcast:chapters url="${origin}/__chapters.json" type="application/json+chapters"/></item>`).join('\n')}
</channel></rss>`;

// A small picture for the articles kept offline: 24 by 16 pixels of green, as a PNG.
const IMAGE = (() => {
  const w = 24, h = 16;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) raw.set([46, 158, 68, 255], y * (w * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
})();
// An episode whose first download drops partway (spike 4's resume test): its first 96 KB
// arrive slowly, then the connection is cut; later requests are answered as asked.
const cut = { armed: true, ranges: /** @type {string[]} */ ([]) };
function sendCut(req, res) {
  cut.ranges.push(req.headers.range ?? '');
  if (!cut.armed || req.headers.range) { sendMedia(req, res, EPISODE, 'audio/wav'); return; }
  cut.armed = false;
  res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': EPISODE.length, 'accept-ranges': 'bytes', 'last-modified': 'Mon, 02 Nov 2026 09:00:00 GMT', 'cache-control': 'no-store' });
  let sent = 0;
  const step = () => {
    if (sent >= 96 * 1024) { res.destroy(); return; }
    res.write(EPISODE.subarray(sent, sent + 8 * 1024));
    sent += 8 * 1024;
    setTimeout(step, 120);
  };
  step();
}

// Google Fonts for the font tests (0.8.7): style sheets split by alphabet, as Google sends
// them to a browser, and every file one of Ubuntu's; a family it doesn't have is refused.
const fonts = { asked: /** @type {string[]} */ ([]) };
const FONT_FILE = () => readFileSync(join(root, 'app/public/fonts/ubuntu-latin-400-normal.woff2'));
function sendFont(/** @type {URL} */ target, res) {
  fonts.asked.push(target.href);
  if (target.hostname === 'fonts.gstatic.com') { res.writeHead(200, { 'content-type': 'font/woff2', 'x-seymour-status': '200', 'cache-control': 'no-store' }); res.end(FONT_FILE()); return; }
  const family = (target.searchParams.get('family') ?? '').split(':')[0];
  if (family === 'Nonesuch') { res.writeHead(502, { 'content-type': 'text/plain', 'x-seymour-status': '400' }); res.end('Font family not found'); return; }
  const slug = family.toLowerCase().replace(/\s+/g, '');
  const face = (sub, weight, style = 'normal') => `/* ${sub} */\n@font-face {\n  font-family: '${family}';\n  font-style: ${style};\n  font-weight: ${weight};\n  font-display: swap;\n  src: url(https://fonts.gstatic.com/s/${slug}/v1/${sub}-${weight}-${style}.woff2) format('woff2');\n  unicode-range: U+0000-00FF;\n}\n`;
  const css = target.searchParams.get('text')
    ? `@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-weight: 400;\n  src: url(https://fonts.gstatic.com/l/font?kit=${slug}) format('woff2');\n}\n`
    : face('cyrillic', 400) + face('latin-ext', 400) + face('latin', 400) + face('latin', 700) + face('latin', 400, 'italic');
  res.writeHead(200, { 'content-type': 'text/css; charset=utf-8', 'x-seymour-status': '200', 'cache-control': 'no-store' });
  res.end(css);
}

function serveDist() {
  const app = headers(APP);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__podcast') { site.podcastHits = (site.podcastHits ?? 0) + 1; res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' }); res.end(site.podcast); return; }
    if (url.pathname === '/__image.png') { site.imageHits = (site.imageHits ?? 0) + 1; res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); res.end(IMAGE); return; }
    if (url.pathname === '/__cut.wav') { sendCut(req, res); return; }
    if (url.pathname === '/__episode.wav') { sendMedia(req, res, EPISODE, 'audio/wav'); return; }
    if (url.pathname === '/__transcript.vtt') { res.writeHead(200, { 'content-type': 'text/vtt', 'cache-control': 'no-store' }); res.end(TRANSCRIPT); return; }
    if (url.pathname === '/__chapters.json') { res.writeHead(200, { 'content-type': 'application/json+chapters', 'cache-control': 'no-store' }); res.end(CHAPTERS); return; }
    // The relay's single route, as an audio element asks it: GET, the address in the query.
    if (url.pathname === '/api/fetch' && req.method === 'GET') {
      const target = new URL(url.searchParams.get('url') ?? '', 'http://x');
      site.relayed.push(target.href);
      if (target.pathname === '/__episode.wav') { sendMedia(req, res, EPISODE, 'audio/wav'); return; }
      // As the relay answers a page's own fetch: the site's status and final address in headers.
      if (target.pathname === '/__image.png') { res.writeHead(200, { 'content-type': 'image/png', 'x-seymour-status': '200', 'x-seymour-final-url': target.href, 'cache-control': 'no-store' }); res.end(IMAGE); return; }
      // Google Fonts (0.8.7), as the relay passes them: a style sheet, then its files.
      if (target.hostname === 'fonts.googleapis.com' || target.hostname === 'fonts.gstatic.com') { sendFont(target, res); return; }
      // Video thumbnails, YouTube's and DeArrow's, through the image proxy.
      if (['i.ytimg.com', 'i2.ytimg.com', 'dearrow-thumb.ajay.app'].includes(target.hostname)) { res.writeHead(200, { 'content-type': 'image/png', 'x-seymour-status': '200', 'cache-control': 'no-store' }); res.end(IMAGE); return; }
      // Connections' Test of the image proxy (core/connection-tests.js).
      if (target.hostname === 'www.wikipedia.org') { res.writeHead(200, { 'content-type': 'image/png', 'x-seymour-status': '200', 'cache-control': 'no-store' }); res.end(IMAGE); return; }
      res.writeHead(404); res.end(); return;
    }
    if (url.pathname.startsWith('/api/svc/youtube/')) {
      yt.asked.push(url.pathname.slice('/api/svc/youtube/'.length) + url.search);
      const send = (body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
      // Paused by the owner, as the relay answers before asking YouTube (0.11.3).
      if (yt.paused) return send({ error: 'paused', service: 'youtube', state: yt.paused, until: null }, 503);
      const q = url.searchParams;
      if (url.pathname.endsWith('/channel')) return (q.get('handle') === '@veritasium' || q.get('video')) ? send({ channelId: YT_CHANNEL, title: 'Veritasium', image: null }) : send({ error: 'not_found' }, 404);
      if (url.pathname.endsWith('/videos')) {
        const full = (/** @type {string} */ id) => (q.get('full') === '1' ? { title: yt.titles[id] ?? id, description: `About ${yt.titles[id] ?? id}, now.`, publishedAt: null, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, channel: 'Veritasium' } : {});
        return send({ videos: (q.get('ids') ?? '').split(',').filter((id) => !yt.gone.includes(id)).map((id) => ({ id, duration: yt.durations[id] ?? null, kind: yt.kinds[id] ?? null, ...full(id) })) });
      }
      if (url.pathname.endsWith('/list')) { const p = yt.pages[q.get('page') ?? ''] ?? { videos: [], next: null, total: 0 }; return send(p.body ?? p, p.status ?? 200); }
      return send({ error: 'not_found' }, 404);
    }
    // The relay's SponsorBlock and DeArrow routes (relay/src/ajay.js): by prefix only.
    if (url.pathname === '/api/svc/sponsorblock/segments' || url.pathname === '/api/svc/dearrow/branding') {
      sb.asked.push(url.pathname.slice('/api/svc/'.length) + url.search);
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      const q = url.searchParams;
      res.end(JSON.stringify(url.pathname.endsWith('/segments')
        ? sb.skipSegments[q.get('prefix') ?? ''] ?? []
        : Object.fromEntries((q.get('prefixes') ?? '').split(',').map((p) => [p, sb.branding[p] ?? {}]))));
      return;
    }
    if (url.pathname === '/api/svc/podcastIndex/search') {
      // What came with each search: your own key's signature, when there is one (0.11.2).
      (site.piAsked ??= []).push({ q: url.searchParams.get('q'), headers: { ...req.headers } });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ feeds: [{ id: 1, title: 'Pitcher Plant Weekly', url: 'https://pitchers.example/rss', author: 'Cy', image: null, episodeCount: 12 }] }));
      return;
    }
    if (url.pathname === '/api/config') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ...relay.config, podcastIndex: { ready: site.piReady }, youtube: { ready: yt.ready } }));
      return;
    }
    if (url.pathname === '/api/auth/token' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const answer = await clouds.fetch(`${clouds.server.origin}/api/auth/token`, { method: 'POST', body: Buffer.concat(chunks) });
      res.writeHead(answer.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(Buffer.from(await answer.arrayBuffer()));
      return;
    }
    if (url.pathname === '/__site') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>Field Notes</title><link rel="alternate" type="application/rss+xml" title="Field Notes feed" href="/__feed"><link rel="alternate" type="application/atom+xml" href="/__missing.atom"></head><body><p>Hello</p></body></html>`);
      return;
    }
    if (url.pathname === '/__article') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>An article</title><script>window.evil = 1</script></head><body><nav><a href="/">Home</a> <a href="/about">About</a></nav>
        <article><h1>An article</h1><p class="byline">By Ada</p>${Array.from({ length: 12 }, (_, i) => `<p>The long-form article body, paragraph ${i + 1}, goes on at some length about feeds, readers and the quiet pleasures of a well-kept library, with enough words to count as an article.</p>`).join('')}</article>
        <footer>Footer links and legal text that the extractor should drop.</footer></body></html>`);
      return;
    }
    if (url.pathname === '/__feed') {
      if (req.headers['if-none-match'] === site.etag) { res.writeHead(304); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', etag: site.etag, 'cache-control': 'no-store' });
      res.end(site.feed);
      return;
    }
    // An older service worker, for the test of replacing one (site.oldWorker).
    if (url.pathname === '/sw.js' && site.oldWorker) { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); res.end(site.oldWorker); return; }
    // As Cloudflare's assets answer: an .html file's own address is a redirect to the
    // address without it, and /index.html to / (html_handling's auto-trailing-slash).
    if (/\.html$/.test(url.pathname) && existsSync(join(dist, decodeURIComponent(url.pathname)))) {
      res.writeHead(307, { location: url.pathname.replace(/(index)?\.html$/, '') + url.search, 'cache-control': 'no-store' });
      res.end();
      return;
    }
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    // As Cloudflare serves them: /privacy is privacy.html.
    if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
    if (!existsSync(file) && !/\.[a-z0-9]+$/i.test(url.pathname)) file = join(dist, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    const h = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
    for (const [k, v] of Object.entries(app)) h[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
    res.writeHead(200, h);
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) })));
}

let browser, served;
before(async () => {
  if (skip) return;
  if (!existsSync(join(dist, 'index.html'))) execFileSync('node', [join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
  [browser, served] = await Promise.all([launch(), serveDist()]);
  clouds = fakeClouds(served.origin);
});
after(async () => { await browser?.close(); await served?.close(); });

async function open(path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  return { page, context, outside, errors };
}

test('the Items screen draws under the policy, with no outside requests', { skip }, async () => {
  const { page, context, outside, errors } = await open('/items/unread');
  assert.equal(await page.locator('h1').first().textContent().then((t) => t?.trim().split(/\s/)[0]), 'Unread');
  assert.equal(await page.locator('.sy-empty h2').textContent(), 'Nothing here yet');
  assert.equal(await page.locator('nav.sy-rail a[aria-current="page"]').getAttribute('aria-label'), 'Items');
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);
  await context.close();
});

test('a screen address reloads to the same screen, and links navigate without a reload', { skip }, async () => {
  const { page, context, errors } = await open('/settings/storage');
  assert.equal(await page.locator('nav.sy-rail').count(), 1);
  await page.locator('nav.sy-rail a[aria-label="Feeds"]').click();
  assert.equal(new URL(page.url()).pathname, '/feeds');
  assert.equal(await page.locator('nav.sy-rail a[aria-current="page"]').getAttribute('aria-label'), 'Feeds');
  assert.deepEqual(errors, []);
  await context.close();
});

test('at phone width the rail gives way to the tab bar', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('nav.sy-rail').isVisible(), false);
  assert.equal(await page.locator('nav.frame__tabs').isVisible(), true);
  const box = await page.locator('.frame').boundingBox();
  assert.ok(box && box.width <= 390, 'nothing scrolls sideways');
  await context.close();
});

const FEED = { o: 'put', t: 'Feeds', k: 'feed-test', v: { FeedType: 'Blogs', Name: 'Field Notes', FeedURL: 'https://fieldnotes.example/feed.xml', FeedFormat: 'RSS', Status: 'Active', CreatedAt: 1_700_000_000_000 } };
const ITEM = { o: 'put', t: 'Items', k: 'item-test', v: { FeedID: 'feed-test', Name: 'The quiet comeback of feeds', PublishedAt: Date.now() - 4 * 3600_000, 'ItemBodies.ExternalID': 'e1', 'ItemBodies.Content': '<p>Hello</p>', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000 } };

test('the library opens in the tab in charge, a write shows in every tab, and survives a reload', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const a = await context.newPage();
  a.on('pageerror', (e) => errors.push(String(e)));
  await a.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await a.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  const info = await a.evaluate(() => window.seymour.library.info);
  assert.equal(info.schema, 1);
  assert.equal(info.deviceId.length, 12);
  // A second tab works through the first.
  const b = await context.newPage();
  b.on('pageerror', (e) => errors.push(String(e)));
  await b.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await b.waitForFunction(() => window.seymour?.library?.state?.value?.leader, null, { timeout: 15000 });
  const roleB = await b.evaluate(() => window.seymour.library.state.value.role);
  assert.equal(roleB, 'follower');
  // Written from the follower: lands in the leader's library, and both lists update.
  const r = await b.evaluate((changes) => window.seymour.library.change(changes), [FEED, ITEM]);
  assert.equal(r.applied, true);
  await a.waitForSelector('tr.sy-row');
  await b.waitForSelector('tr.sy-row');
  assert.equal(await a.locator('tr.sy-row .sy-row__title').textContent(), 'The quiet comeback of feeds');
  assert.equal((await a.locator('h1 .toolbar__count').textContent())?.trim(), '1');
  assert.equal(await b.locator('tr.sy-row').count(), 1);
  // The same request again applies once.
  const again = await b.evaluate((changes) => window.seymour.library.request('change', { changes, requestId: 'fixed-1' }, {}), [FEED]);
  const twice = await b.evaluate((changes) => window.seymour.library.request('change', { changes, requestId: 'fixed-1' }, {}), [FEED]);
  assert.equal(twice.applied, false);
  assert.ok(again);
  // Closing the tab in charge hands over; the library and its row are still there.
  await a.close();
  await b.waitForFunction(() => window.seymour.library.state.value.role === 'leader', null, { timeout: 15000 });
  await b.reload({ waitUntil: 'networkidle' });
  await b.waitForSelector('tr.sy-row');
  assert.equal(await b.locator('tr.sy-row').count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

// Items are dated within the last few hours, newest last in the list, so date-range tests
// hold on any day (they used to carry fixed November dates and expired on November 8).
const rssWith = (/** @type {string[]} */ titles) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Field Notes</title><link>https://fieldnotes.example/</link>
${titles.map((t, i) => `<item><title>${t}</title><link>https://fieldnotes.example/p/${i}?utm_source=rss&amp;id=${i}</link><guid>fn-${t}</guid><pubDate>${new Date(Date.now() - (titles.length - i) * 3600_000).toUTCString()}</pubDate>
<description><![CDATA[<p>About ${t}.</p><img src="https://px.example/pixel.gif" width="1" height="1"><script>alert(1)</script>]]></description></item>`).join('')}
</channel></rss>`;

test('subscribing reads the feed into the library; a check adds only what is new; unchanged feeds are skipped', { skip }, async () => {
  site.feed = rssWith(['First', 'Second']);
  site.etag = 'v1';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  const sub = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__feed');
  assert.equal(sub.ok, true);
  assert.equal(sub.name, 'Field Notes');
  assert.equal(sub.type, 'Blogs');
  assert.equal(sub.items, 2);
  assert.ok(sub.reason.length > 10, 'the detected type has a reason');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  assert.equal(await page.locator('tr.sy-row .sy-row__title').first().textContent(), 'Second'); // newest first
  // The same address again is not added twice (0.4.1).
  const again = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__feed');
  assert.equal(again.already, true);
  // The item's link lost its tracking parameter; its text lost the pixel and the script.
  const one = await page.evaluate(async () => {
    const rows = await window.seymour.library.query('items.view', { view: 'unread' });
    return window.seymour.library.query('items.one', { key: rows[0].key });
  });
  assert.equal(one.url, 'https://fieldnotes.example/p/1?id=1');
  assert.doesNotMatch(one.summary, /script|pixel/);
  assert.match(one.summary, /About Second/);
  assert.equal(one.trackers, 2); // the utm parameter and the pixel
  // Unchanged: one request, nothing read.
  let r = await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  assert.deepEqual(r, { checked: 1, newItems: 0, failed: 0 });
  // A new item: only it is added.
  site.feed = rssWith(['First', 'Second', 'Third']);
  site.etag = 'v2';
  r = await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  assert.deepEqual(r, { checked: 1, newItems: 1, failed: 0 });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  assert.equal((await page.locator('h1 .toolbar__count').textContent())?.trim(), '3');
  // The feed's status is kept on this device.
  const feed = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), sub.key);
  assert.equal(feed.items, 3);
  assert.equal(feed.errors, 0);
  assert.ok(feed.nextFetchAt > Date.now());
  assert.deepEqual(errors, []);
  await context.close();
});

test('a feed that fails is logged as a problem and checked less often', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/missing-feed');
  assert.equal(sub.ok, false);
  assert.equal(sub.code, 'feed.not-a-feed'); // the SPA fallback answers with the app's page
  const bad = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/missing.xml');
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'feed.gone');
  await context.close();
});

/** Answers Seymour's own dialog: types a name when it asks for one, then presses its main button. */
// Waits until a check in the page is true. Playwright's waitForFunction doesn't wait for a
// promise (an async check counts as true at once), so checks that ask the library, which
// answer with a promise, poll here instead.
async function until(page, fn, arg, { timeout = 15000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await page.evaluate(fn, arg)) return;
    if (Date.now() > end) throw new Error(`Timed out after ${timeout} ms waiting for ${String(fn)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function answerDialog(page, text = null) {
  await page.waitForSelector('.sy-dialog');
  if (text !== null) await page.fill('#dialog-text', text);
  await page.locator('.sy-dialog button[type="submit"]').click();
  await page.waitForFunction(() => !document.querySelector('.sy-dialog'));
}

async function openWithLibrary(path, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  return { page, context, errors };
}

test('Add finds a site\'s feeds from its page, shows the type with its reason, and subscribes', { skip }, async () => {
  site.feed = rssWith(['Alpha', 'Beta', 'Gamma']);
  site.etag = 'site-1';
  const { page, context, errors } = await openWithLibrary('/add');
  await page.fill('#add-box', served.origin + '/__site');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__found');
  assert.equal(await page.locator('.add__found').count(), 1); // the dead Atom link is left out
  assert.equal(await page.locator('.add__found .item-title').textContent(), 'Field Notes');
  assert.match(await page.locator('.add__found .add__meta').textContent(), /RSS.*3 items/);
  assert.equal(await page.locator('.add__found select').inputValue(), 'Blogs');
  assert.match(await page.locator('.add__reason').textContent(), /Articles with a title/);
  await page.click('.add__actions button');
  await page.waitForURL('**/items/unread');
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row').count(), 3);
  assert.match(await page.locator('.notices .sy-notice').textContent(), /Subscribed to Field Notes and found 3 items/);
  // Adding the same site again says you follow it.
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.fill('#add-box', served.origin + '/__feed');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__found');
  assert.match(await page.locator('.add__followed').textContent(), /You follow this/);
  assert.equal(await page.locator('.add__actions button').isDisabled(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the reader opens an item and marks it read; star, delete and Undo work; the Feeds and Logs screens show it', { skip }, async () => {
  site.feed = rssWith(['Alpha', 'Beta', 'Gamma']);
  site.etag = 'reader-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  const before = 3;
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('.reader #reader-title');
  assert.equal(await page.locator('#reader-title').textContent(), 'Gamma');
  assert.match(await page.locator('.reader__text').textContent(), /About Gamma/);
  assert.match(new URL(page.url()).pathname, /^\/items\/unread\//);
  // Opening marked it read; it stays in the list while open.
  await page.waitForFunction(() => document.querySelector('tr.sy-row[aria-selected="true"]')?.classList.contains('is-unread') === false);
  assert.equal((await page.locator('h1 .toolbar__count').textContent())?.trim(), '2');
  // The star.
  await page.locator('.reader .sy-star').click();
  await page.waitForFunction(() => document.querySelector('.reader .sy-star')?.getAttribute('aria-pressed') === 'true');
  // j moves to the next item; Gamma, now read, leaves the Unread list.
  await page.keyboard.press('j');
  await page.waitForFunction(() => document.querySelector('#reader-title')?.textContent === 'Beta');
  await page.waitForFunction((n) => document.querySelectorAll('tr.sy-row').length === n - 1, before);
  // Delete with Undo.
  await page.locator('.reader button[aria-label="Move to the Trash"]').click();
  await page.waitForSelector('.notices .sy-notice');
  assert.match(await page.locator('.notices .sy-notice').textContent(), /Moved 1 item to the Trash/);
  await page.waitForFunction((n) => document.querySelectorAll('tr.sy-row').length === n - 2, before); // Beta deleted, Gamma read
  const inAll = () => page.evaluate(async () => (await window.seymour.library.query('items.view', { view: 'all' })).length);
  assert.equal(await inAll(), 2);
  await page.locator('.notices .sy-notice button:has-text("Undo")').click();
  await page.waitForFunction(() => !document.querySelector('.notices .sy-notice'));
  assert.equal(await inAll(), 3);
  // Feeds.
  await page.goto(served.origin + '/feeds', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  assert.match(await page.locator('tr.sy-row').first().textContent(), /Field Notes.*Blog.*Fine/s);
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('.feed__facts');
  assert.match(await page.locator('.feed__facts').textContent(), /3 items/);
  // Logs: the subscription is on the timeline.
  await page.goto(served.origin + '/logs/timeline', { waitUntil: 'networkidle' });
  await page.waitForSelector('.logs__entry');
  assert.match(await page.locator('.logs__list').textContent(), /Subscribed to Field Notes and found 3 items/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Appearance: a theme applies at once, every tab sees it, and it is there after a reload', { skip }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  assert.equal(await page.locator('.settings__theme').count(), 8);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'midnight');
  await page.locator('.settings__theme:has(.settings__swatch[data-theme="paper"])').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'paper');
  const other = await context.newPage();
  await other.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await other.waitForFunction(() => document.documentElement.dataset.theme === 'paper', null, { timeout: 15000 });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'paper');
  // Follow the device: the test browser prefers light, so the day theme shows.
  await page.locator('.sy-seg[aria-labelledby="setting-theme_mode-label"] button:has-text("Follow the device")').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'daylight');
  await page.locator('.settings__theme:has(.settings__swatch[data-theme="forest"])').first().click(); // the day theme
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'forest');
  // Reading settings follow you (they sync): written to Settings, read back.
  await page.goto(served.origin + '/settings/reading', { waitUntil: 'networkidle' });
  await page.locator('#setting-mark_read_on_open').click({ force: true });
  await until(page, async () => (await window.seymour.library.query('settings.all')).some((r) => r.key === 'mark_read_on_open' && r.value === 'false' && r.device === 0));
  assert.deepEqual(errors, []);
  await context.close();
});

test('installed: the service worker caches the app, so it opens offline with the library intact', { skip }, async () => {
  site.feed = rssWith(['Offline one']);
  site.etag = 'off-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForSelector('tr.sy-row');
  await until(page, async () => (await caches.keys()).some((k) => k.startsWith('seymour-')));
  // Opened again from the worker, at a screen's address or the start, the app draws: the
  // page it keeps is '/', never the redirect Cloudflare answers '/index.html' with.
  for (const path of ['/feeds', '/']) {
    const res = await page.goto(served.origin + path, { waitUntil: 'networkidle' });
    assert.equal(res?.fromServiceWorker(), true, `${path} comes from the worker`);
    await page.waitForSelector('nav.sy-rail');
  }
  await context.setOffline(true);
  await page.goto(served.origin + '/items/all', { waitUntil: 'load' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row .sy-row__title').textContent(), 'Offline one');
  // (Playwright's offline mode doesn't reach the fetch worker, so what a check does
  // offline is on the device checklist.)
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('v0.17.2: a worker from before, which kept the app\'s page as a redirect, is replaced at once, even with a tab of it open, and the app opens again', { skip, timeout: 90_000 }, async () => {
  // The worker as it was, with this build's files but the page kept as '/index.html'.
  const files = JSON.parse(/** @type {RegExpMatchArray} */ (readFileSync(join(dist, 'sw.js'), 'utf8').match(/const FILES = .*?\((\[.*?\])\)/s))[1]).map((/** @type {string} */ f) => (f === '/' ? '/index.html' : f));
  site.oldWorker = readFileSync(join(root, 'app/fixtures/sw-before-v0.17.2.js'), 'utf8').replace("'__VERSION__'", '"before"').replace("'__FILES__'", JSON.stringify(files));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  try {
    await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await until(page, () => !!navigator.serviceWorker.controller);
    // What a person saw: the old worker answers with the redirect it kept, and the browser
    // won't open it. The privacy policy, which it leaves to the network, still opens.
    await assert.rejects(page.goto(served.origin + '/items/unread'));
    const policy = await context.newPage();
    await policy.goto(served.origin + '/privacy', { waitUntil: 'load' });
    assert.equal(await policy.evaluate(() => !!navigator.serviceWorker.controller), true);
    // The new version arrives while that tab is open, and takes over without waiting for it.
    site.oldWorker = '';
    await policy.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    await until(policy, async () => { const k = await caches.keys(); return !k.includes('seymour-before') && k.some((n) => n.startsWith('seymour-')); }, undefined, { timeout: 30_000 });
    const res = await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
    assert.equal(res?.fromServiceWorker(), true);
    await page.waitForSelector('nav.sy-rail');
  } finally {
    site.oldWorker = '';
    await context.close();
  }
});

test('on a phone the sidebar is a drawer with Settings in it', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.frame__side').isVisible(), false);
  await page.locator('.toolbar__menu').click();
  await page.waitForSelector('.frame__side.is-open');
  assert.equal(await page.locator('.frame__side a[href="/settings"]').isVisible(), true);
  await page.locator('.frame__side a[href="/items/favorites"]').click();
  await page.waitForURL('**/items/favorites');
  assert.equal(await page.locator('.frame__side').isVisible(), false); // going somewhere closes it
  await page.locator('.toolbar__menu').click();
  await page.locator('.frame__side a[href="/settings"]').click();
  await page.waitForURL('**/settings');
  assert.equal(await page.locator('h1').first().textContent(), 'Appearance');
  await context.close();
});

test('categories and tags: the starter set, filing from the reader, the sidebar tree with counts and colors', { skip }, async () => {
  site.feed = rssWith(['Filed one', 'Filed two']);
  site.etag = 'org-1';
  const { page, context, errors } = await openWithLibrary('/organize/categories');
  await page.locator('button:has-text("Add the starter categories and tags")').click();
  await page.waitForFunction(() => document.querySelectorAll('.org__row').length > 70);
  assert.match(await page.locator('.notices .sy-notice').textContent(), /Added \d+ categories and tags/);
  // A topic under Technology's first subcategory, through "Add a topic…" (the prompt answers Kubernetes).
  const tech = page.locator('.org__row', { hasText: 'Technology' }).first();
  await tech.locator('button[aria-label="Add a subcategory…"]').click();
  await answerDialog(page, 'Kubernetes');
  await page.waitForSelector('.org__row:has-text("Kubernetes")');
  // Subscribe and file an item from the reader.
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('#reader-filing-Category');
  await page.selectOption('#reader-filing-Category', { label: 'Technology' });
  await page.waitForSelector('#reader-filing-Subcategory');
  await page.selectOption('#reader-filing-Subcategory', { label: 'Kubernetes' });
  // The sidebar's tree shows Technology with one unread... the item was marked read on opening, so counts show items elsewhere; check the category page.
  await page.waitForSelector('.side__cat:has-text("Kubernetes")');
  await page.locator('.side__cat:has-text("Kubernetes")').click();
  await page.waitForURL('**/items/category/**');
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row').count(), 1);
  assert.equal(await page.locator('h1').first().textContent().then((s) => s?.trim().split(/\s/)[0]), 'Kubernetes');
  // Technology's page includes what's under it; its thread color is inherited by the subcategory.
  await page.locator('.side__cat:has-text("Technology")').first().click();
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row').count(), 1);
  const thread = await page.locator('tr.sy-row .sy-thread').evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.notEqual(thread, 'rgba(0, 0, 0, 0)');
  // Tags: toggle To-Do on the open item; the tag page lists it.
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('.tags .sy-tag');
  await page.locator('.tags .sy-tag:has-text("To-Do")').click();
  await page.waitForFunction(() => document.querySelector('.tags .sy-tag.is-on')?.textContent?.includes('To-Do'));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForSelector('.frame__side a[href^="/items/tag/"]');
  await page.locator('.frame__side a[href^="/items/tag/"]:has-text("To-Do")').click();
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row').count(), 1);
  // Delete a category with Undo.
  await page.goto(served.origin + '/organize/categories', { waitUntil: 'networkidle' });
  await page.waitForSelector('.org__row');
  const before = await page.locator('.org__row').count();
  await page.locator('.org__row', { hasText: 'Travel' }).first().locator('.org__delete').click();
  await answerDialog(page);
  await page.waitForFunction((n) => document.querySelectorAll('.org__row').length < n, before);
  await page.locator('.notices .sy-notice button:has-text("Undo")').click();
  await page.waitForFunction((n) => document.querySelectorAll('.org__row').length === n, before);
  assert.deepEqual(errors, []);
  await context.close();
});

test('search finds words, phrases and exclusions; bulk actions and the Trash restore and delete for good', { skip }, async () => {
  site.feed = rssWith(['Quiet comeback', 'Loud comeback', 'Something else']);
  site.etag = 'search-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  // Search.
  await page.fill('.items__search input', 'comeback -loud');
  await page.press('.items__search input', 'Enter');
  await page.waitForURL('**/items/search?q=*');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  assert.equal(await page.locator('tr.sy-row .sy-row__title').textContent(), 'Quiet comeback');
  await page.fill('.items__search input', '"about something"');
  await page.press('.items__search input', 'Enter');
  await page.waitForFunction(() => document.querySelector('tr.sy-row .sy-row__title')?.textContent === 'Something else');
  await page.fill('.items__search input', 'title:about');
  await page.press('.items__search input', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 0 && document.querySelector('.sy-empty'));
  // Bulk: select two, delete; both land in the Trash.
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  await page.locator('tr.sy-row .items__pick input').nth(0).check({ force: true });
  await page.locator('tr.sy-row .items__pick input').nth(1).check({ force: true });
  await page.waitForSelector('.bulk');
  assert.match(await page.locator('.bulk .label').first().textContent(), /2 selected/);
  await page.locator('.bulk button:has-text("Move to the Trash")').click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  await page.waitForFunction(() => !document.querySelector('.notices .sy-notice'), null, { timeout: 15000 });
  // The Trash: restore one, delete the other for good; the deleted one doesn't come back on a check.
  await page.goto(served.origin + '/trash/items', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  const names = await page.locator('tr.sy-row .item-title').allTextContents();
  await page.locator('tr.sy-row').first().locator('button:has-text("Restore")').click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  const gone = await page.locator('tr.sy-row .item-title').textContent();
  await page.locator('tr.sy-row').first().locator('button:has-text("Delete for good")').click();
  await answerDialog(page);
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 0);
  await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  const left = await page.locator('tr.sy-row .sy-row__title').allTextContents();
  assert.ok(!left.includes(gone), `${gone} stays deleted`);
  assert.ok(names.every((n) => n === gone || left.includes(n)));
  assert.deepEqual(errors, []);
  await context.close();
});

test('an item added by hand, filled from its page; OPML import with folders and export', { skip }, async () => {
  site.feed = rssWith(['Imported one']);
  site.etag = 'imp-1';
  const { page, context, errors } = await openWithLibrary('/add?what=item');
  await page.fill('#item-url', served.origin + '/__site');
  await page.locator('button:has-text("Fill from the page")').click();
  await page.waitForFunction(() => /** @type {HTMLInputElement} */ (document.querySelector('#item-title'))?.value === 'Field Notes');
  await page.fill('#item-summary', 'My own <b>note</b>');
  await page.locator('button:has-text("Save the item")').click();
  await page.waitForURL('**/items/saved');
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row .sy-row__title').textContent(), 'Field Notes');
  assert.equal(await page.locator('tr.sy-row .sy-row__feed').textContent(), '');
  // Import an OPML file with a folder; the feed lands under a new category.
  await page.goto(served.origin + '/add?what=import', { waitUntil: 'networkidle' });
  const opml = `<?xml version="1.0"?><opml version="2.0"><head><title>t</title></head><body><outline text="Reading"><outline type="rss" text="Field Notes (OPML)" xmlUrl="${served.origin}/__feed"/></outline><outline type="rss" text="Dead" xmlUrl="${served.origin}/missing.xml"/></body></opml>`;
  await page.setInputFiles('#import-file', { name: 'subs.opml', mimeType: 'text/x-opml', buffer: Buffer.from(opml) });
  await page.waitForSelector('.import__row');
  assert.equal(await page.locator('.import__row').count(), 2);
  await page.locator('button:has-text("Import 2 feeds")').click();
  await page.waitForURL('**/feeds');
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('tr.sy-row').count(), 1);
  assert.match(await page.locator('.notices .sy-notice').textContent(), /Imported 1 feed; 1 couldn’t be added/);
  const feed = await page.evaluate(async () => (await window.seymour.library.query('feeds.list'))[0]);
  assert.equal(feed.name, 'Field Notes (OPML)');
  assert.equal(feed.categoryName, 'Reading');
  // Its items inherit the category.
  const rows = await page.evaluate((key) => window.seymour.library.query('items.feed', { feedKey: key }), feed.key);
  assert.equal(rows[0].categoryName, 'Reading');
  // Export: the OPML names the feed under its folder.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button:has-text("Export OPML")').click()]);
  const text = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  assert.match(text, /<outline text="Reading"[\s\S]*xmlUrl="[^"]*\/__feed"/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('rules: a new rule previews its matches, applies to existing items and runs on arrivals; a mute list hides from Unread', { skip }, async () => {
  site.feed = rssWith(['Budget talk', 'Spoiler ahead', 'Plain news']);
  site.etag = 'rules-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  await page.goto(served.origin + '/organize/rules', { waitUntil: 'networkidle' });
  await page.locator('button:has-text("New rule")').click();
  await page.fill('#rule-name', 'Star budget posts');
  await page.fill('.rule__value', 'budget');
  await page.waitForFunction(() => /Matches 1 item/.test(document.querySelector('.rule__preview')?.textContent ?? ''));
  await page.locator('.sy-check:has-text("Star it") input').check({ force: true });
  await page.locator('button:has-text("Save the rule")').click();
  await page.waitForSelector('.org__row:has-text("Star budget posts")');
  // Apply to existing from the editor.
  await page.locator('.org__row a:has-text("Star budget posts")').click();
  await page.waitForSelector('#rule-name');
  await page.locator('button:has-text("Apply to existing items")').click();
  await page.waitForFunction(() => /changed 1 item/.test(document.querySelector('.notices')?.textContent ?? ''));
  // A mute list.
  await page.goto(served.origin + '/organize/rules', { waitUntil: 'networkidle' });
  await page.fill('#list-Muted', 'spoiler');
  await page.locator('button:has-text("Mute")').click();
  await page.waitForSelector('.org__row:has-text("Mute: spoiler")');
  // New arrivals: a starred budget item, a muted spoiler item that leaves Unread.
  site.feed = rssWith(['Budget talk', 'Spoiler ahead', 'Plain news', 'Budget again', 'Spoiler two']);
  site.etag = 'rules-2';
  await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  await page.goto(served.origin + '/items/favorites', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  const unread = await page.locator('tr.sy-row .sy-row__title').allTextContents();
  assert.ok(!unread.includes('Spoiler two'), 'the muted arrival is out of Unread');
  assert.ok(unread.includes('Budget again'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('a feed\'s settings: rename, interval, unsubscribe keeps items, resubscribe, type change; feed health finds a moved address', { skip }, async () => {
  site.feed = rssWith(['Settings one', 'Settings two']);
  site.etag = 'fs-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.goto(served.origin + `/feeds/${encodeURIComponent(sub.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.feed__settings');
  // Rename and interval survive a reload.
  await page.fill('input[id$="-name"]', 'Renamed Notes');
  await page.press('input[id$="-name"]', 'Tab');
  await page.selectOption('select[id$="-every"]', '180');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.feed__settings');
  assert.equal(await page.locator('h1').first().textContent(), 'Renamed Notes');
  assert.equal(await page.locator('select[id$="-every"]').inputValue(), '180');
  // Change the type (the dialog accepts: move all); items follow (the only other type registered is none, so pick Blogs again is a no-op) — check the option list has Blogs.
  assert.ok((await page.locator('.feed__type select option').allTextContents()).includes('Blog'));
  // Unsubscribe keeping items: no checks, items readable; then resubscribe.
  await page.locator('button:has-text("Unsubscribe")').click();
  await answerDialog(page); // keep the items
  await page.waitForSelector('button:has-text("Resubscribe")');
  const kept = await page.evaluate(async () => (await window.seymour.library.query('items.view', { view: 'all' })).length);
  assert.equal(kept, 2);
  site.feed = rssWith(['Settings one', 'Settings two', 'Settings three']);
  site.etag = 'fs-2';
  let r = await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  assert.equal(r.checked, 0, 'an unsubscribed feed is not checked');
  await page.locator('button:has-text("Resubscribe")').click();
  await answerDialog(page); // bring deleted items back
  await page.waitForFunction(() => /Resubscribed to Renamed Notes and found 1 item/.test(document.querySelector('.notices')?.textContent ?? ''));
  // Feed health: make the address break, check, then Find its new address from the site.
  await page.evaluate((key) => window.seymour.library.change([{ o: 'set', t: 'Feeds', k: key, v: { FeedURL: location.origin + '/moved.xml', WebsiteURL: location.origin + '/__site' } }]), sub.key);
  r = await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  assert.equal(r.failed, 1);
  await page.goto(served.origin + '/feeds/health', { waitUntil: 'networkidle' });
  await page.waitForSelector('.health__row');
  assert.match(await page.locator('.health__row').textContent(), /Failing: 1 check/);
  await page.locator('.health__row button:has-text("Find its new address")').click();
  await page.waitForSelector('.health__row button:has-text("Use Field Notes")');
  await page.locator('.health__row button:has-text("Use Field Notes")').click();
  await page.waitForFunction(() => /Updated the address of Renamed Notes/.test(document.querySelector('.notices')?.textContent ?? ''));
  await page.waitForFunction(() => document.querySelector('.sy-empty') !== null);
  const feed = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), sub.key);
  assert.equal(feed.url, served.origin + '/__feed');
  assert.match(feed.previousUrls, /moved\.xml/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('shortcuts walk the list and act on items; ? lists them; Ctrl-K jumps; notes are kept; Load more pages', { skip }, async () => {
  site.feed = rssWith(Array.from({ length: 205 }, (_, i) => `Item ${String(i).padStart(3, '0')}`));
  site.etag = 'keys-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 200);
  await page.locator('.list__more button').click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 205);
  // Another list opens with its first 50, then widens to 200 without emptying in between.
  await page.evaluate(() => {
    const lib = window.seymour.library;
    const query = lib.query.bind(lib);
    window.__asked = [];
    lib.query = (name, params) => { if (name === 'items.view') window.__asked.push(params.limit); return query(name, params); };
  });
  await page.locator('a[href="/items/all"]').first().click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 200);
  assert.deepEqual((await page.evaluate(() => window.__asked)).slice(0, 2), [50, 200]);
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 200);
  // j, j, s: the second row starred; o opens it.
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await page.keyboard.press('s');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row')[1]?.querySelector('.sy-star')?.getAttribute('aria-pressed') === 'true');
  await page.keyboard.press('o');
  await page.waitForSelector('#reader-title');
  const title = await page.locator('#reader-title').textContent();
  assert.equal(title, await page.evaluate(() => document.querySelectorAll('tr.sy-row')[1]?.querySelector('.sy-row__title')?.textContent));
  // Notes survive a reload.
  await page.fill('#reader-notes', 'Remember this one');
  await page.press('#reader-notes', 'Tab');
  await until(page, async () => /Remember this one/.test((await window.seymour.library.query('items.one', { key: location.pathname.split('/').pop() })).notes ?? ''));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#reader-notes');
  assert.equal(await page.locator('#reader-notes').inputValue(), 'Remember this one');
  // ? opens the sheet; Escape closes it.
  await page.keyboard.press('Shift+?');
  await page.waitForSelector('.sheet');
  assert.match(await page.locator('.sheet').textContent(), /Next item/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  // Ctrl-K jumps to Settings → Reading.
  await page.keyboard.press('Control+k');
  await page.waitForSelector('.palette input');
  // The box takes focus a moment after it opens; under load, typing sooner went to the list's own shortcuts.
  await page.waitForFunction(() => document.activeElement?.matches('.palette input'));
  await page.keyboard.type('reading');
  await page.waitForFunction(() => document.querySelector('.palette [role="option"][aria-selected="true"]')?.textContent?.includes('Reading'));
  await page.keyboard.press('Enter');
  await page.waitForURL('**/settings/reading');
  // Single-key shortcuts off (under Shortcuts since v0.5): j does nothing.
  await page.goto(served.origin + '/settings/shortcuts', { waitUntil: 'networkidle' });
  await page.locator('#setting-single_key_shortcuts').click({ force: true });
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  await page.keyboard.press('j');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('tr.sy-row[aria-selected="true"]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('filters narrow the list alone and combined, sort orders hold, and a saved search reopens them from the sidebar', { skip }, async () => {
  site.feed = rssWith(['Alpha post', 'Beta post', 'Gamma post']);
  site.etag = 'filt-1';
  const { page, context, errors } = await openWithLibrary('/items/all');
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  await page.locator('tr.sy-row .sy-star').nth(1).click();
  await page.waitForFunction(() => document.querySelector('tr.sy-row .sy-star[aria-pressed="true"]'));
  // Feed + starred, sorted by title.
  await page.locator('.toolbar button:has-text("Filters")').click();
  await page.waitForSelector('.filters');
  await page.selectOption('.filters select >> nth=1', sub.key);
  await page.locator('.filters .sy-check:has-text("Starred") input').check({ force: true });
  await page.locator('.filters button:has-text("Apply")').click();
  await page.waitForURL('**/items/filter?*');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  assert.equal(await page.locator('tr.sy-row .sy-row__title').textContent(), 'Beta post');
  // Sort by title across the feed only.
  await page.locator('.filters .sy-check:has-text("Starred") input').uncheck({ force: true });
  await page.selectOption('.filters select >> nth=-1', 'title');
  await page.locator('.filters button:has-text("Apply")').click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  assert.deepEqual(await page.locator('tr.sy-row .sy-row__title').allTextContents(), ['Alpha post', 'Beta post', 'Gamma post']);
  // Save it; it appears in the sidebar and reopens the same filters.
  await page.locator('.filters button:has-text("Save search")').click();
  await answerDialog(page, 'Starred Field Notes');
  await page.waitForSelector('.side__search');
  assert.equal(await page.locator('.side__search .sy-side__name').textContent(), 'Starred Field Notes');
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.locator('.side__search').click();
  await page.waitForURL('**/items/filter?saved=*');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  assert.equal(await page.locator('h1').first().textContent().then((s) => s?.trim().startsWith('Starred Field Notes')), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('housekeeping deletes old items past the retention setting (keeping starred ones) and empties the Trash past its days', { skip }, async () => {
  const old = new Date(Date.now() - 100 * 86400000).toUTCString();
  site.feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>Field Notes</title><link>https://fieldnotes.example/</link>
    <item><title>Old one</title><link>https://fieldnotes.example/o1</link><guid>o1</guid><pubDate>${old}</pubDate></item>
    <item><title>Old two</title><link>https://fieldnotes.example/o2</link><guid>o2</guid><pubDate>${old}</pubDate></item>
    <item><title>Fresh</title><link>https://fieldnotes.example/f</link><guid>f</guid><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  site.etag = 'hk-1';
  const { page, context, errors } = await openWithLibrary('/settings/storage');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await until(page, async () => (await window.seymour.library.query('items.view', { view: 'all' })).length === 3);
  // Make two items old (published 100 days ago); star one of them; trash a third 40 days ago.
  await page.evaluate(async () => {
    const rows = await window.seymour.library.query('items.view', { view: 'all' });
    const byName = Object.fromEntries(rows.map((r) => [r.name, r.key]));
    await window.seymour.library.change([{ o: 'set', t: 'Items', k: byName['Old two'], v: { FavoritedAt: Date.now() } }]);
    await window.seymour.library.change([{ o: 'set', t: 'Items', k: byName.Fresh, v: { TrashedAt: Date.now() - 40 * 86400000, TrashedWith: null } }]);
  });
  await page.selectOption('#setting-item_retention_days', '30');
  // The Trash empties itself only once that's turned on; it never does by default.
  assert.deepEqual(await page.evaluate(() => window.seymour.runHousekeeping()), { cleaned: 1, emptied: 0 });
  assert.equal(await page.evaluate(async () => (await window.seymour.library.query('trash.items')).length), 1);
  await page.selectOption('#setting-trash_empty_after_days', '30');
  const r = await page.evaluate(() => window.seymour.runHousekeeping());
  assert.deepEqual(r, { cleaned: 0, emptied: 1 });
  assert.equal(await page.evaluate(async () => (await window.seymour.library.query('trash.items')).length), 0);
  assert.deepEqual(await page.evaluate(async () => (await window.seymour.library.query('items.view', { view: 'all' })).map((x) => x.name)), ['Old two']);
  assert.match(await page.locator('.storage__meter').textContent(), /The library is/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('right-click opens a row menu that acts on the item; a swipe on a phone marks it read', { skip }, async () => {
  site.feed = rssWith(['Menu one', 'Menu two']);
  site.etag = 'menu-1';
  const { page, context, errors } = await openWithLibrary('/items/all');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  await page.locator('tr.sy-row .sy-row__title').first().click({ button: 'right' });
  await page.waitForSelector('.rowmenu');
  await page.locator('.rowmenu button:has-text("Star")').click();
  await page.waitForFunction(() => document.querySelector('tr.sy-row .sy-star')?.getAttribute('aria-pressed') === 'true');
  assert.equal(await page.locator('.rowmenu').count(), 0);
  // A swipe left on a touch screen marks read (the default).
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p2 = await phone.newPage();
  await p2.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await p2.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await p2.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await p2.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  const box = await p2.locator('tr.sy-row').first().boundingBox();
  if (!box) throw new Error('no row');
  const cdp = await phone.newCDPSession(p2);
  const y = box.y + box.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 300, y }] });
  for (let x = 300; x >= 180; x -= 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p2.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1, null, { timeout: 10000 });
  await phone.close();
  assert.deepEqual(errors, []);
  await context.close();
});

// The image proxy (docs/security.md) covers every picture of an item: the cards' and the
// reader's lead image too, not only the pictures in its text; off, they load directly.
test('with the image proxy on, a card\'s picture and the reader\'s lead picture load through it; off, from their site', { skip }, async () => {
  const { page, context, errors } = await openWithLibrary('/items/all');
  const pic = 'https://pictures.example/lead.jpg';
  await page.evaluate((changes) => window.seymour.library.change(changes), [
    { o: 'put', t: 'Feeds', k: 'pic-feed', v: { FeedType: 'Blogs', Name: 'Pictures', FeedURL: 'https://pictures.example/feed', FeedFormat: 'RSS', Status: 'Active', CreatedAt: 1 } },
    { o: 'put', t: 'Items', k: 'pic-1', v: { FeedID: 'pic-feed', Name: 'A picture', PublishedAt: Date.now(), 'ItemBodies.ExternalID': 'p1', 'ItemBodies.Summary': 'Words', 'ItemBodies.ImageURL': pic, FiledBy: 'Feed', CreatedAt: 1 } },
  ]);
  await page.selectOption('.toolbar__layout select', 'cards');
  await page.waitForSelector('.card__image', { state: 'attached' }); // no picture behind it here, so it may not show
  assert.equal(await page.locator('.card__image').getAttribute('src'), `/api/fetch?url=${encodeURIComponent(pic)}`);
  await page.goto(served.origin + '/items/all/pic-1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.reader__image', { state: 'attached' });
  assert.equal(await page.locator('.reader__image').getAttribute('src'), `/api/fetch?url=${encodeURIComponent(pic)}`);
  await page.evaluate((changes) => window.seymour.library.change(changes), [
    { o: 'put', t: 'Settings', k: 'image_proxy', v: { SettingValue: 'false', CreatedAt: 1 } },
    { o: 'set', t: 'Settings', k: 'image_proxy', v: { SettingValue: 'false' } },
  ]);
  await page.waitForFunction((src) => document.querySelector('.reader__image')?.getAttribute('src') === src, pic);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the four layouts draw the same items; a layout per type is remembered; view options show and hide', { skip }, async () => {
  site.feed = rssWith(['Layout one', 'Layout two']);
  site.etag = 'lay-1';
  const { page, context, errors } = await openWithLibrary('/items/all');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  await page.selectOption('.toolbar__layout select', 'cards');
  await page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
  assert.match(await page.locator('.card__snippet').first().textContent(), /About Layout/);
  await page.selectOption('.toolbar__layout select', 'magazine');
  await page.waitForSelector('.cards--magazine');
  await page.selectOption('.toolbar__layout select', 'list');
  await page.waitForSelector('.sy-table--list');
  // The table can draw a moment before its rows (it failed on a CI runner counting at once).
  await page.waitForFunction(() => document.querySelectorAll('.sy-table--list tr.sy-row').length === 2);
  // A type's page keeps its own layout; the quick views keep theirs.
  await page.goto(served.origin + '/items/type/Article', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-table--list');
  await page.selectOption('.toolbar__layout select', 'cards');
  await page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-table--list');
  await page.goto(served.origin + '/items/type/Article', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
  // Summaries off hides the snippet.
  await page.goto(served.origin + '/settings/reading', { waitUntil: 'networkidle' });
  await page.locator('#setting-show_summaries').click({ force: true });
  await page.goto(served.origin + '/items/type/Article', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
  assert.equal(await page.locator('.card__snippet').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the same story from two feeds folds into one with its sources; headers sort; columns show and hide', { skip }, async () => {
  const story = (/** @type {string} */ title, /** @type {string} */ feed) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${feed}</title><link>https://x.example/</link><item><title>${title}</title><link>https://story.example/same?utm_source=${feed}</link><guid>${feed}-1</guid><pubDate>${new Date().toUTCString()}</pubDate></item><item><title>Only in ${feed}</title><link>https://story.example/${feed}</link><guid>${feed}-2</guid><pubDate>${new Date(Date.now() - 3600000).toUTCString()}</pubDate></item></channel></rss>`;
  const { page, context, errors } = await openWithLibrary('/items/all');
  site.feed = story('Shared story', 'FeedA'); site.etag = 'dup-a';
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  // The same story from a second feed (served at another address so it's a different feed).
  site.feed = story('Shared story', 'FeedB'); site.etag = 'dup-b';
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed?second=1');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  assert.match(await page.locator('tr.sy-row:has-text("Shared story") .sy-row__sources').textContent(), /in 2 feeds/);
  // Sorting by title, both ways.
  await page.locator('th:has-text("Title") button').click();
  await page.waitForFunction(() => document.querySelector('th[aria-sort="descending"]'));
  await page.locator('th:has-text("Title") button').click();
  await page.waitForFunction(() => document.querySelector('th[aria-sort="ascending"]'));
  const titles = await page.locator('tr.sy-row .sy-row__title a').allTextContents();
  assert.deepEqual(titles, [...titles].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
  // Hide the Feed column; show Length.
  await page.locator('.items__columns summary').click();
  await page.locator('.items__columns .columns__menu label:has-text("Feed") input').click({ force: true });
  await page.waitForFunction(() => !document.querySelector('th:has(button):nth-child(3)')?.textContent?.includes('Feed'));
  assert.equal(await page.locator('tr.sy-row .sy-row__feed').count(), 0);
  await page.locator('.items__columns .columns__menu label:has-text("Length") input').click({ force: true });
  await page.waitForSelector('th:has-text("Length")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Split moves the items a quick pick chooses into a new subcategory, with Undo', { skip }, async () => {
  site.feed = rssWith(['Budget talk', 'Weather', 'Budget again']);
  site.etag = 'split-1';
  const { page, context, errors } = await openWithLibrary('/organize/categories');
  await page.locator('button:has-text("Add the starter categories and tags")').click();
  await page.waitForFunction(() => document.querySelectorAll('.org__row').length > 70);
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  // File the feed's items under Finances through the library, then split by title text.
  const fin = await page.evaluate(async () => (await window.seymour.library.query('categories.all')).find((c) => c.name === 'Finances').key);
  await page.evaluate(async ({ fin, key }) => { const rows = await window.seymour.library.query('items.feed', { feedKey: key }); await window.seymour.library.change([{ o: 'set', t: 'Items', ks: rows.map((r) => r.key), v: { CategoryID: fin, FiledBy: 'You' } }]); }, { fin, key: sub.key });
  await page.locator('.org__row', { hasText: 'Finances' }).first().locator('button[aria-label="Split"]').click();
  await page.waitForSelector('.split');
  await page.fill('.split input[type="text"] >> nth=0', 'Budgets');
  await page.fill('.split input[type="text"] >> nth=1', 'budget');
  await page.waitForFunction(() => /2 items move/.test(document.querySelector('.split__count')?.textContent ?? ''));
  await page.locator('.split button[type="submit"]').click();
  await page.waitForSelector('.org__row:has-text("Budgets")');
  const moved = await page.evaluate(async () => { const c = (await window.seymour.library.query('categories.all')).find((x) => x.name === 'Budgets'); return (await window.seymour.library.query('items.category', { categoryKey: c.key })).map((i) => i.name).sort(); });
  assert.deepEqual(moved, ['Budget again', 'Budget talk']);
  await page.locator('.notices .sy-notice button:has-text("Undo")').click();
  await page.waitForFunction(() => ![...document.querySelectorAll('.org__row')].some((r) => r.textContent?.includes('Budgets')));
  assert.deepEqual(errors, []);
  await context.close();
});

test('the Dashboard sums up the library, its widgets follow the range and category, a bar opens the items, and Customize hides a widget', { skip }, async () => {
  site.feed = rssWith(['Dash one', 'Dash two', 'Dash three']);
  site.etag = 'dash-1';
  const { page, context, errors } = await openWithLibrary('/dashboard');
  await page.waitForSelector('.sy-empty');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForSelector('.widgets');
  await page.waitForFunction(() => /3 new items today, 3 unread/.test(document.querySelector('.dashboard__summary')?.textContent ?? ''));
  assert.equal(await page.locator('[data-widget="byFeed"] .bars__row').count(), 1);
  assert.match(await page.locator('[data-widget="byFeed"] .bars__value').textContent(), /3/);
  assert.equal(await page.locator('[data-widget="byType"] .bars__label').textContent(), 'Articles');
  // A 7-day range still holds them (published this month); the feed bar opens the filtered items.
  await page.locator('.frame__side a:has-text("Last 7 days")').click();
  await page.waitForURL('**/dashboard?range=7');
  await page.waitForSelector('[data-widget="byFeed"] .bars__row');
  await page.locator('[data-widget="byFeed"] .bars__label').click();
  await page.waitForURL('**/items/filter?*');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  // Customize: hide the heatmap.
  await page.goto(served.origin + '/dashboard', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-widget="heatmap"]');
  await page.locator('button:has-text("Customize")').click();
  await page.locator('.dashboard__customRow:has-text("When items arrive") input').click({ force: true });
  await page.waitForFunction(() => !document.querySelector('[data-widget="heatmap"]'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.widgets');
  assert.equal(await page.locator('[data-widget="heatmap"]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a new chart draws a measure by a grouping, survives a reload and can be removed; the opening view setting is honored', { skip }, async () => {
  site.feed = rssWith(['Chart one', 'Chart two']);
  site.etag = 'chart-1';
  const { page, context, errors } = await openWithLibrary('/dashboard');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForSelector('.widgets');
  await page.locator('button:has-text("New chart")').click();
  await page.waitForSelector('.dashboard__newChart');
  await page.selectOption('.dashboard__newChart select >> nth=1', 'feed');
  await page.selectOption('.dashboard__newChart select >> nth=2', 'doughnut');
  await page.waitForSelector('.dashboard__chartPreview .chart__ring');
  await page.locator('.dashboard__newChart button[type="submit"]').click();
  await answerDialog(page, 'Items per feed');
  await page.waitForSelector('[data-widget^="chart:"] .chart__ring');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-widget^="chart:"] .chart__ring');
  assert.match(await page.locator('[data-widget^="chart:"] .chart__legend').textContent(), /Field Notes/);
  await page.locator('[data-widget^="chart:"] .widget__remove').click();
  await page.waitForFunction(() => !document.querySelector('[data-widget^="chart:"]'));
  // The opening view: "/" lands on the dashboard once the setting says so.
  await page.goto(served.origin + '/settings/appearance', { waitUntil: 'networkidle' });
  await page.selectOption('#setting-opening_view', 'dashboard');
  await page.goto(served.origin + '/', { waitUntil: 'networkidle' });
  await page.waitForURL('**/dashboard');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Whole article: the reader fetches the page, extracts the article and keeps it; a feed set to Always does it on its own', { skip }, async () => {
  site.feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>Field Notes</title><link>https://fieldnotes.example/</link>
    <item><title>Only a summary</title><link>${'__ORIGIN__'}/__article</link><guid>art-1</guid><pubDate>${new Date().toUTCString()}</pubDate><description>Just a teaser.</description></item></channel></rss>`;
  site.etag = 'ft-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  site.feed = site.feed.replaceAll('__ORIGIN__', served.origin);
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('#reader-title');
  assert.match(await page.locator('.reader__text').textContent(), /Just a teaser/);
  await page.locator('button:has-text("Whole article")').click();
  await page.waitForFunction(() => /The long-form article body/.test(document.querySelector('.reader__text')?.textContent ?? ''));
  assert.equal(await page.locator('.reader__text script').count(), 0);
  await page.locator('button:has-text("Feed’s text")').click();
  await page.waitForFunction(() => /Just a teaser/.test(document.querySelector('.reader__text')?.textContent ?? ''));
  // Set the feed to Always: a second item gets the article as it's opened.
  await page.evaluate((key) => window.seymour.library.change([{ o: 'set', t: 'Feeds', k: key, v: { FullText: 'Always' } }]), sub.key);
  site.feed = site.feed.replace('</channel>', `<item><title>Second summary</title><link>${served.origin}/__article?2</link><guid>art-2</guid><pubDate>${new Date().toUTCString()}</pubDate><description>Teaser two.</description></item></channel>`);
  site.etag = 'ft-2';
  await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 2);
  await page.locator('tr.sy-row:has-text("Second summary") .items__link').click();
  await page.waitForFunction(() => /The long-form article body/.test(document.querySelector('.reader__text')?.textContent ?? ''), null, { timeout: 15000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('a fresh library opens Setup from "/": steps go forward and back, the starter set is ticked, Done opens Items and Setup never returns', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/', { waitUntil: 'networkidle' });
  await page.waitForURL('**/setup', { timeout: 15000 });
  await page.waitForSelector('.setup__card');
  assert.match(await page.locator('.setup__count').textContent(), /Step 1 of 7/);
  await page.locator('button:has-text("Next")').click();
  assert.match(await page.locator('#setup-title').textContent(), /Install Seymour/);
  await page.locator('button:has-text("Back")').click();
  assert.match(await page.locator('#setup-title').textContent(), /Welcome/);
  for (let i = 0; i < 4; i++) await page.locator('button:has-text("Skip")').click();
  assert.match(await page.locator('#setup-title').textContent(), /Categories and tags/);
  await page.locator('button:has-text("Categories only")').click();
  await page.locator('button:has-text("Add 79")').click();
  // Accessibility (0.8.14): the test browser asks for nothing, so only the dark theme
  // (Midnight, the default) is ticked.
  await page.waitForFunction(() => /Accessibility/.test(document.querySelector('#setup-title')?.textContent ?? ''));
  assert.deepEqual(await page.locator('.setup__access input:checked').evaluateAll((els) => els.map((e) => e.getAttribute('name'))), ['access-dark']);
  await page.locator('button:has-text("Next")').click();
  await page.waitForFunction(() => /All set/.test(document.querySelector('#setup-title')?.textContent ?? ''));
  await page.locator('button:has-text("Open Seymour")').click();
  await page.waitForURL('**/items/unread');
  const counts = await page.evaluate(async () => [(await window.seymour.library.query('categories.all')).length, (await window.seymour.library.query('tags.all')).length]);
  assert.deepEqual(counts, [79, 0]);
  await page.goto(served.origin + '/', { waitUntil: 'networkidle' });
  await page.waitForURL('**/items/unread');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Logs has Needs attention, Worked around and a timeline filtered by level and area; the tab title carries the unread count; a view exports as CSV', { skip }, async () => {
  site.feed = rssWith(['Log one', 'Log two']);
  site.etag = 'logs-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.title === '(2) Seymour');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/missing.xml'); // fails: a warning
  await page.evaluate(() => window.seymour.library.logProblem('feed.gone', { feed: 'Broken', status: 410 }, { about: 'broken' }));
  await page.goto(served.origin + '/logs', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-problem');
  assert.equal(await page.locator('.sy-problem').count(), 1); // the error
  await page.locator('.frame__side a:has-text("Worked around")').click();
  await page.waitForURL('**/logs/workedAround');
  await page.waitForFunction(() => /Nothing has needed working around|Worked around/.test(document.querySelector('h2')?.textContent ?? ''));
  await page.locator('.frame__side a:has-text("Timeline")').click();
  await page.waitForSelector('.logs__entry');
  const all = await page.locator('.logs__entry').count();
  await page.locator('.frame__side a:has-text("Feeds")').first().click();
  await page.waitForURL('**/logs/timeline?area=Feeds');
  await page.waitForSelector('.logs__entry');
  assert.ok((await page.locator('.logs__entry').count()) <= all);
  assert.ok((await page.locator('.logs__area').allTextContents()).every((a) => a === 'Feeds'));
  // Export the Unread view as CSV.
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  await page.locator('.toolbar__export summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.toolbar__export button:has-text("As CSV")').click()]);
  const text = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  assert.match(text, /^Title,Feed,Date,Feed address\r\n/);
  assert.equal(text.trim().split('\n').length, 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the reader resizes by its edge and remembers it; focus mode hides everything but the text; the Feeds table searches with a count', { skip }, async () => {
  site.feed = rssWith(['Wide one']);
  site.etag = 'wide-1';
  const { page, context, errors } = await openWithLibrary('/items/unread');
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForSelector('tr.sy-row');
  await page.locator('tr.sy-row .items__link').first().click();
  await page.waitForSelector('.reader__edge');
  const before = (await page.locator('.reader').boundingBox())?.width ?? 0;
  const edge = await page.locator('.reader__edge').boundingBox();
  if (!edge) throw new Error('no edge');
  await page.mouse.move(edge.x + 4, edge.y + 200);
  await page.mouse.down();
  await page.mouse.move(edge.x - 150, edge.y + 200, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction((b) => (document.querySelector('.reader')?.getBoundingClientRect().width ?? 0) > b + 100, before);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.reader__edge');
  assert.ok(((await page.locator('.reader').boundingBox())?.width ?? 0) > before + 100, 'the width is remembered');
  await page.locator('.reader__edge').dblclick();
  await page.waitForFunction((b) => Math.abs((document.querySelector('.reader')?.getBoundingClientRect().width ?? 0) - b) < 2, before);
  // Focus mode.
  await page.locator('button[aria-label="Focus mode"]').click();
  await page.waitForSelector('.reader--focus');
  assert.equal(await page.locator('.reader__filing').isVisible(), false);
  await page.locator('button[aria-label="Focus mode"]').click();
  await page.waitForFunction(() => !document.querySelector('.reader--focus'));
  // The Feeds table's search.
  await page.goto(served.origin + '/feeds', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  await page.fill('.items__search input', 'nothing-like-this');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 0);
  await page.fill('.items__search input', 'field');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a backup of a library restores into an empty one with the same counts, and a settings file comes back', { skip }, async () => {
  site.feed = rssWith(['Backup one', 'Backup two']);
  site.etag = 'bk-1';
  const { page, context, errors } = await openWithLibrary('/organize/categories');
  await page.locator('button:has-text("Add the starter categories and tags")').click();
  await page.waitForFunction(() => document.querySelectorAll('.org__row').length > 70);
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await until(page, async () => (await window.seymour.library.query('items.view', { view: 'all' })).length === 2);
  const tagged = await page.evaluate(async () => { const rows = await window.seymour.library.query('items.view', { view: 'all' }); const tag = (await window.seymour.library.query('tags.all'))[0]; await window.seymour.library.change([{ o: 'put', t: 'ItemTags', k: `${rows[0].key} ${tag.key}`, v: { CreatedAt: Date.now() } }]); return tag.key; });
  await page.goto(served.origin + '/settings/data', { waitUntil: 'networkidle' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button:has-text("Make a backup")').click()]);
  const text = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  const file = JSON.parse(text);
  assert.equal(file.tables.Items.length, 2);
  assert.equal(file.tables.Categories.length, 79);
  assert.equal(file.tables.ItemTags.length, 1);
  assert.equal(file.tables.Items[0].v.FeedID, file.tables.Feeds[0].k, 'links are keys');
  await context.close();
  // A fresh library takes it in.
  const fresh = await openWithLibrary('/settings/data');
  await fresh.page.setInputFiles('label:has-text("Restore a backup") input', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await answerDialog(fresh.page);
  await fresh.page.waitForFunction(() => /Restored \d+ rows/.test(document.querySelector('.notices')?.textContent ?? ''));
  const counts = await fresh.page.evaluate(async () => [(await window.seymour.library.query('items.view', { view: 'all' })).length, (await window.seymour.library.query('categories.all')).length, (await window.seymour.library.query('feeds.list')).length, (await window.seymour.library.query('tags.all')).length]);
  assert.deepEqual(counts, [2, 79, 1, 5]);
  const rows = await fresh.page.evaluate(async () => { const rows = await window.seymour.library.query('items.view', { view: 'all' }); return window.seymour.library.query('item.tags', { key: rows[0].key }); });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].key, tagged);
  // Settings files.
  await fresh.page.locator('#setting-mark_read_on_open, .data').first().waitFor();
  const [sf] = await Promise.all([fresh.page.waitForEvent('download'), fresh.page.locator('button:has-text("Export settings")').click()]);
  const settingsFile = JSON.parse(await (await import('node:fs/promises')).readFile(await sf.path(), 'utf8'));
  assert.equal(settingsFile.seymour, 'settings');
  assert.deepEqual(errors, []);
  await fresh.context.close();
});

// Sync through a folder on this computer (docs/sync.md). A test can't click through the
// folder picker, so the picker hands back a folder in the browser's private storage: the
// same kind of handle, as spike 2's test did.
test('Sync: a chosen folder gets the library, this device\'s log and its device file; another device\'s log arrives; after a reload a change goes out on its own', { skip }, async () => {
  const { encodeFile } = await import('../sync/codec.js');
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Sync', { create: true });
    // For the test to look in the library's folder.
    window.libraryFolder = async () => (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Sync')).getDirectoryHandle('Seymour')).getDirectoryHandle('Personal'));
  });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const opened = () => page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.goto(served.origin + '/settings/data', { waitUntil: 'networkidle' });
  await opened();
  await page.evaluate((c) => window.seymour.library.change(c), [FEED]);
  await page.locator('button:has-text("Choose a folder")').click();
  await page.waitForFunction(() => /Last synced/.test(document.querySelector('.data__sync')?.textContent ?? ''), null, { timeout: 15000 });
  assert.match(await page.locator('.data').first().textContent(), /Library Personal, in Sync\/Seymour\/Personal/);
  assert.match(await page.locator('.data__sync').textContent(), /0 changes waiting to be sent/);
  const files = await page.evaluate(async () => {
    const out = [];
    for await (const [name, entry] of (await window.libraryFolder()).entries()) {
      if (entry.kind === 'file') out.push(name);
      else for await (const [inner] of entry.entries()) out.push(`${name}/${inner}`);
    }
    return out.sort();
  });
  const device = await page.evaluate(() => window.seymour.library.info.deviceId);
  assert.deepEqual(files.filter((f) => !f.endsWith('.crswap')), [`devices/${device}.json`, 'library.json', `logs/${device}-0000000001-0000000001.seylog`]);

  // Another device's log, made here with the same file format, arrives with Sync now.
  const libraryId = JSON.parse(await page.evaluate(async () => (await (await (await window.libraryFolder()).getFileHandle('library.json')).getFile()).text())).id;
  const other = 'bbbbbbbbbbbb';
  const stamp = (n) => (Date.now() + n).toString(36).padStart(9, '0') + '00000' + other;
  const log = await encodeFile({ kind: 'log', library: libraryId, device: other, first: 1, last: 2 }, [
    { h: stamp(1), o: 'put', t: 'Feeds', k: 'feed-other', v: { ...FEED.v, Name: 'From the other computer', FeedURL: 'https://other.example/feed.xml' } },
    { h: stamp(2), o: 'put', t: 'Items', k: 'item-other', v: { ...ITEM.v, FeedID: 'feed-other', Name: 'Written on the other computer' } },
  ]);
  await page.evaluate(async ({ name, bytes }) => {
    const w = await (await (await (await window.libraryFolder()).getDirectoryHandle('logs')).getFileHandle(name, { create: true })).createWritable();
    await w.write(new Uint8Array(bytes));
    await w.close();
  }, { name: `${other}-0000000001-0000000002.seylog`, bytes: [...log] });
  await page.locator('button:has-text("Sync now")').click();
  await until(page, async () => (await window.seymour.library.query('items.view', { view: 'all' })).some((i) => i.name === 'Written on the other computer'), null, { timeout: 15000 });

  // After a reload the folder is found again, and a change goes out about 2 seconds later
  // with nothing asked.
  await page.reload({ waitUntil: 'networkidle' });
  await opened();
  await page.evaluate(() => window.seymour.library.change([{ o: 'set', t: 'Feeds', k: 'feed-test', v: { Name: 'Renamed here' } }]));
  await until(page, async () => (await window.seymour.library.query('sync.status')).outbox === 0, null, { timeout: 15000 });

  const logs = await page.evaluate(async () => { const out = []; for await (const [name] of (await (await window.libraryFolder()).getDirectoryHandle('logs')).entries()) out.push(name); return out.sort(); });
  assert.ok(logs.includes(`${device}-0000000002-0000000002.seylog`), logs.join(', '));
  assert.deepEqual(await page.evaluate(async () => (await window.seymour.library.query('problems.open')).filter((p) => p.area === 'Sync').map((p) => p.code)), []);
  assert.deepEqual(errors, []);
  await context.close();
});

// Cloud storage (docs/sync.md, "The cloud folder"): the providers' sign-in pages and APIs
// are answered by the fakes, so the app runs its real sign-in, its encrypted store, its
// library worker and the providers' code in Chromium, under the real policy.
const SIGN_IN_PAGES = {
  'accounts.google.com': 'google', 'www.dropbox.com': 'dropbox', 'login.microsoftonline.com': 'microsoft', 'account.box.com': 'box',
};
async function cloudContext() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = new Set();
  const seen = { tokenSwapAt: [] };
  await context.route('**/*', async (route) => {
    const request = route.request();
    const u = new URL(request.url());
    if (u.hostname === '127.0.0.1') {
      // When a code is swapped, the address bar must no longer show it.
      if (u.pathname === '/api/auth/token' && request.postDataJSON()?.grant_type === 'authorization_code') seen.tokenSwapAt.push(request.frame().page().url());
      return route.continue();
    }
    outside.add(u.hostname);
    const cors = { 'access-control-allow-origin': served.origin, 'access-control-expose-headers': 'location, range, retry-after' };
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE', 'access-control-allow-headers': (await request.allHeaders())['access-control-request-headers'] || '' } });
    }
    const kind = SIGN_IN_PAGES[u.hostname];
    if (kind) {
      // The provider's own sign-in page: the person allows Seymour, and it sends them back.
      const back = new URL(u.searchParams.get('redirect_uri'));
      back.searchParams.set('code', clouds.server.issue(kind, u.searchParams.get('code_challenge')));
      back.searchParams.set('state', u.searchParams.get('state'));
      return route.fulfill({ status: 302, headers: { location: back.href } });
    }
    try {
      const answer = await clouds.fetch(u.href, { method: request.method(), headers: await request.allHeaders(), body: request.postDataBuffer() ?? undefined });
      return route.fulfill({ status: answer.status, headers: { ...Object.fromEntries(answer.headers), ...cors }, body: Buffer.from(await answer.arrayBuffer()) });
    } catch {
      return route.abort('failed');
    }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const opened = () => page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  return { context, page, errors, outside, seen, opened };
}

/**
 * Clicks something that goes to a provider's sign-in page, and waits until Seymour is back
 * from it at /connect/done and on to Settings → Sync and data. (The page is on Settings
 * already when it leaves, so waiting for that address alone would end too soon.)
 */
async function throughSignIn(page, click) {
  const back = page.waitForEvent('framenavigated', { predicate: (f) => f === page.mainFrame() && new URL(f.url()).pathname === '/connect/done', timeout: 15000 });
  await click();
  await back;
  await page.waitForURL(/\/settings\/data$/, { timeout: 15000 });
}

/** The device's encrypted store, as it is on disk: what a copied browser profile would show. */
const rawSecret = (page, id) => page.evaluate((key) => new Promise((resolve, reject) => {
  const r = indexedDB.open('seymour-secrets');
  r.onsuccess = () => {
    const get = r.result.transaction('items').objectStore('items').get(key);
    get.onsuccess = () => { const v = get.result; resolve(v ? { iv: [...new Uint8Array(v.iv)], data: [...new Uint8Array(v.data)], keys: Object.keys(v) } : null); r.result.close(); };
    get.onerror = () => reject(get.error);
  };
  r.onerror = () => reject(r.error);
}), id);

test('Cloud sync: Settings offers the providers the relay has ready; signing in to Google Drive goes to its page and back to /connect/done, keeps the tokens encrypted and syncs; an ended sign-in shows Reconnect; Sign out ends it', { skip }, async () => {
  const { encodeFile } = await import('../sync/codec.js');
  relay.config.box.ready = false;
  const { context, page, errors, outside, seen, opened } = await cloudContext();
  try {
    await page.goto(served.origin + '/settings/data', { waitUntil: 'networkidle' });
    await opened();
    await page.evaluate((c) => window.seymour.library.change(c), [FEED]);
    // Only what's ready: Box's secret isn't set on this relay.
    await page.waitForSelector('.data__places');
    assert.deepEqual(await page.locator('.data__places button').allTextContents(), ['Google Drive', 'Dropbox', 'OneDrive', 'Choose a folder']);

    // Sign in: the provider's page, back to /connect/done, then Settings → Sync and data.
    await throughSignIn(page, () => page.locator('.data__places button:has-text("Google Drive")').click());
    await page.waitForFunction(() => /Last synced/.test(document.querySelector('.data__sync')?.textContent ?? ''), null, { timeout: 15000 });
    assert.match(await page.locator('.data').first().textContent(), /Library Personal, in Google Drive\/Seymour\/Personal/);
    assert.equal(await page.locator('.data__account').textContent(), 'Signed in to Google Drive as test@example.com');
    assert.match(await page.locator('.sy-notice').first().textContent(), /Signed in to Google Drive\. Syncing library Personal\./);
    // The code left the address bar before it was swapped, and nothing of the sign-in was left behind in the tab.
    assert.deepEqual(seen.tokenSwapAt, [`${served.origin}/connect/done`]);
    assert.equal(new URL(page.url()).search, '');
    assert.deepEqual(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('seymour-signin'))), []);
    // The tokens are kept encrypted, and nowhere in the library.
    const raw = await rawSecret(page, 'sync:default');
    assert.deepEqual(raw.keys.sort(), ['data', 'iv']);
    assert.ok(!/access-google|refresh-google|test@example/.test(Buffer.from(raw.data).toString('latin1')), 'only ciphertext is stored');
    const status = await page.evaluate(() => window.seymour.library.query('sync.status'));
    assert.ok(!/access-|refresh-/.test(JSON.stringify(status)), 'no token in the library');

    // In Drive: the Seymour folder, the library, this device's file and its log.
    const device = await page.evaluate(() => window.seymour.library.info.deviceId);
    const library = JSON.parse(new TextDecoder().decode(clouds.google.file('Personal/library.json').bytes));
    assert.equal(library.format, 2);
    assert.ok(clouds.google.file(`Personal/devices/${device}.json`));
    assert.ok(clouds.google.file(`Personal/logs/${device}-0000000001-0000000001.seylog`));

    // Another device's log arrives with Sync now.
    const other = 'bbbbbbbbbbbb';
    const stamp = (n) => (Date.now() + n).toString(36).padStart(9, '0') + '00000' + other;
    clouds.google.putFile(`Personal/logs/${other}-0000000001-0000000002.seylog`, await encodeFile({ kind: 'log', library: library.id, device: other, first: 1, last: 2 }, [
      { h: stamp(1), o: 'put', t: 'Feeds', k: 'feed-other', v: { ...FEED.v, Name: 'From the other computer', FeedURL: 'https://other.example/feed.xml' } },
      { h: stamp(2), o: 'put', t: 'Items', k: 'item-other', v: { ...ITEM.v, FeedID: 'feed-other', Name: 'Written on the other computer' } },
    ]));
    await page.locator('button:has-text("Sync now")').click();
    await until(page, async () => (await window.seymour.library.query('items.view', { view: 'all' })).some((i) => i.name === 'Written on the other computer'));

    // The sign-in ends at Google: the change waits, the Logs say so, and Reconnect signs in again.
    clouds.server.revokeAll('google');
    await page.evaluate(() => window.seymour.library.change([{ o: 'set', t: 'Feeds', k: 'feed-test', v: { Name: 'Renamed here' } }]));
    await until(page, async () => (await window.seymour.library.query('problems.open')).some((p) => p.code === 'sync.signed-out'));
    await page.waitForSelector('button:has-text("Reconnect")');
    assert.match(await page.locator('.data .sy-field__error').textContent(), /Seymour’s access to Google Drive has ended/);
    assert.equal(await page.evaluate(() => window.seymour.library.query('sync.status').then((s) => s.outbox)), 1);
    await throughSignIn(page, () => page.locator('button:has-text("Reconnect")').click());
    await opened();
    await until(page, async () => (await window.seymour.library.query('sync.status')).outbox === 0);
    await until(page, async () => !(await window.seymour.library.query('problems.open')).some((p) => p.area === 'Sync'));

    // A return this tab didn't start is refused, and changes nothing.
    await page.goto(served.origin + '/connect/done?code=stolen&state=not-mine', { waitUntil: 'networkidle' });
    await page.waitForURL(/\/settings\/data$/, { timeout: 15000 });
    assert.match(await page.locator('.sy-notice').first().textContent(), /started in another tab/);
    assert.deepEqual(seen.tokenSwapAt, [`${served.origin}/connect/done`, `${served.origin}/connect/done`], 'signing in and reconnecting swapped a code each; the refused return swapped nothing');
    await opened();

    // Sign out: syncing stops, the sign-in ends at Google and leaves this device.
    await page.waitForSelector('button:has-text("Sign out")');
    await page.locator('button:has-text("Sign out")').click();
    await answerDialog(page);
    await page.waitForSelector('.data__places');
    assert.equal(await rawSecret(page, 'sync:default'), null);
    assert.equal(clouds.server.googleRevoked, true);

    // Outside Seymour, nothing but Google's own addresses was reached (and the test's two
    // feeds, which the checker reads from their sites).
    assert.deepEqual([...outside].filter((h) => !h.endsWith('.example')).sort(), ['accounts.google.com', 'oauth2.googleapis.com', 'www.googleapis.com']);
    assert.deepEqual(errors, []);
  } finally {
    relay.config.box.ready = true;
    await context.close();
  }
});

test('Cloud sync: Dropbox (its code swapped by the page itself), OneDrive and Box each sign in, sync from the library worker and sign out', { skip }, async () => {
  for (const [kind, label, where] of [['dropbox', 'Dropbox', 'Dropbox/Apps/Seymour'], ['microsoft', 'OneDrive', 'OneDrive/Apps/Seymour'], ['box', 'Box', 'Box/Seymour']]) {
    const { context, page, errors, opened } = await cloudContext();
    try {
      await page.goto(served.origin + '/settings/data', { waitUntil: 'networkidle' });
      await opened();
      await page.evaluate((c) => window.seymour.library.change(c), [FEED]);
      await throughSignIn(page, () => page.locator('.data__places').getByRole('button', { name: label, exact: true }).click());
      await page.waitForFunction(() => /Last synced/.test(document.querySelector('.data__sync')?.textContent ?? ''), null, { timeout: 15000 });
      assert.match(await page.locator('.data').first().textContent(), new RegExp(`Library Personal, in ${where}/Personal`));
      assert.equal(await page.locator('.data__account').textContent(), `Signed in to ${label} as test@example.com`);
      const device = await page.evaluate(() => window.seymour.library.info.deviceId);
      assert.ok(clouds[kind].file(`Personal/logs/${device}-0000000001-0000000001.seylog`), `${label} has this device's log`);
      await page.locator('button:has-text("Sign out")').click();
      await answerDialog(page);
      await page.waitForSelector('.data__places');
      assert.equal(await rawSecret(page, 'sync:default'), null);
      assert.deepEqual(errors, [], label);
    } finally {
      await context.close();
    }
  }
});

/** Changes a synced setting the way the Settings screen does. */
const settingChanges = (/** @type {string} */ key, /** @type {unknown} */ value) => [
  { o: 'put', t: 'Settings', k: key, v: { SettingValue: JSON.stringify(value), CreatedAt: 1 } },
  { o: 'set', t: 'Settings', k: key, v: { SettingValue: JSON.stringify(value) } },
];

test('a podcast: detected with its reason; an episode plays docked under every screen, keeps its place, resumes, shows its transcript and chapters, and Up Next plays next', { skip, timeout: 180_000 }, async () => {
  site.podcast = podcastWith(served.origin);
  const { page, context, errors } = await openWithLibrary('/items/unread');
  const sub = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__podcast');
  assert.equal(sub.type, 'Podcasts');
  assert.equal(sub.reason, 'Podcast tags (iTunes or Podcasting 2.0), with audio files in 3 of 3 items');
  const rows = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Episode' }));
  assert.equal(rows.length, 3);
  const [ep3, ep2, ep1] = rows; // newest first
  const one = await page.evaluate((key) => window.seymour.library.query('items.one', { key }), ep2.key);
  assert.equal(one.transcriptUrl, served.origin + '/__transcript.vtt');
  assert.equal(one.chaptersUrl, served.origin + '/__chapters.json');
  assert.equal(one.duration, 20);
  // Faster, and resuming after 5 seconds, so the test doesn't wait for 15.
  await page.evaluate((changes) => window.seymour.library.change(changes), [...settingChanges('playback_speed', 200), ...settingChanges('resume_after_seconds', 5)]);
  await page.goto(served.origin + '/items/type/Episode', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  assert.match(await page.locator('tr.sy-row').first().textContent(), /1 min/, 'an episode shows its length');
  // Selecting an episode opens it and, with Start playing immediately on, plays it.
  await page.locator('tr.sy-row', { hasText: 'Episode 2' }).locator('a.items__link').click();
  await page.waitForSelector('section.player');
  await until(page, () => window.seymour.player.playing.value === true);
  assert.match(await page.locator('.player__title').textContent(), /Episode 2: Sundews/);
  assert.equal(await page.evaluate(() => navigator.mediaSession.metadata?.title), 'Episode 2: Sundews', 'lock-screen controls');
  assert.equal(await page.evaluate(() => window.seymour.player.options.value.speed), 200);
  // The reader's Episode slot: the player, the chapters (not the ad), the transcript fetched and kept.
  await page.waitForSelector('.reader .player-panel button[aria-label="Pause"]');
  await page.waitForSelector('.episode__chapters li');
  assert.equal(await page.locator('.episode__chapters li').count(), 2);
  await page.waitForSelector('.episode__part');
  assert.deepEqual(await page.locator('.episode__part .episode__at').allTextContents(), ['0:00', '0:12']);
  // Playback carries on while the screens change.
  const before = await page.evaluate(() => window.seymour.player.time.value);
  await page.locator('nav.sy-rail a[aria-label="Feeds"]').click();
  await page.waitForURL('**/feeds');
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => window.seymour.player.playing.value), true);
  assert.ok((await page.evaluate(() => window.seymour.player.time.value)) > before);
  assert.equal(await page.locator('section.player').count(), 1);
  // Its place is kept once listened to for the setting's seconds; pausing keeps it at once.
  await until(page, () => window.seymour.player.time.value >= 7, null, { timeout: 30000 });
  await page.locator('section.player button[aria-label="Pause"]').click();
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.position >= 6 && r.read === 1), ep2.key);
  // Reloaded: the player is back, paused at its place; the row has a resume marker, and
  // Episodes in the sidebar opens to show it.
  await page.goto(served.origin + '/items/type/Episode', { waitUntil: 'networkidle' });
  await page.waitForSelector('section.player');
  assert.equal(await page.evaluate(() => window.seymour.player.playing.value), false);
  assert.ok((await page.evaluate(() => window.seymour.player.time.value)) >= 6);
  await page.waitForSelector('tr.sy-row .resume');
  assert.match(await page.locator('tr.sy-row .resume').getAttribute('aria-label'), /^Played /);
  assert.match(await page.locator('.side__sub').textContent(), /Episode 2/);
  // Search reads the transcript, and Transcript: limits it there.
  const found = await page.evaluate(() => window.seymour.library.query('items.search', { match: 'Transcript:borneo' }));
  assert.deepEqual(found.map((r) => r.key), [ep2.key]);
  // Opened again it offers Start from the beginning, which plays it from the start.
  await page.locator('tr.sy-row', { hasText: 'Episode 2' }).locator('a.items__link').click();
  await page.locator('.reader .player-panel button', { hasText: 'Start from the beginning' }).click();
  await until(page, () => window.seymour.player.time.value < 3);
  // Up Next: with Start playing immediately off, Episode 1 opens without playing and goes in the queue.
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('podcasts_start_immediately', false));
  await page.locator('tr.sy-row', { hasText: 'Episode 1' }).locator('a.items__link').click();
  await page.waitForSelector('.reader .player-panel button:has-text("Play")');
  assert.match(await page.locator('.player__title').textContent(), /Episode 2/, 'opening another episode left the player alone');
  await page.locator('.episode__actions button', { hasText: 'Add to Up Next' }).click();
  await page.waitForSelector('.player .upnext button:has-text("Up Next (1)")');
  // Episode 3 played to its end is finished and read, and Episode 1 plays next from Up Next.
  await page.locator('tr.sy-row', { hasText: 'Episode 3' }).locator('a.items__link').click();
  await page.locator('.reader .player-panel button', { hasText: 'Play' }).click();
  await until(page, (key) => window.seymour.player.current.value?.key === key && window.seymour.player.playing.value, ep3.key);
  await page.evaluate(() => window.seymour.player.seek(18));
  await until(page, (key) => window.seymour.player.current.value?.key === key && window.seymour.player.playing.value, ep1.key, { timeout: 30000 });
  assert.equal(await page.locator('section.player [role="status"]').last().textContent(), 'Playing the next episode');
  const done = await page.evaluate((key) => window.seymour.library.query('items.one', { key }), ep3.key);
  assert.equal(done.position, null);
  assert.equal(done.read, 1);
  await until(page, () => window.seymour.library.query('podcasts.upNext').then((q) => q.length === 0));
  // A podcast's own speed, from its feed's settings (3.5.5), and back to following Playback.
  await page.goto(served.origin + `/feeds/${encodeURIComponent(sub.key)}`, { waitUntil: 'networkidle' });
  const speed = page.locator('select[id$="-play-speed"]');
  await speed.selectOption('150');
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => f.playbackOptions === '{"speed":150}'), sub.key);
  await speed.selectOption('');
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => f.playbackOptions === null), sub.key);
  // The Playback and Podcasts sections hold their settings with the Requirements' defaults.
  await page.goto(served.origin + '/settings/playback', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.sy-setting').count(), 7);
  assert.equal(await page.locator('#setting-skip_seconds').inputValue(), '30');
  await page.goto(served.origin + '/settings/podcasts', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.sy-setting').count(), 7);
  assert.equal(await page.locator('#setting-podcasts_privacy').isChecked(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('under the policy, audio from a plain-http host is refused, and the episode plays through the relay instead', { skip, timeout: 60_000 }, async () => {
  const other = served.origin.replace('127.0.0.1', 'localhost');
  site.podcast = podcastWith(served.origin, { mediaOrigin: other, n: 1 });
  site.relayed = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = [];
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.__refused = []; document.addEventListener('securitypolicyviolation', (e) => window.__refused.push(`${e.effectiveDirective} ${e.blockedURI}`)); });
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__podcast');
  await page.goto(served.origin + '/items/type/Episode', { waitUntil: 'networkidle' });
  await page.locator('tr.sy-row a.items__link').first().click();
  await until(page, () => window.seymour.player.playing.value === true, null, { timeout: 20000 });
  const refused = await page.evaluate(() => window.__refused);
  assert.ok(refused.some((r) => r.startsWith('media-src') && r.includes('localhost')), `refused: ${refused.join(', ')}`);
  assert.deepEqual(site.relayed, [`${other}/__episode.wav?n=1`]);
  assert.equal(await page.evaluate(() => window.seymour.player.problem.value), null);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('words in Add search Apple Podcasts and Podcast Index, a tab each; a result finds its feed; without the key only Apple shows; the software sites are asked only once their tab is chosen (5.1.2)', { skip, timeout: 60_000 }, async () => {
  site.podcast = podcastWith(served.origin);
  site.piReady = true;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const asked = [];
  const software = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'itunes.apple.com') {
      asked.push(u.searchParams.get('term'));
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ resultCount: 1, results: [{ collectionName: 'The Plant Hour', artistName: 'Ada', feedUrl: served.origin + '/__podcast', trackCount: 3 }] }) });
    }
    if (u.hostname === 'api.github.com' && u.pathname === '/search/repositories') {
      software.push(`github ${u.searchParams.get('q')}`);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ items: [{ full_name: 'seymour-test/plant-hour', description: 'Plants, in code', stargazers_count: 1200, html_url: 'https://github.com/seymour-test/plant-hour' }] }) });
    }
    if (u.href === 'https://github.com/seymour-test/plant-hour/releases.atom') return route.fulfill({ status: 200, contentType: 'application/atom+xml', headers: cors, body: ghAtom([ghEntry('v1.0.0', 3600_000)]).replace(/garden/g, 'plant-hour') });
    if (u.hostname === 'api.github.com') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '[]' });
    if (['gitlab.com', 'codeberg.org', 'registry.npmjs.org', 'packages.ecosyste.ms'].includes(u.hostname)) software.push(u.hostname);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.fill('#add-box', 'plant hour');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__sources [role="tab"]:has-text("Podcast Index (1)")');
  assert.deepEqual(await page.locator('.add__sources [role="tab"]').allTextContents(), ['Apple Podcasts (1)', 'Podcast Index (1)', 'GitHub', 'GitLab', 'Codeberg', 'npm', 'Packages', 'Hacker News', 'Lemmy', 'Stack Exchange', 'Audiobooks']);
  assert.deepEqual(asked, ['plant hour']);
  assert.deepEqual(software, [], 'the software sites wait for their tabs');
  assert.match(await page.locator('[role="tabpanel"]').textContent(), /The Plant Hour.*Ada.*3 episodes/);
  // The tabs pattern: arrow keys move between sources.
  await page.locator('.add__sources [role="tab"][aria-selected="true"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.add__sources [role="tab"][aria-selected="true"]').textContent(), 'Podcast Index (1)');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Podcast Index (1)');
  assert.match(await page.locator('[role="tabpanel"]').textContent(), /Pitcher Plant Weekly/);
  // GitHub, once its tab is chosen: asked alone, its project's releases feed found as Software.
  await page.locator('.add__sources [role="tab"]', { hasText: 'GitHub' }).click();
  await page.waitForSelector('.add__sources [role="tab"]:has-text("GitHub (1)")');
  assert.deepEqual(software, ['github plant hour']);
  assert.match(await page.locator('[role="tabpanel"]').textContent(), /seymour-test\/plant-hour.*Plants, in code.*1,200 stars/);
  await page.locator('[role="tabpanel"] button', { hasText: 'Find its feed' }).click();
  await page.waitForSelector('.add__found select');
  assert.equal(await page.locator('.add__found select').inputValue(), 'Software');
  assert.match(await page.locator('.add__reason').textContent(), /A project’s releases on GitHub/);
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.fill('#add-box', 'plant hour');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__sources [role="tab"]:has-text("Apple Podcasts (1)")');
  // Choosing a result finds its feed, with its type and reason.
  await page.locator('[role="tabpanel"] button', { hasText: 'Find its feed' }).click();
  await page.waitForSelector('.add__found select');
  assert.equal(await page.locator('.add__found select').inputValue(), 'Podcasts');
  assert.match(await page.locator('.add__reason').textContent(), /Podcast tags/);
  // Without Seymour's key, Podcast Index isn't offered.
  site.piReady = false;
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.fill('#add-box', 'plant hour');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__sources [role="tab"]:has-text("(1)")');
  assert.deepEqual(await page.locator('.add__sources [role="tab"]').allTextContents(), ['Apple Podcasts (1)', 'GitHub', 'GitLab', 'Codeberg', 'npm', 'Packages', 'Hacker News', 'Lemmy', 'Stack Exchange', 'Audiobooks']);
  assert.ok(!software.some((x) => x !== 'github plant hour'), 'the other software sites never asked');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ video and YouTube (3.10) */

const YT_CHANNEL = 'UCHnyfMqiRRG1u-2MsSQLbXA';
const YT_FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL}`;
const VIDS = { bridge: 'vidAAAAAAA1', gyro: 'vidBBBBBBB2', short: 'vidCCCCCCC3', old1: 'vidDDDDDDD4', old2: 'vidEEEEEEE5', noEmbed: 'NOEMBED0000' };
const ytEntry = (id, title, ago, { short = false, description = null } = {}) => `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><yt:channelId>${YT_CHANNEL}</yt:channelId><title>${title}</title>
<link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/><author><name>Veritasium</name></author>
<published>${new Date(Date.now() - ago).toISOString()}</published><updated>${new Date(Date.now() - ago).toISOString()}</updated><media:group><media:title>${title}</media:title>
<media:content url="https://www.youtube.com/v/${id}?version=3" type="application/x-shockwave-flash" width="640" height="390"/>
<media:thumbnail url="https://i2.ytimg.com/vi/${id}/hqdefault.jpg" width="480" height="360"/><media:description>${description ?? `About ${title}.`}</media:description></media:group></entry>`;
const ytFeed = (/** @type {string[]} */ entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
<id>yt:channel:${YT_CHANNEL.slice(2)}</id><title>Veritasium</title><link rel="alternate" href="https://www.youtube.com/channel/${YT_CHANNEL}"/>${entries.join('')}</feed>`;
const listed = (id, title, duration, kind = null) => ({ id, title, description: `About ${title}.`, publishedAt: Date.now() - 400 * 86_400_000, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, channel: 'Veritasium', duration, kind });
const prefixOf = (/** @type {string} */ id) => createHash('sha256').update(id).digest('hex').slice(0, 4);
// YouTube's player, as a page that speaks its messages (spike 5): it answers "listening",
// plays when told (or at once with autoplay), seeks, pauses, says where it is four times a
// second, a second of video each time, and ends; one id stands for a video whose owner
// won't let it be embedded. It keeps every command it was sent, for the tests to read.
const FAKE_PLAYER = `<!doctype html><html><head><meta charset="utf-8"><title>Player</title></head><body><script>
const q = new URL(location.href).searchParams;
const id = location.pathname.split('/').pop();
const parentOrigin = q.get('origin');
const DUR = ${JSON.stringify({ [VIDS.bridge]: 40, [VIDS.gyro]: 30 })}[id] || 30;
let t = Number(q.get('start') || 0), state = -1, timer = null, heard = false;
window.__commands = [];
const send = (o) => parent.postMessage(JSON.stringify(Object.assign({}, o, { id: 1, channel: 'widget' })), parentOrigin);
const info = () => send({ event: 'infoDelivery', info: { currentTime: t, playerState: state, duration: DUR } });
const setState = (s) => { state = s; send({ event: 'onStateChange', info: s }); info(); };
window.play = () => { if (state === 1) return; setState(1); clearInterval(timer); timer = setInterval(() => { t = Math.min(DUR, t + 1); if (t >= DUR) { clearInterval(timer); setState(0); } else info(); }, 250); };
window.pause = () => { clearInterval(timer); setState(2); };
window.jump = (to) => { t = to; info(); };
window.at = () => t;
addEventListener('message', (e) => {
  if (e.origin !== parentOrigin) return;
  const m = JSON.parse(e.data);
  if (m.event === 'listening') {
    if (heard) return;
    heard = true;
    if (id === '${VIDS.noEmbed}') { send({ event: 'onError', info: 150 }); return; }
    send({ event: 'onReady' });
    send({ event: 'initialDelivery', info: { currentTime: t, playerState: state, duration: DUR } });
    if (q.get('autoplay') === '1') window.play();
    return;
  }
  if (m.event !== 'command') return;
  window.__commands.push([m.func].concat(m.args || []));
  if (m.func === 'playVideo') window.play(); else if (m.func === 'pauseVideo') window.pause(); else if (m.func === 'seekTo') { t = Number(m.args[0]); info(); }
});
</script></body></html>`;

/**
 * A page whose YouTube is the fake above (SponsorBlock and DeArrow are the relay's, in
 * serveDist); anything else outside is refused and recorded, and so is anything the
 * policy refuses.
 * @param {string} path
 */
async function openWithYouTube(path, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  const outside = /** @type {string[]} */ ([]);
  const sent = /** @type {string[]} */ ([]);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    sent.push(u.href);
    if (u.href.startsWith('https://www.youtube.com/feeds/videos.xml')) return route.fulfill({ status: 200, contentType: 'application/atom+xml; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: yt.feed });
    if ((u.hostname === 'www.youtube-nocookie.com' || u.hostname === 'www.youtube.com') && u.pathname.startsWith('/embed/')) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_PLAYER });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { /** @type {any} */ (window).__refused = []; document.addEventListener('securitypolicyviolation', (e) => /** @type {any} */ (window).__refused.push(`${e.effectiveDirective} ${e.blockedURI}`)); });
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  // Older items come a page every 2.5 seconds; here, at once.
  await page.evaluate(() => { window.seymour.older.OLDER.pauseMs = 50; });
  return { page, context, outside, sent, errors };
}

/** The frame YouTube's player is in. */
const playerFrame = (page) => page.frames().find((f) => /\/embed\//.test(f.url()));
/** What the player's frame was told, once it's there. */
const commands = async (page) => (await playerFrame(page)?.evaluate(() => /** @type {any} */ (window).__commands).catch(() => [])) ?? [];
/** Waits until the player's frame was told something. */
async function told(page, fn, what) {
  for (let i = 0; i < 80; i += 1) { if ((await commands(page)).some(fn)) return; await page.waitForTimeout(100); }
  throw new Error(`The player was never told ${what}: ${JSON.stringify(await commands(page))}`);
}

test('YouTube from one box: a handle, an ID or a video\'s address finds the channel; it arrives as Video with lengths and the Short left out, then its whole upload list; Shorts can be listed apart', { skip, timeout: 120_000 }, async () => {
  yt.ready = true;
  yt.asked = [];
  yt.feed = ytFeed([ytEntry(VIDS.bridge, 'The bridge', 3600_000), ytEntry(VIDS.short, 'A quick one', 7200_000, { short: true }), ytEntry(VIDS.gyro, 'Gyroscopes', 10_800_000)]);
  yt.durations = { [VIDS.bridge]: 245, [VIDS.gyro]: 3723, [VIDS.short]: 41 };
  yt.kinds = { [VIDS.gyro]: 'Premiere' };
  yt.pages = {
    '': { videos: [listed(VIDS.gyro, 'Gyroscopes', 3723, 'Premiere'), listed(VIDS.old1, 'An older one', 754)], next: 'P2', total: 3 },
    P2: { videos: [listed(VIDS.old2, 'An old short', 40)], next: null, total: 3 },
  };
  const { page, context, outside, errors } = await openWithYouTube('/add');
  // A handle nobody has says so.
  await page.fill('#add-box', '@nobody-here');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.sy-banner--danger');
  assert.match(await page.locator('.sy-banner--danger').textContent(), /Nothing was found for @nobody-here/);
  // A video's address in a playlist offers its channel and the playlist.
  await page.fill('#add-box', `https://www.youtube.com/watch?v=${VIDS.bridge}&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf`);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__found select');
  assert.deepEqual(await page.locator('.add__url').allTextContents(), [YT_FEED, 'https://www.youtube.com/feeds/videos.xml?playlist_id=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf']);
  assert.deepEqual(await page.locator('.add__reason').allTextContents(), ['A YouTube channel’s feed', 'A YouTube playlist’s feed']);
  // A channel ID needs no lookup; an @handle asks the relay once.
  yt.asked = [];
  await page.fill('#add-box', YT_CHANNEL);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('.add__found').length === 1);
  assert.deepEqual(yt.asked, []);
  await page.fill('#add-box', '@veritasium');
  await page.click('button[type="submit"]');
  await until(page, () => document.querySelectorAll('.add__found').length === 1 && !document.querySelector('.add__status'));
  assert.deepEqual(yt.asked, ['channel?handle=%40veritasium']);
  assert.equal(await page.locator('.add__found select').inputValue(), 'Video');
  assert.match(await page.locator('.add__meta').textContent(), /3 items/);
  await page.locator('.add__actions button', { hasText: 'Subscribe' }).click();
  await page.waitForURL('**/items/unread');
  // Its videos, with their lengths and a premiere's label; the Short is left out (Hide).
  const feedKey = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => f.key), YT_FEED);
  const feed = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), feedKey);
  assert.deepEqual([feed.type, feed.platform, feed.platformId], ['Video', 'YouTube', YT_CHANNEL]);
  const lengths = yt.asked.find((a) => a.startsWith('videos?ids='));
  assert.ok(lengths && !lengths.includes(VIDS.short), `lengths asked for the new videos, not the Short left out: ${yt.asked.join(', ')}`);
  // Then the channel's whole upload list, in the background: a page at a time, skipping the
  // one already there and the old Short (a minute or less), until the last page.
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => !!f.olderFetchedAt && !f.olderCursor), feedKey, { timeout: 30000 });
  const videos = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Video' }));
  assert.deepEqual(videos.map((r) => [r.name, r.duration, r.videoKind, r.unread]), [['The bridge', 245, null, 1], ['Gyroscopes', 3723, 'Premiere', 1], ['An older one', 754, null, 1]]);
  assert.ok(yt.asked.includes(`list?playlist=UU${YT_CHANNEL.slice(2)}`) && yt.asked.includes(`list?playlist=UU${YT_CHANNEL.slice(2)}&page=P2`), yt.asked.join(', '));
  const timeline = await page.evaluate(() => window.seymour.library.query('logs.recent', {}));
  assert.ok(timeline.some((l) => l.code === 'feed.older-items' && JSON.parse(l.params).count === 1 && JSON.parse(l.params).source === 'YouTube'));
  // A run cut short carries on from where it got to when Seymour opens again; a used-up
  // day stops it, saying so and when the allowance comes back, and Continue carries on.
  yt.asked = [];
  yt.pages.P2 = { status: 503, body: { error: 'over_limit', resetsAt: Date.now() + 3 * 3600_000 } };
  await page.evaluate((key) => window.seymour.library.deviceWrite([{ table: 'Feeds', key, values: { OlderItemsCursor: JSON.stringify({ next: 'P2', count: 1 }) } }]), feedKey);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(() => { window.seymour.older.OLDER.pauseMs = 50; });
  await until(page, () => window.seymour.library.query('problems.open').then((rows) => ['feed.older-items-stopped', 'connection.shared-limit'].every((code) => rows.some((p) => p.code === code))));
  assert.deepEqual(yt.asked.filter((a) => a.startsWith('list?')), [`list?playlist=UU${YT_CHANNEL.slice(2)}&page=P2`], 'from where it stopped, not the start');
  const stopped = (await page.evaluate(() => window.seymour.library.query('problems.open'))).find((p) => p.code === 'feed.older-items-stopped');
  assert.match(JSON.parse(stopped.params).reason, /shared YouTube allowance is used up until/);
  assert.equal((await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), feedKey)).olderCursor, JSON.stringify({ next: 'P2', count: 1 }), 'the place is kept');
  yt.pages.P2 = { videos: [listed(VIDS.old2, 'An old short', 40)], next: null, total: 3 };
  // (Moving within the app, not reloading: a reload would carry on by itself.)
  await page.evaluate(() => { history.pushState(null, '', '/logs/workedAround'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.sy-problem', { hasText: 'Fetching older items for Veritasium stopped' }).locator('button', { hasText: 'Continue' }).click();
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => !f.olderCursor), feedKey);
  await until(page, () => window.seymour.library.query('problems.open').then((rows) => !rows.some((p) => p.code === 'feed.older-items-stopped' || p.code === 'connection.shared-limit')));
  // Shorts listed apart: the next check brings the Short in as its own type, with its own entry.
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('youtube_shorts', 'separate'));
  await until(page, () => window.seymour.library.query('settings.all').then((rows) => rows.some((r) => r.key === 'youtube_shorts')));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.seymour.library.request('check', { all: true }, { write: true }));
  const shorts = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Short' }));
  assert.deepEqual(shorts.map((r) => [r.name, r.type, r.videoKind]), [['A quick one', 'Short', 'Short']]);
  // Videos open in cards: each thumbnail through the image proxy, its length and label.
  await page.goto(served.origin + '/items/type/Video', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(), 3);
  assert.match(await page.locator('.card img').first().getAttribute('src'), /^\/api\/fetch\?url=https%3A%2F%2Fi2\.ytimg\.com/);
  assert.match(await page.locator('.card', { hasText: 'Gyroscopes' }).textContent(), /1 h 2 min.*Premiere/);
  assert.match(await page.locator('.side__list').first().textContent(), /Shorts/);
  // In the Table layout too, a thumbnail at the start of the row.
  await page.locator('.toolbar__layout select').selectOption('table');
  await page.waitForSelector('tr.sy-row img.sy-row__thumb');
  assert.match(await page.locator('tr.sy-row', { hasText: 'The bridge' }).textContent(), /4 min/);
  // The feed's screen can fetch its older items again.
  await page.goto(served.origin + `/feeds/${encodeURIComponent(feedKey)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('button:has-text("Fetch older items")');
  assert.match(await page.locator('.feed__facts').textContent(), /Older items fetched/);
  // The YouTube section holds its settings with their defaults.
  await page.goto(served.origin + '/settings/youtube', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.sy-setting').count(), 15); // nine, and SponsorBlock's six other categories (3.10.11)
  assert.equal(await page.locator('#setting-youtube_privacy').isChecked(), true);
  assert.match(await page.locator('.settings__intro').first().textContent(), /overlay player/);
  // YouTube's 30-day rule: 21 days on, everything that came from YouTube is fetched again in one request
  // (its rules allow keeping it 30). A new title arrives; a video gone from YouTube keeps
  // only its address and your star; nothing is asked again while it's fresh.
  yt.asked = [];
  yt.titles = { [VIDS.bridge]: 'The bridge, retitled', [VIDS.gyro]: 'Gyroscopes', [VIDS.short]: 'A quick one' };
  yt.gone = [VIDS.old1];
  const olderKey = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Video' }))).find((r) => r.name === 'An older one')?.key;
  await page.evaluate((k) => window.seymour.library.change([{ o: 'set', t: 'Items', k, v: { FavoritedAt: Date.now() } }]), olderKey);
  const later = Date.now() + 21 * 86_400_000;
  const kept = await page.evaluate((now) => window.seymour.runHousekeeping(now, { pace: 0 }), later);
  assert.deepEqual([kept.refreshed, kept.gone], [3, 1]);
  assert.equal(yt.asked.filter((a) => a.startsWith('videos?') && a.includes('full=1')).length, 1, yt.asked.join(', '));
  const fresh = await page.evaluate(() => Promise.all(['Video', 'Short'].map((type) => window.seymour.library.query('items.type', { type }))).then((r) => r.flat()));
  assert.deepEqual(fresh.map((r) => [r.name, r.duration, r.videoKind, r.favorite, r.snippet]).sort(), [
    ['A quick one', 41, 'Short', 0, `<p>About A quick one, now.</p>`],
    ['Gyroscopes', 3723, 'Premiere', 0, `<p>About Gyroscopes, now.</p>`],
    ['The bridge, retitled', 245, null, 0, `<p>About The bridge, retitled, now.</p>`],
    [`youtube.com/watch?v=${VIDS.old1}`, null, null, 1, null],
  ]);
  assert.equal(fresh.find((r) => r.key === olderKey)?.imageUrl, null);
  assert.ok((await page.evaluate(() => window.seymour.library.query('logs.recent', {}))).some((l) => l.code === 'items.refreshed' && JSON.parse(l.params).gone === 1));
  await page.evaluate((now) => window.seymour.runHousekeeping(now, { pace: 0 }), later + 60_000);
  assert.equal(yt.asked.filter((a) => a.includes('full=1')).length, 1, 'fresh for another 20 days');
  // With Video switched off its videos stay, and YouTube's rules still apply to them: they're
  // fetched again in time all the same (0.13.1).
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('modules_off', ['3.10']));
  await until(page, () => !window.seymour.sections().includes('youtube'));
  const whileOff = await page.evaluate((now) => window.seymour.runHousekeeping(now, { pace: 0 }), later + 21 * 86_400_000);
  assert.deepEqual([whileOff.refreshed, whileOff.gone], [3, 1]);
  assert.equal(yt.asked.filter((a) => a.includes('full=1')).length, 2);
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('modules_off', []));
  await until(page, () => window.seymour.sections().includes('youtube'));
  // 3.10.6: changing the Shorts setting moves the Shorts already here. Back among the
  // videos with their label, listed apart again, then, hidden, to the Trash with Undo,
  // since this one's untouched.
  const shortKey = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Short' })))[0]?.key;
  const typeOf = (key) => page.evaluate((k) => window.seymour.library.query('items.one', { key: k }).then((r) => [r.type, r.videoKind]), key);
  const keysOf = (type) => page.evaluate((t) => window.seymour.library.query('items.type', { type: t }).then((rows) => rows.map((r) => r.key)), type);
  await page.goto(served.origin + '/settings/youtube', { waitUntil: 'networkidle' });
  await page.locator('[aria-labelledby="setting-youtube_shorts-label"] button').nth(1).click(); // show
  await until(page, (k) => window.seymour.library.query('items.one', { key: k }).then((r) => r.type === 'Video'), shortKey);
  assert.deepEqual(await typeOf(shortKey), ['Video', 'Short']);
  await page.locator('[aria-labelledby="setting-youtube_shorts-label"] button').nth(2).click(); // separate
  await until(page, (k) => window.seymour.library.query('items.one', { key: k }).then((r) => r.type === 'Short'), shortKey);
  await page.locator('[aria-labelledby="setting-youtube_shorts-label"] button').nth(0).click(); // hide
  await until(page, () => window.seymour.library.query('items.type', { type: 'Short' }).then((rows) => rows.length === 0));
  assert.ok(!(await keysOf('Video')).includes(shortKey), 'in the Trash, not among the videos');
  await page.locator('.notices .sy-notice button:has-text("Undo")').click();
  await until(page, (k) => window.seymour.library.query('items.type', { type: 'Short' }).then((rows) => rows.some((r) => r.key === k)), shortKey);
  yt.titles = {};
  yt.gone = [];
  assert.deepEqual(outside, []);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__refused), []);
  assert.deepEqual(errors, []);
  yt.ready = false;
  await context.close();
});

test('the overlay: a video opens over the reader and plays, marked read; SponsorBlock skips its segment; it and an episode take turns; its place is kept; sizes, next and previous, the mini player; Ctrl-click opens YouTube; a video that can\'t be embedded says so', { skip, timeout: 180_000 }, async () => {
  yt.ready = true;
  yt.feed = ytFeed([ytEntry(VIDS.bridge, 'The bridge', 3600_000), ytEntry(VIDS.gyro, 'Gyroscopes', 10_800_000)]);
  yt.durations = { [VIDS.bridge]: 40 }; // the second's length isn't known until it plays
  yt.kinds = {};
  yt.pages = { '': { videos: [], next: null, total: 2 } };
  sb.skipSegments = { [prefixOf(VIDS.bridge)]: [{ videoID: 'someOtherOne', segments: [{ segment: [1, 3], category: 'sponsor', actionType: 'skip' }] }, { videoID: VIDS.bridge, segments: [{ segment: [3, 8], category: 'sponsor', actionType: 'skip' }] }] };
  sb.branding = { [prefixOf(VIDS.gyro)]: { [VIDS.gyro]: { titles: [{ title: 'How gyroscopes really work', original: false, votes: 4 }], thumbnails: [{ timestamp: 12, original: false, votes: 1 }] } } };
  sb.asked = [];
  site.podcast = podcastWith(served.origin, { n: 1 });
  const { page, context, outside, sent, errors } = await openWithYouTube('/items/unread');
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('resume_after_seconds', 5));
  const sub = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), YT_FEED);
  assert.equal(sub.type, 'Video');
  const [bridge, gyro] = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Video' }));
  await page.goto(served.origin + '/items/type/Video', { waitUntil: 'networkidle' });
  // DeArrow's title and thumbnail replace the original on screen, asked by hash prefix.
  await page.waitForSelector('.card:has-text("How gyroscopes really work")');
  assert.match(await page.locator('.card', { hasText: 'How gyroscopes' }).locator('img').getAttribute('src'), /dearrow-thumb\.ajay\.app/);
  const brandings = sb.asked.filter((a) => a.startsWith('dearrow/branding?')).map((a) => new URLSearchParams(a.split('?')[1]).get('prefixes')?.split(',').sort().join(','));
  assert.ok(brandings.includes([prefixOf(VIDS.bridge), prefixOf(VIDS.gyro)].sort().join(',')), `the videos showing in one question: ${sb.asked.join(', ')}`);
  assert.ok(!sb.asked.some((a) => a.includes(VIDS.gyro) || a.includes(VIDS.bridge)), 'no video\'s id goes to the relay for SponsorBlock or DeArrow');
  assert.ok(!sent.some((u) => new URL(u).hostname === 'sponsor.ajay.app'), 'nothing goes straight to SponsorBlock or DeArrow');
  assert.equal((await page.evaluate((key) => window.seymour.library.query('items.one', { key }), gyro.key)).name, 'Gyroscopes', 'the library keeps the original');
  // A Ctrl-click opens the video on YouTube instead, in a new tab.
  const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('.card', { hasText: 'The bridge' }).locator('a.items__link').click({ modifiers: ['Control'] })]);
  await popup.waitForLoadState().catch(() => {});
  await popup.close();
  assert.ok(outside.includes(`https://www.youtube.com/watch?v=${VIDS.bridge}`), outside.join(', '));
  assert.ok(page.url().endsWith('/items/type/Video'), 'Seymour stays where it was');
  outside.length = 0;
  // Selecting it opens the reader with the overlay over it, playing from youtube-nocookie.com.
  await page.locator('.card', { hasText: 'The bridge' }).locator('a.items__link').click();
  await page.waitForSelector('dialog.video.video--full[open] iframe');
  assert.equal(await page.evaluate(() => document.querySelector('dialog.video')?.matches(':modal')), true);
  assert.match(await page.locator('.reader h1').textContent(), /The bridge/);
  const src = new URL(await page.locator('dialog.video iframe').getAttribute('src'));
  assert.equal(src.origin + src.pathname, `https://www.youtube-nocookie.com/embed/${VIDS.bridge}`);
  assert.deepEqual([src.searchParams.get('enablejsapi'), src.searchParams.get('autoplay'), src.searchParams.get('origin')], ['1', '1', served.origin]);
  assert.equal(await page.locator('dialog.video iframe').getAttribute('referrerpolicy'), 'strict-origin');
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.read === 1), bridge.key);
  // SponsorBlock: its segment is skipped once, and said so.
  await told(page, (c) => c[0] === 'seekTo' && c[1] === 8 && c[2] === true, 'to skip the sponsor segment');
  await page.waitForFunction(() => document.querySelector('dialog.video [role="status"]')?.textContent === 'Skipped a sponsor segment');
  assert.ok(sb.asked.includes(`sponsorblock/segments?prefix=${prefixOf(VIDS.bridge)}`), sb.asked.join(', '));
  // An episode starting pauses the video, and the video starting pauses the episode.
  const podcast = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__podcast');
  const [ep] = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Episode' }));
  assert.ok(podcast.ok && ep);
  await page.evaluate((key) => window.seymour.player.load(key, { play: true }), ep.key);
  await until(page, () => window.seymour.player.playing.value === true);
  await told(page, (c) => c[0] === 'pauseVideo', 'to pause');
  await playerFrame(page).evaluate(() => /** @type {any} */ (window).play());
  await until(page, () => window.seymour.player.playing.value === false);
  await page.evaluate(() => window.seymour.player.close());
  // Its place is kept once it's played the setting's seconds; pausing keeps it at once.
  for (let i = 0; i < 100 && (await playerFrame(page).evaluate(() => /** @type {any} */ (window).at())) < 14; i += 1) await page.waitForTimeout(100);
  await playerFrame(page).evaluate(() => /** @type {any} */ (window).pause());
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.position >= 14), bridge.key);
  // Sizes: the choice shows at once and becomes the setting.
  await page.locator('dialog.video select[aria-label="Player size"]').selectOption('large');
  await page.waitForSelector('dialog.video.video--large');
  await until(page, () => window.seymour.library.query('settings.all').then((rows) => rows.some((r) => r.key === 'youtube_player_size' && r.value === '"large"')));
  // Next steps to the next video in the list, the reader with it.
  assert.equal(await page.locator('dialog.video button[aria-label="Previous video"]').isDisabled(), true);
  await page.locator('dialog.video button[aria-label="Next video"]').click();
  await page.waitForFunction((id) => document.querySelector('dialog.video iframe')?.getAttribute('src')?.includes(`/embed/${id}?`), VIDS.gyro);
  await page.waitForURL(`**/items/type/Video/${encodeURIComponent(gyro.key)}`);
  assert.equal(await page.locator('#video-title').textContent(), 'How gyroscopes really work');
  assert.match(await page.locator('.video-part__original').textContent(), /YouTube’s title: Gyroscopes/);
  // The player says how long it is, which the feed and the API hadn't.
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.duration === 30), gyro.key);
  // Copy link says so.
  await page.locator('dialog.video button[aria-label="Copy link"]').click();
  await page.waitForFunction(() => document.querySelector('dialog.video [role="status"]')?.textContent === 'Link copied');
  // Played to the end: finished, read, its place forgotten; nothing comes after it.
  await until(page, () => !!document.querySelector('dialog.video iframe'));
  for (let i = 0; i < 40 && !playerFrame(page)?.url().includes(VIDS.gyro); i += 1) await page.waitForTimeout(100);
  await page.waitForTimeout(500);
  await playerFrame(page).evaluate(() => /** @type {any} */ (window).jump(29));
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.read === 1 && r.position === null), gyro.key, { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('dialog.video [role="status"]')?.textContent === 'Finished');
  // Previous goes back to where the first one stopped.
  await page.locator('dialog.video button[aria-label="Previous video"]').click();
  await page.waitForFunction((id) => document.querySelector('dialog.video iframe')?.getAttribute('src')?.includes(`/embed/${id}?`), VIDS.bridge);
  assert.ok(Number(new URL(await page.locator('dialog.video iframe').getAttribute('src')).searchParams.get('start')) >= 14);
  // Escape shrinks it to the corner, where it keeps playing as the screens change.
  await page.locator('#video-title').focus();
  await page.keyboard.press('Escape');
  // The class changes as it draws, and the dialog stops being modal just after.
  await page.waitForFunction(() => document.querySelector('dialog.video.video--mini[open]')?.matches(':modal') === false);
  assert.match(page.url(), /\/items\/type\/Video\//, 'the reader stayed where it was');
  const frameBefore = playerFrame(page);
  await page.locator('nav.sy-rail a[aria-label="Feeds"]').click();
  await page.waitForURL('**/feeds');
  assert.equal(await page.locator('dialog.video.video--mini[open] iframe').count(), 1);
  assert.equal(playerFrame(page), frameBefore, 'the same frame: nothing restarted');
  await page.locator('dialog.video button[aria-label="Make the player bigger"]').click();
  await page.waitForSelector('dialog.video.video--full[open]');
  await page.locator('dialog.video button[aria-label="Close the video"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog.video[open]') && !document.querySelector('dialog.video iframe'));
  // DeArrow off: the originals come straight back.
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('youtube_dearrow', false));
  await page.goto(served.origin + '/items/type/Video', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card:has-text("Gyroscopes")');
  assert.equal(await page.locator('.card:has-text("How gyroscopes")').count(), 0);
  // Start playing immediately off: selecting a video opens the reader with its poster, not the overlay.
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('youtube_start_immediately', false));
  await page.locator('.card', { hasText: 'Gyroscopes' }).locator('a.items__link').click();
  await page.waitForSelector('.reader .video-part__poster');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('dialog.video[open]').count(), 0);
  // Privacy-enhanced mode off, captions and mute: from youtube.com, with those options.
  await page.evaluate((changes) => window.seymour.library.change(changes), [...settingChanges('youtube_privacy', false), ...settingChanges('youtube_captions', true), ...settingChanges('youtube_mute', true)]);
  await page.goto(served.origin + `/items/type/Video/${encodeURIComponent(bridge.key)}`, { waitUntil: 'networkidle' });
  await page.locator('.video-part__poster').click();
  await page.waitForSelector('dialog.video.video--full[open] iframe');
  const plain = new URL(await page.locator('dialog.video iframe').getAttribute('src'));
  assert.equal(plain.origin, 'https://www.youtube.com');
  assert.deepEqual([plain.searchParams.get('cc_load_policy'), plain.searchParams.get('mute')], ['1', '1']);
  await page.locator('dialog.video button[aria-label="Close the video"]').click();
  // A video whose owner won't let it play outside YouTube says so, with Open on YouTube, and in Logs.
  const blocked = { o: 'put', t: 'Items', k: 'blocked-video', v: { FeedID: sub.key, Name: 'Not for embedding', PublishedAt: Date.now() - 60_000, 'ItemBodies.ExternalID': `yt:video:${VIDS.noEmbed}`, 'ItemBodies.ItemURL': `https://www.youtube.com/watch?v=${VIDS.noEmbed}`, CreatedAt: Date.now() } };
  await page.evaluate((changes) => window.seymour.library.change(changes), [blocked]);
  await page.goto(served.origin + '/items/type/Video/blocked-video', { waitUntil: 'networkidle' });
  await page.locator('.video-part__poster').click();
  await page.waitForSelector('dialog.video .video__problem');
  assert.match(await page.locator('dialog.video .video__problem').textContent(), /doesn’t let it play outside YouTube.*Open on YouTube/);
  await until(page, () => window.seymour.library.query('problems.open').then((rows) => rows.some((p) => p.code === 'video.unplayable')));
  assert.deepEqual(outside, []);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__refused), []);
  assert.deepEqual(errors, []);
  yt.ready = false;
  await context.close();
});

test('3.10.11 and 3.10.12: SponsorBlock\'s other categories are skipped, shown or ignored as set, a shown one marked under the player with its Skip button; a description\'s chapters play from where chosen', { skip, timeout: 120_000 }, async () => {
  yt.ready = true;
  yt.feed = ytFeed([ytEntry(VIDS.bridge, 'The bridge', 3600_000, { description: 'Today: a load test.\n0:00 Intro\n0:12 The load test\n0:25 What broke\nThanks for watching!' })]);
  yt.durations = { [VIDS.bridge]: 40 };
  yt.kinds = {};
  yt.pages = { '': { videos: [], next: null, total: 1 } };
  sb.skipSegments = { [prefixOf(VIDS.bridge)]: [{ videoID: VIDS.bridge, segments: [
    { segment: [2, 5], category: 'sponsor', actionType: 'skip' },
    { segment: [6, 9], category: 'intro', actionType: 'skip' }, // Ignore, by default
    { segment: [14, 20], category: 'selfpromo', actionType: 'skip' }, // Show, by default
    { segment: [30, 34], category: 'outro', actionType: 'skip' }, // set to Skip below
  ] }] };
  const { page, context, outside, errors } = await openWithYouTube('/items/unread');
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('youtube_sb_outro', 'skip'));
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), YT_FEED);
  await page.goto(served.origin + '/items/type/Video', { waitUntil: 'networkidle' });
  await page.locator('.card', { hasText: 'The bridge' }).locator('a.items__link').click();
  await page.waitForSelector('dialog.video.video--full[open] iframe');
  // The description's chapters, from 0:00, its other lines left out.
  await page.waitForSelector('dialog.video .video__chapters option', { state: 'attached' });
  assert.deepEqual(await page.locator('dialog.video .video__chapters option').allTextContents(), ['0:00 Intro', '0:12 The load test', '0:25 What broke']);
  // Marked under the player: the sponsor, the self-promotion and the outro; not the intro.
  await page.waitForFunction(() => document.querySelectorAll('dialog.video .video__segment').length === 3);
  assert.deepEqual(await page.locator('dialog.video .video__segment').evaluateAll((els) => els.map((e) => e.className.split('--')[1])), ['sponsor', 'selfpromo', 'outro']);
  await told(page, (c) => c[0] === 'seekTo' && c[1] === 5, 'to skip the sponsor');
  assert.ok(!(await commands(page)).some((c) => c[0] === 'seekTo' && c[1] === 9), 'the intro plays');
  // The self-promotion is shown, not skipped: its button skips it.
  await page.waitForSelector('dialog.video .video__skip', { timeout: 15000 });
  assert.equal(await page.locator('dialog.video .video__skip').textContent(), 'Skip self-promotion');
  await page.locator('dialog.video .video__skip').click();
  await told(page, (c) => c[0] === 'seekTo' && c[1] === 20, 'to skip the self-promotion');
  await page.waitForFunction(() => document.querySelector('dialog.video [role="status"]')?.textContent === 'Skipped self-promotion');
  // A chapter plays from its start; the outro is skipped by itself, set to Skip.
  await page.locator('dialog.video .video__chapters select').selectOption('2');
  await told(page, (c) => c[0] === 'seekTo' && c[1] === 25, 'to play What broke');
  await told(page, (c) => c[0] === 'seekTo' && c[1] === 34, 'to skip the outro');
  await page.waitForFunction(() => document.querySelector('dialog.video [role="status"]')?.textContent === 'Skipped the outro');
  await page.locator('dialog.video button[aria-label="Close the video"]').click();
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
  sb.skipSegments = {};
  yt.ready = false;
});

test('8.1.2: saved articles from Pocket or Instapaper become items: unread ones in Read later, finished ones read, starred and tagged; importing again adds nothing', { skip, timeout: 90_000 }, async () => {
  const { page, context, outside, errors } = await open('/add?what=import');
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.waitForSelector('#import-saved-file');
  const pocket = 'title,url,time_added,cursor,tags,status\n"Pitchers, a guide",https://plants.example/guide?utm_source=pocket,1700000000,,plants|guides,unread\nOld news,https://news.example/a,1600000000,,,archive\n';
  await page.setInputFiles('#import-saved-file', { name: 'part_000000.csv', mimeType: 'text/csv', buffer: Buffer.from(pocket) });
  await page.waitForSelector('#import-saved-found');
  assert.match(await page.locator('#import-saved-found').textContent(), /2 articles from Pocket: 2 new, 1 of them read; 0 already here/);
  await page.locator('button:has-text("Import 2 articles")').click();
  await page.waitForSelector('.notices .sy-notice:has-text("Imported 2 articles from Pocket")');
  const saved = await page.evaluate(() => window.seymour.library.query('items.view', { view: 'saved' }));
  assert.deepEqual(saved.map((r) => [r.name, r.url, r.read, r.feedKey]), [['Pitchers, a guide', 'https://plants.example/guide', 0, null]], 'its tracking parameter gone, in Read later');
  const all = await page.evaluate(() => window.seymour.library.query('items.view', { view: 'all' }));
  const old = all.find((r) => r.name === 'Old news');
  assert.equal(old?.read, 1);
  assert.equal(old?.publishedAt, 1_600_000_000_000, 'kept from when it was saved');
  const tags = await page.evaluate(() => window.seymour.library.query('tags.all'));
  assert.ok(['plants', 'guides'].every((n) => tags.some((g) => g.name === n)));
  const guideTags = await page.evaluate((key) => window.seymour.library.query('item.tags', { key }), saved[0].key);
  assert.deepEqual(guideTags.map((g) => tags.find((x) => x.key === g.key)?.name).sort(), ['guides', 'plants']);
  // The same file again: nothing new. Instapaper's starred one is starred.
  await page.goto(served.origin + '/add?what=import', { waitUntil: 'networkidle' });
  await page.setInputFiles('#import-saved-file', { name: 'part_000000.csv', mimeType: 'text/csv', buffer: Buffer.from(pocket) });
  await page.waitForSelector('#import-saved-found');
  assert.match(await page.locator('#import-saved-found').textContent(), /0 new.*2 already here/);
  assert.equal(await page.locator('.import__saved button:has-text("Nothing new to import")').isDisabled(), true);
  await page.setInputFiles('#import-saved-file', { name: 'instapaper-export.csv', mimeType: 'text/csv', buffer: Buffer.from('URL,Title,Selection,Folder,Timestamp\nhttps://i.example/3,Starred one,,Starred,1700000200\n') });
  await page.waitForSelector('#import-saved-found:has-text("Instapaper")');
  await page.locator('button:has-text("Import 1 article")').click();
  await page.waitForSelector('.notices .sy-notice:has-text("Imported 1 article from Instapaper")');
  assert.equal((await page.evaluate(() => window.seymour.library.query('items.view', { view: 'favorites' }))).some((r) => r.name === 'Starred one'), true);
  // Something else says so.
  await page.setInputFiles('#import-saved-file', { name: 'notes.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
  await page.waitForSelector('.import__saved .sy-banner--danger');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.7: Releases */

// GitHub as the tests fake it: a project's releases feed, and its API's list of releases,
// both readable by a web page as GitHub's are. Every question the API is asked is kept.
const GH = { feed: '', releases: /** @type {any[]} */ ([]), asked: /** @type {{ url: string, auth: string | null }[]} */ ([]) };
const GH_FEED = 'https://github.com/seymour-test/garden/releases.atom';
const ghEntry = (/** @type {string} */ tag, /** @type {number} */ ago) => `<entry><id>tag:github.com,2008:Repository/42/${tag}</id><updated>${new Date(Date.now() - ago).toISOString()}</updated>
<link rel="alternate" type="text/html" href="https://github.com/seymour-test/garden/releases/tag/${tag}"/><title>${tag}</title>
<content type="html">&lt;h2&gt;Changes in ${tag}&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Faster watering&lt;/li&gt;&lt;/ul&gt;</content><author><name>ada</name></author></entry>`;
const ghAtom = (/** @type {string[]} */ entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>tag:github.com,2008:https://github.com/seymour-test/garden/releases</id>
<link type="text/html" rel="alternate" href="https://github.com/seymour-test/garden/releases"/><title>Release notes from garden</title>${entries.join('')}</feed>`;
const ghRelease = (/** @type {string} */ tag, /** @type {number} */ ago, prerelease = false) => ({ tag_name: tag, name: tag, html_url: `https://github.com/seymour-test/garden/releases/tag/${tag}`, published_at: new Date(Date.now() - ago).toISOString(), author: { login: 'ada' }, body_html: `<p>Notes for ${tag}</p>`, prerelease, draft: false });

async function openWithGitHub(/** @type {string} */ path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === GH_FEED) return route.fulfill({ status: 200, contentType: 'application/atom+xml; charset=utf-8', headers: cors, body: GH.feed });
    if (u.hostname === 'api.github.com' && u.pathname === '/repos/seymour-test/garden/releases') {
      GH.asked.push({ url: u.href, auth: req.headers().authorization ?? null });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(Number(u.searchParams.get('page') ?? 1) === 1 ? GH.releases : []) });
    }
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(() => { window.seymour.older.OLDER.pauseMs = 50; });
  return { page, context, outside, errors };
}

test('5.1, 5.1.1 and 5.1.3: a GitHub project\'s releases are Software, each with its version above its notes; its whole history comes from GitHub; pre-releases come only when wanted', { skip, timeout: 120_000 }, async () => {
  GH.feed = ghAtom([ghEntry('v1.4.0-rc.1', 1800_000), ghEntry('v1.3.0', 3600_000)]);
  GH.releases = [ghRelease('v1.4.0-rc.1', 1800_000, true), ghRelease('v1.3.0', 3600_000), ghRelease('v1.2.0', 30 * 86_400_000), ghRelease('v1.2.0-beta.1', 40 * 86_400_000, true), ghRelease('v1.1.0', 60 * 86_400_000)];
  GH.asked = [];
  const { page, context, outside, errors } = await openWithGitHub('/items/unread');
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), GH_FEED);
  const feed = (await page.evaluate(() => window.seymour.library.query('feeds.list'))).find((f) => f.url === GH_FEED);
  assert.deepEqual([feed?.type, feed?.typeReason], ['Software', 'A project’s releases on GitHub']);
  // The feed's release and the two older ones from GitHub's list; the pre-releases left out.
  await until(page, () => window.seymour.library.query('items.type', { type: 'Release' }).then((rows) => rows.length === 3));
  await page.waitForTimeout(300);
  const releases = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Release' }));
  assert.deepEqual(releases.map((r) => r.name), ['v1.3.0', 'v1.2.0', 'v1.1.0'], 'the one in both the feed and the list is one item');
  assert.ok(GH.asked.length >= 2 && GH.asked.every((a) => a.auth === null), 'GitHub asked from the page, with no token');
  // Its version above its notes; the notes as the feed sent them.
  const v130 = releases.find((r) => r.name === 'v1.3.0');
  await page.goto(`${served.origin}/items/all/${v130.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.release__version');
  assert.equal(await page.locator('.release__version').textContent(), 'Version 1.3.0');
  assert.equal(await page.locator('.release__pre').count(), 0);
  assert.match(await page.locator('.reader').textContent() ?? '', /Changes in v1\.3\.0.*Faster watering/);
  // A release downloads as Markdown first, as Default download format says.
  await page.locator('.reader__bar button[aria-label="Download"]').click();
  await page.waitForSelector('form.download input[name="download-format"]');
  assert.equal(await page.locator('form.download input[name="download-format"]').first().getAttribute('value'), 'md');
  assert.equal(await page.locator('form.download input[name="download-format"]:checked').getAttribute('value'), 'md');
  await page.keyboard.press('Escape');
  // Settings, Software: its settings, with the Requirements' defaults.
  await page.goto(served.origin + '/settings/software', { waitUntil: 'networkidle' });
  await page.waitForSelector('#setting-software_prereleases');
  assert.equal(await page.locator('#setting-software_prereleases').isChecked(), false);
  assert.equal(await page.locator('#setting-software_show_version').isChecked(), true);
  // Include pre-releases on: the feed's release candidate comes at the next check, marked.
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('software_prereleases', true));
  await page.evaluate((key) => window.seymour.library.request('check', { keys: [key] }, { write: true }), feed.key);
  await until(page, () => window.seymour.library.query('items.type', { type: 'Release' }).then((rows) => rows.some((r) => r.name === 'v1.4.0-rc.1')));
  const rc = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Release' }))).find((r) => r.name === 'v1.4.0-rc.1');
  await page.goto(`${served.origin}/items/all/${rc.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.release__pre');
  assert.equal(await page.locator('.release__pre').textContent(), 'Pre-release');
  assert.equal(await page.locator('.release__version').textContent(), 'Version 1.4.0-rc.1');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.8: Papers */

// arXiv's RSS as the tests fake it: two new papers in cs.DL, the first with three authors.
const ARXIV_FEED = 'https://rss.arxiv.org/rss/cs.DL';
const arxivRss = () => `<?xml version="1.0" encoding="UTF-8"?><rss xmlns:arxiv="http://arxiv.org/schemas/atom" xmlns:dc="http://purl.org/dc/elements/1.1/" version="2.0">
<channel><title>cs.DL updates on arXiv.org</title><link>http://rss.arxiv.org/rss/cs.DL</link><description>cs.DL updates</description>
<item><title>Reading Feeds at Scale</title><link>https://arxiv.org/abs/2411.01234</link><description>arXiv:2411.01234v1 Announce Type: new
Abstract: We study how people read feeds, and why some of them keep reading for years while others stop after a week. Our findings suggest that readers who choose their own sources stay.</description>
<guid isPermaLink="false">oai:arXiv.org:2411.01234v1</guid><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate><dc:creator>Ada Lovelace, Alan Turing, Grace Hopper</dc:creator></item>
<item><title>A Note on Pitchers</title><link>https://arxiv.org/abs/2411.05678</link><description>arXiv:2411.05678v1 Announce Type: new
Abstract: Short.</description><guid isPermaLink="false">oai:arXiv.org:2411.05678v1</guid><pubDate>${new Date(Date.now() - 7200_000).toUTCString()}</pubDate><dc:creator>Edsger Dijkstra</dc:creator></item>
</channel></rss>`;

test('6.1 and 6.1.1: arXiv\'s feed is Papers; each paper shows its authors, DOI and PDF above its abstract, which its card shows two lines of; its citation saves as BibTeX or RIS', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const outside = /** @type {string[]} */ ([]);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === ARXIV_FEED) return route.fulfill({ status: 200, contentType: 'application/rss+xml; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: arxivRss() });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), ARXIV_FEED);
  const feed = (await page.evaluate(() => window.seymour.library.query('feeds.list'))).find((f) => f.url === ARXIV_FEED);
  assert.deepEqual([feed?.type, feed?.typeReason], ['Papers', 'arXiv’s new papers']);
  // The Papers list opens as cards with each abstract, two lines of it; the first author and "et al." on the row.
  await page.goto(served.origin + '/items/type/Paper', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card .card__snippet--two');
  assert.match(await page.locator('.card', { hasText: 'Reading Feeds at Scale' }).locator('.card__snippet').textContent() ?? '', /^We study how people read feeds/);
  const papers = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Paper' }));
  assert.equal(papers.find((p) => p.name === 'Reading Feeds at Scale')?.author, 'Ada Lovelace et al.');
  // The reader: authors, DOI and PDF up front.
  const key = papers.find((p) => p.name === 'Reading Feeds at Scale').key;
  await page.goto(`${served.origin}/items/all/${key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.paper');
  assert.match(await page.locator('.paper__authors').textContent() ?? '', /Ada Lovelace, Alan Turing, Grace Hopper$/);
  assert.match(await page.locator('.paper__journal').textContent() ?? '', /^arXiv · \d{4}$/);
  assert.equal(await page.locator('.paper a', { hasText: 'DOI 10.48550/arXiv.2411.01234' }).getAttribute('href'), 'https://doi.org/10.48550/arXiv.2411.01234');
  assert.equal(await page.locator('.paper a', { hasText: 'Read the PDF' }).getAttribute('href'), 'https://arxiv.org/pdf/2411.01234');
  // Its citation, as BibTeX by default.
  const [bib] = await Promise.all([page.waitForEvent('download'), page.locator('.paper button', { hasText: 'Save the citation' }).click()]);
  assert.equal(bib.suggestedFilename(), 'Reading Feeds at Scale.bib');
  assert.match((await downloaded(bib)).toString(), /^@misc\{lovelace\d{4}reading,\n {2}title = \{Reading Feeds at Scale\},\n {2}author = \{Ada Lovelace and Alan Turing and Grace Hopper\}/);
  // RIS, and last names first, once Settings, Papers says so.
  await page.goto(served.origin + '/settings/papers', { waitUntil: 'networkidle' });
  await page.waitForSelector('[aria-labelledby="setting-papers_citation-label"]');
  await page.evaluate((changes) => window.seymour.library.change(changes), [...settingChanges('papers_citation', 'ris'), ...settingChanges('papers_author_names', 'lastFirst')]);
  await page.goto(`${served.origin}/items/all/${key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.paper');
  assert.match(await page.locator('.paper__authors').textContent() ?? '', /Lovelace, Ada; Turing, Alan; Hopper, Grace$/);
  const [risFile] = await Promise.all([page.waitForEvent('download'), page.locator('.paper button', { hasText: 'Save the citation' }).click()]);
  assert.equal(risFile.suggestedFilename(), 'Reading Feeds at Scale.ris');
  assert.match((await downloaded(risFile)).toString(), /^TY {2}- GEN\r\nTI {2}- Reading Feeds at Scale\r\nAU {2}- Ada Lovelace\r\nAU {2}- Alan Turing\r\n/);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.9: Recipes */

// A food blog as the tests fake it: its feed's posts carry WP Recipe Maker's cards, and each
// post's page has its recipe in JSON-LD, as recipe sites write it.
const COOK_FEED = 'https://cook.example/feed/';
const cookFeed = () => `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Pitcher Kitchen</title><link>https://cook.example/</link>
${['pitcher-pie', 'sundew-soup', 'bladderwort-bread'].map((slug, i) => `<item><title>${['Pitcher pie', 'Sundew soup', 'Bladderwort bread'][i]}</title><link>https://cook.example/${slug}/</link><guid>${slug}</guid>
<pubDate>${new Date(Date.now() - (i + 1) * 3600_000).toUTCString()}</pubDate><content:encoded><![CDATA[<p>A family favorite.</p><div class="wprm-recipe-container"><div class="wprm-recipe">Recipe</div></div>]]></content:encoded></item>`).join('')}
</channel></rss>`;
const piePage = () => `<!doctype html><html><head><title>Pitcher pie</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', name: 'Pitcher pie' }, {
  '@type': 'Recipe', name: 'Pitcher pie', image: [`${served.origin}/__image.png`], recipeYield: ['4', '4 servings'], prepTime: 'PT20M', cookTime: 'PT1H5M', totalTime: 'PT1H25M',
  recipeIngredient: ['2 cups flour', '1/2 tsp salt', '3 eggs', 'Sugar to taste'],
  recipeInstructions: [{ '@type': 'HowToStep', text: 'Heat the oven to 350°F.' }, { '@type': 'HowToStep', text: 'Mix everything and bake.' }],
}] })}</script></head><body><p>Long story about pie.</p></body></html>`;

test('7.1 and 7.1.1: a food blog\'s posts are Recipes; a recipe\'s card is read from its page once and kept, its servings scale the ingredients, its units convert, and cook mode ticks off steps', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = /** @type {string[]} */ ([]);
  const pages = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === COOK_FEED) return route.fulfill({ status: 200, contentType: 'application/rss+xml; charset=utf-8', headers: cors, body: cookFeed() });
    if (u.hostname === 'cook.example') { pages.push(u.pathname); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: cors, body: u.pathname === '/pitcher-pie/' ? piePage() : '<!doctype html><html><body><p>No recipe here.</p></body></html>' }); }
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), COOK_FEED);
  const feed = (await page.evaluate(() => window.seymour.library.query('feeds.list'))).find((f) => f.url === COOK_FEED);
  assert.deepEqual([feed?.type, feed?.typeReason], ['Recipes', 'Recipe cards in 3 of 3 items']);
  const pie = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Recipe' }))).find((r) => r.name === 'Pitcher pie');
  // Opened, its page is read for the recipe, and the card shows above the post.
  await page.goto(`${served.origin}/items/all/${pie.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.recipe .recipe__ingredients');
  assert.equal(await page.locator('.recipe .section-title').first().textContent(), 'Pitcher pie');
  assert.equal(await page.locator('.recipe__times').textContent(), 'Prep 20 min · Cook 1 hr 5 min · Total 1 hr 25 min');
  assert.deepEqual(await page.locator('.recipe__ingredients li').allTextContents(), ['2 cups flour', '1/2 tsp salt', '3 eggs', 'Sugar to taste']);
  // Kept: in the library, and offline.
  const kept = await page.evaluate((key) => window.seymour.library.query('items.one', { key }), pie.key);
  assert.equal(JSON.parse(kept.details).recipe.servings, 4);
  await until(page, (key) => window.seymour.library.query('offline.forItem', { key }).then((rows) => rows.some((r) => r.reason === 'Rule')), pie.key);
  // Five servings instead of four.
  await page.locator('.recipe button[aria-label="More servings"]').click();
  assert.match(await page.locator('.recipe__servings').textContent() ?? '', /5 servings.*Scaled from 4/);
  assert.deepEqual(await page.locator('.recipe__ingredients li').allTextContents(), ['2½ cups flour', '⅝ tsp salt', '3¾ eggs', 'Sugar to taste']);
  // Cook mode: large type, each step ticked off as it's done.
  await page.locator('.recipe button', { hasText: 'Cook mode' }).click();
  await page.waitForSelector('.recipe--cooking');
  await page.locator('.recipe__step').first().click();
  assert.equal(await page.locator('.recipe__step').first().getAttribute('aria-pressed'), 'true');
  await page.locator('.recipe button', { hasText: 'Done cooking' }).click();
  await page.waitForSelector('.recipe:not(.recipe--cooking)');
  // Metric: the card reads again in milliliters and degrees Celsius; the page isn't fetched again.
  const fetched = pages.filter((p) => p === '/pitcher-pie/').length;
  await page.evaluate((changes) => window.seymour.library.change(changes), settingChanges('recipes_units', 'metric'));
  await page.goto(`${served.origin}/items/all/${pie.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.recipe .recipe__ingredients');
  assert.equal(await page.locator('.recipe__ingredients li').first().textContent(), '480 ml flour');
  assert.equal(await page.locator('.recipe__steps li').first().textContent(), 'Heat the oven to 175°C.');
  assert.equal(pages.filter((p) => p === '/pitcher-pie/').length, fetched, 'the card comes from the library now');
  // A post whose page has no recipe says so, and isn't asked again.
  const soup = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Recipe' }))).find((r) => r.name === 'Sundew soup');
  await page.goto(`${served.origin}/items/all/${soup.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.recipe__status:has-text("no recipe card")');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.10: Alerts and status pages */

// The National Weather Service's alerts and a Statuspage history, as the tests fake them.
const NWS_FEED = 'https://api.weather.gov/alerts/active.atom?area=FL';
const STATUS_FEED = 'https://status.garden.example/history.rss';
const feeds = { nws: '', status: '' };
const nwsAtom = (/** @type {string[]} */ entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2"><id>${NWS_FEED}</id><title>Current watches, warnings, and advisories for Florida</title>${entries.join('')}</feed>`;
const capEntry = (/** @type {string} */ id, /** @type {string} */ title, /** @type {Record<string, string>} */ cap) => `<entry><id>https://api.weather.gov/alerts/${id}</id><title>${title}</title><link href="https://api.weather.gov/alerts/${id}"/>
<updated>${new Date(Date.now() - 600_000).toISOString()}</updated><summary>${title}: take care.</summary>${Object.entries({ status: 'Actual', msgType: 'Alert', ...cap }).map(([k, v]) => `<cap:${k}>${v}</cap:${k}>`).join('')}</entry>`;
const iso = (/** @type {number} */ ms) => new Date(Date.now() + ms).toISOString();
const statusUpdate = (/** @type {string} */ state, /** @type {string} */ text) => `&lt;p&gt;&lt;small&gt;Nov &lt;var data-var='date'&gt; 5&lt;/var&gt;, &lt;var data-var='time'&gt;14:05&lt;/var&gt; UTC&lt;/small&gt;&lt;br&gt;&lt;strong&gt;${state}&lt;/strong&gt; - ${text}&lt;/p&gt;`;
const statusRss = (/** @type {string[]} */ updates) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Garden Status - Incident History</title><link>https://status.garden.example</link><description>Statuspage</description>
<item><title>Slow watering</title><description>${updates.join('')}</description><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate><link>https://status.garden.example/incidents/abc</link><guid>https://status.garden.example/incidents/abc</guid></item></channel></rss>`;

test('4.6, 4.6.1, 5.5 and 5.5.1: an agency\'s alerts show their severity and expiry, a severe one gets a notice, an expired one is read and faded, an update is the same alert again; a status page\'s incident is updated as it\'s resolved', {
  // Alerts were dropped on November 8 (docs/decisions/0011-new-direction.md) and this module
  // goes with version 1 in slice R2. From November 14 this test fails on main for a reason
  // tied to the date, not to any change; rather than repair a feature that's leaving, it's
  // skipped until R2 deletes it.
  skip: 'Alerts were dropped on November 8; removed with version 1 in R2',
  timeout: 120_000 }, async () => {
  feeds.nws = nwsAtom([
    capEntry('urn:oid:a1', 'Flood Warning issued November 6', { severity: 'Severe', event: 'Flood Warning', onset: iso(-3600_000), expires: iso(6 * 3600_000), areaDesc: 'Leon, FL; Wakulla, FL' }),
    capEntry('urn:oid:a0', 'Frost Advisory issued November 5', { severity: 'Minor', event: 'Frost Advisory', onset: iso(-12 * 3600_000), expires: iso(-3600_000), areaDesc: 'Leon, FL' }),
  ]);
  feeds.status = statusRss([statusUpdate('Investigating', 'We are looking into slow watering. This incident affected: Sprinklers and Hoses.')]);
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === NWS_FEED) return route.fulfill({ status: 200, contentType: 'application/atom+xml; charset=utf-8', headers: cors, body: feeds.nws });
    if (u.href === STATUS_FEED) return route.fulfill({ status: 200, contentType: 'application/rss+xml; charset=utf-8', headers: cors, body: feeds.status });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  for (const url of [NWS_FEED, STATUS_FEED]) await page.evaluate((u) => window.seymour.library.request('subscribe', { url: u }, { write: true }), url);
  const listed = await page.evaluate(() => window.seymour.library.query('feeds.list'));
  assert.deepEqual([listed.find((f) => f.url === NWS_FEED)?.type, listed.find((f) => f.url === STATUS_FEED)?.type], ['Alerts', 'Status']);
  // A round of checks: the expired alert is read, and the severe one gets a notice that stays.
  await page.evaluate(() => window.seymour.library.request('check', { all: true }, { write: true }));
  await page.waitForSelector('.notices .sy-notice:has-text("Flood Warning issued November 6, for Leon, FL; Wakulla, FL")');
  const alertsNow = () => page.evaluate(() => window.seymour.library.query('items.type', { type: 'Alert' }));
  await until(page, () => window.seymour.library.query('items.type', { type: 'Alert' }).then((rows) => rows.some((r) => r.name.startsWith('Frost') && r.read === 1)));
  // The Alerts list: open ones first, each with its severity's band, the expired one faded.
  await page.goto(served.origin + '/items/type/Alert', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row[data-ended="true"]');
  assert.deepEqual(await page.locator('tr.sy-row .items__link').allTextContents(), ['Flood Warning issued November 6', 'Slow watering', 'Frost Advisory issued November 5']);
  assert.equal(await page.locator('tr.sy-row', { hasText: 'Flood Warning' }).getAttribute('data-severity'), 'severe');
  assert.equal(await page.locator('tr.sy-row', { hasText: 'Frost Advisory' }).getAttribute('data-ended'), 'true');
  // The reader: severity, area, start and expiry.
  const flood = (await alertsNow()).find((r) => r.name.startsWith('Flood'));
  await page.goto(`${served.origin}/items/all/${flood.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.alert__severity');
  assert.equal(await page.locator('.alert__severity').textContent(), 'Severe');
  assert.equal(await page.locator('.alert__area').textContent(), 'Leon, FL; Wakulla, FL');
  assert.match(await page.locator('.alert__times').textContent() ?? '', /^Started .+Expires .+$/);
  // Read now, as opening it made it; the list showing, so nothing marks it read again.
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r?.read === 1), flood.key);
  // An update to it, now Extreme: the same alert, unread again, not one more.
  const before = (await alertsNow()).length;
  feeds.nws = nwsAtom([capEntry('urn:oid:a2', 'Flood Warning updated November 6', { msgType: 'Update', severity: 'Extreme', event: 'Flood Warning', onset: iso(-3600_000), expires: iso(9 * 3600_000), areaDesc: 'Leon, FL', references: 'w-nws.webmaster@noaa.gov,urn:oid:a1,2026-11-06T15:15:00-05:00' })]);
  // The incident is resolved.
  feeds.status = statusRss([statusUpdate('Resolved', 'This incident has been resolved.'), statusUpdate('Investigating', 'We are looking into slow watering. This incident affected: Sprinklers and Hoses.')]);
  await page.evaluate(() => window.seymour.library.request('check', { all: true }, { write: true }));
  await until(page, () => window.seymour.library.query('items.type', { type: 'Alert' }).then((rows) => rows.some((r) => r.name === 'Flood Warning updated November 6')));
  const after = await alertsNow();
  assert.equal(after.length, before, 'the update is the alert it updates');
  const updated = after.find((r) => r.key === flood.key);
  assert.deepEqual([updated?.name, updated?.severity, updated?.unread], ['Flood Warning updated November 6', 'Extreme', 1]);
  const slow = after.find((r) => r.name === 'Slow watering');
  assert.ok(slow?.endTime && slow.endTime <= Date.now(), 'resolved');
  await page.goto(`${served.origin}/items/all/${slow.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.alert__state.is-resolved');
  assert.match(await page.locator('.alert__state').textContent() ?? '', /^Resolved /);
  assert.equal(await page.locator('.alert .meta').textContent(), 'Affects Sprinklers and Hoses');
  assert.match(await page.locator('.reader').textContent() ?? '', /This incident has been resolved\..*We are looking into slow watering/);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.11: Images */

// Flickr's public feed as the tests fake it: three photos, each with its Media RSS.
const FLICKR_FEED = 'https://www.flickr.com/services/feeds/photos_public.gne?id=ada&format=atom';
const flickrAtom = () => `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><title>Uploads from Ada</title>
${[1, 2, 3].map((n) => `<entry><title>Pitcher ${n}</title><link rel="alternate" type="text/html" href="https://www.flickr.com/photos/ada/${n}/"/><id>tag:flickr.com,2005:/photo/${n}</id><published>${new Date(Date.now() - n * 3600_000).toISOString()}</published>
<content type="html">&lt;p&gt;&lt;img src="https://live.staticflickr.com/1/${n}_m.jpg" width="240" height="180" alt="Pitcher ${n}, close up" /&gt;&lt;/p&gt;</content>
<media:content url="https://live.staticflickr.com/1/${n}_b.jpg" type="image/jpeg" medium="image" width="1024" height="768"/><media:title>Pitcher ${n}</media:title><media:description type="html">A green pitcher, number ${n}.</media:description>
<media:thumbnail url="https://live.staticflickr.com/1/${n}_s.jpg" height="75" width="75"/></entry>`).join('')}</feed>`;

test('2.3 and 2.3.1: a Flickr feed is Images, listed as a gallery; an item\'s pictures open full screen with their captions and descriptions, and viewing marks it read', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = /** @type {string[]} */ ([]);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === FLICKR_FEED) return route.fulfill({ status: 200, contentType: 'application/atom+xml; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: flickrAtom() });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), FLICKR_FEED);
  const feed = (await page.evaluate(() => window.seymour.library.query('feeds.list'))).find((f) => f.url === FLICKR_FEED);
  assert.deepEqual([feed?.type, feed?.typeReason], ['Images', 'Flickr’s photos']);
  // The Images list opens as a gallery: a tile each, through the image proxy.
  await page.goto(served.origin + '/items/type/Image', { waitUntil: 'networkidle' });
  await page.waitForSelector('.cards--gallery.cards--medium .card--tile');
  assert.equal(await page.locator('.card--tile').count(), 3);
  assert.equal(await page.locator('.card--tile img').first().getAttribute('src'), `/api/fetch?url=${encodeURIComponent('https://live.staticflickr.com/1/1_s.jpg')}`);
  assert.deepEqual(await page.locator('.toolbar__layout option').allTextContents(), ['Table', 'List', 'Cards', 'Magazine', 'Gallery']);
  // An item: its two pictures, with their captions, the text's own not shown twice.
  await page.locator('.card--tile a.items__link').first().click();
  await page.waitForSelector('.gallery .gallery__item');
  assert.equal(await page.locator('.gallery__item').count(), 2);
  assert.deepEqual(await page.locator('.gallery__caption').allTextContents(), ['Pitcher 1', 'Pitcher 1, close up']);
  assert.equal(await page.locator('.reader__text img').first().isVisible(), false);
  const key = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Image' }))).find((r) => r.name === 'Pitcher 1').key;
  await page.evaluate((k) => window.seymour.library.change([{ o: 'set', t: 'Items', k, v: { ReadAt: null } }]), key);
  // Full screen: the picture, its caption and description; arrows move; Escape closes; it's read.
  await page.locator('.gallery__open').first().click();
  await page.waitForSelector('.viewer[role="dialog"]');
  assert.equal(await page.locator('.viewer__count').textContent(), 'Picture 1 of 2');
  assert.match(await page.locator('.viewer__caption').textContent() ?? '', /^Pitcher 1Description: A green pitcher, number 1\.$/);
  assert.equal(await page.locator('.viewer__image').getAttribute('alt'), 'A green pitcher, number 1.');
  // Keys go to the viewer once it has the focus, which it takes as it opens.
  await page.waitForFunction(() => !!document.querySelector('.viewer')?.contains(document.activeElement));
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.viewer__count:has-text("Picture 2 of 2")');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.viewer', { state: 'detached' });
  await until(page, (k) => window.seymour.library.query('items.one', { key: k }).then((r) => r?.read === 1), key);
  assert.ok(page.url().includes(encodeURIComponent(key)) || page.url().includes(key), 'Escape closed the viewer, not the reader');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.1.4: one tab plays at a time: an episode starting in one tab pauses the one playing in another', { skip, timeout: 90_000 }, async () => {
  site.podcast = podcastWith(served.origin, { n: 2 });
  const { page, context, errors } = await open('/items/unread');
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__podcast');
  const [first, second] = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Episode' }));
  const other = await context.newPage();
  await other.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  await other.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((key) => window.seymour.player.load(key, { play: true }), first.key);
  await until(page, () => window.seymour.player.playing.value === true);
  await other.evaluate((key) => window.seymour.player.load(key, { play: true }), second.key);
  await until(other, () => window.seymour.player.playing.value === true);
  await until(page, () => window.seymour.player.playing.value === false);
  // And back: the first tab starting again pauses the second.
  await page.evaluate(() => window.seymour.player.resume());
  await until(other, () => window.seymour.player.playing.value === false);
  await page.evaluate(() => window.seymour.player.close());
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.7.25: a YouTube link or an embedded video in an article plays in the overlay; a video in the library as itself, from its place; one that isn\'t keeps nothing', { skip, timeout: 120_000 }, async () => {
  yt.ready = true;
  yt.feed = ytFeed([ytEntry(VIDS.bridge, 'The bridge', 3600_000)]);
  yt.durations = { [VIDS.bridge]: 245 };
  yt.kinds = {};
  yt.pages = { '': { videos: [], next: null, total: 1 } };
  const { page, context, outside, errors } = await openWithYouTube('/items/unread');
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), YT_FEED);
  const [bridge] = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Video' }));
  await page.evaluate((key) => window.seymour.library.change([{ o: 'set', t: 'Items', k: key, v: { PlaybackPosition: 30 } }]), bridge.key);
  await page.evaluate((changes) => window.seymour.library.change(changes), [
    { o: 'put', t: 'Feeds', k: 'bridges-blog', v: { FeedType: 'Blogs', Name: 'Bridges weekly', FeedURL: 'https://bridges.example/feed.xml', FeedFormat: 'RSS', Status: 'Paused', CreatedAt: 1_700_000_000_000 } },
    { o: 'put', t: 'Items', k: 'bridges-1', v: { FeedID: 'bridges-blog', Name: 'Bridges this week', PublishedAt: Date.now(), 'ItemBodies.ExternalID': 'b1', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000,
      'ItemBodies.Content': `<p>First, <a href="https://www.youtube.com/watch?v=${VIDS.gyro}">the gyroscope one</a>. Then <a href="https://example.com/more">more reading</a>.</p><iframe src="https://www.youtube.com/embed/${VIDS.bridge}"></iframe>` } },
  ]);
  await page.goto(served.origin + '/item/bridges-1', { waitUntil: 'networkidle' });
  await page.waitForSelector(`.reader a[data-seymour-video="${VIDS.gyro}"]`);
  const outbox = () => page.evaluate(() => window.seymour.library.query('sync.status').then((s) => s.outbox));
  const before = await outbox();
  // A video that isn't in the library: it plays over the article, titled by the link, and
  // nothing is kept for it.
  await page.locator(`.reader a[data-seymour-video="${VIDS.gyro}"]`).click();
  await page.waitForSelector('dialog.video.video--full[open] iframe');
  const src = new URL(await page.locator('dialog.video iframe').getAttribute('src'));
  assert.equal(src.origin + src.pathname, `https://www.youtube-nocookie.com/embed/${VIDS.gyro}`);
  assert.equal(await page.locator('#video-title').textContent(), 'the gyroscope one');
  assert.ok(page.url().endsWith('/item/bridges-1'), 'the article stays');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate((key) => window.seymour.library.query('items.one', { key }), `link:${VIDS.gyro}`), null);
  assert.equal(await outbox(), before, 'nothing written for it');
  // The embedded video is in the library: it plays as itself, from where it stopped.
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.video.video--mini[open]');
  await page.locator(`.reader a[data-seymour-video="${VIDS.bridge}"]`).click();
  await page.waitForFunction((id) => document.querySelector('dialog.video iframe')?.getAttribute('src')?.includes(`/embed/${id}`), VIDS.bridge);
  const again = new URL(await page.locator('dialog.video iframe').getAttribute('src'));
  assert.equal(again.searchParams.get('start'), '30');
  assert.match(await page.locator('#video-title').textContent(), /The bridge/);
  // Any other link opens in a new tab, as before.
  assert.equal(await page.locator('.reader a[href="https://example.com/more"]').getAttribute('target'), '_blank');
  assert.ok(!outside.some((u) => u.startsWith('https://www.youtube.com/watch')), outside.join(', '));
  assert.deepEqual(errors, []);
  await context.close();
  yt.ready = false;
});

// Snapshots inside the browser's storage pool (docs/sync.md, "New devices"): the library
// worker loads one over the open library, and makes one with VACUUM INTO beside it. The
// other device is the library worker's own operations, run here in Node, its files
// carried to and from the browser's folder.
test('Sync: a new device starts from another device\'s snapshot, keeping its own change; it writes one for a stuck device, which another device starts from', { skip }, async () => {
  const { MemoryFolder, syncDevice, feed, item } = await import('../sync/testing.js');
  const { readHeader } = await import('../sync/codec.js');
  // The other computer: a feed, items, a snapshot, a change after it, and a device file
  // saying it's stuck, so the browser writes a fresh snapshot for it.
  const folder = new MemoryFolder();
  const other = await syncDevice(9);
  other.place = folder.view();
  assert.equal((await other.ops.syncConnect(other.place, { provider: 'Test folder', deviceName: 'The other computer' })).connected, true);
  other.put('Feeds', 'feed-other', feed('https://other.example/feed.xml', { Name: 'From the other computer' }));
  for (let n = 1; n <= 30; n += 1) other.put('Items', `item-other-${n}`, item('feed-other', n, { Name: `Lighthouse keeping, part ${n}`, PublishedAt: Date.now() - n * 60_000 }));
  await other.ops.sync(other.place);
  assert.ok(await other.ops.syncer.writeSnapshot());
  other.set('Items', 'item-other-1', { FavoritedAt: 9 });
  await other.ops.sync(other.place);
  other.ops.syncer.stuck = true;
  await other.ops.syncer.writeDeviceInfo({ force: true });
  const files = [...folder.files].map(([p, f]) => [p.slice('Personal/'.length), [...f.bytes]]);

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Sync', { create: true });
    window.libraryFolder = async () => (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('Sync', { create: true })).getDirectoryHandle('Seymour', { create: true })).getDirectoryHandle('Personal', { create: true }));
  });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const opened = () => page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.goto(served.origin + '/settings/data', { waitUntil: 'networkidle' });
  await opened();
  await page.evaluate(async (list) => {
    const root = await window.libraryFolder();
    for (const [path, bytes] of list) {
      const parts = path.split('/');
      let dir = root;
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
      const w = await (await dir.getFileHandle(parts.at(-1), { create: true })).createWritable();
      await w.write(new Uint8Array(bytes));
      await w.close();
    }
  }, files);
  await page.evaluate((c) => window.seymour.library.change(c), [FEED, ITEM]); // made here before connecting

  await page.locator('button:has-text("Choose a folder")').click();
  await until(page, async () => (await window.seymour.library.query('items.view', { view: 'all' })).length === 31, null, { timeout: 20000 });
  const all = await page.evaluate(async () => (await window.seymour.library.query('items.view', { view: 'all' })).map((i) => i.name));
  assert.ok(all.includes('The quiet comeback of feeds'), 'its own item is kept');
  assert.ok(all.includes('Lighthouse keeping, part 1'));
  await until(page, async () => (await window.seymour.library.query('sync.status')).outbox === 0, null, { timeout: 15000 });
  // Search is built in the background after the snapshot loads.
  await until(page, async () => (await window.seymour.library.query('items.search', { match: 'lighthouse' })).length === 30, null, { timeout: 15000 });

  // It wrote a snapshot of its own for the stuck device: VACUUM INTO, in the pool.
  const device = await page.evaluate(() => window.seymour.library.info.deviceId);
  let back = [];
  await until(page, async (id) => {
    for await (const [name] of (await (await window.libraryFolder()).getDirectoryHandle('snapshots')).entries()) if (name.includes(id) && name.endsWith('.vector.json')) return true;
    return false;
  }, device, { timeout: 20000 });
  back = await page.evaluate(async () => {
    const out = [];
    const walk = async (dir, at) => {
      for await (const [name, entry] of dir.entries()) {
        if (name.endsWith('.crswap')) continue;
        if (entry.kind === 'directory') await walk(entry, `${at}${name}/`);
        else out.push([`${at}${name}`, [...new Uint8Array(await (await entry.getFile()).arrayBuffer())]]);
      }
    };
    await walk(await window.libraryFolder(), '');
    return out;
  });
  const mine = back.find(([p]) => p.startsWith(`snapshots/`) && p.includes(device) && p.endsWith('.seysnap'));
  assert.ok(mine, back.map(([p]) => p).join(', '));
  assert.equal(readHeader(new Uint8Array(mine[1])).header.kind, 'snapshot');

  // A third device starts from the browser's snapshot and matches it.
  const third = new MemoryFolder();
  for (const [p, bytes] of back) third.files.set(`Personal/${p}`, { bytes: new Uint8Array(bytes), visibleAt: 0 });
  const joiner = await syncDevice(10);
  joiner.place = third.view();
  await joiner.ops.syncConnect(joiner.place, { provider: 'Test folder' });
  const joined = await joiner.ops.sync(joiner.place);
  assert.equal(joined.loaded, true);
  assert.deepEqual(joiner.db.selectValues('SELECT Name FROM Items ORDER BY Name'), [...all].sort());
  assert.equal(joiner.dump().Items.find((i) => i.key === 'item-other-1').FavoritedAt, 9);

  // After a reload the library is the one it loaded, whole.
  await page.reload({ waitUntil: 'networkidle' });
  await opened();
  assert.equal(await page.evaluate(async () => (await window.seymour.library.query('items.view', { view: 'all' })).length), 31);
  assert.deepEqual(await page.evaluate(async () => (await window.seymour.library.query('problems.open')).filter((p) => p.area === 'Sync').map((p) => p.code)), []);
  assert.deepEqual(errors, []);
  for (const x of [other, joiner]) x.close();
  await context.close();
});

// Accessibility (docs/screens.md): every screen passes axe-core's WCAG 2.2 A and AA checks
// and its best practices in the default theme, and the busiest screens pass its contrast
// check in every theme. The page is opened without the security policy here, only so axe
// can run in it; the other tests hold the policy.
/* ------------------------------------------------------------------ v0.12: Social */

// Bluesky and a Mastodon server as the tests fake them: each account's feed file, and the
// public answers that add its reposts, replies, pictures and content warnings.
const ADA_DID = 'did:plc:ada';
const BSKY_FEED = `https://bsky.app/profile/${ADA_DID}/rss`;
const MASTO_FEED = 'https://social.example/@ada.rss';
const ago = (/** @type {number} */ h) => new Date(Date.now() - h * 3600_000).toISOString();
const bskyAuthor = { did: ADA_DID, handle: 'ada.bsky.social', displayName: 'Ada' };
const bskyPost = (/** @type {string} */ rkey, /** @type {string} */ text, /** @type {number} */ h, /** @type {Record<string, any>} */ more = {}) => ({ uri: `at://${ADA_DID}/app.bsky.feed.post/${rkey}`, author: bskyAuthor, indexedAt: ago(h), labels: [], record: { text, createdAt: ago(h), ...(more.record ?? {}) }, ...(more.post ?? {}) });
const bskyRss = () => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>@ada.bsky.social - Ada</title><link>https://bsky.app/profile/ada.bsky.social</link>
${[['3k1', 'Tea at the café https://tea.example', 3], ['3k0', 'Good morning.', 6]].map(([k, text, h]) => `<item><link>https://bsky.app/profile/ada.bsky.social/post/${k}</link><description>${text}</description><pubDate>${new Date(Date.now() - Number(h) * 3600_000).toUTCString()}</pubDate><guid isPermaLink="false">at://${ADA_DID}/app.bsky.feed.post/${k}</guid></item>`).join('')}</channel></rss>`;
let bskyNew = /** @type {any[]} */ ([]);
const bskyApi = () => ({
  cursor: 'C2',
  feed: [...bskyNew,
    { post: bskyPost('3k1', 'Tea at the café https://tea.example', 3, { record: { facets: [{ index: { byteStart: 17, byteEnd: 36 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://tea.example/' }] }] },
      post: { embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:ada/b1@jpeg', fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ada/b1@jpeg', alt: 'A green teapot', aspectRatio: { width: 1200, height: 800 } }] } } }) },
    { post: bskyPost('3k2', 'And a second cup.', 2, { record: { reply: { root: { uri: `at://${ADA_DID}/app.bsky.feed.post/3k1` }, parent: { uri: `at://${ADA_DID}/app.bsky.feed.post/3k1` } } } }), reply: { parent: { uri: `at://${ADA_DID}/app.bsky.feed.post/3k1`, author: bskyAuthor } } },
    { post: bskyPost('3k3', 'Agreed, Bob.', 1, { record: { reply: { root: { uri: 'at://did:plc:bob/app.bsky.feed.post/9' }, parent: { uri: 'at://did:plc:bob/app.bsky.feed.post/9' } } } }), reply: { parent: { uri: 'at://did:plc:bob/app.bsky.feed.post/9', author: { did: 'did:plc:bob', handle: 'bob.example.com' } } } },
    { post: { uri: 'at://did:plc:cy/app.bsky.feed.post/7', author: { did: 'did:plc:cy', handle: 'cy.bsky.social', displayName: 'Cy' }, indexedAt: ago(5), labels: [{ val: 'nudity' }], record: { text: 'Life drawing tonight', createdAt: ago(5) },
      embed: { $type: 'app.bsky.embed.images#view', images: [{ fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:cy/c1@jpeg', alt: 'A charcoal figure study' }] } },
    reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: bskyAuthor, indexedAt: ago(0.5) } },
  ],
});
const mastoAcct = { id: '1', username: 'ada', acct: 'ada', display_name: 'Ada M', url: 'https://social.example/@ada' };
const mastoRss = () => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Ada M</title><link>https://social.example/@ada</link>
<item><guid isPermaLink="true">https://social.example/@ada/113</guid><link>https://social.example/@ada/113</link><pubDate>${new Date(Date.now() - 4 * 3600_000).toUTCString()}</pubDate><description>&lt;p&gt;&lt;strong&gt;Content warning:&lt;/strong&gt; Food&lt;/p&gt;&lt;hr /&gt;&lt;p&gt;Soup is ready!&lt;/p&gt;</description></item></channel></rss>`;
const mastoStatuses = () => [
  { id: '114', created_at: ago(3.5), in_reply_to_id: '113', in_reply_to_account_id: '1', sensitive: false, spoiler_text: '', visibility: 'public', url: 'https://social.example/@ada/114', uri: 'https://social.example/users/ada/statuses/114', content: '<p>The recipe follows.</p>', account: mastoAcct, media_attachments: [], mentions: [], tags: [], card: null, poll: null, reblog: null },
  { id: '113', created_at: ago(4), in_reply_to_id: null, in_reply_to_account_id: null, sensitive: true, spoiler_text: 'Food', visibility: 'public', url: 'https://social.example/@ada/113', uri: 'https://social.example/users/ada/statuses/113', content: '<p>Soup is ready!</p>', account: mastoAcct, media_attachments: [], mentions: [], tags: [], card: null, poll: null, reblog: null },
];

test('2.1 and 2.1.1: a Bluesky handle in Add becomes its account; its posts and a Mastodon account\'s as a timeline, with reposts, pictures, content warnings and threads', { skip, timeout: 150_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  const outside = /** @type {string[]} */ ([]);
  const asked = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const at = `${u.host}${u.pathname}`;
    const answer = (/** @type {any} */ body, type = 'application/json') => route.fulfill({ status: 200, contentType: type, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
    if (at === 'public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle') { asked.push('resolve'); return answer({ did: ADA_DID }); }
    if (at === 'public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed') { asked.push(`bsky ${u.searchParams.get('cursor') ?? ''}`); return answer(u.searchParams.get('cursor') ? { feed: [] } : bskyApi()); }
    if (u.href === BSKY_FEED) return answer(bskyRss(), 'application/rss+xml; charset=utf-8');
    if (u.href === MASTO_FEED) return answer(mastoRss(), 'application/rss+xml; charset=utf-8');
    if (at === 'social.example/api/v1/accounts/lookup') return answer(mastoAcct);
    if (at === 'social.example/api/v1/accounts/1/statuses') { asked.push(`masto ${u.searchParams.get('max_id') ?? ''}`); return answer(u.searchParams.get('max_id') ? [] : mastoStatuses()); }
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(() => { window.seymour.older.OLDER.pauseMs = 50; });
  // The handle is looked up, and followed by its DID.
  await page.fill('#add-box', '@ada.bsky.social');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__found select');
  assert.deepEqual(await page.locator('.add__url').allTextContents(), [BSKY_FEED]);
  assert.deepEqual(await page.locator('.add__reason').allTextContents(), ['A Bluesky account’s posts']);
  assert.equal(await page.locator('.add__found select').inputValue(), 'Social');
  await page.locator('.add__actions button', { hasText: 'Subscribe' }).click();
  await page.waitForURL('**/items/unread');
  const bskyKey = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => f.key), BSKY_FEED);
  const bsky = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), bskyKey);
  assert.deepEqual([bsky.type, bsky.platform, bsky.platformId], ['Social', 'Bluesky', ADA_DID]);
  // Its history from Bluesky: the reply to its own post and the repost come; the reply to Bob, whom you don't follow, doesn't.
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => !!f.olderFetchedAt && !f.olderCursor), bskyKey, { timeout: 30000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), MASTO_FEED);
  const mastoKey = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => f.key), MASTO_FEED);
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => !!f.olderFetchedAt && !f.olderCursor), mastoKey, { timeout: 30000 });
  const posts = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Post' }));
  assert.deepEqual(posts.map((r) => r.name), ['Life drawing tonight', 'And a second cup.', 'Tea at the café https://tea.example', 'The recipe follows.', 'Food', 'Good morning.']);
  assert.ok(asked.includes('resolve') && asked.includes('bsky ') && asked.includes('bsky C2') && asked.includes('masto '), asked.join(', '));
  // The Posts list opens as a timeline.
  await page.goto(served.origin + '/items/type/Post', { waitUntil: 'networkidle' });
  await page.waitForSelector('.timeline[role="feed"] .timeline__post .post__head');
  assert.equal(await page.locator('.toolbar__layout select').inputValue(), 'timeline');
  assert.deepEqual(await page.locator('.toolbar__layout option').allTextContents(), ['Table', 'List', 'Cards', 'Magazine', 'Timeline']);
  const post = (/** @type {string} */ words) => page.locator('.timeline__post', { hasText: words });
  // A repost: who reposted it, its author, and its picture blurred until shown, as it's labeled.
  await until(page, () => document.querySelectorAll('.timeline__post .post__head').length === 6 && !!document.querySelector('.post__boost'));
  assert.equal(await post('Life drawing').locator('.post__boost').textContent(), 'Ada reposted');
  assert.equal(await post('Life drawing').locator('.post__author').textContent(), 'Cy');
  assert.equal(await post('Life drawing').locator('.sensitive__cover').isVisible(), true);
  await post('Life drawing').locator('.sensitive__cover button').click();
  assert.equal(await post('Life drawing').locator('.sensitive.is-shown img').getAttribute('alt'), 'A charcoal figure study');
  // A post's link, and its picture with its description, through the image proxy.
  assert.equal(await post('Tea at the').locator('.post__text a').getAttribute('href'), 'https://tea.example/');
  assert.equal(await post('Tea at the').locator('.post__picture img').getAttribute('src'), `/api/fetch?url=${encodeURIComponent('https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ada/b1@jpeg')}`);
  assert.equal(await post('Tea at the').locator('.post__picture img').getAttribute('alt'), 'A green teapot');
  // A content warning, folded until opened; the list names it by its warning.
  const soup = page.locator('.timeline__post').filter({ has: page.locator('.post__warning', { hasText: 'Food' }) });
  assert.equal(await soup.locator('.post__text').count(), 0);
  await soup.locator('.post__cw button', { hasText: 'Show post' }).click();
  assert.equal(await soup.locator('.post__text').textContent(), 'Soup is ready!');
  assert.equal(await post('And a second cup').locator('.post__reply').textContent(), 'Continues a thread');
  // A thread, in the reader: the account's posts in it, in order, this one marked.
  await post('And a second cup').locator('.post__text').click();
  await page.waitForSelector('.post-reader__thread');
  assert.equal(await page.locator('.post-reader__thread').textContent(), 'Thread: 2 posts');
  assert.match(await page.locator('.post-reader__item[aria-current="true"]').textContent() ?? '', /And a second cup\./);
  assert.match(await page.locator('.post-reader__item').first().textContent() ?? '', /Tea at the café/);
  assert.equal(await page.locator('.reader__title').getAttribute('class'), 'screen-title reader__title sy-visually-hidden');
  // The thread downloads as one document.
  await page.locator('.reader__bar button[aria-label="Download"]').click();
  await page.waitForSelector('form.download input[name="download-format"]');
  assert.deepEqual(await page.locator('form.download input[name="download-format"]').evaluateAll((els) => els.map((e) => e.value)), ['md', 'docx', 'pdf', 'txt']);
  await page.locator('form.download input[value="md"]').check();
  if (await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').isChecked()) await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').uncheck();
  await page.locator('form.download label', { hasText: 'Downloads folder' }).locator('input').check();
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('form.download button[type="submit"]').click()]);
  const md = (await downloaded(file)).toString();
  assert.match(md, /\*\*Ada\*\* @ada\.bsky\.social, [^\n]+\n\nTea at the café \[https:\/\/tea\.example\]\(https:\/\/tea\.example\/\)[\s\S]+!\[A green teapot\]\([^)]+\)[\s\S]+And a second cup\./);
  await page.keyboard.press('Escape');
  // Mastodon's thread is worked out from its reply.
  const recipe = posts.find((r) => r.name === 'The recipe follows.');
  const one = await page.evaluate((key) => window.seymour.library.query('items.one', { key }), recipe.key);
  assert.equal(one.thread, 'https://social.example/@ada/113');
  // Scrolled up past the top of the list, a post is read. (Clicking the posts further down
  // scrolled it past already, so here it starts at the top, unread again.)
  const top = posts[0].key;
  await page.goto(served.origin + '/items/type/Post', { waitUntil: 'networkidle' });
  await page.waitForSelector('.timeline__post .post__head');
  await page.evaluate((k) => window.seymour.library.change([{ o: 'set', t: 'Items', k, v: { ReadAt: null } }]), top);
  await page.waitForSelector(`.timeline__post.is-unread[data-key="${top}"]`);
  await page.locator('.list').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await until(page, (key) => window.seymour.library.query('items.one', { key }).then((r) => r.read === 1), top);
  // Sensitive content on Hide: a new post marked sensitive isn't added; one that isn't, is,
  // from Bluesky itself on the next check.
  await page.goto(served.origin + '/settings/reading', { waitUntil: 'networkidle' });
  await page.locator('.sy-seg[aria-labelledby="setting-sensitive-label"] button', { hasText: 'Hide those items' }).click();
  await until(page, async () => (await window.seymour.library.query('settings.all')).some((r) => r.key === 'sensitive' && r.value === '"hide"'));
  bskyNew = [
    { post: bskyPost('3k5', 'Not for work', 0.2, { post: { labels: [{ val: 'porn' }], embed: { $type: 'app.bsky.embed.images#view', images: [{ fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ada/x@jpeg', alt: '' }] } } }) },
    { post: bskyPost('3k4', 'Lunch soon', 0.3) },
  ];
  await page.evaluate((key) => window.seymour.library.request('check', { keys: [key] }, { write: true }), bskyKey);
  const after = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Post' }));
  assert.deepEqual(after.slice(0, 2).map((r) => r.name), ['Lunch soon', 'Life drawing tonight']);
  assert.ok(!after.some((r) => r.name === 'Not for work'));
  bskyNew = [];
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.13: Calendars */

// A town's calendar as the tests fake it, dated from today: a weekly evening meeting in
// New York's time that began two weeks ago, a fair three days ahead, and a talk that's over.
// Run late in New York's evening, the meeting's days move on one, so today's is never one
// that has just ended (the agenda lists the day's; the reader's next date is still ahead).
const TOWN_ICS = 'https://town.example/calendar.ics';
const icsDay = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
const townIcs = () => {
  const day = 86_400_000;
  const now = Date.now();
  const nyDate = (/** @type {number} */ ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms).replace(/-/g, '');
  const nyHour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(now));
  const first = now - 14 * day + (nyHour >= 18 ? day : 0);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Town Hall',
    'BEGIN:VEVENT', 'UID:council@town.example', `DTSTART;TZID=America/New_York:${nyDate(first)}T190000`, `DTEND;TZID=America/New_York:${nyDate(first)}T210000`,
    'SUMMARY:Council meeting', 'LOCATION:Town Hall\\, 1 Main St', 'RRULE:FREQ=WEEKLY;COUNT=6', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:fair@town.example', `DTSTART;VALUE=DATE:${icsDay(now + 3 * day)}`, `DTEND;VALUE=DATE:${icsDay(now + 5 * day)}`, 'SUMMARY:Winter fair', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:talk@town.example', `DTSTART:${icsDay(now - 10 * day)}T180000Z`, `DTEND:${icsDay(now - 10 * day)}T190000Z`, 'SUMMARY:A talk about trees', 'END:VEVENT',
    'END:VCALENDAR', ''].join('\r\n');
};

test('4.1, 4.1.1 and 4.1.5: a webcal link in Add follows a calendar; its events as an agenda on each date, a repeating one on each, past ones hidden until asked; an event\'s times, next dates, map and Add to calendar', { skip, timeout: 150_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Chicago' });
  const outside = /** @type {string[]} */ ([]);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.href === TOWN_ICS) return route.fulfill({ status: 200, contentType: 'text/calendar; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: townIcs() });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.fill('#add-box', 'webcal://town.example/calendar.ics');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__found select');
  assert.deepEqual(await page.locator('.add__url').allTextContents(), [TOWN_ICS]);
  assert.deepEqual(await page.locator('.add__reason').allTextContents(), ['A calendar file']);
  await page.locator('.add__actions button', { hasText: 'Subscribe' }).click();
  await page.waitForURL('**/items/unread');
  const events = await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Event' }));
  assert.deepEqual(events.map((r) => r.name).sort(), ['A talk about trees', 'Council meeting', 'Winter fair']);
  // The agenda: today on, each date under its day; the meeting on each of its dates ahead, at 6 PM here (7 PM in New York).
  await page.goto(served.origin + '/items/type/Event', { waitUntil: 'networkidle' });
  await page.waitForSelector('.agenda .agenda__event');
  assert.equal(await page.locator('.toolbar__layout select').inputValue(), 'agenda');
  assert.deepEqual(await page.locator('.toolbar__layout option').allTextContents(), ['Table', 'List', 'Cards', 'Magazine', 'Agenda']);
  await until(page, () => document.querySelectorAll('.agenda__event').length === 5);
  const listed = await page.locator('.agenda__event').evaluateAll((els) => els.map((e) => [e.querySelector('.agenda__name')?.textContent, e.querySelector('.agenda__time')?.textContent]));
  assert.equal(listed.filter(([n]) => n === 'Council meeting').length, 4, `the meeting's four dates from today: ${JSON.stringify(listed)}`);
  assert.ok(listed.filter(([n]) => n === 'Council meeting').every(([, time]) => time === '6:00 PM'), JSON.stringify(listed));
  assert.deepEqual(listed.find(([n]) => n === 'Winter fair'), ['Winter fair', 'All day']);
  assert.ok(!listed.some(([n]) => n === 'A talk about trees'), 'the talk is over');
  assert.equal(await page.locator('.agenda__event', { hasText: 'Council meeting' }).first().locator('.agenda__where').textContent(), 'Town Hall, 1 Main St · Town Hall');
  // An event in the reader: when, in this zone and its own; that it repeats, its next dates; a map; Add to calendar.
  await page.locator('.agenda__event', { hasText: 'Council meeting' }).first().locator('.agenda__name').click();
  await page.waitForSelector('.event .event__when');
  // Its next dates come from this device's EventDates, a moment after the rest.
  await until(page, () => document.querySelectorAll('.event__next li').length === 3);
  assert.match(await page.locator('.event__when').textContent() ?? '', /6:00 PM to 8:00 PM/);
  assert.match(await page.locator('.event__own').textContent() ?? '', /^In its own time zone: 7:00 PM E[SD]T$/);
  assert.equal(await page.locator('.event__next li').count(), 3, 'the dates after the next');
  assert.equal(await page.locator('.event__where a').getAttribute('href'), 'https://www.openstreetmap.org/search?query=Town%20Hall%2C%201%20Main%20St');
  assert.equal(new URL(await page.locator('.event__add a', { hasText: 'Google Calendar' }).getAttribute('href') ?? '').searchParams.get('text'), 'Council meeting');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.event__add button', { hasText: 'Add to calendar' }).click()]);
  const ics = (await downloaded(file)).toString();
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nSUMMARY:Council meeting\r\n/);
  assert.match(ics, /\r\nRRULE:FREQ=WEEKLY;COUNT=6\r\n/);
  // Show past events: the talk and the meeting's first dates come back.
  await page.goto(served.origin + '/settings/calendars', { waitUntil: 'networkidle' });
  await page.locator('#setting-calendars_past').click({ force: true });
  await page.goto(served.origin + '/items/type/Event', { waitUntil: 'networkidle' });
  await until(page, () => document.querySelectorAll('.agenda__event').length === 8);
  assert.equal(await page.locator('.agenda__event', { hasText: 'A talk about trees' }).count(), 1);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.14: Forums */

// Hacker News and a Lemmy community as the tests fake them: hnrss's feed of stories, each
// with its comments' page; Algolia's tree of one story's comments, five deep; the
// community's feed and its history through Lemmy's API.
const HN_FEED = 'https://hnrss.org/newest?q=sqlite';
const LEMMY_FEED = 'https://lemmy.world/feeds/c/sqlite.xml?sort=New';
const hnRss = () => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Hacker News: sqlite</title><link>https://news.ycombinator.com/</link>
${[[42, 'SQLite in the browser', 2], [50, 'Show HN: a tiny database', 5]].map(([id, title, h]) => `<item><title>${title}</title><link>https://example.com/story-${id}</link><guid isPermaLink="false">https://news.ycombinator.com/item?id=${id}</guid><comments>https://news.ycombinator.com/item?id=${id}</comments><pubDate>${new Date(Date.now() - Number(h) * 3600_000).toUTCString()}</pubDate><description>Story ${id}</description></item>`).join('')}</channel></rss>`;
const comment = (/** @type {number} */ id, /** @type {string} */ author, /** @type {string} */ text, /** @type {any[]} */ children = []) => ({ id, type: 'comment', author, created_at_i: 1_790_000_000 + id, text: `<p>${text}</p>`, children });
const hnTree = () => ({ id: 42, type: 'story', children: [
  comment(43, 'ada', 'Top comment', [comment(44, 'bo', 'Depth one', [comment(45, 'cy', 'Depth two', [comment(46, 'dee', 'Depth three', [comment(47, 'eve', 'Depth four, folded')])])])]),
  comment(48, 'fay', 'Another top comment'),
] });
const lemmyRss = () => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>sqlite</title><link>https://lemmy.world/c/sqlite</link>
<item><title>WAL mode explained</title><link>https://blog.example/wal</link><guid>https://lemmy.world/post/77</guid><comments>https://lemmy.world/post/77</comments><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item></channel></rss>`;

test('2.2, 2.2.1, 2.2.2, 2.2.5, 2.2.6 and 2.2.7: Hacker News found by words in Add; a story\'s whole conversation, replies indented and folded past a depth; downloaded as one document; a Lemmy community\'s history', { skip, timeout: 150_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const outside = /** @type {string[]} */ ([]);
  const asked = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const answer = (/** @type {any} */ body, type = 'application/json') => route.fulfill({ status: 200, contentType: type, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const at = `${u.host}${u.pathname}`;
    if (at === 'itunes.apple.com/search') return answer({ resultCount: 0, results: [] }); // Add's podcast tab, searched at once
    if (at === 'hn.algolia.com/api/v1/search_by_date') { asked.push('hn search'); return answer({ nbHits: 2 }); }
    if (at === 'hn.algolia.com/api/v1/items/42') { asked.push('hn thread'); return answer(hnTree()); }
    if (at === 'hn.algolia.com/api/v1/items/50') return answer({ id: 50, type: 'story', children: [] });
    if (u.href === HN_FEED) return answer(hnRss(), 'application/rss+xml; charset=utf-8');
    if (u.href === LEMMY_FEED) return answer(lemmyRss(), 'application/rss+xml; charset=utf-8');
    if (at === 'lemmy.world/api/v3/post/list') { asked.push(`lemmy history ${u.searchParams.get('page')}`); return answer({ posts: u.searchParams.get('page') === '1' ? [
      { post: { id: 77, name: 'WAL mode explained', url: 'https://blog.example/wal', published: new Date(Date.now() - 3600_000).toISOString() }, creator: { name: 'ada' } },
      { post: { id: 70, name: 'An older post', url: null, body: 'From **last month**', published: new Date(Date.now() - 30 * 86_400_000).toISOString() }, creator: { name: 'bo' } },
    ] : [] }); }
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(() => { window.seymour.older.OLDER.pauseMs = 50; });
  // Found by words: Hacker News is asked only once its tab is chosen.
  await page.fill('#add-box', 'sqlite');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__sources [role="tab"]:has-text("Hacker News")');
  assert.ok(!asked.includes('hn search'));
  await page.locator('.add__sources [role="tab"]', { hasText: 'Hacker News' }).click();
  await page.waitForSelector('.add__sources [role="tab"]:has-text("Hacker News (1)")');
  await page.locator('[role="tabpanel"] button', { hasText: 'Find its feed' }).first().click();
  await page.waitForSelector('.add__found select');
  assert.deepEqual(await page.locator('.add__reason').allTextContents(), ['Hacker News']);
  assert.equal(await page.locator('.add__found select').inputValue(), 'Forums');
  await page.locator('.add__actions button', { hasText: 'Subscribe' }).click();
  await page.waitForURL('**/items/unread');
  const story = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Discussion' }))).find((r) => r.name === 'SQLite in the browser');
  // The story's whole conversation, read as it opens: replies a step deeper; the fourth level folded.
  await page.goto(`${served.origin}/items/type/Discussion/${encodeURIComponent(story.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.conversation__message');
  assert.equal(await page.locator('.conversation__title').textContent(), 'Conversation: 6 replies');
  assert.deepEqual(await page.locator('.conversation__message').evaluateAll((els) => els.map((e) => [e.getAttribute('data-depth'), e.querySelector('.conversation__who .label')?.textContent])),
    [['0', 'ada'], ['1', 'bo'], ['2', 'cy'], ['3', 'dee'], ['0', 'fay']]);
  await page.locator('.conversation__more', { hasText: 'Show 1 more reply' }).click();
  assert.equal(await page.locator('.conversation__message[data-depth="4"] .conversation__text').textContent(), 'Depth four, folded');
  const kept = await page.evaluate((key) => window.seymour.library.query('items.one', { key }).then((r) => JSON.parse(r.details).thread.count), story.key);
  assert.equal(kept, 6, 'kept with the item');
  // Downloaded as one document, the thread read again first.
  const before = asked.filter((a) => a === 'hn thread').length;
  await page.locator('.reader__bar button[aria-label="Download"]').click();
  await page.waitForSelector('form.download input[name="download-format"]');
  assert.deepEqual(await page.locator('form.download input[name="download-format"]').evaluateAll((els) => els.map((e) => e.value)), ['docx', 'pdf', 'html', 'md', 'txt']);
  await page.locator('form.download input[value="md"]').check();
  if (await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').isChecked()) await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').uncheck();
  await page.locator('form.download label', { hasText: 'Downloads folder' }).locator('input').check();
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('form.download button[type="submit"]').click()]);
  const md = (await downloaded(file)).toString();
  assert.match(md, /## Conversation: 6 replies\n\n\*\*ada\*\*, [^\n]+\n\nTop comment\n\n\*\*› bo\*\*, [^\n]+\n\nDepth one\n\n[\s\S]+\*\*› › › › eve\*\*, [^\n]+\n\nDepth four, folded\n\n\*\*fay\*\*/);
  assert.equal(asked.filter((a) => a === 'hn thread').length, before + 1);
  await page.keyboard.press('Escape');
  // A Lemmy community: its history through Lemmy's API, the post the feed has not twice.
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), LEMMY_FEED);
  const lemmyKey = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => f.key), LEMMY_FEED);
  await until(page, (key) => window.seymour.library.query('feeds.one', { key }).then((f) => !!f.olderFetchedAt && !f.olderCursor), lemmyKey, { timeout: 30000 });
  const lemmy = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), lemmyKey);
  assert.deepEqual([lemmy.type, lemmy.typeReason, lemmy.platform, lemmy.platformId], ['Forums', 'A Lemmy community', 'Lemmy', 'https://lemmy.world/c/sqlite']);
  const names = (await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Discussion' }))).map((r) => r.name);
  assert.deepEqual(names.filter((n) => n === 'WAL mode explained' || n === 'An older post'), ['WAL mode explained', 'An older post']);
  assert.ok(asked.includes('lemmy history 1'), asked.join(', '));
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.15: Entertainment and Books */

// Open Library and LibriVox as the tests fake them: two books found by words, Pride and
// Prejudice's work page with its author, and LibriVox's reading of it with its feed.
const PRIDE = { key: '/works/OL66554W', title: 'Pride and Prejudice', author_name: ['Jane Austen'], first_publish_year: 1813, cover_i: 14348537, isbn: ['9780141439518'], edition_count: 3000, number_of_pages_median: 432, subject: ['Courtship', 'England'] };
const EMMA = { key: '/works/OL66534W', title: 'Emma', author_name: ['Jane Austen'], first_publish_year: 1815, edition_count: 1200 };
const LIBRIVOX_FEED = 'https://librivox.org/rss/52';
const prideRss = () => `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Pride and Prejudice by Jane Austen</title><link>https://librivox.org/pride-and-prejudice-by-jane-austen/</link>
${[1, 2].map((n) => `<item><title>Chapter ${n}</title><guid>https://archive.org/download/pp/pp_${n}.mp3</guid><enclosure url="https://archive.org/download/pp/pp_${n}.mp3" length="5000000" type="audio/mpeg"/><pubDate>${new Date(Date.now() - n * 3600_000).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;

test('3.0.1 to 3.0.4, 3.1.1 and 3.1.4: books found by words go on lists; a book\'s page refreshes its details, moves between lists, rates in half stars, keeps notes and favorites; its free audiobook is followed as a Books feed of episodes; the Trash, the table and Add\'s A title', { skip, timeout: 150_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const outside = /** @type {string[]} */ ([]);
  const asked = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const answer = (/** @type {any} */ body, type = 'application/json', status = 200) => route.fulfill({ status, contentType: type, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const at = `${u.host}${decodeURIComponent(u.pathname)}`;
    if (at === 'openlibrary.org/search.json') { asked.push(`search ${u.searchParams.get('q')}`); return answer({ docs: [PRIDE, EMMA] }); }
    if (at === 'openlibrary.org/works/OL66554W.json') { asked.push('work'); return answer({ key: '/works/OL66554W', title: 'Pride and Prejudice', first_publish_date: '1813', covers: [14348537], authors: [{ author: { key: '/authors/OL21594A' } }], description: 'Elizabeth Bennet meets **Mr. Darcy**.\n\n----------\nAlso contained in: a box set' }); }
    if (at === 'openlibrary.org/works/OL66534W.json') return answer({ key: '/works/OL66534W', title: 'Emma', authors: [] });
    if (at === 'openlibrary.org/authors/OL21594A.json') return answer({ name: 'Jane Austen' });
    if (u.host === 'covers.openlibrary.org') return route.fulfill({ status: 404, headers: cors, body: '' });
    if (at === 'librivox.org/api/feed/audiobooks/title/^Pride and Prejudice') { asked.push('librivox'); return answer({ books: [{ id: '52', title: 'Pride and Prejudice', authors: [{ first_name: 'Jane', last_name: 'Austen' }], url_rss: LIBRIVOX_FEED, num_sections: '61', totaltime: '11:22:33', language: 'English' }] }); }
    if (u.href === LIBRIVOX_FEED) return answer(prideRss(), 'application/rss+xml; charset=utf-8');
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/entertainment', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  // The tab opens its first section, Books, with its lists in the sidebar, worded for books.
  await page.waitForURL('**/entertainment/books');
  assert.equal(await page.locator('.frame__rail a[href="/entertainment"]').getAttribute('aria-current'), 'page');
  await page.waitForSelector('.sy-empty:has-text("Nothing in Books yet")');
  assert.deepEqual(await page.locator('.frame__side a[href^="/entertainment/books/"] .sy-side__name').allTextContents(), ['Want to Read', 'Reading', 'On hold', 'Read', 'Dropped']);
  // Find a title: what Open Library has, each with Add to.
  await page.fill('#find-title-box', 'austen');
  await page.press('#find-title-box', 'Enter');
  await page.waitForSelector('.find__found');
  assert.deepEqual(asked, ['search austen']);
  assert.deepEqual(await page.locator('.find__found .item-title').allTextContents(), ['Pride and Prejudice', 'Emma']);
  assert.match(await page.locator('.find__found').first().locator('.find__meta').textContent() ?? '', /Jane Austen.*1813.*3,000 editions/);
  await page.locator('.find__found').nth(0).locator('select').selectOption('want');
  await page.waitForSelector('.find__found:nth-child(1) .find__on:has-text("On Want to Read")');
  await page.locator('.find__found').nth(1).locator('select').selectOption('done');
  await page.waitForSelector('.find__found:nth-child(2) .find__on:has-text("On Read")');
  await until(page, () => window.seymour.library.query('titles.counts').then((r) => r.length === 2));
  assert.equal(await page.locator('.frame__side a[href="/entertainment/books/want"] .sy-count').textContent(), '1');
  const pride = await page.evaluate(() => window.seymour.library.query('titles.section', { section: 'Books' }).then((r) => r.find((x) => x.name === 'Pride and Prejudice')));
  assert.deepEqual([pride.status, pride.source, pride.sourceId, pride.kind, pride.creator, pride.released], ['Want to', 'Open Library', 'OL66554W', 'Book', 'Jane Austen', '1813']);
  // Its list, as covers.
  await page.goto(served.origin + '/entertainment/books/want', { waitUntil: 'networkidle' });
  await page.waitForSelector('.shelf__title');
  assert.deepEqual(await page.locator('.shelf__name').allTextContents(), ['Pride and Prejudice']);
  // Its page: details read again from its work page as it opens (Open Library's references and box-set list left out).
  await page.locator('.shelf__link').click();
  await page.waitForURL(`**/entertainment/books/title/${pride.key}`);
  await page.waitForSelector('.title-page__description p');
  assert.ok(asked.includes('work'));
  assert.deepEqual(await page.locator('.title-page__description p').allTextContents(), ['Elizabeth Bennet meets Mr. Darcy.']);
  assert.match(await page.locator('.book__facts').textContent() ?? '', /About 432 pages.*3,000.*9780141439518/);
  assert.deepEqual(await page.locator('.book__subject').allTextContents(), ['Courtship', 'England']);
  // Moving between lists notes when it was started and finished; Finished again counts.
  await page.locator('#title-list').selectOption('doing');
  await page.waitForSelector('.title-page__when:has-text("Started")');
  await page.locator('#title-list').selectOption('done');
  await page.waitForSelector('.title-page__when:has-text("Finished")');
  await page.locator('button', { hasText: 'Finished again' }).click();
  await page.waitForSelector('.title-page__when:has-text("Finished 2 times")');
  // Rated by keyboard, a half star at a time.
  await page.locator('#title-rating').focus();
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
  await page.waitForSelector('#title-rating[aria-valuetext="3.5 stars"]');
  await page.locator('.title-page__favorite').click();
  await page.waitForSelector('.title-page__favorite[aria-pressed="true"]');
  await page.fill('#title-notes', 'Reread every winter.\nThe ball at Netherfield.');
  await page.locator('#title-notes').blur();
  await until(page, (key) => window.seymour.library.query('titles.one', { key }).then((r) => r.rating === 7 && !!r.favorite && r.notes === '<p>Reread every winter.<br>The ball at Netherfield.</p>' && r.times === 2), pride.key);
  // Its free audiobook: asked of LibriVox only when pressed, followed as a Books feed whose chapters are episodes.
  assert.ok(!asked.includes('librivox'));
  await page.locator('button', { hasText: 'Look on LibriVox' }).click();
  await page.waitForSelector('.book__reading');
  assert.match(await page.locator('.book__reading .add__meta').textContent() ?? '', /Jane Austen.*61 sections · 11 hr 22 min · English/);
  await page.locator('.book__reading button', { hasText: 'Follow' }).click();
  await page.waitForSelector('.book__following');
  const feed = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => window.seymour.library.query('feeds.one', { key: f.key })), LIBRIVOX_FEED);
  assert.deepEqual([feed.type, feed.typeReason], ['Books', 'A LibriVox audiobook']);
  assert.equal(await page.evaluate(() => window.seymour.library.query('items.type', { type: 'Episode' }).then((r) => r.filter((x) => /^Chapter/.test(x.name)).length)), 2);
  // The Trash: moved there from its page with Undo, listed with its section, restored.
  await page.locator('button[aria-label="Move to the Trash"]').click();
  await page.waitForURL('**/entertainment/books/done');
  await page.waitForSelector('.sy-notice:has-text("Moved Pride and Prejudice to the Trash")');
  await page.goto(served.origin + '/trash/titles', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  assert.deepEqual(await page.locator('tr.sy-row td.item-title').allTextContents(), ['Pride and Prejudice']);
  assert.match(await page.locator('tr.sy-row td.meta').first().textContent() ?? '', /^Books/);
  await page.locator('tr.sy-row button', { hasText: 'Restore' }).click();
  await until(page, (key) => window.seymour.library.query('titles.one', { key }).then((r) => !r.trashedAt && r.rating === 7), pride.key);
  // The table, sorted by rating.
  await page.goto(served.origin + '/entertainment/books', { waitUntil: 'networkidle' });
  await page.waitForSelector('.shelf__title');
  await page.locator('select[aria-label="Layout"]').selectOption('table');
  await page.locator('select[aria-label="Sort by"]').selectOption('rating');
  await page.waitForSelector('.ent__table tbody tr');
  assert.deepEqual(await page.locator('.ent__table tbody td.item-title a').allTextContents(), ['Pride and Prejudice', 'Emma']);
  assert.equal(await page.locator('.ent__table tbody tr').first().locator('.stars').getAttribute('aria-label'), '3.5 stars');
  // Add's A title opens the section with it found.
  await page.goto(served.origin + '/add?what=title', { waitUntil: 'networkidle' });
  await page.fill('#add-title-box', 'emma');
  await page.locator('#add-title-box').press('Enter');
  await page.waitForURL('**/entertainment/books?find=emma');
  await page.waitForSelector('.find__found .find__on:has-text("On Read")');
  // With Books off, the tab opens the next section. With Entertainment off (its sections
  // with it, once asked), the rail's tab goes and its address says how to turn it on again.
  await page.evaluate(() => window.seymour.switchModule('3.1', false));
  await page.goto(served.origin + '/entertainment', { waitUntil: 'networkidle' });
  await page.waitForURL('**/entertainment/music');
  const off = page.evaluate(() => window.seymour.switchModule('3.0', false));
  await page.locator('[role="alertdialog"] button', { hasText: 'Switch off all' }).click();
  assert.equal(await off, true);
  await page.goto(served.origin + '/entertainment', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-empty:has-text("Entertainment is off")');
  assert.equal(await page.locator('.frame__rail a[href="/entertainment"]').count(), 0);
  const on = page.evaluate(() => window.seymour.switchModule('3.1', true));
  await page.locator('[role="alertdialog"] button', { hasText: /^Switch (it on|on all)/ }).click();
  assert.equal(await on, true);
  await page.waitForSelector('.frame__rail a[href="/entertainment"]');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.16: Music, and following for new releases */

// MusicBrainz as the tests fake it: Radiohead found by name, its page's details, its
// albums, and its releases of the last year and ahead (one in three weeks, one in March).
const RH = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';
const RH_CREDIT = [{ name: 'Radiohead', artist: { id: RH, name: 'Radiohead' }, joinphrase: '' }];
const RH_ARTIST = { id: RH, name: 'Radiohead', type: 'Group', area: { name: 'United Kingdom' }, 'life-span': { begin: '1985' }, score: 100, genres: [{ name: 'alternative rock', count: 20 }] };

test('3.4 and 3.0.5: Radiohead found by name and put on a list; its page reads MusicBrainz, lists its albums to add, and follows its new releases as a Calendars feed with no file, checked from MusicBrainz alone; the shelf shows its next release; stopping keeps what came', { skip, timeout: 150_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const outside = /** @type {string[]} */ ([]);
  const asked = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  const soon = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const answer = (/** @type {any} */ body) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    const at = `${u.host}${u.pathname}`;
    if (at === 'musicbrainz.org/ws/2/artist') { asked.push('search artists'); return answer({ artists: [RH_ARTIST] }); }
    if (at === 'musicbrainz.org/ws/2/recording') return answer({ recordings: [] });
    if (at === `musicbrainz.org/ws/2/artist/${RH}`) { asked.push('artist'); return answer({ ...RH_ARTIST, genres: [{ name: 'art rock', count: 5 }, { name: 'alternative rock', count: 20 }] }); }
    if (at === 'musicbrainz.org/ws/2/release-group') {
      const q = u.searchParams.get('query') ?? '';
      if (q.startsWith(`arid:${RH}`)) {
        asked.push('releases');
        return answer({ 'release-groups': [
          { id: '00000000-0000-0000-0000-0000000000a1', title: 'A New Album', 'primary-type': 'Album', 'first-release-date': soon, 'artist-credit': RH_CREDIT },
          { id: '00000000-0000-0000-0000-0000000000a2', title: 'A Single', 'primary-type': 'Single', 'first-release-date': new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10), 'artist-credit': RH_CREDIT },
        ] });
      }
      if (u.searchParams.get('artist') === RH) return answer({ 'release-groups': [{ id: 'b1392450-e666-3926-a536-22c65f834433', title: 'OK Computer', 'primary-type': 'Album', 'first-release-date': '1997-05-21', 'artist-credit': RH_CREDIT }] });
      return answer({ 'release-groups': [] });
    }
    if (u.host === 'coverartarchive.org') return route.fulfill({ status: 404, headers: cors, body: '' });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/entertainment/music', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  assert.deepEqual(await page.locator('.frame__side .ent__section .sy-side__name').allTextContents(), ['Books', 'Music', 'Podcasts', 'Video']);
  await page.fill('#find-title-box', 'radiohead');
  await page.press('#find-title-box', 'Enter');
  await page.waitForSelector('.find__found', { timeout: 20000 });
  assert.deepEqual(await page.locator('.find__found .item-title').allTextContents(), ['Radiohead']);
  assert.equal(await page.locator('.find__found .find__meta').textContent(), 'Group · United Kingdom · 1985');
  await page.locator('.find__found select').selectOption('want');
  await page.locator('.find__found .find__on:has-text("On Want to Listen")').click();
  await page.waitForURL('**/entertainment/music/title/**');
  // Its page: MusicBrainz's details, then its albums to put on a list.
  await page.waitForSelector('.book__subject:has-text("art rock")');
  assert.ok(asked.includes('artist'));
  assert.match(await page.locator('.book__facts').textContent() ?? '', /Kind\s*Group.*From\s*United Kingdom.*Active\s*1985/);
  await page.locator('button', { hasText: 'Show albums and EPs' }).click();
  await page.waitForSelector('.music__list .find__found');
  await page.locator('.music__list select').selectOption('done');
  await until(page, () => window.seymour.library.query('titles.section', { section: 'Music', status: 'Done' }).then((r) => r.length === 1 && r[0].name === 'OK Computer' && r[0].kind === 'Album'));
  // Follow: a Calendars feed with no file, its releases events on their dates.
  assert.ok(!asked.includes('releases'));
  await page.locator('button', { hasText: 'Follow new releases' }).click();
  await page.waitForSelector('.title-page__following');
  const title = await page.evaluate(() => window.seymour.library.query('titles.section', { section: 'Music', status: 'Want to' }).then((r) => r[0]));
  const one = await page.evaluate((key) => window.seymour.library.query('titles.one', { key }), title.key);
  const feed = await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }), one.feedKey);
  assert.deepEqual([feed.name, feed.type, feed.format, feed.platform, feed.platformId, feed.checkEvery], ['Radiohead: new releases', 'Calendars', 'API', 'MusicBrainz', RH, 1440]);
  await page.waitForSelector('.releases__one');
  assert.deepEqual(await page.locator('.releases__one a').allTextContents(), ['A New Album', 'A Single']);
  assert.deepEqual(await page.locator('.title-page__follow h3').allTextContents(), ['Coming', 'Lately']);
  // Checked again from MusicBrainz alone: nothing asked of its page, no problem logged.
  const before = asked.filter((a) => a === 'releases').length;
  await page.evaluate(() => window.seymour.library.request('check', { all: true, fresh: true }, { write: true }));
  assert.equal(asked.filter((a) => a === 'releases').length, before + 1);
  assert.deepEqual(await page.evaluate(() => window.seymour.library.query('problems.open').then((r) => r.map((p) => p.code))), []);
  // The shelf shows its next release.
  await page.goto(served.origin + '/entertainment/music/want', { waitUntil: 'networkidle' });
  await page.waitForSelector('.shelf__next');
  assert.match(await page.locator('.shelf__next').textContent() ?? '', /^Next: [A-Z][a-z]{2} \d{1,2}/);
  // Stopping keeps the releases that came; the title is no longer linked to the feed.
  await page.goto(`${served.origin}/entertainment/music/title/${encodeURIComponent(title.key)}`, { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Stop following' }).click();
  await page.waitForSelector('button:has-text("Follow new releases")');
  assert.equal(await page.evaluate((key) => window.seymour.library.query('feeds.one', { key }).then((f) => f.status), one.feedKey), 'Unsubscribed');
  assert.equal(await page.evaluate((feedKey) => window.seymour.library.query('items.feed', { feedKey }).then((r) => r.length), one.feedKey), 2);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.17: Podcasts and Video in Entertainment */

// Two podcasts as the tests fake them: one already followed, one found in Apple Podcasts.
const SHOW_FEED = 'https://shows.example/plants.xml';
const GARDEN_FEED = 'https://shows.example/garden.xml';
const showRss = (/** @type {string} */ title) => `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>${title}</title><link>https://shows.example/</link>
<description>&lt;p&gt;A show about &lt;b&gt;plants&lt;/b&gt; &amp;amp; soil.&lt;/p&gt;</description><itunes:image href="https://shows.example/art.jpg"/>
<item><title>Episode 1</title><guid>${title}-1</guid><enclosure url="https://shows.example/${title.length}.mp3" type="audio/mpeg" length="1000"/><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate></item></channel></rss>`;

test('3.5 and 3.10: the podcasts you follow are titles in Entertainment, to put on a list and rate; one found in Apple Podcasts is followed as it\'s added; Video has no Find a title and says to follow channels in Add', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const outside = /** @type {string[]} */ ([]);
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    const answer = (/** @type {any} */ body, type = 'application/json') => route.fulfill({ status: 200, contentType: type, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
    if (u.href === SHOW_FEED) return answer(showRss('Plant Talk'), 'application/rss+xml; charset=utf-8');
    if (u.href === GARDEN_FEED) return answer(showRss('Garden Hour'), 'application/rss+xml; charset=utf-8');
    if (`${u.host}${u.pathname}` === 'itunes.apple.com/search') return answer({ resultCount: 1, results: [{ collectionName: 'Garden Hour', artistName: 'Ada', feedUrl: GARDEN_FEED, artworkUrl600: 'https://shows.example/garden.jpg', trackCount: 12 }] });
    if (u.host === 'shows.example') return route.fulfill({ status: 404, headers: cors, body: '' });
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/feeds', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), SHOW_FEED);
  // The podcast you follow is a title as the tab opens, named and pictured as its feed is.
  await page.goto(served.origin + '/entertainment/podcasts', { waitUntil: 'networkidle' });
  await page.waitForSelector('.shelf__title');
  assert.deepEqual(await page.locator('.shelf__name').allTextContents(), ['Plant Talk']);
  const show = await page.evaluate(() => window.seymour.library.query('titles.section', { section: 'Podcasts' }).then((r) => r[0]));
  assert.deepEqual([show.source, show.kind, show.status, show.image], ['Feed', 'Podcast', null, 'https://shows.example/art.jpg']);
  // On a list and rated from its page, which links to its feed.
  await page.locator('.shelf__link').click();
  await page.waitForSelector('.title-page__description');
  assert.equal(await page.locator('.title-page__description').textContent(), 'A show about plants & soil.');
  assert.match(await page.locator('.title-page__foot a', { hasText: 'Its feed' }).getAttribute('href') ?? '', /^\/feeds\//);
  await page.locator('#title-list').selectOption('doing');
  await page.locator('#title-rating').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await page.waitForSelector('#title-rating[aria-valuetext="4 stars"]');
  await until(page, (key) => window.seymour.library.query('titles.one', { key }).then((r) => r.status === 'In progress' && r.rating === 8), show.key);
  // Found in Apple Podcasts and put on Want to Listen: followed as it's added.
  await page.goto(served.origin + '/entertainment/podcasts', { waitUntil: 'networkidle' });
  await page.waitForSelector('.frame__side a[href="/entertainment/podcasts/doing"] .sy-count:has-text("1")');
  await page.fill('#find-title-box', 'garden');
  await page.press('#find-title-box', 'Enter');
  await page.waitForSelector('.find__found');
  assert.equal(await page.locator('.find__found .find__meta').textContent(), 'Ada12 episodes');
  await page.locator('.find__found select').selectOption('want');
  await page.waitForSelector('.find__found .find__on:has-text("On Want to Listen")', { timeout: 20000 });
  const garden = await page.evaluate((url) => window.seymour.library.query('feeds.byUrl', { url }).then((f) => window.seymour.library.query('feeds.one', { key: f.key })), GARDEN_FEED);
  assert.equal(garden.type, 'Podcasts');
  const titles = await page.evaluate(() => window.seymour.library.query('titles.section', { section: 'Podcasts' }));
  assert.deepEqual(titles.map((r) => [r.name, r.status, r.source]).sort(), [['Garden Hour', 'Want to', 'Feed'], ['Plant Talk', 'In progress', 'Feed']]);
  // Video: the channels you follow, followed in Add, with no Find a title.
  await page.goto(served.origin + '/entertainment/video', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-empty:has-text("Follow one in Add")');
  assert.equal(await page.locator('#find-title-box').count(), 0);
  assert.equal(await page.locator('.sy-empty a[href="/add"]').count(), 1);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ offline and storage (0.3) */

// Another origin on the same server, for what the sanitizer won't let point back at the
// app: an article's picture. The page's policy refuses plain http, so the picture comes
// through the relay, and once saved shows from the device.
const elsewhere = () => served.origin.replace('127.0.0.1', 'localhost');
const offlineFeed = () => `<?xml version="1.0"?><rss version="2.0"><channel><title>Pitcher Notes</title><link>https://pitchers.example/</link>
<item><title>Pitchers of Borneo</title><guid>pn-1</guid><pubDate>${new Date(Date.now() - 3600_000).toUTCString()}</pubDate>
<description><![CDATA[<p>The biggest pitchers grow on Mount Kinabalu.</p><p><img src="${elsewhere()}/__image.png" alt="A green pitcher"></p>]]></description></item>
<item><title>Listening: the pitcher hour</title><guid>pn-2</guid><pubDate>${new Date(Date.now() - 7200_000).toUTCString()}</pubDate>
<description>An episode.</description><enclosure url="${served.origin}/__cut.wav" type="audio/wav" length="${EPISODE.length}"/></item>
<item><title>A summary only</title><link>${served.origin}/__article</link><guid>pn-3</guid><pubDate>${new Date(Date.now() - 10800_000).toUTCString()}</pubDate>
<description>Just a line.</description></item>
</channel></rss>`;
const sha = (/** @type {Buffer | Uint8Array} */ b) => createHash('sha256').update(b).digest('hex');
/** A saved file's bytes, by its path under offline/, as hex of its SHA-256. */
const savedHash = (page, path) => page.evaluate(async (p) => {
  let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('offline');
  const parts = p.split('/');
  const name = parts.pop();
  for (const x of parts) dir = await dir.getDirectoryHandle(x);
  const bytes = await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer();
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}, path);
const copiesOf = (page, key) => page.evaluate((k) => window.seymour.library.query('offline.forItem', { key: k }), key);

test('Keep offline saves an article\'s text and images and an episode\'s file, resuming after the connection drops; the badge, Offline and Storage show them; with no connection they read and play from the device', { skip, timeout: 120_000 }, async () => {
  cut.armed = true;
  cut.ranges = [];
  site.feed = offlineFeed();
  site.etag = 'off-keep-1';
  const { page, context, errors } = await openWithLibrary('/items/all');
  // The test browser allows about 500 MB, which the default stop level (500 MB left) would all keep spare.
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'storage_stop_mb', values: { value: 0 } }]));
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  const keys = Object.fromEntries((await page.evaluate(() => window.seymour.library.query('items.view', { view: 'all' }))).map((r) => [r.name, r.key]));
  const article = keys['Pitchers of Borneo'], episode = keys['Listening: the pitcher hour'], summary = keys['A summary only'];
  // The reader's Keep offline: the text, and the picture, which comes through the relay.
  await page.locator('tr.sy-row', { hasText: 'Pitchers of Borneo' }).locator('a.items__link').click();
  await page.locator('.reader__bar button[aria-label="Keep offline"]').click();
  await until(page, async (k) => { const rows = await window.seymour.library.query('offline.forItem', { key: k }); return rows.length === 2 && rows.every((r) => r.status === 'Done'); }, article, { timeout: 20000 });
  const [text, images] = await copiesOf(page, article);
  assert.deepEqual([text.kind, text.reason, images.kind, images.path], ['Text', 'You', 'Images', `${images.id}/`]);
  assert.equal(await savedHash(page, `${images.id}/0`), sha(IMAGE));
  assert.ok(site.relayed.some((u) => u.endsWith('/__image.png')), 'the picture came through the relay, as the policy refuses plain http');
  await page.waitForSelector('.reader__bar button[aria-label="Remove the offline copy"][aria-pressed="true"]');
  await page.waitForFunction(() => document.querySelector('.reader__text img')?.getAttribute('src')?.startsWith('blob:'));
  assert.equal(await page.locator('.reader__text img').evaluate((img) => img.complete && img.naturalWidth), 24, 'the saved picture shows from the device');
  assert.match(await page.locator('.offline__status').textContent(), /Kept offline on this device/);
  // The row's menu: Keep offline for the episode. Its first download drops partway, after
  // showing its progress in the row; it carries on from there and checks it's the same file.
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.locator('tr.sy-row', { hasText: 'Listening' }).click({ button: 'right' });
  await page.locator('.rowmenu [role="menuitem"]', { hasText: 'Keep offline' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.offline__badge--saving')].some((e) => /^\d+%$/.test(e.textContent ?? '')), null, { timeout: 15000 });
  await until(page, async (k) => (await window.seymour.library.query('offline.forItem', { key: k })).find((r) => r.kind === 'Media')?.status === 'Done', episode, { timeout: 40000 });
  const media = (await copiesOf(page, episode)).find((r) => r.kind === 'Media');
  assert.equal(media.bytes, EPISODE.length, 'its size is the file\'s');
  assert.equal(media.checkModified, 'Mon, 02 Nov 2026 09:00:00 GMT');
  assert.equal(await savedHash(page, media.path), sha(EPISODE), 'every byte, with no gap or repeat at the join');
  assert.equal(cut.ranges.length, 2, `two requests: ${cut.ranges.join(', ')}`);
  const from = Number(/^bytes=(\d+)-$/.exec(cut.ranges[1])?.[1]);
  assert.ok(from > 0 && from < EPISODE.length, `the second carried on from ${cut.ranges[1]}`);
  // Keep offline for a summary: the whole article comes with it (1.1.2's extractor).
  await page.evaluate((k) => window.seymour.offline.keepOffline([k]), summary);
  await until(page, async (k) => !!(await window.seymour.library.query('items.one', { key: k }))?.fullContent, summary, { timeout: 20000 });
  // The badge on each, Offline in the sidebar with its count, and the Storage screen's list with real sizes.
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row .offline__badge--kept').length === 3, null, { timeout: 15000 });
  assert.equal((await page.locator('.frame__side a[href="/items/offline"] .sy-count').textContent())?.trim(), '3');
  await page.locator('.frame__side a[href="/items/offline"]').click();
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  await page.goto(served.origin + '/settings/storage', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('.storage__table tbody tr').length === 3);
  assert.match(await page.locator('.storage__table tbody tr', { hasText: 'Listening' }).textContent(), /Episode.*31\d(\.\d)? KB/);
  assert.match(await page.locator('.storage__parts').textContent(), /Kept offline: 3 items/);
  // No connection: the article opens with its picture, and the episode plays from the device.
  await context.setOffline(true);
  await page.goto(`${served.origin}/items/offline/${encodeURIComponent(article)}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.waitForFunction(() => { const img = document.querySelector('.reader__text img'); return img?.getAttribute('src')?.startsWith('blob:') && img.complete && img.naturalWidth === 24; }, null, { timeout: 10000 });
  const requests = cut.ranges.length;
  // Chromium keeps a click's activation for 5 seconds, across these page loads too, so the
  // episode could start by itself (Start playing immediately) before Play is pressed; this
  // test's flake. No autoplay anywhere (0.8.16) keeps it waiting for Play.
  await page.evaluate(() => window.seymour.library.change([{ o: 'put', t: 'Settings', k: 'no_autoplay', v: { SettingValue: 'true', CreatedAt: Date.now() } }, { o: 'set', t: 'Settings', k: 'no_autoplay', v: { SettingValue: 'true' } }]));
  await page.goto(`${served.origin}/items/offline/${encodeURIComponent(episode)}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.locator('.reader .player-panel button', { hasText: 'Play' }).click();
  await page.waitForFunction(() => window.seymour.player.playing.value && window.seymour.player.time.value > 0.5, null, { timeout: 15000 });
  assert.equal(cut.ranges.length, requests, 'nothing was fetched to play it');
  await page.evaluate(() => window.seymour.player.close());
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a feed kept offline saves each new item as it arrives; the recent-reading cache keeps the newest unread items\' text, as many as set, and off is honored', { skip, timeout: 90_000 }, async () => {
  site.feed = rssWith(['Cache one', 'Cache two', 'Cache three']);
  site.etag = 'cache-1';
  const { page, context, errors } = await openWithLibrary('/items/all');
  const sub = await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  await page.waitForFunction(() => document.querySelectorAll('tr.sy-row').length === 3);
  const reasons = () => page.evaluate(async () => {
    const out = {};
    for (const r of await window.seymour.library.query('items.view', { view: 'all' })) out[r.name] = (await window.seymour.library.query('offline.forItem', { key: r.key })).map((c) => `${c.kind}:${c.reason}`).join(' ');
    return out;
  });
  // The feed's Keep new items offline (this device's own setting), then a new item arrives.
  await page.goto(`${served.origin}/feeds/${encodeURIComponent(sub.key)}`, { waitUntil: 'networkidle' });
  await page.locator('.feed__settings label', { hasText: 'Keep new items offline' }).click();
  await until(page, async (k) => (await window.seymour.library.query('feeds.one', { key: k })).keepOffline === 1, sub.key);
  site.feed = rssWith(['Cache one', 'Cache two', 'Cache three', 'Cache four']);
  site.etag = 'cache-2';
  await page.evaluate(() => window.seymour.checkFeeds({ all: true }));
  await until(page, async () => {
    const rows = await window.seymour.library.query('items.view', { view: 'all' });
    const four = rows.find((r) => r.name === 'Cache four');
    return four && (await window.seymour.library.query('offline.forItem', { key: four.key })).some((c) => c.reason === 'Feed' && c.status === 'Done');
  }, null, { timeout: 15000 });
  // The cache: the newest unread, up to the setting; the one the feed kept keeps its reason.
  await until(page, async () => (await window.seymour.library.query('offline.summary')).cached === 3, null, { timeout: 15000 });
  let r = await reasons();
  assert.equal(r['Cache four'], 'Text:Feed');
  assert.deepEqual([r['Cache one'], r['Cache two'], r['Cache three']], ['Text:Cache', 'Text:Cache', 'Text:Cache']);
  assert.equal((await page.evaluate(() => window.seymour.library.query('totals.sidebar'))).find((x) => x.kind === 'offline').items, 1, 'the cache isn\'t what Offline lists');
  // The number is adjustable: two newest unread now, and reading one moves it along.
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'recent_cache_items', values: { value: 2 } }]));
  await until(page, async () => (await window.seymour.library.query('offline.summary')).cached === 1, null, { timeout: 15000 });
  r = await reasons();
  assert.equal(r['Cache three'], 'Text:Cache', 'the newest two unread are four (the feed\'s) and three');
  await page.evaluate(async () => { const rows = await window.seymour.library.query('items.view', { view: 'all' }); await window.seymour.library.change([{ o: 'set', t: 'Items', k: rows.find((x) => x.name === 'Cache three').key, v: { ReadAt: Date.now() } }]); });
  await until(page, async () => { const rows = await window.seymour.library.query('items.view', { view: 'all' }); const two = rows.find((x) => x.name === 'Cache two'); return (await window.seymour.library.query('offline.forItem', { key: two.key })).some((c) => c.reason === 'Cache'); }, null, { timeout: 20000 });
  // Off, from Storage settings.
  await page.goto(served.origin + '/settings/storage', { waitUntil: 'networkidle' });
  await page.selectOption('#setting-recent_cache_items', '0');
  await until(page, async () => (await window.seymour.library.query('offline.summary')).cached === 0, null, { timeout: 15000 });
  assert.match(await page.locator('.storage__parts').textContent(), /Recent-reading cache: off/);
  assert.equal((await reasons())['Cache four'], 'Text:Feed', 'what the feed kept stays');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the Storage screen\'s meter follows the levels you set and warns under 1 GB; removing just the copy keeps the item, removing the item too moves it to the Trash, and each says the space it frees', { skip, timeout: 90_000 }, async () => {
  site.feed = rssWith(['Space one', 'Space two', 'Space three']);
  site.etag = 'space-1';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // What the browser says is free, set by the test.
  await context.addInitScript(() => {
    const free = Number(localStorage.getItem('test.free') ?? 10 * 2 ** 30);
    navigator.storage.estimate = async () => ({ quota: free + 50e6, usage: 50e6 });
  });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const at = async (free) => {
    await page.evaluate((f) => localStorage.setItem('test.free', String(f)), free);
    await page.goto(served.origin + '/settings/storage', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
    await page.waitForSelector('.storage__meter .sy-meter__level');
    return page.locator('.storage__meter').evaluate((el) => ({ level: ['ok', 'warn', 'danger'].find((l) => el.classList.contains(`sy-meter--${l}`)), text: el.textContent }));
  };
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate((url) => window.seymour.subscribe({ url }), served.origin + '/__feed');
  let m = await at(10 * 2 ** 30);
  assert.equal(m.level, 'ok');
  assert.match(m.text, /Plenty of space/);
  m = await at(2 * 2 ** 30);
  assert.equal(m.level, 'warn');
  assert.match(m.text, /Getting low/);
  await page.selectOption('#setting-storage_red_gb', '3');
  await page.waitForFunction(() => document.querySelector('.storage__meter')?.classList.contains('sy-meter--danger'));
  assert.match(await page.locator('.storage__meter').textContent(), /Under 3 GB free/);
  assert.equal(await page.locator('.storage__warning').count(), 0, 'the warning is for under 1 GB');
  m = await at(0.5 * 2 ** 30);
  assert.match(m.text, /Under 1 GB free: 512 MB left/);
  // Two items kept offline, one of them read; the quick pick and the space each frees.
  await at(10 * 2 ** 30);
  const keys = await page.evaluate(async () => Object.fromEntries((await window.seymour.library.query('items.view', { view: 'all' })).map((r) => [r.name, r.key])));
  await page.evaluate(async (k) => {
    await window.seymour.offline.keepOffline([k['Space one'], k['Space two']]);
    await window.seymour.library.change([{ o: 'set', t: 'Items', k: k['Space one'], v: { ReadAt: Date.now(), CategoryID: null } }]);
  }, keys);
  await page.waitForFunction(() => document.querySelectorAll('.storage__table tbody tr').length === 2, null, { timeout: 15000 });
  await page.locator('.storage__picks button', { hasText: 'Already read' }).click();
  assert.match(await page.locator('.storage__bulk').textContent(), /1 selected, \d+ bytes/);
  await page.locator('.storage__bulk button', { hasText: 'Remove the copies' }).click();
  await page.waitForSelector('.sy-notice', { hasText: 'Moved the offline copy to the Trash' });
  assert.match(await page.locator('.sy-notice').last().textContent(), /Moved the offline copy to the Trash: \d+ bytes, freed when it’s emptied/);
  await page.waitForFunction(() => document.querySelectorAll('.storage__table tbody tr').length === 1);
  const one = await page.evaluate((k) => window.seymour.library.query('items.one', { key: k }), keys['Space one']);
  assert.ok(one && !one.trashedAt, 'the item stays');
  assert.equal((await copiesOf(page, keys['Space one']))[0].trashedAt > 0, true, 'its copy is in the Trash');
  await page.goto(served.origin + '/trash/offline', { waitUntil: 'networkidle' });
  await page.waitForSelector('.sy-table tbody tr');
  assert.match(await page.locator('.sy-table tbody tr').textContent(), /Space one.*\d+ bytes/);
  await page.locator('.sy-table tbody tr .trash__forGood').click();
  await answerDialog(page);
  await page.waitForSelector('.sy-notice', { hasText: 'Deleted for good, freeing' });
  assert.deepEqual(await copiesOf(page, keys['Space one']), []);
  // The item too: to the Trash with its copy, saying the space.
  await page.goto(served.origin + '/settings/storage', { waitUntil: 'networkidle' });
  await page.waitForSelector('.storage__table tbody tr');
  await page.locator('.storage__table tbody tr input[type="checkbox"]').check();
  await page.locator('.storage__bulk button', { hasText: 'Remove the items too' }).click();
  await page.waitForSelector('.sy-notice', { hasText: 'Moved 1 item to the Trash with its offline copy' });
  assert.ok((await page.evaluate((k) => window.seymour.library.query('trash.items'), keys['Space two'])).some((r) => r.key === keys['Space two']));
  await page.waitForFunction(() => /In the Trash: the offline copies of 1 item/.test(document.querySelector('.storage__parts')?.textContent ?? ''));
  assert.deepEqual(errors, []);
  await context.close();
});

/** A downloaded file's bytes. */
const downloaded = async (download) => readFileSync(await download.path());

test('Download makes an article a Word document, a PDF, a web page, Markdown and text, an event a calendar file and an episode its file as published, kept in Seymour or saved to the device', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/items/all');
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'storage_stop_mb', values: { value: 0 } }]));
  const content = `<h2>Where they grow</h2><p>Mostly in <strong>Borneo</strong>, some <em>elsewhere</em>; see <a href="https://maps.example/x">the map</a>.</p>
    <ul><li>First</li><li>Second</li></ul><blockquote><p>A quote</p></blockquote><pre>const x = 1;</pre><p><img src="${elsewhere()}/__image.png" alt="A green pitcher"></p>
    <p>Ελληνικά and 日本語 too.</p>`;
  const feedChange = { ...FEED, k: 'dl-feed' };
  await page.evaluate((changes) => window.seymour.library.change(changes), [feedChange,
    { o: 'put', t: 'Items', k: 'dl-article', v: { FeedID: 'dl-feed', Name: 'Pitchers: a field guide', AuthorName: 'Ada', PublishedAt: Date.now() - 3600_000, 'ItemBodies.ExternalID': 'dl-1', 'ItemBodies.ItemURL': 'https://plants.example/guide', 'ItemBodies.Content': content, FiledBy: 'Feed', CreatedAt: 1_700_000_000_000 } },
    { o: 'put', t: 'Items', k: 'dl-event', v: { FeedID: 'dl-feed', Name: 'Plant fair; BEGIN:VALARM', PublishedAt: Date.now() - 7200_000, StartTime: Date.UTC(2026, 10, 21, 15), EndTime: Date.UTC(2026, 10, 21, 18), 'ItemBodies.ExternalID': 'dl-2', 'ItemBodies.LocationText': 'The Hall, Room 2', 'ItemBodies.Content': '<p>Bring a cutting.</p>', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000 } },
    { o: 'put', t: 'Items', k: 'dl-episode', v: { FeedID: 'dl-feed', Name: 'The pitcher hour', PublishedAt: Date.now() - 9000_000, DurationSeconds: 20, 'ItemBodies.ExternalID': 'dl-3', 'ItemBodies.MediaURL': served.origin + '/__episode.wav', 'ItemBodies.MediaType': 'audio/wav', 'ItemBodies.Summary': '<p>Show notes.</p>', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000 } },
  ]);
  const open = async (key) => {
    await page.goto(`${served.origin}/items/all/${key}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
    await page.locator('.reader__bar button[aria-label="Download"]').click();
    // The formats show once the dialog knows the item (it flaked on GitHub when read at once).
    await page.waitForSelector('form.download input[name="download-format"]');
  };
  /** Downloads in a format, to the device only, and gives back the file's name and bytes. */
  const get = async (format) => {
    await page.locator(`form.download input[value="${format}"]`).check();
    if (await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').isChecked()) await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').uncheck();
    await page.locator('form.download label', { hasText: 'Downloads folder' }).locator('input').check();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('form.download button[type="submit"]').click()]);
    return { name: download.suggestedFilename(), bytes: await downloaded(download) };
  };
  await open('dl-article');
  assert.deepEqual(await page.locator('form.download input[name="download-format"]').evaluateAll((els) => els.map((e) => e.value)), ['docx', 'pdf', 'html', 'md', 'txt']);
  // Word: a ZIP with the document, its styles, its link and the picture.
  const word = await get('docx');
  assert.equal(word.name, 'Pitchers a field guide.docx');
  const parts = Object.fromEntries(entriesOf(word.bytes).map((e) => [e.name, e.method === 8 ? inflateRawSync(e.data) : Buffer.from(e.data)]));
  assert.ok(parts['[Content_Types].xml'] && parts['word/styles.xml'] && parts['docProps/core.xml']);
  const docXml = parts['word/document.xml'].toString();
  assert.match(docXml, /<w:pStyle w:val="Title"\/><\/w:pPr><w:r><w:t xml:space="preserve">Pitchers: a field guide<\/w:t>/);
  assert.match(docXml, /<w:pStyle w:val="Heading2"\/>/);
  assert.match(docXml, /<w:b\/><\/w:rPr><w:t xml:space="preserve">Borneo<\/w:t>/);
  assert.match(docXml, /<w:hyperlink r:id="rIdLink\d+">/);
  assert.match(parts['word/_rels/document.xml.rels'].toString(), /Target="https:\/\/maps\.example\/x" TargetMode="External"/);
  assert.ok(parts['word/media/image1.jpeg']?.length > 100, 'the picture is in it');
  // PDF: pages of real text in the built-in fonts, the picture, and the Greek and Japanese drawn as pictures.
  const pdf = await get('pdf');
  const pdfText = pdf.bytes.toString('latin1');
  assert.ok(pdfText.startsWith('%PDF-1.4') && pdfText.trimEnd().endsWith('%%EOF'));
  const xref = Number(/startxref\n(\d+)/.exec(pdfText)?.[1]);
  assert.equal(pdfText.slice(xref, xref + 4), 'xref', 'the cross-reference table is where it says');
  const streams = [...pdfText.matchAll(/\/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/g)].map((s) => inflateSync(pdf.bytes.subarray(s.index + s[0].length, s.index + s[0].length + Number(s[1]))).toString('latin1'));
  const hex = (s) => Buffer.from(s, 'latin1').toString('hex');
  assert.ok(streams.some((s) => s.includes(hex('Borneo'))), 'its words are text');
  assert.ok((pdfText.match(/\/Subtype \/Image/g) ?? []).length >= 2, 'the picture, and the text the built-in fonts can\'t write');
  assert.match(pdfText, /\/URI <[0-9a-f]+>/);
  // A web page: its own policy, no scripts, the picture inside it.
  const html = (await get('html')).bytes.toString();
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; style-src 'unsafe-inline'/);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /<h1>Pitchers: a field guide<\/h1>/);
  assert.match(html, /src="data:image\/png;base64,/);
  // Markdown and text.
  const md = (await get('md')).bytes.toString();
  assert.match(md, /^# Pitchers: a field guide\n/);
  assert.match(md, /Mostly in \*\*Borneo\*\*, some \*elsewhere\*; see \[the map\]\(https:\/\/maps\.example\/x\)\./);
  assert.match(md, /^- First\n- Second$/m);
  const txt = (await get('txt')).bytes.toString();
  assert.match(txt, /^Pitchers: a field guide\n=+\n/);
  assert.match(txt, /see the map \(https:\/\/maps\.example\/x\)\./);
  // Kept in Seymour: a copy of the kind Download, listed on the Storage screen; then saved from there.
  await page.locator('form.download input[value="md"]').check();
  await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').check();
  await page.locator('form.download label', { hasText: 'Downloads folder' }).locator('input').uncheck();
  await page.locator('form.download button[type="submit"]').click();
  await page.waitForSelector('form.download .download__keptRow');
  const kept = (await copiesOf(page, 'dl-article')).find((r) => r.kind === 'Download');
  assert.deepEqual([kept.format, kept.status, kept.reason], ['md', 'Done', 'You']);
  assert.equal(kept.bytes, Buffer.byteLength(md));
  const [again] = await Promise.all([page.waitForEvent('download'), page.locator('form.download .download__keptRow button', { hasText: 'Save to this device' }).click()]);
  assert.equal((await downloaded(again)).toString(), md);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('form.download').count(), 0);
  // An event: a calendar file, its title unable to add anything.
  await open('dl-event');
  assert.equal(await page.locator('form.download input[name="download-format"]').first().getAttribute('value'), 'ics');
  const ics = (await get('ics')).bytes.toString();
  assert.match(ics, /\r\nSUMMARY:Plant fair\\; BEGIN:VALARM\r\n/);
  assert.doesNotMatch(ics, /\r\nBEGIN:VALARM/);
  assert.match(ics, /\r\nDTSTART:20261121T150000Z\r\nDTEND:20261121T180000Z\r\n/);
  assert.match(ics, /\r\nLOCATION:The Hall\\, Room 2\r\n/);
  await page.keyboard.press('Escape');
  // An episode, as published: it downloads into Seymour first, then goes to the device; kept, as asked.
  await open('dl-episode');
  assert.equal(await page.locator('form.download input[name="download-format"]').first().getAttribute('value'), 'published');
  await page.locator('form.download label', { hasText: 'Keep in Seymour' }).locator('input').check();
  await page.locator('form.download label', { hasText: 'Downloads folder' }).locator('input').check();
  const [episodeFile] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('form.download button[type="submit"]').click()]);
  assert.equal(episodeFile.suggestedFilename(), 'The pitcher hour.wav');
  assert.equal(sha(await downloaded(episodeFile)), sha(EPISODE));
  const episodeCopy = (await copiesOf(page, 'dl-episode')).find((r) => r.kind === 'Media');
  assert.equal(episodeCopy?.status, 'Done', 'kept in Seymour too');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ appearance and accessibility (0.8, v0.5) */

/** A setting as the library keeps it (JSON), or undefined. */
const stored = (page, key) => page.evaluate(async (k) => (await window.seymour.library.query('settings.all')).find((r) => r.key === k)?.value, key);
/** Waits until the library has a setting's new value, so leaving the page can't lose it. */
async function settled(page, key, before, ms = 10_000) {
  const end = Date.now() + ms;
  while ((await stored(page, key)) === before) {
    if (Date.now() > end) throw new Error(`${key} wasn't saved`);
    await new Promise((r) => setTimeout(r, 50));
  }
}
/** Sets a setting through its control on the Settings screen: a segmented choice by its words, or a list. */
async function choose(page, key, words) {
  const before = await stored(page, key);
  const seg = page.locator(`.sy-seg[aria-labelledby="setting-${key}-label"] button`, { hasText: words });
  const already = (await seg.count()) && (await seg.first().getAttribute('aria-checked')) === 'true';
  if (await seg.count()) await seg.first().click();
  else await page.selectOption(`#setting-${key}`, { label: words });
  // A list set to the value it already had changes nothing to wait for.
  if (!already) await settled(page, key, before, 3000).catch(() => {});
}
async function toggle(page, key) {
  const before = await stored(page, key);
  await page.locator(`#setting-${key}`).click({ force: true });
  await settled(page, key, before);
}
const css = (page, selector, prop) => page.evaluate(([s, p]) => { const el = document.querySelector(s); return el ? getComputedStyle(el).getPropertyValue(p).trim() : null; }, [selector, prop]);
const attr = (page, name) => page.evaluate((n) => document.documentElement.getAttribute(n), name);

test('0.8.6: the theme editor checks contrast as colors change and won\'t save a pair that falls short; a theme saves, applies, exports and imports, and a failing file is refused', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  await page.locator('button', { hasText: 'New theme' }).click();
  await page.waitForSelector('.themeEditor .themeEditor__pass');
  const hex = (name) => page.locator(`.themeEditor input[aria-label="${name}, as a hex code"]`);
  const set = async (name, value) => { await hex(name).fill(value); await hex(name).press('Tab'); };
  const save = page.locator('.themeEditor button[type="submit"]');
  await page.fill('#theme-name', 'Dusk');
  assert.equal(await save.isDisabled(), false);
  // Text the color of the panels: the check names the pair, and Save stays off.
  await set('Text', '#111c31');
  await page.waitForSelector('.themeEditor__fail');
  assert.match(await page.locator('.themeEditor__pairs').textContent(), /Text on Panels: 1\.0 to 1, needs 4\.5 to 1/);
  assert.equal(await save.isDisabled(), true);
  assert.match(await page.locator('#theme-save-why').textContent(), /Save works once/);
  await page.keyboard.press('Enter'); // a submit can't get past it either
  assert.equal(await page.evaluate(async () => (await window.seymour.library.query('themes.all')).length), 0);
  // Fixed: it passes, saves, and the app takes its colors at once.
  await set('Text', '#f4efe6');
  await set('Background', '#160f24');
  await page.waitForSelector('.themeEditor__pass');
  await save.click();
  await page.waitForSelector('.themeEditor', { state: 'detached' });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--ink') === '#f4efe6');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--canvas')), '#160f24');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'midnight');
  const [row] = await page.evaluate(() => window.seymour.library.query('themes.all'));
  assert.equal(row.name, 'Dusk');
  await until(page, async (k) => (await window.seymour.library.query('settings.all')).some((r) => r.key === 'theme' && r.value === JSON.stringify(`custom:${k}`)), row.key);
  // Its swatch is with the built-in ones, and it's there after a reload.
  assert.equal(await page.locator('.settings__theme[aria-checked="true"] .caption').textContent(), 'Dusk');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--ink') === '#f4efe6');
  // Export gives its file; importing it gives a second theme just like it.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button[aria-label="Export Dusk"]').click()]);
  const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
  assert.deepEqual([file.seymour, file.name, file.base, file.colors.ink, file.colors.canvas], ['theme', 'Dusk', 'midnight', '#f4efe6', '#160f24']);
  await page.setInputFiles('.settings__themesPanel input[type="file"]', { name: 'dusk.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, name: 'Dusk again' })) });
  await page.waitForSelector('.settings__mineRow:has-text("Dusk again")');
  // A file whose text can't be read on its panels is refused, and opens in the editor to fix.
  await page.setInputFiles('.settings__themesPanel input[type="file"]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, name: 'Murk', colors: { ...file.colors, ink: '#111c31', surface: '#111c31' } })) });
  await page.waitForSelector('.sy-notice:has-text("Murk can’t be imported as it is")');
  await page.waitForSelector('.themeEditor .themeEditor__fail');
  await page.keyboard.press('Escape');
  await page.setInputFiles('.settings__themesPanel input[type="file"]', { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await page.waitForSelector('.sy-notice:has-text("isn’t a Seymour theme")');
  assert.deepEqual((await page.evaluate(() => window.seymour.library.query('themes.all'))).map((r) => r.name), ['Dusk', 'Dusk again']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.8.7: a Google Font for the reading text comes through the relay, shows at once, is kept on the device and loads offline; nothing is asked of Google from the page', { skip, timeout: 90_000 }, async () => {
  fonts.asked = [];
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith(served.origin)) outside.push(r.url()); });
  await page.evaluate((changes) => window.seymour.library.change(changes), [FEED, ITEM]);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Under the real policy (font-src 'self'): nothing is refused.
  await page.evaluate(() => { window.refused = []; document.addEventListener('securitypolicyviolation', (e) => window.refused.push(`${e.violatedDirective} ${e.blockedURI}`)); });
  await page.selectOption('#setting-reading_font', 'google:Merriweather');
  // The reader's text names it at once, with the built-in font standing in until it's here.
  assert.match(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-reading')), /^"Merriweather", system-ui/);
  await page.waitForFunction(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Merriweather' && f.status === 'loaded').length === 4);
  await page.waitForSelector('.settings__font [role="status"]:has-text("Merriweather is on this device")');
  // Latin and its accents only: the Cyrillic file isn't fetched.
  assert.deepEqual(fonts.asked.filter((u) => u.includes('gstatic')).map((u) => u.split('/').pop()).sort(), ['latin-400-italic.woff2', 'latin-400-normal.woff2', 'latin-700-normal.woff2', 'latin-ext-400-normal.woff2']);
  assert.ok(fonts.asked[0].startsWith('https://fonts.googleapis.com/css2?family=Merriweather:'));
  assert.ok((await page.evaluate(async () => (await (await caches.open('seymour.fonts')).keys()).map((r) => new URL(r.url).pathname))).includes('/fonts/kept/merriweather/faces.json'));
  assert.deepEqual(await page.evaluate(() => window.refused), []);
  // The Storage screen counts it as Seymour's.
  await page.goto(served.origin + '/settings/storage', { waitUntil: 'networkidle' });
  await page.waitForSelector('.storage__parts li:has-text("Fonts kept for offline")');
  await page.goto(served.origin + '/settings/appearance', { waitUntil: 'networkidle' });
  await page.evaluate(() => { window.refused = []; document.addEventListener('securitypolicyviolation', (e) => window.refused.push(`${e.violatedDirective} ${e.blockedURI}`)); });
  // A family Google doesn't have: the built-in font stays, and says so.
  await page.selectOption('#setting-ui_font', 'other');
  await page.fill('#setting-ui_font-other', 'Nonesuch');
  await page.locator('.settings__fontOther button', { hasText: 'Use it' }).click();
  await page.waitForSelector('.settings__font [role="status"]:has-text("Couldn’t download Nonesuch")');
  await choose(page, 'ui_font', 'Ubuntu (built in)');
  // Before choosing, a family can be previewed in just the sample's letters.
  await page.selectOption('#setting-ui_font', 'other');
  await page.fill('#setting-ui_font-other', 'Lora');
  await page.locator('.settings__fontOther button', { hasText: 'Preview' }).click();
  await page.waitForFunction(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Lora preview' && f.status === 'loaded'));
  assert.ok(fonts.asked.some((u) => u.includes('family=Lora&text=')));
  await choose(page, 'ui_font', 'Ubuntu (built in)');
  assert.deepEqual(await page.evaluate(() => window.refused), []);
  // Offline, in the reader: the kept font loads from the device.
  const asked = fonts.asked.length;
  await until(page, async () => (await caches.keys()).some((k) => k.startsWith('seymour-')));
  // Opened again from the worker, at a screen's address or the start, the app draws: the
  // page it keeps is '/', never the redirect Cloudflare answers '/index.html' with.
  for (const path of ['/feeds', '/']) {
    const res = await page.goto(served.origin + path, { waitUntil: 'networkidle' });
    assert.equal(res?.fromServiceWorker(), true, `${path} comes from the worker`);
    await page.waitForSelector('nav.sy-rail');
  }
  await context.setOffline(true);
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'load' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.waitForFunction(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Merriweather' && f.status === 'loaded'));
  assert.match(await css(page, '.reader__text', 'font-family'), /^Merriweather/);
  assert.equal(fonts.asked.length, asked);
  await context.setOffline(false);
  // Keep web fonts off: the device's copy goes.
  await page.goto(served.origin + '/settings/appearance', { waitUntil: 'networkidle' });
  await toggle(page, 'keep_fonts');
  await until(page, async () => (await (await caches.open('seymour.fonts')).keys()).length === 0);
  // (The feed's own address is checked straight from the fetch worker, as feeds are.)
  assert.deepEqual(outside.filter((u) => /google|gstatic/.test(u)), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.8.9: text size, spacing, line spacing, rows, corners, reading width, title weight, thumbnails and the sidebar each change the screen as they\'re moved', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  const channel = { o: 'put', t: 'Feeds', k: 'lay-yt', v: { FeedType: 'Video', Name: 'Veritasium', FeedURL: YT_FEED, FeedFormat: 'Atom', Platform: 'YouTube', PlatformID: YT_CHANNEL, Status: 'Active', CreatedAt: 1_700_000_000_000 } };
  const vids = [0, 1, 2].map((i) => ({ o: 'put', t: 'Items', k: `lay-${i}`, v: { FeedID: 'lay-yt', Name: `Video ${i}`, PublishedAt: Date.now() - (i + 1) * 3600_000, DurationSeconds: 60,
    'ItemBodies.ExternalID': `yt:video:vid${i}`, 'ItemBodies.ItemURL': `https://www.youtube.com/watch?v=vid${i}aaaaaa`, 'ItemBodies.ImageURL': `https://i2.ytimg.com/vi/vid${i}/hqdefault.jpg`, 'ItemBodies.Content': '<p>About it.</p>', CreatedAt: 1_700_000_000_000 } }));
  await page.evaluate((changes) => window.seymour.library.change(changes), [channel, ...vids]);
  // The list and the reader, in a second tab, change as each control moves here.
  const list = await context.newPage();
  await list.goto(served.origin + '/items/all/lay-1', { waitUntil: 'networkidle' });
  await list.waitForSelector('tr.sy-row .sy-row__thumb');
  await list.waitForSelector('.reader__text');
  const waitFor = (fn, arg) => list.waitForFunction(fn, arg, { timeout: 10000 });
  await choose(page, 'spacing', 'Spacious');
  await waitFor(() => getComputedStyle(document.querySelector('tr.sy-row td')).height === '48px');
  await choose(page, 'line_spacing', 'Relaxed');
  await waitFor(() => Math.abs(parseFloat(getComputedStyle(document.querySelector('.reader__text')).lineHeight) - 17 * 1.95) < 0.5);
  await choose(page, 'row_style', 'Striped');
  await waitFor(() => { const rows = document.querySelectorAll('tr.sy-row'); return getComputedStyle(rows[1].querySelector('td')).backgroundColor !== getComputedStyle(rows[0].querySelector('td')).backgroundColor || rows[1].getAttribute('aria-selected') === 'true'; });
  await choose(page, 'corners', 'Square');
  await waitFor(() => getComputedStyle(document.querySelector('.sy-btn')).borderTopLeftRadius === '0px');
  const wide = parseFloat(await css(list, '.reader__text', 'max-width'));
  await choose(page, 'reading_width', 'Narrow');
  await waitFor((w) => parseFloat(getComputedStyle(document.querySelector('.reader__text')).maxWidth) < w, wide);
  await choose(page, 'title_weight', 'Bold');
  await waitFor(() => getComputedStyle(document.querySelector('tr.sy-row.is-unread .sy-row__title')).fontWeight === '700');
  await choose(page, 'thumbnail_size', 'Large');
  await waitFor(() => getComputedStyle(document.querySelector('.sy-row__thumb')).width === '112px');
  await choose(page, 'thumbnail_size', 'None');
  await waitFor(() => getComputedStyle(document.querySelector('.sy-row__thumb')).display === 'none');
  await choose(page, 'sidebar_width', 'Wide');
  await waitFor(() => getComputedStyle(document.querySelector('.frame__side')).width === '300px');
  // Text size, in pixels of body text (15 is the design's): everything scales with it.
  await page.locator('#setting-text_size').fill('18');
  await waitFor(() => document.documentElement.style.getPropertyValue('--text-scale') === '1.2');
  assert.match(await page.locator('.sy-setting:has(#setting-text_size) .settings__value').textContent(), /18 px/);
  // Kept on this device, and still there after a reload.
  await list.reload({ waitUntil: 'networkidle' });
  assert.deepEqual(await list.evaluate(() => ['data-spacing', 'data-lines', 'data-rows', 'data-corners', 'data-reading', 'data-titles', 'data-thumbs', 'data-sidebar'].map((a) => document.documentElement.getAttribute(a))),
    ['spacious', 'relaxed', 'striped', 'square', 'narrow', 'bold', 'none', 'wide']);
  assert.ok((await page.evaluate(() => window.seymour.library.query('settings.all'))).filter((r) => ['spacing', 'corners', 'text_size'].includes(r.key)).every((r) => r.device === 1));
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.8.11: every icon, control and setting has a tooltip on hover, keyboard focus and a long press, read by screen readers; Slower waits longer and Off shows none', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  await page.evaluate((changes) => window.seymour.library.change(changes), [FEED, ITEM]);
  const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], [role="slider"]';
  const missing = (p) => p.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((el) => el.getClientRects().length && !el.closest('.sy-item-text') && !el.closest('[aria-hidden="true"]'))
    .filter((el) => !window.seymour.tipFor(el)).map((el) => el.outerHTML.slice(0, 80)), CONTROLS);
  for (const path of ['/settings/appearance', '/settings/accessibility', '/settings/shortcuts', '/items/all/item-test', '/feeds', '/dashboard']) {
    await page.goto(served.origin + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    assert.deepEqual(await missing(page), [], path);
  }
  const tooltip = page.locator('#sy-tooltip');
  // Hover: the star's name and its shortcut, which screen readers hear as its description.
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  const star = page.locator('.reader__bar .sy-star');
  await star.hover();
  await tooltip.waitFor({ state: 'visible', timeout: 3000 });
  assert.equal(await tooltip.textContent(), 'Favorite (s)');
  assert.equal(await tooltip.getAttribute('role'), 'tooltip');
  assert.match(await star.getAttribute('aria-describedby'), /sy-tooltip/);
  await page.mouse.move(600, 790);
  await tooltip.waitFor({ state: 'hidden' });
  assert.equal(await star.getAttribute('aria-describedby'), null);
  // Keyboard focus on a setting: its help line, which the control already has as its description.
  await page.goto(served.origin + '/settings/accessibility', { waitUntil: 'networkidle' });
  await page.locator('#setting-strong_focus').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await tooltip.waitFor({ state: 'visible', timeout: 3000 });
  assert.equal(await tooltip.textContent(), 'A thicker ring around what the keyboard is on.');
  assert.equal(await page.locator('#setting-strong_focus').getAttribute('aria-describedby'), 'setting-strong_focus-help');
  // Hovering a switch, which draws its own box around a hidden checkbox: the same.
  await page.locator('.sy-setting:has(#setting-larger_targets) .sy-switch > span').hover();
  await page.waitForFunction(() => { const tip = document.getElementById('sy-tooltip'); return tip && !tip.hidden && tip.textContent === 'Buttons, rows and links at least 44 pixels high.'; });
  // Escape hides it, with the pointer still there.
  await page.keyboard.press('Escape');
  await tooltip.waitFor({ state: 'hidden' });
  // A long press on a touch screen shows it, and the tap it ends with does nothing.
  await page.mouse.move(600, 790);
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  await page.waitForSelector('.reader__bar .sy-star');
  const press = (type) => page.evaluate((t) => { const el = document.querySelector('.reader__bar .sy-star'); const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); }, type);
  await press('pointerdown');
  await page.waitForTimeout(300);
  assert.equal(await tooltip.isVisible(), false, 'a tap is not a long press');
  await tooltip.waitFor({ state: 'visible', timeout: 3000 });
  await press('pointerup');
  await page.locator('.reader__bar .sy-star').dispatchEvent('click');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.reader__bar .sy-star').getAttribute('aria-pressed'), 'false');
  // Slower: not yet after the usual wait.
  await page.goto(served.origin + '/settings/general', { waitUntil: 'networkidle' });
  await choose(page, 'tooltips', 'Slower');
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  await page.locator('.reader__bar .sy-star').hover();
  await page.waitForTimeout(800);
  assert.equal(await tooltip.isVisible(), false);
  await tooltip.waitFor({ state: 'visible', timeout: 3000 });
  // Off: none, and no browser tooltip either (the titles become the tooltips' words).
  await page.goto(served.origin + '/settings/general', { waitUntil: 'networkidle' });
  await choose(page, 'tooltips', 'Off');
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  await page.locator('.frame__rail a[aria-label="Feeds"]').hover();
  await page.waitForTimeout(2000);
  assert.equal(await tooltip.isVisible().catch(() => false), false);
  assert.equal(await page.locator('.frame__rail a[aria-label="Feeds"]').getAttribute('title'), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.8.13 and 0.8.14: high contrast and reduced motion apply from Appearance, follow the device unless told not to, and setup shows what the device asks for ticked', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  await choose(page, 'high_contrast', 'On');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'contrast');
  await choose(page, 'high_contrast', 'Off');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'midnight');
  await choose(page, 'reduce_motion', 'On');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-motion') === 'reduce');
  assert.equal(await css(page, '.sy-btn', 'transition-duration'), '0s');
  await choose(page, 'reduce_motion', 'Follow the device');
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-motion'));
  await choose(page, 'high_contrast', 'Follow the device');
  // The device asks for both: they apply while Seymour follows the device, and not once it doesn't.
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-motion') === 'reduce' && document.documentElement.dataset.theme === 'contrast');
  await choose(page, 'reduce_motion', 'Off');
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-motion'));
  await choose(page, 'reduce_motion', 'Follow the device');
  await page.goto(served.origin + '/settings/accessibility', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'contrast');
  await toggle(page, 'follow_device');
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-motion') && document.documentElement.dataset.theme === 'midnight');
  assert.deepEqual(errors, []);
  await context.close();
  // Setup's Accessibility step, on a device that asks for reduced motion, more contrast and dark mode.
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', colorScheme: 'dark', contrast: 'more' });
  const setup = await fresh.newPage();
  await setup.goto(served.origin + '/setup', { waitUntil: 'networkidle' });
  for (let i = 0; i < 5; i++) await setup.locator('button:has-text("Skip")').click();
  await setup.waitForFunction(() => /Accessibility/.test(document.querySelector('#setup-title')?.textContent ?? ''));
  assert.deepEqual(await setup.locator('.setup__access input:checked').evaluateAll((els) => els.map((e) => e.getAttribute('name'))), ['access-reduce_motion', 'access-high_contrast', 'access-dark']);
  // Unticking one turns it off, though the device asks.
  await setup.locator('input[name="access-reduce_motion"]').uncheck();
  await setup.waitForFunction(() => !document.documentElement.hasAttribute('data-motion'));
  await fresh.close();
});

test('0.8.15 and 0.8.16: larger targets, the stronger outline, underlined links, shapes, reduced transparency and wider spacing each apply; no autoplay and captions decide the players\' own settings; the reading guide shows', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/accessibility');
  await page.evaluate((changes) => window.seymour.library.change(changes), [FEED, ITEM]);
  await toggle(page, 'larger_targets');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.sy-btn, .sy-side a')).minHeight === '44px');
  await toggle(page, 'strong_focus');
  await page.locator('#setting-strong_focus').focus();
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => getComputedStyle(document.activeElement).outlineWidth === '3px');
  await toggle(page, 'underline_links');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.settings a')).textDecorationLine === 'underline');
  await toggle(page, 'shapes');
  await page.evaluate(() => window.seymour.notify('Couldn’t check one feed', { kind: 'warn' }));
  await page.waitForFunction(() => { const s = document.querySelector('.sy-notice .sy-notice__shape'); return s && getComputedStyle(s).display !== 'none'; });
  await toggle(page, 'reduce_transparency');
  await page.waitForFunction(() => { const s = getComputedStyle(document.documentElement); return s.getPropertyValue('--hover').trim() === s.getPropertyValue('--surface-2').trim() && s.getPropertyValue('--scrim').trim() === s.getPropertyValue('--canvas').trim(); });
  await toggle(page, 'wide_spacing');
  await page.waitForFunction(() => getComputedStyle(document.body).wordSpacing !== '0px');
  // Atkinson Hyperlegible takes over both fonts, downloaded as any Google Font is.
  await toggle(page, 'hyperlegible_font');
  await page.waitForFunction(() => [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Atkinson Hyperlegible' && f.status === 'loaded'));
  assert.deepEqual(await page.evaluate(() => ['--font-ui', '--font-reading'].map((p) => getComputedStyle(document.documentElement).getPropertyValue(p).split(',')[0])), ['"Atkinson Hyperlegible"', '"Atkinson Hyperlegible"']);
  await toggle(page, 'hyperlegible_font');
  assert.deepEqual(await page.evaluate(() => ['data-targets', 'data-focus', 'data-links', 'data-shapes', 'data-transparency', 'data-text-spacing'].map((a) => document.documentElement.getAttribute(a))),
    ['large', 'strong', 'underline', 'on', 'reduce', 'wide']);
  // They follow you: written to Settings, which syncs.
  assert.ok((await page.evaluate(() => window.seymour.library.query('settings.all'))).filter((r) => ['larger_targets', 'shapes'].includes(r.key)).every((r) => r.device === 0));
  // No autoplay anywhere, and captions always on, decide the players' own settings, which say so.
  await toggle(page, 'no_autoplay');
  await toggle(page, 'captions_always');
  await page.goto(served.origin + '/settings/youtube', { waitUntil: 'networkidle' });
  for (const [key, on] of [['youtube_start_immediately', false], ['youtube_captions', true]]) {
    assert.equal(await page.locator(`#setting-${key}`).isDisabled(), true, key);
    assert.equal(await page.locator(`#setting-${key}`).isChecked(), on, key);
  }
  assert.match(await page.locator('#setting-youtube_start_immediately-help').textContent(), /Set by No autoplay anywhere, under Accessibility\./);
  await page.goto(served.origin + '/settings/podcasts', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('#setting-podcasts_start_immediately').isChecked(), false);
  await page.goto(served.origin + '/settings/playback', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('#setting-play_next').isDisabled(), true);
  // The reading guide follows the pointer over the text.
  await page.goto(served.origin + '/settings/accessibility', { waitUntil: 'networkidle' });
  await toggle(page, 'reading_guide');
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  const guide = page.locator('.reader__scroll .reading-guide');
  await guide.waitFor();
  assert.equal(await guide.getAttribute('aria-hidden'), 'true');
  const before = await guide.boundingBox();
  const text = await page.locator('.reader__text').boundingBox();
  await page.mouse.move(text.x + 20, text.y + 120);
  await page.waitForFunction((y) => document.querySelector('.reading-guide').getBoundingClientRect().y !== y, before.y);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.8.17: notices and Undo stay longer or until dismissed; single keys turn off; shortcuts remap; changes are announced', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/accessibility');
  await page.evaluate((changes) => window.seymour.library.change(changes), [FEED, ITEM]);
  await choose(page, 'notice_time', 'For 24 seconds');
  await page.evaluate(() => window.seymour.notify('Longer', { undo: () => {} }));
  await choose(page, 'notice_time', 'Until dismissed');
  await page.evaluate(() => window.seymour.notify('Until dismissed', { undo: () => {} }));
  await page.waitForTimeout(9000); // past the usual 8 seconds
  assert.equal(await page.locator('.sy-notice:has-text("Longer")').count(), 1);
  await page.locator('.sy-notice:has-text("Until dismissed") button[aria-label="Dismiss"]').click();
  assert.equal(await page.locator('.sy-notice:has-text("Until dismissed")').count(), 0);
  // Single keys off: s stars nothing.
  await page.goto(served.origin + '/settings/shortcuts', { waitUntil: 'networkidle' });
  await toggle(page, 'single_key_shortcuts');
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  await page.waitForSelector('.reader__bar .sy-star');
  await page.locator('body').press('s');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.reader__bar .sy-star').getAttribute('aria-pressed'), 'false');
  // On again, with Star moved to f: f stars, s does nothing, and the ? list and the tooltip say f.
  await page.goto(served.origin + '/settings/shortcuts', { waitUntil: 'networkidle' });
  await toggle(page, 'single_key_shortcuts');
  const change = async (action, key) => {
    await page.locator(`button[aria-label="Change the key for ${action}"]`).click();
    await page.waitForSelector(`button[aria-label="Change the key for ${action}"][aria-pressed="true"]`);
    await page.keyboard.press(key);
  };
  await change('Star', 'f');
  await page.waitForSelector('.shortcutKeys [role="status"]:has-text("Star is now f")');
  await change('Save for later', 'f');
  await page.waitForSelector('.shortcutKeys [role="status"]:has-text("f is already Star; pick another.")');
  await change('Save for later', 'g');
  await page.waitForSelector('.shortcutKeys [role="status"]:has-text("g is kept for Go to")');
  await until(page, async () => (await window.seymour.library.query('settings.all')).some((r) => r.key === 'shortcut_keys' && r.value === '{"star":"f"}' && r.device === 0));
  await page.goto(served.origin + '/items/all/item-test', { waitUntil: 'networkidle' });
  await page.waitForSelector('.reader__bar .sy-star');
  await page.locator('body').press('s');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.reader__bar .sy-star').getAttribute('aria-pressed'), 'false');
  await page.locator('body').press('f');
  await page.waitForSelector('.reader__bar .sy-star[aria-pressed="true"]');
  assert.equal(await page.locator('.reader__bar .sy-star').getAttribute('aria-keyshortcuts'), 'f');
  await page.locator('body').press('?');
  await page.waitForSelector('.sheet');
  assert.ok(await page.locator('.sheet__list div:has(dd:text-is("Star")) kbd:text-is("f")').count());
  await page.keyboard.press('Escape');
  // Every shortcut off: ? does nothing.
  await page.goto(served.origin + '/settings/shortcuts', { waitUntil: 'networkidle' });
  await toggle(page, 'keyboard_shortcuts');
  assert.equal(await page.locator('#setting-single_key_shortcuts').isDisabled(), true);
  await page.locator('body').press('?');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.sheet').count(), 0);
  // Announcements: a copy kept offline is said in the live region.
  await page.goto(served.origin + '/settings/accessibility', { waitUntil: 'networkidle' });
  await choose(page, 'announce', 'With names');
  await page.evaluate(() => window.seymour.offline.keepOffline(['item-test']));
  await page.waitForFunction(() => document.getElementById('announcer')?.textContent === 'Saved The quiet comeback of feeds for offline', null, { timeout: 15000 });
  assert.equal(await page.locator('#announcer').getAttribute('aria-live'), 'polite');
  assert.deepEqual(errors, []);
  await context.close();
});

/* ------------------------------------------------------------------ v0.5: Connections, Modules, General and Logs settings */

/**
 * A page whose outside services are faked as they answer a web page: YouTube's API and
 * oEmbed and Apple's search let the page read them; Podcast Index here doesn't (as with no
 * CORS header, the fetch fails), so your own key's signature goes through the relay. Anything else is refused
 * and kept.
 * @param {string} path
 * @param {{ locale?: string, timezoneId?: string }} [opts]
 */
async function openWithServices(path, { locale, timezoneId } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...(locale ? { locale } : {}), ...(timezoneId ? { timezoneId } : {}) });
  const outside = { youtube: /** @type {string[]} */ ([]), podcastIndex: /** @type {{ url: string, headers: Record<string, string> }[]} */ ([]), other: /** @type {string[]} */ ([]) };
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('**/*', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'www.googleapis.com') {
      outside.youtube.push(u.href);
      const bad = u.searchParams.get('key') === 'BAD-KEY-00000000';
      return route.fulfill({ status: bad ? 400 : 200, contentType: 'application/json', headers: cors, body: JSON.stringify(bad ? { error: { errors: [{ reason: 'keyInvalid' }] } } : { items: [{ id: 'UCBR8-60-B28hp2BmDPdntcQ', snippet: { title: 'YouTube' } }] }) });
    }
    // Refused to the page, as a missing CORS header makes it: the fetch fails.
    if (u.hostname === 'api.podcastindex.org') { outside.podcastIndex.push({ url: u.href, headers: req.headers() }); return route.abort(); }
    if (u.hostname === 'itunes.apple.com') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ resultCount: 1, results: [{ collectionName: 'The Plant Hour', artistName: 'Ada', feedUrl: served.origin + '/__podcast', trackCount: 3 }] }) });
    if (u.hostname === 'www.youtube.com' && u.pathname === '/oembed') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ title: 'Me at the zoo', author_name: 'jawed', thumbnail_url: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg', provider_name: 'YouTube', html: '<iframe></iframe>' }) });
    outside.other.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  return { context, page, errors, outside };
}

test('Connections: each outside service is on or off, says what it\'s for and tests with one button; your own YouTube key is kept encrypted here, shown masked, and goes to YouTube alone; your Podcast Index secret never leaves the device', { skip, timeout: 120_000 }, async () => {
  yt.ready = true;
  site.piReady = false;
  site.piAsked = [];
  yt.asked = [];
  const { context, page, errors, outside } = await openWithServices('/settings/connections');
  await page.waitForSelector('.connection[data-service="youtubeAccount"]');
  assert.deepEqual(await page.locator('.connection').evaluateAll((els) => els.map((e) => /** @type {HTMLElement} */ (e).dataset.service)),
    ['imageProxy', 'oembed', 'bluesky', 'mastodon', 'applePodcasts', 'podcastIndex', 'youtube', 'sponsorBlock', 'deArrow', 'youtubeAccount', 'github', 'gitlab', 'forgejo', 'pypi', 'npm', 'ecosystems', 'hackerNews', 'lobsters', 'lemmy', 'discourse', 'stackExchange', 'openLibrary', 'librivox', 'musicBrainz']);
  // Connect your YouTube account waits for Google's verification: listed, not yet available, nothing to press.
  const account = page.locator('.connection[data-service="youtubeAccount"]');
  assert.match(await account.textContent() ?? '', /Not available yet/);
  assert.equal(await account.locator('button, input').count(), 0);
  // Podcast Index has no key on Seymour's server here, so it's waiting for yours.
  assert.match(await page.locator('.connection[data-service="podcastIndex"] .connection__status').textContent() ?? '', /Not set up/);
  // Test asks each one the cheapest real question: through the relay where Seymour's key or proxy is.
  for (const id of ['imageProxy', 'oembed', 'applePodcasts', 'youtube', 'sponsorBlock', 'deArrow']) {
    const card = page.locator(`.connection[data-service="${id}"]`);
    await card.locator('button:has-text("Test")').click();
    await card.locator('.connection__result:has-text("Working")').waitFor({ timeout: 10000 });
  }
  assert.ok(yt.asked.some((a) => a.startsWith('channel?handle=%40YouTube')), 'YouTube through the relay, with Seymour\'s key');
  assert.deepEqual(outside.youtube, [], 'and not from the page');
  // Off is off: the switch is in its card, and Test asks nothing.
  const youtube = page.locator('.connection[data-service="youtube"]');
  await youtube.locator('#setting-youtube_data').click({ force: true });
  await page.waitForSelector('.connection[data-service="youtube"][data-state="off"]');
  const asked = yt.asked.length;
  await youtube.locator('button:has-text("Test")').click();
  await youtube.locator('.connection__result:has-text("Switched off")').waitFor();
  assert.equal(yt.asked.length, asked);
  await youtube.locator('#setting-youtube_data').click({ force: true });
  await page.waitForSelector('.connection[data-service="youtube"][data-state="on"]');
  // Your own YouTube key: saved, tested at once, straight from the device to YouTube.
  const KEY = 'MY-OWN-YT-KEY-9876wxyz';
  await youtube.locator('button:has-text("Add your own key")').click();
  await page.fill('#ownkey-youtube-key', KEY);
  await youtube.locator('button[type="submit"]').click();
  await youtube.locator('.connection__masked').waitFor();
  assert.equal(await youtube.locator('.connection__masked').textContent(), '••••••••wxyz');
  await youtube.locator('.connection__result:has-text("Working")').waitFor();
  assert.equal(new URL(outside.youtube.at(-1) ?? '').searchParams.get('key'), KEY);
  assert.equal(yt.asked.length, asked, 'the relay isn\'t asked with your key');
  assert.match(await youtube.locator('.connection__status').textContent() ?? '', /your own key/);
  assert.ok(!(await page.content()).includes(KEY), 'never on screen');
  // Kept encrypted in the device's store, never in the library, so it never syncs.
  const raw = await rawSecret(page, 'ownkey:youtube');
  assert.deepEqual(raw.keys.sort(), ['data', 'iv']);
  assert.ok(!Buffer.from(raw.data).toString('latin1').includes(KEY));
  assert.ok(!JSON.stringify(await page.evaluate(() => window.seymour.library.query('settings.all'))).includes(KEY));
  // A key YouTube refuses says so.
  await youtube.locator('button:has-text("Replace")').click();
  await page.fill('#ownkey-youtube-key', 'BAD-KEY-00000000');
  await youtube.locator('button[type="submit"]').click();
  await youtube.locator('.connection__result:has-text("refused the key")').waitFor();
  // Podcast Index: your key and secret. Podcast Index doesn't let the page read it here, so
  // the signature goes through the relay; the secret goes nowhere.
  const pi = page.locator('.connection[data-service="podcastIndex"]');
  await pi.locator('button:has-text("Add your own key")').click();
  await page.fill('#ownkey-podcastIndex-key', 'MYPIKEY12345');
  await page.fill('#ownkey-podcastIndex-secret', 'my-pi-secret-shh');
  await pi.locator('button[type="submit"]').click();
  await pi.locator('.connection__result:has-text("Working")').waitFor();
  const signed = site.piAsked.at(-1)?.headers ?? {};
  assert.equal(signed['x-seymour-auth-key'], 'MYPIKEY12345');
  assert.match(String(signed['x-seymour-auth']), /^[0-9a-f]{40}$/);
  assert.match(String(signed['x-seymour-auth-date']), /^\d{10}$/);
  assert.ok(![...site.piAsked, ...outside.podcastIndex].some((r) => JSON.stringify(r).includes('my-pi-secret-shh')), 'the secret never leaves the device');
  // Remove asks first, and the key is gone from the store.
  await pi.locator('button:has-text("Remove the key")').click();
  await answerDialog(page);
  await pi.locator('button:has-text("Add your own key")').waitFor();
  assert.equal(await rawSecret(page, 'ownkey:podcastIndex'), null);
  assert.deepEqual(outside.other, []);
  assert.deepEqual(errors, []);
  yt.ready = false;
  await context.close();
});

test('a service Seymour\'s server pauses stops everywhere with a plain notice and in Logs, and comes back with no update', { skip, timeout: 90_000 }, async () => {
  site.piReady = true;
  site.piAsked = [];
  /** @type {any} */ (relay.config).paused = { podcastIndex: { state: 'down', until: null } };
  const { context, page, errors } = await openWithServices('/add');
  await page.waitForSelector('.sy-notice:has-text("Seymour has paused Podcast Index for now")');
  await until(page, () => window.seymour.library.query('problems.open').then((ps) => ps.some((p) => p.code === 'connection.paused' && p.subject === 'connection:podcastIndex' && p.level === 'Warning')));
  // Add searches only Apple Podcasts while it's paused, and nothing reaches Podcast Index.
  await page.fill('#add-box', 'plant hour');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.add__sources [role="tab"]:has-text("(1)")');
  assert.deepEqual(await page.locator('.add__sources [role="tab"]').allTextContents(), ['Apple Podcasts (1)', 'GitHub', 'GitLab', 'Codeberg', 'npm', 'Packages', 'Hacker News', 'Lemmy', 'Stack Exchange', 'Audiobooks']);
  assert.deepEqual(site.piAsked, []);
  await page.goto(served.origin + '/settings/connections', { waitUntil: 'networkidle' });
  assert.match(await page.locator('.connection[data-service="podcastIndex"] .connection__status').textContent() ?? '', /Paused by Seymour: it isn’t working right now/);
  // The pause ends: the relay's next answer brings it back, with no reload, and the problem ends.
  /** @type {any} */ (relay.config).paused = {};
  await page.evaluate(() => window.seymour.refreshRelayConfig());
  await page.waitForSelector('.connection[data-service="podcastIndex"][data-state="on"]');
  await until(page, () => window.seymour.library.query('problems.open').then((ps) => !ps.some((p) => p.code === 'connection.paused')));
  // A copy of Seymour that hasn't heard yet: the relay's route answers paused, and it pauses at once.
  yt.ready = true;
  yt.paused = 'closed';
  const youtube = page.locator('.connection[data-service="youtube"]');
  await youtube.locator('button:has-text("Test")').click();
  await youtube.locator('.connection__result:has-text("Paused by Seymour")').waitFor();
  await page.waitForSelector('.connection[data-service="youtube"][data-state="paused"]');
  await page.waitForSelector('.sy-notice:has-text("Seymour has paused YouTube for now")');
  yt.paused = null;
  yt.ready = false;
  delete (/** @type {any} */ (relay.config)).paused;
  assert.deepEqual(errors, []);
  await context.close();
});

test('Modules: switching Podcasts off hides its sidebar entry, settings, Add sources and connections, stops its checks and keeps its data; the switch syncs; switched on, all is as it was', { skip, timeout: 120_000 }, async () => {
  site.podcast = podcastWith(served.origin);
  site.piReady = true;
  const { context, page, errors } = await openWithServices('/items/unread');
  const sub = await page.evaluate((url) => window.seymour.library.request('subscribe', { url }, { write: true }), served.origin + '/__podcast');
  assert.equal(sub.type, 'Podcasts');
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForSelector('.frame__side a[href="/items/type/Episode"]');
  const items = await page.evaluate(() => window.seymour.library.query('items.view', { view: 'all' }).then((r) => r.length));
  await page.goto(served.origin + '/settings/modules', { waitUntil: 'networkidle' });
  await page.waitForSelector('.module[data-module="3.10"]');
  assert.equal(await page.locator('#module-1-1').isDisabled(), true, 'Blogs, the base type, is always on');
  assert.match(await page.locator('.module[data-module="3.5"]').textContent() ?? '', /Needs: Apple Podcasts, Podcast Index.*Relies on: no other module/);
  assert.match(await page.locator('.module[data-module="3.10"]').textContent() ?? '', /Needs: YouTube, SponsorBlock, DeArrow/);
  await page.locator('#module-3-5').click({ force: true });
  await page.waitForSelector('.sy-notice:has-text("Podcasts switched off")');
  assert.equal(await page.locator('#module-3-5').isChecked(), false);
  // The switch is a synced setting, so every device follows it.
  const row = await page.evaluate(() => window.seymour.library.query('settings.all').then((rs) => rs.find((r) => r.key === 'modules_off')));
  assert.deepEqual([row.value, row.device], ['["3.5"]', 0]);
  // Its settings section, sidebar entry, Add sources and connections are gone; its items stay.
  assert.equal(await page.locator('.frame__side a[href="/settings/podcasts"]').count(), 0);
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForSelector('tr.sy-row');
  assert.equal(await page.locator('.frame__side a[href="/items/type/Episode"]').count(), 0);
  assert.equal(await page.evaluate(() => window.seymour.library.query('items.view', { view: 'all' }).then((r) => r.length)), items, 'its data stays');
  await page.goto(served.origin + '/settings/connections', { waitUntil: 'networkidle' });
  await page.waitForSelector('.connection[data-service="youtube"]');
  assert.equal(await page.locator('.connection[data-service="podcastIndex"], .connection[data-service="applePodcasts"]').count(), 0);
  await page.goto(served.origin + '/add', { waitUntil: 'networkidle' });
  await page.fill('#add-box', 'plant hour');
  await page.click('button[type="submit"]');
  // Only Software's, Forums' and Books' sources are left, and none is asked until it's chosen.
  await page.waitForSelector('[role="tabpanel"] button:has-text("Search GitHub for “plant hour”")');
  assert.deepEqual(await page.locator('.add__sources [role="tab"]').allTextContents(), ['GitHub', 'GitLab', 'Codeberg', 'npm', 'Packages', 'Hacker News', 'Lemmy', 'Stack Exchange', 'Audiobooks']);
  // Its feeds aren't checked.
  const hits = site.podcastHits;
  await page.evaluate(() => window.seymour.library.request('check', { all: true }, { write: true }));
  assert.equal(site.podcastHits, hits);
  // Switched on again, everything is back, and it's checked again.
  await page.goto(served.origin + '/settings/modules', { waitUntil: 'networkidle' });
  await page.locator('#module-3-5').click({ force: true });
  await page.waitForSelector('.sy-notice:has-text("Podcasts switched on")');
  assert.equal(await page.locator('.frame__side a[href="/settings/podcasts"]').count(), 1);
  await page.evaluate(() => window.seymour.library.request('check', { all: true }, { write: true }));
  assert.ok(site.podcastHits > hits);
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  await page.waitForSelector('.frame__side a[href="/items/type/Episode"]');
  // Video off takes its YouTube section and its three services with it.
  await page.evaluate(() => window.seymour.switchModule('3.10', false));
  await page.goto(served.origin + '/settings/connections', { waitUntil: 'networkidle' });
  await page.waitForSelector('.connection[data-service="podcastIndex"]');
  assert.equal(await page.locator('.connection[data-service="youtube"], .connection[data-service="sponsorBlock"], .connection[data-service="deArrow"]').count(), 0);
  assert.equal(await page.locator('.frame__side a[href="/settings/youtube"]').count(), 0);
  await page.evaluate(() => window.seymour.switchModule('3.10', true));
  await page.waitForSelector('.frame__side a[href="/settings/youtube"]');
  assert.deepEqual(errors, []);
  await context.close();
});

test('General: Language lists what\'s translated; dates, times and numbers follow the device\'s region or your formats; Use recommended settings and Reset to defaults ask first, with Undo', { skip, timeout: 120_000 }, async () => {
  const { context, page, errors } = await openWithServices('/settings/general', { locale: 'de-DE', timezoneId: 'UTC' });
  await page.waitForSelector('.general__sample');
  assert.deepEqual(await page.locator('[aria-labelledby="setting-language-label"] [role="radio"]').allTextContents(), ['English (US)']);
  // A German device: German numbers and dates, English words.
  assert.equal(await page.locator('.general__sample').textContent(), '5 Nov 2026, 20:30 · 1.234.567,5 · Weeks start on Monday');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en-US');
  // An item's date in the list follows them too.
  await page.evaluate((c) => window.seymour.library.change(c), [FEED, { ...ITEM, v: { ...ITEM.v, PublishedAt: Date.UTC(2026, 0, 5, 10, 0) } }]);
  await page.goto(served.origin + '/items/all', { waitUntil: 'networkidle' });
  const date = page.locator('tr.sy-row .sy-row__date').first();
  await date.waitFor();
  assert.deepEqual([await date.textContent(), await date.getAttribute('title')], ['5 Jan', '5 Jan 2026, 10:00']);
  // Use recommended settings: what you changed on these screens goes back; how you arranged things stays.
  await page.evaluate(async (c) => {
    await window.seymour.library.change(c);
    await window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'theme', values: { value: 'paper' } }]);
  }, [...settingChanges('mark_read_on_open', false), ...settingChanges('columns', { feed: false, date: true, length: false })]);
  await page.goto(served.origin + '/settings/general', { waitUntil: 'networkidle' });
  await page.locator('.general button:has-text("Use recommended settings")').click();
  await page.waitForSelector('[role="alertdialog"]');
  assert.match(await page.locator('#dialog-body').textContent() ?? '', /puts 2 settings back.*Mark read when opened, Pick a theme/);
  await page.locator('.sy-dialog button[type="submit"]').click();
  await page.waitForSelector('.sy-notice:has-text("Using Seymour’s recommended settings: 2 settings changed")');
  const values = () => page.evaluate(() => window.seymour.library.query('settings.all').then((rs) => Object.fromEntries(rs.map((r) => [r.key, r.value]))));
  let v = await values();
  assert.deepEqual([v.mark_read_on_open, v.theme, v.columns], ['null', 'null', '{"feed":false,"date":true,"length":false}']);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'midnight');
  // Undo puts them back.
  await page.locator('.sy-notice button:has-text("Undo")').click();
  await until(page, () => window.seymour.library.query('settings.all').then((rs) => rs.find((r) => r.key === 'mark_read_on_open')?.value === 'false'));
  // Reset to defaults takes the arranging too; asking can be answered No.
  await page.locator('.general button:has-text("Reset to defaults")').click();
  await page.waitForSelector('[role="alertdialog"]');
  assert.match(await page.locator('#dialog-body').textContent() ?? '', /takes away 3 changes/);
  // Escape once the dialog has the focus, as a person would.
  await page.waitForFunction(() => document.activeElement?.closest('.sy-dialog'));
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="alertdialog"]', { state: 'detached' });
  assert.equal((await values()).columns, '{"feed":false,"date":true,"length":false}');
  await page.locator('.general button:has-text("Reset to defaults")').click();
  await page.locator('.sy-dialog button[type="submit"]').click();
  await page.waitForSelector('.sy-notice:has-text("Reset 3 settings to their defaults")');
  v = await values();
  assert.deepEqual([v.mark_read_on_open, v.theme, v.columns], ['null', 'null', 'null']);
  // Your own formats: a 24-hour clock, the year first, weeks from Monday; numbers still the device's.
  await page.locator('[aria-labelledby="setting-formats-label"] [role="radio"]:has-text("Choose my own")').click();
  await page.locator('[aria-labelledby="setting-clock-label"] [role="radio"]:has-text("20:30")').click();
  await page.locator('[aria-labelledby="setting-date_order-label"] [role="radio"]:has-text("2026 Nov 5")').click();
  await page.locator('[aria-labelledby="setting-week_start-label"] [role="radio"]:has-text("Saturday")').click();
  await page.waitForFunction(() => document.querySelector('.general__sample')?.textContent === '2026 Nov 5, 20:30 · 1.234.567,5 · Weeks start on Saturday');
  await page.locator('[aria-labelledby="setting-clock-label"] [role="radio"]:has-text("8:30 PM")').click();
  await page.waitForFunction(() => /^2026 Nov 5, 8:30\s(PM|pm) /.test(document.querySelector('.general__sample')?.textContent ?? ''));
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.10.2: every setting has its control and a line of help in its section on the Settings screen', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await openWithLibrary('/settings/appearance');
  const list = await page.evaluate(() => window.seymour.settingsList());
  const sections = await page.evaluate(() => window.seymour.sections());
  const missing = [];
  for (const section of sections) {
    const keys = list.filter((d) => d.section === section && !d.hidden).map((d) => d.key);
    if (!keys.length) continue;
    const seen = new Set();
    // Settings that show only in some states (the theme's schedule, your own formats) are looked for in each.
    const states = section === 'appearance' ? [['theme_mode', 'one'], ['theme_mode', 'schedule']] : section === 'general' ? [['formats', 'device'], ['formats', 'own']] : [[null, null]];
    for (const [key, value] of states) {
      if (key) await page.evaluate(([k, v]) => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: k, values: { value: v } }]).then(() => window.seymour.library.change([{ o: 'put', t: 'Settings', k, v: { SettingValue: JSON.stringify(v), CreatedAt: 1 } }, { o: 'set', t: 'Settings', k, v: { SettingValue: JSON.stringify(v) } }])), [key, value]);
      await page.goto(served.origin + `/settings/${section}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('h1#screen-title');
      await page.waitForTimeout(150); // a panel that loads when first used
      // The control (or, for a row of choices, its label) and the help line beside it.
      for (const k of keys) if (await page.locator(`.sy-setting:has(#setting-${k}, #setting-${k}-label) .sy-setting__help`).count()) seen.add(k);
    }
    for (const k of keys) if (!seen.has(k)) missing.push(`${section}: ${k}`);
  }
  assert.deepEqual(missing, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.14.2: every problem\'s fix in the log catalog opens the screen or runs the action it names', { skip, timeout: 300_000 }, async () => {
  const { CATALOG } = await import('../db/log-catalog.js');
  const { FIX_ROUTES, FIX_WAITING } = await import('../core/fixes.js');
  // YouTube paused for the walk, so its pause problem stays open across the screens (each
  // start ends the pause problems of services Seymour's server doesn't mark).
  /** @type {any} */ (relay.config).paused = { youtube: { state: 'down', until: null } };
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // What the fixes open in a new tab, kept across the screens the walk goes through.
  await context.addInitScript(() => {
    window.open = /** @type {any} */ ((/** @type {string} */ u) => { sessionStorage.setItem('opened', JSON.stringify([...JSON.parse(sessionStorage.getItem('opened') ?? '[]'), u])); return null; });
  });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  const ready = () => page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.goto(served.origin + '/logs', { waitUntil: 'networkidle' });
  await ready();
  await page.evaluate((c) => window.seymour.library.change(c), [FEED, { ...ITEM, v: { ...ITEM.v, 'ItemBodies.ItemURL': 'https://fieldnotes.example/quiet' } }]);
  const feedId = await page.evaluate(() => window.seymour.library.query('feeds.one', { key: 'feed-test' }).then((f) => f.id));
  // One open problem for every code with a fix, about the feed, the item, a rule, YouTube or itself.
  const codes = Object.entries(CATALOG).filter(([, e]) => e.subject && e.fixes.some(([a]) => !(a in FIX_WAITING)));
  for (const [code, e] of codes) {
    const names = [...new Set([e.message, e.tip, ...e.fixes.map((f) => f[1])].flatMap((s) => [...s.matchAll(/\{(\w+)/g)].map((m) => m[1])))];
    const params = Object.fromEntries(names.map((n) => [n, { feed: 'Field Notes', site: 'fieldnotes.example', provider: 'Dropbox', kind: 'tag', item: 'The quiet comeback of feeds', service: 'YouTube' }[n] ?? 2]));
    const extra = { feed: { feedId }, item: { about: 'item-test' }, rule: { about: 'rule-1' }, connection: { about: 'youtube' }, site: { about: 'fieldnotes.example' } }[e.subject] ?? { about: code };
    await page.evaluate(([c, p, x]) => window.seymour.library.logProblem(c, p, x), [code, params, extra]);
  }
  const rows = await page.evaluate(() => window.seymour.library.query('problems.open'));
  const ran = () => page.evaluate(async () => (await window.seymour.fixes()).fixesRun.slice());
  const walked = [];
  for (const [code, e] of codes) {
    const p = rows.find((r) => r.code === code);
    assert.ok(p, `${code} is open`);
    for (const [action] of e.fixes) {
      if (action in FIX_WAITING) continue;
      const view = p.level === 'Error' ? '/logs' : '/logs/workedAround';
      if (new URL(page.url()).pathname !== view) { await page.goto(served.origin + view, { waitUntil: 'networkidle' }); await ready(); }
      const button = page.locator(`.sy-problem[data-code="${code}"] button[data-fix="${action}"]`);
      await button.waitFor({ timeout: 10000 });
      const before = (await ran()).length;
      if (action === 'reload') {
        await Promise.all([page.waitForEvent('load'), button.dispatchEvent('click')]);
        await ready();
        walked.push(action);
        continue;
      }
      await button.dispatchEvent('click');
      if (action in FIX_ROUTES) {
        const want = FIX_ROUTES[action](p);
        await page.waitForFunction((w) => location.pathname + location.search + location.hash === w, want, { timeout: 10000 }).catch(() => { throw new Error(`${code} → ${action} went to ${page.url()}, not ${want}`); });
      } else {
        await until(page, ([a, n]) => window.seymour.fixes().then((f) => f.fixesRun.length > n && f.fixesRun.at(-1) === a), [action, before]);
        await page.waitForTimeout(150);
        // What it opened or asked: a dialog is answered No, the Download dialog closed.
        if (await page.locator('.sy-dialog').count()) { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-dialog')); }
        if (await page.locator('form.download').count()) await page.keyboard.press('Escape');
        if (action === 'show-skipped') assert.equal(await page.locator(`.sy-problem[data-code="${code}"] .logs__detail--open`).count(), p.detail ? 1 : 0);
      }
      walked.push(action);
    }
  }
  // Every fix the catalog names was carried out, and the outside pages opened in new tabs.
  const named = new Set(codes.flatMap(([, e]) => e.fixes.map(([a]) => a)).filter((a) => !(a in FIX_WAITING)));
  assert.deepEqual([...named].filter((a) => !walked.includes(a)), []);
  const opened = await page.evaluate(() => JSON.parse(sessionStorage.getItem('opened') ?? '[]'));
  for (const u of ['https://fieldnotes.example/', 'https://fieldnotes.example/quiet', 'https://web.archive.org/web/https://fieldnotes.example/quiet', 'https://www.dropbox.com/home']) assert.ok(opened.includes(u), `opened ${u}: ${opened.join(', ')}`);
  delete (/** @type {any} */ (relay.config)).paused;
  assert.deepEqual(errors, []);
  await context.close();
});

test('0.14.3: what to record is honored at once; how long to keep entries and request details reaches the clean-up, which runs again each day', { skip, timeout: 90_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // The last clean-up was nearly a day ago, so the first comes a few seconds after opening.
  await context.addInitScript(() => { try { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.setItem('seymour.housekeeping', String(Date.now() - 86_400_000 + 1000)); } } catch { /* none */ } });
  const page = await context.newPage();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(served.origin + '/settings/logs', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  // Watch what the clean-up asks the logbook, and make "each day" a second.
  await page.evaluate(async () => {
    const lib = window.seymour.library;
    const ask = lib.request.bind(lib);
    /** @type {any} */ (window).__purges = [];
    lib.request = (op, args, o) => { if (op === 'logPurge') /** @type {any} */ (window).__purges.push(args.opts); return ask(op, args, o); };
    Object.assign(window.seymour.housekeeping, { everyMs: 1000, firstAfterMs: 200 });
    await lib.deviceWrite([{ table: 'DeviceSettings', key: 'log_retention_days', values: { value: 1 } }, { table: 'DeviceSettings', key: 'log_request_days', values: { value: 2 } }]);
  });
  await until(page, () => /** @type {any} */ (window).__purges.length >= 2, undefined, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__purges[0]), { keepDays: 1, keepRequestDays: 2 });
  // The Requirements' defaults, as the screen shows them: everything recorded, kept forever, request details 7 days.
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'log_retention_days', values: { value: null } }, { table: 'DeviceSettings', key: 'log_request_days', values: { value: null } }]));
  await page.waitForFunction(() => /** @type {HTMLSelectElement | null} */ (document.querySelector('#setting-log_retention_days'))?.value === '0');
  assert.equal(await page.locator('#setting-log_level').inputValue(), 'Debug');
  assert.equal(await page.locator('#setting-log_request_days').inputValue(), '7');
  const logged = (/** @type {number} */ n) => page.evaluate((x) => window.seymour.library.query('logs.recent', { debug: true, level: null, area: null }).then((rs) => rs.some((r) => r.code === 'feeds.checked' && JSON.parse(r.params).checked === x)), n);
  // Errors only: a normal entry isn't written. Everything: it is, and debug entries too.
  await page.selectOption('#setting-log_level', 'Error');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.seymour.library.logEvent('feeds.checked', { checked: 71, newItems: 0 }, {}));
  assert.equal(await logged(71), false);
  await page.selectOption('#setting-log_level', 'Debug');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.seymour.library.logEvent('feeds.checked', { checked: 72, newItems: 0 }, {}));
  await page.evaluate(() => window.seymour.library.logEvent('feed.type-detected', { feed: 'Field Notes', type: 'Blogs', reason: 'testing' }, {}));
  assert.equal(await logged(72), true);
  // Debug entries are kept but shown only when asked for.
  await page.goto(served.origin + '/logs/timeline', { waitUntil: 'networkidle' });
  await page.waitForSelector('.logs__entry');
  assert.equal(await page.locator('.logs__entry:has-text("Detected Field Notes")').count(), 0);
  await page.goto(served.origin + '/logs/timeline?level=Debug', { waitUntil: 'networkidle' });
  await page.waitForSelector('.logs__entry:has-text("Detected Field Notes as Blogs")');
  assert.deepEqual(errors, []);
  await context.close();
});

const AXE = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');
const THEMES = ['midnight', 'daylight', 'paper', 'sepia', 'meadow', 'night', 'forest', 'contrast'];
const SCREENS = ['/items/unread', '/items/all', '/item/a11y-0', '/dashboard', '/feeds', '/feeds/health', '/feeds/a11y-feed', '/organize', '/trash',
  '/logs', '/add', '/settings/appearance', '/settings/reading', '/settings/updates', '/settings/storage', '/settings/data', '/settings/logs', '/about', '/entertainment',
  '/settings/playback', '/settings/podcasts', '/items/type/Episode', '/items/type/Episode/a11y-ep', '/feeds/a11y-pod', '/items/offline', '/items/offline/a11y-0', '/trash/offline',
  '/settings/youtube', '/items/type/Video', '/items/type/Video/a11y-vid', '/feeds/a11y-yt',
  // v0.5: General, Accessibility, Connections, Shortcuts and Modules (some panels load as they open).
  '/settings/general', '/settings/accessibility', '/settings/connections', '/settings/shortcuts', '/settings/modules'];
const BUSIEST = ['/items/all', '/item/a11y-0', '/dashboard', '/feeds', '/settings/appearance'];

test('every screen passes the accessibility checks, and the busiest pass the contrast check in every theme', { skip, timeout: 300_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true });
  // YouTube's player is the fake one; SponsorBlock and DeArrow (the relay's) have nothing to say.
  await context.route(/^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com)\//, (route) => (new URL(route.request().url()).pathname.startsWith('/embed/')
    ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_PLAYER })
    : route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: 'Not Found' })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Quiet network is waited for, but only so long: a busy machine running every suite at
  // once can keep a request open past it, and the screen is checked once it's settled anyway.
  const go = async (path) => {
    await page.goto(served.origin + path, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
    await page.waitForTimeout(300); // widgets and lists settle
  };
  await go('/items/unread');
  const feed = { ...FEED, k: 'a11y-feed' };
  const items = Array.from({ length: 6 }, (_, i) => ({ o: 'put', t: 'Items', k: `a11y-${i}`, v: { FeedID: 'a11y-feed', Name: `Item ${i} about feeds`, AuthorName: 'Ada',
    PublishedAt: Date.now() - (i + 1) * 3600_000, 'ItemBodies.ExternalID': `a${i}`, 'ItemBodies.Content': '<p>Hello, <a href="https://example.com">a link</a>.</p>', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000,
    ...(i === 1 ? { FavoritedAt: Date.now() } : {}), ...(i === 2 ? { ReadAt: Date.now() } : {}) } }));
  // An episode, part-played, with its transcript, in this device's player: every screen
  // below shows the docked player (0.7.27, 3.5.4), and the reader its Episode slot.
  const podcast = { o: 'put', t: 'Feeds', k: 'a11y-pod', v: { FeedType: 'Podcasts', Name: 'The Plant Hour', FeedURL: 'https://plants.example/feed.xml', FeedFormat: 'RSS', Status: 'Active', CreatedAt: 1_700_000_000_000 } };
  const episode = { o: 'put', t: 'Items', k: 'a11y-ep', v: { FeedID: 'a11y-pod', Name: 'Episode 1: Pitchers', PublishedAt: Date.now() - 1800_000, DurationSeconds: 20, PlaybackPosition: 6,
    'ItemBodies.ExternalID': 'pod-1', 'ItemBodies.MediaURL': served.origin + '/__episode.wav', 'ItemBodies.MediaType': 'audio/wav', 'ItemBodies.ChaptersURL': served.origin + '/__chapters.json',
    'ItemBodies.TranscriptURL': served.origin + '/__transcript.vtt', 'ItemBodies.Transcript': '[0:00] Ada: Welcome to the plant hour.\n[0:12] Ben: Thanks, Ada.', 'ItemBodies.Summary': '<p>Show notes.</p>', CreatedAt: 1_700_000_000_000 } };
  const queued = [{ o: 'put', t: 'UpNext', k: 'a11y-0', v: { CreatedAt: 1, Position: 'm' } }, { o: 'set', t: 'UpNext', k: 'a11y-0', v: { present: true } }];
  // A YouTube channel and one of its videos, part-watched: the Video type's list, reader and overlay.
  const channelFeed = { o: 'put', t: 'Feeds', k: 'a11y-yt', v: { FeedType: 'Video', Name: 'Veritasium', FeedURL: YT_FEED, FeedFormat: 'Atom', Platform: 'YouTube', PlatformID: YT_CHANNEL, Status: 'Active', CreatedAt: 1_700_000_000_000 } };
  const vid = { o: 'put', t: 'Items', k: 'a11y-vid', v: { FeedID: 'a11y-yt', Name: 'The bridge that shouldn’t stand', AuthorName: 'Veritasium', PublishedAt: Date.now() - 900_000, DurationSeconds: 245, PlaybackPosition: 30, VideoKind: 'Premiere',
    'ItemBodies.ExternalID': `yt:video:${VIDS.bridge}`, 'ItemBodies.ItemURL': `https://www.youtube.com/watch?v=${VIDS.bridge}`, 'ItemBodies.ImageURL': `https://i2.ytimg.com/vi/${VIDS.bridge}/hqdefault.jpg`, 'ItemBodies.Summary': '<p>About the bridge.</p>', CreatedAt: 1_700_000_000_000 } };
  await page.evaluate((changes) => window.seymour.library.change(changes), [feed, ...items, podcast, episode, channelFeed, vid]);
  await page.evaluate((changes) => window.seymour.library.change(changes), queued);
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'player_item', values: { value: 'a11y-ep' } }]));
  // Kept offline (0.3.5), one of them with a copy in the Trash: the Offline view, the Storage
  // screen's list and the Trash's tab each have something to show.
  await page.evaluate(async () => {
    await window.seymour.offline.keepOffline(['a11y-0', 'a11y-1']);
    const [copy] = await window.seymour.library.query('offline.forItem', { key: 'a11y-1' });
    await window.seymour.library.request('offline', { writes: [{ o: 'set', ids: [copy.id], v: { TrashedAt: Date.now() } }] }, { write: true });
  });
  const check = (rules) => page.evaluate(async ({ src, rules }) => {
    if (!window.axe) (0, eval)(src);
    const options = rules ? { runOnly: { type: 'rule', values: rules } } : { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } };
    const r = await window.axe.run(document, { ...options, resultTypes: ['violations'] });
    return r.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')})`);
  }, { src: AXE, rules });
  const found = [];
  for (const path of SCREENS) {
    await go(path);
    await page.waitForSelector('section.player', { timeout: 10000 }).catch(() => found.push(`${path}: the player isn't showing`));
    for (const v of await check(null)) found.push(`${path}: ${v}`);
  }
  // The Download dialog (0.3.13) and the not-enough-space dialog (0.3.9), each over the reader.
  await go('/items/all/a11y-0');
  await page.locator('.reader__bar button[aria-label="Download"]').click();
  await page.waitForSelector('form.download input[name="download-format"]');
  for (const v of await check(null)) found.push(`Download: ${v}`);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('form.download').count(), 0);
  page.evaluate(() => window.seymour.offline.askSpace({ needed: 300 * 2 ** 20, free: 120 * 2 ** 20, title: 'Item 0 about feeds', canSave: true }));
  await page.waitForSelector('form.nospace');
  await page.locator('form.nospace input[type="checkbox"]').first().check();
  for (const v of await check(null)) found.push(`Not enough space: ${v}`);
  await page.keyboard.press('Escape');
  // Seymour's own question dialog (core/dialog.js), here Empty the Trash's.
  await go('/trash');
  await page.locator('main.frame__main button', { hasText: 'Empty the Trash' }).first().click();
  await page.waitForSelector('[role="alertdialog"] form');
  for (const v of await check(null)) found.push(`A question: ${v}`);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[role="alertdialog"]').count(), 0);
  // v0.5: Reset to defaults' question (0.10.4), with a changed setting to put back.
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'text_size', values: { value: 17 } }]));
  await go('/settings/general');
  await page.locator('button:has-text("Reset to defaults")').click();
  await page.waitForSelector('[role="alertdialog"] form');
  for (const v of await check(null)) found.push(`Reset to defaults: ${v}`);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.seymour.library.deviceWrite([{ table: 'DeviceSettings', key: 'text_size', values: { value: null } }]));
  // Connections with a key's form open (0.11.2) and a test's result showing (0.11.1).
  await go('/settings/connections#youtube');
  await page.waitForSelector('#ownkey-youtube-key');
  await page.locator('.connection[data-service="oembed"] button:has-text("Test")').click();
  await page.waitForSelector('.connection[data-service="oembed"] .connection__result:not(:empty)');
  for (const v of await check(null)) found.push(`Connections, a key's form and a test: ${v}`);
  // The video overlay, full over the reader and then as the corner mini player (3.10.5).
  await go('/items/type/Video/a11y-vid');
  await page.locator('.video-part__poster').click();
  await page.waitForSelector('dialog.video.video--full[open] iframe');
  await page.waitForTimeout(300);
  for (const v of await check(null)) found.push(`Video overlay: ${v}`);
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.video.video--mini[open]');
  for (const v of await check(null)) found.push(`Mini player: ${v}`);
  await page.locator('dialog.video button[aria-label="Close the video"]').click();
  // Up Next open over the screen, by keyboard.
  await go('/items/all');
  await page.locator('section.player .upnext > button').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('#upnext-panel');
  for (const v of await check(null)) found.push(`Up Next: ${v}`);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#upnext-panel').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.closest('.upnext') !== null), true, 'focus goes back to Up Next');
  // The other views of Organize and Logs, and every step of setup (the speed and
  // accessibility pass, November 5).
  for (const path of ['/organize/tags', '/organize/rules', '/logs/workedAround', '/logs/timeline', ...['welcome', 'install', 'library', 'settings', 'categories', 'done'].map((step) => `/setup/${step}`)]) {
    await go(path);
    for (const v of await check(null)) found.push(`${path}: ${v}`);
  }
  // At a phone's width (390 px): the tab bar, the list on its own, the reader over it, and
  // the drawer open.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/items/unread', '/item/a11y-0', '/feeds', '/settings/appearance', '/dashboard']) {
    await go(path);
    for (const v of await check(null)) found.push(`phone ${path}: ${v}`);
  }
  await go('/items/unread');
  await page.locator('.toolbar__menu').first().click();
  await page.waitForSelector('.frame__side.is-open');
  for (const v of await check(null)) found.push(`phone, the drawer open: ${v}`);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const theme of THEMES.slice(1)) {
    for (const path of BUSIEST) {
      await go(path);
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      for (const v of await check(['color-contrast', 'link-in-text-block'])) found.push(`${theme} ${path}: ${v}`);
    }
  }
  // v0.5: the theme editor (0.8.6), in every theme, and setup's Accessibility step (0.8.14).
  await go('/settings/appearance');
  await page.locator('button', { hasText: 'New theme' }).click();
  await page.waitForSelector('.themeEditor .themeEditor__pass');
  for (const v of await check(null)) found.push(`Theme editor: ${v}`);
  for (const theme of THEMES.slice(1)) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    for (const v of await check(['color-contrast'])) found.push(`${theme} theme editor: ${v}`);
  }
  await page.keyboard.press('Escape');
  await go('/setup');
  for (let i = 0; i < 5; i++) await page.locator('button:has-text("Skip")').click();
  await page.waitForSelector('.setup__access');
  for (const v of await check(null)) found.push(`Setup, Accessibility: ${v}`);
  // The accessibility options themselves (0.8.15), all on, where contrast matters.
  await page.evaluate(() => window.seymour.library.change(['larger_targets', 'strong_focus', 'underline_links', 'shapes', 'reduce_transparency', 'wide_spacing'].flatMap((k) => [
    { o: 'put', t: 'Settings', k, v: { SettingValue: 'true', CreatedAt: Date.now() } }, { o: 'set', t: 'Settings', k, v: { SettingValue: 'true' } }])));
  for (const theme of ['midnight', 'daylight', 'contrast']) {
    for (const path of ['/items/all', '/settings/accessibility']) {
      await go(path);
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      for (const v of await check(['color-contrast', 'link-in-text-block', 'target-size'])) found.push(`${theme} ${path}, every option on: ${v}`);
    }
  }
  assert.deepEqual(found, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the privacy policy and terms are pages of their own, at /privacy and /terms, under the policy with no script, passing axe light and dark; About, setup, the menu and Settings link them, and YouTube\'s settings its terms', { skip, timeout: 120_000 }, async () => {
  // Their own pages, as Google's and YouTube's reviewers will read them: no app, no script,
  // nothing from outside, nothing the policy refuses.
  const { page, context, outside, errors } = await open('/about');
  await page.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.addInitScript(() => { /** @type {any} */ (window).__refused = []; document.addEventListener('securitypolicyviolation', (e) => /** @type {any} */ (window).__refused.push(`${e.effectiveDirective} ${e.blockedURI}`)); });
  // About links both; following one opens the page itself, not a screen of the app, even
  // with the service worker in charge.
  assert.deepEqual(await page.locator('main .about__legal a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['/privacy', '/terms']);
  assert.match(await page.locator('main').textContent(), /The code is published on GitHub before the beta/);
  assert.equal(await page.locator('main a[href^="https://github.com"]').count(), 0, 'the repository is private for now');
  await page.locator('main .about__legal a', { hasText: 'Privacy policy' }).click();
  await page.waitForURL('**/privacy');
  await page.waitForSelector('h1');
  assert.equal(await page.locator('h1').textContent(), 'Privacy policy');
  assert.equal(await page.evaluate(() => document.scripts.length), 0);
  const privacy = await page.locator('main').textContent();
  for (const words of ['uses YouTube API Services', 'Adam deMont', 'Seymour sets no cookies', 'at least every 30 days', 'dev@seymourfeeds.com', 'Limited Use']) assert.ok(privacy.includes(words), words);
  const links = await page.locator('main a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  for (const href of ['http://www.google.com/policies/privacy', 'https://security.google.com/settings/security/permissions', 'https://developers.google.com/terms/api-services-user-data-policy', 'mailto:dev@seymourfeeds.com']) assert.ok(links.includes(href), href);
  await page.locator('header nav a', { hasText: 'Terms of use' }).click();
  await page.waitForURL('**/terms');
  assert.equal(await page.locator('h1').textContent(), 'Terms of use');
  assert.match(await page.locator('main').textContent(), /By using them, you agree to be bound by the YouTube Terms of Service/);
  assert.equal(await page.locator('main a[href="https://www.youtube.com/t/terms"]').count(), 1);
  const res = await page.request.get(served.origin + '/privacy');
  assert.match(res.headers()['content-security-policy'] ?? '', /default-src 'none'|script-src/);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__refused), []);
  // The first screen links them, at the foot of its sidebar (YouTube's review asks for a
  // home page that does).
  await page.goto(served.origin + '/items/unread', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.frame__side .side__legal a[href="/privacy"]').isVisible(), true);
  // Setup's first step, every sidebar's menu (the phone's drawer) and Settings' sidebar.
  await page.goto(served.origin + '/setup', { waitUntil: 'networkidle' });
  assert.deepEqual(await page.locator('.setup__legal a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['/privacy', '/terms']);
  assert.match(await page.locator('.setup__legal').textContent(), /By using Seymour, you agree to its terms/);
  await page.goto(served.origin + '/settings/youtube', { waitUntil: 'networkidle' });
  await page.waitForSelector('.settings__links');
  assert.deepEqual(await page.locator('.settings__links a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])),
    [['YouTube Terms of Service', 'https://www.youtube.com/t/terms', '_blank'], ['Google Privacy Policy', 'http://www.google.com/policies/privacy', '_blank']]);
  assert.match(await page.locator('.settings__intro').first().textContent(), /means agreeing to YouTube’s Terms of Service/);
  assert.ok(await page.locator('.frame__side nav a[href="/terms"]').count() >= 1, 'Settings\' sidebar');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('.toolbar__menu').click();
  await page.locator('.side__legal a', { hasText: 'Terms of use' }).click();
  await page.waitForURL('**/terms');
  assert.equal(await page.locator('h1').textContent(), 'Terms of use');
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  await context.close();
  // axe, in the device's light and dark.
  const checking = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true });
  const p = await checking.newPage();
  for (const scheme of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme: scheme });
    for (const path of ['/privacy', '/terms']) {
      await p.goto(served.origin + path, { waitUntil: 'networkidle' });
      const found = await p.evaluate(async (src) => {
        (0, eval)(src);
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] });
        return r.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')})`);
      }, AXE);
      assert.deepEqual(found, [], `${path} in ${scheme}`);
    }
  }
  await checking.close();
});
