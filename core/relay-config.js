// What Seymour's relay says it can do (GET /api/config): the public sign-in ids, which
// keyed services are ready (docs/api-access.md), and which services are paused for
// everyone (0.11.3). Asked when the page opens, again every 10 minutes while it's in front,
// and at once when a relay route answers that its service is paused, so a pause reaches
// every copy of Seymour within minutes and with no update. An answer that doesn't come
// (offline, a preview without secrets) keeps what was known, or reads as nothing ready.

import { signal } from '@preact/signals';

/** Asked again after this long, while the page is in front. */
export const ASK_EVERY_MS = 10 * 60_000;

/** The relay's latest answer, for the screens that show what's ready or paused. */
export const relayInfo = signal(/** @type {Record<string, any>} */ ({}));

/** @type {Promise<Record<string, any>> | null} */
let asked = null;
let askedAt = 0;

async function ask() {
  askedAt = Date.now();
  const c = await fetch('/api/config', { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (c && typeof c === 'object') relayInfo.value = c;
  return relayInfo.value;
}

/** @returns {Promise<Record<string, any>>} */
export function relayConfig() {
  asked ??= ask();
  return asked;
}

/** Asks the relay again now (Connections' Test, a route that said paused). */
export function refreshRelayConfig() {
  asked = ask();
  return asked;
}

/** Whether a keyed service (podcastIndex...) is set up on the relay. */
export const serviceReady = async (/** @type {string} */ service) => { await relayConfig(); return Boolean(relayInfo.value[service]?.ready); };

/**
 * A relay route answered that its service is paused: shown at once, before /api/config
 * is asked again.
 * @param {{ service?: unknown, state?: unknown, until?: unknown }} body
 */
export function notePaused(body) {
  if (typeof body?.service !== 'string' || typeof body.state !== 'string') return;
  const paused = { ...(relayInfo.value.paused ?? {}), [body.service]: { state: body.state, until: typeof body.until === 'number' ? body.until : null } };
  relayInfo.value = { ...relayInfo.value, paused };
  if (Date.now() - askedAt > 30_000) refreshRelayConfig();
}

let watching = false;

/** Keeps the answer fresh while the page is open: every 10 minutes in front, and on coming back after a while. */
export function watchRelayConfig() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  relayConfig();
  setInterval(() => { if (document.visibilityState === 'visible') refreshRelayConfig(); }, ASK_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - askedAt > 60_000) refreshRelayConfig();
  });
}
