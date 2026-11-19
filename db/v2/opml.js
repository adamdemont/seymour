// OPML in and out for schema version 2 (0.1.4): the sources you follow, foldered by
// category and subcategory, each marked with its section, so another reader can use the
// file and Seymour reads its own back exactly. Built on core/opml.js.
//
// A file from another app has no sections: each address is placed by what it is, and
// Articles is the default. Folders become categories with keys derived from their names,
// so two devices reading the same file make the same categories.

import { readOpml, writeOpml } from '../../core/opml.js';
import { keyFor } from '../keys.js';
import { followSource, SECTIONS } from './store.js';

/** @type {Record<string, string>} */
const KIND = { Articles: 'Site', Events: 'Calendar', Forums: 'Forum', Social: 'Account', Podcasts: 'Show', Videos: 'Channel' };

/**
 * A feed's section from what it holds, when its address doesn't say (a podcast on
 * feeds.megaphone.fm or a blog's own domain): most of its entries carrying audio, or the
 * iTunes podcast tags, make it a podcast. Null when it's no podcast.
 * @param {{ items?: { enclosure?: { type?: string | null } | null }[], namespaces?: string[] }} feed
 */
export function podcastByContent(feed) {
  const items = feed?.items ?? [];
  const audio = items.filter((x) => /^audio\//.test(String(x?.enclosure?.type ?? '')) || /\.(mp3|m4a|aac|ogg|opus)(\?|$)/i.test(String(/** @type {any} */ (x)?.enclosure?.url ?? ''))).length;
  if (items.length && audio * 2 >= items.length) return { section: 'Podcasts', platform: null };
  if ((feed?.namespaces ?? []).includes('itunes') && audio > 0) return { section: 'Podcasts', platform: null };
  return null;
}

/**
 * Which section an address belongs in, when the file doesn't say.
 * @param {string} url
 * @param {string} [title]
 * @returns {{ section: string, platform: string | null, format: string }}
 */
export function sectionOf(url, title = '') {
  const u = url.toLowerCase();
  const t = title.toLowerCase();
  if (/youtube\.com\/feeds\/|youtube\.com\/(channel|@|playlist)/.test(u)) return { section: 'Videos', platform: 'YouTube', format: 'Atom' };
  if (/vimeo\.com\//.test(u)) return { section: 'Videos', platform: 'Vimeo', format: 'RSS' };
  if (/\/feeds\/videos\.(xml|atom)|\/video-channels\/|peertube/.test(u)) return { section: 'Videos', platform: 'PeerTube', format: 'Atom' };
  if (/^webcal:|\.ics(\?|$)|\/ical\/|[?&](ical=|format=ical)|calendar/.test(u)) return { section: 'Events', platform: null, format: 'iCal' };
  // A venue's events feed (WordPress's /events/feed/, a venue system's /event/rss/).
  if (/\/events?\/(feed|rss)\/?(\?|$)/.test(u)) return { section: 'Events', platform: null, format: 'RSS' };
  if (/^https?:\/\/(www\.)?threads\.(net|com)\/@/.test(u)) return { section: 'Social', platform: 'Threads', format: 'API' };
  if (/^nostr:npub1/.test(u)) return { section: 'Social', platform: 'Nostr', format: 'API' };
  // A Bluesky custom feed or list has no feed of its own: only its network reads it.
  if (/bsky\.app\/profile\/[^/]+\/(feed|lists)\/|bsky\.app\/starter-pack\//.test(u)) return { section: 'Social', platform: 'Bluesky', format: 'API' };
  if (/bsky\.app\/profile\//.test(u)) return { section: 'Social', platform: 'Bluesky', format: 'RSS' };
  if (/\/tags\/[\p{L}\p{N}_]+\.rss$/u.test(u)) return { section: 'Social', platform: 'Mastodon', format: 'RSS' };
  if (/\.tumblr\.com\/(rss|tagged\/[^/]+\/rss)$|tumblr\.com\/[\w-]+\/rss$/.test(u)) return { section: 'Social', platform: 'Tumblr', format: 'RSS' };
  if (/pinterest\.[a-z.]+\/[\w.-]+(\/[\w.-]+)?\.rss$|pinterest\.[a-z.]+\/[\w.-]+\/feed\.rss$/.test(u)) return { section: 'Social', platform: 'Pinterest', format: 'RSS' };
  if (/flickr\.com\/services\/feeds\//.test(u)) return { section: 'Social', platform: 'Flickr', format: /format=atom|atom/.test(u) ? 'Atom' : 'RSS' };
  if (/\/@[\w.-]+\.rss$|\/users\/[\w.-]+\.rss$|\/@[\w.-]+\/feed\.rss$/.test(u)) return { section: 'Social', platform: 'Mastodon', format: 'RSS' };
  if (/micro\.blog\//.test(u)) return { section: 'Social', platform: 'Micro.blog', format: 'RSS' };
  if (/\/latest\.rss$|\/c\/[\w/-]+\.rss$|\/t\/[\w-]+\/\d+\.rss$|reddit\.com\/r\/|\/feeds\/c\/|lemmy|\/forums?\//.test(u)) return { section: 'Forums', platform: null, format: 'RSS' };
  if (/podcast|anchor\.fm|libsyn|megaphone|simplecast|buzzsprout|transistor\.fm|podbean|soundcloud\.com\/.*\/sounds|feeds\.acast|omnycontent|art19|spreaker/.test(`${u} ${t}`)) return { section: 'Podcasts', platform: null, format: 'RSS' };
  return { section: 'Articles', platform: null, format: /atom/.test(u) ? 'Atom' : 'RSS' };
}

/**
 * An OPML file of the sources you follow (not those in the Trash).
 * @param {any} db
 */
export function exportOpml(db) {
  const rows = db.selectObjects(`SELECT s.Name AS name, s.Address AS url, s.WebsiteURL AS site, s.Section AS section,
      p.Name AS top, c.Name AS sub, ct.ShownParentID AS hasParent
    FROM Sources s LEFT JOIN Categories c ON c.ID = s.CategoryID LEFT JOIN CategoryTree ct ON ct.ID = c.ID LEFT JOIN Categories p ON p.ID = ct.ShownParentID
    WHERE s.TrashedAt IS NULL ORDER BY s.Section, s.Name COLLATE NOCASE`);
  return writeOpml(rows.map((/** @type {any} */ r) => ({
    name: r.name, url: r.url, site: r.site, type: r.section,
    folder: r.sub == null ? [] : r.hasParent ? [r.top, r.sub] : [r.sub],
  })));
}

/**
 * Reading an OPML file: the changes that follow each source and make its folders
 * categories, and what was found, by section.
 * @param {string} text
 * @param {number} now
 * @returns {Promise<{ changes: any[], bySection: Record<string, number>, sources: number }>}
 */
export async function importOpml(text, now) {
  const feeds = readOpml(text);
  /** @type {any[]} */ const changes = [];
  const made = new Map();
  const category = async (/** @type {string} */ name, /** @type {string | null} */ parentKey) => {
    const id = `${parentKey ?? ''}\n${name.trim().toLowerCase()}`;
    if (made.has(id)) return made.get(id);
    const k = await keyFor.category(parentKey, name);
    changes.push({ o: 'put', t: 'Categories', k, v: { Name: name.trim(), ParentID: parentKey, CreatedAt: now } });
    made.set(id, k);
    return k;
  };
  /** @type {Record<string, number>} */ const bySection = {};
  for (const f of feeds) {
    const guessed = sectionOf(f.url, f.title);
    const section = f.category && SECTIONS.includes(f.category) ? f.category : guessed.section;
    let categoryKey = null;
    const folder = f.folder.filter((x) => !SECTIONS.includes(x)); // a folder named after a section is a section, not a category
    if (folder.length) {
      const top = await category(folder[0], null);
      categoryKey = folder[1] ? await category(folder[1], top) : top;
    }
    const s = await followSource({ section, kind: KIND[section], name: f.title || f.url, address: f.url, format: section === guessed.section ? guessed.format : 'RSS',
      website: f.site, platform: section === guessed.section ? guessed.platform : null, categoryKey, now });
    changes.push(...s.changes);
    bySection[section] = (bySection[section] ?? 0) + 1;
  }
  return { changes, bySection, sources: feeds.length };
}
