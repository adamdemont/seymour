// The fetch worker (docs/architecture.md, "The fetch worker"): the network work of the tab
// in charge, so a big feed being read never holds up the library or the page.
//
// One message in, one out:
//   { id, op: 'feed', url, etag, modified, relay, device }
//     → { id, ok: true, status: 304 }                            unchanged
//     → { id, ok: true, status, feed, finalUrl, etag, modified, via, ms, bytes }
//     → { id, ok: false, code, reason, status, via, ms }         feed.unreachable, feed.gone...
//
// Straight from the site when it allows web pages to read it (CORS), otherwise through
// the relay's single route. Nothing about the person goes either way: no cookies, no
// referrer. A feed gets 30 seconds (0.4.12).

import { parseFeed, NotAFeed } from '../core/feed-parse.js';

const TIMEOUT_MS = 30_000; // unless Settings, Advanced says otherwise (job.timeout, in seconds)
/** How long to wait for an answer, in milliseconds. @param {any} job */
const waitFor = (job) => (Number(job.timeout) >= 5 ? Number(job.timeout) * 1000 : TIMEOUT_MS);
const ACCEPT = 'application/rss+xml, application/atom+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, text/calendar;q=0.9, text/html;q=0.8, */*;q=0.5';
const XML_ENCODING = /<\?xml[^>]*encoding=["']([\w-]+)["']/i;

/** Text in whatever encoding the site used (spike 3): the Content-Type, a BOM, the XML declaration, then UTF-8. */
export function decodeText(/** @type {Uint8Array} */ bytes, contentType = '') {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) charset = 'utf-8';
    else if (bytes[0] === 0xff && bytes[1] === 0xfe) charset = 'utf-16le';
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) charset = 'utf-16be';
    else charset = XML_ENCODING.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 300)))?.[1] || 'utf-8';
  }
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

/**
 * The problem code for a status the site answered with (docs/logs.md).
 * @returns {{ code: string, reason: string }}
 */
function problemFor(/** @type {number} */ status) {
  if (status === 404 || status === 410) return { code: 'feed.gone', reason: `the site answered ${status}` };
  if (status === 401 || status === 403 || status === 429) return { code: 'feed.refused', reason: `the site answered ${status}` };
  return { code: 'feed.unreachable', reason: `the site answered ${status}` };
}

/**
 * @param {{ url: string, etag?: string | null, modified?: string | null, relay?: string, device?: string, fresh?: boolean }} job
 * @param {AbortSignal} signal
 */
async function direct(job, signal) {
  /** @type {Record<string, string>} */ const headers = { accept: ACCEPT };
  if (job.etag) headers['if-none-match'] = job.etag;
  if (job.modified) headers['if-modified-since'] = job.modified;
  const r = await fetch(job.url, { headers, signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'follow', mode: 'cors', cache: job.fresh ? 'no-cache' : 'default' });
  return { response: r, finalUrl: r.url || job.url, via: 'Direct' };
}

/** @param {{ url: string, etag?: string | null, modified?: string | null, relay?: string, device?: string, fresh?: boolean }} job @param {AbortSignal} signal */
async function relayed(job, signal) {
  const r = await fetch(`${job.relay ?? ''}/api/fetch`, {
    method: 'POST', signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { 'content-type': 'application/json', accept: ACCEPT, ...(job.device ? { 'x-seymour-device': job.device } : {}) },
    body: JSON.stringify({ url: job.url, etag: job.etag ?? undefined, modified: job.modified ?? undefined, fresh: job.fresh ? 1 : undefined }),
  });
  const status = Number(r.headers.get('x-seymour-status') ?? r.status);
  return { response: r, status, finalUrl: r.headers.get('x-seymour-final-url') || job.url, via: 'Relay' };
}

/** @param {{ id: number, url: string, etag?: string | null, modified?: string | null, relay?: string, device?: string, fresh?: boolean }} job */
export async function fetchFeed(job) {
  const t0 = Date.now();
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), waitFor(job));
  let via = 'Direct';
  try {
    /** @type {{ response: Response, finalUrl: string, via: string, status?: number }} */ let got;
    try {
      got = await direct(job, timeout.signal);
    } catch (e) {
      if (timeout.signal.aborted) throw e;
      // The site doesn't allow web pages to read it (CORS), or the network is down for
      // the site: the relay answers both.
      via = 'Relay';
      got = await relayed(job, timeout.signal);
    }
    via = got.via;
    const status = got.status ?? got.response.status;
    const ms = Date.now() - t0;
    if (status === 304) return { id: job.id, ok: true, status: 304, via, ms, finalUrl: got.finalUrl };
    if (got.via === 'Relay' && !got.response.ok && got.response.headers.get('content-type')?.includes('json')) {
      const body = await got.response.json().catch(() => ({}));
      if (body.code === 'refused') return { id: job.id, ok: false, code: 'feed.relay-refused', reason: body.error ?? 'the relay refused the address', status, via, ms };
      return { id: job.id, ok: false, code: 'feed.unreachable', reason: body.error ?? `the relay answered ${got.response.status}`, status, via, ms };
    }
    if (status < 200 || status >= 300) return { id: job.id, ok: false, ...problemFor(status), status, via, ms };
    const bytes = new Uint8Array(await got.response.arrayBuffer());
    const contentType = got.response.headers.get('content-type') ?? '';
    const text = decodeText(bytes, contentType);
    let feed;
    try {
      feed = parseFeed(text, { url: got.finalUrl, contentType });
    } catch (e) {
      if (e instanceof NotAFeed) return { id: job.id, ok: false, code: 'feed.not-a-feed', reason: e.message, status, via, ms: Date.now() - t0, finalUrl: got.finalUrl, bytes: bytes.length, html: /<html|<!doctype html/i.test(text.slice(0, 600)) ? text.slice(0, 200_000) : null };
      throw e;
    }
    return { id: job.id, ok: true, status, feed, finalUrl: got.finalUrl, etag: got.response.headers.get('etag'), modified: got.response.headers.get('last-modified'), via, ms: Date.now() - t0, bytes: bytes.length };
  } catch (e) {
    const timedOut = timeout.signal.aborted;
    return { id: job.id, ok: false, code: 'feed.unreachable', reason: timedOut ? `no answer within ${waitFor(job) / 1000} seconds` : String(/** @type {any} */ (e)?.message ?? e), status: null, via, ms: Date.now() - t0 };
  } finally {
    clearTimeout(timer);
  }
}

/** A web page's HTML, whole, for the article extractor (1.1.2); same route rules as a feed. */
export async function fetchPage(/** @type {{ id: number, url: string, relay?: string, device?: string }} */ job) {
  const t0 = Date.now();
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), waitFor(job));
  let via = 'Direct';
  try {
    /** @type {{ response: Response, finalUrl: string, via: string, status?: number }} */ let got;
    try { got = await direct({ ...job, fresh: false }, timeout.signal); } catch (e) { if (timeout.signal.aborted) throw e; via = 'Relay'; got = await relayed({ ...job, fresh: false }, timeout.signal); }
    via = got.via;
    const status = got.status ?? got.response.status;
    if (status < 200 || status >= 300) return { id: job.id, ok: false, ...problemFor(status), status, via, ms: Date.now() - t0 };
    const bytes = new Uint8Array(await got.response.arrayBuffer());
    const contentType = got.response.headers.get('content-type') ?? '';
    if (!/html/i.test(contentType) && !/<html/i.test(new TextDecoder('latin1').decode(bytes.subarray(0, 2000)))) return { id: job.id, ok: false, code: 'feed.not-a-feed', reason: 'not a web page', status, via, ms: Date.now() - t0 };
    return { id: job.id, ok: true, status, html: decodeText(bytes, contentType).slice(0, 3_000_000), finalUrl: got.finalUrl, via, ms: Date.now() - t0, bytes: bytes.length };
  } catch (e) {
    return { id: job.id, ok: false, code: 'feed.unreachable', reason: timeout.signal.aborted ? `no answer within ${waitFor(job) / 1000} seconds` : String(/** @type {any} */ (e)?.message ?? e), status: null, via, ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

/** A small text file whole (a chapters or transcript file, 10.2): same route rules as a feed, at most 5 MB. */
export async function fetchText(/** @type {{ id: number, url: string, relay?: string, device?: string }} */ job) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), waitFor(job));
  try {
    /** @type {{ response: Response, finalUrl: string, via: string, status?: number }} */ let got;
    try { got = await direct({ ...job, fresh: false }, timeout.signal); } catch (e) { if (timeout.signal.aborted) throw e; got = await relayed({ ...job, fresh: false }, timeout.signal); }
    const status = got.status ?? got.response.status;
    if (status < 200 || status >= 300) return { id: job.id, ok: false, ...problemFor(status), status };
    const bytes = new Uint8Array(await got.response.arrayBuffer());
    if (bytes.length > 5_000_000) return { id: job.id, ok: false, code: 'feed.too-big', reason: 'more than 5 MB' };
    const contentType = got.response.headers.get('content-type') ?? '';
    return { id: job.id, ok: true, status, text: decodeText(bytes, contentType), contentType, finalUrl: got.finalUrl };
  } catch (e) {
    return { id: job.id, ok: false, code: 'feed.unreachable', reason: String(/** @type {any} */ (e)?.message ?? e) };
  } finally { clearTimeout(timer); }
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && typeof /** @type {any} */ (self).postMessage === 'function') {
  self.onmessage = async (/** @type {MessageEvent} */ ev) => {
    const job = ev.data;
    if (job?.op === 'page') { self.postMessage(await fetchPage(job)); return; }
    if (job?.op === 'text') { self.postMessage(await fetchText(job)); return; }
    if (job?.op !== 'feed') { self.postMessage({ id: job?.id, ok: false, code: 'app.error', reason: `unknown op ${job?.op}` }); return; }
    self.postMessage(await fetchFeed(job));
  };
}
