// Search by name in Podcast Index (3.5.2). With Seymour's key, through the relay's route
// (relay/src/podcast-index.js): the key never reaches the page. With your own key (0.11.2,
// kept encrypted on this device), the device signs each search itself, as Podcast Index
// asks (sha1 of your key, your secret and the time), and asks Podcast Index straight from
// the page where it lets web pages read its answer; where it doesn't, the signature goes
// through the relay, which passes it on for that one search and keeps nothing. Your
// secret never leaves the device either way, and your searches don't count against the
// shared allowance. A failure is logged as the service not answering
// (connection.unavailable), and cleared when it answers again.

import { library } from '../../core/library.js';
import { ownKey, serviceState } from '../../core/services.js';
import { notePaused } from '../../core/relay-config.js';
import { fromPodcastIndex } from './results.js';

const SERVICE = 'Podcast Index';
export const PODCAST_INDEX_API = 'https://api.podcastindex.org/api/1.0/search/byterm';

/** A search that can't be made: switched off, paused, or not set up. */
export class SearchRefused extends Error {
  constructor(/** @type {string} */ code) { super(code); this.name = 'SearchRefused'; this.code = code; }
}

async function sha1(/** @type {string} */ text) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Whether Podcast Index let this page read its answer: asked once a page, then remembered.
let direct = /** @type {boolean | null} */ (null);

/**
 * Your own key's search: straight to Podcast Index, or through the relay with the signature.
 * @param {string} words
 * @param {{ key: string, secret?: string }} own
 */
async function searchOwn(words, own) {
  const date = String(Math.floor(Date.now() / 1000));
  const hash = await sha1(own.key + (own.secret ?? '') + date);
  if (direct !== false) {
    try {
      const r = await fetch(`${PODCAST_INDEX_API}?q=${encodeURIComponent(words)}&max=25`, {
        credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'X-Auth-Key': own.key, 'X-Auth-Date': date, Authorization: hash },
      });
      direct = true;
      return r;
    } catch {
      direct = false; // refused to the page (CORS), or no connection: the relay is the way
    }
  }
  const device = library?.info?.deviceId ?? '';
  return fetch(`/api/svc/podcastIndex/search?q=${encodeURIComponent(words)}`, {
    credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { 'x-seymour-auth-key': own.key, 'x-seymour-auth-date': date, 'x-seymour-auth': hash, ...(device ? { 'x-seymour-device': device } : {}) },
  });
}

export default {
  /** @param {string} words */
  async search(words) {
    const state = await serviceState('podcastIndex');
    if (state !== 'ok') throw new SearchRefused(state);
    const own = await ownKey('podcastIndex');
    const device = library?.info?.deviceId ?? '';
    let r;
    try {
      r = own ? await searchOwn(words, own)
        : await fetch(`/api/svc/podcastIndex/search?q=${encodeURIComponent(words)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {} });
    } catch (e) { r = null; }
    if (!r || !r.ok) {
      /** @type {any} */ const body = r ? await r.clone().json().catch(() => null) : null;
      if (body?.error === 'paused') { notePaused(body); throw new SearchRefused('paused'); }
      if (own && (r?.status === 401 || r?.status === 403)) {
        await library.logProblem('connection.key-rejected', { service: SERVICE, reason: `it answered ${r.status}` }, { about: 'podcastIndex' }).catch(() => {});
        throw new SearchRefused('rejected');
      }
      if (r?.status !== 429) await library.logProblem('connection.unavailable', { service: SERVICE }, { about: 'podcastIndex', detail: r ? `the relay answered ${r.status}` : 'no connection' }).catch(() => {});
      throw new Error(r ? `Podcast Index search answered ${r.status}` : 'no connection');
    }
    library.logClear('connection-ok', { about: 'podcastIndex' }).catch(() => {});
    return fromPodcastIndex(await r.json());
  },
};
