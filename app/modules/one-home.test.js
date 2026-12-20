// One home for every list (December 20): every repeated tab names a real home, nothing is both
// moved and shared, and a module's tabs drop only the ones whose list lives elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOMES, SHARED, sectionOf, shownTabs, homeOf, sharedOf, partsOf } from './one-home.js';
import { MODULES } from './registry.js';

const SECTIONS = new Set(MODULES.map((m) => m.section).concat(['contacts', 'events', 'tasks', 'files', 'places', 'notebook', 'saved', 'credit']));

test('every moved or shared tab and its home are in modules Seymour has', () => {
  for (const [key, to] of [...Object.entries(HOMES), ...Object.entries(SHARED).map(([k, s]) => [k, s.home])]) {
    assert.ok(SECTIONS.has(key.split('/')[0]), `${key}: no such module`);
    assert.ok(SECTIONS.has(sectionOf(to)), `${key} -> ${to}: no such module`);
    assert.notEqual(key.split('/')[0], sectionOf(to), `${key}: its home is in the same module`);
  }
});

test('a tab is either moved or shared, never both, and a home is never itself moved', () => {
  for (const key of Object.keys(SHARED)) assert.ok(!(key in HOMES), key);
  const moved = new Set(Object.keys(HOMES).map((k) => `/${k}`));
  for (const s of Object.values(SHARED)) assert.ok(!moved.has(s.home), s.home);
});

test('a module shows its tabs less the moved ones, and an old address finds the home', () => {
  const tabs = [{ id: 'experience' }, { id: 'contact' }, { id: 'skills' }, { id: 'languages' }];
  assert.deepEqual(shownTabs('profile', tabs).map((x) => x.id), ['contact', 'languages']);
  assert.equal(homeOf('profile', 'skills'), '/resume/skills');
  assert.equal(homeOf('profile', 'languages'), null);
  assert.equal(sharedOf('work', 'job')?.home, '/resume');
  assert.ok(partsOf('belongings', 'items', true).includes('photography'));
  assert.deepEqual(partsOf('belongings', 'returns', false), []);
});
