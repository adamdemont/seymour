// Compare's word-by-word marks (R16).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordDiff } from './word-diff.js';

const marked = (/** @type {string} */ a, /** @type {string} */ b) => wordDiff(a, b).filter((p) => p.changed).map((p) => p.text);

test('the words one version has and the other doesn\'t are marked, runs joined, spaces kept', () => {
  assert.deepEqual(marked('Sunday review', 'Weekly review and planning'), ['Sunday']);
  assert.deepEqual(marked('Weekly review and planning', 'Sunday review'), ['Weekly', 'and planning']);
  assert.deepEqual(wordDiff('a b', 'a b').map((p) => p.changed), [false]);
  assert.equal(wordDiff('Long day.\n\nCalled Mom.', 'Long day.').map((p) => p.text).join(''), 'Long day.\n\nCalled Mom.', 'nothing lost');
  assert.deepEqual(marked('Long day.\n\nCalled Mom.', 'Long day.'), ['Called Mom.']);
  assert.deepEqual(marked('', 'something'), []);
  assert.deepEqual(marked('new words', ''), ['new words']);
});
