// Google Drive, Dropbox, OneDrive and Box (sync/cloud/), each against an imitation of its
// API (sync/cloud/fakes.js), with the sign-in's real token handling (signin.js) and the
// library worker's own operations (workers/library-ops.js): two devices sync through
// each, large files go up in pieces and carry on after failures, and every way the
// providers misbehave ends as slice 1's folder does: retried, waited out, or a problem
// in the Logs with its fix.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeClouds, memoryStore } from './fakes.js';
import { cloudPlace } from './places.js';
import { tokensFor, saveSignIn, signInFor, KINDS, CLOUDS } from './signin.js';
import { TIMING, requester, SignedOut } from './http.js';
import { FolderError } from '../folder.js';
import { SIZES as GOOGLE } from './google.js';
import { SIZES as DROPBOX } from './dropbox.js';
import { SIZES as ONEDRIVE } from './onedrive.js';
import { SIZES as BOX } from './box.js';
import { writeInPieces } from '../folder.js';
import { syncDevice, source, item } from '../testing.js';
import { totalsMismatches } from '../../db/testing.js';
import { render } from '../../db/log-catalog.js';

const ORIGIN = 'https://seymourfeeds.com';
const KiB = 1024;
const MiB = 1024 * KiB;

// Waits are instant here, and remembered, so a test can check how long it was asked to wait.
const waited = [];
TIMING.sleep = async (ms) => { waited.push(ms); };

// Small uploads, so large files go up in many pieces: 256 KiB for Drive and Dropbox, 320
// KiB for OneDrive, whose chunks must be multiples of that; Box chooses its part size,
// and the fake says 256 KiB.
Object.assign(GOOGLE, { SIMPLE_MAX: 256 * KiB, CHUNK: 256 * KiB });
Object.assign(DROPBOX, { SINGLE_MAX: 256 * KiB, CHUNK: 256 * KiB });
Object.assign(ONEDRIVE, { SIMPLE_MAX: 320 * KiB, CHUNK: 320 * KiB });
Object.assign(BOX, { CHUNKED_MIN: 600 * KiB });

/** Where each fake takes the pieces of a large upload. */
const PIECE = {
  google: (r) => r.method === 'PUT' && r.url.searchParams.has('upload_id') && !/\*/.test(r.headers.get('content-range')),
  dropbox: (r) => r.url.pathname === '/2/files/upload_session/append_v2',
  microsoft: (r) => r.method === 'PUT' && r.url.hostname === 'upload.onedrive.test',
  box: (r) => r.method === 'PUT' && r.url.pathname.startsWith('/api/2.0/files/upload_sessions/'),
};
/** Any request to the provider's own API. */
const API = {
  google: (r) => r.url.pathname.startsWith('/drive/'),
  dropbox: (r) => r.url.hostname === 'api.dropboxapi.com' && r.url.pathname !== '/oauth2/token',
  microsoft: (r) => r.url.hostname === 'graph.microsoft.com',
  box: (r) => r.url.hostname === 'api.box.com' && r.url.pathname !== '/oauth2/token',
};
/** True for the nth request that matches (1 is the first). */
const nth = (match, n) => { let seen = 0; return (r) => match(r) && (seen += 1) === n; };

/** A file of `size` bytes as `piece`-byte pieces, one at a time, the way a snapshot comes. */
async function* pieces(size, seed, piece = MiB) {
  for (let at = 0; at < size; at += piece) {
    const p = new Uint8Array(Math.min(piece, size - at));
    for (let i = 0; i < p.length; i += 1) p[i] = (at + i) * 31 + seed;
    yield p;
  }
}
const whole = async (gen) => {
  const parts = [];
  for await (const p of gen) parts.push(p);
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** Devices signed in to one account of a provider, as /connect/done leaves them. */
async function signedIn(f, kind, count = 2) {
  const out = [];
  for (let n = 0; n < count; n += 1) {
    const store = memoryStore();
    const env = { origin: ORIGIN, store: async () => store, fetch: f.fetch, locks: null };
    const t = f.server.tokens(kind);
    await saveSignIn('default', { kind, clientId: 'client', account: null, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + 3600_000, scope: t.scope ?? '', connected_at: Date.now() }, env);
    const d = await syncDevice(n);
    Object.assign(d, { store, env, place: cloudPlace(kind, tokensFor('default', env)) });
    const r = await d.ops.syncConnect(d.place, { provider: CLOUDS[kind].label, deviceName: `Device ${n}` });
    assert.equal(r.connected, true, JSON.stringify(r.error));
    out.push(d);
  }
  return out;
}

function same(a, b) {
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  for (const d of [a, b]) assert.deepEqual(totalsMismatches(d.db), []);
}

const opened = (d) => d.problems().map((p) => render(p.code, JSON.parse(p.params)));

async function withFakes(fn) {
  const real = globalThis.fetch;
  const f = fakeClouds(ORIGIN);
  Object.assign(f.box, { chunkedMin: BOX.CHUNKED_MIN, partSize: 256 * KiB });
  globalThis.fetch = f.fetch;
  try { await fn(f); } finally { globalThis.fetch = real; }
}

for (const kind of KINDS) {
  const label = CLOUDS[kind].label;

  test(`${label}: two devices sync through it; large files go up in pieces and carry on after failures; late listings and files on their way wait`, () => withFakes(async (f) => {
    const cloud = f[kind];
    const probe = cloudPlace(kind, { get: async () => [...cloud.tokens][0] });
    assert.deepEqual(await probe.account(), { name: 'Test Person', email: 'test@example.com' });
    assert.deepEqual(await probe.listLibraries(), []);

    const [a, b] = await signedIn(f, kind);
    assert.deepEqual((await probe.listLibraries()).map((l) => l.name), ['Personal']);
    a.put('Sources', 'F', source('https://x.example/feed'));
    for (let i = 0; i < 20; i += 1) a.put('Items', `I${i}`, item('F', i));
    assert.equal((await a.ops.sync(a.place)).sent, 21);
    assert.equal((await b.ops.sync(b.place)).received, 21);
    b.set('Items', 'I3', { ReadAt: 5 });
    assert.equal((await b.ops.sync(b.place)).sent, 1);
    assert.equal((await a.ops.sync(a.place)).received, 1);
    same(a, b);

    // A file listed late: device b doesn't see it until the listing catches up.
    cloud.lag = 2;
    a.set('Items', 'I4', { FavoritedAt: 7 });
    await a.ops.sync(a.place);
    assert.equal((await b.ops.sync(b.place)).received, 0);
    cloud.time += 2;
    assert.equal((await b.ops.sync(b.place)).received, 1);
    cloud.lag = 0;
    // A file still on its way (empty for now) is passed over, as the folder's are.
    cloud.putFile('Personal/logs/cccccccccccc-0000000001-0000000001.seylog', new Uint8Array(0));
    const r = await b.ops.sync(b.place);
    assert.equal(r.error, null);
    assert.equal(r.received, 0);
    assert.ok(!(await b.place.library('Personal').list()).some((x) => x.path.startsWith('logs/cccccccccccc')));
    same(a, b);

    // A large file, 3 MiB in 1 MiB pieces that come one at a time: one piece's answer is
    // lost after it arrived, another is refused as busy, and the upload carries on.
    const lib = a.place.library('Personal');
    const size = 3 * MiB + 123;
    cloud.trouble(nth(PIECE[kind], 3), 'lost').trouble(nth(PIECE[kind], 6), 'busy');
    await writeInPieces(lib, 'snapshots/test.seysnap', pieces(size, 1), size);
    assert.deepEqual(await b.place.library('Personal').read('snapshots/test.seysnap'), await whole(pieces(size, 1)));
    assert.ok(cloud.troubles.every((t) => t.times === 0), 'both troubles happened');
    // Written again, it's replaced; made with ifAbsent, it's refused.
    await lib.writePieces?.('snapshots/test.seysnap', pieces(size, 2), size);
    assert.deepEqual(await lib.read('snapshots/test.seysnap'), await whole(pieces(size, 2)));
    await assert.rejects(lib.writePieces?.('snapshots/test.seysnap', pieces(size, 3), size, { ifAbsent: true }), { name: 'Conflict' });
    await assert.rejects(lib.write('library.json', new Uint8Array([1]), { ifAbsent: true }), { name: 'Conflict' });
    // Gone, and gone again.
    await lib.remove('snapshots/test.seysnap');
    await lib.remove('snapshots/test.seysnap');
    await assert.rejects(lib.read('snapshots/test.seysnap'), { name: 'FolderError', status: 404 });

    // And after all that the two devices still agree.
    b.del('Items', 'I9');
    await b.ops.sync(b.place);
    await a.ops.sync(a.place);
    same(a, b);
    assert.deepEqual([...a.problems(), ...b.problems()], []);
    a.close(); b.close();
  }));

  test(`${label}: a snapshot goes up through its upload in pieces, carrying on after failures, and a new device starts from it`, () => withFakes(async (f) => {
    const cloud = f[kind];
    const [a, , c] = await signedIn(f, kind, 3);
    a.put('Sources', 'F', source('https://x.example/feed'));
    // Words that don't compress away, so the snapshot is several of the upload's chunks.
    const words = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(4500))));
    for (let i = 0; i < 300; i += 1) a.put('Items', `I${i}`, item('F', i, { 'ItemBodies.Content': `<p>${words()}</p>` }));
    await a.ops.sync(a.place);
    cloud.trouble(nth(PIECE[kind], 2), 'lost').trouble(nth(PIECE[kind], 3), 'busy');
    const made = await a.ops.syncer.writeSnapshot();
    assert.ok(made.size > MiB, `${made.size} bytes`);
    assert.ok(cloud.troubles.every((t) => t.times === 0), 'both troubles happened');
    a.set('Items', 'I1', { ReadAt: 3 });
    await a.ops.sync(a.place);
    const r = await c.ops.sync(c.place);
    assert.equal(r.error, null);
    assert.equal(r.loaded, true);
    assert.equal(r.received, 1, 'only the change after the snapshot');
    same(a, c);
    for (const d of [a, c]) d.close();
  }));

  test(`${label}: a refused token is refreshed once, a rate limit waits as asked, a busy provider is tried again; full storage and an ended sign-in are problems until fixed`, () => withFakes(async (f) => {
    const cloud = f[kind];
    const [a] = await signedIn(f, kind, 1);
    a.put('Sources', 'F', source('https://x.example/feed'));

    // 401: the token is refused (it ran out early), so it's refreshed and the sync goes on.
    const before = (await a.store.get('sync:default')).access_token;
    cloud.tokens.delete(before);
    let r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    assert.equal(r.sent, 1);
    assert.equal(f.server.refreshes, 1);
    assert.notEqual((await a.store.get('sync:default')).access_token, before);

    // 429 with Retry-After: waits that long, then carries on.
    waited.length = 0;
    cloud.trouble(API[kind], 'rate', { seconds: 7 });
    a.set('Sources', 'F', { Name: 'One' });
    r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    assert.ok(waited.includes(7000), `waited ${waited}`);
    // 5xx twice: tried again after a backoff (how it grows is checked below, on its own).
    waited.length = 0;
    cloud.trouble(API[kind], 'busy', { times: 2 });
    a.set('Sources', 'F', { Name: 'Two' });
    r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    assert.equal(waited.length, 2);
    assert.ok(waited.every((ms) => ms >= TIMING.base), `waited ${waited}`);
    // A connection that drops: tried again too.
    cloud.trouble(API[kind], 'network');
    assert.equal((await a.ops.sync(a.place)).error, null);

    // Full: the change waits on this device, and the Logs say so until there's room.
    cloud.full = true;
    a.set('Sources', 'F', { Name: 'Three' });
    r = await a.ops.sync(a.place);
    assert.equal(r.error.code, 'full');
    assert.equal(a.outbox(), 1);
    assert.deepEqual(opened(a), [`Your ${label} is full, so changes can't be saved there`]);
    cloud.full = false;
    r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    assert.equal(a.outbox(), 0);
    assert.deepEqual(opened(a), []);

    // The sign-in ends at the provider: the refresh is refused, the change waits, and the
    // Logs show sync.signed-out with Reconnect. Which provider and account stay.
    f.server.revokeAll(kind);
    a.set('Sources', 'F', { Name: 'Four' });
    r = await a.ops.sync(a.place);
    assert.equal(r.error.code, 'permission');
    assert.equal(a.outbox(), 1);
    assert.deepEqual(opened(a), [`Seymour can't reach your ${label} any more: access has expired`]);
    assert.equal(a.problems()[0].code, 'sync.signed-out');
    assert.deepEqual(await signInFor('default', a.env), { kind, account: null, connectedAt: (await a.store.get('sync:default')).connected_at, signedOut: true });
    assert.equal((await a.store.get('sync:default')).refresh_token, null);
    // Reconnecting (signing in again) sends it.
    const t = f.server.tokens(kind);
    await saveSignIn('default', { ...(await a.store.get('sync:default')), access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + 3600_000 }, a.env);
    r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    assert.equal(r.sent, 1);
    assert.deepEqual(opened(a), []);
    a.close();
  }));
}

test('Google Drive: a rate limit spelled as 403 is waited out; two devices making the Seymour folder at once keep the older one', () => withFakes(async (f) => {
  const [a] = await signedIn(f, 'google', 1);
  waited.length = 0;
  let n = 0;
  const realFetch = f.google.fetch.bind(f.google);
  f.google.fetch = async (url, init) => (n++ === 0 ? new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'userRateLimitExceeded' }] } }), { status: 403 }) : realFetch(url, init));
  a.put('Sources', 'F', source('https://x.example/feed'));
  assert.equal((await a.ops.sync(a.place)).error, null);
  assert.equal(waited.length, 1);
  f.google.fetch = realFetch;
  a.close();

  // A second Seymour folder, made at the same moment by another device: everyone settles on the older.
  const g = new (await import('./fakes.js')).FakeGoogleDrive();
  const place = cloudPlace('google', { get: async () => 'token-1' });
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => g.fetch(url, init);
  try {
    const older = g.add({ name: 'Seymour', mimeType: 'application/vnd.google-apps.folder', parents: ['root'], appProperties: { seymour: 'root' } });
    assert.equal(await place.root(), older);
    const fresh = cloudPlace('google', { get: async () => 'token-1' });
    g.add({ name: 'Seymour', mimeType: 'application/vnd.google-apps.folder', parents: ['root'], appProperties: { seymour: 'root' } });
    assert.equal(await fresh.root(), older);
  } finally { globalThis.fetch = real; }
}));

test('Box: a file uploaded a moment ago is waited for, and a commit Box is still putting together is tried again', () => withFakes(async (f) => {
  const [a, b] = await signedIn(f, 'box');
  a.put('Sources', 'F', source('https://x.example/feed'));
  await a.ops.sync(a.place);
  const log = f.box.file(`Personal/logs/${a.id}-0000000001-0000000001.seylog`);
  f.box.notReady.add(log.id);
  waited.length = 0;
  assert.equal((await b.ops.sync(b.place)).received, 1);
  assert.ok(waited.includes(1000));
  f.box.commitWaits = 2;
  const size = MiB;
  await b.place.library('Personal').writePieces?.('snapshots/s.seysnap', pieces(size, 4, 300 * KiB), size);
  assert.deepEqual(await a.place.library('Personal').read('snapshots/s.seysnap'), await whole(pieces(size, 4)));
  a.close(); b.close();
}));

test('requests: backoff doubles, Retry-After is obeyed unless it asks too much, a refused token is refreshed once, and failures become the folder\'s errors', async () => {
  const real = globalThis.fetch;
  const answers = [];
  globalThis.fetch = async () => { const a = answers.shift(); if (a instanceof Error) throw a; return a; };
  const forced = [];
  const request = requester({ label: 'Test', tokens: { get: async ({ force = false } = {}) => { forced.push(force); return force ? 'new' : 'old'; } }, classify: (status, text) => (/quota/.test(text) ? 'full' : /slow/.test(text) ? 'retry' : null) });
  const res = (status, body = '', headers = {}) => new Response(body || null, { status, headers });
  try {
    waited.length = 0;
    answers.push(res(503), res(502), res(200, 'ok'));
    assert.equal(await (await request('https://x.test/')).text(), 'ok');
    assert.equal(waited.length, 2);
    assert.ok(waited[0] >= TIMING.base && waited[0] < TIMING.base * 1.6 && waited[1] >= TIMING.base * 2 && waited[1] < TIMING.base * 2.6, `waited ${waited}`);

    waited.length = 0;
    answers.push(res(429, '', { 'retry-after': '7' }), res(403, 'slow down'), new TypeError('fetch failed'), res(200));
    assert.equal((await request('https://x.test/')).status, 200);
    assert.equal(waited[0], 7000);
    assert.equal(waited.length, 3);

    // Asked to wait longer than a minute: this sync ends, the next one tries again.
    waited.length = 0;
    answers.push(res(429, '', { 'retry-after': '300' }));
    await assert.rejects(request('https://x.test/'), (e) => e instanceof FolderError && e.status === 503 && e.code === 'rate-limited');
    assert.deepEqual(waited, []);
    // Busy every time: given up after the retries.
    answers.push(...Array.from({ length: TIMING.retries + 1 }, () => res(503)));
    await assert.rejects(request('https://x.test/'), (e) => e instanceof FolderError && e.status === 503 && e.code === 'busy');

    // 401: refreshed once; refused again, the sign-in has ended.
    forced.length = 0;
    answers.push(res(401), res(200));
    assert.equal((await request('https://x.test/')).status, 200);
    assert.deepEqual(forced, [false, true]);
    answers.push(res(401), res(401));
    await assert.rejects(request('https://x.test/'), SignedOut);
    // Upload addresses carry their own permission: no token, and a 401 is just a failure.
    forced.length = 0;
    answers.push(res(401));
    await assert.rejects(request('https://x.test/', {}, { auth: false }), FolderError);
    assert.deepEqual(forced, []);

    answers.push(res(403, 'quota'));
    await assert.rejects(request('https://x.test/'), { status: 507 });
    answers.push(res(404));
    await assert.rejects(request('https://x.test/'), { status: 404 });
    answers.push(res(400, 'bad'));
    await assert.rejects(request('https://x.test/'), (e) => e.status === 503 && /answered 400: bad/.test(e.message));
    answers.push(res(409));
    assert.equal((await request('https://x.test/', {}, { ok: [409] })).status, 409);
  } finally { globalThis.fetch = real; }
});

test('calendar feeds: each feed written beside the library and a link made where the cloud can (Drive, Box, Dropbox with its sharing permission); OneDrive and syncing say why not; off deletes the file', () => withFakes(async (f) => {
  const ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';
  const write = [{ name: 'seymour-tasks.ics', text: ics }, { name: '../escape.ics', text: ics }];
  for (const [kind, link] of /** @type {const} */ ([['google', /^https:\/\/drive\.google\.com\/uc\?export=download&id=id\d+$/], ['box', /^https:\/\/app\.box\.com\/shared\/static\/x\w+\.ics$/]])) {
    const [a] = await signedIn(f, kind, 1);
    const r = await a.ops.calendarFeeds(a.place, { write, share: true });
    assert.equal(r.applied, true, JSON.stringify(r.error));
    assert.deepEqual(Object.keys(r.links), ['seymour-tasks.ics'], 'only a feed\'s own name, inside calendar/');
    assert.match(r.links['seymour-tasks.ics'], link);
    assert.equal(new TextDecoder().decode(await a.place.library('Personal').read('calendar/seymour-tasks.ics')), ics);
    assert.equal((await a.ops.sync(a.place)).error, null, 'syncing carries on beside it');
    a.close();
  }
  assert.ok([...f.google.items.values()].some((i) => i.name === 'seymour-tasks.ics' && i.anyone), 'Drive: readable by anyone with the link');

  // Dropbox: without sharing.write, it says so; with it, a raw link, the same one again next time.
  const [d] = await signedIn(f, 'dropbox', 1);
  f.dropbox.noSharing = true;
  assert.equal((await d.ops.calendarFeeds(d.place, { write, share: true })).error?.code, 'scope');
  f.dropbox.noSharing = false;
  const first = await d.ops.calendarFeeds(d.place, { write, share: true });
  assert.match(first.links['seymour-tasks.ics'], /^https:\/\/www\.dropbox\.com\/scl\/fi\/seymour-tasks\.ics\?rlkey=k\d+&raw=1$/);
  assert.equal((await d.ops.calendarFeeds(d.place, { write, share: true })).links['seymour-tasks.ics'], first.links['seymour-tasks.ics']);
  assert.equal((await d.ops.calendarFeeds(d.place, { remove: ['seymour-tasks.ics'] })).applied, true);
  assert.equal(f.dropbox.file('Personal/calendar/seymour-tasks.ics'), undefined, 'off: the file is gone, and its link with it');
  d.close();

  // OneDrive can't make a link with the app folder's permission.
  const [o] = await signedIn(f, 'microsoft', 1);
  assert.equal((await o.ops.calendarFeeds(o.place, { write, share: true })).error?.code, 'unsupported');
  o.close();
}));

test('automatic backups: made in backups/ when due, once a day at most, the oldest past Keep deleted, seen from another device, read back for Restore; locked with the library\'s key when it has a passphrase', () => withFakes(async (f) => {
  for (const kind of /** @type {const} */ (['google', 'dropbox', 'microsoft', 'box'])) {
    const [a, b] = await signedIn(f, kind, 2);
    a.put('Sources', 'F', source('https://x.example/feed'));
    for (let i = 0; i < 5; i += 1) a.put('Items', `I${i}`, item('F', i));
    assert.equal((await a.ops.sync(a.place)).error, null);
    const first = await a.ops.cloudBackups(a.place, { make: 'due', every: 7, keep: 2, device: 'Device 0' });
    assert.equal(first.applied, true, `${kind}: ${JSON.stringify(first.error)}`);
    const today = new Date(first.made).toISOString().slice(0, 10);
    assert.deepEqual(first.backups.map((x) => x.name), [`Seymour backup ${today}.seymour`], kind);
    assert.equal((await a.ops.cloudBackups(a.place, { make: 'due', every: 7, keep: 2 })).applied, false, `${kind}: not due again today`);
    assert.equal((await b.ops.cloudBackups(b.place, {})).backups.length, 1, `${kind}: the other device sees it`);
    // Older ones, as earlier weeks made them: Keep 2 leaves today's and the newest before it.
    const folder = a.place.library('Personal');
    for (const day of ['2026-01-04', '2026-01-11', '2026-01-18']) await folder.write(`backups/Seymour backup ${day}.seymour`, new Uint8Array([1, 2, 3]));
    await folder.write('backups/notes.txt', new Uint8Array([1]));
    const now = await a.ops.cloudBackups(a.place, { make: 'now', keep: 2, device: 'Device 0' });
    assert.deepEqual(now.backups.map((x) => x.name), [`Seymour backup ${today}.seymour`, 'Seymour backup 2026-01-18.seymour'], kind);
    assert.deepEqual((await b.ops.cloudBackups(b.place, {})).backups.map((x) => x.name), now.backups.map((x) => x.name), `${kind}: deleted for everyone`);
    // Read back, it's a backup Restore can show.
    const got = await b.ops.cloudBackupRead(b.place, `Seymour backup ${today}.seymour`);
    assert.equal((await b.ops.backupPeek(got.file)).backup?.device, 'Device 0', kind);
    assert.equal((await b.ops.cloudBackupRead(b.place, '../library.json')).error?.code, 'not-backup', `${kind}: only a backup's own name`);
    a.close(); b.close();
  }
  // With a passphrase: one made before is locked when it's set, new ones are locked with the library's key, and restored with it.
  const [c] = await signedIn(f, 'google', 1);
  c.put('Sources', 'F', source('https://x.example/feed'));
  c.put('Items', 'I1', item('F', 1));
  const plainFirst = await c.ops.cloudBackups(c.place, { make: 'now', keep: 4, device: 'Device 0' });
  const encrypted = async (/** @type {string} */ name) => new TextDecoder().decode((await c.place.library('Personal').read(`backups/${name}`)).subarray(0, 600)).includes('"encryption":"aes-256-gcm-stream"');
  assert.equal(await encrypted(plainFirst.backups[0].name), false);
  assert.equal((await c.ops.syncLock(c.place, 'correct horse battery staple')).locked, true);
  assert.equal(await encrypted(plainFirst.backups[0].name), true, 'locked when the passphrase was set');
  assert.equal((await c.ops.sync(c.place)).error, null);
  const locked = await c.ops.cloudBackups(c.place, { make: 'now', keep: 4, device: 'Device 0' });
  assert.equal(locked.applied, true, JSON.stringify(locked.error));
  const file = (await c.ops.cloudBackupRead(c.place, locked.backups[0].name)).file;
  const head = new TextDecoder().decode(new Uint8Array(await file.slice(0, 600).arrayBuffer()));
  assert.ok(head.includes('"encryption":"aes-256-gcm-stream"') && !head.includes('x.example'), 'encrypted');
  const before = JSON.stringify(c.dump());
  c.put('Items', 'I2', item('F', 2));
  const restored = await c.ops.restoreBackup(file, c.place);
  assert.equal(restored.applied, true, JSON.stringify(restored.error));
  assert.equal(JSON.stringify(c.dump()), before);
  // The passphrase removed: readable without it again.
  assert.equal((await c.ops.sync(c.place)).error, null);
  assert.equal((await c.ops.syncRemovePassphrase(c.place, 'correct horse battery staple')).locked, false);
  assert.equal(await encrypted(locked.backups[0].name), false, 'unlocked with the library');
  // Removing Seymour's folder takes the backups too; the last backup is then none.
  await c.place.library('Personal').write('calendar/seymour-tasks.ics', new TextEncoder().encode('BEGIN:VCALENDAR'));
  assert.equal((await c.ops.syncDeleteFolder(c.place)).applied, true);
  assert.deepEqual([...f.google.items.values()].filter((i) => /\.seymour$|\.ics$/.test(i.name) && !i.trashed).map((i) => i.name), []);
  assert.equal(c.ops.state('lastBackup'), null);
  c.close();
}));

test('shared reading lists: a list\'s file written to shared/ with a link where the cloud can make one, only list names, taken away on request; OneDrive says why not', () => withFakes(async (f) => {
  const [a] = await signedIn(f, 'google', 1);
  const text = JSON.stringify({ kind: 'seymour-list', version: 1, title: 'Reads', items: [] });
  const r = await a.ops.sharedLists(a.place, { write: [{ name: 'list-0a1b2c.json', text }, { name: '../library.json', text }], share: true });
  assert.equal(r.applied, true, JSON.stringify(r.error));
  assert.deepEqual(Object.keys(r.links), ['list-0a1b2c.json']);
  assert.equal(new TextDecoder().decode(await a.place.library('Personal').read('shared/list-0a1b2c.json')), text);
  assert.equal((await a.ops.sharedLists(a.place, { remove: ['list-0a1b2c.json'] })).applied, true);
  await assert.rejects(a.place.library('Personal').read('shared/list-0a1b2c.json'));
  a.close();
  const [o] = await signedIn(f, 'microsoft', 1);
  assert.equal((await o.ops.sharedLists(o.place, { write: [{ name: 'list-1.json', text }], share: true })).error?.code, 'unsupported');
  o.close();
}));
