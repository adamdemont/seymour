import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from './testing.js';
import { premieresToOffer, anniversariesToOffer } from './occasions.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 11, 15); // 10 AM in New York

function item(/** @type {any} */ db, /** @type {Record<string, any>} */ v) {
  const cols = Object.keys(v);
  db.exec({ sql: `INSERT INTO Posts (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(v) });
  return db.selectValue('SELECT last_insert_rowid()');
}

test('premieres and streams coming up are offered once, until made into events', async () => {
  const db = await openLibrary();
  const add = (/** @type {string} */ k, /** @type {string} */ kind, /** @type {number} */ startsAt) => {
    const id = item(db, { Key: k, Section: 'Videos', Kind: kind, Title: k, PublishedAt: NOW });
    db.exec({ sql: "INSERT INTO VideoDetails (PostID, Platform, VideoID, StartsAt) VALUES (?, 'YouTube', ?, ?)", bind: [id, k, startsAt] });
    return id;
  };
  const p = add('premiere', 'Premiere', NOW + DAY);
  add('stream-later', 'Live', NOW + 30 * DAY);
  add('ordinary', 'Video', NOW + DAY);
  add('past', 'Premiere', NOW - DAY);
  assert.deepEqual(premieresToOffer(db, NOW).map((o) => o.title), ['premiere']);
  item(db, { Key: 'ev', Section: 'Events', Kind: 'Occasion', Title: 'Premiere', PublishedAt: NOW, AddedBy: 'Occasion', OriginItemID: p });
  assert.deepEqual(premieresToOffer(db, NOW), []);
});

test('a favorite\'s anniversary in your time zone, in the coming week, whole years on', async () => {
  const db = await openLibrary();
  const ny = -300; // New York in November: UTC minus 5 hours
  // Saved at 11 PM New York time on November 13, 2024: November 14 in UTC.
  item(db, { Key: 'a', Section: 'Events', Kind: 'Event', Title: 'Star party', PublishedAt: NOW, FavoritedAt: Date.UTC(2024, 10, 14, 4) });
  item(db, { Key: 'b', Section: 'Articles', Kind: 'Post', Title: 'Too far off', PublishedAt: NOW, FavoritedAt: Date.UTC(2025, 0, 20) });
  item(db, { Key: 'c', Section: 'Articles', Kind: 'Post', Title: 'Saved last week', PublishedAt: NOW, FavoritedAt: NOW - 7 * DAY });
  const offers = anniversariesToOffer(db, NOW, ny);
  assert.deepEqual(offers.map((o) => [o.title, o.years]), [['Star party', 2]]);
  assert.equal(new Date(offers[0].on + ny * 60_000).getUTCDate(), 13, 'the 13th where you are, not the 14th in UTC');
});
