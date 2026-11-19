import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice } from './testing.js';
import { exportOpml, importOpml, sectionOf } from './opml.js';

const NOW = Date.UTC(2026, 10, 11);

test('addresses are placed in their section when a file doesn\'t say', () => {
  const s = (/** @type {string} */ u, t = '') => sectionOf(u, t).section;
  assert.equal(s('https://www.youtube.com/feeds/videos.xml?channel_id=UC1'), 'Videos');
  assert.equal(s('https://lib.example/events/calendar.ics'), 'Events');
  assert.equal(s('webcal://lib.example/cal'), 'Events');
  assert.equal(s('https://mastodon.social/@ada.rss'), 'Social');
  for (const u of ['https://mastodon.social/tags/caturday.rss', 'https://staff.tumblr.com/rss', 'https://www.pinterest.com/ada/feed.rss', 'https://www.flickr.com/services/feeds/photos_public.gne?id=1&format=atom',
    'https://www.threads.net/@ada', 'nostr:npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m', 'https://bsky.app/profile/bsky.app/feed/whats-hot']) assert.equal(s(u), 'Social', u);
  assert.equal(sectionOf('https://bsky.app/profile/bsky.app/feed/whats-hot').format, 'API', 'only its network reads a custom feed');
  assert.equal(sectionOf('https://www.flickr.com/services/feeds/photos_public.gne?id=1&format=atom').platform, 'Flickr');
  assert.equal(s('https://forum.example/latest.rss'), 'Forums');
  assert.equal(s('https://www.reddit.com/r/selfhosted/.rss'), 'Forums');
  assert.equal(s('https://feeds.simplecast.com/abc'), 'Podcasts');
  assert.equal(s('https://example.com/feed', 'The Quiet Hour Podcast'), 'Podcasts');
  assert.equal(s('https://www.lacoliseum.com/events/feed/'), 'Events');
  assert.equal(s('https://events.occc.net/event/rss/'), 'Events');
  assert.equal(s('https://thekiaforum.com/events/?ical=1'), 'Events');
  assert.equal(s('https://blog.example/feed.xml'), 'Articles');
});

test('a file from another reader: folders become categories, sections are worked out, two devices agree', async () => {
  const file = `<?xml version="1.0"?><opml version="2.0"><head><title>Feeds</title></head><body>
    <outline text="Technology"><outline text="Home lab">
      <outline type="rss" text="Byte-Sized" xmlUrl="https://byte.example/feed" htmlUrl="https://byte.example"/>
      <outline type="rss" text="Self-Hosted Forum" xmlUrl="https://forum.example/latest.rss"/>
    </outline></outline>
    <outline text="Podcasts"><outline type="rss" text="Server Room Stories" xmlUrl="https://feeds.simplecast.com/srs"/></outline>
    <outline type="rss" text="Trailhead" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=UC9"/>
  </body></opml>`;
  const one = await importOpml(file, NOW);
  const two = await importOpml(file, NOW);
  assert.deepEqual(one.changes.map((c) => c.k), two.changes.map((c) => c.k), 'the same keys from the same file');
  assert.deepEqual(one.bySection, { Articles: 1, Forums: 1, Podcasts: 1, Videos: 1 });
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  a.make(one.changes); b.make(two.changes);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  const rows = a.db.selectObjects('SELECT s.Name, s.Section, c.Name AS Cat, p.Name AS Top FROM Sources s LEFT JOIN Categories c ON c.ID = s.CategoryID LEFT JOIN Categories p ON p.ID = c.ParentID ORDER BY s.Name').map((/** @type {any} */ r) => ({ ...r }));
  assert.deepEqual(rows, [
    { Name: 'Byte-Sized', Section: 'Articles', Cat: 'Home lab', Top: 'Technology' },
    { Name: 'Self-Hosted Forum', Section: 'Forums', Cat: 'Home lab', Top: 'Technology' },
    { Name: 'Server Room Stories', Section: 'Podcasts', Cat: null, Top: null }, // "Podcasts" is a section, not a category
    { Name: 'Trailhead', Section: 'Videos', Cat: null, Top: null },
  ]);
});

test('Seymour\'s own file reads back exactly, sections and filing included', async () => {
  const a = await makeDevice(0);
  const first = await importOpml(`<?xml version="1.0"?><opml version="2.0"><head/><body>
    <outline text="Local"><outline type="rss" text="Library events" xmlUrl="https://lib.example/feed" category="Events"/></outline>
    <outline type="rss" text="A blog" xmlUrl="https://blog.example/feed"/></body></opml>`, NOW);
  a.make(first.changes);
  assert.equal(a.db.selectValue("SELECT Section FROM Sources WHERE Name = 'Library events'"), 'Events', 'the file\'s section wins over a guess');
  const out = exportOpml(a.db);
  assert.match(out, /category="Events"/);
  const back = await importOpml(out, NOW);
  const b = await makeDevice(1);
  b.make(back.changes);
  assert.equal(JSON.stringify(b.dump()), JSON.stringify(a.dump()));
});

test('a feed whose address says nothing is a podcast by what it holds: audio in most of its entries, or iTunes tags with some', async () => {
  const { podcastByContent } = await import('./opml.js');
  const ep = (type, url = 'https://cdn.example/a') => ({ enclosure: { type, url } });
  assert.deepEqual(podcastByContent({ items: [ep('audio/mpeg'), ep('audio/mpeg'), {}], namespaces: [] }), { section: 'Podcasts', platform: null });
  assert.deepEqual(podcastByContent({ items: [ep(null, 'https://traffic.megaphone.fm/x.mp3?updated=1')], namespaces: [] }), { section: 'Podcasts', platform: null }, 'no type, an audio file');
  assert.deepEqual(podcastByContent({ items: [ep('audio/mpeg'), {}, {}, {}], namespaces: ['itunes'] }), { section: 'Podcasts', platform: null });
  assert.equal(podcastByContent({ items: [ep('image/jpeg'), {}], namespaces: [] }), null, 'a blog with pictures');
  assert.equal(podcastByContent({ items: [], namespaces: ['itunes'] }), null);
});
