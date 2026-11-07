// The Forums module with the core (docs/modules/2.2-forums.md): detection by known sites,
// forum software and thread addresses (2.2, 2.2.3, 2.2.4), the platforms and the thread
// each item is, whole threads from Hacker News, Lobsters, Lemmy and Discourse (2.2.6), a
// conversation's tree, folds and order (2.2.1), a forum's history (2.2.5), search
// (2.2.2), and the download (2.2.7). Every site is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes, platformOf, refineItems } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import forums from './module.js';
import settings from './settings.js';
import { siteOf, softwareOf, threadOf } from './addresses.js';
import { conversation, foldDepth } from './tree.js';

register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');
const { readThread, fromAlgolia } = await import('./threads.js');
const { Discourse, Lemmy } = await import('./platform.js');
const { fromHackerNews, fromLemmy, fromStackExchange } = await import('./search.js');
const { conversationHtml } = await import('./download.js');
const { forKeeping } = await import('./kept.js');

resetModules();
registerModule(blogs);
registerModule(forums);
setCatalog('en-US', { ...en, ...moduleWords() });

let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
const json = (/** @type {any} */ body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  asked = [];
  answers = {};
  values.value = {};
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(u.href);
    if (u.pathname === '/api/config') return json({});
    const fn = answers[`${u.host}${u.pathname}`];
    return fn ? fn(u) : json({ error: 'not found' }, 404);
  });
});

const rss = (/** @type {string} */ items, /** @type {string} */ more = '') => parseFeed(`<?xml version="1.0"?><rss version="2.0" ${more}><channel><title>F</title>${items}</channel></rss>`);
const titled = (/** @type {(n: number) => string} */ link) => [1, 2, 3].map((n) => `<item><title>Thread ${n}</title><guid>${n}</guid><link>${link(n)}</link></item>`).join('');

/* ------------------------------------------------------------------ 2.2 */

test('2.2, 2.2.3 and 2.2.4: known sites by their feeds\' addresses, forum software by its address or generator, and any feed of thread addresses; a blog isn\'t one', () => {
  const plain = rss(titled((n) => `https://blog.example/${n}`));
  const reason = (/** @type {string} */ url, feed = plain) => detectType({ url, feed }).reason;
  assert.deepEqual(detectType({ url: 'https://hnrss.org/frontpage', feed: plain }), { type: 'Forums', itemType: 'Discussion', reason: 'Hacker News' });
  assert.equal(reason('https://lobste.rs/t/rust.rss'), 'Lobsters');
  assert.equal(reason('https://lemmy.world/feeds/c/technology.xml?sort=New'), 'A Lemmy community');
  assert.equal(reason('https://piefed.social/community/linux/feed'), 'A PieFed community');
  assert.equal(reason('https://fedia.io/m/tech/rss'), 'An Mbin magazine');
  assert.equal(reason('https://meta.discourse.org/latest.rss'), 'A Discourse forum');
  assert.equal(reason('https://stackoverflow.com/feeds/tag/sqlite'), 'A Stack Exchange site');
  assert.equal(reason('https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/board?board.id=x'), 'Microsoft Tech Community');
  assert.equal(reason('https://forum.example/feed.xml', rss(titled((n) => `https://f.example/${n}`), 'xmlns:discourse="http://www.discourse.org/"')), 'A forum run on Discourse');
  assert.equal(reason('https://forum.example/feed.php'), 'A forum run on phpBB');
  assert.equal(reason('https://forum.example/forums/-/index.rss'), 'A forum run on XenForo');
  assert.equal(reason('https://forum.example/external.php?type=RSS2'), 'A forum run on vBulletin');
  assert.equal(reason('https://forum.example/index.php?action=.xml;type=rss2'), 'A forum run on Simple Machines');
  assert.equal(reason('https://forum.example/syndication.php'), 'A forum run on MyBB');
  assert.equal(reason('https://forum.example/rss.xml', parseFeed(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>F</title><generator uri="https://www.phpbb.com/">phpBB</generator><entry><title>A</title><id>1</id></entry></feed>`)), 'A forum run on phpBB');
  assert.equal(reason('https://club.example/rss', rss(titled((n) => `https://club.example/viewtopic.php?t=${n}`))), 'Thread addresses in 3 of 3 items');
  assert.equal(detectType({ url: 'https://blog.example/feed', feed: plain }).type, 'Blogs');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Forums', 'Blogs']);
  const plug = itemType('Discussion');
  assert.deepEqual([plug?.layout, plug?.downloads, plug?.downloadSetting, typeof plug?.downloadAs], ['list', ['docx', 'pdf', 'html', 'md', 'txt'], 'forums_download_format', 'function']);
  assert.deepEqual(settings.filter((s) => s.section === 'forums').map((s) => [s.key, s.fallback]), [['forums_grouped', true], ['forums_fold', '4'], ['forums_order', 'oldest'], ['forums_fetch_whole', true], ['forums_download_format', 'docx']]);
  assert.equal(siteOf('https://example.com/latest'), null);
  assert.equal(softwareOf('https://example.com/feed', { generator: 'WordPress 6.6' }), null);
});

test('2.2.5 and 2.2.6: the platform each feed names, and the thread each item is', async () => {
  assert.deepEqual(platformOf('https://meta.discourse.org/latest.rss'), { platform: 'Discourse', platformId: 'https://meta.discourse.org' });
  assert.deepEqual(platformOf('https://meta.discourse.org/c/dev/7.rss'), { platform: 'Discourse', platformId: 'https://meta.discourse.org/c/dev/7' });
  assert.deepEqual(platformOf('https://lemmy.world/feeds/c/technology.xml?sort=New'), { platform: 'Lemmy', platformId: 'https://lemmy.world/c/technology' });
  assert.deepEqual(platformOf('https://hnrss.org/newest?q=sqlite'), { platform: 'HackerNews', platformId: 'https://hnrss.org/newest?q=sqlite' });
  assert.equal(threadOf({ url: 'https://example.com/article', commentsUrl: 'https://news.ycombinator.com/item?id=42' }, 'HackerNews')?.id, '42');
  assert.deepEqual(threadOf({ url: 'https://x.example', commentsUrl: 'https://lobste.rs/s/abc123/a_story' }, 'Lobsters'), { kind: 'lobsters', origin: 'https://lobste.rs', id: 'abc123' });
  assert.deepEqual(threadOf({ url: 'https://lemmy.world/post/77', commentsUrl: null }, 'Lemmy'), { kind: 'lemmy', origin: 'https://lemmy.world', id: '77' });
  assert.deepEqual(threadOf({ url: 'https://meta.discourse.org/t/a-topic/123', commentsUrl: null }, 'Discourse'), { kind: 'discourse', origin: 'https://meta.discourse.org', id: '123' });
  assert.equal(threadOf({ url: 'https://blog.example/t/x/1' }, null), null, 'a /t/ address on a site that isn’t Discourse');
  // The refinement keeps it, and names the conversation.
  const feed = rss('<item><title>Ask HN</title><guid>h1</guid><link>https://news.ycombinator.com/item?id=42</link><comments>https://news.ycombinator.com/item?id=42</comments></item>');
  await refineItems(feed.items, feed, { itemType: 'Discussion', platform: 'HackerNews' });
  assert.deepEqual([/** @type {any} */ (feed.items[0].details)?.forum, feed.items[0].thread], [{ kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: '42' }, 'https://news.ycombinator.com#hackerNews:42']);
});

test('2.2.6: whole threads: Hacker News through Algolia, Lobsters, Lemmy a page at a time, Discourse; gone, and switched off', async () => {
  answers['hn.algolia.com/api/v1/items/42'] = () => json({ id: 42, type: 'story', children: [
    { id: 43, type: 'comment', author: 'ada', created_at_i: 1_790_000_000, text: '<p>First</p>', children: [{ id: 44, type: 'comment', author: 'bo', created_at_i: 1_790_000_100, text: '<p>Reply</p>', children: [] }] },
    { id: 45, type: 'comment', author: null, text: null, children: [{ id: 46, type: 'comment', author: 'cy', created_at_i: 1_790_000_050, text: '<p>Under a deleted one</p>', children: [] }] },
  ] });
  const hn = await readThread({ kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: '42' }, 5);
  assert.deepEqual(hn?.messages.map((m) => [m.id, m.parent, m.author, m.at]), [['43', null, 'ada', 1_790_000_000_000], ['46', null, 'cy', 1_790_000_050_000], ['44', '43', 'bo', 1_790_000_100_000]]);
  assert.deepEqual([hn?.count, hn?.at], [3, 5]);
  answers['lobste.rs/s/abc123.json'] = () => json({ comments: [{ short_id: 'c1', comment: '<p>Hi</p>', created_at: '2026-11-01T10:00:00Z', commenting_user: 'ada', parent_comment: null }, { short_id: 'c2', comment: '<p>Yes</p>', created_at: '2026-11-01T11:00:00Z', commenting_user: { username: 'bo' }, parent_comment: 'c1' }, { short_id: 'c3', is_deleted: true }] });
  assert.deepEqual((await readThread({ kind: 'lobsters', origin: 'https://lobste.rs', id: 'abc123' }))?.messages.map((m) => [m.id, m.parent, m.author]), [['c1', null, 'ada'], ['c2', 'c1', 'bo']]);
  const lemmyComment = (/** @type {number} */ id, /** @type {string} */ path, /** @type {string} */ content) => ({ comment: { id, path, content, published: `2026-11-01T1${id % 10}:00:00Z` }, creator: { name: `u${id}` } });
  answers['lemmy.world/api/v3/comment/list'] = (u) => json({ comments: u.searchParams.get('page') === '1' ? [...Array.from({ length: 49 }, (_, i) => lemmyComment(100 + i, `0.${100 + i}`, 'x')), lemmyComment(1, '0.1', '**Bold** [link](https://a.example)')] : [lemmyComment(2, '0.1.2', 'reply')] });
  const lemmy = await readThread({ kind: 'lemmy', origin: 'https://lemmy.world', id: '77' });
  assert.equal(lemmy?.count, 51, 'two pages');
  assert.deepEqual(lemmy?.messages.find((m) => m.id === '2')?.parent, '1');
  assert.match(lemmy?.messages.find((m) => m.id === '1')?.html ?? '', /<strong>Bold<\/strong> <a href="https:\/\/a\.example\/">link<\/a>/);
  answers['meta.discourse.org/t/123.json'] = (u) => (u.searchParams.get('print') === 'true' ? json({ post_stream: { posts: [
    { id: 1, post_number: 1, post_type: 1, cooked: '<p>The topic</p>', username: 'ada' },
    { id: 2, post_number: 2, post_type: 1, cooked: '<p>A reply</p>', username: 'bo', created_at: '2026-11-01T10:00:00Z' },
    { id: 3, post_number: 3, post_type: 1, cooked: '<p>To the reply</p>', name: 'Cy', username: 'cy', reply_to_post_number: 2, created_at: '2026-11-01T11:00:00Z' },
    { id: 4, post_number: 4, post_type: 3, cooked: '<p>A moderator note</p>', created_at: '2026-11-01T12:00:00Z' },
  ] } }) : json({}, 400));
  assert.deepEqual((await readThread({ kind: 'discourse', origin: 'https://meta.discourse.org', id: '123' }))?.messages.map((m) => [m.id, m.parent, m.author]), [['2', null, 'bo'], ['3', '2', 'Cy']]);
  assert.equal(await readThread({ kind: 'discourse', origin: 'https://meta.discourse.org', id: '999' }), null, 'gone');
  values.value = { forums_hn: false };
  await assert.rejects(readThread({ kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: '42' }), /Hacker News is switched off in Connections/);
  assert.equal(fromAlgolia({ children: [] }).length, 0);
  // A long thread is kept in part: its first replies, each message's words shortened; its count the whole's.
  const big = { messages: Array.from({ length: 200 }, (_, i) => ({ id: String(i), parent: null, author: 'a', at: i, html: 'x'.repeat(8000) })), count: 200, at: 1 };
  const kept = forKeeping(big);
  assert.ok(kept.partial && kept.messages.length < 200 && kept.messages.length > 40, String(kept.messages.length));
  assert.deepEqual([kept.count, kept.messages[0].html.length, kept.messages[0].id], [200, 6001, '0']);
  assert.equal(forKeeping({ messages: big.messages.slice(0, 3), count: 3, at: 1 }).partial, undefined, 'a short one whole');
});

test('2.2.1: a conversation: replies under what they answer, siblings oldest or newest first, a fold past a depth; flat with grouping off', () => {
  const m = (/** @type {string} */ id, /** @type {string | null} */ parent, /** @type {number} */ at) => ({ id, parent, author: id, at, html: `<p>${id}</p>` });
  const messages = [m('a', null, 1), m('b', 'a', 2), m('c', null, 3), m('d', 'b', 4), m('e', 'a', 5), m('f', 'gone', 6)];
  const shape = (/** @type {any[]} */ list) => list.map((s) => `${'.'.repeat(s.depth)}${s.message.id}${s.replies ? `(${s.replies})` : ''}`);
  assert.deepEqual(shape(conversation(messages, { grouped: true, newestFirst: false })), ['a(3)', '.b(1)', '..d', '.e', 'c', 'f']);
  assert.deepEqual(shape(conversation(messages, { grouped: true, newestFirst: true })), ['f', 'c', 'a(3)', '.e', '.b(1)', '..d']);
  assert.deepEqual(shape(conversation(messages, { grouped: false, newestFirst: false })), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.deepEqual([foldDepth('4'), foldDepth('never'), foldDepth('99'), foldDepth(undefined)], [4, Infinity, 10, Infinity]);
  // A download marks each reply a step deeper.
  assert.match(conversationHtml(messages.slice(0, 2)), /^<p><strong>a<\/strong>, [^<]+<\/p><p>a<\/p><p><strong>› b<\/strong>, [^<]+<\/p><p>b<\/p>$/);
});

test('2.2.5: a forum\'s whole history: Discourse\'s topics and Lemmy\'s posts, named as their feeds name them', async () => {
  answers['meta.discourse.org/c/dev/7.json'] = (u) => json(u.searchParams.get('page') === '0' ? {
    users: [{ id: 9, username: 'ada', name: 'Ada' }],
    topic_list: { more_topics_url: '/c/dev/7?page=1', topics: [{ id: 123, title: 'A topic', slug: 'a-topic', created_at: '2026-10-01T10:00:00Z', posters: [{ user_id: 9, description: 'Original Poster' }], excerpt: 'It starts' }, { id: 124, title: 'Private', archetype: 'private_message' }] },
  } : { topic_list: { topics: [] } });
  const first = await /** @type {any} */ (Discourse).older('https://meta.discourse.org/c/dev/7', null);
  assert.deepEqual(first.items.map((/** @type {any} */ it) => [it.externalId, it.url, it.name, it.author, it.summary]), [['meta.discourse.org-topic-123', 'https://meta.discourse.org/t/a-topic/123', 'A topic', 'Ada', '<p>It starts</p>']]);
  assert.equal(first.next, '1');
  assert.deepEqual(await /** @type {any} */ (Discourse).older('https://meta.discourse.org/c/dev/7', '1'), { items: [], next: null });
  answers['lemmy.world/api/v3/post/list'] = (u) => json(u.searchParams.get('community_name') === 'technology' ? { posts: [{ post: { id: 77, name: 'A link', url: 'https://news.example/a', body: 'Some *words*', published: '2026-11-01T10:00:00Z' }, creator: { name: 'ada' } }, { post: { id: 78, name: 'Removed', removed: true } }] } : { posts: [] });
  const posts = await /** @type {any} */ (Lemmy).older('https://lemmy.world/c/technology', null);
  assert.deepEqual(posts.items.map((/** @type {any} */ it) => [it.externalId, it.url, it.commentsUrl, it.name, it.author]), [['https://lemmy.world/post/77', 'https://news.example/a', 'https://lemmy.world/post/77', 'A link', 'ada']]);
  assert.match(posts.items[0].content, /<em>words<\/em>/);
  assert.equal(posts.next, null);
});

test('2.2.2: forums by name: Hacker News\'s words as a feed, Lemmy\'s communities, Stack Overflow\'s tags', async () => {
  answers['hn.algolia.com/api/v1/search_by_date'] = () => json({ nbHits: 321 });
  assert.deepEqual(await fromHackerNews('sqlite wasm'), [{ name: 'New stories about “sqlite wasm”', by: 'Hacker News', feedUrl: 'https://hnrss.org/newest?q=sqlite%20wasm', image: null, count: 321 }]);
  answers['lemmy.world/api/v3/search'] = () => json({ communities: [
    { community: { name: 'sqlite', title: 'SQLite', actor_id: 'https://lemmy.world/c/sqlite', icon: null }, counts: { subscribers: 900 } },
    { community: { name: 'databases', title: 'Databases', actor_id: 'https://programming.dev/c/databases' }, counts: { subscribers: 40 } },
  ] });
  assert.deepEqual((await fromLemmy('sql')).map((r) => [r.name, r.by, r.feedUrl, r.count]), [
    ['SQLite', '!sqlite@lemmy.world', 'https://lemmy.world/feeds/c/sqlite.xml?sort=New', 900],
    ['Databases', '!databases@programming.dev', 'https://lemmy.world/feeds/c/databases@programming.dev.xml?sort=New', 40],
  ]);
  answers['api.stackexchange.com/2.3/tags'] = (u) => json({ items: u.searchParams.get('inname') === 'sql-lite' ? [] : [{ name: 'sqlite', count: 95000 }] });
  assert.deepEqual(await fromStackExchange('sqlite'), [{ name: 'Questions tagged sqlite', by: 'Stack Overflow', feedUrl: 'https://stackoverflow.com/feeds/tag/sqlite', image: null, count: 95000 }]);
  values.value = { forums_lemmy: false };
  assert.deepEqual(await fromLemmy('sql'), [], 'switched off');
});
