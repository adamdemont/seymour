// Add to calendar: the file any calendar opens, and the web calendars' links.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { icsFor, googleLink, outlookLink, directionsLink } from './calendar-export.js';

const start = Date.UTC(2026, 10, 18, 0, 0);

test('a timed event as a calendar file, with its place, words folded, and an alarm per reminder', () => {
  const ics = icsFor({ key: 'k1', title: 'Star party; bring chairs', startsAt: start, endsAt: start + 2 * 3600_000, place: 'Harbor Point', url: 'https://club.example/party',
    summary: `${'A long description. '.repeat(10)}`, reminders: [1440, 15] }, Date.UTC(2026, 10, 14));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nDTSTART:20261118T000000Z\r\nDTEND:20261118T020000Z\r\n/);
  assert.match(ics, /\r\nSUMMARY:Star party\\; bring chairs\r\n/);
  assert.match(ics, /\r\nLOCATION:Harbor Point\r\n/);
  assert.equal((ics.match(/BEGIN:VALARM/g) ?? []).length, 2);
  assert.match(ics, /TRIGGER:-PT1440M/);
  assert.ok(ics.split('\r\n').every((l) => l.length <= 75), 'long lines fold');
});

test('an all-day event is a date; the links carry the times; directions name the place', () => {
  const day = { key: 'k2', title: 'Book sale', startsAt: Date.UTC(2026, 10, 21), allDay: true, place: 'Parkside Library' };
  assert.match(icsFor(day), /DTSTART;VALUE=DATE:20261121\r\nDTEND;VALUE=DATE:20261122/);
  assert.match(googleLink(day), /dates=20261121%2F20261122/);
  assert.match(outlookLink(day), /allday=true/);
  assert.match(googleLink({ key: 'k', title: 'x', startsAt: start }), /dates=20261118T000000Z%2F20261118T010000Z/);
  assert.equal(directionsLink({ place: 'Harbor Point', address: '1 Pier Rd' }), 'https://www.google.com/maps/search/?api=1&query=Harbor%20Point%2C%201%20Pier%20Rd');
  assert.equal(directionsLink({ lat: 37.8, lon: -122.4 }), 'https://www.google.com/maps/search/?api=1&query=37.8%2C-122.4');
  assert.equal(directionsLink({}), null);
});

test('dated tasks as a calendar file: all-day on their day, timed for their estimate, done ones left out, each linking back', async () => {
  const { tasksCalendar } = await import('./calendar-export.js');
  const ics = tasksCalendar([
    { key: 't1', title: 'Renew the passport', dueAt: new Date(2026, 10, 30).getTime(), dueHasTime: 0, project: 'Errands', notes: 'Photos first' },
    { key: 't2', title: 'Call the bank', dueAt: Date.UTC(2026, 10, 21, 15, 0), dueHasTime: 1, estimate: 45 },
    { key: 't3', title: 'Done already', dueAt: Date.UTC(2026, 10, 21, 15, 0), status: 'Done' },
  ], { now: Date.UTC(2026, 10, 20), name: 'Seymour tasks', link: (k) => `https://seymourfeeds.com/tasks/${k}` });
  assert.match(ics, /X-WR-CALNAME:Seymour tasks\r\n/);
  assert.match(ics, /UID:task-t1@seymourfeeds\.com\r\nDTSTAMP:20261120T000000Z\r\nDTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201\r\nSUMMARY:Renew the passport/);
  assert.match(ics, /DESCRIPTION:Errands\\n\\nPhotos first\\n\\nhttps:\/\/seymourfeeds\.com\/tasks\/t1/);
  assert.match(ics, /DTSTART:20261121T150000Z\r\nDTEND:20261121T154500Z\r\nSUMMARY:Call the bank/);
  assert.doesNotMatch(ics, /Done already/);
});
