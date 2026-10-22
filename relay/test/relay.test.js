// The relay's routes, with a pretend internet in place of fetch().

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { BATCH } from '../src/feeds.js';
import { LIMITS } from '../src/fetcher.js';

const O = 'https://seymour.adam-demont.workers.dev';
const env = {
  GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsecret', MICROSOFT_CLIENT_ID: 'mid', MICROSOFT_CLIENT_SECRET: 'msecret', DROPBOX_APP_KEY: 'dbx',
  ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) },
};

// The pretend internet: address -> handler(request headers) -> Response
let sites;
let seen;
beforeEach(() => {
  seen = [];
  sites = new Map([
    ['https://feeds.example.com/rss', (h) => (h.get('if-none-match') === '"v1"' ? new Response(null, { status: 304 }) : new Response('<rss><channel><title>T</title></channel></rss>', { headers: { 'content-type': 'application/rss+xml', etag: '"v1"' } }))],
    ['https://feeds.example.com/moved', () => new Response(null, { status: 301, headers: { location: '/rss' } })],
    ['https://feeds.example.com/sneaky', () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } })],
    ['https://feeds.example.com/loop', () => new Response(null, { status: 302, headers: { location: '/loop' } })],
    ['https://feeds.example.com/huge', () => new Response(new Uint8Array(LIMITS.maxBytes + 10), { headers: { 'content-length': String(LIMITS.maxBytes + 10) } })],
    ['https://feeds.example.com/missing', () => new Response('nope', { status: 404 })],
    ['https://media.example.com/episode.mp3', (h) => (h.get('range') ? new Response(new Uint8Array(100), { status: 206, headers: { 'content-range': 'bytes 0-99/5000', 'content-type': 'audio/mpeg' } }) : new Response(new Uint8Array(5000), { headers: { 'content-type': 'audio/mpeg' } }))],
  ]);
  globalThis.fetch = async (url, init) => {
    const h = new Headers(init.headers);
    seen.push({ url, h, init });
    assert.equal(init.redirect, 'manual');
    assert.ok(!h.has('cookie'));
    const site = sites.get(url);
    if (!site) throw new TypeError('getaddrinfo ENOTFOUND');
    return site(h);
  };
});

const get = (path, headers = { 'sec-fetch-site': 'same-origin' }) => worker.fetch(new Request(O + path, { headers }), env, { waitUntil() {} });
const post = (path, body, headers = { 'sec-fetch-site': 'same-origin', origin: O }) => worker.fetch(new Request(O + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, { waitUntil() {} });
const q = (u) => encodeURIComponent(u);

async function frames(res) {
  const bytes = new Uint8Array(await res.arrayBuffer());
  const out = [];
  let at = 0;
  const view = new DataView(bytes.buffer);
  while (at < bytes.length) {
    const m = view.getUint32(at, true); at += 4;
    const details = JSON.parse(new TextDecoder().decode(bytes.subarray(at, at + m))); at += m;
    const b = view.getUint32(at, true); at += 4;
    out.push({ details, body: new TextDecoder().decode(bytes.subarray(at, at + b)) }); at += b;
  }
  return out;
}

test('fetches a feed, follows redirects, and passes the ETag through', async () => {
  let res = await get(`/api/fetch?url=${q('https://feeds.example.com/moved')}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-seymour-final-url'), 'https://feeds.example.com/rss');
  assert.equal(res.headers.get('x-seymour-redirects'), '1');
  assert.equal(res.headers.get('etag'), '"v1"');
  assert.match(await res.text(), /<rss>/);
  assert.match(seen[0].h.get('user-agent'), /^Seymour\//);
  res = await get(`/api/fetch?url=${q('https://feeds.example.com/rss')}&etag=${q('"v1"')}`);
  assert.equal(res.status, 304);
});

test('refuses private addresses, including through a redirect, and stops redirect loops', async () => {
  let res = await get(`/api/fetch?url=${q('http://192.168.1.1/')}`);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'refused');
  res = await get(`/api/fetch?url=${q('https://feeds.example.com/sneaky')}`);
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, 'refused');
  assert.ok(!seen.some((s) => s.url.includes('169.254')), 'must never contact the private address');
  res = await get(`/api/fetch?url=${q('https://feeds.example.com/loop')}`);
  assert.equal((await res.json()).code, 'too_many_redirects');
});

test('passes Range requests through for media', async () => {
  const res = await worker.fetch(new Request(`${O}/api/fetch?url=${q('https://media.example.com/episode.mp3')}`, { headers: { 'sec-fetch-site': 'same-origin', range: 'bytes=0-99' } }), env, {});
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), 'bytes 0-99/5000');
  assert.equal((await res.arrayBuffer()).byteLength, 100);
});

test('only answers Seymour\'s own pages', async () => {
  let res = await get(`/api/fetch?url=${q('https://feeds.example.com/rss')}`, {});
  assert.equal(res.status, 403);
  res = await get(`/api/fetch?url=${q('https://feeds.example.com/rss')}`, { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' });
  assert.equal(res.status, 403);
});

test('a batch checks many feeds in one request and reports each one', async () => {
  const items = [
    { url: 'https://feeds.example.com/rss' },
    { url: 'https://feeds.example.com/rss', etag: '"v1"' },
    { url: 'https://feeds.example.com/moved' },
    { url: 'http://10.0.0.1/feed' },
    { url: 'https://feeds.example.com/huge' },
    { url: 'https://feeds.example.com/missing' },
    { url: 'https://nowhere.example.com/feed' },
  ];
  const res = await post('/api/fetch-batch', { items });
  assert.equal(res.headers.get('content-type'), 'application/vnd.seymour.frames');
  const out = await frames(res);
  assert.equal(out.at(-1).details.done, true);
  const byIndex = Object.fromEntries(out.filter((f) => !f.details.done).map((f) => [f.details.i, f]));
  assert.equal(Object.keys(byIndex).length, items.length);
  assert.equal(byIndex[0].details.status, 200); assert.match(byIndex[0].body, /<rss>/); assert.equal(byIndex[0].details.etag, '"v1"');
  assert.equal(byIndex[1].details.status, 304); assert.equal(byIndex[1].body, '');
  assert.equal(byIndex[2].details.finalUrl, 'https://feeds.example.com/rss');
  assert.equal(byIndex[3].details.code, 'refused');
  assert.equal(byIndex[4].details.code, 'too_large');
  assert.equal(byIndex[5].details.status, 404); assert.equal(byIndex[5].body, '');
  assert.equal(byIndex[6].details.code, 'unreachable');
});

test('a batch is limited in size and in outside requests', async () => {
  let res = await post('/api/fetch-batch', { items: Array.from({ length: BATCH.maxItems + 1 }, () => ({ url: 'https://feeds.example.com/rss' })) });
  assert.equal(res.status, 400);
  // 30 feeds that each redirect 5 times would need 180 requests; the relay stops at its budget.
  for (let i = 0; i < 6; i += 1) sites.set(`https://feeds.example.com/chain${i}`, () => new Response(null, { status: 302, headers: { location: `/chain${i + 1}` } }));
  sites.set('https://feeds.example.com/chain6', () => new Response('<rss/>'));
  res = await post('/api/fetch-batch', { items: Array.from({ length: BATCH.maxItems }, () => ({ url: 'https://feeds.example.com/chain1' })) });
  const out = await frames(res);
  assert.ok(seen.length <= BATCH.subrequests, `made ${seen.length} outside requests`);
  assert.ok(out.some((f) => f.details.code === 'busy'));
});

test('per-minute limits answer 429', async () => {
  let calls = 0;
  const limited = { ...env, LIMIT_IP: { limit: async () => ({ success: ++calls <= 2 }) } };
  const ask = () => worker.fetch(new Request(`${O}/api/fetch?url=${q('https://feeds.example.com/rss')}`, { headers: { 'sec-fetch-site': 'same-origin' } }), limited, {});
  assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 200);
  const third = await ask();
  assert.equal(third.status, 429);
  assert.equal(third.headers.get('retry-after'), '60');
});
