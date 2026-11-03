import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMatch } from './search.js';

test('words, phrases, exclusions, prefixes and title:', () => {
  assert.equal(toMatch('local first'), '"local"* "first"*');
  assert.equal(toMatch('"feed reader" rss'), '"feed reader" "rss"*');
  assert.equal(toMatch('feeds -podcast'), '("feeds"*) NOT "podcast"*');
  assert.equal(toMatch('title:quiet comeback'), '{Name} : "quiet"* "comeback"*');
  assert.equal(toMatch('quiet', { titlesOnly: true }), '{Name} : "quiet"*');
  assert.equal(toMatch('-only'), null);
  assert.equal(toMatch('   '), null);
  assert.equal(toMatch('a:b (c) "'), '"ab"* "c"*');
});
