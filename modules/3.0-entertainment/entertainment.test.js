// The Entertainment module with the core (docs/modules/3.0-entertainment.md): its tab
// and title page as module screens, the sections other modules add (3.0.1), the lists
// and what moving between them notes (3.0.3), and notes kept as HTML (3.0.4).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, moduleWords, titleSections, moduleScreen, modulesOff, offFrom } from '../../core/modules.js';
import { match } from '../../core/router.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import entertainment from './module.js';
import books from '../3.1-books/module.js';

// The library's worker addresses (?worker&url) and raw files, as Vite would give them.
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
const { LISTS, STATUS, listOf, statusChange, notesToHtml, notesToText, parse, listName, sectionOf, fromFeed, FEED } = await import('./titles.js');

resetModules();
registerModule(blogs);
registerModule(entertainment);
registerModule(books);
setCatalog('en-US', { ...en, ...moduleWords() });

test('the tab and a title are the module’s screens, and go while it is off, with the sections that rely on it', () => {
  assert.deepEqual(match('/entertainment'), { screen: 'entertainment', params: {} });
  assert.deepEqual(match('/entertainment/books'), { screen: 'entertainment', params: { section: 'books' } });
  assert.deepEqual(match('/entertainment/books/want'), { screen: 'entertainment', params: { section: 'books', list: 'want' } });
  assert.deepEqual(match('/entertainment/books/title/abc123'), { screen: 'title', params: { section: 'books', key: 'abc123' } });
  assert.ok(moduleScreen('entertainment'));
  assert.ok(moduleScreen('title'));
  assert.equal(moduleScreen('nothing'), null);
  assert.deepEqual(titleSections().map((s) => [s.section, s.slug]), [['Books', 'books']]);
  assert.equal(sectionOf('books')?.section, 'Books');
  assert.equal(sectionOf('Books')?.slug, 'books');
  try {
    modulesOff.value = offFrom(['3.0']);
    assert.deepEqual([...modulesOff.value].sort(), ['3.0', '3.1']); // Books relies on Entertainment
    assert.equal(moduleScreen('entertainment'), null);
    assert.deepEqual(titleSections(), []);
  } finally { modulesOff.value = new Set(); }
});

test('lists are worded for their section, and kept the same way whatever it calls them', () => {
  assert.deepEqual(LISTS, ['want', 'doing', 'paused', 'done', 'dropped']);
  assert.deepEqual(LISTS.map((l) => listName(sectionOf('books'), l)), ['Want to Read', 'Reading', 'On hold', 'Read', 'Dropped']);
  assert.deepEqual(LISTS.map((l) => listName(null, l)), ['Want to', 'In progress', 'On hold', 'Done', 'Dropped']);
  assert.deepEqual(LISTS.map((l) => STATUS[l]), ['Want to', 'In progress', 'On hold', 'Done', 'Dropped']);
  for (const l of LISTS) assert.equal(listOf(STATUS[l]), l);
  assert.equal(listOf(null), null);
  assert.equal(listOf('Watching'), null);
});

test('moving between lists notes when it was started and finished, and counts each finish', () => {
  const t0 = 1_000;
  // Straight to Want to: nothing started or finished.
  assert.deepEqual(statusChange('want', null, t0), { Status: 'Want to', StatusAt: t0, StartedAt: null, FinishedAt: null, TimesFinished: 0 });
  // Starting it notes when.
  const reading = statusChange('doing', { status: 'Want to', startedAt: null, finishedAt: null, times: 0 }, 2_000);
  assert.deepEqual(reading, { Status: 'In progress', StatusAt: 2_000, StartedAt: 2_000, FinishedAt: null, TimesFinished: 0 });
  // Finishing it notes when and counts once; it keeps when it was started.
  const done = statusChange('done', { status: 'In progress', startedAt: 2_000, finishedAt: null, times: 0 }, 3_000);
  assert.deepEqual(done, { Status: 'Done', StatusAt: 3_000, StartedAt: 2_000, FinishedAt: 3_000, TimesFinished: 1 });
  // Done again from Done (choosing the same list) doesn't count twice.
  assert.equal(statusChange('done', { status: 'Done', startedAt: 2_000, finishedAt: 3_000, times: 1 }, 4_000).TimesFinished, 1);
  // Moving it back to Reading keeps the history; finishing again counts a second time.
  const again = statusChange('doing', { status: 'Done', startedAt: 2_000, finishedAt: 3_000, times: 1 }, 5_000);
  assert.deepEqual(again, { Status: 'In progress', StatusAt: 5_000, StartedAt: 2_000, FinishedAt: 3_000, TimesFinished: 1 });
  assert.equal(statusChange('done', { ...again, status: 'In progress', startedAt: 2_000, finishedAt: 3_000, times: 1 }, 6_000).TimesFinished, 2);
  // Logged as read without ever starting: started and finished at once.
  assert.deepEqual(statusChange('done', null, 7_000), { Status: 'Done', StatusAt: 7_000, StartedAt: 7_000, FinishedAt: 7_000, TimesFinished: 1 });
  // Off every list: the history stays.
  assert.deepEqual(statusChange(null, { status: 'Done', startedAt: 2_000, finishedAt: 3_000, times: 2 }, 8_000), { Status: null, StatusAt: 8_000, StartedAt: 2_000, FinishedAt: 3_000, TimesFinished: 2 });
});

test('notes are kept as HTML, escaped, a paragraph each, and read back as typed', () => {
  assert.equal(notesToHtml(''), null);
  assert.equal(notesToHtml('   \n\n  '), null);
  const html = notesToHtml('Loved <the> ending & the "maps".\nRead on the train.\n\nLent to Sam');
  assert.equal(html, '<p>Loved &lt;the&gt; ending &amp; the &quot;maps&quot;.<br>Read on the train.</p><p>Lent to Sam</p>');
  assert.equal(notesToText(html), 'Loved <the> ending & the "maps".\nRead on the train.\n\nLent to Sam');
  assert.equal(notesToText(null), '');
  assert.deepEqual(parse('{"pages":412}'), { pages: 412 });
  assert.deepEqual(parse({ a: 1 }), { a: 1 });
  assert.equal(parse('not json'), null);
  assert.equal(parse(null), null);
});

test('a feed you follow as a title: its name, picture, site and description in plain words', () => {
  assert.equal(FEED, 'Feed');
  assert.deepEqual(fromFeed({ key: 'k1', name: 'Plant Talk', description: '<p>A show about <b>plants</b> &amp; soil.</p><p>Weekly.</p>', image: 'https://x.example/a.jpg', site: 'https://x.example/' }, 'Podcast'), {
    sourceId: 'k1', kind: 'Podcast', name: 'Plant Talk', creator: null, releaseDate: null, description: 'A show about plants & soil.\n\nWeekly.', imageUrl: 'https://x.example/a.jpg', url: 'https://x.example/',
  });
  assert.equal(fromFeed({ key: 'k2', name: 'Quiet', description: '  ' }, 'Channel').description, null);
});
