// A YouTube video as an item (3.10.1, 3.10.4, 3.10.6): what the module makes of one from
// the channel's feed and from YouTube's API, apart from the network so the tests can
// check it in Node. Shorts are known from the feed, which links them to /shorts/; a video
// from the API counts as one at a minute or less, since the API doesn't say.

import { isShortLink, videoIdOf, watchUrl } from './ids.js';

/** Shorts: left out (hide), shown among the videos (show), or their own type (separate). */
/** @typedef {'hide' | 'show' | 'separate'} Shorts */

/** At or under this many seconds, a video from the API is taken for a Short. */
export const SHORT_SECONDS = 60;

const ESCAPE = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });

/** A video's description as YouTube gives it, plain text, made into HTML: lines kept, addresses linked. */
export function describe(/** @type {string | null | undefined} */ text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  const escaped = s.replace(/[&<>"]/g, (c) => ESCAPE[c]);
  const linked = escaped.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}">${u}</a>`);
  return `<p>${linked.replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
}

/** What the Shorts setting does to a Short: it's left out, or takes the Short type. */
function asShort(/** @type {Shorts} */ shorts) {
  if (shorts === 'hide') return { leaveOut: true };
  if (shorts === 'separate') return { ownType: 'Short' };
  return {};
}

/**
 * What this module reads from a YouTube feed's item (the refine part): a Short from its
 * link, and the description as HTML. Null for anything that isn't a YouTube video.
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} feed
 * @param {Shorts} shorts
 */
export function refineYouTube(item, feed, shorts) {
  const id = typeof item.extra?.['yt:videoId'] === 'string' ? item.extra['yt:videoId'] : null;
  if (!id && !feed.namespaces.includes('yt')) return null;
  if (!id && !videoIdOf(item)) return null;
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = {};
  // YouTube's media:description is always plain text (YouTube allows no markup in it): as
  // HTML, its lines and links survive, and a "<" in it stays a "<".
  if (item.summary) out.summary = describe(item.summary);
  if (isShortLink(item.url)) Object.assign(out, { videoKind: 'Short' }, asShort(shorts));
  return out;
}

/**
 * Lengths, and live or premiere, from YouTube's API (the relay's /videos), filled into a
 * feed's new items in place. A Short stays a Short.
 * @param {import('../../core/feed-parse.js').ParsedItem[]} items
 * @param {{ id: string, duration: number | null, kind: string | null }[]} details
 */
export function applyDetails(items, details) {
  const byId = new Map(details.map((d) => [d.id, d]));
  for (const it of items) {
    const d = byId.get(videoIdOf(it) ?? '');
    if (!d) continue;
    if (d.duration && d.duration > 0) it.duration = d.duration;
    if (d.kind && it.videoKind !== 'Short') it.videoKind = d.kind;
  }
  return items;
}

/**
 * A video from a page of a channel's uploads (the relay's /list) as an item, the same as
 * the feed would give it: the same id ("yt:video:<id>"), so it's never in the library twice.
 * @param {{ id: string, title: string, description: string | null, publishedAt: number | null, image: string | null, channel: string | null, duration: number | null, kind: string | null }} v
 * @param {Shorts} shorts
 * @returns {import('../../core/feed-parse.js').ParsedItem}
 */
export function fromList(v, shorts) {
  const short = !v.kind && v.duration != null && v.duration > 0 && v.duration <= SHORT_SECONDS;
  return {
    externalId: `yt:video:${v.id}`,
    url: short ? `https://www.youtube.com/shorts/${v.id}` : watchUrl(v.id),
    name: v.title || v.id,
    author: v.channel,
    publishedAt: v.publishedAt ?? 0,
    updatedAt: null,
    summary: describe(v.description),
    content: null,
    image: v.image,
    enclosure: null,
    categories: [],
    startTime: null,
    endTime: null,
    allDay: false,
    location: null,
    duration: v.duration,
    commentsUrl: null,
    transcriptUrl: null,
    chaptersUrl: null,
    extra: { 'yt:videoId': v.id },
    videoKind: short ? 'Short' : v.kind,
    ...(short ? asShort(shorts) : {}),
  };
}

/**
 * A video's details fetched again (core/platform-refresh.js), as the columns its
 * put carries: everything that came from YouTube, as YouTube has it now. A Short stays a
 * Short (that came from the feed's link). Gone (deleted, or private now): all of it goes,
 * and the title becomes the video's address, which is all that's left of it.
 * @param {{ videoKind: string | null }} item
 * @param {string} id
 * @param {{ title: string, description: string | null, image: string | null, channel: string | null, duration: number | null, kind: string | null } | null} v YouTube's answer, null when it's gone
 * @returns {{ values: Record<string, unknown>, gone?: boolean }}
 */
export function refreshed(item, id, v) {
  const short = item.videoKind === 'Short';
  if (!v) {
    return {
      gone: true,
      values: { Name: watchUrl(id).replace(/^https:\/\/www\./, ''), AuthorName: null, DurationSeconds: null, VideoKind: short ? 'Short' : null, 'ItemBodies.Summary': null, 'ItemBodies.ImageURL': null },
    };
  }
  return {
    values: {
      Name: (v.title || id).slice(0, 500), AuthorName: v.channel, DurationSeconds: v.duration && v.duration > 0 ? v.duration : null,
      VideoKind: short ? 'Short' : v.kind, 'ItemBodies.Summary': describe(v.description), 'ItemBodies.ImageURL': v.image,
    },
  };
}

/** The address YouTube's player is framed from (3.10.6), with the options it takes. */
export function embedUrl(/** @type {{ host: string, id: string, origin: string, start?: number, autoplay?: boolean, captions?: boolean, mute?: boolean, language?: string }} */ o) {
  const q = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', iv_load_policy: '3', origin: o.origin });
  if (o.start && o.start > 0) q.set('start', String(Math.floor(o.start)));
  if (o.autoplay) q.set('autoplay', '1');
  if (o.captions) { q.set('cc_load_policy', '1'); q.set('cc_lang_pref', o.language ?? 'en'); }
  if (o.mute) q.set('mute', '1');
  return `${o.host}/embed/${o.id}?${q}`;
}
