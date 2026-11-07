// 8.1.2: read-later apps' export files read into one list: Pocket's CSV and older HTML page,
// Instapaper's CSV, Omnivore's ZIP of JSON (or one of its files). Built here by hand.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readSavedFile, csvRows, unzip } from './saved-files.js';

const bytes = (/** @type {string} */ s) => new TextEncoder().encode(s);

/** A ZIP of these files, deflated, as Omnivore's export is. */
function zipOf(/** @type {Record<string, string>} */ files) {
  const parts = []; const central = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text)); const n = Buffer.from(name);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(text.length, 22); local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(text.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(local, n, data); central.push(c, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, dir, end]));
}

test('CSV: quoted fields, doubled quotes and line breaks inside quotes', () => {
  assert.deepEqual(csvRows('a,b\r\n"one, two","say ""hi""\nthere"\n\n3,\n'), [['a', 'b'], ['one, two', 'say "hi"\nthere'], ['3', '']]);
});

test('Pocket: its CSV and its older HTML page, unread and archived, with tags', async () => {
  const csv = 'title,url,time_added,cursor,tags,status\n"Pitchers, a guide",https://plants.example/guide?utm_source=pocket,1700000000,,plants|guides,unread\nOld news,https://news.example/a,1600000000,,,archive\nNo link,not a link,1,,,unread\n';
  const pocket = await readSavedFile({ name: 'part_000000.csv', bytes: bytes(csv) });
  assert.equal(pocket?.app, 'Pocket');
  assert.deepEqual(pocket?.articles.map((a) => [a.title, a.url, a.savedAt, a.read, a.tags]), [
    ['Pitchers, a guide', 'https://plants.example/guide?utm_source=pocket', 1_700_000_000_000, false, ['plants', 'guides']],
    ['Old news', 'https://news.example/a', 1_600_000_000_000, true, []],
  ], 'what isn\'t a web address is left out');
  const html = '<!DOCTYPE html><html><body><h1>Unread</h1><ul><li><a href="https://a.example/1" time_added="1700000000" tags="x,y">One &amp; only</a></li></ul><h1>Read Archive</h1><ul><li><a href="https://a.example/2" time_added="1600000000" tags="">Two</a></li></ul></body></html>';
  const old = await readSavedFile({ name: 'ril_export.html', bytes: bytes(html) });
  assert.deepEqual(old?.articles.map((a) => [a.title, a.read, a.tags]), [['One & only', false, ['x', 'y']], ['Two', true, []]]);
});

test('Instapaper: its folders read as read, starred or a tag; the highlighted part is kept as the summary', async () => {
  const csv = 'URL,Title,Selection,Folder,Timestamp,Tags\nhttps://i.example/1,First,,Unread,1700000000,"[""tech""]"\nhttps://i.example/2,Second,A quote,Archive,1700000100,\nhttps://i.example/3,Third,,Starred,1700000200,\nhttps://i.example/4,Fourth,,Recipes,1700000300,\nhttps://i.example/1,First again,,Unread,1700000400,\n';
  const f = await readSavedFile({ name: 'instapaper-export.csv', bytes: bytes(csv) });
  assert.equal(f?.app, 'Instapaper');
  assert.deepEqual(f?.articles.map((a) => [a.title, a.read, a.starred, a.tags, a.summary]), [
    ['First', false, false, ['tech'], null], ['Second', true, false, [], 'A quote'], ['Third', false, true, [], null], ['Fourth', false, false, ['Recipes'], null],
  ], 'the same address twice keeps the first');
});

test('Omnivore: the ZIP it exported, its metadata files only, labels and archived state; or one of those files on its own', async () => {
  const pages = [
    { title: 'Saved one', url: 'https://o.example/1', savedAt: '2024-05-01T10:00:00Z', labels: [{ name: 'Newsletters' }, 'later'], state: 'Succeeded', author: 'Ada', description: 'About it.' },
    { title: 'Finished', url: 'https://o.example/2', savedAt: '2024-04-01T10:00:00Z', labels: [], state: 'Archived' },
    { title: 'Read through', url: 'https://o.example/3', savedAt: '2024-03-01T10:00:00Z', readingProgress: 100 },
  ];
  const zip = zipOf({ 'metadata_0_to_2.json': JSON.stringify(pages), 'content/saved-one.html': '<p>The article</p>' });
  assert.deepEqual([...(await unzip(zip, () => true)).keys()], ['metadata_0_to_2.json', 'content/saved-one.html']);
  const f = await readSavedFile({ name: 'omnivore-export.zip', bytes: zip });
  assert.equal(f?.app, 'Omnivore');
  assert.deepEqual(f?.articles.map((a) => [a.title, a.read, a.tags, a.author, a.savedAt]), [
    ['Saved one', false, ['Newsletters', 'later'], 'Ada', Date.parse('2024-05-01T10:00:00Z')], ['Finished', true, [], null, Date.parse('2024-04-01T10:00:00Z')], ['Read through', true, [], null, Date.parse('2024-03-01T10:00:00Z')],
  ]);
  assert.equal((await readSavedFile({ name: 'metadata_0_to_2.json', bytes: bytes(JSON.stringify(pages)) }))?.articles.length, 3);
});

test('anything else is none of theirs', async () => {
  for (const [name, text] of [['feeds.opml', '<?xml version="1.0"?><opml/>'], ['notes.csv', 'a,b\n1,2\n'], ['x.json', '{"a":1}'], ['empty.html', '<html></html>']]) {
    assert.equal(await readSavedFile({ name, bytes: bytes(text) }), null, name);
  }
  await assert.rejects(unzip(bytes('PK not really'), () => true));
});
