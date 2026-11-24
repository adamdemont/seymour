// Part of a page as a feed (6.10): finding a page's list of links, and what's new in it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkLists, newInList, entryId, FIRST_TAKEN, SEEN_KEPT } from './page-links.js';
import { fingerprint } from './page-watch.js';

const PAGE = 'https://town.example/news';
const posts = (/** @type {number} */ n, path = 'main>ul.posts>li>h2>a') => Array.from({ length: n }, (_, i) => ({
  href: `https://town.example/news/item-${i}#top`, text: `Council notice number ${i} about the roads`, path, summary: `More about notice ${i}, the roads and the bridge.`, when: i === 0 ? '2026-11-20T10:00:00Z' : null,
}));
const menu = ['Home', 'About us', 'Contact', 'Services', 'Events'].map((text, i) => ({ href: `https://town.example/p${i}`, text, path: 'header>nav.menu-main>ul>li>a' }));

test('the list of posts is found ahead of the menu, the footer and sharing links', () => {
  const footer = Array.from({ length: 12 }, (_, i) => ({ href: `https://town.example/legal-${i}`, text: `Legal page with a long name ${i}`, path: 'footer.site-footer>ul>li>a' }));
  const share = Array.from({ length: 4 }, (_, i) => ({ href: `https://social.example/share?u=${i}`, text: 'Share this on a network', path: 'div.share-buttons>a' }));
  const lists = linkLists([...menu, ...posts(6), ...footer, ...share], PAGE);
  assert.equal(lists[0].path, 'main>ul.posts>li>h2>a');
  assert.equal(lists[0].entries.length, 6);
  const top = lists[0].entries[0];
  assert.equal(top.url, 'https://town.example/news/item-0', 'without its #part');
  assert.equal(top.title, 'Council notice number 0 about the roads');
  assert.equal(top.summary, 'More about notice 0, the roads and the bridge.');
  assert.equal(top.when, Date.parse('2026-11-20T10:00:00Z'));
  assert.equal(lists[0].entries[1].when, null);
});

test('too few, too short, the page itself, the same link twice and other schemes make no list', () => {
  assert.deepEqual(linkLists(posts(2), PAGE), []);
  assert.deepEqual(linkLists([{ href: PAGE, text: 'This very page, again', path: 'p>a' }, { href: 'mailto:x@town.example', text: 'Write to the clerk', path: 'p>a' },
    { href: 'javascript:void(0)', text: 'Open the menu please', path: 'p>a' }, { href: 'https://town.example/a', text: 'Go', path: 'p>a' }], PAGE), []);
  const twice = linkLists([...posts(3), ...posts(3)], PAGE);
  assert.equal(twice[0].entries.length, 3);
});

test('a list on another site counts for less than the site\'s own', () => {
  const away = Array.from({ length: 6 }, (_, i) => ({ href: `https://elsewhere.example/${i}`, text: `Somebody else's story number ${i} today`, path: 'div.links>p>a' }));
  const lists = linkLists([...away, ...posts(6)], PAGE);
  assert.equal(lists[0].path, 'main>ul.posts>li>h2>a');
  assert.ok(lists[1].score < lists[0].score);
});

test('the first look takes the top of the list; after, only links not seen before, in the page\'s order', () => {
  const entries = linkLists(posts(30), PAGE)[0].entries;
  const first = newInList(null, entries);
  assert.equal(first.first, true);
  assert.equal(first.fresh.length, FIRST_TAKEN);
  assert.equal(first.seen.length, 30, 'every link on the page counts as seen');
  // Two new at the top, the last one gone from the bottom.
  const next = [{ url: 'https://town.example/news/new-b', title: 'B', summary: null, when: null }, { url: 'https://town.example/news/new-a', title: 'A', summary: null, when: null }, ...entries.slice(0, 29)];
  const after = newInList(first.seen, next);
  assert.equal(after.first, false);
  assert.deepEqual(after.fresh.map((e) => e.title), ['B', 'A']);
  assert.equal(after.seen.length, 32, 'the one that left stays seen');
  // It comes back: not new.
  assert.deepEqual(newInList(after.seen, entries).fresh, []);
});

test('what\'s kept as seen has a ceiling, and ids follow the link', () => {
  const many = Array.from({ length: SEEN_KEPT + 50 }, (_, i) => fingerprint(`https://town.example/old-${i}`));
  const r = newInList(many, linkLists(posts(5), PAGE)[0].entries);
  assert.equal(r.seen.length, SEEN_KEPT);
  assert.equal(r.fresh.length, 5);
  assert.equal(r.seen[0], fingerprint('https://town.example/news/item-0'), 'the page as it is now kept first');
  assert.equal(entryId('https://town.example/news/item-0'), `link:${fingerprint('https://town.example/news/item-0')}`);
});
