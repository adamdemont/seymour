// A small file from another site, read in the page: an episode's transcript or chapters,
// a directory's search results. Straight from the site when it lets web pages read it
// (CORS), otherwise through the relay's single route (`POST /api/fetch`, the address in
// the body), the way feeds are fetched (workers/fetch.js). No cookies, no referrer.

import { library } from './library.js';

const TIMEOUT_MS = 20_000;
const MAX_BYTES = 4 * 1024 * 1024;

export class FetchFailed extends Error {
  constructor(/** @type {string} */ message, /** @type {number | null} */ status = null) { super(message); this.name = 'FetchFailed'; this.status = status; }
}

/**
 * @param {string} url
 * @param {{ accept?: string, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ text: string, contentType: string, via: 'Direct' | 'Relay' }>}
 */
export async function fetchText(url, { accept = '*/*', signal } = {}) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const both = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let r;
  let via = /** @type {'Direct' | 'Relay'} */ ('Direct');
  try {
    r = await fetch(url, { headers: { accept }, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: both });
  } catch (e) {
    if (both.aborted) throw new FetchFailed('no answer in time');
    via = 'Relay';
    const device = library?.info?.deviceId ?? '';
    r = await fetch('/api/fetch', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: both,
      headers: { 'content-type': 'application/json', accept, ...(device ? { 'x-seymour-device': device } : {}) },
      body: JSON.stringify({ url }),
    }).catch(() => { throw new FetchFailed(both.aborted ? 'no answer in time' : 'no connection'); });
  }
  const status = Number(r.headers.get('x-seymour-status') ?? r.status);
  if (status < 200 || status >= 300) throw new FetchFailed(`the site answered ${status}`, status);
  const size = Number(r.headers.get('content-length'));
  if (size > MAX_BYTES) throw new FetchFailed('the file is too large');
  const text = await r.text();
  return { text: text.slice(0, MAX_BYTES), contentType: r.headers.get('content-type') ?? '', via };
}
