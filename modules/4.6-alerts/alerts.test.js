// The Alerts module with the core (docs/modules/4.6-alerts.md): detection by CAP's
// elements and namespace, GDACS's, and agencies' addresses (4.6); each alert's severity,
// area, start and expiry, its updates as the alert they update, cancellations and tests
// (4.6.1); its settings; and its items as timed, so a start time doesn't make one an Event.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes, refineItems } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import alerts from './module.js';
import status from '../5.5-status/module.js';
import settings from './settings.js';
import { alertOf, severityOf } from './cap.js';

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
const { contentTypeOf } = await import('../../core/checker.js');

resetModules();
registerModule(blogs);
registerModule(alerts);
registerModule(status);
setCatalog('en-US', { ...en, ...moduleWords() });
beforeEach(() => { values.value = {}; });

// The National Weather Service's Atom feed of active alerts, as it writes CAP beside each entry.
const NWS = (/** @type {string[]} */ entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
<id>https://api.weather.gov/alerts/active.atom?area=FL</id><title>Current watches, warnings, and advisories for Florida</title>${entries.join('')}</feed>`;
const nwsEntry = (/** @type {string} */ id, /** @type {Record<string, string>} */ cap, title = 'Flood Warning issued November 6') => `<entry><id>https://api.weather.gov/alerts/${id}</id><title>${title}</title>
<link href="https://api.weather.gov/alerts/${id}"/><updated>2026-11-06T15:15:00-05:00</updated><summary>The river will rise.</summary>
${Object.entries({ status: 'Actual', msgType: 'Alert', severity: 'Severe', event: 'Flood Warning', effective: '2026-11-06T15:15:00-05:00', onset: '2026-11-06T18:00:00-05:00', expires: '2026-11-07T06:00:00-05:00', areaDesc: 'Leon, FL; Wakulla, FL', ...cap }).map(([k, v]) => `<cap:${k}>${v}</cap:${k}>`).join('')}</entry>`;

test('4.6: an agency\'s feed of CAP alerts is Alerts ahead of everything else; GDACS\'s too; its items are timed Alerts', () => {
  const feed = parseFeed(NWS([nwsEntry('urn:oid:2.49.0.1.840.0.a1', {})]), { url: 'https://api.weather.gov/alerts/active.atom?area=FL' });
  assert.deepEqual(detectType({ url: 'https://api.weather.gov/alerts/active.atom?area=FL', feed }), { type: 'Alerts', itemType: 'Alert', reason: 'Weather or emergency alerts, in the Common Alerting Protocol' });
  const gdacs = parseFeed('<?xml version="1.0"?><rss version="2.0" xmlns:gdacs="http://www.gdacs.org"><channel><title>GDACS</title><item><title>Red alert</title><guid>1</guid><gdacs:alertlevel>Red</gdacs:alertlevel><gdacs:country>Chile</gdacs:country></item></channel></rss>');
  assert.equal(detectType({ url: 'https://www.gdacs.org/xml/rss.xml', feed: gdacs }).reason, 'GDACS’s disaster alerts');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Alerts', 'Status', 'Blogs']);
  assert.equal(itemType('Alert')?.timed, true);
  // A start time makes an article an Event, but not an alert.
  assert.equal(contentTypeOf({ ...feed.items[0], startTime: 1 }, 'Article'), 'Event');
  assert.equal(contentTypeOf({ ...feed.items[0], startTime: 1 }, 'Alert'), null);
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['alerts_expired', 'day'], ['alerts_band', true], ['alerts_notice_severe', true], ['alerts_unread', 'open'], ['alerts_group', true]]);
});

test('4.6.1: each alert\'s severity, area, start and expiry; an update is sent as the alert it updates; a cancellation ends it; a test isn\'t added', async () => {
  const feed = parseFeed(NWS([
    nwsEntry('urn:oid:2.49.0.1.840.0.a1', {}),
    nwsEntry('urn:oid:2.49.0.1.840.0.a2', { msgType: 'Update', severity: 'Extreme', references: 'w-nws.webmaster@noaa.gov,urn:oid:2.49.0.1.840.0.a1,2026-11-06T15:15:00-05:00' }),
    nwsEntry('urn:oid:2.49.0.1.840.0.a3', { status: 'Test' }),
    nwsEntry('urn:oid:2.49.0.1.840.0.a4', { msgType: 'Cancel', expires: '2099-01-01T00:00:00Z' }),
  ]));
  await refineItems(feed.items, feed, { itemType: 'Alert', platform: null, feedType: 'Alerts' });
  const [first, update, testOne, cancel] = feed.items;
  assert.deepEqual([first.severity, first.area, first.startTime, first.endTime], ['Severe', 'Leon, FL; Wakulla, FL', Date.parse('2026-11-06T18:00:00-05:00'), Date.parse('2026-11-07T06:00:00-05:00')]);
  assert.equal(update.severity, 'Extreme');
  assert.ok(update.replaces?.includes('https://api.weather.gov/alerts/urn:oid:2.49.0.1.840.0.a1'), 'by the id the feed gives the alert it updates');
  assert.equal(testOne.leaveOut, true);
  assert.ok((cancel.endTime ?? Infinity) <= Date.now(), 'a cancellation ends it now');
  // Grouping off: each update arrives as one more alert.
  values.value = { alerts_group: false };
  const again = parseFeed(NWS([nwsEntry('b2', { msgType: 'Update', references: 'x,b1,y' })]));
  await refineItems(again.items, again, { itemType: 'Alert', platform: null, feedType: 'Alerts' });
  assert.equal(again.items[0].replaces, undefined);
  // A status page's incidents aren't read as CAP alerts.
  const incident = parseFeed(NWS([nwsEntry('c1', {})]));
  await refineItems(incident.items, incident, { itemType: 'Alert', platform: null, feedType: 'Status' });
  assert.notEqual(incident.items[0].severity, 'Severe');
  // GDACS's levels.
  const gdacs = parseFeed('<?xml version="1.0"?><rss version="2.0" xmlns:gdacs="http://www.gdacs.org"><channel><title>GDACS</title><item><title>Orange alert</title><guid>1</guid><gdacs:alertlevel>Orange</gdacs:alertlevel><gdacs:country>Chile</gdacs:country><gdacs:fromdate>Wed, 05 Nov 2026 10:00:00 GMT</gdacs:fromdate><gdacs:todate>Thu, 06 Nov 2026 10:00:00 GMT</gdacs:todate></item></channel></rss>');
  assert.deepEqual(alertOf(gdacs.items[0]), { severity: 'Severe', area: 'Chile', start: Date.parse('Wed, 05 Nov 2026 10:00:00 GMT'), end: Date.parse('Thu, 06 Nov 2026 10:00:00 GMT'), event: null, kind: null, status: null, references: [] });
  assert.equal(severityOf('moderate'), 'Moderate');
  assert.equal(severityOf('bad'), null);
});
