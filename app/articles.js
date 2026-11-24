// What the Articles screen and the reader share (docs/r3-plan.md): the filters you chose,
// kept while you go into an article and back; the order of the list you opened it from, so
// next and previous follow it even as reading takes items out of Unread only; and read
// time from a word count.

import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { doneOf } from './favorites.jsx';

/** About how many words a minute, for read time (modules/articles.md). */
export const WORDS_A_MINUTE = 230;

/** Minutes to read this many words: at least 1, or null with no count. */
export const readMinutes = (/** @type {number | null | undefined} */ words) => (words ? Math.max(1, Math.round(words / WORDS_A_MINUTE)) : null);

/** Minutes as words: "12 min", "1 hr 5 min", "2 hr" (not "2 hr 0 min"). @param {number} m */
export function minutesWords(m) {
  if (m < 60) return t('frame.minutes', { n: m });
  return m % 60 ? t('frame.hours', { h: Math.floor(m / 60), m: m % 60 }) : t('frame.hoursOnly', { h: m / 60 });
}

/**
 * @typedef {{ unread: boolean, favorites: boolean, source: string, q: string, sort: string, asc: boolean, limit: number,
 *   author: string, kind: string, time: string, images: boolean, updated: boolean, done?: boolean }} ArticleFilters
 */

/** @type {ArticleFilters} */
export const FILTERS_START = { unread: true, favorites: false, source: '', q: '', sort: 'published', asc: false, limit: 200, author: '', kind: '', time: '', images: false, updated: false };
/** The filters past the first row, for More filters' count. */
export const MORE_FILTERS = /** @type {const} */ (['author', 'kind', 'time', 'images', 'updated']);
/** The filters showing; kept for the session. */
export const filters = signal(FILTERS_START);
export const setFilters = (/** @type {Partial<ArticleFilters>} */ v) => { filters.value = { ...filters.value, ...v }; };

/** The list's keys in order, as last shown, for the reader's next and previous. */
export const listed = signal(/** @type {string[]} */ ([]));
/** I have N minutes (6.3): the reading budget, in minutes; 0 when off. Kept for the session. */
export const budget = signal(0);

/** The unread articles that fit in a budget, shortest first, as many as fit. @param {any[]} rows @param {number} minutes */
export function fitBudget(rows, minutes) {
  let left = minutes;
  const out = [];
  for (const a of rows.filter((r) => !r.readAt && !r.mutedBy && r.words).sort((x, y) => x.words - y.words)) {
    const m = readMinutes(a.words) ?? 0;
    if (m <= left) { out.push(a); left -= m; }
  }
  return out;
}

/** Rows a muted word folded that you chose to see anyway, this session. */
export const shownAnyway = signal(/** @type {string[]} */ ([]));
/** The article showing beside the list in the Reader view. */
export const splitPick = signal(/** @type {string | null} */ (null));
/** Articles opened from the list this session: they stay in it under Unread only. */
export const opened = signal(/** @type {string[]} */ ([]));
export const noteOpened = (/** @type {string} */ key) => { if (!opened.value.includes(key)) opened.value = [...opened.value, key]; };

const DAY = 86_400_000;

/**
 * The query's parameters for these filters. The Older than rule (days, 0 = off) applies to
 * the default view, not to a search.
 * @param {ArticleFilters} f @param {number} [olderThanDays]
 */
export function listParams(f, olderThanDays = 0) {
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  return { unread: f.unread, favorites: f.favorites, done: doneOf(f), source: f.source || null, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: opened.value,
    author: f.author || null, kind: f.kind || null, time: f.time || null, images: f.images, updated: f.updated,
    olderThan: olderThanDays && !fts ? hour - olderThanDays * DAY : null };
}

/** An article's address in the frame. */
export const articlePath = (/** @type {string} */ key) => `/articles/item/${encodeURIComponent(key)}`;
