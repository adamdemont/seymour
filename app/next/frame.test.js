// The new frame (app/next) built, in Chromium, under the real security headers
// (security/csp.js), served as the Worker serves it: any address under /next that isn't a
// file gets the frame's page. Its library is schema version 2, seeded through the page with
// changes from the write layer (db/v2/store.js), as the frame's own screens will write.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch, chromiumPath } from '../../security/browser.js';
import { headers, APP } from '../../security/csp.js';
import * as store from '../../db/v2/store.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(root, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm' };
const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';

function serveDist() {
  const app = headers(APP);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file) && !/\.[a-z0-9]+$/i.test(url.pathname)) file = join(dist, url.pathname.startsWith('/next') ? 'next/index.html' : 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    /** @type {Record<string, string>} */
    const h = { 'content-type': TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] || 'application/octet-stream', 'cache-control': 'no-store' };
    for (const [k, v] of Object.entries(app)) h[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
    res.writeHead(200, h);
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, close: () => new Promise((r) => server.close(r)) })));
}

/** @type {any} */ let browser;
/** @type {any} */ let served;
before(async () => {
  if (skip) return;
  if (!existsSync(join(dist, 'next', 'index.html'))) execFileSync('node', [join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
  [browser, served] = await Promise.all([launch(), serveDist()]);
});
after(async () => { await browser?.close(); await served?.close(); });

/** A fresh browser profile (its own storage, so its own library) at a frame address. */
async function open(path = '/next', { width = 1280, height = 800, scheme = 'dark' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const outside = /** @type {string[]} */ ([]);
  const errors = /** @type {string[]} */ ([]);
  await context.route('**/*', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('console', (/** @type {any} */ m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (/** @type {any} */ e) => errors.push(String(e)));
  await page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  return { page, context, outside, errors };
}

const NOW = Date.now();
const DAY = 86_400_000;
/** A small library: categories, a tag, three sources in two sections, items in each. */
async function seedChanges() {
  const hobbies = store.addCategory({ name: 'Hobbies', now: NOW });
  const astronomy = store.addCategory({ name: 'Astronomy', parentKey: hobbies.key, now: NOW });
  const local = store.addCategory({ name: 'Local', color: '#3366aa', now: NOW });
  const weekend = store.addTag({ name: 'weekend', now: NOW });
  const blog = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Deep Sky Notes', address: 'https://deepsky.example/feed', format: 'RSS', categoryKey: astronomy.key, now: NOW });
  const plain = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Plain Words', address: 'https://plain.example/feed', format: 'RSS', now: NOW });
  const library = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Parkside Library', address: 'https://library.example/events.ics', format: 'iCal', categoryKey: local.key, now: NOW });
  const items = await Promise.all([
    store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a1', title: 'Seeing the Ring Nebula', publishedAt: NOW - 3600_000 }, NOW),
    store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a2', title: 'Choosing an eyepiece', publishedAt: NOW - 7200_000 }, NOW),
    store.storeFetched({ key: plain.key, section: 'Articles' }, { externalId: 'a3', title: 'On short sentences', publishedAt: NOW - 9000_000 }, NOW),
    store.storeFetched({ key: library.key, section: 'Events' }, { externalId: 'e1', title: 'Star party', publishedAt: NOW - DAY, details: { StartsAt: NOW + 2 * DAY } }, NOW),
  ]);
  return {
    keys: { plain: plain.key, a1: items[0].key },
    changes: [...hobbies.changes, ...astronomy.changes, ...local.changes, ...weekend.changes, ...blog.changes, ...plain.changes, ...library.changes,
      ...items.map((i) => i.change), ...store.tagItem(items[0].key, weekend.key, true, NOW)],
  };
}

const entries = (/** @type {any} */ page, /** @type {string} */ sel) => page.locator(sel).evaluateAll((els) => els.map((e) => /** @type {HTMLElement} */ (e).innerText.replace(/\s+/g, ' ').trim()));

test('the frame opens at Home with the thirteen sections, Journal after Tasks, under the policy', { skip }, async () => {
  const { page, context, outside, errors } = await open('/next');
  assert.equal(new URL(page.url()).pathname, '/next/home');
  assert.deepEqual(await page.locator('.fr-panel [data-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section'))),
    ['home', 'search', 'saved', 'projects', 'tasks', 'journal', 'articles', 'events', 'forums', 'social', 'podcasts', 'videos', 'settings']);
  assert.equal(await page.locator('.fr-panel a[aria-current="page"]').getAttribute('data-section'), 'home');
  assert.equal(await page.title(), 'Home · Seymour');
  // Seymour's own fonts, from its own address.
  await page.waitForFunction(() => document.fonts.check('600 20px Fraunces') && document.fonts.check('15px "Atkinson Hyperlegible Next"'));
  // A link moves without a reload, and a reload stays.
  await page.locator('.fr-panel a[data-section="journal"]').click();
  assert.equal(new URL(page.url()).pathname, '/next/journal');
  assert.equal(await page.locator('#fr-title').textContent(), 'Journal');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('.fr-panel a[aria-current="page"]').getAttribute('data-section'), 'journal');
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);
  await context.close();
});

test('the panel counts and lists what the library holds, in all three tabs', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/next/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  // Sections: counts, and the categories inside a section (a subcategory rolls up).
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count');
  assert.deepEqual(await entries(page, '.fr-panel a[data-section="articles"], .fr-panel a[data-section="events"]'), ['Articles 3 unread', 'Events 1 coming up this week']);
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--sub'), ['Hobbies 2 unread', 'Local 1 unread']);
  await page.locator('.fr-panel button[aria-label="Collapse Articles"]').click();
  await page.waitForSelector('.fr-panel button[aria-label="Expand Articles"]');
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--sub'), ['Local 1 unread']);
  // Taxonomy: the tree, folded until opened; tags; Unfiled.
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Taxonomy' }).click();
  await page.waitForSelector('.fr-panel .fr-tabpanel .fr-entry:has-text("weekend")');
  assert.deepEqual(await entries(page, '.fr-panel .fr-tabpanel .fr-entry'), ['Hobbies 2 unread', 'Local 1 unread', '# weekend 1 unread', 'Unfiled 1 unread']);
  await page.locator('.fr-panel button[aria-label="Expand Hobbies"]').click();
  await page.locator('.fr-panel button[aria-label="Expand Astronomy"]').click();
  assert.deepEqual((await entries(page, '.fr-panel .fr-tabpanel .fr-entry')).slice(0, 3), ['Hobbies 2 unread', 'Astronomy 2 unread', 'Articles 2 unread']);
  await page.fill('.fr-panel input[type="search"]', 'loc');
  assert.deepEqual(await entries(page, '.fr-panel .fr-tabpanel .fr-entry'), ['Local 1 unread', 'Events 1 unread']);
  // Sources: by section, with health; a broken one shows in Needs attention.
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Sources' }).click();
  await page.waitForSelector('.fr-panel .fr-entry--source');
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--source'), ['Deep Sky Notes , Working 2 unread', 'Plain Words , Working 1 unread', 'Parkside Library , Working 1 unread']);
  assert.equal(await page.locator('.fr-panel .fr-attention').count(), 0);
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.deviceWrite([{ table: 'Sources', key: k, values: { Health: 'Broken', ErrorCount: 3 } }]), seed.keys.plain);
  await page.waitForSelector('.fr-panel .fr-status .fr-attention:has-text("1 needs attention")');
  assert.equal(await page.locator('.fr-panel .fr-entry--source .fr-health--bad').count(), 1);
  // Reading an item takes it off every count.
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.markRead(seed.keys.a1, NOW));
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Sections' }).click();
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count:has-text("2")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the content sections move by keyboard and stay moved; the panel collapses and stays collapsed', { skip }, async () => {
  const { page, context, errors } = await open('/next/home');
  await page.locator('.fr-panel a[data-section="articles"]').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForFunction(() => document.querySelectorAll('.fr-panel [data-section]')[6]?.getAttribute('data-section') === 'events');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-section')), 'articles', 'focus stays on what moved');
  await page.locator('.fr-panel button[aria-label="Collapse the panel"]').click();
  await page.waitForSelector('.fr.fr--collapsed');
  // Both are kept: the order in Settings (it follows you), the panel's state on this device.
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr.fr--collapsed');
  assert.deepEqual((await page.locator('.fr-panel [data-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).slice(6, 8), ['events', 'articles']);
  const panel = await page.locator('.fr-panel').boundingBox();
  assert.equal(Math.round(panel?.width ?? 0), 64);
  assert.deepEqual(errors, []);
  await context.close();
});

test('on a phone: a header, the bottom bar, and More with the panel\'s tabs; nothing scrolls sideways', { skip }, async () => {
  const { page, context, errors } = await open('/next/home', { width: 390, height: 844 });
  assert.equal(await page.locator('.fr-panel').isVisible(), false);
  assert.deepEqual(await entries(page, '.fr-tabbar a'), ['Home', 'Search', 'Saved', 'Tasks', 'More']);
  await page.locator('.fr-tabbar a', { hasText: 'More' }).click();
  assert.equal(new URL(page.url()).pathname, '/next/more');
  assert.equal(await page.locator('.fr-more [role="tab"][aria-selected="true"]').textContent(), 'Sections');
  await page.locator('.fr-more a[data-section="podcasts"]').click();
  assert.equal(await page.locator('.fr-header__title').textContent(), 'Podcasts');
  assert.equal(await page.locator('.fr-tabbar a[aria-current="page"]').textContent(), 'More');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 390, `the page is ${width} pixels wide`);
  assert.deepEqual(errors, []);
  await context.close();
});

const AXE = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');

test('the frame passes the accessibility checks, light and dark, on a computer and a phone', { skip, timeout: 120_000 }, async () => {
  const seed = await seedChanges();
  for (const scheme of ['light', 'dark']) {
    for (const [width, path] of [[1280, '/next/home'], [760, '/next/home'], [390, '/next/more']]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, bypassCSP: true });
      const page = await context.newPage();
      await page.goto(served.origin + path, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
      await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
      await page.waitForSelector('[data-section="articles"] .fr-count', { state: 'attached' });
      for (const tab of ['Sections', 'Taxonomy', 'Sources']) {
        if (width !== 760) await page.locator('[role="tab"]:visible', { hasText: tab }).click();
        await page.waitForTimeout(150);
        await page.addScriptTag({ content: AXE });
        const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        const found = r.violations.map((/** @type {any} */ v) => `${scheme} ${width} ${tab}: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`);
        assert.deepEqual(found, []);
        if (width === 760) break;
      }
      await context.close();
    }
  }
});
