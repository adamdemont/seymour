// Screenshots of one module for review (redesign, December 15): the built app served as the
// Worker serves it, on a computer and a phone, after a setup script drives the UI.
// Run: npm run build && node scripts/module-shots.mjs <out dir> <setup.mjs>
// The setup module exports `path` (where to open) and `async setup(page)`; nothing leaves this machine.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../security/browser.js';
import { headers, APP } from '../security/csp.js';

process.env.TZ = 'America/New_York';
const dist = join(fileURLToPath(new URL('../', import.meta.url)), 'dist');
const [outDir, setupFile] = process.argv.slice(2);
if (!outDir || !setupFile) { console.error('usage: node scripts/module-shots.mjs <out dir> <setup.mjs>'); process.exit(2); }
const { path, setup, name = 'module' } = await import(pathToFileURL(resolve(setupFile)).href);
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' });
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
  res.writeHead(200, h); res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', () => r(null)));
const origin = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
mkdirSync(outDir, { recursive: true });
const browser = await launch();
const errors = [];
for (const [form, opts] of Object.entries({ computer: { viewport: { width: 1280, height: 860 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })) {
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${form}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${form}: ${m.text()}`));
  await page.goto(origin + path);
  await page.waitForSelector('.fr-screen');
  await setup(page, form);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, `${name}-${form}.png`), fullPage: true });
  await ctx.close();
}
await browser.close(); server.close();
console.log(JSON.stringify({ errors }));
