// Social addresses (2.1): the feeds Bluesky, Mastodon and Micro.blog give an account,
// the platform each names (core/modules.js, PlatformPlug), and the handles Add's box
// recognizes (FinderPlug).
//   Bluesky     bsky.app/profile/<handle or DID>/rss
//   Mastodon    <server>/@<name>.rss, /users/<name>.rss, /@<name>/with_replies.rss; also
//               servers that speak its language (GoToSocial's /@<name>/feed.rss)
//   Micro.blog  micro.blog/<name>/feed.xml or .json, <name>.micro.blog/feed.xml or .json
// Handles: @name@server (Mastodon and the rest of the fediverse), @name.bsky.social and
// @your.domain (Bluesky), and a bsky.app profile's address.

const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^www\./, '');

/** @returns {URL | null} */
function parse(/** @type {string} */ url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}

const ACTOR = /^(did:(plc|web):[a-z0-9.:%-]+|[a-z0-9-]+(\.[a-z0-9-]+)+)$/i;

/** A Bluesky profile feed's account (its handle or DID), or null. */
export function blueskyActorOf(/** @type {string} */ url) {
  const u = parse(url);
  if (!u || hostOf(u) !== 'bsky.app') return null;
  const m = /^\/profile\/([^/]+)\/rss\/?$/.exec(u.pathname);
  const actor = m ? decodeURIComponent(m[1]) : '';
  return ACTOR.test(actor) ? actor.toLowerCase() : null;
}

/** A Mastodon account's feed: its server and name, or null. */
export function mastodonAccountOf(/** @type {string} */ url) {
  const u = parse(url);
  if (!u) return null;
  const m = /^\/(?:@([\w.-]+)(?:\.rss|\/with_replies\.rss|\/feed\.rss)|users\/([\w.-]+)\.rss)$/.exec(u.pathname);
  const name = m ? m[1] ?? m[2] : null;
  return name ? { host: hostOf(u), name } : null;
}

/** A Micro.blog account's feed, or null. */
export function microblogOf(/** @type {string} */ url) {
  const u = parse(url);
  if (!u) return null;
  const host = hostOf(u);
  if (host === 'micro.blog') { const m = /^\/([\w-]+)\/(?:feed\.(?:xml|json)|rss)$/.exec(u.pathname); return m ? m[1] : null; }
  const sub = /^([\w-]+)\.micro\.blog$/.exec(host);
  return sub && /^\/(?:feed\.(?:xml|json)|rss)$/.test(u.pathname) ? sub[1] : null;
}

// A handle or DID as it goes in an address: its colons as they are, as Bluesky writes them.
const inPath = (/** @type {string} */ actor) => String(actor).replace(/[^\w.:%-]/g, encodeURIComponent);

/** The feed of a Bluesky account. */
export const blueskyFeed = (/** @type {string} */ actor) => `https://bsky.app/profile/${inPath(actor)}/rss`;

/** A Bluesky post's page. */
export const blueskyPostUrl = (/** @type {string} */ actor, /** @type {string} */ uri) => `https://bsky.app/profile/${inPath(actor)}/post/${uri.split('/').pop()}`;

/** The feed of a Mastodon account. */
export const mastodonFeed = (/** @type {string} */ host, /** @type {string} */ name) => `https://${host}/@${name}.rss`;

/** Bluesky's platform id for a feed: the account's handle or DID. */
export const blueskyPlatformId = blueskyActorOf;

/** Mastodon's platform id for a feed: server/name. */
export function mastodonPlatformId(/** @type {string} */ url) {
  const a = mastodonAccountOf(url);
  return a ? `${a.host}/${a.name}` : null;
}

/** A Mastodon platform id's server and name. */
export function splitMastodon(/** @type {string} */ id) {
  const i = id.indexOf('/');
  return { host: id.slice(0, i), name: id.slice(i + 1) };
}

// The last parts of a domain a Bluesky handle of your own most often ends in, so a
// YouTube @handle with a dot in it isn't taken for one.
const HANDLE_ENDS = /\.(com|net|org|social|team|app|dev|io|xyz|me|co|blog|page|site|online|tech|art|uk|us|ca|au|de|fr|nl|eu|info|bsky\.social)$/i;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/**
 * What Add's box holds, if it's a social handle or a Bluesky profile's address.
 * @param {string} text
 * @returns {{ kind: 'mastodon', name: string, host: string } | { kind: 'bluesky', handle: string } | null}
 */
export function handleIn(text) {
  const s = String(text ?? '').trim();
  const fedi = /^@?([\w.-]{1,64})@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(s);
  if (fedi) return { kind: 'mastodon', name: fedi[1], host: fedi[2].toLowerCase() };
  const at = /^@(.+)$/.exec(s);
  if (at && DOMAIN.test(at[1]) && HANDLE_ENDS.test(at[1])) return { kind: 'bluesky', handle: at[1].toLowerCase() };
  if (DOMAIN.test(s) && /\.bsky\.social$/i.test(s)) return { kind: 'bluesky', handle: s.toLowerCase() };
  const u = parse(s);
  if (u && hostOf(u) === 'bsky.app') {
    const m = /^\/profile\/([^/]+)\/?$/.exec(u.pathname);
    const actor = m ? decodeURIComponent(m[1]) : '';
    if (ACTOR.test(actor)) return { kind: 'bluesky', handle: actor.toLowerCase() };
  }
  return null;
}
