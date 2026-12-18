// Every icon a screen names is drawn: Seymour's own (app/Icon.jsx) or one of the Lucide ones
// made by scripts/lucide-icons.mjs, whose list and file agree (December 16).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WANT } from './lucide-icons.mjs';
import { LUCIDE } from '../app/icons-lucide.js';

const root = new URL('../app/', import.meta.url).pathname;
/** @param {string} dir @returns {string[]} */
const files = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(jsx|js)$/.test(f) ? [p] : []; });

test('the Lucide file has every icon on the list, and only those', () => {
  assert.deepEqual(Object.keys(LUCIDE).sort(), Object.keys(WANT).sort());
  for (const [name, parts] of Object.entries(LUCIDE)) assert.ok(parts.length > 0, name);
});

test('every <Icon name="…"> names an icon that exists', () => {
  const icon = readFileSync(join(root, 'Icon.jsx'), 'utf8');
  const own = new Set([...icon.matchAll(/^ {2}'?([a-z][a-z0-9-]*)'?: /gm)].map((m) => m[1]));
  for (const name of Object.keys(LUCIDE)) assert.ok(!own.has(name), `${name} is both Seymour's own and Lucide's`);
  const missing = [];
  for (const f of files(root)) {
    for (const m of readFileSync(f, 'utf8').matchAll(/<Icon name="([a-z0-9-]+)"/g)) if (!own.has(m[1]) && !LUCIDE[m[1]]) missing.push(`${f.slice(root.length)}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});
