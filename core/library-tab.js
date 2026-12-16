// A library on this device, from the page's side (docs/architecture.md, "The library
// worker"): the tab in charge runs the worker; every other tab sends it requests over a
// BroadcastChannel. Ported from spike 6, which proved it on real phones, with the real
// operations in place of the spike's. What it keeps from the spike:
//
// - In charge = holding the Web Lock. Every tab queues for it, so when the tab in charge
//   closes, the next tab opens the library and takes over. No tab opens the files
//   without the lock.
// - A tab keeps each request until it's answered, and sends it again whenever a new tab
//   takes charge; writes carry a request id the library records, so a write sent twice
//   applies once.
// - After each write, the tab in charge tells every tab what changed (which tables), so
//   lists and counts everywhere stay current.
// - Hand-over: a hidden tab in charge hands over to the tab being used; a frozen tab lets
//   go of the files first; a stuck tab is taken over after a few seconds.

import { signal } from '@preact/signals';
import { scriptURL } from './trusted.js';

/** How long opening the library may take before the frame says it's slow. */
const SLOW_OPEN = 20_000;
const ANSWER_WAIT = 4000;
const REOPEN_WAIT = 3000;
const RESEND_AFTER = 2000;
const now = () => performance.now();

/** @typedef {import('../workers/library-ops.js').LocalChange} LocalChange */
/** @typedef {{ role: string, leader: string | null, tab: string, open: boolean, error: string | null, slow: boolean }} LibraryState */

export class Library {
  /**
   * @param {{ worker: string, name?: string, library?: string }} options
   *   worker: the library worker's script (workers/library.js or library-v2.js); name: the
   *   lock and channel its tabs share, so tabs of the first build and of the new frame
   *   never take charge of each other's files; library: the library's file in the pool
   */
  constructor({ worker, name = 'seymour-library', library = 'default' }) {
    this.workerUrl = worker;
    this.lockName = name;
    this.library = library;
    this.tab = crypto.randomUUID().slice(0, 6);
    this.role = 'starting'; // starting | leader | follower | handing-over | taking-over
    /** @type {{ tab: string, visible: boolean } | null} */ this.leader = null;
    /** @type {Map<string, any>} */ this.pending = new Map();
    /** @type {Map<number, (r: any) => void>} */ this.workerCalls = new Map();
    this.seq = 0;
    /** @type {Worker | null} */ this.worker = null;
    this.queued = false;
    /** @type {Set<(tables: string[], op?: string) => void>} */ this.listeners = new Set();
    /** Why this tab couldn't open the library, after a few tries in a row with no tab holding it (a browser without the storage it needs); a tab handing over fails once or twice, and isn't that. */
    /** @type {string | null} */ this.error = null;
    this.failures = 0;
    /** Opening has taken longer than it should (SLOW_OPEN), with no answer yet: said, never stopped, since an old phone's first open can be slow. */
    this.slow = false;
    /** @type {import('@preact/signals').Signal<LibraryState>} */
    this.state = signal({ role: this.role, leader: null, tab: this.tab, open: false, error: null, slow: false });
    this.channel = new BroadcastChannel(name);
    this.channel.onmessage = ({ data }) => this.receive(data);
    /** @type {any} */ this.release = null;
    /** @type {any} */ this.wanting = null;
    /** @type {any} */ this.lastWant = null;
    /** @type {any} */ this.wantTimer = null;
    /** @type {number | null} */ this.leaderLeftAt = null;
    this.leaderLeftWhy = 'closed';
    /** @type {number | null} */ this.wokeAt = null;
    /** @type {any} */ this.info = null;
  }

  get visible() { return document.visibilityState === 'visible'; }

  publish() { this.state.value = { role: this.role, leader: this.leader?.tab ?? null, tab: this.tab, open: !!this.leader, error: this.leader ? null : this.error, slow: !this.leader && this.slow }; }

  send(/** @type {Record<string, unknown>} */ message) { this.channel.postMessage({ ...message, from: this.tab, at: now() }); }

  start() {
    this.send({ type: 'hello', visible: this.visible });
    this.queue();
    setInterval(() => this.watch(), 500);
    document.addEventListener('visibilitychange', () => this.visibilityChanged());
    document.addEventListener('freeze', () => this.frozen());
    document.addEventListener('resume', () => this.resumed());
    addEventListener('pagehide', () => this.send({ type: 'leaving', wasLeader: this.role === 'leader', why: 'closed' }));
    this.publish();
    return this;
  }

  /**
   * Called with the tables that changed, after any write in any tab. In the tab in charge
   * it also hears which operation wrote them (a change made here, a sync...).
   */
  onChange(/** @type {(tables: string[], op?: string) => void} */ fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed(/** @type {string[]} */ tables, /** @type {string | undefined} */ op = undefined) { for (const fn of this.listeners) fn(tables, op); }

  /* ------------------------------------------------------------------ being in charge */

  queue() {
    if (this.queued) return;
    this.queued = true;
    navigator.locks.request(this.lockName, async () => {
      this.queued = false;
      const why = this.leaderLeftAt ? this.leaderLeftWhy : this.wokeAt && now() - this.wokeAt < 30_000 ? 'woke' : this.leader && this.leader.tab !== this.tab ? 'released' : 'first';
      return this.hold(await this.lead(why));
    }).catch((e) => this.lost(e));
  }

  steal(/** @type {string} */ reason) {
    navigator.locks.request(this.lockName, { steal: true }, async () => this.hold(await this.lead(reason))).catch((e) => this.lost(e));
  }

  hold(/** @type {boolean} */ opened) {
    if (!opened) { setTimeout(() => this.queue(), 1000); return undefined; }
    return new Promise((resolve) => { this.release = resolve; });
  }

  frozen() {
    if (!['leader', 'taking-over', 'handing-over'].includes(this.role)) return;
    this.worker?.terminate();
    this.worker = null;
    this.failWorkerCalls('This tab was frozen.');
    this.role = 'follower';
    this.leader = null;
    this.send({ type: 'leaving', wasLeader: true, why: 'frozen' });
    this.release?.();
    this.release = null;
    this.publish();
  }

  resumed() {
    this.wokeAt = now();
    this.send({ type: 'hello', visible: this.visible });
    this.queue();
  }

  watch() {
    if (this.role !== 'follower' || !this.leader) return;
    const t = now();
    let unanswered = false;
    for (const [requestId, entry] of this.pending) {
      if (entry.acked) continue;
      if (t - entry.firstToLeader > ANSWER_WAIT) unanswered = true;
      if (entry.lastSent == null || t - entry.lastSent > RESEND_AFTER) this.dispatch(requestId, entry);
    }
    if (unanswered && this.visible && !this.wanting) this.takeCharge('unanswered');
  }

  lost(/** @type {any} */ error) {
    if (error?.name !== 'AbortError') { console.warn('Library lock:', error); return; }
    this.worker?.terminate();
    this.worker = null;
    this.failWorkerCalls('This tab is no longer in charge.');
    if (['leader', 'handing-over', 'taking-over'].includes(this.role)) this.role = 'follower';
    this.publish();
    this.queue();
    if (this.leader && this.leader.tab !== this.tab) for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
  }

  async lead(/** @type {string} */ reason) {
    this.role = 'taking-over';
    this.publish();
    this.worker = new Worker(scriptURL(this.workerUrl), { type: 'module', name: 'library' });
    this.worker.onmessage = ({ data }) => {
      const call = this.workerCalls.get(data.id);
      if (!call) return;
      this.workerCalls.delete(data.id);
      call(data);
    };
    // A watchdog (quality plan, "An open that never answers"): when the worker hasn't
    // answered in a while (Firefox, when SQLite's code never arrives), the frame says so
    // with Reload, rather than staying blank.
    const watch = setTimeout(() => { this.slow = true; this.publish(); }, SLOW_OPEN);
    const opened = await this.callWorker('open', { library: this.library });
    clearTimeout(watch);
    this.slow = false;
    if (!this.worker) {
      if (this.role === 'taking-over') { this.role = 'follower'; this.publish(); }
      return false;
    }
    if (!opened.ok) {
      console.error("Couldn't open the library:", opened.error);
      this.failures += 1;
      if (this.failures >= 3) this.error = String(opened.error);
      this.worker?.terminate();
      this.worker = null;
      this.role = 'follower';
      this.publish();
      return false;
    }
    this.info = opened.result;
    this.error = null;
    this.failures = 0;
    this.role = 'leader';
    this.leader = { tab: this.tab, visible: this.visible };
    this.leaderLeftAt = null;
    this.wokeAt = null;
    this.send({ type: 'leader', visible: this.visible, reason });
    this.publish();
    for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
    return true;
  }

  /** @type {Map<string, (args: any) => Promise<unknown>>} */
  handlers = new Map();
  /** @type {Map<string, Promise<any>>} */
  served = new Map();

  callWorker(/** @type {string} */ op, /** @type {any} */ args) {
    return new Promise((resolve) => {
      if (!this.worker) { resolve({ ok: false, error: 'No library in this tab.' }); return; }
      const id = (this.seq += 1);
      this.workerCalls.set(id, resolve);
      this.worker.postMessage({ id, op, args });
    });
  }

  failWorkerCalls(/** @type {string} */ error) {
    for (const [, resolve] of this.workerCalls) resolve({ ok: false, error, dropped: true });
    this.workerCalls.clear();
  }

  async handOver(/** @type {string} */ to) {
    if (this.role !== 'leader') return;
    this.role = 'handing-over';
    this.publish();
    await this.callWorker('close', {});
    this.worker?.terminate();
    this.worker = null;
    this.send({ type: 'released', to });
    setTimeout(async () => {
      if (this.role !== 'handing-over') return;
      if (!(await this.lead('resumed'))) { this.release?.(); setTimeout(() => this.queue(), 1000); }
    }, REOPEN_WAIT);
  }

  takeCharge(/** @type {string} */ reason) {
    if (this.role === 'leader' || this.role === 'taking-over') return;
    this.wanting = { reason, since: now() };
    this.lastWant = this.wanting;
    this.send({ type: 'want-charge', reason, visible: this.visible });
    clearTimeout(this.wantTimer);
    this.wantTimer = setTimeout(() => {
      if (this.wanting && this.role === 'follower') { this.wanting = null; this.steal(`${reason} (no answer)`); }
    }, ANSWER_WAIT);
  }

  visibilityChanged() {
    this.send({ type: 'visibility', visible: this.visible });
    if (this.role === 'leader' && this.leader) this.leader.visible = this.visible;
    if (this.visible && this.role === 'follower' && this.leader && !this.leader.visible) this.takeCharge('shown');
  }

  /* ------------------------------------------------------------------ messages */

  receive(/** @type {any} */ m) {
    switch (m.type) {
      case 'hello':
        if (this.role === 'leader') this.send({ type: 'leader', visible: this.visible, reason: 'hello' });
        break;
      case 'leaving':
        if (m.wasLeader) { this.leaderLeftAt = now(); this.leaderLeftWhy = m.why || 'closed'; this.leader = null; this.publish(); }
        break;
      case 'visibility':
        if (this.leader && this.leader.tab === m.from) this.leader.visible = m.visible;
        if (this.leader?.tab === m.from && !m.visible && this.visible && this.role === 'follower') this.takeCharge('shown');
        break;
      case 'leader': {
        this.leaderLeftAt = null;
        if (this.role !== 'leader' && this.role !== 'taking-over') this.role = 'follower';
        const resend = this.leader?.tab !== m.from || m.reason !== 'hello';
        this.leader = { tab: m.from, visible: m.visible };
        if (this.wanting && m.from !== this.tab) { this.wanting = null; clearTimeout(this.wantTimer); }
        this.publish();
        if (resend) for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
        if (this.visible && this.role === 'follower' && !m.visible && m.from !== this.tab
          && !['asked', 'hello'].includes(String(m.reason).replace(' (no answer)', ''))) this.takeCharge('shown');
        break;
      }
      case 'want-charge':
        if (this.role !== 'leader') break;
        if (this.visible && m.reason === 'shown') break;
        this.handOver(m.from);
        break;
      case 'released':
        if (m.to === this.tab && this.role === 'follower') {
          clearTimeout(this.wantTimer);
          const want = this.wanting ?? this.lastWant;
          this.wanting = null;
          this.steal(want?.reason ?? 'asked');
        }
        break;
      case 'request':
        if (m.to === this.tab && this.role === 'leader') this.serve(m);
        break;
      case 'ack':
        if (m.to === this.tab && this.pending.has(m.requestId)) this.pending.get(m.requestId).acked = true;
        break;
      case 'response':
        if (m.to === this.tab) this.answer(m.requestId, m);
        break;
      case 'changed':
        this.changed(m.tables ?? []);
        break;
      default:
    }
  }

  /* ------------------------------------------------------------------ requests */

  /**
   * Runs an operation on the library, wherever it is. Writes get a request id the
   * library records, so they apply once however many times they're sent.
   * @param {string} op
   * @param {Record<string, unknown>} [args]
   * @returns {Promise<any>} the operation's result
   */
  request(op, args = {}, { write = false } = {}) {
    const requestId = `${this.tab}-${(this.seq += 1)}`;
    if (write) args = { ...args, requestId };
    return new Promise((resolve, reject) => {
      const entry = { op, args, write, resolve, reject, first: now(), sent: 0, acked: false, lastSent: null, leaderTab: null, firstToLeader: 0 };
      this.pending.set(requestId, entry);
      this.dispatch(requestId, entry);
    });
  }

  dispatch(/** @type {string} */ requestId, /** @type {any} */ entry) {
    if (this.role === 'leader') {
      entry.sent += 1;
      this.run(entry.op, entry.args).then((r) => this.answer(requestId, r));
    } else if (this.leader && this.role === 'follower') {
      entry.sent += 1;
      entry.acked = false;
      entry.lastSent = now();
      const leader = this.leader;
      if (entry.leaderTab !== leader.tab) { entry.leaderTab = leader.tab; entry.firstToLeader = entry.lastSent; }
      this.send({ type: 'request', to: leader.tab, requestId, op: entry.op, args: entry.args });
    }
  }

  /**
   * An operation the tab in charge runs in the page rather than the worker (checking
   * feeds, subscribing): it fetches, then writes through the library like anything else.
   * Any tab can ask for it; a repeat of the same request runs once.
   * @param {string} op
   * @param {(args: any) => Promise<unknown>} fn
   */
  handle(op, fn) { this.handlers.set(op, fn); }

  async run(/** @type {string} */ op, /** @type {any} */ args) {
    const handler = this.handlers.get(op);
    if (handler) {
      const requestId = args?.requestId;
      if (requestId && this.served.has(requestId)) return this.served.get(requestId);
      const p = handler(args).then((result) => ({ ok: true, result }), (e) => ({ ok: false, error: String(e?.message ?? e) }));
      if (requestId) this.served.set(requestId, p);
      return p;
    }
    const r = await this.callWorker(op, args);
    if (r.ok && r.result?.applied) {
      const tables = r.result.tables ?? [];
      this.send({ type: 'changed', tables });
      this.changed(tables, op);
    }
    return r;
  }

  async serve(/** @type {any} */ m) {
    this.send({ type: 'ack', to: m.from, requestId: m.requestId });
    const r = await this.run(m.op, m.args);
    if (r.dropped) return;
    this.send({ type: 'response', to: m.from, requestId: m.requestId, ok: r.ok, result: r.result, error: r.error });
  }

  answer(/** @type {string} */ requestId, /** @type {any} */ r) {
    const entry = this.pending.get(requestId);
    if (!entry || r.dropped) return;
    this.pending.delete(requestId);
    if (r.ok) entry.resolve(r.result);
    else entry.reject(new Error(r.error));
  }

  /* ------------------------------------------------------------------ what the app calls */

  /** A named query (db/v2/queries.js). */
  query(/** @type {string} */ name, /** @type {Record<string, unknown>} */ params = {}) { return this.request('query', { name, params }); }
  /** A read of more than one statement, by name (Search, the Context panel). */
  call(/** @type {string} */ name, /** @type {Record<string, unknown>} */ params = {}) { return this.request('call', { name, params }); }
  /** Changes made here: through the merge and into the outbox. */
  change(/** @type {LocalChange[]} */ changes) { return this.request('change', { changes }, { write: true }); }
  /** Columns that stay on this device. */
  deviceWrite(/** @type {{ table: string, key: string, values: Record<string, unknown> }[]} */ writes) { return this.request('deviceWrite', { writes }, { write: true }); }
  /** This device's offline copies (OfflineCopies; never synced): put, set and del, as workers/library-ops.js takes them. */
  offline(/** @type {any[]} */ writes) { return this.request('offline', { writes }, { write: true }); }
  /** Fetched transcripts and read articles' whole text let go on this device (Settings, Storage). */
  clearFetched(/** @type {{ transcripts?: boolean, wholeText?: boolean }} */ what) { return this.request('clearFetched', { what }, { write: true }); }
  /** The dates events happen on, worked out on this device (EventDates). */
  eventDates(/** @type {{ item: string, dates: [number, number | null][] }[]} */ writes) { return this.request('eventDates', { writes }, { write: true }); }
  /** A thread's posts as this device read them (ThreadPosts; never synced), each write replacing one thread's. */
  workCache(/** @type {{ source: string, id: string, body: unknown }[]} */ writes) { return this.request('workCache', { writes }, { write: true }); }
  titleCache(/** @type {{ kind: string, id: string, country?: string, body: unknown }[]} */ writes) { return this.request('titleCache', { writes }, { write: true }); }
  threadPosts(/** @type {{ item: string, posts: { id: string, parent: string | null, author: string | null, at: number, html: string, likes: number | null, original: number, position: number }[] }[]} */ writes) { return this.request('threadPosts', { writes }, { write: true }); }
  logEvent(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { return this.request('logEvent', { code, params, extra }, { write: true }); }
  logProblem(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { return this.request('logProblem', { code, params, extra }, { write: true }); }
  logClear(/** @type {string} */ signal, /** @type {any} */ extra) { return this.request('logClear', { signal, extra }, { write: true }); }
  /** One request that left the device, for the requests log (0.18.2; db/logbook.js request). */
  logRequest(/** @type {any} */ details) { return this.request('logRequest', { details }, { write: true }); }
  /** Old log entries and requests let go (db/logbook.js purge). */
  logPurge(/** @type {any} */ opts) { return this.request('logPurge', { opts }, { write: true }); }
  /** The requests log emptied. */
  logClearRequests() { return this.request('logClearRequests', {}, { write: true }); }
  /* Sync (docs/sync.md; R14): the place is the sign-in or folder this browser keeps for the library. */
  /** What the place just chosen holds: { libraries: [{ name, locked, devices }] } or an error. */
  syncPeek() { return this.request('syncPeek', {}, { write: true }); }
  /** Connects to the place's library (makes one, named, if there's none), with its passphrase if it's locked. */
  syncConnect(/** @type {{ provider: string, deviceName?: string, passphrase?: string, name?: string }} */ how) { return this.request('syncConnect', how, { write: true }); }
  /** Sends what's waiting and reads what's new. */
  sync() { return this.request('sync', {}, { write: true }); }
  /** What syncs, as switches: the kinds this device keeps to itself; one turned back on settles. @param {string[]} kinds */
  syncHold(kinds) { return this.request('syncHold', { kinds }, { write: true }); }
  /** Stops syncing; this device keeps its library. */
  syncDisconnect() { return this.request('syncDisconnect', {}, { write: true }); }
  /** Removes another device from the library it syncs: it stops syncing the next time it opens. */
  syncRemoveDevice(/** @type {string} */ device) { return this.request('syncRemoveDevice', { device }, { write: true }); }
  /** Locks the library this device syncs with a passphrase (every file encrypted from then on). */
  syncLock(/** @type {string} */ passphrase) { return this.request('syncLock', { passphrase }, { write: true }); }
  /** Unlocks a locked library on this device (another device set its passphrase). */
  syncUnlock(/** @type {string} */ passphrase) { return this.request('syncUnlock', { passphrase }, { write: true }); }
  /** Changes the passphrase: the current one, then the new. */
  syncChangePassphrase(/** @type {string} */ current, /** @type {string} */ next) { return this.request('syncChangePassphrase', { current, next }, { write: true }); }
  /** The whole library as one file (a Blob), with when it was made and what's in it. */
  backupOut(/** @type {{ device?: string }} */ about = {}) { return this.request('backupOut', about, { write: true }); }
  /** What a backup file says it holds, before anything changes. */
  backupPeek(/** @type {Blob} */ file) { return this.request('backupPeek', { file }); }
  /** Automatic backups in the cloud: listed, and made when due or asked. @param {{ make?: 'due' | 'now' | false, every?: number, keep?: number, device?: string }} o */
  cloudBackups(o = {}) { return this.request('cloudBackups', o, { write: true }); }
  /** One of the cloud's backups, as a file for Restore. @param {string} name */
  cloudBackupRead(name) { return this.request('cloudBackupRead', { name }); }
  /** Replaces this library with a backup, once the whole file checks out (not while it syncs). */
  restoreBackup(/** @type {Blob} */ file) { return this.request('restoreBackup', { file }, { write: true }); }
  /** Brings an import in, keeping what it made so Undo can take it out (R15). */
  importRun(/** @type {{ app: string, what: string, file?: string, changes: LocalChange[] }} */ run) { return this.request('importRun', { run }, { write: true }); }
  /** AntennaPod's database export, read in the worker (it has SQLite): its tables' rows, or null. */
  readAntennaPod(/** @type {Blob} */ file) { return this.request('readAntennaPod', { file }); }
  /** Undoes an import: what it made goes to the Trash. */
  importUndo(/** @type {number} */ id) { return this.request('importUndo', { id }, { write: true }); }
  /** Deletes the library's files from the cloud it syncs with: every other device stops too. */
  syncDeleteFolder() { return this.request('syncDeleteFolder', {}, { write: true }); }
  /** Calendar feeds (R15 step 6): their files written to the cloud folder, links made when asked, or taken away. */
  calendarFeeds(/** @type {{ write?: { name: string, text: string }[], share?: boolean, remove?: string[] }} */ o) { return this.request('calendarFeeds', o, { write: true }); }
  sharedLists(/** @type {{ write?: { name: string, text: string }[], share?: boolean, remove?: string[] }} */ o) { return this.request('sharedLists', o, { write: true }); }
  /** Clears what came from syncing, keeping what was made here and not yet sent; once disconnected. */
  clearSynced() { return this.request('clearSynced', {}, { write: true }); }
  /** Clears the whole library from this device (the page clears the rest and reloads). */
  wipe() { return this.request('wipe', {}, { write: true }); }
  /** Removes the passphrase, with the current one: files are written again without it; other devices carry on. */
  syncRemovePassphrase(/** @type {string} */ current) { return this.request('syncRemovePassphrase', { current }, { write: true }); }
}
