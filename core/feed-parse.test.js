// 0.4.2: RSS, Atom, RDF, JSON Feed and iCalendar files are read with the same item fields.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, NotAFeed, toMs } from './feed-parse.js';

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
<channel>
  <title>Field Notes</title>
  <link>https://fieldnotes.example/</link>
  <description>Notes from the field</description>
  <language>en-us</language>
  <image><url>/logo.png</url></image>
  <item>
    <title>The quiet comeback of feeds</title>
    <link>/posts/comeback?utm_source=rss</link>
    <guid isPermaLink="false">tag:fieldnotes,2026:comeback</guid>
    <pubDate>Mon, 02 Nov 2026 09:30:00 GMT</pubDate>
    <dc:creator>Ada</dc:creator>
    <description><![CDATA[<p>A <b>summary</b>.</p>]]></description>
    <content:encoded><![CDATA[<p>The whole <em>article</em>.</p><img src="/pic.jpg">]]></content:encoded>
    <category>Feeds</category><category>Web</category>
    <comments>https://fieldnotes.example/posts/comeback#comments</comments>
  </item>
  <item>
    <title>Episode 4</title>
    <link>https://fieldnotes.example/ep4</link>
    <pubDate>Sun, 01 Nov 2026 12:00:00 +0100</pubDate>
    <enclosure url="https://cdn.example/ep4.mp3" type="audio/mpeg" length="12345678"/>
    <itunes:duration>1:02:03</itunes:duration>
    <itunes:image href="https://cdn.example/ep4.jpg"/>
  </item>
  <item><description>No title here, just &amp; text</description></item>
</channel>
</rss>`;

const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xml:lang="en">
  <title>Example Channel</title>
  <subtitle>Videos</subtitle>
  <link rel="alternate" href="https://example.org/"/>
  <link rel="self" href="https://example.org/feed.atom"/>
  <logo>https://example.org/logo.png</logo>
  <author><name>Site Author</name></author>
  <entry>
    <id>yt:video:abc123</id>
    <title>First video</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/>
    <published>2026-10-30T10:00:00+00:00</published>
    <updated>2026-10-31T10:00:00Z</updated>
    <media:group><media:thumbnail url="https://i.ytimg.com/vi/abc123/hq.jpg" width="480" height="360"/><media:description>About the video</media:description></media:group>
    <category term="tech" label="Tech"/>
  </entry>
  <entry>
    <id>urn:uuid:2</id>
    <title type="html">Second &lt;b&gt;post&lt;/b&gt;</title>
    <link href="/posts/2"/>
    <link rel="enclosure" href="/files/2.pdf" type="application/pdf" length="100"/>
    <updated>2026-10-29T10:00:00Z</updated>
    <author><name>Entry Author</name></author>
    <content type="html">&lt;p&gt;Body&lt;/p&gt;</content>
    <summary>Short</summary>
  </entry>
</feed>`;

const RDF = `<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel rdf:about="https://rdf.example/"><title>RDF Site</title><link>https://rdf.example/</link><description>Old school</description></channel>
  <item rdf:about="https://rdf.example/one"><title>One</title><link>https://rdf.example/one</link><dc:date>2026-10-28T08:00:00Z</dc:date><dc:creator>Bob</dc:creator><description>Desc</description></item>
</rdf:RDF>`;

const JSONF = JSON.stringify({
  version: 'https://jsonfeed.org/version/1.1', title: 'JSON Site', home_page_url: 'https://json.example/', description: 'd', icon: '/icon.png',
  authors: [{ name: 'Site Author' }],
  items: [
    { id: '1', url: 'https://json.example/1', title: 'First', date_published: '2026-10-27T08:00:00Z', content_html: '<p>Hi</p>', tags: ['a', 'b'], image: '/img.png' },
    { id: '2', title: 'Pod', date_published: '2026-10-26T08:00:00Z', content_text: 'Line one\n\nLine two', attachments: [{ url: 'https://json.example/2.mp3', mime_type: 'audio/mpeg', size_in_bytes: 500, duration_in_seconds: 90 }], authors: [{ name: 'Guest' }] },
  ],
});

const ICAL = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Town Hall\r\nBEGIN:VEVENT\r\nUID:ev-1@town.example\r\nDTSTAMP:20261001T120000Z\r\nDTSTART:20261110T180000Z\r\nDTEND:20261110T200000Z\r\nSUMMARY:Council meeting\\, open to all\r\nDESCRIPTION:Agenda:\\n- budget\r\n - and more\r\nLOCATION:Town Hall\r\nURL:https://town.example/meetings/1\r\nCATEGORIES:Civic,Meetings\r\nRRULE:FREQ=MONTHLY;BYDAY=2TU\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:ev-2@town.example\r\nDTSTART;VALUE=DATE:20261225\r\nSUMMARY:Holiday\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;

const FIELDS = ['externalId', 'url', 'name', 'author', 'publishedAt', 'updatedAt', 'summary', 'content', 'image', 'enclosure', 'categories', 'startTime', 'endTime', 'allDay', 'location', 'duration', 'commentsUrl', 'transcriptUrl', 'chaptersUrl', 'extra'];

test('every format gives items with the same fields', () => {
  for (const [src, ct] of [[RSS, 'application/rss+xml'], [ATOM, 'application/atom+xml'], [RDF, 'text/xml'], [JSONF, 'application/feed+json'], [ICAL, 'text/calendar']]) {
    const f = parseFeed(src, { url: 'https://x.example/feed', contentType: ct });
    assert.ok(f.items.length >= 1, f.format);
    // What only some items have is set only on those (untitled: an item with no title of its own).
    for (const it of f.items) assert.deepEqual(Object.keys(it).filter((k) => !['untitled'].includes(k)).sort(), [...FIELDS].sort(), `${f.format} item fields`);
  }
});

test('RSS: ids, links made absolute, content and summary apart, enclosures and durations', () => {
  const f = parseFeed(RSS, { url: 'https://fieldnotes.example/feed.xml' });
  assert.equal(f.format, 'RSS');
  assert.equal(f.title, 'Field Notes');
  assert.equal(f.link, 'https://fieldnotes.example/');
  assert.equal(f.image, 'https://fieldnotes.example/logo.png');
  assert.deepEqual(f.namespaces, ['content', 'dc', 'itunes']);
  const [a, b, c] = f.items;
  assert.equal(a.externalId, 'tag:fieldnotes,2026:comeback');
  assert.equal(a.url, 'https://fieldnotes.example/posts/comeback?utm_source=rss'); // trackers are the checker's job
  assert.equal(a.author, 'Ada');
  assert.equal(a.publishedAt, Date.UTC(2026, 10, 2, 9, 30));
  assert.equal(a.summary, '<p>A <b>summary</b>.</p>');
  assert.equal(a.content, '<p>The whole <em>article</em>.</p><img src="/pic.jpg">');
  assert.deepEqual(a.categories, ['Feeds', 'Web']);
  assert.equal(a.commentsUrl, 'https://fieldnotes.example/posts/comeback#comments');
  assert.equal(b.externalId, 'https://fieldnotes.example/ep4'); // no guid: the link
  assert.deepEqual(b.enclosure, { url: 'https://cdn.example/ep4.mp3', type: 'audio/mpeg', bytes: 12345678 });
  assert.equal(b.duration, 3723);
  assert.equal(b.image, 'https://cdn.example/ep4.jpg');
  assert.equal(b.publishedAt, Date.UTC(2026, 10, 1, 11, 0));
  assert.equal(c.name, 'No title here, just & text');
  assert.ok(c.externalId.startsWith('h'));
  assert.deepEqual(f.problems, ['"No title here, just & text" has no id or link']);
});

test('Atom: alternate links, media thumbnails, html titles, enclosure links, feed-level author', () => {
  const f = parseFeed(ATOM, { url: 'https://example.org/feed.atom' });
  assert.equal(f.format, 'Atom');
  assert.equal(f.link, 'https://example.org/');
  assert.equal(f.language, 'en');
  assert.ok(f.namespaces.includes('yt'));
  const [a, b] = f.items;
  assert.equal(a.url, 'https://www.youtube.com/watch?v=abc123');
  assert.equal(a.image, 'https://i.ytimg.com/vi/abc123/hq.jpg');
  assert.equal(a.summary, 'About the video');
  assert.equal(a.author, 'Site Author');
  assert.equal(a.publishedAt, Date.UTC(2026, 9, 30, 10));
  assert.equal(a.updatedAt, Date.UTC(2026, 9, 31, 10));
  assert.deepEqual(a.categories, ['tech']);
  assert.equal(b.name, 'Second <b>post</b>');
  assert.equal(b.url, 'https://example.org/posts/2');
  assert.deepEqual(b.enclosure, { url: 'https://example.org/files/2.pdf', type: 'application/pdf', bytes: 100 });
  assert.equal(b.content, '<p>Body</p>');
  assert.equal(b.author, 'Entry Author');
  assert.equal(b.publishedAt, Date.UTC(2026, 9, 29, 10)); // no published: updated
});

test('RDF and JSON Feed', () => {
  const r = parseFeed(RDF, { url: 'https://rdf.example/feed.rdf' });
  assert.equal(r.format, 'RSS 1.0');
  assert.equal(r.items[0].externalId, 'https://rdf.example/one');
  assert.equal(r.items[0].author, 'Bob');
  const j = parseFeed(JSONF, { url: 'https://json.example/feed.json' });
  assert.equal(j.format, 'JSON Feed');
  assert.equal(j.image, 'https://json.example/icon.png');
  assert.equal(j.items[0].image, 'https://json.example/img.png');
  assert.deepEqual(j.items[0].categories, ['a', 'b']);
  assert.equal(j.items[0].author, 'Site Author');
  assert.equal(j.items[1].author, 'Guest');
  assert.equal(j.items[1].content, '<p>Line one</p><p>Line two</p>');
  assert.deepEqual(j.items[1].enclosure, { url: 'https://json.example/2.mp3', type: 'audio/mpeg', bytes: 500 });
  assert.equal(j.items[1].duration, 90);
});

test('iCalendar: folded lines, escapes, all-day dates, recurrence kept', () => {
  const f = parseFeed(ICAL, { url: 'https://town.example/cal.ics' });
  assert.equal(f.format, 'iCal');
  assert.equal(f.title, 'Town Hall');
  const [a, b] = f.items;
  assert.equal(a.externalId, 'ev-1@town.example');
  assert.equal(a.name, 'Council meeting, open to all');
  assert.equal(a.summary, 'Agenda:\n- budget- and more');
  assert.equal(a.location, 'Town Hall');
  assert.equal(a.startTime, Date.UTC(2026, 10, 10, 18));
  assert.equal(a.endTime, Date.UTC(2026, 10, 10, 20));
  assert.equal(a.allDay, false);
  assert.equal(a.publishedAt, Date.UTC(2026, 9, 1, 12));
  assert.deepEqual(a.categories, ['Civic', 'Meetings']);
  assert.deepEqual(a.extra.ical, { start: '20261110T180000Z', end: '20261110T200000Z', recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU'] });
  assert.equal(a.content, null, 'the repeat rules are kept apart, for the Calendars module');
  assert.equal(b.allDay, true);
  assert.equal(b.startTime, Date.UTC(2026, 11, 25));
  assert.equal(b.publishedAt, b.startTime);
});

test('what is not a feed says so', () => {
  assert.throws(() => parseFeed('<!doctype html><html><head><title>x</title></head></html>'), NotAFeed);
  assert.throws(() => parseFeed('{"hello": 1}'), NotAFeed);
  assert.throws(() => parseFeed('just words'), NotAFeed);
  assert.throws(() => parseFeed('<?xml version="1.0"?><sitemap/>'), NotAFeed);
  assert.throws(() => parseFeed('<?xml version="1.0"?><rss><channel><item><title>x</title></item>'), NotAFeed);
});

test('dates in the shapes feeds use', () => {
  assert.equal(toMs('Mon, 02 Nov 2026 09:30:00 GMT'), Date.UTC(2026, 10, 2, 9, 30));
  assert.equal(toMs('02 Nov 2026 09:30:00 +0000'), Date.UTC(2026, 10, 2, 9, 30));
  assert.equal(toMs('2026-11-02T09:30:00Z'), Date.UTC(2026, 10, 2, 9, 30));
  assert.equal(toMs('2026-11-02T09:30:00.000+02:00'), Date.UTC(2026, 10, 2, 7, 30));
  assert.equal(toMs('Mon, 02 Nov 2026 09:30:00 UT'), Date.UTC(2026, 10, 2, 9, 30));
  assert.equal(toMs('not a date'), null);
  assert.equal(toMs(''), null);
});

test('an item keeps its namespaced elements the reader doesn\'t use, small ones only, for modules to refine', () => {
  const f = parseFeed(`<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
    <channel><title>P</title><item><title>E</title><guid>e1</guid>
    <itunes:duration>10:00</itunes:duration><itunes:episodeType>bonus</itunes:episodeType><content:encoded>Words</content:encoded>
    <podcast:transcript url="https://p.example/e1.vtt" type="text/vtt"/><podcast:huge>${'x'.repeat(3000)}</podcast:huge>
    </item></channel></rss>`);
  const [it] = f.items;
  assert.deepEqual(Object.keys(it.extra).sort(), ['itunes:episodeType', 'podcast:transcript']);
  assert.deepEqual(it.extra['podcast:transcript'], { '@url': 'https://p.example/e1.vtt', '@type': 'text/vtt' });
  assert.equal(it.duration, 600);
  assert.equal(it.transcriptUrl, null, 'the Podcasts module fills it in');
});

test('an item with a cover image listed before its audio keeps the audio as its file, and the image as its picture', () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Show</title><link>https://show.example/</link>
    <item><title>Ep</title><guid>e1</guid>
      <enclosure url="https://show.example/cover.jpg" type="image/jpeg" length="2000"/>
      <enclosure url="https://show.example/ep.mp3" type="audio/mpeg" length="3000000"/>
    </item>
    <item><title>Untyped</title><guid>e2</guid><enclosure url="https://show.example/ep2.mp3" length="10"/></item>
    <item><title>Only a picture</title><guid>e3</guid><enclosure url="https://show.example/pic.png" type="image/png" length="10"/></item>
  </channel></rss>`;
  const { items } = parseFeed(xml, 'https://show.example/feed');
  assert.equal(items[0].enclosure?.url, 'https://show.example/ep.mp3');
  assert.equal(items[0].image, 'https://show.example/cover.jpg');
  assert.equal(items[1].enclosure?.url, 'https://show.example/ep2.mp3');
  assert.equal(items[2].enclosure, null);
});

test('a feed that names where its older entries are (RFC 5005): an archive first, else a paged feed\'s next', () => {
  const rss = parseFeed(`<?xml version="1.0"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>T</title><link>https://t.example/</link>
    <atom:link rel="self" href="https://t.example/feed"/><atom:link rel="next" href="/feed?page=2"/><item><title>One</title><link>https://t.example/1</link></item></channel></rss>`, { url: 'https://t.example/feed' });
  assert.equal(rss.older, 'https://t.example/feed?page=2');
  const atom = parseFeed(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>A</title><id>x</id><link href="https://a.example/"/>
    <link rel="next" href="https://a.example/p2"/><link rel="prev-archive" href="https://a.example/2025.xml"/><entry><id>1</id><title>E</title></entry></feed>`, { url: 'https://a.example/feed' });
  assert.equal(atom.older, 'https://a.example/2025.xml');
  const plain = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>P</title><link>https://p.example/</link><item><title>One</title></item></channel></rss>`, { url: 'https://p.example/feed' });
  assert.equal(plain.older, null);
});
