// 3.1 Books: the Books section of the Entertainment tab, and the Books feed type
// (docs/modules/3.1-books.md). Books found by title, author or ISBN, or from a pasted
// Open Library address, with covers (3.1.1); free audiobooks from LibriVox, each its own
// feed whose chapters play in the podcast player, found in Add or from a book's page
// (3.1.4). The searches, a book's part of its page and the tests load the first time
// they're needed; this manifest, its detection and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';

const test = (/** @type {'openLibrary' | 'librivox'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.1',
  name: 'Books',
  label: () => t('books.module.name'),
  about: () => t('books.module.about'),
  reliesOn: ['3.0'],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Books',
    itemType: 'Book',
    priority: 55, // before Podcasts: a LibriVox reading is a book, though its feed is a podcast's
    detect,
  }],
  itemTypes: [{ type: 'Book', later: 'items.readLater' }],
  titleSections: [{
    section: 'Books',
    slug: 'books',
    icon: 'type-books',
    label: () => t('books.section'),
    hint: () => t('books.hint'),
    lists: {
      want: () => t('books.list.want'),
      doing: () => t('books.list.doing'),
      paused: () => t('books.list.paused'),
      done: () => t('books.list.done'),
      dropped: () => t('books.list.dropped'),
    },
    sources: [{ id: 'Open Library', label: () => t('books.source.openLibrary'), service: 'openLibrary', run: () => import('./openlibrary.js') }],
    titlePart: () => import('./Book.jsx'),
  }],
  search: [{ id: 'librivox', label: () => t('books.search.librivox'), service: 'librivox', lazy: true, run: () => import('./librivox.js') }],
  connections: [
    { id: 'openLibrary', name: () => t('books.connection.openLibrary'), about: () => t('books.connection.openLibrary.about'), paused: () => t('books.connection.paused'), setting: 'books_openlibrary', test: test('openLibrary') },
    { id: 'librivox', name: () => t('books.connection.librivox'), about: () => t('books.connection.librivox.about'), paused: () => t('books.connection.paused'), setting: 'books_librivox', test: test('librivox') },
  ],
  settings,
  catalog,
};
