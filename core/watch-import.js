// Bringing your movie and show history from other apps (R13): Letterboxd's export (its
// watched, diary and watchlist files), IMDb's (Ratings and Watchlist CSV files) and
// Trakt's (its JSON files: watched movies and shows, history, watchlist). Each becomes one
// list of titles to look up on TMDB and add: watched, with the day when the app knew it,
// or on your watchlist. Nothing here asks the network; app/watch-import.js does that.

import { readCsv, csvCell } from './task-io.js';

/**
 * One title to bring in. tmdb or imdb when the app knew them, else found by name and year.
 * A show from Trakt carries the episodes you watched.
 * @typedef {{ kind: 'movie' | 'show', special?: boolean, title: string, year: number | null, tmdb: number | null, imdb: string | null,
 *   watchedAt: number | null, watchlist: boolean, rating?: number | null, episodes?: { season: number, episode: number, at: number | null }[] }} Title
 * rating: yours, in half stars from 1 to 10 (Letterboxd's 0.5 to 5 doubled; IMDb's and Trakt's 1 to 10 as they are).
 */

/** @typedef {{ app: 'letterboxd' | 'imdb' | 'trakt', titles: Title[], skipped: number }} Found */

/** CSV rows as objects by header, as written. @param {string} text */
function rows(text) {
  const [head, ...body] = readCsv(text.replace(/^﻿/, ''));
  const names = (head ?? []).map((h) => h.trim());
  return body.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(names.map((n, i) => [n, (r[i] ?? '').trim()])));
}

/** A day or a moment an app wrote, as a time; null when there's none. @param {string | null | undefined} s */
function timeOf(s) {
  if (!s) return null;
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  // A day with no time: noon there, so it stays that day wherever you are.
  if (day) return Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]), 12);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

const yearOf = (/** @type {any} */ y) => { const n = Number(String(y ?? '').slice(0, 4)); return n > 1800 && n < 3000 ? n : null; };
/** A rating out of `top`, as half stars 1 to 10; null when there's none. @param {any} v @param {number} top */
const ratingOf = (v, top) => { const n = Number(String(v ?? '').trim()); if (!String(v ?? '').trim() || !Number.isFinite(n) || n <= 0) return null; const h = Math.round((n / top) * 10); return h >= 1 && h <= 10 ? h : null; };

/** The same title once: by its ids, else its name and year; watched and watchlist joined, the latest watch kept. @param {Title[]} list */
function merged(list) {
  /** @type {Map<string, Title>} */ const by = new Map();
  for (const x of list) {
    const k = x.tmdb ? `${x.kind}:tmdb:${x.tmdb}` : x.imdb ? `imdb:${x.imdb}` : `${x.kind}:${x.title.toLowerCase()}:${x.year ?? ''}`;
    const was = by.get(k);
    if (!was) { by.set(k, { ...x, episodes: x.episodes ? [...x.episodes] : undefined }); continue; }
    was.watchlist = was.watchlist || x.watchlist;
    if (x.watchedAt && (!was.watchedAt || x.watchedAt > was.watchedAt)) was.watchedAt = x.watchedAt;
    if (x.episodes) was.episodes = [...(was.episodes ?? []), ...x.episodes];
    was.tmdb ??= x.tmdb;
    was.imdb ??= x.imdb;
    // The rating read last wins: Letterboxd's ratings.csv is read after its diary.
    if (x.rating != null) was.rating = x.rating;
  }
  for (const x of by.values()) {
    // On the watchlist and watched: watched wins, as the apps themselves do.
    if (x.watchedAt && x.watchlist) x.watchlist = false;
    if (x.episodes) {
      /** @type {Map<string, { season: number, episode: number, at: number | null }>} */ const eps = new Map();
      for (const e of x.episodes) { const k = `${e.season}/${e.episode}`; const w = eps.get(k); if (!w || (e.at ?? 0) > (w.at ?? 0)) eps.set(k, e); }
      x.episodes = [...eps.values()].sort((a, b) => a.season - b.season || a.episode - b.episode);
    }
  }
  return [...by.values()];
}

/** Letterboxd: watched.csv, diary.csv (its Watched Date), ratings.csv, watchlist.csv. @param {{ name: string, text: string }[]} files */
function letterboxd(files) {
  /** @type {Title[]} */ const out = [];
  // Ratings last, so a rating changed since the diary entry is the one kept.
  const order = ['watchlist.csv', 'watched.csv', 'diary.csv', 'ratings.csv'];
  const base = (/** @type {{ name: string }} */ f) => f.name.split('/').pop()?.toLowerCase() ?? '';
  for (const f of files.filter((x) => order.includes(base(x))).sort((a, b) => order.indexOf(base(a)) - order.indexOf(base(b)))) {
    for (const r of rows(f.text)) {
      if (!r.Name) continue;
      const listed = base(f) === 'watchlist.csv';
      out.push({ kind: 'movie', title: r.Name, year: yearOf(r.Year), tmdb: null, imdb: null, watchlist: listed,
        watchedAt: listed ? null : timeOf(r['Watched Date'] || r.Date), rating: listed ? null : ratingOf(r.Rating, 5) });
    }
  }
  return out;
}

/** IMDb: a Ratings file (rated means watched) or a Watchlist file (it has Position). @param {{ name: string, text: string }[]} files */
function imdb(files) {
  /** @type {Title[]} */ const out = [];
  let skipped = 0;
  for (const f of files) {
    const list = rows(f.text);
    if (!list.length || !('Const' in list[0])) continue;
    const watchlist = 'Position' in list[0];
    for (const r of list) {
      const type = (r['Title Type'] ?? '').toLowerCase().replace(/\s+/g, '');
      const show = ['tvseries', 'tvminiseries'].includes(type);
      const movie = ['movie', 'tvmovie', 'tvspecial', 'video', 'short', ''].includes(type);
      if (!/^tt\d+$/.test(r.Const) || (!show && !movie)) { skipped += 1; continue; }
      out.push({ kind: show ? 'show' : 'movie', special: type === 'tvspecial', title: r.Title || r.Const, year: yearOf(r.Year), tmdb: null, imdb: r.Const,
        watchlist, watchedAt: watchlist ? null : timeOf(r['Date Rated']), rating: watchlist ? null : ratingOf(r['Your Rating'], 10) });
    }
  }
  return { titles: out, skipped };
}

/** Trakt: its JSON files, whichever they are (watched, history, watchlist). @param {{ name: string, text: string }[]} files */
function trakt(files) {
  /** @type {Title[]} */ const out = [];
  const ids = (/** @type {any} */ x) => ({ tmdb: Number(x?.ids?.tmdb) || null, imdb: /^tt\d+$/.test(String(x?.ids?.imdb ?? '')) ? String(x.ids.imdb) : null });
  for (const f of files) {
    let list;
    try { list = JSON.parse(f.text); } catch { continue; }
    if (!Array.isArray(list)) continue;
    const base = f.name.split('/').pop()?.toLowerCase() ?? '';
    const listed = base.includes('watchlist');
    for (const r of list) {
      if (!r || typeof r !== 'object') continue;
      if (r.movie?.title) {
        out.push({ kind: 'movie', title: r.movie.title, year: yearOf(r.movie.year), ...ids(r.movie), watchlist: listed,
          watchedAt: listed ? null : timeOf(r.last_watched_at ?? r.watched_at ?? r.rated_at), rating: listed ? null : ratingOf(r.rating, 10) });
      } else if (r.show?.title) {
        /** @type {{ season: number, episode: number, at: number | null }[]} */ const episodes = [];
        // watched-shows: seasons of episodes; history: one episode a row.
        for (const s of Array.isArray(r.seasons) ? r.seasons : []) {
          for (const e of Array.isArray(s?.episodes) ? s.episodes : []) if (Number(s.number) > 0 && Number(e?.number) > 0) episodes.push({ season: Number(s.number), episode: Number(e.number), at: timeOf(e.last_watched_at) });
        }
        if (r.episode && Number(r.episode.season) > 0 && Number(r.episode.number) > 0) episodes.push({ season: Number(r.episode.season), episode: Number(r.episode.number), at: timeOf(r.watched_at) });
        out.push({ kind: 'show', title: r.show.title, year: yearOf(r.show.year), ...ids(r.show), watchlist: listed && !episodes.length, watchedAt: null, episodes });
      }
    }
  }
  return out;
}

/**
 * Which app these files came from, and the titles in them; null when they're none of the three.
 * @param {{ name: string, text: string }[]} files @returns {Found | null}
 */
export function readWatchHistory(files) {
  const json = files.filter((f) => /\.json$/i.test(f.name));
  const csv = files.filter((f) => /\.csv$/i.test(f.name));
  if (json.length) {
    const titles = trakt(json);
    if (titles.length) return { app: 'trakt', titles: merged(titles), skipped: 0 };
  }
  const head = (/** @type {{ text: string }} */ f) => f.text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  if (csv.some((f) => /(^|,)"?Const"?(,|$)/.test(head(f)))) {
    const r = imdb(csv);
    if (r.titles.length) return { app: 'imdb', titles: merged(r.titles), skipped: r.skipped };
  }
  if (csv.some((f) => /Letterboxd URI/.test(head(f)))) {
    const titles = letterboxd(csv);
    if (titles.length) return { app: 'letterboxd', titles: merged(titles), skipped: 0 };
  }
  return null;
}

/**
 * The best of TMDB's search results for a title: the same kind, the same year when the app
 * gave one (a year either side, for films released at the turn of a year), else the first.
 * @param {{ type: string, id: number, name: string, year: string | null }[]} results @param {Title} x
 */
export function bestMatch(results, x) {
  const kind = x.kind === 'show' ? 'tv' : 'movie';
  const same = results.filter((r) => r.type === kind);
  if (!x.year) return same.find((r) => r.name.toLowerCase() === x.title.toLowerCase()) ?? same[0] ?? null;
  const near = same.filter((r) => r.year && Math.abs(Number(r.year) - /** @type {number} */ (x.year)) <= 1);
  return near.find((r) => Number(r.year) === x.year && r.name.toLowerCase() === x.title.toLowerCase()) ?? near.find((r) => Number(r.year) === x.year) ?? near[0] ?? null;
}

/**
 * Your watched movies for Letterboxd's importer (letterboxd.com/import): TMDB's number, the
 * title and year, the day you watched it (as it was there, a day of your own) and your
 * rating out of 10, one row each, and a row for each time you watched it again (Rewatch).
 * The year is the release's: a coming one's StartsAt, else its published day unless that's
 * only when it was added (no release day known).
 * @param {{ title: string, videoId: string | null, releaseAt: number | null, publishedAt?: number | null, createdAt?: number | null, readAt: number | null, stars: number | null, again?: string | number[] | null }[]} rows
 * @param {(ms: number) => string} day the day a time falls on, YYYY-MM-DD, where you are
 */
export function letterboxdCsv(rows, day) {
  const lines = ['tmdbID,Title,Year,WatchedDate,Rating10,Rewatch'];
  for (const r of rows) {
    if (!r.readAt) continue;
    /** @type {number[]} */ let again = [];
    try { again = (typeof r.again === 'string' ? JSON.parse(r.again) : r.again ?? []).filter((/** @type {any} */ x) => Number.isFinite(x)); } catch { again = []; }
    const tmdb = /^movie\/(\d+)$/.exec(r.videoId ?? '')?.[1] ?? '';
    const released = r.releaseAt ?? (r.publishedAt != null && r.publishedAt !== r.createdAt ? r.publishedAt : null);
    const year = released ? new Date(released).getUTCFullYear() : '';
    lines.push([tmdb, r.title, year, day(r.readAt), r.stars ?? '', ''].map(csvCell).join(','));
    for (const at of again) lines.push([tmdb, r.title, year, day(at), r.stars ?? '', 'true'].map(csvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}
