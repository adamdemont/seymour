// What Seymour asks YouTube's Data API and what it keeps of the answers (3.10.2 to 3.10.4),
// apart from where the key comes from. The relay asks with Seymour's key (youtube.js); a
// device with your own key asks YouTube itself, straight from the page, with the same
// questions and the same answers (modules/3.10-video/own-key.js, 0.11.2). Each question
// is given `call`, which asks YouTube one thing with whichever key and throws a Refused.
//
//   channel  ?handle=@name | user=name | video=ID  → { channelId, title, image }   1 unit
//   list     ?playlist=UU…|PL…[&page=token]        → { videos, next, total }      2 units
//   videos   ?ids=a,b,c (up to 50)[&full=1]        → { videos: [{ id, duration, kind }] }  1 unit
//            full: each also with title, description, publishedAt, image and channel, as
//            list gives them, for fetching a video's details again (core/platform-refresh.js).
//            A video that's gone (deleted, or private now) isn't in the answer.
//   playlists ?channel=UC…                         → { playlists: [{ id, title, count, image }] }  1 unit
//            a channel's own playlists, the 25 most recent, empty ones left out.

export const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';
export const YOUTUBE_LIMITS = { perPage: 50, maxIds: 50, description: 5000 };

export class Refused extends Error {
  /**
   * @param {string} code over_limit, slow_down, not_configured, not_found, invalid_request or unavailable
   * @param {number} status the HTTP status the relay answers with
   * @param {Record<string, unknown>} [extra]
   */
  constructor(code, status, extra = {}) { super(code); this.code = code; this.status = status; this.extra = extra; }
}

// The day's units used up, which lasts until midnight in California; and asking too fast,
// which passes in seconds, so the device is told to slow down rather than stop for the day.
const QUOTA = new Set(['quotaExceeded', 'dailyLimitExceeded']);
const TOO_FAST = new Set(['rateLimitExceeded', 'userRateLimitExceeded']);
const KEY = new Set(['keyInvalid', 'keyExpired', 'accessNotConfigured', 'ipRefererBlocked', 'API_KEY_INVALID', 'API_KEY_SERVICE_BLOCKED', 'API_KEY_HTTP_REFERRER_BLOCKED']);
const MISSING = new Set(['playlistNotFound', 'playlistItemsNotAccessible', 'channelNotFound', 'videoNotFound']);

/**
 * What a refusal from YouTube means, from its status and the reason in its error, as plain
 * codes: never YouTube's own words.
 * @param {number} status
 * @param {string} reason
 */
export function refusalOf(status, reason) {
  if (QUOTA.has(reason)) return new Refused('over_limit', 503);
  if (TOO_FAST.has(reason)) return new Refused('slow_down', 429);
  if (KEY.has(reason)) return new Refused('not_configured', 503);
  if (status === 404 || MISSING.has(reason)) return new Refused('not_found', 404);
  return new Refused('unavailable', 502);
}

/** The reason in a YouTube error's body, or ''. @param {any} body */
export const reasonIn = (body) => String(body?.error?.errors?.[0]?.reason ?? body?.error?.details?.[0]?.reason ?? body?.error?.status ?? '');

/** @param {unknown} v */
const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** "PT1H2M3S" → 3723; "P0D" (a stream not yet over) → null. @param {unknown} s */
export function isoSeconds(s) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(s ?? ''));
  if (!m) return null;
  const n = Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Math.round(Number(m[4] ?? 0));
  return n > 0 ? n : null;
}

/** Shorts run up to three minutes (YouTube's rule since October 2024). */
export const SHORT_MAX_SECONDS = 180;

/**
 * Which way up a video is, from the player shape the API gives when asked for a size
 * (player.embedWidth and embedHeight, for the same 1 unit): tall, wide, or unknown.
 * @param {any} v @returns {'tall' | 'wide' | null}
 */
export function shapeOf(v) {
  const w = Number(v?.player?.embedWidth);
  const h = Number(v?.player?.embedHeight);
  if (!(w > 0 && h > 0)) return null;
  return h > w ? 'tall' : 'wide';
}

/**
 * Live or Premiere, from a video's liveStreamingDetails: a premiere has its whole length
 * before and while it airs, a live stream none. Once either is over the API can't tell
 * them apart, so both read as Live. Otherwise a tall video of three minutes or less is a
 * Short (YouTube's feeds and API don't say so outright).
 * @param {any} v
 */
export function kindOf(v) {
  const live = v?.liveStreamingDetails;
  if (live && typeof live === 'object') {
    if (!live.actualEndTime && isoSeconds(v.contentDetails?.duration)) return 'Premiere';
    return 'Live';
  }
  const s = isoSeconds(v?.contentDetails?.duration);
  return s != null && s <= SHORT_MAX_SECONDS && shapeOf(v) === 'tall' ? 'Short' : null;
}

/** @typedef {(path: string, params: Record<string, string | number | null>) => Promise<any>} Call */

/** @param {any} t */
const thumb = (t) => str(t?.high?.url, 2000) ?? str(t?.medium?.url, 2000) ?? str(t?.default?.url, 2000);

/** A channel by its @handle, its old username, or one of its videos. @param {Call} call @param {URLSearchParams} q */
async function channel(call, q) {
  const handle = q.get('handle');
  const user = q.get('user');
  const video = q.get('video');
  if (handle != null) {
    if (!/^@?[\w.-]{3,30}$/.test(handle)) throw new Refused('invalid_request', 400);
    const data = await call('channels', { part: 'snippet', forHandle: handle.startsWith('@') ? handle : `@${handle}` });
    const c = data?.items?.[0];
    if (!c?.id) throw new Refused('not_found', 404);
    return { channelId: c.id, title: str(c.snippet?.title), image: thumb(c.snippet?.thumbnails) };
  }
  if (user != null) {
    if (!/^[\w.-]{1,100}$/.test(user)) throw new Refused('invalid_request', 400);
    const data = await call('channels', { part: 'snippet', forUsername: user });
    const c = data?.items?.[0];
    if (!c?.id) throw new Refused('not_found', 404);
    return { channelId: c.id, title: str(c.snippet?.title), image: thumb(c.snippet?.thumbnails) };
  }
  if (video != null) {
    if (!/^[\w-]{11}$/.test(video)) throw new Refused('invalid_request', 400);
    const data = await call('videos', { part: 'snippet', id: video });
    const v = data?.items?.[0];
    if (!v?.snippet?.channelId) throw new Refused('not_found', 404);
    return { channelId: v.snippet.channelId, title: str(v.snippet.channelTitle), image: null };
  }
  throw new Refused('invalid_request', 400);
}

/**
 * Lengths and live or premiere for up to 50 videos, by id; with full, the rest of what they
 * are (still 1 unit).
 * @param {Call} call @param {string[]} ids
 * @returns {Promise<Map<string, { id: string, duration: number | null, kind: string | null } & Record<string, unknown>>>}
 */
async function details(call, ids, full = false) {
  if (!ids.length) return new Map();
  // The player part with a size gives each video's shape, which tells a Short (still 1 unit).
  const data = await call('videos', { part: `${full ? 'snippet,' : ''}contentDetails,liveStreamingDetails,player`, id: ids.join(','), maxResults: YOUTUBE_LIMITS.maxIds, maxWidth: 360, maxHeight: 360 });
  const out = new Map();
  for (const v of Array.isArray(data?.items) ? data.items : []) {
    if (typeof v?.id !== 'string') continue;
    /** @type {{ id: string, duration: number | null, kind: string | null } & Record<string, unknown>} */
    const d = { id: v.id, duration: kindOf(v) === 'Live' && !v.liveStreamingDetails?.actualEndTime ? null : isoSeconds(v.contentDetails?.duration), kind: kindOf(v) };
    // Only when known, so the app's own guess by length steps aside.
    const shape = shapeOf(v);
    if (shape) d.shape = shape;
    if (full) {
      const s = v.snippet ?? {};
      const at = Date.parse(s.publishedAt ?? '');
      Object.assign(d, {
        title: str(s.title) ?? v.id, description: str(s.description, YOUTUBE_LIMITS.description), publishedAt: Number.isFinite(at) ? at : null,
        image: thumb(s.thumbnails), channel: str(s.channelTitle),
      });
    }
    out.set(v.id, d);
  }
  return out;
}

const ID = /^[\w-]{11}$/;

/** A page of a playlist (a channel's uploads are its "UU" playlist), with each video's length. @param {Call} call @param {URLSearchParams} q */
async function list(call, q) {
  const playlist = q.get('playlist') ?? '';
  const page = q.get('page');
  if (!/^[\w-]{10,64}$/.test(playlist) || (page != null && !/^[\w-]{1,200}$/.test(page))) throw new Refused('invalid_request', 400);
  const data = await call('playlistItems', { part: 'snippet,contentDetails', playlistId: playlist, maxResults: YOUTUBE_LIMITS.perPage, pageToken: page || null });
  const items = (Array.isArray(data?.items) ? data.items : []).filter((/** @type {any} */ it) => ID.test(it?.contentDetails?.videoId ?? ''));
  const more = await details(call, items.map((/** @type {any} */ it) => it.contentDetails.videoId));
  // Private and deleted videos stay in a playlist, but videos.list doesn't return them.
  const videos = items.filter((/** @type {any} */ it) => more.has(it.contentDetails.videoId)).map((/** @type {any} */ it) => {
    const s = it.snippet ?? {};
    const id = it.contentDetails.videoId;
    const at = Date.parse(it.contentDetails.videoPublishedAt ?? s.publishedAt ?? '');
    const d = /** @type {{ duration: number | null, kind: string | null }} */ (more.get(id));
    return {
      id, title: str(s.title) ?? id, description: str(s.description, YOUTUBE_LIMITS.description), publishedAt: Number.isFinite(at) ? at : null,
      image: thumb(s.thumbnails), channel: str(s.videoOwnerChannelTitle) ?? str(s.channelTitle), duration: d.duration, kind: d.kind,
    };
  });
  return { videos, next: str(data?.nextPageToken, 200), total: Number.isFinite(Number(data?.pageInfo?.totalResults)) ? Number(data.pageInfo.totalResults) : null };
}

/** @param {Call} call @param {URLSearchParams} q */
async function videos(call, q) {
  const ids = [...new Set((q.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (!ids.length || ids.length > YOUTUBE_LIMITS.maxIds || !ids.every((id) => ID.test(id))) throw new Refused('invalid_request', 400);
  const found = await details(call, ids.sort(), q.get('full') === '1');
  return { videos: [...found.values()] };
}

/** A channel's own playlists, to follow one on its own (11.7). @param {Call} call @param {URLSearchParams} q */
async function playlists(call, q) {
  const channel = q.get('channel') ?? '';
  if (!/^UC[\w-]{20,40}$/.test(channel)) throw new Refused('invalid_request', 400);
  const data = await call('playlists', { part: 'snippet,contentDetails', channelId: channel, maxResults: 25 });
  const list = (Array.isArray(data?.items) ? data.items : [])
    .filter((/** @type {any} */ p) => /^[\w-]{10,64}$/.test(p?.id ?? '') && Number(p?.contentDetails?.itemCount) > 0)
    .map((/** @type {any} */ p) => ({ id: p.id, title: str(p.snippet?.title, 200) ?? p.id, count: Number(p.contentDetails.itemCount), image: thumb(p.snippet?.thumbnails) }));
  return { playlists: list };
}

/** The questions, by name. @type {Record<'channel' | 'list' | 'videos' | 'playlists', (call: Call, q: URLSearchParams) => Promise<any>>} */
export const YOUTUBE_QUESTIONS = { channel, list, videos, playlists };
