// Movies and shows (R13): what the page and the engine share about TMDB's titles, with no
// library or network of its own.

import { t, getFormatLocale } from './catalog.js';

/** An IMDb or TMDB link's id, if the text is one. @param {string} text @returns {{ imdb: string } | { type: 'movie' | 'tv' | 'person', id: number } | null} */
export function linkIn(text) {
  const t = text.trim();
  const imdb = /imdb\.com\/(?:[a-z-]+\/)?title\/(tt\d{5,10})/i.exec(t) ?? /^(tt\d{5,10})$/.exec(t);
  if (imdb) return { imdb: imdb[1].toLowerCase() };
  const tm = /themoviedb\.org\/(movie|tv|person)\/(\d+)/i.exec(t);
  if (tm) return { type: /** @type {'movie' | 'tv' | 'person'} */ (tm[1].toLowerCase()), id: Number(tm[2]) };
  return null;
}

/** "S2 E4". @param {{ season: number, episode: number }} e */
export const codeOf = (e) => t('frame.watch.code', { s: e.season, e: e.episode });

/** A day TMDB writes (YYYY-MM-DD), in words; the year only when it isn't this one. @param {string | null | undefined} day */
export function dayOf(day) {
  if (!day) return '';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(getFormatLocale(), { weekday: 'short', month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}

/**
 * What's coming, in words: an episode airing, a season premiering, or a movie coming out
 * (one of a person you follow says whose it is), and the day.
 * @param {{ what: string, season?: number | null, episode?: number | null, day?: string | null, title?: string | null }} c
 */
export function comingWords(c) {
  const what = c.what === 'episode' ? (c.episode === 1 ? t('frame.watch.premieres', { s: c.season ?? 0 }) : t('frame.watch.airs', { code: codeOf({ season: Number(c.season), episode: Number(c.episode) }) }))
    : c.what === 'credit' ? t('frame.watch.withPerson', { name: c.title ?? '' }) : t('frame.watch.releases');
  return [what, dayOf(c.day)].filter(Boolean).join(' · ');
}

/** Where a coming row opens: a show's page, a movie's, or TMDB's preview of one not here. @param {{ what: string, key: string }} c */
export const comingPath = (c) => (c.what === 'episode' ? `/videos/show/${encodeURIComponent(c.key)}` : c.what === 'credit' ? `/videos/tmdb/${c.key}` : `/videos/title/${encodeURIComponent(c.key)}`);

/** An episode's season and number from its VideoID ("tv/7/2/4"). @param {string | null | undefined} videoId */
export function seasonAndNumber(videoId) {
  const [, , s, n] = String(videoId ?? '').split('/').map(Number);
  return { season: s || 0, episode: n || 0 };
}
