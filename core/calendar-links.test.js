// Calendar links as people paste them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarAddress, calendarLinks } from './calendar-links.js';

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
