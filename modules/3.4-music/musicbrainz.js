// Asking MusicBrainz (3.4): its web service answers web pages directly, one question a
// second from each address, and refuses more with 503. Every question Music asks goes
// through here, a second apart, and one refused is asked once more after a pause.

import { fetchText } from '../../core/fetch-text.js';
import { SITE } from './addresses.js';

export { SITE };
const API = `${SITE}/ws/2`;
export const GAP_MS = { value: 1100 };

let last = 0;
let queue = Promise.resolve();

/** Waits its turn: at least GAP_MS after the last question. */
function turn() {
  const mine = queue.then(async () => {
    const wait = last + GAP_MS.value - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
  });
  queue = mine.catch(() => {});
  return mine;
}

/**
 * One question to the web service, as JSON (path and query after /ws/2/, without fmt).
 * @param {string} path
 * @returns {Promise<any>}
 */
export async function ask(path) {
  const url = `${API}/${path}${path.includes('?') ? '&' : '?'}fmt=json`;
  for (let attempt = 0; ; attempt++) {
    await turn();
    try {
      return JSON.parse((await fetchText(url, { accept: 'application/json' })).text);
    } catch (e) {
      if (/** @type {any} */ (e)?.status === 503 && attempt === 0) { last = Date.now() + GAP_MS.value; continue; }
      throw e;
    }
  }
}

/** Words for a search, with what the search language treats as its own written plainly. */
export const query = (/** @type {string} */ words) => words.trim().replace(/([+\-!(){}[\]^"~*?:\\/]|&&|\|\|)/g, '\\$1');

/** An artist credit as a line: "Simon & Garfunkel", "Jay-Z feat. Alicia Keys". */
export const creditOf = (/** @type {any} */ credit) => (Array.isArray(credit) ? credit.map((c) => `${c?.name ?? c?.artist?.name ?? ''}${c?.joinphrase ?? ''}`).join('').trim() || null : null);

/** A full date (YYYY-MM-DD) as the start of that day, as all-day dates are kept; null for a year or month alone. */
export function dayMs(/** @type {unknown} */ date) {
  const m = String(date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}

/** An album's cover, or a song's (its first release's), at the Cover Art Archive: 250 pixels. */
export const coverOf = (/** @type {'release-group' | 'release'} */ kind, /** @type {string} */ id) => `https://coverartarchive.org/${kind}/${id}/front-250`;
