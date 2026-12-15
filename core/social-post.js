// What a social post carries beside its words (modules/social.md; 9.2, 9.3): its pictures
// and videos with their descriptions, and the parts only posts have, a link's preview card,
// a poll, the post it quotes or boosts, and whom it replies to. They're kept together in
// PostBodies.Media, the pictures as they are and each other part as an entry with its
// `kind`, so a post needs no columns of its own beyond PostDetails. Pure.

/**
 * @typedef {{ url: string, width?: number | null, height?: number | null, alt?: string | null, caption?: string | null, video?: string | null, sensitive?: boolean }} Picture
 * @typedef {{ kind: 'card', url: string, title: string | null, description: string | null, image: string | null }} Card
 * @typedef {{ kind: 'poll', options: { title: string, votes: number | null }[], votes: number | null, closes: number | null }} Poll
 * @typedef {{ kind: 'quote' | 'boost', author: string | null, handle: string | null, url: string | null, at: number | null, text?: string | null }} Quoted
 * @typedef {{ kind: 'reply', handle: string | null, url: string | null, text?: string | null }} ReplyTo
 * @typedef {{ pictures: Picture[], card: Card | null, poll: Poll | null, quote: Quoted | null, boost: Quoted | null, replyTo: ReplyTo | null }} Extras
 */

/** A post's media list taken apart. @param {unknown} media the parsed JSON, or its text @returns {Extras} */
export function extrasOf(media) {
  let list = media;
  if (typeof media === 'string') { try { list = JSON.parse(media); } catch { list = []; } }
  /** @type {Extras} */ const out = { pictures: [], card: null, poll: null, quote: null, boost: null, replyTo: null };
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || typeof m !== 'object') continue;
    if (m.kind === 'card') out.card = m;
    else if (m.kind === 'poll') out.poll = m;
    else if (m.kind === 'quote') out.quote = m;
    else if (m.kind === 'boost') out.boost = m;
    else if (m.kind === 'reply') out.replyTo = m;
    else if (typeof m.url === 'string') out.pictures.push(m);
  }
  return out;
}

/** The parts put back into one media list. @param {Partial<Extras>} x */
export function mediaOf(x) {
  return [...(x.pictures ?? []), ...[x.card, x.poll, x.quote, x.boost, x.replyTo].filter(Boolean)];
}

/** What kind of post it is (PostDetails' Kind): a boost, a reply, a quote, a poll, a video, a photo, a link, or a post. @param {Extras} x */
export function postKind(x) {
  if (x.boost) return 'Boost';
  if (x.replyTo) return 'Reply';
  if (x.quote) return 'Quote';
  if (x.poll) return 'Poll';
  if (x.pictures.some((p) => p.video)) return 'Video';
  if (x.pictures.length) return 'Photo';
  if (x.card) return 'Link';
  return 'Post';
}

/** A post's words, its markup gone. @param {string | null | undefined} html */
export function textOf(html) {
  return String(html ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&amp;/g, '&').trim();
}

/** A post's name in lists: its content warning when it has one, so lists don't give away what it folds, else its words' start. @param {string | null} cw @param {string | null} html @param {string | null} url */
export function postName(cw, html, url) {
  const words = (cw || textOf(html)).replace(/\s+/g, ' ').trim();
  return (words.length > 120 ? `${words.slice(0, 119)}…` : words) || url || '';
}

/** The networks Seymour reads, by name, with a short label for badges and what each gives. */
export const NETWORKS = /** @type {Record<string, { short: string, counts: boolean, thread: boolean, acts: boolean }>} */ ({
  Mastodon: { short: 'Masto', counts: true, thread: true, acts: true },
  Bluesky: { short: 'Bsky', counts: true, thread: true, acts: true },
  Threads: { short: 'Threads', counts: true, thread: false, acts: false },
  Tumblr: { short: 'Tumblr', counts: false, thread: false, acts: false },
  Pinterest: { short: 'Pin', counts: false, thread: false, acts: false },
  Flickr: { short: 'Flickr', counts: false, thread: false, acts: false },
  'Micro.blog': { short: 'M.b', counts: false, thread: false, acts: false },
  Nostr: { short: 'Nostr', counts: false, thread: false, acts: false },
  Pixelfed: { short: 'Pixel', counts: true, thread: true, acts: true },
  Web: { short: 'Feed', counts: false, thread: false, acts: false },
});
/** A network's short label. @param {string | null | undefined} network */
export const networkShort = (network) => NETWORKS[network ?? '']?.short ?? network ?? 'Feed';
