// Forum addresses (2.2.3, 2.2.4): the sites Seymour knows by their feeds' addresses, the
// forum software it recognizes by a feed's address or what the feed says made it, and,
// for the sites whose whole threads and history it can read, the platform each feed
// names (core/modules.js, PlatformPlug) and the thread each item is.
//   Hacker News     news.ycombinator.com/rss, hnrss.org/…; a story's thread is item?id=
//   Lobsters        lobste.rs/rss, /newest.rss, /t/<tags>.rss; a story's thread is /s/<id>
//   Lemmy           <server>/feeds/c/<community>.xml; a post is /post/<id>
//   PieFed          <server>/community/<name>/feed; a post is /post/<id>
//   Mbin            <server>/m/<magazine>/rss
//   Discourse       /latest.rss, /posts.rss, /top.rss, /c/<category>.rss, /t/<topic>/<id>.rss; a topic is /t/<slug>/<id>
//   Stack Exchange  stackoverflow.com and the network's sites' /feeds…
//   Microsoft Tech Community, by its site (Khoros underneath)

/** @returns {URL | null} */
function parse(/** @type {string | null | undefined} */ s) {
  try { const u = new URL(String(s)); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}
const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^www\./, '');

const STACK_EXCHANGE = /(^|\.)(stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net|stackapps\.com)$/;

/**
 * The known site a feed's address is, or null.
 * @param {string} url
 * @returns {'hackerNews' | 'lobsters' | 'lemmy' | 'piefed' | 'mbin' | 'discourse' | 'stackExchange' | 'techCommunity' | null}
 */
export function siteOf(url) {
  const u = parse(url);
  if (!u) return null;
  const host = hostOf(u);
  const path = u.pathname;
  if (host === 'news.ycombinator.com' || host === 'hnrss.org') return 'hackerNews';
  if (host === 'lobste.rs') return 'lobsters';
  if (/^\/feeds\/(c|u)\/[\w.@-]+\.xml$/.test(path) || /^\/feeds\/(all|local)\.xml$/.test(path)) return 'lemmy';
  if (/^\/community\/[\w.@-]+\/feed\/?$/.test(path)) return 'piefed';
  if (/^\/m\/[\w.@-]+\/rss\/?$/.test(path)) return 'mbin';
  if (/^\/(latest|posts|top|new)\.rss$/.test(path) || /^\/c\/[\w/-]+\.rss$/.test(path) || /^\/t\/[\w-]+\/\d+\.rss$/.test(path)) return 'discourse';
  if (STACK_EXCHANGE.test(host) && /^\/feeds\b/.test(path)) return 'stackExchange';
  if (host === 'techcommunity.microsoft.com') return 'techCommunity';
  return null;
}

// What a feed says made it, and the feed addresses forum software uses (2.2.4).
const BY_GENERATOR = /** @type {[RegExp, string][]} */ ([
  [/discourse/i, 'discourse'], [/phpbb/i, 'phpbb'], [/xenforo/i, 'xenforo'], [/nodebb/i, 'nodebb'], [/flarum/i, 'flarum'], [/lemmy/i, 'lemmy'],
  [/invision|ipb\b/i, 'invision'], [/vbulletin/i, 'vbulletin'], [/vanilla/i, 'vanilla'], [/mybb/i, 'mybb'], [/simple machines|\bsmf\b/i, 'smf'], [/lithium|khoros/i, 'khoros'],
]);
const BY_ADDRESS = /** @type {[RegExp, string][]} */ ([
  [/\/(app\.php\/feed|feed\.php)(\/(topics|news|forum\/\d+|topic\/\d+))?$/i, 'phpbb'],
  [/\/(forums|threads)\/([^/]+\/)?index\.rss$/i, 'xenforo'],
  [/\/(recent|popular|unread)\.rss$|\/category\/\d+\.rss$|\/topic\/\d+\.rss$/i, 'nodebb'],
  [/\/rss\/(discussions|d\/\d+)/i, 'flarum'],
  [/\/rss\/\d+-[\w-]+\.xml\/?$/i, 'invision'],
  [/\/external\.php$/i, 'vbulletin'],
  [/\/discussions\/feed\.rss$|\/categories\/[\w-]+\/feed\.rss$/i, 'vanilla'],
  [/\/syndication\.php$/i, 'mybb'],
]);

/**
 * The forum software a feed is, from its address and what it says made it, or null.
 * @param {string} url
 * @param {{ generator?: string | null, namespaces?: string[] }} feed
 */
export function softwareOf(url, feed) {
  if ((feed.namespaces ?? []).includes('discourse')) return 'discourse';
  for (const [re, name] of BY_GENERATOR) if (re.test(feed.generator ?? '')) return name;
  const u = parse(url);
  if (u) {
    const tail = `${u.pathname}${u.search}`;
    if (/[?&]action=\.xml\b/i.test(tail)) return 'smf';
    for (const [re, name] of BY_ADDRESS) if (re.test(u.pathname)) return name;
  }
  return null;
}

// Addresses that look like a forum thread, for a forum nobody named.
const THREAD = /\/t\/[\w%-]+\/\d+|\/viewtopic\.php|\/showthread\.php|\/threads\/[\w%.-]+\.\d+|\/topic\/\d+|\/d\/\d+-|\/discussion\/\d+|\/post\/\d+|\/item\?id=\d+|\/questions\/\d+|\/s\/\w{6}\b|\/comments\/\w+/;
/** Does an address look like a forum thread's? */
export const looksLikeThread = (/** @type {string | null} */ url) => !!url && THREAD.test(url);

/* ------------------------------------------------------------------ the platforms whose threads and history Seymour reads */

/**
 * A feed's platform id: the place its threads come from.
 *   Discourse   https://forum.example/c/news/12 (or the site, for /latest.rss)
 *   Lemmy       https://lemmy.example/c/community
 *   HackerNews  the feed's address
 *   Lobsters    the feed's address
 */
export const platformIds = {
  Discourse: (/** @type {string} */ url) => {
    if (siteOf(url) !== 'discourse') return null;
    const u = /** @type {URL} */ (parse(url));
    const c = /^\/c\/([\w/-]+)\.rss$/.exec(u.pathname);
    return c ? `${u.origin}/c/${c[1]}` : u.origin;
  },
  Lemmy: (/** @type {string} */ url) => {
    const site = siteOf(url);
    const u = parse(url);
    if (!u || (site !== 'lemmy' && site !== 'piefed')) return null;
    const m = /^\/feeds\/c\/([\w.@-]+)\.xml$/.exec(u.pathname) ?? /^\/community\/([\w.@-]+)\/feed\/?$/.exec(u.pathname);
    return m ? `${u.origin}/c/${m[1]}` : null;
  },
  HackerNews: (/** @type {string} */ url) => (siteOf(url) === 'hackerNews' ? url : null),
  Lobsters: (/** @type {string} */ url) => (siteOf(url) === 'lobsters' ? url : null),
};

/**
 * The thread an item is, where Seymour can read the whole of it (2.2.6), or null: its
 * kind, the site, and its id there. From the item's address, or its comments' address.
 * @param {{ url?: string | null, commentsUrl?: string | null }} item
 * @param {string | null} platform the feed's (Feeds.Platform)
 * @returns {{ kind: 'hackerNews' | 'lobsters' | 'lemmy' | 'discourse', origin: string, id: string } | null}
 */
export function threadOf(item, platform) {
  for (const raw of [item.commentsUrl, item.url]) {
    const u = parse(raw);
    if (!u) continue;
    const host = hostOf(u);
    if (host === 'news.ycombinator.com' && u.pathname === '/item' && /^\d+$/.test(u.searchParams.get('id') ?? '')) return { kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: /** @type {string} */ (u.searchParams.get('id')) };
    const lob = /^\/s\/(\w{6})\b/.exec(u.pathname);
    if (host === 'lobste.rs' && lob) return { kind: 'lobsters', origin: 'https://lobste.rs', id: lob[1] };
    const post = /^\/post\/(\d+)\b/.exec(u.pathname);
    if (platform === 'Lemmy' && post) return { kind: 'lemmy', origin: u.origin, id: post[1] };
    const topic = /^\/t\/[\w%-]+\/(\d+)\b/.exec(u.pathname) ?? /^\/t\/(\d+)\b/.exec(u.pathname);
    if (platform === 'Discourse' && topic) return { kind: 'discourse', origin: u.origin, id: topic[1] };
  }
  return null;
}
