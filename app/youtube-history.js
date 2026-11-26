// A YouTube channel's or playlist's videos beyond its feed (11.1; modules/videos.md: full
// playlists use the key). YouTube's own feed carries only the newest 15 or so, so a
// channel you follow starts with its newest 50 from the relay's list route (Seymour's
// key, 2 units a page, shared for 15 minutes), and its page can load older videos, 50 at a
// time, back to the first. Where the paging got to is this device's own
// (Sources.BackCatalogCursor): a page token, or END once there's nothing older.

import { library } from './library.js';
import { storeNew, SHORT_SECONDS } from './checker.js';

/** BackCatalogCursor once every video has been loaded. */
export const END = 'end';

/**
 * The playlist behind a YouTube feed address: a channel's uploads ("UU") or a playlist.
 * @param {string | null | undefined} address
 */
export function youtubePlaylistOf(address) {
  let u;
  try { u = new URL(String(address)); } catch { return null; }
  if (!/^(www\.)?youtube\.com$/.test(u.hostname) || u.pathname !== '/feeds/videos.xml') return null;
  const channel = u.searchParams.get('channel_id');
  if (channel && /^UC[\w-]{20,40}$/.test(channel)) return `UU${channel.slice(2)}`;
  const playlist = u.searchParams.get('playlist_id');
  return playlist && /^[\w-]{10,64}$/.test(playlist) ? playlist : null;
}

/**
 * The list route's videos as entries of the channel's feed, so they're stored the same way.
 * @param {{ id: string, title: string, description?: string | null, publishedAt: number | null, image?: string | null, channel?: string | null, duration?: number | null, kind?: string | null, shape?: string | null }[]} videos
 * @param {number} now
 */
export function entriesFrom(videos, now) {
  return videos.filter((v) => v?.id).map((v) => {
    const duration = Number.isFinite(v.duration) ? /** @type {number} */ (v.duration) : null;
    return {
      externalId: `yt:video:${v.id}`, url: `https://www.youtube.com/watch?v=${v.id}`, name: v.title ?? v.id, author: v.channel ?? null,
      publishedAt: v.publishedAt ?? now, updatedAt: null, summary: v.description ?? null, content: null, image: v.image ?? null,
      media: null, commentsUrl: null, categories: [], extra: { 'yt:videoId': v.id },
      duration, videoKind: v.kind ?? (!v.shape && duration != null && duration > 0 && duration <= SHORT_SECONDS ? 'Short' : null),
    };
  });
}

/**
 * Loads a page of a YouTube source's videos: the newest 50, or (older) the next 50 back
 * from where it got to. Stores the ones the library doesn't have.
 * @param {{ key: string, name?: string, address: string, cursor?: string | null }} source
 * @param {{ older?: boolean, now?: number }} [o]
 * @returns {Promise<{ ok: boolean, added: number, more: boolean, error?: string }>}
 */
export async function loadYouTubeVideos(source, { older = false, now = Date.now() } = {}) {
  const playlist = youtubePlaylistOf(source.address);
  if (!playlist) return { ok: false, added: 0, more: false, error: 'notYouTube' };
  if (older && source.cursor === END) return { ok: true, added: 0, more: false };
  let page = older && source.cursor && source.cursor !== END ? source.cursor : null;
  let added = 0;
  // Older from a channel never paged: the newest page first, then on back until something new.
  for (let pages = 0; pages < 20; pages += 1) {
    let body;
    try {
      const r = await fetch(`/api/svc/youtube/list?playlist=${encodeURIComponent(playlist)}${page ? `&page=${encodeURIComponent(page)}` : ''}`, { credentials: 'omit', headers: { accept: 'application/json' } });
      body = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, added, more: true, error: body?.error === 'over_limit' ? 'overLimit' : body?.error === 'not_found' ? 'notFound' : 'unavailable' };
    } catch {
      return { ok: false, added, more: true, error: 'unavailable' };
    }
    const entries = entriesFrom(Array.isArray(body.videos) ? body.videos : [], now);
    added += await storeNew({ key: source.key, section: 'videos', kind: 'Channel', name: source.name, address: source.address, platform: 'YouTube' }, { items: entries, link: null }, now);
    const next = typeof body.next === 'string' && body.next ? body.next : null;
    await library.deviceWrite([{ table: 'Sources', key: source.key, values: { BackCatalogCursor: next ?? END } }]);
    if (!older || added > 0 || !next) return { ok: true, added, more: Boolean(next) };
    page = next;
  }
  return { ok: true, added, more: true };
}

