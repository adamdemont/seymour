// Outside services Seymour pauses for everyone (0.11.3; docs/api-access.md, "Pausing a
// service"). The owner sets PAUSED_SERVICES, a plain variable in Cloudflare's dashboard,
// and every copy of Seymour stops using those services within minutes, with no app
// update: /api/config says which are paused (the app asks again every 10 minutes), and
// the relay's own routes for them answer `paused` at once.
//
//   PAUSED_SERVICES = "youtube=down, podcastIndex=limit until 2026-11-06T08:00Z"
//
// Each entry is a service's id (as /api/config names it), an equals sign and why:
//   down    the service itself isn't working
//   closed  Seymour has stopped using it for now (its terms changed, a key was withdrawn)
//   limit   Seymour's shared allowance is used up; your own key, where the service takes
//           one, still works
// "until" and a time say when it ends by itself; after that time the entry is ignored.
// Anything that doesn't read this way is skipped, so a typo pauses nothing.

export const PAUSE_STATES = ['down', 'closed', 'limit'];

const ID = /^[A-Za-z][\w-]{0,40}$/;

/**
 * The services paused right now, by id.
 * @param {Record<string, unknown>} env
 * @param {number} [now]
 * @returns {Record<string, { state: string, until: number | null }>}
 */
export function pausedServices(env, now = Date.now()) {
  const raw = typeof env?.PAUSED_SERVICES === 'string' ? env.PAUSED_SERVICES : '';
  /** @type {Record<string, { state: string, until: number | null }>} */ const out = {};
  for (const entry of raw.split(/[,;\n]/)) {
    const m = /^\s*([^=\s]+)\s*=\s*(\w+)(?:\s+until\s+(\S+))?\s*$/i.exec(entry);
    if (!m || !ID.test(m[1])) continue;
    const state = m[2].toLowerCase();
    if (!PAUSE_STATES.includes(state)) continue;
    const until = m[3] ? Date.parse(m[3]) : null;
    if (m[3] && !Number.isFinite(until)) continue;
    if (until != null && until <= now) continue;
    out[m[1]] = { state, until };
  }
  return out;
}
