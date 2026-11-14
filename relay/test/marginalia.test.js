// Blogs by name (docs/api-access.md): Seymour's Marginalia key goes in its header and never
// reaches the page; /api/config says whether it's set; answers keep one result per site.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { MARGINALIA, trimmedSites } from '../src/marginalia.js';

const O = 'https://seymourfeeds.com';
const KEYS = { MARGINALIA_API_KEY: 'mg-key' };
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };

let seen;
beforeEach(() => {
  seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), h: new Headers(init?.headers) });
    return new Response(JSON.stringify({ query: 'x', license: 'CC-BY-NC-SA 4.0', results: [
      { url: 'https://www.daringfireball.net/2026/11/post', title: 'Daring Fireball: a post', description: 'Words' },
      { url: 'https://daringfireball.net/', title: 'Daring Fireball', description: 'Home' },
      { url: 'gemini://elsewhere', title: 'Not the web' },
      { url: 'https://kottke.org/', title: '', description: null },
    ] }), { headers: { 'content-type': 'application/json' } });
  };
});

const ask = (q, { env = { ...base, ...KEYS }, headers = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' } } = {}) =>
  worker.fetch(new Request(`${O}/api/svc/marginalia/search?q=${encodeURIComponent(q)}`, { headers }), env, { waitUntil() {} });

test('a search goes with Seymour\'s key in its header, and the answer is one site each, web addresses only', async () => {
  const res = await ask('daring fireball');
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).results, [
    { url: 'https://www.daringfireball.net/2026/11/post', title: 'Daring Fireball: a post', description: 'Words' },
    { url: 'https://kottke.org/', title: 'kottke.org', description: null },
  ]);
  const call = new URL(seen[0].url);
  assert.equal(call.origin + call.pathname, MARGINALIA.api);
  assert.equal(call.searchParams.get('query'), 'daring fireball');
  assert.equal(seen[0].h.get('api-key'), 'mg-key');
  assert.ok(!call.href.includes('mg-key'), 'the key is never in the address');
});

test('without the key it says so, and /api/config says whether it\'s ready; only Seymour may ask', async () => {
  const res = await ask('blogs', { env: base });
  assert.equal(res.status, 503);
  assert.equal(seen.length, 0);
  assert.deepEqual((await (await worker.fetch(new Request(`${O}/api/config`), { ...base, ...KEYS }, {})).json()).marginalia, { ready: true });
  const outside = await ask('blogs', { headers: { origin: 'https://elsewhere.example' } });
  assert.equal(outside.status, 403);
  assert.deepEqual(trimmedSites({ results: 'nope' }), { results: [] });
});
