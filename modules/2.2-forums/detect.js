// Is this feed a forum? (2.2, 2.2.3, 2.2.4; docs/modules/2.2-forums.md) A site Seymour
// knows by its feed's address (Hacker News, Lobsters, Lemmy, PieFed, Mbin, Discourse,
// Stack Exchange, Microsoft Tech Community); forum software, by its feed's address or
// what the feed says made it (Discourse, phpBB, XenForo, NodeBB, Flarum, Lemmy, Invision
// Community, vBulletin, Vanilla, MyBB, Simple Machines, Khoros); or any feed whose items'
// addresses are mostly threads'.

import { t } from '../../core/catalog.js';
import { siteOf, softwareOf, looksLikeThread } from './addresses.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  const site = siteOf(url);
  if (site) return t(`forums.reason.site.${site}`);
  const software = softwareOf(url, feed);
  if (software) return t(`forums.reason.software.${software}`);
  const total = feed.items.length;
  if (total < 3) return null;
  const threads = feed.items.filter((it) => looksLikeThread(it.commentsUrl) || looksLikeThread(it.url)).length;
  return threads * 10 >= total * 7 ? t('forums.reason.threads', { n: threads, total }) : null;
}
