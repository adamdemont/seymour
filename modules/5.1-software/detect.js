// Is this feed a project's releases? (5.1; docs/modules/5.1-software.md) By its address
// on GitHub, GitLab, Forgejo or Gitea (Codeberg) and PyPI, or by its items: most of their
// titles are version numbers.

import { t } from '../../core/catalog.js';
import { releaseFeedOf } from './addresses.js';
import { looksLikeRelease } from './versions.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  const known = releaseFeedOf(url);
  if (known) {
    const site = known.site === 'Forgejo' ? t('software.site.forgejo') : known.site;
    return known.what === 'tags' ? t('software.reason.tags', { site }) : t('software.reason.releases', { site });
  }
  const total = feed.items.length;
  if (total < 3) return null;
  const versions = feed.items.filter((it) => looksLikeRelease(it.name)).length;
  return versions * 10 >= total * 7 ? t('software.reason.versions', { n: versions, total }) : null;
}
