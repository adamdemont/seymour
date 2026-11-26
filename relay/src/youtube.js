// YouTube with Seymour's key (3.10.2 to 3.10.4; docs/modules/3.10-video.md, docs/api-access.md).
//
//   GET /api/svc/youtube/channel?handle=@name | user=name | video=ID
//       → { channelId, title, image }                                    1 unit, kept a day
//   GET /api/svc/youtube/list?playlist=UU…|PL…[&page=token]
//       → { videos: [{ id, title, description, publishedAt, image, channel, duration, kind }], next, total }
//                                                                        2 units, kept 6 hours (the newest page 15 minutes)
//   GET /api/svc/youtube/playlists?channel=UC…
//       → { playlists: [{ id, title, count, image }] }                   1 unit, kept a day
//   GET /api/svc/youtube/videos?ids=a,b,c (up to 50)[&full=1]
//       → { videos: [{ id, duration, kind }] }                           1 unit, kept an hour
//         full: each also with title, description, publishedAt, image and channel, as /list
//         gives them, for fetching a video's details again (core/platform-refresh.js). A
//         video that's gone (deleted, or private now) isn't in the answer.
//
// The questions and what's kept of the answers are in youtube-data.js, shared with a
// device that asks YouTube itself with your own key (0.11.2); here they're asked with
// Seymour's. The key (YOUTUBE_API_KEY, a Cloudflare secret) is added here and never
// leaves: no answer, error or header carries it, nor the address it was sent to. A device
// may ask 30 times a minute across the three (LIMIT_SERVICE). The same question is
// answered from Cloudflare's cache, so people following the same channel share one lookup
// of the 10,000 units a day.
//
// When the day's units are used up, YouTube says quotaExceeded until midnight in
// California; the relay then answers over_limit with that time, and stops asking YouTube
// until it passes (in this copy of the Worker), so nothing is spent on refusals.
// /api/config says so too, so every copy of Seymour pauses YouTube until then (0.11.3).

import { USER_AGENT } from './fetcher.js';
import { YOUTUBE_API, YOUTUBE_LIMITS, YOUTUBE_QUESTIONS, Refused, refusalOf, reasonIn, isoSeconds, kindOf, shapeOf } from './youtube-data.js';

export { isoSeconds, kindOf, shapeOf };

export const YOUTUBE = {
  api: YOUTUBE_API,
  timeoutMs: 10_000,
  cacheSeconds: { channel: 86_400, list: 6 * 3600, newest: 900, videos: 3600, playlists: 86_400 },
  perPage: YOUTUBE_LIMITS.perPage,
  maxIds: YOUTUBE_LIMITS.maxIds,
  perDeviceMinute: 30,
  description: YOUTUBE_LIMITS.description,
};

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});

/** Whether Seymour's key is set on this relay (/api/config says so to the app). */
export const youtubeReady = (env) => Boolean(env.YOUTUBE_API_KEY);

/** The next midnight in California, when YouTube's daily units start again. */
export function nextPacificMidnight(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const there = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = there - Math.floor(now / 1000) * 1000;
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day + 1) - offset;
}

// Units used up: until when, in this copy of the Worker.
let quotaUntil = 0;
/** For the tests: forget a used-up day. */
export function forgetQuota() { quotaUntil = 0; }
/** When Seymour's shared units come back, if this copy of the Worker has seen them used up. */
export const youtubeQuotaUntil = () => (quotaUntil > Date.now() ? quotaUntil : null);

/** Asks YouTube one thing with Seymour's key; its problems as plain codes, never its words. */
const callWith = (env) => async (path, params) => {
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
  try { reason = reasonIn(await r.json()); } catch { /* not JSON: nothing to read */ }
  const refused = refusalOf(r.status, reason);
  if (refused.code === 'over_limit') {
    quotaUntil = nextPacificMidnight();
    refused.extra = { resetsAt: quotaUntil };
  }
  throw refused;
};

const ROUTES = {
  channel: { run: YOUTUBE_QUESTIONS.channel, seconds: () => YOUTUBE.cacheSeconds.channel, key: (q) => ['handle', 'user', 'video'].map((k) => (q.has(k) ? `${k}=${encodeURIComponent(k === 'video' ? q.get(k) : q.get(k).toLowerCase().replace(/^@/, ''))}` : '')).join('') },
  list: { run: YOUTUBE_QUESTIONS.list, seconds: (q) => (q.get('page') ? YOUTUBE.cacheSeconds.list : YOUTUBE.cacheSeconds.newest), key: (q) => `playlist=${encodeURIComponent(q.get('playlist') ?? '')}&page=${encodeURIComponent(q.get('page') ?? '')}` },
  playlists: { run: YOUTUBE_QUESTIONS.playlists, seconds: () => YOUTUBE.cacheSeconds.playlists, key: (q) => `channel=${encodeURIComponent(q.get('channel') ?? '')}` },
  videos: { run: YOUTUBE_QUESTIONS.videos, seconds: () => YOUTUBE.cacheSeconds.videos, key: (q) => `ids=${encodeURIComponent((q.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean).sort().join(','))}${q.get('full') === '1' ? '&full=1' : ''}` },
};

export const youtubeRoute = (pathname) => {
  const m = /^\/api\/svc\/youtube\/(channel|list|videos|playlists)$/.exec(pathname);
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
    body = await route.run(callWith(env), url.searchParams);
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
