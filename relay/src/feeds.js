// The relay's feed and page routes.
//
//   GET  /api/fetch?url=...   one address, streamed straight through: pages, feeds, and
//                             large files like podcast episodes (Range requests work)
//   POST /api/fetch-batch     up to 30 feeds in one request, for routine checks
//
// Cloudflare's free plan allows 100,000 relay requests a day across everyone, so routine
// checks go in batches: someone with 400 feeds checks them in 14 requests, not 400.
//
// A batch answer is a stream of frames, one per feed as each finishes, so the relay
// never decodes or re-encodes a feed (which would use up its 10 ms of computing time):
//
//   [4 bytes: length of the details] [details, JSON] [4 bytes: length of the body] [body]
//
// The details carry the status, final address, ETag, Last-Modified, type and timing;
// the body is the feed exactly as the site sent it. A last frame { done: true } ends it.

import { safeFetch, readLimited, FetchProblem, LIMITS } from './fetcher.js';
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

function frame(details, body = new Uint8Array(0)) {
  const meta = encoder.encode(JSON.stringify(details));
  const out = new Uint8Array(8 + meta.length + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, meta.length, true);
  out.set(meta, 4);
  view.setUint32(4 + meta.length, body.length, true);
  out.set(body, 8 + meta.length);
  return out;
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
  const budget = { left: BATCH.subrequests };
  const work = (async () => {
    let next = 0;
    // Cloudflare allows 6 connections waiting at once per request.
    const lane = async () => {
      while (next < items.length) {
        const i = next++;
        const item = items[i] || {};
        const t0 = Date.now();
        const details = { i, url: item.url };
        let body;
        try {
          const { response, finalUrl, redirects } = await safeFetch(item.url, { etag: item.etag, modified: item.modified, cacheTtl: BATCH.cacheTtl, budget });
          Object.assign(details, {
            status: response.status, finalUrl, redirects: redirects.length,
            contentType: response.headers.get('content-type') || '', etag: response.headers.get('etag') || '',
            modified: response.headers.get('last-modified') || '', cache: response.headers.get('cf-cache-status') || 'none',
          });
          body = response.status === 304 ? undefined : await readLimited(response);
          if (!response.ok && response.status !== 304) body = undefined; // error pages aren't feeds
        } catch (e) {
          Object.assign(details, problem(e));
        }
        details.ms = Date.now() - t0;
        details.bytes = body?.length ?? 0;
        await writer.write(frame(details, body));
      }
    };
    await Promise.all(Array.from({ length: Math.min(BATCH.parallel, items.length) }, lane));
    await writer.write(frame({ done: true }));
    await writer.close();
  })().catch((e) => writer.abort(e));
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { 'content-type': 'application/vnd.seymour.frames', 'cache-control': 'no-store' } });
}

export { LIMITS };
