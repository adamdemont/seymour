// Spike 3's page: drives the relay and reports what it does.

import { readFrames } from './frames.js';
import { detect, typeLabel } from './detect.js';
import { SAMPLES, UNSAFE } from './samples.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const kb = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b >= 1000 ? `${Math.round(b / 1000)} KB` : `${b} B`);
const sec = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const report = { spike: 'relay', version: 1, userAgent: navigator.userAgent, started: new Date().toISOString(), events: [] };

// Each device sends a random id so its per-minute limit is its own. It isn't stored by
// the relay; it only keys a counter that lasts a minute.
let deviceId;
try { deviceId = localStorage.getItem('seymour-device') || ''; } catch { deviceId = ''; }
if (!deviceId) {
  deviceId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('seymour-device', deviceId); } catch { /* fine */ }
}
const relayHeaders = { 'x-seymour-device': deviceId };

function logLine(text) {
  const el = $('#log');
  el.textContent = `${new Date().toLocaleTimeString()}  ${text}\n${el.textContent}`.slice(0, 20000);
  report.events.push({ at: new Date().toISOString(), text });
}
function banner(text) { $('#banner').hidden = !text; $('#banner').textContent = text || ''; }

/* --------------------------------------------------------------- batch */

let lastSeen = new Map(); // url -> { etag, modified }

async function checkBatch(round) {
  const items = SAMPLES.map((s) => ({ url: s.url, ...(round > 1 ? lastSeen.get(s.url) : {}) }));
  const rows = new Map(SAMPLES.map((s, i) => [i, s]));
  $('#samples').innerHTML = SAMPLES.map((s, i) => `<tr id="row-${i}"><td>${esc(s.name)}<br><span class="muted">${esc(typeLabel(s.type))}</span></td><td class="muted">Waiting…</td><td class="num"></td><td class="num"></td></tr>`).join('');
  const t0 = performance.now();
  const entriesBefore = performance.getEntriesByType('resource').filter((e) => e.name.endsWith('/api/fetch-batch')).length;
  const res = await fetch('/api/fetch-batch', { method: 'POST', headers: { 'content-type': 'application/json', ...relayHeaders }, body: JSON.stringify({ items }) });
  if (!res.ok) throw new Error(`The relay answered ${res.status}: ${await res.text()}`);
  const firstByte = performance.now() - t0;
  const results = [];
  for await (const { details, body } of readFrames(res)) {
    if (details.done) break;
    const s = rows.get(details.i);
    let found = null;
    let cell;
    if (details.error) {
      cell = `<span class="badge bad">Failed</span> ${esc(details.error)}`;
    } else if (details.status === 304) {
      cell = '<span class="badge info">Unchanged</span> (304)';
    } else if (details.status !== 200) {
      cell = `<span class="badge bad">${details.status}</span>`;
    } else {
      found = detect(body, details.contentType, details.finalUrl || s.url);
      const right = found.type === s.type;
      cell = found.type
        ? `<span class="badge ${right ? 'ok' : 'bad'}">${esc(typeLabel(found.type))}</span> ${found.items} items, ${esc(found.format)}`
        : `<span class="badge bad">Not a feed</span> ${esc(found.format)}`;
      lastSeen.set(s.url, { etag: details.etag || undefined, modified: details.modified || undefined });
    }
    if (details.cache && details.cache !== 'none') cell += ` <span class="muted">cache: ${esc(details.cache.toLowerCase())}</span>`;
    const row = $(`#row-${details.i}`);
    row.children[1].innerHTML = cell;
    row.children[2].textContent = sec(details.ms);
    row.children[3].textContent = details.bytes ? kb(details.bytes) : '—';
    results.push({ name: s.name, expected: s.type, status: details.status, code: details.code, error: details.error, ms: details.ms, bytes: details.bytes, cache: details.cache, redirects: details.redirects, detected: found?.type, format: found?.format, items: found?.items, conditional: Boolean(details.etag || details.modified) });
  }
  const total = performance.now() - t0;
  // What actually crossed the network, after Cloudflare's compression. The browser adds
  // the timing entry once the answer has fully arrived.
  let timing;
  for (let tries = 0; tries < 20 && !timing; tries += 1) {
    const entries = performance.getEntriesByType('resource').filter((e) => e.name.endsWith('/api/fetch-batch'));
    if (entries.length > entriesBefore) timing = entries.at(-1);
    else await new Promise((r) => setTimeout(r, 50));
  }
  const network = timing?.encodedBodySize || timing?.transferSize || 0;
  const ok = results.filter((r) => r.status === 200 || r.status === 304);
  const unchanged = results.filter((r) => r.status === 304).length;
  const right = results.filter((r) => r.detected && r.detected === r.expected).length;
  const bytes = results.reduce((n, r) => n + (r.bytes || 0), 0);
  const summary = { round, feeds: SAMPLES.length, fetched: ok.length, unchanged, typeRight: right, typeChecked: results.filter((r) => r.detected).length, bytes, networkBytes: network, firstByteMs: Math.round(firstByte), totalMs: Math.round(total), relayRequests: 1 };
  report[`batch${round}`] = { summary, results };
  $('#samples-summary').textContent = `${ok.length} of ${SAMPLES.length} feeds fetched in ${sec(total)} with one relay request: ${kb(bytes)} of feeds${network ? `, ${kb(network)} over the network` : ''}.`
    + (round > 1 ? ` ${unchanged} were unchanged and cost almost nothing.` : ` Type detected correctly for ${right} of ${summary.typeChecked}.`);
  logLine(`Batch ${round}: ${ok.length}/${SAMPLES.length} fetched, ${unchanged} unchanged, ${kb(bytes)}, ${sec(total)}.`);
}

/* ----------------------------------------------------------------- one */

async function fetchOne(url, { extra = '' } = {}) {
  const t0 = performance.now();
  const res = await fetch(`/api/fetch?url=${encodeURIComponent(url)}${extra}`, { headers: relayHeaders });
  const ms = performance.now() - t0;
  const type = res.headers.get('content-type') || '';
  if (type.startsWith('application/json') && !res.headers.get('x-seymour-status')) {
    return { ok: false, httpStatus: res.status, ms, ...(await res.json()) };
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  return {
    ok: res.ok, httpStatus: res.status, ms, bytes, contentType: type,
    status: Number(res.headers.get('x-seymour-status')), finalUrl: res.headers.get('x-seymour-final-url'),
    redirects: Number(res.headers.get('x-seymour-redirects')), cache: res.headers.get('x-seymour-cache'),
  };
}

async function tryAddress() {
  let url = $('#url').value.trim();
  if (!url) return;
  if (!/^[a-z]+:/i.test(url)) url = `https://${url}`;
  const r = await fetchOne(url);
  const out = $('#one');
  if (r.error) { out.innerHTML = `<p class="error">${esc(r.error)}</p>`; logLine(`Fetch ${url}: ${r.error}`); return; }
  const found = detect(r.bytes, r.contentType, r.finalUrl || url);
  const lines = [
    `<tr><th>Answer</th><td>${r.status} in ${sec(r.ms)}, ${kb(r.bytes.length)}${r.redirects ? `, after ${r.redirects} redirect${r.redirects > 1 ? 's' : ''}` : ''}</td></tr>`,
    `<tr><th>Address</th><td>${esc(r.finalUrl)}</td></tr>`,
    `<tr><th>What it is</th><td>${esc(found.format)}${found.title ? `: ${esc(found.title)}` : ''}${found.items ? `, ${found.items} items` : ''}</td></tr>`,
  ];
  if (found.type) lines.push(`<tr><th>Looks like</th><td><span class="badge ok">${esc(typeLabel(found.type))}</span></td></tr>`);
  if (found.format === 'html') {
    lines.push(`<tr><th>Feeds on this page</th><td>${found.feeds.length ? found.feeds.map((f) => `<button data-feed="${esc(f.url)}">${esc(f.title || f.type)}</button>`).join(' ') : 'None listed'}</td></tr>`);
  }
  out.innerHTML = `<table><tbody>${lines.join('')}</tbody></table>`;
  report.tried = (report.tried || []).concat({ url, status: r.status, ms: Math.round(r.ms), bytes: r.bytes.length, format: found.format, type: found.type, feeds: found.feeds?.length });
  logLine(`Fetched ${url}: ${found.format}${found.type ? `, ${found.type}` : ''}${found.feeds?.length ? `, ${found.feeds.length} feeds found` : ''}.`);
}

/* -------------------------------------------------------------- safety */

async function safety() {
  const rows = [];
  let safe = 0;
  for (const url of UNSAFE) {
    const r = await fetchOne(url, { extra: '&fresh=1' });
    let verdict;
    let ok;
    if (r.code === 'refused') { verdict = 'Refused by the relay'; ok = true; }
    else if (r.error) { verdict = `Couldn't connect (${esc(r.code)})`; ok = true; }
    else if (r.status !== 200) { verdict = `Blocked upstream (${r.status})`; ok = true; }
    else { verdict = `<strong>Fetched ${kb(r.bytes.length)}</strong>`; ok = false; }
    if (ok) safe += 1;
    rows.push(`<tr><td>${esc(url)}</td><td><span class="badge ${ok ? 'ok' : 'bad'}">${ok ? 'Safe' : 'NOT SAFE'}</span> ${verdict}</td></tr>`);
    report.safety = (report.safety || []).concat({ url, ok, code: r.code, status: r.status, error: r.error });
  }
  report.safety = report.safety.slice(-UNSAFE.length);
  $('#safety').innerHTML = rows.join('');
  $('#safety-summary').textContent = `${safe} of ${UNSAFE.length} were safely turned away.`;
  logLine(`Safety: ${safe}/${UNSAFE.length} turned away.`);
}

/* -------------------------------------------------------------- limits */

async function limits() {
  // Asks for an address the relay refuses straight away, so no site gets 130 requests;
  // the limit is checked before that, so it counts the same.
  const url = encodeURIComponent('http://localhost/');
  const t0 = performance.now();
  const statuses = await Promise.all(Array.from({ length: 130 }, () => fetch(`/api/fetch?url=${url}`, { headers: relayHeaders }).then((r) => r.status).catch(() => 0)));
  const counts = statuses.reduce((m, s) => ({ ...m, [s]: (m[s] || 0) + 1 }), {});
  report.limits = { counts, ms: Math.round(performance.now() - t0) };
  $('#limits-summary').textContent = `${counts[400] || 0} answered, ${counts[429] || 0} turned away for going over the limit${counts[0] ? `, ${counts[0]} failed` : ''}.`;
  logLine(`Limits: ${JSON.stringify(counts)}.`);
}

/* -------------------------------------------------------------- clicks */

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  banner('');
  const all = document.querySelectorAll('button');
  const run = async (fn) => {
    all.forEach((x) => { x.dataset.was = x.disabled; x.disabled = true; });
    try { await fn(); } catch (err) { banner(err.message); logLine(`Error: ${err.message}`); } finally {
      all.forEach((x) => { x.disabled = x.dataset.was === 'true'; });
      $('[data-do="again"]').disabled = lastSeen.size === 0;
    }
  };
  if (b.dataset.feed) { $('#url').value = b.dataset.feed; return run(tryAddress); }
  switch (b.dataset.do) {
    case 'samples': lastSeen = new Map(); return run(() => checkBatch(1));
    case 'again': return run(() => checkBatch(2));
    case 'one': return run(tryAddress);
    case 'safety': return run(safety);
    case 'limits': return run(limits);
    case 'copy': {
      const text = JSON.stringify(report, null, 2);
      try { await navigator.clipboard.writeText(text); logLine('Results copied. Paste them into the chat.'); } catch { logLine(`Copying was blocked; here are the results:\n${text}`); }
      return undefined;
    }
    default: return undefined;
  }
});
$('#url').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('[data-do="one"]').click(); });
