// A social account from Add's box (2.1): a Bluesky handle or profile address, through
// Bluesky's public reader, followed by its DID so the feed outlasts a change of handle;
// a Mastodon handle, @name@server, through WebFinger on the server it names, whose
// answer says where the account's page is (an account's handle can name a different
// server from the one it's on), and so its feed. Other fediverse servers' feeds are tried
// beside Mastodon's, and Add offers whichever loads.

import { handleIn, blueskyFeed, mastodonFeed } from './addresses.js';
import { askJson, BLUESKY } from './api.js';

/** Mastodon's and the others' feed addresses for an account's page. */
function feedsFor(/** @type {string | undefined} */ page, /** @type {string | undefined} */ actor) {
  for (const href of [page, actor]) {
    if (!href) continue;
    let u;
    try { u = new URL(href); } catch { continue; }
    if (u.protocol !== 'https:') continue;
    const path = u.pathname.replace(/\/$/, '');
    if (/^\/@[\w.-]+$/.test(path)) return [`${u.origin}${path}.rss`, `${u.origin}${path}/feed.rss`]; // Mastodon; GoToSocial
    if (/^\/users\/[\w.-]+$/.test(path)) return [`${u.origin}${path}.rss`, `${u.origin}${path}/feed.atom`]; // Mastodon's other address; Pleroma and Akkoma
  }
  return [];
}

/** @returns {Promise<import('../../core/modules.js').FindResult>} */
async function find(/** @type {string} */ text) {
  const h = handleIn(text);
  if (!h) return { error: 'notFound' };
  try {
    if (h.kind === 'bluesky') {
      if (h.handle.startsWith('did:')) return { feeds: [blueskyFeed(h.handle)] };
      const r = await askJson(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(h.handle)}`, { service: 'bluesky', site: 'Bluesky' });
      const did = r?.json?.did;
      return typeof did === 'string' && /^did:(plc|web):/.test(did) ? { feeds: [blueskyFeed(did)] } : { error: 'notFound' };
    }
    const r = await askJson(`https://${h.host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${h.name}@${h.host}`)}`, { service: 'mastodon', site: h.host });
    if (!r) return { error: 'notFound' };
    /** @type {any[]} */ const links = Array.isArray(r.json?.links) ? r.json.links : [];
    const page = links.find((l) => l?.rel === 'http://webfinger.net/rel/profile-page' && typeof l.href === 'string')?.href;
    const actor = links.find((l) => l?.rel === 'self' && /activity\+json|ld\+json/.test(String(l.type ?? '')) && typeof l.href === 'string')?.href;
    const feeds = feedsFor(page, actor);
    return { feeds: feeds.length ? feeds : [mastodonFeed(h.host, h.name)] };
  } catch {
    return { error: 'unavailable' };
  }
}

export default { find };
