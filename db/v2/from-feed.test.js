// Real-shaped feeds for each section, parsed by the feed reader and mapped for the write
// layer, then stored on a device: what a section slice starts from.

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../../core/feed-parse.js';
import { articleFrom, episodeFrom, videoFrom, eventFrom, threadFrom, postFrom, videoIdOf, threadGrew } from './from-feed.js';
import { makeDevice } from './testing.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 11);
const rss = (/** @type {string} */ items, ns = '') => `<?xml version="1.0"?><rss version="2.0" ${ns}><channel><title>T</title><link>https://x.example</link>${items}</channel></rss>`;

test('a podcast episode: audio, length, season, number, kind, people, transcript and chapters', () => {
  const p = parseFeed(rss(`<item><title>Certificate expiry</title><guid>ep-12</guid><pubDate>Tue, 10 Nov 2026 10:00:00 GMT</pubDate>
    <enclosure url="https://pod.example/12.mp3" type="audio/mpeg" length="12345"/><itunes:duration>51:40</itunes:duration><itunes:season>3</itunes:season>
    <itunes:episode>12</itunes:episode><itunes:episodeType>bonus</itunes:episodeType><itunes:explicit>yes</itunes:explicit>
    <podcast:person role="guest">Priya Nair</podcast:person><podcast:person>Nell Okafor</podcast:person>
    <podcast:transcript url="https://pod.example/12.vtt" type="text/vtt"/><podcast:chapters url="https://pod.example/12.json"/></item>
    <item><title>No audio</title><guid>x</guid></item>`,
  'xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0"'));
  const e = episodeFrom(p.items[0], { now: NOW });
  assert.equal(e?.kind, 'Bonus');
  assert.deepEqual(e?.details, { AudioURL: 'https://pod.example/12.mp3', AudioType: 'audio/mpeg', AudioBytes: 12345, DurationSeconds: 3100, Season: 3, Number: 12,
    IsExplicit: true, TranscriptURL: 'https://pod.example/12.vtt', ChaptersURL: 'https://pod.example/12.json',
    People: [{ name: 'Priya Nair', role: 'guest', href: null }, { name: 'Nell Okafor', role: 'host', href: null }] });
  assert.equal(episodeFrom(p.items[1], { now: NOW }), null, 'an entry with no audio isn\'t an episode');
});

test('a video: YouTube, Vimeo and PeerTube ids, and Shorts', () => {
  const p = parseFeed(`<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><title>C</title>
    <entry><id>yt:video:vid1</id><yt:videoId>vid1</yt:videoId><title>Backups</title><link rel="alternate" href="https://www.youtube.com/watch?v=vid1"/><published>2026-11-10T10:00:00Z</published></entry>
    <entry><id>s1</id><title>Short</title><link rel="alternate" href="https://www.youtube.com/shorts/abc123"/><published>2026-11-10T10:00:00Z</published></entry></feed>`);
  assert.deepEqual(videoFrom(p.items[0], { now: NOW })?.details, { Platform: 'YouTube', VideoID: 'vid1', DurationSeconds: null });
  assert.equal(videoFrom(p.items[1], { now: NOW })?.kind, 'Short');
  const fake = (/** @type {string} */ url) => /** @type {any} */ ({ url, extra: {} });
  assert.deepEqual(videoIdOf(fake('https://vimeo.com/channels/staffpicks/123456'), null), { platform: 'Vimeo', id: '123456' });
  assert.deepEqual(videoIdOf(fake('https://tube.example/w/9c9de5e8'), 'PeerTube'), { platform: 'PeerTube', id: '9c9de5e8' });
  assert.equal(videoIdOf(fake('https://example.com/post'), null), null);
});

test('an event: start, end, time zone, place, repeats, and "free" only when it says so', () => {
  const ics = (/** @type {string} */ desc) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:uid-7\r\nSUMMARY:Story time\r\nDTSTART;TZID=America/New_York:20261114T100000\r\nDTEND;TZID=America/New_York:20261114T110000\r\nLOCATION:Parkside Library\r\nRRULE:FREQ=WEEKLY;BYDAY=SA\r\nDESCRIPTION:${desc}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
  const e = eventFrom(parseFeed(ics('Free\\, all ages')).items[0], { now: NOW });
  assert.equal(e?.details?.TimeZone, 'America/New_York');
  // 10 AM in New York, whatever zone this device is in.
  assert.equal(new Date(/** @type {number} */ (e?.details?.StartsAt)).toISOString(), '2026-11-14T15:00:00.000Z');
  assert.equal(/** @type {number} */ (e?.details?.EndsAt) - /** @type {number} */ (e?.details?.StartsAt), 3600_000);
  assert.equal(e?.details?.Place, 'Parkside Library');
  assert.equal(e?.details?.Recurrence, 'RRULE:FREQ=WEEKLY;BYDAY=SA');
  assert.equal(e?.details?.Cost, 'Free');
  assert.equal(eventFrom(parseFeed(ics('Free parking behind the library')).items[0], { now: NOW })?.details?.Cost, null);
  // Canceled, its organizer, where it is on a map, and a meeting link in its words.
  const more = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:u2\r\nSUMMARY:Talk\r\nDTSTART:20261120T190000Z\r\nSTATUS:CANCEL\u004cED\r\nORGANIZER;CN=Harbor Club:mailto:club@example.org\r\nGEO:37.8;-122.4\r\nDESCRIPTION:Join at https://us02web.zoom.us/j/123456 please\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
  const c = /** @type {any} */ (eventFrom(parseFeed(more).items[0], { now: NOW })).details;
  assert.deepEqual([c.Status, c.Organizer, c.Latitude, c.Longitude, c.OnlineURL], ['Canceled', 'Harbor Club', 37.8, -122.4, 'https://us02web.zoom.us/j/123456']);
  // An RSS calendar's item, its date in its words.
  const rss = '<?xml version="1.0"?><rss version="2.0"><channel><title>City</title><item><guid>t1</guid><title>Litter patrol</title><description>Sunday, November 15, 2026, 8:45&amp;nbsp;&amp;ndash;&amp;nbsp;11am&lt;br/&gt;Green Lake</description></item><item><guid>t2</guid><title>No date</title><description>Ask us</description></item></channel></rss>';
  const items = parseFeed(rss).items;
  const fromRss = /** @type {any} */ (eventFrom(items[0], { now: NOW })).details;
  assert.equal(fromRss.StartsAt, new Date(2026, 10, 15, 8, 45).getTime());
  assert.equal(fromRss.EndsAt, new Date(2026, 10, 15, 11).getTime());
  assert.equal(eventFrom(items[1], { now: NOW }), null);
  // CivicPlus' calendar RSS: its dates and times in their own elements.
  const civic = '<?xml version="1.0"?><rss version="2.0" xmlns:calendarEvent="https://www.civicplus.com/Calendar"><channel><title>City</title><item><guid>c1</guid><title>Council meeting</title><description>Agenda</description><calendarEvent:EventDates>November 17, 2026</calendarEvent:EventDates><calendarEvent:EventTimes>7:00 PM - 9:00 PM</calendarEvent:EventTimes></item></channel></rss>';
  const council = /** @type {any} */ (eventFrom(parseFeed(civic).items[0], { now: NOW })).details;
  assert.equal(council.StartsAt, new Date(2026, 10, 17, 19).getTime());
  assert.equal(council.EndsAt, new Date(2026, 10, 17, 21).getTime());
  const linkPlace = /** @type {any} */ (eventFrom(parseFeed(more.replace('GEO:37.8;-122.4\r\n', 'LOCATION:https://meet.example/abc\r\n')).items[0], { now: NOW })).details;
  assert.deepEqual([linkPlace.Place, linkPlace.OnlineURL], [null, 'https://meet.example/abc']);
  // The Events Calendar's RSS: no date in its words, the event's day in the item's date.
  const tribe = parseFeed('<?xml version="1.0"?><rss version="2.0"><channel><title>Arena</title><item><title>Lights Tour</title><guid isPermaLink="false">https://arena.example/?post_type=tribe_events&amp;p=77</guid><pubDate>Sat, 21 Nov 2026 08:00:00 +0000</pubDate><description>An evening of songs.</description></item><item><title>A news post</title><guid>https://arena.example/?p=5</guid><pubDate>Sat, 21 Nov 2026 08:00:00 +0000</pubDate><description>Parking news.</description></item></channel></rss>').items;
  const lights = /** @type {any} */ (eventFrom(tribe[0], { now: NOW })).details;
  assert.equal(lights.StartsAt, Date.UTC(2026, 10, 21));
  assert.equal(lights.IsAllDay, true);
  assert.equal(eventFrom(tribe[1], { now: NOW }), null);
});

test('an article, a thread and a post', () => {
  const a = parseFeed(rss(`<item><title>Why the build is slow</title><link>https://blog.example/slow</link><guid>a1</guid><slash:comments>7</slash:comments>
    <description>&lt;p&gt;One two three &lt;img src="x.png"&gt; four&lt;/p&gt;</description></item>`, 'xmlns:slash="http://purl.org/rss/1.0/modules/slash/"')).items[0];
  assert.deepEqual(articleFrom(a, { now: NOW }).details, { WordCount: 4, HasImages: true, CommentCount: 7 });
  assert.equal(articleFrom(a, { now: NOW, sourceKind: 'Newsletter' }).kind, 'Newsletter issue');
  assert.equal(articleFrom(a, { now: NOW }).publishedAt, NOW, 'no date: when it arrived');
  const t = parseFeed(rss('<item><title>Is a UPS worth it?</title><guid>t9</guid><category>Show and tell</category><slash:comments>19</slash:comments></item>',
    'xmlns:slash="http://purl.org/rss/1.0/modules/slash/"')).items[0];
  assert.deepEqual(threadFrom(t, { now: NOW, forum: 'Self-Hosted Forum' }).details, { Forum: 'Self-Hosted Forum', Board: 'Show and tell', Replies: 19, LastActivityAt: NOW });
  const s = parseFeed(rss('<item><guid>p1</guid><link>https://social.example/@ada/1</link><category>lisbon</category><description>&lt;p&gt;Tiles at dawn #Azulejos&lt;/p&gt;</description></item>')).items[0];
  const post = postFrom(s, { now: NOW, network: 'Mastodon', account: '@ada@social.example' });
  assert.deepEqual(post.details, { Network: 'Mastodon', Account: '@ada@social.example', BoostedBy: null, Conversation: null, Boosts: null, Likes: null, Replies: null,
    ContentWarning: null, Hashtags: ['lisbon', 'azulejos'], HasAltText: false, MentionsYou: false });
  assert.equal(post.author, '@ada@social.example');
  assert.equal(post.kind, 'Post');
});

test('a post\'s parts from a network\'s own answer: a boost under its author, a reply, a quote, a poll, a link card, counts and a content warning', () => {
  const o = { now: NOW, network: 'Mastodon', account: '@ada@social.example' };
  const base = (/** @type {any} */ v) => ({ externalId: 'x', url: 'https://social.example/@kit/9', name: 'Hello', author: 'Ada', publishedAt: NOW, updatedAt: null, summary: null, content: '<p>Hello</p>',
    image: null, enclosure: null, categories: [], startTime: null, endTime: null, allDay: false, location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null, extra: {}, ...v });
  const boost = /** @type {any} */ (postFrom(base({ repostOf: { kind: 'boost', author: 'Kit', handle: '@kit@other.example', url: 'https://other.example/@kit/9', at: NOW - 1000 },
    details: { post: { handle: '@ada@social.example', counts: { boosts: 3, likes: 12, replies: 2 } } } }), o));
  assert.deepEqual([boost.kind, boost.author, boost.details.Account, boost.details.BoostedBy, boost.details.Likes], ['Boost', 'Kit', '@kit@other.example', '@ada@social.example', 12]);
  const reply = /** @type {any} */ (postFrom(base({ thread: 'root-1', details: { post: { handle: '@ada@social.example', replyTo: { handle: '@kit@other.example', url: 'https://other.example/@kit/1' } } } }), o));
  assert.deepEqual([reply.kind, reply.details.Conversation, reply.media], ['Reply', 'root-1', [{ kind: 'reply', handle: '@kit@other.example', url: 'https://other.example/@kit/1', text: null }]]);
  const self = /** @type {any} */ (postFrom(base({ details: { post: { replyTo: { handle: '@ada@social.example', self: true } } } }), o));
  assert.equal(self.kind, 'Post', 'a thread of your own is posts, not replies');
  const quote = /** @type {any} */ (postFrom(base({ repostOf: { kind: 'quote', author: 'Kit', handle: '@kit', url: 'https://q.example/1', at: null, text: 'Quoted' } }), o));
  assert.equal(quote.kind, 'Quote');
  const poll = /** @type {any} */ (postFrom(base({ details: { post: { cw: 'Politics', poll: { options: ['Yes', 'No'], closes: NOW + 1000 } } } }), o));
  assert.deepEqual([poll.kind, poll.details.ContentWarning, poll.media[0].options], ['Poll', 'Politics', [{ title: 'Yes', votes: null }, { title: 'No', votes: null }]]);
  const card = /** @type {any} */ (postFrom(base({ media: [{ url: 'https://img.example/1.jpg', alt: 'Tiles' }], details: { post: { lang: 'pt', card: { url: 'https://news.example/a', title: 'A story' } } } }), o));
  assert.deepEqual([card.kind, card.language, card.details.HasAltText, card.media.length], ['Photo', 'pt', true, 2]);
});

test('mapped entries store and sync like any other', async () => {
  const [a, b] = await Promise.all([makeDevice(0), makeDevice(1)]);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'S', address: 'https://pod.example/feed', format: 'RSS', now: NOW });
  const p = parseFeed(rss('<item><title>E</title><guid>e1</guid><enclosure url="https://pod.example/1.mp3" type="audio/mpeg"/><podcast:person role="guest">Priya Nair</podcast:person></item>',
    'xmlns:podcast="https://podcastindex.org/namespace/1.0"'));
  const ep = /** @type {any} */ (episodeFrom(p.items[0], { now: NOW }));
  const stored = await store.storeFetched({ key: show.key, section: 'Podcasts' }, ep, NOW);
  b.receive(a.make([...show.changes, stored.change]));
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  assert.deepEqual(b.db.selectObject('SELECT NameKey, Role FROM EpisodePeople'), { NameKey: 'priya nair', Role: 'Guest' });
});

test('a thread read again: stored again when it has more replies or later activity, never with fewer replies', () => {
  const was = { replies: 40, lastActivityAt: 1000, solved: 0, title: 'Backups' };
  const f = (/** @type {any} */ d, title = 'Backups') => ({ externalId: 't1', title, publishedAt: 500, details: { Replies: 0, LastActivityAt: 1000, ...d } });
  assert.equal(threadGrew(was, f({ Replies: 40 })), null);
  assert.equal(threadGrew(was, f({ Replies: 0 })), null, 'a feed without the count changes nothing');
  assert.equal(threadGrew(was, f({ Replies: 45 }))?.details.Replies, 45);
  assert.deepEqual(threadGrew(was, f({ Replies: 12, LastActivityAt: 2000 }))?.details, { Replies: 40, LastActivityAt: 2000, IsSolved: 0 });
  assert.equal(threadGrew(was, f({ Replies: 40, IsSolved: 1 }))?.details.IsSolved, 1);
  assert.equal(threadGrew(was, f({ Replies: 40 }, 'Backups, solved'))?.title, 'Backups, solved');
});
