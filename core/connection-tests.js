// What Connections' Test asks the core's own services (0.11.1), loaded when it's pressed:
// the cheapest real question for each, timed. A module's services have their own
// (ConnectionPlug.test). Each says ok, off, paused or failed.

import { library } from './library.js';
import { serviceState } from './services.js';
import { oembedFor } from './oembed.js';

/** A small picture on a site that's been there for years, for the image proxy to fetch. */
export const TEST_IMAGE = 'https://www.wikipedia.org/static/apple-touch/wikipedia.png';
/** A video every oEmbed test can ask about: YouTube's first. */
export const TEST_VIDEO = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';

/** @typedef {import('./modules.js').ConnectionResult} ConnectionResult */

/**
 * Times a test that says whether it worked (or what went wrong, as a result's code); a
 * service that's off, paused or not set up isn't asked.
 * @param {string} id
 * @param {() => Promise<boolean | ConnectionResult['code']>} run
 * @returns {Promise<ConnectionResult>}
 */
export async function timed(id, run) {
  const state = await serviceState(id);
  if (state !== 'ok') return { code: state, ms: 0 };
  const t0 = performance.now();
  /** @type {boolean | ConnectionResult['code']} */ let said = false;
  try { said = await run(); } catch { said = false; }
  const ms = Math.round(performance.now() - t0);
  return { code: said === true ? 'ok' : said === false ? 'failed' : said, ms };
}

export const TESTS = {
  // The relay fetches a picture, as it does for every item's image.
  imageProxy: () => timed('imageProxy', async () => {
    const device = library?.info?.deviceId ?? '';
    const r = await fetch(`/api/fetch?url=${encodeURIComponent(TEST_IMAGE)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {}, signal: AbortSignal.timeout(20_000) });
    return r.ok && /^image\//.test(r.headers.get('content-type') ?? '');
  }),
  // YouTube's oEmbed says what a video is called.
  oembed: () => timed('oembed', async () => Boolean((await oembedFor(TEST_VIDEO))?.title)),
};
