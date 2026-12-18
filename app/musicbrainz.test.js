// MusicBrainz's answers, read as plain values: only its own ids make keys and links.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artistsFrom, albumsFrom, releasesFrom, newReleases, refresh, kept, KEEP_MS } from './musicbrainz.js';

const A = '5b11f4ce-a62d-471e-81fc-a69a8278c7da';
const B = 'f27ec8db-af05-4f36-916e-3d57f91ecf5e';

test('artists by name: ids checked, a line to tell them apart, odd ones left out', () => {
  const hits = artistsFrom({ artists: [
    { id: A, name: 'Nirvana', type: 'Group', country: 'US', 'life-span': { begin: '1987' }, disambiguation: '90s US grunge band' },
    { id: A, name: 'Nirvana again' },
    { id: 'not-an-id', name: 'Fake' },
    { id: B, name: '  ' },
  ] });
  assert.deepEqual(hits, [{ id: `mb-${A}`, name: 'Nirvana', detail: 'Group · US · 1987 · 90s US grunge band', values: { Name: 'Nirvana' } }]);
  assert.deepEqual(artistsFrom(null), []);
});

test('albums and EPs only, with their dates as given', () => {
  const list = releasesFrom({ 'release-groups': [
    { id: A, title: 'Bleach', 'primary-type': 'Album', 'first-release-date': '1989-06-15', 'secondary-types': [] },
    { id: B, title: 'Live at Reading', 'primary-type': 'Album', 'first-release-date': '2009', 'secondary-types': ['Live'] },
    { id: A, title: 'A single', 'primary-type': 'Single' },
    { id: 'x', title: 'Bad id', 'primary-type': 'Album' },
  ] });
  assert.deepEqual(list, [
    { id: A, title: 'Bleach', type: 'Album', date: '1989-06-15', extra: [] },
    { id: B, title: 'Live at Reading', type: 'Album', date: '2009', extra: ['Live'] },
  ]);
});

test('new and coming: the last 120 days and what is dated ahead, coming first', () => {
  const store = { [A]: { at: 0, list: [
    { id: '1', title: 'Old', type: 'Album', date: '2020-01-01', extra: [] },
    { id: '2', title: 'Recent', type: 'Album', date: '2026-10-01', extra: [] },
    { id: '3', title: 'Coming', type: 'EP', date: '2027-02-14', extra: [] },
    { id: '4', title: 'Next year', type: 'Album', date: '2027', extra: [] },
    { id: '5', title: 'No date', type: 'Album', date: null, extra: [] },
    { id: '6', title: 'This year, month unknown', type: 'Album', date: '2026', extra: [] },
  ] } };
  const got = newReleases([{ id: A, name: 'Band' }], store, '2026-12-16');
  assert.deepEqual(got.map((r) => [r.title, r.coming]), [['Coming', true], ['Next year', true], ['This year, month unknown', false], ['Recent', false]]);
});

test('refresh asks only for artists not asked today, one at a time, and lets go of unfollowed ones', async () => {
  /** @type {Record<string, string>} */ const mem = {};
  globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } });
  const asked = [];
  let now = 1_000_000_000_000;
  const fetchOne = async (/** @type {string} */ id) => { asked.push(id); return []; };
  const signal = new AbortController().signal;
  await refresh([A, B, 'junk'], { signal, now: () => now, onArtist: () => {}, fetchOne });
  assert.deepEqual(asked, [A, B]);
  await refresh([A], { signal, now: () => now + 60_000, onArtist: () => {}, fetchOne });
  assert.deepEqual(asked, [A, B], 'asked within a day: kept');
  assert.deepEqual(Object.keys(kept()), [A], 'B unfollowed: let go');
  await refresh([A], { signal, now: () => now + KEEP_MS + 1, onArtist: () => {}, fetchOne });
  assert.deepEqual(asked, [A, B, A]);
  delete globalThis.localStorage;
});

test('albums by name: their artists as credited, a link only from a checked id', () => {
  const hits = albumsFrom({ 'release-groups': [
    { id: A, title: 'Punisher', 'primary-type': 'Album', 'first-release-date': '2020-06-18', 'artist-credit': [{ name: 'Phoebe Bridgers', artist: { id: B, name: 'Phoebe Bridgers' } }] },
    { id: 'bad', title: 'Nope' },
  ] });
  assert.deepEqual(hits, [{ id: `mb-${A}`, name: 'Punisher', detail: 'Phoebe Bridgers · Album · 2020',
    values: { Title: 'Punisher', Artist: 'Phoebe Bridgers', Release: '2020-06-18', Link: `https://musicbrainz.org/release-group/${A}` } }]);
});
