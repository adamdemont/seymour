import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from './testing.js';
import { alsoByThem } from './context.js';

const NOW = Date.UTC(2026, 10, 11);
function add(/** @type {any} */ db, /** @type {string} */ table, /** @type {Record<string, any>} */ v) {
  const cols = Object.keys(v);
  db.exec({ sql: `INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`, bind: Object.values(v) });
  return db.selectValue('SELECT last_insert_rowid()');
}

test('a source page\'s Also by them: the people behind it, their other sources, and cross-posting', async () => {
  const db = await openLibrary();
  const src = (/** @type {string} */ k, /** @type {string} */ section, extra = {}) => add(db, 'Feeds', { Key: k, Section: section, SourceKind: 'Site', Name: k, FeedURL: `https://${k}.example`, FeedFormat: 'RSS', ...extra });
  const blog = src('byte', 'Articles');
  const show = src('srs', 'Podcasts');
  const gone = src('oldblog', 'Articles', { TrashedAt: NOW });
  const mirror = src('mirror', 'Articles');
  let n = 0;
  const item = (/** @type {number} */ s, /** @type {string} */ section, v = {}) => add(db, 'Posts', { Key: `i${(n += 1)}`, FeedID: s, Section: section, Kind: 'Post', Name: `t${n}`, PublishedAt: NOW - n, ...v });
  item(blog, 'Articles', { AuthorName: 'Priya N.', StoryHash: 7 });
  const ep = item(show, 'Podcasts');
  add(db, 'EpisodeDetails', { PostID: ep, AudioURL: 'a.mp3', People: JSON.stringify([{ name: 'Priya Nair', role: 'guest' }]) });
  item(gone, 'Articles', { AuthorName: 'Priya N.' });
  item(mirror, 'Articles', { StoryHash: 7 });
  const priya = add(db, 'People', { Key: 'p', Name: 'Priya Nair' });
  add(db, 'PersonIdentities', { Key: 'x1', PersonID: priya, Kind: 'Byline', Value: 'priya n.', Answer: 'Yes' });
  add(db, 'PersonIdentities', { Key: 'x2', PersonID: priya, Kind: 'Guest', Value: 'priya nair', Answer: 'Yes' });
  const r = alsoByThem(db, blog);
  assert.deepEqual(r.people.map((p) => p.name), ['Priya Nair']);
  assert.deepEqual(r.people[0].sources.map((/** @type {any} */ s) => [s.name, s.section, s.following]), [['oldblog', 'Articles', 0], ['srs', 'Podcasts', 1]],
    'her other sources, with whether you still follow each (Also follow)');
  assert.deepEqual(r.crossPosted.map((s) => s.name), ['mirror']);
  assert.deepEqual(alsoByThem(db, show).people[0].sources.map((/** @type {any} */ s) => s.name), ['byte', 'oldblog']);
  assert.deepEqual(alsoByThem(db, mirror).people, [], 'nobody behind the mirror');
});
