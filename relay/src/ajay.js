// SponsorBlock and DeArrow through the relay (3.10.7, 3.10.8; docs/modules/3.10-video.md).
// Both are Ajay Ramachandran's, at sponsor.ajay.app, and need no key.
//
//   GET /api/svc/sponsorblock/segments?prefix=abcd
//       → SponsorBlock's answer for every video whose id hashes to that prefix ([] for none)
//                                                                      kept 30 minutes
//   GET /api/svc/dearrow/branding?prefixes=abcd,ef01 (up to 12)
//       → { abcd: DeArrow's answer for that prefix ({} for none), … }  kept an hour each
//
// Only the first 4 characters of the SHA-256 of a video's id come here, never the id, and
// only they go on: SponsorBlock and DeArrow see Cloudflare, not you, and not which video.
// Each prefix's answer is kept in Cloudflare's cache and shared between everyone, which is
// what Seymour told SponsorBlock's author it would do to keep the load on his servers
// light. No key is spent, so only the relay's own per-device limits apply.

import { USER_AGENT } from './fetcher.js';

export const AJAY = {
  api: 'https://sponsor.ajay.app',
  timeoutMs: 8000,
  cacheSeconds: { segments: 1800, branding: 3600 },
  maxPrefixes: 12,
  maxBytes: 1024 * 1024,
  categories: ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'filler'],
};

const PREFIX = /^[0-9a-f]{4}$/;

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const refuse = (error, error_description, status) => answer({ error, error_description }, status);

const KINDS = {
  segments: {
    // Sponsors and the six other categories you choose what to do with (3.10.11), to skip.
    upstream: (p) => `${AJAY.api}/api/skipSegments/${p}?${new URLSearchParams({ categories: JSON.stringify(AJAY.categories), actionTypes: '["skip"]' })}`,
    none: () => [],
    fits: (v) => Array.isArray(v),
  },
  branding: {
    upstream: (p) => `${AJAY.api}/api/branding/${p}`,
    none: () => ({}),
    fits: (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v),
  },
};

/** One prefix's answer, from the cache or from sponsor.ajay.app; null when it didn't answer. */
async function one(kind, prefix, origin, ctx) {
  const k = KINDS[kind];
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  // v=2: every category, since 3.10.11 (v=1 held sponsors only).
  const key = new Request(`${origin}/api/svc/ajay/${kind}?v=2&prefix=${prefix}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) { try { return await kept.json(); } catch { /* a bad copy: ask again */ } }
  let r;
  try {
    r = await fetch(k.upstream(prefix), { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(AJAY.timeoutMs) });
  } catch {
    return null;
  }
  let body;
  // 404 is how both say no video with that prefix has anything: an answer like any other.
  if (r.status === 404) body = k.none();
  else if (r.ok) {
    if (Number(r.headers.get('content-length')) > AJAY.maxBytes) return null;
    const text = await r.text().catch(() => null);
    if (text == null || text.length > AJAY.maxBytes) return null;
    try { body = JSON.parse(text); } catch { return null; }
    if (!k.fits(body)) return null;
  } else return null;
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${AJAY.cacheSeconds[kind]}`)));
  return body;
}

/** Which of the two routes a path is, if either. */
export const ajayRoute = (pathname) => (pathname === '/api/svc/sponsorblock/segments' ? 'segments' : pathname === '/api/svc/dearrow/branding' ? 'branding' : null);

export async function ajay(request, env, ctx, url, kind) {
  if (kind === 'segments') {
    const prefix = url.searchParams.get('prefix') ?? '';
    if (!PREFIX.test(prefix)) return refuse('invalid_request', 'Send the first 4 characters of the hash, in lowercase hex.', 400);
    const body = await one('segments', prefix, url.origin, ctx);
    return body == null ? refuse('unavailable', "SponsorBlock didn't answer.", 502) : answer(body);
  }
  const prefixes = [...new Set((url.searchParams.get('prefixes') ?? '').split(',').filter(Boolean))];
  if (!prefixes.length || prefixes.length > AJAY.maxPrefixes || !prefixes.every((p) => PREFIX.test(p))) {
    return refuse('invalid_request', `Send 1 to ${AJAY.maxPrefixes} prefixes of 4 lowercase hex characters.`, 400);
  }
  const found = await Promise.all(prefixes.map((p) => one('branding', p, url.origin, ctx)));
  // A prefix that didn't answer is left out, so the device asks about it again later.
  const out = Object.fromEntries(prefixes.map((p, i) => [p, found[i]]).filter(([, v]) => v != null));
  return Object.keys(out).length ? answer(out) : refuse('unavailable', "DeArrow didn't answer.", 502);
}
