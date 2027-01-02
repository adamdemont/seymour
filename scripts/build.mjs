// Builds what Cloudflare serves (dist/): the app from Vite, the Phase 1 spikes at their
// original addresses as records (the spike index moves to /spikes/), and dist/_headers.
// Then checks the first download against the 250 KB budget (docs/architecture.md).
// Run: npm run build. Workers Builds runs it before every deploy (wrangler.jsonc).

import { build } from 'vite';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const BUDGET = 250 * 1024;

rmSync(dist, { recursive: true, force: true });
await build({ configFile: join(root, 'vite.config.js'), logLevel: 'warn' });

// The spikes: every folder but their dependencies and tests.
const spikes = join(root, 'spikes');
const skip = new Set(['node_modules', 'test', 'out', '.wrangler']);
for (const entry of readdirSync(spikes, { withFileTypes: true })) {
  if (skip.has(entry.name)) continue;
  if (entry.name === 'index.html') {
    mkdirSync(join(dist, 'spikes'), { recursive: true });
    writeFileSync(join(dist, 'spikes', 'index.html'), readFileSync(join(spikes, entry.name), 'utf8').replaceAll('href="./', 'href="/'));
    continue;
  }
  if (['manifest.webmanifest', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png'].includes(entry.name)) continue; // the app's own
  cpSync(join(spikes, entry.name), join(dist, entry.name), { recursive: true, filter: (p) => !skip.has(p.split('/').at(-1)) });
}

// Reading text in scans (app/ocr.js): Tesseract's worker, its engine (plain, SIMD and relaxed
// SIMD builds; the worker picks what the device runs) and English, served as Seymour's own files,
// so nothing is fetched from anywhere else. Loaded only when a scan is read; not kept offline.
const ocr = join(dist, 'ocr');
mkdirSync(ocr, { recursive: true });
const nm = join(root, 'node_modules');
cpSync(join(nm, 'tesseract.js/dist/worker.min.js'), join(ocr, 'worker.min.js'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) cpSync(join(nm, 'tesseract.js-core', f), join(ocr, f));
cpSync(join(nm, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), join(ocr, 'eng.traineddata.gz'));

// The service worker: the app's own files, so it opens offline (app/sw.js). Spikes,
// fonts not yet loaded and on-demand pieces are left to the network and cached as used.
// The page is kept as '/home', where the relay always serves it: '/' can be the Welcome page (relay/src/front.js), and
// '/index.html' is a redirect, which a browser won't open from the worker.
const files = ['/home', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png'];
// The barcode reader (app/barcode.js, ~1 MB) only loads for someone scanning without the browser's own.
for (const name of readdirSync(join(dist, 'assets'))) if (!name.endsWith('.map') && !name.startsWith('zxing_reader')) files.push(`/assets/${name}`);
for (const name of readdirSync(join(dist, 'fonts'))) if (name.endsWith('.woff2')) files.push(`/fonts/${name}`);
const onDisk = (/** @type {string} */ f) => join(dist, f === '/home' ? 'index.html' : f);
const version = createHash('sha256').update(files.map((f) => readFileSync(onDisk(f))).reduce((a, b) => Buffer.concat([a, b]))).digest('hex').slice(0, 12);
writeFileSync(join(dist, 'sw.js'), readFileSync(join(root, 'app/sw.js'), 'utf8').replace("'__VERSION__'", JSON.stringify(version)).replace("'__FILES__'", JSON.stringify(files)));
console.log(`Service worker: ${files.length} files, version ${version}`);

// The new app (next/), at /next/ while it is being built: its data files, its code, and its own service worker.
await import('../next/tools/site.mjs');
await build({ configFile: join(root, 'next/vite.config.js'), logLevel: 'error' });
// On a branch's preview, /next/?family&review walks through everything in it (next/review/). Never on the live site.
if (process.env.REVIEW === '1' || (process.env.WORKERS_CI_BRANCH && process.env.WORKERS_CI_BRANCH !== 'main')) {
  const { addReview } = await import('../next/review/build.mjs');
  const r = await addReview(dist);
  console.log(`Review: ${r.items} things in ${r.parts} parts`);
}
{
  const at = join(dist, 'next');
  const list = ['/next/', ...['manifest.webmanifest', 'logo.svg', 'icon-192.png', 'icon-512.png', ...['tables', 'help', 'starter', 'icons', 'plan'].map((n) => `data/${n}.json`), ...readdirSync(join(at, 'assets')).filter((n) => !/^(zxing_reader|tesseract)/.test(n)).map((n) => `assets/${n}`)].map((n) => `/next/${n}`)];
  const mark = createHash('sha256').update(Buffer.concat(list.map((f) => readFileSync(join(dist, f === '/next/' ? 'next/index.html' : f))))).digest('hex').slice(0, 12);
  writeFileSync(join(at, 'sw.js'), readFileSync(join(root, 'next/app/sw.js'), 'utf8').replace("'__VERSION__'", JSON.stringify(mark)).replace("'__FILES__'", JSON.stringify(list)));
  const size = list.reduce((n, f) => n + gzipSync(readFileSync(join(dist, f === '/next/' ? 'next/index.html' : f))).length, 0);
  console.log(`New app: ${list.length} files, ${(size / 1048576).toFixed(1)} MB compressed, version ${mark}`);
  // What a slow phone waits for before it can type a password. Keep the big pieces behind it (next/app/ui/first.js).
  const entry = [...readFileSync(join(at, 'index.html'), 'utf8').matchAll(/(?:src|href)="\/next\/(assets\/[^"]+\.js)"/g)].reduce((n, m) => n + gzipSync(readFileSync(join(at, m[1]))).length, 0);
  console.log(`New app, before the password box: ${(entry / 1024).toFixed(1)} KB of scripts, of 120 KB allowed`);
  if (!entry || entry > 120 * 1024) { console.error('The new app loads too much before the password box.'); process.exit(1); }
}

// The first download: the page, its stylesheet and the scripts it loads at once (not the
// pieces loaded on demand, which Vite names by their source module).
const assets = join(dist, 'assets');
const index = readFileSync(join(dist, 'index.html'), 'utf8');
const first = [...index.matchAll(/(?:src|href)="\/assets\/([^"]+)"/g)].map((m) => m[1]);
let total = 0;
const lines = [];
for (const name of first) {
  const size = gzipSync(readFileSync(join(assets, name)), { level: 9 }).length;
  if (name.endsWith('.js')) total += size;
  lines.push(`  ${name}: ${(size / 1024).toFixed(1)} KB compressed`);
}
console.log(`First download (JavaScript, compressed): ${(total / 1024).toFixed(1)} KB of the ${BUDGET / 1024} KB budget`);
console.log(lines.join('\n'));
if (existsSync(assets)) {
  const all = readdirSync(assets).reduce((n, f) => n + statSync(join(assets, f)).size, 0);
  console.log(`All assets: ${(all / 1024).toFixed(0)} KB uncompressed`);
}
if (total > BUDGET) {
  console.error(`The first download is over budget by ${((total - BUDGET) / 1024).toFixed(1)} KB.`);
  process.exit(1);
}
