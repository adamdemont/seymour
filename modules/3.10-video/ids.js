// YouTube's IDs and addresses (3.10.2): what a person might paste into Add, the feed each
// leads to, the platform's id for a feed, and the video an item is. Pure and small, so
// the manifest loads it with the app; looking anything up is the finder's (finder.js).

export const CHANNEL_ID = /^UC[\w-]{22}$/;
// Playlists: PL (made by people, 16 or 32 characters after it), UU (a channel's uploads),
// FL (old favorites) and OLAK5uy_ (albums). Mixes (RD) and private lists have no feed.
export const PLAYLIST_ID = /^(?:PL[\w-]{16}|PL[\w-]{32}|UU[\w-]{22}|FL[\w-]{22}|OLAK5uy_[\w-]{33})$/;
export const VIDEO_ID = /^[\w-]{11}$/;
// An @handle alone; @name@server is a Mastodon handle, not this.
export const HANDLE = /^@[\w.-]{3,30}$/;

const YOUTUBE = new Set(['youtube.com', 'youtube-nocookie.com']);

export const channelFeed = (/** @type {string} */ id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
export const playlistFeed = (/** @type {string} */ id) => `https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`;
export const watchUrl = (/** @type {string} */ id) => `https://www.youtube.com/watch?v=${id}`;

/** An address as typed, or null: "youtube.com/@x" needs its https:// added. */
function addressOf(/** @type {string} */ s) {
  if (/\s/.test(s)) return null;
  try { return new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
}

const hostOf = (/** @type {URL} */ u) => u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');

/**
 * @typedef {object} Wanted what a typed YouTube thing names
 * @property {string} [channel] a channel ID
 * @property {string} [playlist] a playlist ID
 * @property {string} [handle] a handle ("@name"), looked up with Seymour's key
 * @property {string} [user] an old username (/user/name), looked up the same way
 * @property {string} [video] a video, whose channel is looked up
 */

/**
 * What a person typed in Add, as YouTube sees it, or null when it isn't YouTube's (or is
 * already a feed address, which the core reads as it is).
 * @param {string} text
 * @returns {Wanted | null}
 */
export function wanted(text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (CHANNEL_ID.test(s)) return { channel: s };
  if (HANDLE.test(s)) return { handle: s };
  if (PLAYLIST_ID.test(s)) return { playlist: s };
  const u = addressOf(s);
  if (!u) return null;
  const host = hostOf(u);
  const list = u.searchParams.get('list');
  const playlist = list && PLAYLIST_ID.test(list) ? list : undefined;
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return VIDEO_ID.test(id) ? { video: id, ...(playlist ? { playlist } : {}) } : null;
  }
  if (!YOUTUBE.has(host)) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  const [first = '', second = ''] = parts;
  if (first === 'feeds') return null;
  if (first === 'channel') return CHANNEL_ID.test(second) ? { channel: second } : null;
  if (first.startsWith('@')) return HANDLE.test(decodeURIComponent(first)) ? { handle: decodeURIComponent(first) } : null;
  if (first === 'user') return /^[\w.-]{1,100}$/.test(second) ? { user: second } : null;
  if (first === 'playlist') return playlist ? { playlist } : null;
  if (first === 'watch') {
    const id = u.searchParams.get('v') ?? '';
    if (VIDEO_ID.test(id)) return { video: id, ...(playlist ? { playlist } : {}) };
    return playlist ? { playlist } : null;
  }
  if (['shorts', 'live', 'embed', 'v'].includes(first)) return VIDEO_ID.test(second) ? { video: second } : null;
  // /c/name and other custom addresses: the core reads the page, which links its feed.
  return null;
}

/** Whether Add's box holds something this module turns into feeds (the finder's test). */
export const recognize = (/** @type {string} */ text) => wanted(text) !== null;

/** A YouTube feed's channel or playlist ID (Feeds.PlatformID), or null for any other address. */
export function platformIdOf(/** @type {string} */ url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!YOUTUBE.has(hostOf(u)) || u.pathname !== '/feeds/videos.xml') return null;
  const channel = u.searchParams.get('channel_id');
  if (channel && CHANNEL_ID.test(channel)) return channel;
  const playlist = u.searchParams.get('playlist_id');
  if (playlist && /^[\w-]{10,64}$/.test(playlist)) return playlist;
  return null;
}

/** Whether an address is a YouTube feed, and which kind. @returns {'channel' | 'playlist' | 'user' | null} */
export function youtubeFeedKind(/** @type {string} */ url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!YOUTUBE.has(hostOf(u)) || u.pathname !== '/feeds/videos.xml') return null;
  if (u.searchParams.has('playlist_id')) return 'playlist';
  if (u.searchParams.has('channel_id')) return 'channel';
  return u.searchParams.has('user') ? 'user' : null;
}

/** The playlist a platform id lists: a channel's uploads are its "UU" playlist. */
export const uploadsOf = (/** @type {string} */ platformId) => (CHANNEL_ID.test(platformId) ? `UU${platformId.slice(2)}` : platformId);

/**
 * The YouTube video an item is, from its link or its id in the feed ("yt:video:<id>"),
 * or null for a video somewhere else (Vimeo, PeerTube).
 * @param {{ url?: string | null, externalId?: string | null } | null | undefined} item
 */
export function videoIdOf(item) {
  const fromId = /^yt:video:([\w-]{11})$/.exec(String(item?.externalId ?? ''))?.[1];
  if (fromId) return fromId;
  const u = item?.url ? addressOf(item.url) : null;
  if (!u) return null;
  const host = hostOf(u);
  if (host === 'youtu.be') { const id = u.pathname.slice(1).split('/')[0]; return VIDEO_ID.test(id) ? id : null; }
  if (!YOUTUBE.has(host)) return null;
  if (u.pathname === '/watch') { const id = u.searchParams.get('v') ?? ''; return VIDEO_ID.test(id) ? id : null; }
  const m = /^\/(?:shorts|live|embed|v)\/([\w-]{11})(?:[/?#]|$)/.exec(u.pathname);
  return m ? m[1] : null;
}

/** Whether a feed links an item as a Short: YouTube's feeds point Shorts at /shorts/. */
export function isShortLink(/** @type {string | null | undefined} */ url) {
  const u = url ? addressOf(url) : null;
  return !!u && YOUTUBE.has(hostOf(u)) && u.pathname.startsWith('/shorts/');
}
