// A sync run that ends after its connection did (docs/quality-plan.md, "A late 'access has
// expired'"): a cloud call started before Stop syncing or Remove Seymour's folder can still
// come back saying the sign-in ended. What it ran into belongs to a connection that's gone,
// so nothing is reported: no problem in Needs attention, no error in Sync's settings.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice } from './testing.js';

let clock = 1_800_000_000_000;
const now = () => clock;

/** The folder, but every call waits for `gate`, then fails as a sign-in that has ended. */
function endingPlace(place, gate) {
  const signedOut = () => Object.assign(new Error('The sign-in has ended'), { name: 'SignedOut' });
  const folder = (f) => new Proxy(f, { get: (t, k) => (typeof t[k] === 'function' ? async () => { await gate; throw signedOut(); } : t[k]) });
  return new Proxy(place, { get: (t, k) => (k === 'library' ? (name) => folder(t.library(name)) : t[k]) });
}

test('a sync run that comes back after Stop syncing reports nothing; one on the same connection still does', async () => {
  const folder = new MemoryFolder();
  const d = await syncDevice(0, { now });
  d.place = folder.view();
  await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: 'Device 0' });
  await d.ops.sync(d.place);
  const problems = () => d.db.selectValues("SELECT Code FROM Problems WHERE ResolvedAt IS NULL AND Source = 'Sync'");

  // Still connected: the ended sign-in is reported.
  clock += 1000;
  d.ops.syncer = null;
  let r = await d.ops.sync(endingPlace(d.place, Promise.resolve()));
  assert.equal(r.error?.code, 'permission');
  assert.deepEqual(problems(), ['sync.signed-out']);

  // Reconnected, a run goes out; Stop syncing while it's out; it comes back signed out.
  clock += 1000;
  d.ops.syncer = null;
  assert.equal((await d.ops.sync(d.place)).error ?? null, null);
  assert.deepEqual(problems(), []);
  let open;
  const gate = new Promise((ok) => { open = ok; });
  clock += 1000;
  const late = d.ops.sync(endingPlace(d.place, gate));
  d.ops.syncDisconnect();
  open();
  r = await late;
  assert.equal(r.error ?? null, null, 'nothing to say');
  assert.deepEqual(problems(), [], 'Needs attention stays quiet');
  assert.equal(d.ops.query('sync.status').error ?? null, null);
});
