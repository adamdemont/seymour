// The review on previews (next/review/) leaves nothing out, and never reaches the live site.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { parts } from '../review/build.mjs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8'); const plan = JSON.parse(read('../plan.json')); const tables = JSON.parse(read('../data/tables.json'));
const list = await parts(); const items = list.flatMap((p) => p.secs.flatMap((s) => s.items)); const ids = new Set(items.map((i) => i.id));
test('every module, feature and table is there once, with a name', () => {
  assert.equal(ids.size, items.length); assert.deepEqual(items.filter((i) => !i.name), []);
  assert.deepEqual([...Object.keys(plan.mods).map((c) => `m-${c}`), ...plan.features.map((f) => `f-${f.id}`), ...tables.map((t) => `t-${t.name}`)].filter((i) => !ids.has(i)), []);
});
test('every address is one the app knows the shape of', () => assert.deepEqual(items.filter((i) => i.go && !/^(home|x-[a-z]+(-R-\d\d)?|[mt]-([A-Z]\d\d|X)(--[\w-]+)?|[lr]-[A-Za-z]+(-.+)?)$/.test(i.go)).map((i) => i.go), []));
test('only a preview gets it', () => { const s = read('../../scripts/build.mjs'); assert.match(s, /process\.env\.WORKERS_CI_BRANCH !== 'main'/); assert.doesNotMatch(read('../app/index.html'), /review/); });
