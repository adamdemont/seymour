// What this module reads from a social feed file's items as they arrive (core/modules.js,
// refine): when Bluesky or Mastodon couldn't be asked, or for another server's feed
// (Micro.blog's, another fediverse server's). A Mastodon post's content warning, which
// its feed puts before its words, so it's folded and its name in lists is the warning;
// whether its pictures are marked sensitive; its handle, from its address, and its
// author's name, from the feed's title. Items a
// platform gave (posts.js) already have all of that, and are left as they are.

import { textOf, postName } from './posts.js';

// Mastodon's feed: <p><strong>Content warning:</strong> the warning</p><hr />, then the post,
// the label in the post's own language.
const CW = /^\s*<p>\s*<strong>([^<]{1,60})<\/strong>\s*([\s\S]*?)<\/p>\s*<hr\s*\/?>/i;

/** A post's author's handle, from the post's address. */
export function handleOf(/** @type {string | null} */ url) {
  let u;
  try { u = new URL(String(url)); } catch { return null; }
  const host = u.hostname.toLowerCase();
  const bsky = /^\/profile\/([^/]+)\/post\//.exec(u.pathname);
  if (host === 'bsky.app') return bsky && !bsky[1].startsWith('did:') ? `@${decodeURIComponent(bsky[1])}` : null;
  const micro = /^([\w-]+)\.micro\.blog$/.exec(host);
  if (micro) return `@${micro[1]}`;
  const fedi = /^\/@([\w.-]+)\/\w+/.exec(u.pathname);
  return fedi ? `@${fedi[1]}@${host}` : null;
}

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, feed, about) {
  if (about?.itemType !== 'Post' || item.details?.post) return null;
  const field = item.content ? 'content' : 'summary';
  const html = item[field] ?? '';
  const m = CW.exec(html);
  const cw = m ? textOf(m[2]).replace(/\s+/g, ' ').trim() || null : null;
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */
  // A feed file doesn't say which posts are replies (Mastodon's leaves them out), so each
  // starts its own thread, which replies the platform gives later can join.
  const out = { details: { post: { handle: handleOf(item.url), replyTo: null, cw, card: null, poll: null } }, thread: item.thread ?? item.externalId };
  if (cw && m) {
    out[field] = html.slice(m[0].length);
    if (item.untitled) out.name = postName(cw, null, item.url);
  }
  if (item.media?.some((p) => p.sensitive)) out.sensitive = true;
  // A feed file names its account in its title, not on each post: Bluesky's as "@handle - Name".
  if (!item.author) out.author = String(feed?.title ?? '').replace(/^@\S+\s+-\s+/, '').trim() || null;
  return out;
}
