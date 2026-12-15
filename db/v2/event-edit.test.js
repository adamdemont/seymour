// An event you add yourself, then edit (Add for Events, Edit on its page): the edit reaches
// your other devices whole; Going, a favorite and when it was added stay as they were.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 26, 12);
const DAY = 86_400_000;

test('an event typed in, then edited on one device: both devices end the same, keeping Going, the favorite and its key', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const made = await store.addEvent({ title: 'Mom’s birthday', startsAt: Date.UTC(2026, 11, 1), endsAt: null, allDay: true, zone: null, place: 'Her place', summary: 'Call her', recurrence: 'RRULE:FREQ=YEARLY', url: null, uid: null, now: NOW });
  b.receive(a.make([...made.changes, ...store.going(made.key, 'Going'), ...store.favorite(made.key, NOW)]));
  // Edited on B: a time instead of all day, new notes, no repeat.
  a.receive(b.make(store.editEvent(made.key, { title: 'Mom’s 60th birthday', startsAt: NOW + 5 * DAY, endsAt: NOW + 5 * DAY + 2 * 3600_000, allDay: false, zone: 'America/New_York', place: 'The diner', summary: 'Bring the cake', recurrence: null }, { createdAt: NOW, publishedAt: NOW, externalId: `event:${made.key}`, url: null })));
  for (const d of [a, b]) {
    const r = d.db.selectObject(`SELECT i.Title AS title, i.AddedBy AS addedBy, i.CreatedAt AS createdAt, i.FavoritedAt AS favoritedAt, b.Summary AS summary, b.ExternalID AS externalId,
      e.StartsAt AS startsAt, e.IsAllDay AS allDay, e.Place AS place, e.Recurrence AS recurrence, e.Going AS going
      FROM Posts i JOIN EventDetails e ON e.PostID = i.ID JOIN PostBodies b ON b.PostID = i.ID WHERE i.Key = ?`, [made.key]);
    assert.deepEqual(r, { title: 'Mom’s 60th birthday', addedBy: 'You', createdAt: NOW, favoritedAt: NOW, summary: 'Bring the cake', externalId: `event:${made.key}`,
      startsAt: NOW + 5 * DAY, allDay: 0, place: 'The diner', recurrence: null, going: 'Going' });
  }
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
});
