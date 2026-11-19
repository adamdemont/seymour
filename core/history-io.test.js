// Reading other apps' history exports (R15 step 2): Overcast's "All data" OPML,
// AntennaPod's database tables, Inoreader's and Feedbin's starred articles.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readOvercast, antennaPodShows, readStarred } from './history-io.js';

const OVERCAST = `<?xml version="1.0" encoding="utf-8"?>
<opml version="1.0"><head><title>Overcast Podcast Subscriptions</title></head><body>
<outline text="playlists"><outline type="podcast-playlist" title="All Episodes" smart="1" sorting="chronological"/></outline>
<outline text="feeds">
<outline type="rss" overcastId="111" title="The Quiet Hour" xmlUrl="https://quiet.example/feed.xml" htmlUrl="https://quiet.example/">
  <outline type="podcast-episode" overcastId="1" pubDate="2026-10-01T10:00:00-04:00" title="Episode one" url="https://quiet.example/1" overcastUrl="https://overcast.fm/+a" enclosureUrl="https://cdn.example/e1.mp3?t=1" userUpdatedDate="2026-10-02T08:00:00-04:00" played="1"/>
  <outline type="podcast-episode" overcastId="2" pubDate="2026-10-08T10:00:00-04:00" title="Episode two" url="https://quiet.example/2" enclosureUrl="https://cdn.example/e2.mp3" userUpdatedDate="2026-10-09T08:00:00-04:00" progress="754"/>
  <outline type="podcast-episode" overcastId="3" pubDate="2026-10-15T10:00:00-04:00" title="Episode three" enclosureUrl="https://cdn.example/e3.mp3"/>
</outline>
<outline type="rss" overcastId="222" title="Sunday Gravy" xmlUrl="https://gravy.example/rss"/>
</outline></body></opml>`;

test('Overcast: each show with the episodes you heard or started, when, and where you stopped; one you never started is left out', () => {
  const shows = readOvercast(OVERCAST);
  assert.equal(shows?.length, 2);
  const [q, g] = /** @type {any[]} */ (shows);
  assert.deepEqual([q.title, q.feed, q.site], ['The Quiet Hour', 'https://quiet.example/feed.xml', 'https://quiet.example/']);
  assert.deepEqual(q.episodes.map((/** @type {any} */ e) => [e.title, e.played, e.progress, e.enclosure]), [['Episode one', true, null, 'https://cdn.example/e1.mp3?t=1'], ['Episode two', false, 754, 'https://cdn.example/e2.mp3']]);
  assert.equal(q.episodes[0].at, Date.parse('2026-10-02T08:00:00-04:00'));
  assert.deepEqual(g.episodes, []);
  assert.equal(readOvercast('<opml version="1.0"><body><outline type="rss" xmlUrl="https://x.example/feed"/></body></opml>'), null, 'a plain OPML is not Overcast\'s');
});

test('AntennaPod: played episodes, where you stopped (milliseconds to seconds), the queue in order, the episode\'s own id', () => {
  const shows = antennaPodShows({
    feeds: [{ id: 1, title: 'The Quiet Hour', download_url: 'https://quiet.example/feed.xml', link: 'https://quiet.example/' }, { id: 2, title: 'Local file', download_url: 'antennapod_local:abc' }],
    items: [
      { id: 10, feed: 1, title: 'Episode one', link: null, pubDate: 1759327200000, read: 1, item_identifier: 'q1' },
      { id: 11, feed: 1, title: 'Episode two', link: null, pubDate: 1759932000000, read: 0, item_identifier: 'q2' },
      { id: 12, feed: 1, title: 'Episode three', link: null, pubDate: 1760536800000, read: 0, item_identifier: 'q3' },
      { id: 13, feed: 1, title: 'Episode four', link: null, pubDate: 1761141600000, read: -1, item_identifier: 'q4' },
    ],
    media: [{ feeditem: 10, download_url: 'https://cdn.example/e1.mp3', position: 0, last_played_time: 1759400000000 }, { feeditem: 11, download_url: 'https://cdn.example/e2.mp3', position: 754_000, last_played_time: 1760000000000 }, { feeditem: 12, download_url: 'https://cdn.example/e3.mp3', position: 0 }],
    queue: [{ feeditem: 12 }, { feeditem: 11 }],
  });
  assert.equal(shows.length, 1, 'a local folder isn\'t a feed');
  assert.deepEqual(shows[0].episodes.map((e) => [e.guid, e.played, e.progress, e.queue]), [['q1', true, null, null], ['q2', false, 754, 1], ['q3', false, null, 0]]);
});

test('Inoreader\'s starred JSON and Feedbin\'s: each article with its text, when it was starred, its feed and tags', () => {
  const ino = readStarred(JSON.stringify({ direction: 'ltr', id: 'user/-/state/com.google/starred', items: [{
    id: 'tag:google.com,2005:reader/item/1', title: 'Seeing the Ring Nebula', published: 1700000000, starred: 1700100000,
    canonical: [{ href: 'https://deepsky.example/ring' }], summary: { content: '<p>Words</p>' }, author: 'Ana',
    categories: ['user/1005921515/state/com.google/starred', 'user/1005921515/label/space'], annotations: [{ text: 'a quote', note: 'my note' }],
    origin: { streamId: 'feed/https://deepsky.example/feed', title: 'Deep Sky Notes', htmlUrl: 'https://deepsky.example/' },
  }] }));
  assert.equal(ino?.app, 'inoreader');
  assert.deepEqual(ino?.links[0], { url: 'https://deepsky.example/ring', title: 'Seeing the Ring Nebula', savedAt: 1700100000000, tags: ['space'], note: '“a quote” my note',
    content: '<p>Words</p>', author: 'Ana', feed: 'https://deepsky.example/feed', feedTitle: 'Deep Sky Notes' });
  const fb = readStarred(JSON.stringify([{ id: 9, feed_id: 3, title: 'On short sentences', url: 'https://plain.example/short', author: null, summary: 'S', content: '<p>Text</p>', published: '2026-01-02T03:04:05.000Z', created_at: '2026-01-02T04:00:00.000Z' }]));
  assert.equal(fb?.app, 'feedbin');
  assert.deepEqual(fb?.links.map((l) => [l.url, l.content, l.savedAt]), [['https://plain.example/short', '<p>Text</p>', Date.parse('2026-01-02T04:00:00.000Z')]]);
  assert.equal(readStarred('[{"url":"https://x.example","title":"x"}]'), null, 'an Omnivore list is not starred articles');
});
