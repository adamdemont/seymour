// Free audiobooks from LibriVox (3.1.4): public-domain books read by volunteers, each its
// own feed whose chapters play in the podcast player. Found by name in Add (a tab of its
// own, asked only when chosen), and from a book's page in Entertainment. LibriVox's API
// matches a title from its start and an author by last name, so both are asked.

import { fetchText } from '../../core/fetch-text.js';
import { serviceUsable } from '../../core/services.js';
import { t } from '../../core/catalog.js';

/** @typedef {import('../../core/modules.js').SearchResult} SearchResult */

const API = 'https://librivox.org/api/feed/audiobooks';

/** One question to the API: its books, or none when it found nothing (it answers 404 then). */
async function ask(/** @type {string} */ path) {
  try {
    const r = JSON.parse((await fetchText(`${API}/${path}?format=json&extended=1&coverart=1&limit=20`, { accept: 'application/json' })).text);
    return Array.isArray(r?.books) ? r.books : [];
  } catch (e) {
    if (/** @type {any} */ (e)?.status === 404) return [];
    throw e;
  }
}

/** "11:22:33" as "11 hr 22 min". */
export function lengthOf(/** @type {unknown} */ total) {
  const m = String(total ?? '').match(/^(\d+):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h ? t('books.librivox.hours', { h, m: min }) : t('books.librivox.minutes', { n: Math.max(1, min) });
}

/** A book as Add shows it, its feed the address Add finds. @returns {SearchResult | null} */
export function fromBook(/** @type {any} */ b) {
  const id = String(b?.id ?? '');
  if (!/^\d+$/.test(id) || !b.title) return null;
  const authors = (Array.isArray(b.authors) ? b.authors : []).map((/** @type {any} */ a) => [a?.first_name, a?.last_name].filter(Boolean).join(' ').trim()).filter(Boolean);
  const sections = Number(b.num_sections) || 0;
  const length = lengthOf(b.totaltime);
  const detail = [sections ? t('books.librivox.sections', { n: sections }) : null, length, b.language || null].filter(Boolean).join(' · ');
  return {
    name: String(b.title).trim(), by: authors.join(', ') || null, feedUrl: /^https?:\/\/(www\.)?librivox\.org\/rss\/\d+$/.test(String(b.url_rss ?? '')) ? String(b.url_rss).replace(/^http:/, 'https:') : `https://librivox.org/rss/${id}`,
    image: typeof b.coverart_thumbnail === 'string' && /^https:\/\//.test(b.coverart_thumbnail) ? b.coverart_thumbnail : null, count: null, detail: detail || null,
  };
}

/** Audiobooks by title (from its start) and by author (the last word as a last name), titles first. @returns {Promise<SearchResult[]>} */
export async function search(/** @type {string} */ words) {
  if (!(await serviceUsable('librivox'))) return [];
  const w = words.trim().replace(/\s+/g, ' ');
  if (!w) return [];
  const last = w.split(' ').pop() ?? '';
  const [byTitle, byAuthor] = await Promise.all([
    ask(`title/${encodeURIComponent(`^${w}`)}`),
    /^[\p{L}'-]{2,}$/u.test(last) ? ask(`author/${encodeURIComponent(last)}`).catch(() => []) : Promise.resolve([]),
  ]);
  const seen = new Set();
  return /** @type {SearchResult[]} */ ([...byTitle, ...byAuthor].map(fromBook).filter((r) => r && !seen.has(r.feedUrl) && seen.add(r.feedUrl)));
}

/**
 * A book's free audiobooks, for its page in Entertainment: titles that begin as it does,
 * kept when an author's last name matches (or there's no author to go by).
 * @param {{ name: string, creator: string | null }} book
 * @returns {Promise<SearchResult[]>}
 */
export async function audiobooksOf({ name, creator }) {
  if (!(await serviceUsable('librivox'))) return [];
  const title = String(name).replace(/\s*[:(].*$/, '').trim();
  if (!title) return [];
  const rows = /** @type {SearchResult[]} */ ((await ask(`title/${encodeURIComponent(`^${title}`)}`)).map(fromBook).filter((/** @type {SearchResult | null} */ r) => r !== null));
  const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const lastNames = String(creator ?? '').split(/,| and /).map((n) => fold(n.trim().split(/\s+/).pop() ?? '')).filter(Boolean);
  return lastNames.length ? rows.filter((r) => lastNames.some((l) => fold(r.by ?? '').includes(l))) : rows;
}

export default { search };
