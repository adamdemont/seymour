// Moves changes between a device's replica and the library's folder in the cloud.
//
// The folder holds only plain files, and each device writes only its own, so two devices
// never fight over the same file:
//
//   library.json                            name, id, format, encryption settings
//   devices/<device>.json                   name, last seen, how far it has synced
//   logs/<device>-<first>-<last>.seylog     its changes, numbered, never edited
//   snapshots/<stamp>-<device>.seysnap      the whole library, for starting a device
//   snapshots/<stamp>-<device>.vector.json  which changes that snapshot includes
//
// Three flat folders, so any provider can list a whole library in a few requests.
//
// Pushing turns waiting local changes into a new log file. Pulling lists the folder and
// applies other devices' log files in order. A new device starts from a snapshot.
//
// Tidying: a device merges its own small log files into one, and removes ones that every
// device it knows about has applied and every snapshot includes. Only the two newest
// snapshots are kept. If a device still finds itself behind a removed file (it was away,
// or a listing hid it), it reloads from a snapshot that covers the gap, keeping its own
// unsent changes. If no snapshot covers it, it says so in its device.json, and the next
// device to sync writes a fresh snapshot for it.

import { encodeFile, decodeFile, encodeStream, decodeStream, DamagedFile } from './codec.js';

const SEQ_WIDTH = 10;
const pad = (n) => String(n).padStart(SEQ_WIDTH, '0');
const LOG_RE = /^logs\/([a-z2-7]{12})-(\d{10})-(\d{10})\.seylog$/;
const SNAP_RE = /^snapshots\/([0-9a-z]{14})-([a-z2-7]{12})\.seysnap$/;
const VECTOR_RE = /^snapshots\/([0-9a-z]{14})-([a-z2-7]{12})\.vector\.json$/;
const DEVICE_RE = /^devices\/([a-z2-7]{12})\.json$/;
const concat = (pieces, size) => {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) { out.set(p, at); at += p.length; }
  return out;
};
// Downloads files in the order they'll be needed, keeping a few under way ahead of the
// one being applied. Files not asked for are never downloaded beyond that window.
function prefetcher(paths, read, ahead) {
  const started = new Map();
  const start = (i) => {
    if (i >= 0 && i < paths.length && !started.has(paths[i])) {
      const p = read(paths[i]);
      p.catch(() => {}); // reported when that file is asked for
      started.set(paths[i], p);
    }
  };
  return (path) => {
    const i = paths.indexOf(path);
    for (let j = i; j < i + ahead; j += 1) start(j);
    return started.get(path) ?? read(path);
  };
}

const text = { encode: (o) => new TextEncoder().encode(JSON.stringify(o)), decode: (b) => JSON.parse(new TextDecoder().decode(b)) };

export const LIMITS = {
  changesPerLog: 5000, // keeps log files around a megabyte at most
  logsBeforeCompacting: 50,
  snapshotsKept: 2,
  pullsBeforeHealing: 3, // a gap that lasts this many pulls isn't just a slow listing
  pullsBetweenDeviceChecks: 10, // how often to reread other devices' device.json
  downloadsAhead: 4,
  activeDays: 90, // devices unseen this long reload from a snapshot when they return
};

export class Syncer {
  // cloud: { list(prefix), read(path), write(path, bytes), remove(path) }
  constructor({ replica, cloud, libraryId, key = null, deviceName = 'Device', now = () => Date.now(), log = () => {} }) {
    Object.assign(this, { replica, cloud, libraryId, key, deviceName, now, log });
    this.deviceId = replica.deviceId;
    this.gapCounts = new Map();
    this.vectorCache = new Map();
    this.deviceInfos = null;
    this.pulls = 0;
    this.stuck = false;
    this.stats = { logsWritten: 0, bytesWritten: 0, logsRead: 0, bytesRead: 0, changesApplied: 0, waitingForGaps: 0, healed: 0, snapshotsForOthers: 0 };
  }

  /* ----------------------------------------------------------------- push */

  // Uploads every waiting local change. Returns how many were sent.
  async push() {
    let sent = 0;
    for (;;) {
      const waiting = this.replica.pending(LIMITS.changesPerLog);
      if (!waiting.length) break;
      const first = waiting[0].seq;
      const last = waiting[waiting.length - 1].seq;
      const bytes = await encodeFile(
        { kind: 'log', library: this.libraryId, device: this.deviceId, first, last },
        waiting.map((w) => w.change), this.key);
      // Same name and same changes if a retry follows a write that half-succeeded.
      await this.cloud.write(`logs/${this.deviceId}-${pad(first)}-${pad(last)}.seylog`, bytes);
      this.replica.markUploaded(last);
      this.stats.logsWritten += 1;
      this.stats.bytesWritten += bytes.length;
      sent += waiting.length;
    }
    return sent;
  }

  /* -------------------------------------------------------------- listing */

  async listing() {
    const logs = new Map(); // device -> [{ path, first, last, size }]
    const snapshots = new Map(); // name -> { path, stamp, device, vectorPath }
    const devices = [];
    for (const item of await this.cloud.list('')) {
      let m;
      if ((m = LOG_RE.exec(item.path))) {
        const [, device, first, last] = m;
        if (!logs.has(device)) logs.set(device, []);
        logs.get(device).push({ path: item.path, first: Number(first), last: Number(last), size: item.size });
      } else if ((m = SNAP_RE.exec(item.path)) || (m = VECTOR_RE.exec(item.path))) {
        const name = `${m[1]}-${m[2]}`;
        const s = snapshots.get(name) || { name, stamp: m[1], device: m[2], path: null, vectorPath: null };
        if (item.path.endsWith('.seysnap')) { s.path = item.path; s.size = item.size; } else s.vectorPath = item.path;
        snapshots.set(name, s);
      } else if ((m = DEVICE_RE.exec(item.path))) {
        devices.push({ path: item.path, device: m[1] });
      }
    }
    for (const list of logs.values()) list.sort((a, b) => a.first - b.first || b.last - a.last);
    const snaps = [...snapshots.values()].sort((a, b) => (a.stamp < b.stamp ? -1 : 1));
    return { logs, snapshots: snaps, devices };
  }

  // The coverage of every complete snapshot. Snapshot files never change, so each
  // vector file is read once.
  async snapshotVectors(snapshots) {
    const complete = snapshots.filter((s) => s.path && s.vectorPath);
    await Promise.all(complete.filter((s) => !this.vectorCache.has(s.vectorPath)).map(async (s) => {
      this.vectorCache.set(s.vectorPath, text.decode(await this.cloud.read(s.vectorPath)).vector);
    }));
    return complete.map((s) => ({ ...s, vector: this.vectorCache.get(s.vectorPath) }));
  }

  /* ----------------------------------------------------------------- pull */

  // Applies new changes from every device's log files, in order. Returns how many arrived.
  async pull() {
    const listing = await this.listing();
    let arrived = 0;
    // Files are applied one at a time, in order, but downloaded a few ahead.
    const wanted = [...listing.logs].flatMap(([device, files]) => files.filter((f) => f.last > this.replica.applied(device)).map((f) => f.path));
    const fetch = prefetcher(wanted, (path) => this.cloud.read(path), LIMITS.downloadsAhead);
    for (const [device, files] of listing.logs) {
      for (const file of files) {
        const applied = this.replica.applied(device);
        if (file.last <= applied) continue;
        if (file.first > applied + 1) break; // a gap: dealt with below
        const bytes = await fetch(file.path);
        const { header, body } = await decodeFile(bytes, this.key);
        if (header.kind !== 'log' || header.device !== device || header.first !== file.first || header.last !== file.last
          || header.library !== this.libraryId) {
          throw new DamagedFile(`${file.path} doesn't match its name`);
        }
        if (this.replica.applyRemote(device, header.last, body)) {
          arrived += body.length;
          this.stats.changesApplied += body.length;
        }
        this.stats.logsRead += 1;
        this.stats.bytesRead += bytes.length;
      }
    }
    // A gap: a device has changes this one hasn't applied (a later log file, or a snapshot
    // that includes them), but the next one isn't in any file. Usually the listing just
    // hasn't caught up. A gap that lasts was cleaned up while this device was away:
    // reload from a snapshot that covers it.
    const vectors = await this.snapshotVectors(listing.snapshots);
    if (this.pulls++ % LIMITS.pullsBetweenDeviceChecks === 0) this.deviceInfos = await this.readDevicesInfo(listing);
    const uploaded = new Map((this.deviceInfos || []).map((i) => [i.device, i.applied?.[i.device] ?? 0]));
    const devices = new Set([...listing.logs.keys(), ...vectors.flatMap((v) => Object.keys(v.vector)), ...uploaded.keys()]);
    let lasting = false;
    for (const device of devices) {
      const applied = this.replica.applied(device);
      const files = listing.logs.get(device) || [];
      const behind = files.some((f) => f.last > applied) || vectors.some((v) => (v.vector[device] ?? 0) > applied)
        || (device !== this.deviceId && (uploaded.get(device) ?? 0) > applied);
      const next = files.some((f) => f.first <= applied + 1 && f.last > applied);
      if (behind && !next) {
        const count = (this.gapCounts.get(device) || 0) + 1;
        this.gapCounts.set(device, count);
        this.stats.waitingForGaps += 1;
        if (count >= LIMITS.pullsBeforeHealing) lasting = true;
      } else {
        this.gapCounts.delete(device);
      }
    }
    if (lasting) arrived += await this.heal(listing);
    return arrived;
  }

  // The newest snapshot that leaves no gaps: after loading it, every device's next
  // change is still in a log file (or the snapshot already has all of them).
  async chooseSnapshot(listing) {
    const vectors = await this.snapshotVectors(listing.snapshots);
    const devices = new Set([...listing.logs.keys(), ...vectors.flatMap((v) => Object.keys(v.vector))]);
    const usable = (v) => [...devices].every((d) => {
      const files = listing.logs.get(d) || [];
      const have = v.vector[d] ?? 0;
      return files.every((f) => f.last <= have) || files.some((f) => f.first <= have + 1 && f.last > have);
    });
    return vectors.filter(usable).pop() || null;
  }

  async heal(listing) {
    const best = await this.chooseSnapshot(listing);
    if (!best) {
      this.stuck = true;
      this.stats.stuckTimes = (this.stats.stuckTimes || 0) + 1;
      this.log('Behind a cleaned-up log with no snapshot covering it; asking another device for a fresh snapshot.');
      await this.writeDeviceInfo();
      return 0;
    }
    await this.load(best);
    this.gapCounts.clear();
    this.stuck = false;
    this.stats.healed += 1;
    this.log(`Reloaded from ${best.path} to get past cleaned-up logs.`);
    return this.pull();
  }

  async load(snapshot) {
    const source = this.cloud.readPieces ? await this.cloud.readPieces(snapshot.path) : [await this.cloud.read(snapshot.path)];
    const { header, records } = await decodeStream(source);
    if (header.kind !== 'snapshot' || header.library !== this.libraryId) throw new DamagedFile(`${snapshot.path} is not this library's snapshot`);
    await this.replica.importSnapshot(records(this.key));
  }

  async sync() {
    const sent = await this.push();
    const arrived = await this.pull();
    return { sent, arrived };
  }

  /* ------------------------------------------------------------ snapshots */

  async writeSnapshot() {
    await this.push(); // so the snapshot never includes changes that aren't uploaded
    const stamp = this.replica.clock.tick().slice(0, 14);
    this.replica.saveClock();
    const name = `snapshots/${stamp}-${this.deviceId}`;
    // Read the whole snapshot out of the database first (compressed, it's a fraction of
    // the size), so the database isn't held up while it uploads.
    const pieces = [];
    let vector = null;
    const records = this.replica.snapshotRecords();
    const tap = (function* () { for (const r of records) { if (r[0] === 'meta') vector = r[1].vector; yield r; } }());
    for await (const piece of encodeStream({ kind: 'snapshot', library: this.libraryId, device: this.deviceId }, tap, this.key)) pieces.push(piece);
    const bytes = pieces.reduce((n, p) => n + p.length, 0);
    if (this.cloud.writePieces) await this.cloud.writePieces(`${name}.seysnap`, pieces, bytes);
    else await this.cloud.write(`${name}.seysnap`, concat(pieces, bytes));
    await this.cloud.write(`${name}.vector.json`, text.encode({ vector }));
    return { path: `${name}.seysnap`, bytes, vector };
  }

  // Starts an empty replica from the newest snapshot that leaves no gaps, then pulls
  // what's newer. Safe to call again after a failure: once loaded, it only pulls.
  async bootstrap() {
    if (this.replica.state('snapshot_vector')) return this.pull();
    const listing = await this.listing();
    const best = await this.chooseSnapshot(listing);
    if (best) {
      await this.load(best);
      this.log(`Started from snapshot ${best.path}`);
    }
    return this.pull();
  }

  /* ---------------------------------------------------------------- tidy */

  // Merges this device's small log files into one. Readers that already applied some of
  // them just apply the overlap again, which changes nothing.
  async compact() {
    const { logs } = await this.listing();
    const mine = (logs.get(this.deviceId) || []).filter((f) => f.last <= this.replica.uploadedSeq());
    if (mine.length < LIMITS.logsBeforeCompacting) return 0;
    const changes = [];
    for (const f of mine) changes.push(...(await decodeFile(await this.cloud.read(f.path), this.key)).body);
    const first = mine[0].first;
    const last = Math.max(...mine.map((f) => f.last));
    const bytes = await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first, last }, changes, this.key);
    await this.cloud.write(`logs/${this.deviceId}-${pad(first)}-${pad(last)}.seylog`, bytes);
    for (const f of mine) {
      if (f.first !== first || f.last !== last) await this.cloud.remove(f.path);
    }
    return mine.length;
  }

  // Removes this device's log files that every device it knows about has applied and
  // every snapshot includes, and snapshots beyond the newest two. Returns files removed.
  async collectGarbage() {
    const listing = await this.listing();
    const infos = await this.readDevicesInfo(listing); // throws if any can't be read
    const vectors = await this.snapshotVectors(listing.snapshots);
    if (!vectors.length) return 0;
    let safe = Math.min(...vectors.map((v) => v.vector[this.deviceId] ?? 0));
    const cutoff = this.now() - LIMITS.activeDays * 86400000;
    for (const info of infos) {
      if (info.device === this.deviceId || info.lastSeen < cutoff) continue;
      safe = Math.min(safe, info.applied?.[this.deviceId] ?? 0);
    }
    let removed = 0;
    for (const f of listing.logs.get(this.deviceId) || []) {
      if (f.last <= safe) { await this.cloud.remove(f.path); removed += 1; }
    }
    const complete = listing.snapshots.filter((s) => s.path && s.vectorPath);
    for (const old of complete.slice(0, Math.max(0, complete.length - LIMITS.snapshotsKept))) {
      await this.cloud.remove(old.vectorPath); // vector first, so a half-removed snapshot is never counted
      await this.cloud.remove(old.path);
      removed += 1;
    }
    return removed;
  }

  /* ------------------------------------------------------------- devices */

  // What this device tells the others: who it is and how far it has synced.
  async writeDeviceInfo(extra = {}) {
    const info = {
      device: this.deviceId, name: this.deviceName, lastSeen: this.now(), stuck: this.stuck,
      applied: { ...this.replica.appliedAll(), [this.deviceId]: this.replica.uploadedSeq() }, ...extra,
    };
    await this.cloud.write(`devices/${this.deviceId}.json`, await encodeFile({ kind: 'device', library: this.libraryId, device: this.deviceId }, info, this.key));
    return info;
  }

  async readDevicesInfo(listing) {
    const { devices } = listing || await this.listing();
    return Promise.all(devices.map(async (d) => (await decodeFile(await this.cloud.read(d.path), this.key)).body));
  }

  // If another device has said it's stuck, write a fresh snapshot for it.
  async helpStuckDevices() {
    const infos = await this.readDevicesInfo();
    if (!infos.some((i) => i.stuck && i.device !== this.deviceId)) return false;
    await this.writeSnapshot();
    this.stats.snapshotsForOthers += 1;
    return true;
  }
}
