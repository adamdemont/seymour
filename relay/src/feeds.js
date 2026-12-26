// The relay's feed and page routes.
//
//   POST /api/fetch           one address, passed straight through: pages, large feeds, and
//                             large files like podcast episodes (Range requests work). The
//                             address goes in the body, { url, etag, modified, fresh }, so
//                             it never appears in a URL anything could log.
//   GET  /api/fetch?url=...   the same, for images and media players, which can only GET
//   POST /api/fetch-batch     up to 12 small feeds in one request, for routine checks
//
// One exception to passing things straight through: a YouTube channel's or playlist's feed
// that YouTube refuses to send here is answered from the YouTube Data API instead
// (youtube-feed.js).
//
// Seymour runs on Cloudflare's free plan, which allows 100,000 relay requests a day across
// everyone and 10 ms of computing per request. Both routes are built around those limits.
//
// The single route never reads what it passes along. The site's own compression (gzip or
// brotli) goes to the device untouched, so Cloudflare doesn't decompress and recompress it,
// and a 10 MB podcast feed costs the same computing time as a tiny one.
//
// Batches save requests: someone with 400 feeds checks them in about 34 requests, not 400.
// What a batch costs was measured on Cloudflare (spike 3, October 22):
//
//   about 1 ms, plus 0.3 to 0.65 ms per feed (more when each feed is on a different site,
//   since each needs its own connection), plus about 5 ms per megabyte the relay reads
//
// So a batch holds at most 12 feeds and reads at most 512 KB, and the app packs each batch
// by its expected cost (spikes/03-relay/app.js). On a routine check most feeds are
// unchanged ("304 Not Modified"), which costs only the per-feed part. Anything too big
// for a batch comes back marked "large" (or "full"), and the app fetches it through the
// single route, which costs about 1 to 2 ms whatever the size.
//
// A batch answer is a stream of messages, so each feed is sent as soon as it's ready.
// Every message says which feed it belongs to:
//
//   [1 byte: kind] [2 bytes: feed number] [4 bytes: length] [that many bytes]
//
//   kind 1  start: details as JSON (status, final address, ETag, Last-Modified, type)
//   kind 2  the feed, exactly as the site sent it (decompressed), in one message
//   kind 3  end: JSON with the size and time, or the problem if it failed
//   kind 4  the whole batch is done
//
// The answer isn't labeled as text, so Cloudflare doesn't compress it: compressing costs
// far more computing time than the free plan allows (about a second for 23 MB in spike 3).

import { safeFetch, FetchProblem, LIMITS } from './fetcher.js';
import { RefusedAddress } from './address.js';
import { youtubeStandIn, youtubeFeedAsk } from './youtube-feed.js';

// maxItems, feedBytes and totalBytes keep a batch within the free plan's 10 ms (see above).
// subrequests: Cloudflare's 50 outside requests per relay request, less a margin; every
// redirect counts as one.
export const BATCH = { maxItems: 12, parallel: 6, cacheTtl: 300, subrequests: 48, feedBytes: 256 * 1024, totalBytes: 512 * 1024 };

const encoder = new TextEncoder();
// content-encoding keeps the site's compression: with it, Cloudflare passes the body through
// without decompressing it (and without counting that as the relay's computing time).
const AS_JSON = 'application/geo+json, application/json;q=0.9, */*;q=0.1';
const PASS_HEADERS = ['content-type', 'content-encoding', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'cache-control'];

const problem = (e) => ({
  error: e.message,
  code: e instanceof RefusedAddress ? 'refused' : e instanceof FetchProblem ? e.code : 'failed',
});

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

// What the app asked for: from the body of a POST, or the query string of a GET.
async function askedFor(request) {
  if (request.method !== 'POST') {
    const q = new URL(request.url).searchParams;
    return { url: q.get('url'), etag: q.get('etag'), modified: q.get('modified'), fresh: q.get('fresh'), as: q.get('as') };
  }
  const text = await request.text();
  if (text.length > 8 * 1024) throw new FetchProblem('Request too large.', 'invalid');
  try {
    const { url, etag, modified, fresh, as } = JSON.parse(text);
    return { url, etag, modified, fresh, as };
  } catch {
    throw new FetchProblem('Send JSON: { "url": "..." }', 'invalid');
  }
}

const text = (v) => (typeof v === 'string' && v ? v : undefined);

// YouTube's own feed refused or failed (see youtube-feed.js): worth asking the API instead.
const youtubeFailed = (url, status) => Boolean(youtubeFeedAsk(url)) && (status == null || status === 404 || status >= 500);

/** The stand-in for a YouTube feed, answered like a feed the site sent. */
function standInAnswer(atom, url, t0) {
  return new Response(atom, {
    status: 200,
    headers: {
      'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store',
      'x-seymour-status': '200', 'x-seymour-final-url': url, 'x-seymour-redirects': '0', 'x-seymour-ms': String(Date.now() - t0), 'x-seymour-cache': 'youtube-api',
      'access-control-expose-headers': 'x-seymour-status, x-seymour-final-url, x-seymour-redirects, x-seymour-ms, x-seymour-cache, etag, last-modified, content-range',
    },
  });
}

export async function fetchOne(request, env = {}, ctx = null) {
  const t0 = Date.now();
  const origin = new URL(request.url).origin;
  let asked = null;
  try {
    asked = await askedFor(request);
    const { response, finalUrl, redirects } = await safeFetch(asked.url, {
      etag: text(asked.etag), modified: text(asked.modified),
      range: request.headers.get('range') || undefined, cacheTtl: asked.fresh ? 0 : BATCH.cacheTtl,
      // Open data the new app reads (next/app/live): some services answer in XML unless they're asked for JSON.
      ...(asked.as === 'json' ? { accept: AS_JSON } : {}),
    });
    if (youtubeFailed(asked.url, response.status)) {
      const atom = await youtubeStandIn(asked.url, env, ctx, origin);
      if (atom) { response.body?.cancel(); return standInAnswer(atom, asked.url, t0); }
    }
    const headers = new Headers({
      'cache-control': 'no-store',
      'x-seymour-status': String(response.status),
      'x-seymour-final-url': finalUrl,
      'x-seymour-redirects': String(redirects.length),
      'x-seymour-ms': String(Date.now() - t0),
      'x-seymour-cache': response.headers.get('cf-cache-status') || 'none',
      'access-control-expose-headers': 'x-seymour-status, x-seymour-final-url, x-seymour-redirects, x-seymour-ms, x-seymour-cache, etag, last-modified, content-range',
    });
    for (const h of PASS_HEADERS) if (response.headers.has(h)) headers.set(h, response.headers.get(h));
    // Passed straight through, never read: the relay never holds or decodes the file.
    return new Response(response.status === 304 ? null : response.body, {
      status: response.status === 304 || response.status === 206 || response.ok ? response.status : 502,
      headers,
    });
  } catch (e) {
    if (asked?.url && !(e instanceof RefusedAddress) && youtubeFailed(asked.url, null)) {
      const atom = await youtubeStandIn(asked.url, env, ctx, origin);
      if (atom) return standInAnswer(atom, asked.url, t0);
    }
    return json(problem(e), e instanceof RefusedAddress || e.code === 'invalid' ? 400 : 502);
  }
}

// Reads a whole feed, up to limit bytes: { data, size }, with no data if it's larger, or
// timedOut if the site takes longer than deadline to send it.
//
// Reading costs the relay computing time for every piece it handles, and spike 3 measured
// about 40 ms per megabyte reading piece by piece. So where Cloudflare allows it, the feed
// is read in one step (readAtLeast, Cloudflare's own addition to streams): up to limit + 1
// bytes, which is either the whole feed or proof that it's too large. Elsewhere (Node, for
// the tests) it's read piece by piece.
export async function readUpTo(body, limit, deadline = LIMITS.timeoutMs) {
  let byob = null;
  if (typeof ReadableStreamBYOBReader === 'function' && 'readAtLeast' in ReadableStreamBYOBReader.prototype) {
    try { byob = body.getReader({ mode: 'byob' }); } catch { byob = null; }
  }
  const reader = byob || body.getReader();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; reader.cancel().catch(() => {}); }, deadline);
  try {
    if (byob) {
      const { value } = await byob.readAtLeast(limit + 1, new Uint8Array(limit + 1));
      const size = value?.byteLength || 0;
      if (timedOut) return { data: null, size, timedOut };
      if (size > limit) { byob.cancel(); return { data: null, size }; }
      byob.releaseLock(); // it stopped short, so the feed has ended
      return { data: value || new Uint8Array(0), size };
    }
    const parts = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (timedOut) return { data: null, size, timedOut };
      if (done) break;
      size += value.length;
      if (size > limit) { reader.cancel(); return { data: null, size }; }
      parts.push(value);
    }
    if (parts.length === 1) return { data: parts[0], size };
    const data = new Uint8Array(size);
    let at = 0;
    for (const part of parts) { data.set(part, at); at += part.length; }
    return { data, size };
  } finally {
    clearTimeout(timer);
  }
}

const KIND = { start: 1, data: 2, end: 3, done: 4 };

function head(kind, index, length) {
  const h = new Uint8Array(7);
  const view = new DataView(h.buffer);
  h[0] = kind;
  view.setUint16(1, index, true);
  view.setUint32(3, length, true);
  return h;
}

export async function fetchBatch(request, ctx, env = {}) {
  const origin = new URL(request.url).origin;
  let items;
  try {
    const body = await request.json();
    items = body.items;
  } catch {
    return json({ error: 'Send JSON: { "items": [{ "url": "...", "etag": "...", "modified": "...", "size": 12345 }] }' }, 400);
  }
  if (!Array.isArray(items) || !items.length) return json({ error: 'No feeds given.' }, 400);
  if (items.length > BATCH.maxItems) return json({ error: `At most ${BATCH.maxItems} feeds per batch.` }, 400);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  // Header and payload are queued together, with no await between, so messages from
  // feeds finishing at the same time never interleave mid-message.
  const send = (kind, index, payload) => {
    writer.write(head(kind, index, payload.length));
    return writer.write(payload);
  };
  const sendJson = (kind, index, obj) => send(kind, index, encoder.encode(JSON.stringify(obj)));
  const budget = { left: BATCH.subrequests };
  let carried = 0; // feed bytes in this batch so far
  // "large": keep this feed out of batches. "full": just this once; fetch it on its own.
  const large = () => new FetchProblem('This feed is too large for a batch. Fetch it on its own.', 'large');
  const full = () => new FetchProblem('This batch is full. Fetch this feed on its own.', 'full');

  const work = (async () => {
    let next = 0;
    // Cloudflare allows 6 connections waiting at once per request.
    const lane = async () => {
      while (next < items.length) {
        const i = next++;
        const item = items[i] || {};
        const t0 = Date.now();
        let bytes = 0;
        let started = false;
        // YouTube wouldn't send its feed: the API's videos in its shape, if there's a subrequest left.
        const standIn = async () => {
          if (started || budget.left < 1) return false;
          budget.left -= 1;
          const atom = await youtubeStandIn(item.url, env, ctx, origin);
          if (!atom) return false;
          started = true;
          bytes = atom.length;
          await sendJson(KIND.start, i, { status: 200, finalUrl: item.url, redirects: 0, contentType: 'application/atom+xml; charset=utf-8', etag: '', modified: '', cache: 'youtube-api' });
          await send(KIND.data, i, atom);
          await sendJson(KIND.end, i, { bytes, ms: Date.now() - t0 });
          return true;
        };
        try {
          const { response, finalUrl, redirects } = await safeFetch(item.url, { etag: item.etag, modified: item.modified, cacheTtl: BATCH.cacheTtl, budget });
          if (youtubeFailed(item.url, response.status)) {
            response.body?.cancel();
            if (await standIn()) continue;
          }
          started = true;
          await sendJson(KIND.start, i, {
            status: response.status, finalUrl, redirects: redirects.length,
            contentType: response.headers.get('content-type') || '', etag: response.headers.get('etag') || '',
            modified: response.headers.get('last-modified') || '', cache: response.headers.get('cf-cache-status') || 'none',
          });
          if (response.ok && response.body) {
            // The declared size is the compressed size, so anything over the limit here is
            // certainly too large once decompressed. The app also says how large the feed
            // was last time, so a feed it already knows is too large is handed back unread.
            if (Number(response.headers.get('content-length')) > BATCH.feedBytes || Number(item.size) > BATCH.feedBytes) {
              response.body.cancel();
              throw large();
            }
            // Once the batch is full, changed feeds are handed back unread. A feed whose
            // size the app knows is counted before it's read, so feeds arriving together
            // can't overfill the batch; the first one is always read.
            const expected = Math.max(0, Number(item.size) || 0);
            if (carried >= BATCH.totalBytes || (carried > 0 && carried + expected > BATCH.totalBytes)) {
              response.body.cancel();
              throw full();
            }
            carried += expected;
            const { data, size, timedOut } = await readUpTo(response.body, BATCH.feedBytes);
            bytes = size;
            carried += size - expected;
            if (timedOut) throw new FetchProblem(`${new URL(finalUrl).hostname} took longer than ${LIMITS.timeoutMs / 1000} seconds to send the feed.`, 'timeout');
            if (!data) throw large();
            if (size) await send(KIND.data, i, data);
          } else {
            response.body?.cancel(); // 304s have no body, and error pages aren't feeds
          }
          await sendJson(KIND.end, i, { bytes, ms: Date.now() - t0 });
        } catch (e) {
          if (!(e instanceof RefusedAddress) && youtubeFailed(item.url, null) && await standIn()) continue;
          await sendJson(KIND.end, i, { ...problem(e), bytes, ms: Date.now() - t0 });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(BATCH.parallel, items.length) }, lane));
    await send(KIND.done, 0, new Uint8Array(0));
    await writer.close();
  })().catch((e) => writer.abort(e));
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { 'content-type': 'application/octet-stream', 'x-seymour-format': 'frames-3', 'cache-control': 'no-store' } });
}

export { LIMITS };
