import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkable, checkOne, checkAll, kept, summary, checks } from './site-checks.js';

test('only https addresses are checked', () => {
  assert.equal(checkable('https://example.com'), true);
  assert.equal(checkable('http://example.com'), false);
  assert.equal(checkable('example.com'), false);
  assert.equal(checkable(null), false);
});

test('any reply is an answer; an error is not', async () => {
  /** @type {any[]} */ const asked = [];
  const answered = await checkOne('https://example.com', /** @type {any} */ (async (u, o) => { asked.push([u, o]); return { type: 'opaque' }; }));
  assert.equal(answered.ok, true);
  assert.equal(typeof answered.ms, 'number');
  // Nothing about the person goes with it.
  assert.equal(asked[0][1].mode, 'no-cors');
  assert.equal(asked[0][1].credentials, 'omit');
  assert.equal(asked[0][1].referrerPolicy, 'no-referrer');
  const silent = await checkOne('https://example.com', /** @type {any} */ (async () => { throw new TypeError('Failed to fetch'); }));
  assert.deepEqual([silent.ok, silent.ms], [false, null]);
});

test('a week of checks is kept per address, and dropped addresses go', () => {
  const now = 10 * 86_400_000;
  const was = { 'https://a.example': [{ at: now - 8 * 86_400_000, ok: true, ms: 100 }, { at: now - 3600_000, ok: false, ms: null }], 'https://gone.example': [{ at: now - 1, ok: true, ms: 5 }] };
  const out = kept(was, { 'https://a.example': { at: now, ok: true, ms: 200 } }, now, ['https://a.example']);
  assert.deepEqual(Object.keys(out), ['https://a.example']);
  assert.deepEqual(out['https://a.example'].map((c) => c.ok), [false, true]);
});

test('the summary gives the share answered and the middle time', () => {
  const s = summary('https://a.example', { 'https://a.example': [{ at: 1, ok: true, ms: 100 }, { at: 2, ok: true, ms: 900 }, { at: 3, ok: false, ms: null }, { at: 4, ok: true, ms: 200 }] });
  assert.deepEqual([s.n, s.answered, s.percent, s.ms, s.last?.at], [4, 3, 75, 200, 4]);
  assert.deepEqual(summary('https://none.example', {}), { last: null, n: 0, answered: 0, percent: null, ms: null });
});

test('checking every site asks each https address once', async () => {
  /** @type {string[]} */ const asked = [];
  const ran = await checkAll(['https://a.example', 'https://a.example', 'http://b.example', 'https://c.example'], { get: /** @type {any} */ (async (u) => { asked.push(u); if (u.includes('c.')) throw new Error('no'); return {}; }), now: 1000 });
  assert.equal(ran, true);
  assert.deepEqual(asked.sort(), ['https://a.example', 'https://c.example']);
  assert.deepEqual(Object.keys(checks.value).sort(), ['https://a.example', 'https://c.example']);
  assert.equal(checks.value['https://c.example'][0].ok, false);
});
