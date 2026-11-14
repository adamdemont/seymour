// Finding blogs by name (docs/api-access.md, "Blogs by name") with Seymour's Marginalia
// Search key, which covers non-commercial use; its results are CC BY-NC-SA 4.0 and credited.
//
//   GET /api/svc/marginalia/search?q=words  →  { results: [{ url, title, description }] }
//
// The key (MARGINALIA_API_KEY, a Cloudflare secret) goes to Marginalia in its API-Key header
// and never leaves the relay. A device may search 30 times a minute (LIMIT_SERVICE); the
// same words within a day are answered from Cloudflare's cache. Only one result per site,
// and only what Add shows, is passed on: Add then finds each site's feed itself.

import { USER_AGENT } from './fetcher.js';

export const MARGINALIA = { api: 'https://api2.marginalia-search.com/search', count: 12, perDomain: 1, cacheSeconds: 86_400, timeoutMs: 10_000 };

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export const marginaliaReady = (env) => Boolean(env.MARGINALIA_API_KEY);

/** Marginalia's answer, cut to what Add shows: http(s) addresses only, one per site. */
export function trimmedSites(data) {
  const seen = new Set();
  const results = [];
  for (const r of Array.isArray(data?.results) ? data.results : []) {
    const url = str(r?.url, 2000);
    if (!url || !/^https?:\/\//i.test(url)) continue;
    let host;
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { continue; }
    if (seen.has(host)) continue;
    seen.add(host);
    results.push({ url, title: str(r.title, 200) ?? host, description: str(r.description, 300) });
  }
  return { results: results.slice(0, MARGINALIA.count) };
}

export async function marginaliaSearch(request, env, ctx, url) {
  if (!marginaliaReady(env)) return answer({ error: 'not_configured', error_description: "Marginalia isn't set up on this relay." }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return answer({ error: 'invalid_request', error_description: 'Send the words to search for as q.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/marginalia/search?v=1&q=${encodeURIComponent(q.toLowerCase())}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(`${MARGINALIA.api}?query=${encodeURIComponent(q)}&count=${MARGINALIA.count * 2}&dc=${MARGINALIA.perDomain}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'API-Key': env.MARGINALIA_API_KEY },
      signal: AbortSignal.timeout(MARGINALIA.timeoutMs),
    });
  } catch {
    return answer({ error: 'unavailable', error_description: "Marginalia didn't answer." }, 502);
  }
  if (!r.ok) {
    r.body?.cancel();
    return answer({ error: 'unavailable', error_description: `Marginalia answered ${r.status}.` }, r.status === 401 || r.status === 403 ? 503 : 502);
  }
  let data;
  try { data = await r.json(); } catch { return answer({ error: 'unavailable', error_description: 'Marginalia sent an unreadable answer.' }, 502); }
  const body = trimmedSites(data);
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${MARGINALIA.cacheSeconds}`)));
  return answer(body);
}
