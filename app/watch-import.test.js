// Watchlist's import (December 16): IMDb's and Letterboxd's exports read on the device.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titlesFrom, alreadyHave, loose } from './watch-import.js';
import { parseDelimited, sheetOf } from './sheet-read.js';

const sheet = (/** @type {string} */ name, /** @type {string} */ csv) => sheetOf(name, parseDelimited(csv));

test("IMDb's ratings and watchlist: shows and movies by IMDb id, stars as IMDb's 1 to 10, episodes and games left out", () => {
  const ratings = sheet('ratings', 'Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres\n'
    + 'tt2543164,8,2023-01-02,Arrival,Arrival,https://www.imdb.com/title/tt2543164,Movie,7.9,116,2016,Drama\n'
    + 'tt0903747,10,2022-05-01,Breaking Bad,,,TV Series,9.5,49,2008,Crime\n'
    + 'tt0959621,9,2022-05-01,Pilot,,,TV Episode,9.0,58,2008,Crime\n'
    + 'tt1234567,7,2022-05-01,A Game,,,Video Game,8.0,,2019,\n');
  const watchlist = sheet('watchlist', 'Position,Const,Created,Modified,Description,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors,Your Rating,Date Rated\n'
    + '1,tt15239678,2024-01-01,,,Dune: Part Two,,,Movie,8.5,166,2024,,,,,,\n'
    + '2,tt2543164,2024-01-01,,,Arrival,,,Movie,7.9,116,2016,,,,,,\n');
  const r = titlesFrom([ratings, watchlist]);
  assert.equal(r.app, 'imdb');
  assert.equal(r.skipped, 2, 'an episode and a game');
  assert.deepEqual(r.titles.map((x) => [x.imdb, x.kind, x.name, x.year, x.status, x.rating, x.watched]), [
    ['tt2543164', 'movie', 'Arrival', '2016', 'Completed', 8, null],
    ['tt0903747', 'tv', 'Breaking Bad', '2008', 'Completed', 10, null],
    ['tt15239678', 'movie', 'Dune: Part Two', '2024', 'Want To', null, null],
  ], 'seen beats want to see; the day rated is not the day watched');
});

test("Letterboxd's files: half stars to 1 to 10, the diary's watched day kept, the watchlist as want to see, lists left out", () => {
  const r = titlesFrom([
    sheet('watched', 'Date,Name,Year,Letterboxd URI\n2024-02-01,Amélie,2001,https://boxd.it/1\n2024-02-03,Past Lives,2023,https://boxd.it/2\n'),
    sheet('ratings', 'Date,Name,Year,Letterboxd URI,Rating\n2024-02-01,Amélie,2001,https://boxd.it/1,4.5\n'),
    sheet('diary', 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-02-04,Past Lives,2023,https://boxd.it/3,5,,,2024-02-03\n'),
    sheet('watchlist', 'Date,Name,Year,Letterboxd URI\n2024-03-01,Perfect Days,2023,https://boxd.it/4\n2024-03-01,No Year,,https://boxd.it/5\n'),
    sheet('comments', 'Date,Name,Year,Letterboxd URI,Comment\n2024-03-01,Perfect Days,2023,https://boxd.it/4,Nice\n'),
  ]);
  assert.equal(r.app, 'letterboxd');
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.titles.map((x) => [x.imdb, x.kind, x.name, x.year, x.status, x.rating, x.watched]), [
    [null, 'movie', 'Amélie', '2001', 'Completed', 9, null],
    [null, 'movie', 'Past Lives', '2023', 'Completed', 10, '2024-02-03'],
    [null, 'movie', 'Perfect Days', '2023', 'Want To', null, null],
  ]);
});

test('a title already in your watchlist is known by IMDb id, or a movie by name and year', () => {
  const rows = [{ imdb: 'tt2543164', name: 'Arrival', released: '2016-11-11', type: 'Movie' }, { imdb: null, name: 'Amelie', released: '2001', type: 'Movie' }];
  assert.equal(alreadyHave({ id: 'tt2543164', imdb: 'tt2543164', kind: 'movie', name: 'x', year: null, status: 'Want To', rating: null, watched: null }, rows), true);
  assert.equal(alreadyHave({ id: 'a', imdb: null, kind: 'movie', name: 'Amélie', year: '2001', status: 'Want To', rating: null, watched: null }, rows), true);
  assert.equal(alreadyHave({ id: 'b', imdb: null, kind: 'movie', name: 'Amélie', year: '2002', status: 'Want To', rating: null, watched: null }, rows), false);
  assert.equal(loose('Se7en & Co.'), 'se7enandco');
});

test('a file from somewhere else reads as nothing', () => {
  assert.deepEqual(titlesFrom([sheet('mine', 'Movie,Seen\nArrival,yes\n')]), { app: null, titles: [], skipped: 0 });
});
