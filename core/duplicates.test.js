import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collapseDuplicates, sortRows } from './duplicates.js';

test('rows sharing a story collapse into the first, listing sources', () => {
  const rows = [{ key: 'a', storyHash: 1, feedName: 'A', name: 'x' }, { key: 'b', storyHash: 1, feedName: 'B', name: 'x' }, { key: 'c', storyHash: null, feedName: 'C', name: 'y' }, { key: 'd', storyHash: 1, feedName: 'D', name: 'x' }];
  const out = collapseDuplicates(rows);
  assert.deepEqual(out.map((r) => r.key), ['a', 'c']);
  assert.deepEqual(out[0].sources, ['A', 'B', 'D']);
  assert.deepEqual(out[0].duplicateKeys, ['b', 'd']);
  assert.equal(rows[0].sources, undefined, 'the input is left alone');
});

test('sorting by column, both ways', () => {
  const rows = [{ name: 'b', publishedAt: 2, words: 10 }, { name: 'A', publishedAt: 3, words: 5 }, { name: 'c', publishedAt: 1, words: 20 }];
  assert.deepEqual(sortRows(rows, 'title', true).map((r) => r.name), ['A', 'b', 'c']);
  assert.deepEqual(sortRows(rows, 'date').map((r) => r.publishedAt), [3, 2, 1]);
  assert.deepEqual(sortRows(rows, 'length', true).map((r) => r.words), [5, 10, 20]);
});
