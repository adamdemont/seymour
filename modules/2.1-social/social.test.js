// The Social module with the core (docs/modules/2.1-social.md): detection by Bluesky's,
// Mastodon's and Micro.blog's addresses and by short posts without titles (2.1), the
// platforms and handles (2.1), and the timeline's posts (2.1.1): Bluesky's and Mastodon's
// own answers with reposts, replies, pictures and their descriptions, content warnings,
// quotes, previews and polls, what the settings leave out, a feed file's content warning,
// and a thread worked out from its replies. Every server is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes, platformOf, refineItems, finderFor, loadPart } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import social from './module.js';
import settings from './settings.js';
import { handleIn, blueskyActorOf, mastodonAccountOf, microblogOf } from './addresses.js';
import { blueskyHtml, blueskyItem, mastodonItem, postName } from './posts.js';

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
const { threadsFromParents } = await import('../../core/checker.js');
const { leaveOutUnwanted } = await import('./choose.js');
const { forget } = await import('./mastodon.js');
const { postHtml } = await import('./download.js');

resetModules();
registerModule(blogs);
registerModule(social);
setCatalog('en-US', { ...en, ...moduleWords() });

let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
const json = (/** @type {any} */ body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  asked = [];
  answers = {};
  forget();
  // Replies are kept here, so asking which accounts are followed needs no library.
  values.value = { social_replies: 'show' };
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(u.href);
    if (u.pathname === '/api/config') return json({});
    const fn = answers[`${u.host}${u.pathname}`];
    return fn ? fn(u) : json({ error: 'NotFound' }, 404);
  });
});

/* ------------------------------------------------------------------ fixtures */

const ADA = { did: 'did:plc:ada', handle: 'ada.bsky.social', displayName: 'Ada' };
const TEXT = 'Tea at the café https://tea.example 🍵';
const at = (/** @type {string} */ s) => new TextEncoder().encode(TEXT.slice(0, TEXT.indexOf(s))).length;
const BSKY = {
  cursor: '2026-11-04T09:00:00.000Z',
  feed: [
    { post: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k1', author: ADA, indexedAt: '2026-11-05T10:00:01Z', labels: [],
      record: { text: TEXT, createdAt: '2026-11-05T10:00:00Z', facets: [{ index: { byteStart: at('https'), byteEnd: at(' 🍵') }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://tea.example/' }] }] },
      embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:ada/b1@jpeg', fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ada/b1@jpeg', alt: 'A green teapot', aspectRatio: { width: 1200, height: 800 } }] } } },
    { post: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k2', author: ADA, indexedAt: '2026-11-05T10:05:00Z',
      record: { text: 'And a second cup.', createdAt: '2026-11-05T10:05:00Z', reply: { root: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k1' }, parent: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k1' } } } },
      reply: { parent: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k1', author: ADA } } },
    { post: { uri: 'at://did:plc:ada/app.bsky.feed.post/3k3', author: ADA, indexedAt: '2026-11-05T10:10:00Z',
      record: { text: 'Agreed!', createdAt: '2026-11-05T10:10:00Z', reply: { root: { uri: 'at://did:plc:bob/app.bsky.feed.post/9' }, parent: { uri: 'at://did:plc:bob/app.bsky.feed.post/9' } } } },
      reply: { parent: { uri: 'at://did:plc:bob/app.bsky.feed.post/9', author: { did: 'did:plc:bob', handle: 'bob.example.com' } } } },
    { post: { uri: 'at://did:plc:cy/app.bsky.feed.post/7', author: { did: 'did:plc:cy', handle: 'cy.bsky.social', displayName: 'Cy' }, labels: [{ val: 'nudity' }],
      record: { text: 'Look at this', createdAt: '2026-11-04T09:00:00Z' },
      embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: { $type: 'app.bsky.embed.images#view', images: [{ fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:cy/c1@jpeg', alt: '' }] },
        record: { record: { $type: 'app.bsky.embed.record#viewRecord', uri: 'at://did:plc:dee/app.bsky.feed.post/5', author: { did: 'did:plc:dee', handle: 'dee.bsky.social', displayName: 'Dee' }, value: { text: 'The original', createdAt: '2026-11-03T08:00:00Z' } } } } },
      reason: { $type: 'app.bsky.feed.defs#reasonRepost', by: ADA, indexedAt: '2026-11-05T11:00:00Z' } },
  ],
};

const ACCT = { id: '1', username: 'ada', acct: 'ada', display_name: 'Ada', url: 'https://social.example/@ada' };
const BO = { id: '7', username: 'bo', acct: 'bo@other.example', display_name: 'Bo', url: 'https://other.example/@bo' };
const status = (/** @type {Record<string, any>} */ v) => ({ in_reply_to_id: null, in_reply_to_account_id: null, sensitive: false, spoiler_text: '', visibility: 'public', account: ACCT, media_attachments: [], mentions: [], tags: [], card: null, poll: null, reblog: null, ...v });
const STATUSES = [
  status({ id: '113', created_at: '2026-11-05T12:00:00.000Z', url: 'https://social.example/@ada/113', uri: 'https://social.example/users/ada/statuses/113', content: '<p>Soup is ready!</p>', sensitive: true, spoiler_text: 'Food',
    media_attachments: [{ id: 'm1', type: 'image', url: 'https://files.social.example/m1.jpg', preview_url: 'https://files.social.example/m1s.jpg', description: 'A bowl of soup', meta: { original: { width: 1024, height: 768 } } }], tags: [{ name: 'soup' }] }),
  status({ id: '114', created_at: '2026-11-05T12:01:00.000Z', url: 'https://social.example/@ada/114', uri: 'https://social.example/users/ada/statuses/114', content: '<p>The recipe, below.</p>', in_reply_to_id: '113', in_reply_to_account_id: '1' }),
  status({ id: '115', created_at: '2026-11-05T12:02:00.000Z', url: 'https://social.example/@ada/115', uri: 'https://social.example/users/ada/statuses/115', content: '<p>@bo thanks!</p>', in_reply_to_id: '999', in_reply_to_account_id: '7', mentions: [BO] }),
  status({ id: '116', created_at: '2026-11-05T12:03:00.000Z', url: null, uri: 'https://social.example/users/ada/statuses/116/activity', content: '',
    reblog: status({ id: '200', created_at: '2026-11-01T08:00:00.000Z', url: 'https://other.example/@bo/200', uri: 'https://other.example/users/bo/statuses/200', account: BO, content: '<p>Which?</p>',
      poll: { options: [{ title: 'Tea' }, { title: 'Coffee' }], expires_at: '2026-11-10T00:00:00.000Z' }, card: { url: 'https://tea.example/', title: 'Tea', description: 'All about tea', image: 'https://tea.example/t.png' },
      media_attachments: [{ id: 'm2', type: 'gifv', url: 'https://files.other.example/cat.mp4', preview_url: 'https://files.other.example/cat.png', description: 'A cat' }] }) }),
  status({ id: '117', created_at: '2026-11-05T12:04:00.000Z', url: 'https://social.example/@ada/117', uri: 'https://social.example/users/ada/statuses/117', content: '<p>Only for followers</p>', visibility: 'private' }),
];

// Mastodon's own feed file: no titles, a content warning before the words, a picture rated adult, and a GIF sent as a video.
const MASTODON_RSS = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:webfeeds="http://webfeeds.org/rss/1.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<title>Ada</title><link>https://social.example/@ada</link>
<item><guid isPermaLink="true">https://social.example/@ada/113</guid><link>https://social.example/@ada/113</link><pubDate>Thu, 05 Nov 2026 12:00:00 +0000</pubDate>
<description>&lt;p&gt;&lt;strong&gt;Content warning:&lt;/strong&gt; Food&lt;/p&gt;&lt;hr /&gt;&lt;p&gt;Soup is ready!&lt;/p&gt;</description>
<media:content url="https://files.social.example/m1.jpg" type="image/jpeg" fileSize="1000" medium="image"><media:rating scheme="urn:simple">adult</media:rating><media:description type="plain">A bowl of soup</media:description></media:content>
<media:content url="https://files.social.example/cat.mp4" type="video/mp4" fileSize="1000" medium="image"><media:rating scheme="urn:simple">nonadult</media:rating></media:content></item>
<item><guid isPermaLink="true">https://social.example/@ada/112</guid><link>https://social.example/@ada/112</link><pubDate>Thu, 05 Nov 2026 11:00:00 +0000</pubDate><description>&lt;p&gt;Morning, all.&lt;/p&gt;</description></item>
<item><guid isPermaLink="true">https://social.example/@ada/111</guid><link>https://social.example/@ada/111</link><pubDate>Thu, 05 Nov 2026 10:00:00 +0000</pubDate><description>&lt;p&gt;Rain again.&lt;/p&gt;</description></item>
</channel></rss>`;

/* ------------------------------------------------------------------ 2.1 */

test('2.1: Bluesky\'s, Mastodon\'s and Micro.blog\'s feeds are Social by their address; short posts without titles are too; a blog isn\'t', () => {
  const feed = parseFeed(MASTODON_RSS);
  assert.deepEqual(detectType({ url: 'https://bsky.app/profile/did:plc:ada/rss', feed }), { type: 'Social', itemType: 'Post', reason: 'A Bluesky account’s posts' });
  assert.equal(detectType({ url: 'https://social.example/@ada.rss', feed }).reason, 'A Mastodon account’s posts');
  assert.equal(detectType({ url: 'https://social.example/users/ada.rss', feed }).reason, 'A Mastodon account’s posts');
  assert.equal(detectType({ url: 'https://micro.blog/ada/feed.json', feed }).reason, 'A Micro.blog account’s posts');
  assert.equal(detectType({ url: 'https://ada.micro.blog/feed.xml', feed }).reason, 'A Micro.blog account’s posts');
  assert.equal(detectType({ url: 'https://ada.example/feed', feed }).reason, 'Short posts without titles: 3 of 3 items');
  const blog = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>B</title>${[1, 2, 3].map((n) => `<item><title>Post ${n}</title><guid>${n}</guid><description>Short.</description></item>`).join('')}</channel></rss>`);
  assert.equal(detectType({ url: 'https://b.example/feed', feed: blog }).type, 'Blogs', 'titled items are a blog');
  assert.equal(detectType({ url: 'https://ada.micro.blog/podcast.xml', feed: blog }).type, 'Blogs', 'a Micro.blog podcast isn’t a timeline');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Social', 'Blogs']);
  const plug = itemType('Post');
  assert.deepEqual([plug?.ownText, plug?.ownImage, plug?.layout, plug?.ownLayout?.id, plug?.downloads], [true, true, 'timeline', 'timeline', ['md', 'docx', 'pdf', 'txt']]);
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['social_timeline', 'compact'], ['social_boosts', 'show'], ['social_replies', 'hide'], ['social_images', 'inline'], ['social_scroll_read', true], ['social_cw_folded', true], ['social_bluesky', true], ['social_mastodon', true]]);
});

test('2.1: the platform each feed names, and the handles Add\'s box recognizes', () => {
  assert.deepEqual(platformOf('https://bsky.app/profile/did:plc:ada/rss'), { platform: 'Bluesky', platformId: 'did:plc:ada' });
  assert.deepEqual(platformOf('https://bsky.app/profile/Ada.bsky.social/rss'), { platform: 'Bluesky', platformId: 'ada.bsky.social' });
  assert.deepEqual(platformOf('https://social.example/@ada.rss'), { platform: 'Mastodon', platformId: 'social.example/ada' });
  assert.deepEqual(platformOf('https://gts.example/@ada/feed.rss'), { platform: 'Mastodon', platformId: 'gts.example/ada' });
  assert.equal(platformOf('https://micro.blog/ada/feed.json'), null, 'Micro.blog is read from its feed alone');
  assert.equal(blueskyActorOf('https://bsky.app/profile/ada.bsky.social'), null, 'a profile page isn’t its feed');
  assert.deepEqual(mastodonAccountOf('https://social.example/@ada/with_replies.rss'), { host: 'social.example', name: 'ada' });
  assert.equal(microblogOf('https://micro.blog/ada'), null);
  assert.deepEqual(handleIn('@ada@social.example'), { kind: 'mastodon', name: 'ada', host: 'social.example' });
  assert.deepEqual(handleIn('ada@Social.Example'), { kind: 'mastodon', name: 'ada', host: 'social.example' });
  assert.deepEqual(handleIn('@ada.bsky.social'), { kind: 'bluesky', handle: 'ada.bsky.social' });
  assert.deepEqual(handleIn('ada.bsky.social'), { kind: 'bluesky', handle: 'ada.bsky.social' });
  assert.deepEqual(handleIn('@ada.example.com'), { kind: 'bluesky', handle: 'ada.example.com' });
  assert.deepEqual(handleIn('https://bsky.app/profile/ada.bsky.social'), { kind: 'bluesky', handle: 'ada.bsky.social' });
  assert.equal(handleIn('@mkbhd'), null, 'a YouTube handle');
  assert.equal(handleIn('@john.doe'), null, 'a YouTube handle with a dot');
  assert.equal(handleIn('example.com'), null, 'a site');
  assert.equal(finderFor('@ada@social.example')?.id, 'social');
});

test('2.1: a handle typed in Add becomes its feed: Bluesky\'s by the DID it resolves to, Mastodon\'s by WebFinger', async () => {
  const finder = /** @type {any} */ (await loadPart(/** @type {any} */ (finderFor('@ada.bsky.social'))?.find));
  answers['public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle'] = (u) => (u.searchParams.get('handle') === 'ada.bsky.social' ? json({ did: 'did:plc:ada' }) : json({ error: 'InvalidRequest' }, 400));
  assert.deepEqual(await finder.find('@ada.bsky.social'), { feeds: ['https://bsky.app/profile/did:plc:ada/rss'] });
  assert.deepEqual(await finder.find('@nobody.bsky.social'), { error: 'notFound' });
  // The handle names example.com; the account is on social.example.com.
  answers['example.com/.well-known/webfinger'] = (u) => (u.searchParams.get('resource') === 'acct:ada@example.com'
    ? json({ subject: 'acct:ada@example.com', links: [{ rel: 'http://webfinger.net/rel/profile-page', type: 'text/html', href: 'https://social.example.com/@ada' }, { rel: 'self', type: 'application/activity+json', href: 'https://social.example.com/users/ada' }] })
    : json({}, 404));
  assert.deepEqual(await finder.find('@ada@example.com'), { feeds: ['https://social.example.com/@ada.rss', 'https://social.example.com/@ada/feed.rss'] });
  assert.deepEqual(await finder.find('@bo@example.com'), { error: 'notFound' });
  answers['down.example/.well-known/webfinger'] = () => json({}, 503);
  assert.deepEqual(await finder.find('@ada@down.example'), { error: 'unavailable' });
  values.value = { social_mastodon: false };
  assert.deepEqual(await finder.find('@ada@example.com'), { error: 'unavailable' }, 'Mastodon switched off in Connections');
});

/* ------------------------------------------------------------------ 2.1.1 */

test('2.1.1: Bluesky\'s posts: links in the words, pictures with their descriptions, a thread, a reply, a repost of a quote', async () => {
  assert.equal(blueskyHtml(TEXT, BSKY.feed[0].post.record.facets), '<p>Tea at the café <a href="https://tea.example/">https://tea.example</a> 🍵</p>');
  assert.equal(blueskyHtml('One\n\nTwo\nlines <b>', []), '<p>One</p><p>Two<br>lines &lt;b&gt;</p>');
  answers['public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed'] = () => json(BSKY);
  const part = /** @type {any} */ (await loadPart(social.platforms?.[0].part));
  const got = await part.latest('did:plc:ada');
  assert.equal(got.via, 'Direct');
  assert.match(asked.find((u) => u.includes('getAuthorFeed')) ?? '', /actor=did%3Aplc%3Aada&limit=30&filter=posts_with_replies$/);
  const [post, cont, reply, repost] = got.items;
  assert.deepEqual([post.externalId, post.url, post.author, post.name, post.untitled, post.thread, post.parent], ['at://did:plc:ada/app.bsky.feed.post/3k1', 'https://bsky.app/profile/ada.bsky.social/post/3k1', 'Ada', TEXT, true, 'at://did:plc:ada/app.bsky.feed.post/3k1', undefined]);
  assert.deepEqual(post.media, [{ url: 'https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ada/b1@jpeg', width: 1200, height: 800, caption: null, alt: 'A green teapot' }]);
  assert.equal(post.details.post.handle, '@ada.bsky.social');
  assert.deepEqual([cont.parent, cont.thread, cont.details.post.replyTo.self], ['at://did:plc:ada/app.bsky.feed.post/3k1', 'at://did:plc:ada/app.bsky.feed.post/3k1', true]);
  assert.deepEqual(reply.details.post.replyTo, { handle: '@bob.example.com', url: 'https://bsky.app/profile/bob.example.com/post/9', account: 'did:plc:bob', self: false });
  assert.equal(reply.thread, 'at://did:plc:bob/app.bsky.feed.post/9');
  assert.deepEqual([repost.externalId, repost.author, repost.publishedAt, repost.sensitive, repost.media?.[0].sensitive], ['at://did:plc:cy/app.bsky.feed.post/7#repost', 'Ada', Date.parse('2026-11-05T11:00:00Z'), true, true]);
  assert.deepEqual(repost.repostOf, { kind: 'boost', author: 'Cy', handle: '@cy.bsky.social', url: 'https://bsky.app/profile/cy.bsky.social/post/7', at: Date.parse('2026-11-04T09:00:00Z') });
  // A quote, not a repost: the post it quotes, with its words.
  const quoting = blueskyItem({ ...BSKY.feed[3], reason: undefined });
  assert.deepEqual(quoting?.repostOf, { kind: 'quote', author: 'Dee', handle: '@dee.bsky.social', url: 'https://bsky.app/profile/dee.bsky.social/post/5', at: Date.parse('2026-11-03T08:00:00Z'), text: 'The original' });
  // History, a page at a time, until Bluesky has no more.
  const page = await part.older('did:plc:ada', null);
  assert.deepEqual([page.items.length, page.next], [4, '2026-11-04T09:00:00.000Z']);
  answers['public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed'] = () => json({ feed: [] });
  assert.deepEqual(await part.older('did:plc:ada', page.next), { items: [], next: null });
  // Switched off in Connections: the feed file is read instead.
  values.value = { social_bluesky: false };
  assert.equal(await part.latest('did:plc:ada'), null);
});

test('2.1.1: Mastodon\'s statuses: a content warning, sensitive pictures, a thread, a reply, a boost with a poll, a preview and a GIF; followers-only left out', async () => {
  answers['social.example/api/v1/accounts/lookup'] = (u) => (u.searchParams.get('acct') === 'ada' ? json(ACCT) : json({ error: 'Record not found' }, 404));
  answers['social.example/api/v1/accounts/1/statuses'] = (u) => json(u.searchParams.get('max_id') === '117' ? [] : STATUSES);
  const part = /** @type {any} */ (await loadPart(social.platforms?.[1].part));
  const got = await part.latest('social.example/ada');
  assert.equal(got.items.length, 4, 'the followers-only post is left out');
  const [soup, recipe, thanks, boost] = got.items;
  assert.deepEqual([soup.externalId, soup.name, soup.details.post.cw, soup.sensitive, soup.categories, soup.thread], ['https://social.example/@ada/113', 'Food', 'Food', true, ['soup'], 'https://social.example/@ada/113']);
  assert.deepEqual(soup.media, [{ url: 'https://files.social.example/m1.jpg', width: 1024, height: 768, caption: null, alt: 'A bowl of soup', sensitive: true }]);
  assert.equal(soup.details.post.handle, '@ada@social.example');
  assert.deepEqual([recipe.parent, recipe.thread, recipe.details.post.replyTo.self], ['https://social.example/@ada/113', undefined, true], 'its thread is worked out by the core');
  assert.deepEqual(thanks.details.post.replyTo, { handle: '@bo@other.example', url: 'https://other.example/@bo', account: 'bo@other.example', self: false });
  assert.equal(thanks.thread, null);
  assert.deepEqual([boost.externalId, boost.author, boost.url, boost.publishedAt], ['https://social.example/users/ada/statuses/116/activity', 'Ada', 'https://other.example/@bo/200', Date.parse('2026-11-05T12:03:00.000Z')]);
  assert.deepEqual(boost.repostOf, { kind: 'boost', author: 'Bo', handle: '@bo@other.example', url: 'https://other.example/@bo/200', at: Date.parse('2026-11-01T08:00:00.000Z') });
  assert.deepEqual(boost.media, [{ url: 'https://files.other.example/cat.png', width: null, height: null, caption: null, alt: 'A cat', video: 'https://files.other.example/cat.mp4' }]);
  assert.deepEqual(boost.details.post.poll, { options: ['Tea', 'Coffee'], closes: Date.parse('2026-11-10T00:00:00.000Z') });
  assert.equal(boost.details.post.card.title, 'Tea');
  // The account's id is looked up once.
  await part.latest('social.example/ada');
  assert.equal(asked.filter((u) => u.includes('/lookup')).length, 1);
  // History: the next page starts below the last status, and ends when there are none.
  const page = await part.older('social.example/ada', null);
  assert.equal(page.next, '117');
  assert.deepEqual(await part.older('social.example/ada', '117'), { items: [], next: null });
  // A server that wants you signed in: its feed file is read, and it isn't asked again for a while.
  answers['locked.example/api/v1/accounts/lookup'] = () => json({ error: 'This API requires an authenticated user' }, 401);
  assert.equal(await part.latest('locked.example/ada'), null);
  const before = asked.length;
  assert.equal(await part.latest('locked.example/ada'), null);
  assert.equal(asked.length, before);
  await assert.rejects(part.older('locked.example/ada', null), /doesn’t let anyone read its accounts without signing in/);
});

test('2.1.1: what the settings leave out: boosts on Hide, and replies to people you don\'t follow, but never a thread', async () => {
  const items = [
    mastodonItem(STATUSES[1], 'social.example'), mastodonItem(STATUSES[2], 'social.example'), mastodonItem(STATUSES[3], 'social.example'),
    .../** @type {any[]} */ ([blueskyItem(BSKY.feed[2])]),
  ].map((it) => /** @type {any} */ (it));
  values.value = {};
  await leaveOutUnwanted(items, async () => new Set(['bo@other.example']));
  assert.deepEqual(items.map((it) => !!it.leaveOut), [false, false, false, true], 'Bo is followed; Bob isn’t');
  for (const it of items) delete it.leaveOut;
  values.value = { social_boosts: 'hide', social_replies: 'show' };
  await leaveOutUnwanted(items, async () => new Set());
  assert.deepEqual(items.map((it) => !!it.leaveOut), [false, false, true, false]);
});

test('2.1.1: a feed file\'s posts: a Mastodon content warning folded and named, pictures rated adult are sensitive, a GIF sent as a video isn\'t a picture', async () => {
  const feed = parseFeed(MASTODON_RSS);
  const [soup, morning] = feed.items;
  assert.deepEqual(soup.media, [{ url: 'https://files.social.example/m1.jpg', width: null, height: null, caption: null, alt: 'A bowl of soup', sensitive: true }]);
  assert.equal(soup.image, 'https://files.social.example/m1.jpg');
  await refineItems(feed.items, feed, { itemType: 'Post', platform: 'Mastodon' });
  assert.deepEqual([soup.name, soup.summary, soup.sensitive, /** @type {any} */ (soup.details)?.post], ['Food', '<p>Soup is ready!</p>', true, { handle: '@ada@social.example', replyTo: null, cw: 'Food', card: null, poll: null }]);
  assert.equal(morning.author, 'Ada', 'from the feed\'s title');
  assert.deepEqual([morning.name, morning.sensitive, /** @type {any} */ (morning.details)?.post.cw, morning.thread], ['Morning, all.', undefined, null, 'https://social.example/@ada/112']);
  // A Bluesky feed's handle; a DID in its address isn't one.
  const bsky = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>@ada.bsky.social - Ada</title><item><link>https://bsky.app/profile/ada.bsky.social/post/3k1</link><description>Tea</description><guid isPermaLink="false">at://did:plc:ada/app.bsky.feed.post/3k1</guid></item></channel></rss>`);
  await refineItems(bsky.items, bsky, { itemType: 'Post', platform: 'Bluesky' });
  assert.equal(/** @type {any} */ (bsky.items[0].details)?.post.handle, '@ada.bsky.social');
  assert.equal(bsky.items[0].author, 'Ada', 'Bluesky’s title, less its handle');
  assert.equal(postName('A warning', '<p>Hidden words</p>', null), 'A warning');
  assert.equal(postName(null, `<p>${'word '.repeat(40)}</p>`, null).length, 120);
});

test('2.1.1: a post in a download: who reposted it, its author, its warning, its words, pictures with their descriptions, a quote and a preview', () => {
  const boost = /** @type {any} */ (mastodonItem(STATUSES[3], 'social.example'));
  const html = postHtml({ ...boost, publishedAt: Date.UTC(2026, 10, 5, 12, 3), details: JSON.stringify(boost.details), media: JSON.stringify(boost.media), repostOf: JSON.stringify(boost.repostOf) });
  assert.match(html, /^<p><em>Ada reposted<\/em><\/p><p><strong>Bo<\/strong> @bo@other\.example, [^<]+<\/p><p>Which\?<\/p><figure><img src="https:\/\/files\.other\.example\/cat\.png" alt="A cat"><figcaption>A cat<\/figcaption><\/figure><p><a href="https:\/\/tea\.example\/">Tea<\/a>: All about tea<\/p>$/);
  const soup = /** @type {any} */ (mastodonItem(STATUSES[0], 'social.example'));
  assert.match(postHtml({ ...soup, details: soup.details, media: soup.media }), /<p><em>Content warning: Food<\/em><\/p><p>Soup is ready!<\/p>/);
  const quoting = /** @type {any} */ (blueskyItem({ ...BSKY.feed[3], reason: undefined }));
  assert.match(postHtml({ ...quoting, details: quoting.details, media: quoting.media, repostOf: quoting.repostOf }), /<blockquote><p><strong>Dee<\/strong> @dee\.bsky\.social<\/p><p>The original<\/p><p><a href="https:\/\/bsky\.app\/profile\/dee\.bsky\.social\/post\/5">/);
});

test('2.1.1: a reply joins its parent\'s thread: arriving with it, already here, or the parent itself', async () => {
  const mk = (/** @type {string} */ id, /** @type {string | null} */ parent, /** @type {string | null | undefined} */ thread) => /** @type {any} */ ({ externalId: id, parent, ...(thread !== undefined ? { thread } : {}) });
  const batch = [mk('c', 'b'), mk('b', 'a'), mk('a', null, 'a'), mk('y', 'x')];
  /** @type {number[]} */ const asks = [];
  await threadsFromParents('feed-key', batch, async (keys) => { asks.push(keys.length); return [{ key: keys[0], thread: 'w' }]; });
  assert.deepEqual(batch.map((it) => it.thread), ['a', 'a', 'a', 'w']);
  assert.deepEqual(asks, [1], 'only the parent not arriving is looked up');
  // A parent that isn't here at all: the reply's thread is the parent.
  const lone = [mk('q', 'p')];
  await threadsFromParents('feed-key', lone, async () => []);
  assert.equal(lone[0].thread, 'p');
});
