import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarksHtml, favoritesMarkdown, favoritesCsv, favoritesJson } from './saved-io.js';

const AT = Date.UTC(2026, 10, 16, 12);
const ROWS = [
  { title: 'Seeing the Ring Nebula', url: 'https://deepsky.example/ring', section: 'articles', sourceName: 'Deep Sky Notes', favoritedAt: AT, doneAt: null, tags: 'weekend, trip', why: 'For the March trip' },
  { title: 'Star party, "late"', url: 'https://library.example/star', section: 'events', sourceName: 'Parkside Library', favoritedAt: AT, doneAt: AT, tags: null, why: null },
];

test('a bookmarks file: a folder per section, each link with its date and tags, why as its description', () => {
  const html = bookmarksHtml(ROWS, '#weekend');
  assert.match(html, /^<!DOCTYPE NETSCAPE-Bookmark-file-1>/);
  assert.match(html, /<DT><H3>Articles<\/H3>\n {2}<DL><p>\n {4}<DT><A HREF="https:\/\/deepsky\.example\/ring" ADD_DATE="\d+" TAGS="weekend,trip">Seeing the Ring Nebula<\/A>\n {4}<DD>For the March trip/);
  assert.match(html, /<A HREF="https:\/\/library\.example\/star" ADD_DATE="\d+">Star party, &quot;late&quot;<\/A>/);
});

test('Markdown: a heading per section, a link a line with where from, when, Done and tags', () => {
  const md = favoritesMarkdown(ROWS, 'Saved');
  assert.equal(md.split('\n').slice(0, 6).join('\n'), '# Saved\n\n## Articles\n\n- [Seeing the Ring Nebula](https://deepsky.example/ring) — Deep Sky Notes · favorited 2026-11-16 · #weekend #trip\n  > For the March trip');
  assert.match(md, /- \[Star party, "late"\]\(https:\/\/library\.example\/star\) — Parkside Library · favorited 2026-11-16 · done 2026-11-16/);
});

test('CSV quotes what needs it; JSON reads back', () => {
  const csv = favoritesCsv(ROWS).split('\r\n');
  assert.equal(csv[0], 'Title,URL,Section,Source,Favorited,Done,Tags,Why I saved it');
  assert.equal(csv[2], '"Star party, ""late""",https://library.example/star,Events,Parkside Library,2026-11-16,2026-11-16,,');
  const json = JSON.parse(favoritesJson(ROWS));
  assert.equal(json.format, 'seymour-favorites');
  assert.deepEqual(json.favorites[0].tags, ['weekend', 'trip']);
});

test('notes as Markdown: a heading per thing, links back, quotes quoted, a bookmark at its time', async () => {
  const { notesMarkdown } = await import('./saved-io.js');
  const md = notesMarkdown([
    { kind: 'Highlight', quote: 'The ring is a shell of gas', note: 'Look for it in June', createdAt: AT, itemTitle: 'Seeing the Ring Nebula', url: 'https://deepsky.example/ring', section: 'articles', sourceName: 'Deep Sky Notes', link: 'https://seymourfeeds.com/articles/item/a1#moment-m1' },
    { kind: 'Bookmark', quote: null, note: null, atSeconds: 754, createdAt: AT, itemTitle: 'Episode 12', url: null, section: 'podcasts', sourceName: 'Night Sky', link: 'https://seymourfeeds.com/podcasts/item/p1?t=754' },
  ]);
  assert.equal(md, '# Notes from Seymour\n\n## Seeing the Ring Nebula\nArticles · Deep Sky Notes · [Original](https://deepsky.example/ring) · [In Seymour](https://seymourfeeds.com/articles/item/a1)\n\n> The ring is a shell of gas\nLook for it in June\n— Highlight, 2026-11-16\n\n## Episode 12\nPodcasts · Night Sky · [In Seymour](https://seymourfeeds.com/podcasts/item/p1)\n\n— Bookmark at [12:34](https://seymourfeeds.com/podcasts/item/p1?t=754), 2026-11-16\n');
});
