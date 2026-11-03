// What Seymour's relay says it can do (GET /api/config): the public sign-in ids, and which
// keyed services are ready (docs/api-access.md). Asked once per page; an answer that
// doesn't come (offline, a preview without secrets) reads as nothing ready.

/** @type {Promise<Record<string, any>> | null} */
let asked = null;

/** @returns {Promise<Record<string, any>>} */
export function relayConfig() {
  asked ??= fetch('/api/config', { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((c) => (c && typeof c === 'object' ? c : {}));
  return asked;
}

/** Whether a keyed service (podcastIndex...) is set up on the relay. */
export const serviceReady = async (/** @type {string} */ service) => Boolean((await relayConfig())[service]?.ready);
