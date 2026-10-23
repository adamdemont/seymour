// Spike 4's page: saving large podcast episodes for offline listening.
//
// Three ways to save, compared on real phones:
//   1. With progress: the episode streams into the browser's private file storage (OPFS)
//      through a worker, straight from the podcast's server when it allows that, else
//      through Seymour's relay. Interrupted downloads resume where they stopped.
//   2. Without the relay: the browser fetches the file without being allowed to read it
//      ("no-cors") and keeps it in its cache. No progress, no resuming, but no relay.
//   3. With the app closed: Chrome's Background Fetch, finished by the service worker.

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mb = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b >= 1e3 ? `${Math.round(b / 1e3)} KB` : `${b || 0} B`);
const sec = (ms) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s` : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);
const at = (s) => { const t = Math.round(s); const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BASE = new URL('./', location.href).pathname; // /04-media/
const MEDIA_CACHE = 'seymour-media';
const BIG = 100e6;

// The results survive reloads, since the offline test means reloading with no connection.
const REPORT_KEY = 'seymour-spike4-report';
const freshReport = () => ({ spike: 'media', version: 2, userAgent: navigator.userAgent, started: new Date().toISOString(), pageLoads: 0, events: [], storage: [], saves: [], plays: [] });
let report;
try { report = JSON.parse(localStorage.getItem(REPORT_KEY)); } catch { report = null; }
if (report?.spike !== 'media' || report.version !== 2) report = freshReport();
report.pageLoads += 1;
report.userAgent = navigator.userAgent;
function saveReport() {
  report.events = report.events.slice(-200);
  report.storage = report.storage.slice(-40);
  try { localStorage.setItem(REPORT_KEY, JSON.stringify(report)); } catch { /* still copyable */ }
}

let deviceId;
try { deviceId = localStorage.getItem('seymour-device') || ''; } catch { deviceId = ''; }
if (!deviceId) {
  deviceId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('seymour-device', deviceId); } catch { /* fine */ }
}
const relayHeaders = { 'x-seymour-device': deviceId };

function showLine(at, text) {
  const el = $('#log');
  el.textContent = `${new Date(at).toLocaleTimeString()}  ${text}\n${el.textContent}`.slice(0, 20000);
}
function logLine(text) {
  const at = new Date().toISOString();
  showLine(at, text);
  report.events.push({ at, text });
  saveReport();
}
for (const e of report.events.slice(-30)) showLine(e.at, e.text);
function banner(text) { $('#banner').hidden = !text; $('#banner').textContent = text || ''; }

/* ---------------------------------------------------------- offline page */

async function startServiceWorker() {
  const el = $('#offline-ready');
  if (!('serviceWorker' in navigator)) { el.textContent = 'This browser can\'t keep the page for offline use.'; return; }
  try {
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    el.textContent = navigator.onLine ? 'Ready for offline use: this page opens with no connection.' : 'Offline: opened from the saved copy.';
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type === 'background-done') reportBackgroundResults().then(listSaved);
    });
  } catch (e) {
    el.textContent = `Couldn't set up offline use: ${e.message}`;
  }
}

/* --------------------------------------------------------- the podcasts */

const PODCASTS = [
  { name: 'Lex Fridman Podcast', url: 'https://lexfridman.com/feed/podcast/' },
  { name: 'Acquired', url: 'https://feeds.transistor.fm/acquired' },
  { name: 'The Vergecast', url: 'https://feeds.megaphone.fm/vergecast' },
  { name: 'Syntax', url: 'https://feed.syntax.fm/' },
  { name: 'Planet Money', url: 'https://feeds.npr.org/510289/podcast.xml', small: true },
];

// For checking this page on a development machine, which can't reach the real podcasts:
// ?local=direct or ?local=relay uses stand-in feeds served at feeds.bench.test:8080.
const LOCAL = new URLSearchParams(location.search).get('local');
if (LOCAL) {
  PODCASTS.splice(0, PODCASTS.length,
    { name: `Local big (${LOCAL})`, url: `http://feeds.bench.test:8080/feeds/${LOCAL}.xml` },
    { name: 'Local small', url: 'http://feeds.bench.test:8080/feeds/small.xml', small: true });
}

let found = null; // { big, small, list }

async function fetchFeed(url) {
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok) return await r.text();
  } catch { /* the site doesn't allow it; use the relay */ }
  const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`, { headers: relayHeaders });
  if (!r.ok) throw new Error(`The relay answered ${r.status}.`);
  return r.text();
}

function seconds(text) {
  if (!text) return 0;
  const parts = text.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

function episodes(xml, podcast) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return [...doc.getElementsByTagName('item')].slice(0, 40).map((item) => {
    const enclosure = item.getElementsByTagName('enclosure')[0];
    if (!enclosure?.getAttribute('url')) return null;
    const duration = seconds(item.getElementsByTagName('itunes:duration')[0]?.textContent);
    const length = Number(enclosure.getAttribute('length')) || 0;
    return {
      podcast: podcast.name,
      title: item.getElementsByTagName('title')[0]?.textContent?.trim() || 'Untitled',
      date: item.getElementsByTagName('pubDate')[0]?.textContent || '',
      url: enclosure.getAttribute('url'),
      type: enclosure.getAttribute('type') || '',
      duration,
      // Some feeds give no size, or a wrong one; 128 kbit/s is a fair guess from the length.
      size: length > 1e6 ? length : duration * 16_000,
    };
  }).filter(Boolean);
}

async function idFor(url) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)));
  return Array.from(hash.subarray(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Does the podcast's server let a web page download the file itself? Asks for 2 bytes.
async function probeDirect(url) {
  const t0 = performance.now();
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { range: 'bytes=0-1' } });
    r.body?.cancel();
    // r.url is where the tracking redirects end: the podcast's own file host.
    return { ok: r.status === 206 || r.ok, status: r.status, ranges: r.status === 206, finalUrl: r.url || url, ms: Math.round(performance.now() - t0) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t0) };
  }
}

// Through the relay: the real size, the final address, and whether the relay can reach it.
async function probeRelay(url) {
  const t0 = performance.now();
  try {
    const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}&fresh=1`, { headers: { ...relayHeaders, range: 'bytes=0-1' } });
    const reached = Boolean(r.headers.get('x-seymour-status'));
    // When the relay couldn't fetch it, its own answer says why.
    const why = reached ? (r.body?.cancel(), undefined) : await r.json().then((b) => b.error_description || b.error, () => undefined);
    const status = Number(r.headers.get('x-seymour-status')) || r.status;
    const total = Number(/\/(\d+)\s*$/.exec(r.headers.get('content-range') || '')?.[1]) || 0;
    return { ok: status === 206 || status === 200, status, total, error: why, redirects: Number(r.headers.get('x-seymour-redirects')) || 0, finalUrl: r.headers.get('x-seymour-final-url') || url, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { ok: false, error: e.message, ms: Math.round(performance.now() - t0) };
  }
}

async function find() {
  $('#episodes').innerHTML = '<p class="muted">Looking…</p>';
  const list = await Promise.all(PODCASTS.map(async (p) => {
    try {
      const all = episodes(await fetchFeed(p.url), p);
      // The newest episode, or for the big test the newest of 100 MB or more.
      const pick = p.small ? all[0] : all.find((e) => e.size >= BIG) || all[0];
      if (!pick) return { podcast: p.name, error: 'No episodes found.' };
      pick.id = await idFor(pick.url);
      const [direct, relay] = await Promise.all([probeDirect(pick.url), probeRelay(pick.url)]);
      pick.direct = direct;
      pick.relay = relay;
      if (relay.total) pick.size = relay.total;
      pick.exactSize = Boolean(relay.total);
      return pick;
    } catch (e) {
      return { podcast: p.name, error: e.message };
    }
  }));
  const ok = list.filter((e) => !e.error);
  const big = ok.filter((e) => e.size >= BIG && (e.direct.ok || e.relay.ok)).sort((a, b) => a.size - b.size)[0] || null;
  const small = ok.find((e) => e.podcast === 'Planet Money' && (e.direct.ok || e.relay.ok)) || ok.filter((e) => e !== big).sort((a, b) => a.size - b.size)[0] || null;
  found = { big, small, list };
  report.found = list.map((e) => (e.error ? e : {
    podcast: e.podcast, title: e.title, size: e.size, exactSize: e.exactSize, duration: e.duration, type: e.type,
    direct: { ...e.direct, finalUrl: undefined, redirected: Boolean(e.direct.finalUrl && e.direct.finalUrl !== e.url) },
    relay: { ok: e.relay.ok, status: e.relay.status, error: e.relay.error, redirects: e.relay.redirects, ms: e.relay.ms },
  }));
  $('#episodes').innerHTML = list.map((e) => {
    if (e.error) return `<div class="episode"><div class="title">${esc(e.podcast)}</div><p class="error">${esc(e.error)}</p></div>`;
    const role = e === big ? '<span class="badge ok">Big</span> ' : e === small ? '<span class="badge ok">Small</span> ' : '';
    const direct = e.direct.ok ? '<span class="badge ok">Direct download allowed</span>' : '<span class="badge info">Needs the relay</span>';
    return `<div class="episode"><div>${role}<span class="title">${esc(e.podcast)}</span></div>`
      + `<div>${esc(e.title)}</div>`
      + `<div class="muted">${mb(e.size)}${e.exactSize ? '' : ' (estimated)'}${e.duration ? `, ${clock(e.duration)}` : ''} · ${direct}</div></div>`;
  }).join('');
  const direct = ok.filter((e) => e.direct.ok).length;
  logLine(`Found ${ok.length} podcasts; ${direct} allow direct downloads. Big: ${big ? `${big.podcast}, ${mb(big.size)}` : 'none'}. Small: ${small ? `${small.podcast}, ${mb(small.size)}` : 'none'}.`);
  await storageSnapshot('after finding episodes');
}

/* ------------------------------------------------------------ the worker */

const worker = new Worker('./download-worker.js');
const waiting = new Map(); // id -> handler

worker.onmessage = ({ data }) => waiting.get(data.id)?.(data);

function writeMeta(meta) {
  return new Promise((resolve) => {
    waiting.set(meta.id, (m) => { if (m.type === 'meta-saved' || m.type === 'failed') { waiting.delete(meta.id); resolve(m); } });
    worker.postMessage({ cmd: 'meta', id: meta.id, meta });
  });
}

function downloadOnce(job, onProgress) {
  return new Promise((resolve) => {
    waiting.set(job.id, (m) => {
      if (m.type === 'progress') onProgress(m);
      else if (m.type !== 'meta-saved') { waiting.delete(job.id); resolve(m); }
    });
    worker.postMessage({ cmd: 'download', ...job });
  });
}

/* ------------------------------------------------- 1. with progress */

let current = null; // the big download running now

async function saveBig(resumeMeta) {
  const ep = resumeMeta || found?.big;
  if (!ep) throw new Error('Find episodes first.');
  const via = resumeMeta ? resumeMeta.via : (ep.direct.ok ? 'direct' : 'relay');
  const total = ep.total || ep.size;
  const meta = resumeMeta || {
    id: ep.id, title: ep.title, podcast: ep.podcast, url: ep.url, type: ep.type, duration: ep.duration,
    method: 'progress', via, store: 'files', total, state: 'downloading', startedAt: new Date().toISOString(),
  };
  await writeMeta(meta);
  const interrupt = !resumeMeta && $('#interrupt').checked;
  const bar = $('#big-progress');
  const status = $('#big-status');
  bar.hidden = false;
  const t0 = performance.now();
  const result = { id: meta.id, podcast: meta.podcast, via, total, interruptTest: interrupt, runs: [] };
  const check = () => ({ total: meta.serverTotal || 0, modified: meta.lastModified || '' });
  let job = { id: meta.id, url: meta.url, via, device: deviceId, total, finalUrl: meta.finalUrl, stopAt: interrupt ? Math.floor(total * 0.3) : 0, check: check() };
  current = meta.id;
  for (;;) {
    const r = await downloadOnce(job, (p) => {
      bar.max = p.total || total;
      bar.value = p.have;
      status.textContent = `${mb(p.have)} of ${mb(p.total || total)} · ${(p.bps * 8 / 1e6).toFixed(1)} Mbit/s · ${via === 'direct' ? 'straight from the podcast' : 'through the relay'}`;
    });
    result.runs.push({ outcome: r.type, have: r.have, requests: r.requests, changed: r.changed || 0, ms: Math.round(r.ms || 0), error: r.error });
    meta.finalUrl = r.finalUrl || meta.finalUrl;
    if (r.check?.total) meta.serverTotal = r.check.total;
    if (r.check?.modified) meta.lastModified = r.check.modified;
    result.changedOnServer = (result.changedOnServer || 0) + (r.changed || 0);
    if (r.total) meta.total = r.total;
    if (r.type === 'stopped' && job.stopAt) {
      // The resume test: carry on after a pause, from where it stopped.
      status.textContent = `Interrupted at ${mb(r.have)} (${Math.round((r.have / meta.total) * 100)}%). Resuming in 2 seconds…`;
      logLine(`Interrupted at ${mb(r.have)}; resuming.`);
      await sleep(2000);
      job = { ...job, stopAt: 0, finalUrl: meta.finalUrl, total: meta.total, check: check() };
      result.resumedFrom = r.have;
      continue;
    }
    if (r.type === 'done') {
      meta.state = 'saved';
      meta.finishedAt = new Date().toISOString();
      meta.size = r.have;
      result.ok = r.have === meta.total;
      status.textContent = `Saved ${mb(r.have)} in ${sec(performance.now() - t0)}${result.resumedFrom ? `, resumed from ${mb(result.resumedFrom)}` : ''}. ${result.ok ? 'Complete: every byte is there.' : `Size mismatch: expected ${mb(meta.total)}.`}`;
    } else {
      meta.state = 'paused';
      status.textContent = r.type === 'stopped' ? `Stopped at ${mb(r.have)}. Resume it from the list below.` : `Stopped at ${mb(r.have)}: ${r.error}`;
    }
    break;
  }
  current = null;
  result.ms = Math.round(performance.now() - t0);
  result.serverGivesDate = Boolean(meta.lastModified);
  if (result.resumedFrom) {
    logLine(`Resume check: ${result.serverGivesDate ? 'the server gives the file\'s date' : 'the server gives no file date, so only the size is compared'}; `
      + `${result.changedOnServer ? 'the file had changed, so it started over' : 'size and date matched, so the parts were joined'}.`);
  }
  result.mbitPerSecond = Number(((meta.total * 8) / 1e6 / (result.ms / 1000)).toFixed(1));
  await writeMeta(meta);
  report.saves.push({ method: 'progress', ...result });
  logLine(`Save with progress (${via}): ${meta.state}, ${mb(meta.size || 0)} in ${sec(result.ms)}.`);
  await listSaved();
  await storageSnapshot(`after saving ${meta.podcast} with progress`);
}

/* --------------------------------------------- 2. without the relay */

async function saveOpaque() {
  const ep = found?.small;
  if (!ep) throw new Error('Find episodes first.');
  const id = `${ep.id}-c`;
  const status = $('#opaque-status');
  const before = (await navigator.storage.estimate()).usage || 0;
  const meta = { id, title: ep.title, podcast: ep.podcast, url: ep.url, type: ep.type, duration: ep.duration, method: 'no-relay', store: 'cache', total: ep.size, state: 'downloading', startedAt: new Date().toISOString() };
  await writeMeta(meta);
  const t0 = performance.now();
  const tick = setInterval(() => { status.textContent = `Saving… ${sec(performance.now() - t0)} so far (no progress is available this way).`; }, 500);
  const result = { method: 'no-relay', id, podcast: ep.podcast, total: ep.size };
  try {
    const res = await fetch(ep.url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    result.responseType = res.type;
    await (await caches.open(MEDIA_CACHE)).put(`${BASE}saved/${id}`, res);
    meta.state = 'saved';
    result.ok = true;
  } catch (e) {
    meta.state = 'failed';
    meta.failure = e.message;
    result.ok = false;
    result.error = e.message;
  } finally {
    clearInterval(tick);
  }
  result.ms = Math.round(performance.now() - t0);
  const after = (await navigator.storage.estimate()).usage || 0;
  result.storageGrowth = after - before;
  meta.finishedAt = new Date().toISOString();
  meta.storageGrowth = result.storageGrowth;
  await writeMeta(meta);
  status.textContent = result.ok
    ? `Saved in ${sec(result.ms)}. The browser's storage grew by ${mb(result.storageGrowth)} for a ${mb(ep.size)} episode.`
    : `Failed: ${result.error}`;
  report.saves.push(result);
  logLine(`Save without the relay: ${meta.state} in ${sec(result.ms)}; storage grew ${mb(result.storageGrowth)}.`);
  await listSaved();
  await storageSnapshot('after saving without the relay');
}

/* -------------------------------------------- 3. with the app closed */

async function saveBackground() {
  const ep = found?.small;
  if (!ep) throw new Error('Find episodes first.');
  const status = $('#background-status');
  const result = { method: 'background', podcast: ep.podcast, total: ep.size };
  const reg = await navigator.serviceWorker?.ready;
  if (!reg?.backgroundFetch) {
    result.supported = false;
    status.textContent = 'This browser can\'t download with the app closed.';
    report.saves.push(result);
    logLine('Background download: not supported here.');
    return;
  }
  result.supported = true;
  const id = `${ep.id}-b`;
  // Straight from the podcast if it allows that and the relay wasn't chosen. Straight
  // downloads go to where the tracking redirects end, since round 1's failed on the way.
  const via = ep.direct.ok && !$('#background-relay').checked ? 'direct' : 'relay';
  const target = ep.direct.finalUrl || ep.url;
  const url = via === 'direct' ? target : `/api/fetch?url=${encodeURIComponent(ep.url)}&fresh=1`;
  result.skippedRedirects = via === 'direct' && target !== ep.url;
  const meta = { id, title: ep.title, podcast: ep.podcast, url: ep.url, type: ep.type, duration: ep.duration, method: 'background', via, total: ep.size, state: 'downloading', startedAt: new Date().toISOString() };
  await writeMeta(meta);
  try {
    const bg = await reg.backgroundFetch.fetch(`seymour-${id}`, [new Request(url, { headers: via === 'relay' ? relayHeaders : {} })], {
      title: `Saving ${ep.title}`,
      downloadTotal: ep.exactSize ? ep.size : 0,
    });
    bg.addEventListener('progress', () => {
      status.textContent = bg.result === 'failure' ? `Failed: ${bg.failureReason}` : `${mb(bg.downloaded)} of ${mb(bg.downloadTotal || ep.size)}. You can close this page; it carries on.`;
    });
    status.textContent = 'Started. You can close this page or switch apps; a notification shows its progress.';
    result.started = true;
    result.via = via;
  } catch (e) {
    result.started = false;
    result.error = e.message;
    meta.state = 'failed';
    meta.failure = e.message;
    await writeMeta(meta);
    status.textContent = `Couldn't start: ${e.message}`;
  }
  report.saves.push(result);
  logLine(`Background download: ${result.started ? `started (${via})` : `failed to start: ${result.error}`}.`);
  await listSaved();
}

// Says once how each background download ended, whether or not the page was open then.
async function reportBackgroundResults() {
  report.backgroundSeen ||= [];
  for (const m of await readSaved()) {
    if (m.method !== 'background' || !m.finishedAt) continue;
    const key = `${m.id}@${m.finishedAt}`;
    if (report.backgroundSeen.includes(key)) continue;
    report.backgroundSeen.push(key);
    report.saves.push({ method: 'background-result', podcast: m.podcast, via: m.via, state: m.state, failure: m.failure, downloaded: m.downloaded, store: m.store });
    logLine(m.state === 'saved'
      ? `Background download saved: ${m.podcast}, ${mb(m.downloaded || m.fileSize || 0)}, ${m.via === 'relay' ? 'through the relay' : 'straight from the podcast'}.`
      : `Background download failed (${m.via === 'relay' ? 'through the relay' : 'straight from the podcast'}): ${m.failure || 'no reason given'}.`);
  }
}

/* ------------------------------------------------------- saved episodes */

async function mediaDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('media', { create: true });
}

async function readSaved() {
  const dir = await mediaDir();
  const metas = [];
  const sizes = {};
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== 'file') continue;
    if (name.endsWith('.json')) {
      try { metas.push(JSON.parse(await (await handle.getFile()).text())); } catch { /* half-written */ }
    } else if (name.endsWith('.audio')) {
      sizes[name.replace(/\.audio$/, '')] = (await handle.getFile()).size;
    }
  }
  for (const m of metas) m.fileSize = sizes[m.id] || 0;
  return metas.sort((a, b) => (a.startedAt || '').localeCompare(b.startedAt || ''));
}

const METHOD = { progress: 'with progress', 'no-relay': 'without the relay', background: 'with the app closed' };

async function listSaved() {
  const saved = await readSaved();
  report.saved = saved.map(({ id, podcast, method, via, store, state, total, fileSize, failure }) => ({ id, podcast, method, via, store, state, total, fileSize, failure }));
  if (!saved.length) { $('#saved').innerHTML = '<p class="muted">Nothing saved yet.</p>'; return; }
  $('#saved').innerHTML = saved.map((m) => {
    const size = m.store === 'cache' ? mb(m.total) : `${mb(m.fileSize)}${m.state !== 'saved' && m.total ? ` of ${mb(m.total)}` : ''}`;
    const state = m.state === 'saved' ? '<span class="badge ok">Saved</span>' : m.state === 'failed' ? `<span class="badge bad">Failed</span> ${esc(m.failure || '')}` : `<span class="badge info">${m.state === 'paused' ? 'Paused' : 'Downloading'}</span>`;
    const buttons = [
      m.state === 'saved' ? `<button data-play="${m.id}">Play</button>` : '',
      m.method === 'progress' && m.state !== 'saved' && m.id !== current ? `<button data-resume="${m.id}">Resume</button>` : '',
      `<button class="danger" data-delete="${m.id}">Delete</button>`,
    ].join('');
    return `<div class="episode"><div class="title">${esc(m.podcast)}: ${esc(m.title)}</div>`
      + `<div class="muted">${size} · saved ${esc(METHOD[m.method] || m.method)}${m.store ? ` · in the ${m.store === 'files' ? 'app\'s files' : 'browser cache'}` : ''}</div>`
      + `<div>${state}</div><div class="row">${buttons}</div></div>`;
  }).join('');
}

async function deleteSaved(id) {
  const dir = await mediaDir();
  for (const name of [`${id}.audio`, `${id}.json`]) { try { await dir.removeEntry(name); } catch { /* not there */ } }
  await (await caches.open(MEDIA_CACHE)).delete(`${BASE}saved/${id}`);
}

async function deleteAll() {
  for (const m of await readSaved()) await deleteSaved(m.id);
  const root = await navigator.storage.getDirectory();
  try { await root.removeEntry('media', { recursive: true }); } catch { /* fine */ }
  await caches.delete(MEDIA_CACHE);
  try {
    const reg = await navigator.serviceWorker?.ready;
    for (const id of (await reg?.backgroundFetch?.getIds()) || []) await (await reg.backgroundFetch.get(id))?.abort();
  } catch { /* fine */ }
  logLine('Deleted all saved episodes.');
  await listSaved();
  await storageSnapshot('after deleting everything');
}

/* ------------------------------------------------------------- playing */

let playing = null;
const player = $('#player');

function waitFor(target, events, ms) {
  return new Promise((resolve) => {
    const done = (e) => { cleanup(); resolve(e.type); };
    const timer = setTimeout(() => { cleanup(); resolve('timeout'); }, ms);
    const cleanup = () => { clearTimeout(timer); for (const ev of events) target.removeEventListener(ev, done); };
    for (const ev of events) target.addEventListener(ev, done);
  });
}

async function play(id) {
  const m = (await readSaved()).find((x) => x.id === id);
  if (!m) return;
  player.pause();
  if (player.src.startsWith('blob:')) URL.revokeObjectURL(player.src);
  let src;
  if (m.store === 'files') {
    const file = await (await (await mediaDir()).getFileHandle(`${id}.audio`)).getFile();
    src = URL.createObjectURL(file.type ? file : new Blob([file], { type: m.type || 'audio/mpeg' }));
  } else {
    src = `${BASE}saved/${id}`;
  }
  playing = { id, podcast: m.podcast, method: m.method, store: m.store, online: navigator.onLine, seeks: [] };
  report.plays.push(playing);
  const t0 = performance.now();
  player.src = src;
  const started = player.play().then(() => 'playing', (e) => `error: ${e.message}`);
  const outcome = await Promise.race([started, waitFor(player, ['error'], 15000).then((t) => (t === 'error' ? `error: ${player.error?.message || player.error?.code}` : 'timeout'))]);
  playing.start = outcome;
  playing.startMs = Math.round(performance.now() - t0);
  playing.duration = Math.round(player.duration || 0);
  playing.expectedDuration = m.duration || 0;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: m.title, artist: m.podcast, album: 'Seymour' });
  const ok = outcome === 'playing';
  $('#play-status').textContent = ok
    ? `Playing ${m.podcast} (${clock(playing.duration)}) ${navigator.onLine ? 'online' : 'offline'}, started in ${sec(playing.startMs)}.`
    : `Couldn't play it: ${outcome}`;
  document.querySelectorAll('[data-do^="skip"]').forEach((b) => { b.disabled = !ok; });
  logLine(`Play ${m.podcast} (saved ${METHOD[m.method]}): ${outcome}, ${navigator.onLine ? 'online' : 'offline'}, duration ${clock(playing.duration)}.`);
}

async function skip(fraction) {
  if (!playing || !player.duration) return;
  const to = fraction === 'end' ? Math.max(0, player.duration - 60) : player.duration * fraction;
  const t0 = performance.now();
  player.currentTime = to;
  const seeked = await waitFor(player, ['seeked', 'error'], 10000);
  if (player.paused) await player.play().catch(() => {});
  await waitFor(player, ['timeupdate'], 3000);
  const landed = player.currentTime;
  const ok = seeked === 'seeked' && Math.abs(landed - to) < 5;
  playing.seeks.push({ to: Math.round(to), landed: Math.round(landed), ok, ms: Math.round(performance.now() - t0) });
  $('#play-status').textContent = ok ? `Skipped to ${at(landed)} in ${sec(performance.now() - t0)}.` : `Skipping didn't work: asked for ${at(to)}, at ${at(landed)} (${seeked}).`;
  logLine(`Skip to ${Math.round(to)} s: ${ok ? 'ok' : 'failed'} (landed at ${Math.round(landed)} s).`);
}

/* ------------------------------------------------------------- storage */

async function storageSnapshot(label) {
  const est = await navigator.storage.estimate();
  const persisted = (await navigator.storage.persisted?.()) ?? null;
  const saved = await readSaved();
  const files = saved.reduce((n, m) => n + (m.fileSize || 0), 0);
  const cacheKeys = await (await caches.open(MEDIA_CACHE)).keys();
  const snap = { label, at: new Date().toISOString(), usage: est.usage, quota: est.quota, persisted, filesBytes: files, cacheEntries: cacheKeys.length, details: est.usageDetails };
  report.storage.push(snap);
  saveReport();
  $('#storage').innerHTML = `
    <dt>Episodes in the app's files</dt><dd>${mb(files)} (exact)</dd>
    <dt>Episodes in the browser cache</dt><dd>${cacheKeys.length}</dd>
    <dt>Browser says in use</dt><dd>${mb(est.usage)}</dd>
    <dt>Space allowed</dt><dd>${mb(est.quota)}</dd>
    <dt>Kept when space runs low</dt><dd>${persisted === null ? 'Unknown' : persisted ? 'Yes' : 'No: the browser may clear it'}</dd>`;
  return snap;
}

async function persist() {
  const granted = await navigator.storage.persist?.();
  report.persist = { granted: Boolean(granted), at: new Date().toISOString() };
  logLine(`Asked to keep storage: ${granted ? 'granted' : 'not granted'}.`);
  await storageSnapshot('after asking to keep storage');
}

/* -------------------------------------------------------------- clicks */

function setBusy(busy, keep = []) {
  document.querySelectorAll('button').forEach((b) => {
    if (busy) { b.dataset.was = b.disabled; b.disabled = !keep.includes(b.dataset.do); } else if (b.dataset.was !== undefined) { b.disabled = b.dataset.was === 'true'; delete b.dataset.was; }
  });
}

async function run(fn, keep) {
  banner('');
  setBusy(true, keep);
  try { await fn(); } catch (err) { banner(err.message); logLine(`Error: ${err.message}`); } finally {
    setBusy(false);
    const ready = Boolean(found?.big || found?.small);
    $('[data-do="save-big"]').disabled = !found?.big;
    $('[data-do="save-opaque"]').disabled = !found?.small;
    $('[data-do="save-background"]').disabled = !found?.small;
    $('[data-do="stop"]').disabled = true;
    if (!ready) $('[data-do="find"]').disabled = false;
  }
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.play) return play(b.dataset.play).catch((err) => banner(err.message));
  if (b.dataset.delete) return run(async () => { if (b.dataset.delete === current) worker.postMessage({ cmd: 'stop' }); await deleteSaved(b.dataset.delete); await listSaved(); await storageSnapshot('after deleting one'); });
  if (b.dataset.resume) {
    const m = (await readSaved()).find((x) => x.id === b.dataset.resume);
    return run(() => saveBig(m), ['stop']);
  }
  switch (b.dataset.do) {
    case 'find': return run(find);
    case 'save-big': return run(() => saveBig(), ['stop']);
    case 'stop': worker.postMessage({ cmd: 'stop' }); return undefined;
    case 'save-opaque': return run(saveOpaque);
    case 'save-background': return run(saveBackground);
    case 'skip-middle': return skip(0.5);
    case 'skip-end': return skip('end');
    case 'persist': return run(persist);
    case 'storage': return run(() => storageSnapshot('refreshed'));
    case 'delete-all': return run(deleteAll);
    case 'clear':
      report = freshReport();
      saveReport();
      $('#log').textContent = '';
      logLine('Results cleared.');
      return undefined;
    case 'copy': {
      const text = JSON.stringify(report, null, 2);
      try { await navigator.clipboard.writeText(text); logLine('Results copied. Paste them into the chat.'); } catch { logLine(`Copying was blocked; here are the results:\n${text}`); }
      return undefined;
    }
    default: return undefined;
  }
});

// The stop button only does anything while the big save runs.
$('[data-do="save-big"]').addEventListener('click', () => { $('[data-do="stop"]').disabled = false; });

await startServiceWorker();
await listSaved();
await storageSnapshot('when the page opened');
const installed = matchMedia('(display-mode: standalone)').matches;
report.installed = installed;
logLine(`Page opened ${navigator.onLine ? 'online' : 'offline'}${installed ? ', as an installed app' : ', in the browser'}.`);
await reportBackgroundResults();
