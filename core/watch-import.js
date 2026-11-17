// Bringing your movie and show history from other apps (R13): Letterboxd's export (its
// watched, diary and watchlist files), IMDb's (Ratings and Watchlist CSV files) and
// Trakt's (its JSON files: watched movies and shows, history, watchlist). Each becomes one
// list of titles to look up on TMDB and add: watched, with the day when the app knew it,
// or on your watchlist. Nothing here asks the network; app/watch-import.js does that.

import { readCsv } from './task-io.js';

/**
 * One title to bring in. tmdb or imdb when the app knew them, else found by name and year.
 * A show from Trakt carries the episodes you watched.
 * @typedef {{ kind: 'movie' | 'show', special?: boolean, title: string, year: number | null, tmdb: number | null, imdb: string | null,
 *   watchedAt: number | null, watchlist: boolean, episodes?: { season: number, episode: number, at: number | null }[] }} Title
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
  for (const f of files) {
    const base = f.name.split('/').pop()?.toLowerCase() ?? '';
    if (!['watched.csv', 'diary.csv', 'ratings.csv', 'watchlist.csv'].includes(base)) continue;
    for (const r of rows(f.text)) {
      if (!r.Name) continue;
      const listed = base === 'watchlist.csv';
      out.push({ kind: 'movie', title: r.Name, year: yearOf(r.Year), tmdb: null, imdb: null, watchlist: listed,
        watchedAt: listed ? null : timeOf(r['Watched Date'] || r.Date) });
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
        watchlist, watchedAt: watchlist ? null : timeOf(r['Date Rated']) });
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
          watchedAt: listed ? null : timeOf(r.last_watched_at ?? r.watched_at) });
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
