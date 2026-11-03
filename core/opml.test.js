import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readOpml, writeOpml } from './opml.js';

test('reads feeds with their folders, skipping repeats and non-feeds', () => {
  const opml = `<?xml version="1.0"?><opml version="2.0"><head><title>x</title></head><body>
    <outline text="Tech"><outline text="Dev"><outline type="rss" text="A &amp; B" xmlUrl="https://a.example/feed" htmlUrl="https://a.example/"/></outline>
      <outline type="rss" text="C" xmlUrl="https://c.example/rss"/></outline>
    <outline type="rss" text="Loose" xmlUrl="https://loose.example/atom"/>
    <outline type="rss" text="Again" xmlUrl="https://c.example/rss"/>
    <outline text="Not a feed"/>
  </body></opml>`;
  assert.deepEqual(readOpml(opml), [
    { url: 'https://a.example/feed', title: 'A & B', site: 'https://a.example/', folder: ['Tech', 'Dev'] },
    { url: 'https://c.example/rss', title: 'C', site: null, folder: ['Tech'] },
    { url: 'https://loose.example/atom', title: 'Loose', site: null, folder: [] },
  ]);
  assert.throws(() => readOpml('<html></html>'));
});

test('what it writes, it reads back', () => {
  const feeds = [
    { name: 'A "quoted"', url: 'https://a.example/feed', site: 'https://a.example/', type: 'Blogs', folder: ['Tech', 'Dev'] },
    { name: 'Loose', url: 'https://loose.example/atom', folder: [] },
    { name: 'C', url: 'https://c.example/rss', folder: ['Tech'] },
  ];
  const back = readOpml(writeOpml(feeds));
  assert.deepEqual(back.map((f) => [f.title, f.url, f.folder]), [['A "quoted"', 'https://a.example/feed', ['Tech', 'Dev']], ['C', 'https://c.example/rss', ['Tech']], ['Loose', 'https://loose.example/atom', []]]);
});
