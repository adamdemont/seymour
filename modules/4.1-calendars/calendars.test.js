// The Calendars module with the core (docs/modules/4.1-calendars.md): detection (4.1),
// addresses and the finder (4.1.2), the platforms that read a site's calendar file
// (4.1.3), events at their own zone's time, repeating events on each date and the dates
// kept for the agenda (4.1.1), and the links Add to calendar and the map open (4.1.5).
// Every site is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes, platformOf, refineItems, finderFor, loadPart } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import calendars from './module.js';
import settings from './settings.js';
import { calendarIn, eventsCalendarOf, mobilizonOf } from './addresses.js';
import { zoneOf, instantOf, wallAt } from './zones.js';
import { occurrences, parseRule, wallOfValue } from './recurrence.js';
import { durationMs } from './refine.js';
import { googleLink, outlookLink, mapLink } from './links.js';

register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');
const { datesOf } = await import('./dates.js');

resetModules();
registerModule(blogs);
registerModule(calendars);
setCatalog('en-US', { ...en, ...moduleWords() });

let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL) => Response>} */ ({});
beforeEach(() => {
  asked = [];
  answers = {};
  values.value = {};
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ raw) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(u.href);
    const fn = answers[`${u.host}${u.pathname}`];
    return fn ? fn(u) : new Response('Not found', { status: 404 });
  });
});

const iso = (/** @type {number} */ ms) => new Date(ms).toISOString();
const ICS = (/** @type {string} */ events) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Town Hall\r\n${events}END:VCALENDAR\r\n`;
const VEVENT = (/** @type {string} */ lines) => `BEGIN:VEVENT\r\n${lines}END:VEVENT\r\n`;
const COUNCIL = VEVENT('UID:council@town.example\r\nDTSTAMP:20261001T120000Z\r\nDTSTART;TZID=America/New_York:20261020T190000\r\nDTEND;TZID=America/New_York:20261020T210000\r\nSUMMARY:Council meeting\r\nLOCATION:Town Hall\\, 1 Main St\r\nRRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=4\r\nEXDATE;TZID=America/New_York:20261027T190000\r\n');
const FAIR = VEVENT('UID:fair@town.example\r\nDTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261227\r\nSUMMARY:Winter fair\r\n');
const TALK = VEVENT('UID:talk@town.example\r\nDTSTART;TZID=Eastern Standard Time:20261110T180000\r\nDURATION:PT90M\r\nSUMMARY:A talk\r\n');

/* ------------------------------------------------------------------ 4.1 */

test('4.1: a calendar file is Calendars, naming the software its address shows; The Events Calendar\'s and Mobilizon\'s feeds by their address; a feed of dates ahead by its items', () => {
  const file = parseFeed(ICS(COUNCIL + FAIR));
  assert.deepEqual(detectType({ url: 'https://town.example/calendar.ics', feed: file }), { type: 'Calendars', itemType: 'Event', reason: 'A calendar file' });
  assert.equal(detectType({ url: 'https://www.meetup.com/tea-club/events/ical/', feed: file }).reason, 'A Meetup group’s calendar');
  assert.equal(detectType({ url: 'https://mobilizon.example/@tea/feed/ics', feed: file }).reason, 'A Mobilizon group’s events');
  assert.equal(detectType({ url: 'https://gancio.example/feed/ics', feed: file }).reason, 'A Gancio site’s events');
  assert.equal(detectType({ url: 'https://club.example/events/?ical=1', feed: file }).reason, 'Events from The Events Calendar');
  const rss = (/** @type {string} */ items) => parseFeed(`<?xml version="1.0"?><rss version="2.0" xmlns:ev="http://purl.org/rss/1.0/modules/event/"><channel><title>C</title>${items}</channel></rss>`);
  const plain = rss([1, 2, 3].map((n) => `<item><title>Post ${n}</title><guid>${n}</guid></item>`).join(''));
  assert.equal(detectType({ url: 'https://club.example/events/feed/', feed: plain }).reason, 'Events from The Events Calendar');
  assert.equal(detectType({ url: 'https://mobilizon.example/@tea/feed/atom', feed: plain }).reason, 'A Mobilizon group’s events');
  assert.equal(detectType({ url: 'https://club.example/feed/', feed: plain }).type, 'Blogs');
  const ahead = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const dated = rss([1, 2, 3].map((n) => `<item><title>Gig ${n}</title><guid>${n}</guid><ev:startdate>${ahead}T20:00:00Z</ev:startdate></item>`).join(''));
  assert.equal(detectType({ url: 'https://club.example/gigs.xml', feed: dated }).reason, 'Dates ahead in 3 of 3 items');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Calendars', 'Blogs']);
  const plug = itemType('Event');
  assert.deepEqual([plug?.ownLayout?.id, plug?.layoutSetting, plug?.downloads, plug?.downloadSetting], ['agenda', 'calendars_sort', ['ics', 'docx', 'pdf', 'md', 'txt'], 'calendars_download_format']);
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['calendars_past', false], ['calendars_upto', 'all'], ['calendars_sort', 'agenda'], ['calendars_zone', 'device'], ['calendars_download_format', 'ics']]);
});

test('4.1.2 and 4.1.3: webcal links and Meetup groups become their calendar file; The Events Calendar and Mobilizon are read through theirs', async () => {
  assert.equal(calendarIn('webcal://town.example/calendar.ics'), 'https://town.example/calendar.ics');
  assert.equal(calendarIn('webcals://town.example/c.ics'), 'https://town.example/c.ics');
  assert.equal(calendarIn('https://www.meetup.com/tea-club/'), 'https://www.meetup.com/tea-club/events/ical/');
  assert.equal(calendarIn('meetup.com/tea-club/events'), 'https://www.meetup.com/tea-club/events/ical/');
  assert.equal(calendarIn('https://www.meetup.com/find/'), null);
  assert.equal(calendarIn('https://town.example/calendar.ics'), null, 'an ordinary address needs no turning');
  assert.equal(finderFor('webcal://town.example/calendar.ics')?.id, 'calendars');
  const finder = /** @type {any} */ (await loadPart(/** @type {any} */ (finderFor('webcal://x.example/a.ics'))?.find));
  assert.deepEqual(await finder.find('webcal://x.example/a.ics'), { feeds: ['https://x.example/a.ics'] });
  assert.equal(eventsCalendarOf('https://club.example/events/feed/'), 'https://club.example/events/');
  assert.equal(mobilizonOf('https://mobilizon.example/@tea/feed/atom'), 'https://mobilizon.example/@tea');
  assert.deepEqual(platformOf('https://club.example/events/feed/'), { platform: 'EventsCalendar', platformId: 'https://club.example/events/' });
  assert.deepEqual(platformOf('https://mobilizon.example/@tea@other.example/feed/atom'), { platform: 'Mobilizon', platformId: 'https://mobilizon.example/@tea@other.example' });
  // The Events Calendar: its calendar file in the RSS feed's place, all of the feed's items.
  answers['club.example/events/'] = (u) => (u.searchParams.get('ical') === '1' ? new Response(ICS(COUNCIL), { headers: { 'content-type': 'text/calendar' } }) : new Response('', { status: 404 }));
  const tec = /** @type {any} */ (await loadPart(calendars.platforms?.[0].part));
  const got = await tec.latest('https://club.example/events/');
  assert.deepEqual([got.only, got.items.map((/** @type {any} */ it) => it.name)], [true, ['Council meeting']]);
  // A site without one: its feed is read, and it isn't asked again.
  assert.equal(await tec.latest('https://blog.example/events/'), null);
  const before = asked.length;
  assert.equal(await tec.latest('https://blog.example/events/'), null);
  assert.equal(asked.length, before);
});

/* ------------------------------------------------------------------ 4.1.1 */

test('4.1.1: time zones: IANA, Windows and Mozilla names; a wall-clock time on either side of a clock change', () => {
  assert.equal(zoneOf('America/New_York'), 'America/New_York');
  assert.equal(zoneOf('Eastern Standard Time'), 'America/New_York');
  assert.equal(zoneOf('/mozilla.org/20050126_1/Europe/Berlin'), 'Europe/Berlin');
  assert.equal(zoneOf('Nowhere/At all'), null);
  assert.equal(iso(instantOf({ y: 2026, mo: 10, d: 31, h: 19, mi: 0, s: 0 }, 'America/New_York')), '2026-10-31T23:00:00.000Z', 'daylight time');
  assert.equal(iso(instantOf({ y: 2026, mo: 11, d: 2, h: 19, mi: 0, s: 0 }, 'America/New_York')), '2026-11-03T00:00:00.000Z', 'standard time');
  assert.deepEqual(wallAt(Date.UTC(2026, 6, 1, 12), 'Asia/Tokyo'), { y: 2026, mo: 7, d: 1, h: 21, mi: 0, s: 0 });
  assert.equal(durationMs('PT90M'), 5_400_000);
  assert.equal(durationMs('P1DT2H'), 93_600_000);
  assert.equal(durationMs('P1W'), 604_800_000);
  assert.equal(durationMs('nonsense'), null);
});

test('4.1.1: repeating events on each date: weekly across a clock change, the 2nd Tuesday, the last weekday, February 29th, an end, a count, dates added and left out', () => {
  const all = { from: 0, to: Infinity };
  const at = (/** @type {number} */ y, /** @type {number} */ mo, /** @type {number} */ d, h = 0, mi = 0) => ({ y, mo, d, h, mi, s: 0 });
  assert.deepEqual(occurrences({ start: at(2026, 10, 20, 19), zone: 'America/New_York', allDay: false, rules: ['FREQ=WEEKLY;BYDAY=TU;COUNT=4'] }, all).map(iso),
    ['2026-10-20T23:00:00.000Z', '2026-10-27T23:00:00.000Z', '2026-11-04T00:00:00.000Z', '2026-11-11T00:00:00.000Z']);
  assert.deepEqual(occurrences({ start: at(2026, 11, 10, 18), zone: 'Etc/UTC', allDay: false, rules: ['FREQ=MONTHLY;BYDAY=2TU'] }, { from: 0, to: Date.UTC(2027, 1, 28) }).map(iso),
    ['2026-11-10T18:00:00.000Z', '2026-12-08T18:00:00.000Z', '2027-01-12T18:00:00.000Z', '2027-02-09T18:00:00.000Z']);
  assert.deepEqual(occurrences({ start: at(2026, 11, 30, 9), zone: 'Etc/UTC', allDay: false, rules: ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3'] }, all).map(iso),
    ['2026-11-30T09:00:00.000Z', '2026-12-31T09:00:00.000Z', '2027-01-29T09:00:00.000Z']);
  assert.deepEqual(occurrences({ start: at(2024, 2, 29), zone: null, allDay: true, rules: ['FREQ=YEARLY'] }, { from: Date.UTC(2025, 0, 1), to: Date.UTC(2033, 0, 1) }).map(iso),
    ['2028-02-29T00:00:00.000Z', '2032-02-29T00:00:00.000Z'], 'only the years that have one');
  assert.deepEqual(occurrences({ start: at(2026, 11, 2), zone: null, allDay: true, rules: ['FREQ=DAILY;UNTIL=20261105'], exdates: [/** @type {any} */ (wallOfValue('20261104'))], rdates: [/** @type {any} */ (wallOfValue('20261120'))] }, all).map(iso),
    ['2026-11-02T00:00:00.000Z', '2026-11-03T00:00:00.000Z', '2026-11-05T00:00:00.000Z', '2026-11-20T00:00:00.000Z']);
  assert.deepEqual(occurrences({ start: at(2026, 11, 3, 12), zone: 'Europe/London', allDay: false, rules: ['FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;UNTIL=20261201T000000Z'] }, all).map(iso),
    ['2026-11-03T12:00:00.000Z', '2026-11-05T12:00:00.000Z', '2026-11-17T12:00:00.000Z', '2026-11-19T12:00:00.000Z']);
  assert.equal(parseRule('FREQ=HOURLY', null), null, 'not one a calendar people follow uses');
  assert.equal(occurrences({ start: at(2026, 1, 1), zone: null, allDay: true, rules: ['FREQ=DAILY'] }, { from: 0, to: Infinity }).length, 1000, 'no end: capped');
  // One that began long before the window: its dates in the window, without walking from 2010.
  assert.deepEqual(occurrences({ start: at(2010, 3, 1, 9), zone: 'Etc/UTC', allDay: false, rules: ['FREQ=DAILY'] }, { from: Date.UTC(2026, 10, 7), to: Date.UTC(2026, 10, 9, 12) }).map(iso),
    ['2026-11-07T09:00:00.000Z', '2026-11-08T09:00:00.000Z', '2026-11-09T09:00:00.000Z']);
  assert.deepEqual(occurrences({ start: at(2001, 1, 31, 9), zone: 'Etc/UTC', allDay: false, rules: ['FREQ=MONTHLY;BYMONTHDAY=-1'] }, { from: Date.UTC(2026, 10, 1), to: Date.UTC(2027, 1, 1) }).map(iso),
    ['2026-11-30T09:00:00.000Z', '2026-12-31T09:00:00.000Z', '2027-01-31T09:00:00.000Z'], 'a month\'s last day, 25 years on');
});

test('4.1.1: a calendar file\'s events at their own zone\'s time, with their repeats kept, ready to update; an RSS feed\'s event dates', async () => {
  const feed = parseFeed(ICS(COUNCIL + FAIR + TALK));
  await refineItems(feed.items, feed, { itemType: 'Event', platform: null });
  const [council, fair, talk] = /** @type {any[]} */ (feed.items);
  assert.deepEqual([iso(council.startTime), iso(council.endTime), council.timeZone, council.location, council.refresh], ['2026-10-20T23:00:00.000Z', '2026-10-21T01:00:00.000Z', 'America/New_York', 'Town Hall, 1 Main St', true]);
  assert.equal(council.recurrence, 'RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=4\nEXDATE;TZID=America/New_York:20261027T190000');
  assert.deepEqual([iso(fair.startTime), iso(fair.endTime), fair.allDay, fair.timeZone ?? null], ['2026-12-25T00:00:00.000Z', '2026-12-27T00:00:00.000Z', true, null]);
  assert.deepEqual([iso(talk.startTime), iso(talk.endTime), talk.timeZone], ['2026-11-10T23:00:00.000Z', '2026-11-11T00:30:00.000Z', 'America/New_York'], 'Outlook\'s zone name, and a duration');
  // Its dates for the agenda: the repeats, less the one left out.
  const row = { key: 'k', start: council.startTime, end: council.endTime, allDay: 0, zone: council.timeZone, recurrence: council.recurrence };
  assert.deepEqual(datesOf(row, { from: 0, to: Infinity }).map(([s, e]) => [iso(s), e && iso(e)]), [
    ['2026-10-20T23:00:00.000Z', '2026-10-21T01:00:00.000Z'], ['2026-11-04T00:00:00.000Z', '2026-11-04T02:00:00.000Z'], ['2026-11-11T00:00:00.000Z', '2026-11-11T02:00:00.000Z'],
  ]);
  assert.deepEqual(datesOf({ ...row, recurrence: null }, { from: Date.now(), to: Date.now() }), [[row.start, row.end]], 'one that doesn\'t repeat keeps its date whatever the range');
  const rss = parseFeed('<?xml version="1.0"?><rss version="2.0" xmlns:ev="http://purl.org/rss/1.0/modules/event/"><channel><title>C</title><item><title>Gig</title><guid>g</guid><ev:startdate>2026-12-01T20:00:00Z</ev:startdate><ev:enddate>2026-12-01T23:00:00Z</ev:enddate><ev:location>The Hall</ev:location></item></channel></rss>');
  await refineItems(rss.items, rss, { itemType: 'Event', platform: null });
  assert.deepEqual([iso(/** @type {number} */ (rss.items[0].startTime)), iso(/** @type {number} */ (rss.items[0].endTime)), rss.items[0].location], ['2026-12-01T20:00:00.000Z', '2026-12-01T23:00:00.000Z', 'The Hall']);
});

/* ------------------------------------------------------------------ 4.1.5 */

test('4.1.1 and 4.1.5: Google Calendar and Outlook links with the event filled in; a map on OpenStreetMap or the phone\'s maps app', () => {
  const e = { name: 'Council meeting', start: Date.UTC(2026, 10, 10, 23), end: Date.UTC(2026, 10, 11, 1), allDay: false, location: 'Town Hall', url: 'https://town.example/m/1' };
  const g = new URL(googleLink(e));
  assert.deepEqual([g.host, g.searchParams.get('action'), g.searchParams.get('text'), g.searchParams.get('dates'), g.searchParams.get('location')], ['calendar.google.com', 'TEMPLATE', 'Council meeting', '20261110T230000Z/20261111T010000Z', 'Town Hall']);
  assert.equal(new URL(googleLink({ ...e, allDay: true, start: Date.UTC(2026, 11, 25), end: null })).searchParams.get('dates'), '20261225/20261226');
  const o = new URL(outlookLink(e));
  assert.deepEqual([o.host, o.searchParams.get('subject'), o.searchParams.get('startdt'), o.searchParams.get('allday')], ['outlook.live.com', 'Council meeting', '2026-11-10T23:00:00.000Z', 'false']);
  assert.equal(mapLink('Town Hall, 1 Main St', { phone: false, apple: false }), 'https://www.openstreetmap.org/search?query=Town%20Hall%2C%201%20Main%20St');
  assert.equal(mapLink('Town Hall', { phone: true, apple: false }), 'geo:0,0?q=Town%20Hall');
  assert.equal(mapLink('Town Hall', { phone: true, apple: true }), 'https://maps.apple.com/?q=Town%20Hall');
});
