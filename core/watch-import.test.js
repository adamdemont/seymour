import test from 'node:test';
import assert from 'node:assert/strict';
import { zipOf } from '../scripts/zip-testing.js';
import { readWatchHistory, bestMatch, letterboxdCsv } from './watch-import.js';
import { readZip, isZip } from './zip.js';

test('Letterboxd: watched films with their diary day, the watchlist, one entry a film', () => {
  const found = readWatchHistory([
    { name: 'letterboxd-x/watched.csv', text: 'Date,Name,Year,Letterboxd URI\n2024-01-05,Quiet Water,2024,https://boxd.it/a\n2023-02-01,"Fog, Again",2021,https://boxd.it/b\n' },
    { name: 'letterboxd-x/diary.csv', text: 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-01-06,Quiet Water,2024,https://boxd.it/c,4,,,2024-01-04\n' },
    { name: 'letterboxd-x/watchlist.csv', text: 'Date,Name,Year,Letterboxd URI\n2024-03-01,Harbor Lights,2025,https://boxd.it/d\n2024-03-01,Quiet Water,2024,https://boxd.it/a\n' },
  ]);
  assert.equal(found?.app, 'letterboxd');
  const by = Object.fromEntries((found?.titles ?? []).map((x) => [x.title, x]));
  assert.equal(Object.keys(by).length, 3);
  // The latest of what each file says, and watched wins over the watchlist.
  assert.equal(by['Quiet Water'].watchedAt, Date.UTC(2024, 0, 5, 12));
  assert.equal(by['Quiet Water'].watchlist, false);
  assert.equal(by['Fog, Again'].year, 2021);
  assert.deepEqual([by['Harbor Lights'].watchlist, by['Harbor Lights'].watchedAt], [true, null]);
});

test('IMDb: rated titles as watched, the watchlist by its Position column, shows kept apart, episodes skipped', () => {
  const found = readWatchHistory([
    { name: 'ratings.csv', text: '﻿Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year\ntt0000603,8,2024-05-02,Quiet Water,,u,Movie,7.1,104,2024\ntt0000606,7,2024-06-01,Small Talk,,u,TV Special,7,62,2026\ntt0000009,9,2024-06-02,Pilot,,u,TV Episode,8,50,2023\n' },
    { name: 'watchlist.csv', text: 'Position,Const,Created,Modified,Description,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year\n1,tt0000007,2024-01-01,,,The Lighthouse Keepers,,u,TV Series,8,50,2023\n' },
  ]);
  assert.equal(found?.app, 'imdb');
  assert.equal(found?.skipped, 1);
  const by = Object.fromEntries((found?.titles ?? []).map((x) => [x.imdb, x]));
  assert.deepEqual([by.tt0000603.kind, by.tt0000603.watchedAt], ['movie', Date.UTC(2024, 4, 2, 12)]);
  assert.equal(by.tt0000606.special, true);
  assert.deepEqual([by.tt0000007.kind, by.tt0000007.watchlist], ['show', true]);
});

test('Trakt: watched movies and shows with their episodes, history rows joined in, the watchlist', () => {
  const found = readWatchHistory([
    { name: 'watched-movies.json', text: JSON.stringify([{ plays: 1, last_watched_at: '2024-02-03T20:00:00.000Z', movie: { title: 'Quiet Water', year: 2024, ids: { tmdb: 603, imdb: 'tt0000603' } } }]) },
    { name: 'watched-shows.json', text: JSON.stringify([{ show: { title: 'The Lighthouse Keepers', year: 2023, ids: { tmdb: 7 } }, seasons: [{ number: 1, episodes: [{ number: 1, last_watched_at: '2024-01-01T00:00:00Z' }, { number: 2, last_watched_at: null }] }, { number: 0, episodes: [{ number: 1 }] }] }]) },
    { name: 'history.json', text: JSON.stringify([{ watched_at: '2024-01-09T00:00:00Z', type: 'episode', show: { title: 'The Lighthouse Keepers', year: 2023, ids: { tmdb: 7 } }, episode: { season: 1, number: 3 } }]) },
    { name: 'watchlist-movies.json', text: JSON.stringify([{ listed_at: '2024-03-01T00:00:00Z', type: 'movie', movie: { title: 'Harbor Lights', year: 2025, ids: { tmdb: 900 } } }]) },
    { name: 'notes.json', text: '{ not json' },
  ]);
  assert.equal(found?.app, 'trakt');
  const by = Object.fromEntries((found?.titles ?? []).map((x) => [x.title, x]));
  assert.deepEqual([by['Quiet Water'].tmdb, by['Quiet Water'].watchedAt], [603, Date.parse('2024-02-03T20:00:00.000Z')]);
  assert.deepEqual(by['The Lighthouse Keepers'].episodes?.map((e) => `${e.season}/${e.episode}`), ['1/1', '1/2', '1/3']);
  assert.equal(by['Harbor Lights'].watchlist, true);
});

test('files from none of the three are said so', () => {
  assert.equal(readWatchHistory([{ name: 'a.csv', text: 'title,url\nx,https://x' }]), null);
  assert.equal(readWatchHistory([]), null);
});

test('the best search result is the same kind and year, else the nearest year, else none', () => {
  const results = [{ type: 'tv', id: 1, name: 'Quiet Water', year: '2024' }, { type: 'movie', id: 2, name: 'Quiet Water', year: '1990' }, { type: 'movie', id: 3, name: 'Quiet Water', year: '2023' }];
  const x = /** @type {any} */ ({ kind: 'movie', title: 'Quiet Water', year: 2024 });
  assert.equal(bestMatch(results, x)?.id, 3);
  assert.equal(bestMatch(results, { ...x, year: 1990 })?.id, 2);
  assert.equal(bestMatch(results, { ...x, year: 2010 }), null);
  assert.equal(bestMatch(results, { ...x, year: null })?.id, 2);
  assert.equal(bestMatch(results, { ...x, kind: 'show' })?.id, 1);
});

const zip = zipOf;

test('a zip export is read: each file by name, its text inflated', async () => {
  const bytes = zip({ 'letterboxd/watched.csv': 'Date,Name,Year,Letterboxd URI\n2024-01-05,Quiet Water,2024,u\n', 'letterboxd/': '', 'README.txt': 'é and ü' });
  assert.equal(isZip(bytes), true);
  const files = readZip(bytes);
  assert.deepEqual(files.map((f) => f.name), ['letterboxd/watched.csv', 'README.txt']);
  assert.equal(await files[1].text(), 'é and ü');
  const found = readWatchHistory(await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))));
  assert.equal(found?.titles[0].title, 'Quiet Water');
  assert.throws(() => readZip(new Uint8Array(100)), /Not a zip/);
});

test('ratings come with them, as half stars 1 to 10: Letterboxd\'s doubled, its ratings file over the diary; IMDb\'s and Trakt\'s as they are', () => {
  const lb = readWatchHistory([
    { name: 'ratings.csv', text: 'Date,Name,Year,Letterboxd URI,Rating\n2024-02-01,Quiet Water,2024,https://boxd.it/a,4.5\n2024-02-01,Fog,2021,https://boxd.it/b,0.5\n' },
    { name: 'diary.csv', text: 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-01-06,Quiet Water,2024,https://boxd.it/c,3,,,2024-01-04\n2024-01-07,Plain,2020,https://boxd.it/e,,,,2024-01-07\n' },
    { name: 'watchlist.csv', text: 'Date,Name,Year,Letterboxd URI\n2024-03-01,Harbor Lights,2025,https://boxd.it/d\n' },
  ]);
  const by = Object.fromEntries((lb?.titles ?? []).map((x) => [x.title, x]));
  assert.deepEqual([by['Quiet Water'].rating, by.Fog.rating, by.Plain.rating ?? null, by['Harbor Lights'].rating ?? null], [9, 1, null, null]);
  const im = readWatchHistory([{ name: 'ratings.csv', text: 'Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year\ntt0000603,8,2024-05-02,Quiet Water,,u,Movie,7.1,104,2024\n' }]);
  assert.equal(im?.titles[0].rating, 8);
  const tr = readWatchHistory([{ name: 'ratings-movies.json', text: JSON.stringify([{ rated_at: '2024-04-01T10:00:00.000Z', rating: 7, movie: { title: 'Quiet Water', year: 2024, ids: { tmdb: 603 } } }]) }]);
  assert.deepEqual([tr?.titles[0].rating, tr?.titles[0].watchedAt], [7, Date.parse('2024-04-01T10:00:00.000Z')]);
});

test('watched movies out for Letterboxd: TMDB number, title, year, the day watched and the rating out of 10; the unwatched left out', () => {
  const day = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10);
  const csv = letterboxdCsv([
    { title: 'Quiet Water', videoId: 'movie/603', releaseAt: Date.UTC(2024, 2, 1), readAt: Date.UTC(2026, 10, 23, 12), stars: 9, again: JSON.stringify([Date.UTC(2026, 10, 25, 12)]) },
    { title: 'Fog, Again', videoId: 'movie/604', releaseAt: null, publishedAt: Date.UTC(2026, 9, 1), createdAt: Date.UTC(2026, 9, 1), readAt: Date.UTC(2026, 10, 1, 12), stars: null },
    { title: 'Old Pier', videoId: 'movie/606', releaseAt: null, publishedAt: Date.UTC(1999, 4, 1, 12), createdAt: Date.UTC(2026, 9, 1), readAt: Date.UTC(2026, 10, 2, 12), stars: 4 },
    { title: 'Harbor Lights', videoId: 'movie/605', releaseAt: Date.UTC(2025, 0, 1), readAt: null, stars: null },
  ], day);
  assert.equal(csv, 'tmdbID,Title,Year,WatchedDate,Rating10,Rewatch\n603,Quiet Water,2024,2026-11-23,9,\n603,Quiet Water,2024,2026-11-25,9,true\n604,"Fog, Again",,2026-11-01,,\n606,Old Pier,1999,2026-11-02,4,\n');
});
