// What the timeline leaves out as posts arrive (2.1.1), by the Social settings: boosts and
// reposts, with Boosts and reposts on Hide; replies to people you don't follow, with
// Replies to people you don't follow on Hide (the default). A reply to the account
// itself (a thread) is always kept, and so is a reply to anyone you follow here.

import { setting } from '../../core/settings.js';
import { library } from '../../core/library.js';
import { blueskyActorOf, mastodonAccountOf } from './addresses.js';

/** The accounts you follow in Seymour: Bluesky's by handle or DID, Mastodon's as name@server. */
export async function followedAccounts() {
  /** @type {any[]} */ const feeds = await library.query('feeds.list').catch(() => []);
  /** @type {Set<string>} */ const out = new Set();
  for (const f of feeds) {
    if (f.type !== 'Social') continue;
    const actor = blueskyActorOf(f.url);
    if (actor) out.add(actor.toLowerCase());
    const m = mastodonAccountOf(f.url);
    if (m) out.add(`${m.name}@${m.host}`.toLowerCase());
  }
  return out;
}

/**
 * Marks what isn't wanted as left out, in place.
 * @param {import('../../core/feed-parse.js').ParsedItem[]} items
 * @param {() => Promise<Set<string>>} [following] the accounts followed (asked only when a reply needs it)
 */
export async function leaveOutUnwanted(items, following = followedAccounts) {
  const boosts = setting('social_boosts') !== 'hide';
  const replies = setting('social_replies') === 'show';
  /** @type {Set<string> | null} */ let followed = null;
  for (const it of items) {
    if (it.repostOf?.kind === 'boost' && !boosts) { it.leaveOut = true; continue; }
    const to = /** @type {any} */ (it.details?.post)?.replyTo;
    if (!to || to.self || replies) continue;
    followed ??= await following();
    const handle = typeof to.handle === 'string' ? to.handle.replace(/^@/, '').toLowerCase() : null;
    if (!((to.account && followed.has(String(to.account).toLowerCase())) || (handle && followed.has(handle)))) it.leaveOut = true;
  }
}
