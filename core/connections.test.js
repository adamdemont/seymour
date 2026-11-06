// v0.5's settings on the page's side, in Node:
//   0.11.1  each outside service in use, on or off, with a test
//   0.11.3  a service Seymour's server pauses is paused here, and over its limit your own key carries on
//   0.14.2  every fix in the log catalog opens a real screen or runs here (a walk of the catalog)
//   0.14.3  the Logs settings reach the logbook's purge, and housekeeping runs every day
//   0.10.4  Use recommended settings and Reset to defaults take away the right values
//   0.4.20  oEmbed knows the sites it asks, and reads only their words

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../db/node-loader.js';
import { registerModule, resetModules, modulesOff, offFrom } from './modules.js';
import { setCatalog } from './catalog.js';
import { match } from './router.js';
import { CATALOG } from '../db/log-catalog.js';
import en from '../app/catalog/en.js';
import blogs from '../modules/1.1-blogs/module.js';
import podcasts from '../modules/3.5-podcasts/module.js';
import video from '../modules/3.10-video/module.js';

const { values } = await import('./settings.js');
const { relayInfo } = await import('./relay-config.js');
const { connections, pausedNow, switchedOn, imageProxyOn, serviceState, masked, CORE_CONNECTIONS } = await import('./services.js');
const { FIX_ROUTES, FIX_RUNS, FIX_WAITING, canFix } = await import('./fixes.js');
const { runnable } = await import('./fix-actions.js');
const { overridesIn, isDefault, SCOPES } = await import('./defaults.js');
const { nextRunIn, logKeeping, HOUSEKEEPING } = await import('./housekeeping.js');
const { oembedAddress, fromOembed } = await import('./oembed.js');
const { moduleWords } = await import('./modules.js');

resetModules();
for (const m of [blogs, podcasts, video]) registerModule(m);
setCatalog('en-US', { ...en, ...moduleWords() });

// What the relay answers, and the settings, are set by each test.
globalThis.fetch = /** @type {any} */ (async () => new Response(JSON.stringify(relayInfo.value), { headers: { 'content-type': 'application/json' } }));
beforeEach(() => { values.value = {}; relayInfo.value = { youtube: { ready: true }, podcastIndex: { ready: false }, paused: {} }; modulesOff.value = offFrom([]); });

test('0.11.1: the services in use are the core\'s and those of the modules that are on, each with a switch, words and a test', () => {
  assert.deepEqual(connections().map((c) => c.id), ['imageProxy', 'oembed', 'applePodcasts', 'podcastIndex', 'youtube', 'sponsorBlock', 'deArrow', 'youtubeAccount']);
  for (const c of connections()) {
    assert.ok(c.name() && !c.name().includes('.') && c.about(), `${c.id} has words`);
    if (c.soon) { assert.ok(c.soon(), 'not yet available, and why'); assert.equal(c.test, undefined); continue; }
    assert.ok(c.setting && c.test, `${c.id} switches and tests`);
  }
  assert.deepEqual(connections().filter((c) => c.ownKey).map((c) => [c.id, !!c.ownKey?.secret]), [['podcastIndex', true], ['youtube', false]]);
  assert.deepEqual(CORE_CONNECTIONS.map((c) => c.setting), ['image_proxy', 'oembed']);
  // A switch turned off is off.
  values.value = { youtube_data: false, image_proxy: false };
  assert.equal(switchedOn('youtube'), false);
  assert.equal(switchedOn('deArrow'), true);
  assert.equal(imageProxyOn(), false);
});

test('0.11.3: a service the relay marks down, closed or over its limit is paused, until the time it gives', async () => {
  relayInfo.value = { youtube: { ready: true }, paused: { youtube: { state: 'down', until: null }, sponsorBlock: { state: 'limit', until: Date.now() + 3600_000 }, deArrow: { state: 'closed', until: Date.now() - 1 }, imageProxy: { state: 'nonsense' } } };
  assert.deepEqual(pausedNow('youtube'), { state: 'down', until: null });
  assert.equal(pausedNow('sponsorBlock')?.state, 'limit');
  assert.equal(pausedNow('deArrow'), null, 'its time has passed');
  assert.equal(pausedNow('imageProxy'), null, 'a state that isn\'t one');
  assert.equal(await serviceState('youtube'), 'paused');
  assert.equal(await serviceState('sponsorBlock'), 'paused', 'over its limit, with no key of your own to take over');
  assert.equal(await serviceState('deArrow'), 'ok');
  relayInfo.value = { paused: { imageProxy: { state: 'down', until: null } } };
  assert.equal(imageProxyOn(), false, 'images load from their sites while the proxy is paused');
  // Off beats paused; a keyed service without Seymour's key or yours isn't set up.
  values.value = { youtube_data: false };
  assert.equal(await serviceState('youtube'), 'off');
  relayInfo.value = { podcastIndex: { ready: false }, paused: {} };
  assert.equal(await serviceState('podcastIndex'), 'notSetUp');
  assert.equal(await serviceState('applePodcasts'), 'ok');
});

test('0.11.2: a key is only ever shown by its last four characters', () => {
  assert.equal(masked('AIzaSyExampleKeyab12'), '••••••••ab12');
  assert.ok(!masked('secret-value-1234').includes('secret'));
});

test('0.14.2: every fix in the log catalog opens a screen there is, or runs here, or waits for a feature named', () => {
  const actions = new Set(Object.values(CATALOG).flatMap((e) => (e.fixes ?? []).map(([a]) => a)));
  const unaccounted = [...actions].filter((a) => !(a in FIX_ROUTES) && !FIX_RUNS.includes(a) && !(a in FIX_WAITING));
  assert.deepEqual(unaccounted, []);
  assert.deepEqual(Object.keys(FIX_ROUTES).filter((a) => FIX_RUNS.includes(a)), [], 'each one way');
  assert.deepEqual(new Set(runnable()), new Set(FIX_RUNS), 'every fix that runs has its handler');
  for (const a of Object.keys(FIX_WAITING)) assert.equal(canFix(a), false, `${a} shows no button yet`);
  // Every problem's routes, for a problem about something and about nothing, open a real screen.
  for (const [code, entry] of Object.entries(CATALOG)) {
    for (const [action] of entry.fixes ?? []) {
      if (!(action in FIX_ROUTES)) continue;
      for (const p of [{ code, subject: `${entry.subject}:abc`, feedKey: entry.subject === 'feed' ? 'feed-1' : null, feedName: 'Field Notes', params: JSON.stringify({ site: 'example.com', kind: 'tag' }) }, { code }]) {
        const to = new URL(FIX_ROUTES[action](p), 'https://seymourfeeds.com');
        assert.notEqual(match(to.pathname).screen, 'notFound', `${code} → ${action} → ${to.pathname}`);
      }
    }
  }
  // Pointed at the right thing.
  assert.equal(FIX_ROUTES['find-address']({ code: 'feed.gone', feedKey: 'k1' }), '/feeds/k1?find=1');
  assert.equal(FIX_ROUTES['edit-rule']({ code: 'rule.broken', subject: 'rule:r9' }), '/organize/rules/r9');
  assert.equal(FIX_ROUTES['add-key']({ code: 'connection.shared-limit', subject: 'connection:youtube' }), '/settings/connections#youtube');
  assert.equal(FIX_ROUTES['feed-settings']({ code: 'item.full-text-failed', subject: 'site:example.com', params: '{"site":"example.com"}' }), '/feeds?q=example.com');
  assert.equal(FIX_ROUTES.install({ code: 'storage.not-protected' }), '/setup/install');
});

test('0.14.3: the Logs settings reach the purge; housekeeping runs a few seconds after opening, then every day', () => {
  assert.deepEqual(logKeeping(), { keepDays: null, keepRequestDays: 7 }, 'the defaults: entries forever, request details a week');
  values.value = { log_retention_days: 30, log_request_days: 3 };
  assert.deepEqual(logKeeping(), { keepDays: 30, keepRequestDays: 3 });
  values.value = { log_retention_days: '1', log_request_days: 99 };
  assert.deepEqual(logKeeping(), { keepDays: 1, keepRequestDays: 30 }, 'within 1 to 30 days');
  const day = HOUSEKEEPING.everyMs;
  assert.equal(day, 86_400_000);
  const now = 10 * day;
  assert.equal(nextRunIn(0, now), HOUSEKEEPING.firstAfterMs, 'never run: soon after opening');
  assert.equal(nextRunIn(now - 2 * day, now), HOUSEKEEPING.firstAfterMs, 'overdue: soon after opening');
  assert.equal(nextRunIn(now, now), day, 'just run: a day later');
  assert.equal(nextRunIn(now - day / 4, now), (3 * day) / 4);
});

test('0.10.4: Use recommended settings takes back what the screens show; Reset to defaults takes back everything but the app\'s own records', () => {
  const rows = [
    { key: 'theme', value: '"paper"', device: 1 },             // Appearance, this device's
    { key: 'mark_read_on_open', value: 'false', device: 0 },    // Reading, synced
    { key: 'feed_fetch_interval_minutes', value: '60', device: 0 }, // the default already
    { key: 'columns', value: '{"feed":false}', device: 0 },     // how you've arranged things
    { key: 'modules_off', value: '["3.10"]', device: 0 },       // a module switched off
    { key: 'setup_done', value: 'true', device: 1 },            // the app's own record
    { key: 'oembed', value: 'null', device: 0 },                // already reset
    { key: 'log_level', value: '"Error"', device: 1 },
    { key: 'mark_read_on_open', value: 'true', device: 1 },     // a stray row where it doesn't live
  ];
  assert.deepEqual(overridesIn('recommended', rows).map((o) => [o.key, o.device]), [['theme', true], ['mark_read_on_open', false], ['log_level', true]]);
  assert.deepEqual(overridesIn('defaults', rows).map((o) => o.key), ['theme', 'mark_read_on_open', 'columns', 'modules_off', 'log_level']);
  assert.ok(isDefault(/** @type {any} */ ({ type: 'choice', fallback: 60 }), '60'));
  assert.ok(!isDefault(/** @type {any} */ ({ type: 'json', fallback: [] }), ['3.5']));
  assert.ok(SCOPES.defaults(/** @type {any} */ ({ hidden: true })) && !SCOPES.recommended(/** @type {any} */ ({ hidden: true })));
});

test('0.4.20: oEmbed asks only the sites it knows, for JSON, and keeps only their words and picture', () => {
  assert.equal(oembedAddress('https://www.youtube.com/watch?v=jNQXAC9IVRw'), `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=jNQXAC9IVRw')}`);
  assert.match(oembedAddress('https://vimeo.com/76979871') ?? '', /^https:\/\/vimeo\.com\/api\/oembed\.json\?/);
  assert.match(oembedAddress('https://soundcloud.com/artist/track') ?? '', /^https:\/\/soundcloud\.com\/oembed\?/);
  assert.match(oembedAddress('https://open.spotify.com/episode/abc') ?? '', /^https:\/\/open\.spotify\.com\/oembed\?/);
  assert.equal(oembedAddress('https://example.com/article'), null);
  assert.deepEqual(fromOembed({ title: '  Me at  the zoo ', author_name: 'jawed', thumbnail_url: 'https://i.ytimg.com/vi/x/hqdefault.jpg', provider_name: 'YouTube', html: '<iframe src="https://evil.example"></iframe>' }),
    { title: 'Me at the zoo', author: 'jawed', image: 'https://i.ytimg.com/vi/x/hqdefault.jpg', site: 'YouTube' });
  assert.equal(fromOembed({ title: 'x', thumbnail_url: 'javascript:alert(1)' })?.image, null);
  assert.equal(fromOembed({ html: '<b>no title</b>' }), null);
});
