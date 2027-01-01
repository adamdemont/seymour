// The Sources and licenses page lists every outside service and keeps up with the packages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { credits, services, SOFTWARE } from './credits.mjs';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the Sources and licenses page is up to date (node scripts/credits.mjs)', () => {
  assert.equal(read('app/public/credits.html'), credits());
});

test('it has a row for each service the privacy policy names for the new version, and no private address', () => {
  const named = [...read('app/public/privacy.html').matchAll(/data-services="([^"]+)"/g)].flatMap((m) => m[1].split(' '));
  assert.deepEqual(services().map((x) => x.key).sort(), [...named].sort());
  assert.doesNotMatch(credits(), /data\.[a-z]+\.com|href="\/(welcome|next)/);
});

test('every package the built app depends on is on it, or only helps while building', () => {
  const pack = JSON.parse(read('package.json')); const building = ['@preact/preset-vite', 'axe-core', 'playwright-core', 'typescript', 'vite', 'wrangler', '@tesseract.js-data/eng'];
  const all = Object.keys({ ...pack.dependencies, ...pack.devDependencies }).filter((p) => !building.includes(p));
  assert.deepEqual(SOFTWARE.map(([p]) => p).sort(), all.sort());
});
