// The social networks read through their own answers (9.1; R7 step 2): addresses, Mastodon
// statuses, Bluesky feed posts and Nostr notes as items, and Nostr's keys.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { socialSource, npubToHex, toBech32, mastodonItem, blueskyItem, nostrItem } from './social-networks.js';
import { postFrom, postMoved, POST_COUNTS_FOR_MS } from '../db/v2/from-feed.js';

const NPUB = 'npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m';
const HEX = '82341f882b6eabcd2ba7f1ef90aad961cf074af15b9ef44a09f9d2a8fbfbe6a2';

test('what each network\'s address is: an account, a hashtag, a feed, a list, a key', () => {
  assert.deepEqual(socialSource('https://mastodon.social/@ada.rss'), { network: 'Mastodon', kind: 'account', host: 'mastodon.social', name: 'ada' });
  assert.deepEqual(socialSource('https://hachyderm.io/users/bob.rss'), { network: 'Mastodon', kind: 'account', host: 'hachyderm.io', name: 'bob' });
  assert.deepEqual(socialSource('https://mastodon.social/tags/caturday.rss'), { network: 'Mastodon', kind: 'tag', host: 'mastodon.social', tag: 'caturday' });
  assert.deepEqual(socialSource('https://bsky.app/profile/ada.bsky.social/rss'), { network: 'Bluesky', kind: 'account', actor: 'ada.bsky.social' });
  assert.deepEqual(socialSource('https://bsky.app/profile/bsky.app/feed/whats-hot'), { network: 'Bluesky', kind: 'feed', actor: 'bsky.app', rkey: 'whats-hot' });
  assert.deepEqual(socialSource('https://bsky.app/profile/did:plc:abc123/lists/3k2'), { network: 'Bluesky', kind: 'list', actor: 'did:plc:abc123', rkey: '3k2' });
  assert.deepEqual(socialSource('https://bsky.app/profile/ada.bsky.social/starter-pack/3lp'), null, 'a starter pack\'s address has no /profile/');
  assert.deepEqual(socialSource('https://bsky.app/starter-pack/ada.bsky.social/3lp'), { network: 'Bluesky', kind: 'pack', actor: 'ada.bsky.social', rkey: '3lp' });
  assert.deepEqual(socialSource('https://www.threads.net/@Ada.Lovelace'), { network: 'Threads', kind: 'account', name: 'ada.lovelace' });
  assert.deepEqual(socialSource(`nostr:${NPUB}`), { network: 'Nostr', kind: 'account', pubkey: HEX });
  assert.equal(socialSource('nostr:npub1notakey'), null);
  assert.equal(socialSource('https://blog.example/feed'), null);
});

test('a Nostr key both ways, its checksum held', () => {
  assert.equal(npubToHex(NPUB), HEX);
  assert.equal(toBech32('npub', HEX), NPUB);
  assert.equal(npubToHex(`${NPUB.slice(0, -1)}q`), null, 'a changed letter fails its checksum');
  assert.equal(npubToHex('nsec1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m'), null, 'only public keys');
});

const status = (over = {}) => ({
  id: '111', url: 'https://mastodon.social/@ada/111', uri: 'https://mastodon.social/users/ada/statuses/111', created_at: '2026-11-14T12:00:00Z',
  visibility: 'public', sensitive: false, spoiler_text: '', language: 'en', content: '<p>Hello <a href="https://mastodon.social/tags/caturday">#caturday</a></p>',
  account: { id: '1', username: 'ada', acct: 'ada', display_name: 'Ada', url: 'https://mastodon.social/@ada' },
  media_attachments: [{ type: 'image', url: 'https://files.example/cat.jpg', description: 'A cat asleep', meta: { original: { width: 800, height: 600 } } }],
  tags: [{ name: 'caturday' }], mentions: [], reblogs_count: 3, favourites_count: 12, replies_count: 1,
  poll: { options: [{ title: 'Yes', votes_count: 4 }, { title: 'No', votes_count: 1 }], votes_count: 5, expires_at: '2026-11-15T12:00:00Z' },
  card: null, in_reply_to_id: null, reblog: null, ...over,
});
const about = { now: Date.parse('2026-11-14T13:00:00Z'), network: 'Mastodon', account: '@ada@mastodon.social' };

test('a Mastodon status: its counts, language, poll votes and pictures with their descriptions', () => {
  const it = /** @type {any} */ (mastodonItem(status(), 'mastodon.social'));
  assert.equal(it.externalId, 'https://mastodon.social/@ada/111', 'the same id its feed gives, so a feed and the API never bring it twice');
  assert.deepEqual(it.details.post.counts, { boosts: 3, likes: 12, replies: 1 });
  assert.equal(it.details.post.lang, 'en');
  assert.deepEqual(it.details.post.poll.options, [{ title: 'Yes', votes: 4 }, { title: 'No', votes: 1 }]);
  const f = /** @type {any} */ (postFrom(it, about));
  assert.equal(f.details.Likes, 12);
  assert.equal(f.details.Boosts, 3);
  assert.ok(f.details.HasAltText);
  assert.equal(f.language, 'en');
  assert.deepEqual(f.details.Hashtags, ['caturday']);
  assert.equal(mastodonItem(status({ visibility: 'private' }), 'mastodon.social'), null, 'followers-only posts aren\'t shown');
});

test('a Mastodon boost is listed under the one who wrote it, boosted by the one you follow', () => {
  const boost = status({ id: '222', uri: 'https://mastodon.social/users/ada/statuses/222/activity', url: null, content: '',
    reblog: status({ id: '9', url: 'https://other.example/@cy/9', account: { id: '7', username: 'cy', acct: 'cy@other.example', display_name: 'Cy', url: 'https://other.example/@cy' } }) });
  const f = /** @type {any} */ (postFrom(/** @type {any} */ (mastodonItem(boost, 'mastodon.social')), about));
  assert.equal(f.details.Account, '@cy@other.example');
  assert.equal(f.details.BoostedBy, '@ada@mastodon.social');
});

test('a Bluesky post: counts, language, and a reply to the account\'s own post', () => {
  const fv = {
    post: { uri: 'at://did:plc:ada/app.bsky.feed.post/3b', author: { did: 'did:plc:ada', handle: 'ada.bsky.social', displayName: 'Ada' },
      record: { text: 'Part two', createdAt: '2026-11-14T12:00:00Z', langs: ['en'], reply: { parent: { uri: 'at://did:plc:ada/app.bsky.feed.post/3a' }, root: { uri: 'at://did:plc:ada/app.bsky.feed.post/3a' } } },
      repostCount: 2, likeCount: 9, replyCount: 0, indexedAt: '2026-11-14T12:00:01Z' },
    reply: { parent: { uri: 'at://did:plc:ada/app.bsky.feed.post/3a', author: { did: 'did:plc:ada', handle: 'ada.bsky.social' } } },
  };
  const it = /** @type {any} */ (blueskyItem(fv));
  assert.equal(it.url, 'https://bsky.app/profile/ada.bsky.social/post/3b');
  assert.deepEqual(it.details.post.counts, { boosts: 2, likes: 9, replies: 0 });
  assert.equal(it.details.post.lang, 'en');
  assert.equal(it.details.post.replyTo.self, true);
  assert.equal(it.thread, 'at://did:plc:ada/app.bsky.feed.post/3a');
});

test('a Nostr note: its words with links, hashtags, the note it answers, its page', () => {
  const id = 'a'.repeat(64);
  const parent = 'b'.repeat(64);
  const ev = { id, pubkey: HEX, kind: 1, created_at: 1763121600, content: 'Look https://example.com/x\n\nSecond #nostr', tags: [['t', 'nostr'], ['e', parent, '', 'root'], ['e', parent, '', 'reply']] };
  const it = /** @type {any} */ (nostrItem(ev, { name: 'Jack' }));
  assert.equal(it.externalId, id);
  assert.match(it.url, /^https:\/\/njump\.me\/note1/);
  assert.equal(it.author, 'Jack');
  assert.match(it.content, /<a href="https:\/\/example\.com\/x">/);
  assert.deepEqual(it.categories, ['nostr']);
  assert.equal(it.parent, parent);
  assert.equal(it.details.post.handle, NPUB);
  assert.equal(nostrItem({ ...ev, kind: 7 }), null, 'only notes');
});

test('a post sent again is stored again while new, when its counts or words moved', () => {
  const now = Date.parse('2026-11-14T13:00:00Z');
  const was = { title: 'Hello #caturday', at: now - 60_000, boosts: 3, likes: 12, replies: 1 };
  const f = /** @type {any} */ (postFrom(/** @type {any} */ (mastodonItem(status(), 'mastodon.social')), about));
  assert.equal(postMoved({ ...was, title: f.title }, f, now), null, 'nothing moved');
  const more = /** @type {any} */ (postFrom(/** @type {any} */ (mastodonItem(status({ favourites_count: 20, reblogs_count: 1 }), 'mastodon.social')), about));
  const moved = /** @type {any} */ (postMoved({ ...was, title: f.title }, more, now));
  assert.equal(moved.details.Likes, 20);
  assert.equal(moved.details.Boosts, 1, 'the network\'s count, down as well as up');
  assert.equal(postMoved({ ...was, title: f.title, at: now - POST_COUNTS_FOR_MS - 1 }, more, now), null, 'an older post keeps its counts');
});
