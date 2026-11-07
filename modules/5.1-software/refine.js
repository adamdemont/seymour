// What this module reads from a release feed's items as they arrive (core/modules.js,
// refine): each release's version, from its page's address or its title, and whether it's
// a pre-release (5.1.1); and the id it's known by, its page, so the same release from the
// platform's whole history (5.1.3) is the same item. Runs for every feed's items, so
// anything not a release is left alone.
//
// With Include pre-releases off, a pre-release isn't added. On GitHub and Forgejo, whose
// releases say whether they're pre-releases, the platform decides that once it's asked
// (platform.js, fill); elsewhere the version's own wording does (2.0.0-beta.1, 3.13.0rc2).

import { setting } from '../../core/settings.js';
import { versionOf, isPrerelease, tagInUrl } from './versions.js';
import { releaseId } from './addresses.js';

/** Platforms that say for themselves which releases are pre-releases. */
export const SAYS_PRERELEASE = new Set(['GitHub', 'Forgejo']);

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.itemType !== 'Release') return null;
  const version = versionOf(item);
  const prerelease = isPrerelease(version, item.name);
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = { version, prerelease };
  if (item.url && tagInUrl(item.url)) {
    const id = releaseId(item.url);
    if (id) out.externalId = id;
  }
  if (prerelease && setting('software_prereleases') !== true && !SAYS_PRERELEASE.has(about.platform ?? '')) out.leaveOut = true;
  return out;
}
