// Spike 5: hostile posts, under the real app's security rules (docs/security.md).
//
// The page never sets HTML from a string: everything it shows is built element by
// element, and posts go in only as the sanitizer's output. That is also the real app's
// rule, and with Trusted Types the browser enforces it.

import DOMPurify from './lib/purify.es.mjs';
import { createSanitizer, proxyImage } from './lib/sanitize.js';
import { HOSTILE, RICH } from './lib/corpus.js';
import { inspect, richProblems } from './lib/checks.js';
import { openSecrets } from './lib/secrets.js';

const $ = (s) => document.querySelector(s);
const results = { started: new Date().toISOString(), userAgent: navigator.userAgent, violations: [], outside: [], ran: [] };
window.__results = results;

// Anything that runs from a post reports here.
window.__hit = (id) => results.ran.push(id);

// What the browser refused, and anything fetched from outside Seymour.
document.addEventListener('securitypolicyviolation', (e) => {
  results.violations.push({ directive: e.effectiveDirective || e.violatedDirective, blocked: e.blockedURI || '(inline)', sample: (e.sample || '').slice(0, 60), where: `${(e.sourceFile || '').split('/').pop()}:${e.lineNumber}` });
});
// Chromium lists requests the policy refused here too, so an entry means "tried", not
// "loaded". Each keeps its time, so hostile posts are judged only on what they tried.
const outsideSeen = new Set();
const outsideAt = [];
const watchOutside = (list) => {
  for (const entry of list.getEntries()) {
    let u;
    try { u = new URL(entry.name); } catch { continue; }
    if (u.pathname.startsWith('/cdn-cgi/rum')) results.beaconReported = true; // see below
    if (u.origin !== location.origin && !outsideSeen.has(entry.name)) {
      outsideSeen.add(entry.name);
      results.outside.push(entry.name.slice(0, 120));
      outsideAt.push({ url: entry.name.slice(0, 120), at: entry.startTime });
    }
  }
};
new PerformanceObserver(watchOutside).observe({ type: 'resource', buffered: true });

// Scripts in the page that Seymour didn't put there: something between Seymour and you
// (a Cloudflare feature such as Web Analytics, or a browser extension) added them. The
// policy should refuse them; if one ran anyway, Cloudflare's beacon reports to
// /cdn-cgi/rum, which shows up above.
results.added = [...document.querySelectorAll('script')]
  .filter((s) => !(s.type === 'module' && new URL(s.src || location.href, location.href).pathname.endsWith('/05-security/app.js')))
  .map((s) => (s.src ? s.src.slice(0, 120) : `(inline) ${s.textContent.slice(0, 40)}`));

// Script addresses (workers) only through this policy, and only Seymour's own.
const urls = window.trustedTypes?.createPolicy('seymour-url', {
  createScriptURL: (u) => {
    const url = new URL(u, location.href);
    if (url.origin !== location.origin) throw new TypeError(`Not Seymour's own script: ${u}`);
    return url.href;
  },
});
const scriptUrl = (u) => (urls ? urls.createScriptURL(u) : u);

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
};
const badge = (ok, text) => el('span', { className: `badge ${ok === true ? 'ok' : ok === false ? 'bad' : 'info'}` }, text);
const row = (label, ok, text) => el('tr', {}, el('td', {}, label), el('td', {}, badge(ok, text)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const sanitizer = createSanitizer(DOMPurify, window);
const image = proxyImage('');

/* ------------------------------------------------------------- 1. hostile */

async function hostile() {
  const stage = $('#stage');
  const body = $('#hostile');
  let problems = 0;
  const t0 = performance.now();
  const start = t0;
  for (const v of HOSTILE) {
    const out = sanitizer.post(v.html, { image });
    const found = inspect(out.html, { proxied: '/api/fetch?url=', appOrigin: location.origin });
    const box = el('div');
    box.innerHTML = out.html; // TrustedHTML from the sanitizer
    // Posts load images lazily; here they load at once, so anything an image could set
    // off happens now.
    for (const img of box.querySelectorAll('img')) img.loading = 'eager';
    stage.append(box);
    v.result = { problems: found, trackers: out.trackers, videos: out.videos, embeds: out.embeds };
    problems += found.length;
    const note = found.length ? found.join('; ')
      : out.videos.length ? 'Became a link to Seymour\'s player'
        : out.embeds.length ? 'Became a link'
          : out.trackers ? `Removed (${out.trackers} tracker${out.trackers > 1 ? 's' : ''})` : 'Removed';
    body.append(el('tr', { id: `v-${v.id}` }, el('td', {}, v.what), el('td', {}, badge(!found.length, found.length ? 'Got through' : 'Safe'), ' ', el('span', { className: 'muted' }, note))));
  }
  results.sanitizeMs = Math.round(performance.now() - t0);
  // Let images, handlers and frames do whatever they would.
  await wait(1500);
  watchOutside({ getEntries: () => performance.getEntriesByType('resource') });
  for (const id of results.ran) {
    const r = $(`#v-${id} td:last-child`);
    if (r) r.prepend(badge(false, 'Ran'), ' ');
  }
  // Anything the browser had to refuse from the rendered posts is something the
  // sanitizer let through. Chromium also reports what it refuses while DOMPurify reads
  // the raw post into its inert copy, where nothing could load or run anyway; those
  // are counted apart.
  const parsing = (v) => v.where.startsWith('purify.es.mjs');
  results.hostile = {
    tried: HOSTILE.length,
    problems: HOSTILE.filter((v) => v.result.problems.length).map((v) => ({ id: v.id, problems: v.result.problems })),
    refusedByBrowser: results.violations.filter((v) => !parsing(v)),
    refusedWhileParsing: results.violations.filter(parsing).length,
    outside: outsideAt.filter((o) => o.at >= start).map((o) => o.url),
  };
  $('#hostile-line').replaceChildren(
    el('span', { className: 'stat' }, `${HOSTILE.length} tried. `),
    problems || results.ran.length || results.hostile.refusedByBrowser.length ? badge(false, `${results.hostile.problems.length} got through, ${results.ran.length} ran`) : badge(true, 'Nothing got through, nothing ran'),
    el('span', { className: 'muted' }, ` Sanitizing all of them took ${results.sanitizeMs} ms.`),
  );
}

/* ---------------------------------------------------------------- 2. rich */

function rich() {
  const out = sanitizer.post(RICH.html, { base: RICH.base, image });
  const problems = richProblems(out.html, { proxied: '/api/fetch?url=' });
  $('#rich').innerHTML = out.html;
  // How long showing an article takes: the sample repeated to a typical size (about
  // 20 KB) and a long one (about 55 KB), the middle of 5 runs each.
  const timed = (times) => {
    const html = RICH.html.repeat(times);
    const runs = [];
    for (let i = 0; i < 5; i += 1) {
      const t0 = performance.now();
      sanitizer.post(html, { base: RICH.base, image });
      runs.push(performance.now() - t0);
    }
    return { kb: Math.round(html.length / 1024), ms: Math.round(runs.sort((a, b) => a - b)[2]) };
  };
  results.typicalArticle = timed(20);
  results.longArticle = timed(60);
  results.rich = problems;
  $('#rich-line').replaceChildren(
    problems.length ? badge(false, `Lost: ${problems.join(', ')}`) : badge(true, 'Everything kept'),
    el('span', { className: 'muted' }, ` Headings, lists, tables, images, links, footnotes, audio and a YouTube link. Cleaning a ${results.typicalArticle.kb} KB article takes ${results.typicalArticle.ms} ms; a ${results.longArticle.kb} KB one, ${results.longArticle.ms} ms.`),
  );
}

/* -------------------------------------------------------------- 3. policy */

async function policy() {
  const body = $('#policy');
  const p = (results.policy = {});

  // An inline script, added by the page's own code.
  let ran = false;
  window.__inline = () => { ran = true; };
  try {
    const s = document.createElement('script');
    s.textContent = '__inline()';
    document.head.append(s);
  } catch { /* refused by Trusted Types */ }
  await wait(50);
  p.inlineScript = ran ? 'ran' : 'blocked';
  body.append(row('Inline script', !ran, ran ? 'Ran' : 'Blocked'));

  let evalRan = false;
  try { evalRan = (0, eval)('true'); } catch { /* blocked */ }
  p.eval = evalRan ? 'ran' : 'blocked';
  body.append(row('Code built from text (eval)', !evalRan, evalRan ? 'Ran' : 'Blocked'));

  // Trusted Types: setting HTML from a plain string.
  if (window.trustedTypes) {
    let refused = false;
    try { el('div').innerHTML = '<b>x</b>'; } catch { refused = true; }
    p.trustedTypes = refused ? 'enforced' : 'not enforced';
    body.append(row('HTML only through the sanitizer (Trusted Types)', refused, refused ? 'Enforced' : 'Not enforced'));
  } else {
    p.trustedTypes = 'not in this browser';
    body.append(row('HTML only through the sanitizer (Trusted Types)', null, 'Not in this browser; the sanitizer and the rules above still apply'));
  }

  // Styles: a style sheet in the page and a style attribute are refused; setting a style
  // from code (how themes work) is allowed.
  const probe = $('#probe');
  const before = probe.getBoundingClientRect().width;
  document.head.append(el('style', { textContent: '#probe { width: 123px !important; }' }));
  await wait(30);
  const sheet = probe.getBoundingClientRect().width !== before;
  probe.setAttribute('style', 'width: 77px');
  await wait(30);
  const attr = probe.getBoundingClientRect().width === 77;
  probe.removeAttribute('style');
  probe.style.width = '55px';
  await wait(30);
  const cssom = probe.getBoundingClientRect().width === 55;
  p.styles = { sheet: sheet ? 'applied' : 'blocked', attribute: attr ? 'applied' : 'blocked', fromCode: cssom ? 'applied' : 'blocked' };
  body.append(row('Style sheet added to the page', !sheet, sheet ? 'Applied' : 'Blocked'));
  body.append(row('Style attribute in markup', !attr, attr ? 'Applied' : 'Blocked'));
  body.append(row('Style set from code (themes)', cssom, cssom ? 'Allowed' : 'Blocked'));

  // A frame from any other site than YouTube's player.
  const frameViolations = () => results.violations.filter((v) => v.directive === 'frame-src').length;
  const n = frameViolations();
  const f = el('iframe', { src: 'https://example.com/', hidden: true });
  document.body.append(f);
  await wait(400);
  f.remove();
  p.otherFrames = frameViolations() > n ? 'blocked' : 'not blocked';
  body.append(row('A frame from another site', frameViolations() > n, frameViolations() > n ? 'Blocked' : 'Not blocked'));

  // The database under the policy.
  const worker = new Worker(scriptUrl('./db-worker.js'), { type: 'module' });
  const db = await Promise.race([
    new Promise((resolve) => { worker.onmessage = (e) => resolve(e.data); worker.onerror = (e) => resolve({ ok: false, error: e.message || 'worker failed' }); worker.postMessage('go'); }),
    wait(20000).then(() => ({ ok: false, error: 'timed out' })),
  ]);
  worker.terminate();
  p.database = db;
  body.append(row('SQLite runs (WebAssembly in a worker)', db.ok, db.ok ? `Runs: SQLite ${db.version}, ready in ${db.ms} ms` : `Failed: ${db.error}`));
  body.append(row('eval inside the worker', db.evalBlocked !== false, db.evalBlocked === false ? 'Ran' : 'Blocked'));
}

/* ------------------------------------------------------------- 4. secrets */

async function secrets() {
  const body = $('#secrets');
  const name = 'seymour-secrets-spike5';
  const s = (results.secrets = {});
  const secret = `spike5-${crypto.randomUUID()}`;
  try {
    const t0 = performance.now();
    const store = await openSecrets({ name });
    await store.set('cloud:test', { refresh_token: secret });
    const back = await store.get('cloud:test');
    s.ms = Math.round(performance.now() - t0);
    s.readsBack = back?.refresh_token === secret;
    body.append(row('Saves and reads back a sign-in', s.readsBack, s.readsBack ? `Yes, in ${s.ms} ms` : 'No'));

    // What's actually in the browser's storage.
    const raw = await new Promise((resolve, reject) => {
      const r = indexedDB.open(name);
      r.onsuccess = () => {
        const tx = r.result.transaction(['items', 'keys']);
        const out = {};
        tx.objectStore('items').get('cloud:test').onsuccess = (e) => { out.item = e.target.result; };
        tx.objectStore('keys').get('device').onsuccess = (e) => { out.key = e.target.result; };
        tx.oncomplete = () => { r.result.close(); resolve(out); };
      };
      r.onerror = () => reject(r.error);
    });
    const bytes = new Uint8Array(raw.item.data);
    const plain = new TextDecoder().decode(bytes).includes(secret) || JSON.stringify(raw.item).includes(secret);
    s.storedEncrypted = !plain;
    body.append(row('Stored only encrypted', !plain, plain ? 'The sign-in is readable in storage' : 'Yes'));

    let exported = true;
    try { await crypto.subtle.exportKey('raw', raw.key); } catch { exported = false; }
    s.keyReadable = exported;
    body.append(row('The device key can be read out', !exported, exported ? 'Yes' : 'No: it can only be used'));

    // Moving one entry's encrypted value onto another name.
    await store.set('cloud:other', { refresh_token: 'other' });
    await new Promise((resolve) => {
      const r = indexedDB.open(name);
      r.onsuccess = () => {
        const tx = r.result.transaction('items', 'readwrite');
        tx.objectStore('items').put(raw.item, 'cloud:other');
        tx.oncomplete = () => { r.result.close(); resolve(); };
      };
    });
    s.swapRefused = (await store.get('cloud:other')) === null;
    body.append(row('An entry moved to another name', s.swapRefused, s.swapRefused ? 'Refused' : 'Accepted'));

    // Library keys: only non-extractable ones.
    const extractable = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    let refused = false;
    try { await store.setKey('lib', extractable); } catch { refused = true; }
    const locked = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await store.setKey('lib', locked);
    const k = await store.getKey('lib');
    const usable = Boolean(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, k, new Uint8Array(4)));
    s.libraryKey = { readableRefused: refused, usable };
    body.append(row('Library key kept so it can only be used', refused && usable, refused && usable ? 'Yes' : 'No'));

    await store.clear();
    await new Promise((resolve) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => resolve(); });
  } catch (e) {
    s.error = String(e?.message || e);
    body.append(row('Encrypted store', false, `Failed: ${s.error}`));
  }
}

/* ------------------------------------------------------------- 5. YouTube */

const YT = 'https://www.youtube-nocookie.com';
const VIDEO = 'M7lc1UVf-VE'; // YouTube's own example video for its player
function youtube() {
  const status = $('#yt-status');
  const yt = (results.youtube = { loaded: false, ready: false, states: [], time: null });
  let frame = null;
  let listening = null;
  const send = (msg) => frame?.contentWindow?.postMessage(JSON.stringify({ ...msg, id: 1, channel: 'widget' }), YT);
  const command = (func, args = []) => send({ event: 'command', func, args });
  const STATES = { '-1': 'not started', 0: 'ended', 1: 'playing', 2: 'paused', 3: 'loading', 5: 'cued' };
  const show = () => {
    status.replaceChildren(
      badge(yt.ready, yt.ready ? 'Player answered' : 'Waiting for the player'),
      ` ${yt.states.length ? `State: ${STATES[yt.states.at(-1)] || yt.states.at(-1)}` : ''}${yt.time != null ? `, at ${Math.round(yt.time)} s` : ''}`,
    );
    report();
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== YT || !frame || e.source !== frame.contentWindow) return;
    let data;
    try { data = JSON.parse(e.data); } catch { return; }
    if (data.event === 'onReady' || data.event === 'initialDelivery') {
      yt.ready = true;
      clearInterval(listening);
      for (const b of ['#yt-play', '#yt-pause', '#yt-seek']) $(b).disabled = false;
    }
    if (data.event === 'onStateChange' && yt.states.at(-1) !== data.info) yt.states.push(data.info);
    if (data.event === 'infoDelivery' && data.info) {
      if (typeof data.info.currentTime === 'number') yt.time = data.info.currentTime;
      if (data.info.playerState != null && yt.states.at(-1) !== data.info.playerState) yt.states.push(data.info.playerState);
    }
    show();
  });
  $('#yt-load').addEventListener('click', () => {
    if (frame) return;
    frame = el('iframe', {
      title: 'YouTube video player',
      src: `${YT}/embed/${VIDEO}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowFullscreen: true,
      // YouTube won't play without knowing which site embeds it; it learns only that.
      referrerPolicy: 'strict-origin',
    });
    frame.addEventListener('load', () => {
      yt.loaded = true;
      // The player starts answering once it hears this; it's repeated until it does.
      send({ event: 'listening' });
      listening = setInterval(() => send({ event: 'listening' }), 500);
      setTimeout(() => clearInterval(listening), 15000);
      show();
    });
    $('#yt-frame').append(frame);
    $('#yt-load').disabled = true;
    status.textContent = 'Loading…';
  });
  $('#yt-play').addEventListener('click', () => command('playVideo'));
  $('#yt-pause').addEventListener('click', () => command('pauseVideo'));
  $('#yt-seek').addEventListener('click', () => command('seekTo', [(yt.time || 0) + 30, true]));
}

/* -------------------------------------------------------------- summary */

function failures() {
  const f = [];
  if (results.added.length) {
    f.push(`something added ${results.added.length} script${results.added.length > 1 ? 's' : ''} to the page (${[...new Set(results.added.map((a) => { try { return new URL(a).host; } catch { return 'inline'; } }))].join(', ')})${results.beaconReported ? ', and one ran' : '; the policy refused them'}`);
  }
  if (results.hostile?.problems.length) f.push(`${results.hostile.problems.length} hostile posts got through`);
  if (results.hostile?.refusedByBrowser.length) f.push(`the browser had to refuse ${results.hostile.refusedByBrowser.length} things from hostile posts`);
  if (results.ran.length) f.push(`${results.ran.length} ran code`);
  if (results.hostile?.outside.length) f.push(`${results.hostile.outside.length} outside requests from hostile posts`);
  if (results.rich?.length) f.push(`formatting lost: ${results.rich.join(', ')}`);
  const p = results.policy || {};
  if (p.inlineScript === 'ran' || p.eval === 'ran') f.push('the page ran code it should refuse');
  if (p.trustedTypes === 'not enforced') f.push('Trusted Types not enforced');
  if (p.styles && (p.styles.sheet === 'applied' || p.styles.attribute === 'applied' || p.styles.fromCode === 'blocked')) f.push('style rules wrong');
  if (p.otherFrames === 'not blocked') f.push('other sites\' frames allowed');
  if (p.database && !p.database.ok) f.push('the database didn\'t start');
  const s = results.secrets || {};
  if (s.error || s.readsBack === false || s.storedEncrypted === false || s.keyReadable || s.swapRefused === false || (s.libraryKey && !(s.libraryKey.readableRefused && s.libraryKey.usable))) f.push('the encrypted store failed a check');
  return f;
}

function report() {
  const lines = [
    `Seymour spike 5 report, ${results.started}`,
    results.userAgent,
    `Hostile posts: ${results.hostile ? `${results.hostile.tried} tried, ${results.hostile.problems.length} got through, ${results.ran.length} ran` : 'not run'}`,
    ...(results.hostile?.problems || []).map((p) => `  ${p.id}: ${p.problems.join('; ')}`),
    `Outside requests from hostile posts: ${results.hostile ? results.hostile.outside.length : '?'}${results.hostile?.outside.length ? ` (${results.hostile.outside.join(', ')})` : ''}`,
    `Refused by the browser from rendered posts: ${results.hostile ? (results.hostile.refusedByBrowser.map((v) => `${v.directive} ${v.blocked}`).join(', ') || 'nothing') : '?'}; while parsing: ${results.hostile?.refusedWhileParsing ?? '?'}`,
    `Scripts added by something other than Seymour: ${results.added.length ? `${results.added.join(', ')} (${results.beaconReported ? 'one ran' : 'refused'})` : 'none'}`,
    `All outside requests tried: ${results.outside.join(', ') || 'none'}`,
    `Formatting: ${results.rich ? (results.rich.length ? `lost ${results.rich.join(', ')}` : 'everything kept') : 'not run'}`,
    `Sanitizing: hostile posts ${results.sanitizeMs ?? '?'} ms; ${results.typicalArticle?.kb ?? '?'} KB article ${results.typicalArticle?.ms ?? '?'} ms; ${results.longArticle?.kb ?? '?'} KB article ${results.longArticle?.ms ?? '?'} ms`,
    `Policy: ${JSON.stringify(results.policy || {})}`,
    `Secrets: ${JSON.stringify(results.secrets || {})}`,
    `YouTube: ${results.youtube?.loaded ? `loaded, ${results.youtube.ready ? 'answered' : 'no answer'}, states ${results.youtube.states.join(' ')}, time ${results.youtube.time ?? '-'}` : 'not tried'}`,
    `Result: ${results.done ? (failures().length ? `PROBLEMS: ${failures().join('; ')}` : 'all automatic checks passed') : 'running'}`,
  ];
  $('#report').textContent = lines.join('\n');
}

$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#report').textContent); $('#copied').textContent = 'Copied.'; } catch { $('#copied').textContent = 'Couldn\'t copy; select the text instead.'; }
});

async function main() {
  youtube();
  report();
  try {
    await hostile();
    rich();
    await policy();
    await secrets();
  } catch (e) {
    results.error = String(e?.stack || e);
  }
  results.done = true;
  const f = failures();
  if (results.error) f.unshift(`stopped: ${results.error.split('\n')[0]}`);
  results.failures = f;
  $('#summary').replaceChildren(f.length ? badge(false, 'Problems found') : badge(true, 'All automatic checks passed'));
  $('#summary-detail').textContent = f.length ? f.join('; ') : 'Copy the report below and send it to Claude, then try the YouTube player.';
  report();
}

main();
