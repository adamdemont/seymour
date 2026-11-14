// A YouTube feed YouTube won't send to the relay (it often answers data centers 404 or
// 500): the relay asks the YouTube Data API for the same videos and answers with Atom in
// YouTube's shape, on the single route and in batches. YouTube's own feed is tried first,
// and nothing changes for other sites, or when the relay has no key.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { forgetQuota } from '../src/youtube.js';
import { youtubeFeedAsk, youtubeAtom, STAND_IN_VIDEOS } from '../src/youtube-feed.js';
import { parseFeed } from '../../core/feed-parse.js';

const O = 'https://seymourfeeds.com';
const UC = 'UCHnyfMqiRRG1u-2MsSQLbXA';
const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${UC}`;
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const env = { ...base, YOUTUBE_API_KEY: 'yt-secret-key' };

/** @type {URL[]} */ let seen;
let youtubeAnswers = 404;
const playlistItem = (id, title) => ({
  snippet: { title, description: `About ${title} & more.`, publishedAt: '2026-11-10T00:00:00Z', channelTitle: 'Veritasium', videoOwnerChannelTitle: 'Veritasium', thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } }, resourceId: { videoId: id } },
  contentDetails: { videoId: id, videoPublishedAt: '2026-11-10T12:00:00Z' },
});

beforeEach(() => {
  seen = [];
  youtubeAnswers = 404;
  forgetQuota();
  delete globalThis.caches;
  globalThis.fetch = async (raw) => {
    const url = new URL(String(raw));
    seen.push(url);
    const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.hostname === 'www.youtube.com') {
      if (youtubeAnswers === 'down') throw new TypeError('connection reset');
      return youtubeAnswers === 200
        ? new Response(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>From YouTube</title></feed>`, { headers: { 'content-type': 'application/atom+xml' } })
        : new Response('<!DOCTYPE html><html>Not found</html>', { status: youtubeAnswers, headers: { 'content-type': 'text/html' } });
    }
    if (url.pathname.endsWith('/playlistItems')) {
      assert.equal(url.searchParams.get('playlistId'), `UU${UC.slice(2)}`);
      return json({ pageInfo: { totalResults: 2 }, items: [playlistItem('aaaaaaaaaaa', 'First <one>'), playlistItem('bbbbbbbbbbb', 'Second')] });
    }
    if (url.pathname.endsWith('/videos')) {
      return json({ items: url.searchParams.get('id').split(',').map((id) => ({ id, contentDetails: { duration: 'PT4M5S' } })) });
    }
    if (url.hostname === 'feeds.example.com') return new Response('nope', { status: 404 });
    throw new TypeError('getaddrinfo ENOTFOUND');
  };
});

const post = (path, body, e = env) => worker.fetch(new Request(O + path, { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', origin: O }, body: JSON.stringify(body) }), e, { waitUntil() {} });

test('a YouTube feed address names its playlist: a channel its uploads, a playlist itself; nothing else does', () => {
  assert.deepEqual(youtubeFeedAsk(FEED), { playlist: `UU${UC.slice(2)}`, channelId: UC });
  assert.deepEqual(youtubeFeedAsk('https://www.youtube.com/feeds/videos.xml?playlist_id=PLabcdefghijkl'), { playlist: 'PLabcdefghijkl', channelId: null });
  for (const not of ['https://www.youtube.com/@veritasium', 'https://example.com/feeds/videos.xml?channel_id=' + UC, 'http://www.youtube.com/feeds/videos.xml?channel_id=' + UC, 'https://www.youtube.com/feeds/videos.xml?channel_id=nope', 'not an address']) {
    assert.equal(youtubeFeedAsk(not), null, not);
  }
});

test('the stand-in reads like YouTube\'s own feed: the channel\'s name, each video\'s id, words and date, at most as many videos as YouTube sends', () => {
  const ask = /** @type {any} */ (youtubeFeedAsk(FEED));
  const videos = Array.from({ length: 30 }, (_, i) => ({ id: `vid${String(i).padStart(8, '0')}`, title: `Video ${i} <&>`, description: 'Words & "quotes"', publishedAt: Date.UTC(2026, 10, 10) - i * 3600_000, image: null, channel: 'Veritasium' }));
  const feed = parseFeed(youtubeAtom(FEED, ask, videos), { url: FEED, contentType: 'application/atom+xml' });
  assert.equal(feed.title, 'Veritasium');
  assert.equal(feed.link, `https://www.youtube.com/channel/${UC}`);
  assert.ok(feed.namespaces.includes('yt'));
  assert.equal(feed.items.length, STAND_IN_VIDEOS);
  assert.equal(feed.items[0].externalId, 'yt:video:vid00000000');
  assert.equal(feed.items[0].url, 'https://www.youtube.com/watch?v=vid00000000');
  assert.equal(feed.items[0].name, 'Video 0 <&>');
  assert.equal(feed.items[0].summary, 'Words & "quotes"');
  assert.equal(feed.items[0].publishedAt, Date.UTC(2026, 10, 10));
});

test('the single route: YouTube refuses its feed (404 or 500) or doesn\'t answer, and the API\'s videos come back as its feed', async () => {
  for (const answer of [404, 500, 'down']) {
    youtubeAnswers = answer;
    forgetQuota();
    const res = await post('/api/fetch', { url: FEED, fresh: 1 });
    assert.equal(res.status, 200, String(answer));
    assert.equal(res.headers.get('x-seymour-status'), '200');
    assert.equal(res.headers.get('x-seymour-final-url'), FEED);
    assert.equal(res.headers.get('x-seymour-cache'), 'youtube-api');
    const text = await res.text();
    assert.ok(!text.includes('yt-secret'), 'the key never reaches the page');
    const feed = parseFeed(text, { url: FEED, contentType: res.headers.get('content-type') });
    assert.equal(feed.title, 'Veritasium');
    assert.deepEqual(feed.items.map((i) => i.name), ['First <one>', 'Second']);
  }
});

test('YouTube\'s own feed is used when it answers, and other sites and a relay without a key are left as they were', async () => {
  youtubeAnswers = 200;
  let res = await post('/api/fetch', { url: FEED });
  assert.match(await res.text(), /From YouTube/);
  assert.ok(!seen.some((u) => u.hostname === 'www.googleapis.com'), 'no units spent');
  youtubeAnswers = 404;
  res = await post('/api/fetch', { url: FEED }, base);
  assert.equal(res.status, 502);
  assert.equal(res.headers.get('x-seymour-status'), '404');
  res = await post('/api/fetch', { url: 'https://feeds.example.com/rss' });
  assert.equal(res.headers.get('x-seymour-status'), '404');
});

test('a batch: the YouTube feed YouTube refused comes back as the stand-in, beside a feed that\'s simply missing', async () => {
  const res = await post('/api/fetch-batch', { items: [{ url: FEED }, { url: 'https://feeds.example.com/rss' }] });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const view = new DataView(bytes.buffer);
  /** @type {Record<number, any>} */ const got = {};
  let at = 0;
  while (at < bytes.length) {
    const kind = bytes[at];
    const index = view.getUint16(at + 1, true);
    const length = view.getUint32(at + 3, true);
    const payload = new TextDecoder().decode(bytes.subarray(at + 7, at + 7 + length));
    at += 7 + length;
    got[index] ??= { body: '' };
    if (kind === 1) got[index].start = JSON.parse(payload);
    if (kind === 2) got[index].body += payload;
    if (kind === 3) got[index].end = JSON.parse(payload);
  }
  assert.equal(got[0].start.status, 200);
  assert.equal(got[0].start.cache, 'youtube-api');
  assert.equal(got[0].end.error, undefined);
  assert.equal(parseFeed(got[0].body, { url: FEED, contentType: got[0].start.contentType }).items.length, 2);
  assert.equal(got[1].start.status, 404);
});
