// The blog's two tools (app/public/blog-files): they read a page, a feed and a list of feeds
// the way the app does, and never run or build a page from what a site sends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ago, closedSite, completeAddress, feedLinks, readFeed, readList, sameFeed, writeList } from '../app/public/blog-files/feeds.js';
import { feedLinks as appLinks } from '../core/addresses.js';
import { readOpml } from '../core/opml.js';

const file = (/** @type {string} */ n) => readFileSync(new URL(`../app/public/blog-files/${n}`, import.meta.url), 'utf8');

test('an address is made whole, and a wrong one is refused', () => {
  assert.equal(completeAddress(' nasa.gov '), 'https://nasa.gov/');
  assert.equal(completeAddress('@NASA'), 'https://www.youtube.com/@NASA');
  for (const bad of ['', 'two words', 'javascript:alert(1)', 'nasa', 'https://me:secret@example.com/']) assert.equal(completeAddress(bad), null, bad);
});

test('a page’s feeds are the ones the app finds', () => {
  const html = '<head><base href="/blog/"><!-- <link rel="alternate" type="application/rss+xml" href="/no"> --><link rel=alternate type=application/rss+xml href=feed title="A &amp; B"><link rel="stylesheet" href="x.css"><link type="application/atom+xml" rel="alternate" href="https://other.example/atom?a=1&amp;b=2"></head>';
  const mine = feedLinks(html, 'https://site.example/page');
  assert.deepEqual(mine, [{ url: 'https://site.example/blog/feed', title: 'A & B' }, { url: 'https://other.example/atom?a=1&b=2', title: '' }]);
  assert.deepEqual(mine, appLinks(html, 'https://site.example/page'));
});

test('a feed’s name and newest posts are read from RSS, Atom and JSON Feed; a page isn’t a feed', () => {
  const rss = readFeed('<?xml version="1.0"?><rss><channel><title><![CDATA[Birds & <b>more</b>]]></title><item><title>Old</title><pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate></item><item><title>It&amp;#8217;s new</title><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item></channel></rss>');
  assert.equal(rss?.title, 'Birds & more'); assert.deepEqual(rss?.posts.map((p) => p.title), ['It’s new', 'Old']); assert.equal(rss?.newest, Date.UTC(2027, 0, 1, 10));
  const atom = readFeed('<feed xmlns="http://www.w3.org/2005/Atom"><title type="text">A</title><entry><title>One</title><updated>2027-01-01T00:00:00Z</updated></entry></feed>');
  assert.equal(atom?.count, 1); assert.equal(atom?.newest, Date.UTC(2027, 0, 1));
  assert.equal(readFeed('{"version":"https://jsonfeed.org/version/1.1","title":"J","items":[{"title":"x"}]}')?.title, 'J');
  for (const no of ['<!doctype html><title>A page</title>', '{"a":1}', '']) assert.equal(readFeed(no), null);
});

test('a list of feeds reads as the app reads it, and a saved copy reads back the same', () => {
  const sample = file('sample.opml'); const mine = readList(sample) ?? [];
  assert.equal(mine.length, 10);
  assert.deepEqual(mine.map((f) => [f.url, f.title, f.folder]), readOpml(sample).map((f) => [f.url, f.title, f.folder]));
  assert.deepEqual(readList(writeList(mine)), mine);
  const odd = '<opml><body><outline text="A &amp; &quot;B&quot; > C"><outline text="x" xmlUrl="https://x.example/f?a=1&amp;b=2"></outline></outline><outline xmlUrl="https://y.example/f"/><outline text="a note"/></body></opml>';
  const o = readList(odd) ?? []; assert.deepEqual(o.map((f) => [f.url, f.folder]), [['https://x.example/f?a=1&b=2', ['A & "B" > C']], ['https://y.example/f', []]]); assert.deepEqual(readList(writeList(o))?.map((f) => f.url).sort(), o.map((f) => f.url).sort());
  assert.equal(readList('<html><body>no</body></html>'), null);
});

test('the same feed written two ways is one feed; a closed site says so; times read well', () => {
  assert.equal(sameFeed('http://www.nasa.gov/feed'), sameFeed('https://nasa.gov/feed/'));
  assert.equal(closedSite('https://old.reddit.com/r/news/.rss')?.name, 'Reddit'); assert.equal(closedSite('https://netflix.com/'), null); assert.equal(closedSite('https://notx.com/'), null);
  const now = Date.UTC(2027, 0, 2); assert.equal(ago(now - 3 * 36e5, now), '3 hours ago'); assert.equal(ago(now - 800 * 864e5, now), '2 years ago'); assert.equal(ago(now + 9e5, now), 'this minute');
});

test('the tools set words, never markup, and keep nothing', () => {
  for (const n of ['feeds.js', 'find-feed.js', 'check-list.js']) assert.doesNotMatch(file(n), /innerHTML|insertAdjacentHTML|document\.write|\beval\(|localStorage|indexedDB|document\.cookie/, n);
});
