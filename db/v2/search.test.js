import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from './testing.js';
import { parseQuery, searchLibrary, contextLine } from './search.js';

const NOW = Date.UTC(2026, 10, 11);

function add(/** @type {any} */ db, /** @type {string} */ table, /** @type {Record<string, any>} */ v) {
  const cols = Object.keys(v);
  db.exec({ sql: `INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(v) });
  return db.selectValue('SELECT last_insert_rowid()');
}
const DETAIL = { Articles: ['ArticleDetails', {}], Podcasts: ['EpisodeDetails', { AudioURL: 'a.mp3' }], Forums: ['ThreadDetails', {}] };
let n = 0;
function item(/** @type {any} */ db, /** @type {string} */ section, /** @type {Record<string, any>} */ v, /** @type {Record<string, any>} */ body = {}) {
  const id = add(db, 'Items', { Key: `i${(n += 1)}`, Section: section, Kind: 'Post', Title: 'x', PublishedAt: NOW - n * 1000, ...v });
  add(db, 'ItemBodies', { ItemID: id, ExternalID: `e${n}`, ...body });
  const [t, d] = DETAIL[section]; add(db, t, { ItemID: id, ...d });
  return id;
}

test('the box: words, phrases, operators', () => {
  const q = parseQuery('tag:#backups source:"Self-Hosted Forum" in:podcasts "restore test" is:unread is:saved after:2026-11-01 drill');
  assert.deepEqual([q.tag, q.source, q.section, q.phrases, q.unread, q.saved, q.after, q.words],
    ['backups', 'Self-Hosted Forum', 'Podcasts', ['restore test'], true, true, Date.parse('2026-11-01'), ['drill']]);
  assert.equal(contextLine('A long text about the monthly restore drill that we keep doing', ['restore']).includes('restore drill'), true);
});

test('library search: grouped by section, newest first, context, filters, and your notes, tasks and things', async () => {
  const db = await openLibrary();
  const src = add(db, 'Sources', { Key: 's', Section: 'Forums', SourceKind: 'Forum', Name: 'Self-Hosted Forum', Address: 'https://f.example/rss', Format: 'RSS' });
  const a = item(db, 'Articles', { Title: 'Backups that restore' }, { Content: '<p>Run a <b>restore</b> drill every month, or the backup isn’t one.</p>' });
  const p = item(db, 'Podcasts', { Title: 'The backup that wasn’t' }, { Transcript: 'we never tested the restore and the café photos were gone' });
  const f = item(db, 'Forums', { Title: 'What are you backing up to?', SourceID: src, ReadAt: NOW }, { Summary: 'restore questions' });
  item(db, 'Articles', { Title: 'Restore in the Trash', TrashedAt: NOW }, { Content: 'restore' });
  const tag = add(db, 'Tags', { Key: 't', Name: 'backups' });
  add(db, 'ItemTags', { ItemID: p, TagID: tag });
  add(db, 'Moments', { Key: 'm', Kind: 'Highlight', ItemID: a, Quote: 'Run a restore drill every month' });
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
});
