// Movies and shows from TMDB (R13), through the relay (relay/src/tmdb.js): searching as you
// type, finding by an IMDb link, and a title's, season's or person's details, kept on this
// device (TitleCache) and asked for again when they're old. Where to watch is for your
// country (a setting; your browser's region until you choose).

import { library } from './library.js';
import { pref } from './prefs.js';

export { linkIn } from '@core/screen.js';

const DAY = 86_400_000;
/** How long each kind is good for before it's asked again. */
const FRESH = { movie: 7 * DAY, tv: DAY, season: DAY, person: DAY };

/** Your country for where to watch: the setting, else your browser's region, else US. */
export function country() {
  const set = pref('movies.country');
  if (typeof set === 'string' && /^[A-Z]{2}$/.test(set)) return set;
  const region = (typeof navigator !== 'undefined' ? navigator.language : '').split('-')[1]?.toUpperCase();
  return region && /^[A-Z]{2}$/.test(region) ? region : 'US';
}

/** Why the last ask failed, for the screens: not set up, paused, or down. @typedef {{ error: string }} Failed */

/**
 * Whether to wait out the relay's per-minute allowance instead of failing: on while a
 * history is brought in (app/watch-import.js), so a long one goes at the pace allowed.
 */
export const pace = { patient: false };

/** One question to the relay. @param {string} q @param {Record<string, string | number>} params @returns {Promise<any>} */
export async function ask(q, params) {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  for (let tries = 0; ; tries += 1) {
    try {
      const r = await fetch(`/api/svc/tmdb/${q}?${qs}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
      const body = await r.json().catch(() => null);
      if (r.status === 429 && pace.patient && tries < 4) {
        await new Promise((ok) => setTimeout(ok, (Number(r.headers.get('retry-after')) || 60) * 1000));
        continue;
      }
      if (!r.ok) return { error: body?.error ?? 'unavailable' };
      return body;
    } catch {
      return { error: 'offline' };
    }
  }
}

/** Movies, shows and people by the words typed. @param {string} words */
export const search = (words) => ask('search', { q: words });

/** What an IMDb id is. @param {string} imdb */
export const findImdb = (imdb) => ask('find', { imdb });

/**
 * What TMDB knows about one thing, from this device when it's fresh enough, else asked
 * again (and kept). Offline, what's kept is used however old.
 * @param {'movie' | 'tv' | 'season' | 'person'} kind @param {string | number} id @param {{ fresh?: boolean }} [o]
 */
export async function details(kind, id, { fresh = false } = {}) {
  const c = kind === 'movie' || kind === 'tv' ? country() : '';
  const kept = /** @type {any} */ (await library.query('tmdb.cached', { kind, id: String(id), country: c }));
  if (kept && !fresh && Date.now() - kept.fetchedAt < FRESH[kind]) return JSON.parse(kept.body);
  const [show, n] = String(id).split('/');
  const got = kind === 'season' ? await ask('season', { id: show, n }) : kind === 'person' ? await ask('person', { id }) : await ask('title', { type: kind, id, country: c });
  if (got?.error) return kept ? JSON.parse(kept.body) : got;
  await library.titleCache([{ kind, id: String(id), country: c, body: got }]);
  return got;
}
