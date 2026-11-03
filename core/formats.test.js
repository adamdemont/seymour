// Download by type (0.3.13), the parts that need no page: file names, the calendar file's
// escaping and folding, Markdown and text from an item's blocks, the ZIP writer Word
// documents use, and the PDF's text encoding. The whole files, made in a real browser
// from a real item, are checked in app/app.test.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32 as nodeCrc, inflateRawSync } from 'node:zlib';
import { setCatalog } from './catalog.js';
import en from '../app/catalog/en.js';
import { fileName, mediaExt, formatsFor, icsText, icsFold, toCalendar, toMarkdown, toText } from './formats.js';
import { zip, entriesOf, crc32 } from './zip.js';
import { winAnsi } from './pdf.js';
import { xml } from './docx.js';

setCatalog('en-US', en);

test('file names lose what a file system treats specially, and keep the rest', () => {
  assert.equal(fileName('Pitchers: a/b \\ c? "d" <e>|*', 'pdf'), 'Pitchers a b c d e.pdf');
  assert.equal(fileName('  ..Hidden.  ', 'md'), 'Hidden.md');
  assert.equal(fileName('CON', 'txt'), 'Seymour item.txt');
  assert.equal(fileName('', 'docx'), 'Seymour item.docx');
  assert.equal(fileName('Ünïcödé 日本語', 'html'), 'Ünïcödé 日本語.html');
  assert.equal(fileName('x'.repeat(300), 'txt').length, 104);
  assert.equal(mediaExt('audio/mpeg', null), 'mp3');
  assert.equal(mediaExt(null, 'https://pod.example/ep/12.m4a?x=1'), 'm4a');
  assert.equal(mediaExt('application/octet-stream', 'https://pod.example/ep'), 'mp3');
});

test('an item downloads in the formats its type allows, the likeliest first', () => {
  assert.deepEqual(formatsFor({ mediaUrl: 'https://p.example/1.mp3' }), ['published', 'docx', 'pdf', 'html', 'md', 'txt']);
  assert.deepEqual(formatsFor({ startTime: 1 }), ['ics', 'docx', 'pdf', 'html', 'md', 'txt']);
  assert.deepEqual(formatsFor({}), ['docx', 'pdf', 'html', 'md', 'txt']);
  assert.deepEqual(formatsFor({ mediaUrl: 'x' }, ['published', 'txt', 'ics']), ['published', 'txt'], 'a type names its own, from what the item has');
});

test('a calendar file escapes every value, folds long lines and keeps only rule lines from the repeat rules', () => {
  assert.equal(icsText('a;b,c\\d\ne'), 'a\\;b\\,c\\\\d\\ne');
  const long = `DESCRIPTION:${'é'.repeat(100)}`;
  const folded = icsFold(long).split('\r\n');
  assert.ok(folded.length > 2);
  for (const line of folded) assert.ok(Buffer.byteLength(line) <= 75, 'no line over 75 octets');
  assert.equal(folded.map((l, i) => (i ? l.slice(1) : l)).join(''), long, 'unfolding gives it back, no character split');
  const hostile = {
    key: 'evt-1', name: 'Party\r\nBEGIN:VALARM\r\nTRIGGER:-PT5M', startTime: Date.UTC(2026, 10, 20, 18, 30), endTime: Date.UTC(2026, 10, 20, 21), allDay: 0,
    location: 'The Hall; Room 2', url: 'https://events.example/party', recurrence: 'RRULE:FREQ=WEEKLY;COUNT=3\nBEGIN:VALARM\nX-EVIL:1',
  };
  const ics = toCalendar(hostile, [{ type: 'para', runs: [{ text: 'Bring snacks, please.' }] }], Date.UTC(2026, 10, 3));
  const lines = ics.split('\r\n');
  assert.equal(lines.filter((l) => l === 'BEGIN:VALARM').length, 0, 'the title and the rules add nothing');
  assert.ok(lines.includes('SUMMARY:Party\\nBEGIN:VALARM\\nTRIGGER:-PT5M'));
  assert.ok(lines.includes('DTSTART:20261120T183000Z'));
  assert.ok(lines.includes('DTEND:20261120T210000Z'));
  assert.ok(lines.includes('LOCATION:The Hall\\; Room 2'));
  assert.ok(lines.includes('DESCRIPTION:Bring snacks\\, please.'));
  assert.ok(lines.includes('RRULE:FREQ=WEEKLY;COUNT=3'));
  assert.ok(!lines.includes('X-EVIL:1'));
  assert.ok(lines.includes('UID:evt-1@seymourfeeds.com'));
  assert.ok(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  const day = toCalendar({ key: 'd', name: 'Fair', startTime: Date.UTC(2026, 10, 21), allDay: 1 }, [], 0).split('\r\n');
  assert.ok(day.includes('DTSTART;VALUE=DATE:20261121') && day.includes('DTEND;VALUE=DATE:20261122'));
});

const ITEM = { name: 'Pitchers [and] *more*', feedName: 'Plant Notes', author: 'Ada', publishedAt: Date.UTC(2026, 10, 1), url: 'https://plants.example/p (1)' };
/** @type {import('./formats.js').Block[]} */
const BLOCKS = [
  { type: 'heading', level: 2, runs: [{ text: 'Where they grow', bold: true }] },
  { type: 'para', runs: [{ text: 'Mostly in ' }, { text: 'Borneo', bold: true }, { text: ', some ' }, { text: 'elsewhere', italic: true }, { text: '; see ' }, { text: 'the map', href: 'https://maps.example/x' }, { text: '.' }] },
  { type: 'item', ordered: false, n: 1, depth: 1, runs: [{ text: 'First' }] },
  { type: 'item', ordered: false, n: 2, depth: 2, runs: [{ text: 'Nested' }] },
  { type: 'para', quote: true, runs: [{ text: 'A quote' }] },
  { type: 'code', text: 'const x = 1;\n```' },
  { type: 'rule' },
  { type: 'image', src: 'https://plants.example/a.png', alt: 'A pitcher' },
];

test('Markdown keeps headings, emphasis, links, lists, quotes, code and images, escaped', () => {
  const md = toMarkdown(ITEM, BLOCKS);
  assert.ok(md.startsWith('# Pitchers \\[and\\] \\*more\\*\n'));
  assert.match(md, /\[The original\]\(https:\/\/plants\.example\/p%20%281%29\)/);
  assert.match(md, /^### Where they grow$/m);
  assert.match(md, /Mostly in \*\*Borneo\*\*, some \*elsewhere\*; see \[the map\]\(https:\/\/maps\.example\/x\)\./);
  assert.match(md, /^- First\n {3}- Nested$/m);
  assert.match(md, /^> A quote$/m);
  assert.match(md, /^```\nconst x = 1;\nˋˋˋ\n```$/m, 'a fence inside code can\'t end the block');
  assert.match(md, /^!\[A pitcher\]\(https:\/\/plants\.example\/a\.png\)$/m);
});

test('plain text puts links after their words and lists with bullets', () => {
  const txt = toText(ITEM, BLOCKS);
  assert.ok(txt.startsWith('Pitchers [and] *more*\n=====================\n'));
  assert.match(txt, /see the map \(https:\/\/maps\.example\/x\)\./);
  assert.match(txt, /^• First\n {2}• Nested$/m);
  assert.match(txt, /^\[Image: A pitcher\]$/m);
});

test('a ZIP stores or deflates each entry with its CRC, and reads back the same bytes', async () => {
  const data = new TextEncoder().encode('<w:document>'.repeat(200));
  assert.equal(crc32(data), nodeCrc(data));
  for (const compress of [false, true]) {
    const bytes = await zip([{ name: 'word/document.xml', data }, { name: '[Content_Types].xml', data: '<Types/>' }], { compress, at: new Date(2026, 10, 3, 12, 0) });
    const entries = entriesOf(bytes);
    assert.deepEqual(entries.map((e) => e.name), ['word/document.xml', '[Content_Types].xml']);
    const doc = entries[0];
    assert.equal(doc.method, compress ? 8 : 0);
    const back = doc.method === 8 ? new Uint8Array(inflateRawSync(doc.data)) : doc.data;
    assert.deepEqual([...back], [...data]);
    assert.equal(doc.crc, crc32(data));
  }
});

test('PDF text is Windows-1252, spelling what it lacks without its accent or with a lookalike; anything else is drawn instead', () => {
  assert.deepEqual(winAnsi('Ab 1'), [65, 98, 32, 49]);
  assert.deepEqual(winAnsi('café'), [99, 97, 102, 0xe9]);
  assert.deepEqual(winAnsi('€ “quoted” — fin'), [0x80, 32, 0x93, 113, 117, 111, 116, 101, 100, 0x94, 32, 0x97, 32, 102, 105, 110]);
  assert.deepEqual(winAnsi('łódź'), [108, 0xf3, 100, 122], 'ł is l, ź loses its accent');
  assert.deepEqual(winAnsi('a​b'), [97, 98], 'a zero-width space is left out');
  assert.equal(winAnsi('Ελληνικά'), null);
  assert.equal(winAnsi('日本語'), null);
});

test('Word text is escaped, and nothing XML refuses gets in', () => {
  assert.equal(xml('a & <b> "c" \'d\''), 'a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;');
  assert.equal(xml('bell\u0007 tab\t'), 'bell tab\t');
  assert.equal(xml('emoji \u{1F33F}'), 'emoji \u{1F33F}', 'a character beyond the first plane stays');
});
