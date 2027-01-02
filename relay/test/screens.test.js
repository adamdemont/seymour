// Real addresses open and unknown ones answer 404. Run: node --test relay/test/screens.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { SCREENS } from '../src/screens.js';
import { PATTERNS, match } from '../../app/router.js';
import { CONTENT } from '../../app/sections.js';

const assets = { fetch: async (/** @type {Request} */ r) => (new URL(r.url).pathname === '/' ? new Response('<!doctype html>app', { headers: { 'Content-Type': 'text/html' } }) : new Response('', { status: 404 })) };
const get = (/** @type {string} */ path) => worker.fetch(new Request(`https://seymour.example${path}`), { ASSETS: assets }, {});

test("the relay's list of screens is the app's", () => {
  const words = new Set([...PATTERNS.map(([p]) => p.split('/')[1]).filter((w) => !w.startsWith(':')), ...CONTENT]);
  assert.deepEqual([...SCREENS].sort(), [...words].sort());
});

test('every screen of the app answers 200', async () => {
  for (const [p] of PATTERNS) { const path = p.replace(':section', CONTENT[0]).replace(/:\w+/g, 'x'); assert.equal((await get(path)).status, 200, path); }
  assert.equal((await get('/')).status, 200);
});

test('an unknown address answers 404 with the app, which shows its not-found screen', async () => {
  for (const path of ['/nope', '/help/nope', '/blog/nope', '/welcome/nope', '/next/nope', '/constructor', '/wp-admin/']) {
    const r = await get(path); assert.equal(r.status, 404, path); assert.equal(await r.text(), '<!doctype html>app'); assert.equal(match(path).screen, 'notFound', path);
  }
});

test('one setting makes the Welcome page the front page, and taking it away brings the older app back', async () => {
  const pages = /** @type {Record<string, string>} */ ({ '/': '<!doctype html>app', '/welcome': '<meta name="robots" content="noindex">\nWelcome' });
  const ASSETS = { fetch: async (/** @type {Request} */ r) => { const p = pages[new URL(r.url).pathname]; return new Response(p ?? '', { status: p ? 200 : 404, headers: { 'content-type': 'text/html' } }); } };
  const ask = (/** @type {string} */ path, /** @type {any} */ env = {}, method = 'GET') => worker.fetch(new Request(`https://seymour.example${path}`, { method }), { ASSETS, ...env }, {}); const on = { FRONT: 'welcome' };
  const r = await ask('/', on); assert.equal(r.headers.get('x-seymour-front'), 'welcome'); assert.equal(await r.text(), 'Welcome'); assert.match(r.headers.get('content-security-policy') ?? '', /default-src/);
  const head = await ask('/', on, 'HEAD'); assert.equal(head.headers.get('x-seymour-front'), 'welcome'); assert.equal(await head.text(), '');
  assert.match(await (await ask('/welcome', on)).text(), /noindex/); for (const path of ['/home', '/feeds', '/settings']) { const a = await ask(path, on); assert.equal(a.status, 200); assert.match(await a.text(), /app/); assert.equal(a.headers.get('x-seymour-front'), null); }
  for (const env of [{}, { FRONT: '' }, { FRONT: 'older' }]) { const a = await ask('/', env); assert.equal(a.headers.get('x-seymour-front'), null); assert.match(await a.text(), /app/); }
  delete pages['/welcome']; assert.match(await (await ask('/', on)).text(), /app/, 'without the page, the older app');
});

test('a browser that asks only whether a screen changed still gets the whole page, never an empty one', async () => {
  const ASSETS = { fetch: async (/** @type {Request} */ r) => (new URL(r.url).pathname !== '/' ? new Response('', { status: 404 }) : r.headers.has('If-None-Match') || r.headers.has('If-Modified-Since') ? new Response(null, { status: 304 }) : new Response('<!doctype html>app', { headers: { ETag: '"x"' } })) };
  for (const [path, status] of /** @type {[string, number][]} */ ([['/home', 200], ['/feeds', 200], ['/nope', 404]])) for (const headers of [{ 'If-None-Match': '"x"' }, { 'If-Modified-Since': new Date().toUTCString() }]) {
    const r = await worker.fetch(new Request(`https://seymour.example${path}`, { headers }), { ASSETS }, {}); assert.equal(r.status, status, path); assert.equal(await r.text(), '<!doctype html>app', path);
  }
});
