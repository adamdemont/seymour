// A words watch's matching (app/watches.js), apart so it can be tested on its own.

/** A LIKE pattern for the words, case folded, with % and _ taken literally. @param {string} words */
export const likeOf = (words) => `%${words.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** The sections a words watch looks in, as the query takes them; null for all. @param {unknown} sections */
export const sectionsOf = (sections) => (Array.isArray(sections) && sections.length ? `|${sections.join('|')}|` : null);
