// Movies and shows (R13): what the page and the engine share about TMDB's titles, with no
// library or network of its own.

/** An IMDb or TMDB link's id, if the text is one. @param {string} text @returns {{ imdb: string } | { type: 'movie' | 'tv' | 'person', id: number } | null} */
export function linkIn(text) {
  const t = text.trim();
  const imdb = /imdb\.com\/(?:[a-z-]+\/)?title\/(tt\d{5,10})/i.exec(t) ?? /^(tt\d{5,10})$/.exec(t);
  if (imdb) return { imdb: imdb[1].toLowerCase() };
  const tm = /themoviedb\.org\/(movie|tv|person)\/(\d+)/i.exec(t);
  if (tm) return { type: /** @type {'movie' | 'tv' | 'person'} */ (tm[1].toLowerCase()), id: Number(tm[2]) };
  return null;
}
