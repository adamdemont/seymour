// Fetching one feed or page for the app, safely.
//
// - Only addresses checkAddress() allows, at every redirect (followed by hand, at most 5).
// - Nothing about the person goes to the site: no cookies, no IP address, no referrer.
//   The site sees Cloudflare and a plain "Seymour" user agent.
// - Conditional requests: the app sends the ETag and Last-Modified it last saw, so an
//   unchanged feed costs a tiny "304 Not Modified" instead of the whole feed.
// - Limits: 20 seconds to answer, and pages and feeds up to 10 MB (larger files, such as
//   podcast episodes, stream through the single-fetch route without that limit).

import { checkAddress, RefusedAddress } from './address.js';

export const USER_AGENT = 'Seymour/0.1 (feed reader; +https://seymour.adam-demont.workers.dev)';
export const LIMITS = { redirects: 5, timeoutMs: 20_000, maxBytes: 10 * 1024 * 1024 };

const ACCEPT = 'application/rss+xml, application/atom+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, text/calendar;q=0.9, text/html;q=0.8, */*;q=0.5';

export class FetchProblem extends Error {
  constructor(message, code) { super(message); this.name = 'FetchProblem'; this.code = code; }
}

// Returns { response, finalUrl, redirects } with the response body still unread.
// budget: { left } shared by a batch, because Cloudflare's free plan allows 50 outside
// requests per relay request, and every redirect is one.
export async function safeFetch(rawUrl, { etag, modified, range, accept = ACCEPT, cacheTtl = 0, signal, budget } = {}) {
  let url = checkAddress(rawUrl);
  const redirects = [];
  const timeout = AbortSignal.timeout(LIMITS.timeoutMs);
  const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
  for (;;) {
    const headers = new Headers({ 'user-agent': USER_AGENT, accept });
    // Sent at every hop: the ETag and date came from the final address last time, and a
    // redirecting address just ignores them.
    if (etag) headers.set('if-none-match', etag);
    if (modified) headers.set('if-modified-since', modified);
    if (range) headers.set('range', range);
    if (budget) {
      if (budget.left <= 0) throw new FetchProblem('This batch reached its limit of requests; check this feed again in the next batch.', 'busy');
      budget.left -= 1;
    }
    let response;
    try {
      response = await fetch(url.toString(), {
        method: 'GET', headers, redirect: 'manual', signal: abort,
        // Cloudflare's own cache: one fetch of a popular feed serves everyone for a few
        // minutes. Never used with conditional or partial requests.
        cf: cacheTtl && !etag && !modified && !range ? { cacheTtl, cacheEverything: true } : undefined,
      });
    } catch (e) {
      if (timeout.aborted) throw new FetchProblem(`${url.hostname} took longer than ${LIMITS.timeoutMs / 1000} seconds to answer.`, 'timeout');
      throw new FetchProblem(`Couldn't reach ${url.hostname}: ${e.message}`, 'unreachable');
    }
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      const location = response.headers.get('location');
      response.body?.cancel();
      if (!location) throw new FetchProblem(`${url.hostname} sent a redirect without an address.`, 'bad_redirect');
      if (redirects.length >= LIMITS.redirects) throw new FetchProblem('Too many redirects.', 'too_many_redirects');
      let next;
      try { next = new URL(location, url); } catch { throw new FetchProblem(`${url.hostname} redirected to an invalid address.`, 'bad_redirect'); }
      try { url = checkAddress(next.toString()); } catch (e) {
        if (e instanceof RefusedAddress) throw new FetchProblem(`Redirected to an address that isn't allowed: ${e.message}`, 'refused');
        throw e;
      }
      redirects.push({ status: response.status, to: url.toString() });
      continue;
    }
    return { response, finalUrl: url.toString(), redirects };
  }
}

// Reads a body, stopping if it's larger than the limit.
export async function readLimited(response, maxBytes = LIMITS.maxBytes) {
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) { response.body?.cancel(); throw new FetchProblem(`The file is larger than ${maxBytes / 1048576} MB.`, 'too_large'); }
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { reader.cancel(); throw new FetchProblem(`The file is larger than ${maxBytes / 1048576} MB.`, 'too_large'); }
    parts.push(value);
  }
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
