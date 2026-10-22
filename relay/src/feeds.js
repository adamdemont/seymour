// The relay's feed and page routes.
//
//   GET  /api/fetch?url=...   one address, streamed straight through: pages, feeds, and
//                             large files like podcast episodes (Range requests work)
//   POST /api/fetch-batch     up to 30 feeds in one request, for routine checks
//
// Cloudflare's free plan allows 100,000 relay requests a day across everyone, so routine
// checks go in batches: someone with 400 feeds checks them in 14 requests, not 400.
//
// A batch answer is a stream of small messages, so feeds pass straight through without
// the relay copying or decoding them (which would use up its computing time). Several
// feeds arrive at once, so every message says which feed it belongs to:
//
//   [1 byte: kind] [2 bytes: feed number] [4 bytes: length] [that many bytes]
//
//   kind 1  start: details as JSON (status, final address, ETag, Last-Modified, type)
//   kind 2  a piece of the feed, exactly as the site sent it
//   kind 3  end: JSON with the size and time, or the problem if it failed
//   kind 4  the whole batch is done
//
// The answer is labelled as text so Cloudflare compresses it on the way to the device.

import { safeFetch, FetchProblem, LIMITS } from './fetcher.js';
import { RefusedAddress } from './address.js';

// 30 feeds leaves room within the 50-request allowance for some of them to redirect.
export const BATCH = { maxItems: 30, parallel: 6, cacheTtl: 300, subrequests: 48 };

const encoder = new TextEncoder();
const PASS_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'cache-control'];

const problem = (e) => ({
  error: e.message,
  code: e instanceof RefusedAddress ? 'refused' : e instanceof FetchProblem ? e.code : 'failed',
});

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function fetchOne(request) {
  const q = new URL(request.url).searchParams;
  const t0 = Date.now();
  try {
    const { response, finalUrl, redirects } = await safeFetch(q.get('url'), {
      etag: q.get('etag') || undefined, modified: q.get('modified') || undefined,
      range: request.headers.get('range') || undefined, cacheTtl: q.get('fresh') ? 0 : BATCH.cacheTtl,
    });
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
    // Streamed straight through: the relay never holds the whole file.
    return new Response(response.status === 304 ? null : response.body, {
      status: response.status === 304 || response.status === 206 || response.ok ? response.status : 502,
      headers,
    });
  } catch (e) {
    return json(problem(e), e instanceof RefusedAddress ? 400 : 502);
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

export async function fetchBatch(request, ctx) {
  let items;
  try {
    const body = await request.json();
    items = body.items;
  } catch {
    return json({ error: 'Send JSON: { "items": [{ "url": "...", "etag": "...", "modified": "..." }] }' }, 400);
  }
  if (!Array.isArray(items) || !items.length) return json({ error: 'No feeds given.' }, 400);
  if (items.length > BATCH.maxItems) return json({ error: `At most ${BATCH.maxItems} feeds per batch.` }, 400);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  // Header and payload are queued together, with no await between, so messages from
  // feeds arriving at the same time never interleave mid-message.
  const send = (kind, index, payload) => {
    writer.write(head(kind, index, payload.length));
    return writer.write(payload);
  };
  const sendJson = (kind, index, obj) => send(kind, index, encoder.encode(JSON.stringify(obj)));
  const budget = { left: BATCH.subrequests };

  const work = (async () => {
    let next = 0;
    // Cloudflare allows 6 connections waiting at once per request.
    const lane = async () => {
      while (next < items.length) {
        const i = next++;
        const item = items[i] || {};
        const t0 = Date.now();
        let bytes = 0;
        try {
          const { response, finalUrl, redirects } = await safeFetch(item.url, { etag: item.etag, modified: item.modified, cacheTtl: BATCH.cacheTtl, budget });
          await sendJson(KIND.start, i, {
            status: response.status, finalUrl, redirects: redirects.length,
            contentType: response.headers.get('content-type') || '', etag: response.headers.get('etag') || '',
            modified: response.headers.get('last-modified') || '', cache: response.headers.get('cf-cache-status') || 'none',
          });
          if (response.ok && response.body) {
            const declared = Number(response.headers.get('content-length'));
            if (declared > LIMITS.maxBytes) throw new FetchProblem(`The file is larger than ${LIMITS.maxBytes / 1048576} MB.`, 'too_large');
            const reader = response.body.getReader();
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              bytes += value.length;
              if (bytes > LIMITS.maxBytes) { reader.cancel(); throw new FetchProblem(`The file is larger than ${LIMITS.maxBytes / 1048576} MB.`, 'too_large'); }
              await send(KIND.data, i, value); // passed along as it arrives, never copied
            }
          } else {
            response.body?.cancel(); // 304s have no body, and error pages aren't feeds
          }
          await sendJson(KIND.end, i, { bytes, ms: Date.now() - t0 });
        } catch (e) {
          await sendJson(KIND.end, i, { ...problem(e), bytes, ms: Date.now() - t0 });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(BATCH.parallel, items.length) }, lane));
    await send(KIND.done, 0, new Uint8Array(0));
    await writer.close();
  })().catch((e) => writer.abort(e));
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { 'content-type': 'text/plain; charset=x-user-defined', 'x-seymour-format': 'frames-2', 'cache-control': 'no-store' } });
}

export { LIMITS };
