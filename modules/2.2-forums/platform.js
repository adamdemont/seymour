// A forum's whole history (2.2.5; core/modules.js, PlatformPart), a page at a time for the
// core's older-items runner, as the forum's feed names its items, so the two are one:
//   Discourse  /latest.json or /c/<category>.json, ?page=N; a topic's id in its feed is <site>-topic-<id>
//   Lemmy      /api/v3/post/list?community_name=…&sort=New, 50 a page; a post's is its page, /post/<id>
// Hacker News's and Lobsters' feeds are their front pages, which have no history to read;
// their parts read nothing.

import { fetchText, FetchFailed } from '../../core/fetch-text.js';
import { serviceState } from '../../core/services.js';
import { t } from '../../core/catalog.js';
import { markdownToHtml } from '../../core/markdown.js';

/** @typedef {import('../../core/feed-parse.js').ParsedItem} ParsedItem */

/** Why history couldn't be read, in words the older-items problem shows. */
export class AskFailed extends Error {
  constructor(/** @type {string} */ reason) { super(reason); this.name = 'AskFailed'; this.reason = reason; }
}

async function ask(/** @type {string} */ url, /** @type {'discourse' | 'lemmy'} */ service, /** @type {string} */ site) {
  const state = await serviceState(service);
  if (state === 'off') throw new AskFailed(t('forums.problem.off', { site }));
  if (state !== 'ok') throw new AskFailed(t('forums.problem.paused', { site }));
  try {
    return JSON.parse((await fetchText(url, { accept: 'application/json' })).text);
  } catch (e) {
    const status = e instanceof FetchFailed ? e.status : null;
    if (status === 404 || status === 410) return null;
    throw new AskFailed(status ? t('forums.problem.answered', { site, status }) : t('forums.problem.unreachable', { site }));
  }
}

const when = (/** @type {unknown} */ v) => { const ms = Date.parse(String(v ?? '')); return Number.isFinite(ms) ? ms : 0; };
/** @returns {ParsedItem} */
const item = (/** @type {Partial<ParsedItem>} */ v) => ({
  externalId: '', url: null, name: '', author: null, publishedAt: 0, updatedAt: null, summary: null, content: null, image: null, enclosure: null,
  categories: [], startTime: null, endTime: null, allDay: false, location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null, extra: {}, ...v,
});

/** A Discourse topic list's topics as the forum's feed names them. @returns {ParsedItem[]} */
export function discourseTopics(/** @type {any} */ list, /** @type {string} */ origin) {
  const host = new URL(origin).host;
  /** @type {Map<number, string>} */ const users = new Map((list?.users ?? []).map((/** @type {any} */ u) => [u.id, u.name || u.username]));
  return (list?.topic_list?.topics ?? []).filter((/** @type {any} */ x) => x?.id && x.title && x.visible !== false && !x.archetype?.startsWith?.('private')).map((/** @type {any} */ x) => {
    const url = `${origin}/t/${encodeURIComponent(x.slug ?? 'topic')}/${x.id}`;
    const op = x.posters?.find((/** @type {any} */ p) => /original poster/i.test(p.description ?? ''))?.user_id;
    return item({ externalId: `${host}-topic-${x.id}`, url, commentsUrl: url, name: String(x.title), author: op ? users.get(op) ?? null : null, publishedAt: when(x.created_at), summary: x.excerpt ? `<p>${String(x.excerpt)}</p>` : null });
  });
}

/** A Lemmy post list's posts as the community's feed names them. @returns {ParsedItem[]} */
export function lemmyPosts(/** @type {any} */ list, /** @type {string} */ origin) {
  return (list?.posts ?? []).filter((/** @type {any} */ v) => v?.post?.id && !v.post.deleted && !v.post.removed).map((/** @type {any} */ v) => {
    const page = `${origin}/post/${v.post.id}`;
    return item({ externalId: page, url: v.post.url || page, commentsUrl: page, name: String(v.post.name ?? ''), author: v.creator?.display_name || v.creator?.name || null, publishedAt: when(v.post.published), content: v.post.body ? markdownToHtml(String(v.post.body), origin) : null, image: v.post.thumbnail_url ?? null });
  });
}

/** @type {import('../../core/modules.js').PlatformPart} */
export const Discourse = {
  async older(id, cursor) {
    const page = Number(cursor ?? 0) || 0;
    const origin = new URL(id).origin;
    const list = await ask(`${id === origin ? `${origin}/latest` : id}.json?page=${page}`, 'discourse', new URL(id).host);
    const items = list ? discourseTopics(list, origin) : [];
    return { items, next: items.length && list?.topic_list?.more_topics_url ? String(page + 1) : null };
  },
};

/** @type {import('../../core/modules.js').PlatformPart} */
export const Lemmy = {
  async older(id, cursor) {
    const page = Number(cursor ?? 1) || 1;
    const u = new URL(id);
    const community = decodeURIComponent(u.pathname.replace(/^\/c\//, ''));
    const list = await ask(`${u.origin}/api/v3/post/list?community_name=${encodeURIComponent(community)}&sort=New&type_=All&limit=50&page=${page}`, 'lemmy', u.host);
    const items = list ? lemmyPosts(list, u.origin) : [];
    return { items, next: items.length === 50 ? String(page + 1) : null };
  },
};

/** Hacker News and Lobsters: threads only (threads.js); their feeds have no history to read. */
export const Nothing = /** @type {import('../../core/modules.js').PlatformPart} */ ({});
