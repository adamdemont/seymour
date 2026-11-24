// Archived copies of dead links (6.8): the Wayback Machine's closest copy, on https.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waybackQuery, closestCopy } from './archive.js';

test('the closest copy that answered 200, on https, with when it was taken', () => {
  const got = closestCopy({ url: 'deepsky.example/ring', archived_snapshots: { closest: { status: '200', available: true, url: 'http://web.archive.org/web/20250102030405/https://deepsky.example/ring', timestamp: '20250102030405' } } });
  assert.deepEqual(got, { url: 'https://web.archive.org/web/20250102030405/https://deepsky.example/ring', at: Date.UTC(2025, 0, 2, 3, 4, 5) });
});

test('none when there is no copy, it was an error page, or it points elsewhere', () => {
  assert.equal(closestCopy({ archived_snapshots: {} }), null);
  assert.equal(closestCopy(null), null);
  assert.equal(closestCopy({ archived_snapshots: { closest: { status: '404', available: true, url: 'http://web.archive.org/web/2025/x', timestamp: '2025' } } }), null);
  assert.equal(closestCopy({ archived_snapshots: { closest: { status: '200', available: true, url: 'https://evil.example/web/2025/x', timestamp: '20250101' } } }), null);
  assert.equal(closestCopy({ archived_snapshots: { closest: { status: '200', available: true, url: 'javascript:alert(1)', timestamp: '20250101' } } }), null);
});

test('the address asked carries the page\'s', () => {
  assert.equal(waybackQuery('https://deepsky.example/ring?a=1'), 'https://archive.org/wayback/available?url=https%3A%2F%2Fdeepsky.example%2Fring%3Fa%3D1');
});
