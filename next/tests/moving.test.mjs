// Moving from the live app to this one: its own files, written by its own code, come in whole.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { readText, guessTable, lineUp, bringIn, rowFrom } from '../app/core/importer.js'; import { asDay } from '../app/core/dates.js'; import { tasksCsv } from '../../core/task-io.js';
import { journalFile } from '../../core/takeout.js'; import { notesMarkdown, bookmarksHtml } from '../../core/saved-io.js'; import { journalOf, notesOf, packsIn } from '../app/core/otherapps.js'; import { saveFrom } from '../app/core/query.js'; import K04 from '../app/modules/K04.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url)));

test('tasks keep their names, days, projects and whether they are finished', () => {
  const s = new Store(structuredClone(tables)); const done = Date.parse('2026-12-20T15:00:00Z');
  const text = tasksCsv([{ key: 'a', title: 'Renew the library card', status: 'Open', dueAt: Date.parse('2027-01-20T17:00:00Z'), priority: 4, project: 'House', notes: 'Bring ID' }, { key: 'b', title: 'Call the roofer', status: 'Done', project: 'House', completedAt: done }]);
  const { head, data } = readText(text, null); const table = guessTable(head); assert.equal(table, 'Tasks'); const map = lineUp(s, table, head, (t, n) => n, null, data); const r = bringIn(s, { table, map, head, data, fileName: 'tasks.csv' });
  assert.equal(r.added, 2); assert.deepEqual(r.skipped, []); const [a, b] = s.all('Tasks');
  assert.equal(a.Name, 'Renew the library card'); assert.equal(asDay(a.DueDate), '2027-01-20'); assert.equal(a.Priority, 'High'); assert.equal(a.Description, 'Bring ID'); assert.equal(a.Status, 'Not started');
  assert.equal(b.Status, 'Completed', 'a finished task never comes back as one to do'); assert.equal(asDay(b.CompletedAt), asDay(done)); assert.equal(s.all('Projects').length, 1); assert.equal(a.ProjectID, b.ProjectID);
  s.undo(); assert.equal(s.all('Tasks').length + s.all('Projects').length, 0, 'one undo takes it all out');
});

test('other apps\' words for how far along a task is', () => {
  const s = new Store(structuredClone(tables)); const word = (v) => rowFrom(s, 'Tasks', { 0: 'Status' }, [v]).Status;
  assert.deepEqual(['Done', 'Dropped', 'Cancel' + 'led', 'Doing', 'Waiting', 'completed'].map(word), ['Completed', 'Canceled', 'Canceled', 'In progress', 'On hold', 'Completed']); assert.equal(word('Open'), undefined);
});

test('journal entries keep their day, title, tags and drafts, and come in once', () => {
  const files = [{ date: '2026-03-04', title: 'Snow: day two', status: 'Final', body: '# Morning\nWe stayed in.', tags: ['winter', 'home'] }, { date: '2026-03-05', status: 'Draft', body: 'Half a thought' }].map(journalFile);
  const s = new Store(structuredClone(tables)); s.save('Journals', { Name: 'My days', JournalType: 'Daily' }); const tool = K04.tools.find((t) => t.key === 'bring-in'); const jj = s.all('Journals')[0].ID; const text = journalOf(files);
  const plan = tool.run({ text, journal: jj }, { store: s, today: '2026-12-31' }); assert.equal(plan.save.rows.filter((r) => r.table === 'JournalEntries').length, 2);
  const [a, b] = plan.save.rows.filter((r) => r.table === 'JournalEntries').map((r) => r.set); assert.equal(a.EntryDate, '2026-03-04'); assert.equal(a.Name, 'Snow: day two'); assert.match(a.Content, /# Morning/); assert.equal(b.Status, 'Draft'); assert.equal(a.Status, undefined);
  assert.deepEqual(plan.save.rows.filter((r) => r.table === 'Tags').map((r) => r.set.Name), ['winter', 'home']);
  s.save('JournalEntries', a); s.save('JournalEntries', b); assert.equal((tool.run({ text, journal: jj }, { store: s, today: '2026-12-31' }).save?.rows ?? []).filter((r) => r.table === 'JournalEntries').length, 0);
});

const comeIn = (s, text, table0, fileName) => { const { table: t0, head, data } = readText(text, null); const table = t0 ?? table0 ?? guessTable(head); return { table, ...bringIn(s, { table, map: lineUp(s, table, head, (t, n) => n, null, data), head, data, fileName }) }; };
test('notes keep their words, day and the page they are about, and come in once', () => {
  const at = Date.parse('2026-05-06T15:00:00Z'); const text = notesMarkdown([{ key: 'a', itemTitle: 'How bridges stand', sourceName: 'Structures', section: 'articles', url: 'https://example.com/bridges', link: 'https://seymourfeeds.com/#x', quote: 'Arches push', note: 'Show the kids, "soon"', kind: 'Highlight', createdAt: at }]);
  const s = new Store(structuredClone(tables)); const csv = notesOf([{ name: 'notes/Articles.md', text }, { name: 'plain.md', text: '# Paint\nFront door is green' }]); const r = comeIn(s, csv, null, 'notes'); assert.equal(r.table, 'Notes'); assert.equal(r.added, 2); assert.deepEqual(r.skipped, []);
  const [a, b] = s.all('Notes'); assert.equal(a.Name, 'How bridges stand'); assert.match(a.Content, /^> Arches push\nShow the kids, "soon"/); assert.equal(a.SourceURL, 'https://example.com/bridges'); assert.equal(asDay(a.NoteDate), '2026-05-06'); assert.equal(b.Name, 'Paint'); assert.equal(b.Content, 'Front door is green');
  assert.equal(comeIn(s, csv, null, 'notes').added, 0);
});

test('favorites and browser bookmarks keep the page, the day and why, and come in once', () => {
  const text = bookmarksHtml([{ section: 'articles', url: 'https://example.com/a?x=1&y=2', title: 'Soup & bread', favoritedAt: Date.parse('2026-02-03T15:00:00Z'), tags: 'food, winter', why: 'For Sunday' }], 'Favorites');
  const s = new Store(structuredClone(tables)); const r = comeIn(s, text, null, 'favorites.html'); assert.equal(r.table, 'Posts'); assert.equal(r.added, 1); assert.deepEqual(r.skipped, []); const [p] = s.all('Posts');
  assert.equal(p.Name, 'Soup & bread'); assert.equal(p.PostURL, 'https://example.com/a?x=1&y=2'); assert.equal(asDay(p.SavedAt), '2026-02-03'); assert.equal(p.WhySaved, 'For Sunday\nTags: food, winter'); assert.equal(s.get('Feeds', p.FeedID).FeedType, 'Saved by you');
  assert.equal(comeIn(s, text, null, 'favorites.html').added, 0); assert.equal(s.all('Posts').length, 1); assert.equal(s.all('Feeds').length, 1);
});

test('a ZIP offers its journal, notes and favorites, and leaves out what the tasks file repeats', () => {
  assert.deepEqual(packsIn(['tasks.csv', 'journal/2026/a.md', 'notes/Articles.md', 'favorites.html', 'projects/House.md', 'README.md']).map((p) => [p.what, p.files.length]), [['journal', 1], ['notes', 1], ['favorites', 1]]);
});

test('the first journal entries a new library gets make their journal too', () => {
  const s = new Store(structuredClone(tables)); const text = journalOf([journalFile({ date: '2026-03-04', status: 'Final', body: 'Snow all day here' })]); const out = K04.tools.find((t) => t.key === 'bring-in').run({ text }, { store: s, today: '2026-12-31' });
  saveFrom(s, { name: 'Bring in a journal' }, out.save.rows); const [e] = s.all('JournalEntries'); assert.equal(s.get('Journals', e.JournalID).Name, 'My days'); s.undo(); assert.equal(s.all('JournalEntries').length + s.all('Journals').length, 0);
});
