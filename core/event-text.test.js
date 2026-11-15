// Dates written in words, as RSS calendars write them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateInText } from './event-text.js';

const at = (/** @type {number} */ y, /** @type {number} */ mo, /** @type {number} */ d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

test('Trumba\'s way, and others', () => {
  assert.deepEqual(dateInText('Sunday, November 15, 2026, 8:45&nbsp;&ndash;&nbsp;11am<br/>Green Lake'), { startsAt: at(2026, 11, 15, 8, 45), endsAt: at(2026, 11, 15, 11), allDay: false });
  assert.deepEqual(dateInText('<p>Sunday, November 15, 2026, 9&nbsp;&ndash;&nbsp;11:30am</p>'), { startsAt: at(2026, 11, 15, 9), endsAt: at(2026, 11, 15, 11, 30), allDay: false });
  assert.deepEqual(dateInText('Friday, November 20, 2026, 7 – 9pm'), { startsAt: at(2026, 11, 20, 19), endsAt: at(2026, 11, 20, 21), allDay: false });
  assert.deepEqual(dateInText('Fri, Nov. 20, 2026 at 11am to 2pm'), { startsAt: at(2026, 11, 20, 11), endsAt: at(2026, 11, 20, 14), allDay: false });
  assert.deepEqual(dateInText('December 31st, 2026, 10pm - 1am'), { startsAt: at(2026, 12, 31, 22), endsAt: at(2027, 1, 1, 1), allDay: false });
  assert.deepEqual(dateInText('Saturday, November 21, 2026 (all day)'), { startsAt: Date.UTC(2026, 10, 21), endsAt: null, allDay: true });
  assert.deepEqual(dateInText('Monday, November 16, 2026, noon'), { startsAt: at(2026, 11, 16, 12), endsAt: null, allDay: false });
  assert.equal(dateInText('Posted by the city about the November budget'), null);
  // CivicPlus: its own elements joined, and its description's "Event date: … Event Time: …".
  assert.deepEqual(dateInText(' November 17, 2026 , 04:30 PM - 05:30 PM, Redmond, WA 98052'), { startsAt: at(2026, 11, 17, 16, 30), endsAt: at(2026, 11, 17, 17, 30), allDay: false });
  assert.deepEqual(dateInText('<strong>Event date:</strong> November 17, 2026 <br><strong>Event Time: </strong>04:30 PM - 05:30 PM<br>'), { startsAt: at(2026, 11, 17, 16, 30), endsAt: at(2026, 11, 17, 17, 30), allDay: false });
  // Several days, each with the same hours; several whole days.
  assert.deepEqual(dateInText('November 12, 2026 - November 15, 2026, 10:00 AM - 06:00 PM'), { startsAt: at(2026, 11, 12, 10), endsAt: at(2026, 11, 15, 18), allDay: false });
  assert.deepEqual(dateInText('December 26, 2026 – January 2, 2027'), { startsAt: Date.UTC(2026, 11, 26), endsAt: Date.UTC(2027, 0, 3), allDay: true });
});

test('venues\' event feeds: US numeric dates, and days without a year', () => {
  // The Orange County Convention Center: "11/17/2026 to 11/20/2026 - IAAPA Expo".
  assert.deepEqual(dateInText('11/17/2026 to 11/20/2026 - IAAPA Expo'), { startsAt: Date.UTC(2026, 10, 17), endsAt: Date.UTC(2026, 10, 21), allDay: true });
  assert.deepEqual(dateInText('12/5/2026 - Holiday Market, doors 6pm'), { startsAt: at(2026, 12, 5, 18), endsAt: null, allDay: false });
  // The LA Coliseum: a weekday and a day, the year left out; the post's date says which year.
  const posted = at(2026, 10, 2);
  assert.deepEqual(dateInText('<p>USC vs. UCLA on Saturday, Nov. 21. Kickoff at 3:15 p.m.</p>', { ref: posted }), { startsAt: at(2026, 11, 21, 15, 15), endsAt: null, allDay: false });
  assert.deepEqual(dateInText('Friday, January 8 — gates open at 1 p.m.', { ref: posted }), { startsAt: at(2027, 1, 8, 13), endsAt: null, allDay: false });
  assert.deepEqual(dateInText('Monday, Dec. 7', { ref: posted }), { startsAt: Date.UTC(2026, 11, 7), endsAt: null, allDay: true });
  // Without the post's date, a day without a year isn't a date.
  assert.equal(dateInText('Saturday, Nov. 21. Kickoff at 3:15 p.m.'), null);
});
