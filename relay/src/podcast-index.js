// Podcast search by name with Seymour's Podcast Index key (3.5.2; docs/api-access.md).
//
//   GET /api/svc/podcastIndex/search?q=words  →  { feeds: [{ id, title, url, author, image, episodeCount, language, lastUpdateTime }] }
//
//   ... &by=person  →  { episodes: [...] } the episodes whose credits name that person (the new app, C06-14 and C09-11)
//   ... &by=topic   →  { feeds: [...] } the shows most talked about under one of its categories, in q (C06-17)
//
// The key and secret (PODCASTINDEX_KEY, PODCASTINDEX_SECRET, Cloudflare secrets) never
// leave the relay: each request to Podcast Index is signed with them and the time, as its
// API asks (sha1 of key, secret and the Unix time). A device may search 30 times a minute
// (LIMIT_SERVICE); the same words within an hour are answered from Cloudflare's cache,
// so popular searches cost Podcast Index one request. Only what the app shows is passed on.
//
// Your own key (0.11.2): when Podcast Index doesn't let the page ask it directly, the
// device sends its own signature here instead, as three headers: x-seymour-auth-key (your
// key), x-seymour-auth-date (the time) and x-seymour-auth (sha1 of your key, your secret
// and the time, worked out on the device). The relay passes them on for that one request
// and keeps nothing: your secret never leaves the device, and the signature is good for a
// few minutes only. Such a search doesn't count against the shared allowance.

import { USER_AGENT } from './fetcher.js';

export const PODCAST_INDEX = { api: 'https://api.podcastindex.org/api/1.0/search/byterm', max: 25, maxEpisodes: 40, cacheSeconds: 3600, perDeviceMinute: 30, timeoutMs: 10_000 };

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});

async function sha1(text) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/** Podcast Index's answer, cut to what Add shows. */
export function trimmed(data) {
  const feeds = Array.isArray(data?.feeds) ? data.feeds : [];
  return {
    feeds: feeds.slice(0, PODCAST_INDEX.max).map((f) => ({
      id: num(f.id), title: str(f.title), url: str(f.url, 2000), author: str(f.author) ?? str(f.ownerName),
      image: str(f.artwork, 2000) ?? str(f.image, 2000), episodeCount: num(f.episodeCount), language: str(f.language, 20), lastUpdateTime: num(f.lastUpdateTime),
    })).filter((f) => f.title && f.url),
  };
}

const plain = (/** @type {unknown} */ v) => ` ${String(v ?? '').replace(/<[^>]*>/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/**
 * Episodes that name a person, cut to what the app keeps. The directory drops some words from a
 * question ("Roman Mars" answers with every Roman), so only those with the whole name are passed on.
 */
export function trimmedEpisodes(data, q = '') {
  const name = plain(q);
  const items = (Array.isArray(data?.items) ? data.items : []).filter((e) => name.trim() === '' || [e.title, e.description, e.feedTitle, e.feedAuthor, ...(Array.isArray(e.persons) ? e.persons.map((/** @type {any} */ p) => p?.name) : [])].some((v) => plain(v).includes(name)));
  return {
    episodes: items.slice(0, PODCAST_INDEX.maxEpisodes).map((e) => ({
      id: num(e.id), title: str(e.title), link: str(e.link, 2000), guid: str(e.guid), at: num(e.datePublished), seconds: num(e.duration), about: str(e.description, 600),
      audio: str(e.enclosureUrl, 2000), show: str(e.feedTitle), feed: str(e.feedUrl, 2000), author: str(e.feedAuthor),
    })).filter((e) => e.title && e.feed),
  };
}

/** Popular shows under a topic, less religious ones, which Seymour doesn't suggest (December 19). Searching for one by name still finds it. */
export function trimmedTopic(data) {
  const faith = /^(religion|spirituality|buddhism|christianity|hinduism|islam|judaism)$/i;
  const feeds = Array.isArray(data?.feeds) ? data.feeds : [];
  return trimmed({ feeds: feeds.filter((f) => !Object.values(f?.categories ?? {}).some((c) => faith.test(String(c)))) });
}

/** What may be asked besides words: where, under which name, and how the answer is cut. */
const BY = {
  term: { path: '/search/byterm', q: 'q', cut: trimmed },
  person: { path: '/search/byperson', q: 'q', cut: trimmedEpisodes, max: 100, joined: true, v: 2 },
  topic: { path: '/podcasts/trending', q: 'cat', more: '&lang=en', cut: trimmedTopic, max: 50, v: 2 },
};

/** Whether Seymour's key is set on this relay (/api/config says so to the app). */
export const podcastIndexReady = (env) => Boolean(env.PODCASTINDEX_KEY && env.PODCASTINDEX_SECRET);

/** How far a signature's time may be from the relay's, as Podcast Index itself allows. */
const SIGNED_WITHIN_S = 5 * 60;

/**
 * Your own key's signature, if the device sent one: null when it didn't, 'bad' when what
 * it sent can't be a signature (or is too old or too new to pass on).
 * @returns {{ key: string, date: string, hash: string } | 'bad' | null}
 */
export function ownSignature(request, now = Date.now()) {
  const key = request.headers.get('x-seymour-auth-key');
  const date = request.headers.get('x-seymour-auth-date');
  const hash = request.headers.get('x-seymour-auth');
  if (key == null && date == null && hash == null) return null;
  if (!/^[A-Za-z0-9]{8,64}$/.test(key ?? '') || !/^\d{10}$/.test(date ?? '') || !/^[0-9a-f]{40}$/.test(hash ?? '')) return 'bad';
  if (Math.abs(Number(date) - now / 1000) > SIGNED_WITHIN_S) return 'bad';
  return { key, date, hash };
}

export async function podcastIndexSearch(request, env, ctx, url, own = null) {
  if (!own && !podcastIndexReady(env)) return answer({ error: 'not_configured', error_description: "Podcast Index isn't set up on this relay." }, 503);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q) return answer({ error: 'invalid_request', error_description: 'Send the words to search for as q.' }, 400);
  const way = url.searchParams.get('by') ?? 'term';
  const by = Object.hasOwn(BY, way) ? BY[way] : null;
  if (!by) return answer({ error: 'invalid_request', error_description: 'by is term, person or topic.' }, 400);
  // The same words, whatever their case, share one cached answer.
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/podcastIndex/search?v=${by.v ?? 1}&${way === 'term' ? '' : `by=${way}&`}q=${encodeURIComponent(q.toLowerCase())}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  const now = String(Math.floor(Date.now() / 1000));
  const signed = own
    ? { 'x-auth-key': own.key, 'x-auth-date': own.date, authorization: own.hash }
    : { 'x-auth-key': env.PODCASTINDEX_KEY, 'x-auth-date': now, authorization: await sha1(env.PODCASTINDEX_KEY + env.PODCASTINDEX_SECRET + now) };
  const ask = async (/** @type {string} */ words) => {
    let r;
    try {
      r = await fetch(`${PODCAST_INDEX.api.replace('/search/byterm', by.path)}?${by.q}=${encodeURIComponent(words)}&max=${by.max ?? PODCAST_INDEX.max}${by.more ?? ''}`, {
        headers: { 'user-agent': USER_AGENT, accept: 'application/json', ...signed },
        signal: AbortSignal.timeout(PODCAST_INDEX.timeoutMs),
      });
    } catch {
      return { no: answer({ error: 'unavailable', error_description: "Podcast Index didn't answer." }, 502) };
    }
    if (!r.ok) {
      r.body?.cancel();
      // Your own key refused is yours to fix; Seymour's refused reads as not set up.
      if (own && (r.status === 401 || r.status === 403)) return { no: answer({ error: 'key_rejected', error_description: 'Podcast Index refused your key.' }, 403) };
      return { no: answer({ error: 'unavailable', error_description: `Podcast Index answered ${r.status}.` }, r.status === 401 ? 503 : 502) };
    }
    try { return { body: by.cut(await r.json(), q) }; } catch { return { no: answer({ error: 'unavailable', error_description: 'Podcast Index sent an unreadable answer.' }, 502) }; }
  };
  const first = await ask(q);
  if (first.no) return first.no;
  let body = first.body;
  let sure = true;
  // Nobody by the whole name: the directory may have dropped half of it. Shows tag people as one word too ("romanmars").
  if (by.joined && !body.episodes.length && q.includes(' ')) {
    const second = await ask(q.replace(/[^\p{L}\p{N}]+/gu, ''));
    if (second.no) sure = false; else body = second.body;
  }
  // "None" is kept only when both questions were answered.
  if (cache && sure) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${PODCAST_INDEX.cacheSeconds}`)));
  return answer(body);
}
