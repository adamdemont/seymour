// Finding a forum to follow, or one thread to track (8.6; modules/forums.md, Add): from any
// address on the site, its feed of new threads (the one its page names, or where its
// software keeps one), which platform it is, its name, its boards and its latest threads;
// from a thread's address, the thread read whole. By name: Stack Exchange's sites, Lemmy's
// communities, and the sites the name search finds, each looked on for its forum. Reddit,
// and a site with no feed, say why not.

import { completeAddress, feedLinks } from '@core/addresses.js';
import { forumOf, forumName, forumFeedGuesses, discourseBoards, isReddit, looksLikeThread } from '@core/forum-platform.js';
import { threadAt, PLATFORM_NAME } from '@core/forum-threads.js';
import { fetchFeed, fetchPage, fetchText } from './checker.js';
import { readThread } from './thread-reader.js';

/** @typedef {{ name: string, url: string, threads: number | null }} Board */
/** @typedef {{ url: string, feed: any, result: any, platform: string | null, name: string, boards: Board[] }} FoundForum */

const json = async (/** @type {string} */ url) => {
  const r = await fetchText({ url });
  if (!r.ok) return null;
  try { return JSON.parse(r.text); } catch { return null; }
};

/** A feed at an address, or null. @param {string} url */
async function feedAt(url) {
  const r = await fetchFeed({ url, fresh: true });
  return r.ok && r.feed ? { url: r.finalUrl ?? url, feed: r.feed, result: r } : null;
}

/** A forum's boards, where its platform lists them. @param {string | null} platform @param {string} url */
async function boardsOf(platform, url) {
  if (platform !== 'Discourse') return [];
  const origin = new URL(url).origin;
  return discourseBoards(await json(`${origin}/categories.json`), origin);
}

/**
 * The forum at an address, and the thread it is when it's a thread's.
 * @param {string} raw
 * @returns {Promise<{ error: 'invalid' | 'reddit' | 'none' | 'unreachable' | null, forum: FoundForum | null, thread: string | null }>}
 */
export async function findForum(raw) {
  const address = completeAddress(raw);
  if (!address) return { error: 'invalid', forum: null, thread: null };
  if (isReddit(address)) return { error: 'reddit', forum: null, thread: null };
  const thread = threadAt({ url: address }) || looksLikeThread(address) ? address : null;
  let hit = await feedAt(address);
  if (!hit) {
    const page = await fetchPage({ url: address });
    if (!page.ok && !thread) return { error: page.code === 'feed.not-a-feed' ? 'none' : 'unreachable', forum: null, thread: null };
    const base = page.finalUrl ?? address;
    // The feeds its page names that are a forum's first, then where forum software keeps one.
    const named = page.ok && page.html ? feedLinks(page.html, base).map((/** @type {any} */ l) => l.url) : [];
    for (const url of [...named.slice(0, 4), ...forumFeedGuesses(base)]) {
      // eslint-disable-next-line no-await-in-loop
      hit = await feedAt(url);
      if (hit && (forumOf(hit.url, hit.feed) || named.includes(url))) break;
      hit = null;
    }
  }
  if (!hit) return { error: thread ? null : 'none', forum: null, thread };
  const platform = forumOf(hit.url, hit.feed);
  return { error: null, forum: { ...hit, platform, name: forumName(hit.feed.title || new URL(hit.url).hostname), boards: await boardsOf(platform, hit.url).catch(() => []) }, thread };
}

/**
 * One thread from its link, read whole where its platform allows: what to add it with.
 * @param {string} address
 * @returns {Promise<{ url: string, title: string, author: string | null, publishedAt: number | null, html: string | null, forum: string | null,
 *   replies: number, solution: string | null, lastActivityAt: number | null } | null>}
 */
export async function threadToAdd(address) {
  const where = threadAt({ url: address });
  if (!where) return null;
  const c = await readThread(where);
  if (!c || !c.posts.length) return null;
  const first = c.posts[0];
  return { url: address, title: c.title || first.html.replace(/<[^>]+>/g, ' ').trim().slice(0, 90) || address, author: first.author, publishedAt: first.at || null,
    html: first.html || null, forum: where.kind === 'discourse' || where.kind === 'lemmy' ? new URL(where.origin).hostname : PLATFORM_NAME[where.kind],
    replies: c.replies, solution: c.solution, lastActivityAt: c.lastActivityAt };
}

/** @typedef {{ name: string, by: string, url: string, about: string | null, count: number | null }} NamedForum */

/** @type {any[] | null} */ let stackSites = null;

/**
 * Forums by name (8.6): Stack Exchange's sites whose names match, and Lemmy's communities
 * (as lemmy.world knows them), each as the feed to follow.
 * @param {string} words
 * @returns {Promise<NamedForum[]>}
 */
export async function forumsByName(words) {
  const q = words.trim().toLowerCase();
  if (q.length < 2) return [];
  const [sites, lemmy] = await Promise.all([
    stackSites ? Promise.resolve(stackSites) : json('https://api.stackexchange.com/2.3/sites?pagesize=500&filter=default').then((r) => { stackSites = r?.items ?? null; return stackSites; }),
    json(`https://lemmy.world/api/v3/search?type_=Communities&sort=TopAll&limit=8&q=${encodeURIComponent(words.trim())}`),
  ]);
  /** @type {NamedForum[]} */ const out = [];
  for (const s of (sites ?? []).filter((/** @type {any} */ s) => s?.site_type === 'main_site' && (String(s.name).toLowerCase().includes(q) || String(s.audience ?? '').toLowerCase().includes(q))).slice(0, 5)) {
    out.push({ name: String(s.name), by: 'Stack Exchange', url: `${s.site_url}/feeds`, about: s.audience ? String(s.audience) : null, count: null });
  }
  for (const c of (lemmy?.communities ?? []).filter((/** @type {any} */ c) => c?.community?.actor_id && !c.community.deleted && !c.community.removed).slice(0, 6)) {
    const actor = new URL(c.community.actor_id);
    out.push({ name: c.community.title || c.community.name, by: `!${c.community.name}@${actor.host}`, url: `${actor.origin}/feeds/c/${c.community.name}.xml?sort=New`,
      about: null, count: Number(c.counts?.subscribers) || null });
  }
  return out;
}
