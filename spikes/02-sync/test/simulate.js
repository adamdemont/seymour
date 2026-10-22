// Randomized test: several devices use one library through an unreliable cloud folder,
// with wrong clocks, lost answers, late listings, devices going offline, a device
// joining halfway through from a snapshot, and log files being merged and cleaned up.
// At the end every device must show exactly the same library, and that library must be
// what you get by applying every change ever made in timestamp order.
//
//   node spikes/02-sync/test/simulate.js [seeds=200] [ticks=400]

import { openDb, random, MemoryCloud } from './harness.js';
import { Replica } from '../engine/replica.js';
import { Syncer, LIMITS } from '../engine/syncer.js';
import { createEncryption } from '../engine/codec.js';

const URLS = Array.from({ length: 24 }, (_, i) => `https://example.com/feed/${i}`);
const TAGS = ['t1', 't2', 't3', 't4'];
const SETTINGS = ['theme', 'text_size', 'check_every', 'page_size'];
const START = 1_800_000_000_000;

export async function runSimulation(seed, { ticks = 400, deviceCount = 3, encrypted = false, verbose = false, awaySeconds = null } = {}) {
  const rand = random(seed);
  // With awaySeconds, a device that hasn't synced for that long counts as gone, so others
  // clean up logs it hasn't applied: it must recover from a snapshot when it returns.
  const savedActiveDays = LIMITS.activeDays;
  if (awaySeconds) LIMITS.activeDays = awaySeconds / 86400;
  const cloud = new MemoryCloud({ rand, lag: 3 });
  const libraryId = rand.id(16);
  const key = encrypted ? (await createEncryption('correct horse battery staple', libraryId, { name: 'pbkdf2-sha256', iterations: 1000 })).key : null;
  const madeChanges = []; // every change any device made, for the reference library

  async function makeDevice(index) {
    // Clocks: one runs two hours fast, one ten minutes slow, the rest roughly right.
    const skew = index === 0 ? 2 * 3600_000 : index === 1 ? -600_000 : rand.int(2000) - 1000;
    const replica = new Replica(await openDb(), { deviceId: rand.id(12), now: () => START + cloud.time * 1000 + skew });
    const syncer = new Syncer({ replica, cloud: cloud.view({ failRate: 0.06 }), libraryId, key, now: () => START + cloud.time * 1000 });
    return { replica, syncer, online: true, name: `device ${index}` };
  }

  // Connecting a device announces it, so others never clean up logs it still needs.
  async function announce(d) {
    for (;;) {
      try { await d.syncer.writeDeviceInfo(); return; } catch (e) { if (e.name !== 'NetworkError') throw e; }
    }
  }
  const devices = [];
  for (let i = 0; i < deviceCount; i += 1) { const d = await makeDevice(i); await announce(d); devices.push(d); }
  let joined = false;
  const errors = { network: 0, other: 0 };

  const keysOf = (r, t) => r.all(`SELECT key FROM ${t}`).map((x) => x.key);
  const record = (c) => { madeChanges.push(c); return c; };

  function act(d) {
    const r = d.replica;
    const roll = rand.int(100);
    const posts = keysOf(r, 'posts');
    const feeds = keysOf(r, 'feeds');
    const cats = keysOf(r, 'categories');
    if (roll < 8) {
      record(r.put('categories', `c${rand.id(6)}`, { name: `Cat ${rand.int(99)}`, color: '#123456', position: rand.id(3) }));
    } else if (roll < 13 && cats.length) {
      record(r.set('categories', rand.pick(cats), { name: `Renamed ${rand.int(99)}` }));
    } else if (roll < 15 && cats.length) {
      record(r.del('categories', rand.pick(cats)));
    } else if (roll < 23) {
      // Subscribing: the feed key comes from its address, so two devices can add the same one.
      const i = rand.int(URLS.length);
      record(r.put('feeds', `f${i}`, { url: URLS[i], title: `Feed ${i}`, feed_type: rand.pick(['blog', 'podcast', 'youtube']), category: cats.length ? rand.pick(cats) : null, position: rand.id(3) }));
    } else if (roll < 28 && feeds.length) {
      record(r.set('feeds', rand.pick(feeds), { category: cats.length ? rand.pick(cats) : null }));
    } else if (roll < 31 && feeds.length) {
      record(r.del('feeds', rand.pick(feeds)));
    } else if (roll < 50 && feeds.length) {
      // Checking a feed: posts get the same key on every device that fetches them.
      const f = rand.pick(feeds);
      r.batch(({ put }) => {
        const n = 1 + rand.int(6);
        for (let i = 0; i < n; i += 1) {
          const item = rand.int(40);
          record(put('posts', `${f}-${item}`, { feed: f, title: `Post ${item}`, author: 'Someone', link: `https://example.com/${f}/${item}`, published_at: START + item * 60_000, content: `<p>Body ${item}</p>`, is_read: 0, is_favorite: 0 }));
        }
      });
    } else if (roll < 68 && posts.length) {
      record(r.set('posts', rand.pick(posts), { is_read: rand.chance(0.8) ? 1 : 0 }));
    } else if (roll < 73 && posts.length) {
      record(r.set('posts', rand.pick(posts), { is_favorite: rand.int(2) }));
    } else if (roll < 77 && feeds.length) {
      // Marking a whole feed read: one change per post shown on this device.
      const f = rand.pick(feeds);
      r.batch(({ set }) => {
        for (const p of r.all('SELECT key FROM posts WHERE feed = ? AND is_read = 0', [f])) record(set('posts', p.key, { is_read: 1 }));
      });
    } else if (roll < 85 && posts.length) {
      const p = rand.pick(posts);
      const t = rand.pick(TAGS);
      record(rand.chance(0.6) ? r.put('post_tags', `${p}|${t}`, { post: p, tag: t }) : r.del('post_tags', `${p}|${t}`));
    } else if (roll < 90 && posts.length && rand.chance(0.3)) {
      record(r.del('posts', rand.pick(posts)));
    } else {
      record(r.put('settings', rand.pick(SETTINGS), { value: String(rand.int(1000)) }));
    }
  }

  async function syncStep(d) {
    const s = d.syncer;
    const roll = rand.int(100);
    try {
      if (roll < 35) await s.push();
      else if (roll < 70) await s.pull();
      else if (roll < 88) await s.sync();
      else if (roll < 91) await s.writeDeviceInfo();
      else if (roll < 94) await s.writeSnapshot();
      else if (roll < 96) await s.compact();
      else if (roll < 99) await s.collectGarbage();
      else await s.helpStuckDevices();
    } catch (e) {
      if (e.name === 'NetworkError' || e.name === 'NotFound') errors.network += 1;
      else { errors.other += 1; throw e; }
    }
  }

  for (let tick = 0; tick < ticks; tick += 1) {
    cloud.time = tick;
    for (const d of devices) {
      if (rand.chance(0.03)) d.online = !d.online; // devices drop off and come back
      if (rand.chance(0.6)) act(d); // people keep using Seymour offline
      if (d.online && rand.chance(0.5)) await syncStep(d);
    }
    if (!joined && tick === Math.floor(ticks / 2)) {
      // A new phone joins halfway, starting from the newest snapshot.
      const d = await makeDevice(devices.length);
      for (;;) {
        try { await d.syncer.bootstrap(); break; } catch (e) {
          if (e.name !== 'NetworkError' && e.name !== 'NotFound') throw e;
        }
      }
      await announce(d);
      devices.push(d);
      joined = true;
    }
  }

  // Everyone comes online, the network behaves, and listings catch up.
  cloud.lag = 0;
  for (const d of devices) { d.syncer.cloud.failRate = 0; d.online = true; }
  cloud.time = ticks + 10;
  for (const f of cloud.files.values()) f.visibleAt = 0;
  for (let round = 0; round < 8; round += 1) {
    for (const d of devices) { await d.syncer.sync(); await d.syncer.writeDeviceInfo(); }
    for (const d of devices) await d.syncer.helpStuckDevices();
  }

  // Every device must match every other, and the reference.
  const dumps = devices.map((d) => JSON.stringify(d.replica.dump()));
  const reference = new Replica(await openDb(), { deviceId: 'referencexyz' });
  madeChanges.sort((a, b) => (a.h < b.h ? -1 : 1));
  reference.transaction(() => { for (const c of madeChanges) reference.apply(c); });
  const expected = JSON.stringify(reference.dump());
  const converged = dumps.every((x) => x === dumps[0]);
  const correct = dumps[0] === expected;
  const summary = {
    seed, converged, correct, changes: madeChanges.length, devices: devices.length,
    rows: Object.fromEntries(Object.entries(reference.dump()).map(([t, rows]) => [t, rows.length])),
    files: cloud.files.size, cloudBytes: cloud.totalBytes(), networkErrors: errors.network,
    waitingForGaps: devices.reduce((n, d) => n + d.syncer.stats.waitingForGaps, 0),
    healed: devices.reduce((n, d) => n + d.syncer.stats.healed, 0),
    stuck: devices.filter((d) => d.syncer.stats.stuckTimes).length,
    snapshotsForOthers: devices.reduce((n, d) => n + d.syncer.stats.snapshotsForOthers, 0),
  };
  if (verbose || !converged || !correct) {
    summary.firstDifference = firstDifference(devices.map((d) => d.replica.dump()), reference.dump());
  }
  LIMITS.activeDays = savedActiveDays;
  for (const d of devices) { d.replica.close(); d.replica.db.close(); }
  reference.close(); reference.db.close();
  return summary;
}

function firstDifference(dumps, expected) {
  for (const t of Object.keys(expected)) {
    const want = new Map(expected[t].map((r) => [r.key, JSON.stringify(r)]));
    for (const [i, dump] of dumps.entries()) {
      const got = new Map(dump[t].map((r) => [r.key, JSON.stringify(r)]));
      for (const k of new Set([...want.keys(), ...got.keys()])) {
        if (want.get(k) !== got.get(k)) return { device: i, table: t, key: k, expected: want.get(k) ?? 'absent', got: got.get(k) ?? 'absent' };
      }
    }
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.argv[2] || 200);
  const ticks = Number(process.argv[3] || 400);
  const t0 = performance.now();
  let failures = 0;
  let changes = 0;
  let netErrors = 0;
  let healed = 0;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const r = await runSimulation(seed, { ticks, encrypted: seed % 4 === 0, awaySeconds: seed % 2 ? 40 : null });
    changes += r.changes;
    netErrors += r.networkErrors;
    healed += r.healed;
    if (!r.converged || !r.correct) {
      failures += 1;
      console.log('FAILED', JSON.stringify(r, null, 1));
    }
  }
  console.log(`${seeds} runs, ${changes.toLocaleString()} changes, ${netErrors.toLocaleString()} network failures injected, ${healed} reloads from a snapshot: ${failures ? `${failures} FAILED` : 'every device matched every other and the reference'} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(failures ? 1 : 0);
}
