// The relay's open government data (relay/src/open-data.js), asked from a tool: what came back,
// "not set up" while the service's free key hasn't been added (the tool says so plainly), or failed.

import { useEffect, useState } from 'preact/hooks';
import { library } from '../library.js';
import { priceTrend } from './tool-math.js';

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

/** A saved place's ZIP code, town, county and state from commons' places data (by its places key), or null. @param {string} ref @returns {Promise<{ zip: string | null, town: string | null, county: string | null, state: string | null } | null>} */
export async function placeFacts(ref) {
  const a = await openAsk(`/api/svc/places/about?ref=${encodeURIComponent(ref)}`);
  if (a.state !== 'ok' || a.body?.country !== 'US') return null;
  const zip = /^\d{5}$/.test(String(a.body.zip ?? '')) ? String(a.body.zip) : null;
  return { zip, town: a.body.town ?? null, county: typeof a.body.county === 'string' && a.body.county ? a.body.county : null, state: a.body.state?.code ?? null };
}

/**
 * How home prices moved in a ZIP code (FHFA's annual ZIP code index, shipped as static files in
 * app/public/data/hpi): null when FHFA reports none there, 'failed' when the file couldn't be read.
 * @param {string} zip @returns {Promise<ReturnType<typeof priceTrend> | 'failed'>}
 */
export async function homePrices(zip) {
  if (!/^\d{5}$/.test(zip)) return null;
  try {
    const r = await fetch(`/data/hpi/${zip.slice(0, 3)}.json`);
    // A ZIP code area FHFA doesn't cover has no file, and the site answers with its page instead.
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const d = await r.json();
    const v = d?.zips?.[zip];
    return Array.isArray(v) ? priceTrend(v, Number(d.start)) : null;
  } catch {
    return 'failed';
  }
}
