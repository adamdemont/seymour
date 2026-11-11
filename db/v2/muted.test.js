import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from './testing.js';
import { activeMutes, mutedFor } from './muted.js';

const NOW = Date.UTC(2026, 10, 11);

test('muted words: scope, expiry, whole words, case and accents', async () => {
  const db = await openLibrary();
  const add = (/** @type {any[]} */ v) => db.exec({ sql: 'INSERT INTO MutedWords (Key, Phrase, WholeWord, Sections, ExpiresAt) VALUES (?, ?, ?, ?, ?)', bind: v });
  add(['m1', 'Election', 1, null, null]);
  add(['m2', 'spoiler', 1, JSON.stringify(['Videos', 'Social']), null]);
  add(['m3', 'café', 0, null, NOW + 86400_000]);
  add(['m4', 'expired', 1, null, NOW - 1]);
  const mutes = activeMutes(db, NOW);
  assert.deepEqual(mutes.map((m) => m.phrase), ['Election', 'spoiler', 'café']);
  const rows = [
    { id: 1, section: 'Articles', title: 'The ELECTION results' },
    { id: 2, section: 'Articles', title: 'Electioneering explained' }, // not a whole-word match
    { id: 3, section: 'Articles', title: 'No spoiler here', summary: 'Articles aren\'t in its scope' },
    { id: 4, section: 'Videos', title: 'Finale', summary: '<p>Spoiler: everyone lives</p>' },
    { id: 5, section: 'Social', title: 'Morning at the cafe', author: '@ada' }, // accents ignored, any match
    { id: 6, section: 'Events', title: 'An expired word' },
  ];
  assert.deepEqual([...mutedFor(mutes, rows)], [[1, 'Election'], [4, 'spoiler'], [5, 'café']]);
  assert.equal(mutedFor(activeMutes(db, NOW + 2 * 86400_000), rows).has(5), false, 'café\'s mute has run out');
  db.exec("UPDATE MutedWords SET TrashedAt = 1 WHERE Key = 'm1'");
  assert.equal(mutedFor(activeMutes(db, NOW), rows).has(1), false, 'a deleted word mutes nothing');
});
