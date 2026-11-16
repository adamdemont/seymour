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

test('imports: a bookmarks file with folders as tags, Pocket, Instapaper, Raindrop, Omnivore, Seymour\'s own and any CSV', async () => {
  const { readSavedExport, bookmarksHtml: out } = await import('./saved-io.js');
  const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>Bookmarks bar</H3>\n<DL><p>\n<DT><H3>Astronomy</H3>\n<DL><p>\n<DT><A HREF="https://deepsky.example/ring" ADD_DATE="1763294400" TAGS="weekend">Seeing &amp; the Ring</A>\n<DD>For March\n</DL><p>\n<DT><A HREF="https://plain.example/a">Plain</A>\n<DT><A HREF="javascript:void(0)">A bookmarklet</A>\n</DL><p>\n</DL><p>';
  const b = readSavedExport(html);
  assert.equal(b?.app, 'bookmarks');
  assert.deepEqual(b?.links, [
    { url: 'https://deepsky.example/ring', title: 'Seeing & the Ring', savedAt: 1763294400000, tags: ['weekend', 'Astronomy'], note: 'For March' },
    { url: 'https://plain.example/a', title: 'Plain', savedAt: null, tags: [], note: null },
  ]);
  // Seymour's own bookmarks file reads back without its section folders as tags.
  assert.deepEqual(readSavedExport(out([{ title: 'X', url: 'https://x.example/', section: 'articles', favoritedAt: AT, tags: 'trip' }], 'Saved'))?.links[0].tags, ['trip']);
  const pocket = readSavedExport('title,url,time_added,tags,status\nRing,https://deepsky.example/ring,1763294400,space|weekend,unread\n');
  assert.deepEqual(pocket, { app: 'pocket', links: [{ url: 'https://deepsky.example/ring', title: 'Ring', savedAt: 1763294400000, tags: ['space', 'weekend'], note: null }] });
  const insta = readSavedExport('URL,Title,Selection,Folder,Timestamp,Tags\nhttps://a.example/1,One,A quote,Reading,1763294400,"[""space""]"\nhttps://a.example/2,Two,,Unread,1763294400,\n');
  assert.equal(insta?.app, 'instapaper');
  assert.deepEqual(insta?.links.map((l) => [l.tags, l.note]), [[['space', 'Reading'], 'A quote'], [[], null]]);
  const rain = readSavedExport('id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite\n1,Ring,Look in June,,https://deepsky.example/ring,Space,"night, sky",2025-11-16T12:00:00.000Z,,,false\n');
  assert.deepEqual(rain?.links[0], { url: 'https://deepsky.example/ring', title: 'Ring', savedAt: Date.parse('2025-11-16T12:00:00.000Z'), tags: ['night', 'sky', 'Space'], note: 'Look in June' });
  const omni = readSavedExport(JSON.stringify([{ id: '1', title: 'Ring', url: 'https://deepsky.example/ring', labels: ['space', { name: 'night' }], savedAt: '2024-05-01T00:00:00Z' }]));
  assert.deepEqual(omni?.links[0].tags, ['space', 'night']);
  assert.equal(omni?.app, 'omnivore');
  assert.equal(readSavedExport(JSON.stringify({ format: 'seymour-favorites', favorites: [{ title: 'X', url: 'https://x.example/', tags: ['a'], why: 'w', favoritedAt: '2026-01-01T00:00:00Z' }] }))?.links[0].note, 'w');
  assert.equal(readSavedExport('Name,Link\nA,https://a.example/\n')?.links[0].title, 'A');
  assert.equal(readSavedExport('nothing here'), null);
});

test('a link\'s section, guessed from the link alone', async () => {
  const { guessSection } = await import('./saved-io.js');
  assert.deepEqual(guessSection('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), { section: 'videos', platform: 'YouTube', id: 'dQw4w9WgXcQ' });
  assert.deepEqual(guessSection('https://youtu.be/dQw4w9WgXcQ'), { section: 'videos', platform: 'YouTube', id: 'dQw4w9WgXcQ' });
  assert.deepEqual(guessSection('https://news.ycombinator.com/item?id=1'), { section: 'forums' });
  assert.deepEqual(guessSection('https://meta.discourse.org/t/a-topic/123'), { section: 'forums' });
  assert.deepEqual(guessSection('https://bsky.app/profile/ada.bsky.social/post/3k2a'), { section: 'social', network: 'Bluesky', account: '@ada.bsky.social' });
  assert.deepEqual(guessSection('https://mastodon.social/@ada/111222333444'), { section: 'social', network: 'Mastodon', account: '@ada@mastodon.social' });
  assert.deepEqual(guessSection('https://deepsky.example/ring'), { section: 'articles' });
});
