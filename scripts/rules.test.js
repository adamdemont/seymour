// Seymour's own code rules (docs/architecture.md, "Code quality"), checked over app/,
// core/ and workers/ on every pull request:
//   1. no raw HTML outside the item component (the only Trusted Types sink);
//   2. no words in components: text in JSX comes from the catalog, never typed inline;
//   3. every catalog key a component uses exists, and every key in the catalog is used;
//   4. a file that shows the words of one of the catalog's parts (app/words.js) loads it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import en from '../app/catalog/en.js';
import { PARTS } from '../app/catalog/parts.js';
import { SPEC_PARTS } from '../app/catalog/spec/parts.js';
import { SPEC_FILES } from '../app/catalog/spec/files.js';

// The in-depth design's modules' parts are written into app/catalog/spec (scripts/spec-app.mjs), with
// their own code's words (app/catalog/spec/own) where they have some.
const parts = Object.fromEntries(await Promise.all(Object.keys(PARTS).map(async (p) => [p, (p in SPEC_PARTS ? await SPEC_FILES[/** @type {keyof typeof SPEC_FILES} */ (p)]() : await import(`../app/catalog/en-${p}.js`)).default])));
const catalogWords = Object.assign({}, en, ...Object.values(parts));

const root = fileURLToPath(new URL('../', import.meta.url));
const CODE = ['app', 'core', 'workers'];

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

test("the catalog's parts hold only their own words, and every file that shows them loads them", () => {
  for (const [part, words] of Object.entries(parts)) {
    const prefix = PARTS[/** @type {keyof typeof PARTS} */ (part)];
    assert.deepEqual(Object.keys(words).filter((k) => !k.startsWith(prefix)), [], `en-${part}.js holds only ${prefix} keys`);
    assert.deepEqual(Object.keys(en).filter((k) => k.startsWith(prefix)), [], `${prefix} keys are in en-${part}.js, not en.js`);
  }
  const missing = [];
  for (const [rel, text] of sources) {
    if (rel === 'app/words.js' || rel.startsWith('app/catalog/')) continue;
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    for (const [part, prefix] of Object.entries(PARTS)) {
      if (!code.includes(prefix)) continue;
      const loads = new RegExp(`(useWords|wordsFor)\\([^)]*'${part}'`).test(code);
      if (!loads) missing.push(`${rel}: shows ${prefix} words without loading '${part}'`);
    }
  }
  assert.deepEqual(missing, []);
});
