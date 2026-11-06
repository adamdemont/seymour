// The Status pages module with the core and the Alerts module it relies on
// (docs/modules/5.5-status.md): detection by a status page's address or its incidents'
// updates (5.5), and each incident's state, when it was resolved, what it affects, and how
// its updates arrive, grouped or each its own (5.5.1).

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, refineItems } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import alerts from '../4.6-alerts/module.js';
import status from './module.js';
import settings from './settings.js';
import { stateOf, isResolved, isMaintenance, affectedOf, newestUpdateAt } from './incident.js';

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

resetModules();
registerModule(blogs);
registerModule(alerts);
registerModule(status);
setCatalog('en-US', { ...en, ...moduleWords() });
beforeEach(() => { values.value = {}; });

// Atlassian Statuspage's history.rss: an incident's updates in its description, newest first.
const update = (/** @type {string} */ state, /** @type {string} */ when, /** @type {string} */ text) => `&lt;p&gt;&lt;small&gt;${when.replace(/(\w+) (\d+), (\d+:\d+)/, "$1 &lt;var data-var='date'&gt; $2&lt;/var&gt;, &lt;var data-var='time'&gt;$3&lt;/var&gt;")} UTC&lt;/small&gt;&lt;br&gt;&lt;strong&gt;${state}&lt;/strong&gt; - ${text}&lt;/p&gt;`;
const HISTORY = (/** @type {string[]} */ items) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Garden Status - Incident History</title><link>https://status.garden.example</link><description>Statuspage</description>${items.join('')}</channel></rss>`;
const incident = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string[]} */ updates) => `<item><title>${title}</title><description>${updates.join('')}</description><pubDate>Thu, 05 Nov 2026 14:00:00 +0000</pubDate><link>https://status.garden.example/incidents/${id}</link><guid>https://status.garden.example/incidents/${id}</guid></item>`;
const OPEN = incident('abc', 'Slow watering', [update('Investigating', 'Nov 5, 14:05', 'We are looking into slow watering. This incident affected: Sprinklers and Hoses.')]);
const RESOLVED = incident('def', 'Hoses down', [update('Resolved', 'Nov 5, 16:30', 'This incident has been resolved.'), update('Identified', 'Nov 5, 15:00', 'A kinked hose.'), update('Investigating', 'Nov 5, 14:40', 'Looking.')]);
const MAINTENANCE = incident('ghi', 'Scheduled maintenance of the greenhouse', [update('Scheduled', 'Nov 9, 02:00', 'Planned work.')]);

test('5.5: a status page\'s incident history is Status by its address, or by its items\' updates; its items are Alerts', () => {
  const feed = parseFeed(HISTORY([OPEN, RESOLVED]));
  assert.deepEqual(detectType({ url: 'https://status.garden.example/history.rss', feed }), { type: 'Status', itemType: 'Alert', reason: 'status.garden.example’s status page' });
  assert.equal(detectType({ url: 'https://garden.example/somewhere.xml', feed }).reason, 'Incidents’ updates in 2 of 2 items');
  assert.equal(detectType({ url: 'https://blog.example/feed', feed: parseFeed('<?xml version="1.0"?><rss version="2.0"><channel><title>B</title><item><title>a</title><guid>1</guid><description>Hi</description></item><item><title>b</title><guid>2</guid><description>Yo</description></item></channel></rss>') }).type, 'Blogs');
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['status_open_first', true], ['status_resolved', 'week'], ['status_updates', 'grouped'], ['status_notice', false], ['status_maintenance', 'show']]);
});

test('5.5.1: each incident\'s state, when it was resolved and what it affects; grouped, it\'s updated as its page adds to it; maintenance hidden when asked', async () => {
  const feed = parseFeed(HISTORY([OPEN, RESOLVED, MAINTENANCE]));
  await refineItems(feed.items, feed, { itemType: 'Alert', platform: null, feedType: 'Status' });
  const [open, resolved, maintenance] = feed.items;
  assert.deepEqual([open.endTime, open.area, open.refresh, open.severity], [null, 'Sprinklers and Hoses', true, null]);
  assert.equal(open.startTime, Date.parse('Thu, 05 Nov 2026 14:00:00 +0000'));
  assert.equal(resolved.endTime, Date.UTC(2026, 10, 5, 16, 30), 'when its newest update resolved it');
  assert.equal(maintenance.leaveOut, undefined, 'shown by default');
  values.value = { status_maintenance: 'hide', status_updates: 'each' };
  const again = parseFeed(HISTORY([OPEN, MAINTENANCE]));
  await refineItems(again.items, again, { itemType: 'Alert', platform: null, feedType: 'Status' });
  assert.equal(again.items[1].leaveOut, true);
  assert.match(again.items[0].externalId, /^https:\/\/status\.garden\.example\/incidents\/abc#investigating\d+$/, 'each update an item of its own');
  assert.equal(again.items[0].refresh, undefined);
  // An agency's alerts aren't read as incidents.
  const cap = parseFeed(HISTORY([OPEN]));
  await refineItems(cap.items, cap, { itemType: 'Alert', platform: null, feedType: 'Alerts' });
  assert.equal(cap.items[0].refresh, undefined);
  // The pieces.
  assert.equal(stateOf('<p><strong>Monitoring</strong> - A fix is out.</p>'), 'Monitoring');
  assert.equal(isResolved('Postmortem'), true);
  assert.equal(isResolved('Monitoring'), false);
  assert.equal(isMaintenance('In progress', 'Database upgrade', '<strong>In progress</strong> x <strong>Scheduled</strong> y'), true);
  assert.equal(isMaintenance('Investigating', 'Outage', '<strong>Investigating</strong>'), false);
  assert.equal(affectedOf('<p>Done.</p><p>This incident affected: API.</p>'), 'API');
  assert.equal(newestUpdateAt('<small>Jan 2, 03:04 UTC</small>', Date.UTC(2027, 0, 5)), Date.UTC(2027, 0, 2, 3, 4));
  assert.equal(newestUpdateAt('<small>Dec 30, 23:00 UTC</small>', Date.UTC(2027, 0, 5)), Date.UTC(2026, 11, 30, 23, 0), 'last year, not the coming December');
});
