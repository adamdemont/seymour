// Reading a thread's whole conversation from its forum (8.2, 8.3.2; core/forum-threads.js
// says where and how each platform answers), and keeping it on this device: ThreadPosts
// never syncs, each device reads it itself; what you've read of it syncs as RepliesRead.
// Each answer is asked straight from this device where the site lets a page read it, else
// through the relay's single route, as feeds are (workers/fetch.js).

import { t } from '@core/catalog.js';
import { cleanForLibrary } from '@core/clean.js';
import { fromDiscourse, fromAlgolia, fromLobsters, fromLemmy, fromStackExchange, threadAt, MAX_POSTS, PLATFORM_NAME } from '@core/forum-threads.js';
import * as store from '@db/v2/store.js';
import { fetchText } from './checker.js';
import { library } from './library.js';

/** @typedef {import('@core/forum-threads.js').ThreadAt} ThreadAt */
/** @typedef {import('@core/forum-threads.js').Conversation} Conversation */

/** Why a thread couldn't be read, in words its page shows. */
export class ThreadFailed extends Error {
  constructor(/** @type {string} */ reason) { super(reason); this.name = 'ThreadFailed'; }
}

/** A platform's JSON, or null when what was asked for isn't there any more. @param {string} url @param {string} site */
async function ask(url, site) {
  const r = await fetchText({ url });
  if (!r.ok) {
    if (r.status === 404 || r.status === 410) return null;
    throw new ThreadFailed(r.status ? t('frame.thread.answered', { site, status: r.status }) : t('frame.thread.unreachable', { site }));
  }
  try { return JSON.parse(r.text); } catch { throw new ThreadFailed(t('frame.thread.unreadable', { site })); }
}

/**
 * The whole thread, or null when it isn't there any more.
 * @param {ThreadAt} where @returns {Promise<Conversation | null>}
 */
export async function readThread(where) {
  const site = PLATFORM_NAME[where.kind];
  const id = encodeURIComponent(where.id);
  if (where.kind === 'hackerNews') {
    const story = await ask(`https://hn.algolia.com/api/v1/items/${id}`, site);
    return story ? fromAlgolia(story) : null;
  }
  if (where.kind === 'lobsters') {
    const story = await ask(`https://lobste.rs/s/${id}.json`, site);
    return story ? fromLobsters(story) : null;
  }
  if (where.kind === 'stackExchange') {
    const api = `https://api.stackexchange.com/2.3/questions/${id}`;
    const q = await ask(`${api}?site=${encodeURIComponent(where.site ?? '')}&filter=withbody`, site);
    if (!q?.items?.length) return null;
    const answers = await ask(`${api}/answers?site=${encodeURIComponent(where.site ?? '')}&filter=withbody&sort=creation&order=asc&pagesize=100`, site);
    return fromStackExchange(q, answers ?? { items: [] });
  }
  if (where.kind === 'lemmy') {
    const post = await ask(`${where.origin}/api/v3/post?id=${id}`, site);
    if (!post) return null;
    /** @type {any[]} */ const comments = [];
    for (let page = 1; page <= 20 && comments.length < MAX_POSTS; page += 1) {
      const r = await ask(`${where.origin}/api/v3/comment/list?post_id=${id}&sort=Old&type_=All&max_depth=50&limit=50&page=${page}`, site);
      const got = /** @type {any[]} */ (r?.comments ?? []);
      comments.push(...got);
      if (got.length < 50) break;
    }
    return fromLemmy(post, comments, where.origin);
  }
  const topic = await ask(`${where.origin}/t/${id}.json?print=true`, site).catch(() => ask(`${where.origin}/t/${id}.json`, site));
  return topic ? fromDiscourse(topic) : null;
}

/**
 * Reads a thread and keeps what it says: its posts on this device, and its reply count,
 * solution and last activity in the library, so the list and your other devices agree.
 * @param {string} key the thread's item @param {ThreadAt} where @param {{ replies: number, repliesRead: number, readAt: number | null, solved: number, lastActivityAt: number | null }} was what's stored
 */
export async function refreshThread(key, where, was) {
  const c = await readThread(where);
  if (!c) return null;
  const base = where.origin;
  await library.threadPosts([{ item: key, posts: c.posts.map((p, i) => ({
    id: p.id, parent: p.parent, author: p.author, at: p.at, html: cleanForLibrary(p.html, base).html ?? '', likes: p.likes, original: p.original ? 1 : 0, position: i,
  })) }]);
  const same = c.replies === was.replies && Boolean(c.solution) === Boolean(was.solved) && (!c.lastActivityAt || c.lastActivityAt === was.lastActivityAt);
  if (!same) {
    const stored = /** @type {any} */ (await library.query('forums.stored', { key }));
    // Replies you haven't read make it unread again.
    if (stored) await library.change([store.threadCounted(stored, { replies: Math.max(c.replies, 0), solution: c.solution, lastActivityAt: c.lastActivityAt }),
      ...(was.readAt && c.replies > was.repliesRead ? store.markRead(key, null) : [])]);
  }
  return c;
}

const MINUTE = 60_000;
const DAY = 86_400_000;
/** When each thread was last read whole on this device, this session. */
const lastRead = new Map();
/** Notes that a thread was just read whole (its page does this when it opens). @param {string} key */
export const readNow = (key) => { lastRead.set(key, Date.now()); };

/**
 * Keeps the threads you follow current (8.3): each read whole where its platform allows,
 * a busy one every 15 minutes, one quiet for a day every hour, one quiet for a week every
 * six hours; at most ten a round. A thread you don't follow keeps up through its forum's feed.
 * @param {number} [now]
 */
export async function keepThreadsCurrent(now = Date.now()) {
  const rows = /** @type {any[]} */ (await library.query('forums.tracked', {}));
  let n = 0;
  for (const r of rows) {
    if (n >= 10) break;
    const where = threadAt({ url: r.url, commentsUrl: r.commentsUrl }, r.platform);
    if (!where) continue;
    const quiet = now - (r.lastActivityAt ?? 0);
    const every = quiet < DAY ? 15 * MINUTE : quiet < 7 * DAY ? 60 * MINUTE : 6 * 60 * MINUTE;
    if (now - (lastRead.get(r.key) ?? 0) < every) continue;
    lastRead.set(r.key, now);
    n += 1;
    // eslint-disable-next-line no-await-in-loop
    await refreshThread(r.key, where, r).catch((e) => console.warn('Keeping a thread current', e));
  }
  return n;
}
