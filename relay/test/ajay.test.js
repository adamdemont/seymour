// SponsorBlock and DeArrow through the relay (3.10.7, 3.10.8): only a 4-character hash
// prefix comes in and goes on; each prefix's answer is cached and shared; 404 is "none";
// a prefix that fails is left out so the device asks again. sponsor.ajay.app is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { AJAY } from '../src/ajay.js';

const O = 'https://seymourfeeds.com';
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const ask = (path, { headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' }, method = 'GET', ctx = { waitUntil() {} } } = {}) =>
  worker.fetch(new Request(`${O}/api/svc/${path}`, { method, headers }), base, ctx);

/** @type {{ url: URL, headers: Headers }[]} */ let seen;
/** @type {Record<string, () => Response>} */ let answers;
/** @type {Map<string, Response>} */ let store;

beforeEach(() => {
  seen = [];
  answers = {};
  store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone() ?? null, put: async (r, res) => { store.set(r.url, res); } } };
  globalThis.fetch = async (raw, init = {}) => {
    const url = new URL(String(raw));
    seen.push({ url, headers: new Headers(init.headers) });
    const fn = answers[url.pathname];
    return fn ? fn() : new Response('Not Found', { status: 404 });
  };
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('segments: the prefix alone goes to SponsorBlock, for the segments of every category Seymour uses; none is []; the answer is kept 30 minutes and shared', async () => {
  const marked = [{ videoID: 'aaaaaaaaaaa', segments: [{ segment: [3, 8], category: 'sponsor', actionType: 'skip' }] }];
  answers['/api/skipSegments/ab12'] = () => json(marked);
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const res = await ask('sponsorblock/segments?prefix=ab12', { ctx });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), marked);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url.origin, AJAY.api);
  assert.equal(seen[0].url.pathname, '/api/skipSegments/ab12');
  assert.deepEqual(JSON.parse(seen[0].url.searchParams.get('categories') ?? ''), ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'filler'], 'every category Seymour uses (3.10.11), in one cached answer');
  assert.deepEqual(JSON.parse(seen[0].url.searchParams.get('actionTypes') ?? ''), ['skip']);
  assert.ok(!seen[0].headers.has('x-seymour-device') && !seen[0].headers.has('cookie'), 'nothing about the device goes on');
  await Promise.all(waits);
  assert.deepEqual([...store.values()].map((r) => r.headers.get('cache-control')), ['public, max-age=1800']);
  // Another device asking about the same prefix is answered from the cache.
  assert.deepEqual(await (await ask('sponsorblock/segments?prefix=ab12', { headers: { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev2' } })).json(), marked);
  assert.equal(seen.length, 1);
  // No video with that prefix has segments: SponsorBlock answers 404, which is an answer.
  assert.deepEqual(await (await ask('sponsorblock/segments?prefix=ffff')).json(), []);
});

test('branding: up to 12 prefixes in one question, each asked and kept on its own; a prefix that fails is left out', async () => {
  answers['/api/branding/aaaa'] = () => json({ aaaaaaaaaaa: { titles: [{ title: 'Better', votes: 2 }], thumbnails: [] } });
  answers['/api/branding/cccc'] = () => new Response('busy', { status: 503 });
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const res = await ask('dearrow/branding?prefixes=aaaa,bbbb,cccc,aaaa', { ctx });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(Object.keys(body).sort(), ['aaaa', 'bbbb'], 'the one that failed is left out, to be asked again');
  assert.equal(body.aaaa.aaaaaaaaaaa.titles[0].title, 'Better');
  assert.deepEqual(body.bbbb, {}, 'none for that prefix');
  assert.deepEqual(seen.map((s) => s.url.pathname).sort(), ['/api/branding/aaaa', '/api/branding/bbbb', '/api/branding/cccc'], 'each prefix once');
  await Promise.all(waits);
  assert.equal(store.size, 2, 'only answers are kept');
  assert.ok([...store.values()].every((r) => r.headers.get('cache-control') === 'public, max-age=3600'));
  const calls = seen.length;
  answers['/api/branding/cccc'] = () => json({});
  assert.deepEqual(Object.keys(await (await ask('dearrow/branding?prefixes=bbbb,cccc')).json()).sort(), ['bbbb', 'cccc']);
  assert.equal(seen.length, calls + 1, 'only the one not kept is asked');
});

test('anything but a prefix is refused before anything is asked; nothing answering is unavailable; only GET, only from the app', async () => {
  for (const path of ['sponsorblock/segments?prefix=aaaaaaaaaaa', 'sponsorblock/segments?prefix=AB12', 'sponsorblock/segments', 'dearrow/branding?prefixes=', 'dearrow/branding?prefixes=abc', `dearrow/branding?prefixes=${Array.from({ length: 13 }, (_, i) => (0xa000 + i).toString(16)).join(',')}`]) {
    assert.equal((await ask(path)).status, 400, path);
  }
  assert.equal(seen.length, 0);
  answers['/api/skipSegments/ab12'] = () => new Response('<html>down</html>', { status: 500 });
  const down = await ask('sponsorblock/segments?prefix=ab12');
  assert.equal(down.status, 502);
  assert.equal((await down.json()).error, 'unavailable');
  answers['/api/branding/ab12'] = () => new Response('not json', { status: 200 });
  assert.equal((await ask('dearrow/branding?prefixes=ab12')).status, 502);
  assert.equal(store.size, 0, 'failures aren\'t kept');
  assert.equal((await ask('sponsorblock/segments?prefix=ab12', { method: 'POST' })).status, 405);
  assert.equal((await ask('sponsorblock/segments?prefix=ab12', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});
