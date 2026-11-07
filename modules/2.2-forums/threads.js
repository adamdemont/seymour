// A whole thread, read from the site it's on (2.2.6): every message, whom it replies to,
// who wrote it and when, as HTML, in one shape whatever the site. No account and no key.
//   Hacker News  hn.algolia.com/api/v1/items/<id>: the story and its tree of comments
//   Lobsters     lobste.rs/s/<id>.json: the story and its comments, each with its parent
//   Lemmy        <server>/api/v3/post?id= and /api/v3/comment/list, 50 a page, by their
//                path (0.12.34), in Markdown; PieFed answers the same way
//   Discourse    <forum>/t/<id>.json?print=true: up to 1,000 posts, each with the post
//                it replies to
// Each answer is asked straight from this device where the site lets a web page read it,
// else through the relay's single route, as feeds are (core/fetch-text.js).

import { t } from '../../core/catalog.js';
import { fetchText, FetchFailed } from '../../core/fetch-text.js';
import { serviceState } from '../../core/services.js';
import { markdownToHtml } from '../../core/markdown.js';

/** @typedef {{ id: string, parent: string | null, author: string | null, at: number | null, html: string }} Message */
/** @typedef {{ messages: Message[], count: number, at: number }} Thread a thread as read: its messages, oldest first, and when */

const MAX_MESSAGES = 1500;
const MAX_PAGES = 20;
const SERVICE = /** @type {const} */ ({ hackerNews: 'hackerNews', lobsters: 'lobsters', lemmy: 'lemmy', discourse: 'discourse' });
const SITE = /** @type {const} */ ({ hackerNews: 'Hacker News', lobsters: 'Lobsters', lemmy: 'Lemmy', discourse: 'Discourse' });

/** Why a thread couldn't be read, in words the reader shows. */
export class ThreadFailed extends Error {
  constructor(/** @type {string} */ reason) { super(reason); this.name = 'ThreadFailed'; }
}

const when = (/** @type {unknown} */ v) => { const ms = typeof v === 'number' ? v * 1000 : Date.parse(String(v ?? '')); return Number.isFinite(ms) && ms > 0 ? ms : null; };

/** A site's JSON, or null when what was asked for isn't there. */
async function ask(/** @type {string} */ url, /** @type {keyof typeof SERVICE} */ kind) {
  const state = await serviceState(SERVICE[kind]);
  if (state === 'off') throw new ThreadFailed(t('forums.problem.off', { site: SITE[kind] }));
  if (state !== 'ok') throw new ThreadFailed(t('forums.problem.paused', { site: SITE[kind] }));
  let r;
  try {
    r = await fetchText(url, { accept: 'application/json' });
  } catch (e) {
    const status = e instanceof FetchFailed ? e.status : null;
    if (status === 404 || status === 410) return null;
    throw new ThreadFailed(status ? t('forums.problem.answered', { site: SITE[kind], status }) : t('forums.problem.unreachable', { site: SITE[kind] }));
  }
  try { return JSON.parse(r.text); } catch { throw new ThreadFailed(t('forums.problem.unreadable', { site: SITE[kind] })); }
}

/* ------------------------------------------------------------------ each site */

/** Hacker News, through Algolia: the story's tree, depth first. @returns {Message[]} */
export function fromAlgolia(/** @type {any} */ story) {
  /** @type {Message[]} */ const out = [];
  const walk = (/** @type {any} */ node, /** @type {string | null} */ parent) => {
    for (const c of node?.children ?? []) {
      if (out.length >= MAX_MESSAGES) return;
      if (c?.type !== 'comment' || c.id == null) continue;
      if (c.text) out.push({ id: String(c.id), parent, author: c.author ?? null, at: when(c.created_at_i ?? c.created_at), html: String(c.text) });
      walk(c, c.text ? String(c.id) : parent);
    }
  };
  walk(story, null);
  return out;
}

/** Lobsters: its comments, each with its parent. @returns {Message[]} */
export function fromLobsters(/** @type {any} */ story) {
  return (story?.comments ?? []).filter((/** @type {any} */ c) => c?.short_id && !c.is_deleted && !c.is_moderated).slice(0, MAX_MESSAGES).map((/** @type {any} */ c) => ({
    id: String(c.short_id), parent: c.parent_comment ? String(c.parent_comment) : null,
    author: typeof c.commenting_user === 'string' ? c.commenting_user : c.commenting_user?.username ?? null, at: when(c.created_at), html: String(c.comment ?? ''),
  }));
}

/** Lemmy: its comments, each with its parent from its path (0.12.34: 34 replies to 12). @returns {Message[]} */
export function fromLemmy(/** @type {any[]} */ views, /** @type {string} */ origin) {
  return views.filter((v) => v?.comment?.id != null && !v.comment.deleted && !v.comment.removed).map((v) => {
    const path = String(v.comment.path ?? '').split('.');
    const parent = path.length > 2 ? path[path.length - 2] : null;
    return { id: String(v.comment.id), parent, author: v.creator?.display_name || v.creator?.name || null, at: when(v.comment.published), html: markdownToHtml(String(v.comment.content ?? ''), origin) };
  });
}

/** Discourse: its posts after the first, each with the post it replies to. @returns {Message[]} */
export function fromDiscourse(/** @type {any} */ topic) {
  /** @type {any[]} */ const posts = topic?.post_stream?.posts ?? [];
  const byNumber = new Map(posts.map((p) => [p.post_number, String(p.id)]));
  return posts.filter((p) => p.post_number > 1 && p.cooked && !p.hidden && p.post_type === 1).slice(0, MAX_MESSAGES).map((p) => ({
    id: String(p.id), parent: p.reply_to_post_number && p.reply_to_post_number > 1 ? byNumber.get(p.reply_to_post_number) ?? null : null,
    author: p.name || p.username || null, at: when(p.created_at), html: String(p.cooked),
  }));
}

/**
 * The whole thread, or null when it isn't there any more.
 * @param {{ kind: 'hackerNews' | 'lobsters' | 'lemmy' | 'discourse', origin: string, id: string }} where
 * @param {number} [now]
 * @returns {Promise<Thread | null>}
 */
export async function readThread(where, now = Date.now()) {
  /** @type {Message[]} */ let messages;
  if (where.kind === 'hackerNews') {
    const story = await ask(`https://hn.algolia.com/api/v1/items/${encodeURIComponent(where.id)}`, 'hackerNews');
    if (!story) return null;
    messages = fromAlgolia(story);
  } else if (where.kind === 'lobsters') {
    const story = await ask(`https://lobste.rs/s/${encodeURIComponent(where.id)}.json`, 'lobsters');
    if (!story) return null;
    messages = fromLobsters(story);
  } else if (where.kind === 'lemmy') {
    /** @type {any[]} */ const views = [];
    for (let page = 1; page <= MAX_PAGES && views.length < MAX_MESSAGES; page++) {
      const r = await ask(`${where.origin}/api/v3/comment/list?post_id=${encodeURIComponent(where.id)}&sort=Old&type_=All&max_depth=50&limit=50&page=${page}`, 'lemmy');
      if (!r) return page === 1 ? null : { messages: fromLemmy(views, where.origin), count: views.length, at: now };
      const got = /** @type {any[]} */ (r.comments ?? []);
      views.push(...got);
      if (got.length < 50) break;
    }
    messages = fromLemmy(views, where.origin);
  } else {
    const topic = await ask(`${where.origin}/t/${encodeURIComponent(where.id)}.json?print=true`, 'discourse');
    if (!topic) return null;
    messages = fromDiscourse(topic);
  }
  // Oldest first, a reply never before what it answers.
  messages.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return { messages, count: messages.length, at: now };
}
