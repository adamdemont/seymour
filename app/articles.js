// What the Articles screen and the reader share (docs/r3-plan.md): the filters you chose,
// kept while you go into an article and back; the order of the list you opened it from, so
// next and previous follow it even as reading takes items out of Unread only; and read
// time from a word count.

import { signal } from '@preact/signals';
import { parseQuery, ftsQuery } from '@db/v2/search.js';

/** About how many words a minute, for read time (modules/articles.md). */
export const WORDS_A_MINUTE = 230;

/** Minutes to read this many words: at least 1, or null with no count. */
export const readMinutes = (/** @type {number | null | undefined} */ words) => (words ? Math.max(1, Math.round(words / WORDS_A_MINUTE)) : null);

/** @typedef {{ unread: boolean, favorites: boolean, source: string, q: string, sort: string, asc: boolean, limit: number }} ArticleFilters */

/** @type {ArticleFilters} */
export const FILTERS_START = { unread: true, favorites: false, source: '', q: '', sort: 'published', asc: false, limit: 200 };
/** The filters showing; kept for the session. */
export const filters = signal(FILTERS_START);
export const setFilters = (/** @type {Partial<ArticleFilters>} */ v) => { filters.value = { ...filters.value, ...v }; };

/** The list's keys in order, as last shown, for the reader's next and previous. */
export const listed = signal(/** @type {string[]} */ ([]));
/** Articles opened from the list this session: they stay in it under Unread only. */
export const opened = signal(/** @type {string[]} */ ([]));
export const noteOpened = (/** @type {string} */ key) => { if (!opened.value.includes(key)) opened.value = [...opened.value, key]; };

/** The query's parameters for these filters. @param {ArticleFilters} f */
export function listParams(f) {
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  return { unread: f.unread, favorites: f.favorites, source: f.source || null, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: opened.value };
}

/** An article's address in the frame. */
export const articlePath = (/** @type {string} */ key) => `/articles/item/${encodeURIComponent(key)}`;
