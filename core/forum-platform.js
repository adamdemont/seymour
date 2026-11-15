// Which forum a feed is (8.3.1, 8.6; modules/forums.md, Add): a site Seymour knows by its
// feed's address (Hacker News, Lobsters, Lemmy, PieFed, Mbin, Discourse, Stack Exchange),
// forum software by its feed's address or what the feed says made it (Discourse, phpBB,
// XenForo, NodeBB, Flarum, Invision Community, vBulletin, Vanilla, MyBB, Simple Machines,
// Khoros), or any feed whose items' addresses are mostly threads'. With it: the forum's name
// without "Latest topics", where its feeds usually are, its boards, what Seymour can read
// of it, and Reddit, which Seymour doesn't follow (decision 6). Pure.

/** @returns {URL | null} */
function parse(/** @type {string | null | undefined} */ s) {
  try { const u = new URL(String(s)); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}
const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^www\./, '');
const STACK_EXCHANGE = /(^|\.)(stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net|stackapps\.com)$/;

/** Reddit: not a platform Seymour follows (decision 6). @param {string} address */
export const isReddit = (address) => { const u = parse(address); return Boolean(u && /(^|\.)(reddit\.com|redd\.it)$/.test(hostOf(u))); };

/** The known site a feed's address is, as Seymour names its platform, or null. @param {string} url */
export function siteOf(url) {
  const u = parse(url);
  if (!u) return null;
  const host = hostOf(u);
  const path = u.pathname;
  if (host === 'news.ycombinator.com' || host === 'hnrss.org') return 'Hacker News';
  if (host === 'lobste.rs') return 'Lobsters';
  if (/^\/feeds\/(c|u)\/[\w.@-]+\.xml$/.test(path) || /^\/feeds\/(all|local)\.xml$/.test(path)) return 'Lemmy';
  if (/^\/community\/[\w.@-]+\/feed\/?$/.test(path)) return 'PieFed';
  if (/^\/m\/[\w.@-]+\/rss\/?$/.test(path)) return 'Mbin';
  if (/^\/(latest|posts|top|new)\.rss$/.test(path) || /^\/c\/[\w/-]+\.rss$/.test(path) || /^\/t\/[\w-]+\/\d+\.rss$/.test(path)) return 'Discourse';
  if (STACK_EXCHANGE.test(host) && /^\/feeds\b/.test(path)) return 'Stack Exchange';
  if (host === 'techcommunity.microsoft.com') return 'Khoros';
  return null;
}

const BY_GENERATOR = /** @type {[RegExp, string][]} */ ([
  [/discourse/i, 'Discourse'], [/phpbb/i, 'phpBB'], [/xenforo/i, 'XenForo'], [/nodebb/i, 'NodeBB'], [/flarum/i, 'Flarum'], [/lemmy/i, 'Lemmy'],
  [/invision|ipb\b/i, 'Invision Community'], [/vbulletin/i, 'vBulletin'], [/vanilla/i, 'Vanilla'], [/mybb/i, 'MyBB'], [/simple machines|\bsmf\b/i, 'Simple Machines'], [/lithium|khoros/i, 'Khoros'],
]);
const BY_ADDRESS = /** @type {[RegExp, string][]} */ ([
  [/\/(app\.php\/feed|feed\.php)(\/(topics|news|forum\/\d+|topic\/\d+))?$/i, 'phpBB'],
  [/\/(forums|threads)\/([^/]+\/)?index\.rss$/i, 'XenForo'],
  [/\/(recent|popular|unread)\.rss$|\/category\/\d+\.rss$|\/topic\/\d+\.rss$/i, 'NodeBB'],
  [/\/rss\/(discussions|d\/\d+)/i, 'Flarum'],
  [/\/rss\/\d+-[\w-]+\.xml\/?$/i, 'Invision Community'],
  [/\/external\.php$/i, 'vBulletin'],
  [/\/discussions\/feed\.rss$|\/categories\/[\w-]+\/feed\.rss$/i, 'Vanilla'],
  [/\/syndication\.php$/i, 'MyBB'],
]);
// Addresses that look like a forum thread's, for a forum nobody named.
const THREAD = /\/t\/[\w%-]+\/\d+|\/viewtopic\.php|\/showthread\.php|\/threads\/[\w%.-]+\.\d+|\/topic\/\d+|\/d\/\d+-|\/discussion\/\d+|\/post\/\d+|\/item\?id=\d+|\/questions\/\d+|\/s\/\w{6}\b/;
/** Does an address look like a forum thread's? @param {string | null | undefined} url */
export const looksLikeThread = (url) => Boolean(url) && THREAD.test(String(url));

/**
 * The forum a feed is: its platform by name, or 'Forum' when its items are mostly threads
 * but nothing names the software; null when it isn't a forum's.
 * @param {string} url @param {{ generator?: string | null, namespaces?: string[], items?: { url?: string | null, commentsUrl?: string | null }[] }} feed
 */
export function forumOf(url, feed) {
  const site = siteOf(url);
  if (site) return site;
  if ((feed?.namespaces ?? []).includes('discourse')) return 'Discourse';
  for (const [re, name] of BY_GENERATOR) if (re.test(feed?.generator ?? '')) return name;
  const u = parse(url);
  if (u) {
    if (/[?&]action=\.xml\b/i.test(`${u.pathname}${u.search}`)) return 'Simple Machines';
    for (const [re, name] of BY_ADDRESS) if (re.test(u.pathname)) return name;
  }
  const items = feed?.items ?? [];
  if (items.length < 3) return null;
  const threads = items.filter((i) => looksLikeThread(i.commentsUrl) || looksLikeThread(i.url)).length;
  return threads * 10 >= items.length * 7 ? 'Forum' : null;
}

/** A forum's name without what its feed calls the list: "Self-Hosted Forum - Latest topics" is "Self-Hosted Forum". @param {string} title */
export function forumName(title) {
  const t = String(title ?? '').trim();
  const bare = t.replace(/\s*[-–—|:»]\s*(latest|new|newest|recent|top|active)\s+(topics|posts|threads|discussions|questions)\s*$/i, '')
    .replace(/^(latest|new|recent)\s+(topics|posts|threads)\s+(on|in|at)\s+/i, '');
  return bare || t;
}

/** Where a forum's software publishes its feed of new threads, from any address on the site. @param {string} address */
export function forumFeedGuesses(address) {
  const u = parse(address);
  if (!u) return [];
  const host = hostOf(u);
  if (host === 'news.ycombinator.com') return ['https://news.ycombinator.com/rss'];
  if (host === 'lobste.rs') return ['https://lobste.rs/rss'];
  if (STACK_EXCHANGE.test(host)) return [`${u.origin}/feeds`];
  const community = /^\/c\/([\w.@-]+)\/?$/.exec(u.pathname);
  if (community) return [`${u.origin}/feeds/c/${community[1]}.xml?sort=New`, `${u.origin}/c/${community[1]}.rss`];
  return ['/latest.rss', '/app.php/feed', '/feed.php', '/forums/-/index.rss', '/recent.rss', '/discussions/feed.rss', '/syndication.php', '/index.php?action=.xml;type=rss2', '/external.php?type=RSS2']
    .map((p) => u.origin + p);
}

/** A Discourse forum's boards, from its /categories.json, each with its own feed. @param {any} json @param {string} origin @returns {{ name: string, url: string, threads: number | null }[]} */
export function discourseBoards(json, origin) {
  return (json?.category_list?.categories ?? []).filter((/** @type {any} */ c) => c?.slug && c.id != null && !c.read_restricted).map((/** @type {any} */ c) => ({
    name: String(c.name ?? c.slug), url: `${origin}/c/${c.slug}/${c.id}.rss`, threads: Number.isFinite(c.topic_count) ? c.topic_count : null,
  }));
}

/** What Seymour can read of each platform's threads, for Add and a forum's page (8.3.1). */
export const GIVES = /** @type {Record<string, { whole: boolean, solved: boolean, nested: boolean, search: boolean }>} */ ({
  Discourse: { whole: true, solved: true, nested: false, search: true },
  'Hacker News': { whole: true, solved: false, nested: true, search: true },
  Lobsters: { whole: true, solved: false, nested: true, search: false },
  Lemmy: { whole: true, solved: false, nested: true, search: true },
  PieFed: { whole: true, solved: false, nested: true, search: true },
  'Stack Exchange': { whole: true, solved: true, nested: false, search: true },
});
/** What a platform gives, or what a forum read only from its feed gives. @param {string | null} platform */
export const givesOf = (platform) => GIVES[platform ?? ''] ?? { whole: false, solved: false, nested: false, search: false };

/**
 * Search this forum (8.5): the address that runs the forum's own search, where its
 * platform has one Seymour can read, or null.
 * @param {string | null} platform @param {string} address the forum's feed @param {string} q
 */
export function searchAddress(platform, address, q) {
  const u = parse(address);
  if (!u || !q.trim()) return null;
  const words = encodeURIComponent(q.trim());
  if (platform === 'Discourse') return `${u.origin}/search.json?q=${words}`;
  if (platform === 'Hacker News') return `https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=20&query=${words}`;
  if (platform === 'Lemmy' || platform === 'PieFed') {
    const c = /^\/feeds\/c\/([\w.@-]+)\.xml$/.exec(u.pathname)?.[1] ?? /^\/community\/([\w.@-]+)\/feed/.exec(u.pathname)?.[1];
    return `${u.origin}/api/v3/search?type_=Posts&sort=TopAll&limit=20&q=${words}${c ? `&community_name=${encodeURIComponent(c)}` : ''}`;
  }
  if (platform === 'Stack Exchange') {
    const host = hostOf(u);
    const site = host.endsWith('.stackexchange.com') ? host.replace('.stackexchange.com', '') : host.replace(/\.(com|net)$/, '');
    return `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&pagesize=20&site=${encodeURIComponent(site)}&q=${words}`;
  }
  return null;
}

/**
 * The threads a forum's search found, each with its address (a thread's page reads it whole).
 * @param {string | null} platform @param {any} json @param {string} address the forum's feed
 * @returns {{ title: string, url: string, author: string | null, replies: number | null, at: number | null }[]}
 */
export function searchResults(platform, json, address) {
  const origin = parse(address)?.origin ?? '';
  const ms = (/** @type {unknown} */ v) => { const n = typeof v === 'number' ? v * 1000 : Date.parse(String(v ?? '')); return Number.isFinite(n) && n > 0 ? n : null; };
  if (platform === 'Discourse') {
    return (json?.topics ?? []).filter((/** @type {any} */ x) => x?.id && x.title).map((/** @type {any} */ x) => ({
      title: String(x.title), url: `${origin}/t/${encodeURIComponent(x.slug ?? 'topic')}/${x.id}`, author: null, replies: Number.isFinite(x.posts_count) ? Math.max(0, x.posts_count - 1) : null, at: ms(x.created_at) }));
  }
  if (platform === 'Hacker News') {
    return (json?.hits ?? []).filter((/** @type {any} */ x) => x?.objectID && x.title).map((/** @type {any} */ x) => ({
      title: String(x.title), url: `https://news.ycombinator.com/item?id=${encodeURIComponent(x.objectID)}`, author: x.author ?? null, replies: Number.isFinite(x.num_comments) ? x.num_comments : null, at: ms(x.created_at_i) }));
  }
  if (platform === 'Lemmy' || platform === 'PieFed') {
    return (json?.posts ?? []).filter((/** @type {any} */ v) => v?.post?.id && v.post.name).map((/** @type {any} */ v) => ({
      title: String(v.post.name), url: v.post.ap_id ?? `${origin}/post/${v.post.id}`, author: v.creator?.display_name || v.creator?.name || null, replies: v.counts?.comments ?? null, at: ms(v.post.published) }));
  }
  if (platform === 'Stack Exchange') {
    return (json?.items ?? []).filter((/** @type {any} */ x) => x?.link && x.title).map((/** @type {any} */ x) => ({
      title: String(x.title).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'), url: String(x.link), author: x.owner?.display_name ?? null, replies: x.answer_count ?? null, at: ms(x.creation_date) }));
  }
  return [];
}
