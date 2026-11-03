// docs/features.json is the Features tab as data. Every v1 feature has a home on a
// screen (docs/screens.md, "Where each feature lives"), and every core feature has a
// check in docs/modules/core.md, so neither can quietly fall out of the plan.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const features = JSON.parse(readFileSync(new URL('./features.json', import.meta.url), 'utf8'));
const leaf = features.filter((f) => f.release === 'v1' && f.id.split('.').length === 3);
const screens = readFileSync(new URL('./screens.md', import.meta.url), 'utf8');
const core = readFileSync(new URL('./modules/core.md', import.meta.url), 'utf8');

const ids = (text) => new Set(text.match(/\b\d+\.\d+\.\d+\b/g) ?? []);

test('v1 is 184 features in 29 modules', () => {
  assert.equal(leaf.length, 184);
  assert.equal(features.filter((f) => f.release === 'v1' && f.id.split('.').length === 2).length, 29);
});

test('every v1 feature lives on a screen', () => {
  const section = screens.slice(screens.indexOf('## Where each feature lives'), screens.indexOf('## Decided here'));
  const found = ids(section);
  // Entertainment's sections are listed as a range, "3.1 to 3.10", on the screens table.
  const missing = leaf.filter((f) => !found.has(f.id) && !/^3\.(?:[1-9]|10)\./.test(f.id)).map((f) => f.id);
  assert.deepEqual(missing, []);
});

test('every core feature has a check in the core spec', () => {
  const checks = core.slice(core.indexOf('## Checks'));
  const found = ids(checks);
  const missing = leaf.filter((f) => f.id.startsWith('0.') && !found.has(f.id)).map((f) => f.id);
  assert.deepEqual(missing, []);
  assert.equal(leaf.filter((f) => f.id.startsWith('0.')).length, 132);
});
