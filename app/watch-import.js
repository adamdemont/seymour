// Bringing your movie and show history from Letterboxd, IMDb or Trakt (R13): the files are
// read on this device (core/watch-import.js, core/zip.js), then each title is found on
// TMDB (by its TMDB or IMDb number when the app gave one, else by name and year) and
// added: a movie watched on its day or on your watchlist, a show followed with the
// episodes you watched, and your rating of a movie (11.14) when it has none here. The relay allows so many questions a minute, so a long history
// goes at that pace; you can keep using Seymour meanwhile.

import { signal } from '@preact/signals';
import * as store from '@db/v2/store.js';
import { bestMatch } from '@core/watch-import.js';
import { readZip, isZip } from '@core/zip.js';
import { readWatchHistory } from '@core/watch-import.js';
import { library } from './library.js';
import { details, findImdb, search, pace } from './tmdb.js';
import { followShowFrom } from './screen-reader.js';
import { syncOccasions } from './occasions.js';

/** @typedef {import('@core/watch-import.js').Title} Title */
/** @typedef {{ added: number, already: number, missed: string[], failed: string | null }} Brought */

/** Where a history being brought in is: how many of how many. */
export const bringing = signal(/** @type {{ done: number, total: number } | null} */ (null));

/** The files you chose, unzipped where they're zips, as text. @param {File[]} files */
export async function readFiles(files) {
  /** @type {{ name: string, text: string }[]} */ const out = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (isZip(bytes)) {
      for (const e of readZip(bytes)) if (/\.(csv|json)$/i.test(e.name)) out.push({ name: e.name, text: await e.text() });
    } else out.push({ name: f.name, text: new TextDecoder().decode(bytes) });
  }
  return readWatchHistory(out);
}

/** A title's TMDB number and what search knew of it, or why not. @param {Title} x */
async function find(x) {
  const kind = x.kind === 'show' ? 'tv' : 'movie';
  if (x.tmdb) return { id: x.tmdb, name: x.title, poster: null, overview: null };
  if (x.imdb) {
    const got = await findImdb(x.imdb);
    if (got?.error) return got;
    const r = (got.results ?? []).find((/** @type {any} */ y) => y.type === kind);
    if (r) return r;
  }
  const got = await search(x.title);
  if (got?.error) return got;
  return bestMatch(got.results ?? [], x);
}

/** Brings the titles in, one at a time. @param {Title[]} titles @returns {Promise<Brought>} */
export async function bringHistory(titles) {
  /** @type {Brought} */ const r = { added: 0, already: 0, missed: [], failed: null };
  pace.patient = true;
  bringing.value = { done: 0, total: titles.length };
  try {
    const mine = /** @type {any[]} */ (await library.query('screen.titles', { which: 'all', limit: 100_000 }));
    /** @type {Map<string, any>} */ const movies = new Map(mine.map((x) => [x.videoId, x]));
    const shows = /** @type {any[]} */ (await library.query('screen.shows'));
    for (const x of titles) {
      const m = await find(x);
      if (m?.error === 'offline' || m?.error === 'not_configured') { r.failed = m.error; break; }
      if (!m || m.error) { r.missed.push(x.title); bringing.value = { done: bringing.value.done + 1, total: titles.length }; continue; }
      const now = Date.now();
      if (x.kind === 'movie') {
        const have = movies.get(`movie/${m.id}`);
        if (have) {
          /** @type {any[]} */ const changes = [];
          if (x.watchedAt && !have.readAt) changes.push(...store.watched(have.key, x.watchedAt, Boolean(have.favoritedAt)));
          if (x.watchlist && !have.favoritedAt && !have.readAt) changes.push(...store.favorite(have.key, now));
          // A rating you've given here stays yours.
          if (x.rating != null && have.stars == null) changes.push(...store.rate(have.key, x.rating, Boolean(have.rated), now));
          if (changes.length) await library.change(changes);
          r.already += 1;
        } else {
          // From a number alone (Trakt), TMDB's details give the poster and the rest.
          const d = m.poster || m.overview ? null : await details('movie', m.id);
          const a = await store.addTitle({ id: m.id, name: d?.name ?? m.name ?? x.title, special: Boolean(x.special || d?.special), runtime: d?.runtime ?? null, overview: d?.overview ?? m.overview ?? null,
            poster: d?.poster ?? m.poster ?? null, releaseDay: d?.releaseDay ?? null, watchlist: x.watchlist, watchedAt: x.watchedAt, now });
          await library.change([...a.changes, ...(x.rating != null ? store.rate(a.key, x.rating, false, now) : [])]);
          movies.set(`movie/${m.id}`, { key: a.key, readAt: x.watchedAt, favoritedAt: x.watchlist ? now : null, stars: x.rating ?? null, rated: x.rating != null });
          r.added += 1;
        }
      } else {
        let key = shows.find((s) => s.platformId === `tv/${m.id}`)?.key;
        if (key) r.already += 1;
        else {
          key = await followShowFrom({ id: m.id, name: m.name ?? x.title, poster: m.poster ?? null, overview: m.overview ?? null }, x.episodes?.length ? 'start' : x.watchedAt ? 'caught' : 'start');
          shows.push({ key, platformId: `tv/${m.id}` });
          r.added += 1;
        }
        if (x.episodes?.length) {
          const eps = /** @type {any[]} */ (await library.query('screen.episodes', { key }));
          const at = new Map(x.episodes.map((e) => [`${e.season}/${e.episode}`, e.at ?? now]));
          /** @type {any[]} */ const changes = [];
          for (const e of eps) {
            const [, , s, n] = String(e.videoId).split('/');
            const when = at.get(`${s}/${n}`);
            if (when && !e.readAt) changes.push(...store.markRead(e.key, when));
          }
          if (changes.length) await library.change(changes);
        }
      }
      bringing.value = { done: bringing.value.done + 1, total: titles.length };
    }
  } finally {
    pace.patient = false;
    bringing.value = null;
  }
  syncOccasions().catch((e) => console.warn('Occasions', e));
  return r;
}
