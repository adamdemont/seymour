// The Podcasts module on its own, with only the core (docs/modules/3.5-podcasts.md):
// detection and its reasons ahead of Blogs (3.5), what it reads from a feed beyond the
// core (transcripts and chapters, 3.5.1), transcripts in every format, chapters, the
// measurement services privacy-enhanced mode leaves out (3.5.3), a podcast's own playback
// (3.5.5), directory answers (3.5.2), and its queries against the real schema (3.5.4).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, moduleSettings, moduleSections, searchSources, refineItems } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import { QUERIES } from '../../core/queries.js';
import { openLibrary } from '../../db/testing.js';
import { LibraryOps } from '../../workers/library-ops.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import podcasts from './module.js';
import refine from './refine.js';
import { readTranscript, toStored, fromStored } from './transcript.js';
import { readChapters } from './chapters.js';
import { skipMeasurement } from './prefixes.js';
import { ownOptions, withOwn, playOptions } from './options.js';
import { fromApple, fromPodcastIndex } from './results.js';
import settings from './settings.js';

resetModules();
registerModule(blogs);
registerModule(podcasts);
setCatalog('en-US', { ...en, ...moduleWords() });

const rss = (items, ns = '') => `<?xml version="1.0"?><rss version="2.0" ${ns}><channel><title>The Plant Hour</title><link>https://plants.example/</link>${items}</channel></rss>`;
const episode = (n, extra = '') => `<item><title>Episode ${n}</title><guid>ep${n}</guid><link>https://plants.example/${n}</link><enclosure url="https://cdn.plants.example/${n}.mp3" type="audio/mpeg" length="1000"/>${extra}</item>`;
const post = (n) => `<item><title>Post ${n}</title><guid>p${n}</guid><link>https://plants.example/p/${n}</link><description>Words</description></item>`;
const ITUNES = 'xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0"';

test('3.5: audio in the items makes it a podcast, ahead of Blogs, with the reason in plain words', () => {
  const all = parseFeed(rss(Array.from({ length: 20 }, (_, i) => episode(i)).join('')));
  assert.deepEqual(detectType({ url: 'https://plants.example/feed', feed: all }), { type: 'Podcasts', itemType: 'Episode', reason: 'Audio files in 20 of 20 items' });
  const tagged = parseFeed(rss([episode(1), post(2), post(3), post(4)].join(''), ITUNES));
  assert.equal(detectType({ url: 'x', feed: tagged }).reason, 'Podcast tags (iTunes or Podcasting 2.0), with an audio file in 1 of 4 items');
  // A blog with one episode in ten stays a blog: that episode still plays, as an Episode (0.4.6).
  const blog = parseFeed(rss([episode(1), ...Array.from({ length: 9 }, (_, i) => post(i))].join('')));
  assert.equal(detectType({ url: 'x', feed: blog }).type, 'Blogs');
  // A podcast with no episodes yet is known by its tags.
  assert.equal(detectType({ url: 'x', feed: parseFeed(rss('', ITUNES)) }).type, 'Podcasts');
  // An enclosure with no type counts when its file is audio.
  const untyped = parseFeed(rss('<item><title>E</title><guid>e</guid><enclosure url="https://cdn.example/e.m4a?x=1"/></item>'));
  assert.equal(detectType({ url: 'x', feed: untyped }).type, 'Podcasts');
  assert.equal(itemType('Episode')?.later, 'items.listenLater');
});

test('3.5.1, 3.5.4: the transcript and chapters a feed offers are read from the item, timed transcripts first', async () => {
  const feed = parseFeed(rss(episode(1, `
    <podcast:transcript url="https://plants.example/1.txt" type="text/plain"/>
    <podcast:transcript url="/1.vtt" type="text/vtt"/>
    <podcast:chapters url="https://plants.example/1.json" type="application/json+chapters"/>
    <itunes:episodeType>full</itunes:episodeType>`), ITUNES));
  const [it] = feed.items;
  assert.ok(it.extra['podcast:transcript'] && !it.extra['itunes:duration']);
  assert.deepEqual(refine(it), { transcriptUrl: 'https://plants.example/1.vtt', chaptersUrl: 'https://plants.example/1.json' });
  await refineItems(feed.items, feed);
  assert.equal(feed.items[0].transcriptUrl, 'https://plants.example/1.vtt');
  assert.deepEqual(refine({ ...it, extra: {} }), {});
});

test('3.5.1: transcripts in every format become parts with their times, kept as text search reads', () => {
  const vtt = `WEBVTT

1
00:00:00.000 --> 00:00:04.000
<v Ada>Welcome to the &amp; plant hour.

00:00:04.000 --> 00:00:08.500
<v Ada>Today: pitchers.

00:00:40.000 --> 00:00:44.000
<v Ben>Thanks, Ada.
`;
  const parts = readTranscript(vtt, 'text/vtt');
  assert.deepEqual(parts, [{ at: 0, who: 'Ada', text: 'Welcome to the & plant hour. Today: pitchers.' }, { at: 40, who: 'Ben', text: 'Thanks, Ada.' }]);
  const kept = toStored(parts);
  assert.equal(kept, '[0:00] Ada: Welcome to the & plant hour. Today: pitchers.\n[0:40] Ben: Thanks, Ada.');
  assert.deepEqual(fromStored(kept).map((p) => p.at), [0, 40]);
  const srt = '1\n00:01:02,500 --> 00:01:04,000\nHello\n\n2\n01:00:00,000 --> 01:00:02,000\nAn hour in';
  assert.deepEqual(readTranscript(srt, 'application/x-subrip').map((p) => p.at), [62.5, 3600]);
  assert.equal(toStored(readTranscript(srt)).split('\n')[1], '[1:00:00] An hour in');
  const json = JSON.stringify({ version: '1.0.0', segments: [{ speaker: 'Ada', startTime: 1.5, endTime: 3, body: 'Hi' }, { speaker: 'Ada', startTime: 3, body: 'there' }] });
  assert.deepEqual(readTranscript(json, 'application/json'), [{ at: 1.5, who: 'Ada', text: 'Hi there' }]);
  assert.deepEqual(readTranscript('<html><body><p>One &mdash; <b>two</b></p><script>x()</script><p>Three</p></body></html>', 'text/html').map((p) => p.text), ['One — two', 'Three']);
  assert.deepEqual(readTranscript('First.\n\nSecond.', 'text/plain').map((p) => [p.at, p.text]), [[null, 'First.'], [null, 'Second.']]);
});

test('3.5.4: chapters from a Podcasting 2.0 file, in order, leaving out what isn\'t for the contents', () => {
  const list = readChapters({ version: '1.2.0', chapters: [{ startTime: 300, title: 'Pitchers' }, { startTime: 0, title: ' Intro ', img: 'https://x/1.jpg' }, { startTime: 120, title: 'Ad', toc: false }, { startTime: 'x' }, { startTime: 900 }] });
  assert.deepEqual(list.map((c) => [c.start, c.title]), [[0, 'Intro'], [300, 'Pitchers'], [900, '3']]);
  assert.equal(list[0].image, 'https://x/1.jpg');
  assert.deepEqual(readChapters(null), []);
});

test('3.5.3: privacy-enhanced mode goes straight to the host past measurement services, and leaves other addresses alone', () => {
  const cases = [
    ['https://dts.podtrac.com/redirect.mp3/traffic.megaphone.fm/ABC123.mp3?updated=1', 'https://traffic.megaphone.fm/ABC123.mp3?updated=1'],
    ['https://www.podtrac.com/pts/redirect.mp3/chtbl.com/track/7791D/traffic.omny.fm/d/clips/a.mp3', 'https://traffic.omny.fm/d/clips/a.mp3'],
    ['https://op3.dev/e/https://cdn.example.com/ep.mp3', 'https://cdn.example.com/ep.mp3'],
    ['https://op3.dev/e,pg=abc/cdn.example.com/ep.mp3', 'https://cdn.example.com/ep.mp3'],
    ['https://pdst.fm/e/chrt.fm/track/X1/mgln.ai/e/42/claritaspod.com/measure/media.example.org/a/b.m4a', 'https://media.example.org/a/b.m4a'],
    ['https://prfx.byspotify.com/e/play.podtrac.com/npr-510289/edge1.pod.npr.org/a.mp3', 'https://edge1.pod.npr.org/a.mp3'],
    ['https://media.blubrry.com/plants/content.blubrry.com/plants/ep1.mp3', 'https://content.blubrry.com/plants/ep1.mp3'],
    // Not a prefix, or nothing that looks like a host after it: unchanged.
    ['https://media.blubrry.com/plants/ep1.mp3', 'https://media.blubrry.com/plants/ep1.mp3'],
    ['https://cdn.plants.example/1.mp3', 'https://cdn.plants.example/1.mp3'],
    ['https://pdst.fm/e/', 'https://pdst.fm/e/'],
  ];
  for (const [from, to] of cases) assert.equal(skipMeasurement(from), to, from);
});

test('3.5.5: a podcast\'s own playback is only what\'s set; the rest follows Playback', () => {
  assert.deepEqual(ownOptions('{"speed":150,"skipStart":30,"skipEnd":-4,"playNext":false,"other":1}'), { speed: 150, skipStart: 30, playNext: false });
  assert.deepEqual(ownOptions('not json'), {});
  assert.deepEqual(ownOptions({ speed: 900 }), {});
  assert.equal(withOwn(null, { speed: 125 }), '{"speed":125}');
  assert.equal(withOwn('{"speed":125}', { speed: undefined }), null);
  assert.equal(withOwn('{"speed":125}', { skipEnd: 20 }), '{"speed":125,"skipEnd":20}');
  const values = { podcasts_start_immediately: false, podcasts_player_size: 'small' };
  const get = (/** @type {string} */ k) => /** @type {any} */ (values)[k];
  assert.deepEqual(playOptions({ playbackOptions: '{"skipStart":15,"playNext":true}' }, get), { skipStart: 15, skipEnd: 0, playNext: true, autoplay: false, size: 'small' });
  assert.deepEqual(playOptions({}, () => undefined), { skipStart: 0, skipEnd: 0, autoplay: true, size: 'large' });
});

test('3.5.2: directory answers become results with their feeds, each once; Podcast Index needs its key', () => {
  const apple = fromApple({ resultCount: 3, results: [
    { collectionName: 'The Plant Hour', artistName: 'Ada', feedUrl: 'https://plants.example/feed.xml', artworkUrl600: 'https://a/600.jpg', trackCount: 214 },
    { collectionName: 'No feed here', artistName: 'B' },
    { collectionName: 'The Plant Hour again', feedUrl: 'https://plants.example/feed.xml' },
  ] });
  assert.deepEqual(apple, [{ name: 'The Plant Hour', by: 'Ada', feedUrl: 'https://plants.example/feed.xml', image: 'https://a/600.jpg', count: 214 }]);
  assert.deepEqual(fromPodcastIndex({ feeds: [{ title: 'Pitchers', author: null, url: 'https://p.example/rss', image: 'javascript:alert(1)', episodeCount: 3 }] }),
    [{ name: 'Pitchers', by: null, feedUrl: 'https://p.example/rss', image: null, count: 3 }]);
  const sources = searchSources();
  // Each source is shown only while its service is usable (Connections, 0.11): Apple's too, since it can be switched off.
  assert.deepEqual(sources.map((s) => [s.id, s.service ?? null, s.label()]), [['applePodcasts', 'applePodcasts', 'Apple Podcasts'], ['podcastIndex', 'podcastIndex', 'Podcast Index']]);
  // Raw answers from Podcast Index (a device asking it with your own key) read the same way.
  assert.deepEqual(fromPodcastIndex({ feeds: [{ title: 'Ferns', ownerName: 'Fern Society', url: 'https://f.example/rss', artwork: 'https://f.example/a.jpg', image: 'https://f.example/b.jpg', episodeCount: 9 }] }),
    [{ name: 'Ferns', by: 'Fern Society', feedUrl: 'https://f.example/rss', image: 'https://f.example/a.jpg', count: 9 }]);
});

// Privacy-enhanced mode is Off until the owner decides (docs/modules/3.5-podcasts.md).
test('its settings have the Requirements\' defaults, in its own section', () => {
  assert.deepEqual(moduleSections(), ['podcasts']);
  assert.deepEqual(Object.fromEntries(settings.map((d) => [d.key, d.fallback])), {
    podcasts_privacy: false, podcasts_start_immediately: true, podcasts_player_size: 'large', podcasts_mark_read_played: true,
    podcasts_download_format: 'published', podcasts_sleep_timer: 'off', podcasts_chapters: 'show',
    podcasts_apple_search: true, podcasts_index_search: true,
  });
  // Its two search services are switched on and off in Connections (0.11.1); the rest are its own section's.
  assert.deepEqual(moduleSettings().filter((d) => d.section !== 'podcasts').map((d) => [d.key, d.section]), [['podcasts_apple_search', 'connections'], ['podcasts_index_search', 'connections']]);
});

test('3.5.4: Up Next lists in UpNext.Position order, syncs as link rows switched on and off, and leaves the Trash out', async () => {
  assert.ok(QUERIES['podcasts.upNext'], 'the manifest added its query');
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  const feed = { o: 'put', t: 'Feeds', k: 'f1', v: { FeedType: 'Podcasts', Name: 'The Plant Hour', FeedURL: 'https://plants.example/feed.xml', FeedFormat: 'RSS', Status: 'Active', CreatedAt: 1 } };
  const ep = (k, n) => ({ o: 'put', t: 'Items', k, v: { FeedID: 'f1', Name: `Episode ${n}`, PublishedAt: 1000 + n, 'ItemBodies.ExternalID': k, 'ItemBodies.MediaURL': `https://cdn.example/${n}.mp3`, CreatedAt: 1 } });
  const queued = (k, p) => [{ o: 'put', t: 'UpNext', k, v: { CreatedAt: 1, Position: p } }, { o: 'set', t: 'UpNext', k, v: { present: true } }, { o: 'set', t: 'UpNext', k, v: { Position: p } }];
  ops.change('r1', [feed, ep('e1', 1), ep('e2', 2), ep('e3', 3), ...queued('e1', 'm'), ...queued('e2', 'c'), ...queued('e3', 'x')]);
  const order = () => ops.query('podcasts.upNext').map((r) => r.key);
  assert.deepEqual(order(), ['e2', 'e1', 'e3']);
  assert.equal(ops.query('podcasts.upNext')[0].type, 'Episode');
  ops.change('r2', [{ o: 'set', t: 'UpNext', k: 'e2', v: { present: false } }]);
  assert.deepEqual(order(), ['e1', 'e3']);
  ops.change('r3', [...queued('e2', 'z')]);
  assert.deepEqual(order(), ['e1', 'e3', 'e2'], 'back in, at its new place');
  ops.change('r4', [{ o: 'set', t: 'Items', k: 'e3', v: { TrashedAt: 5 } }]);
  assert.deepEqual(order(), ['e1', 'e2']);
  const outbox = db.selectValues("SELECT Change FROM SyncOutbox WHERE Change LIKE '%UpNext%'").map((c) => JSON.parse(c));
  assert.ok(outbox.length >= 9 && outbox.every((c) => c.t === 'UpNext'));
  ops.close(); db.close();
});
