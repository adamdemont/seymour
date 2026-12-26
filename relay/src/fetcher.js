// Fetching one feed or page for the app, safely.
//
// - Only addresses checkAddress() allows, at every redirect (followed by hand, at most 5).
// - Nothing about the person goes to the site: no cookies, no IP address, no referrer.
//   The site sees Cloudflare and a plain "Seymour" user agent.
// - Conditional requests: the app sends the ETag and Last-Modified it last saw, so an
//   unchanged feed costs a tiny "304 Not Modified" instead of the whole feed.
// - Limits: 20 seconds for a site to start answering (its headers). The download itself
//   has no time limit here, so a long podcast episode can stream through; batches give
//   their reading a separate deadline (feeds.js). Size limits also belong to the routes:
//   batches carry only small feeds, and the single route streams anything untouched.

import { checkAddress, looksPrivate, RefusedAddress } from './address.js';

export const USER_AGENT = 'Seymour/0.1 (feed reader; +https://seymourfeeds.com)';
// Google Fonts picks a font's file format by the browser asking for its style sheet: to
// Seymour's own agent it sends TrueType with every character (hundreds of KB a style), to a
// current browser WOFF2 split by alphabet, a tenth of that. So its style sheets, and only
// those, are asked for as a browser that says it's Seymour (0.8.7, v0.5).
const FONT_SHEET_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Seymour/0.1';
export const agentFor = (url) => (url.hostname === 'fonts.googleapis.com' ? FONT_SHEET_AGENT : USER_AGENT);
// Podcast episodes often pass through several analytics services on the way to the file;
// The Vergecast's took more than 5 (spike 4). Browsers allow 20.
export const LIMITS = { redirects: 10, timeoutMs: 20_000 };
// The Library of Congress searches 20 million newspaper pages for one question, which often takes 20 to 40 seconds.
const SLOW = { 'www.loc.gov': 50_000 }; const waitFor = (url) => SLOW[url.hostname] ?? LIMITS.timeoutMs;

const ACCEPT = 'application/rss+xml, application/atom+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, text/calendar;q=0.9, text/html;q=0.8, */*;q=0.5';

export class FetchProblem extends Error {
  constructor(message, code) { super(message); this.name = 'FetchProblem'; this.code = code; }
}

// Returns { response, finalUrl, redirects } with the response body still unread.
// budget: { left } shared by a batch, because Cloudflare's free plan allows 50 outside
// requests per relay request, and every redirect is one.
export async function safeFetch(rawUrl, { etag, modified, range, accept = ACCEPT, cacheTtl = 0, signal, budget } = {}) {
  const url = checkAddress(rawUrl);
  // The time limit covers waiting for headers, across all redirects, and then stops:
  // aborting later would cut a long download off partway.
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), waitFor(url));
  const abort = signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal;
  try {
    return await follow(url, { etag, modified, range, accept, cacheTtl, budget, abort, timedOut: () => timeout.signal.aborted });
  } finally {
    clearTimeout(timer);
  }
}

async function follow(start, { etag, modified, range, accept, cacheTtl, budget, abort, timedOut }) {
  let url = start;
  const redirects = [];
  for (;;) {
    const headers = new Headers({ 'user-agent': agentFor(url), accept });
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
        // minutes. Never used with conditional or partial requests, or for an address
        // that may carry a secret (checked at every hop).
        cf: cacheTtl && !etag && !modified && !range && !looksPrivate(url) ? { cacheTtl, cacheEverything: true } : undefined,
      });
    } catch (e) {
      if (timedOut()) throw new FetchProblem(`${url.hostname} took longer than ${waitFor(url) / 1000} seconds to answer.`, 'timeout');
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
