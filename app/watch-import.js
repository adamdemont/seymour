// Bringing in what you've watched from another app (Watchlist, December 16): IMDb's exports
// (Your ratings, Your watchlist or a list, each a .csv) and Letterboxd's (the .zip from
// Settings, Data, or its watched, watchlist, ratings and diary .csv files). The files are read
// on this device; to find each title, only its IMDb id, or a movie's name and year, goes to the
// relay (relay/src/titles.js find), which asks TVmaze or Wikidata.

import { parseDelimited, sheetOf, unzip, matchable, readDate } from './sheet-read.js';

/** @typedef {import('./sheet-read.js').Sheet} Sheet */
/**
 * @typedef {{ id: string, imdb: string | null, kind: 'tv' | 'movie', name: string, year: string | null,
 *   status: 'Want To' | 'Completed', rating: number | null, watched: string | null }} Title
 */

/** The most titles one import brings in. */
export const MAX_TITLES = 1000;
/** IMDb's Title Types (as matchable words) that are shows, and those that are movies. Episodes, games and podcasts are left out. */
const TV = new Set(['tvseries', 'tvminiseries']);
const MOVIE = new Set(['movie', 'tvmovie', 'video', 'short', 'tvspecial', 'tvshort']);
/** Letterboxd's files that are about films you've seen or want to see (not reviews' text, comments, likes or lists). */
const LETTERBOXD = new Set(['watched', 'watchlist', 'ratings', 'diary', 'reviews']);

/**
 * A picked file's sheets: a .csv, or every .csv in a .zip (Letterboxd's export).
 * @param {File} file @returns {Promise<Sheet[]>}
 */
export async function exportSheets(file) {
  if (file.size > 30_000_000) throw new Error('too-big');
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 2));
  if (head[0] === 0x50 && head[1] === 0x4b) {
    /** @type {Sheet[]} */ const out = [];
    for (const [name, read] of unzip(buf)) {
      if (!/\.csv$/i.test(name) || name.includes('/')) continue; // lists/ and likes/ hold other things
      const rows = parseDelimited(new TextDecoder().decode(await read()));
      if (rows.length) out.push(sheetOf(name.replace(/\.csv$/i, ''), rows));
    }
    return out;
  }
  const rows = parseDelimited(new TextDecoder().decode(buf));
  return rows.length ? [sheetOf(file.name.replace(/\.[^.]+$/, ''), rows)] : [];
}

/** Loose words for matching a name: "Amélie" is "amelie". @param {string} s */
export const loose = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/**
 * The titles in an export's sheets, one per title (seen beats want to see; the newest stars and
 * day you watched it kept), and which app wrote it. A row that isn't a movie or a show, or has
 * no name, is counted as skipped. Nothing is guessed: a day is kept only where the app says
 * you watched it then (Letterboxd's diary), never the day you rated or logged it.
 * @param {Sheet[]} sheets @returns {{ app: 'imdb' | 'letterboxd' | null, titles: Title[], skipped: number }}
 */
export function titlesFrom(sheets) {
  /** @type {Map<string, Title>} */ const by = new Map();
  /** @type {'imdb' | 'letterboxd' | null} */ let app = null;
  let skipped = 0;
  for (const sheet of sheets) {
    const hs = sheet.headers.map(matchable);
    const col = (/** @type {string} */ name) => hs.indexOf(name);
    const cell = (/** @type {string[]} */ row, /** @type {number} */ i) => (i >= 0 ? String(row[i] ?? '').trim() : '');
    const sheetName = matchable(sheet.name);
    if (col('const') >= 0 && col('title') >= 0) {
      app ??= 'imdb';
      const [id, title, type, year, mine] = [col('const'), col('title'), col('titletype'), col('year'), col('yourrating')];
      const seen = sheetName.includes('rating');
      for (const row of sheet.rows) {
        const imdb = /^tt\d{5,10}$/.test(cell(row, id)) ? cell(row, id) : null;
        const kind = TV.has(matchable(cell(row, type))) ? 'tv' : MOVIE.has(matchable(cell(row, type))) || type < 0 ? 'movie' : null;
        const name = cell(row, title).slice(0, 200);
        if (!imdb || !kind || !name) { skipped += 1; continue; }
        const r = Number(cell(row, mine));
        const rating = Number.isInteger(r) && r >= 1 && r <= 10 ? r : null;
        keep(by, { id: imdb, imdb, kind, name, year: /^\d{4}$/.test(cell(row, year)) ? cell(row, year) : null, status: seen || rating ? 'Completed' : 'Want To', rating, watched: null });
      }
    } else if (col('letterboxduri') >= 0 || (col('name') >= 0 && col('year') >= 0 && col('date') >= 0)) {
      // From the .zip, only its film files; a single .csv you picked is read whatever its name.
      if (sheets.length > 1 && !LETTERBOXD.has(sheetName)) continue;
      app ??= 'letterboxd';
      const [name, year, stars, watchedOn] = [col('name'), col('year'), col('rating'), col('watcheddate')];
      const want = sheetName.includes('watchlist');
      for (const row of sheet.rows) {
        const n = cell(row, name).slice(0, 200);
        const y = /^\d{4}$/.test(cell(row, year)) ? cell(row, year) : null;
        if (!n || !y) { skipped += 1; continue; }
        const s = Number(cell(row, stars));
        const rating = cell(row, stars) && s >= 0.5 && s <= 5 ? Math.round(s * 2) : null;
        keep(by, { id: `${loose(n)}:${y}`, imdb: null, kind: 'movie', name: n, year: y, status: want ? 'Want To' : 'Completed', rating, watched: readDate(cell(row, watchedOn)) });
      }
    }
  }
  return { app, titles: [...by.values()].slice(0, MAX_TITLES), skipped: skipped + Math.max(0, by.size - MAX_TITLES) };
}

/** Adds a title, or folds it into the one already read. @param {Map<string, Title>} by @param {Title} t */
function keep(by, t) {
  const had = by.get(t.id);
  if (!had) { by.set(t.id, t); return; }
  if (t.status === 'Completed') had.status = 'Completed';
  if (t.rating) had.rating = t.rating;
  if (t.watched && !(had.watched && had.watched > t.watched)) had.watched = t.watched;
}

/**
 * Whether a title is already in your watchlist: the same IMDb id, or (a Letterboxd movie) the
 * same name in the same year. @param {Title} t @param {{ imdb: string | null, name: string, released: string | null, type: string }[]} rows
 */
export const alreadyHave = (t, rows) => rows.some((r) => (t.imdb ? r.imdb === t.imdb
  : r.type === 'Movie' && loose(r.name) === loose(t.name) && (r.released ?? '').slice(0, 4) === t.year));
