// Lock Seymour (0.19): the passcode's hash, checking it, and the wait after wrong tries.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPasscode, makeRecord, checkPasscode, asRecord, waitAfter } from './passcode.js';

test('the right passcode opens; a wrong one, an empty one or a near one doesn\'t', async () => {
  const r = await makeRecord('2468', 5, 1000);
  assert.equal(r.v, 1);
  assert.match(r.salt, /^[0-9a-f]{32}$/);
  assert.match(r.hash, /^[0-9a-f]{64}$/);
  assert.equal(r.after, 5);
  assert.equal(await checkPasscode('2468', r), true);
  assert.equal(await checkPasscode('2469', r), false);
  assert.equal(await checkPasscode('', r), false);
  assert.equal(await checkPasscode('2468 ', r), false);
});

test('the passcode itself is never in what\'s kept, and two records of one passcode differ', async () => {
  const a = await makeRecord('river stone', 0, 1000);
  const b = await makeRecord('river stone', 0, 1000);
  assert.ok(!JSON.stringify(a).includes('river'));
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.hash, b.hash);
});

test('the same passcode, salt and rounds always hash the same; letters written two ways are one', async () => {
  assert.equal(await hashPasscode('café', '00ff', 1000), await hashPasscode('café', '00ff', 1000));
  assert.notEqual(await hashPasscode('café', '00ff', 1000), await hashPasscode('café', '00fe', 1000));
});

test('a record read back: only one with its parts', () => {
  assert.equal(asRecord(null), null);
  assert.equal(asRecord({ v: 1, salt: 'ab', hash: 'nothex' }), null);
  assert.equal(asRecord({ v: 2, salt: 'ab', hash: 'a'.repeat(64) }), null);
  assert.deepEqual(asRecord({ v: 1, salt: 'ab', hash: 'a'.repeat(64), rounds: 1000, after: 0 }), { v: 1, salt: 'ab', hash: 'a'.repeat(64), rounds: 1000, after: 0, idle: 15 }, 'a record from before the idle lock locks after 15 minutes unused');
  assert.equal(asRecord({ v: 1, salt: 'ab', hash: 'a'.repeat(64), after: 5, idle: 0 })?.idle, 0, 'Never stays never');
});

test('wrong tries: four free, then a wait that doubles every five, at most an hour', () => {
  assert.equal(waitAfter(4), 0);
  assert.equal(waitAfter(5), 30_000);
  assert.equal(waitAfter(9), 30_000);
  assert.equal(waitAfter(10), 60_000);
  assert.equal(waitAfter(100), 60 * 60_000);
});
