// The release feeds Seymour knows by their address (5.1), and the platform each names for
// its whole history (5.1.3, Feeds.Platform and Feeds.PlatformID):
//   GitHub    github.com/<owner>/<repo>/releases.atom (and tags.atom)      → owner/repo
//   GitLab    <host>/<group>/<project>/-/releases.atom (and -/tags?format=atom) → host/group/project
//   Forgejo   <host>/<owner>/<repo>/releases.rss or .atom (and tags.rss): Codeberg, Gitea → host/owner/repo
//   PyPI      pypi.org/rss/project/<name>/releases.xml                      → name
// Tag feeds are read as releases, but their history isn't fetched: a platform's list of
// tags has no dates. RubyGems', Packagist's and crates.io's feeds of a package's versions
// are releases too, with only what their feeds hold:
//   rubygems.org/gems/<name>/versions.atom, packagist.org/feeds/package.<vendor>/<name>.rss,
//   static.crates.io/rss/crates/<name>.xml

const NAME = '[A-Za-z0-9_.-]+';
const GITHUB = new RegExp(`^/(${NAME})/(${NAME})/(releases|tags)\\.atom$`);
const GITLAB = /^\/(.+?)\/-\/(releases\.atom|tags)$/;
const FORGEJO = new RegExp(`^/(${NAME})/(${NAME})/(releases|tags)\\.(rss|atom)$`);
const PYPI = /^\/rss\/project\/([^/]+)\/releases\.xml$/;

/** @typedef {{ site: 'GitHub' | 'GitLab' | 'Forgejo' | 'PyPI' | 'RubyGems' | 'Packagist' | 'crates.io', what: 'releases' | 'tags', id: string }} ReleaseFeed */

/** Registries whose own feeds list a package's versions, by host. @type {Record<string, [ReleaseFeed['site'], RegExp]>} */
const REGISTRY_FEEDS = {
  'rubygems.org': ['RubyGems', /^\/gems\/([^/]+)\/versions\.atom$/],
  'packagist.org': ['Packagist', /^\/feeds\/package\.([^/]+\/[^/]+)\.rss$/],
  'static.crates.io': ['crates.io', /^\/rss\/crates\/([^/]+)\.xml$/],
};

/** Which release feed an address is, or null. @returns {ReleaseFeed | null} */
export function releaseFeedOf(/** @type {string} */ address) {
  let u;
  try { u = new URL(address); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  const path = u.pathname.replace(/\/+$/, '');
  if (host === 'github.com' || host === 'www.github.com') {
    const m = GITHUB.exec(path);
    return m ? { site: 'GitHub', what: m[3] === 'tags' ? 'tags' : 'releases', id: `${m[1]}/${m[2]}` } : null;
  }
  if (host === 'pypi.org') {
    const m = PYPI.exec(path);
    return m ? { site: 'PyPI', what: 'releases', id: decodeURIComponent(m[1]) } : null;
  }
  const registry = REGISTRY_FEEDS[host];
  if (registry) {
    const m = registry[1].exec(path);
    return m ? { site: registry[0], what: 'releases', id: decodeURIComponent(m[1]) } : null;
  }
  const lab = GITLAB.exec(path);
  if (lab) {
    if (lab[2] === 'tags' && u.searchParams.get('format') !== 'atom') return null;
    return { site: 'GitLab', what: lab[2] === 'tags' ? 'tags' : 'releases', id: `${host}${u.port ? `:${u.port}` : ''}/${lab[1]}` };
  }
  const fj = FORGEJO.exec(path);
  if (fj) return { site: 'Forgejo', what: fj[3] === 'tags' ? 'tags' : 'releases', id: `${host}${u.port ? `:${u.port}` : ''}/${fj[1]}/${fj[2]}` };
  return null;
}

/** The platform id for a feed address, when its whole history can be fetched there. */
export const platformIdFor = (/** @type {'GitHub' | 'GitLab' | 'Forgejo' | 'PyPI'} */ site) => (/** @type {string} */ address) => {
  const f = releaseFeedOf(address);
  return f && f.site === site && f.what === 'releases' ? f.id : null;
};

/**
 * One id for a release wherever it was read: its page's address, without the scheme, a
 * trailing slash or any capitals (github.com/Cli/CLI is github.com/cli/cli). A release from
 * the feed and the same release from the platform's history are then one item, however
 * the feed names its entries.
 */
export function releaseId(/** @type {string} */ pageUrl) {
  try {
    const u = new URL(pageUrl);
    let path = u.pathname.replace(/\/+$/, '');
    try { path = decodeURIComponent(path); } catch { /* kept as it is */ }
    return `release:${u.host}${path}`.toLowerCase();
  } catch { return null; }
}

/** A host and the rest of a platform id ("codeberg.org/o/r" → ["codeberg.org", "o/r"]). */
export function splitId(/** @type {string} */ id) {
  const i = id.indexOf('/');
  return [id.slice(0, i), id.slice(i + 1)];
}
