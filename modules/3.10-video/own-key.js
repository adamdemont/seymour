// YouTube with your own key (0.11.2): the device asks YouTube's Data API itself, straight
// from the page (YouTube lets web pages read its answers, as its own JavaScript client
// does), with the same questions and answers as the relay's (relay/src/youtube-data.js).
// Your key goes only to YouTube, never to Seymour's server, and its units are your own,
// so the shared allowance and the relay's per-device limit don't apply.

import { YOUTUBE_API, YOUTUBE_QUESTIONS, Refused, refusalOf, reasonIn } from '../../relay/src/youtube-data.js';

const TIMEOUT_MS = 20_000;

/**
 * One of the three questions, with your key. Resolves to the answer; throws a Refused
 * (not_found, over_limit, slow_down, not_configured for a key YouTube refuses, unavailable).
 * @param {'channel' | 'list' | 'videos'} route
 * @param {Record<string, string>} params
 * @param {string} key
 */
export function askWithOwnKey(route, params, key) {
  /** @type {import('../../relay/src/youtube-data.js').Call} */
  const call = async (path, p) => {
    const u = new URL(`${YOUTUBE_API}/${path}`);
    for (const [k, v] of Object.entries(p)) if (v != null) u.searchParams.set(k, String(v));
    u.searchParams.set('key', key);
    let r;
    try {
      r = await fetch(u.href, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Refused('unavailable', 502);
    }
    if (r.ok) {
      try { return await r.json(); } catch { throw new Refused('unavailable', 502); }
    }
    let reason = '';
    try { reason = reasonIn(await r.json()); } catch { /* not JSON: nothing to read */ }
    throw refusalOf(r.status, reason);
  };
  return YOUTUBE_QUESTIONS[route](call, new URLSearchParams(params));
}
