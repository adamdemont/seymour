// A thread's whole conversation, from each platform's answer (8.2, 8.3.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { threadAt, postUrl, stackSite, fromDiscourse, fromAlgolia, fromLobsters, fromLemmy, fromStackExchange, tree, foldQuotes } from './forum-threads.js';

test('where a thread can be read whole, from its address or its comments\' address', () => {
  assert.deepEqual(threadAt({ url: 'https://tiny.example/', commentsUrl: 'https://news.ycombinator.com/item?id=101' }), { kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: '101' });
  assert.deepEqual(threadAt({ url: 'https://lobste.rs/s/abc123/a_title' }), { kind: 'lobsters', origin: 'https://lobste.rs', id: 'abc123' });
  assert.deepEqual(threadAt({ url: 'https://forum.example/t/is-a-ups-worth-it/2' }), { kind: 'discourse', origin: 'https://forum.example', id: '2' });
  assert.deepEqual(threadAt({ url: 'https://forum.example/t/is-a-ups-worth-it/2/14' }), { kind: 'discourse', origin: 'https://forum.example', id: '2' }, 'at a post in it');
  assert.equal(threadAt({ url: 'https://forum.example/t/is-a-ups-worth-it/2' }, 'phpBB'), null, 'another platform’s address of that shape');
  assert.deepEqual(threadAt({ url: 'https://lemmy.example/post/77' }, 'Lemmy'), { kind: 'lemmy', origin: 'https://lemmy.example', id: '77' });
  assert.deepEqual(threadAt({ url: 'https://unix.stackexchange.com/questions/42/why' }), { kind: 'stackExchange', origin: 'https://unix.stackexchange.com', id: '42', site: 'unix' });
  assert.deepEqual(threadAt({ url: 'https://stackoverflow.com/q/9' }), { kind: 'stackExchange', origin: 'https://stackoverflow.com', id: '9', site: 'stackoverflow' });
  assert.equal(threadAt({ url: 'https://blog.example/2026/11/a-post' }), null);
  assert.equal(stackSite('api.stackexchange.com'), null);
  assert.equal(stackSite('www.superuser.com'), 'superuser');
});

test('each post\'s address on its forum, for Reply on the forum', () => {
  assert.equal(postUrl({ kind: 'discourse', origin: 'https://forum.example', id: '2' }, '2006'), 'https://forum.example/p/2006');
  assert.equal(postUrl({ kind: 'discourse', origin: 'https://forum.example', id: '2' }, null), 'https://forum.example/t/2');
  assert.equal(postUrl({ kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: '101' }, '104'), 'https://news.ycombinator.com/item?id=104');
  assert.equal(postUrl({ kind: 'lobsters', origin: 'https://lobste.rs', id: 'abc123' }, 'xyz789'), 'https://lobste.rs/c/xyz789');
  assert.equal(postUrl({ kind: 'lemmy', origin: 'https://lemmy.example', id: '77' }, '5'), 'https://lemmy.example/comment/5');
  assert.equal(postUrl({ kind: 'stackExchange', origin: 'https://stackoverflow.com', id: '9', site: 'stackoverflow' }, '11'), 'https://stackoverflow.com/a/11');
});

test('Discourse: the first post, then replies oldest first, each with the post it answers; the accepted answer; the count the topic gives', () => {
  const c = fromDiscourse({ posts_count: 4, last_posted_at: '2026-11-15T12:00:00Z', post_stream: { posts: [
    { id: 10, post_number: 1, username: 'mara', cooked: '<p>Question</p>', created_at: '2026-11-15T10:00:00Z', post_type: 1 },
    { id: 12, post_number: 3, username: 'kit', cooked: '<p>Second</p>', created_at: '2026-11-15T11:30:00Z', reply_to_post_number: 2, post_type: 1, accepted_answer: true, like_count: 3 },
    { id: 11, post_number: 2, username: 'sam', name: 'Sam Ortiz', cooked: '<p>First</p>', created_at: '2026-11-15T11:00:00Z', post_type: 1 },
    { id: 13, post_number: 4, username: 'system', cooked: '<p>closed</p>', created_at: '2026-11-15T12:00:00Z', post_type: 3 },
  ] } });
  assert.deepEqual(c.posts.map((p) => [p.id, p.parent, p.author, p.original]), [['10', null, 'mara', true], ['11', null, 'Sam Ortiz', false], ['12', '11', 'kit', false]]);
  assert.equal(c.solution, '12');
  assert.equal(c.replies, 3, 'the count the topic gives, whatever it sent');
  assert.equal(c.posts[2].likes, 3);
  assert.equal(c.nested, false);
});

test('Hacker News, Lobsters and Lemmy: a tree; a link story\'s first post is its link', () => {
  const hn = fromAlgolia({ id: 101, author: 'ada', url: 'https://tiny.example/', created_at_i: 100, points: 50, children: [
    { id: 102, type: 'comment', author: 'kit', text: '<p>Small</p>', created_at_i: 200, children: [{ id: 103, type: 'comment', author: 'ada', text: '<p>Thanks</p>', created_at_i: 300, children: [] }] },
    { id: 104, type: 'comment', author: null, text: null, created_at_i: 250, children: [{ id: 105, type: 'comment', author: 'sam', text: '<p>Orphan</p>', created_at_i: 260, children: [] }] },
  ] });
  assert.match(hn.posts[0].html, /href="https:\/\/tiny.example\/"/);
  assert.deepEqual(hn.posts.map((p) => [p.id, p.parent]), [['101', null], ['102', null], ['105', null], ['103', '102']], 'a deleted comment’s replies move up');
  assert.equal(hn.nested, true);
  const lob = fromLobsters({ short_id: 'abc123', submitter_user: 'ada', description: '<p>About</p>', created_at: '2026-11-15T10:00:00Z', comments: [
    { short_id: 'c1', comment: '<p>One</p>', commenting_user: 'kit', created_at: '2026-11-15T11:00:00Z', parent_comment: null },
    { short_id: 'c2', comment: '<p>Two</p>', commenting_user: { username: 'sam' }, created_at: '2026-11-15T12:00:00Z', parent_comment: 'c1' },
    { short_id: 'c3', comment: '', commenting_user: 'x', created_at: '2026-11-15T13:00:00Z', is_deleted: true },
  ] });
  assert.deepEqual(lob.posts.map((p) => [p.id, p.parent, p.author]), [['abc123', null, 'ada'], ['c1', null, 'kit'], ['c2', 'c1', 'sam']]);
  const lemmy = fromLemmy({ post_view: { post: { id: 77, body: '**Bold** start', published: '2026-11-15T10:00:00Z' }, creator: { name: 'ada' } } }, [
    { comment: { id: 5, path: '0.5', content: 'Top', published: '2026-11-15T11:00:00Z' }, creator: { name: 'kit' } },
    { comment: { id: 6, path: '0.5.6', content: 'Under', published: '2026-11-15T12:00:00Z' }, creator: { display_name: 'Sam' } },
  ], 'https://lemmy.example');
  assert.match(lemmy.posts[0].html, /<strong>Bold<\/strong>/);
  assert.deepEqual(lemmy.posts.map((p) => [p.id, p.parent, p.author]), [['77', null, 'ada'], ['5', null, 'kit'], ['6', '5', 'Sam']]);
});

test('Stack Exchange: the question, its answers, the accepted one', () => {
  const c = fromStackExchange({ items: [{ question_id: 9, body: '<p>How?</p>', owner: { display_name: 'ada' }, creation_date: 100, accepted_answer_id: 12, last_activity_date: 400 }] },
    { items: [{ answer_id: 11, body: '<p>Like this</p>', owner: { display_name: 'kit' }, creation_date: 200, score: 2 }, { answer_id: 12, body: '<p>Or this</p>', owner: { display_name: 'sam' }, creation_date: 300, is_accepted: true }] });
  assert.deepEqual(c.posts.map((p) => p.id), ['9', '11', '12']);
  assert.equal(c.solution, '12');
  assert.equal(c.lastActivityAt, 400_000);
});

test('a tree: each reply under the one it answers, how deep, and how many under it', () => {
  const p = (/** @type {string} */ id, /** @type {string | null} */ parent, /** @type {number} */ at) => ({ id, parent, author: null, at, html: '', likes: null, original: false });
  const t = tree([p('a', null, 1), p('b', 'a', 2), p('c', null, 3), p('d', 'b', 4), p('e', 'missing', 5)]);
  assert.deepEqual(t.map((n) => [n.post.id, n.depth, n.under]), [['a', 0, 2], ['b', 1, 1], ['d', 2, 0], ['c', 0, 0], ['e', 0, 0]]);
});

test('long quotes fold behind a toggle; short ones and nested ones stay as they are', () => {
  const long = `<blockquote><p>${'word '.repeat(80)}</p><blockquote>inner</blockquote></blockquote>`;
  const out = foldQuotes(`<p>Before</p>${long}<blockquote>short</blockquote><p>After</p>`, 'Quote <1>');
  assert.equal(out, `<p>Before</p><details><summary>Quote &lt;1&gt;</summary>${long}</details><blockquote>short</blockquote><p>After</p>`);
  assert.equal(foldQuotes('<p>No quotes</p>', 'Quote'), '<p>No quotes</p>');
});
