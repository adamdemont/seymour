// Is this feed an account's posts? (2.1; docs/modules/2.1-social.md) Bluesky's, Mastodon's
// and Micro.blog's feeds by their address; any other server's by its items: seven in ten
// or more are short and have no titles, as posts don't.

import { t } from '../../core/catalog.js';
import { blueskyActorOf, mastodonAccountOf, microblogOf } from './addresses.js';
import { textOf } from './posts.js';

const SHORT_WORDS = 100;

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  if (blueskyActorOf(url)) return t('social.reason.bluesky');
  if (mastodonAccountOf(url)) return t('social.reason.mastodon');
  if (microblogOf(url)) return t('social.reason.microblog');
  const total = feed.items.length;
  if (total < 3) return null;
  const short = feed.items.filter((it) => it.untitled && textOf(it.content ?? it.summary).split(/\s+/).filter(Boolean).length <= SHORT_WORDS).length;
  return short * 10 >= total * 7 ? t('social.reason.short', { n: short, total }) : null;
}
