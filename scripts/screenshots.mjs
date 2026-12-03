// The install screenshots (app/public/screenshots, named in the manifest): the built app,
// served as the Worker serves it, with the demo library (scripts/screenshots/library.js)
// in the Midnight theme, on a phone and on a computer. Nothing leaves this machine: feeds
// are never checked, and every picture is drawn (scripts/screenshots/pictures.js).
// Run: npm run build && npm run screenshots. Needs Chromium (security/browser.js).

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch } from '../security/browser.js';
import { headers, APP } from '../security/csp.js';
import { demoChanges } from './screenshots/library.js';
import { landscape } from './screenshots/pictures.js';

// The library's times are counted in the same zone the browser shows them in.
process.env.TZ = 'America/New_York';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const out = join(root, 'app/public/screenshots');
const PICTURES = 'https://pictures.seymourfeeds.invalid';
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' });

/** The shots: where each opens, on which device, and what the manifest calls it. */
export const SHOTS = [
  { file: 'phone-home.png', form: 'narrow', path: '/home', label: 'Home: pick up where you left off, and today’s picks from your feeds' },
  { file: 'phone-articles.png', form: 'narrow', path: '/articles', label: 'Articles from the news, science and technology sites you follow' },
  { file: 'phone-episode.png', form: 'narrow', path: 'episode', label: 'A podcast episode, ready to play' },
  { file: 'phone-following.png', form: 'narrow', path: '/following', label: 'Everything you follow, in one list' },
  { file: 'computer-home.png', form: 'wide', path: '/home', label: 'Home on a computer: what to finish, what’s queued, today’s picks and tasks' },
  { file: 'computer-articles.png', form: 'wide', path: '/articles', label: 'Articles on a computer, laid out like a magazine' },
];

/** Home's widgets in the shots, in order: [type, size]. Every other widget is off. */
const HOME = [['continue', 2], ['upnext', 1], ['picks', 2], ['tasks', 1], ['coming', 2], ['section-videos', 3], ['section-podcasts', 2]]
  .map(([type, size]) => ({ id: type, type, on: true, size }));

const DEVICES = {
  narrow: { viewport: { width: 432, height: 936 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 },
};

function serve() {
  const app = headers(APP);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file) && !/\.[a-z0-9]+$/i.test(url.pathname)) file = join(dist, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
    /** @type {Record<string, string>} */
    const h = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
    for (const [k, v] of Object.entries(app)) h[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
    res.writeHead(200, h);
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, close: () => server.close() })));
}

const picture = (/** @type {string} */ seed, /** @type {'wide' | 'square'} */ kind) => `${PICTURES}/${kind}/${encodeURIComponent(seed)}.svg`;

/** @param {any} browser @param {string} origin @param {'narrow' | 'wide'} form */
async function device(browser, origin, form) {
  const context = await browser.newContext({ ...DEVICES[form], colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'en-US', timezoneId: 'America/New_York' });
  // The app's own screens, without Getting started or a tip (app/guide-watch.js, quietGuide).
  await context.addInitScript(() => { try { localStorage.setItem('seymour.quiet', '1'); } catch { /* no storage */ } });
  await context.route('**/*', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.origin === PICTURES) {
      const [, kind, name] = u.pathname.split('/');
      const [w, h] = kind === 'square' ? [600, 600] : [960, 540];
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: landscape(decodeURIComponent(name), w, h) });
    }
    // A YouTube video's thumbnail: drawn from its id.
    if (u.hostname === 'i.ytimg.com') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: landscape(u.pathname.split('/')[2], 320, 180) });
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (/** @type {any} */ e) => console.warn(`  page error: ${e}`));
  await page.goto(`${origin}/home`, { waitUntil: 'load' });
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 20_000 });
  // Midnight; Home's widgets that have something to show; the magazine of articles on a computer (a phone keeps its rows, which show more).
  await page.evaluate(([layout, wide]) => {
    const s = /** @type {any} */ (window).seymour;
    s.setPref('appearance.theme', 'dark');
    s.setPref('home.layout', layout);
    if (wide) s.setPref('articles.view', 'magazine');
  }, [HOME, form === 'wide']);
  const { changes, keys } = await demoChanges(Date.now(), picture);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), changes);
  return { context, page, keys };
}

/** Opens a screen the way a link in the app does. @param {any} page @param {string} path */
async function go(page, path) {
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(2500);
  // Pictures drawn in, and nothing still fading.
  // (Pictures below the fold may be lazy and never load: a few seconds at most.)
  await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 4000)),
    Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))))]));
  await page.waitForTimeout(400);
}

export async function capture({ only = /** @type {string[] | null} */ (null) } = {}) {
  if (!existsSync(join(dist, 'index.html'))) execFileSync('node', [join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
  mkdirSync(out, { recursive: true });
  const [browser, served] = await Promise.all([launch(), serve()]);
  try {
    for (const form of /** @type {const} */ (['narrow', 'wide'])) {
      const shots = SHOTS.filter((s) => s.form === form && (!only || only.includes(s.file)));
      if (!shots.length) continue;
      const { context, page, keys } = await device(browser, /** @type {any} */ (served).origin, form);
      for (const s of shots) {
        await go(page, s.path === 'episode' ? `/podcasts/item/${encodeURIComponent(keys.episode)}` : s.path);
        writeFileSync(join(out, s.file), await page.screenshot({ type: 'png' }));
        console.log(`${s.file}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    /** @type {any} */ (served).close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await capture({ only: process.argv.length > 2 ? process.argv.slice(2) : null });
