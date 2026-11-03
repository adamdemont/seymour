// Requests to cloud storage (docs/sync.md, "Cloud storage"), ported from spike 2
// (spikes/02-sync/cloud/http.js): each request carries the sign-in's access token, is
// tried again with backoff when the provider is busy or the connection drops, waits as
// long as a rate limit asks, and refreshes a refused token once. Whatever still fails
// becomes the same FolderError the folder on this computer gives (sync/folder.js):
// status 404 for a file that isn't there, 507 for storage that's full, 503 for anything
// worth trying again later. A sign-in that has ended is SignedOut, which the Logs show as
// sync.signed-out with Reconnect.

import { FolderError } from '../folder.js';

/** Seymour's access to the provider has ended: the refresh was refused, or the token still is after one. */
export class SignedOut extends Error {
  /** @param {string} label */
  constructor(label) { super(`Seymour's access to ${label} has ended. Reconnect to keep syncing.`); this.name = 'SignedOut'; this.provider = label; }
}

/** A file that already exists, for a write that asked it not to be replaced (ifAbsent). */
export const conflict = (/** @type {string} */ path) => Object.assign(new Error(`${path} already exists`), { name: 'Conflict' });

/** How long to wait, and how often to try (the tests make the waits instant and record them). */
export const TIMING = {
  /** @type {(ms: number) => Promise<void>} */ sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  base: 500, // the first backoff; each try after doubles it
  retries: 4, // tries after the first, for a busy provider or a dropped connection
  maxWait: 60_000, // a rate limit asking for longer ends this sync; the next one tries again
};

/** Backoff before try number `attempt` (0 for the first retry), with some jitter. */
export const backoff = (/** @type {number} */ attempt) => TIMING.base * 2 ** attempt + Math.random() * TIMING.base * 0.6;

/** Retry-After, in seconds or as a date, as milliseconds to wait; null if it says neither. @param {string | null} value */
export function retryAfter(value) {
  if (!value) return null;
  const s = Number(value);
  if (Number.isFinite(s) && s >= 0) return s * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/**
 * What an answer that isn't ok means, for one provider: 'full' (storage is full), 'retry'
 * (a rate limit spelled as another status, such as Google's 403), 'missing', or null.
 * @typedef {(status: number, text: string) => 'full' | 'retry' | 'missing' | null} Classify
 */
/** @typedef {{ get: (options?: { force?: boolean }) => Promise<string> }} Tokens a valid access token, refreshed when it's about to run out; force: the last one was refused */
/** @typedef {{ auth?: boolean, retries?: number, ok?: number[] }} RequestOptions auth: send the token (upload sessions carry their own); ok: statuses the caller handles */

/**
 * @param {{ label: string, tokens: Tokens, classify?: Classify }} provider
 * @returns {(url: string, init?: RequestInit, options?: RequestOptions) => Promise<Response>}
 */
export function requester({ label, tokens, classify = () => null }) {
  return async function request(url, init = {}, { auth = true, retries = TIMING.retries, ok = [] } = {}) {
    let refreshed = false;
    for (let attempt = 0; ; attempt += 1) {
      const headers = new Headers(init.headers || {});
      if (auth) headers.set('authorization', `Bearer ${await tokens.get({ force: refreshed })}`);
      /** @type {Response} */ let res;
      try {
        res = await fetch(url, { ...init, headers });
      } catch (e) {
        if (attempt >= retries) throw new FolderError(`Couldn't reach ${label}: ${/** @type {any} */ (e)?.message || 'no connection'}`, { status: 503, code: 'network' });
        await TIMING.sleep(backoff(attempt));
        continue;
      }
      if (res.ok || ok.includes(res.status)) return res;
      if (res.status === 401 && auth) {
        await res.body?.cancel().catch(() => {});
        if (refreshed) throw new SignedOut(label); // refused even fresh
        refreshed = true; // refresh it and try once more
        attempt -= 1;
        continue;
      }
      const text = await res.text().catch(() => '');
      const kind = classify(res.status, text);
      const busy = res.status === 429 || (res.status >= 500 && res.status !== 507 && res.status !== 501) || kind === 'retry';
      if (busy) {
        const asked = retryAfter(res.headers.get('retry-after'));
        if (asked !== null && asked > TIMING.maxWait) throw new FolderError(`${label} asked Seymour to wait ${Math.round(asked / 1000)} seconds`, { status: 503, code: 'rate-limited' });
        if (attempt < retries) { await TIMING.sleep(asked ?? backoff(attempt)); continue; }
        throw new FolderError(`${label} is busy (${res.status})`, { status: 503, code: res.status === 429 || kind === 'retry' ? 'rate-limited' : 'busy' });
      }
      throw problem(label, res.status, text, kind);
    }
  };
}

/** The FolderError for an answer that isn't ok. @param {string} label @param {number} status @param {string} text @param {string | null} kind */
export function problem(label, status, text, kind = null) {
  if (kind === 'full' || status === 507) return new FolderError(`${label} is full`, { status: 507, code: 'full' });
  if (kind === 'missing' || status === 404) return new FolderError(`not found in ${label}`, { status: 404 });
  return new FolderError(`${label} answered ${status}${text ? `: ${text.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`, { status: 503, code: String(status) });
}

/** Whether a failed request is worth sending again (a dropped connection, a busy provider). @param {unknown} e */
export const transient = (e) => e instanceof FolderError && e.status === 503;

/* ------------------------------------------------------------------ bytes */

/** @param {Uint8Array[]} pieces */
export function concat(pieces, size = pieces.reduce((n, p) => n + p.length, 0)) {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) { out.set(p, at); at += p.length; }
  return out;
}

/** @typedef {Iterable<Uint8Array> | AsyncIterable<Uint8Array>} Pieces */

/**
 * Cuts pieces of any size into chunks of exactly `size` bytes (the last may be shorter),
 * holding no more than one chunk at a time.
 * @param {Pieces} pieces
 * @param {number} size
 * @returns {AsyncGenerator<Uint8Array>}
 */
export async function* rechunk(pieces, size) {
  /** @type {Uint8Array[]} */ let parts = [];
  let have = 0;
  for await (const p of pieces) {
    parts.push(p);
    have += p.length;
    while (have >= size) {
      const out = new Uint8Array(size);
      let at = 0;
      while (at < size) {
        const part = parts[0];
        const use = Math.min(part.length, size - at);
        out.set(part.subarray(0, use), at);
        at += use;
        if (use === part.length) parts.shift(); else parts[0] = part.subarray(use);
      }
      have -= size;
      yield out;
    }
  }
  if (have) yield concat(parts, have);
  parts = [];
}

/** All the pieces as one array (small files). @param {Pieces} pieces @param {number} size */
export async function gather(pieces, size) {
  /** @type {Uint8Array[]} */ const all = [];
  for await (const p of pieces) all.push(p);
  return concat(all, size);
}

/**
 * Sends a large file to an upload session chunk by chunk, the way Google Drive and
 * OneDrive take them: each chunk names its byte range, the answer says how far the
 * session has got, and after a failure the session is asked how much it holds, so the
 * upload carries on from there instead of starting again. (Spike 2 sent the chunks; this
 * adds carrying on.) A session that has lost what came before this chunk can't carry on:
 * the write fails, and the next sync starts it again.
 * @template T
 * @param {{
 *   label: string, pieces: Pieces, size: number, chunk: number,
 *   send: (bytes: Uint8Array, start: number) => Promise<{ next: number, done?: T }>,
 *   received: () => Promise<{ next: number, done?: T }>,
 * }} upload
 * @returns {Promise<T | undefined>}
 */
export async function sendInChunks({ label, pieces, size, chunk, send, received }) {
  let at = 0;
  for await (const bytes of rechunk(pieces, chunk)) {
    const end = at + bytes.length;
    let from = at;
    let failures = 0;
    while (from < end) {
      /** @type {{ next: number, done?: T }} */ let r;
      try {
        r = await send(bytes.subarray(from - at), from);
      } catch (e) {
        if (!transient(e) || failures >= TIMING.retries) throw e;
        await TIMING.sleep(backoff(failures));
        failures += 1;
        r = await received();
      }
      if (r.done !== undefined) return r.done;
      if (r.next < at || r.next > end) throw new FolderError(`${label} lost part of the upload`, { status: 503, code: 'upload-lost' });
      from = r.next;
    }
    at = end;
  }
  // Everything is sent, but the last answer was lost: ask once more how it ended.
  const r = await received();
  if (r.done !== undefined) return r.done;
  throw new FolderError(`${label} didn't finish the upload`, { status: 503, code: 'upload-unfinished' });
}
