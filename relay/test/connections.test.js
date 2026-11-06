// Connections at the relay (0.11.2, 0.11.3): a service the owner pauses in Cloudflare
// (PAUSED_SERVICES) shows in /api/config and its route answers `paused` without asking
// anyone; your own Podcast Index key's signature goes on for that one request, outside the
// shared allowance, and is never kept; and none of Seymour's keys or secrets reaches a
// page from any route, whatever answers. The outside services are faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../src/index.js';
import { pausedServices } from '../src/paused.js';
import { forgetQuota } from '../src/youtube.js';
import { PODCAST_INDEX } from '../src/podcast-index.js';

const O = 'https://seymourfeeds.com';
const base = { ASSETS: { fetch: async () => new Response('asset 404', { status: 404 }) } };
const SAME = { 'sec-fetch-site': 'same-origin', 'x-seymour-device': 'dev1' };

/** @type {{ url: URL, headers: Headers }[]} */ let seen;
/** @type {(url: URL) => Response | undefined} */ let override;
/** @type {Map<string, Response>} */ let store;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  seen = [];
  override = () => undefined;
  store = new Map();
  forgetQuota();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone() ?? null, put: async (r, res) => { store.set(r.url, res); } } };
  globalThis.fetch = async (raw, init = {}) => {
    const url = new URL(String(raw));
    seen.push({ url, headers: new Headers(init.headers) });
    const custom = override(url);
    if (custom) return custom;
    if (url.hostname === 'api.podcastindex.org') return json({ feeds: [{ id: 1, title: 'The Plant Hour', url: 'https://plants.example/feed.xml' }] });
    if (url.hostname === 'www.googleapis.com') return json({ items: [{ id: 'UCx', snippet: { title: 'A channel' } }] });
    if (url.hostname === 'sponsor.ajay.app') return json([]);
    return new Response('<rss></rss>', { headers: { 'content-type': 'application/rss+xml' } });
  };
});

const get = (path, { env = base, headers = SAME } = {}) => worker.fetch(new Request(`${O}${path}`, { headers }), env, { waitUntil() {} });
const config = async (env) => (await get('/api/config', { env })).json();

test('PAUSED_SERVICES reads each service, why and until when; anything else is skipped', () => {
  const now = Date.UTC(2026, 10, 5, 12);
  assert.deepEqual(pausedServices({ PAUSED_SERVICES: 'youtube=down, podcastIndex=limit until 2026-11-06T08:00Z;sponsorBlock = closed' }, now), {
    youtube: { state: 'down', until: null },
    podcastIndex: { state: 'limit', until: Date.UTC(2026, 10, 6, 8) },
    sponsorBlock: { state: 'closed', until: null },
  });
  // A past end, a state that isn't one, a time that isn't one, a name that isn't one, nothing at all.
  assert.deepEqual(pausedServices({ PAUSED_SERVICES: 'youtube=down until 2026-11-01T00:00Z, deArrow=broken, tmdb=limit until soon, ../x=down, =down, youtube' }, now), {});
  assert.deepEqual(pausedServices({}, now), {});
});

test('a paused service is in /api/config, and its route answers paused without asking it', async () => {
  const env = { ...base, YOUTUBE_API_KEY: 'yt-key', PODCASTINDEX_KEY: 'pi-key', PODCASTINDEX_SECRET: 'pi-secret', PAUSED_SERVICES: 'youtube=closed, podcastIndex=down, sponsorBlock=down, deArrow=limit until 2099-01-01T00:00Z' };
  assert.deepEqual((await config(env)).paused, {
    youtube: { state: 'closed', until: null }, podcastIndex: { state: 'down', until: null },
    sponsorBlock: { state: 'down', until: null }, deArrow: { state: 'limit', until: Date.UTC(2099, 0, 1) },
  });
  for (const [path, service] of [['/api/svc/youtube/channel?handle=%40veritasium', 'youtube'], ['/api/svc/podcastIndex/search?q=plants', 'podcastIndex'],
    ['/api/svc/sponsorblock/segments?prefix=ab12', 'sponsorBlock'], ['/api/svc/dearrow/branding?prefixes=ab12', 'deArrow']]) {
    const res = await get(path, { env });
    assert.equal(res.status, 503, path);
    const body = await res.json();
    assert.equal(body.error, 'paused');
    assert.equal(body.service, service);
    assert.equal(res.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  }
  assert.equal(seen.length, 0, 'nothing was asked');
  // Still only for Seymour's pages: a pause doesn't open the route to anyone else.
  assert.equal((await get('/api/svc/youtube/channel?handle=%40veritasium', { env, headers: { origin: 'https://evil.example' } })).status, 403);
  // Nothing paused: an empty list.
  assert.deepEqual((await config(base)).paused, {});
});

test('YouTube\'s used-up day shows in /api/config as over its limit until it comes back', async () => {
  const env = { ...base, YOUTUBE_API_KEY: 'yt-key' };
  override = () => json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, 403);
  assert.equal((await get('/api/svc/youtube/videos?ids=aaaaaaaaaaa', { env })).status, 503);
  const p = (await config(env)).paused.youtube;
  assert.equal(p.state, 'limit');
  assert.ok(p.until > Date.now() && p.until - Date.now() <= 25 * 3600_000);
  // Paused by the owner says why, whatever the day's units say.
  assert.equal((await config({ ...env, PAUSED_SERVICES: 'youtube=down' })).paused.youtube.state, 'down');
});

/** Your own key's signature, worked out as the device does. */
function signed(key = 'MYOWNKEY123', secret = 'my-own-secret', at = Math.floor(Date.now() / 1000)) {
  return { 'x-seymour-auth-key': key, 'x-seymour-auth-date': String(at), 'x-seymour-auth': createHash('sha1').update(`${key}${secret}${at}`).digest('hex') };
}

test('your own Podcast Index key: its signature goes on for that one request, outside the shared allowance, and nothing of it is kept', async () => {
  const limited = [];
  const env = { ...base, LIMIT_SERVICE: { limit: async ({ key }) => { limited.push(key); return { success: false }; } }, LIMIT_DEVICE: { limit: async () => ({ success: true }) } };
  // Seymour's key isn't even set here: yours is enough.
  const own = signed();
  const res = await get('/api/svc/podcastIndex/search?q=plant%20hour', { env, headers: { ...SAME, ...own } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).feeds[0].title, 'The Plant Hour');
  const call = seen.find((s) => s.url.hostname === 'api.podcastindex.org');
  assert.equal(call.url.origin + call.url.pathname, PODCAST_INDEX.api);
  assert.equal(call.headers.get('x-auth-key'), own['x-seymour-auth-key']);
  assert.equal(call.headers.get('x-auth-date'), own['x-seymour-auth-date']);
  assert.equal(call.headers.get('authorization'), own['x-seymour-auth']);
  assert.deepEqual(limited, [], 'the shared allowance isn\'t asked');
  assert.ok(![...store.keys()].some((k) => k.includes('MYOWNKEY') || k.includes(own['x-seymour-auth'])), 'the cache is kept by the words alone');
  // Without your key, the shared allowance applies as before.
  assert.equal((await get('/api/svc/podcastIndex/search?q=other', { env: { ...env, PODCASTINDEX_KEY: 'k', PODCASTINDEX_SECRET: 's' } })).status, 429);
  // Over Seymour's limit, your key still goes through; a service that's down doesn't.
  const over = await get('/api/svc/podcastIndex/search?q=ferns', { env: { ...env, PAUSED_SERVICES: 'podcastIndex=limit' }, headers: { ...SAME, ...signed() } });
  assert.equal(over.status, 200);
  const down = await get('/api/svc/podcastIndex/search?q=ferns', { env: { ...env, PAUSED_SERVICES: 'podcastIndex=down' }, headers: { ...SAME, ...signed() } });
  assert.equal(down.status, 503);
});

test('a signature that can\'t be one, or is too old, is refused; Podcast Index refusing your key says so', async () => {
  const env = base;
  const before = seen.length;
  for (const bad of [
    { ...signed(), 'x-seymour-auth': 'not-a-hash' },
    { ...signed(), 'x-seymour-auth-key': 'has spaces in it' },
    signed('MYOWNKEY123', 'my-own-secret', Math.floor(Date.now() / 1000) - 3600),
    { 'x-seymour-auth-key': 'MYOWNKEY123' },
  ]) {
    assert.equal((await get('/api/svc/podcastIndex/search?q=plants', { env, headers: { ...SAME, ...bad } })).status, 400);
  }
  assert.equal(seen.length, before);
  override = (url) => (url.hostname === 'api.podcastindex.org' ? new Response('no', { status: 401 }) : undefined);
  const res = await get('/api/svc/podcastIndex/search?q=plants', { env, headers: { ...SAME, ...signed() } });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, 'key_rejected');
});

// Every secret the relay holds, each a distinctive value that can be looked for.
const SECRETS = {
  GOOGLE_CLIENT_SECRET: 'sec-google-1', MICROSOFT_CLIENT_SECRET: 'sec-microsoft-2', BOX_CLIENT_SECRET: 'sec-box-3',
  YOUTUBE_API_KEY: 'sec-youtube-4', PODCASTINDEX_KEY: 'sec-pikey-5', PODCASTINDEX_SECRET: 'sec-pisecret-6',
  TICKETMASTER_API_KEY: 'sec-tm-7', SEATGEEK_CLIENT_ID: 'sec-sg-8', SEATGEEK_CLIENT_SECRET: 'sec-sg-9', STACKEXCHANGE_KEY: 'sec-se-10',
  MARGINALIA_API_KEY: 'sec-marg-11', TMDB_READ_TOKEN: 'sec-tmdb-12', IGDB_CLIENT_ID: 'sec-igdb-13', IGDB_CLIENT_SECRET: 'sec-igdb-14',
};

test('none of Seymour\'s keys or secrets reaches a page, from any route, whatever answers', async () => {
  const env = { ...base, ...SECRETS, GOOGLE_CLIENT_ID: 'gid', MICROSOFT_CLIENT_ID: 'mid', BOX_CLIENT_ID: 'bid', DROPBOX_APP_KEY: 'dbx' };
  // The services answer with the key in their words, as an error page might.
  const echo = (url) => json({ error: { message: `bad key ${url.searchParams.get('key') ?? ''}` }, echoed: url.href }, 400);
  const paths = [
    '/api/config', '/api/health', '/api/nothing',
    '/api/svc/youtube/channel?handle=%40veritasium', '/api/svc/youtube/list?playlist=UUabcdefghijkl', '/api/svc/youtube/videos?ids=aaaaaaaaaaa',
    '/api/svc/podcastIndex/search?q=plants', '/api/svc/sponsorblock/segments?prefix=ab12', '/api/svc/dearrow/branding?prefixes=ab12',
    `/api/fetch?url=${encodeURIComponent('https://feeds.example.com/rss')}`,
  ];
  const look = async (res, what) => {
    const text = `${await res.text()} ${[...res.headers].map((h) => h.join(': ')).join(' ')}`;
    for (const [name, value] of Object.entries(SECRETS)) assert.ok(!text.includes(value), `${what} carries ${name}`);
  };
  // A service failing with the key in its error (a feed's site can't know Seymour's keys).
  const fails = (url) => { if (url.hostname !== 'feeds.example.com') throw new Error(`no connection with ${url.searchParams.get('key') ?? ''}`); return undefined; };
  for (const answer of [() => undefined, echo, fails]) {
    override = answer;
    forgetQuota();
    for (const path of paths) await look(await get(path, { env }), path);
    // The sign-in helper passes back only the tokens.
    override = () => json({ access_token: 'a', client_secret: SECRETS.GOOGLE_CLIENT_SECRET, error_description: SECRETS.GOOGLE_CLIENT_SECRET });
    const token = await worker.fetch(new Request(`${O}/api/auth/token`, { method: 'POST', headers: { origin: O, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'google', grant_type: 'refresh_token', refresh_token: 'r' }) }), env, {});
    const text = await token.text();
    assert.equal(JSON.parse(text).access_token, 'a');
    assert.ok(!text.includes(SECRETS.GOOGLE_CLIENT_SECRET), 'a provider repeating the secret doesn\'t pass it on');
  }
  // Nothing kept in the cache names a key either.
  assert.ok(![...store.keys()].some((k) => Object.values(SECRETS).some((v) => k.includes(v))));
});
