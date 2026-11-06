// Finding software by name in Add (5.1.2): a project on GitHub, GitLab or Codeberg, a
// package on npm, or a package of that name in any of the registries ecosyste.ms covers
// (PyPI, RubyGems, crates.io, Packagist, NuGet, Maven, Go and the rest). Each result is
// the feed of its releases:
//   GitHub, GitLab, Codeberg  the project's releases feed
//   PyPI, RubyGems, Packagist, crates.io  the registry's own feed of the package's versions
//   npm and the others        the releases feed of the project it's built from, when that's
//                             on GitHub, GitLab or Codeberg; a package with neither is left out
// Asked straight from this device, only when its tab is chosen (SearchPlug.lazy), so what
// you type for a podcast never reaches GitHub. No pictures: they'd be one more site asked.

import { t } from '../../core/catalog.js';
import { github, askJson } from './api.js';

/** @typedef {import('../../core/modules.js').SearchResult} SearchResult */

const MAX = 15;
const text = (/** @type {unknown} */ s) => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim() : null);
const stars = (/** @type {unknown} */ n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? t('software.search.stars', { n: Number(n) }) : null);
const NAME = /^[A-Za-z0-9_.-]+$/;

/**
 * The releases feed of a project's repository, when it's on GitHub, GitLab or Codeberg.
 * @param {unknown} repo e.g. https://github.com/vitejs/vite, git+https://github.com/vitejs/vite.git
 */
export function releasesFeedOf(repo) {
  if (typeof repo !== 'string' || !repo) return null;
  let u;
  try { u = new URL(repo.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/^ssh:\/\/git@/, 'https://')); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.replace(/\.git$/, '').split('/').filter(Boolean);
  if (host === 'github.com' && parts.length >= 2 && NAME.test(parts[0]) && NAME.test(parts[1])) return `https://github.com/${parts[0]}/${parts[1]}/releases.atom`;
  if (host === 'codeberg.org' && parts.length >= 2 && NAME.test(parts[0]) && NAME.test(parts[1])) return `https://codeberg.org/${parts[0]}/${parts[1]}/releases.rss`;
  if (host === 'gitlab.com' && parts.length >= 2) {
    const end = parts.indexOf('-');
    const path = (end > 0 ? parts.slice(0, end) : parts).join('/');
    return path ? `https://gitlab.com/${path}/-/releases.atom` : null;
  }
  return null;
}

/** A registry's own feed of a package's versions, where it has one. */
export function registryFeedOf(/** @type {string} */ ecosystem, /** @type {string} */ name) {
  const n = String(name ?? '');
  if (!n) return null;
  switch (String(ecosystem ?? '').toLowerCase()) {
    case 'pypi': return `https://pypi.org/rss/project/${encodeURIComponent(n)}/releases.xml`;
    case 'rubygems': return `https://rubygems.org/gems/${encodeURIComponent(n)}/versions.atom`;
    case 'packagist': return /^[\w.-]+\/[\w.-]+$/.test(n) ? `https://packagist.org/feeds/package.${n}.rss` : null;
    case 'cargo': return `https://static.crates.io/rss/crates/${encodeURIComponent(n)}.xml`;
    default: return null;
  }
}

/** Results with a feed, each feed once, at most 15. @param {(SearchResult | null)[]} rows */
function kept(rows) {
  const seen = new Set();
  /** @type {SearchResult[]} */ const out = [];
  for (const r of rows) {
    if (!r?.feedUrl || !r.name || seen.has(r.feedUrl)) continue;
    seen.add(r.feedUrl);
    out.push(r);
    if (out.length >= MAX) break;
  }
  return out;
}

/** GitHub's repository search: the best matches first. */
export function fromGitHub(/** @type {any} */ json) {
  return kept((Array.isArray(json?.items) ? json.items : []).map((/** @type {any} */ r) => ({
    name: text(r.full_name) ?? '', by: text(r.description), feedUrl: releasesFeedOf(r.html_url) ?? '', image: null, count: null, detail: stars(r.stargazers_count),
  })));
}

/** GitLab.com's project search, the most starred first. */
export function fromGitLab(/** @type {any} */ json) {
  return kept((Array.isArray(json) ? json : []).map((/** @type {any} */ p) => ({
    name: text(p.path_with_namespace) ?? '', by: text(p.description), feedUrl: p.path_with_namespace ? `https://gitlab.com/${p.path_with_namespace}/-/releases.atom` : '', image: null, count: null, detail: stars(p.star_count),
  })));
}

/** Codeberg's repository search (Forgejo's API), the most starred first. */
export function fromCodeberg(/** @type {any} */ json) {
  return kept((Array.isArray(json?.data) ? json.data : []).map((/** @type {any} */ r) => ({
    name: text(r.full_name) ?? '', by: text(r.description), feedUrl: r.full_name ? `https://codeberg.org/${r.full_name}/releases.rss` : '', image: null, count: null, detail: stars(r.stars_count),
  })));
}

/** npm's search: a package, by the releases of the project it's built from. */
export function fromNpm(/** @type {any} */ json) {
  return kept((Array.isArray(json?.objects) ? json.objects : []).map((/** @type {any} */ o) => {
    const p = o?.package ?? {};
    return { name: text(p.name) ?? '', by: text(p.description), feedUrl: releasesFeedOf(p.links?.repository) ?? '', image: null, count: null, detail: p.version ? t('software.search.latest', { version: String(p.version) }) : null };
  }));
}

/** ecosyste.ms's lookup by name: the package of that name in each registry it covers. */
export function fromEcosystems(/** @type {any} */ json) {
  const list = Array.isArray(json) ? [...json] : [];
  // The most used first: a name taken in many registries is usually best known in one.
  list.sort((a, b) => (Number(b?.downloads) || 0) - (Number(a?.downloads) || 0));
  return kept(list.map((/** @type {any} */ p) => {
    const registry = text(p?.registry?.name) ?? text(p?.ecosystem) ?? '';
    const feedUrl = registryFeedOf(p?.ecosystem, p?.name) ?? releasesFeedOf(p?.repository_url);
    return feedUrl ? { name: text(p?.name) ?? '', by: text(p?.description), feedUrl, image: null, count: null, detail: [registry, p?.latest_release_number ? t('software.search.latest', { version: String(p.latest_release_number) }) : null].filter(Boolean).join(' · ') } : null;
  }));
}

const q = (/** @type {string} */ words) => encodeURIComponent(words.trim());

/** @type {Record<'github' | 'gitlab' | 'codeberg' | 'npm' | 'packages', { search: (words: string) => Promise<SearchResult[]> }>} */
export const SOURCES = {
  github: { search: async (words) => fromGitHub(await github(`/search/repositories?q=${q(words)}&per_page=${MAX}`)) },
  gitlab: { search: async (words) => fromGitLab(await askJson(`https://gitlab.com/api/v4/projects?search=${q(words)}&order_by=star_count&sort=desc&simple=true&per_page=${MAX}`, { service: 'gitlab', site: 'GitLab' })) },
  codeberg: { search: async (words) => fromCodeberg(await askJson(`https://codeberg.org/api/v1/repos/search?q=${q(words)}&sort=stars&order=desc&limit=${MAX}`, { service: 'forgejo', site: 'Codeberg' })) },
  npm: { search: async (words) => fromNpm(await askJson(`https://registry.npmjs.org/-/v1/search?text=${q(words)}&size=${MAX}`, { service: 'npm', site: 'npm' })) },
  packages: { search: async (words) => fromEcosystems(await askJson(`https://packages.ecosyste.ms/api/v1/packages/lookup?name=${q(words)}`, { service: 'ecosystems', site: 'ecosyste.ms' })) },
};
