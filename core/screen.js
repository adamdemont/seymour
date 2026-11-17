// Movies and shows (R13): what the page and the engine share about TMDB's titles, with no
// library or network of its own.

import { t } from './catalog.js';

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
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
