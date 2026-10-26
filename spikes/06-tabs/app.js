// The page side of spike 6: shows which tab is in charge, runs the checks, and collects
// everything into a report that can be copied.

import { Library } from './tabs.js';

const $ = (selector) => document.querySelector(selector);
const VERSION = 1;
const TEST_POSTS = 5000;
// From the requirements: lists and single changes feel instant (100 ms, 50 ms); search
// within 300 ms. A change made in one tab should show in the others as quickly as a list.
const TARGETS = { list: 100, search: 300, write: 50, notice: 100 };

const report = {
  spike: 'tabs',
  version: VERSION,
  started: new Date().toISOString(),
  userAgent: navigator.userAgent,
  standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  checks: [],
  takeovers: [],
};
window.__results = report;

const fmtMs = (ms) => (ms == null ? '—' : ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms).toLocaleString()} ms`);
const median = (values) => { const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c instanceof Node ? c : String(c));
  return node;
}

function logLine(text) {
  const box = $('#log');
  box.textContent += `${new Date().toLocaleTimeString()}  ${text}\n`;
  box.scrollTop = box.scrollHeight;
}

/* ----------------------------------------------------------------- the library */

let posts = null;
let unread = null;
let refreshTimer = null;
let noticeWaiters = [];

const lib = new Library({ onEvent });

function onEvent(e) {
  if (e.kind === 'log') logLine(e.text);
  if (e.kind === 'role' || e.kind === 'tabs' || e.kind === 'leader') showRole();
  if (e.kind === 'took-charge') {
    logLine(`This tab took charge (${reasonText(e.reason)}): opened in ${fmtMs(e.openMs)}${e.gapMs != null ? `, library unavailable for ${fmtMs(e.gapMs)}` : ''}.`);
    addTakeover({ tab: `${lib.tab} (this tab)`, reason: e.reason, gapMs: e.gapMs, openMs: e.openMs, attempts: e.attempts });
    refreshSoon();
  }
  if (e.kind === 'leader') {
    if (e.reason !== 'hello') addTakeover({ tab: e.tab, reason: e.reason, gapMs: e.gapMs, openMs: e.openMs });
    refreshSoon();
  }
  if (e.kind === 'changed') {
    noticeWaiters.forEach((w) => w(e));
    noticeWaiters = [];
    refreshSoon();
  }
}

function reasonText(reason = '') {
  const base = reason.replace(' (no answer)', '');
  const text = {
    first: 'first tab', closed: 'the tab in charge closed', frozen: 'the tab in charge was frozen by the browser', released: 'the tab in charge let go', unanswered: 'the tab in charge stopped answering', shown: 'this tab was shown while the one in charge was hidden',
    asked: 'asked to by a test', button: 'chosen with the button', resumed: 'the hand-over didn\'t happen',
  }[base] || base;
  return reason.endsWith('(no answer)') ? `${text}; the tab in charge didn't answer` : text;
}

function addTakeover(t) {
  report.takeovers.push({ ...t, at: new Date().toISOString() });
  const body = $('#takeovers');
  if (report.takeovers.length === 1) body.textContent = '';
  body.append(el('tr', {}, el('td', {}, t.tab), el('td', {}, reasonText(t.reason)),
    el('td', { class: 'num' }, fmtMs(t.gapMs)), el('td', { class: 'num' }, fmtMs(t.openMs))));
}

function showRole() {
  const roleEl = $('#role');
  const others = lib.tabs.size;
  const texts = {
    starting: 'Starting…',
    leader: 'This tab is in charge of the library',
    follower: lib.leader ? `Working through tab ${lib.leader.tab}` : 'Waiting for a tab to take charge…',
    'handing-over': 'Handing the library to another tab…',
    'taking-over': 'Taking charge of the library…',
  };
  roleEl.textContent = texts[lib.role] || lib.role;
  roleEl.className = `role ${lib.role === 'leader' ? 'leader' : lib.role === 'follower' && lib.leader ? '' : 'waiting'}`;
  const library = posts == null ? '' : ` Library: ${posts.toLocaleString()} posts, ${unread.toLocaleString()} unread.`;
  $('#status').textContent = `This is tab ${lib.tab}. ${others === 0 ? 'No other tabs open.' : `${others} other tab${others === 1 ? '' : 's'} open.`}${library}`;
  const ready = lib.role === 'leader' || (lib.role === 'follower' && lib.leader);
  document.querySelectorAll('button[data-action="speed"], button[data-action="handover"], button[data-action="closing"]').forEach((b) => { b.disabled = !ready || running; });
  $('button[data-action="fill"]').disabled = !ready || running || posts > 0;
  $('button[data-action="take-charge"]').disabled = lib.role !== 'follower';
}

// Counts refresh after changes, at most twice a second, so a burst of writes from a
// test doesn't flood the tab in charge with requests.
function refreshSoon() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    try {
      const { result } = await lib.request('info');
      posts = result.posts;
      unread = result.unread;
      showRole();
    } catch (e) { logLine(`Couldn't read the counts: ${e.message}`); }
  }, 500);
}

/* ----------------------------------------------------------------- results */

let running = false;

function setProgress(text) { $('#progress').textContent = text; }

function addResult(r) {
  report.checks.push(r);
  const body = $('#results');
  if (report.checks.length === 1) body.textContent = '';
  const pass = r.ok !== undefined ? r.ok : r.target == null ? null : r.ms <= r.target;
  const badge = pass === null ? el('span', { class: 'badge info' }, 'For information') : el('span', { class: `badge ${pass ? 'pass' : 'fail'}` }, pass ? 'Pass' : r.ok !== undefined ? 'Wrong' : 'Too slow');
  const label = el('td', {}, r.label);
  const notes = [r.detail, r.ok === undefined && r.target != null ? `Target: under ${r.target} ms` : null].filter(Boolean).join('. ');
  if (notes) label.append(el('br'), el('span', { class: 'muted' }, notes));
  body.append(el('tr', {}, label, el('td', { class: 'num' }, r.value ?? fmtMs(r.ms)), el('td', {}, badge)));
}

const where = () => (lib.role === 'leader' ? 'in charge' : `through tab ${lib.leader?.tab}`);

/* ----------------------------------------------------------------- checks */

// Adds test posts if the library is empty. Asks the library rather than trusting this
// tab's last count, which a new tab may not have yet: refilling wipes everything.
async function ensurePosts() {
  const { result } = await lib.request('info');
  if (!result.posts) await fill();
}

async function fill() {
  setProgress(`Adding ${TEST_POSTS.toLocaleString()} test posts…`);
  const { result } = await lib.request('fill', { total: TEST_POSTS });
  logLine(`Added ${result.total.toLocaleString()} test posts in ${fmtMs(result.ms)}.`);
  setProgress('');
  posts = result.total;
  refreshSoon();
}

async function timedRuns(op, args, runs) {
  const times = [];
  const worker = [];
  for (let i = 0; i < runs; i += 1) {
    const r = await lib.request(op, args);
    times.push(r.ms);
    worker.push(r.workerMs ?? r.ms);
  }
  return { ms: median(times), workerMs: median(worker) };
}

async function speedCheck() {
  await ensurePosts();
  const tag = where();
  setProgress('Lists…');
  const list = await timedRuns('list', {}, 10);
  addResult({ kind: 'list', label: `Unread list, 200 posts (${tag})`, ms: list.ms, target: TARGETS.list, detail: `The database itself took ${fmtMs(list.workerMs)}` });
  setProgress('Searches…');
  const search = await timedRuns('search', { q: 'kubernetes' }, 10);
  addResult({ kind: 'search', label: `Search (${tag})`, ms: search.ms, target: TARGETS.search, detail: `The database itself took ${fmtMs(search.workerMs)}` });
  setProgress('Counts…');
  const counts = await timedRuns('counts', {}, 10);
  addResult({ kind: 'list', label: `Unread counts by category (${tag})`, ms: counts.ms, target: TARGETS.list });

  setProgress('Writes…');
  const writes = [];
  const notices = [];
  for (let i = 0; i < 20; i += 1) {
    const sent = performance.now();
    const notice = new Promise((resolve) => { noticeWaiters.push(() => resolve(performance.now() - sent)); });
    const r = await lib.request('markRead', { postId: 1 + i, value: i % 2 }, { write: true });
    writes.push(r.ms);
    notices.push(await Promise.race([notice, sleep(2000).then(() => Infinity)]));
  }
  addResult({ kind: 'write', label: `Mark a post read (${tag})`, ms: median(writes), target: TARGETS.write });
  addResult({ kind: 'notice', label: 'Change notice reached this tab', ms: median(notices), target: TARGETS.notice, detail: 'From sending a change to hearing it was made' });
  setProgress('');
}

// Sends writes for `seconds` (bumps, which a lost or doubled write would show, mixed with
// marking posts read and unread), keeping a few in flight, while `onTick` may move the
// library between tabs. Then checks every write arrived exactly once.
async function writeStorm({ seconds, label, onTick }) {
  await ensurePosts();
  const before = (await lib.request('check')).result;
  const start = before.bumps[lib.tab] ?? 0;
  const statsBefore = { resent: lib.stats.resent };
  const leadersBefore = report.takeovers.length;
  let sent = 0;
  let failed = 0;
  let longest = 0;
  const end = performance.now() + seconds * 1000;
  const inFlight = new Set();
  let tick = 0;
  while (performance.now() < end) {
    const left = Math.ceil((end - performance.now()) / 1000);
    setProgress(`${label}: ${sent.toLocaleString()} writes sent, ${left} s to go…`);
    if (onTick) onTick(tick += 1);
    while (inFlight.size < 4) {
      const n = sent;
      sent += 1;
      const p = (n % 5 === 4
        ? lib.request('markRead', { postId: 100 + (n % 300), value: n % 2 }, { write: true })
        : lib.request('bump', {}, { write: true }))
        .then((r) => { longest = Math.max(longest, r.ms); })
        .catch(() => { failed += 1; })
        .finally(() => inFlight.delete(p));
      inFlight.add(p);
    }
    await Promise.race([...inFlight, sleep(50)]);
  }
  setProgress(`${label}: waiting for the last answers…`);
  const settled = await Promise.race([Promise.allSettled([...inFlight]).then(() => true), sleep(20000).then(() => false)]);
  const after = (await lib.request('check')).result;
  const expectedBumps = sent - Math.floor(sent / 5); // every fifth write was a read mark
  const got = (after.bumps[lib.tab] ?? 0) - start;
  const takeovers = report.takeovers.length - leadersBefore;
  setProgress('');
  return { sent, expectedBumps, got, failed, settled, longest, takeovers, after, resent: lib.stats.resent - statsBefore.resent };
}

function storyResults(name, s) {
  addResult({ label: `${name}: every write arrived exactly once`, ok: s.settled && s.failed === 0 && s.got === s.expectedBumps, value: `${s.got.toLocaleString()} of ${s.expectedBumps.toLocaleString()}`, detail: `${s.sent.toLocaleString()} writes in all; ${s.resent.toLocaleString()} sent again to a new tab in charge${s.failed ? `; ${s.failed} failed` : ''}${s.settled ? '' : '; some never answered'}` });
  addResult({ label: `${name}: unread counts match a recount`, ok: s.after.totalsMismatches === 0 && s.after.integrity === 'ok', value: s.after.totalsMismatches === 0 ? 'All match' : `${s.after.totalsMismatches} differ`, detail: `Database check: ${s.after.integrity}` });
  addResult({ label: `${name}: longest wait for an answer`, ms: s.longest, detail: `${s.takeovers} change${s.takeovers === 1 ? '' : 's'} of tab in charge during the test` });
}

async function handoverTest() {
  if (lib.tabs.size === 0) { setProgress('Open another tab first (the button above), then run this again.'); return; }
  const seconds = 15;
  const handovers = 4;
  const every = Math.floor((seconds * 1000) / (handovers + 1));
  let next = performance.now() + every;
  let done = 0;
  const s = await writeStorm({
    seconds,
    label: 'Hand-over test',
    onTick: () => {
      if (performance.now() < next || done >= handovers) return;
      next += every;
      done += 1;
      // Alternate: take the library here, then give it to another tab.
      if (lib.role === 'leader') {
        const other = [...lib.tabs.keys()][0];
        lib.send({ type: 'please-take', to: other });
      } else lib.takeCharge('asked');
    },
  });
  storyResults('Hand-over test', s);
}

async function closingTest() {
  if (lib.role === 'leader') { setProgress('Run this from a tab that isn\'t in charge: it needs to keep going while you close the one that is.'); return; }
  logLine('Closing test: close the tab in charge now.');
  const s = await writeStorm({ seconds: 30, label: 'Closing test: close the tab in charge now' });
  storyResults('Closing test', s);
  const closed = report.takeovers.filter((t) => t.reason === 'closed').at(-1);
  if (closed) addResult({ label: 'Closing test: library unavailable after the tab in charge closed', ms: closed.gapMs, target: 2000, detail: `Opening the database in the new tab took ${fmtMs(closed.openMs)}` });
  else addResult({ label: 'Closing test: the tab in charge was closed', ok: false, value: 'Not seen', detail: 'Close the tab in charge while the test runs' });
}

/* ----------------------------------------------------------------- page */

async function runCheck(fn) {
  running = true;
  showRole();
  try { await fn(); } catch (e) { logLine(`Error: ${e.message}`); setProgress(`Error: ${e.message}`); }
  running = false;
  showRole();
}

document.addEventListener('click', async (event) => {
  const action = event.target.closest('button')?.dataset.action;
  if (!action) return;
  if (action === 'open-tab') window.open(location.href, '_blank');
  if (action === 'take-charge') lib.takeCharge('button');
  if (action === 'fill') runCheck(fill);
  if (action === 'speed') runCheck(speedCheck);
  if (action === 'handover') runCheck(handoverTest);
  if (action === 'closing') runCheck(closingTest);
  if (action === 'copy') {
    report.stats = lib.stats;
    report.copied = new Date().toISOString();
    const text = JSON.stringify(report, null, 2);
    try { await navigator.clipboard.writeText(text); setProgress('Results copied. Paste them into the chat.'); } catch { setProgress('Copying was blocked; select the log instead.'); }
  }
});

function showDevice() {
  const row = (label, value) => el('tr', {}, el('th', {}, label), el('td', {}, value));
  $('#device').append(
    row('Browser', navigator.userAgent),
    row('Installed as an app', report.standalone ? 'Yes' : 'No, running in a browser tab'),
    row('Web Locks', 'locks' in navigator ? 'Available' : 'Missing'),
    row('Messages between tabs', 'BroadcastChannel' in window ? 'Available' : 'Missing'),
    row('Test version', String(VERSION)),
  );
}

showDevice();
if (!('locks' in navigator) || !('BroadcastChannel' in window)) {
  $('#role').textContent = 'This browser can\'t run this test (Web Locks or BroadcastChannel missing).';
} else {
  lib.start();
  refreshSoon();
}

// For the automated tests.
window.__spike = { lib, fill, speedCheck, handoverTest, closingTest, writeStorm, storyResults, report };
