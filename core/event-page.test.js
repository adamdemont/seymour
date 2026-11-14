// One event from its page's schema.org description.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventOnPage } from './event-page.js';

const page = (/** @type {any} */ data) => `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head><body></body></html>`;

test('an event with a place, an organizer, offers and a status', () => {
  const e = eventOnPage(page({ '@context': 'https://schema.org', '@type': 'MusicEvent', name: 'Harbor Jazz Night', startDate: '2026-11-21T19:30:00-05:00', endDate: '2026-11-21T22:00:00-05:00',
    location: { '@type': 'Place', name: 'The Pier Hall', address: { '@type': 'PostalAddress', streetAddress: '1 Pier Rd', addressLocality: 'Harbor City', addressRegion: 'FL' } },
    organizer: { '@type': 'Organization', name: 'Harbor Arts' }, offers: [{ price: '15', priceCurrency: 'USD' }, { price: 25, priceCurrency: 'USD' }],
    eventStatus: 'https://schema.org/EventRescheduled', description: 'Live jazz by the water.', image: '/img/jazz.jpg' }), 'https://arts.example/events/jazz');
  assert.deepEqual(e, {
    title: 'Harbor Jazz Night', startsAt: Date.parse('2026-11-22T00:30:00Z'), endsAt: Date.parse('2026-11-22T03:00:00Z'), allDay: false,
    place: 'The Pier Hall', address: '1 Pier Rd, Harbor City, FL', onlineUrl: null, organizer: 'Harbor Arts', cost: '$15 to $25',
    summary: 'Live jazz by the water.', url: 'https://arts.example/events/jazz', imageUrl: 'https://arts.example/img/jazz.jpg', status: 'Rescheduled',
  });
});

test('online, free, a whole day, inside a graph; a page with no event', () => {
  const e = eventOnPage(page({ '@graph': [{ '@type': 'WebPage' }, { '@type': 'Event', name: 'Webinar', startDate: '2026-12-01', endDate: '2026-12-01', isAccessibleForFree: true,
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode', location: { '@type': 'VirtualLocation', url: 'https://meet.example/abc' } }] }), 'https://x.example/w');
  assert.equal(e?.allDay, true);
  assert.equal(e?.startsAt, Date.UTC(2026, 11, 1));
  assert.equal(e?.endsAt, Date.UTC(2026, 11, 2));
  assert.equal(e?.onlineUrl, 'https://meet.example/abc');
  assert.equal(e?.cost, 'Free');
  assert.equal(eventOnPage('<html><script type="application/ld+json">{"@type":"Article"}</script></html>', 'https://x.example'), null);
  assert.equal(eventOnPage('<html></html>', 'https://x.example'), null);
});
