import test from 'node:test';
import assert from 'node:assert/strict';
import { between, first, last } from './position.js';

test('a position sorts between its neighbors, however many times it is squeezed', () => {
  assert.equal(between(null, null), 'V');
  let lo = 'V'; let hi = 'W';
  for (let i = 0; i < 200; i++) {
    const m = between(lo, hi);
    assert.ok(lo < m && m < hi, `${lo} < ${m} < ${hi}`);
    if (i % 2) lo = m; else hi = m;
  }
  const list = ['3', 'a', 'a0', 'b'];
  assert.ok(first(list) < '3');
  assert.ok(last(list) > 'b');
  assert.ok(between('a', 'a1') > 'a' && between('a', 'a1') < 'a1');
  assert.ok(between('azzz', 'b') > 'azzz' && between('azzz', 'b') < 'b');
  assert.throws(() => between('b', 'a'));
});
