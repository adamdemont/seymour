// A project's whole release history (5.1.3) from the site it's on (core/modules.js,
// PlatformPart), a page at a time for the core's older-items runner, and, on GitHub and
// Forgejo, which new releases are pre-releases (fill), since their feeds don't say:
//   GitHub    api.github.com/repos/<owner>/<repo>/releases, 100 a page, notes as HTML
//   GitLab    <host>/api/v4/projects/<path>/releases, 100 a page, notes as HTML
//   Forgejo   <host>/api/v1/repos/<owner>/<repo>/releases, 50 a page (Codeberg, Gitea), notes in Markdown
//   PyPI      pypi.org/pypi/<name>/json, every version at once, with when its files went up
// Drafts and versions with nothing to download are left out; so are pre-releases, with
// Include pre-releases off. Each release is the item its feed gives (refine.js), by its page.

import { setting } from '../../core/settings.js';
import { github, askJson } from './api.js';
import { releaseId, splitId } from './addresses.js';
import { versionOfTag, isPrerelease, tagInUrl } from './versions.js';
import { markdownToHtml } from '../../core/markdown.js';

const includePre = () => setting('software_prereleases') === true;
const when = (/** @type {unknown} */ s) => { const ms = Date.parse(String(s ?? '')); return Number.isFinite(ms) ? ms : 0; };

/**
 * A release as the core takes a feed's item (core/feed-parse.js, ParsedItem).
 * @param {{ url: string, tag: string, name?: string | null, publishedAt: number, author?: string | null, html?: string | null, prerelease: boolean }} r
 * @returns {import('../../core/feed-parse.js').ParsedItem}
 */
export function releaseItem({ url, tag, name, publishedAt, author = null, html = null, prerelease }) {
  return {
    externalId: releaseId(url) ?? url, url, name: String(name || tag).slice(0, 500), author, publishedAt, updatedAt: null,
    summary: null, content: html, image: null, enclosure: null, categories: [], startTime: null, endTime: null, allDay: false,
    location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null, extra: {},
    version: versionOfTag(tag), prerelease, leaveOut: prerelease && !includePre(),
  };
}

/* ------------------------------------------------------------------ which new releases are pre-releases */

const SAID_FOR = 6 * 60 * 60 * 1000;
/** What a platform last said about a project's newest releases: tag → pre-release, for a few hours. */
/** @type {Map<string, { at: number, pre: Map<string, boolean> }>} */ const said = new Map();

/**
 * Marks the new items GitHub or Forgejo says are pre-releases, and leaves those out unless
 * they're wanted. Asks once for the newest 30, and not again for a few hours unless a
 * release it didn't list arrives; if it can't be asked, the version's wording decides.
 * @param {import('../../core/feed-parse.js').ParsedItem[]} items
 * @param {string} key the platform and project
 * @param {() => Promise<any[] | null>} newest
 */
async function markPrereleases(items, key, newest) {
  const tags = items.map((it) => tagInUrl(it.url)).filter((x) => x !== null);
  try {
    const known = said.get(key);
    if (tags.length && !(known && Date.now() - known.at < SAID_FOR && tags.every((tg) => known.pre.has(tg)))) {
      const list = await newest();
      said.set(key, { at: Date.now(), pre: new Map((list ?? []).map((/** @type {any} */ r) => [String(r.tag_name), !!r.prerelease])) });
    }
    const pre = said.get(key)?.pre;
    for (const it of items) {
      const tag = tagInUrl(it.url);
      if (pre && tag !== null && pre.has(tag)) it.prerelease = /** @type {boolean} */ (pre.get(tag));
    }
  } finally {
    for (const it of items) if (it.prerelease && !includePre()) it.leaveOut = true;
  }
}

/** For tests: forget what the platforms said. */
export const forgetSaid = () => said.clear();

/* ------------------------------------------------------------------ the four platforms */

/** @type {import('../../core/modules.js').PlatformPart} */
export const GitHub = {
  async fill(items, repo) {
    await markPrereleases(items, `GitHub ${repo}`, () => github(`/repos/${repo}/releases?per_page=30`));
  },
  async older(repo, cursor) {
    const page = Number(cursor) || 1;
    const list = await github(`/repos/${repo}/releases?per_page=100&page=${page}`);
    if (!Array.isArray(list)) return { items: [], next: null, total: 0 };
    const items = list.filter((r) => !r.draft && r.html_url && r.tag_name).map((r) => releaseItem({
      url: r.html_url, tag: r.tag_name, name: r.name, publishedAt: when(r.published_at ?? r.created_at), author: r.author?.login ?? null,
      html: r.body_html ?? (r.body ? markdownToHtml(r.body, r.html_url) : null), prerelease: !!r.prerelease,
    }));
    return { items, next: list.length === 100 ? String(page + 1) : null };
  },
};

/** @type {import('../../core/modules.js').PlatformPart} */
export const GitLab = {
  async older(id, cursor) {
    const [host, path] = splitId(id);
    const page = Number(cursor) || 1;
    const list = await askJson(`https://${host}/api/v4/projects/${encodeURIComponent(path)}/releases?per_page=100&page=${page}&include_html_description=true`, { service: 'gitlab', site: host === 'gitlab.com' ? 'GitLab' : host });
    if (!Array.isArray(list)) return { items: [], next: null, total: 0 };
    const items = list.filter((r) => r.tag_name && !r.upcoming_release).map((r) => {
      const url = r._links?.self ?? `https://${host}/${path}/-/releases/${encodeURIComponent(r.tag_name)}`;
      return releaseItem({
        url, tag: r.tag_name, name: r.name, publishedAt: when(r.released_at ?? r.created_at), author: r.author?.username ?? null,
        html: r.description_html ?? (r.description ? markdownToHtml(r.description, url) : null), prerelease: isPrerelease(versionOfTag(r.tag_name), r.name),
      });
    });
    return { items, next: list.length === 100 ? String(page + 1) : null };
  },
};

/** @type {import('../../core/modules.js').PlatformPart} */
export const Forgejo = {
  async fill(items, id) {
    const [host, repo] = splitId(id);
    await markPrereleases(items, `Forgejo ${id}`, () => askJson(`https://${host}/api/v1/repos/${repo}/releases?limit=30`, { service: 'forgejo', site: host }));
  },
  async older(id, cursor) {
    const [host, repo] = splitId(id);
    const page = Number(cursor) || 1;
    const list = await askJson(`https://${host}/api/v1/repos/${repo}/releases?page=${page}&limit=50`, { service: 'forgejo', site: host });
    if (!Array.isArray(list)) return { items: [], next: null, total: 0 };
    const items = list.filter((r) => !r.draft && r.html_url && r.tag_name).map((r) => releaseItem({
      url: r.html_url, tag: r.tag_name, name: r.name, publishedAt: when(r.published_at ?? r.created_at), author: r.author?.login ?? null,
      html: r.body ? markdownToHtml(r.body, r.html_url) : null, prerelease: !!r.prerelease,
    }));
    return { items, next: list.length === 50 ? String(page + 1) : null };
  },
};

/** @type {import('../../core/modules.js').PlatformPart} */
export const PyPI = {
  async older(name) {
    const doc = await askJson(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, { service: 'pypi', site: 'PyPI' });
    if (!doc?.releases || typeof doc.releases !== 'object') return { items: [], next: null, total: 0 };
    const project = String(doc.info?.name || name);
    const items = Object.entries(doc.releases).flatMap(([version, files]) => {
      const live = (Array.isArray(files) ? files : []).filter((f) => !f.yanked);
      if (!live.length) return [];
      const publishedAt = Math.min(...live.map((f) => when(f.upload_time_iso_8601 ?? f.upload_time)).filter((ms) => ms > 0));
      return [releaseItem({ url: `https://pypi.org/project/${project}/${version}/`, tag: version, name: version, publishedAt: Number.isFinite(publishedAt) ? publishedAt : 0, prerelease: isPrerelease(version) })];
    });
    return { items, next: null, total: items.length };
  },
};
