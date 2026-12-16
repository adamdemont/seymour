// Books (Entertainment; modules redesign, December 16; prototype "Books"): what you're reading,
// what you want to read, and what you've finished, with the page you're on and your stars.
// Commons Works (the book), WorkCredits (its authors, as the book names them) and BookEditions
// (your copy: its format and pages) under PersonWorks (you and the book). Typing a title and
// pressing Look up fills in the authors, year and pages from Open Library, from this device.

import { t } from '@core/catalog.js';
import { RecordsScreen, SummaryList, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { findBooks } from '../open-library.js';
import { STARS, starsOf, ratingOf, rated, tidy, names, workKey, workChanges, creditChanges, statusAction, today } from './works.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/store.js').Change} Change */

const FORMATS = /** @type {const} */ (['Paperback', 'Hardcover', 'Mass Market', 'Ebook', 'Audiobook']);
const READING = ['In Progress', 'On Hold'];
const DONE = ['Completed', 'Dropped'];
const year = () => String(new Date().getFullYear());
/** Whether a book was finished this year. @param {any} r */
const thisYear = (r) => r.Status === 'Completed' && String(r.FinishedDate ?? '').startsWith(year());
/**
 * Goodreads' and StoryGraph's own words, as their exports write them (Exclusive Shelf, Read
 * Status, Binding, Format). A shelf of your own isn't a status: such a book is read as usual.
 * @type {Record<string, string>}
 */
const SHELVES = { 'to-read': 'Want To', 'currently-reading': 'In Progress', read: 'Completed', 'did-not-finish': 'Dropped', paused: 'On Hold' };
/** @type {Record<string, string>} */
const BINDINGS = { 'mass market paperback': 'Mass Market', 'kindle edition': 'Ebook', ebook: 'Ebook', digital: 'Ebook', 'audible audio': 'Audiobook', 'audio cd': 'Audiobook', audio: 'Audiobook', 'audiobook': 'Audiobook', paperback: 'Paperback', hardcover: 'Hardcover' };
/** Stars as an export writes them: Goodreads' 0 is none; StoryGraph's 4.25 is 4. @param {string} s */
export const starsIn = (s) => (/^\d(\.\d+)?$/.test(s) ? (0.5 > Number(s) ? null : String(Math.min(5, Math.round(Number(s))))) : undefined);

/** The copy's key: one per book. @param {string} work */
const copyKey = (work) => `${work}>copy`;

const FIELDS = /** @type {FormField[]} */ ([
  { col: 'Title', virtual: { type: 'text', max: 300, required: true }, wide: true, table: false },
  { col: 'Author', virtual: { type: 'text', max: 300 }, hint: true, table: false, aka: ['Authors'] },
  { col: 'Year', virtual: { type: 'whole', min: 1000, max: 2100 }, table: false, aka: ['Original Publication Year', 'Year Published'] },
  { col: 'Status', words: true, aka: ['Exclusive Shelf', 'Read Status'], sheet: (s) => SHELVES[s.toLowerCase()] },
  { col: 'Format', virtual: { type: 'choice', options: FORMATS }, words: true, table: false, aka: ['Binding'], sheet: (s) => BINDINGS[s.toLowerCase()] },
  { col: 'Pages', virtual: { type: 'whole', min: 1, max: 20000 }, show: (v) => v.Format !== 'Audiobook', table: false, aka: ['Number of Pages'] },
  { col: 'ProgressValue', show: (v) => READING.includes(v.Status) && v.Format !== 'Audiobook' },
  { col: 'StartedDate', show: (v) => v.Status !== 'Want To' },
  { col: 'FinishedDate', show: (v) => DONE.includes(v.Status), aka: ['Date Read', 'Last Date Read'] },
  { col: 'Stars', virtual: { type: 'choice', options: STARS }, words: true, show: (v) => DONE.includes(v.Status), table: false, aka: ['My Rating', 'Star Rating'], sheet: starsIn },
  { col: 'Review', wide: true, table: false, aka: ['My Review'] },
]);

/** @param {string} status @returns {RecordTab} */
const tab = (status) => ({
  id: '', table: 'PersonWorks', query: 'books.list', icon: 'book-open',
  fields: FIELDS,
  defaults: () => ({ Status: status, Format: 'Paperback' }),
  toForm: (r) => ({ Title: r.Title, Author: r.Author, Year: r.Year, Format: r.Format, Pages: r.Pages, Stars: starsOf(r.Rating) }),
  lookup: {
    after: 'Title', query: (v) => [v.Title, v.Author].filter(Boolean).join(' '),
    find: async (q, signal) => (await findBooks(q, signal)).map((h) => ({ ...h, detail: [h.detail, h.values.Pages ? t('frame.books.pages', { n: h.values.Pages }) : null].filter(Boolean).join(' · ') })),
  },
  before: (v, row) => {
    /** @type {{ [col: string]: any }} */ const out = { ...v, Rating: ratingOf(v.Stars) };
    if (!row) out.WorkID = workKey('book', v, `${tidy(v.Title)} ${names(v.Author)[0] ?? ''}`);
    if (v.Status === 'Completed' && !v.FinishedDate && !row?.FinishedDate) out.FinishedDate = today();
    if (READING.includes(v.Status) && !v.StartedDate && !row) out.StartedDate = today();
    return out;
  },
  // The book, its authors and your copy, written before your row.
  first: (v, row) => {
    const work = row?.WorkID ?? v.WorkID;
    /** @type {Change[]} */ const out = workChanges(work, 'Book', { Name: tidy(v.Title), ReleaseYear: v.Year ?? null, ...(v._from ? { WebsiteURL: v._from.values.Link } : {}) });
    out.push(...creditChanges(work, 'Author', names(v.Author), names(row?.Author)));
    if (v.Format) {
      const copy = { Format: v.Format, PageCount: v.Format === 'Audiobook' ? null : v.Pages ?? null };
      out.push({ o: 'put', t: 'BookEditions', k: copyKey(work), v: { WorkID: work, ...copy, CreatedAt: Date.now() } }, { o: 'set', t: 'BookEditions', k: copyKey(work), v: { ...copy, TrashedAt: null } });
    } else if (row?.Format) out.push({ o: 'set', t: 'BookEditions', k: copyKey(work), v: { TrashedAt: Date.now() } });
    return out;
  },
  title: (r, typed) => r.Title ?? typed?.Title ?? '',
  meta: (r) => [
    r.Author, r.Year ? String(r.Year) : null, r.Format ? t(`frame.books.o.Format.${r.Format}`) : null,
    r.Status === 'Completed' && r.FinishedDate ? t('frame.books.finishedOn', { date: day(r.FinishedDate) }) : null,
    r.Status === 'Dropped' && r.FinishedDate ? t('frame.books.stoppedOn', { date: day(r.FinishedDate) }) : null,
    READING.includes(r.Status) && r.StartedDate ? t('frame.books.startedOn', { date: day(r.StartedDate) }) : null,
    rated(r.Rating),
  ],
  meter: (r) => (READING.includes(r.Status) && r.Pages && r.ProgressValue != null
    ? { value: r.ProgressValue, max: r.Pages, label: t('frame.books.pageOf', { page: String(Math.round(r.ProgressValue)), pages: String(r.Pages) }) } : null),
  badges: (r) => [
    r.Status === 'On Hold' && { text: t('frame.books.paused') },
    r.Status === 'Dropped' && { text: t('frame.books.dnf') },
    (r.TimesCompleted ?? 0) > 1 && { text: t('frame.books.times', { n: r.TimesCompleted }), tone: /** @type {const} */ ('ok') },
  ],
  text: (r) => r.Review,
});

const START = statusAction('books', { id: 'start', icon: 'book-open', when: (r) => r.Status === 'Want To', to: () => ({ Status: 'In Progress', StartedDate: today() }) });
const FINISH = statusAction('books', { id: 'finish', icon: 'check', when: (r) => READING.includes(r.Status),
  to: (r) => ({ Status: 'Completed', FinishedDate: today(), TimesCompleted: (r.TimesCompleted ?? 0) + 1, ...(r.Pages ? { ProgressValue: r.Pages } : {}) }) });
const PAUSE = statusAction('books', { id: 'pause', icon: 'pause', when: (r) => r.Status === 'In Progress', to: () => ({ Status: 'On Hold' }) });
const RESUME = statusAction('books', { id: 'resume', icon: 'play', when: (r) => r.Status === 'On Hold', to: () => ({ Status: 'In Progress' }) });
const STOP = statusAction('books', { id: 'stop', icon: 'stop', when: (r) => READING.includes(r.Status), to: () => ({ Status: 'Dropped', FinishedDate: today() }) });
const AGAIN = statusAction('books', { id: 'again', icon: 'restart', when: (r) => DONE.includes(r.Status), to: () => ({ Status: 'In Progress', StartedDate: today(), FinishedDate: null, ProgressValue: null }) });

/**
 * The authors of your books (prototype "Authors"): each with how many of their books you have
 * read, are reading and want to read, your stars for them, and a link to look for their other
 * books on Open Library (which opens there; nothing is sent from here).
 * @param {any[]} rows
 */
export function authorsOf(rows) {
  /** @type {Map<string, { name: string, done: number, now: number, want: number, stars: number[], last: number }>} */
  const by = new Map();
  for (const r of rows) {
    for (const name of names(r.Author)) {
      const k = name.toLowerCase();
      const a = by.get(k) ?? { name, done: 0, now: 0, want: 0, stars: [], last: 0 };
      if (r.Status === 'Completed') a.done += 1;
      else if (READING.includes(r.Status)) a.now += 1;
      else if (r.Status === 'Want To') a.want += 1;
      const st = Number(starsOf(r.Rating));
      if (st > 0) a.stars.push(st);
      a.last = Math.max(a.last, r.UpdatedAt ?? 0);
      by.set(k, a);
    }
  }
  return [...by.values()].sort((a, b) => (b.done + b.now + b.want) - (a.done + a.now + a.want) || a.name.localeCompare(b.name));
}

/** @param {any[]} rows */
const Authors = (rows) => (
  <SummaryList label={t('frame.books.tab.authors')} items={authorsOf(rows).map((a) => ({
    key: a.name, title: a.name,
    meta: [
      a.done ? t('frame.books.a.read', { n: a.done }) : null, a.now ? t('frame.books.a.reading', { n: a.now }) : null,
      a.want ? t('frame.books.a.want', { n: a.want }) : null,
      a.stars.length ? t('frame.books.a.stars', { n: (a.stars.reduce((s, x) => s + x, 0) / a.stars.length).toFixed(1) }) : null,
    ],
    badge: a.stars.length && a.stars.reduce((s, x) => s + x, 0) / a.stars.length >= 4.5 ? { text: t('frame.books.a.favorite'), tone: 'ok' } : null,
    link: { href: `https://openlibrary.org/search?author=${encodeURIComponent(a.name)}&sort=new`, text: t('frame.books.a.more') },
  }))} />
);

/** @type {RecordModule} */
export const BOOKS = {
  id: 'books', group: 'entertainment', icon: 'book-open', note: 'frame.books.note',
  sub: (all) => {
    const n = all.reading.length + all.toread.length + all.finished.length;
    if (!n) return t('frame.books.subEmpty');
    return [all.reading.length ? t('frame.books.subReading', { n: all.reading.length }) : null, t('frame.books.subYear', { n: all.finished.filter(thisYear).length })].filter(Boolean).join(' ');
  },
  tabs: [
    { ...tab('In Progress'), id: 'reading', filter: (r) => READING.includes(r.Status), actions: [FINISH, PAUSE, RESUME, STOP],
      sort: (a, b) => Number(a.Status === 'On Hold') - Number(b.Status === 'On Hold') || b.UpdatedAt - a.UpdatedAt },
    { ...tab('Want To'), id: 'toread', filter: (r) => r.Status === 'Want To', actions: [START] },
    { ...tab('Completed'), id: 'finished', filter: (r) => DONE.includes(r.Status), actions: [AGAIN],
      stats: (rows) => {
        const mine = rows.filter(thisYear);
        const pages = mine.reduce((s, r) => s + (r.Pages ?? 0), 0);
        const stars = rows.map((r) => Number(starsOf(r.Rating))).filter((x) => x > 0);
        return [
          { label: t('frame.books.stat.year', { year: year() }), value: mine.length },
          { label: t('frame.books.stat.pages', { year: year() }), value: pages.toLocaleString() },
          { label: t('frame.books.stat.stars'), value: stars.length ? (stars.reduce((s, x) => s + x, 0) / stars.length).toFixed(1) : '–', note: t('frame.books.stat.starsNote', { n: stars.length }) },
        ];
      } },
    { ...tab('In Progress'), id: 'authors', filter: (r) => names(r.Author).length > 0, view: Authors, count: (rows) => authorsOf(rows).length, addTo: 'reading' },
  ],
};

export function BooksScreen() {
  useWords('books');
  return <RecordsScreen m={BOOKS} />;
}
