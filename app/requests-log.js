// The requests log (0.18.2; Settings, Privacy): with it on, every request that leaves this
// device is noted, the address without its query and with anything that looks like a key
// masked (db/logbook.js), and Settings shows the last 100. Off by default. Seymour's own
// files (the app itself) aren't outside requests and aren't noted.

import { library } from './library.js';
import { pref } from './prefs.js';

const on = () => pref('privacy.requestsLog') === true;

/** What a request was for, from where it went. @param {URL} u */
function purposeOf(u) {
  const p = u.pathname;
  if (u.origin === location.origin && p.startsWith('/api/fetch')) return 'Page';
  if (u.origin === location.origin && (p.startsWith('/api/sync') || p.startsWith('/api/oauth'))) return 'Sync';
  return 'Lookup';
}

/**
 * Notes one request, when the log is on.
 * @param {{ url: string, purpose: string, via: string, status?: number | null, failure?: string | null, ms: number, bytes?: number | null }} r
 */
export function noteRequest(r) {
  if (!on() || !library) return;
  library.logRequest({ ...r, keep: true }).catch(() => {});
}

/** For a request the relay made on your behalf: the address it went to, not the relay's. @param {string} path @param {string} url */
const asked = (path, url) => {
  try { return path.startsWith('/api/fetch') ? new URL(url).href : null; } catch { return null; }
};

/** Watches the page's own requests (the fetch worker's are noted by app/checker.js). */
export function startRequestsLog() {
  const real = globalThis.fetch;
  if (typeof real !== 'function') return;
  globalThis.fetch = async function seymourFetch(input, init) {
    if (!on()) return real(input, init);
    let u;
    try { u = new URL(input instanceof Request ? input.url : String(input), location.href); } catch { return real(input, init); }
    // The app's own files aren't outside requests.
    if (u.origin === location.origin && !u.pathname.startsWith('/api/')) return real(input, init);
    const t0 = performance.now();
    const target = asked(u.pathname, u.searchParams.get('url') ?? '') ?? u.href;
    try {
      const r = await real(input, init);
      noteRequest({ url: target, purpose: purposeOf(u), via: u.origin === location.origin ? 'Relay' : 'Direct', status: r.status, ms: performance.now() - t0, bytes: Number(r.headers.get('content-length')) || null });
      return r;
    } catch (e) {
      noteRequest({ url: target, purpose: purposeOf(u), via: u.origin === location.origin ? 'Relay' : 'Direct', failure: String(/** @type {any} */ (e)?.message ?? e).slice(0, 200), ms: performance.now() - t0 });
      throw e;
    }
  };
}
