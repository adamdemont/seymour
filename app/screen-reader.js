// Keeping the shows you follow current (R13; docs/r13-plan.md): TMDB's details for each, and
// the episodes that have aired since, stored as items in Videos. Following a show asks where
// you are, so a long one doesn't arrive as hundreds of unwatched episodes. The checker
// (app/checker.js) calls checkShow for each TMDB source that's due.

import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { t } from '@core/catalog.js';
import { localDay } from '@core/time.js';
import { details } from './tmdb.js';
import { seasonAndNumber } from '@core/screen.js';

export { seasonAndNumber };
import { pref } from './prefs.js';
import { say } from './toast.jsx';
import { syncOccasions } from './occasions.js';
import { notice } from './notify-log.js';

const today = () => localDay();

/** TMDB's number for a source's PlatformID ("tv/7"). @param {string | null | undefined} platformId */
export const tmdbNumber = (platformId) => Number(String(platformId ?? '').split('/')[1]) || null;

/**
 * Stores a show's aired episodes that this device hasn't: every season the first time,
 * then the newest ones. Returns how many were added, or a failure.
 * @param {{ key: string, name: string, platformId: string | null }} s @param {{ fresh?: boolean }} [o]
 * @returns {Promise<{ ok: true, added: number, show: any } | { ok: false, code: string }>}
 */
export async function checkShow(s, { fresh = true } = {}) {
  const id = tmdbNumber(s.platformId);
  if (!id) return { ok: false, code: 'tmdb.not_found' };
  const show = await details('tv', id, { fresh });
  if (show?.error) return { ok: false, code: `tmdb.${show.error}` };
  const known = new Set((/** @type {any[]} */ (await library.query('checker.known', { key: s.key }))).map((r) => r.id));
  const newest = Math.max(0, ...[...known].map((k) => Number(/^s(\d+)e/.exec(k)?.[1] ?? 0)));
  const now = Date.now();
  const day = today();
  /** @type {any[]} */ const changes = [];
  /** @type {Set<number>} */ const seasons = new Set();
  for (const season of show.seasons ?? []) {
    if (!season.airDate || season.airDate > day) continue;
    if (known.size && season.n < newest) continue;
    const got = await details('season', `${id}/${season.n}`, { fresh: season.n >= newest });
    if (got?.error) continue;
    for (const e of got.episodes ?? []) {
      if (!e.airDate || e.airDate > day || known.has(`s${season.n}e${e.n}`)) continue;
      changes.push((await store.storeEpisode({ key: s.key, id, name: show.name ?? s.name }, { ...e, season: season.n }, now)).change);
      seasons.add(season.n);
    }
  }
  if (changes.length) await library.change(changes);
  // A new season's first episode, for a show you already had: told, unless you'd rather not.
  const started = known.size ? [...seasons].filter((n) => n > newest) : [];
  if (started.length && pref('movies.newSeasons') !== 'appear') {
    const text = t('frame.watch.newSeason', { name: show.name ?? s.name, s: Math.max(...started) });
    say(text);
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { notice(t('frame.section.videos'), { body: text, tag: `season:${s.key}:${Math.max(...started)}` }, '/videos'); } catch { /* the notice on the page is enough */ }
    }
  }
  return { ok: true, added: changes.length, show };
}

/**
 * Following a show, and where you are in it: from the start, caught up (everything aired
 * counts as watched), or watched up to an episode.
 * @param {{ id: number, name: string, poster?: string | null, overview?: string | null }} t
 * @param {'start' | 'caught' | { season: number, episode: number }} where
 * @returns {Promise<string>} the show's source key
 */
export async function followShowFrom(t, where) {
  const now = Date.now();
  const f = await store.followShow({ id: t.id, name: t.name, imageUrl: t.poster ?? null, overview: t.overview ?? null, now });
  await library.change(f.changes);
  await checkShow({ key: f.key, name: t.name, platformId: `tv/${t.id}` }, { fresh: false });
  if (where !== 'start') {
    const eps = /** @type {any[]} */ (await library.query('screen.episodes', { key: f.key }));
    const upTo = (/** @type {any} */ e) => {
      if (where === 'caught') return true;
      const [, , s, n] = String(e.videoId).split('/').map(Number);
      return s < where.season || (s === where.season && n <= where.episode);
    };
    const keys = eps.filter((e) => !e.readAt && upTo(e)).map((e) => e.key);
    if (keys.length) await library.change(store.markRead(keys, now));
  }
  await library.deviceWrite([{ table: 'Sources', key: f.key, values: { LastFetchedAt: now, LastSuccessAt: now, ErrorCount: 0, Health: 'Fine', NextFetchAt: now + 12 * 3600_000 } }]);
  // Its next air date, in Events.
  syncOccasions().catch((e) => console.warn('Occasions', e));
  return f.key;
}

/**
 * A movie or a special added from TMDB's details: on your watchlist, watched, or both.
 * @param {any} m TMDB's details, as the relay trimmed them
 * @param {{ watchlist?: boolean, watched?: boolean }} how
 */
export async function addMovie(m, how) {
  const now = Date.now();
  const r = await store.addTitle({ id: m.id, name: m.name, special: Boolean(m.special), runtime: m.runtime ?? null, overview: m.overview ?? null, poster: m.poster ?? null,
    releaseDay: m.releaseDay ?? null, watchlist: Boolean(how.watchlist), watchedAt: how.watched ? now : null, now });
  await library.change(r.changes);
  syncOccasions().catch((e) => console.warn('Occasions', e));
  return r.key;
}


/** Keeps what TMDB knows about the people you follow there current (once a day), for Coming soon and Events. */
export async function refreshPeople() {
  const people = /** @type {{ id: string }[]} */ (await library.query('people.tmdbFollowed'));
  for (const p of people) await details('person', p.id);
  return people.length;
}
