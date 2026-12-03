// docs/features.json is the Features tab as data (the New direction's 314 rows, Journal's 7
// added November 14, and the rows added and moved to Later on November 24). Every v1
// row has a home on a screen (docs/screens.md, "Where each feature lives"), and every
// group 0 row has a check in docs/modules/core.md, so neither can quietly fall out of the
// plan. The Later rows are listed there too, by number, so a change to them is noticed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const features = JSON.parse(readFileSync(new URL('./features.json', import.meta.url), 'utf8'));
const v1 = features.filter((f) => f.release === 'v1');
const later = features.filter((f) => f.release === 'Later');
const screens = readFileSync(new URL('./screens.md', import.meta.url), 'utf8');
const core = readFileSync(new URL('./modules/core.md', import.meta.url), 'utf8');

const ids = (text) => new Set(text.match(/\b\d+\.\d+(?:\.\d+)?\b/g) ?? []);

test('the Features tab is 357 rows in 15 groups: 346 v1 and 11 Later', () => {
  // November 24: 10.2.4 and 10.5.1 moved to Later, and 14 Later rows added from the Features
  // audit and the earlier ideas kept for later (docs/feature-audit.md); then 6.9 Article
  // summaries, 6.7 Where it's discussed, 0.20 A pop-out player, 6.8 Archived copies
  // 0.21 Category suggestions, 7.8 Public holidays, 6.11 Topic feeds, 11.13 DeArrow, 0.15.3
  // Rebinding, 6.10 Watching a page and 0.19 Privacy options (its lock) brought forward and built.
  // November 26, from the module research: 14.1.3 From your day, 3.5.3 Look again, 14.1.4 Prompts and
  // 1.1.16 Countdown; then 3.5.4 Remember this, 5.3.6 Gentle habits and
  // 5.3.7 Something that expires, 1.1.18 Today's briefing. November 29: 12.21 Sections you use
  // (the module manager, as the Development Runbook decides). December 3: 13.4 Box dropped
  // before launch (Adam's choice).
  assert.equal(features.length, 357);
  assert.equal(v1.length, 346);
  assert.equal(later.length, 11);
  assert.equal(new Set(features.map((f) => f.id.split('.')[0])).size, 15);
  // Journal is group 14 (added November 14) though it sits after Tasks in the panel, so no
  // existing row number changed.
  const sections = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];
  assert.deepEqual([...new Set(features.map((f) => f.id.split('.')[0]))], sections);
});

test('every row has an id, a name, a description and a release', () => {
  for (const f of features) {
    assert.match(f.id, /^\d+\.\d+(?:\.\d+)?$/, f.id);
    assert.ok(f.name.length > 0, f.id);
    assert.ok(f.description.length > 0, f.id);
    assert.ok(['v1', 'Later'].includes(f.release), f.id);
  }
  assert.equal(new Set(features.map((f) => f.id)).size, features.length);
});

test('every v1 row lives on a screen, and every Later row is named there', () => {
  const section = screens.slice(screens.indexOf('## Where each feature lives'), screens.indexOf('## Decided here'));
  const found = ids(section);
  const missing = [...v1, ...later].filter((f) => !found.has(f.id)).map((f) => f.id);
  assert.deepEqual(missing, []);
});

test('every group 0 row has a check in the core spec', () => {
  const checks = core.slice(core.indexOf('## Checks'), core.indexOf('## Decided here'));
  const found = ids(checks);
  const missing = v1.filter((f) => f.id.startsWith('0.') && !found.has(f.id)).map((f) => f.id);
  assert.deepEqual(missing, []);
  assert.equal(v1.filter((f) => f.id.startsWith("0.")).length, 83);
});

test('nothing dropped on November 8 is a row', () => {
  const dropped = /\b(entertainment tab|recipe|alerts? feed|status page|release notes? feed|papers|images feed|books|music)\b/i;
  const offenders = features.filter((f) => dropped.test(f.name)).map((f) => f.id);
  assert.deepEqual(offenders, []);
});
