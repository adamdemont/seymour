// Spike 6: several tabs sharing one library.
//
// Only one tab at a time can hold the database's files (spike 1), so one tab is "in
// charge": it runs the database worker, and every other tab sends it requests. The real
// app's design, in miniature:
//
// - In charge = holding the Web Lock "seymour-spike6-library". Every tab queues for it, so
//   when the tab in charge closes, the browser hands the lock to the next tab, which
//   opens the database and takes over. No tab ever opens the files without the lock.
// - Requests and answers travel on a BroadcastChannel, addressed by tab id. A tab keeps
//   each request until it's answered, and sends it again whenever a new tab takes charge.
// - Writes carry a request id that the database records in the same transaction, so a
//   write sent twice (to the old tab in charge and again to the new one) applies once.
// - After each write, the tab in charge tells every tab what changed, so lists and
//   counts everywhere stay current.
// - Hand-over: when a hidden tab is in charge and another tab is shown (or asks), the
//   tab in charge finishes the work it has, closes the database, and says so; the new tab
//   then takes the lock from it ("steal") and opens the database. If the tab in charge
//   doesn't answer (stuck), the new tab takes the lock anyway after a few seconds.
// - Freezing: just before the browser freezes the tab in charge, it ends its worker,
//   which lets go of the files, and gives up the lock, so another tab can take over.

const LOCK = 'seymour-spike6-library';
const CHANNEL = 'seymour-spike6';
const ANSWER_WAIT = 4000; // ms to wait for a tab in charge to answer before taking the lock
const REOPEN_WAIT = 3000; // ms the old tab waits for the new one before carrying on itself
const RESEND_AFTER = 2000; // ms before a request the tab in charge hasn't acknowledged goes again

// Times are each tab's own (they start when the tab opens), so a tab never compares
// its time with another tab's.
const now = () => performance.now();

export class Library {
  constructor({ onEvent = () => {} } = {}) {
    this.tab = crypto.randomUUID().slice(0, 6);
    this.onEvent = onEvent;
    this.role = 'starting'; // starting | leader | follower | handing-over | taking-over
    this.leader = null; // { tab, visible }
    this.tabs = new Map(); // other tabs: tab -> { visible, seen }
    this.pending = new Map(); // requestId -> { op, args, resolve, reject, first, sent }
    this.workerCalls = new Map();
    this.seq = 0;
    this.worker = null;
    this.queued = false;
    this.stats = { requests: 0, resent: 0, notices: 0, longestWait: 0, takeovers: [], handovers: [], frozen: 0, resumed: 0 };
    this.channel = new BroadcastChannel(CHANNEL);
    this.channel.onmessage = ({ data }) => this.receive(data);
  }

  get visible() { return document.visibilityState === 'visible'; }

  emit(kind, data = {}) { this.onEvent({ kind, at: now(), ...data }); }

  send(message) { this.channel.postMessage({ ...message, from: this.tab, at: now() }); }

  start() {
    this.send({ type: 'hello', visible: this.visible });
    this.queue();
    setInterval(() => this.watch(), 500);
    document.addEventListener('visibilitychange', () => this.visibilityChanged());
    document.addEventListener('freeze', () => this.frozen());
    document.addEventListener('resume', () => this.resumed());
    addEventListener('pagehide', () => this.send({ type: 'leaving', wasLeader: this.role === 'leader', why: 'closed' }));
    this.emit('role');
  }

  /* --------------------------------------------------------- being in charge */

  // Joins the queue for the lock. When the browser grants it, this tab takes charge and
  // holds the lock until the tab closes or another tab takes it.
  queue() {
    if (this.queued) return;
    this.queued = true;
    navigator.locks.request(LOCK, async () => {
      this.queued = false;
      // Granted from the queue: the first tab, the tab in charge closed or was frozen, or
      // the browser woke this tab after freezing every tab (a locked phone).
      const why = this.leaderLeftAt ? this.leaderLeftWhy : this.wokeAt && now() - this.wokeAt < 30_000 ? 'woke' : this.leader && this.leader.tab !== this.tab ? 'released' : 'first';
      return this.hold(await this.lead(why, this.leaderLeftAt));
    }).catch((e) => this.lost(e));
  }

  // Takes the lock from the tab in charge, after it has closed the database (or failed
  // to answer in time).
  steal(reason, since) {
    navigator.locks.request(LOCK, { steal: true }, async () => this.hold(await this.lead(reason, since)))
      .catch((e) => this.lost(e));
  }

  // Keeps the lock until this tab closes or another takes it; lets it go at once if the
  // database couldn't be opened, and queues again a little later.
  hold(opened) {
    if (!opened) { setTimeout(() => this.queue(), 1000); return undefined; }
    return new Promise((resolve) => { this.release = resolve; });
  }

  // The browser is about to freeze this tab (Chrome does this to background tabs, on
  // Android after about five minutes). A frozen tab can't answer, and its worker would
  // keep the files, so no other tab could open them. So the tab in charge ends its
  // worker, which lets go of the files, says so, and gives up the lock now.
  frozen() {
    this.stats.frozen += 1;
    if (this.role !== 'leader' && this.role !== 'taking-over' && this.role !== 'handing-over') return;
    this.worker?.terminate();
    this.worker = null;
    this.failWorkerCalls('This tab was frozen.');
    this.role = 'follower';
    this.leader = null;
    this.send({ type: 'leaving', wasLeader: true, why: 'frozen' });
    this.release?.();
    this.release = null;
  }

  resumed() {
    this.stats.resumed += 1;
    this.wokeAt = now();
    this.emit('log', { text: 'This tab was frozen by the browser and has resumed.' });
    this.send({ type: 'hello', visible: this.visible });
    this.emit('role');
    this.queue();
  }

  // For the tests: a tab in charge that stops answering but keeps the files, as a frozen
  // tab would without the freeze event. Messages wait, as they would for a frozen tab,
  // and are handled when it comes back.
  stick(ms) {
    this.stuck = [];
    setTimeout(() => {
      const waiting = this.stuck;
      this.stuck = null;
      if (this.deferredLoss) { const e = this.deferredLoss; this.deferredLoss = null; this.lost(e); }
      for (const m of waiting) this.receive(m);
    }, ms);
  }

  // Every half second: sends again any request the tab in charge hasn't acknowledged,
  // and if one has gone unacknowledged too long while this tab is being used, takes
  // charge (the tab in charge is stuck or frozen).
  watch() {
    if (this.stuck || this.role !== 'follower' || !this.leader) return;
    const t = now();
    let unanswered = false;
    for (const [requestId, entry] of this.pending) {
      if (entry.acked) continue;
      if (t - entry.firstToLeader > ANSWER_WAIT) unanswered = true;
      // Never sent (it waited while this tab was between roles), or due to go again.
      if (entry.lastSent == null || t - entry.lastSent > RESEND_AFTER) this.dispatch(requestId, entry);
    }
    if (unanswered && this.visible && !this.wanting) {
      this.emit('log', { text: `Tab ${this.leader.tab} hasn't answered in ${ANSWER_WAIT / 1000} s.` });
      this.takeCharge('unanswered');
    }
  }

  // Another tab took the lock: stop using the files at once, and queue again.
  lost(error) {
    if (error?.name !== 'AbortError') { this.emit('log', { text: `Lock error: ${error?.message || error}` }); return; }
    if (this.stuck) { this.deferredLoss = error; return; } // handled when it comes back
    this.worker?.terminate();
    this.worker = null;
    this.failWorkerCalls('This tab is no longer in charge.');
    // Taken while in charge, handing over, or still opening the database: a tab left
    // "taking over" would never send its requests anywhere.
    if (['leader', 'handing-over', 'taking-over'].includes(this.role)) this.role = 'follower';
    this.emit('role');
    this.queue();
    if (this.leader && this.leader.tab !== this.tab) for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
  }

  async lead(reason, since = null) {
    const previous = this.leader?.tab;
    this.role = 'taking-over';
    this.emit('role');
    const t0 = now();
    this.worker = new Worker(new URL('./db-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => {
      const call = this.workerCalls.get(data.id);
      if (!call) return;
      this.workerCalls.delete(data.id);
      call(data);
    };
    const opened = await this.callWorker('open');
    if (!this.worker) { // frozen, or another tab took the lock, while opening
      if (this.role === 'taking-over') { this.role = 'follower'; this.emit('role'); }
      return false;
    }
    if (!opened.ok) {
      this.emit('log', { text: `Couldn't open the database: ${opened.error}` });
      this.worker?.terminate();
      this.worker = null;
      this.role = 'follower';
      this.emit('role');
      return false;
    }
    this.role = 'leader';
    this.leader = { tab: this.tab, visible: this.visible };
    // The lock can reach this tab before the old tab's "leaving" message does; if that
    // message has arrived by now, it says why.
    if (reason === 'released' && this.leaderLeftAt) { reason = this.leaderLeftWhy; since = Math.min(this.leaderLeftAt, t0); }
    this.leaderLeftAt = null;
    this.wokeAt = null;
    const ready = now();
    const record = { reason, from: previous || null, openMs: ready - t0, gapMs: since ? ready - since : null, attempts: opened.result.attempts, posts: opened.result.posts };
    this.stats.takeovers.push(record);
    this.send({ type: 'leader', visible: this.visible, reason, openMs: record.openMs, gapMs: record.gapMs });
    this.emit('took-charge', record);
    this.emit('role');
    // This tab's own unanswered requests now run here.
    for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
    return true;
  }

  callWorker(op, args) {
    return new Promise((resolve) => {
      if (!this.worker) { resolve({ ok: false, error: 'No database in this tab.' }); return; }
      const id = (this.seq += 1);
      this.workerCalls.set(id, resolve);
      this.worker.postMessage({ id, op, args });
    });
  }

  failWorkerCalls(error) {
    for (const [, resolve] of this.workerCalls) resolve({ ok: false, error, dropped: true });
    this.workerCalls.clear();
  }

  // Hands the library to tab `to`: finishes the work already sent to the database,
  // closes it, and says so. The new tab takes the lock. If it doesn't within a few
  // seconds, this tab carries on in charge (it still holds the lock).
  async handOver(to) {
    if (this.role !== 'leader') return;
    this.role = 'handing-over';
    this.emit('role');
    const t0 = now();
    const closed = await this.callWorker('close'); // runs after everything already queued
    this.worker?.terminate();
    this.worker = null;
    this.send({ type: 'released', to, closeMs: closed.result?.ms ?? null });
    this.stats.handovers.push({ to, closeMs: now() - t0 });
    this.emit('log', { text: `Handed over to tab ${to}; closing took ${Math.round(now() - t0)} ms.` });
    setTimeout(async () => {
      if (this.role !== 'handing-over') return;
      this.emit('log', { text: `Tab ${to} didn't take over; carrying on here.` });
      if (!(await this.lead('resumed'))) { this.release?.(); setTimeout(() => this.queue(), 1000); }
    }, REOPEN_WAIT);
  }

  // Asks the tab in charge to hand over to this one. If it doesn't answer (a frozen or
  // stuck tab), this tab takes the lock anyway.
  takeCharge(reason) {
    if (this.role === 'leader' || this.role === 'taking-over') return;
    const since = now();
    this.wanting = { reason, since };
    this.lastWant = this.wanting; // kept for the record if another tab's news clears wanting
    this.send({ type: 'want-charge', reason, visible: this.visible });
    clearTimeout(this.wantTimer);
    this.wantTimer = setTimeout(() => {
      if (this.wanting && this.role === 'follower') {
        this.emit('log', { text: `The tab in charge didn't answer in ${ANSWER_WAIT / 1000} s; taking charge anyway.` });
        this.wanting = null;
        this.steal(`${reason} (no answer)`, since);
      }
    }, ANSWER_WAIT);
  }

  visibilityChanged() {
    this.send({ type: 'visibility', visible: this.visible });
    if (this.role === 'leader') this.leader.visible = this.visible;
    // Shown while a hidden tab is in charge: ask for the library, so a background tab the
    // browser may freeze isn't left serving the one being used.
    if (this.visible && this.role === 'follower' && this.leader && !this.leader.visible) this.takeCharge('shown');
  }

  /* ---------------------------------------------------------------- messages */

  receive(m) {
    if (this.stuck) { this.stuck.push(m); return; }
    if (m.from) {
      const known = this.tabs.get(m.from) || {};
      this.tabs.set(m.from, { ...known, visible: m.visible ?? known.visible, seen: now() });
    }
    switch (m.type) {
      case 'hello':
        if (this.role === 'leader') this.send({ type: 'leader', visible: this.visible, reason: 'hello' });
        this.emit('tabs');
        break;
      case 'leaving':
        if (m.why !== 'frozen') this.tabs.delete(m.from); // a frozen tab is still there
        if (m.wasLeader) {
          this.leaderLeftAt = now();
          this.leaderLeftWhy = m.why || 'closed';
          this.leader = null;
          this.emit('log', { text: `Tab ${m.from}, in charge, ${m.why === 'frozen' ? 'is being frozen by the browser' : 'is closing'}.` });
        }
        this.emit('tabs');
        break;
      case 'visibility':
        if (this.leader?.tab === m.from) this.leader.visible = m.visible;
        if (this.leader?.tab === m.from && !m.visible && this.visible && this.role === 'follower') this.takeCharge('shown');
        this.emit('tabs');
        break;
      case 'leader': {
        const gap = this.leaderLeftAt ? now() - this.leaderLeftAt : null;
        this.leaderLeftAt = null;
        if (this.role === 'leader' && m.from !== this.tab) {
          // Shouldn't happen: two tabs in charge. The lock makes it impossible; recorded if seen.
          this.emit('log', { text: `Two tabs in charge: this one and ${m.from}.` });
          this.stats.conflicts = (this.stats.conflicts || 0) + 1;
        }
        if (this.role !== 'leader' && this.role !== 'taking-over') this.role = 'follower';
        // A new tab in charge, or the same one carrying on after a hand-over that didn't
        // happen: anything unanswered goes again. A greeting to a new tab changes nothing.
        const resend = this.leader?.tab !== m.from || m.reason !== 'hello';
        this.leader = { tab: m.from, visible: m.visible };
        if (this.wanting && m.from !== this.tab) { this.wanting = null; clearTimeout(this.wantTimer); }
        // After every tab was frozen, the time since the last one let go is time asleep,
        // not time anyone waited.
        this.emit('leader', { tab: m.from, reason: m.reason, gapMs: m.reason === 'woke' ? null : m.gapMs ?? gap, openMs: m.openMs });
        this.emit('role');
        if (resend) for (const [requestId, entry] of this.pending) this.dispatch(requestId, entry);
        // The tab being used should be in charge. A hidden tab that took charge on its own
        // (on waking, or after the tab in charge closed or froze) hands it over to this
        // one; a hidden tab that was asked to take charge keeps it.
        if (this.visible && this.role === 'follower' && !m.visible && m.from !== this.tab
          && !['asked', 'button', 'hello'].includes(String(m.reason).replace(' (no answer)', ''))) this.takeCharge('shown');
        break;
      }
      case 'want-charge':
        if (this.role !== 'leader') break;
        // Two tabs both shown (side by side): the one in charge keeps it.
        if (this.visible && m.reason === 'shown') break;
        this.handOver(m.from);
        break;
      case 'please-take':
        if (m.to === this.tab) this.takeCharge('asked');
        break;
      case 'released':
        if (m.to === this.tab && this.role === 'follower') {
          clearTimeout(this.wantTimer);
          const want = this.wanting ?? this.lastWant;
          const since = want?.since ?? now();
          const reason = want?.reason ?? 'asked';
          this.wanting = null;
          this.steal(reason, since);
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
        this.stats.notices += 1;
        this.emit('changed', { by: m.from, op: m.op });
        break;
      default:
    }
  }

  /* ---------------------------------------------------------------- requests */

  // Runs `op` on the library, wherever it is. Writes get a request id the database
  // records, so they apply once however many times they're sent.
  request(op, args = {}, { write = false } = {}) {
    const requestId = `${this.tab}-${(this.seq += 1)}`;
    if (write) args = { ...args, requestId, tab: this.tab };
    this.stats.requests += 1;
    return new Promise((resolve, reject) => {
      const entry = { op, args, write, resolve, reject, first: now(), sent: 0 };
      this.pending.set(requestId, entry);
      this.dispatch(requestId, entry);
    });
  }

  dispatch(requestId, entry) {
    if (entry.sent > 0) this.stats.resent += 1;
    if (this.role === 'leader') {
      entry.sent += 1;
      this.run(entry.op, entry.args).then((r) => this.answer(requestId, { ...r, by: this.tab }));
    } else if (this.leader && this.role === 'follower') {
      entry.sent += 1;
      entry.acked = false;
      entry.lastSent = now();
      // When this request first went to the current tab in charge.
      if (entry.leaderTab !== this.leader.tab) { entry.leaderTab = this.leader.tab; entry.firstToLeader = entry.lastSent; }
      this.send({ type: 'request', to: this.leader.tab, requestId, op: entry.op, args: entry.args });
    }
    // Otherwise it waits for a tab to take charge.
  }

  async run(op, args) {
    const r = await this.callWorker(op, args);
    if (r.ok && r.result?.applied) {
      this.stats.notices += 1;
      this.send({ type: 'changed', op });
      this.emit('changed', { by: this.tab, op });
    }
    return r;
  }

  // Acknowledges at once, so the sender knows this tab is alive even when the database is
  // busy with something long; then answers when the database has.
  async serve(m) {
    this.send({ type: 'ack', to: m.from, requestId: m.requestId });
    const r = await this.run(m.op, m.args);
    if (r.dropped) return; // this tab stopped being in charge; the requester sends it again
    this.send({ type: 'response', to: m.from, requestId: m.requestId, ok: r.ok, result: r.result, error: r.error, workerMs: r.ms });
  }

  answer(requestId, r) {
    const entry = this.pending.get(requestId);
    if (!entry || r.dropped) return; // already answered, or to be sent again
    this.pending.delete(requestId);
    const wait = now() - entry.first;
    this.stats.longestWait = Math.max(this.stats.longestWait, wait);
    if (r.ok) entry.resolve({ result: r.result, ms: wait, by: r.by ?? r.from, sent: entry.sent, workerMs: r.workerMs ?? r.ms });
    else entry.reject(new Error(r.error));
  }
}
