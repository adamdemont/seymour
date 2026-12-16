// Movies and television for Watchlist, through the relay (relay/src/titles.js): TVmaze for
// shows, Wikidata for movies, no key and no TMDB. A show's whole episode list (and a movie's
// dates) is kept on this device (WorkCache) and asked for again when it's old; offline, what's
// kept is used however old.

import { library } from './library.js';

const HOUR = 3_600_000;
/** How long what's kept is good for: a running show daily, an ended one weekly, a movie weekly. */
export const FRESH = { running: 20 * HOUR, ended: 7 * 24 * HOUR, movie: 7 * 24 * HOUR };

/** One question to the relay; a failure comes back as { error }. @param {'search' | 'show' | 'movie' | 'find'} q @param {Record<string, string>} params @returns {Promise<any>} */
export async function ask(q, params) {
  try {
    const r = await fetch(`/api/svc/titles/${q}?${new URLSearchParams(params)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    const body = await r.json().catch(() => null);
    return r.ok ? body : { error: body?.error ?? 'unavailable' };
  } catch {
    return { error: 'offline' };
  }
}

/** Shows and movies by name. @param {string} words */
export const search = (words) => ask('search', { q: words });

/**
 * A show (with its episodes) or a movie: what's kept when it's fresh, else asked again and
 * kept. @param {'tvmaze' | 'wikidata'} source @param {string} id @param {{ kept?: { body: string, fetchedAt: number } | null, maxAge: number }} o
 */
export async function details(source, id, { kept = null, maxAge }) {
  if (kept && Date.now() - kept.fetchedAt < maxAge) return { body: JSON.parse(kept.body), fresh: false };
  const got = await ask(source === 'tvmaze' ? 'show' : 'movie', { id });
  if (got?.error) return kept ? { body: JSON.parse(kept.body), fresh: false } : { error: got.error };
  await library.workCache([{ source, id, body: got }]);
  return { body: got, fresh: true };
}

/**
 * One title from another app's export, by IMDb id or a movie's name and year, kept like a
 * looked-up one. @param {{ imdb?: string, kind?: 'tv' | 'movie', name?: string, year?: string }} q
 * @returns {Promise<{ type: 'tv', show: any } | { type: 'movie', movie: any } | { error: string }>}
 */
export async function findTitle(q) {
  const got = await ask('find', /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(q).filter(([, v]) => v))));
  if (got?.error) return got;
  if (got?.type === 'tv' && got.show?.id != null) await library.workCache([{ source: 'tvmaze', id: String(got.show.id), body: got.show }]);
  else if (got?.type === 'movie' && got.movie?.id) await library.workCache([{ source: 'wikidata', id: got.movie.id, body: got.movie }]);
  else return { error: 'unavailable' };
  return got;
}
