import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pagedGuesses, readCursor, entryIds, isOlderPage } from './feed-history.js';

test('paging guesses: WordPress\'s paged, the plain word, and the page in the path for a feed address', () => {
  assert.deepEqual(pagedGuesses('https://blog.example/feed/', 2), ['https://blog.example/feed/?paged=2', 'https://blog.example/feed/?page=2', 'https://blog.example/feed/2/']);
  assert.deepEqual(pagedGuesses('https://news.example/index.xml?x=1', 3), ['https://news.example/index.xml?x=1&paged=3', 'https://news.example/index.xml?x=1&page=3']);
  assert.deepEqual(pagedGuesses('not an address', 2), []);
  assert.deepEqual(pagedGuesses('ftp://files.example/feed', 2), []);
});

test('the cursor: start, a named archive, a paging style, the end', () => {
  assert.deepEqual(readCursor(null), { kind: 'start' });
  assert.deepEqual(readCursor('end'), { kind: 'end' });
  assert.deepEqual(readCursor('url:https://a.example/archive/2024'), { kind: 'url', url: 'https://a.example/archive/2024' });
  assert.deepEqual(readCursor('page:4:1'), { kind: 'page', n: 4, style: 1 });
  // A YouTube page token isn't this kind of cursor: start over.
  assert.deepEqual(readCursor('CDIQAA'), { kind: 'start' });
});

test('an older page brings something the newest page doesn\'t; the newest page sent again doesn\'t count', () => {
  const newest = entryIds({ items: [{ externalId: 'a' }, { externalId: 'b' }] });
  assert.equal(isOlderPage(newest, entryIds({ items: [{ externalId: 'b' }, { externalId: 'a' }] })), false);
  assert.equal(isOlderPage(newest, entryIds({ items: [] })), false);
  assert.equal(isOlderPage(newest, entryIds({ items: [{ externalId: 'c' }, { url: 'https://x.example/d' }] })), true);
});
