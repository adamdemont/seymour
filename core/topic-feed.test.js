// Topic feeds (6.11): GDELT's feed for a few words.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topicFeedUrl, goodTopic, topicName } from './topic-feed.js';

test('the feed for words: ArtList as RSS, newest first, in English unless asked', () => {
  const u = new URL(topicFeedUrl('"James Webb" telescope'));
  assert.equal(u.origin + u.pathname, 'https://api.gdeltproject.org/api/v2/doc/doc');
  assert.equal(u.searchParams.get('query'), '"James Webb" telescope sourcelang:eng');
  assert.equal(u.searchParams.get('mode'), 'ArtList');
  assert.equal(u.searchParams.get('format'), 'RSS');
  assert.equal(u.searchParams.get('sort'), 'DateDesc');
  assert.equal(new URL(topicFeedUrl('telescope', { english: false })).searchParams.get('query'), 'telescope');
});

test('words worth asking for, and the name', () => {
  assert.equal(goodTopic('Webb'), true);
  assert.equal(goodTopic(' OR "" '), false);
  assert.equal(goodTopic('ai'), false);
  assert.equal(topicName('  James   Webb '), 'James Webb');
});
