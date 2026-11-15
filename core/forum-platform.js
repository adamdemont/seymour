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
  // Khoros names every feed by its template: no name at all.
  if (/^rss\.livelink\./i.test(t)) return '';
  const bare = t.replace(/\s*[-–—|:»]\s*(latest|new|newest|recent|top|active)\s+(topics|posts|threads|discussions|questions)\s*$/i, '')
    .replace(/^(latest|new|recent)\s+(topics|posts|threads)\s+(on|in|at)\s+/i, '')
    .replace(/^(recent|newest|active|hot|top)\s+(questions|topics|posts|threads)\s*[-–—|:]\s*/i, '');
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
  return ['/latest.rss', '/app.php/feed', '/feed.php', '/forums/-/index.rss', '/recent.rss', '/discussions/feed.rss', '/syndication.php', '/index.php?action=.xml;type=rss2', '/external.php?type=RSS2',
    '/extern.php?action=feed&type=atom']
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

/**
 * The thread a post's address is in (8.3.3): a Discourse post's topic, phpBB's topic,
 * XenForo's thread, Simple Machines', NodeBB's and Flarum's; any other address without the
 * part that names the post. Null for an address that isn't one.
 * @param {string | null | undefined} url
 */
export function threadOfPost(url) {
  const u = parse(url);
  if (!u) return null;
  u.hash = '';
  const p = u.pathname;
  const discourse = /^(\/t\/[^/]+\/\d+)\/\d+\/?$/.exec(p);
  if (discourse) return `${u.origin}${discourse[1]}`;
  if (/\/viewtopic\.php$|\/showthread\.php$/i.test(p) && u.searchParams.get('t')) return `${u.origin}${p}?t=${u.searchParams.get('t')}`;
  const xen = /^(.*\/threads\/[^/]+\.\d+)\/(post-\d+\/?|page-\d+\/?)?$/i.exec(p);
  if (xen) return `${u.origin}${xen[1]}/`;
  const topic = /^(\d+)\.(?:msg)?\d+$/.exec(u.searchParams.get('topic') ?? '');
  if (topic) return `${u.origin}${p}?topic=${topic[1]}.0`;
  const nodebb = /^(\/topic\/\d+\/[^/]+)\/\d+\/?$/.exec(p);
  if (nodebb) return `${u.origin}${nodebb[1]}`;
  const flarum = /^(\/d\/\d+[^/]*)\/\d+\/?$/.exec(p);
  if (flarum) return `${u.origin}${flarum[1]}`;
  return u.href;
}

const REPLY = /^\s*(re|aw|sv|antw)\s*:\s*/i;
/** A post's title as its thread's: "Re: Is a UPS worth it?" is "Is a UPS worth it?". @param {string} title */
export const threadTitle = (title) => String(title ?? '').replace(REPLY, '').trim();

/**
 * A feed of a forum's newest posts, from many threads, grouped back into the threads they're
 * in (8.3.3): each with its title and its posts oldest first. Null when the feed is threads
 * already (no two items in one thread, and none a reply).
 * @param {string} url the feed's @param {{ items: any[] }} feed
 * @returns {{ url: string, title: string, posts: any[] }[] | null}
 */
export function postsByThread(url, feed) {
  const items = feed?.items ?? [];
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const i of items) {
    const at = threadOfPost(i.url ?? i.commentsUrl);
    if (!at) continue;
    if (!groups.has(at)) groups.set(at, []);
    groups.get(at)?.push(i);
  }
  const posts = /\/posts\.rss$/.test(parse(url)?.pathname ?? '');
  const shared = [...groups.values()].some((g) => g.length > 1);
  const replies = items.some((i) => REPLY.test(String(i.name ?? '')));
  if (!posts && !shared && !replies) return null;
  return [...groups.entries()].map(([at, list]) => {
    const sorted = [...list].sort((a, b) => (a.publishedAt || 0) - (b.publishedAt || 0));
    const first = sorted.find((i) => !REPLY.test(String(i.name ?? ''))) ?? sorted[0];
    return { url: at, title: threadTitle(first.name) || threadTitle(sorted[0].name) || at, posts: sorted };
  });
}

/**
 * A forum's whole history, a page at a time (8.3.2), where its platform gives one: the
 * address of the page after `page`, or null.
 *   Discourse  /latest.json?page=N (or a board's /c/<slug>/<id>.json?page=N)
 *   Lemmy      /api/v3/post/list?community_name=…&sort=New, 50 a page
 * @param {string | null} platform @param {string} address the forum's feed @param {number} page
 */
export function historyAddress(platform, address, page) {
  const u = parse(address);
  if (!u) return null;
  if (platform === 'Discourse') {
    const board = /^(\/c\/[\w/-]+)\.rss$/.exec(u.pathname)?.[1];
    return `${u.origin}${board ?? '/latest'}.json?page=${page}`;
  }
  if (platform === 'Lemmy' || platform === 'PieFed') {
    const c = /^\/feeds\/c\/([\w.@-]+)\.xml$/.exec(u.pathname)?.[1] ?? /^\/community\/([\w.@-]+)\/feed/.exec(u.pathname)?.[1];
    return c ? `${u.origin}/api/v3/post/list?community_name=${encodeURIComponent(c)}&sort=New&type_=All&limit=50&page=${page + 1}` : null;
  }
  return null;
}

/**
 * One page of a forum's history as feed items, named the way its feed names them, so the
 * two are one: a Discourse topic's id in its feed is <host>-topic-<id>; a Lemmy post's is
 * its page. With whether there's a page after it.
 * @param {string | null} platform @param {any} json @param {string} address
 * @returns {{ items: any[], more: boolean }}
 */
export function historyItems(platform, json, address) {
  const origin = parse(address)?.origin ?? '';
  const when = (/** @type {unknown} */ v) => { const ms = Date.parse(String(v ?? '')); return Number.isFinite(ms) ? ms : 0; };
  const item = (/** @type {Record<string, any>} */ v) => ({ url: null, author: null, updatedAt: null, summary: null, content: null, image: null, enclosure: null,
    categories: [], startTime: null, endTime: null, allDay: false, location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null, extra: {}, ...v });
  if (platform === 'Discourse') {
    const host = parse(address)?.host ?? '';
    const users = new Map((json?.users ?? []).map((/** @type {any} */ u) => [u.id, u.name || u.username]));
    const items = (json?.topic_list?.topics ?? []).filter((/** @type {any} */ x) => x?.id && x.title && x.visible !== false && !String(x.archetype ?? '').startsWith('private')).map((/** @type {any} */ x) => {
      const url = `${origin}/t/${encodeURIComponent(x.slug ?? 'topic')}/${x.id}`;
      const op = x.posters?.find((/** @type {any} */ p) => /original poster/i.test(p.description ?? ''))?.user_id;
      return item({ externalId: `${host}-topic-${x.id}`, url, commentsUrl: url, name: String(x.title), author: op != null ? users.get(op) ?? null : null,
        publishedAt: when(x.created_at), updatedAt: when(x.last_posted_at) || null, summary: x.excerpt ? `<p>${String(x.excerpt)}</p>` : null,
        extra: { 'slash:comments': String(Math.max(0, (x.posts_count ?? 1) - 1)) } });
    });
    return { items, more: Boolean(items.length && json?.topic_list?.more_topics_url) };
  }
  if (platform === 'Lemmy' || platform === 'PieFed') {
    const items = (json?.posts ?? []).filter((/** @type {any} */ v) => v?.post?.id && !v.post.deleted && !v.post.removed).map((/** @type {any} */ v) => {
      const page = `${origin}/post/${v.post.id}`;
      return item({ externalId: page, url: v.post.url || page, commentsUrl: page, name: String(v.post.name ?? ''), author: v.creator?.display_name || v.creator?.name || null,
        publishedAt: when(v.post.published), extra: { 'slash:comments': String(v.counts?.comments ?? 0) } });
    });
    return { items, more: items.length === 50 };
  }
  return { items: [], more: false };
}

/**
 * Communities found by name (8.6): the big forums a search of Stack Exchange and Lemmy can't
 * know, companies' own and the busiest independent ones, with the words that find each. A
 * Discourse forum's feed is always at /latest.rss, so it's followed at once; any other is
 * looked on when chosen (its page names its feed, or its software keeps one where Seymour
 * looks), so one that has stopped publishing a feed says so rather than failing silently.
 * @type {{ name: string, site: string, feed?: string, platform?: string, words: string[] }[]}
 */
export const COMMUNITIES = [
  { name: 'Microsoft Tech Community', site: 'https://techcommunity.microsoft.com/', feed: 'https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/Community', platform: 'Khoros',
    words: ['microsoft', 'windows', 'office', 'microsoft 365', 'azure', 'teams', 'excel', 'sharepoint', 'intune', 'outlook', 'exchange', 'sql server', 'entra', 'defender', 'onedrive'] },
  ...[
    ['Home Assistant Community', 'https://community.home-assistant.io/', ['home assistant', 'smart home', 'home automation']],
    ['SmartThings Community', 'https://community.smartthings.com/', ['smartthings', 'smart home', 'samsung']],
    ['Obsidian Forum', 'https://forum.obsidian.md/', ['obsidian', 'notes', 'note taking']],
    ['Python Discourse', 'https://discuss.python.org/', ['python', 'programming']],
    ['Rust Users Forum', 'https://users.rust-lang.org/', ['rust', 'programming']],
    ['OpenAI Developer Community', 'https://community.openai.com/', ['openai', 'chatgpt', 'gpt', 'ai']],
    ['Cloudflare Community', 'https://community.cloudflare.com/', ['cloudflare', 'dns', 'web hosting']],
    ['Docker Community Forums', 'https://forums.docker.com/', ['docker', 'containers']],
    ['Pi-hole Discourse', 'https://discourse.pi-hole.net/', ['pi-hole', 'pihole', 'ad blocking', 'dns']],
    ['Plex Forum', 'https://forums.plex.tv/', ['plex', 'media server']],
    ['TrueNAS Community', 'https://forums.truenas.com/', ['truenas', 'nas', 'zfs', 'storage']],
    ['Level1Techs Forum', 'https://forum.level1techs.com/', ['level1techs', 'level1', 'homelab', 'linux', 'pc']],
    ['Ubuntu Discourse', 'https://discourse.ubuntu.com/', ['ubuntu', 'linux']],
    ['Fedora Discussion', 'https://discussion.fedoraproject.org/', ['fedora', 'linux']],
    ['NixOS Discourse', 'https://discourse.nixos.org/', ['nixos', 'nix', 'linux']],
    ['Mozilla Discourse', 'https://discourse.mozilla.org/', ['mozilla', 'firefox', 'thunderbird']],
    ["Let's Encrypt Community", 'https://community.letsencrypt.org/', ["let's encrypt", 'letsencrypt', 'ssl', 'certificates']],
    ['Bitwarden Community', 'https://community.bitwarden.com/', ['bitwarden', 'passwords', 'password manager']],
    ['Blender Artists', 'https://blenderartists.org/', ['blender', '3d', 'animation']],
    ['Godot Forum', 'https://forum.godotengine.org/', ['godot', 'game development', 'gamedev']],
  ].map(([name, site, words]) => ({ name: String(name), site: String(site), feed: `${site}latest.rss`, platform: 'Discourse', words: /** @type {string[]} */ (words) })),
  // Checked to publish a feed, November 2026: followed at once.
  ...[
    ['Kodi Forum', 'https://forum.kodi.tv/', 'https://forum.kodi.tv/syndication.php', 'MyBB', ['kodi', 'media center']],
    ['Proxmox Support Forum', 'https://forum.proxmox.com/', 'https://forum.proxmox.com/forums/-/index.rss', 'XenForo', ['proxmox', 'virtualization', 'homelab']],
    ['Raspberry Pi Forums', 'https://forums.raspberrypi.com/', 'https://forums.raspberrypi.com/app.php/feed', 'phpBB', ['raspberry pi', 'raspberry', 'pi']],
    ['MacRumors Forums', 'https://forums.macrumors.com/', 'https://forums.macrumors.com/forums/-/index.rss', 'XenForo', ['macrumors', 'apple', 'mac', 'iphone', 'ipad']],
    ['Head-Fi', 'https://www.head-fi.org/', 'https://www.head-fi.org/forums/-/index.rss', 'XenForo', ['head-fi', 'headphones', 'audio']],
    ['Arch Linux Forums', 'https://bbs.archlinux.org/', 'https://bbs.archlinux.org/extern.php?action=feed&type=atom', 'FluxBB', ['arch linux', 'arch', 'linux']],
  ].map(([name, site, feed, platform, words]) => ({ name: String(name), site: String(site), feed: String(feed), platform: String(platform), words: /** @type {string[]} */ (words) })),
  // Not checked (they turn automated checks away), so looked on when chosen: one that
  // turns Seymour away too says it can't be reached.
  ...[
    ['Spiceworks Community', 'https://community.spiceworks.com/', ['spiceworks', 'it', 'sysadmin', 'help desk']],
    ['Jellyfin Forum', 'https://forum.jellyfin.org/', ['jellyfin', 'media server']],
    ['ServeTheHome Forums', 'https://forums.servethehome.com/', ['servethehome', 'homelab', 'server', 'servers']],
    ["Tom's Hardware Forum", 'https://forums.tomshardware.com/', ["tom's hardware", 'toms hardware', 'pc', 'hardware', 'pc building']],
    ['Linus Tech Tips Forum', 'https://linustechtips.com/', ['linus tech tips', 'ltt', 'pc', 'pc building']],
    ['XDA Forums', 'https://xdaforums.com/', ['xda', 'android', 'phones']],
    ['Ars Technica OpenForum', 'https://arstechnica.com/civis/', ['ars technica', 'ars']],
    ['Linux Mint Forums', 'https://forums.linuxmint.com/', ['linux mint', 'mint', 'linux']],
    ['Bogleheads', 'https://www.bogleheads.org/forum/', ['bogleheads', 'investing', 'personal finance', 'retirement']],
  ].map(([name, site, words]) => ({ name: String(name), site: String(site), words: /** @type {string[]} */ (words) })),
];

/** The communities a name finds, the closest first, five at most. @param {string} words */
export function communitiesNamed(words) {
  const q = words.trim().toLowerCase();
  if (q.length < 2) return [];
  const score = (/** @type {typeof COMMUNITIES[number]} */ c) => {
    const name = c.name.toLowerCase();
    if (name === q || name.startsWith(`${q} `) || c.words[0] === q) return 3;
    if (name.includes(q)) return 2;
    if (c.words.some((w) => w === q || (q.length >= 4 && w.startsWith(q)) || (w.length >= 4 && q.includes(w)))) return 1;
    return 0;
  };
  return COMMUNITIES.map((c) => ({ c, s: score(c) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5).map((x) => x.c);
}

/**
 * The board a Khoros community's thread is on, from its address (/t5/<board>/…), in words:
 * "windows-11" is "Windows 11". Null for any other address.
 * @param {string | null | undefined} url
 */
export function khorosBoard(url) {
  const m = /^\/t5\/([^/]+)\/[^/]+\/(?:m-p|td-p|ba-p|ta-p|idi-p|qaq-p|ct-p)\//.exec(parse(url)?.pathname ?? '');
  if (!m || m[1] === 's') return null;
  return decodeURIComponent(m[1]).split('-').filter(Boolean).map((w) => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
}
