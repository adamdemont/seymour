// A YouTube channel's or playlist's feed when YouTube won't send it to the relay.
//
// YouTube's own feeds (www.youtube.com/feeds/videos.xml?channel_id=UC… or ?playlist_id=…)
// don't let web pages read them, so the app gets them through the relay. But YouTube often
// answers servers in data centers, Cloudflare's included, with 404 or 500 for feeds that
// are fine. When it does, the relay asks the YouTube Data API for the same videos (a
// channel's uploads are its "UU" playlist) with Seymour's key, through the cached
// /api/svc/youtube/list route, and answers with Atom in YouTube's own shape, so the app
// reads it like the real feed. YouTube's feed is always tried first: the stand-in costs
// units from the shared allowance (2 a lookup, shared by everyone for 15 minutes).

import { youtube, youtubeReady } from './youtube.js';

/** As many videos as YouTube's own feed carries. */
export const STAND_IN_VIDEOS = 15;

/**
 * The playlist behind a YouTube feed address, or null if it isn't one.
 * @param {string} address
 * @returns {{ playlist: string, channelId: string | null } | null}
 */
export function youtubeFeedAsk(address) {
  let u;
  try { u = new URL(address); } catch { return null; }
  if (u.protocol !== 'https:' || !/^(www\.)?youtube\.com$/.test(u.hostname) || u.pathname !== '/feeds/videos.xml') return null;
  const channel = u.searchParams.get('channel_id');
  if (channel && /^UC[\w-]{20,40}$/.test(channel)) return { playlist: `UU${channel.slice(2)}`, channelId: channel };
  const playlist = u.searchParams.get('playlist_id');
  if (playlist && /^[\w-]{10,64}$/.test(playlist)) return { playlist, channelId: null };
  return null;
}

const esc = (/** @type {unknown} */ s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const iso = (/** @type {number | null} */ ms) => new Date(Number.isFinite(ms) ? /** @type {number} */ (ms) : 0).toISOString();

/**
 * Atom in the shape of YouTube's own feed, from a page of the list route.
 * @param {string} address @param {{ playlist: string, channelId: string | null }} ask
 * @param {{ id: string, title: string, description?: string | null, publishedAt: number | null, image?: string | null, channel?: string | null }[]} videos
 */
export function youtubeAtom(address, ask, videos) {
  const kept = videos.slice(0, STAND_IN_VIDEOS);
  const name = kept.find((v) => v.channel)?.channel ?? '';
  const home = ask.channelId ? `https://www.youtube.com/channel/${ask.channelId}` : `https://www.youtube.com/playlist?list=${ask.playlist}`;
  const newest = Math.max(0, ...kept.map((v) => v.publishedAt ?? 0));
  const entries = kept.map((v) => [
    '<entry>',
    `<id>yt:video:${esc(v.id)}</id>`,
    `<yt:videoId>${esc(v.id)}</yt:videoId>`,
    ask.channelId ? `<yt:channelId>${esc(ask.channelId)}</yt:channelId>` : '',
    `<title>${esc(v.title)}</title>`,
    `<link rel="alternate" href="https://www.youtube.com/watch?v=${esc(v.id)}"/>`,
    v.channel ? `<author><name>${esc(v.channel)}</name></author>` : '',
    `<published>${iso(v.publishedAt)}</published>`,
    `<updated>${iso(v.publishedAt)}</updated>`,
    '<media:group>',
    `<media:title>${esc(v.title)}</media:title>`,
    v.image ? `<media:thumbnail url="${esc(v.image)}"/>` : '',
    `<media:description>${esc(v.description ?? '')}</media:description>`,
    '</media:group>',
    '</entry>',
  ].join('')).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">\n'
    + `<link rel="self" href="${esc(address)}"/>\n`
    + `<id>yt:${ask.channelId ? `channel:${esc(ask.channelId)}` : `playlist:${esc(ask.playlist)}`}</id>\n`
    + (ask.channelId ? `<yt:channelId>${esc(ask.channelId)}</yt:channelId>\n` : `<yt:playlistId>${esc(ask.playlist)}</yt:playlistId>\n`)
    + `<title>${esc(name)}</title>\n`
    + `<link rel="alternate" href="${esc(home)}"/>\n`
    + (name ? `<author><name>${esc(name)}</name></author>\n` : '')
    + `<updated>${iso(newest)}</updated>\n`
    + `${entries}\n</feed>\n`;
}

/**
 * The stand-in for a YouTube feed YouTube wouldn't send: its Atom as bytes, or null when
 * the address isn't a YouTube feed, the relay has no key, or the API can't say either.
 * @param {string} address @param {any} env @param {any} ctx @param {string} origin
 */
export async function youtubeStandIn(address, env, ctx, origin) {
  const ask = youtubeFeedAsk(address);
  if (!ask || !youtubeReady(env)) return null;
  try {
    const r = await youtube(null, env, ctx, new URL(`${origin}/api/svc/youtube/list?playlist=${encodeURIComponent(ask.playlist)}`), 'list');
    if (!r.ok) return null;
    const body = await r.json();
    if (!Array.isArray(body?.videos)) return null;
    return new TextEncoder().encode(youtubeAtom(address, ask, body.videos));
  } catch {
    return null;
  }
}
