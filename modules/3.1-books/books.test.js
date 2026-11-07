// The Books module with the core (docs/modules/3.1-books.md): a LibriVox audiobook's
// feed is Books, its chapters episodes (3.1, 3.1.4); Open Library's books by words, ISBN
// or a pasted address, and a book's details again (3.1.1); LibriVox's audiobooks in Add
// and for a book's page; each switched off. Every site is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, searchSources, titleSections } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import podcasts from '../3.5-podcasts/module.js';
import entertainment from '../3.0-entertainment/module.js';
import books from './module.js';
import { isbnIn, openLibraryIn, librivoxFeedId } from './addresses.js';

register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');
const { contentTypeOf } = await import('../../core/checker.js');
const ol = await import('./openlibrary.js');
const lv = await import('./librivox.js');

resetModules();
registerModule(blogs);
registerModule(podcasts);
registerModule(entertainment);
registerModule(books);
setCatalog('en-US', { ...en, ...moduleWords() });

let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
const json = (/** @type {any} */ body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  asked = [];
  answers = {};
  values.value = {};
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(decodeURIComponent(u.href));
    if (u.pathname === '/api/config') return json({});
    const fn = answers[`${u.host}${decodeURIComponent(u.pathname)}`];
    return fn ? fn(u) : json({ error: 'not found' }, 404);
  });
});

const librivoxFeed = `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>
  <title>Pride and Prejudice by Jane Austen (1775 - 1817)</title><link>https://librivox.org/pride-and-prejudice-by-jane-austen/</link>
  <itunes:author>LibriVox</itunes:author><itunes:category text="Arts"/>
  <item><title>01 - Chapter 1</title><guid>https://archive.org/download/pp/pride_01.mp3</guid><enclosure url="https://archive.org/download/pp/pride_01.mp3" length="5000000" type="audio/mpeg"/><itunes:duration>9:12</itunes:duration></item>
  <item><title>02 - Chapter 2</title><guid>https://archive.org/download/pp/pride_02.mp3</guid><enclosure url="https://archive.org/download/pp/pride_02.mp3" length="5000000" type="audio/mpeg"/></item>
</channel></rss>`;

test('a LibriVox audiobook’s feed is Books, before Podcasts, and its chapters are episodes', () => {
  const feed = parseFeed(librivoxFeed, 'https://librivox.org/rss/52');
  const found = detectType({ url: 'https://librivox.org/rss/52', feed });
  assert.equal(found.type, 'Books');
  assert.equal(found.itemType, 'Book');
  assert.equal(found.reason, 'A LibriVox audiobook');
  // By the page it links to, from another address (a feed reader's copy).
  assert.equal(detectType({ url: 'https://example.com/pp.xml', feed }).type, 'Books');
  // Its chapters' audio makes them episodes, which play in the podcast player.
  assert.equal(contentTypeOf(feed.items[0], 'Book'), 'Episode');
  // Another podcast stays a podcast.
  const other = parseFeed(librivoxFeed.replace('https://librivox.org/pride-and-prejudice-by-jane-austen/', 'https://example.com/show'), 'https://example.com/show.xml');
  assert.equal(detectType({ url: 'https://example.com/show.xml', feed: other }).type, 'Podcasts');
  assert.equal(librivoxFeedId('https://librivox.org/rss/52'), '52');
  assert.equal(librivoxFeedId('https://librivox.org/bookfeeds/pride-and-prejudice.xml'), '/bookfeeds/pride-and-prejudice.xml');
  assert.equal(librivoxFeedId('https://librivox.org/pride-and-prejudice/'), null);
  assert.equal(librivoxFeedId('not an address'), null);
});

test('ISBNs and Open Library addresses are recognized; a wrong check digit isn’t an ISBN', () => {
  assert.equal(isbnIn('978-0-441-01359-3'), '9780441013593');
  assert.equal(isbnIn('ISBN 0441013597'), '0441013597');
  assert.equal(isbnIn('isbn-10: 0-8044-2957-X'), '080442957X');
  assert.equal(isbnIn('9780441013590'), null); // check digit
  assert.equal(isbnIn('1234567890123'), null); // not 978 or 979
  assert.equal(isbnIn('dune'), null);
  assert.deepEqual(openLibraryIn('https://openlibrary.org/works/OL893415W/Dune'), { work: 'OL893415W', edition: null });
  assert.deepEqual(openLibraryIn('https://openlibrary.org/books/OL7353617M/Dune'), { work: null, edition: 'OL7353617M' });
  assert.equal(openLibraryIn('https://openlibrary.org/authors/OL79034A'), null);
  assert.equal(openLibraryIn('https://example.com/works/OL893415W'), null);
});

const dune = { key: '/works/OL893415W', title: 'Dune', author_name: ['Frank Herbert'], first_publish_year: 1965, cover_i: 11481354, isbn: ['0441013597', '9780441013593'], edition_count: 120, number_of_pages_median: 604, subject: ['Science fiction', 'Arrakis'] };

test('Open Library: books by words or ISBN, with covers, editions and pages; one already deduplicated', async () => {
  const section = /** @type {any} */ (titleSections().find((s) => s.section === 'Books'));
  assert.equal(section.slug, 'books');
  assert.deepEqual(section.sources.map((s) => s.id), ['Open Library']);
  answers['openlibrary.org/search.json'] = (u) => json({ docs: [dune, { ...dune }, { key: '/works/OL1W', title: 'Good Omens', author_name: ['Terry Pratchett', 'Neil Gaiman'], first_publish_year: 1990 }, { key: '/authors/OL1A', title: 'not a work' }] });
  const found = await ol.search('dune herbert');
  assert.match(asked.find((a) => a.includes('search.json')) ?? '', /\?q=dune herbert&fields=/);
  assert.equal(found.length, 2);
  assert.deepEqual(found[0], {
    sourceId: 'OL893415W', kind: 'Book', name: 'Dune', creator: 'Frank Herbert', releaseDate: '1965', description: null,
    imageUrl: 'https://covers.openlibrary.org/b/id/11481354-M.jpg', url: 'https://openlibrary.org/works/OL893415W',
    externalIds: { openLibrary: 'OL893415W', isbn: '9780441013593' }, details: { editions: 120, pages: 604, subjects: ['Science fiction', 'Arrakis'] }, line: '120 editions',
  });
  assert.equal(found[1].creator, 'Terry Pratchett and Neil Gaiman');
  assert.equal(found[1].imageUrl, null);
  asked = [];
  await ol.search('978-0-441-01359-3');
  assert.match(asked.find((a) => a.includes('search.json')) ?? '', /\?isbn=9780441013593&/);
});

test('Open Library: a pasted address gives that work, its description cleaned and its authors named; one that’s gone gives nothing', async () => {
  answers['openlibrary.org/works/OL893415W.json'] = () => json({
    key: '/works/OL893415W', title: 'Dune', covers: [-1, 11481354], first_publish_date: 'August 1965', subjects: ['Science fiction'],
    authors: [{ author: { key: '/authors/OL79034A' } }],
    description: { type: '/type/text', value: 'Set on the desert planet [Arrakis][1], **Dune** is the story of Paul.\n\nA [classic](https://example.com).\n\n----------\n**Also contained in:**\n- [Dune Chronicles](https://openlibrary.org/works/OL1W)\n\n[1]: https://example.com/arrakis' },
  });
  answers['openlibrary.org/authors/OL79034A.json'] = () => json({ name: 'Frank Herbert' });
  answers['openlibrary.org/books/OL7353617M.json'] = () => json({ works: [{ key: '/works/OL893415W' }] });
  const [byWork] = await ol.search('https://openlibrary.org/works/OL893415W/Dune');
  assert.equal(byWork.name, 'Dune');
  assert.equal(byWork.creator, 'Frank Herbert');
  assert.equal(byWork.releaseDate, '1965');
  assert.equal(byWork.imageUrl, 'https://covers.openlibrary.org/b/id/11481354-M.jpg');
  assert.equal(byWork.description, 'Set on the desert planet Arrakis, Dune is the story of Paul.\n\nA classic.');
  assert.ok(!asked.some((a) => a.includes('search.json')), 'an address is looked up, not searched');
  const [byEdition] = await ol.search('https://openlibrary.org/books/OL7353617M');
  assert.equal(byEdition.sourceId, 'OL893415W');
  // Moved: its new work.
  answers['openlibrary.org/works/OL2W.json'] = () => json({ type: { key: '/type/redirect' }, location: '/works/OL893415W' });
  assert.equal((await ol.refresh('OL2W'))?.sourceId, 'OL893415W');
  // Gone.
  assert.equal(await ol.refresh('OL9W'), null);
  assert.equal(await ol.refresh('not an id'), null);
});

test('LibriVox: audiobooks in Add by title and author, each as its feed, asked only once its tab is chosen', async () => {
  const tab = searchSources().find((s) => s.id === 'librivox');
  assert.ok(tab?.lazy, 'asked only when its tab is chosen');
  assert.equal(tab?.service, 'librivox');
  const book = { id: '52', title: 'Pride and Prejudice', authors: [{ first_name: 'Jane', last_name: 'Austen' }], url_rss: 'https://librivox.org/rss/52', num_sections: '61', totaltime: '11:22:33', language: 'English', coverart_thumbnail: 'https://archive.org/pp_thumb.jpg' };
  answers['librivox.org/api/feed/audiobooks/title/^pride austen'] = () => json({ error: 'Audiobooks could not be found' }, 404);
  answers['librivox.org/api/feed/audiobooks/author/austen'] = () => json({ books: [book, { ...book, id: '53', title: 'Emma', url_rss: 'http://librivox.org/rss/53', coverart_thumbnail: 'http://insecure.example/x.jpg', totaltime: '0:45:00', num_sections: '1' }] });
  const rows = await lv.search('pride austen');
  assert.deepEqual(rows[0], { name: 'Pride and Prejudice', by: 'Jane Austen', feedUrl: 'https://librivox.org/rss/52', image: 'https://archive.org/pp_thumb.jpg', count: null, detail: '61 sections · 11 hr 22 min · English' });
  assert.deepEqual(rows[1], { name: 'Emma', by: 'Jane Austen', feedUrl: 'https://librivox.org/rss/53', image: null, count: null, detail: '1 section · 45 min · English' });
  // A book's page: titles that begin as it does, by its author.
  answers['librivox.org/api/feed/audiobooks/title/^Pride and Prejudice'] = () => json({ books: [book, { ...book, id: '99', authors: [{ first_name: 'Someone', last_name: 'Else' }] }] });
  const readings = await lv.audiobooksOf({ name: 'Pride and Prejudice: A Novel', creator: 'Jane Austen' });
  assert.deepEqual(readings.map((r) => r.feedUrl), ['https://librivox.org/rss/52']);
});

test('switched off in Connections, neither site is asked', async () => {
  values.value = { books_openlibrary: false, books_librivox: false };
  assert.deepEqual(await ol.search('dune'), []);
  assert.equal(await ol.refresh('OL893415W'), null);
  assert.deepEqual(await lv.search('austen'), []);
  assert.deepEqual(await lv.audiobooksOf({ name: 'Emma', creator: null }), []);
  assert.ok(!asked.some((a) => /openlibrary|librivox/.test(a)), asked.join(', '));
});
