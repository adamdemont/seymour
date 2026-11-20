// Take it all out's pieces: file names, a journal entry's own file (read back by Seymour's
// Markdown reader), the history CSV and the README.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeName, uniqueNames, journalFile, historyCsv, readmeHtml } from './takeout.js';
import { readJournalFiles } from './journal-io.js';
import { readCsv } from './task-io.js';

test('file names: what file systems refuse taken out, kept short, a second one numbered', () => {
  assert.equal(safeName('What: a "test"/draft?'), 'What a test draft');
  assert.equal(safeName('   '), 'untitled');
  assert.equal(safeName('x'.repeat(200)).length, 80);
  const unique = uniqueNames();
  assert.deepEqual(['notes/A.md', 'notes/a.md', 'notes/A.md', 'tasks.csv'].map(unique), ['notes/A.md', 'notes/a (2).md', 'notes/A (3).md', 'tasks.csv']);
});

test('a journal entry as its own file: front matter at the top, and Seymour reads it back as it was', () => {
  const f = journalFile({ date: '2026-11-19', title: 'Story time: the library', status: 'Draft', body: 'The kids loved it.', tags: ['family', 'Deep work'],
    links: [{ name: 'Story time [Library]', url: 'https://seymourfeeds.com/events/item/k1' }] });
  assert.equal(f.name, 'journal/2026/2026-11-19 Story time the library.md');
  assert.equal(f.text, '---\ndate: 2026-11-19\ntitle: "Story time: the library"\ntags: [family, Deep work]\nstatus: Draft\n---\n\nThe kids loved it.\n\nLinked to:\n- [Story time Library](https://seymourfeeds.com/events/item/k1)\n');
  const back = readJournalFiles([{ name: f.name, text: f.text }]);
  assert.deepEqual(back?.entries.map((e) => [e.date, e.title, e.tags, Boolean(e.other)]), [['2026-11-19', 'Story time: the library', ['family', 'Deep work'], false]]);
});

test('history as CSV, newest first as given, and a README with no scripts', () => {
  const csv = historyCsv([{ title: 'Episode one, part "2"', section: 'Podcasts', kind: 'Full', source: 'The Quiet Hour', url: 'https://x.example/1', readAt: Date.UTC(2026, 9, 2, 12), favoritedAt: 1 }],
    (s) => s.toUpperCase());
  assert.deepEqual(readCsv(csv), [['When', 'Section', 'Kind', 'Title', 'From', 'Link', 'Favorite'], ['2026-10-02T12:00:00.000Z', 'PODCASTS', 'Full', 'Episode one, part "2"', 'The Quiet Hour', 'https://x.example/1', 'yes']]);
  const html = readmeHtml({ title: 'Everything from Seymour', lead: 'Open these anywhere.', made: 'Made today', columns: ['File', 'What', 'Opens in'],
    parts: [{ file: 'tasks.csv', what: 'Tasks <all>', n: '(3)', opens: 'Any spreadsheet app' }], foot: ['Never sign-ins.'] });
  assert.match(html, /<td><code>tasks\.csv<\/code><\/td><td>Tasks &lt;all&gt; <span class="n">\(3\)<\/span><\/td><td>Any spreadsheet app<\/td>/);
  assert.doesNotMatch(html, /<script/i);
});
