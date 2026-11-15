// A forum thread's whole conversation (modules/forums.md, A thread's page; 8.2, 8.3.2):
// where Seymour can read one, and each platform's answer turned into one shape, the first
// post and its replies, oldest first, each with the post it answers. Pure: the asking is
// app/thread-reader.js. No account and no key.
//   Discourse       <forum>/t/<id>.json?print=true: up to 1,000 posts, each with the post it replies to
//   Hacker News     hn.algolia.com/api/v1/items/<id>: the story and its tree of comments
//   Lobsters        lobste.rs/s/<id>.json: the story and its comments, each with its parent
//   Lemmy, PieFed   <server>/api/v3/post?id= and /api/v3/comment/list, 50 a page, in Markdown
//   Stack Exchange  api.stackexchange.com/2.3/questions/<id> and its answers (no key: a few hundred a day)

import { markdownToHtml } from './markdown.js';

/** @typedef {'discourse' | 'hackerNews' | 'lobsters' | 'lemmy' | 'stackExchange'} ThreadKind */
/** @typedef {{ kind: ThreadKind, origin: string, id: string, site?: string }} ThreadAt where a thread is, and its id there */
/** @typedef {{ id: string, parent: string | null, author: string | null, at: number, html: string, likes: number | null, original: boolean }} Post */
/** @typedef {{ posts: Post[], replies: number, solution: string | null, lastActivityAt: number | null, nested: boolean, title?: string | null }} Conversation */

export const MAX_POSTS = 1500;
/** A quote this long (in characters of text) folds. */
const LONG_QUOTE = 280;
/** The platforms whose replies answer one another in a tree, not in a line. */
export const NESTED = new Set(['hackerNews', 'lobsters', 'lemmy']);
/** Their names, as the thread's page says where it was read. */
export const PLATFORM_NAME = /** @type {Record<ThreadKind, string>} */ ({ discourse: 'Discourse', hackerNews: 'Hacker News', lobsters: 'Lobsters', lemmy: 'Lemmy', stackExchange: 'Stack Exchange' });

/** @returns {URL | null} */
function parse(/** @type {string | null | undefined} */ s) {
  try { const u = new URL(String(s)); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}
const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^www\./, '');

/** A Stack Exchange site's name for its API, from its host, or null. @param {string} host */
export function stackSite(host) {
  const h = host.toLowerCase().replace(/^www\./, '');
  const own = /** @type {Record<string, string>} */ ({ 'stackoverflow.com': 'stackoverflow', 'superuser.com': 'superuser', 'serverfault.com': 'serverfault', 'askubuntu.com': 'askubuntu', 'mathoverflow.net': 'mathoverflow', 'stackapps.com': 'stackapps' });
  if (own[h]) return own[h];
  const m = /^([\w-]+)\.stackexchange\.com$/.exec(h);
  return m && m[1] !== 'api' ? m[1] : null;
}

/**
 * Where a thread can be read whole, from its address or its comments' address, or null.
 * A Discourse topic or a Lemmy post is known by its address's shape; a forum that turns out
 * not to be one is read from its feed instead.
 * @param {{ url?: string | null, commentsUrl?: string | null }} item @param {string | null} [platform] the source's
 * @returns {ThreadAt | null}
 */
export function threadAt(item, platform = null) {
  for (const raw of [item.commentsUrl, item.url]) {
    const u = parse(raw);
    if (!u) continue;
    const host = hostOf(u);
    if (host === 'news.ycombinator.com' && u.pathname === '/item' && /^\d+$/.test(u.searchParams.get('id') ?? '')) return { kind: 'hackerNews', origin: 'https://news.ycombinator.com', id: /** @type {string} */ (u.searchParams.get('id')) };
    const lob = /^\/s\/(\w{6})\b/.exec(u.pathname);
    if (host === 'lobste.rs' && lob) return { kind: 'lobsters', origin: 'https://lobste.rs', id: lob[1] };
    const site = stackSite(host);
    const q = /^\/(?:questions|q)\/(\d+)\b/.exec(u.pathname);
    if (site && q) return { kind: 'stackExchange', origin: u.origin, id: q[1], site };
    const post = /^\/post\/(\d+)\b/.exec(u.pathname);
    if (post && (!platform || platform === 'Lemmy' || platform === 'PieFed')) return { kind: 'lemmy', origin: u.origin, id: post[1] };
    const topic = /^\/t\/[^/]+\/(\d+)(?:\/\d+)?\/?$/.exec(u.pathname) ?? /^\/t\/(\d+)\/?$/.exec(u.pathname);
    if (topic && (!platform || platform === 'Discourse')) return { kind: 'discourse', origin: u.origin, id: topic[1] };
  }
  return null;
}

/** The address of one post on its forum, for Reply on the forum. @param {ThreadAt} where @param {string | null} postId */
export function postUrl(where, postId) {
  const id = encodeURIComponent(postId ?? '');
  switch (where.kind) {
    case 'discourse': return postId ? `${where.origin}/p/${id}` : `${where.origin}/t/${encodeURIComponent(where.id)}`;
    case 'hackerNews': return `https://news.ycombinator.com/item?id=${postId ? id : encodeURIComponent(where.id)}`;
    case 'lobsters': return postId ? `https://lobste.rs/c/${id}` : `https://lobste.rs/s/${encodeURIComponent(where.id)}`;
    case 'lemmy': return postId ? `${where.origin}/comment/${id}` : `${where.origin}/post/${encodeURIComponent(where.id)}`;
    case 'stackExchange': return postId ? `${where.origin}/a/${id}` : `${where.origin}/questions/${encodeURIComponent(where.id)}`;
    default: return where.origin;
  }
}

const when = (/** @type {unknown} */ v) => { const ms = typeof v === 'number' ? v * 1000 : Date.parse(String(v ?? '')); return Number.isFinite(ms) && ms > 0 ? ms : 0; };
const num = (/** @type {unknown} */ v) => (Number.isFinite(Number(v)) && v != null ? Number(v) : null);
const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
/** A title as plain words: Stack Exchange sends its titles with HTML's character references. @param {unknown} s */
export const plainTitle = (s) => (s == null ? null : String(s).replace(/&(#\d+|#x[\da-f]+|amp|lt|gt|quot|apos|#39);/gi, (m, c) => {
  const named = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[c.toLowerCase()];
  if (named) return named;
  const n = c[1].toLowerCase() === 'x' ? Number.parseInt(c.slice(2), 16) : Number.parseInt(c.slice(1), 10);
  return Number.isFinite(n) ? String.fromCodePoint(n) : m;
}).trim() || null);

/** Oldest first, the first post first, and at most MAX_POSTS. @param {Post[]} posts @returns {Post[]} */
function inOrder(posts) {
  const [first, ...rest] = posts;
  rest.sort((a, b) => a.at - b.at);
  return [first, ...rest].filter(Boolean).slice(0, MAX_POSTS);
}

/** @param {Post[]} posts @param {Partial<Conversation>} [more] @returns {Conversation} */
function conversation(posts, more = {}) {
  const list = inOrder(posts);
  const last = list.reduce((m, p) => Math.max(m, p.at), 0);
  return { posts: list, replies: Math.max(0, list.length - 1), solution: null, lastActivityAt: last || null, nested: false, ...more };
}

/** Discourse: the topic's posts, the first one the topic's own. @param {any} topic @returns {Conversation} */
export function fromDiscourse(topic) {
  /** @type {any[]} */ const all = topic?.post_stream?.posts ?? [];
  const byNumber = new Map(all.map((p) => [p.post_number, String(p.id)]));
  const posts = all.filter((p) => p?.id != null && p.cooked && !p.hidden && (p.post_type ?? 1) === 1).map((p) => ({
    id: String(p.id), parent: p.reply_to_post_number && p.reply_to_post_number > 1 ? byNumber.get(p.reply_to_post_number) ?? null : null,
    author: p.name || p.username || null, at: when(p.created_at), html: String(p.cooked),
    likes: num(p.like_count ?? p.actions_summary?.find?.((/** @type {any} */ a) => a.id === 2)?.count), original: p.post_number === 1,
  }));
  const accepted = all.find((p) => p.accepted_answer)?.id ?? (topic?.accepted_answer?.post_number ? byNumber.get(topic.accepted_answer.post_number) : null);
  const total = num(topic?.posts_count);
  return conversation(posts, { solution: accepted != null ? String(accepted) : null, ...(total ? { replies: Math.max(0, total - 1) } : {}), lastActivityAt: when(topic?.last_posted_at) || null,
    title: plainTitle(topic?.title) });
}

/** Hacker News, through Algolia: the story (its text, or its link), then its comments. @param {any} story @returns {Conversation} */
export function fromAlgolia(story) {
  /** @type {Post[]} */ const posts = [];
  const text = story?.text ? String(story.text) : story?.url ? `<p><a href="${esc(String(story.url))}">${esc(String(story.url))}</a></p>` : '';
  posts.push({ id: String(story?.id ?? 'story'), parent: null, author: story?.author ?? null, at: when(story?.created_at_i ?? story?.created_at), html: text, likes: num(story?.points), original: true });
  const walk = (/** @type {any} */ node, /** @type {string | null} */ parent) => {
    for (const c of node?.children ?? []) {
      if (posts.length >= MAX_POSTS) return;
      if (c?.type !== 'comment' || c.id == null) continue;
      if (c.text) posts.push({ id: String(c.id), parent, author: c.author ?? null, at: when(c.created_at_i ?? c.created_at), html: String(c.text), likes: null, original: false });
      walk(c, c.text ? String(c.id) : parent);
    }
  };
  walk(story, null);
  return conversation(posts, { nested: true, title: plainTitle(story?.title) });
}

/** Lobsters: the story, then its comments, each with its parent. @param {any} story @returns {Conversation} */
export function fromLobsters(story) {
  const user = (/** @type {any} */ u) => (typeof u === 'string' ? u : u?.username ?? null);
  const text = story?.description ? String(story.description) : story?.url ? `<p><a href="${esc(String(story.url))}">${esc(String(story.url))}</a></p>` : '';
  /** @type {Post[]} */ const posts = [{ id: String(story?.short_id ?? 'story'), parent: null, author: user(story?.submitter_user), at: when(story?.created_at), html: text, likes: num(story?.score), original: true }];
  for (const c of story?.comments ?? []) {
    if (!c?.short_id || c.is_deleted || c.is_moderated) continue;
    posts.push({ id: String(c.short_id), parent: c.parent_comment ? String(c.parent_comment) : null, author: user(c.commenting_user), at: when(c.created_at), html: String(c.comment ?? ''), likes: num(c.score), original: false });
  }
  return conversation(posts, { nested: true, title: plainTitle(story?.title) });
}

/** Lemmy: the post, then its comments, each with its parent from its path (0.12.34: 34 answers 12). @param {any} post @param {any[]} comments @param {string} origin @returns {Conversation} */
export function fromLemmy(post, comments, origin) {
  const p = post?.post_view ?? post;
  const body = p?.post?.body ? markdownToHtml(String(p.post.body), origin) : '';
  const link = p?.post?.url ? `<p><a href="${esc(String(p.post.url))}">${esc(String(p.post.url))}</a></p>` : '';
  /** @type {Post[]} */ const posts = [{ id: String(p?.post?.id ?? 'post'), parent: null, author: p?.creator?.display_name || p?.creator?.name || null, at: when(p?.post?.published), html: link + body, likes: num(p?.counts?.score), original: true }];
  for (const v of comments) {
    if (v?.comment?.id == null || v.comment.deleted || v.comment.removed) continue;
    const path = String(v.comment.path ?? '').split('.');
    posts.push({ id: String(v.comment.id), parent: path.length > 2 ? path[path.length - 2] : null, author: v.creator?.display_name || v.creator?.name || null,
      at: when(v.comment.published), html: markdownToHtml(String(v.comment.content ?? ''), origin), likes: num(v.counts?.score), original: false });
  }
  return conversation(posts, { nested: true, title: plainTitle(p?.post?.name) });
}

/** Stack Exchange: the question, then its answers; the accepted one is the solution. @param {any} question @param {any} answers @returns {Conversation} */
export function fromStackExchange(question, answers) {
  const q = question?.items?.[0];
  /** @type {Post[]} */ const posts = [{ id: String(q?.question_id ?? 'q'), parent: null, author: q?.owner?.display_name ?? null, at: when(q?.creation_date), html: String(q?.body ?? ''), likes: num(q?.score), original: true }];
  for (const a of answers?.items ?? []) {
    if (a?.answer_id == null) continue;
    posts.push({ id: String(a.answer_id), parent: null, author: a.owner?.display_name ?? null, at: when(a.creation_date), html: String(a.body ?? ''), likes: num(a.score), original: false });
  }
  const accepted = q?.accepted_answer_id ?? (answers?.items ?? []).find((/** @type {any} */ a) => a.is_accepted)?.answer_id;
  return conversation(posts, { solution: accepted != null ? String(accepted) : null, lastActivityAt: when(q?.last_activity_date) || null, title: plainTitle(q?.title) });
}

/**
 * A conversation as a tree, for the platforms whose replies nest: each post with how deep
 * it sits and the replies under it. A reply whose post isn't there any more sits at the top.
 * @param {Post[]} replies oldest first @returns {{ post: Post, depth: number, under: number }[]}
 */
export function tree(replies) {
  const ids = new Set(replies.map((p) => p.id));
  /** @type {Map<string | null, Post[]>} */ const children = new Map();
  for (const p of replies) {
    const parent = p.parent && ids.has(p.parent) && p.parent !== p.id ? p.parent : null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)?.push(p);
  }
  /** @type {{ post: Post, depth: number, under: number }[]} */ const out = [];
  /** @type {Set<string>} */ const placed = new Set();
  const walk = (/** @type {string | null} */ parent, /** @type {number} */ depth) => {
    let n = 0;
    for (const p of children.get(parent) ?? []) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      const at = out.length;
      out.push({ post: p, depth, under: 0 });
      const under = walk(p.id, depth + 1);
      out[at].under = under;
      n += 1 + under;
    }
    return n;
  };
  walk(null, 0);
  for (const p of replies) if (!placed.has(p.id)) out.push({ post: p, depth: 0, under: 0 });
  return out;
}

/**
 * A post's HTML with its long quotes folded behind a Quote toggle: each outermost
 * blockquote with more than a few lines in it (the sanitizer runs after, as for any item).
 * @param {string} html @param {string} label the toggle's words (escaped here)
 */
export function foldQuotes(html, label) {
  if (!html || !/<blockquote/i.test(html)) return html;
  let out = '';
  let depth = 0;
  let from = 0;
  let start = 0;
  for (const m of html.matchAll(/<\/?blockquote\b[^>]*>/gi)) {
    const closing = m[0][1] === '/';
    if (!closing) {
      if (depth === 0) start = /** @type {number} */ (m.index);
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0) {
        const stop = /** @type {number} */ (m.index) + m[0].length;
        const quote = html.slice(start, stop);
        const words = quote.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        out += html.slice(from, start) + (words.length >= LONG_QUOTE ? `<details><summary>${esc(label)}</summary>${quote}</details>` : quote);
        from = stop;
      }
    }
  }
  return out + html.slice(from);
}
