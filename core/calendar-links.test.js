// Calendar links as people paste them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarAddress, calendarLinks, calendarCandidates, trumbaCalendars } from './calendar-links.js';

const ICAL = 'https://calendar.google.com/calendar/ical/abc123%40group.calendar.google.com/public/basic.ics';

test('webcal, Google Calendar in each form, Meetup groups, and the sites that don\'t share', () => {
  assert.deepEqual(calendarAddress('webcal://library.example/events.ics'), { url: 'https://library.example/events.ics' });
  assert.deepEqual(calendarAddress('abc123@group.calendar.google.com'), { url: ICAL });
  assert.deepEqual(calendarAddress('https://calendar.google.com/calendar/embed?src=abc123%40group.calendar.google.com&ctz=America%2FNew_York'), { url: ICAL });
  assert.deepEqual(calendarAddress(`https://calendar.google.com/calendar/u/0?cid=${btoa('abc123@group.calendar.google.com')}`), { url: ICAL });
  assert.deepEqual(calendarAddress(ICAL), { url: ICAL });
  assert.deepEqual(calendarAddress('https://www.meetup.com/harbor-astronomy/events/'), { url: 'https://www.meetup.com/harbor-astronomy/events/ical/' });
  assert.deepEqual(calendarAddress('meetup.com/harbor-astronomy'), { url: 'https://www.meetup.com/harbor-astronomy/events/ical/' });
  assert.deepEqual(calendarAddress('trumba.com/calendars/seattlegov-city-wide.rss'), { url: 'https://www.trumba.com/calendars/seattlegov-city-wide.ics' });
  assert.deepEqual(calendarAddress('https://www.trumba.com/calendars/seattlegov-city-wide'), { url: 'https://www.trumba.com/calendars/seattlegov-city-wide.ics' });
  assert.deepEqual(calendarAddress('https://www.facebook.com/events/1234567890/'), { error: 'facebook' });
  assert.deepEqual(calendarAddress('https://www.eventbrite.com/e/star-party-tickets-1'), { error: 'eventbrite' });
  assert.equal(calendarAddress('https://www.facebook.com/someone'), null);
  assert.equal(calendarAddress('https://library.example/events'), null);
  assert.equal(calendarAddress('star party'), null);
});

test('a page\'s calendar file links', () => {
  const html = '<a href="/cal/events.ics">Subscribe</a> <a href=\'webcal://library.example/all.ics\'>All</a> <a href="/about">About</a> <a href="/cal/events.ics">Again</a>';
  assert.deepEqual(calendarLinks(html, 'https://library.example/events/'), ['https://library.example/cal/events.ics', 'https://library.example/all.ics']);
});

test('where a site\'s calendar might be: its links, an embedded Trumba calendar, its events pages, and the usual addresses', () => {
  const html = `<html><body><a href="/events">Events</a> <a href="/about">About</a> <a href="https://other.example/events">Elsewhere</a>
    <a href="/visit/calendar-of-programs">Programs</a> <a href="/files/x.ics">iCal</a>
    <script>$Trumba.addSpud({ webName: "seattlegov-city-wide", spudType: "main" });</script></body></html>`;
  const c = calendarCandidates(html, 'https://www.seattle.gov/');
  assert.deepEqual(c.direct, ['https://www.seattle.gov/files/x.ics', 'https://www.trumba.com/calendars/seattlegov-city-wide.ics']);
  assert.deepEqual(c.pages, ['https://www.seattle.gov/events', 'https://www.seattle.gov/visit/calendar-of-programs']);
  assert.ok(c.guesses.includes('https://www.seattle.gov/events/?ical=1'));
  assert.deepEqual(trumbaCalendars('<a href="https://www.trumba.com/calendars/spl-events.rss">RSS</a>'), ['https://www.trumba.com/calendars/spl-events.ics']);
});

test('the subscribe links calendar services write, and a BiblioCommons library\'s events feed', () => {
  const html = '<a href="https://lib.libcal.com/ical_subscribe.php?cid=1234">iCal</a> <a href="/common/modules/iCalendar/iCalendar.aspx?catID=14&amp;feed=calendar">Subscribe</a> <a href="/RSSFeed.aspx?ModID=58&CID=All-calendar.xml">RSS</a> <a href="/ideas">Ideas</a>'
    + ' <a href="https://kcls.bibliocommons.com/v2/events">Library events</a>';
  const c = calendarCandidates(html, 'https://www.redmond.gov/');
  assert.deepEqual(c.direct, ['https://lib.libcal.com/ical_subscribe.php?cid=1234', 'https://www.redmond.gov/common/modules/iCalendar/iCalendar.aspx?catID=14&feed=calendar',
    'https://www.redmond.gov/RSSFeed.aspx?ModID=58&CID=All-calendar.xml', 'https://gateway.bibliocommons.com/v2/libraries/kcls/rss/events']);
  assert.ok(c.guesses.includes('https://www.redmond.gov/RSSFeed.aspx?ModID=58&CID=All-calendar.xml'));
});
