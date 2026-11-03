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
import { launch, chromiumPath } from '../security/browser.js';
import { headers, APP } from '../security/csp.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm' };
const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';

function serveDist() {
  const app = headers(APP);
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file) && !/\.[a-z0-9]+$/i.test(url.pathname)) file = join(dist, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    const h = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
    for (const [k, v] of Object.entries(app)) h[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
    res.writeHead(200, h);
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) })));
}

let browser, site;
before(async () => {
  if (skip) return;
  if (!existsSync(join(dist, 'index.html'))) execFileSync('node', [join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
  [browser, site] = await Promise.all([launch(), serveDist()]);
});
after(async () => { await browser?.close(); await site?.close(); });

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
  await page.goto(site.origin + path, { waitUntil: 'networkidle' });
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
  await page.goto(site.origin + '/', { waitUntil: 'networkidle' });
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
  await a.goto(site.origin + '/items/unread', { waitUntil: 'networkidle' });
  await a.waitForFunction(() => window.seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  const info = await a.evaluate(() => window.seymour.library.info);
  assert.equal(info.schema, 1);
  assert.equal(info.deviceId.length, 12);
  // A second tab works through the first.
  const b = await context.newPage();
  b.on('pageerror', (e) => errors.push(String(e)));
  await b.goto(site.origin + '/items/unread', { waitUntil: 'networkidle' });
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
