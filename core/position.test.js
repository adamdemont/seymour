import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between, spread } from './position.js';

test('a position fits between its neighbors, however often', () => {
  let a = '';
  let b = '';
  const list = [];
  for (let i = 0; i < 40; i++) { const p = between(a, b); assert.ok(p > a && (!b || p < b), `${a} < ${p} < ${b}`); list.push(p); a = p; }
  // Squeezing between two close neighbors keeps working.
  let lo = list[10], hi = list[11];
  for (let i = 0; i < 40; i++) { const p = between(lo, hi); assert.ok(p > lo && p < hi, `${lo} < ${p} < ${hi}`); lo = p; }
  assert.equal(between('', ''), 'i');
  assert.ok(between('', 'i') < 'i');
});

test('spread gives ordered, distinct positions', () => {
  for (const n of [12, 70]) { const q = spread(n); assert.deepEqual([...q].sort(), q); assert.equal(new Set(q).size, n); assert.ok(q.every((x) => !x.endsWith('0'))); }
  const p = spread(12);
  assert.deepEqual([...p].sort(), p);
  assert.equal(new Set(p).size, 12);
});
