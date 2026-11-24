// Where it's discussed (6.7): only threads about this very page, the most commented first.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromHn as hn, fromLemmy as lemmy, hnQuery, lemmyQuery, EACH } from './discussions.js';
import { urlKey } from '../db/v2/links.js';

const fromHn = (u, b) => hn(u, b, urlKey);
const fromLemmy = (u, b) => lemmy(u, b, urlKey);

const URL_ = 'https://www.deepsky.example/ring-nebula?utm_source=rss';

test('Hacker News: stories with this address, whatever the tracking or www, the most commented first', () => {
  const got = fromHn(URL_, { hits: [
    { objectID: '1', title: 'Seeing the Ring Nebula', url: 'https://deepsky.example/ring-nebula', points: 40, num_comments: 12, created_at_i: 1_700_000_000 },
    { objectID: '2', title: 'Another page', url: 'https://deepsky.example/other', points: 900, num_comments: 300 },
    { objectID: '3', title: 'Ring Nebula, again', url: 'http://deepsky.example/ring-nebula/', points: 5, num_comments: 40 },
    { objectID: '4', title: 'No address', points: 1, num_comments: 1 },
  ] });
  assert.deepEqual(got.map((d) => [d.title, d.comments, d.url]), [
    ['Ring Nebula, again', 40, 'https://news.ycombinator.com/item?id=3'],
    ['Seeing the Ring Nebula', 12, 'https://news.ycombinator.com/item?id=1'],
  ]);
  assert.equal(got[1].at, 1_700_000_000_000);
  assert.deepEqual(fromHn(URL_, null), []);
  assert.deepEqual(fromHn('not an address', { hits: [{ objectID: '1', url: 'not an address', num_comments: 1 }] }), []);
});

test('Lemmy: posts linking this address, on their own servers, not removed', () => {
  const post = (id, url, comments, extra = {}) => ({ post: { id, name: `Post ${id}`, url, ap_id: `https://lemmy.example/post/${id}`, published: '2026-11-20T10:00:00Z', ...extra }, counts: { comments, score: 3 }, community: { name: 'astronomy' } });
  const got = fromLemmy(URL_, { posts: [post(1, 'https://deepsky.example/ring-nebula', 4), post(2, 'https://deepsky.example/ring-nebula', 9, { removed: true }), post(3, 'https://elsewhere.example/', 50), post(4, 'https://deepsky.example/ring-nebula', 2, { ap_id: 'javascript:alert(1)' })] });
  assert.deepEqual(got.map((d) => [d.site, d.where, d.comments, d.url]), [['Lemmy', '!astronomy', 4, 'https://lemmy.example/post/1']]);
  assert.equal(got[0].at, Date.parse('2026-11-20T10:00:00Z'));
});

test('a few of each, and the addresses asked carry the page\'s address', () => {
  const many = { hits: Array.from({ length: 8 }, (_, i) => ({ objectID: String(i), title: `T${i}`, url: 'https://deepsky.example/ring-nebula', num_comments: i })) };
  assert.equal(fromHn(URL_, many).length, EACH);
  assert.match(hnQuery(URL_), /^https:\/\/hn\.algolia\.com\/api\/v1\/search\?tags=story&restrictSearchableAttributes=url&.*query=https%3A%2F%2Fwww\.deepsky\.example/);
  assert.match(lemmyQuery(URL_), /^https:\/\/lemmy\.world\/api\/v3\/search\?type_=Url&.*q=https%3A%2F%2F/);
});
