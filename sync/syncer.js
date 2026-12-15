// Moves changes between this device's library and the library's folder (docs/sync.md),
// ported from spike 2's syncer (spikes/02-sync/engine/syncer.js) onto the real library:
// changes merge by sync/merge.js, wait in SyncOutbox, and how far each device's log has
// been applied is SyncApplied. The folder holds:
//
//   library.json                            which library, its format (2), how it's locked
//   devices/<device>.json                   each device: name, version, last seen, how far it has applied each log, its horizon
//   logs/<device>-<first>-<last>.seylog     a device's changes, numbered, never edited
//   snapshots/<stamp>-<device>.seysnap      the library's database file, for starting a device
//   snapshots/<stamp>-<device>.vector.json  how far that snapshot includes each device's log
//
// Pushing turns waiting changes into a new log file, up to 5,000 at a time, then lets
// those outbox rows go. Pulling lists the folder and applies each device's log files in
// order, one file per transaction. What spike 2 proved still holds:
//
//   - Each device writes only its own devices/ file and logs, so no two devices write the
//     same file. (Any device may remove snapshots beyond the newest two.)
//   - Logs are numbered and never edited. A device's changes are numbered by their place
//     in its outbox (SyncOutbox.Seq): a file covers first..last, and the next one starts
//     at last + 1. A change replaced before it was sent (a playback position, by a newer
//     one) leaves a number unused, never a different change under the same number.
//   - A listing can be late: a file that doesn't start where this device is up to waits
//     until the files before it show up.
//   - Any request can fail, or fail after it worked. A push that failed is sent again
//     under the same name with the same changes, or more if more were made meanwhile;
//     a device that read the first copy applies the overlap again, which changes nothing.
//
// A file is applied whole or not at all. One holding a change from a newer version (a
// table or column this one doesn't know) is refused whole, and that device's log stops
// there until this device updates (docs/sync.md, "Versions"); a damaged file stops it
// until a readable copy arrives. Other devices' logs still apply, and this device's own
// changes still go out.
//
// Snapshots and cleaning up (docs/sync.md, "New devices" and "Cleaning up"): a new device
// starts from the newest snapshot, then reads the logs written after it. A device on the
// newest version writes one when the logs since the last pass 10 MB or 30 days, or when a
// device says it's stuck. Each device removes its own log files once every active device
// has applied them and both kept snapshots include them; a device not seen for 90 days
// doesn't hold this back. A device that finds itself behind a removed file (it was away,
// or its logs were cleaned up meanwhile) reloads from a snapshot that covers the gap,
// keeping its own unsent changes; if none covers it, it says it's stuck in its device
// file, and the next device that can writes a fresh snapshot for it.
//
// In a library locked with a passphrase, every file is encrypted with the library's key,
// and a file that isn't is refused: anyone with access to the folder could have put it
// there.

import { encodeFile, decodeFile, encodeStream, decodeStream, readHeader, DamagedFile, NewerVersion, FORMAT } from './codec.js';
import { encode, decode } from './hlc.js';
import { writeInPieces } from './folder.js';

const SEQ_WIDTH = 10;
const pad = (/** @type {number} */ n) => String(n).padStart(SEQ_WIDTH, '0');
const LOG_RE = /^logs\/([a-z2-7]{12})-(\d{10})-(\d{10})\.seylog$/;
const DEVICE_RE = /^devices\/([a-z2-7]{12})\.json$/;
const SNAP_RE = /^snapshots\/([0-9a-z]{14})-([a-z2-7]{12})\.(seysnap|vector\.json)$/;
const logPath = (/** @type {string} */ device, /** @type {number} */ first, /** @type {number} */ last) => `logs/${device}-${pad(first)}-${pad(last)}.seylog`;
const DAY = 24 * 60 * 60 * 1000;

export const LIMITS = {
  changesPerLog: 5000, // keeps a log file around a megabyte at most
  logsBeforeCompacting: 50, // a device merges its own small logs once it has this many
  downloadsAhead: 4,
  deviceFileEvery: 3600_000, // a device file is rewritten when its progress changes, or this often
  devicesEvery: 10, // syncs between reading every device's file (and library.json)
  snapshotBytes: 10 * 1024 * 1024, // logs since the newest snapshot that make another one due
  snapshotDays: 30, // ...or the newest snapshot's age
  snapshotsKept: 2,
  pullsBeforeHealing: 3, // a gap that lasts this many pulls...
  gapWait: 3600_000, // ...and this long isn't just a slow listing
  activeDays: 90, // a device unseen this long doesn't hold back cleaning up
  horizonLag: DAY, // stamps newer than this are never pruned
};

/** @typedef {import('./folder.js').LibraryFolder} LibraryFolder */
/** @typedef {{ path: string, first: number, last: number, size: number }} LogFile */
/** @typedef {{ name: string, stamp: string, device: string, path: string | null, vectorPath: string | null, size: number }} SnapshotFile */
/** @typedef {SnapshotFile & { vector: Record<string, number>, made: number, horizon: string }} Snapshot a snapshot with its vector read */
/** @typedef {{ device: string, path: string, error: Error }} Stop a device's log that stopped at a file */
/** @typedef {{ logs: Map<string, LogFile[]>, devices: string[], snapshots: SnapshotFile[] }} Listing */
/**
 * @typedef {object} Progress what one sync did, kept up to date as it goes, so a sync that
 *   fails partway still says what it changed
 * @property {number} sent
 * @property {number} received
 * @property {Set<string>} tables the tables changes arrived in
 * @property {Stop[]} stopped
 * @property {Set<string>} clean devices whose logs applied with nothing refused
 * @property {{ path: string, kept: number, reload: boolean, synced: number } | null} loaded a snapshot this sync started from (synced: for a reload, when this device last synced before it fell behind)
 * @property {string | null} snapshot a snapshot this sync wrote
 * @property {number} removed files this sync removed
 * @property {string | null} restartedBy another device restored the library on every device, and this one started again from it
 */
/**
 * This device's library, as the syncer sees it (workers/library-ops.js).
 * @typedef {object} Replica
 * @property {string} deviceId
 * @property {(limit: number) => { first: number, last: number, changes: unknown[], seqs?: number[] } | null} outboxBatch the next waiting changes, numbered first..last (each one's number in seqs, which can skip)
 * @property {(last: number) => void} markSent those changes are in the folder: their outbox rows go
 * @property {() => number} sentSeq the number of the last change this device has sent
 * @property {(device: string) => number} applied how far this library has applied that device's log
 * @property {() => Record<string, number>} appliedAll
 * @property {() => boolean} hasApplied whether it has applied anything from another device
 * @property {(device: string, last: number, changes: unknown[], info?: { first?: number, seqs?: number[], seen?: Record<string, string> }) => { applied: boolean, tables: string[] }} applyLog
 * @property {() => Record<string, string>} [seenVector] the newest change applied from each other device (R16: what this device's log files say it had seen)
 * @property {(key: string) => any} state
 * @property {(key: string, value: unknown) => void} setState
 * @property {() => number} schema
 * @property {() => string} newStamp
 * @property {() => string} sendFloor
 * @property {() => [number, string][]} checkpoint
 * @property {() => string} pruned
 * @property {(horizon: string) => boolean} prune
 * @property {(before: string) => number} restamp
 * @property {(info: any) => Promise<CryptoKey | null>} libraryKey
 * @property {(info: any) => Promise<CryptoKey | null>} [oldLibraryKey] the key a library was locked with before its passphrase was removed: its files from then still open with it
 * @property {() => { vector: Record<string, number>, horizon: string, schema: number, bytes: number, pages: () => AsyncIterable<Uint8Array>, close: () => void } | null} snapshotOut
 * @property {(bytes: AsyncIterable<Uint8Array>) => Promise<string>} snapshotIn
 * @property {(name: string, about?: { before?: string }) => { kept: number, restamped: number }} replaceLibrary
 * @property {(epoch: number, restored: any) => void} [restartEpoch] another device restored a backup on every device: this one starts the library again from it (docs/sync.md, "Restoring a backup")
 * @property {(folder: LibraryFolder, info: any, epoch: number) => Promise<void>} [finishRestore] this device restored one: library.json says so and the old files go
 */

/** @returns {Progress} */
export const newProgress = () => ({ sent: 0, received: 0, tables: new Set(), stopped: [], clean: new Set(), loaded: null, snapshot: null, removed: 0, restartedBy: /** @type {string | null} */ (null) });

// Downloads files in the order they'll be needed, keeping a few under way ahead of the one
// being applied. Files not asked for are never downloaded beyond that window.
/** @param {string[]} paths @param {(path: string) => Promise<Uint8Array>} read @param {number} ahead */
function prefetcher(paths, read, ahead) {
  /** @type {Map<string, Promise<Uint8Array>>} */ const started = new Map();
  const start = (/** @type {number} */ i) => {
    if (i >= 0 && i < paths.length && !started.has(paths[i])) {
      const p = read(paths[i]);
      p.catch(() => {}); // reported when that file is asked for
      started.set(paths[i], p);
    }
  };
  return (/** @type {string} */ path) => {
    const i = paths.indexOf(path);
    for (let j = i; j < i + ahead; j += 1) start(j);
    return started.get(path) ?? read(path);
  };
}

const name = (/** @type {unknown} */ e) => /** @type {any} */ (e)?.name;
const timeOf = (/** @type {string} */ stamp) => decode(stamp).ms;
/** Whether version a is newer than b ("0.3.10" > "0.3.9"); versions that aren't numbers are equal. @param {unknown} a @param {unknown} b */
export function newerVersion(a, b) {
  const pa = String(a ?? '').split('.').map(Number);
  const pb = String(b ?? '').split('.').map(Number);
  if (pa.some(Number.isNaN) || pb.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}

export class Syncer {
  /**
   * @param {{ replica: Replica, folder: LibraryFolder, libraryId: string, device?: { name?: string, version?: string, schema?: number, connectedAt?: number, removes?: Record<string, number> }, now?: () => number }} options
   * device.removes: the devices removed from the library on this one, and when (docs/sync.md, "Removing a device")
   */
  constructor({ replica, folder, libraryId, device = {}, now = () => Date.now() }) {
    this.replica = replica;
    this.folder = folder;
    this.libraryId = libraryId;
    this.device = device;
    this.now = now;
    this.deviceId = replica.deviceId;
    /** @type {CryptoKey | null} the library's key, in a locked library */
    this.key = null;
    /** @type {CryptoKey | null} the key it was locked with, once its passphrase was removed: older files still open with it */
    this.oldKey = null;
    /** @type {string | null} who restored the library on every device, when this device just started again from it */
    this.restartedBy = null;
    /** @type {any} library.json, read at every sync */
    this.info = null;
    this.recheck = true;
    this.syncs = 0;
    /** @type {Map<string, Stop>} files refused as from a newer version: they can't change until this device updates */
    this.refused = new Map();
    /** @type {Set<string>} snapshots that couldn't be loaded */
    this.badSnapshots = new Set();
    /** @type {Map<string, string>} other devices' names, from their device files */
    this.names = new Map();
    /** @type {Map<string, any>} the snapshots' vector files, read once each: snapshots never change */
    this.vectors = new Map();
    /** @type {Map<string, any>} every other device's file, as last read (null: unreadable) */
    this.infos = new Map();
    this.infosRead = false;
    /** @type {Map<string, { count: number, since: number, synced: number }>} devices this one seems to be behind a removed file of, and when it last synced before */
    this.gaps = new Map();
    this.stuck = false;
    this.horizon = '';
    this.infoKey = '';
    this.infoAt = 0;
    /** @type {Listing | null} */
    this.lastListing = null;
  }

  /* ----------------------------------------------------------------- library.json */

  /**
   * Reads library.json at every sync: whether the library is locked, and its epoch, which
   * goes up when a device restores a backup on every device (docs/sync.md, "Restoring a
   * backup"). A newer epoch starts this device again from the restored library; an older
   * one is a copy on its way (a sync app replacing the file), so things stay as they were.
   */
  async prepare() {
    let found = await readLibraryFile(this.folder);
    if (!found && this.info && !this.recheck) return; // a sync app replacing it this moment: as it was
    if (!found) throw new LibraryRefused('gone', 'the library was deleted from the folder');
    let info = checkLibrary(found, { locked: true });
    if (info.id !== this.libraryId) throw new LibraryRefused('other-library', 'the folder holds another library now');
    const restoring = Number(this.replica.state('restoring') ?? 0);
    if (restoring && this.replica.finishRestore) {
      // This device restored a backup and the cloud didn't hear of it yet: tell it now.
      await this.replica.finishRestore(this.folder, info, restoring);
      found = await readLibraryFile(this.folder);
      info = checkLibrary(found, { locked: true });
    }
    const epoch = Number(info.epoch) || 0;
    const mine = Number(this.replica.state('epoch') ?? 0);
    if (epoch < mine && this.info) return;
    this.key = await this.replica.libraryKey(info);
    this.oldKey = this.key ? null : (await this.replica.oldLibraryKey?.(info)) ?? null;
    this.info = info;
    this.recheck = false;
    if (epoch > mine && this.replica.restartEpoch) await this.restartEpoch(epoch, info.restored ?? null);
  }

  /**
   * Another device restored a backup on every device: this one forgets where it was in the
   * old library (what it hadn't sent is gone, as the Restore sheet says), removes the files
   * it wrote there, and waits for the restored library's snapshot to start from.
   * @param {number} epoch @param {any} restored
   */
  async restartEpoch(epoch, restored) {
    const listing = await this.listing();
    for (const f of listing.logs.get(this.deviceId) ?? []) await this.folder.remove(f.path).catch(() => {});
    for (const s of listing.snapshots.filter((x) => x.device === this.deviceId)) {
      if (s.vectorPath) await this.folder.remove(s.vectorPath).catch(() => {});
      if (s.path) await this.folder.remove(s.path).catch(() => {});
    }
    await this.folder.remove(`devices/${this.deviceId}.json`).catch(() => {});
    /** @type {any} */ (this.replica).restartEpoch(epoch, restored);
    this.restartedBy = String(restored?.device ?? '');
    this.infos = new Map();
    this.infosRead = false;
    this.gaps.clear();
    this.refused.clear();
    this.badSnapshots.clear();
    this.vectors.clear();
    this.stuck = false;
    this.horizon = '';
    this.infoKey = '';
    this.lastListing = null;
  }

  /* ----------------------------------------------------------------- push */

  /**
   * Sends every waiting change, a log file at a time. Returns how many were sent; the
   * files written are added to the listing, if one is given.
   * @param {Progress} [progress] @param {Listing | null} [listing]
   */
  async push(progress = newProgress(), listing = null) {
    // Changes older than any device has pruned to would be passed over there: they get new
    // stamps first. A device that hasn't told the others it exists yet goes further.
    const known = this.replica.state('published') === this.libraryId;
    const before = [this.prunedPoint(), known ? '' : encode(this.now() - LIMITS.horizonLag, 0, '')].sort().pop() ?? '';
    this.replica.restamp(before);
    let sent = 0;
    for (;;) {
      const batch = this.replica.outboxBatch(LIMITS.changesPerLog);
      if (!batch) break;
      // What this device had seen as it wrote them, and each change's number when they skip
      // (R16: how another device tells a clash from a later decision). Older versions read
      // past both.
      const seqs = batch.seqs && batch.seqs.length !== batch.last - batch.first + 1 ? batch.seqs : undefined;
      const seen = this.replica.seenVector?.();
      const bytes = await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first: batch.first, last: batch.last, ...(seen ? { seen } : {}), ...(seqs ? { seqs } : {}) }, batch.changes, this.key);
      // The same name and the same changes if this follows a write that failed, or
      // seemed to.
      const path = logPath(this.deviceId, batch.first, batch.last);
      await this.folder.write(path, bytes);
      this.replica.markSent(batch.last);
      if (listing) {
        const mine = listing.logs.get(this.deviceId) ?? [];
        if (!mine.some((f) => f.path === path)) mine.push({ path, first: batch.first, last: batch.last, size: bytes.length });
        mine.sort((a, b) => a.first - b.first || b.last - a.last);
        listing.logs.set(this.deviceId, mine);
      }
      sent += batch.changes.length;
      progress.sent += batch.changes.length; // kept as it goes, in case a later file fails
    }
    return sent;
  }

  /* -------------------------------------------------------------- listing */

  /** @returns {Promise<Listing>} */
  async listing() {
    /** @type {Map<string, LogFile[]>} */ const logs = new Map();
    /** @type {string[]} */ const devices = [];
    /** @type {Map<string, SnapshotFile>} */ const snapshots = new Map();
    for (const item of await this.folder.list()) {
      if (item.offline) continue; // still on its way to this computer
      let m;
      if ((m = LOG_RE.exec(item.path))) {
        const [, device, first, last] = m;
        if (!logs.has(device)) logs.set(device, []);
        /** @type {LogFile[]} */ (logs.get(device)).push({ path: item.path, first: Number(first), last: Number(last), size: item.size });
      } else if ((m = DEVICE_RE.exec(item.path))) {
        devices.push(m[1]);
      } else if ((m = SNAP_RE.exec(item.path))) {
        const key = `${m[1]}-${m[2]}`;
        const s = snapshots.get(key) ?? { name: key, stamp: m[1], device: m[2], path: null, vectorPath: null, size: 0 };
        if (m[3] === 'seysnap') { s.path = item.path; s.size = item.size; } else s.vectorPath = item.path;
        snapshots.set(key, s);
      }
    }
    for (const list of logs.values()) list.sort((a, b) => a.first - b.first || b.last - a.last);
    this.lastListing = { logs, devices, snapshots: [...snapshots.values()].sort((a, b) => (a.stamp < b.stamp ? -1 : a.stamp > b.stamp ? 1 : 0)) };
    return this.lastListing;
  }

  /**
   * Every complete snapshot (both its files listed) with its vector, oldest first. A vector
   * that can't be read leaves its snapshot out.
   * @param {Listing} listing
   * @returns {Promise<Snapshot[]>}
   */
  async snapshotVectors(listing) {
    /** @type {Snapshot[]} */ const out = [];
    for (const s of listing.snapshots) {
      if (!s.path || !s.vectorPath || this.badSnapshots.has(s.path)) continue;
      if (!this.vectors.has(s.vectorPath)) {
        try {
          const { header, body } = await this.decode(await this.folder.read(s.vectorPath));
          if (header.kind !== 'vector' || header.library !== this.libraryId || header.device !== s.device || header.stamp !== s.stamp || !body?.vector) throw new DamagedFile(`${s.vectorPath} doesn't match its name`);
          this.vectors.set(s.vectorPath, body);
        } catch (e) {
          if (name(e) === 'DamagedFile' || name(e) === 'NewerVersion') { this.vectors.set(s.vectorPath, null); continue; }
          if (name(e) === 'WrongPassphrase') { this.recheck = true; continue; }
          if (/** @type {any} */ (e)?.status === 404) continue; // removed since the listing
          throw e;
        }
      }
      const v = this.vectors.get(s.vectorPath);
      if (v) out.push({ ...s, vector: v.vector, made: timeOf(s.stamp), horizon: String(v.horizon ?? '') });
    }
    return out;
  }

  /* ----------------------------------------------------------------- pull */

  /**
   * A new device (one that has applied nothing from another) starts from the newest
   * snapshot, if there is one, before it sends anything: its changes so far are kept and go
   * on top (spike 2's bootstrap). Returns whether it loaded one.
   * @param {Listing} listing @param {Progress} progress
   */
  async bootstrap(listing, progress) {
    // Only a device new to the library: one that has applied nobody's changes and sent none
    // of its own. (The device that made the library, alone in it, has sent its changes:
    // it never reloads its own snapshot.)
    // Nor from a snapshot it wrote itself (a device starting a library from a restored
    // backup has sent nothing: its snapshot is the library).
    const waiting = !!this.replica.state('awaitingRestore');
    if ((!waiting && (this.replica.hasApplied() || this.replica.sentSeq() > 0)) || !listing.snapshots.some((x) => x.device !== this.deviceId)) return false;
    const vectors = (await this.snapshotVectors(listing)).filter((v) => v.device !== this.deviceId);
    const best = this.chooseSnapshot(listing, vectors);
    return !!best && this.load(best, progress, false);
  }

  /**
   * Applies other devices' new log files, each device's in order, from a listing made just
   * before (or a new one).
   * @param {Progress} [progress]
   * @param {{ listing?: Listing | null, healing?: boolean }} [options]
   */
  async pull(progress = newProgress(), { listing: given = null, healing = false } = {}) {
    const listing = given ?? (await this.listing());
    const vectors = await this.snapshotVectors(listing);
    // This device's own log too, while it reads back what a snapshot didn't hold.
    const sources = [...listing.logs].filter(([device]) => device !== this.deviceId || this.replica.applied(device) < this.replica.sentSeq());
    /** @type {string[]} */ const wanted = [];
    for (const [device, files] of sources) {
      const applied = this.replica.applied(device);
      for (const f of files) if (f.last > applied && !this.refused.has(f.path)) wanted.push(f.path);
    }
    const download = prefetcher(wanted, (path) => this.folder.read(path), LIMITS.downloadsAhead);
    /** @type {Set<string>} */ const stoppedHere = new Set();
    for (const [device, files] of sources) {
      let stopped = false;
      for (const file of files) {
        const applied = this.replica.applied(device);
        if (file.last <= applied) continue; // applied already (or a merged file that overlaps)
        if (file.first > applied + 1) break; // the files before it haven't shown up yet
        const known = this.refused.get(file.path);
        if (known) { progress.stopped.push(known); stopped = true; break; }
        try {
          const { header, body } = await this.decode(await download(file.path));
          if (header.kind !== 'log' || header.library !== this.libraryId || header.device !== device || header.first !== file.first
            || header.last !== file.last || !Array.isArray(body)) {
            throw new DamagedFile(`${file.path} doesn't match its name`);
          }
          const r = this.replica.applyLog(device, file.last, body, { first: header.first, seqs: header.seqs, seen: header.seen });
          if (r.applied) {
            progress.received += body.length;
            for (const t of r.tables) progress.tables.add(t);
          }
        } catch (e) {
          if (!['NewerVersion', 'DamagedFile', 'WrongPassphrase'].includes(name(e))) throw e;
          /** @type {Stop} */ const stop = { device, path: file.path, error: /** @type {Error} */ (e) };
          if (e instanceof NewerVersion) this.refused.set(file.path, stop);
          if (name(e) === 'WrongPassphrase') this.recheck = true; // locked since: library.json says how
          progress.stopped.push(stop);
          stopped = true;
          break;
        }
      }
      if (stopped) stoppedHere.add(device);
      else progress.clean.add(device);
    }
    if (!healing && (await this.gapsLast(listing, vectors, stoppedHere))) await this.heal(listing, vectors, progress);
    return progress;
  }

  /**
   * Whether this device seems to be behind a removed file: another device has changes it
   * hasn't applied (a later log file, a snapshot that includes them, or its device file
   * says it sent them), but its next file isn't there. Usually the listing just hasn't
   * caught up; a gap that lasts was cleaned up while this device was away.
   * @param {Listing} listing @param {Snapshot[]} vectors @param {Set<string>} stopped
   */
  async gapsLast(listing, vectors, stopped) {
    const sent = new Map([...this.infos].filter(([, i]) => i).map(([d, i]) => [d, Number(i.applied?.[d] ?? 0)]));
    const devices = new Set([...listing.logs.keys(), ...vectors.flatMap((v) => Object.keys(v.vector)), ...sent.keys()]);
    let lasting = false;
    for (const d of devices) {
      if (stopped.has(d)) { this.gaps.delete(d); continue; }
      const applied = this.replica.applied(d);
      const files = listing.logs.get(d) ?? [];
      const own = d === this.deviceId;
      const behind = files.some((f) => f.last > applied) || vectors.some((v) => (v.vector[d] ?? 0) > applied)
        || (own ? this.replica.sentSeq() : sent.get(d) ?? 0) > applied;
      const next = files.some((f) => f.first <= applied + 1 && f.last > applied);
      if (behind && !next) {
        const g = this.gaps.get(d) ?? { count: 0, since: this.now(), synced: Number(this.replica.state('syncedAt') ?? 0) };
        g.count += 1;
        this.gaps.set(d, g);
        if (g.count >= LIMITS.pullsBeforeHealing && this.now() - g.since >= LIMITS.gapWait) lasting = true;
      } else {
        this.gaps.delete(d);
      }
    }
    return lasting;
  }

  /**
   * The newest snapshot that leaves no gaps: after loading it, every device's next change
   * is still in a log file (or the snapshot already has all of them). Only snapshots this
   * version can load.
   * @param {Listing} listing @param {Snapshot[]} vectors
   */
  chooseSnapshot(listing, vectors) {
    const devices = new Set([...listing.logs.keys(), ...vectors.flatMap((v) => Object.keys(v.vector))]);
    const usable = (/** @type {Snapshot} */ v) => [...devices].every((d) => {
      const files = listing.logs.get(d) ?? [];
      const have = v.vector[d] ?? 0;
      return files.every((f) => f.last <= have) || files.some((f) => f.first <= have + 1 && f.last > have);
    });
    return vectors.filter((v) => usable(v) && !this.badSnapshots.has(/** @type {string} */ (v.path))).pop() ?? null;
  }

  /** Reloads from a snapshot that covers the gap, or says this device is stuck. @param {Listing} listing @param {Snapshot[]} vectors @param {Progress} progress */
  async heal(listing, vectors, progress) {
    const best = this.chooseSnapshot(listing, vectors);
    const synced = Math.min(...[...this.gaps.values()].map((g) => g.synced || Infinity));
    if (!best || !(await this.load(best, progress, Number.isFinite(synced) ? synced : 0))) {
      if (this.recheck) return; // locked since: the passphrase, not a snapshot, is what's missing
      if (!this.stuck) { this.stuck = true; await this.writeDeviceInfo({ force: true }); }
      return;
    }
    this.gaps.clear();
    this.stuck = false;
    await this.pull(progress, { healing: true });
  }

  /**
   * Replaces the library with a snapshot, keeping this device's own parts and unsent changes
   * (workers/library-ops.js, replaceLibrary). Returns whether it did; a snapshot that can't
   * be read is passed over from then on.
   * @param {Snapshot} s @param {Progress} progress
   * @param {number | false} reload false for a new device; for a device behind a removed file, when it last synced before that
   */
  async load(s, progress, reload) {
    const path = /** @type {string} */ (s.path);
    try {
      // A place that can read a file in pieces (readPieces) never holds it whole.
      /** @type {any} */ const folder = this.folder;
      const source = folder.readPieces ? folder.readPieces(path) : [await this.folder.read(path)];
      const { header, bytes } = await decodeStream(source);
      if (header.kind !== 'snapshot' || header.library !== this.libraryId || header.device !== s.device || header.stamp !== s.stamp) throw new DamagedFile(`${path} doesn't match its name`);
      if (Number(header.schema) > this.replica.schema()) throw new NewerVersion(`a snapshot of library format ${header.schema}`);
      const file = await this.replica.snapshotIn(bytes(!this.key && this.oldKey && header.encryption === 'aes-256-gcm-stream' ? this.oldKey : this.key));
      const { kept } = this.replica.replaceLibrary(file, { before: this.prunedPoint() });
      progress.loaded = { path, kept, reload: reload !== false, synced: reload || 0 };
      for (const t of ['Posts', 'Feeds']) progress.tables.add(t);
      return true;
    } catch (e) {
      if (!['NewerVersion', 'DamagedFile', 'WrongPassphrase'].includes(name(e))) throw e;
      if (name(e) === 'WrongPassphrase') this.recheck = true;
      else this.badSnapshots.add(path);
      return false;
    }
  }

  /* ----------------------------------------------------------------- the whole sync */

  /**
   * One listing; a new device starts from a snapshot; send, then receive; then cleaning
   * up when it's due, and the device file.
   * @param {Progress} [progress]
   */
  async sync(progress = newProgress()) {
    await this.prepare();
    if (this.restartedBy !== null) { progress.restartedBy = this.restartedBy; this.restartedBy = null; }
    const scan = !this.infosRead || this.syncs % LIMITS.devicesEvery === 0;
    this.syncs += 1;
    const listing = await this.listing();
    if (scan) await this.readDevices(listing);
    const by = this.removedBy(this.deviceId, { connectedAt: this.device.connectedAt ?? 0 });
    if (by) throw Object.assign(new LibraryRefused('removed', 'another device removed this one from the library'), { by: this.names.get(by) ?? by });
    const loaded = await this.bootstrap(listing, progress);
    if (this.replica.state('awaitingRestore')) {
      // Restored on another device: nothing goes out or comes in until its snapshot does.
      if (!loaded) return progress;
      this.replica.setState('awaitingRestore', null);
    }
    await this.push(progress, listing);
    await this.pull(progress, { listing });
    if (scan || this.replica.state('snapshotWanted')) await this.tidy(progress);
    await this.writeDeviceInfo();
    const mine = this.lastListing?.logs.get(this.deviceId) ?? [];
    if (mine.length >= LIMITS.logsBeforeCompacting) await this.compact(mine).catch(() => 0); // tried again next time
    if (this.recheck) await this.prepare(); // a file said the library is locked now: say so
    return progress;
  }

  /* ---------------------------------------------------------------- tidy */

  /**
   * What's due after reading every device's file: stamps older than the library's horizon
   * go; this device's files are encrypted if the library was locked since; a snapshot is
   * written if one is due; and files no one needs any more are removed.
   * @param {Progress} progress
   */
  async tidy(progress) {
    const listing = this.lastListing ?? (await this.listing());
    this.horizon = this.ownHorizon(listing);
    this.replica.prune(this.libraryHorizon());
    if (this.key && this.replica.state('encryptedFor') !== this.info?.encryption?.keyId) await this.encryptOwnFiles(listing);
    else if (!this.key && this.oldKey && this.replica.state('encryptedFor')) await this.decryptOwnFiles(listing);
    let vectors = await this.snapshotVectors(listing);
    if (this.replica.state('snapshotWanted') || this.snapshotDue(listing, vectors)) {
      const made = await this.writeSnapshot();
      if (made) {
        this.replica.setState('snapshotWanted', null);
        progress.snapshot = made.path;
        const s = { name: made.name, stamp: made.stamp, device: this.deviceId, path: made.path, vectorPath: made.vectorPath, size: made.size };
        listing.snapshots.push(s);
        vectors = [...vectors, { ...s, vector: made.vector, made: timeOf(made.stamp), horizon: made.horizon }];
      }
    }
    progress.removed += await this.cleanUp(listing, vectors);
  }

  /**
   * This device's horizon, which its device file reports: a stamp below which it has every
   * change any device has made or will make. For each other device, its device file's
   * floors say, for how much of its log, that every later change is above a stamp; how far
   * this device has applied that log picks the floor. A device away longer than 90 days
   * whose log this device has whole doesn't count: if it comes back with changes made
   * meanwhile, it gives them new stamps (push). A device with logs here and no readable
   * file leaves nothing to say ('').
   * @param {Listing} listing
   */
  ownHorizon(listing) {
    let h = this.replica.sendFloor();
    const cutoff = this.now() - LIMITS.activeDays * DAY;
    for (const d of new Set([...listing.logs.keys(), ...this.infos.keys()])) {
      if (d === this.deviceId) continue;
      const info = this.infos.get(d);
      if (!info) return '';
      const applied = this.replica.applied(d);
      if ((Number(info.lastSeen) < cutoff || this.removedBy(d, info)) && applied >= Number(info.applied?.[d] ?? 0)) continue;
      /** @type {unknown[]} */ const reported = Array.isArray(info.floors) ? info.floors : [];
      const floors = reported.filter((f) => Array.isArray(f) && Number(f[0]) <= applied).map((f) => String(/** @type {unknown[]} */ (f)[1]));
      if (!floors.length) return '';
      const floor = floors.sort().pop() ?? '';
      if (floor < h) h = floor;
    }
    return h;
  }

  /**
   * The library's horizon: the lowest horizon of every device seen in the last 90 days,
   * this one's included, and never newer than a day ago. '' while any of them can't say.
   */
  libraryHorizon() {
    let h = this.horizon;
    if (!h) return '';
    const cutoff = this.now() - LIMITS.activeDays * DAY;
    for (const [d, info] of this.infos) {
      if (d === this.deviceId || !info || Number(info.lastSeen) < cutoff || this.removedBy(d, info)) continue;
      if (typeof info.horizon !== 'string' || !info.horizon) return '';
      if (info.horizon < h) h = info.horizon;
    }
    const lag = encode(this.now() - LIMITS.horizonLag, 0, '');
    return h < lag ? h : lag;
  }

  /** The newest horizon any device has pruned its stamps to: a change older than it would be passed over there. */
  prunedPoint() {
    let p = this.replica.pruned();
    for (const info of this.infos.values()) if (info && typeof info.pruned === 'string' && info.pruned > p) p = info.pruned;
    return p;
  }

  /**
   * Whether this device should write a snapshot: it's on the newest version in the
   * library and isn't behind itself, and a device says it's stuck, or the logs since the
   * newest snapshot pass 10 MB or 30 days. One device is asked first (the active one whose
   * id comes first); the others step in once it's twice overdue.
   * @param {Listing} listing @param {Snapshot[]} vectors
   */
  snapshotDue(listing, vectors) {
    if (this.stuck || this.gaps.size) return false; // behind: its copy isn't one to start from
    const recent = this.now() - DAY;
    const others = [...this.infos].filter(([d, i]) => d !== this.deviceId && i);
    const mine = { version: this.device.version ?? '', schema: this.replica.schema() };
    if (others.some(([, i]) => newerVersion(i.version, mine.version) || Number(i.schema ?? 0) > mine.schema)) return false;
    if (others.some(([, i]) => i.stuck && Number(i.lastSeen) >= this.now() - LIMITS.activeDays * DAY)) return true;
    const newest = vectors.at(-1);
    let since = 0;
    for (const [d, files] of listing.logs) for (const f of files) if (f.last > (newest?.vector[d] ?? 0)) since += f.size;
    if (!since) return false;
    const first = [this.deviceId, ...others.filter(([, i]) => Number(i.lastSeen) >= recent && !newerVersion(mine.version, i.version) && Number(i.schema ?? 0) === mine.schema).map(([d]) => d)].sort()[0];
    const turn = first === this.deviceId ? 1 : 2;
    if (since >= LIMITS.snapshotBytes * turn) return true;
    const created = Date.parse(this.info?.created ?? '');
    const made = newest?.made ?? (Number.isNaN(created) ? this.now() : created);
    return this.now() - made >= LIMITS.snapshotDays * DAY * turn;
  }

  /**
   * Writes a snapshot of this library: the database file, emptied of this device's parts,
   * streamed out in 1 MiB pieces (encrypted in a locked library), then its vector, which
   * marks it complete. Null if this device has changes not yet sent.
   *
   * It goes up through the place's writePieces (sync/folder.js, writeInPieces: a
   * provider's resumable upload, or the folder on this computer's file as it's written),
   * which needs its size first, so the file is encoded once to learn it (the same every
   * time; only the random bytes differ), then again as it's sent: it's never held whole.
   */
  async writeSnapshot() {
    await this.push(); // so the snapshot never includes changes that aren't in the folder
    const out = this.replica.snapshotOut();
    if (!out) return null;
    try {
      const stamp = this.replica.newStamp().slice(0, 14);
      const base = `snapshots/${stamp}-${this.deviceId}`;
      const header = { kind: 'snapshot', library: this.libraryId, device: this.deviceId, stamp, schema: out.schema };
      let size = 0;
      for await (const p of encodeStream(header, out.pages(), this.key)) size += p.length;
      let sent = 0;
      const pieces = (async function* (/** @type {AsyncIterable<Uint8Array>} */ p) { for await (const x of p) { sent += x.length; yield x; } }(encodeStream(header, out.pages(), this.key)));
      await writeInPieces(this.folder, `${base}.seysnap`, pieces, size);
      if (sent !== size) throw new Error(`the snapshot came to ${sent} bytes, not ${size}`);
      const vector = { vector: out.vector, horizon: out.horizon, schema: out.schema, version: this.device.version ?? '', bytes: out.bytes, size };
      await this.folder.write(`${base}.vector.json`, await encodeFile({ kind: 'vector', library: this.libraryId, device: this.deviceId, stamp }, vector, this.key));
      this.vectors.set(`${base}.vector.json`, vector);
      return { name: `${stamp}-${this.deviceId}`, stamp, path: `${base}.seysnap`, vectorPath: `${base}.vector.json`, size, vector: out.vector, horizon: out.horizon };
    } finally {
      out.close();
    }
  }

  /**
   * Removes what no device needs any more (spike 2): this device's log files that every
   * device seen in the last 90 days has applied and both kept snapshots include, and
   * snapshots beyond the newest two (vector first, so a half-removed snapshot is never
   * counted). A snapshot that never got its vector, or whose vector can't be read, goes
   * once it's a day old. Nothing goes while any device's file can't be read. Returns how
   * many files went.
   * @param {Listing} listing @param {Snapshot[]} vectors
   */
  async cleanUp(listing, vectors) {
    let removed = 0;
    const kept = vectors.slice(-LIMITS.snapshotsKept);
    const old = this.now() - DAY;
    for (const s of listing.snapshots) {
      const complete = vectors.some((v) => v.name === s.name);
      const gone = complete ? !kept.some((v) => v.name === s.name) : timeOf(s.stamp) < old;
      if (!gone) continue;
      if (s.vectorPath) await this.folder.remove(s.vectorPath);
      if (s.path) await this.folder.remove(s.path);
      removed += 1;
    }
    if (!kept.length) return removed; // until a snapshot includes them, a new device needs every log
    if ([...new Set([...listing.logs.keys(), ...listing.devices])].some((d) => d !== this.deviceId && !this.infos.get(d))) return removed;
    // What this device hasn't read back of its own log since loading a snapshot stays too.
    let safe = Math.min(...kept.map((v) => v.vector[this.deviceId] ?? 0), this.replica.applied(this.deviceId));
    const cutoff = this.now() - LIMITS.activeDays * DAY;
    for (const [d, info] of this.infos) {
      if (d === this.deviceId || !info || Number(info.lastSeen) < cutoff || this.removedBy(d, info)) continue;
      safe = Math.min(safe, Number(info.applied?.[this.deviceId] ?? 0));
    }
    for (const f of listing.logs.get(this.deviceId) ?? []) {
      if (f.last <= safe) { await this.folder.remove(f.path); removed += 1; }
    }
    return removed;
  }

  /**
   * Once a library is locked, each device writes its own log files that aren't encrypted
   * again, encrypted, under the same names, and removes its snapshots that aren't; done
   * once per key. (The device that locked it also writes a fresh snapshot: syncLock.)
   * @param {Listing} listing
   */
  async encryptOwnFiles(listing) {
    for (const f of listing.logs.get(this.deviceId) ?? []) {
      const bytes = await this.folder.read(f.path);
      if (readHeader(bytes).header.encryption !== 'none') continue;
      const { body } = await decodeFile(bytes, null);
      await this.folder.write(f.path, await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first: f.first, last: f.last }, body, this.key));
    }
    for (const s of listing.snapshots.filter((x) => x.device === this.deviceId)) {
      let locked = false;
      try { locked = !!s.vectorPath && readHeader(await this.folder.read(s.vectorPath)).header.encryption !== 'none'; } catch (e) { if (/** @type {any} */ (e)?.status !== 404 && name(e) !== 'DamagedFile') throw e; }
      if (locked) continue;
      if (s.vectorPath) await this.folder.remove(s.vectorPath);
      if (s.path) await this.folder.remove(s.path);
      listing.snapshots = listing.snapshots.filter((x) => x !== s);
    }
    this.replica.setState('encryptedFor', this.info?.encryption?.keyId ?? '');
    await this.writeDeviceInfo({ force: true });
  }

  /**
   * Once a library's passphrase is removed, each device writes its own encrypted log files
   * again without encryption, and removes its encrypted snapshots, writing a fresh one.
   * @param {Listing} listing
   */
  async decryptOwnFiles(listing) {
    for (const f of listing.logs.get(this.deviceId) ?? []) {
      const bytes = await this.folder.read(f.path);
      if (readHeader(bytes).header.encryption === 'none') continue;
      const { body } = await decodeFile(bytes, this.oldKey);
      await this.folder.write(f.path, await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first: f.first, last: f.last }, body, null));
    }
    for (const s of listing.snapshots.filter((x) => x.device === this.deviceId)) {
      let plain = false;
      try { plain = !!s.vectorPath && readHeader(await this.folder.read(s.vectorPath)).header.encryption === 'none'; } catch (e) { if (/** @type {any} */ (e)?.status !== 404 && name(e) !== 'DamagedFile') throw e; }
      if (plain) continue;
      if (s.vectorPath) await this.folder.remove(s.vectorPath);
      if (s.path) await this.folder.remove(s.path);
      listing.snapshots = listing.snapshots.filter((x) => x !== s);
      this.replica.setState('snapshotWanted', 1);
    }
    this.replica.setState('encryptedFor', null);
    await this.writeDeviceInfo({ force: true });
  }

  /**
   * A file in the folder, read: with the library's key in a locked library; without one
   * otherwise, except a file still encrypted with the key the library had before its
   * passphrase was removed (nobody without that key could have written one).
   * @param {Uint8Array} bytes
   */
  decode(bytes) {
    if (!this.key && this.oldKey && readHeader(bytes).header.encryption === 'aes-256-gcm') return decodeFile(bytes, this.oldKey);
    return decodeFile(bytes, this.key);
  }

  /**
   * Merges this device's small log files into larger ones, up to 5,000 numbers each.
   * Only files that follow on from each other are merged, so a file a late listing hid
   * can never end up inside a merged one without its changes. A device that already
   * applied some of them applies the overlap again, which changes nothing. Returns how
   * many files were merged.
   * @param {LogFile[]} mine this device's log files, in order
   */
  async compact(mine) {
    const sent = this.replica.sentSeq();
    /** @type {LogFile[][]} */ const groups = [];
    /** @type {LogFile[]} */ let group = [];
    let span = 0;
    let reach = 0;
    for (const f of mine.filter((x) => x.last <= sent)) {
      const n = f.last - f.first + 1;
      if (!group.length || f.first > reach + 1 || span + n > LIMITS.changesPerLog) {
        if (group.length > 1) groups.push(group);
        group = []; span = 0; reach = 0;
      }
      group.push(f);
      span += n;
      reach = Math.max(reach, f.last);
    }
    if (group.length > 1) groups.push(group);
    let merged = 0;
    for (const g of groups) {
      const first = g[0].first;
      const last = Math.max(...g.map((f) => f.last));
      /** @type {unknown[]} */ const changes = [];
      for (const f of g) {
        const { header, body } = await this.decode(await this.folder.read(f.path));
        if (header.kind !== 'log' || header.device !== this.deviceId || header.library !== this.libraryId || !Array.isArray(body)) throw new DamagedFile(`${f.path} doesn't match its name`);
        changes.push(...body);
      }
      const path = logPath(this.deviceId, first, last);
      await this.folder.write(path, await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first, last }, changes, this.key));
      for (const f of g) if (f.path !== path) await this.folder.remove(f.path);
      merged += g.length;
    }
    return merged;
  }

  /* ------------------------------------------------------------- devices */

  /**
   * What this device tells the others: who it is, its version, how far it has applied
   * each device's log (its own: how far it has sent), its horizon and the horizon it has
   * pruned to, its sending floors, and whether it's stuck behind a removed file. Written
   * when that changes, and at least hourly while it syncs, so "last seen" stays current.
   */
  async writeDeviceInfo({ force = false } = {}) {
    const applied = { ...this.replica.appliedAll(), [this.deviceId]: this.replica.sentSeq() };
    const removes = this.device.removes ?? {};
    const key = JSON.stringify([applied, this.device.name, this.stuck, this.horizon, this.replica.pruned(), !!this.key, removes, this.device.connectedAt]);
    if (!force && key === this.infoKey && this.now() - this.infoAt < LIMITS.deviceFileEvery) return false;
    const info = {
      device: this.deviceId, name: this.device.name ?? this.deviceId, version: this.device.version ?? '', schema: this.device.schema ?? null,
      format: FORMAT, lastSeen: this.now(), applied, stuck: this.stuck, horizon: this.horizon, pruned: this.replica.pruned(), floors: this.replica.checkpoint(),
      connectedAt: this.device.connectedAt ?? 0, removes,
    };
    await this.folder.write(`devices/${this.deviceId}.json`, await encodeFile({ kind: 'device', library: this.libraryId, device: this.deviceId }, info, this.key));
    this.replica.setState('published', this.libraryId);
    this.infoKey = key;
    this.infoAt = this.now();
    return true;
  }

  /** Reads every other device's file (null for one that can't be read). @param {Listing} listing */
  async readDevices(listing) {
    /** @type {Map<string, any>} */ const infos = new Map();
    await Promise.all(listing.devices.filter((d) => d !== this.deviceId).map(async (d) => { infos.set(d, await this.deviceInfo(d)); }));
    this.infos = infos;
    this.infosRead = true;
    for (const [d, info] of infos) if (info?.name) this.names.set(d, String(info.name).slice(0, 80));
  }

  /** Another device's file, or null if it can't be read. @param {string} device */
  async deviceInfo(device) {
    try {
      const { header, body } = await this.decode(await this.folder.read(`devices/${device}.json`));
      return header.kind === 'device' && header.device === device && header.library === this.libraryId ? body : null;
    } catch (e) {
      if (name(e) === 'WrongPassphrase') this.recheck = true;
      return null;
    }
  }

  /**
   * Which device removed a device from the library since it last connected, or null. A
   * removal is kept in the remover's own device file (only a device holding the library's
   * key can write one in a locked library), and holds for that device until it connects
   * again: then its connectedAt is newer.
   * @param {string} device @param {any} info that device's file (its connectedAt)
   */
  removedBy(device, info) {
    const since = Number(info?.connectedAt ?? 0);
    if (device !== this.deviceId && Number(this.device.removes?.[device] ?? 0) > since) return this.deviceId;
    for (const [d, other] of this.infos) if (d !== device && Number(other?.removes?.[device] ?? 0) > since) return d;
    return null;
  }

  /**
   * The library's devices as last read, for Settings: this one first, then the others
   * newest first, each with its name, version, when it last synced, and whether it was
   * removed (and by which device). A device whose file can't be read is listed unnamed.
   */
  devices() {
    const others = [...this.infos].map(([d, info]) => {
      const by = this.removedBy(d, info);
      return { id: d, here: false, name: info?.name ? String(info.name).slice(0, 80) : '', version: String(info?.version ?? ''), lastSeen: Number(info?.lastSeen) || 0, removed: Boolean(by), removedBy: by ? (by === this.deviceId ? this.device.name ?? '' : this.names.get(by) ?? '') : '' };
    }).sort((a, b) => b.lastSeen - a.lastSeen);
    return [{ id: this.deviceId, name: this.device.name ?? '', version: this.device.version ?? '', lastSeen: this.now(), here: true, removed: false, removedBy: '' }, ...others];
  }

  /** What another device is called, for the Logs. @param {string} device */
  async deviceName(device) {
    if (!this.names.has(device)) {
      const info = await this.deviceInfo(device);
      if (!info?.name) return device;
      this.names.set(device, String(info.name).slice(0, 80));
    }
    return /** @type {string} */ (this.names.get(device));
  }
}

/* ------------------------------------------------------------------ library.json */

/** Why a folder's library can't be used: old-format, newer-format, locked, not-seymour or other-library. */
export class LibraryRefused extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(message); this.name = 'LibraryRefused'; this.code = code; }
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
const text = (/** @type {unknown} */ o) => new TextEncoder().encode(JSON.stringify(o, null, 2));

/** @param {LibraryFolder} folder @returns {Promise<any>} library.json, or null if there isn't one */
export async function readLibraryFile(folder) {
  let bytes;
  try { bytes = await folder.read('library.json'); } catch (e) {
    if (/** @type {any} */ (e)?.status === 404 || name(e) === 'NotFound') return null;
    throw e;
  }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new LibraryRefused('not-seymour', 'library.json is not a Seymour library'); }
}

/**
 * Makes the library in this folder the restored one (docs/sync.md, "Restoring a backup"):
 * library.json first, with the epoch one higher and who restored it, so every other device
 * stops at its next sync and waits for the restored library's snapshot; then every other
 * file goes. Device removals made on any device are returned first, so the device that
 * restored keeps them: a removed device stays removed.
 * @param {LibraryFolder} folder @param {any} info library.json as it is @param {number} epoch @param {{ device: string, at: number, key: CryptoKey | null }} by
 * @returns {Promise<Record<string, number>>} every device's removals, gathered
 */
export async function takeOverLibrary(folder, info, epoch, { device, at, key }) {
  const files = await folder.list();
  /** @type {Record<string, number>} */ const removes = {};
  for (const f of files.filter((x) => /^devices\/[^/]+\.json$/.test(x.path))) {
    try {
      const { body } = await decodeFile(await folder.read(f.path), key);
      for (const [d, when] of Object.entries(body?.removes ?? {})) if (Number(when) > (removes[d] ?? 0)) removes[d] = Number(when);
    } catch { /* unreadable: nothing to keep from it */ }
  }
  // Tried again after a failure part way: library.json may say so already. Until this
  // device's snapshot is up, no other device writes anything new, so every other file is
  // still the old library's.
  if ((Number(info.epoch) || 0) < epoch) await writeLibraryFile(folder, { ...info, epoch, restored: { device: String(device).slice(0, 80), at } });
  for (const f of files) {
    if (f.path === 'library.json') continue;
    await folder.remove(f.path).catch((e) => { if (/** @type {any} */ (e)?.status !== 404 && name(e) !== 'NotFound') throw e; });
  }
  return removes;
}

/** Writes library.json: when a library is locked, or its passphrase changes. @param {LibraryFolder} folder @param {any} info */
export const writeLibraryFile = (folder, info) => folder.write('library.json', text(info));

/**
 * Throws unless this version can sync the library. A locked one is refused unless
 * `locked` says the caller can open it (it holds the key, or has the passphrase).
 * @param {any} info @param {{ locked?: boolean }} [options]
 */
export function checkLibrary(info, { locked = false } = {}) {
  if (!info || info.app !== 'Seymour' || typeof info.id !== 'string') throw new LibraryRefused('not-seymour', 'library.json is not a Seymour library');
  if (info.format === 1) throw new LibraryRefused('old-format', 'a library from spike 2 (format 1)');
  if (typeof info.format !== 'number' || info.format > FORMAT) throw new LibraryRefused('newer-format', `a library in format ${info.format}`);
  if (info.encryption && (typeof info.encryption !== 'object' || info.encryption.kdf?.name !== 'argon2id' || typeof info.encryption.keyId !== 'string')) throw new LibraryRefused('newer-format', 'a library locked in a way this version doesn\'t know');
  if (info.encryption && !locked) throw new LibraryRefused('locked', 'a library locked with a passphrase');
  return info;
}

/**
 * The library in this folder, made if there's none yet (locked, if `lock` makes its
 * encryption). Two devices making one at the same moment in the same folder agree on the
 * first (ifAbsent).
 * @param {LibraryFolder} folder
 * @param {{ name: string, now?: () => number, lock?: ((id: string) => Promise<any>) | null }} options
 */
export async function openLibraryFolder(folder, { name: libraryName, now = () => Date.now(), lock = null }) {
  let info = await readLibraryFile(folder);
  if (!info) {
    const id = randomId();
    const made = { app: 'Seymour', format: FORMAT, id, name: libraryName, created: new Date(now()).toISOString(), encryption: lock ? await lock(id) : null };
    try {
      await folder.write('library.json', text(made), { ifAbsent: true });
      info = made;
    } catch (e) {
      if (name(e) !== 'Conflict') throw e;
      info = await readLibraryFile(folder);
    }
  }
  return checkLibrary(info, { locked: true });
}
