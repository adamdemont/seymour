// The relay's routes, with a pretend internet in place of fetch().

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { BATCH, readUpTo } from '../src/feeds.js';
import { LIMITS } from '../src/fetcher.js';

const O = 'https://seymourfeeds.com';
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
    ['https://feeds.example.com/huge', () => new Response(new Uint8Array(BATCH.feedBytes + 10), { headers: { 'content-length': String(BATCH.feedBytes + 10) } })],
    ['https://feeds.example.com/gzipped', () => new Response('<rss/>', { headers: { 'content-type': 'application/rss+xml', 'content-encoding': 'gzip' } })],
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
    return site(h, init);
  };
});

const get = (path, headers = { 'sec-fetch-site': 'same-origin' }) => worker.fetch(new Request(O + path, { headers }), env, { waitUntil() {} });
const post = (path, body, headers = { 'sec-fetch-site': 'same-origin', origin: O }) => worker.fetch(new Request(O + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, { waitUntil() {} });
const q = (u) => encodeURIComponent(u);

// Reads the batch messages back into one { details, body } per feed.
async function frames(res) {
  const bytes = new Uint8Array(await res.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const feeds = new Map();
  const out = [];
  let at = 0;
  while (at < bytes.length) {
    const kind = bytes[at];
    const index = view.getUint16(at + 1, true);
    const length = view.getUint32(at + 3, true);
    const payload = bytes.subarray(at + 7, at + 7 + length);
    at += 7 + length;
    const f = feeds.get(index) || { details: { i: index }, chunks: [] };
    feeds.set(index, f);
    if (kind === 1) Object.assign(f.details, JSON.parse(new TextDecoder().decode(payload)));
    else if (kind === 2) f.chunks.push(payload.slice());
    else if (kind === 3) { Object.assign(f.details, JSON.parse(new TextDecoder().decode(payload))); out.push({ details: f.details, body: new TextDecoder().decode(Buffer.concat(f.chunks)) }); }
    else if (kind === 4) out.push({ details: { done: true } });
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

test('Google Fonts\' style sheets are asked for as a browser, so they name small WOFF2 files; nothing else is', async () => {
  sites.set('https://fonts.googleapis.com/css2?family=Lora&display=swap', () => new Response('@font-face{}', { headers: { 'content-type': 'text/css' } }));
  sites.set('https://fonts.gstatic.com/s/lora/v1/a.woff2', () => new Response(new Uint8Array(10), { headers: { 'content-type': 'font/woff2' } }));
  assert.equal((await get(`/api/fetch?url=${q('https://fonts.googleapis.com/css2?family=Lora&display=swap')}`)).status, 200);
  assert.equal((await get(`/api/fetch?url=${q('https://fonts.gstatic.com/s/lora/v1/a.woff2')}`)).status, 200);
  assert.match(seen[0].h.get('user-agent'), /Chrome\/\d+.* Seymour\//);
  assert.match(seen[1].h.get('user-agent'), /^Seymour\//);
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

test('follows long chains of analytics redirects, up to 10', async () => {
  for (let i = 0; i < 12; i += 1) sites.set(`https://feeds.example.com/hop${i}`, () => new Response(null, { status: 302, headers: { location: `/hop${i + 1}` } }));
  sites.set('https://feeds.example.com/hop12', () => new Response('<rss/>'));
  let res = await get(`/api/fetch?url=${q('https://feeds.example.com/hop4')}`); // 8 redirects
  assert.equal(res.headers.get('x-seymour-status'), '200');
  assert.equal(res.headers.get('x-seymour-redirects'), '8');
  res = await get(`/api/fetch?url=${q('https://feeds.example.com/hop1')}`); // 11 redirects
  assert.equal((await res.json()).code, 'too_many_redirects');
});

test('keeps the site\'s compression, so Cloudflare passes the body through untouched', async () => {
  const res = await get(`/api/fetch?url=${q('https://feeds.example.com/gzipped')}`);
  assert.equal(res.headers.get('content-encoding'), 'gzip');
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

test('relay answers can only be read as data, never opened as a page or run as code', async () => {
  const feed = `/api/fetch?url=${q('https://feeds.example.com/rss')}`;
  for (const dest of ['document', 'iframe', 'frame', 'script', 'style', 'worker', 'sharedworker', 'serviceworker', 'object', 'embed', 'font']) {
    const res = await get(feed, { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': dest });
    assert.equal(res.status, 403, dest);
  }
  for (const dest of ['empty', 'image', 'audio', 'video']) {
    const res = await get(feed, { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': dest });
    assert.equal(res.status, 200, dest);
  }
  // Every answer is sandboxed, typed and kept to Seymour's own pages, refusals included.
  const answers = [
    await get(feed), await get(feed, {}), await get('/api/health'), await get('/api/config'), await get('/api/nothing-here'),
    await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/rss' }] }),
    await get(feed, { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'document' }),
  ];
  for (const res of answers) {
    assert.equal(res.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
    await res.arrayBuffer();
  }
});

test('the address can go in the body, so it never appears in a URL', async () => {
  let res = await post('/api/fetch', { url: 'https://feeds.example.com/moved' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-seymour-final-url'), 'https://feeds.example.com/rss');
  assert.match(await res.text(), /<rss>/);
  res = await post('/api/fetch', { url: 'https://feeds.example.com/rss', etag: '"v1"' });
  assert.equal(res.status, 304);
  res = await post('/api/fetch', { url: 'http://169.254.169.254/' });
  assert.equal(res.status, 400);
  res = await worker.fetch(new Request(`${O}/api/fetch`, { method: 'POST', headers: { origin: O, 'content-type': 'application/json' }, body: '{nope' }), env, {});
  assert.equal(res.status, 400);
});

test('addresses that may carry a secret never go into Cloudflare\'s shared cache', async () => {
  sites.set('https://calendar.example.com/private-0a1b2c3d/basic.ics', () => new Response('BEGIN:VCALENDAR', { headers: { 'content-type': 'text/calendar' } }));
  sites.set('https://feeds.example.com/rss?auth=abc', () => new Response('<rss/>', { headers: { 'content-type': 'application/rss+xml' } }));
  sites.set('https://feeds.example.com/to-private', () => new Response(null, { status: 302, headers: { location: '/rss?auth=abc' } }));
  await (await post('/api/fetch', { url: 'https://feeds.example.com/rss' })).text();
  await (await post('/api/fetch', { url: 'https://calendar.example.com/private-0a1b2c3d/basic.ics' })).text();
  await frames(await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/rss?auth=abc' }, { url: 'https://feeds.example.com/to-private' }] }));
  const cached = (u) => seen.filter((s) => s.url === u).map((s) => Boolean(s.init.cf?.cacheTtl));
  assert.deepEqual(cached('https://feeds.example.com/rss'), [true]);
  assert.deepEqual(cached('https://calendar.example.com/private-0a1b2c3d/basic.ics'), [false]);
  assert.deepEqual(cached('https://feeds.example.com/rss?auth=abc'), [false, false]);
  assert.deepEqual(cached('https://feeds.example.com/to-private'), [true]);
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
  assert.equal(res.headers.get('x-seymour-format'), 'frames-3');
  // Not labeled as text, so Cloudflare doesn't spend computing time compressing it.
  assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  const out = await frames(res);
  assert.equal(out.at(-1).details.done, true);
  const byIndex = Object.fromEntries(out.filter((f) => !f.details.done).map((f) => [f.details.i, f]));
  assert.equal(Object.keys(byIndex).length, items.length);
  assert.equal(byIndex[0].details.status, 200); assert.match(byIndex[0].body, /<rss>/); assert.equal(byIndex[0].details.etag, '"v1"');
  assert.equal(byIndex[1].details.status, 304); assert.equal(byIndex[1].body, '');
  assert.equal(byIndex[2].details.finalUrl, 'https://feeds.example.com/rss');
  assert.equal(byIndex[3].details.code, 'refused');
  assert.equal(byIndex[4].details.code, 'large');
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

test('health says which outside-service keys are set, never their values', async () => {
  const withKeys = {
    ...env, YOUTUBE_API_KEY: 'yt-secret', PODCASTINDEX_KEY: 'pk', TICKETMASTER_API_KEY: 'tm-secret',
    IGDB_CLIENT_ID: 'igdb-id', IGDB_CLIENT_SECRET: 'igdb-secret', BOX_CLIENT_ID: 'box-id', BOX_CLIENT_SECRET: 'box-secret',
  };
  const res = await worker.fetch(new Request(`${O}/api/health`), withKeys, {});
  const text = await res.text();
  assert.deepEqual(JSON.parse(text).keys, {
    youtube: true, podcastIndex: false, stackExchange: false, marginalia: false,
  });
  assert.ok(!/secret|pk"|-id"/.test(text));
});

test('the sign-in helper is limited per network address too', async () => {
  const keys = [];
  const limited = { ...env, LIMIT_DEVICE: { limit: async ({ key }) => { keys.push(key); return { success: keys.length <= 1 }; } } };
  globalThis.fetch = async () => new Response(JSON.stringify({ access_token: 'a' }), { status: 200 });
  const ask = () => worker.fetch(new Request(`${O}/api/auth/token`, {
    method: 'POST', headers: { origin: O, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
    body: JSON.stringify({ provider: 'google', grant_type: 'refresh_token', refresh_token: 'r' }),
  }), limited, {});
  assert.equal((await ask()).status, 200);
  const second = await ask();
  assert.equal(second.status, 429);
  assert.equal(second.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  assert.deepEqual(keys, ['auth:203.0.113.9', 'auth:203.0.113.9']);
});

test('feeds arriving at the same time come back intact', async () => {
  // Three feeds that each arrive in 50 small pieces, interleaved with each other.
  const make = (letter) => () => new Response(new ReadableStream({
    async start(c) {
      for (let k = 0; k < 50; k += 1) { c.enqueue(new TextEncoder().encode(`${letter}${k};`)); await new Promise((r) => setTimeout(r, Math.random() * 3)); }
      c.close();
    },
  }), { headers: { 'content-type': 'application/rss+xml' } });
  for (const l of ['a', 'b', 'c']) sites.set(`https://feeds.example.com/slow-${l}`, make(l));
  const res = await post('/api/fetch-batch', { items: ['a', 'b', 'c'].map((l) => ({ url: `https://feeds.example.com/slow-${l}` })) });
  const out = (await frames(res)).filter((f) => !f.details.done);
  for (const f of out) {
    const l = ['a', 'b', 'c'][f.details.i];
    assert.equal(f.body, Array.from({ length: 50 }, (_, k) => `${l}${k};`).join(''));
    assert.equal(f.details.bytes, f.body.length);
  }
});

test('a batch carries only small feeds, and only so much in total', async () => {
  // Pieces of a quarter of the per-feed limit, streamed without a declared size.
  const chunk = new Uint8Array(BATCH.feedBytes / 4).fill(60);
  const stream = (pieces) => () => new Response(new ReadableStream({
    start(c) { for (let k = 0; k < pieces; k += 1) c.enqueue(chunk); c.close(); },
  }), { headers: { 'content-type': 'application/rss+xml' } });
  sites.set('https://feeds.example.com/big-undeclared', stream(5)); // over the per-feed limit
  for (let k = 0; k < 8; k += 1) sites.set(`https://feeds.example.com/medium-${k}`, stream(3)); // 3/4 of it
  let out = (await frames(await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/big-undeclared' }] }))).filter((f) => !f.details.done);
  assert.equal(out[0].details.code, 'large');
  assert.ok(out[0].details.bytes <= BATCH.feedBytes + chunk.length);
  // Eight medium feeds add up to three times the batch's limit. The six that start
  // together are carried in full; the two that start once the batch is full are handed
  // back unread.
  out = (await frames(await post('/api/fetch-batch', { items: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ url: `https://feeds.example.com/medium-${k}` })) }))).filter((f) => !f.details.done);
  const carried = out.filter((f) => !f.details.code);
  const handedBack = out.filter((f) => f.details.code === 'full');
  assert.equal(carried.length + handedBack.length, 8);
  assert.ok(carried.length >= 2 && handedBack.length >= 2, `${carried.length} carried, ${handedBack.length} handed back`);
  for (const f of carried) assert.equal(f.body.length, 3 * chunk.length);
  const read = out.reduce((n, f) => n + (f.details.bytes || 0), 0);
  assert.ok(read <= BATCH.totalBytes + BATCH.parallel * BATCH.feedBytes, `read ${read} bytes`);
  for (const f of handedBack) assert.equal(f.details.bytes, 0);
  // When the app says how large each feed is, the batch never reads past its limit.
  const sized = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ url: `https://feeds.example.com/medium-${k}`, size: 3 * chunk.length }));
  out = (await frames(await post('/api/fetch-batch', { items: sized }))).filter((f) => !f.details.done);
  const readSized = out.reduce((n, f) => n + (f.details.bytes || 0), 0);
  assert.ok(readSized <= BATCH.totalBytes, `read ${readSized} bytes with sizes given`);
  assert.ok(out.filter((f) => !f.details.code).length >= 1);
});

// Cloudflare's readAtLeast, for Node: fills the buffer until at least min bytes or the end.
// (Each read hands the buffer over, so its offset and length are kept up front.)
async function readAtLeast(min, view) {
  const { byteOffset, byteLength } = view;
  let buffer = view.buffer;
  let filled = 0;
  while (filled < min) {
    const { value, done } = await this.read(new Uint8Array(buffer, byteOffset + filled, byteLength - filled));
    if (value) buffer = value.buffer;
    if (done) break;
    filled += value.byteLength;
  }
  return { value: new Uint8Array(buffer, byteOffset, filled), done: false };
}

test('where Cloudflare allows it, each feed is read in one step', async () => {
  let steps = 0;
  ReadableStreamBYOBReader.prototype.readAtLeast = function (...args) { steps += 1; return readAtLeast.apply(this, args); };
  try {
    const small = await readUpTo(new Response('<rss>small</rss>').body, 1024);
    assert.equal(new TextDecoder().decode(small.data), '<rss>small</rss>');
    const big = await readUpTo(new Response(new Uint8Array(5000)).body, 1024);
    assert.equal(big.data, null);
    assert.ok(big.size > 1024);
    const empty = await readUpTo(new Response(new Uint8Array(0)).body, 1024);
    assert.equal(empty.size, 0);
    assert.equal(steps, 3);
    // Through a whole batch, too.
    const out = (await frames(await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/rss' }, { url: 'https://feeds.example.com/huge' }] }))).filter((f) => !f.details.done);
    assert.match(out.find((f) => f.details.i === 0).body, /<rss>/);
    assert.equal(out.find((f) => f.details.i === 1).details.code, 'large');
  } finally {
    delete ReadableStreamBYOBReader.prototype.readAtLeast;
  }
});

test('a feed the app knows is too large is handed back unread', async () => {
  const out = (await frames(await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/rss', size: BATCH.feedBytes + 1 }] }))).filter((f) => !f.details.done);
  assert.equal(out[0].details.code, 'large');
  assert.equal(out[0].details.bytes, 0);
});

test('the time limit covers waiting for a site to answer, not a long download', async () => {
  const saved = LIMITS.timeoutMs;
  LIMITS.timeoutMs = 60;
  try {
    // Answers at once, then takes 4 times the limit to send everything.
    sites.set('https://media.example.com/long.mp3', () => new Response(new ReadableStream({
      async start(c) {
        for (let k = 0; k < 8; k += 1) { c.enqueue(new Uint8Array(1000)); await new Promise((r) => setTimeout(r, 30)); }
        c.close();
      },
    }), { headers: { 'content-type': 'audio/mpeg' } }));
    let res = await get(`/api/fetch?url=${q('https://media.example.com/long.mp3')}`);
    assert.equal(res.status, 200);
    assert.equal((await res.arrayBuffer()).byteLength, 8000);
    // Never answers: stopped at the limit.
    sites.set('https://media.example.com/silent', (h, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')))));
    res = await get(`/api/fetch?url=${q('https://media.example.com/silent')}`);
    assert.equal((await res.json()).code, 'timeout');
  } finally {
    LIMITS.timeoutMs = saved;
  }
});

test('a batch gives up on a feed that stalls partway', async () => {
  const stalled = () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(100)); } }), { headers: { 'content-type': 'application/rss+xml' } });
  const r = await readUpTo(stalled().body, 1024, 50);
  assert.equal(r.timedOut, true);
  assert.equal(r.data, null);
  const saved = LIMITS.timeoutMs;
  LIMITS.timeoutMs = 50;
  try {
    sites.set('https://feeds.example.com/stalls', stalled);
    const out = (await frames(await post('/api/fetch-batch', { items: [{ url: 'https://feeds.example.com/stalls' }, { url: 'https://feeds.example.com/rss' }] }))).filter((f) => !f.details.done);
    assert.equal(out.find((f) => f.details.i === 0).details.code, 'timeout');
    assert.match(out.find((f) => f.details.i === 1).body, /<rss>/);
  } finally {
    LIMITS.timeoutMs = saved;
  }
});

test('an app page is HTTPS-only over https, and never over plain http (a local server)', async () => {
  const page = { ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) } };
  const secure = await worker.fetch(new Request(`${O}/settings`), { ...env, ...page }, {});
  assert.equal(secure.headers.get('strict-transport-security'), 'max-age=63072000');
  assert.match(secure.headers.get('content-security-policy') ?? '', /require-trusted-types-for/);
  const local = await worker.fetch(new Request('http://localhost:8787/settings'), { ...env, ...page }, {});
  assert.equal(local.headers.get('strict-transport-security'), null);
});

test('the build\'s hashed files are kept a year; the page and anything else are checked each time', async () => {
  const files = { ASSETS: { fetch: async (/** @type {Request} */ r) => (new URL(r.url).pathname === '/missing.js' ? new Response('', { status: 404 }) : new Response('x', { headers: { 'content-type': 'text/javascript' } })) } };
  const get = async (/** @type {string} */ p) => (await worker.fetch(new Request(`${O}${p}`), { ...env, ...files }, {})).headers.get('cache-control');
  assert.equal(await get('/assets/index-Bj8b-EFy.js'), 'public, max-age=31536000, immutable');
  assert.equal(await get('/assets/sqlite3-k2cTanUO.wasm'), 'public, max-age=31536000, immutable');
  assert.match(await get('/') ?? '', /max-age=0/);
  assert.match(await get('/manifest.webmanifest') ?? '', /max-age=0/);
  assert.match(await get('/assets/plain.js') ?? '', /max-age=0/, 'a name without a hash is checked');
});

test('an address that moved answers with a permanent redirect to where its page is now (December 10)', async () => {
  for (const path of ['/help/problems', '/help/problems/', '/help/problems.html']) {
    const res = await get(path);
    assert.equal(res.status, 301, path);
    assert.equal(res.headers.get('location'), `${O}/help/questions#problems`);
  }
});

test('the plain addresses people try lead to a real page and a real heading (January 1)', async () => {
  const page = (/** @type {string} */ p) => readFileSync(new URL(`../../app/public${p}.html`, import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../../app/sw.js', import.meta.url), 'utf8');
  for (const path of ['/contact', '/accessibility', '/whats-new', '/changelog', '/licenses', '/sources-and-licenses', '/license', '/faq']) {
    const res = await get(path); assert.equal(res.status, 301, path);
    const to = new URL(res.headers.get('location') ?? ''); const html = page(to.pathname); if (to.hash) assert.ok(html.includes(`id="${to.hash.slice(1)}"`), `${path} leads to ${to.hash}`);
    const own = sw.match(/if \((\/\^\\\/\(privacy.*?\$\/)\.test/)?.[1]; assert.ok(own && new RegExp(own.slice(1, -1)).test(path), `an installed Seymour asks for ${path} too`);
  }
});

test('the new app has its own, tighter headers; the camera and microphone stay closed everywhere else', async () => {
  const assets = { ASSETS: { fetch: async () => new Response('x', { headers: { 'content-type': 'text/html' } }) } };
  const get = async (p) => (await worker.fetch(new Request(`https://seymour.example${p}`), assets, {})).headers;
  const next = await get('/next/'); const old = await get('/');
  assert.match(next.get('permissions-policy'), /camera=\(self\), microphone=\(self\)/); assert.match(next.get('content-security-policy'), /connect-src 'self'(;|$)/);
  assert.match(old.get('permissions-policy'), /camera=\(\), microphone=\(\)/); assert.match(old.get('content-security-policy'), /connect-src 'self' https: wss:/);
});
