// The YouTube routes (3.10.2 to 3.10.4): Seymour's key is added to every call and never
// reaches the page; /api/config says whether it's set; each device has 30 a minute across
// the three routes; answers are cut to what the app keeps and cached; a used-up day says
// when it starts again and stops asking YouTube until then. YouTube itself is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { YOUTUBE, isoSeconds, kindOf, shapeOf, nextPacificMidnight, forgetQuota } from '../src/youtube.js';

const O = 'https://seymourfeeds.com';
const KEY = { YOUTUBE_API_KEY: 'yt-secret-key' };
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const UC = 'UCHnyfMqiRRG1u-2MsSQLbXA';

/** @type {{ url: URL }[]} */ let seen;
/** @type {(url: URL) => Response | undefined} */ let override;

const video = (id, { duration = 'PT4M5S', live } = {}) => ({
  id, contentDetails: { duration }, ...(live ? { liveStreamingDetails: live } : {}),
  snippet: { title: `Video ${id.slice(0, 1)}`, description: 'What it is.', publishedAt: '2026-10-01T12:00:00Z', channelTitle: 'Veritasium', thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } } },
});
const playlistItem = (id, title, at = '2026-10-01T12:00:00Z') => ({
  snippet: { title, description: `About ${title}.\nhttps://example.com/more`, publishedAt: '2026-10-30T00:00:00Z', channelTitle: 'Veritasium', videoOwnerChannelTitle: 'Veritasium',
    thumbnails: { default: { url: `https://i.ytimg.com/vi/${id}/default.jpg` }, high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } }, resourceId: { videoId: id } },
  contentDetails: { videoId: id, videoPublishedAt: at },
});

beforeEach(() => {
  seen = [];
  override = () => undefined;
  forgetQuota();
  delete globalThis.caches;
  globalThis.fetch = async (raw) => {
    const url = new URL(String(raw));
    seen.push({ url });
    const custom = override(url);
    if (custom) return custom;
    const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.pathname.endsWith('/channels')) {
      const handle = url.searchParams.get('forHandle');
      if (handle?.toLowerCase() === '@veritasium' || url.searchParams.get('forUsername') === '1veritasium') return json({ items: [{ id: UC, snippet: { title: 'Veritasium', thumbnails: { high: { url: 'https://yt3.example/v.jpg' } } } }] });
      return json({ pageInfo: { totalResults: 0 } });
    }
    if (url.pathname.endsWith('/playlistItems')) {
      if (url.searchParams.get('pageToken') === 'P2') return json({ items: [playlistItem('ccccccccccc', 'Third')], pageInfo: { totalResults: 3 } });
      return json({ nextPageToken: 'P2', pageInfo: { totalResults: 3 }, items: [playlistItem('aaaaaaaaaaa', 'First'), playlistItem('bbbbbbbbbbb', 'Gone'), playlistItem('ddddddddddd', 'Premiere soon')] });
    }
    if (url.pathname.endsWith('/videos')) {
      const ids = url.searchParams.get('id').split(',');
      if (url.searchParams.get('part') === 'snippet') return json({ items: ids[0] === 'zzzzzzzzzzz' ? [] : [{ id: ids[0], snippet: { channelId: UC, channelTitle: 'Veritasium' } }] });
      const all = {
        aaaaaaaaaaa: video('aaaaaaaaaaa'), ccccccccccc: video('ccccccccccc', { duration: 'PT1H2M3S' }),
        ddddddddddd: video('ddddddddddd', { duration: 'PT15M', live: { scheduledStartTime: '2026-11-04T00:00:00Z' } }),
        eeeeeeeeeee: video('eeeeeeeeeee', { duration: 'P0D', live: { actualStartTime: '2026-11-03T00:00:00Z' } }),
        fffffffffff: video('fffffffffff', { duration: 'PT2H', live: { actualStartTime: '2026-11-01T00:00:00Z', actualEndTime: '2026-11-01T02:00:00Z' } }),
      };
      return json({ items: ids.map((id) => all[id]).filter(Boolean) });
    }
    return new Response('{}', { status: 404 });
  };
});

const ask = (path, { env = { ...base, ...KEY }, headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' }, method = 'GET', ctx = { waitUntil() {} } } = {}) =>
  worker.fetch(new Request(`${O}/api/svc/youtube/${path}`, { method, headers }), env, ctx);

test('a handle, an old username or a video finds its channel for 1 unit, with Seymour\'s key added and never passed back', async () => {
  const res = await ask('channel?handle=%40veritasium');
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { channelId: UC, title: 'Veritasium', image: 'https://yt3.example/v.jpg' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url.origin + seen[0].url.pathname, `${YOUTUBE.api}/channels`);
  assert.equal(seen[0].url.searchParams.get('key'), 'yt-secret-key');
  assert.equal(seen[0].url.searchParams.get('forHandle'), '@veritasium');
  assert.ok(!text.includes('yt-secret') && ![...res.headers].join().includes('yt-secret'), 'the key never reaches the page');
  assert.equal(res.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  assert.equal((await (await ask('channel?user=1veritasium')).json()).channelId, UC);
  const byVideo = await (await ask('channel?video=M7lc1UVf-VE')).json();
  assert.deepEqual(byVideo, { channelId: UC, title: 'Veritasium', image: null });
  assert.equal(seen.at(-1).url.searchParams.get('part'), 'snippet');
  // Nothing there, and nonsense, say so without asking twice.
  const none = await ask('channel?handle=%40nobody-here');
  assert.equal(none.status, 404);
  assert.equal((await none.json()).error, 'not_found');
  assert.equal((await ask('channel?video=zzzzzzzzzzz')).status, 404);
  const before = seen.length;
  assert.equal((await ask('channel?handle=%40no%20spaces')).status, 400);
  assert.equal((await ask('channel?video=short')).status, 400);
  assert.equal((await ask('channel')).status, 400);
  assert.equal(seen.length, before);
});

test('a page of uploads brings each video with its length, live or premiere, leaving out private and deleted ones', async () => {
  const res = await ask(`list?playlist=UU${UC.slice(2)}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.next, 'P2');
  assert.equal(body.total, 3);
  assert.deepEqual(body.videos.map((v) => [v.id, v.duration, v.kind]), [['aaaaaaaaaaa', 245, null], ['ddddddddddd', 900, 'Premiere']]);
  assert.deepEqual(body.videos[0], {
    id: 'aaaaaaaaaaa', title: 'First', description: 'About First.\nhttps://example.com/more', publishedAt: Date.parse('2026-10-01T12:00:00Z'),
    image: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', channel: 'Veritasium', duration: 245, kind: null,
  });
  const [items, lengths] = seen.map((s) => s.url);
  assert.equal(items.searchParams.get('maxResults'), '50');
  assert.equal(items.searchParams.get('playlistId'), `UU${UC.slice(2)}`);
  assert.equal(lengths.searchParams.get('part'), 'contentDetails,liveStreamingDetails,player');
  const two = await (await ask(`list?playlist=UU${UC.slice(2)}&page=P2`)).json();
  assert.deepEqual(two.videos.map((v) => [v.id, v.duration]), [['ccccccccccc', 3723]]);
  assert.equal(two.next, null);
  assert.equal((await ask('list?playlist=x')).status, 400);
  assert.equal((await ask('list?playlist=PLabcdefghijkl&page=no%20way')).status, 400);
});

test('lengths for up to 50 videos in one call: a stream still live has none yet, one that ended reads as Live', async () => {
  const res = await ask('videos?ids=aaaaaaaaaaa,eeeeeeeeeee,fffffffffff,ddddddddddd');
  const body = await res.json();
  assert.deepEqual(body.videos, [
    { id: 'aaaaaaaaaaa', duration: 245, kind: null },
    { id: 'ddddddddddd', duration: 900, kind: 'Premiere' },
    { id: 'eeeeeeeeeee', duration: null, kind: 'Live' },
    { id: 'fffffffffff', duration: 7200, kind: 'Live' },
  ]);
  assert.equal(seen.length, 1);
  assert.equal((await ask(`videos?ids=${Array.from({ length: 51 }, (_, i) => `v${String(i).padStart(10, '0')}`).join(',')}`)).status, 400);
  assert.equal((await ask('videos?ids=')).status, 400);
  assert.equal((await ask('videos?ids=not-an-id')).status, 400);
});

test('full: the rest of what each video is, for fetching its details again, still 1 unit; a video that\'s gone isn\'t in the answer', async () => {
  const body = await (await ask('videos?ids=aaaaaaaaaaa,bbbbbbbbbbb,ddddddddddd&full=1')).json();
  assert.deepEqual(body.videos, [
    { id: 'aaaaaaaaaaa', duration: 245, kind: null, title: 'Video a', description: 'What it is.', publishedAt: Date.parse('2026-10-01T12:00:00Z'), image: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', channel: 'Veritasium' },
    { id: 'ddddddddddd', duration: 900, kind: 'Premiere', title: 'Video d', description: 'What it is.', publishedAt: Date.parse('2026-10-01T12:00:00Z'), image: 'https://i.ytimg.com/vi/ddddddddddd/hqdefault.jpg', channel: 'Veritasium' },
  ]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url.searchParams.get('part'), 'snippet,contentDetails,liveStreamingDetails,player');
  // Without full, only what new items need, and the two aren't the same question to the cache.
  assert.equal((await ask('videos?ids=aaaaaaaaaaa')).status, 200);
  assert.equal(seen[1].url.searchParams.get('part'), 'contentDetails,liveStreamingDetails,player');
});

test('the same question is answered from the cache: a channel a day, a page six hours, the newest page 15 minutes, lengths an hour', async () => {
  const store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone() ?? null, put: async (r, res) => { store.set(r.url, res); } } };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  await ask('channel?handle=%40Veritasium', { ctx });
  await ask(`list?playlist=UU${UC.slice(2)}`, { ctx });
  await ask(`list?playlist=UU${UC.slice(2)}&page=P2`, { ctx });
  await ask('videos?ids=ccccccccccc,aaaaaaaaaaa', { ctx });
  await Promise.all(waits);
  const ages = [...store.values()].map((r) => r.headers.get('cache-control'));
  assert.deepEqual(ages, ['public, max-age=86400', 'public, max-age=900', 'public, max-age=21600', 'public, max-age=3600']);
  const calls = seen.length;
  const again = await ask('channel?handle=veritasium', { ctx });
  assert.equal(again.headers.get('x-seymour-cache'), 'hit');
  assert.equal((await again.json()).channelId, UC);
  assert.equal((await ask('videos?ids=aaaaaaaaaaa,ccccccccccc', { ctx })).headers.get('x-seymour-cache'), 'hit', 'the same ids in any order');
  assert.equal(seen.length, calls);
  assert.ok(![...store.keys()].some((k) => k.includes('yt-secret')));
});

test('a used-up day answers over_limit with midnight in California, and YouTube isn\'t asked again until then', async () => {
  override = () => new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'quotaExceeded', message: 'The request cannot be completed because you have exceeded your quota.' }] } }), { status: 403 });
  const res = await ask('videos?ids=aaaaaaaaaaa');
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error, 'over_limit');
  assert.ok(body.resetsAt > Date.now() && body.resetsAt - Date.now() <= 25 * 3600_000);
  assert.ok(!JSON.stringify(body).includes('exceeded your quota'), 'YouTube\'s own words stay at the relay');
  const calls = seen.length;
  assert.equal((await ask('channel?handle=%40veritasium')).status, 503);
  assert.equal(seen.length, calls);
  // Midnight in California: 07:00 or 08:00 UTC, whichever the clocks say that day.
  const reset = new Date(nextPacificMidnight(Date.UTC(2026, 10, 3, 15, 30)));
  assert.equal(reset.toISOString(), '2026-11-04T08:00:00.000Z');
  assert.equal(new Date(nextPacificMidnight(Date.UTC(2026, 6, 3, 15, 30))).toISOString(), '2026-07-04T07:00:00.000Z');
});

test('YouTube saying too fast is a slow-down, not the end of the day', async () => {
  override = () => new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'rateLimitExceeded' }] } }), { status: 403 });
  const res = await ask('videos?ids=aaaaaaaaaaa');
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, 'slow_down');
  override = () => undefined;
  const calls = seen.length;
  assert.equal((await ask('videos?ids=bbbbbbbbbbb')).status, 200, 'the next question still goes to YouTube');
  assert.ok(seen.length > calls);
});

test('a rejected key says not set up; YouTube failing says unavailable; without the key nothing is asked', async () => {
  override = () => new Response(JSON.stringify({ error: { errors: [{ reason: 'keyInvalid' }] } }), { status: 400 });
  const bad = await ask('videos?ids=aaaaaaaaaaa');
  assert.equal(bad.status, 503);
  assert.equal((await bad.json()).error, 'not_configured');
  override = () => new Response('<html>oops</html>', { status: 500 });
  const down = await ask('videos?ids=aaaaaaaaaaa');
  assert.equal(down.status, 502);
  assert.equal((await down.json()).error, 'unavailable');
  override = () => { throw new Error('connection reset'); };
  assert.equal((await ask('videos?ids=aaaaaaaaaaa')).status, 502);
  seen = [];
  const off = await ask('videos?ids=aaaaaaaaaaa', { env: base });
  assert.equal(off.status, 503);
  assert.equal((await off.json()).error, 'not_configured');
  assert.equal(seen.length, 0);
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), base, {})).json()).youtube, { ready: false });
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), { ...base, ...KEY }, {})).json()).youtube, { ready: true });
});

test('only Seymour\'s pages may ask, only by GET, and each device has 30 a minute across the three routes', async () => {
  assert.equal((await ask('videos?ids=aaaaaaaaaaa', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await ask('videos?ids=aaaaaaaaaaa', { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await ask('videos?ids=aaaaaaaaaaa', { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'document' } })).status, 403);
  assert.equal((await ask('videos?ids=aaaaaaaaaaa', { method: 'POST', headers: { origin: O } })).status, 405);
  assert.equal((await ask('elsewhere')).status, 404);
  assert.equal(seen.length, 0);
  const keys = [];
  const env = { ...base, ...KEY, LIMIT_SERVICE: { limit: async ({ key }) => { keys.push(key); return { success: keys.filter((k) => k === key).length <= 2 }; } } };
  assert.equal((await ask('channel?handle=%40veritasium', { env })).status, 200);
  assert.equal((await ask('videos?ids=aaaaaaaaaaa', { env })).status, 200);
  const third = await ask(`list?playlist=UU${UC.slice(2)}`, { env });
  assert.equal(third.status, 429);
  assert.deepEqual([...new Set(keys)], ['youtube:dev1']);
});

test('lengths read from ISO durations, and live or premiere from the stream\'s details', () => {
  assert.equal(isoSeconds('PT4M5S'), 245);
  assert.equal(isoSeconds('PT1H'), 3600);
  assert.equal(isoSeconds('P1DT2S'), 86402);
  assert.equal(isoSeconds('P0D'), null);
  assert.equal(isoSeconds('nonsense'), null);
  assert.equal(kindOf({ contentDetails: { duration: 'PT4M' } }), null);
  assert.equal(kindOf({ contentDetails: { duration: 'PT4M' }, liveStreamingDetails: { scheduledStartTime: 'x' } }), 'Premiere');
  assert.equal(kindOf({ contentDetails: { duration: 'P0D' }, liveStreamingDetails: { scheduledStartTime: 'x' } }), 'Live');
});

test('a Short is a tall video of three minutes or less, by the player\'s shape; a wide one never is, and no shape leaves it to the app', () => {
  const tall = { embedWidth: 203, embedHeight: 360 };
  const wide = { embedWidth: 360, embedHeight: 203 };
  assert.equal(shapeOf({ player: tall }), 'tall');
  assert.equal(shapeOf({ player: wide }), 'wide');
  assert.equal(shapeOf({ player: { embedHtml: '<iframe>' } }), null, 'no size given');
  assert.equal(kindOf({ contentDetails: { duration: 'PT2M30S' }, player: tall }), 'Short', 'two and a half minutes, tall');
  assert.equal(kindOf({ contentDetails: { duration: 'PT3M' }, player: tall }), 'Short');
  assert.equal(kindOf({ contentDetails: { duration: 'PT3M1S' }, player: tall }), null, 'past three minutes');
  assert.equal(kindOf({ contentDetails: { duration: 'PT45S' }, player: wide }), null, 'short but wide');
  assert.equal(kindOf({ contentDetails: { duration: 'PT45S' } }), null);
  assert.equal(kindOf({ contentDetails: { duration: 'P0D' }, player: tall, liveStreamingDetails: { actualStartTime: 'x' } }), 'Live', 'a tall live stream is Live');
});

test('lengths ask for the player at a small size, so each answer carries the video\'s shape when YouTube knows it', async () => {
  override = (url) => {
    if (!url.pathname.endsWith('/videos')) return undefined;
    assert.equal(url.searchParams.get('maxWidth'), '360');
    assert.equal(url.searchParams.get('maxHeight'), '360');
    const items = [
      { id: 'sssssssssss', contentDetails: { duration: 'PT2M10S' }, player: { embedHtml: '', embedWidth: 203, embedHeight: 360 } },
      { id: 'wwwwwwwwwww', contentDetails: { duration: 'PT50S' }, player: { embedHtml: '', embedWidth: 360, embedHeight: 203 } },
    ];
    return new Response(JSON.stringify({ items }), { headers: { 'content-type': 'application/json' } });
  };
  const body = await (await ask('videos?ids=sssssssssss,wwwwwwwwwww')).json();
  assert.deepEqual(body.videos, [
    { id: 'sssssssssss', duration: 130, kind: 'Short', shape: 'tall' },
    { id: 'wwwwwwwwwww', duration: 50, kind: null, shape: 'wide' },
  ]);
});

test('a channel\'s playlists for 1 unit: the empty ones left out, kept a day; a channel id is required', async () => {
  override = (url) => (url.pathname.endsWith('/playlists') ? new Response(JSON.stringify({ items: [
    { id: 'PLaaaaaaaaaaaaaa', snippet: { title: 'Star parties', thumbnails: { high: { url: 'https://i.ytimg.com/p1.jpg' } } }, contentDetails: { itemCount: 12 } },
    { id: 'PLbbbbbbbbbbbbbb', snippet: { title: 'Nothing yet' }, contentDetails: { itemCount: 0 } },
  ] }), { headers: { 'content-type': 'application/json' } }) : undefined);
  const res = await ask(`playlists?channel=${UC}`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { playlists: [{ id: 'PLaaaaaaaaaaaaaa', title: 'Star parties', count: 12, image: 'https://i.ytimg.com/p1.jpg' }] });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url.searchParams.get('channelId'), UC);
  assert.equal(seen[0].url.searchParams.get('part'), 'snippet,contentDetails');
  assert.equal((await ask('playlists?channel=nope')).status, 400);
});
