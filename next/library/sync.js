// Keeps one library the same on several devices through a folder they all reach: one on this computer, or in your own cloud
// storage. The folder only ever holds sealed files, and each device writes only its own, so nothing is ever written over.
//
//   logs/<device>-<number>.sey        this device's changes, numbered from 1, never edited
//   snapshots/<device>-<number>.sey   everything a device knew once it had written that many, and how far it had read the others
//   files/<key>.sey                   big files, such as recordings (share-files.js)
//
// Every file is sealed with the library's key and bound to its library and its name, so one can't stand in for another. A folder
// can be slow, late, or fail after it worked. Every step can stop anywhere and be done again (docs/security-and-sync.md, "Sync").
import { seal, unseal } from './crypt.js';
import { Clock, Merge, Newer, STAMP, newDevice } from './merge.js';

/** Changes in one file. */
export const MOST = 2000;
/** This many files of its own, and a device puts them together. */
export const TOGETHER = 40;
const NAME = /^(logs|snapshots)\/([a-z2-7]{12})-(\d{8})\.sey$/; const START = [83, 69, 89, 78, 49]; // SEYN1
const pad = (n) => String(n).padStart(8, '0'); export const logName = (d, n) => `logs/${d}-${pad(n)}.sey`; export const snapName = (d, n) => `snapshots/${d}-${pad(n)}.sey`;
export const pack = (box) => { const u = new Uint8Array(17 + box.data.length); u.set(START); u.set(box.iv, 5); u.set(box.data, 17); return u; };
export const unpack = (u) => { if (u.length < 34 || START.some((b, i) => u[i] !== b)) throw new Error('That is not one of Seymour\'s files.'); return { iv: u.slice(5, 17), data: u.slice(17) }; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); const absent = (e) => e.status === 404 || e.name === 'NotFound';

export class Sync {
  /**
   * @param {{ folder: any, library: string, key: CryptoKey, tables: any, kept?: any, keep: (x: any) => Promise<any>, built?: any, leave?: any, now?: () => number, together?: number }} o
   * folder: list(), read(path), write(path, bytes, { ifAbsent }), remove(path), as sync/folder.js and sync/cloud/ give them.
   * kept: what keep() was last given. It is saved before anything is sent, so nothing is ever sent twice under two names.
   */
  constructor({ folder, library, key, tables, kept = null, keep, built, leave, now, together = TOGETHER }) {
    this.together = together; this.folder = folder; this.library = library; this.key = key; this.keep = keep; this.device = kept?.device ?? newDevice(); this.merge = new Merge(tables, { state: kept?.state ?? null, built, leave }); this.clock = new Clock(this.device, { now, count: kept?.count ?? 0 });
    this.sent = kept?.sent ?? 0; this.seen = { ...kept?.seen }; this.waiting = kept?.waiting ?? []; this.covered = kept?.covered ?? 0; this.lost = []; this.problems = [];
  }
  about(path) { return `${this.library}|sync|${path}`; }
  async open(path) { return unseal(this.key, this.about(path), unpack(await this.folder.read(path))); }
  async shut(path, value) { return pack(await seal(this.key, this.about(path), value)); }
  save() { return this.keep({ device: this.device, count: this.clock.count, sent: this.sent, seen: { ...this.seen }, waiting: this.waiting, covered: this.covered, state: this.merge.save() }); }

  /** Something changed here: changes from merge.tell() or merge.add(). Kept at once; the next round sends them. */
  async add(changes) { if (!changes.length) return; for (let i = 0; i < changes.length; i += MOST) this.waiting.push(changes.slice(i, i + MOST)); await this.save(); }

  /** One round: reads what others wrote, sends what waits here, and tidies. Returns { read, sent, lost, problems }. */
  async round() {
    this.lost = []; this.problems = []; const was = this.sent; const list = (await this.folder.list(['logs', 'snapshots'])).map((f) => ({ f, m: NAME.exec(f.path) })).filter((x) => x.m && !x.f.offline && x.f.size !== 0);
    const logs = new Map(); const snaps = []; for (const { m: [path, kind, device, n] } of list) { if (kind === 'logs') (logs.get(device) ?? logs.set(device, new Set()).get(device)).add(Number(n)); else snaps.push({ path, device, n: Number(n) }); }
    const read = await this.take(logs, snaps); if (read) await this.save(); await this.send(); await this.tidy(logs.get(this.device) ?? new Set(), snaps);
    return { read, sent: this.sent - was, lost: this.lost, problems: this.problems };
  }
  stop(device, e, path) { this.problems.push({ device, path, why: e instanceof Newer ? 'newer' : e.name === 'Ahead' ? 'clock' : 'damaged', say: e.message }); }
  async take(logs, snaps) {
    let read = 0; const missing = (d) => { const have = logs.get(d); return !!have && !have.has((this.seen[d] ?? 0) + 1) && Math.max(...have) > (this.seen[d] ?? 0); };
    // A snapshot is read only when it says more than the files that are left: on a new device, or after a long time away.
    const tried = new Set(); for (const s of [...snaps].sort((a, b) => b.n - a.n)) {
      if (s.device === this.device || tried.has(s.device) || s.n <= (this.seen[s.device] ?? 0)) continue; if (Object.keys(this.seen).length && !missing(s.device) && logs.get(s.device)?.has((this.seen[s.device] ?? 0) + 1)) continue; tried.add(s.device);
      try { const x = await this.open(s.path); this.far(x.state.flatMap(([, r]) => [r.p, r.d, ...Object.values(r.g).map((m) => m.slice(1))].filter(Boolean))); const trial = new Merge(new Map(), {}); trial.kinds = this.merge.kinds; trial.absorb(x.state); this.merge.absorb(x.state); for (const [d, n] of Object.entries({ ...x.seen, [s.device]: s.n })) if (d !== this.device && n > (this.seen[d] ?? 0)) this.seen[d] = n; read++; } catch (e) { if (this.transient(e)) throw e; if (!absent(e)) this.stop(s.device, e, s.path); }
    }
    for (const [d, have] of logs) {
      if (d === this.device) continue;
      for (let n = (this.seen[d] ?? 0) + 1; have.has(n); n++) {
        const path = logName(d, n); let list; try { list = await this.open(path); if (!Array.isArray(list)) throw new Error('That is not a list of changes.'); for (const c of list) this.merge.look(c); this.far(list.map((c) => c.h)); } catch (e) { if (this.transient(e)) throw e; if (!absent(e)) this.stop(d, e, path); break; }
        for (const c of list) this.lost.push(...this.merge.apply(c).map((l) => ({ ...l, at: c.h }))); this.seen[d] = n; read++;
      }
    }
    return read;
  }
  /** Everything else is about the file itself, so only that device waits. */
  transient(e) { return !absent(e) && !(e instanceof Newer) && (e.status !== undefined || ['FolderError', 'NetworkError', 'SignedOut', 'NeedsPermission', 'Network', 'TypeError'].includes(e.name)); }
  far(stamps) { for (const h of stamps) { if (!STAMP.test(h)) throw new Error('That is not a change Seymour can read.'); if (!this.clock.near(h)) throw Object.assign(new Error('The clock on one of your devices is more than a day off. Set it, and the changes come in.'), { name: 'Ahead' }); } }

  async send() {
    while (this.waiting.length) {
      const path = logName(this.device, this.sent + 1); const list = this.waiting[0];
      try { await this.folder.write(path, await this.shut(path, list), { ifAbsent: true }); } catch (e) {
        if (e.name !== 'Conflict') throw e; // It worked last time and only the answer was lost, or this device was copied and its twin wrote first.
        const there = await this.open(path).catch((x) => { if (this.transient(x)) throw x; return null; }); if (!same(there, JSON.parse(JSON.stringify(list)))) { this.again(); await this.save(); continue; }
      }
      this.sent++; this.waiting.shift(); await this.save();
    }
  }
  /** Two devices may never write as one: a browser profile that was copied goes on under a name of its own, and reads its twin like any other. */
  again() { this.seen[this.device] = this.sent; this.device = newDevice(); this.clock = new Clock(this.device, { now: this.clock.now, count: this.clock.count }); this.sent = 0; this.covered = 0; }

  /** Puts this device's files together once there are many. The new one is read back before any old one goes. */
  async tidy(mine, snaps) {
    if (this.sent - this.covered >= this.together) { const path = snapName(this.device, this.sent); await this.folder.write(path, await this.shut(path, { state: this.merge.save(), seen: this.seen })); const x = await this.open(path); if (x.state.length !== this.merge.rows.size) return; this.covered = this.sent; await this.save(); return; }
    // One round later, so that whoever listed the folder a moment ago still finds what it listed.
    if (!this.covered || !snaps.some((s) => s.device === this.device && s.n === this.covered)) return; for (const n of mine) if (n <= this.covered) await this.folder.remove(logName(this.device, n)); for (const s of snaps) if (s.device === this.device && s.n < this.covered) await this.folder.remove(s.path);
  }
}
