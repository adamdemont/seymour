// The relay's open government data (relay/src/open-data.js), asked from a tool: what came back,
// "not set up" while the service's free key hasn't been added (the tool says so plainly), or failed.

import { useEffect, useState } from 'preact/hooks';
import { library } from '../library.js';

/** @typedef {{ state: 'loading' } | { state: 'ok', body: any } | { state: 'not_set_up' } | { state: 'failed', slow?: boolean }} Asked */

/** One question to the relay, as this device, never with cookies. @param {string} path @param {AbortSignal} [signal] @returns {Promise<Asked>} */
export async function openAsk(path, signal) {
  try {
    const r = await fetch(path, { signal, credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    if (r.status === 503) {
      const b = await r.json().catch(() => null);
      if (b?.error === 'not_set_up') return { state: 'not_set_up' };
    }
    if (!r.ok) return { state: 'failed', slow: r.status === 429 };
    return { state: 'ok', body: await r.json() };
  } catch {
    return { state: 'failed' };
  }
}

/** The answer to a question, asked again when the path changes (null asks nothing). @param {string | null} path */
export function useOpen(path) {
  const [got, setGot] = useState(/** @type {Asked | null} */ (null));
  useEffect(() => {
    setGot(path ? { state: 'loading' } : null);
    if (!path) return;
    const stop = new AbortController();
    openAsk(path, stop.signal).then((a) => { if (!stop.signal.aborted) setGot(a); });
    return () => stop.abort();
  }, [path]);
  return got;
}

/** A saved place's ZIP code and town from commons' places data (by its places key), or null. @param {string} ref @returns {Promise<{ zip: string | null, town: string | null, state: string | null } | null>} */
export async function placeFacts(ref) {
  const a = await openAsk(`/api/svc/places/about?ref=${encodeURIComponent(ref)}`);
  if (a.state !== 'ok' || a.body?.country !== 'US') return null;
  const zip = /^\d{5}$/.test(String(a.body.zip ?? '')) ? String(a.body.zip) : null;
  return { zip, town: a.body.town ?? null, state: a.body.state?.code ?? null };
}
