// Open Library (openlibrary.org, the Internet Archive's free catalog of books; no key, open to
// any site): a book's authors, first year and usual page count, looked up from this device
// while you add a book (Books, December 16). Only the words you typed go there, with no cookies
// and no referrer; what comes back is shown as plain text, never as markup.

const SEARCH = 'https://openlibrary.org/search.json';
const FIELDS = 'key,title,author_name,first_publish_year,number_of_pages_median';
/** A work's own address, its id checked first: only Open Library's work ids make links. */
const WORK = /^\/works\/(OL\d{1,12}W)$/;

/** @param {unknown} x @param {number} n */
const cut = (x, n) => (typeof x === 'string' && x.trim() ? x.trim().replace(/\s+/g, ' ').slice(0, n) : null);
/** @param {unknown} x @param {number} lo @param {number} hi */
const whole = (x, lo, hi) => (typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : null);

/**
 * Books that match what was typed, best first: each with the form's values (Title, Author,
 * Year, Pages) and its Open Library id, which makes the book's key (the same book added on two
 * devices is one book).
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('./RecordsScreen.jsx').LookupHit[]>}
 */
export async function findBooks(q, signal) {
  const url = `${SEARCH}?q=${encodeURIComponent(q.slice(0, 200))}&fields=${FIELDS}&limit=8`;
  const r = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw new Error(`Open Library answered ${r.status}`);
  return booksFrom(await r.json());
}

/** The matches in Open Library's answer (exported for its tests). @param {any} body */
export function booksFrom(body) {
  const docs = Array.isArray(body?.docs) ? body.docs : [];
  /** @type {import('./RecordsScreen.jsx').LookupHit[]} */ const out = [];
  for (const d of docs) {
    const ol = typeof d?.key === 'string' ? WORK.exec(d.key)?.[1] : null;
    const title = cut(d?.title, 300);
    const id = `ol-${ol}`;
    if (!ol || !title || out.some((x) => x.id === id)) continue;
    const authors = (Array.isArray(d.author_name) ? d.author_name : []).map((/** @type {unknown} */ a) => cut(a, 120)).filter(Boolean).slice(0, 3).join(', ') || null;
    const year = whole(d.first_publish_year, 1000, 2100);
    const pages = whole(d.number_of_pages_median, 1, 20000);
    out.push({
      id, name: title, detail: [authors, year].filter(Boolean).join(' · '),
      values: { Title: title, Author: authors, Year: year, Pages: pages, Link: `https://openlibrary.org/works/${ol}` },
    });
  }
  return out;
}
