// The Video module with the core (docs/modules/3.10-video.md): detection and its reasons
// ahead of Podcasts and Blogs (3.10), every input Add's box takes (3.10.2), a YouTube
// feed's items with their Shorts (3.10.6), lengths and kinds from the API (3.10.4), a
// channel's history as items (3.10.3), the player's address (3.10.6), SponsorBlock's and
// DeArrow's answers, asked by hash prefix only (3.10.7, 3.10.8), and its rows against the
// real schema. YouTube, the relay, SponsorBlock and DeArrow are all faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, moduleSettings, moduleSections, finderFor, platformOf, refineItems, feedTypes } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import { openLibrary } from '../../db/testing.js';
import { LibraryOps } from '../../workers/library-ops.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import podcasts from '../3.5-podcasts/module.js';
import video from './module.js';
import { wanted, platformIdOf, uploadsOf, videoIdOf, isShortLink, channelFeed, playlistFeed } from './ids.js';
import { refineYouTube, applyDetails, fromList, embedUrl, describe, refreshed, SHORT_SECONDS } from './items.js';
import settings from './settings.js';

// The parts that ask the network reach the library client, which the app's build gives the
// worker's address (`?worker&url`); in Node it's only that address, and the client stays
// unstarted (there's no page), so they load here as they are.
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
const { hashPrefix, segmentsFor, skipFrom, sponsorSegments, treatment } = await import('./sponsorblock.js');
const { chaptersOf, chapterAt, stamp, textOf } = await import('./chapters.js');
const { brandingFor, branding } = await import('./dearrow.js');
const { default: finder } = await import('./finder.js');
const { default: platform } = await import('./platform.js');

resetModules();
registerModule(blogs);
registerModule(podcasts);
registerModule(video);
setCatalog('en-US', { ...en, ...moduleWords() });

const UC = 'UCHnyfMqiRRG1u-2MsSQLbXA';
const PL = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
const entry = (id, title, { short = false, at = '2026-10-30T15:00:07+00:00' } = {}) => `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><yt:channelId>${UC}</yt:channelId>
  <title>${title}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/><author><name>Veritasium</name><uri>https://www.youtube.com/channel/${UC}</uri></author>
  <published>${at}</published><updated>${at}</updated><media:group><media:title>${title}</media:title><media:content url="https://www.youtube.com/v/${id}?version=3" type="application/x-shockwave-flash" width="640" height="390"/>
  <media:thumbnail url="https://i2.ytimg.com/vi/${id}/hqdefault.jpg" width="480" height="360"/><media:description>Why ${title} &lt;matters&gt;.
More at https://veritasium.example/${id}.</media:description></media:group></entry>`;
const channel = (entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <link rel="self" href="http://www.youtube.com/feeds/videos.xml?channel_id=${UC}"/><id>yt:channel:${UC.slice(2)}</id><yt:channelId>${UC.slice(2)}</yt:channelId><title>Veritasium</title>
  <link rel="alternate" href="https://www.youtube.com/channel/${UC}"/><author><name>Veritasium</name></author><published>2010-07-21T07:18:02+00:00</published>${entries.join('')}</feed>`;
const FEED = channel([entry('aaaaaaaaaaa', 'The bridge'), entry('bbbbbbbbbbb', 'A quick one', { short: true }), entry('ccccccccccc', 'Gyroscopes')]);

/** Answers the relay's routes, its SponsorBlock and DeArrow ones too; everything asked is kept. */
let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  asked = [];
  answers = {};
  globalThis.fetch = async (raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(u.href);
    if (u.pathname === '/api/config') return json({ youtube: { ready: true } });
    const fn = answers[u.pathname] ?? Object.entries(answers).find(([k]) => u.pathname.startsWith(k))?.[1];
    return fn ? fn(u) : json({ error: 'not_found' }, 404);
  };
});

test('3.10: a YouTube channel or playlist feed is Video, ahead of Podcasts and Blogs; Vimeo and PeerTube too; its items are Videos', () => {
  const feed = parseFeed(FEED, { url: channelFeed(UC) });
  assert.deepEqual(detectType({ url: channelFeed(UC), feed }), { type: 'Video', itemType: 'Video', reason: 'A YouTube channel’s feed' });
  assert.equal(detectType({ url: playlistFeed(PL), feed }).reason, 'A YouTube playlist’s feed');
  assert.equal(detectType({ url: 'https://mirror.example/yt.xml', feed }).type, 'Video', 'by YouTube’s namespace alone');
  const rss = parseFeed('<?xml version="1.0"?><rss version="2.0"><channel><title>Clips</title><item><title>A clip</title><guid>1</guid><link>https://vimeo.com/1</link></item></channel></rss>');
  assert.equal(detectType({ url: 'https://vimeo.com/channels/staffpicks/videos/rss', feed: rss }).reason, 'A Vimeo channel: its videos open on Vimeo');
  assert.equal(detectType({ url: 'https://framatube.org/feeds/videos.xml?videoChannelId=2', feed: rss }).reason, 'A PeerTube channel: its videos open on its site');
  assert.equal(detectType({ url: 'https://blog.example/feed.xml', feed: rss }).type, 'Blogs');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Video', 'Podcasts', 'Blogs']);
  assert.equal(itemType('Video')?.later, 'items.watchLater');
  assert.equal(itemType('Short')?.later, 'items.watchLater', 'Shorts listed apart play the same way');
  assert.equal(itemType('Video')?.layout, 'cards');
  assert.equal(itemType('Video')?.external?.({ url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' }), 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
  assert.deepEqual(platformOf(channelFeed(UC)), { platform: 'YouTube', platformId: UC });
  assert.deepEqual(platformOf(playlistFeed(PL)), { platform: 'YouTube', platformId: PL });
  assert.equal(platformOf('https://blog.example/feed.xml'), null);
});

test('3.10.2: every input Add takes names its channel, playlist, handle or video; anything else is left to the core', () => {
  const cases = /** @type {[string, any][]} */ ([
    [UC, { channel: UC }],
    [PL, { playlist: PL }],
    ['@veritasium', { handle: '@veritasium' }],
    [`https://www.youtube.com/channel/${UC}`, { channel: UC }],
    [`youtube.com/channel/${UC}/videos`, { channel: UC }],
    ['https://www.youtube.com/@veritasium', { handle: '@veritasium' }],
    ['https://m.youtube.com/@veritasium/videos', { handle: '@veritasium' }],
    ['https://www.youtube.com/user/1veritasium', { user: '1veritasium' }],
    [`https://www.youtube.com/playlist?list=${PL}`, { playlist: PL }],
    ['https://www.youtube.com/watch?v=M7lc1UVf-VE', { video: 'M7lc1UVf-VE' }],
    [`https://www.youtube.com/watch?v=M7lc1UVf-VE&list=${PL}&index=2`, { video: 'M7lc1UVf-VE', playlist: PL }],
    ['https://youtu.be/M7lc1UVf-VE?t=42', { video: 'M7lc1UVf-VE' }],
    ['https://www.youtube.com/shorts/M7lc1UVf-VE', { video: 'M7lc1UVf-VE' }],
    ['https://www.youtube.com/live/M7lc1UVf-VE', { video: 'M7lc1UVf-VE' }],
    ['https://music.youtube.com/watch?v=M7lc1UVf-VE', { video: 'M7lc1UVf-VE' }],
  ]);
  for (const [text, want] of cases) {
    assert.deepEqual(wanted(text), want, text);
    assert.equal(finderFor(text)?.id, 'youtube', text);
  }
  for (const text of ['veritasium', 'plant hour', '@ada@mastodon.social', 'https://www.youtube.com/c/veritasium', channelFeed(UC), 'https://example.com/watch?v=M7lc1UVf-VE', 'PLANTS', 'https://www.youtube.com/watch?v=short']) {
    assert.equal(wanted(text), null, text);
    assert.equal(finderFor(text), null, text);
  }
});

test('3.10.2: the finder turns them into feeds, asking the relay only for handles, usernames and videos', async () => {
  answers['/api/svc/youtube/channel'] = (u) => (u.searchParams.get('handle') === '@nobody' ? json({ error: 'not_found' }, 404) : json({ channelId: UC, title: 'Veritasium', image: null }));
  assert.deepEqual(await finder.find(UC), { feeds: [channelFeed(UC)] });
  assert.deepEqual(await finder.find(`youtube.com/playlist?list=${PL}`), { feeds: [playlistFeed(PL)] });
  assert.ok(!asked.some((a) => a.includes('/api/svc/')), 'IDs need no lookup');
  assert.deepEqual(await finder.find('@veritasium'), { feeds: [channelFeed(UC)] });
  assert.equal(new URL(asked.at(-1) ?? '').searchParams.get('handle'), '@veritasium');
  assert.deepEqual(await finder.find('https://www.youtube.com/user/1veritasium'), { feeds: [channelFeed(UC)] });
  assert.deepEqual(await finder.find(`https://www.youtube.com/watch?v=M7lc1UVf-VE&list=${PL}`), { feeds: [channelFeed(UC), playlistFeed(PL)] }, 'the channel and the playlist');
  assert.deepEqual(await finder.find('@nobody'), { error: 'notFound' });
  answers['/api/svc/youtube/channel'] = () => json({ error: 'unavailable' }, 502);
  assert.deepEqual(await finder.find('@veritasium'), { error: 'unavailable' });
  assert.deepEqual(await finder.find(`https://youtu.be/M7lc1UVf-VE?list=${PL}`), { feeds: [playlistFeed(PL)] }, 'the playlist still, when the video can\'t be looked up');
});

test('3.10.1, 3.10.6: a YouTube feed\'s items: the id, link, thumbnail and description; Shorts hidden, shown or listed apart', async () => {
  const feed = parseFeed(FEED, { url: channelFeed(UC) });
  const [bridge, short] = feed.items;
  assert.equal(bridge.externalId, 'yt:video:aaaaaaaaaaa');
  assert.equal(bridge.url, 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
  assert.equal(bridge.image, 'https://i2.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg');
  assert.equal(bridge.enclosure, null, 'the old Flash address is no file to play');
  assert.equal(videoIdOf(bridge), 'aaaaaaaaaaa');
  assert.ok(isShortLink(short.url));
  const r = refineYouTube(bridge, feed, 'hide');
  assert.equal(r?.summary, '<p>Why The bridge &lt;matters&gt;.<br>More at <a href="https://veritasium.example/aaaaaaaaaaa">https://veritasium.example/aaaaaaaaaaa</a>.</p>');
  assert.equal(r?.videoKind, undefined);
  assert.deepEqual({ ...refineYouTube(short, feed, 'hide'), summary: undefined }, { summary: undefined, videoKind: 'Short', leaveOut: true });
  assert.equal(refineYouTube(short, feed, 'show')?.leaveOut, undefined);
  assert.equal(refineYouTube(short, feed, 'show')?.videoKind, 'Short');
  assert.equal(refineYouTube(short, feed, 'separate')?.ownType, 'Short');
  // Every feed's items pass through the module: anything not YouTube's is left alone.
  const blog = parseFeed('<?xml version="1.0"?><rss version="2.0"><channel><title>B</title><item><title>P</title><guid>p</guid><link>https://www.youtube.com/shorts/aaaaaaaaaaa</link><description>Text</description></item></channel></rss>');
  assert.equal(refineYouTube(blog.items[0], blog, 'hide'), null);
  // Through the core's refinements, the default leaves Shorts out.
  const items = parseFeed(FEED, { url: channelFeed(UC) }).items;
  await refineItems(items, feed);
  assert.deepEqual(items.map((it) => [it.name, it.leaveOut ?? false]), [['The bridge', false], ['A quick one', true], ['Gyroscopes', false]]);
  assert.equal(describe(''), null);
});

test('3.10.4: lengths, live and premiere come for up to 50 new videos in one request; a Short stays a Short', async () => {
  answers['/api/svc/youtube/videos'] = (u) => json({ videos: u.searchParams.get('ids').split(',').map((id, i) => ({ id, duration: [245, 58, null][i] ?? null, kind: [null, null, 'Live'][i] ?? null })) });
  const items = parseFeed(FEED, { url: channelFeed(UC) }).items;
  items[1].videoKind = 'Short';
  await platform.fill?.(items, UC);
  const call = asked.find((a) => a.includes('/api/svc/youtube/videos'));
  assert.equal(new URL(call ?? '').searchParams.get('ids'), 'aaaaaaaaaaa,bbbbbbbbbbb,ccccccccccc');
  assert.deepEqual(items.map((it) => [it.duration, it.videoKind ?? null]), [[245, null], [58, 'Short'], [null, 'Live']]);
  // YouTube down: the items go in as they are.
  answers['/api/svc/youtube/videos'] = () => json({ error: 'unavailable' }, 502);
  const later = parseFeed(FEED, { url: channelFeed(UC) }).items;
  await platform.fill?.(later, UC);
  assert.ok(later.every((it) => it.duration === null));
  assert.deepEqual(applyDetails([{ ...later[0] }], [{ id: 'aaaaaaaaaaa', duration: 900, kind: 'Premiere' }]).map((it) => it.videoKind), ['Premiere']);
});

test('YouTube\'s 30-day rule: what came from YouTube is fetched again for 50 at a time, all of it; a Short stays a Short; a video that\'s gone keeps only its address', async () => {
  answers['/api/svc/youtube/videos'] = (u) => json({ videos: [
    { id: 'aaaaaaaaaaa', duration: 250, kind: null, title: 'The bridge, retitled', description: 'Now\nwith more', publishedAt: 0, image: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', channel: 'Veritasium' },
    { id: 'bbbbbbbbbbb', duration: 58, kind: null, title: 'A quick one', description: null, publishedAt: 0, image: null, channel: 'Veritasium' },
  ].filter((v) => u.searchParams.get('ids')?.split(',').includes(v.id)) });
  const due = [
    { key: 'k1', externalId: 'yt:video:aaaaaaaaaaa', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', videoKind: null },
    { key: 'k2', externalId: 'yt:video:bbbbbbbbbbb', url: 'https://www.youtube.com/shorts/bbbbbbbbbbb', videoKind: 'Short' },
    { key: 'k3', externalId: 'yt:video:ccccccccccc', url: 'https://www.youtube.com/watch?v=ccccccccccc', videoKind: 'Live' },
    { key: 'k4', externalId: 'not-youtube', url: 'https://vimeo.com/1', videoKind: null },
  ];
  const got = await platform.refresh?.(due);
  const call = new URL(asked.find((a) => a.includes('/api/svc/youtube/videos')) ?? '');
  assert.deepEqual([call.searchParams.get('ids'), call.searchParams.get('full')], ['aaaaaaaaaaa,bbbbbbbbbbb,ccccccccccc', '1'], 'one request, for the whole of each');
  assert.deepEqual(got, [
    { key: 'k1', values: { Name: 'The bridge, retitled', AuthorName: 'Veritasium', DurationSeconds: 250, VideoKind: null, 'ItemBodies.Summary': '<p>Now<br>with more</p>', 'ItemBodies.ImageURL': 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg' } },
    { key: 'k2', values: { Name: 'A quick one', AuthorName: 'Veritasium', DurationSeconds: 58, VideoKind: 'Short', 'ItemBodies.Summary': null, 'ItemBodies.ImageURL': null } },
    { key: 'k3', gone: true, values: { Name: 'youtube.com/watch?v=ccccccccccc', AuthorName: null, DurationSeconds: null, VideoKind: null, 'ItemBodies.Summary': null, 'ItemBodies.ImageURL': null } },
  ], 'what isn\'t a YouTube video isn\'t asked about, and isn\'t answered');
  assert.equal(refreshed({ videoKind: 'Short' }, 'ddddddddddd', null).values.VideoKind, 'Short', 'that came from the feed\'s link, not YouTube\'s API');
  // The day's allowance used up: it throws, and nothing changes until it's back.
  answers['/api/svc/youtube/videos'] = () => json({ error: 'over_limit', resetsAt: Date.now() + 3600_000 }, 503);
  await assert.rejects(platform.refresh?.(due) ?? Promise.reject(new Error('no part')), (e) => /** @type {any} */ (e).code === 'over_limit');
});

test('3.10.3: a channel\'s uploads come as items with the feed\'s own ids, 50 a page, Shorts by length', async () => {
  answers['/api/svc/youtube/list'] = (u) => json(u.searchParams.get('page') === 'P2' ? { videos: [], next: null, total: 3 } : {
    next: 'P2', total: 3, videos: [
      { id: 'ddddddddddd', title: 'Older one', description: 'Line one\nLine two', publishedAt: Date.UTC(2019, 0, 1), image: 'https://i.ytimg.com/vi/ddddddddddd/hqdefault.jpg', channel: 'Veritasium', duration: 754, kind: null },
      { id: 'eeeeeeeeeee', title: 'A short', description: null, publishedAt: Date.UTC(2023, 0, 1), image: null, channel: 'Veritasium', duration: SHORT_SECONDS, kind: null },
      { id: 'fffffffffff', title: 'A stream', description: null, publishedAt: Date.UTC(2024, 0, 1), image: null, channel: 'Veritasium', duration: 40, kind: 'Live' },
    ],
  });
  const page = await platform.older?.(UC, null);
  assert.equal(new URL(asked.find((a) => a.includes('/list')) ?? '').searchParams.get('playlist'), uploadsOf(UC));
  assert.equal(uploadsOf(UC), `UU${UC.slice(2)}`);
  assert.equal(uploadsOf(PL), PL);
  assert.equal(page?.next, 'P2');
  const [older, short, stream] = page?.items ?? [];
  assert.equal(older.externalId, 'yt:video:ddddddddddd', 'the same id the feed gives, so a video is never in the library twice');
  assert.equal(older.url, 'https://www.youtube.com/watch?v=ddddddddddd');
  assert.equal(older.summary, '<p>Line one<br>Line two</p>');
  assert.equal(older.duration, 754);
  assert.deepEqual([short.videoKind, short.leaveOut, short.url], ['Short', true, 'https://www.youtube.com/shorts/eeeeeeeeeee'], 'a minute or less, from the API, is a Short');
  assert.equal(stream.videoKind, 'Live', 'a short live stream is still a live stream');
  assert.equal(fromList({ ...older, id: 'eeeeeeeeeee', title: 'x', duration: 30, kind: null, description: null, publishedAt: 0, image: null, channel: null }, 'separate').ownType, 'Short');
  assert.deepEqual((await platform.older?.(UC, 'P2'))?.items, []);
  answers['/api/svc/youtube/list'] = () => json({ error: 'over_limit', resetsAt: Date.now() + 3600_000 }, 503);
  await assert.rejects(platform.older?.(UC, 'P2') ?? Promise.reject(new Error('no part')), (e) => /** @type {any} */ (e).code === 'over_limit' && /used up until/.test(/** @type {any} */ (e).reason));
});

test('3.10.6: the player is framed from youtube-nocookie.com or youtube.com, with the options it was given', () => {
  const plain = new URL(embedUrl({ host: 'https://www.youtube-nocookie.com', id: 'M7lc1UVf-VE', origin: 'https://seymourfeeds.com' }));
  assert.equal(plain.origin + plain.pathname, 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE');
  assert.deepEqual(Object.fromEntries(plain.searchParams), { enablejsapi: '1', playsinline: '1', rel: '0', iv_load_policy: '3', origin: 'https://seymourfeeds.com' });
  const all = new URL(embedUrl({ host: 'https://www.youtube.com', id: 'M7lc1UVf-VE', origin: 'https://seymourfeeds.com', start: 61.7, autoplay: true, captions: true, mute: true }));
  assert.equal(all.origin, 'https://www.youtube.com');
  assert.deepEqual([all.searchParams.get('start'), all.searchParams.get('autoplay'), all.searchParams.get('cc_load_policy'), all.searchParams.get('cc_lang_pref'), all.searchParams.get('mute')], ['61', '1', '1', 'en', '1']);
});

test('3.10.7: sponsor segments are asked by a 4-character hash prefix, this video\'s picked out, joined and skipped once each', async () => {
  const id = 'M7lc1UVf-VE';
  const prefix = createHash('sha256').update(id).digest('hex').slice(0, 4);
  assert.equal(await hashPrefix(id), prefix);
  const answer = [
    { videoID: 'someoneElse', segments: [{ segment: [1, 9], category: 'sponsor', actionType: 'skip' }] },
    { videoID: id, segments: [
      { segment: [60, 75.5], category: 'sponsor', actionType: 'skip' }, { segment: [74, 90], category: 'sponsor', actionType: 'skip' },
      { segment: [10, 20], category: 'selfpromo', actionType: 'skip' }, { segment: [200, 200.4], category: 'sponsor', actionType: 'skip' },
      { segment: [300, 330], category: 'sponsor', actionType: 'mute' }, { segment: [400, 430], category: 'sponsor', actionType: 'skip' },
    ] },
  ];
  const segments = segmentsFor(answer, id).filter((s) => s.category === 'sponsor');
  assert.deepEqual(segments, [{ start: 60, end: 90, category: 'sponsor' }, { start: 400, end: 430, category: 'sponsor' }]);
  const done = new Set();
  assert.equal(skipFrom(segments, 30, done), null);
  assert.equal(skipFrom(segments, 61, done), 90);
  assert.equal(skipFrom(segments, 62, done), null, 'once: seeking back into it plays it');
  assert.equal(skipFrom(segments, 410, done), 430);
  answers['/api/svc/sponsorblock/segments'] = (u) => json(u.searchParams.get('prefix') === prefix ? answer : []);
  assert.deepEqual((await sponsorSegments(id)).filter((s) => s.category === 'sponsor'), segments);
  const call = new URL(asked.find((a) => a.includes('sponsorblock')) ?? '');
  assert.equal(call.origin, 'https://seymourfeeds.com', 'through the relay, never straight to SponsorBlock');
  assert.equal(call.pathname, '/api/svc/sponsorblock/segments');
  assert.equal(call.searchParams.get('prefix'), prefix);
  assert.ok(!asked.some((a) => a.includes(id)), 'the video\'s id never leaves the device');
  assert.deepEqual(await sponsorSegments('nothingHere'), [], 'none marked');
  answers['/api/svc/sponsorblock/segments'] = () => json({ error: 'unavailable' }, 502);
  assert.deepEqual(await sponsorSegments('notAnswered'), [], 'the relay failing plays the video without skipping');
  answers['/api/svc/sponsorblock/segments'] = () => json(answer);
  const before = asked.length;
  await sponsorSegments('notAnswered');
  assert.equal(asked.length, before + 1, 'and it asks again next time');
});

test('3.10.11: SponsorBlock\'s other categories come too, each kept apart; each is skipped, shown or ignored as set, and nothing with SponsorBlock off', () => {
  const id = 'aaaaaaaaaaa';
  const answer = [{ videoID: id, segments: [
    { segment: [10, 20], category: 'selfpromo', actionType: 'skip' }, { segment: [15, 25], category: 'sponsor', actionType: 'skip' },
    { segment: [18, 30], category: 'selfpromo', actionType: 'skip' }, { segment: [40, 45], category: 'music_offtopic', actionType: 'skip' },
    { segment: [50, 55], category: 'poi_highlight', actionType: 'poi' }, { segment: [60, 70], category: 'outro', actionType: 'skip' },
  ] }];
  assert.deepEqual(segmentsFor(answer, id), [{ start: 10, end: 30, category: 'selfpromo' }, { start: 15, end: 25, category: 'sponsor' }, { start: 60, end: 70, category: 'outro' }],
    'same-category overlaps join; categories Seymour doesn\'t ask for are left out');
  const set = (/** @type {Record<string, unknown>} */ v) => (/** @type {string} */ k) => v[k];
  assert.equal(treatment('sponsor', set({})), 'skip');
  assert.equal(treatment('selfpromo', set({ youtube_sb_selfpromo: 'show' })), 'show');
  assert.equal(treatment('outro', set({ youtube_sb_outro: 'skip' })), 'skip');
  assert.equal(treatment('filler', set({})), 'ignore');
  assert.equal(treatment('sponsor', set({ youtube_sponsorblock: false })), 'ignore');
  assert.equal(treatment('outro', set({ youtube_sponsorblock: false, youtube_sb_outro: 'skip' })), 'ignore');
});

test('3.10.12: chapters from a description, held to YouTube\'s own rules: from 0:00, three or more, each later and at least 10 seconds long', () => {
  const html = describe('Today: a load test, see 3:10 for the crack.\n0:00 Intro\n0:12 - The load test\n1:05 | What broke & why\n12:01:02 Q&amp;A? no\nThanks!');
  assert.equal(textOf('<p>a<br>b &amp; c &#39;d&#39;</p><p>e</p>').trim(), "a\nb & c 'd'\ne");
  assert.deepEqual(chaptersOf(describe('0:00 Intro\n0:12 - The load test\n1:05 | What broke & why\nThanks!')), [{ start: 0, title: 'Intro' }, { start: 12, title: 'The load test' }, { start: 65, title: 'What broke & why' }]);
  assert.deepEqual(chaptersOf(html, 3600).map((c) => c.start), [0, 12, 65], 'a time past the video\'s end, and other lines, are left out');
  assert.deepEqual(chaptersOf(describe('(0:00) Start\n[1:00:00] Part two\n1:30:00 Part three'), 7200).map((c) => [stamp(c.start), c.title]), [['0:00', 'Start'], ['1:00:00', 'Part two'], ['1:30:00', 'Part three']]);
  assert.deepEqual(chaptersOf(describe('0:00 Intro\n0:12 Two')), [], 'fewer than three');
  assert.deepEqual(chaptersOf(describe('0:05 Late start\n1:00 Two\n2:00 Three')), [], 'not from 0:00');
  assert.deepEqual(chaptersOf(describe('0:00 Intro\n0:05 Too soon\n2:00 Three')), [], 'one under 10 seconds');
  assert.deepEqual(chaptersOf(describe('Mentioned at 4:12 and 9:30.')), [], 'times in a sentence aren\'t chapters');
  assert.deepEqual(chaptersOf(null), []);
  const list = chaptersOf(describe('0:00 A\n0:20 B\n0:40 C'));
  assert.deepEqual([chapterAt(list, 0), chapterAt(list, 19), chapterAt(list, 20), chapterAt(list, 99)], [0, 0, 1, 2]);
});

test('3.10.8: DeArrow\'s title and thumbnail when votes allow, asked by hash prefix; "keep the original" and voted-down ones are passed over', async () => {
  const id = 'aaaaaaaaaaa';
  const answer = {
    [id]: { titles: [{ title: 'How >NASA tests a bridge', original: false, votes: 3, locked: false }, { title: 'Second best', votes: 9 }], thumbnails: [{ timestamp: 123.4, original: false, votes: 0 }], randomTime: 0.5, videoDuration: 600 },
    bbbbbbbbbbb: { titles: [{ title: 'Downvoted', votes: -1, locked: false }], thumbnails: [{ original: true, votes: 5 }] },
    ccccccccccc: { titles: [{ title: 'Locked in', votes: -2, locked: true }], thumbnails: [] },
  };
  assert.deepEqual(brandingFor(answer, id), { title: 'How NASA tests a bridge', thumbnail: 'https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=aaaaaaaaaaa&time=123.4' });
  assert.deepEqual(brandingFor(answer, 'bbbbbbbbbbb'), { title: null, thumbnail: null });
  assert.deepEqual(brandingFor(answer, 'ccccccccccc'), { title: 'Locked in', thumbnail: null });
  assert.deepEqual(brandingFor(answer, 'nothing'), { title: null, thumbnail: null });
  const prefix = await hashPrefix(id);
  const other = await hashPrefix('ccccccccccc');
  answers['/api/svc/dearrow/branding'] = (u) => json(Object.fromEntries((u.searchParams.get('prefixes') ?? '').split(',').map((p) => [p, p === prefix || p === other ? answer : {}])));
  // Two videos showing at once go in one question to the relay.
  const [a, c] = await Promise.all([branding(id), branding('ccccccccccc')]);
  assert.equal(a.title, 'How NASA tests a bridge');
  assert.equal(c.title, 'Locked in');
  const calls = asked.filter((x) => x.includes('/api/svc/dearrow/branding'));
  assert.equal(calls.length, 1, calls.join(', '));
  assert.deepEqual(new URL(calls[0]).searchParams.get('prefixes')?.split(',').sort(), [prefix, other].sort());
  assert.ok(!asked.some((x) => x.includes('ajay.app')), 'never straight to DeArrow');
  assert.ok(!asked.some((x) => x.includes(id) || x.includes('ccccccccccc')));
});

test('3.10.6: the YouTube section holds its settings with this slice\'s defaults', () => {
  assert.deepEqual(moduleSections(), ['podcasts', 'youtube']);
  const mine = moduleSettings().filter((d) => d.section === 'youtube');
  assert.deepEqual(mine, settings.filter((d) => d.section === 'youtube'));
  // YouTube's data on or off is in Connections (0.11.1), on by default; SponsorBlock and DeArrow keep their switches here.
  assert.deepEqual(settings.filter((d) => d.section !== 'youtube').map((d) => [d.key, d.section, d.fallback]), [['youtube_data', 'connections', true]]);
  assert.deepEqual(Object.fromEntries(mine.map((d) => [d.key, d.fallback])), {
    youtube_privacy: true, youtube_start_immediately: true, youtube_player_size: 'medium', youtube_captions: false, youtube_mute: false,
    youtube_mark_read_played: true, youtube_shorts: 'hide', youtube_sponsorblock: true, youtube_dearrow: true,
    // 3.10.11: what to do with SponsorBlock's other categories; with SponsorBlock off, each is Ignore.
    youtube_sb_selfpromo: 'show', youtube_sb_interaction: 'show', youtube_sb_intro: 'ignore', youtube_sb_outro: 'ignore', youtube_sb_preview: 'ignore', youtube_sb_filler: 'ignore',
  });
  assert.ok(mine.filter((d) => d.key.startsWith('youtube_sb_')).every((d) => d.yields?.to === 'youtube_sponsorblock' && d.yields.when === false && d.yields.value === 'ignore'));
  for (const d of mine) for (const o of d.options ?? []) assert.ok(moduleWords()[`settings.${d.key}.${o}`], `${d.key}.${o} has words`);
});

test('a video\'s row carries its kind; a Short listed apart is its own type, Shorts; lengths are set later', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  const feed = { o: 'put', t: 'Feeds', k: 'yt', v: { FeedType: 'Video', Name: 'Veritasium', FeedURL: channelFeed(UC), FeedFormat: 'Atom', Platform: 'YouTube', PlatformID: UC, Status: 'Active', CreatedAt: 1 } };
  const vid = (k, n, more = {}) => ({ o: 'put', t: 'Items', k, v: { FeedID: 'yt', Name: `Video ${n}`, PublishedAt: 1000 + n, 'ItemBodies.ExternalID': `yt:video:${k}`, 'ItemBodies.ItemURL': `https://www.youtube.com/watch?v=${k}`, CreatedAt: 1, ...more } });
  ops.change('r1', [feed, vid('aaaaaaaaaaa', 1, { DurationSeconds: 245 }), vid('bbbbbbbbbbb', 2, { VideoKind: 'Short', ContentType: 'Short' }), vid('ccccccccccc', 3, { VideoKind: 'Premiere' })]);
  const videos = ops.query('items.type', { type: 'Video' });
  assert.deepEqual(videos.map((r) => [r.key, r.type, r.videoKind, r.duration]), [['ccccccccccc', 'Video', 'Premiere', null], ['aaaaaaaaaaa', 'Video', null, 245]]);
  assert.deepEqual(ops.query('items.type', { type: 'Short' }).map((r) => [r.key, r.videoKind]), [['bbbbbbbbbbb', 'Short']]);
  assert.ok(ops.query('totals.sidebar').some((r) => r.kind === 'type' && r.key === 'Short' && r.unread === 1), 'Shorts have their own entry and count');
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'ccccccccccc', v: { DurationSeconds: 900 } }]);
  assert.equal(ops.query('items.one', { key: 'ccccccccccc' }).duration, 900);
  const f = ops.query('feeds.one', { key: 'yt' });
  assert.deepEqual([f.platform, f.platformId, f.olderCursor, f.olderFetchedAt], ['YouTube', UC, null, null]);
  assert.equal(platformIdOf(f.url), UC);
  db.close();
});
