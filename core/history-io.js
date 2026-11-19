// History from other apps (R15 step 2; docs/r15-plan.md): what you listened to and starred
// there, read from their export files. Pure: each reader returns what it found, and
// app/imports.js turns it into a preview and changes.
//
//   Overcast "All data" (overcast.fm → Account → Export your data): an OPML whose podcasts
//     hold their episodes, with played="1", progress (seconds), userUpdatedDate and the
//     enclosure's address.
//   AntennaPod's database export (Settings → Storage → Import/Export): a SQLite file; the
//     library worker reads its Feeds, FeedItems, FeedMedia and Queue tables
//     (antennaPodShows here turns those rows into shows).
//   Inoreader's starred articles (Preferences → Import/Export): Google Reader's JSON, an
//     items list with each article's text, when you starred it, its feed and your tags.
//   Feedbin's starred articles (Settings → Import & Export): a JSON list of entries.
// Pocket Casts has no export of listening history (its support pages say so): its OPML,
// subscriptions only, comes in as any OPML does.

import { XMLParser, XMLValidator } from 'fast-xml-parser';

/**
 * @typedef {{ title: string, guid?: string | null, url?: string | null, enclosure?: string | null, publishedAt?: number | null,
 *   played: boolean, progress?: number | null, at?: number | null, queue?: number | null }} HeardEpisode queue: its place in Up next, from 0
 * @typedef {{ title: string, feed: string, site?: string | null, episodes: HeardEpisode[] }} HeardShow
 * @typedef {{ url: string, title: string, savedAt: number | null, tags: string[], note: string | null, content?: string | null, author?: string | null, feed?: string | null, feedTitle?: string | null }} StarredLink
 */

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', isArray: (name) => name === 'outline', parseTagValue: false, parseAttributeValue: false, processEntities: true, htmlEntities: true });
const when = (/** @type {unknown} */ v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null; };
const isHttp = (/** @type {unknown} */ u) => typeof u === 'string' && /^https?:\/\//i.test(u);

/** Overcast's "All data" OPML: its podcasts and the episodes it knows you heard or started. Null for any other file. @param {string} text @returns {HeardShow[] | null} */
export function readOvercast(text) {
  if (!/overcastId=/.test(text) || XMLValidator.validate(text) !== true) return null;
  const doc = parser.parse(text);
  /** @type {HeardShow[]} */ const shows = [];
  const walk = (/** @type {any[]} */ outlines) => {
    for (const o of outlines ?? []) {
      if (o['@type'] === 'rss' && isHttp(o['@xmlUrl'])) {
        const episodes = (o.outline ?? []).filter((/** @type {any} */ e) => e['@type'] === 'podcast-episode' || e['@overcastId']).map((/** @type {any} */ e) => ({
          title: String(e['@title'] ?? '').trim(), url: isHttp(e['@url']) ? e['@url'] : null, enclosure: isHttp(e['@enclosureUrl']) ? e['@enclosureUrl'] : null,
          publishedAt: when(e['@pubDate']), played: e['@played'] === '1', progress: Number(e['@progress']) > 0 ? Math.round(Number(e['@progress'])) : null, at: when(e['@userUpdatedDate']),
        })).filter((/** @type {HeardEpisode} */ e) => e.title && (e.played || e.progress));
        shows.push({ title: String(o['@title'] ?? o['@text'] ?? '').trim() || o['@xmlUrl'], feed: o['@xmlUrl'], site: isHttp(o['@htmlUrl']) ? o['@htmlUrl'] : null, episodes });
      } else if (o.outline) walk(o.outline);
    }
  };
  walk(doc?.opml?.body?.outline);
  return shows.length ? shows : null;
}

/** AntennaPod's tables, as the library worker read them, as shows. @param {{ feeds: any[], items: any[], media: any[], queue: any[] }} t @returns {HeardShow[]} */
export function antennaPodShows(t) {
  const media = new Map(t.media.map((m) => [Number(m.feeditem), m]));
  const queue = new Map(t.queue.map((q, i) => [Number(q.feeditem), i]));
  /** @type {Map<number, HeardShow>} */ const shows = new Map();
  for (const f of t.feeds) if (isHttp(f.download_url)) shows.set(Number(f.id), { title: String(f.title ?? f.download_url), feed: f.download_url, site: isHttp(f.link) ? f.link : null, episodes: [] });
  for (const i of t.items) {
    const show = shows.get(Number(i.feed));
    if (!show) continue;
    const m = media.get(Number(i.id));
    const played = Number(i.read) === 1;
    const position = m ? Number(m.position) || 0 : 0;
    const q = queue.has(Number(i.id)) ? /** @type {number} */ (queue.get(Number(i.id))) : null;
    if (!played && position <= 0 && q == null) continue;
    show.episodes.push({
      title: String(i.title ?? '').trim(), guid: i.item_identifier ? String(i.item_identifier) : null, url: isHttp(i.link) ? i.link : null,
      enclosure: m && isHttp(m.download_url) ? m.download_url : null, publishedAt: Number(i.pubDate) || null, played,
      progress: !played && position > 0 ? Math.round(position / 1000) : null, at: Number(m?.last_played_time) || Number(m?.playback_completion_date) || null, queue: q,
    });
  }
  return [...shows.values()];
}

/** Starred articles from Inoreader (Google Reader's JSON) or Feedbin. Null for any other file. @param {string} text @returns {{ app: 'inoreader' | 'feedbin', links: StarredLink[] } | null} */
export function readStarred(text) {
  const s = text.trim();
  if (!s.startsWith('{') && !s.startsWith('[')) return null;
  let data;
  try { data = JSON.parse(s); } catch { return null; }
  if (data && Array.isArray(data.items) && data.items.some((/** @type {any} */ i) => i?.origin || i?.canonical)) {
    return { app: 'inoreader', links: data.items.map((/** @type {any} */ i) => {
      const url = (i.canonical ?? i.alternate ?? []).map((/** @type {any} */ c) => c?.href).find(isHttp);
      if (!url) return null;
      const feed = typeof i.origin?.streamId === 'string' && i.origin.streamId.startsWith('feed/') ? i.origin.streamId.slice(5) : null;
      const tags = (i.categories ?? []).map((/** @type {string} */ c) => /\/label\/(.+)$/.exec(String(c))?.[1]).filter(Boolean);
      const notes = (i.annotations ?? []).map((/** @type {any} */ a) => [a?.text && `“${a.text}”`, a?.note].filter(Boolean).join(' ')).filter(Boolean);
      return { url, title: String(i.title ?? url).trim(), savedAt: Number(i.starred) ? Number(i.starred) * 1000 : Number(i.published) ? Number(i.published) * 1000 : null,
        tags, note: notes.length ? notes.join('\n') : null, content: i.summary?.content ?? i.content?.content ?? null, author: i.author ?? null,
        feed: isHttp(feed) ? feed : null, feedTitle: i.origin?.title ?? null };
    }).filter(Boolean) };
  }
  if (Array.isArray(data) && data.length && data.every((/** @type {any} */ e) => e && typeof e === 'object' && 'feed_id' in e && 'url' in e)) {
    return { app: 'feedbin', links: data.filter((/** @type {any} */ e) => isHttp(e.url)).map((/** @type {any} */ e) => ({
      url: e.url, title: String(e.title ?? e.url).trim(), savedAt: when(e.starred_at ?? e.created_at ?? e.published), tags: [], note: null,
      content: e.content ?? e.summary ?? null, author: e.author ?? null, feed: null, feedTitle: null,
    })) };
  }
  return null;
}
