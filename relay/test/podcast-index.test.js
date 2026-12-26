// The Podcast Index route (3.5.2): Seymour's key signs every request and never reaches the
// page; /api/config says whether it's set; each device has its own allowance a minute;
// answers are cut to what Add shows and kept an hour by the words asked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../src/index.js';
import { PODCAST_INDEX, trimmed } from '../src/podcast-index.js';

const O = 'https://seymourfeeds.com';
const KEYS = { PODCASTINDEX_KEY: 'pi-key', PODCASTINDEX_SECRET: 'pi-secret' };
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

let seen;
beforeEach(() => {
  seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    return new Response(JSON.stringify({
      status: 'true', count: 2, feeds: [
        { id: 920666, title: 'The Plant Hour', url: 'https://plants.example/feed.xml', author: 'Ada', artwork: 'https://plants.example/art.jpg', episodeCount: 214, language: 'en', ownerName: 'Ada L', description: 'long words', categories: { 1: 'Science' } },
        { id: 2, title: '', url: 'https://nameless.example/feed' },
      ],
    }), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (q, { env = { ...base, ...KEYS }, headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' }, method = 'GET' } = {}) =>
  worker.fetch(new Request(`${O}/api/svc/podcastIndex/search?q=${encodeURIComponent(q)}`, { method, headers }), env, { waitUntil() {} });

test('a search is signed with Seymour\'s key and time, and the answer carries only what Add shows', async () => {
  const res = await ask('plant hour');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.feeds, [{ id: 920666, title: 'The Plant Hour', url: 'https://plants.example/feed.xml', author: 'Ada', image: 'https://plants.example/art.jpg', episodeCount: 214, language: 'en', lastUpdateTime: null }]);
  const call = seen[0];
  assert.equal(new URL(call.url).origin + new URL(call.url).pathname, PODCAST_INDEX.api);
  assert.equal(new URL(call.url).searchParams.get('q'), 'plant hour');
  const date = call.h.get('x-auth-date');
  assert.match(date, /^\d{10}$/);
  assert.equal(call.h.get('x-auth-key'), 'pi-key');
  assert.equal(call.h.get('authorization'), createHash('sha1').update(`pi-keypi-secret${date}`).digest('hex'));
  assert.match(call.h.get('user-agent'), /^Seymour\//);
  const text = JSON.stringify(body) + [...res.headers].join();
  assert.ok(!text.includes('pi-secret') && !text.includes('pi-key'), 'the key never reaches the page');
  assert.equal(res.headers.get('content-security-policy'), "default-src 'none'; sandbox");
});

test('without the key, the route says it isn\'t set up and /api/config says not ready', async () => {
  const res = await ask('plants', { env: base });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'not_configured');
  assert.equal(seen.length, 0);
  const off = await (await worker.fetch(new Request(`${O}/api/config`), base, {})).json();
  assert.deepEqual(off.podcastIndex, { ready: false });
  const on = await (await worker.fetch(new Request(`${O}/api/config`), { ...base, ...KEYS }, {})).json();
  assert.deepEqual(on.podcastIndex, { ready: true });
});

test('only Seymour\'s pages may search, only by GET, and only with words', async () => {
  assert.equal((await ask('plants', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await ask('plants', { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await ask('plants', { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'document' } })).status, 403);
  assert.equal((await ask('plants', { method: 'POST', headers: { origin: O } })).status, 405);
  assert.equal((await ask('   ')).status, 400);
  assert.equal((await worker.fetch(new Request(`${O}/api/svc/nothing`, { headers: { 'sec-fetch-site': 'same-origin' } }), { ...base, ...KEYS }, {})).status, 404);
  assert.equal(seen.length, 0);
});

test('each device has its own allowance a minute, apart from other services', async () => {
  const keys = [];
  const env = { ...base, ...KEYS, LIMIT_SERVICE: { limit: async ({ key }) => { keys.push(key); return { success: keys.filter((k) => k === key).length <= 2 }; } } };
  assert.equal((await ask('a', { env })).status, 200);
  assert.equal((await ask('b', { env })).status, 200);
  const third = await ask('c', { env });
  assert.equal(third.status, 429);
  assert.equal(third.headers.get('retry-after'), '60');
  assert.equal((await ask('d', { env, headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev2' } })).status, 200);
  assert.deepEqual([...new Set(keys)], ['podcastIndex:dev1', 'podcastIndex:dev2']);
});

test('the same words are answered from the cache for an hour', async () => {
  const store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone() ?? null, put: async (r, res) => { store.set(r.url, res); } } };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const env = { ...base, ...KEYS };
  const one = await worker.fetch(new Request(`${O}/api/svc/podcastIndex/search?q=Plant%20Hour`, { headers: { 'sec-fetch-site': 'same-origin' } }), env, ctx);
  await Promise.all(waits);
  assert.equal(one.status, 200);
  const [stored] = [...store.values()];
  assert.equal(stored.headers.get('cache-control'), `public, max-age=${PODCAST_INDEX.cacheSeconds}`);
  const two = await worker.fetch(new Request(`${O}/api/svc/podcastIndex/search?q=plant%20hour`, { headers: { 'sec-fetch-site': 'same-origin' } }), env, ctx);
  assert.equal(two.headers.get('x-seymour-cache'), 'hit');
  assert.equal((await two.json()).feeds[0].title, 'The Plant Hour');
  assert.equal(seen.length, 1, 'one request to Podcast Index for both');
  delete globalThis.caches;
});

test('a failing Podcast Index is reported as unavailable, never passed through', async () => {
  globalThis.fetch = async () => new Response('<html>down</html>', { status: 500 });
  const res = await ask('plants');
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'unavailable');
  assert.deepEqual(trimmed(null), { feeds: [] });
});

test('a person and a topic ask their own address, cut the same way; anything else is refused', async () => {
  globalThis.fetch = async (url) => { seen.push({ url: String(url) }); return new Response(JSON.stringify({ items: [{ id: 5, title: 'Guest spot', feedUrl: 'https://show.example/feed.xml', feedTitle: 'The Show', datePublished: 1700000000, duration: 1800, enclosureUrl: 'https://show.example/5.mp3', secret: 'x' }], feeds: [{ id: 1, title: 'A', url: 'https://a.example/feed' }] }), { headers: { 'content-type': 'application/json' } }); };
  const get = (q) => worker.fetch(new Request(`${O}/api/svc/podcastIndex/search?${q}`, { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev2' } }), { ...base, ...KEYS }, { waitUntil() {} });
  const p = await (await get('q=Ada%20Lovelace&by=person')).json(); assert.equal(p.episodes[0].show, 'The Show'); assert.equal(p.episodes[0].secret, undefined); assert.match(seen.at(-1).url, /\/search\/byperson\?q=Ada%20Lovelace&max=40$/);
  const t = await (await get('q=Comedy&by=topic')).json(); assert.equal(t.feeds.length, 1); assert.match(seen.at(-1).url, /\/podcasts\/trending\?cat=Comedy&max=25&lang=en$/);
  assert.equal((await get('q=x&by=else')).status, 400);
});
