// Seymour's own code rules (docs/architecture.md, "Code quality"), checked over app/,
// core/, workers/ and modules/ on every pull request:
//   1. no raw HTML outside the item component (the only Trusted Types sink);
//   2. no module importing another module;
//   3. no words in components: text in JSX comes from the catalog, never typed inline;
//   4. every catalog key a component uses exists, and every key in the catalog is used.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../app/catalog/en.js';
import { MODULES } from '../modules/index.js';

// The app's words and every module's, as the app merges them at startup (app/main.jsx).
const catalogWords = Object.assign({}, en, ...MODULES.map((m) => m.catalog ?? {}));

const root = fileURLToPath(new URL('../', import.meta.url));
const CODE = ['app', 'core', 'workers', 'modules'];

function* files(dir) {
  if (!statSync(dir, { throwIfNoEntry: false })) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { if (name !== 'node_modules') yield* files(path); }
    else if (/\.(js|jsx|mjs)$/.test(name) && !name.endsWith('.test.js')) yield path;
  }
}
const sources = [...CODE.flatMap((d) => [...files(join(root, d))])].map((p) => [relative(root, p), readFileSync(p, 'utf8')]);

test('raw HTML is set only by the item component', () => {
  const found = sources.filter(([rel, text]) => /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/.test(text) && !/^app\/components\/ItemText\.jsx$/.test(rel)).map(([rel]) => rel);
  assert.deepEqual(found, []);
});

test('no module imports another module', () => {
  const found = [];
  for (const [rel, text] of sources) {
    const mine = rel.match(/^modules\/([^/]+)\//)?.[1];
    for (const m of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const target = m[1];
      const other = target.match(/(?:^|\/)modules\/([^/]+)\//)?.[1] ?? target.match(/^@modules\/([^/]+)\//)?.[1];
      if (other && other !== mine) found.push(`${rel} imports ${target}`);
    }
  }
  assert.deepEqual(found, []);
});

test('components show no words of their own', () => {
  const found = [];
  for (const [rel, text] of sources.filter(([r]) => r.endsWith('.jsx'))) {
    // Text between tags, outside {expressions}: a letter run of two or more words.
    for (const m of text.matchAll(/>\s*([^<>{}]*?[A-Za-z]{2,}[^<>{}]*?)\s*</g)) {
      const words = m[1].trim();
      if (/[\n'"`;]/.test(words)) continue; // code between a `>` and a `<`, not markup
      if (words && !/^[\s\W\d]*$/.test(words)) found.push(`${rel}: "${words}"`);
    }
  }
  assert.deepEqual(found, []);
});

test('every catalog key used exists, and every key in the catalog is used', () => {
  const used = new Set();
  const dynamic = [];
  for (const [rel, text] of sources) {
    for (const m of text.matchAll(/\bt\(\s*(['"`])([^'"`]+)\1/g)) if (!m[2].includes('${')) used.add(m[2]);
    for (const m of text.matchAll(/\bt\(\s*`([^`]*\$\{[^`]*)`/g)) dynamic.push([rel, m[1]]);
  }
  const keys = new Set(Object.keys(catalogWords));
  const missing = [...used].filter((k) => !keys.has(k));
  assert.deepEqual(missing, [], 'used but not in the catalog');
  // A key built at runtime (`rail.${key}`) counts as using every key with that prefix.
  const prefixes = dynamic.map(([, k]) => k.split('${')[0]);
  const unused = [...keys].filter((k) => !used.has(k) && !prefixes.some((p) => k.startsWith(p)));
  assert.deepEqual(unused, [], 'in the catalog but never used');
});
