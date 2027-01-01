// The encrypted library on this device. Rows are kept by "Table|Key" with their links written as keys.
//
//   log    each change, sealed, one entry after another. A change is saved once its entry is written.
//   pages  512 sealed pages; a row's page comes from a hash of its name, so sizes are all that shows from outside.
//   meta   'lock' (the wrapped keys), 'contents' (sealed: every page's version and where the log starts).
//
// Now and then the log is folded into the pages in one commit. Each box is bound to its library, its place and its version, so a
// page put back from an older copy, moved or cut out is noticed instead of believed. Nothing is ever written over what can't be read.
import { changeLock, lockIn, lockOut, newLock, openBytes, openLock, random, seal, sealBytes, unseal } from './crypt.js';

export const PAGES = 512; const FOLD_AT = 150; const FOLD_BYTES = 3e6;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const pageOf = (id) => hash(id) % PAGES;
const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Only one window writes at a time. Without the browser's locks (tests), a line of promises. */
export function lineUp(name) { if (globalThis.navigator?.locks) return (f) => navigator.locks.request(name, f); let last = Promise.resolve(); return (f) => { const p = last.then(f, f); last = p.catch(() => {}); return p; }; }

export class Library {
  /** @param {any} disk openIdb() or memoryIdb()  @param {{ turn?: Function, channel?: any }} [o] */
  constructor(disk, { turn = lineUp('seymour-library'), channel = null } = {}) { this.disk = disk; this.turn = turn; this.channel = channel; this.key = null; this.seen = 0; this.bytes = 0; this.entries = 0; this.damaged = []; this.onOther = null; this.onStale = null; if (channel) channel.onmessage = (e) => { if (!this.key) return; if (e.data === 'locked') this.onStale?.('locked'); else if (e.data === 'erased') this.onStale?.('erased'); else this.catchUp().catch(() => {}); }; }
  async exists() { return !!(await this.disk.get('meta', 'lock')); }
  about(what) { return `${this.id}|${what}`; }
  async create(password, code) {
    const id = hex(random(16)); const { key, lock } = await newLock(password, code, id);
    await this.turn(async () => { if (await this.exists()) throw new Error('There is already a library on this device.'); this.id = id; await this.disk.commit([['clear', 'pages'], ['clear', 'log'], ['clear', 'files'], ['put', 'meta', 'lock', lock], ['put', 'meta', 'contents', await seal(key, `${id}|contents`, { from: 1, pages: {} })]]); });
    this.key = key; this.seen = 0; this.entries = 0; this.bytes = 0; this.damaged = [];
  }
  /** The lock as a file for your other devices: the wrapped keys, and a proof that whoever wrote it had the library open. */
  async lockFile() { const lock = lockOut(await this.disk.get('meta', 'lock')); return { format: 3, app: 'seymour-next', lock, proof: lockOut(await seal(this.key, this.about('lock-proof'), lock)) }; }
  /** Starts this device with a library another one already has. False when the password or recovery code is wrong. Never on top of a library that is here. */
  async join(file, secret) {
    const lock = lockFrom(file); const key = await openLock(lock, secret); if (!key) return false; const id = lock.library;
    await this.turn(async () => { if (await this.exists()) throw new Error('There is already a library on this device.'); this.id = id; await this.disk.commit([['clear', 'pages'], ['clear', 'log'], ['clear', 'files'], ['put', 'meta', 'lock', lock], ['put', 'meta', 'contents', await seal(key, `${id}|contents`, { from: 1, pages: {} })]]); });
    this.key = key; this.seen = 0; this.entries = 0; this.bytes = 0; this.damaged = []; return true;
  }
  /** Takes over a password changed on another device. Only a newer lock for this same library, written by someone who had it open. */
  async follows(file) {
    const lock = lockFrom(file); if (lock.library !== this.id) throw new Error('That folder holds another library.');
    return this.turn(async () => { const mine = await this.disk.get('meta', 'lock'); if (!((lock.changedAt ?? 0) > (mine.changedAt ?? 0))) return false; const said = await unseal(this.key, this.about('lock-proof'), lockIn(file.proof)).catch(() => null); if (JSON.stringify(said) !== JSON.stringify(file.lock)) throw new Error('The lock in that folder was not made by one of your devices, so it was left alone.'); await this.disk.commit([['put', 'meta', 'lock', lock], ['del', 'meta', 'stay']]); return true; });
  }
  /** True when the password or the recovery code is right. */
  async unlock(secret) { const lock = await this.disk.get('meta', 'lock'); const key = lock && (await openLock(lock, secret)); if (!key) return false; this.id = lock.library; this.key = key; return true; }
  /** Is this the password, without changing anything? */
  async check(secret) { const lock = await this.disk.get('meta', 'lock'); return !!lock && !!(await openLock(lock, secret)); }
  async change(secret, next) { return this.turn(async () => { const lock = await this.disk.get('meta', 'lock'); const made = await changeLock(lock, secret, next); if (!made) return false; await this.disk.commit([['put', 'meta', 'lock', made], ['del', 'meta', 'stay']]); return true; }); }
  /** Keeps this device open for a while: the browser holds the key, which can't be read out again, only used. */
  async stay(ms) { await this.disk.commit([['put', 'meta', 'stay', { key: this.key, library: this.id, until: Date.now() + ms }]]); }
  async stayUntil() { return (await this.disk.get('meta', 'stay'))?.until ?? 0; }
  async stayed() { const s = await this.disk.get('meta', 'stay'); const lock = await this.disk.get('meta', 'lock'); if (!s?.key || !lock || s.library !== lock.library || !(s.until > Date.now()) || s.until - Date.now() > 24 * 36e5) { if (s) await this.disk.commit([['del', 'meta', 'stay']]); return false; } this.id = s.library; this.key = s.key; return true; }
  async forget({ everywhere = true } = {}) { this.key = null; await this.disk.commit([['del', 'meta', 'stay']]); if (everywhere) this.channel?.postMessage('locked'); }

  async contents() { return unseal(this.key, this.about('contents'), await this.disk.get('meta', 'contents')); }
  /** Every row: { "Table|Key": row }. What can't be read is listed in `damaged`, and stays as it is on the device. */
  async load() {
    return this.turn(async () => {
      const rows = new Map(); this.damaged = []; let c; try { c = await this.contents(); } catch { this.damaged.push('contents'); c = null; }
      const pages = await this.disk.all('pages'); const have = new Set(pages.map(([n]) => n)); if (c) for (const n of Object.keys(c.pages)) if (!have.has(Number(n))) this.damaged.push(`page ${n}`);
      await Promise.all(pages.map(async ([n, box]) => { try { for (const [id, r] of Object.entries(await unseal(this.key, this.about(`page|${n}|${c ? c.pages[n] : box.v}`), box))) rows.set(id, r); } catch { this.damaged.push(`page ${n}`); } }));
      const log = await this.disk.all('log', c?.from); let want = c?.from ?? log[0]?.[0] ?? 1; this.bytes = 0; this.entries = log.length; const made = await Promise.all(log.map(([n, box]) => unseal(this.key, this.about(`log|${n}`), box).catch(() => null)));
      for (const [i, [n, box]] of log.entries()) { if (n !== want) this.damaged.push(`changes ${want} to ${n - 1}`); want = n + 1; this.bytes += box.data.length; if (!made[i]) { this.damaged.push(`change ${n}`); continue; } for (const [id, r] of Object.entries(made[i].rows)) if (r === null) rows.delete(id); else rows.set(id, r); }
      this.seen = want - 1; return rows;
    });
  }
  /** Adds one change to the log. rows: { "Table|Key": row or null }, or a function that gives them once other windows' changes are in. also: { name: value } kept in the same step, as keep() does, or a function that gives it. */
  async write(rows, by = null, also = null) {
    if (!this.key) throw new Error('The library is locked.');
    const n = await this.turn(async () => { await this.follow(); const got = typeof rows === 'function' ? rows() : rows; if (!Object.keys(got).length) return 0; const at = this.seen + 1; const box = await seal(this.key, this.about(`log|${at}`), { at: Date.now(), by, rows: got }); const own = typeof also === 'function' ? await also(got) : also; const more = await Promise.all(Object.entries(own ?? {}).map(async ([name, v]) => ['put', 'meta', `own|${name}`, await seal(this.key, this.about(`own|${name}`), v)])); await this.disk.commit([['add', 'log', at, box], ...more]); this.seen = at; this.entries++; this.bytes += box.data.length; return at; });
    if (n) this.channel?.postMessage(n); if (this.entries >= FOLD_AT || this.bytes > FOLD_BYTES) await this.fold().catch((e) => { if (e.name !== 'Full') throw e; }); return n;
  }
  /** Reads what other windows wrote since. Inside a turn. */
  async follow() {
    const c = await this.contents().catch(() => null); if (c && c.from > this.seen + 1) { this.onStale?.('folded'); throw Object.assign(new Error('Another window moved ahead. Seymour is opening again.'), { name: 'Stale' }); }
    for (const [n, box] of await this.disk.all('log', this.seen + 1)) { const x = await unseal(this.key, this.about(`log|${n}`), box); this.seen = n; this.entries++; this.bytes += box.data.length; this.onOther?.(x.rows); }
  }
  catchUp() { return this.turn(() => this.follow()); }
  /** Folds the log into the pages. One commit, so stopping halfway leaves everything as it was. */
  async fold() {
    if (this.damaged.length) return false;
    return this.turn(async () => {
      const c = await this.contents(); const log = await this.disk.all('log', c.from); if (!log.length) return false; const last = log.at(-1)[0]; const by = new Map(); let want = c.from;
      for (const [n, box] of log) { if (n !== want++) throw new Error('A change is missing, so the pages were left alone.'); const x = await unseal(this.key, this.about(`log|${n}`), box); for (const [id, r] of Object.entries(x.rows)) { const p = pageOf(id); (by.get(p) ?? by.set(p, new Map()).get(p)).set(id, r); } }
      const ops = []; const pages = { ...c.pages };
      for (const [p, changes] of by) { const old = c.pages[p] === undefined ? {} : await unseal(this.key, this.about(`page|${p}|${c.pages[p]}`), await this.disk.get('pages', p)); for (const [id, r] of changes) if (r === null) delete old[id]; else old[id] = r; const v = last; if (Object.keys(old).length) { pages[p] = v; ops.push(['put', 'pages', p, { v, ...(await seal(this.key, this.about(`page|${p}|${v}`), old)) }]); } else { delete pages[p]; ops.push(['del', 'pages', p]); } }
      ops.push(['put', 'meta', 'contents', await seal(this.key, this.about('contents'), { from: last + 1, pages, foldedAt: Date.now() })]); for (const [n] of log) ops.push(['del', 'log', n]);
      await this.disk.commit(ops); this.seen = Math.max(this.seen, last); this.entries = 0; this.bytes = 0; return true;
    });
  }
  /** Files (photos, papers) are sealed one by one under the row that names them. */
  async putFile(id, bytes) { await this.disk.commit([['put', 'files', id, await sealBytes(this.key, this.about(`file|${id}`), bytes)]]); }
  async getFile(id) { const b = await this.disk.get('files', id); return b ? openBytes(this.key, this.about(`file|${id}`), b) : null; }
  async dropFile(id) { await this.disk.commit([['del', 'files', id]]); }
  fileIds() { return this.disk.keys('files'); }
  /** Small things about this device alone, sealed too. */
  async keep(name, value) { await this.disk.commit([value === null ? ['del', 'meta', `own|${name}`] : ['put', 'meta', `own|${name}`, await seal(this.key, this.about(`own|${name}`), value)]]); }
  async kept(name) { const b = await this.disk.get('meta', `own|${name}`); return b ? unseal(this.key, this.about(`own|${name}`), b) : null; }
  /** Moves a kept list onto the end of another in one step, and returns all of it. Nothing is ever in neither. */
  async shift(from, to) { return this.turn(async () => { const l = [...new Set([...((await this.kept(to)) ?? []), ...((await this.kept(from)) ?? [])])]; await this.disk.commit([['put', 'meta', `own|${to}`, await seal(this.key, this.about(`own|${to}`), l)], ['del', 'meta', `own|${from}`]]); return l; }); }
  /** Everything on this device, gone. */
  async erase() { this.key = null; await this.turn(() => this.disk.commit([['clear', 'meta'], ['clear', 'pages'], ['clear', 'log'], ['clear', 'files']])); this.channel?.postMessage('erased'); }
}
/** A lock read from a folder, which may hold anything. Nothing is tried with a password until it has the right shape. */
function lockFrom(file) { if (file?.format > 3) throw new Error('A newer Seymour made that library. Update this one first.'); let lock = null; try { lock = lockIn(file.lock); } catch { /* said below */ } const ok = (w) => w?.salt instanceof Uint8Array && w.iv instanceof Uint8Array && w.data instanceof Uint8Array && w.kdf; if (file?.app !== 'seymour-next' || !/^[0-9a-f]{32}$/.test(lock?.library ?? '') || !ok(lock.pass) || !ok(lock.code)) throw new Error('That folder holds nothing this Seymour can open.'); return lock; }
