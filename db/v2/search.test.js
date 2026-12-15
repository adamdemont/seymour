import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from './testing.js';
import { parseQuery, searchLibrary, contextLine, dateWord } from './search.js';

const NOW = Date.UTC(2026, 10, 11);

function add(/** @type {any} */ db, /** @type {string} */ table, /** @type {Record<string, any>} */ v) {
  const cols = Object.keys(v);
  db.exec({ sql: `INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(v) });
  return db.selectValue('SELECT last_insert_rowid()');
}
const DETAIL = { Articles: ['ArticleDetails', {}], Podcasts: ['EpisodeDetails', { AudioURL: 'a.mp3' }], Forums: ['ThreadDetails', {}] };
let n = 0;
function item(/** @type {any} */ db, /** @type {string} */ section, /** @type {Record<string, any>} */ v, /** @type {Record<string, any>} */ body = {}) {
  const id = add(db, 'Posts', { Key: `i${(n += 1)}`, Section: section, Kind: 'Post', Title: 'x', PublishedAt: NOW - n * 1000, ...v });
  add(db, 'PostBodies', { PostID: id, ExternalID: `e${n}`, ...body });
  const [t, d] = DETAIL[section]; add(db, t, { PostID: id, ...d });
  return id;
}

test('the box: words, phrases, operators', () => {
  const q = parseQuery('tag:#backups source:"Self-Hosted Forum" in:podcasts "restore test" is:unread is:saved after:2026-11-01 drill');
  assert.deepEqual([q.tag, q.source, q.section, q.phrases, q.unread, q.saved, q.after, q.words],
    ['backups', 'Self-Hosted Forum', 'Podcasts', ['restore test'], true, true, new Date(2026, 10, 1).getTime(), ['drill']], 'a date is from the start of that day, here');
  assert.equal(contextLine('A long text about the monthly restore drill that we keep doing', ['restore']).includes('restore drill'), true);
});

test('library search: grouped by section, newest first, context, filters, and your notes, tasks and things', async () => {
  const db = await openLibrary();
  const src = add(db, 'Feeds', { Key: 's', Section: 'Forums', SourceKind: 'Forum', Name: 'Self-Hosted Forum', FeedURL: 'https://f.example/rss', FeedFormat: 'RSS' });
  const a = item(db, 'Articles', { Title: 'Backups that restore' }, { Content: '<p>Run a <b>restore</b> drill every month, or the backup isn’t one.</p>' });
  const p = item(db, 'Podcasts', { Title: 'The backup that wasn’t' }, { Transcript: 'we never tested the restore and the café photos were gone' });
  const f = item(db, 'Forums', { Title: 'What are you backing up to?', FeedID: src, ReadAt: NOW }, { Summary: 'restore questions' });
  item(db, 'Articles', { Title: 'Restore in the Trash', TrashedAt: NOW }, { Content: 'restore' });
  const tag = add(db, 'Tags', { Key: 't', Name: 'backups' });
  add(db, 'PostTags', { PostID: p, TagID: tag });
  add(db, 'Highlights', { Key: 'm', Kind: 'Highlight', PostID: a, Quote: 'Run a restore drill every month' });
  add(db, 'Tasks', { Key: 'k', Title: 'Set up a restore test' });
  add(db, 'Categories', { Key: 'c', Name: 'Restore projects' });

  const r = searchLibrary(db, 'restor');
  assert.deepEqual(r.counts, { Articles: 1, Podcasts: 1, Forums: 1 }, 'the last word as a prefix, the Trash left out');
  assert.deepEqual(r.items.map((x) => x.id), [a, p, f], 'newest first');
  assert.match(r.items[0].context, /restore drill/);
  assert.match(r.items[1].context, /tested the restore/);
  assert.equal(r.notes.length, 1);
  assert.deepEqual(r.tasks.map((t) => t.title), ['Set up a restore test']);
  assert.deepEqual(r.things.map((t) => `${t.kind}: ${t.name}`), ['Category: Restore projects']);
  assert.deepEqual(searchLibrary(db, 'restore', { section: 'Podcasts' }).items.map((x) => x.id), [p], 'a section chip');
  assert.deepEqual(searchLibrary(db, 'cafe').items.map((x) => x.id), [p], 'accents ignored');
  assert.deepEqual(searchLibrary(db, 'restore is:unread').items.map((x) => x.id), [a, p]);
  assert.deepEqual(searchLibrary(db, 'tag:backups').items.map((x) => x.id), [p]);
  assert.deepEqual(searchLibrary(db, 'source:self-hosted restore').items.map((x) => x.id), [f]);
  assert.deepEqual(searchLibrary(db, '"restore drill"').items.map((x) => x.id), [a]);
  assert.deepEqual(searchLibrary(db, 'in:podcasts restore').items.map((x) => x.id), [p]);
  assert.deepEqual(searchLibrary(db, '').items, [], 'nothing typed, nothing found');
  // in:notes, in:tasks, in:journal: that group alone; is:highlight and the other kinds of note, with words or without.
  add(db, 'Highlights', { Key: 'n', Kind: 'Note', PostID: p, Note: 'Ask about restore costs' });
  add(db, 'Highlights', { Key: 'b', Kind: 'Bookmark', PostID: p, AtSeconds: 90 });
  const notesOnly = searchLibrary(db, 'in:notes restore');
  assert.deepEqual([notesOnly.items, notesOnly.tasks, notesOnly.journal, notesOnly.things], [[], [], [], []], 'only notes');
  assert.deepEqual(notesOnly.notes.map((m) => m.key).sort(), ['m', 'n']);
  assert.deepEqual(searchLibrary(db, 'is:highlight restore').notes.map((m) => m.key), ['m']);
  assert.deepEqual(searchLibrary(db, 'is:note').notes.map((m) => m.key), ['n'], 'no words: every note of that kind');
  assert.deepEqual(searchLibrary(db, 'is:bookmark').notes.map((m) => m.key), ['b']);
  assert.equal(searchLibrary(db, 'in:notes').notes.length, 3, 'in:notes alone: your latest notes');
  const tasksOnly = searchLibrary(db, 'in:tasks restore');
  assert.deepEqual([tasksOnly.items.length, tasksOnly.notes.length, tasksOnly.tasks.map((t) => t.title)], [0, 0, ['Set up a restore test']]);
  assert.deepEqual(searchLibrary(db, 'in:journal restore').notes, []);
  assert.equal(parseQuery('in:tasks').group, 'tasks');
  assert.deepEqual([parseQuery('is:highlights').moment, parseQuery('is:highlights').group], ['Highlight', 'notes']);
});

test('dates in words: today, last week, a month by name, and in the box', () => {
  const now = new Date(2026, 10, 16, 15).getTime(); // a Monday afternoon
  const at = (/** @type {number} */ y, /** @type {number} */ m, /** @type {number} */ d) => new Date(y, m, d).getTime();
  assert.deepEqual(dateWord('today', now), { after: at(2026, 10, 16), before: at(2026, 10, 17) });
  assert.deepEqual(dateWord('last week', now), { after: at(2026, 10, 9), before: at(2026, 10, 16) });
  assert.deepEqual(dateWord('October', now), { after: at(2026, 9, 1), before: at(2026, 10, 1) });
  assert.deepEqual(dateWord('december', now), { after: at(2025, 11, 1), before: at(2026, 0, 1) }, 'the most recent December');
  assert.deepEqual(dateWord('2026-03', now), { after: at(2026, 2, 1), before: at(2026, 3, 1) });
  const q = parseQuery('restore drill in October', now, true);
  assert.deepEqual([q.words, q.after, q.before], [['restore', 'drill'], at(2026, 9, 1), at(2026, 10, 1)]);
  assert.deepEqual(parseQuery('backups last week', now, true).after, at(2026, 10, 9));
  assert.deepEqual(parseQuery('backups last week', now).words, ['backups', 'last', 'week'], 'a section\'s own search keeps them as words');
  assert.equal(parseQuery('after:yesterday', now).after, at(2026, 10, 15));
});

test('a hit in a transcript: the line it\'s in, and its time', async () => {
  const db = await openLibrary();
  item(db, 'Podcasts', { Title: 'Episode 12' }, { Transcript: '0|Ana|Welcome back\n74.6|Ana|we tested the restore last night\n90|Ben|and it worked' });
  const r = searchLibrary(db, 'restore');
  assert.equal(r.items[0].at, 74);
  assert.equal(r.items[0].context, 'we tested the restore last night');
  assert.ok(r.items[0].key);
});

test('did you mean: the nearest words the library holds', async () => {
  const db = await openLibrary();
  item(db, 'Articles', { Title: 'Seeing the Ring Nebula' }, { Content: '<p>The nebula is a shell of gas around a dying star.</p>' });
  item(db, 'Articles', { Title: 'Telescopes for beginners' }, { Content: '<p>A small telescope shows the nebula too.</p>' });
  const r = searchLibrary(db, 'nebual telscope');
  assert.equal(r.items.length, 0);
  assert.equal(r.didYouMean, 'nebula telescope');
  assert.equal(searchLibrary(db, 'nebula').didYouMean, null, 'found: nothing to suggest');
  assert.equal(searchLibrary(db, 'zzzzzz').didYouMean, null, 'nothing near');
});
