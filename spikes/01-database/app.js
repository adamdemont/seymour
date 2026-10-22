// The page side of spike 1: drives the worker, shows results against the targets in
// the requirements, and collects everything into a report that can be copied.

const $ = (selector) => document.querySelector(selector);
const report = {
  spike: 'database',
  version: 3,
  started: new Date().toISOString(),
  userAgent: navigator.userAgent,
  standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
};

// From the requirements: search within 300 ms; lists and single changes feel instant;
// bulk changes run in the background and the screen never freezes.
// Huge changes (a whole backlog at once) run in the background with progress shown, so
// they get more room than everyday bulk changes.
const TARGETS = { search: 300, list: 100, 'write-one': 50, 'write-bulk': 1000, 'write-huge': 5000, frame: 50, exact: 1000 };
const LONG_FRAME = 50;
// Checks with an "ok" answer pass on correctness; the rest pass on time.
const passed = (r) => (r.ok !== undefined ? r.ok : r.ms <= TARGETS[r.kind]);
const fmtMs = (ms) => (ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms).toLocaleString()} ms`);
const fmtBytes = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

function logLine(text) {
  const el = $('#log');
  el.textContent += `${new Date().toLocaleTimeString()}  ${text}\n`;
  el.scrollTop = el.scrollHeight;
}

function setBusy(busy) {
  document.querySelectorAll('button[data-run], button[data-action="measure"], button[data-action="wipe"]')
    .forEach((b) => { b.disabled = busy; });
}

function deviceRow(label, value, ok = null) {
  const badge = ok === null ? '' : `<span class="badge ${ok ? 'pass' : 'fail'}">${ok ? 'Yes' : 'No'}</span>`;
  return `<tr><th>${label}</th><td>${value}</td><td>${badge}</td></tr>`;
}

async function showDevice(caps, loadMs, openMs) {
  const estimate = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = await navigator.storage?.persisted?.().catch(() => null);
  report.device = { ...caps, loadMs, openMs, persisted, quota: estimate?.quota, usage: estimate?.usage };
  $('#device').innerHTML = [
    deviceRow('Browser', navigator.userAgent.replace(/\) /, ')<br>')),
    deviceRow('Installed as an app', report.standalone ? 'Yes' : 'No, running in a browser tab'),
    deviceRow('SQLite version', caps.sqlite_version),
    deviceRow('Private file storage', caps.opfs_available ? 'Available' : 'Missing', caps.opfs_available),
    deviceRow('Fast file access in workers', caps.sync_access_handles ? 'Available' : 'Missing', caps.sync_access_handles),
    deviceRow('Full-text search (FTS5)', caps.fts5 ? 'Built in' : 'Missing', caps.fts5),
    deviceRow('Write-ahead journal', caps.journal_mode === 'wal' ? 'On' : `Not available (${caps.journal_mode || 'unknown'})`, caps.journal_mode === 'wal'),
    deviceRow('Local time in the database', caps.local_time ? 'Matches this device' : 'Differs from this device', caps.local_time),
    deviceRow('Database engine load', fmtMs(loadMs)),
    deviceRow('Database open', fmtMs(openMs)),
    deviceRow('Storage kept permanently', persisted === null ? 'Unknown' : persisted ? 'Yes' : 'Not yet', persisted),
    deviceRow('Space the browser allows', estimate?.quota ? fmtBytes(estimate.quota) : 'Unknown'),
    deviceRow('Space used by this test', estimate?.usage !== undefined ? fmtBytes(estimate.usage) : 'Unknown'),
  ].join('');
}

function showResults(data) {
  report.results = data.results;
  report.libraryPosts = data.total;
  report.databaseBytes = data.bytes;
  const rows = [];
  if (report.fill) {
    const f = report.fill;
    rows.push(`<tr><td>Import ${f.total.toLocaleString()} posts<br><span class="muted">${fmtMs(f.rowsMs)} writing, ${fmtMs(f.indexMs)} building the search index, ${fmtMs(f.totalsMs ?? 0)} counting totals; making up the test posts took another ${fmtMs(f.generateMs)}</span></td><td class="num">${fmtMs(f.insertMs)}</td><td>For information</td><td><span class="badge info">${Math.round(f.total / (f.insertMs / 1000)).toLocaleString()} a second</span></td></tr>`);
  }
  for (const r of data.results) {
    const pass = passed(r);
    const detail = r.kind === 'search' ? `<br><span class="muted">${r.query}: ${r.matches.toLocaleString()} matches</span>`
      : r.detail ? `<br><span class="muted">${r.detail}</span>` : '';
    const target = r.ok !== undefined ? 'Must match' : `Under ${TARGETS[r.kind]} ms`;
    const verdict = pass ? 'Pass' : r.ok !== undefined ? 'Wrong' : 'Too slow';
    rows.push(`<tr><td>${r.label}${detail}</td><td class="num">${fmtMs(r.ms)}</td><td>${target}</td><td><span class="badge ${pass ? 'pass' : 'fail'}">${verdict}</span></td></tr>`);
  }
  rows.push(`<tr><td>Database size</td><td class="num">${fmtBytes(data.bytes)}</td><td>For information</td><td></td></tr>`);
  $('#results').innerHTML = rows.join('');

  const failures = data.results.filter((r) => !passed(r));
  const at50k = data.total >= 50000;
  $('#verdict').textContent = failures.length
    ? `${failures.length} of ${data.results.length} checks missed their target with ${data.total.toLocaleString()} posts.`
    : `All ${data.results.length} checks passed with ${data.total.toLocaleString()} posts${at50k ? '.' : '. Run the full test to check at 50,000.'}`;
  report.verdict = $('#verdict').textContent;
}

// Watches for screen freezes while the worker measures: any gap between frames longer
// than 50 ms, with the step the worker was on. Gaps while the page was hidden (switching
// apps, the screen turning off) don't count: the browser stops drawing then anyway.
let watching = false;
let currentStep = '';
let longFrames = [];
let hiddenSince = null;
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenSince = performance.now(); });
function watchFrames() {
  watching = true;
  longFrames = [];
  hiddenSince = document.hidden ? performance.now() : null;
  let last = performance.now();
  const tick = (now) => {
    const gap = now - last;
    if (gap > LONG_FRAME) longFrames.push({ ms: Math.round(gap), step: currentStep, hidden: hiddenSince !== null && hiddenSince >= last - 1 });
    hiddenSince = null;
    last = now;
    if (watching) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const worker = new Worker('./worker.js', { type: 'module' });
worker.onerror = (e) => {
  $('#verdict').textContent = `The database could not start: ${e.message || 'unknown error'}`;
  report.error = e.message || 'worker failed to start';
  logLine(`Worker error: ${e.message}`);
};
worker.onmessage = async ({ data }) => {
  switch (data.type) {
    case 'opened': {
      await showDevice(data.caps, data.loadMs, data.openMs);
      report.storedAtStart = data.existing;
      if (data.existing > 0) {
        $('#persisted').textContent = `Stored from an earlier run: ${data.existing.toLocaleString()} posts (${fmtBytes(data.bytes)}). The data survived closing and reopening.`;
        report.survivedReload = true;
      } else {
        $('#persisted').textContent = 'No stored test data yet. Run a test, then close and reopen this page to check the data is kept.';
      }
      $('#verdict').textContent = 'Ready.';
      setBusy(false);
      logLine(`Opened SQLite ${data.caps.sqlite_version} in ${fmtMs(data.openMs)}; ${data.existing} posts stored.`);
      break;
    }
    case 'busy':
      $('#verdict').textContent = 'This test is open in another tab. Close that tab, and this page will carry on by itself.';
      break;
    case 'progress':
      $('#progress').hidden = false;
      $('#progress').value = data.done / data.total;
      $('#verdict').textContent = `Adding posts: ${data.done.toLocaleString()} of ${data.total.toLocaleString()}…`;
      break;
    case 'filled':
      report.fill = data;
      $('#progress').hidden = true;
      $('#persisted').textContent = `${data.total.toLocaleString()} test posts stored. Close this page completely, reopen it, and this line should say they are still here.`;
      logLine(`Added ${data.total} posts in ${fmtMs(data.insertMs)}; search index tidied in ${fmtMs(data.optimizeMs)}.`);
      $('#verdict').textContent = 'Measuring…';
      watchFrames();
      worker.postMessage({ action: 'measure' });
      break;
    case 'step':
      currentStep = data.label;
      if (data.label) $('#verdict').textContent = `Measuring: ${data.label}…`;
      break;
    case 'measured': {
      watching = false;
      report.longFrames = longFrames;
      const counted = longFrames.filter((f) => !f.hidden);
      const worst = counted.reduce((a, b) => (b.ms > a.ms ? b : a), { ms: 0, step: '' });
      const skipped = longFrames.length - counted.length;
      data.results.push({
        kind: 'frame', label: 'Longest screen freeze while measuring', ms: worst.ms,
        detail: [worst.ms > LONG_FRAME ? `During: ${worst.step || 'between steps'}` : '', skipped ? `${skipped} pause${skipped > 1 ? 's' : ''} while the page was hidden not counted` : ''].filter(Boolean).join('; '),
      });
      showResults(data);
      setBusy(false);
      logLine(`Measured ${data.results.length} checks.`);
      showDevice(report.device, report.device.loadMs, report.device.openMs);
      break;
    }
    case 'wiped':
      $('#results').innerHTML = '<tr><td colspan="4" class="muted">Test data cleared.</td></tr>';
      $('#persisted').textContent = 'Test data cleared.';
      $('#verdict').textContent = 'Ready.';
      setBusy(false);
      break;
    case 'error':
      $('#verdict').textContent = /Access Handle/i.test(data.message)
        ? 'This test is still open in another tab on this device. Close every other tab with this page, then reload this one.'
        : `Something failed during "${data.action}": ${data.message}`;
      report.error = data;
      logLine(`Error: ${data.message}\n${data.stack}`);
      setBusy(false);
      break;
    case 'log':
      logLine(data.text);
      break;
    default:
      break;
  }
};

document.addEventListener('click', async (e) => {
  const run = e.target.closest('[data-run]');
  if (run) {
    setBusy(true);
    report.fill = null;
    worker.postMessage({ action: 'fill', total: Number(run.dataset.run) });
    return;
  }
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'measure') {
    setBusy(true);
    report.fill = null;
    $('#verdict').textContent = 'Measuring…';
    watchFrames();
    worker.postMessage({ action: 'measure' });
  } else if (action === 'wipe') {
    setBusy(true);
    worker.postMessage({ action: 'wipe' });
  } else if (action === 'persist') {
    const granted = await navigator.storage?.persist?.().catch(() => false);
    logLine(granted ? 'The browser will keep this storage permanently.' : 'The browser did not grant permanent storage (normal until the app is installed).');
    showDevice(report.device, report.device.loadMs, report.device.openMs);
  } else if (action === 'copy') {
    const text = JSON.stringify(report, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      logLine('Results copied. Paste them into the chat.');
    } catch {
      logLine('Copying was blocked; here are the results:\n' + text);
    }
  }
});

worker.postMessage({ action: 'open' });
