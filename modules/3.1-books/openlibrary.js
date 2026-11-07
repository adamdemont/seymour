// Books from Open Library (3.1.1): found by title, author or ISBN, or from a pasted Open
// Library address, with covers; a book's description, subjects and authors read again
// from its work page when it opens. No account and no key. A book is a work (all its
// editions), named by its work id (OL45804W), so two devices adding Dune add one book.

import { fetchText } from '../../core/fetch-text.js';
import { serviceUsable } from '../../core/services.js';
import { t } from '../../core/catalog.js';
import { isbnIn, openLibraryIn } from './addresses.js';

/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */

const SITE = 'https://openlibrary.org';
const FIELDS = 'key,title,subtitle,author_name,first_publish_year,cover_i,isbn,edition_count,number_of_pages_median,subject';

const json = async (/** @type {string} */ url) => JSON.parse((await fetchText(url, { accept: 'application/json' })).text);

/** A cover by its id, medium size (about 180 pixels wide). */
export const coverOf = (/** @type {unknown} */ id) => (Number(id) > 0 ? `https://covers.openlibrary.org/b/id/${Number(id)}-M.jpg` : null);

/** The ISBN to keep: the first 13-digit one, else the first. */
const isbnPick = (/** @type {unknown} */ list) => {
  const all = Array.isArray(list) ? list.map(String) : [];
  return all.find((x) => x.length === 13) ?? all[0] ?? null;
};

/** A name list as a line: "Frank Herbert", "Neil Gaiman and Terry Pratchett", "A, B and 2 others". */
export function creatorsOf(/** @type {unknown} */ names) {
  const all = [...new Set((Array.isArray(names) ? names : []).map((n) => String(n ?? '').trim()).filter(Boolean))];
  if (!all.length) return null;
  if (all.length === 1) return all[0];
  if (all.length === 2) return t('books.creators.two', { a: all[0], b: all[1] });
  return t('books.creators.more', { a: all[0], b: all[1], n: all.length - 2 });
}

/** One search result as a found title. @returns {FoundTitle | null} */
export function fromDoc(/** @type {any} */ doc) {
  const id = String(doc?.key ?? '').match(/^\/works\/(OL\d+W)$/)?.[1];
  if (!id || !doc.title) return null;
  const editions = Number(doc.edition_count) || 0;
  const isbn = isbnPick(doc.isbn);
  return {
    sourceId: id, kind: 'Book', name: String(doc.title), creator: creatorsOf(doc.author_name), releaseDate: doc.first_publish_year ? String(doc.first_publish_year) : null,
    description: null, imageUrl: coverOf(doc.cover_i), url: `${SITE}/works/${id}`,
    externalIds: { openLibrary: id, ...(isbn ? { isbn } : {}) },
    details: {
      ...(doc.subtitle ? { subtitle: String(doc.subtitle) } : {}), ...(editions ? { editions } : {}),
      ...(Number(doc.number_of_pages_median) > 0 ? { pages: Number(doc.number_of_pages_median) } : {}),
      ...(Array.isArray(doc.subject) && doc.subject.length ? { subjects: doc.subject.slice(0, 10).map(String) } : {}),
    },
    line: editions > 1 ? t('books.found.editions', { n: editions }) : null,
  };
}

/** Open Library's descriptions are Markdown with references and an "Also contained in" list: just the words. */
export function cleanDescription(/** @type {unknown} */ d) {
  const text = typeof d === 'string' ? d : typeof d === 'object' && d && typeof (/** @type {any} */ (d).value) === 'string' ? /** @type {any} */ (d).value : '';
  if (!text.trim()) return null;
  const out = text.replace(/\r\n?/g, '\n').split(/\n-{3,}\s*\n/)[0]
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '')          // reference lines: [1]: https://...
    .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, '$1')      // [words](address)
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1')            // [words][1]
    .replace(/\(\s*\)/g, '').replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1')
    .replace(/\n{3,}/g, '\n\n').trim();
  return out ? out.slice(0, 5000) : null;
}

/**
 * Books matching what was typed (3.1.1): an ISBN asks for that book; an Open Library
 * address gives that work; anything else searches titles and authors.
 * @returns {Promise<FoundTitle[]>}
 */
export async function search(/** @type {string} */ words) {
  if (!(await serviceUsable('openLibrary'))) return [];
  const pasted = openLibraryIn(words);
  if (pasted) {
    const work = pasted.work ?? (await workOfEdition(pasted.edition));
    const one = work ? await refresh(work) : null;
    return one ? [one] : [];
  }
  const isbn = isbnIn(words);
  const query = isbn ? `isbn=${isbn}` : `q=${encodeURIComponent(words.trim())}`;
  const r = await json(`${SITE}/search.json?${query}&fields=${FIELDS}&limit=20`);
  const seen = new Set();
  return (r?.docs ?? []).map(fromDoc).filter((/** @type {FoundTitle | null} */ f) => f && !seen.has(f.sourceId) && seen.add(f.sourceId));
}

/** The work an edition (OL7353617M) belongs to. */
async function workOfEdition(/** @type {string | null | undefined} */ edition) {
  if (!edition) return null;
  const r = await json(`${SITE}/books/${edition}.json`).catch(() => null);
  return String(r?.works?.[0]?.key ?? '').match(/(OL\d+W)$/)?.[1] ?? null;
}

/**
 * A work's details again (3.0.2): its title, description, cover, subjects, first
 * publication and up to three authors' names. Null when Open Library no longer has it.
 * @returns {Promise<FoundTitle | null>}
 */
export async function refresh(/** @type {string} */ id, hop = false) {
  if (!/^OL\d+W$/.test(id) || !(await serviceUsable('openLibrary'))) return null;
  let w;
  try { w = await json(`${SITE}/works/${id}.json`); } catch (e) { if (/** @type {any} */ (e)?.status === 404) return null; throw e; }
  // A work merged into another names where it went (once: a redirect to a redirect stops).
  if (w?.type?.key === '/type/redirect') return hop ? null : refresh(String(w.location ?? '').replace(/^\/works\//, ''), true);
  if (!w?.title) return null;
  const authorKeys = (Array.isArray(w.authors) ? w.authors : []).map((/** @type {any} */ a) => a?.author?.key ?? a?.key).filter((/** @type {unknown} */ k) => typeof k === 'string' && /^\/authors\/OL\d+A$/.test(k)).slice(0, 3);
  const names = await Promise.all(authorKeys.map((/** @type {string} */ k) => json(`${SITE}${k}.json`).then((a) => a?.name ?? null, () => null)));
  const year = String(w.first_publish_date ?? '').match(/\b(\d{4})\b/)?.[1] ?? null;
  return {
    sourceId: id, kind: 'Book', name: String(w.title), creator: creatorsOf(names), releaseDate: year, description: cleanDescription(w.description),
    imageUrl: coverOf((Array.isArray(w.covers) ? w.covers : []).find((/** @type {unknown} */ c) => Number(c) > 0)), url: `${SITE}/works/${id}`,
    externalIds: { openLibrary: id },
    details: {
      ...(w.subtitle ? { subtitle: String(w.subtitle) } : {}),
      ...(Array.isArray(w.subjects) && w.subjects.length ? { subjects: w.subjects.slice(0, 10).map(String) } : {}),
    },
  };
}

export default { search, refresh: (/** @type {string} */ id) => refresh(id) };
