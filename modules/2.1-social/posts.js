// Posts from Bluesky's and Mastodon's own answers (2.1.1), as the core takes a feed's
// items (core/feed-parse.js, ParsedItem), so the timeline has what the feed files leave
// out: reposts and boosts, replies and whom they answer, every picture with its
// description, a post's content warning, its link preview, poll and quoted post.
//   Bluesky   app.bsky.feed.getAuthorFeed's feed view posts (public.api.bsky.app)
//   Mastodon  /api/v1/accounts/<id>/statuses' statuses
// Each post's id is the one its feed file gives it (Bluesky's at:// address, Mastodon's
// page), so the feed's items and these are one. A boost is an item of its own, by when it
// was boosted, holding the post it boosts (RepostOf).

import { blueskyPostUrl } from './addresses.js';

/**
 * @typedef {import('../../core/feed-parse.js').ParsedItem} ParsedItem
 * @typedef {import('../../core/feed-parse.js').MediaPicture} Picture
 * @typedef {{ handle: string | null, url: string | null, account: string | null, self: boolean }} ReplyTo
 *   whom a reply answers: their handle, the post (or their profile), and the account as followed lists know it
 * @typedef {{ url: string, title: string | null, description: string | null, image: string | null }} Card a link's preview
 * @typedef {{ options: string[], closes: number | null }} Poll
 * @typedef {{ handle: string | null, replyTo: ReplyTo | null, cw: string | null, card: Card | null, poll: Poll | null }} PostDetails
 *   ItemBodies.Details.post
 */

const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const when = (/** @type {unknown} */ s) => { const ms = Date.parse(String(s ?? '')); return Number.isFinite(ms) ? ms : 0; };
const web = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const size = (/** @type {unknown} */ v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };

/** A post's words, its markup gone. */
export function textOf(/** @type {string | null | undefined} */ html) {
  return String(html ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&amp;/g, '&').trim();
}

/** A post's name in lists: its content warning when it has one, so lists don't give away what it folds, else its words' start. */
export function postName(/** @type {string | null} */ cw, /** @type {string | null} */ html, /** @type {string | null} */ url) {
  const words = (cw || textOf(html)).replace(/\s+/g, ' ').trim();
  return (words.length > 120 ? `${words.slice(0, 119)}…` : words) || url || '';
}

/** A blank item to fill in. @returns {ParsedItem} */
function item(/** @type {Partial<ParsedItem>} */ v) {
  return {
    externalId: '', url: null, name: '', author: null, publishedAt: 0, updatedAt: null, summary: null, content: null, image: null,
    enclosure: null, categories: [], startTime: null, endTime: null, allDay: false, location: null, duration: null, commentsUrl: null,
    transcriptUrl: null, chaptersUrl: null, extra: {}, untitled: true, ...v,
  };
}

/* ------------------------------------------------------------------ Bluesky */

// Labels that say a post's pictures or words are for adults or graphic (Bluesky's own and its authors').
const SENSITIVE_LABELS = new Set(['porn', 'sexual', 'nudity', 'graphic-media', 'gore', 'sexual-figurative']);

/**
 * Bluesky's text as HTML, its links, mentions and tags as links. A facet marks its range
 * in the text's UTF-8 bytes, not its characters.
 * @param {string} text
 * @param {any[] | undefined} facets
 */
export function blueskyHtml(text, facets) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  const dec = new TextDecoder();
  const marks = (facets ?? []).map((f) => ({ start: f?.index?.byteStart, end: f?.index?.byteEnd, f: f?.features?.[0] }))
    .filter((m) => Number.isInteger(m.start) && Number.isInteger(m.end) && m.start >= 0 && m.end > m.start && m.end <= bytes.length && m.f)
    .sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  for (const m of marks) {
    if (m.start < at) continue;
    out += esc(dec.decode(bytes.subarray(at, m.start)));
    const label = esc(dec.decode(bytes.subarray(m.start, m.end)));
    const kind = String(m.f.$type ?? '');
    const href = kind.endsWith('#link') ? web(m.f.uri)
      : kind.endsWith('#mention') && typeof m.f.did === 'string' ? `https://bsky.app/profile/${encodeURIComponent(m.f.did)}`
        : kind.endsWith('#tag') && typeof m.f.tag === 'string' ? `https://bsky.app/hashtag/${encodeURIComponent(m.f.tag)}` : null;
    out += href ? `<a href="${esc(href)}">${label}</a>` : label;
    at = m.end;
  }
  out += esc(dec.decode(bytes.subarray(at)));
  return out.trim() ? out.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('') : '';
}

/** Is a Bluesky post labeled for adults or as graphic, by Bluesky or its author? */
function labeled(/** @type {any} */ post) {
  const vals = [...(post?.labels ?? []), ...(post?.record?.labels?.values ?? [])].map((l) => String(l?.val ?? ''));
  return vals.some((v) => SENSITIVE_LABELS.has(v));
}

/** A quoted post, as RepostOf. @returns {import('../../core/feed-parse.js').RepostOf | null} */
function blueskyQuote(/** @type {any} */ r) {
  if (!r || typeof r.uri !== 'string' || !r.author) return null;
  const handle = r.author.handle ?? r.author.did;
  return { kind: 'quote', author: r.author.displayName || handle || null, handle: handle ? `@${handle}` : null, url: blueskyPostUrl(handle, r.uri), at: when(r.value?.createdAt) || null, text: String(r.value?.text ?? '').slice(0, 3000) || null };
}

/**
 * What a post's embed holds: its pictures or video, a link's preview, a quoted post.
 * @returns {{ media: Picture[], card: Card | null, quote: import('../../core/feed-parse.js').RepostOf | null }}
 */
function blueskyEmbed(/** @type {any} */ embed, /** @type {boolean} */ sensitive) {
  /** @type {Picture[]} */ const media = [];
  /** @type {Card | null} */ let card = null;
  /** @type {import('../../core/feed-parse.js').RepostOf | null} */ let quote = null;
  const mark = sensitive ? { sensitive: true } : {};
  const visit = (/** @type {any} */ e) => {
    const kind = String(e?.$type ?? '');
    if (kind === 'app.bsky.embed.images#view') {
      for (const i of e.images ?? []) { const url = web(i.fullsize) ?? web(i.thumb); if (url) media.push({ url, width: size(i.aspectRatio?.width), height: size(i.aspectRatio?.height), caption: null, alt: String(i.alt ?? '').trim() || null, ...mark }); }
    } else if (kind === 'app.bsky.embed.video#view') {
      const url = web(e.thumbnail);
      if (url) media.push({ url, width: size(e.aspectRatio?.width), height: size(e.aspectRatio?.height), caption: null, alt: String(e.alt ?? '').trim() || null, video: web(e.playlist), ...mark });
    } else if (kind === 'app.bsky.embed.external#view') {
      const x = e.external ?? {};
      const url = web(x.uri);
      if (url) card = { url, title: String(x.title ?? '').trim() || null, description: String(x.description ?? '').trim() || null, image: web(x.thumb) };
    } else if (kind === 'app.bsky.embed.record#view') {
      quote = blueskyQuote(e.record);
    } else if (kind === 'app.bsky.embed.recordWithMedia#view') {
      visit(e.media);
      quote = blueskyQuote(e.record?.record);
    }
  };
  visit(embed);
  return { media, card: /** @type {Card | null} */ (card), quote: /** @type {any} */ (quote) };
}

/** The account a Bluesky author is, as followed lists know them. */
const blueskyAccount = (/** @type {any} */ a) => (a?.did ? String(a.did) : null);

/**
 * A Bluesky feed view post as an item: the account's own post or reply, or a repost.
 * @param {any} fv
 * @returns {ParsedItem | null}
 */
export function blueskyItem(fv) {
  const post = fv?.post;
  if (!post || typeof post.uri !== 'string' || !post.author) return null;
  const rec = post.record ?? {};
  const handle = post.author.handle || post.author.did;
  const url = blueskyPostUrl(handle, post.uri);
  const sensitive = labeled(post);
  const { media, card, quote } = blueskyEmbed(post.embed, sensitive);
  const content = blueskyHtml(rec.text ?? '', rec.facets);
  const author = post.author.displayName || handle;
  /** @type {PostDetails} */ const details = { handle: `@${handle}`, replyTo: null, cw: null, card, poll: null };
  const repost = String(fv.reason?.$type ?? '') === 'app.bsky.feed.defs#reasonRepost' ? fv.reason : null;
  const base = {
    url, name: postName(null, content, url), content, publishedAt: when(rec.createdAt) || when(post.indexedAt), media: media.length ? media : undefined,
    image: media[0]?.url ?? card?.image ?? null, sensitive, details: { post: details },
  };
  if (repost) {
    const by = repost.by ?? {};
    return item({
      ...base, externalId: typeof repost.uri === 'string' ? repost.uri : `${post.uri}#repost`, author: by.displayName || by.handle || null,
      publishedAt: when(repost.indexedAt) || base.publishedAt, details: { post: { ...details, handle: by.handle ? `@${by.handle}` : null } },
      repostOf: { kind: 'boost', author, handle: `@${handle}`, url, at: base.publishedAt || null },
    });
  }
  /** @type {Partial<ParsedItem>} */ const reply = {};
  if (rec.reply?.parent?.uri) {
    const parent = fv.reply?.parent;
    const to = parent?.author;
    const self = !!to && to.did === post.author.did;
    details.replyTo = {
      handle: to?.handle ? `@${to.handle}` : null, url: to && typeof parent.uri === 'string' ? blueskyPostUrl(to.handle || to.did, parent.uri) : null,
      account: blueskyAccount(to), self,
    };
    reply.parent = String(rec.reply.parent.uri);
    reply.thread = typeof rec.reply.root?.uri === 'string' ? rec.reply.root.uri : reply.parent;
  } else {
    reply.thread = post.uri;
  }
  return item({ ...base, ...reply, externalId: post.uri, author, ...(quote ? { repostOf: quote } : {}) });
}

/* ------------------------------------------------------------------ Mastodon */

/** An account's handle, with its server: @name@server. */
const mastodonHandle = (/** @type {any} */ a, /** @type {string} */ host) => {
  const acct = String(a?.acct ?? a?.username ?? '');
  return acct ? `@${acct.includes('@') ? acct : `${acct}@${host}`}` : null;
};

/** What a Mastodon status carries: its pictures and videos, with their descriptions. */
function mastodonMedia(/** @type {any[]} */ list, /** @type {boolean} */ sensitive) {
  /** @type {Picture[]} */ const out = [];
  for (const a of list ?? []) {
    const mark = sensitive ? { sensitive: true } : {};
    const meta = a?.meta?.original ?? a?.meta?.small ?? {};
    const alt = String(a?.description ?? '').trim() || null;
    if (a?.type === 'image') { const url = web(a.url) ?? web(a.remote_url); if (url) out.push({ url, width: size(meta.width), height: size(meta.height), caption: null, alt, ...mark }); }
    else if (a?.type === 'video' || a?.type === 'gifv') { const url = web(a.preview_url); if (url) out.push({ url, width: size(meta.width), height: size(meta.height), caption: null, alt, video: web(a.url) ?? web(a.remote_url), ...mark }); }
  }
  return out;
}

/**
 * A Mastodon status as an item: the account's own post or reply, or a boost.
 * @param {any} st
 * @param {string} host the account's server, which was asked
 * @returns {ParsedItem | null}
 */
export function mastodonItem(st, host) {
  if (!st || typeof st.id !== 'string' || !st.account) return null;
  if (st.visibility && !['public', 'unlisted'].includes(st.visibility)) return null;
  const s = st.reblog ?? st;
  const url = web(s.url) ?? web(s.uri);
  if (!url) return null;
  const sensitive = !!s.sensitive;
  const media = mastodonMedia(s.media_attachments, sensitive);
  const cw = String(s.spoiler_text ?? '').trim() || null;
  const c = s.card && web(s.card.url) ? { url: s.card.url, title: String(s.card.title ?? '').trim() || null, description: String(s.card.description ?? '').trim() || null, image: web(s.card.image) } : null;
  const poll = s.poll && Array.isArray(s.poll.options) ? { options: s.poll.options.map((/** @type {any} */ o) => String(o?.title ?? '')).filter(Boolean).slice(0, 10), closes: when(s.poll.expires_at) || null } : null;
  const author = s.account.display_name || s.account.username || null;
  /** @type {PostDetails} */ const details = { handle: mastodonHandle(s.account, host), replyTo: null, cw, card: c, poll };
  const content = String(s.content ?? '');
  const base = {
    url, name: postName(cw, content, url), content, publishedAt: when(s.created_at), media: media.length ? media : undefined,
    image: media[0]?.url ?? c?.image ?? null, sensitive: sensitive && (media.length > 0 || !cw), categories: (s.tags ?? []).map((/** @type {any} */ t) => String(t?.name ?? '')).filter(Boolean),
  };
  if (st.reblog) {
    return item({
      ...base, externalId: web(st.uri) ?? `${url}#boost-${st.id}`, author: st.account.display_name || st.account.username || null,
      publishedAt: when(st.created_at) || base.publishedAt, details: { post: { ...details, handle: mastodonHandle(st.account, host) } },
      repostOf: { kind: 'boost', author, handle: details.handle, url, at: base.publishedAt || null },
    });
  }
  /** @type {Partial<ParsedItem>} */ const reply = {};
  if (s.in_reply_to_id) {
    const self = s.in_reply_to_account_id === s.account.id;
    const to = self ? s.account : (s.mentions ?? []).find((/** @type {any} */ m) => m?.id === s.in_reply_to_account_id) ?? null;
    const handle = to ? mastodonHandle(to, host) : null;
    details.replyTo = { handle, url: web(to?.url), account: handle ? handle.slice(1).toLowerCase() : null, self };
    // The account's own earlier post is at its page; its thread is worked out by the core from it.
    if (self && web(s.account.url)) reply.parent = `${s.account.url}/${s.in_reply_to_id}`;
    else reply.thread = null;
  } else {
    reply.thread = url;
  }
  return item({ ...base, ...reply, externalId: url, author, details: { post: details } });
}
