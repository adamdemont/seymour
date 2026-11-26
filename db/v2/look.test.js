// Look again (3.5.3): a few of your older moments, a different few each day. Only those with
// words, made before today, on nothing trashed or private; the same few all day.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import * as store from './store.js';
import { lookDay } from '../../app/look.js';

process.env.TZ = 'America/New_York';

const DAY = 86_400_000;
// 10 PM on November 25 in New York (already November 26 in UTC).
const NOW = Date.UTC(2026, 10, 26, 3, 0);

test('Look again: older moments with words, a stable few for the day, others the next day; today\'s, trashed and wordless ones wait or stay out', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const src = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Notes daily', address: 'https://notes.example/feed.xml', format: 'RSS', now: NOW - 90 * DAY });
  d.change(src.changes);
  const art = await store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: 'a1', title: 'On gardens', publishedAt: NOW - 80 * DAY }, NOW - 80 * DAY);
  const gone = await store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: 'a2', title: 'Thrown out', publishedAt: NOW - 80 * DAY }, NOW - 80 * DAY);
  d.change([art.change, gone.change]);
  /** @type {string[]} */ const older = [];
  for (let n = 0; n < 40; n++) {
    const m = store.addMoment({ kind: n % 3 ? 'Highlight' : 'Note', itemKey: art.key, quote: n % 3 ? `Line ${n}` : null, note: n % 3 ? null : `Thought ${n}`, now: NOW - (60 - n) * DAY });
    d.change(m.changes);
    older.push(m.key);
  }
  // Made this evening (after midnight here): waits until tomorrow.
  const tonight = store.addMoment({ kind: 'Highlight', itemKey: art.key, quote: 'Just now', now: NOW - 60_000 });
  // A bookmark with only a time: nothing to read again.
  const bare = store.addMoment({ kind: 'Bookmark', itemKey: art.key, atSeconds: 90, now: NOW - 30 * DAY });
  // On an item in the Trash.
  const trashed = store.addMoment({ kind: 'Highlight', itemKey: gone.key, quote: 'In the bin', now: NOW - 30 * DAY });
  d.change([...tonight.changes, ...bare.changes, ...trashed.changes, ...store.trashItems([gone.key], NOW - DAY)]);

  const few = (/** @type {number} */ at, limit = 5) => d.ops.query('notes.lookAgain', { ...lookDay(at), limit }).map((/** @type {any} */ r) => r.key);
  const today = few(NOW);
  assert.equal(today.length, 5);
  assert.ok(today.every((k) => older.includes(k)), 'only older moments with words, on nothing trashed');
  assert.deepEqual(few(NOW + 60 * 60_000), today, 'the same few all day');
  // The day is this device's: 10 PM here is still November 25, though it's the 26th in UTC.
  assert.equal(lookDay(NOW).before, new Date(2026, 10, 25).getTime());
  const tomorrow = few(NOW + DAY);
  assert.notDeepEqual(tomorrow, today, 'a different few the next day');
  const all = few(NOW + DAY, 100);
  assert.ok(all.includes(tonight.key), 'what you made this evening shows from tomorrow');
  assert.ok(!all.includes(bare.key) && !all.includes(trashed.key), 'no bare bookmark, nothing on a trashed item');
  assert.equal(all.length, 41);
  // Over a week, the shuffle reaches well past the same few.
  const week = new Set(Array.from({ length: 7 }, (_, i) => few(NOW + i * DAY)).flat());
  assert.ok(week.size >= 20, `a week shows ${week.size} different moments`);
  d.close();
});
