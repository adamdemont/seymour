// YouTube with Seymour's key (3.10.2 to 3.10.4; docs/modules/3.10-video.md, docs/api-access.md).
//
//   GET /api/svc/youtube/channel?handle=@name | user=name | video=ID
//       → { channelId, title, image }                                    1 unit, kept a day
//   GET /api/svc/youtube/list?playlist=UU…|PL…[&page=token]
//       → { videos: [{ id, title, description, publishedAt, image, channel, duration, kind }], next, total }
//                                                                        2 units, kept 6 hours (the newest page 15 minutes)
//   GET /api/svc/youtube/videos?ids=a,b,c (up to 50)[&full=1]
//       → { videos: [{ id, duration, kind }] }                           1 unit, kept an hour
//         full: each also with title, description, publishedAt, image and channel, as /list
//         gives them, for fetching a video's details again (core/platform-refresh.js). A
//         video that's gone (deleted, or private now) isn't in the answer.
//
// The key (YOUTUBE_API_KEY, a Cloudflare secret) is added here and never leaves: no answer,
// error or header carries it, nor the address it was sent to. A device may ask 30 times a
// minute across the three (LIMIT_SERVICE). The same question is answered from Cloudflare's
// cache, so people following the same channel share one lookup of the 10,000 units a day.
//
// When the day's units are used up, YouTube says quotaExceeded until midnight in
// California; the relay then answers over_limit with that time, and stops asking YouTube
// until it passes (in this copy of the Worker), so nothing is spent on refusals.

import { USER_AGENT } from './fetcher.js';

export const YOUTUBE = {
  api: 'https://www.googleapis.com/youtube/v3',
  timeoutMs: 10_000,
  cacheSeconds: { channel: 86_400, list: 6 * 3600, newest: 900, videos: 3600 },
  perPage: 50,
  maxIds: 50,
  perDeviceMinute: 30,
  description: 5000,
};

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});

/** Whether Seymour's key is set on this relay (/api/config says so to the app). */
export const youtubeReady = (env) => Boolean(env.YOUTUBE_API_KEY);

const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** "PT1H2M3S" → 3723; "P0D" (a stream not yet over) → null. */
export function isoSeconds(s) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(s ?? ''));
  if (!m) return null;
  const n = Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Math.round(Number(m[4] ?? 0));
  return n > 0 ? n : null;
}

/**
 * Live or Premiere, from a video's liveStreamingDetails: a premiere has its whole length
 * before and while it airs, a live stream none. Once either is over the API can't tell
 * them apart, so both read as Live.
 */
export function kindOf(v) {
  const live = v?.liveStreamingDetails;
  if (!live || typeof live !== 'object') return null;
  if (!live.actualEndTime && isoSeconds(v.contentDetails?.duration)) return 'Premiere';
  return 'Live';
}

/** The next midnight in California, when YouTube's daily units start again. */
export function nextPacificMidnight(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const there = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = there - Math.floor(now / 1000) * 1000;
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day + 1) - offset;
}

class Refused extends Error {
  constructor(code, status, extra = {}) { super(code); this.code = code; this.status = status; this.extra = extra; }
}

// Units used up: until when, in this copy of the Worker.
let quotaUntil = 0;
/** For the tests: forget a used-up day. */
export function forgetQuota() { quotaUntil = 0; }

// The day's units used up, which lasts until midnight in California; and asking too fast,
// which passes in seconds, so the device is told to slow down rather than stop for the day.
const QUOTA = new Set(['quotaExceeded', 'dailyLimitExceeded']);
const TOO_FAST = new Set(['rateLimitExceeded', 'userRateLimitExceeded']);
const KEY = new Set(['keyInvalid', 'keyExpired', 'accessNotConfigured', 'ipRefererBlocked', 'API_KEY_INVALID', 'API_KEY_SERVICE_BLOCKED']);
const MISSING = new Set(['playlistNotFound', 'playlistItemsNotAccessible', 'channelNotFound', 'videoNotFound']);

/** One call to YouTube's API with the key; its problems as plain codes, never its words. */
async function call(env, path, params) {
  if (quotaUntil > Date.now()) throw new Refused('over_limit', 503, { resetsAt: quotaUntil });
  const u = new URL(`${YOUTUBE.api}/${path}`);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
  u.searchParams.set('key', env.YOUTUBE_API_KEY);
  let r;
  try {
    r = await fetch(u.href, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(YOUTUBE.timeoutMs) });
  } catch {
    throw new Refused('unavailable', 502);
  }
  if (r.ok) {
    try { return await r.json(); } catch { throw new Refused('unavailable', 502); }
  }
  let reason = '';
  try { const body = await r.json(); reason = String(body?.error?.errors?.[0]?.reason ?? body?.error?.details?.[0]?.reason ?? body?.error?.status ?? ''); } catch { /* not JSON: nothing to read */ }
  if (QUOTA.has(reason)) {
    quotaUntil = nextPacificMidnight();
    throw new Refused('over_limit', 503, { resetsAt: quotaUntil });
  }
  if (TOO_FAST.has(reason)) throw new Refused('slow_down', 429);
  if (KEY.has(reason)) throw new Refused('not_configured', 503);
  if (r.status === 404 || MISSING.has(reason)) throw new Refused('not_found', 404);
  throw new Refused('unavailable', 502);
}

const thumb = (t) => str(t?.high?.url, 2000) ?? str(t?.medium?.url, 2000) ?? str(t?.default?.url, 2000);

/** A channel by its @handle, its old username, or one of its videos. */
async function channel(env, url) {
  const q = url.searchParams;
  const handle = q.get('handle');
  const user = q.get('user');
  const video = q.get('video');
  if (handle != null) {
    if (!/^@?[\w.-]{3,30}$/.test(handle)) throw new Refused('invalid_request', 400);
    const data = await call(env, 'channels', { part: 'snippet', forHandle: handle.startsWith('@') ? handle : `@${handle}` });
    const c = data?.items?.[0];
    if (!c?.id) throw new Refused('not_found', 404);
    return { channelId: c.id, title: str(c.snippet?.title), image: thumb(c.snippet?.thumbnails) };
  }
  if (user != null) {
    if (!/^[\w.-]{1,100}$/.test(user)) throw new Refused('invalid_request', 400);
    const data = await call(env, 'channels', { part: 'snippet', forUsername: user });
    const c = data?.items?.[0];
    if (!c?.id) throw new Refused('not_found', 404);
    return { channelId: c.id, title: str(c.snippet?.title), image: thumb(c.snippet?.thumbnails) };
  }
  if (video != null) {
    if (!/^[\w-]{11}$/.test(video)) throw new Refused('invalid_request', 400);
    const data = await call(env, 'videos', { part: 'snippet', id: video });
    const v = data?.items?.[0];
    if (!v?.snippet?.channelId) throw new Refused('not_found', 404);
    return { channelId: v.snippet.channelId, title: str(v.snippet.channelTitle), image: null };
  }
  throw new Refused('invalid_request', 400);
}

/** Lengths and live or premiere for up to 50 videos, by id; with full, the rest of what they are (still 1 unit). */
async function details(env, ids, full = false) {
  if (!ids.length) return new Map();
  const data = await call(env, 'videos', { part: `${full ? 'snippet,' : ''}contentDetails,liveStreamingDetails`, id: ids.join(','), maxResults: YOUTUBE.maxIds });
  const out = new Map();
  for (const v of Array.isArray(data?.items) ? data.items : []) {
    if (typeof v?.id !== 'string') continue;
    const d = { id: v.id, duration: kindOf(v) === 'Live' && !v.liveStreamingDetails?.actualEndTime ? null : isoSeconds(v.contentDetails?.duration), kind: kindOf(v) };
    if (full) {
      const s = v.snippet ?? {};
      const at = Date.parse(s.publishedAt ?? '');
      Object.assign(d, {
        title: str(s.title) ?? v.id, description: str(s.description, YOUTUBE.description), publishedAt: Number.isFinite(at) ? at : null,
        image: thumb(s.thumbnails), channel: str(s.channelTitle),
      });
    }
    out.set(v.id, d);
  }
  return out;
}

const ID = /^[\w-]{11}$/;

/** A page of a playlist (a channel's uploads are its "UU" playlist), with each video's length. */
async function list(env, url) {
  const playlist = url.searchParams.get('playlist') ?? '';
  const page = url.searchParams.get('page');
  if (!/^[\w-]{10,64}$/.test(playlist) || (page != null && !/^[\w-]{1,200}$/.test(page))) throw new Refused('invalid_request', 400);
  const data = await call(env, 'playlistItems', { part: 'snippet,contentDetails', playlistId: playlist, maxResults: YOUTUBE.perPage, pageToken: page || null });
  const items = (Array.isArray(data?.items) ? data.items : []).filter((it) => ID.test(it?.contentDetails?.videoId ?? ''));
  const more = await details(env, items.map((it) => it.contentDetails.videoId));
  // Private and deleted videos stay in a playlist, but videos.list doesn't return them.
  const videos = items.filter((it) => more.has(it.contentDetails.videoId)).map((it) => {
    const s = it.snippet ?? {};
    const id = it.contentDetails.videoId;
    const at = Date.parse(it.contentDetails.videoPublishedAt ?? s.publishedAt ?? '');
    return {
      id, title: str(s.title) ?? id, description: str(s.description, YOUTUBE.description), publishedAt: Number.isFinite(at) ? at : null,
      image: thumb(s.thumbnails), channel: str(s.videoOwnerChannelTitle) ?? str(s.channelTitle), duration: more.get(id).duration, kind: more.get(id).kind,
    };
  });
  return { videos, next: str(data?.nextPageToken, 200), total: Number.isFinite(Number(data?.pageInfo?.totalResults)) ? Number(data.pageInfo.totalResults) : null };
}

async function videos(env, url) {
  const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (!ids.length || ids.length > YOUTUBE.maxIds || !ids.every((id) => ID.test(id))) throw new Refused('invalid_request', 400);
  const found = await details(env, ids.sort(), url.searchParams.get('full') === '1');
  return { videos: [...found.values()] };
}

const ROUTES = {
  channel: { run: channel, seconds: () => YOUTUBE.cacheSeconds.channel, key: (q) => ['handle', 'user', 'video'].map((k) => (q.has(k) ? `${k}=${encodeURIComponent(k === 'video' ? q.get(k) : q.get(k).toLowerCase().replace(/^@/, ''))}` : '')).join('') },
  list: { run: list, seconds: (q) => (q.get('page') ? YOUTUBE.cacheSeconds.list : YOUTUBE.cacheSeconds.newest), key: (q) => `playlist=${encodeURIComponent(q.get('playlist') ?? '')}&page=${encodeURIComponent(q.get('page') ?? '')}` },
  videos: { run: videos, seconds: () => YOUTUBE.cacheSeconds.videos, key: (q) => `ids=${encodeURIComponent((q.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean).sort().join(','))}${q.get('full') === '1' ? '&full=1' : ''}` },
};

export const youtubeRoute = (pathname) => {
  const m = /^\/api\/svc\/youtube\/(channel|list|videos)$/.exec(pathname);
  return m ? m[1] : null;
};

export async function youtube(request, env, ctx, url, name) {
  if (!youtubeReady(env)) return answer({ error: 'not_configured', error_description: "YouTube isn't set up on this relay." }, 503);
  const route = ROUTES[name];
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/youtube/${name}?v=1&${route.key(url.searchParams)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let body;
  try {
    body = await route.run(env, url);
  } catch (e) {
    if (!(e instanceof Refused)) return answer({ error: 'unavailable', error_description: "YouTube didn't answer." }, 502);
    const words = {
      over_limit: "Seymour's shared YouTube allowance is used up for today.",
      slow_down: 'YouTube is being asked too fast. Try again in a minute.',
      not_configured: "YouTube isn't set up on this relay.",
      not_found: 'YouTube has nothing at that address.',
      invalid_request: 'That isn\'t a YouTube handle, video or playlist.',
      unavailable: "YouTube didn't answer.",
    };
    return answer({ error: e.code, error_description: words[e.code] ?? words.unavailable, ...e.extra }, e.status);
  }
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${route.seconds(url.searchParams)}`)));
  return answer(body);
}
