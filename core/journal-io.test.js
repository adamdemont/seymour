import test from 'node:test';
import assert from 'node:assert/strict';
import { journalMarkdown, readJournalFiles, htmlToMarkdown, dayIn } from './journal-io.js';

test('the journal as Markdown: oldest day first, a draft and tags marked, the text as written, links', () => {
  const md = journalMarkdown([
    { title: 'Story time', date: '2026-11-14', status: 'Draft', body: '> Free, all ages\n\nThe kids loved it.', tags: ['family'], links: [{ name: 'Story time [Library]', url: 'https://seymourfeeds.com/events/item/k1' }] },
    { title: null, date: '2025-11-14', status: 'Final', body: 'Cold, worth it.' },
  ]);
  assert.equal(md, [
    '# Journal', '',
    '## 2025-11-14', '', 'Cold, worth it.', '',
    '## 2026-11-14 · Story time', '', '*Draft · #family*', '', '> Free, all ages', '', 'The kids loved it.', '',
    'Linked to:', '- [Story time Library](https://seymourfeeds.com/events/item/k1)', '',
  ].join('\n'));
});

test('in: Day One\'s JSON: the day where it was written, a heading as the title, tags, starred, its place; photos counted and taken out of the text; each journal named when there are two', () => {
  const journal = JSON.stringify({ metadata: { version: '1.0' }, entries: [
    { uuid: 'A1', creationDate: '2026-11-20T03:30:00Z', timeZone: 'America/New_York', starred: true, tags: ['family'],
      text: '# Story time\n\nThe kids loved it\\. ![](dayone-moment://ABCDEF0123)\nHome by six\\.', photos: [{ md5: 'ab', type: 'jpeg' }], location: { placeName: 'Main Library', localityName: 'Orlando' } },
    { uuid: 'A2', creationDate: '2026-11-18T12:00:00Z', timeZone: 'Europe/Paris', text: 'Cold, worth it.' },
    { uuid: 'A3', creationDate: '2026-11-18T12:00:00Z', text: '' },
  ] });
  const r = readJournalFiles([{ name: 'Journal.json', text: journal }, { name: 'photos/ab.jpeg', text: '' }]);
  assert.equal(r?.from, 'dayone');
  assert.deepEqual(r?.entries.map((e) => [e.date, e.title, e.tags, e.photos]), [['2026-11-19', 'Story time', ['family', 'Starred'], 1], ['2026-11-18', null, [], 0]]);
  assert.equal(r?.entries[0].body, 'The kids loved it.\nHome by six.\n\n*Main Library, Orlando*');
  assert.equal(r?.entries[0].at, Date.parse('2026-11-20T03:30:00Z'));
  const two = readJournalFiles([{ name: 'Travel.json', text: journal }, { name: 'Work.json', text: JSON.stringify({ metadata: { version: '1.0' }, entries: [{ creationDate: '2026-11-01T12:00:00Z', text: 'Standup' }] }) }]);
  assert.deepEqual(two?.entries.map((e) => e.tags.at(-1)), ['Travel', 'Travel', 'Work']);
});

test('in: Journey\'s entries, one JSON file each: HTML text as Markdown, the day in its time zone, tags, the place', () => {
  const r = readJournalFiles([
    { name: 'journey-export/1700000000000-abc.json', text: JSON.stringify({ id: 'abc', date_journal: Date.parse('2026-11-19T23:30:00Z'), timezone: 'America/Los_Angeles', type: 'html',
      text: '<p>Long <b>walk</b> by the lake.</p><p>Saw a heron &amp; two ducks.<br>Cold.</p>', tags: ['walks'], address: 'Lake Eola', photos: ['abc-1.jpg', 'abc-2.jpg'] }) },
    { name: 'journey-export/1690000000000-def.json', text: JSON.stringify({ id: 'def', date_journal: Date.parse('2026-11-02T15:00:00Z'), timezone: 'Not/AZone', type: 'markdown', text: '## Errands\nPost office', tags: [] }) },
    { name: 'journey-export/abc-1.jpg', text: '' },
  ]);
  assert.equal(r?.from, 'journey');
  assert.deepEqual(r?.entries.map((e) => [e.date, e.title, e.tags, e.photos]), [[dayIn(Date.parse('2026-11-02T15:00:00Z'), null), 'Errands', [], 0], ['2026-11-19', null, ['walks'], 2]]);
  assert.equal(r?.entries[1].body, 'Long **walk** by the lake.\n\nSaw a heron & two ducks.\nCold.\n\n*Lake Eola*');
});

test('in: Daylio\'s CSV: the mood first, activities as tags, the note with its title; an entry with only a mood marked so; the older year-and-date columns too', () => {
  const r = readJournalFiles([{ name: 'daylio_export_2026_11_19.csv', text: 'full_date,date,weekday,time,mood,activities,note_title,note\n'
    + '2026-11-19,November 19,Thursday,9:26 PM,good,friends | good meal,Dinner out,"Tacos with <b>Sam</b>"\n2026-11-18,November 18,Wednesday,8:00 AM,meh,work,,\n' }]);
  assert.equal(r?.from, 'daylio');
  assert.deepEqual(r?.entries.map((e) => [e.date, e.title, e.body, e.tags, Boolean(e.moodOnly)]), [['2026-11-18', null, 'Mood: meh', ['work'], true], ['2026-11-19', 'Dinner out', 'Mood: good\n\nTacos with **Sam**', ['friends', 'good meal'], false]]);
  assert.equal(r?.entries[1].at, new Date(2026, 10, 19, 21, 26).getTime());
  const old = readJournalFiles([{ name: 'daylio_export.csv', text: 'year,date,weekday,time,mood,activities,note\n2019,January 23,Wednesday,9:26 AM,rad,shopping,A note.\n' }]);
  assert.deepEqual(old?.entries.map((e) => [e.date, e.body]), [['2019-01-23', 'Mood: rad\n\nA note.']]);
});

test('in: a folder of Markdown notes: daily notes by their names or front matter, other notes marked other and dated, front matter tags, pictures counted', () => {
  const r = readJournalFiles([
    { name: 'Vault/Daily/2026-11-19.md', text: '---\ntags: [daily, garden]\n---\nPlanted garlic. ![[bed.jpg]]\n' },
    { name: 'Vault/Daily/2026_11_18 Thursday.md', text: 'Rain all day.' },
    { name: 'Vault/Daily/2026-11-17 Trip to the coast.md', text: 'Windy.' },
    { name: 'Vault/Ideas/Bread.md', text: '---\ncreated: 2026-10-02T09:00\ntags:\n  - baking\n---\n# Bread\nMore water.' },
    { name: 'Vault/Ideas/Untouched.md', text: 'Loose thought', modified: new Date(2026, 8, 1, 10).getTime() },
    { name: 'Vault/Daily/2026-11-16.md', text: '   ' },
    { name: 'Vault/.obsidian/app.json', text: '{}' },
  ]);
  assert.equal(r?.from, 'markdown');
  assert.deepEqual(r?.entries.map((e) => [e.date, e.title, e.tags, e.photos, Boolean(e.other)]), [
    ['2026-09-01', 'Untouched', [], 0, true], ['2026-10-02', 'Bread', ['baking'], 0, true], ['2026-11-17', 'Trip to the coast', [], 0, false],
    ['2026-11-18', null, [], 0, false], ['2026-11-19', null, ['daily', 'garden'], 1, false]]);
  assert.equal(readJournalFiles([{ name: 'notes.txt', text: 'hi' }]), null);
});

test('HTML to Markdown: links, lists, headings, entities; plain text stays as it is', () => {
  assert.equal(htmlToMarkdown('<h2>Plan</h2><ul><li>One</li><li><a href="https://x.example/">Two</a></li></ul>'), '## Plan\n\n- One\n- [Two](https://x.example/)');
  assert.equal(htmlToMarkdown('Fish &amp; chips'), 'Fish & chips');
});
