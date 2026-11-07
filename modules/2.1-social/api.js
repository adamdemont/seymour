// Asking Bluesky and Mastodon servers (2.1.1), straight from this device, as each lets web
// pages read its answers, or through the relay's single route when one doesn't, as feeds
// are (core/fetch-text.js). No account and no key: only what anyone may read. Each is
// switched on or off in Connections.
//   Bluesky   public.api.bsky.app, Bluesky's own public reader
//   Mastodon  the server of each account you follow, and WebFinger on the server a
//             handle names, to find an account from Add

import { t } from '../../core/catalog.js';
import { fetchText, FetchFailed } from '../../core/fetch-text.js';
import { serviceState } from '../../core/services.js';

export const BLUESKY = 'https://public.api.bsky.app/xrpc';

/** Why a server couldn't be asked, in words the older-items problem shows (feed.older-items-stopped). */
export class AskFailed extends Error {
  constructor(/** @type {string} */ reason, /** @type {number | null} */ status = null) { super(reason); this.name = 'AskFailed'; this.reason = reason; this.status = status; }
}

/** Throws unless Seymour may use the service now (Connections' switch, a pause everywhere). */
export async function mayAsk(/** @type {'bluesky' | 'mastodon'} */ id, /** @type {string} */ site) {
  const state = await serviceState(id);
  if (state === 'off') throw new AskFailed(t('social.problem.off', { site }));
  if (state !== 'ok') throw new AskFailed(t('social.problem.paused', { site }));
}

/**
 * A server's JSON. Null when what was asked for isn't there.
 * @param {string} url
 * @param {{ service: 'bluesky' | 'mastodon', site: string }} who
 * @returns {Promise<{ json: any, via: 'Direct' | 'Relay' } | null>}
 */
export async function askJson(url, { service, site }) {
  await mayAsk(service, site);
  let r;
  try {
    r = await fetchText(url, { accept: 'application/json' });
  } catch (e) {
    const status = e instanceof FetchFailed ? e.status : null;
    if (status === 404 || status === 410) return null;
    if (status === 400 && service === 'bluesky') return null; // Bluesky's answer for an account that isn't there
    if (status === 401 || status === 403) throw new AskFailed(t('social.problem.signIn', { site }), status);
    throw new AskFailed(status ? t('social.problem.answered', { site, status }) : t('social.problem.unreachable', { site }), status);
  }
  try { return { json: JSON.parse(r.text), via: r.via }; } catch { throw new AskFailed(t('social.problem.unreadable', { site })); }
}
