// The journal on schema version 2: entries with links, "Write about this", tags, two
// devices editing and unlinking at once, Context, search, the timeline and On this day.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, openLibrary } from './testing.js';
import { totalsMismatches } from './totals.js';
import { contextFor } from './context.js';
import { searchLibrary } from './search.js';
import { journalTimeline, onThisDay } from './journal.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 14);

test('journal entries link to anything, sync, and show in Context and search', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Library', address: 'https://lib.example/cal.ics', format: 'iCal', now: NOW });
  const ev = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'u1', title: 'Story time', publishedAt: NOW, details: { StartsAt: NOW + 3600_000 } }, NOW);
  const person = await store.answerPerson({ newPersonName: 'Priya Nair', kind: 'Byline', value: 'Priya Nair', answer: 'Yes', now: NOW });
  const task = store.addTask({ title: 'Bring the kids', now: NOW });
  const about = store.writeAbout({ itemKey: ev.key, title: 'Story time', quote: 'Free, all ages', date: '2026-11-14', now: NOW });
  const plain = store.addJournalEntry({ date: '2025-11-14', title: 'A year ago', body: 'Went to the seed swap.', links: [{ table: 'People', key: person.personKey }, { table: 'Tasks', key: task.key }], now: NOW });
  const setup = a.make([...cal.changes, ev.change, ...person.changes, ...task.changes, ...about.changes, ...plain.changes,
    { o: 'put', t: 'Tags', k: 'family', v: { Name: 'family', CreatedAt: NOW } }, ...store.tagJournal(about.key, 'family', true, NOW)]);
  b.receive(setup);
  // At once: A finishes the entry; B unlinks the task from the other one.
  const edit = a.make(store.editJournalEntry(about.key, { body: '> Free, all ages\n\nThe kids loved the puppets.', status: 'Final' }));
  const unlink = b.make(store.linkJournal(plain.key, 'Tasks', task.key, false));
  a.receive(unlink); b.receive(edit);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  for (const d of [a, b]) {
    assert.deepEqual(totalsMismatches(d.db), []);
    const ctx = contextFor(d.db, d.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [ev.key]));
    assert.deepEqual(ctx?.yours.journal.map((j) => [j.date, j.status]), [['2026-11-14', 'Final']], 'the entry shows in the event\'s Context');
    assert.deepEqual(searchLibrary(d.db, 'puppets').journal.map((j) => j.date), ['2026-11-14']);
    const days = journalTimeline(d.db);
    assert.deepEqual(days.map((e) => e.date), ['2026-11-14', '2025-11-14']);
    assert.deepEqual(days[0].links.map((/** @type {any} */ l) => [l.kind, l.name]), [['Posts', 'Story time']]);
    assert.deepEqual(days[1].links.map((/** @type {any} */ l) => [l.kind, l.name]), [['People', 'Priya Nair']], 'the task was unlinked');
    assert.deepEqual(onThisDay(d.db, '2026-11-14').map((e) => [e.title, e.yearsAgo]), [['A year ago', 1]]);
    assert.equal(d.db.selectValue('SELECT count(*) FROM JournalTags'), 1);
  }
  assert.throws(() => store.addJournalEntry({ date: '11/14/2026', now: NOW }), /Not a day/);
  assert.throws(() => store.linkJournal(about.key, 'Settings', 'x'), /can't link/);
});

test('emptying the Trash removes a deleted entry and its links', async () => {
  const { emptyTrash } = await import('./trash.js');
  const db = await openLibrary();
  db.exec("INSERT INTO JournalEntries (Key, Body, EntryDate, TrashedAt) VALUES ('j', 'x', '2026-11-01', 1)");
  db.exec("INSERT INTO JournalLinks (Key, EntryID, TargetTable, TargetKey, LinkedAt) VALUES ('j Posts i', 1, 'Posts', 'i', 1)");
  assert.deepEqual(emptyTrash(db, 2), { JournalEntries: ['j'] });
  assert.equal(db.selectValue('SELECT count(*) FROM JournalLinks'), 0);
});
