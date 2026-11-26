// On this day for your notes (14.2.1): highlights and notes made on this day in earlier
// years, by the day here; the nearest year first; nothing trashed, wordless or from today.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import * as store from './store.js';
import { sameDayBefore } from '../../core/time.js';

process.env.TZ = 'America/New_York';

const DAY = 86_400_000;
// 10 PM on November 25, 2026 in New York (already the 26th in UTC).
const NOW = Date.UTC(2026, 10, 26, 3, 0);
const at = (/** @type {number} */ y, /** @type {number} */ m, /** @type {number} */ d, h = 12) => new Date(y, m - 1, d, h).getTime();

test('sameDayBefore: this day here in each earlier year; a February 29 only in leap years', () => {
  const days = sameDayBefore('2026-11-25', 3);
  assert.deepEqual(days.map((x) => x[2]), [1, 2, 3]);
  assert.deepEqual(days[0], [at(2025, 11, 25, 0), at(2025, 11, 26, 0), 1]);
  assert.deepEqual(sameDayBefore('2028-02-29', 8).map((x) => x[2]), [4, 8], 'only 2024 and 2020 have a February 29');
});

test('notes.onThisDay: what you highlighted and noted on this day in earlier years, the nearest year first', async () => {
  const d = await syncDevice(0, { now: () => NOW });
  const src = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Garden notes', address: 'https://garden.example/feed', format: 'RSS', now: at(2023, 1, 1) });
  d.change(src.changes);
  const art = await store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: 'a1', title: 'Planting garlic', publishedAt: at(2023, 1, 1) }, at(2023, 1, 1));
  const gone = await store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: 'a2', title: 'Thrown out', publishedAt: at(2023, 1, 1) }, at(2023, 1, 1));
  d.change([art.change, gone.change]);
  const mk = (/** @type {string | null} */ quote, /** @type {number} */ when, item = art.key, note = /** @type {string | null} */ (null)) => store.addMoment({ kind: quote ? 'Highlight' : 'Note', itemKey: item, quote, note, now: when });
  const marks = {
    lastYear: mk('Plant cloves pointy end up', at(2025, 11, 25, 23, 30)), // 11:30 PM here: still the 25th
    threeYears: mk(null, at(2023, 11, 25, 8), art.key, 'Try the hardneck kind'),
    dayAfter: mk('Mulch after the first frost', at(2025, 11, 26, 0, 30)), // 12:30 AM on the 26th here
    today: mk('Made today', NOW - 60_000),
    trashedItem: mk('On a trashed article', at(2024, 11, 25), gone.key),
    bare: store.addMoment({ kind: 'Bookmark', itemKey: art.key, atSeconds: 30, now: at(2024, 11, 25) }),
  };
  d.change([...Object.values(marks).flatMap((m) => m.changes), ...store.trashItems([gone.key], NOW - DAY)]);
  const rows = d.ops.query('notes.onThisDay', { days: sameDayBefore('2026-11-25'), limit: 5 });
  assert.deepEqual(rows.map((/** @type {any} */ r) => [r.quote ?? r.note, r.yearsAgo]), [['Plant cloves pointy end up', 1], ['Try the hardneck kind', 3]]);
  assert.equal(rows[0].itemTitle, 'Planting garlic');
  assert.deepEqual(d.ops.query('notes.onThisDay', { days: [], limit: 5 }), [], 'no days, nothing');
  d.close();
});
