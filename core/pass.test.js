// A Seymour pass (M15): checked offline, its plan only while it lasts (plus the grace days),
// nothing personal in it, and no pass checks out while no key is published.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPass, checkPass, planNow, allowed, toB64url, PUBLIC_KEYS } from './pass.js';
import { GRACE_DAYS, PLANS } from './plans.js';
import { MODULES } from '../app/modules/registry.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 10);

async function issuer() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const sign = async (/** @type {any} */ body) => {
    const bytes = new TextEncoder().encode(JSON.stringify(body));
    const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, bytes));
    return `${toB64url(bytes)}.${toB64url(sig)}`;
  };
  return { jwk, sign };
}
const id = 'Q2hlY2tlZEJ5VGhlRGV2aWNlMQ';

test('a pass Seymour signed gives its plan until it ends, and for the grace days after; then free', async () => {
  const { jwk, sign } = await issuer();
  const pass = await sign({ v: 1, id, plan: 'plus', iat: NOW - 300 * DAY, exp: NOW + 65 * DAY });
  assert.deepEqual(await checkPass(pass, [jwk]), { v: 1, id, plan: 'plus', iat: NOW - 300 * DAY, exp: NOW + 65 * DAY });
  assert.equal(await planNow(pass, NOW, [jwk]), 'plus');
  assert.equal(await planNow(pass, NOW + 65 * DAY + (GRACE_DAYS - 1) * DAY, [jwk]), 'plus', 'in the grace days');
  assert.equal(await planNow(pass, NOW + 65 * DAY + GRACE_DAYS * DAY, [jwk]), 'free', 'after them');
  assert.equal(await planNow(await sign({ v: 1, id, plan: 'supporter', iat: NOW, exp: 0 }), NOW + 3650 * DAY, [jwk]), 'supporter', 'one that never ends');
});

test('anything else is free: no pass, another key, a changed pass, one with something personal in it, or no published key', async () => {
  const { jwk, sign } = await issuer();
  const other = await issuer();
  const pass = await sign({ v: 1, id, plan: 'plus', iat: NOW, exp: NOW + 365 * DAY });
  assert.equal(await planNow(null, NOW, [jwk]), 'free');
  assert.equal(await planNow(pass, NOW, [other.jwk]), 'free');
  const [body, sig] = pass.split('.');
  const changed = toB64url(new TextEncoder().encode(JSON.stringify({ v: 1, id, plan: 'plus', iat: NOW, exp: NOW + 3650 * DAY })));
  assert.equal(await planNow(`${changed}.${sig}`, NOW, [jwk]), 'free');
  assert.equal(await planNow(`${body}.${sig}x`, NOW, [jwk]), 'free');
  assert.equal(readPass(await sign({ v: 1, id, plan: 'plus', iat: NOW, exp: NOW + DAY, email: 'a@example.com' })), null, 'a pass holds nothing personal');
  assert.equal(readPass(await sign({ v: 1, id: 'short', plan: 'plus', iat: NOW, exp: NOW + DAY })), null, 'a random id of 22 characters or more');
  assert.equal(readPass(await sign({ v: 1, id, plan: 'gold', iat: NOW, exp: NOW + DAY })), null);
  assert.equal(PUBLIC_KEYS.length, 0, 'no key is published until passes are sold');
  assert.equal(await planNow(pass, NOW), 'free');
});

test('every module is free, and no plan is offered yet (Adam, December 15: income work waits)', () => {
  for (const m of MODULES) assert.equal(allowed(m, 'free'), true, m.id);
  assert.deepEqual(PLANS.filter((p) => p.offered), []);
  assert.equal(GRACE_DAYS, 14);
});
