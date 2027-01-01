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
