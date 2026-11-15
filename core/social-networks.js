// The social networks Seymour reads through their own public answers (modules/social.md,
// 9.1; first build's modules/2.1-social), turned into feed items (core/feed-parse.js,
// ParsedItem) with what feeds leave out: boosts and replies and whom they answer, every
// picture with its description, a content warning, a link's card, a poll, a quoted post,
// boosts, likes and replies counted, and the language. Plus the addresses each network
// gives an account, a hashtag, a feed or a list, and Nostr's keys. Pure.
//   Mastodon  <server>/api/v1/accounts/<id>/statuses, /api/v1/timelines/tag/<tag>
//   Bluesky   public.api.bsky.app: getAuthorFeed, getFeed, getListFeed
//   Nostr     public relays, notes (kind 1) by public key

/** @typedef {import('./feed-parse.js').ParsedItem} ParsedItem */
/** @typedef {any} Picture */
/** @typedef {{ url: string, title: string | null, description: string | null, image: string | null }} Card */

export const BLUESKY = 'https://public.api.bsky.app/xrpc';
const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^www\./, '');
/** @returns {URL | null} */
function parse(/** @type {string} */ url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}
// Sites whose /@name pages aren't a fediverse account (their own feeds are read as feeds).
export const NOT_FEDIVERSE = /(^|\.)(medium\.com|youtube\.com|youtu\.be|tiktok\.com|threads\.(net|com)|substack\.com|instagram\.com|x\.com|twitter\.com|vimeo\.com|github\.com)$/;
const ACTOR = /^(did:(plc|web):[a-z0-9.:%-]+|[a-z0-9-]+(\.[a-z0-9-]+)+)$/i;
// A handle or DID as it goes in an address: its colons as they are, as Bluesky writes them.
const inPath = (/** @type {string} */ actor) => String(actor).replace(/[^\w.:%-]/g, encodeURIComponent);
/** A Bluesky post's page. @param {string} actor @param {string} uri */
export const blueskyPostUrl = (actor, uri) => `https://bsky.app/profile/${inPath(actor)}/post/${uri.split('/').pop()}`;
/** The feed of a Bluesky account. @param {string} actor */
export const blueskyFeed = (actor) => `https://bsky.app/profile/${inPath(actor)}/rss`;
/** The feed of a Mastodon account. @param {string} host @param {string} name */
export const mastodonFeed = (host, name) => `https://${host}/@${name}.rss`;

/**
 * What a social source's address is to its network: a Mastodon account or hashtag, a
 * Bluesky account, custom feed or list, a Nostr public key; null for any other.
 * @param {string} address
 * @returns {{ network: 'Mastodon', kind: 'account', host: string, name: string } | { network: 'Mastodon', kind: 'tag', host: string, tag: string }
 *   | { network: 'Bluesky', kind: 'account', actor: string } | { network: 'Bluesky', kind: 'feed' | 'list' | 'pack', actor: string, rkey: string }
 *   | { network: 'Nostr', kind: 'account', pubkey: string } | { network: 'Threads', kind: 'account', name: string } | null}
 */
export function socialSource(address) {
  const nostr = /^nostr:(npub1[02-9ac-hj-np-z]{58})$/i.exec(String(address ?? '').trim());
  if (nostr) { const hex = npubToHex(nostr[1]); return hex ? { network: 'Nostr', kind: 'account', pubkey: hex } : null; }
  const u = parse(address);
  if (!u) return null;
  const host = hostOf(u);
  if (host === 'bsky.app') {
    // A starter pack: its accounts' posts, as its list's.
    const pack = /^\/starter-pack\/([^/]+)\/([\w-]+)\/?$/.exec(u.pathname);
    if (pack) { const actor = decodeURIComponent(pack[1]).toLowerCase(); return ACTOR.test(actor) ? { network: 'Bluesky', kind: 'pack', actor, rkey: pack[2] } : null; }
    const m = /^\/profile\/([^/]+)(?:\/(rss|feed|lists)(?:\/([\w-]+))?)?\/?$/.exec(u.pathname);
    if (!m) return null;
    const actor = decodeURIComponent(m[1]).toLowerCase();
    if (!ACTOR.test(actor)) return null;
    if (m[2] === 'feed' && m[3]) return { network: 'Bluesky', kind: 'feed', actor, rkey: m[3] };
    if (m[2] === 'lists' && m[3]) return { network: 'Bluesky', kind: 'list', actor, rkey: m[3] };
    return { network: 'Bluesky', kind: 'account', actor };
  }
  // A Threads account, read through the fediverse when it shares there (app/social-reader.js).
  if (/^threads\.(net|com)$/.test(host)) { const m = /^\/@([\w.]+)\/?$/.exec(u.pathname); return m ? { network: 'Threads', kind: 'account', name: m[1].toLowerCase() } : null; }
  if (NOT_FEDIVERSE.test(host)) return null;
  const tag = /^\/tags\/([\p{L}\p{N}_]+)(?:\.rss)?\/?$/u.exec(decodeURIComponent(u.pathname));
  if (tag) return { network: 'Mastodon', kind: 'tag', host, tag: tag[1] };
  const acct = /^\/(?:@([\w.-]+?)(?:\.rss|\/with_replies\.rss|\/feed\.rss)?|users\/([\w.-]+?)\.rss)\/?$/.exec(u.pathname);
  const name = acct ? acct[1] ?? acct[2] : null;
  return name ? { network: 'Mastodon', kind: 'account', host, name } : null;
}

const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const when = (/** @type {unknown} */ s) => { const ms = Date.parse(String(s ?? '')); return Number.isFinite(ms) ? ms : 0; };
const web = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const size = (/** @type {unknown} */ v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
const num = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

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

/** A quoted post, as RepostOf. @returns {import('./feed-parse.js').RepostOf | null} */
function blueskyQuote(/** @type {any} */ r) {
  if (!r || typeof r.uri !== 'string' || !r.author) return null;
  const handle = r.author.handle ?? r.author.did;
  return { kind: 'quote', author: r.author.displayName || handle || null, handle: handle ? `@${handle}` : null, url: blueskyPostUrl(handle, r.uri), at: when(r.value?.createdAt) || null, text: String(r.value?.text ?? '').slice(0, 3000) || null };
}

/**
 * What a post's embed holds: its pictures or video, a link's preview, a quoted post.
 * @returns {{ media: Picture[], card: Card | null, quote: import('./feed-parse.js').RepostOf | null }}
 */
function blueskyEmbed(/** @type {any} */ embed, /** @type {boolean} */ sensitive) {
  /** @type {Picture[]} */ const media = [];
  /** @type {Card | null} */ let card = null;
  /** @type {import('./feed-parse.js').RepostOf | null} */ let quote = null;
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
  /** @type {any} */ const details = { handle: `@${handle}`, replyTo: null, cw: null, card, poll: null, lang: Array.isArray(rec.langs) ? String(rec.langs[0] ?? '') || null : null,
    counts: { boosts: num(post.repostCount), likes: num(post.likeCount), replies: num(post.replyCount) } };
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
export const mastodonHandle = (/** @type {any} */ a, /** @type {string} */ host) => {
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
  const poll = s.poll && Array.isArray(s.poll.options) ? { options: s.poll.options.map((/** @type {any} */ o) => ({ title: String(o?.title ?? ''), votes: num(o?.votes_count) })).filter((/** @type {any} */ o) => o.title).slice(0, 10),
    votes: num(s.poll.votes_count), closes: when(s.poll.expires_at) || null } : null;
  const author = s.account.display_name || s.account.username || null;
  /** @type {any} */ const details = { handle: mastodonHandle(s.account, host), replyTo: null, cw, card: c, poll, lang: s.language ? String(s.language) : null,
    counts: { boosts: num(s.reblogs_count), likes: num(s.favourites_count), replies: num(s.replies_count) } };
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

/* ------------------------------------------------------------------ Nostr */

const BECH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
/** @param {number[]} values */
function polymod(values) {
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) { const top = chk >>> 25; chk = ((chk & 0x1ffffff) << 5) ^ v; for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) chk ^= G[i]; }
  return chk;
}
const expand = (/** @type {string} */ hrp) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];
/** @param {number[]} data @param {number} from @param {number} to @param {boolean} pad */
function convert(data, from, to, pad) {
  let acc = 0; let bits = 0; /** @type {number[]} */ const out = []; const max = (1 << to) - 1;
  for (const v of data) { acc = (acc << from) | v; bits += from; while (bits >= to) { bits -= to; out.push((acc >> bits) & max); } }
  if (pad && bits) out.push((acc << (to - bits)) & max);
  else if (!pad && (bits >= from || ((acc << (to - bits)) & max))) return null;
  return out;
}
/** A Nostr public key (npub1…) as hex, or null when it isn't one. @param {string} npub */
export function npubToHex(npub) {
  const s = String(npub ?? '').toLowerCase();
  const at = s.lastIndexOf('1');
  if (s.slice(0, at) !== 'npub' || at < 1) return null;
  const data = [...s.slice(at + 1)].map((c) => BECH.indexOf(c));
  if (data.some((d) => d < 0) || polymod([...expand('npub'), ...data]) !== 1) return null;
  const bytes = convert(data.slice(0, -6), 5, 8, false);
  return bytes && bytes.length === 32 ? bytes.map((b) => b.toString(16).padStart(2, '0')).join('') : null;
}
/** Hex as a Nostr address: a note's (note1…) or a key's (npub1…). @param {string} hrp @param {string} hex */
export function toBech32(hrp, hex) {
  const bytes = (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
  const data = /** @type {number[]} */ (convert(bytes, 8, 5, true));
  const mod = polymod([...expand(hrp), ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
  const check = Array.from({ length: 6 }, (_, i) => (mod >> (5 * (5 - i))) & 31);
  return `${hrp}1${[...data, ...check].map((d) => BECH[d]).join('')}`;
}

/**
 * A Nostr note (kind 1) as an item: its words with links made links, its hashtags (t tags),
 * whom it replies to (an e tag marked reply), its page on njump.me.
 * @param {any} ev @param {{ name?: string | null }} [profile]
 * @returns {ParsedItem | null}
 */
export function nostrItem(ev, profile = {}) {
  if (!ev || ev.kind !== 1 || typeof ev.id !== 'string' || !/^[0-9a-f]{64}$/.test(ev.id) || typeof ev.content !== 'string') return null;
  const npub = toBech32('npub', String(ev.pubkey ?? ''));
  const url = `https://njump.me/${toBech32('note', ev.id)}`;
  const content = ev.content.trim() ? ev.content.split(/\n{2,}/).map((/** @type {string} */ p) => `<p>${esc(p).replace(/https?:\/\/[^\s<]+/g, (m) => `<a href="${m}">${m}</a>`).replace(/\n/g, '<br>')}</p>`).join('') : '';
  const tags = /** @type {any[][]} */ (Array.isArray(ev.tags) ? ev.tags : []);
  const reply = tags.find((t) => t[0] === 'e' && t[3] === 'reply') ?? null;
  const root = tags.find((t) => t[0] === 'e' && t[3] === 'root') ?? null;
  const pictures = [...ev.content.matchAll(/https?:\/\/\S+\.(?:jpe?g|png|gif|webp)(?:\?\S*)?/gi)].map((m) => ({ url: m[0], width: null, height: null, caption: null, alt: null }));
  return item({
    externalId: ev.id, url, name: postName(null, content, url), content, author: profile.name ?? `${npub.slice(0, 12)}…`, publishedAt: (Number(ev.created_at) || 0) * 1000,
    categories: tags.filter((t) => t[0] === 't' && t[1]).map((t) => String(t[1])), media: pictures.length ? pictures : undefined,
    thread: root ? String(root[1]) : ev.id, parent: reply ? String(reply[1]) : null,
    details: { post: { handle: npub, replyTo: reply ? { handle: null, url: `https://njump.me/${toBech32('note', String(reply[1]))}` } : null } },
  });
}
