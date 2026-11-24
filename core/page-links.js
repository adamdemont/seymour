// Part of a page as a feed (6.10): a page with no feed often has a list of what's on it (a
// blog's posts, a council's notices, a shop's news). Seymour finds that list, the links
// that sit alike on the page and look like titles, and follows it like a feed: each new
// link arrives in Articles. Pure; app/page-links.js reads the page and keeps what's seen.

import { fingerprint } from './page-watch.js';

/** At most this many links' fingerprints are kept as seen (synced with the source). */
export const SEEN_KEPT = 500;
/** The first look brings at most this many, the newest of the list, as a feed would. */
export const FIRST_TAKEN = 20;
/** A list has at least this many links. */
export const AT_LEAST = 3;

/** Where on a page a link sits that's seldom what you'd follow: menus, footers, sharing, tags. */
const NOISY = /^(nav|footer|aside|menu)(?=[.]|$)|[.\-_](nav|navbar|navigation|menu|breadcrumbs?|pagination|pager|footer|sidebar|share|sharing|social|widgets?|tags?|tagcloud|categories|comments?|skip|toolbar|cookies?)(?=[-_.]|$)/i;

/** @typedef {{ href: string, text: string, path: string, summary?: string | null, when?: string | null }} PageLink as app/page-links.js reads it */
/** @typedef {{ url: string, title: string, summary: string | null, when: number | null }} ListEntry */
/** @typedef {{ path: string, entries: ListEntry[], score: number }} LinkList */

/** A link's address as it's kept: whole, without its #part. @param {string} href */
function whole(href) {
  try {
    const u = new URL(href);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    return u.href;
  } catch { return null; }
}

const words = (/** @type {string} */ s) => s.split(' ').filter(Boolean).length;

/**
 * The lists on a page, the likeliest first: links grouped by where they sit (the same
 * tags and classes above them), three or more that look like titles, menus and footers
 * counted for little.
 * @param {PageLink[]} links
 * @param {string} pageUrl
 * @returns {LinkList[]}
 */
export function linkLists(links, pageUrl) {
  const page = whole(pageUrl);
  let host = '';
  try { host = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch { /* none */ }
  /** @type {Map<string, { path: string, entries: ListEntry[], seen: Set<string> }>} */
  const groups = new Map();
  for (const l of links) {
    const url = whole(l.href);
    if (!url || url === page) continue;
    const title = String(l.text ?? '').replace(/\s+/g, ' ').trim();
    if (title.length < 4) continue;
    let g = groups.get(l.path);
    if (!g) groups.set(l.path, g = { path: l.path, entries: [], seen: new Set() });
    if (g.seen.has(url)) continue;
    g.seen.add(url);
    const when = l.when ? Date.parse(l.when) : NaN;
    const summary = String(l.summary ?? '').replace(/\s+/g, ' ').trim();
    g.entries.push({ url, title: title.slice(0, 300), summary: summary.length >= 20 ? summary.slice(0, 400) : null, when: Number.isNaN(when) ? null : when });
  }
  /** @type {LinkList[]} */
  const lists = [];
  for (const g of groups.values()) {
    if (g.entries.length < AT_LEAST) continue;
    // Titles have words; a list of them scores by how many and how title-like.
    let score = g.entries.reduce((n, e) => n + Math.min(words(e.title), 12), 0);
    if (g.entries.filter((e) => words(e.title) >= 3).length < g.entries.length / 2) score *= 0.3;
    if (g.path.split('>').some((step) => NOISY.test(step))) score *= 0.15;
    const own = g.entries.filter((e) => { try { return new URL(e.url).hostname.replace(/^www\./, '').endsWith(host); } catch { return false; } }).length;
    score *= 0.5 + 0.5 * (own / g.entries.length);
    if (g.entries.some((e) => e.when != null)) score *= 1.5;
    lists.push({ path: g.path, entries: g.entries, score: Math.round(score * 10) / 10 });
  }
  return lists.sort((a, b) => b.score - a.score);
}

/**
 * What's new in a list since the links seen: on the first look, the top of the list (a
 * feed's newest few); after, every link not seen before, in the page's order. What's seen
 * stays seen even when it leaves the page, so a link that comes back isn't new again.
 * @param {string[] | null | undefined} seen
 * @param {ListEntry[]} entries
 * @returns {{ first: boolean, fresh: ListEntry[], seen: string[] }}
 */
export function newInList(seen, entries) {
  const prints = entries.map((e) => fingerprint(e.url));
  const first = !Array.isArray(seen) || !seen.length;
  const before = new Set(first ? [] : seen);
  const fresh = first ? entries.slice(0, FIRST_TAKEN) : entries.filter((e, i) => !before.has(prints[i]));
  return { first, fresh, seen: [...new Set([...prints, ...(first ? [] : seen ?? [])])].slice(0, SEEN_KEPT) };
}

/** A link's id in the library: the same link from the same page is the same article. @param {string} url */
export const entryId = (url) => `link:${fingerprint(url)}`;
