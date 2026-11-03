// Moves changes between this device's library and the library's folder (docs/sync.md),
// ported from spike 2's syncer (spikes/02-sync/engine/syncer.js) onto the real library:
// changes merge by sync/merge.js, wait in SyncOutbox, and how far each device's log has
// been applied is SyncApplied. The folder holds:
//
//   library.json                            which library, its format (2)
//   devices/<device>.json                   each device: name, version, last seen, how far it has applied each log
//   logs/<device>-<first>-<last>.seylog     a device's changes, numbered, never edited
//
// Pushing turns waiting changes into a new log file, up to 5,000 at a time, then lets
// those outbox rows go. Pulling lists the folder and applies each other device's log
// files in order, one file per transaction. What spike 2 proved still holds:
//
//   - Each device writes only its own files, so no two devices write the same file.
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
// Until snapshots come, a new device joins by reading every log, so no log is removed
// for good; a device does merge its own small log files into larger ones.

import { encodeFile, decodeFile, DamagedFile, NewerVersion, FORMAT } from './codec.js';

const SEQ_WIDTH = 10;
const pad = (/** @type {number} */ n) => String(n).padStart(SEQ_WIDTH, '0');
const LOG_RE = /^logs\/([a-z2-7]{12})-(\d{10})-(\d{10})\.seylog$/;
const DEVICE_RE = /^devices\/([a-z2-7]{12})\.json$/;
const logPath = (/** @type {string} */ device, /** @type {number} */ first, /** @type {number} */ last) => `logs/${device}-${pad(first)}-${pad(last)}.seylog`;

export const LIMITS = {
  changesPerLog: 5000, // keeps a log file around a megabyte at most
  logsBeforeCompacting: 50, // a device merges its own small logs once it has this many
  downloadsAhead: 4,
  deviceFileEvery: 3600_000, // a device file is rewritten when its progress changes, or this often
};

/** @typedef {import('./folder.js').LibraryFolder} LibraryFolder */
/** @typedef {{ path: string, first: number, last: number, size: number }} LogFile */
/** @typedef {{ device: string, path: string, error: Error }} Stop a device's log that stopped at a file */
/**
 * @typedef {object} Progress what one sync did, kept up to date as it goes, so a sync that
 *   fails partway still says what it changed
 * @property {number} sent
 * @property {number} received
 * @property {Set<string>} tables the tables changes arrived in
 * @property {Stop[]} stopped
 * @property {Set<string>} clean devices whose logs applied with nothing refused
 */
/**
 * This device's library, as the syncer sees it (workers/library-ops.js).
 * @typedef {object} Replica
 * @property {string} deviceId
 * @property {(limit: number) => { first: number, last: number, changes: unknown[] } | null} outboxBatch the next waiting changes, numbered first..last
 * @property {(last: number) => void} markSent those changes are in the folder: their outbox rows go
 * @property {() => number} sentSeq the number of the last change this device has sent
 * @property {(device: string) => number} applied how far this library has applied that device's log
 * @property {() => Record<string, number>} appliedAll
 * @property {(device: string, last: number, changes: unknown[]) => { applied: boolean, tables: string[] }} applyLog
 */

/** @returns {Progress} */
export const newProgress = () => ({ sent: 0, received: 0, tables: new Set(), stopped: [], clean: new Set() });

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

export class Syncer {
  /**
   * @param {{ replica: Replica, folder: LibraryFolder, libraryId: string, device?: { name?: string, version?: string, schema?: number }, now?: () => number }} options
   */
  constructor({ replica, folder, libraryId, device = {}, now = () => Date.now() }) {
    this.replica = replica;
    this.folder = folder;
    this.libraryId = libraryId;
    this.device = device;
    this.now = now;
    this.deviceId = replica.deviceId;
    /** @type {Map<string, Stop>} files refused as from a newer version: they can't change until this device updates */
    this.refused = new Map();
    /** @type {Map<string, string>} other devices' names, from their device files */
    this.names = new Map();
    this.infoKey = '';
    this.infoAt = 0;
    /** @type {{ logs: Map<string, LogFile[]>, devices: string[] } | null} */
    this.lastListing = null;
  }

  /* ----------------------------------------------------------------- push */

  /** Sends every waiting change, a log file at a time. Returns how many were sent. @param {Progress} [progress] */
  async push(progress = newProgress()) {
    let sent = 0;
    for (;;) {
      const batch = this.replica.outboxBatch(LIMITS.changesPerLog);
      if (!batch) break;
      const bytes = await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first: batch.first, last: batch.last }, batch.changes);
      // The same name and the same changes if this follows a write that failed, or
      // seemed to.
      await this.folder.write(logPath(this.deviceId, batch.first, batch.last), bytes);
      this.replica.markSent(batch.last);
      sent += batch.changes.length;
      progress.sent += batch.changes.length; // kept as it goes, in case a later file fails
    }
    return sent;
  }

  /* -------------------------------------------------------------- listing */

  async listing() {
    /** @type {Map<string, LogFile[]>} */ const logs = new Map();
    /** @type {string[]} */ const devices = [];
    for (const item of await this.folder.list()) {
      if (item.offline) continue; // still on its way to this computer
      let m;
      if ((m = LOG_RE.exec(item.path))) {
        const [, device, first, last] = m;
        if (!logs.has(device)) logs.set(device, []);
        /** @type {LogFile[]} */ (logs.get(device)).push({ path: item.path, first: Number(first), last: Number(last), size: item.size });
      } else if ((m = DEVICE_RE.exec(item.path))) {
        devices.push(m[1]);
      }
    }
    for (const list of logs.values()) list.sort((a, b) => a.first - b.first || b.last - a.last);
    this.lastListing = { logs, devices };
    return this.lastListing;
  }

  /* ----------------------------------------------------------------- pull */

  /** Applies other devices' new log files, each device's in order. @param {Progress} [progress] */
  async pull(progress = newProgress()) {
    const { logs } = await this.listing();
    const others = [...logs].filter(([device]) => device !== this.deviceId);
    /** @type {string[]} */ const wanted = [];
    for (const [device, files] of others) {
      const applied = this.replica.applied(device);
      for (const f of files) if (f.last > applied && !this.refused.has(f.path)) wanted.push(f.path);
    }
    const download = prefetcher(wanted, (path) => this.folder.read(path), LIMITS.downloadsAhead);
    for (const [device, files] of others) {
      let stopped = false;
      for (const file of files) {
        const applied = this.replica.applied(device);
        if (file.last <= applied) continue; // applied already (or a merged file that overlaps)
        if (file.first > applied + 1) break; // the files before it haven't shown up yet
        const known = this.refused.get(file.path);
        if (known) { progress.stopped.push(known); stopped = true; break; }
        try {
          const { header, body } = await decodeFile(await download(file.path));
          if (header.kind !== 'log' || header.library !== this.libraryId || header.device !== device || header.first !== file.first
            || header.last !== file.last || !Array.isArray(body)) {
            throw new DamagedFile(`${file.path} doesn't match its name`);
          }
          const r = this.replica.applyLog(device, file.last, body);
          if (r.applied) {
            progress.received += body.length;
            for (const t of r.tables) progress.tables.add(t);
          }
        } catch (e) {
          if (name(e) !== 'NewerVersion' && name(e) !== 'DamagedFile') throw e;
          /** @type {Stop} */ const stop = { device, path: file.path, error: /** @type {Error} */ (e) };
          if (e instanceof NewerVersion) this.refused.set(file.path, stop);
          progress.stopped.push(stop);
          stopped = true;
          break;
        }
      }
      if (!stopped) progress.clean.add(device);
    }
    return progress;
  }

  /** Send first, then receive; then the device file, and tidying when it's due. @param {Progress} [progress] */
  async sync(progress = newProgress()) {
    await this.push(progress);
    await this.pull(progress);
    await this.writeDeviceInfo();
    const mine = this.lastListing?.logs.get(this.deviceId) ?? [];
    if (mine.length >= LIMITS.logsBeforeCompacting) await this.compact(mine).catch(() => 0); // tried again next time
    return progress;
  }

  /* ---------------------------------------------------------------- tidy */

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
        const { header, body } = await decodeFile(await this.folder.read(f.path));
        if (header.kind !== 'log' || header.device !== this.deviceId || header.library !== this.libraryId || !Array.isArray(body)) throw new DamagedFile(`${f.path} doesn't match its name`);
        changes.push(...body);
      }
      const path = logPath(this.deviceId, first, last);
      await this.folder.write(path, await encodeFile({ kind: 'log', library: this.libraryId, device: this.deviceId, first, last }, changes));
      for (const f of g) if (f.path !== path) await this.folder.remove(f.path);
      merged += g.length;
    }
    return merged;
  }

  /* ------------------------------------------------------------- devices */

  /**
   * What this device tells the others: who it is, its version, and how far it has applied
   * each device's log (its own: how far it has sent). Written when that changes, and at
   * least hourly while it syncs, so "last seen" stays current.
   */
  async writeDeviceInfo({ force = false } = {}) {
    const applied = { ...this.replica.appliedAll(), [this.deviceId]: this.replica.sentSeq() };
    const key = JSON.stringify([applied, this.device.name]);
    if (!force && key === this.infoKey && this.now() - this.infoAt < LIMITS.deviceFileEvery) return false;
    const info = {
      device: this.deviceId, name: this.device.name ?? this.deviceId, version: this.device.version ?? '', schema: this.device.schema ?? null,
      format: FORMAT, lastSeen: this.now(), applied,
    };
    await this.folder.write(`devices/${this.deviceId}.json`, await encodeFile({ kind: 'device', library: this.libraryId, device: this.deviceId }, info));
    this.infoKey = key;
    this.infoAt = this.now();
    return true;
  }

  /** Another device's file, or null if it can't be read. @param {string} device */
  async deviceInfo(device) {
    try {
      const { header, body } = await decodeFile(await this.folder.read(`devices/${device}.json`));
      return header.kind === 'device' && header.device === device ? body : null;
    } catch { return null; }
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

/** Throws unless this version can sync the library. @param {any} info */
export function checkLibrary(info) {
  if (!info || info.app !== 'Seymour' || typeof info.id !== 'string') throw new LibraryRefused('not-seymour', 'library.json is not a Seymour library');
  if (info.format === 1) throw new LibraryRefused('old-format', 'a library from spike 2 (format 1)');
  if (typeof info.format !== 'number' || info.format > FORMAT) throw new LibraryRefused('newer-format', `a library in format ${info.format}`);
  if (info.encryption) throw new LibraryRefused('locked', 'a library locked with a passphrase');
  return info;
}

/**
 * The library in this folder, made if there's none yet. Two devices making one at the same
 * moment in the same folder agree on the first (ifAbsent).
 * @param {LibraryFolder} folder
 * @param {{ name: string, now?: () => number }} options
 */
export async function openLibraryFolder(folder, { name: libraryName, now = () => Date.now() }) {
  let info = await readLibraryFile(folder);
  if (!info) {
    const made = { app: 'Seymour', format: FORMAT, id: randomId(), name: libraryName, created: new Date(now()).toISOString(), encryption: null };
    try {
      await folder.write('library.json', text(made), { ifAbsent: true });
      info = made;
    } catch (e) {
      if (name(e) !== 'Conflict') throw e;
      info = await readLibraryFile(folder);
    }
  }
  return checkLibrary(info);
}
