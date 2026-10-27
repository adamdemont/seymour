// Spike 2's page: drives the worker and shows what's happening.

import { startSignIn, relayConfig, signOut, tokensFor, PROVIDERS } from './cloud/auth.js';
import { pickFolder } from './cloud/google.js';
import { folderSupported, chooseFolder, reconnect } from './cloud/folder.js';

const $ = (s) => document.querySelector(s);
const report = { spike: 'sync', version: 1, userAgent: navigator.userAgent, started: new Date().toISOString(), events: [] };
let state = null;
let googleParent = null;
let folderHandle = null; // kept while Seymour waits for permission to use the folder again

function logLine(text) {
  const el = $('#log');
  el.textContent = `${new Date().toLocaleTimeString()}  ${text}\n${el.textContent}`.slice(0, 20000);
  report.events.push({ at: new Date().toISOString(), text });
  if (report.events.length > 300) report.events.shift();
}

function banner(text) {
  // A tab opened before this page learned to take turns can still be holding the database.
  if (/Access Handle/i.test(text || '')) text = 'Seymour is still open in another tab on this device. Close every other tab with this page, then reload this one.';
  $('#banner').hidden = !text;
  $('#banner').textContent = text || '';
}

/* --------------------------------------------------------------- worker */

// Testing only: ?cloud=local&device=N makes this tab a separate device using pretend
// cloud storage in the browser.
const params = new URLSearchParams(location.search);
const LOCAL = params.get('cloud') === 'local';
const worker = new Worker(`./worker.js${params.get('device') ? `?device=${encodeURIComponent(params.get('device'))}` : ''}`, { type: 'module' });
const waiting = new Map();
let nextId = 1;
worker.onmessage = ({ data }) => {
  if (data.type === 'log' || data.type === 'progress') { logLine(data.text); return; }
  if (data.type === 'busy') { banner('This page is open in another tab. Close that tab, and this one will carry on by itself.'); return; }
  const w = waiting.get(data.id);
  if (!w) return;
  waiting.delete(data.id);
  if (data.ok) w.resolve(data.result); else w.reject(Object.assign(new Error(data.error), { name: data.name }));
};
worker.onerror = (e) => banner(`The sync engine could not start: ${e.message || 'unknown error'}`);
const call = (command, args) => new Promise((resolve, reject) => {
  const id = nextId++;
  waiting.set(id, { resolve, reject });
  worker.postMessage({ id, command, args });
});

/* ------------------------------------------------------------- drawing */

const ago = (ms) => {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function suggestedName() {
  const ua = navigator.userAgent;
  const device = /Android/.test(ua) ? 'Android phone' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : 'Computer';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'browser';
  return `${device}, ${browser}`;
}

async function drawStatus() {
  state = await call('status');
  if (!state.deviceName || state.deviceName === 'This device') state = await call('setName', { name: suggestedName() });
  report.status = state;
  const name = $('#device-name');
  if (document.activeElement !== name) name.value = state.deviceName && state.deviceName !== 'This device' ? state.deviceName : suggestedName();

  const cfg = await relayConfig();
  const missing = Object.keys(PROVIDERS).filter((p) => !cfg[p]?.ready);
  for (const b of document.querySelectorAll('[data-connect]')) b.disabled = !cfg[b.dataset.connect]?.ready;
  $('#not-ready').textContent = missing.length ? `Not set up yet: ${missing.map((p) => PROVIDERS[p].label).join(', ')}.` : '';
  for (const b of document.querySelectorAll('[data-folder]')) b.disabled = !folderSupported();
  $('#folder-note').textContent = folderSupported()
    ? 'iCloud Drive: on Windows, install iCloud for Windows with iCloud Drive turned on, then choose iCloudDrive in your user folder; on a Mac, choose iCloud Drive in the sidebar. Seymour keeps its files in a Seymour folder there.'
    : 'iCloud Drive and folders on this computer need Chrome or Edge on a computer.';
  if (LOCAL && !document.querySelector('[data-do="use-local"]')) {
    document.querySelector('#connect .row').insertAdjacentHTML('beforeend', '<button data-do="use-local">Local test storage</button>');
  }

  $('#connect').hidden = Boolean(state.provider);
  $('#connected').hidden = !state.provider;
  if (state.provider) {
    const a = state.account || {};
    if (a.signedOut) banner(`${state.provider.label} sign-in has ended. Disconnect, then connect again.`);
    folderHandle = a.needsPermission ? await call('folderHandle') : null;
    $('#reconnect').hidden = !a.needsPermission;
    // Not being allowed to read the account's name (403) doesn't affect syncing.
    $('#account').innerHTML = a.needsPermission ? `<span class="badge bad">Needs permission</span> ${esc(a.error)}`
      : a.error && a.status !== 403 ? `<span class="badge bad">Problem</span> ${esc(a.error)}`
      : a.error ? `Connected to <strong>${esc(state.provider.label)}</strong> <span class="muted">(reconnect to show which account)</span>`
        : state.provider.id === 'folder' ? `Connected to <strong>${esc(state.provider.label)}</strong>`
          : `Connected to <strong>${esc(state.provider.label)}</strong> as ${esc(a.name || '')} ${a.email ? `(${esc(a.email)})` : ''}`;
    $('#where').textContent = `Seymour's files go in ${state.provider.where}.`;
  }

  $('#library-needs-cloud').hidden = Boolean(state.provider);
  $('#library-choose').hidden = !state.provider || Boolean(state.library);
  $('#library-joined').hidden = !state.library;
  $('#google-place').hidden = state.provider?.id !== 'google';
  $('#try').hidden = !state.library;
  $('#big').hidden = !state.library;
  if (state.provider && !state.library) drawLibraries();
  if (state.library) {
    $('#library-line').innerHTML = `<strong>${esc(state.library.name)}</strong> ${state.library.locked ? '<span class="badge ok">Encrypted</span>' : '<span class="badge info">Not encrypted</span>'}`;
    drawDevices();
    drawView(await call('view'));
  }
}

async function drawLibraries() {
  const el = $('#existing');
  el.innerHTML = '<p class="muted">Looking for libraries…</p>';
  try {
    const libs = await call('listLibraries');
    el.innerHTML = libs.length
      ? `<p><strong>Join a library</strong></p>${libs.map((l) => `<div class="row"><span>${esc(l.name)}</span><input type="password" placeholder="Passphrase, if it has one" data-pass="${esc(l.name)}" autocomplete="current-password"><button class="primary" data-join="${esc(l.name)}">Join</button></div>`).join('')}`
      : '<p class="muted">No libraries here yet.</p>';
  } catch (e) {
    el.innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
}

async function drawDevices() {
  try {
    const list = await call('devices');
    $('#devices').innerHTML = list.map((d) => `<tr><td>${esc(d.name)}${d.self ? ' <span class="badge info">This one</span>' : ''}${d.stuck ? ' <span class="badge bad">Needs a snapshot</span>' : ''}</td><td>${ago(d.lastSeen)}</td></tr>`).join('');
  } catch (e) {
    $('#devices').innerHTML = `<tr><td colspan="2" class="error">${esc(e.message)}</td></tr>`;
  }
}

function drawView(v) {
  $('#v-category').textContent = v.category;
  $('#v-theme').textContent = v.theme;
  const p = v.posts || {};
  const count = (n, one, many) => `${(n || 0).toLocaleString()} ${n === 1 ? one : many}`;
  $('#v-posts').textContent = `${count(p.n, 'item', 'items')}, ${(p.unread || 0).toLocaleString()} unread, ${count(p.favorites, 'favorite', 'favorites')}${v.waiting ? `; ${count(v.waiting, 'change', 'changes')} waiting to upload` : ''}`;
  $('#v-newest').innerHTML = v.newest.length
    ? v.newest.map((r) => `<tr><td class="${r.is_read ? 'read' : ''}">${esc(r.title)}</td><td>${r.is_favorite ? '★' : ''} ${r.is_read ? '<span class="badge info">Read</span>' : '<span class="badge ok">Unread</span>'}</td></tr>`).join('')
    : '<tr><td class="muted" colspan="2">No items yet.</td></tr>';
}

/* ---------------------------------------------------------------- sync */

let lastSync = null;
async function sync(reason) {
  if (!state?.library) return;
  const r = await call('sync', { reason });
  if (!r) return;
  if (r.reason !== reason) return; // joined a sync that was already running; it reports itself
  lastSync = r;
  report.lastSyncs = (report.lastSyncs || []).concat(r).slice(-30);
  if (r.error) {
    banner(r.signedOut ? 'Your cloud sign-in has ended. Disconnect, then connect again.' : r.needsPermission ? r.error : `Sync failed: ${r.error}`);
    if (r.needsPermission) await drawStatus();
    logLine(`Sync failed (${reason}): ${r.error}`);
  } else {
    banner('');
    if (r.sent || r.arrived) logLine(`Synced (${reason}): sent ${r.sent}, received ${r.arrived} changes, ${r.requests} requests, ${r.ms} ms.`);
  }
  $('#sync-line').textContent = `Last synced ${new Date(r.at).toLocaleTimeString()} (${r.ms} ms, ${r.requests} requests)`;
  drawView(await call('view'));
  if (r.arrived || reason === 'button') drawDevices();
}

let soon = null;
const syncSoon = () => { clearTimeout(soon); soon = setTimeout(() => sync('after a change'), 2000); };
setInterval(() => { if (document.visibilityState === 'visible') sync('every 60 seconds'); }, 60_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync('page opened'); });

/* ------------------------------------------------------------- actions */

const busy = async (button, fn) => {
  const all = document.querySelectorAll('button');
  all.forEach((b) => { b.dataset.wasDisabled = b.disabled; b.disabled = true; });
  try { return await fn(); } catch (e) {
    banner(e.message);
    logLine(`Error: ${e.message}`);
    report.errors = (report.errors || []).concat(e.message);
  } finally {
    all.forEach((b) => { b.disabled = b.dataset.wasDisabled === 'true'; });
  }
};

function bigRow(label, value) {
  const body = $('#big-results');
  if (body.querySelector('.muted')) body.innerHTML = '';
  body.insertAdjacentHTML('beforeend', `<tr><td>${label}</td><td class="num">${value}</td></tr>`);
}
const sec = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
const mb = (b) => `${(b / 1e6).toFixed(1)} MB`;

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  banner('');
  if (b.dataset.connect) return busy(b, () => startSignIn(b.dataset.connect));
  if (b.dataset.join) {
    const pass = document.querySelector(`[data-pass="${CSS.escape(b.dataset.join)}"]`)?.value || '';
    return busy(b, async () => {
      logLine(`Joining ${b.dataset.join}…`);
      const r = await call('join', { name: b.dataset.join, passphrase: pass, create: false });
      report.join = r;
      logLine(`Joined: unlocking took ${sec(Math.round(r.unlockMs))}, catching up took ${sec(Math.round(r.joinMs))} (${r.arrived} changes).`);
      await drawStatus();
    });
  }
  if (b.dataset.act) {
    return busy(b, async () => {
      const r = await call('act', { what: b.dataset.act });
      logLine(r.message);
      drawView(r.view);
      syncSoon();
    });
  }
  switch (b.dataset.do) {
    case 'save-name':
      return busy(b, async () => { await call('setName', { name: $('#device-name').value }); logLine('Device name saved.'); await drawStatus(); });
    case 'use-icloud':
    case 'use-folder':
      // The picker must open straight from the tap, before anything else waits.
      return busy(b, async () => {
        const handle = await chooseFolder();
        if (!handle) return;
        await call('useFolder', { handle, kind: b.dataset.do === 'use-icloud' ? 'icloud' : 'folder' });
        logLine(`Using ${handle.name} for Seymour's files.`);
        await drawStatus();
      });
    case 'reconnect-folder':
      return busy(b, async () => {
        if (!folderHandle || !(await reconnect(folderHandle))) throw new Error('Seymour still needs permission to use the folder. Tap Reconnect folder, then choose Allow.');
        logLine('Permission to use the folder granted.');
        await drawStatus();
        await sync('reconnected');
      });
    case 'use-local':
      return busy(b, async () => { await call('useLocal'); await drawStatus(); });
    case 'disconnect':
      return busy(b, async () => {
        if (!confirm('Disconnect? This device leaves the library and its copy is removed. The library stays in your cloud storage.')) return;
        if (!['local', 'folder'].includes(state.provider.id)) await signOut(state.provider.id);
        await call('disconnect');
        await drawStatus();
      });
    case 'pick-folder':
      return busy(b, async () => {
        const cfg = (await relayConfig()).google;
        const picked = await pickFolder({ accessToken: await tokensFor('google').get(), apiKey: cfg.apiKey, appId: cfg.appId });
        if (picked) { googleParent = picked.id; $('#picked').textContent = picked.name; }
      });
    case 'create':
      return busy(b, async () => {
        const name = $('#lib-name').value.trim();
        if (!name || /[\\/:*?"<>|]/.test(name)) throw new Error('Use a name without \\ / : * ? " < > |');
        const pass = $('#lib-pass').value;
        if (pass && pass.length < 8) throw new Error('Use a passphrase of at least 8 characters, or none.');
        logLine(`Creating ${name}${pass ? ' (encrypted)' : ''}…`);
        const r = await call('join', { name, passphrase: pass, create: true, googleParent });
        report.create = r;
        logLine(`Created. Setting up the passphrase took ${sec(Math.round(r.unlockMs))}.`);
        $('#lib-pass').value = '';
        await drawStatus();
      });
    case 'leave':
      return busy(b, async () => {
        if (!confirm("Leave the library on this device? This device's copy is removed; the library stays in your cloud storage.")) return;
        await call('leave');
        await drawStatus();
      });
    case 'sync':
      return busy(b, () => sync('button'));
    case 'big':
      return busy(b, async () => {
        if (!confirm('Build 50,000 test items and upload them? This takes a few minutes on a phone and uses about 50 MB of your cloud storage.')) return;
        const t0 = performance.now();
        const r = await call('bigTest', { total: 50000 });
        report.bigTest = { ...r, totalMs: Math.round(performance.now() - t0) };
        bigRow('Record 50,000 new items', sec(r.times.record));
        bigRow(`Upload them (${mb(r.uploadedBytes)})`, sec(r.times.upload));
        bigRow(`Write a snapshot (${mb(r.snapshotBytes)})`, sec(r.times.snapshot));
        drawView(await call('view'));
      });
    case 'restart':
      return busy(b, async () => {
        if (!confirm("Remove this device's copy and rebuild it from the newest snapshot?")) return;
        const r = await call('restart');
        report.restart = r;
        bigRow(`Start fresh from the snapshot (${r.posts.toLocaleString()} items)`, sec(r.ms));
        await drawStatus();
      });
    case 'kdf':
      return busy(b, async () => {
        const r = await call('kdfTest');
        report.kdf = r;
        bigRow('Unlock with a passphrase (Argon2id, 64 MiB)', sec(r.argon2idMs));
        bigRow('For comparison: PBKDF2, 600,000 rounds', sec(r.pbkdf2Ms));
      });
    case 'copy': {
      report.syncLog = await call('syncLog').catch(() => null);
      const text = JSON.stringify(report, null, 2);
      try { await navigator.clipboard.writeText(text); logLine('Results copied. Paste them into the chat.'); } catch { logLine(`Copying was blocked; here are the results:\n${text}`); }
      return undefined;
    }
    default:
      return undefined;
  }
});

/* ---------------------------------------------------------------- start */

(async () => {
  try {
    state = await call('init');
    banner('');
    await drawStatus();
    if (state.library) sync('page opened');
  } catch (e) {
    banner(e.message);
  }
})();
