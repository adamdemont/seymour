// The page side of spike 6. The tab someone opens is the main tab: it walks through the
// steps and collects every result, so one copy holds everything. Step 1 opens a second,
// helper tab (./?helper) that the steps use and step 5 closes. Results are kept for this
// tab (sessionStorage), so a reload, or a phone reloading the tab after a long time in the
// background, loses nothing.

import { Library } from './tabs.js';

const $ = (selector) => document.querySelector(selector);
const VERSION = 2;
const TEST_ITEMS = 5000;
// From the requirements: lists and single changes feel instant (100 ms, 50 ms); search
// within 300 ms. A change made in one tab should show in the others as quickly as a list.
// After coming back to Seymour, or after the tab in charge closes, it should carry on
// within 2 seconds.
const TARGETS = { list: 100, search: 300, write: 50, notice: 100, ready: 2000 };
const SAVE_KEY = 'seymour-spike6-report';
const IS_HELPER = new URLSearchParams(location.search).has('helper');
const settings = { minAwayMs: 6 * 60_000 }; // the automated tests shorten it

const fmtMs = (ms) => (ms == null ? '—' : ms === Infinity ? 'No answer' : ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms).toLocaleString()} ms`);
const fmtAway = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };
const median = (values) => { const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.append(c instanceof Node ? c : String(c));
  return node;
}

async function waitFor(test, ms, what) {
  const end = performance.now() + ms;
  while (!test()) {
    if (performance.now() > end) throw new Error(what);
    await sleep(50);
  }
}

/* ----------------------------------------------------------------- the report */

function freshReport() {
  return {
    spike: 'tabs',
    version: VERSION,
    started: new Date().toISOString(),
    userAgent: navigator.userAgent,
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    steps: {},
    checks: [],
    takeovers: [],
  };
}

let report = freshReport();
if (!IS_HELPER) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVE_KEY));
    if (saved?.version === VERSION) report = saved;
  } catch { /* nothing saved, or storage unavailable */ }
}
Object.defineProperty(window, '__results', { get: () => report });
const takeoversAtLoad = report.takeovers.length; // for a step 4 that finishes after a reload

function save() {
  if (IS_HELPER) return;
  try { sessionStorage.setItem(SAVE_KEY, JSON.stringify(report)); } catch { /* the page still works */ }
}

function logLine(text) {
  const box = $('#log');
  box.textContent += `${new Date().toLocaleTimeString()}  ${text}\n`;
  box.scrollTop = box.scrollHeight;
}

/* ----------------------------------------------------------------- the library */

let items = null;
let unread = null;
let refreshTimer = null;
let noticeWaiters = [];

const lib = new Library({ onEvent });

function onEvent(e) {
  if (e.kind === 'log') logLine(e.text);
  if (e.kind === 'role' || e.kind === 'tabs' || e.kind === 'leader') showState();
  if (e.kind === 'took-charge') {
    logLine(`This tab took charge (${reasonText(e.reason)}): opened in ${fmtMs(e.openMs)}${e.gapMs != null ? `, library unavailable for ${fmtMs(e.gapMs)}` : ''}.`);
    addTakeover({ tab: `${lib.tab} (this tab)`, reason: e.reason, gapMs: e.gapMs, openMs: e.openMs, attempts: e.attempts });
    refreshSoon();
  }
  if (e.kind === 'leader') {
    if (e.reason !== 'hello') addTakeover({ tab: e.tab === helper?.tab ? `${e.tab} (helper)` : e.tab, reason: e.reason, gapMs: e.gapMs, openMs: e.openMs });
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
    asked: 'asked to by a step', button: 'chosen with the button', resumed: 'the hand-over didn\'t happen', woke: 'the browser woke the tabs after freezing them all',
  }[base] || base;
  return reason.endsWith('(no answer)') ? `${text}; the tab in charge didn't answer` : text;
}

function addTakeover(t, { restoring = false } = {}) {
  if (IS_HELPER) return;
  if (!restoring) { report.takeovers.push({ ...t, at: new Date().toISOString() }); save(); }
  const body = $('#takeovers');
  body.querySelector('.empty')?.remove();
  body.append(el('tr', {}, el('td', {}, t.tab), el('td', {}, reasonText(t.reason)),
    el('td', { class: 'num' }, fmtMs(t.gapMs)), el('td', { class: 'num' }, fmtMs(t.openMs))));
}

// Counts refresh after changes, at most twice a second, so a burst of writes doesn't flood
// the tab in charge with requests.
function refreshSoon() {
  if (refreshTimer || IS_HELPER) return;
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    try {
      const { result } = await lib.request('info');
      items = result.posts;
      unread = result.unread;
      showState();
    } catch (e) { logLine(`Couldn't read the counts: ${e.message}`); }
  }, 500);
}

/* --------------------------------------------------------- the two kinds of tab */

// The pages' own messages, apart from the library's: which tab is the helper, and asking
// it to close.
const page = new BroadcastChannel('seymour-spike6-page');
let helper = null; // { tab }
let helperWindow = null;
let otherMain = false;

page.onmessage = ({ data: m }) => {
  if (IS_HELPER) {
    if (m.type === 'who-is-helper') page.postMessage({ type: 'helper', tab: lib.tab });
    if (m.type === 'close' && m.to === lib.tab) {
      window.close();
      // Browsers close only tabs a page opened; otherwise say so.
      setTimeout(() => { $('#helper-view .big').textContent = 'Close this tab now.'; }, 500);
    }
    return;
  }
  if (m.type === 'helper') { helper = { tab: m.tab }; showState(); }
  if (m.type === 'helper-gone' && helper?.tab === m.tab) { helper = null; showState(); }
  if (m.type === 'helper-frozen') { const s = report.steps[4]; if (s?.waiting) { s.helperFrozen = true; save(); } }
  if (m.type === 'main') { otherMain = true; page.postMessage({ type: 'main-too' }); showState(); }
  if (m.type === 'main-too') { otherMain = true; showState(); }
};

if (IS_HELPER) {
  addEventListener('pagehide', () => page.postMessage({ type: 'helper-gone', tab: lib.tab }));
  document.addEventListener('freeze', () => page.postMessage({ type: 'helper-frozen', tab: lib.tab }));
}

/* ----------------------------------------------------------------- results */

let running = null; // the step running

function addResult(r, { restoring = false } = {}) {
  if (!restoring) { report.checks.push(r); save(); }
  const body = $('#results');
  body.querySelector('.empty')?.remove();
  const pass = passed(r);
  const badge = pass === null ? el('span', { class: 'badge info' }, 'For information') : el('span', { class: `badge ${pass ? 'pass' : 'fail'}` }, pass ? 'Pass' : r.ok !== undefined ? 'Wrong' : 'Too slow');
  const label = el('td', {}, r.label);
  const notes = [r.detail, r.ok === undefined && r.target != null ? `Target: under ${r.target.toLocaleString()} ms` : null].filter(Boolean).join('. ');
  if (notes) label.append(el('br'), el('span', { class: 'muted' }, notes));
  body.append(el('tr', {}, label, el('td', { class: 'num' }, r.value ?? fmtMs(r.ms)), el('td', {}, badge)));
}

function passed(r) {
  if (r.ok !== undefined) return r.ok;
  return r.target == null ? null : r.ms <= r.target;
}

// A step's line: how its checks went.
function summarize(fromIndex) {
  const checks = report.checks.slice(fromIndex).filter((r) => passed(r) !== null);
  const bad = checks.filter((r) => !passed(r)).length;
  return bad ? { text: `Done: ${bad} of ${checks.length} checks need a look (see Details).`, tone: 'bad' }
    : { text: `Done: all ${checks.length} checks passed.`, tone: 'good' };
}

function setOutcome(step, text, tone = '') {
  report.steps[step] = { ...(report.steps[step] || {}), outcome: text, tone };
  save();
  showState();
}

function finishStep(step, extra = {}) {
  report.steps[step] = { ...(report.steps[step] || {}), done: true, ...extra };
  save();
  showState();
}

const where = () => (lib.role === 'leader' ? 'this tab in charge' : lib.leader?.tab === helper?.tab ? 'through the helper tab' : `through tab ${lib.leader?.tab}`);

/* ----------------------------------------------------------------- checks */

// Adds test items if the library is empty. Asks the library rather than trusting this
// tab's last count, which a new tab may not have yet: refilling wipes everything.
async function ensureItems() {
  const { result } = await lib.request('info');
  if (!result.posts) await fill();
}

async function fill() {
  logLine(`Adding ${TEST_ITEMS.toLocaleString()} test items…`);
  const { result } = await lib.request('fill', { total: TEST_ITEMS });
  logLine(`Added ${result.total.toLocaleString()} test items in ${fmtMs(result.ms)}.`);
  items = result.total;
  refreshSoon();
}

async function ensureCharge() {
  if (lib.role === 'leader') return;
  lib.takeCharge('asked');
  await waitFor(() => lib.role === 'leader', 15_000, 'This tab couldn\'t take charge of the library.');
}

async function giveTo(tab) {
  if (lib.role === 'follower' && lib.leader?.tab === tab) return;
  await waitFor(() => lib.role === 'leader' || lib.role === 'follower', 15_000, 'The library is still changing hands.');
  lib.send({ type: 'please-take', to: tab });
  await waitFor(() => lib.role === 'follower' && lib.leader?.tab === tab, 15_000, 'The helper tab didn\'t take charge of the library.');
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

async function speedCheck(progress = () => {}) {
  await ensureItems();
  const tag = where();
  progress(`Lists (${tag})…`);
  const list = await timedRuns('list', {}, 10);
  addResult({ kind: 'list', label: `Unread list, 200 items (${tag})`, ms: list.ms, target: TARGETS.list, detail: `The database itself took ${fmtMs(list.workerMs)}` });
  progress(`Searches (${tag})…`);
  const search = await timedRuns('search', { q: 'kubernetes' }, 10);
  addResult({ kind: 'search', label: `Search (${tag})`, ms: search.ms, target: TARGETS.search, detail: `The database itself took ${fmtMs(search.workerMs)}` });
  const counts = await timedRuns('counts', {}, 10);
  addResult({ kind: 'list', label: `Unread counts by category (${tag})`, ms: counts.ms, target: TARGETS.list });

  progress(`Changes (${tag})…`);
  const writes = [];
  const notices = [];
  for (let i = 0; i < 20; i += 1) {
    const sent = performance.now();
    const notice = new Promise((resolve) => { noticeWaiters.push(() => resolve(performance.now() - sent)); });
    const r = await lib.request('markRead', { postId: 1 + i, value: i % 2 }, { write: true });
    writes.push(r.ms);
    notices.push(await Promise.race([notice, sleep(2000).then(() => Infinity)]));
  }
  addResult({ kind: 'write', label: `Mark an item read (${tag})`, ms: median(writes), target: TARGETS.write });
  addResult({ kind: 'notice', label: `Change notice reached this tab (${tag})`, ms: median(notices), target: TARGETS.notice, detail: 'From sending a change to hearing it was made' });
}

// Sends writes for `seconds` (bumps, which a lost or doubled write would show, mixed with
// marking items read and unread), keeping a few in flight, while `onTick` may move the
// library between tabs. Then checks every write arrived exactly once.
async function writeStorm({ seconds, label, onTick, progress = () => {} }) {
  await ensureItems();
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
    progress(`${label}: ${sent.toLocaleString()} changes sent, ${left} s to go…`);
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
  progress(`${label}: waiting for the last answers…`);
  const settled = await Promise.race([Promise.allSettled([...inFlight]).then(() => true), sleep(20000).then(() => false)]);
  const after = (await lib.request('check')).result;
  const expectedBumps = sent - Math.floor(sent / 5); // every fifth write was a read mark
  const got = (after.bumps[lib.tab] ?? 0) - start;
  const takeovers = report.takeovers.length - leadersBefore;
  return { sent, expectedBumps, got, failed, settled, longest, takeovers, after, resent: lib.stats.resent - statsBefore.resent };
}

function storyResults(name, s) {
  addResult({ label: `${name}: every change arrived exactly once`, ok: s.settled && s.failed === 0 && s.got === s.expectedBumps, value: `${s.got.toLocaleString()} of ${s.expectedBumps.toLocaleString()}`, detail: `${s.sent.toLocaleString()} changes in all; ${s.resent.toLocaleString()} sent again to a new tab in charge${s.failed ? `; ${s.failed} failed` : ''}${s.settled ? '' : '; some never answered'}` });
  addResult({ label: `${name}: unread counts match a recount`, ok: s.after.totalsMismatches === 0 && s.after.integrity === 'ok', value: s.after.totalsMismatches === 0 ? 'All match' : `${s.after.totalsMismatches} differ`, detail: `Database check: ${s.after.integrity}` });
  addResult({ label: `${name}: longest wait for an answer`, ms: s.longest, detail: `${s.takeovers} change${s.takeovers === 1 ? '' : 's'} of tab in charge during the test` });
}

async function handoverTest(progress = () => {}) {
  const other = helper?.tab ?? [...lib.tabs.keys()][0];
  if (!other) throw new Error('Open the helper tab first (step 1).');
  const seconds = 15;
  const handovers = 4;
  const every = Math.floor((seconds * 1000) / (handovers + 1));
  let next = performance.now() + every;
  let done = 0;
  const s = await writeStorm({
    seconds,
    label: 'Passing the library back and forth',
    progress,
    onTick: () => {
      if (performance.now() < next || done >= handovers) return;
      next += every;
      done += 1;
      // Alternate: give the library to the other tab, then take it back.
      if (lib.role === 'leader') lib.send({ type: 'please-take', to: other });
      else lib.takeCharge('asked');
    },
  });
  storyResults('Hand-over test', s);
}

/* ----------------------------------------------------------------- the steps */

async function step1() {
  // The helper must open straight from the tap, or the browser blocks it.
  helperWindow = window.open('./?helper', '_blank');
  setOutcome(1, 'Opening the helper tab. Switch back to this tab once it has opened.', 'wait');
  await ensureItems();
  if (!helper) page.postMessage({ type: 'who-is-helper' });
  try {
    await waitFor(() => helper, 15_000, 'no helper');
  } catch {
    setOutcome(1, 'The helper tab didn\'t open. If the browser blocked a pop-up, allow pop-ups for this site, then press the button again.', 'bad');
    return;
  }
  setOutcome(1, `Done: ${TEST_ITEMS.toLocaleString()} test items, and the helper tab is open.`, 'good');
  finishStep(1);
}

async function step2(progress) {
  const from = report.checks.length;
  await ensureCharge();
  await speedCheck(progress);
  progress('Handing the library to the helper tab…');
  await giveTo(helper.tab);
  await speedCheck(progress);
  progress('Taking the library back…');
  await ensureCharge();
  const s = summarize(from);
  setOutcome(2, s.text, s.tone);
  finishStep(2);
}

async function step3(progress) {
  const from = report.checks.length;
  await ensureCharge();
  await handoverTest(progress);
  await ensureCharge();
  const s = summarize(from);
  setOutcome(3, s.text, s.tone);
  finishStep(3);
}

// Step 4 is waiting from Start until someone has been away from this tab for long enough.
// Each time this tab is hidden, the helper is put in charge, so the tab in charge is the
// one left in the background; coming back to this tab is the moment that matters.
async function step4Start() {
  report.steps[4] = { waiting: true, leftAt: null, helperFrozen: false, frozenBefore: lib.stats.frozen, from: report.checks.length, takeoversFrom: report.takeovers.length };
  save();
  setOutcome(4, 'Putting the helper tab in charge…', 'wait');
  await giveTo(helper.tab);
  setOutcome(4, 'Waiting: the helper tab is in charge. Leave Seymour now, and come back to this tab after at least 6 minutes.', 'wait');
}

document.addEventListener('visibilitychange', () => {
  const s = report.steps[4];
  if (IS_HELPER || !s?.waiting) return;
  if (document.visibilityState === 'hidden') {
    s.leftAt = Date.now();
    save();
    if (lib.role === 'leader' && helper) giveTo(helper.tab).catch(() => {});
  } else cameBack();
});

async function cameBack({ reloaded = false } = {}) {
  const s = report.steps[4];
  if (!s?.waiting || s.leftAt == null || running === 4) return;
  const away = Date.now() - s.leftAt;
  if (away < settings.minAwayMs) {
    setOutcome(4, `You came back after ${fmtAway(away)}. Leave Seymour again for at least 6 minutes, then come back to this tab.`, 'wait');
    return;
  }
  running = 4;
  showState();
  try {
    // From coming back (or this tab starting again) to the library answering.
    const takeoversFrom = reloaded ? takeoversAtLoad : report.takeovers.length;
    const t0 = reloaded ? 0 : performance.now();
    await lib.request('info');
    const readyMs = performance.now() - t0;
    const frozenHere = lib.stats.frozen - (s.frozenBefore ?? 0);
    Object.assign(s, { waiting: false, awayMs: away, readyMs, reloaded, discarded: Boolean(document.wasDiscarded) });
    const storm = await writeStorm({ seconds: 5, label: 'Checking the library', progress: (t) => setOutcome(4, t, 'wait') });
    // Read after the check, so a take-over still finishing when the first answer came is listed.
    const describe = (list) => list.map((t) => `${reasonText(t.reason)}${t.gapMs != null ? `, unavailable ${fmtMs(t.gapMs)}` : ''}`).join('; ');
    const whileAway = report.takeovers.slice(s.takeoversFrom, takeoversFrom).filter((t) => Date.parse(t.at) >= s.leftAt);
    const afterReturn = report.takeovers.slice(takeoversFrom);
    addResult({
      label: 'Back from the background: the library answered after',
      ms: readyMs,
      target: TARGETS.ready,
      detail: `Away ${fmtAway(away)}. The helper tab ${s.helperFrozen ? 'was frozen by the browser' : 'wasn\'t frozen'}; this tab ${reloaded ? (document.wasDiscarded ? 'was reloaded by the browser (it had been discarded)' : 'was reloaded') : frozenHere > 0 ? 'was frozen and resumed' : 'wasn\'t frozen'}. ${whileAway.length ? `While you were away, the tab in charge changed: ${describe(whileAway)}. ` : ''}${afterReturn.length ? `After you came back: ${describe(afterReturn)}` : 'After you came back, the tab in charge didn\'t change'}`,
    });
    storyResults('After coming back', storm);
    const summary = summarize(s.from);
    setOutcome(4, `${summary.text.replace('Done:', `Done after ${fmtAway(away)} away:`)}`, summary.tone);
    finishStep(4);
  } catch (e) {
    setOutcome(4, `Error: ${e.message}`, 'bad');
  } finally {
    running = null;
    showState();
  }
}

async function step5(progress) {
  const from = report.checks.length;
  const takeoversFrom = report.takeovers.length;
  await ensureItems();
  progress('Putting the helper tab in charge…');
  await giveTo(helper.tab);
  const closingTab = helper.tab;
  const t0 = performance.now();
  let asked = false;
  const s = await writeStorm({
    seconds: 20,
    label: 'Closing the helper tab',
    progress,
    onTick: () => {
      if (asked || performance.now() - t0 < 3000) return;
      asked = true;
      page.postMessage({ type: 'close', to: closingTab });
      try { helperWindow?.close(); } catch { /* the helper closes itself */ }
    },
  });
  storyResults('Closing test', s);
  const closed = report.takeovers.slice(takeoversFrom).find((t) => t.reason === 'closed');
  if (closed) addResult({ label: 'Closing test: library unavailable after the tab in charge closed', ms: closed.gapMs, target: TARGETS.ready, detail: `Opening the database in this tab took ${fmtMs(closed.openMs)}` });
  else addResult({ label: 'Closing test: the helper tab closed', ok: false, value: 'Not seen', detail: 'The helper tab didn\'t close. Close it by hand during the test, then run step 5 again' });
  const summary = summarize(from);
  setOutcome(5, summary.text, summary.tone);
  finishStep(5);
}

async function step6() {
  report.stats = lib.stats;
  report.copied = new Date().toISOString();
  report.steps[6] = { done: true, outcome: 'Copied. Paste it into the chat.', tone: 'good' };
  const text = JSON.stringify(report, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    save();
    showState();
  } catch {
    // Some browsers block copying; the text can still be selected and copied by hand.
    const box = $('#copy-box');
    box.value = text;
    box.hidden = false;
    box.select();
    report.steps[6] = { done: true, outcome: 'Copying was blocked. Copy the text in the box below by hand, then paste it into the chat.', tone: 'wait' };
    save();
    showState();
  }
}

async function runStep(step, fn) {
  running = step;
  showState();
  const progress = (text) => setOutcome(step, text, 'wait');
  try { await fn(progress); } catch (e) {
    logLine(`Step ${step}: ${e.message}`);
    setOutcome(step, `Error: ${e.message}`, 'bad');
  }
  running = null;
  showState();
}

/* ----------------------------------------------------------------- drawing */

function showState() {
  if (IS_HELPER) {
    $('#helper-role').textContent = lib.role === 'leader' ? `Helper tab ${lib.tab}: in charge of the library right now.` : `Helper tab ${lib.tab}: working through the other tab.`;
    return;
  }
  const ready = lib.role === 'leader' || (lib.role === 'follower' && lib.leader);
  const s4 = report.steps[4];
  const needsHelper = { 2: true, 3: true, 4: true, 5: true };
  let current = null;
  for (let n = 1; n <= 6; n += 1) {
    const li = $(`.step[data-step="${n}"]`);
    const done = Boolean(report.steps[n]?.done);
    if (!done && current == null) current = n;
    li.classList.toggle('done', done);
    li.classList.toggle('current', current === n);
    const button = $(`[data-step-button="${n}"]`);
    button.disabled = Boolean(running) || !ready || (needsHelper[n] && !helper) || (n === 4 && s4?.waiting) || (n === 1 && Boolean(helper));
    button.classList.toggle('primary', current === n); // the next step stands out
    const out = $(`[data-outcome="${n}"]`);
    const step = report.steps[n];
    out.textContent = step?.outcome || (needsHelper[n] && !helper && !done ? 'Needs the helper tab: step 1.' : '');
    out.className = `outcome ${step?.tone || ''}`;
  }
  $('[data-step-button="1"]').textContent = report.steps[1]?.done && !helper ? 'Open the helper tab again' : 'Open the helper tab';
  $('[data-step-button="4"]').textContent = report.steps[4]?.done ? 'Start again' : 'Start';
  const role = lib.role === 'leader' ? 'This tab is in charge of the library' : lib.leader ? `The ${lib.leader.tab === helper?.tab ? 'helper tab' : `tab ${lib.leader.tab}`} is in charge of the library` : 'Waiting for a tab to take charge';
  const library = items == null || unread == null ? '' : ` Library: ${items.toLocaleString()} items, ${unread.toLocaleString()} unread.`;
  $('#status').textContent = `${role}.${library}`;
  const warning = $('#warning');
  warning.hidden = !otherMain;
  warning.textContent = 'This test page is also open in another tab as a main tab. Close the other copies and keep this one, then reload it.';
}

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

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const step = Number(button.dataset.stepButton);
  if (step === 1) runStep(1, step1);
  if (step === 2) runStep(2, step2);
  if (step === 3) runStep(3, step3);
  if (step === 4) runStep(4, step4Start);
  if (step === 5) runStep(5, step5);
  if (step === 6) step6();
  if (button.dataset.action === 'start-over') {
    try { sessionStorage.removeItem(SAVE_KEY); } catch { /* nothing to clear */ }
    location.reload();
  }
});

/* ----------------------------------------------------------------- start */

if (IS_HELPER) {
  $('#main-view').hidden = true;
  $('#helper-view').hidden = false;
  document.title = 'Seymour spike 6: helper tab';
} else {
  showDevice();
  for (const r of report.checks) addResult(r, { restoring: true });
  for (const t of report.takeovers) addTakeover(t, { restoring: true });
}

if (!('locks' in navigator) || !('BroadcastChannel' in window)) {
  $('#status').textContent = 'This browser can\'t run this test (Web Locks or BroadcastChannel missing).';
} else {
  lib.start();
  if (IS_HELPER) page.postMessage({ type: 'helper', tab: lib.tab });
  else {
    page.postMessage({ type: 'main' });
    page.postMessage({ type: 'who-is-helper' });
    refreshSoon();
    // Step 4 still waiting after a reload: the browser may have reloaded this tab after
    // a long time in the background.
    if (report.steps[4]?.waiting && report.steps[4].leftAt != null) cameBack({ reloaded: true });
  }
  showState();
}

// For the automated tests.
window.__spike = { lib, fill, speedCheck, handoverTest, writeStorm, storyResults, settings, cameBack, get helper() { return helper; } };
