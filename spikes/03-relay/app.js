// Spike 3's page: drives the relay and reports what it does.

import { readFrames } from './frames.js';
import { detect, typeLabel } from './detect.js';
import { SAMPLES, UNSAFE } from './samples.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const kb = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b >= 1000 ? `${Math.round(b / 1000)} KB` : `${b} B`);
const sec = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const report = { spike: 'relay', version: 4, userAgent: navigator.userAgent, started: new Date().toISOString(), events: [] };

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

/* ------------------------------------------------------ free-plan check */

// Checks the sample feeds the way Seymour will on Cloudflare's free plan:
//   1. Directly from the site, when the site allows it (no relay request at all).
//   2. Small feeds through the relay in one batch.
//   3. Large feeds, and any the batch hands back, through the relay one at a time, with
//      the site's compression passed straight through.
// Then it checks them all again, asking each site only for what changed.

const ROUTE = { direct: 'Direct', batch: 'Relay, in a batch', alone: 'Relay, on its own' };
const FREE_DAILY = 100_000;
let plan = null; // url -> { route, etag, modified, hash }

// What a batch costs, measured on Cloudflare (spike 3, October 22): about 1 ms, plus
// up to 0.65 ms per feed, plus about 5 ms per megabyte the relay reads. Batches are packed
// so each stays under 8 ms, leaving room within the free plan's 10 ms. The relay's own
// limits (relay/src/feeds.js) back this up.
const BATCH_COST = { base: 1, feed: 0.65, perMB: 5.2, budget: 8 };
const BATCH_LIMITS = { maxItems: 12, feedBytes: 256 * 1024 };

function packBatches(list) {
  const batches = [];
  let current = [];
  let cost = BATCH_COST.base;
  for (const s of list) {
    const p = plan.get(s.url);
    // Bytes the relay will probably read: none if the feed said "unchanged" last time or
    // is too large (the relay hands those back unread), else its last size or a guess.
    const reads = p.said304 || (p.size || 0) > BATCH_LIMITS.feedBytes ? 0 : (p.size || 100_000);
    const c = BATCH_COST.feed + (BATCH_COST.perMB * reads) / 1_000_000;
    if (current.length && (current.length >= BATCH_LIMITS.maxItems || cost + c > BATCH_COST.budget)) {
      batches.push(current);
      current = [];
      cost = BATCH_COST.base;
    }
    current.push(s);
    cost += c;
  }
  if (current.length) batches.push(current);
  return batches;
}

async function pool(list, lanes, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(lanes, list.length) }, async () => {
    while (next < list.length) { const k = next++; await fn(list[k], k); }
  }));
}

async function hashOf(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(h.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Straight from the site. Works only when the site allows other websites to read its
// feed; otherwise the browser blocks it and the feed needs the relay. "no-cache" makes
// the browser ask the site whether its stored copy is still current.
async function fetchDirect(url) {
  if (!url.startsWith('https:')) return null; // a secure page can't fetch plain http
  const t0 = performance.now();
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) });
    if (!res.ok) { res.body?.cancel(); return null; }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { status: 200, bytes, contentType: res.headers.get('content-type') || '', finalUrl: res.url || url, ms: performance.now() - t0 };
  } catch {
    return null;
  }
}

async function relayBatch(list, counter) {
  counter.requests += 1;
  // size: how large the feed was last time, so the relay can hand back large ones unread.
  const items = list.map((s) => ({ url: s.url, etag: plan.get(s.url)?.etag, modified: plan.get(s.url)?.modified, size: plan.get(s.url)?.size }));
  const res = await fetch('/api/fetch-batch', { method: 'POST', headers: { 'content-type': 'application/json', ...relayHeaders }, body: JSON.stringify({ items }) });
  if (!res.ok) throw new Error(`The relay answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = [];
  for await (const { details, body } of readFrames(res)) {
    if (details.done) break;
    out.push({ s: list[details.i], details, body });
  }
  return out;
}

async function relayAlone(s, counter) {
  counter.requests += 1;
  const seen = plan.get(s.url) || {};
  const extra = `${seen.etag ? `&etag=${encodeURIComponent(seen.etag)}` : ''}${seen.modified ? `&modified=${encodeURIComponent(seen.modified)}` : ''}`;
  return fetchOne(s.url, { extra });
}

// What crossed the network for the relay's answers in this round (after compression).
async function relayNetworkBytes(expected) {
  let entries = [];
  for (let tries = 0; tries < 30; tries += 1) {
    entries = performance.getEntriesByType('resource').filter((e) => e.name.includes('/api/fetch'));
    if (entries.length >= expected) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  return entries.reduce((n, e) => n + (e.encodedBodySize || 0), 0);
}

function show(s, round, r) {
  const row = $(`#row-${SAMPLES.indexOf(s)}`);
  if (!row) return;
  let cell;
  if (r.error) cell = `<span class="badge bad">Failed</span> ${esc(r.error)}`;
  else if (r.unchanged) cell = `<span class="badge info">Unchanged</span>${r.bytes ? ` ${kb(r.bytes)}` : ''}`;
  else if (r.status !== 200) cell = `<span class="badge bad">${esc(r.status)}</span>`;
  else if (r.detected) cell = `<span class="badge ${r.detected === s.type ? 'ok' : 'bad'}">${esc(typeLabel(r.detected))}</span> ${kb(r.bytes)}`;
  else cell = `<span class="badge bad">Not a feed</span> ${kb(r.bytes)}`;
  row.children[1].textContent = ROUTE[r.via] || '';
  row.children[round + 1].innerHTML = `${cell} <span class="muted">${sec(r.ms)}</span>`;
}

async function checkRound(round) {
  const t0 = performance.now();
  performance.clearResourceTimings();
  const counter = { requests: 0 };
  const results = new Map(); // url -> result

  const record = async (s, r) => {
    const p = plan.get(s.url);
    if (r.status === 200 && r.raw) {
      const hash = await hashOf(r.raw);
      r.unchanged = round > 1 && p.hash === hash; // same content, even if the site resent it
      p.hash = hash;
      if (!r.unchanged) {
        const found = detect(r.raw, r.contentType, r.finalUrl || s.url);
        r.detected = found.type; r.items = found.items; r.format = found.format;
      }
    }
    if (r.status === 304) r.unchanged = true;
    p.said304 = r.status === 304;
    // A 304 may leave out the validators, so only a full answer replaces them.
    if (r.status === 200) { p.etag = r.etag || undefined; p.modified = r.modified || undefined; p.size = r.bytes || undefined; }
    delete r.raw;
    results.set(s.url, r);
    show(s, round, r);
  };

  // 1. Directly from the sites that allow it. The first time, every feed is tried.
  const tryDirect = round === 1 ? SAMPLES : SAMPLES.filter((s) => plan.get(s.url).route === 'direct');
  await pool(tryDirect, 6, async (s) => {
    const d = await fetchDirect(s.url);
    if (d) { plan.get(s.url).route = 'direct'; await record(s, { ...d, bytes: d.bytes.length, raw: d.bytes, via: 'direct' }); }
    else if (round > 1) plan.get(s.url).route = null; // stopped working directly: back to the relay
  });

  // 2. Small feeds in one batch; 3. large ones (and any the batch hands back) on their own.
  const viaRelay = SAMPLES.filter((s) => plan.get(s.url).route !== 'direct' && !results.has(s.url));
  const alone = viaRelay.filter((s) => plan.get(s.url).route === 'alone');
  const batches = packBatches(viaRelay.filter((s) => plan.get(s.url).route !== 'alone'));
  await Promise.all(batches.map(async (list) => {
    for (const { s, details, body } of await relayBatch(list, counter)) {
      // Too large for batches, or just not this time (the batch was full): on its own.
      if (details.code === 'large' || details.code === 'full' || details.code === 'busy') {
        if (details.code === 'large' && !plan.get(s.url).size) plan.get(s.url).size = BATCH_LIMITS.feedBytes + 1;
        alone.push(s);
        continue;
      }
      plan.get(s.url).route = 'batch';
      await record(s, {
        via: 'batch', status: details.status, error: details.error, code: details.code, ms: details.ms, bytes: body.length,
        contentType: details.contentType, finalUrl: details.finalUrl, etag: details.etag, modified: details.modified, cache: details.cache,
        ...(details.status === 200 ? { raw: body } : {}),
      });
    }
  }));
  await pool(alone, 6, async (s) => {
    const r = await relayAlone(s, counter);
    const status = r.status || r.httpStatus;
    // A large feed that says "unchanged" goes back in batches, where checking costs little;
    // the relay hands it back unread whenever it has changed.
    const p = plan.get(s.url);
    if (status === 304) p.route = 'batch';
    else if ((p.size || 0) > BATCH_LIMITS.feedBytes || (r.bytes?.length || 0) > BATCH_LIMITS.feedBytes) p.route = 'alone';
    await record(s, {
      via: 'alone', status, error: r.error, code: r.code, ms: r.ms, bytes: r.bytes?.length || 0, raw: status === 200 ? r.bytes : undefined,
      contentType: r.contentType, finalUrl: r.finalUrl, etag: r.etag, modified: r.modified, cache: r.cache,
    });
  });
  report.check.batchSizes = report.check.batchSizes || [];
  report.check.batchSizes[round - 1] = batches.map((b) => b.length);
  const total = performance.now() - t0;
  const network = await relayNetworkBytes(counter.requests);
  const list = [...results.values()];
  const fetched = list.filter((r) => r.status === 200 || r.status === 304).length;
  const count = (via) => list.filter((r) => r.via === via).length;
  const summary = {
    round, feeds: SAMPLES.length, fetched, unchanged: list.filter((r) => r.unchanged).length,
    direct: count('direct'), batch: count('batch'), alone: count('alone'), batches: batches.length,
    relayRequests: counter.requests, relayNetworkBytes: network,
    feedBytes: list.reduce((n, r) => n + (r.bytes || 0), 0),
    typeRight: SAMPLES.filter((s) => results.get(s.url)?.detected === s.type).length,
    typeChecked: list.filter((r) => r.detected).length,
    ms: Math.round(total),
  };
  report.check = report.check || { rounds: [], feeds: {} };
  report.check.rounds[round - 1] = summary;
  for (const s of SAMPLES) {
    const r = results.get(s.url);
    report.check.feeds[s.name] = { ...(report.check.feeds[s.name] || {}), type: s.type, [`round${round}`]: r && { via: r.via, status: r.status, code: r.code, error: r.error, unchanged: r.unchanged, bytes: r.bytes, ms: Math.round(r.ms || 0), detected: r.detected, cache: r.cache, validators: Boolean(plan.get(s.url).etag || plan.get(s.url).modified) } };
  }
  logLine(`Check ${round}: ${fetched}/${SAMPLES.length} fetched, ${summary.unchanged} unchanged, ${summary.direct} direct, ${counter.requests} relay requests, ${sec(total)}.`);
  return summary;
}

async function freePlanCheck() {
  plan = new Map(SAMPLES.map((s) => [s.url, { route: null }]));
  report.check = { rounds: [], feeds: {} };
  try { performance.setResourceTimingBufferSize(1000); } catch { /* fine */ }
  $('#samples').innerHTML = SAMPLES.map((s, i) => `<tr id="row-${i}"><td>${esc(s.name)}<br><span class="muted">${esc(typeLabel(s.type))}</span></td><td class="muted"></td><td class="muted">Waiting…</td><td class="muted">Waiting…</td><td class="muted">Waiting…</td></tr>`).join('');
  $('#samples-summary').innerHTML = 'Checking…';
  // Three checks: the first fetches everything; the next two ask only for what changed,
  // and the third shows the steady state, once the app has learned which feeds answer
  // "unchanged" and how large each one is.
  const rounds = [];
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1) {
      $('#samples-summary').innerHTML = `${rounds.map(describe).join('<br>')}<br>Checking again in 10 seconds, the way Seymour checks on a schedule…`;
      await new Promise((r) => setTimeout(r, 10_000));
    }
    rounds.push(await checkRound(round));
  }
  // A rough share of the free plan: someone with 200 feeds, checked every hour for 12
  // hours a day, at the third check's relay requests per feed.
  const perFeed = rounds[2].relayRequests / SAMPLES.length;
  const perPerson = Math.max(1, Math.round(200 * 12 * perFeed));
  report.check.estimate = { relayRequestsPerFeedCheck: Number(perFeed.toFixed(3)), personWith200FeedsHourly12h: perPerson, peoplePerDay: Math.floor(FREE_DAILY / perPerson) };
  $('#samples-summary').innerHTML = `${rounds.map(describe).join('<br>')}<br>`
    + `Someone with 200 feeds, checked hourly for 12 hours, would use about ${perPerson.toLocaleString()} relay requests a day, so the free plan's ${FREE_DAILY.toLocaleString()} would cover about <strong>${report.check.estimate.peoplePerDay.toLocaleString()} people</strong> like that.`;
}

function describe(r) {
  const what = ['First check', 'Second check', 'Third check'][r.round - 1];
  return `<strong>${what}:</strong> ${r.fetched} of ${r.feeds} feeds in ${sec(r.ms)}. `
    + `${r.direct} straight from the sites; the rest used ${r.relayRequests} relay request${r.relayRequests === 1 ? '' : 's'}${r.batches ? ` (${r.batches} batch${r.batches === 1 ? '' : 'es'})` : ''} `
    + `and ${kb(r.relayNetworkBytes)} over the network.`
    + (r.round > 1 ? ` ${r.unchanged} were unchanged.` : ` Type detected correctly for ${r.typeRight} of ${r.typeChecked}.`);
}

/* ---------------------------------------------------- batch costs */

// Cloudflare's chart shows CPU time per minute, so each request runs in its own minute.
// Comparing them shows what one feed in a batch costs, unread and read, and sets the
// largest batch that stays within the free plan's 10 ms.
const UNCHANGED_FEED = 'https://github.com/microsoft/vscode/releases.atom'; // answers 304
const MEDIUM_FEED = 'https://meta.discourse.org/latest.rss'; // about 100 KB, never 304
const LARGE_FEED = 'https://feeds.npr.org/510289/podcast.xml'; // about 2 MB

async function rawBatch(items) {
  const res = await fetch('/api/fetch-batch', { method: 'POST', headers: { 'content-type': 'application/json', ...relayHeaders }, body: JSON.stringify({ items }) });
  if (!res.ok) throw new Error(`The relay answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = [];
  for await (const { details, body } of readFrames(res)) { if (details.done) break; out.push({ ...details, size: body.length }); }
  return out;
}

const tally = (out) => {
  const counts = {};
  for (const r of out) { const k = r.code || String(r.status); counts[k] = (counts[k] || 0) + 1; }
  const bytes = out.reduce((n, r) => n + r.size, 0);
  return `${Object.entries(counts).map(([k, n]) => `${n} × ${k === '304' ? 'unchanged' : k}`).join(', ')}${bytes ? `, ${kb(bytes)} read` : ''}`;
};

async function untilNextMinute() {
  const now = new Date();
  const wait = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 5000; // 5 s into the next minute
  $('#costs-summary').textContent = `Next request at ${new Date(Date.now() + wait).toLocaleTimeString()}…`;
  await new Promise((r) => setTimeout(r, wait));
}

async function measureCosts() {
  const first = await fetchOne(UNCHANGED_FEED);
  if (!first.etag && !first.modified) throw new Error('GitHub sent no ETag for the test feed, so this test can\'t run.');
  const unchanged = { url: UNCHANGED_FEED, etag: first.etag || undefined, modified: first.modified || undefined };
  const steps = [
    { what: 'Batch of 30 unchanged feeds', run: async () => tally(await rawBatch(Array(30).fill(unchanged))) },
    { what: 'Batch of 10 unchanged feeds', run: async () => tally(await rawBatch(Array(10).fill(unchanged))) },
    { what: 'Batch of 10 changed feeds, about 100 KB each', run: async () => tally(await rawBatch(Array(10).fill({ url: MEDIUM_FEED }))) },
    { what: 'One 2 MB feed on its own', run: async () => { const r = await fetchOne(LARGE_FEED); return r.error ? r.error : `${r.status}, ${kb(r.bytes.length)}`; } },
  ];
  $('#costs').innerHTML = steps.map((s, i) => `<tr id="cost-${i}"><td class="muted">—</td><td>${esc(s.what)}</td><td class="muted">Waiting…</td></tr>`).join('');
  report.costs = [];
  for (const [i, step] of steps.entries()) {
    await untilNextMinute();
    const at = new Date();
    const row = $(`#cost-${i}`);
    row.children[0].textContent = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const t0 = performance.now();
    let result;
    try { result = await step.run(); } catch (e) { result = `Failed: ${e.message}`; }
    row.children[2].textContent = `${result} (${sec(performance.now() - t0)})`;
    report.costs.push({ at: at.toISOString(), what: step.what, result });
    logLine(`${step.what}: ${result}.`);
  }
  $('#costs-summary').textContent = 'Done. Wait 5 minutes, then screenshot Cloudflare\'s CPU time chart for the past 30 minutes.';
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
    etag: res.headers.get('etag') || '', modified: res.headers.get('last-modified') || '',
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
    }
  };
  if (b.dataset.feed) { $('#url').value = b.dataset.feed; return run(tryAddress); }
  switch (b.dataset.do) {
    case 'samples': return run(freePlanCheck);
    case 'costs': return run(measureCosts);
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
