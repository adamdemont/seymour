// Version numbers (5.1.1): read from a release's address or title, and whether one is a
// pre-release. Small and with no imports, since detection uses it as feeds are found.

/** A version somewhere in a title: 1.2, v1.2.3, 2.0.0-beta.1, 3.12.0rc2, 2026.11.06. */
const IN_TITLE = /(?:^|[\s(@_/-])v?(\d+(?:\.\d+){1,3}(?:(?:-|\.|\+)?[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?)(?=$|[\s),:;!])/i;

/** Words that make a version a pre-release, whichever scheme it follows. */
const EARLY_WORD = /(?:^|[^a-z])(alpha|beta|rc|pre|preview|dev|canary|nightly|snapshot|insiders?|experimental|unstable|next|milestone|ea)(?:[^a-z]|$)/i;
/** PEP 440's short forms right after a number: 3.12.0a1, 2.0b3, 1.0rc1, 1.0c1. */
const PEP_440 = /\d(?:a|b|c|rc)\d+(?:\.post\d+)?(?:\.dev\d+)?$/i;

/**
 * The version in a release's tag, as people write it: "v1.2.3", "pkg-v1.2.3" and
 * "@scope/pkg@1.2.3" are all 1.2.3. A tag with no number ("nightly") is kept whole.
 */
export function versionOfTag(/** @type {string} */ tag) {
  const t = String(tag ?? '').trim();
  if (!t) return null;
  const m = /^(?:.*?[-_/@])?v?(\d[\w.+-]*)$/i.exec(t);
  return (m ? m[1] : t).slice(0, 60);
}

/** The tag a release page's address names: on GitHub, GitLab, Forgejo or Gitea, PyPI, RubyGems or crates.io. */
export function tagInUrl(/** @type {string | null | undefined} */ url) {
  if (!url) return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  const path = u.pathname.replace(/\/+$/, '');
  const m = /\/(?:-\/)?(?:releases\/tag|releases|tags)\/([^/]+)$/.exec(path)
    ?? (u.hostname === 'pypi.org' ? /^\/project\/[^/]+\/([^/]+)$/.exec(path) : null)
    ?? (u.hostname === 'rubygems.org' ? /^\/gems\/[^/]+\/versions\/([^/]+)$/.exec(path) : null)
    ?? (u.hostname === 'crates.io' ? /^\/crates\/[^/]+\/([^/]+)$/.exec(path) : null);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

/** The version a title gives, or null. */
export function versionInTitle(/** @type {string | null | undefined} */ title) {
  const m = IN_TITLE.exec(String(title ?? ''));
  return m ? m[1].slice(0, 60) : null;
}

/** A release's version: from its address when that names the tag, else from its title. */
export function versionOf(/** @type {{ url?: string | null, name?: string | null }} */ it) {
  const tag = tagInUrl(it.url);
  if (tag) return versionOfTag(tag);
  return versionInTitle(it.name);
}

/** Whether a version (or a release's title) says it's a pre-release. */
export function isPrerelease(/** @type {string | null | undefined} */ version, /** @type {string | null | undefined} */ title = null) {
  const v = String(version ?? '');
  if (EARLY_WORD.test(v) || PEP_440.test(v)) return true;
  // Semantic versioning: anything after a hyphen is a pre-release (1.0.0-0.3.7), but a
  // plain build or packaging number (1.2.3-1) isn't.
  if (/^\d+\.\d+\.\d+-(?!\d+$)[0-9A-Za-z.-]+/.test(v)) return true;
  return /\bpre-?release\b/i.test(String(title ?? ''));
}

/**
 * Whether a title reads like a release: a version, alone or with a few words around it
 * ("v1.2.3", "Seymour 1.2.3", "1.2.3: bug fixes"). For telling release feeds by their items.
 */
export function looksLikeRelease(/** @type {string} */ title) {
  const s = String(title ?? '').trim();
  if (!s || s.split(/\s+/).length > 6) return false;
  const v = versionInTitle(s);
  if (!v) return false;
  // The version starts the title, ends it, or ends the part before a colon or dash.
  const head = s.split(/\s*[:–—]\s|\s-\s/)[0].trim();
  return s.replace(/^v/i, '').startsWith(v) || s.endsWith(v) || head.endsWith(v);
}
