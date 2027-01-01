import test from 'node:test';
import assert from 'node:assert/strict';
import { goesOn } from './new-app-return.js';

const kept = (/** @type {any} */ x) => { const m = new Map(x ? [['seymour-next-return', JSON.stringify(x)]] : []); return /** @type {any} */ ({ getItem: (/** @type {string} */ k) => m.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => m.set(k, v) }); };
test('a sign-in the new app started goes on to it, without the code in the address', () => {
  /** @type {string[]} */ const went = []; const k = kept({ state: 'abc', why: 'on' });
  assert.equal(goesOn({ pathname: '/connect/done', search: '?code=secret&state=abc', replace: (u) => went.push(u) }, k), true);
  assert.deepEqual(went, ['/next/']); assert.equal(JSON.parse(k.getItem('seymour-next-return')).search, '?code=secret&state=abc');
});
test("this app's own sign-ins, and every other page, stay here", () => {
  const no = () => assert.fail('went away');
  for (const [pathname, search, k] of /** @type {[string, string, any][]} */ ([['/connect/done', '?code=x&state=mine', kept({ state: 'abc' })], ['/connect/done', '?code=x', kept({ why: 'on' })], ['/connect/done', '?state=abc', kept(null)], ['/', '?state=abc', kept({ state: 'abc' })]])) assert.equal(goesOn({ pathname, search, replace: no }, k), false);
});
