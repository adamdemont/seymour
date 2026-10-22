// Syncing through the cloud folder: convergence, recovery, and encryption.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, random, MemoryCloud } from './harness.js';
import { Replica } from '../engine/replica.js';
import { Syncer, LIMITS } from '../engine/syncer.js';
import { createEncryption, openEncryption, encodeFile, decodeFile, WrongPassphrase, DamagedFile, ARGON2_DEFAULTS } from '../engine/codec.js';
import { runSimulation } from './simulate.js';

test('devices converge through an unreliable cloud, matching every change applied in time order', async () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const r = await runSimulation(seed, { ticks: 300, encrypted: seed % 3 === 0, awaySeconds: seed % 2 ? 15 : null, deviceCount: 2 + (seed % 3) });
    assert.ok(r.converged, `seed ${seed}: devices differ: ${JSON.stringify(r.firstDifference)}`);
    assert.ok(r.correct, `seed ${seed}: wrong result: ${JSON.stringify(r.firstDifference)}`);
  }
});

async function pair(cloud, libraryId) {
  const time = { now: 1_800_000_000_000 };
  const make = async (id) => {
    const replica = new Replica(await openDb(), { deviceId: id, now: () => time.now });
    return new Syncer({ replica, cloud: cloud.view(), libraryId, now: () => time.now });
  };
  return { a: await make('aaaaaaaaaaaa'), b: await make('bbbbbbbbbbbb'), time };
}

test('a device that was away past the cleanup reloads from a snapshot and keeps its offline changes', async () => {
  const cloud = new MemoryCloud({ rand: random(1) });
  const { a, b, time } = await pair(cloud, 'lib1');
  await b.writeDeviceInfo();
  a.replica.put('categories', 'c1', { name: 'News', color: '#111', position: 'a' });
  await a.sync(); await b.sync();
  // B goes away for 100 days; meanwhile A keeps changing things, snapshots and cleans up.
  b.replica.put('settings', 'theme', { value: 'Daylight' }); // made offline on B
  time.now += 100 * 86400_000;
  for (let i = 0; i < 5; i += 1) { a.replica.set('categories', 'c1', { name: `News ${i}` }); await a.push(); }
  await a.writeSnapshot();
  await a.writeDeviceInfo();
  assert.ok(await a.collectGarbage() > 0, 'A should clean up logs B never applied');
  // B returns: it can't find the logs it needs, so after a few tries it reloads.
  for (let i = 0; i < LIMITS.pullsBeforeHealing; i += 1) await b.sync();
  await a.sync();
  assert.equal(b.stats.healed, 1);
  assert.deepEqual(b.replica.dump(), a.replica.dump());
  assert.equal(a.replica.row('settings', 'theme').value, 'Daylight');
  assert.equal(b.replica.row('categories', 'c1').name, 'News 4');
});

test('a device with no snapshot to recover from asks, and gets a fresh one', async () => {
  const cloud = new MemoryCloud({ rand: random(2) });
  const { a, b, time } = await pair(cloud, 'lib2');
  await b.writeDeviceInfo();
  a.replica.put('categories', 'c1', { name: 'News', color: '#111', position: 'a' });
  await a.sync(); await b.sync();
  time.now += 100 * 86400_000;
  a.replica.set('categories', 'c1', { name: 'Updated' });
  await a.writeSnapshot(); await a.writeDeviceInfo(); await a.collectGarbage();
  for (const path of [...cloud.files.keys()]) if (path.startsWith('snapshots/')) cloud.files.delete(path); // say someone deleted them
  // With no log files or snapshots left, B learns A has moved on from A's device.json.
  for (let i = 0; i < LIMITS.pullsBetweenDeviceChecks + LIMITS.pullsBeforeHealing; i += 1) await b.sync();
  assert.equal(b.stuck, true);
  assert.equal(await a.helpStuckDevices(), true);
  await b.sync();
  assert.equal(b.stuck, false);
  assert.equal(b.replica.row('categories', 'c1').name, 'Updated');
});

test('an encrypted library: the right passphrase opens it, a wrong one or a tampered file is refused', async () => {
  const { params, key } = await createEncryption('correct horse battery staple', 'lib3', { name: 'pbkdf2-sha256', iterations: 10_000 });
  const again = await openEncryption('correct horse battery staple', 'lib3', params);
  await assert.rejects(openEncryption('wrong passphrase', 'lib3', params), WrongPassphrase);
  await assert.rejects(openEncryption('correct horse battery staple', 'another-library', params), WrongPassphrase);

  const file = await encodeFile({ kind: 'log', library: 'lib3', device: 'aaaaaaaaaaaa', first: 1, last: 1 }, [{ secret: 'post title' }], key);
  assert.ok(!new TextDecoder().decode(file).includes('post title'), 'the text must not be readable in the file');
  assert.deepEqual((await decodeFile(file, again)).body, [{ secret: 'post title' }]);
  await assert.rejects(decodeFile(file, null), WrongPassphrase);
  const tampered = file.slice(); tampered[tampered.length - 5] ^= 1;
  await assert.rejects(decodeFile(tampered, key), DamagedFile);
  // Changing the header (say, to pass the file off as another device's) breaks it too.
  const relabeled = new TextEncoder().encode(new TextDecoder().decode(file).replace('aaaaaaaaaaaa', 'bbbbbbbbbbbb'));
  await assert.rejects(decodeFile(relabeled, key), DamagedFile);
});

test('Argon2id passphrase settings work end to end', async () => {
  const t0 = performance.now();
  const { params } = await createEncryption('a long passphrase', 'lib4', ARGON2_DEFAULTS);
  const ms = performance.now() - t0;
  assert.equal(params.kdf.name, 'argon2id');
  await openEncryption('a long passphrase', 'lib4', params);
  await assert.rejects(openEncryption('a long passphrase!', 'lib4', params), WrongPassphrase);
  assert.ok(ms < 5000, `Argon2id took ${ms} ms`);
});
