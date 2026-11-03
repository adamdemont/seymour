// Builds what Cloudflare serves (dist/): the app from Vite, the Phase 1 spikes at their
// original addresses as records (the spike index moves to /spikes/), and dist/_headers.
// Then checks the first download against the 250 KB budget (docs/architecture.md).
// Run: npm run build. Workers Builds runs it before every deploy (wrangler.jsonc).

import { build } from 'vite';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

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
