// Checking sources in the new frame (0.4.3; docs/r2-plan.md): the tab in charge reads each
// source that's due through the fetch worker (workers/fetch.js: straight from the site when
// it allows it, otherwise through the relay), maps what's new with the section's mapping
// (db/v2/from-feed.js) and stores it through the write layer (db/v2/store.js). What a check
// learns about the source itself (health, when, the site's caching headers) is this
// device's own, written beside the merge. Each section's slice (R3 to R7) adds what its
// own fetcher knows; this is what every feed-based source shares.

import { effect } from '@preact/signals';
import { scriptURL } from '@core/trusted.js';
import { cleanForLibrary } from '@core/clean.js';
import * as store from '@db/v2/store.js';
import { FROM_FEED, videoIdOf, threadGrew, postMoved } from '@db/v2/from-feed.js';
import { urlKey } from '@db/v2/links.js';
import { between } from '@db/v2/position.js';
import { postsByThread, threadTitle } from '@core/forum-platform.js';
import workerUrl from '@workers/fetch.js?worker&url';
import { library } from './library.js';
import { pref } from './prefs.js';
import { noteRequest } from './requests-log.js';
import { refreshEventDates } from './event-dates.js';
import { syncOccasions } from './occasions.js';
import { keepStorage, online } from './app-shell.js';
import { isOn } from './sections-on.js';

const MINUTE = 60_000;
/** Until a source's next check, without its own: Settings, General (12.2), an hour unless changed. */
const usual = () => (Number(pref('general.checkEvery')) || 60) * MINUTE;
const AT_ONCE = 4;
const BATCH = 200;
const WEEK = 7 * 86_400_000;
/** The sections the most kept from a source applies to (12.15). */
const CAPPED = new Set(['Articles', 'Podcasts', 'Videos', 'Social']);
/** The setting that queues a section's new arrivals, for sources without their own rule. @type {Record<string, string>} */
const QUEUE_DEFAULT = { Podcasts: 'podcasts.autoQueue', Videos: 'videos.autoQueue' };
/** Failures in a row before a source shows in Needs attention. */
export const BROKEN_AFTER = 3;

/* ------------------------------------------------------------------ the fetch worker */

/** @type {Worker | null} */ let worker = null;
let seq = 0;
/** @type {Map<number, (r: any) => void>} */ const calls = new Map();

function fetcher() {
  if (worker) return worker;
  worker = new Worker(scriptURL(workerUrl), { type: 'module', name: 'fetch' });
  worker.onmessage = ({ data }) => { const call = calls.get(data.id); if (call) { calls.delete(data.id); call(data); } };
  return worker;
}

/** A request the fetch worker made, for the requests log (0.18.2). @param {string} url @param {string} purpose @param {any} r */
const noted = (url, purpose, r) => noteRequest({ url: r?.finalUrl ?? url, purpose, via: r?.via ?? 'Direct', status: r?.status ?? null, failure: r?.ok === false ? String(r.reason ?? r.code ?? '').slice(0, 200) : null, ms: r?.ms ?? 0, bytes: r?.bytes ?? null });

/** A feed, read and parsed off the page. @param {{ url: string, etag?: string | null, modified?: string | null, fresh?: boolean }} job @returns {Promise<any>} */
export function fetchFeed(job) {
  return new Promise((resolve) => {
    const id = (seq += 1);
    calls.set(id, (/** @type {any} */ r) => { noted(job.url, 'Source', r); resolve(r); });
    fetcher().postMessage({ ...job, id, op: 'feed', relay: '', device: library.info?.deviceId ?? '', timeout: Number(pref('advanced.timeout')) || 30 });
  });
}

/** A web page, to find the feeds it names. @param {{ url: string }} job @returns {Promise<any>} */
export function fetchPage(job) {
  return new Promise((resolve) => {
    const id = (seq += 1);
    calls.set(id, (/** @type {any} */ r) => { noted(job.url, 'Page', r); resolve(r); });
    fetcher().postMessage({ ...job, id, op: 'page', relay: '', device: library.info?.deviceId ?? '', timeout: Number(pref('advanced.timeout')) || 30 });
  });
}

/** A small text file: chapters, a transcript. @param {{ url: string }} job @returns {Promise<any>} */
export function fetchText(job) {
  return new Promise((resolve) => {
    const id = (seq += 1);
    calls.set(id, (/** @type {any} */ r) => { noted(job.url, 'Media', r); resolve(r); });
    fetcher().postMessage({ ...job, id, op: 'text', relay: '', device: library.info?.deviceId ?? '', timeout: Number(pref('advanced.timeout')) || 30 });
  });
}

/* ------------------------------------------------------------------ one source */

/** @typedef {{ key: string, section: string, kind: string, name: string, address: string, platform: string | null, platformId: string | null, etag: string | null, modified: string | null, errors: number, health: string, checkEvery?: number | null, readOnArrival?: number | null, taskEach?: number | null, queue?: number | null, boards?: string | string[] | null, watchPage?: number | null }} Due */

const SECTION = { articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' };

/**
 * A thread made of the posts a forum's feed sent (8.3.3): its first post when the feed has
 * it, and its replies counted on from what was stored: the posts this device hasn't kept
 * yet, or, with none kept, those after its last activity.
 * @param {{ url: string, title: string, posts: any[] }} g @param {any} was what's stored of it, if anything @param {Set<string> | null} [kept] its posts' ids on this device
 */
export function threadFromPosts(g, was, kept = null) {
  const first = g.posts.find((p) => p.name && threadTitle(p.name) === p.name.trim()) ?? null;
  const last = g.posts[g.posts.length - 1];
  const fresh = !was ? g.posts : kept?.size ? g.posts.filter((p) => !kept.has(String(p.externalId || p.url))) : g.posts.filter((p) => (p.publishedAt || 0) > (was.lastActivityAt || 0));
  const replies = (was?.replies ?? 0) + fresh.filter((p) => p !== first).length;
  return { ...(first ?? g.posts[0]), externalId: g.url, url: g.url, commentsUrl: g.url, name: g.title, author: first?.author ?? null,
    publishedAt: (first ?? g.posts[0]).publishedAt, updatedAt: last.publishedAt || null, summary: first?.summary ?? null, content: first?.content ?? null,
    extra: { 'slash:comments': String(replies) } };
}

/** Keeps the posts a grouped feed brought on this device, with each thread's it had already. @param {string} sourceKey @param {{ url: string, posts: any[] }[]} groups @param {(html: string) => string} clean */
async function keepFeedPosts(sourceKey, groups, clean) {
  const keys = /** @type {any[]} */ (await library.query('checker.knownThreads', { key: sourceKey }));
  const byId = new Map(keys.map((r) => [r.id, r.key]));
  /** @type {any[]} */ const writes = [];
  for (const g of groups) {
    const key = byId.get(g.url);
    if (!key) continue;
    const had = /** @type {any[]} */ (await library.query('forums.posts', { key }));
    /** @type {Map<string, any>} */ const posts = new Map(had.map((p) => [p.id, p]));
    for (const p of g.posts) {
      const id = String(p.externalId || p.url);
      if (posts.has(id)) continue;
      posts.set(id, { id, parent: null, author: p.author ?? null, at: p.publishedAt || 0, html: clean(p.content ?? p.summary ?? ''), likes: null, original: threadTitle(p.name ?? '') === String(p.name ?? '').trim() ? 1 : 0 });
    }
    const list = [...posts.values()].sort((a, b) => (b.original - a.original) || (a.at - b.at));
    writes.push({ item: key, posts: list.map((p, i) => ({ ...p, original: i === 0 && p.original ? 1 : 0, position: i })) });
  }
  if (writes.length) await library.threadPosts(writes);
}

/** The boards a forum is followed for, from its options (a list, or its JSON); null for all of them. @param {unknown} v */
function boardsOf(v) {
  let list = v;
  if (typeof v === 'string') { try { list = JSON.parse(v); } catch { list = null; } }
  return Array.isArray(list) && list.length ? list.map(String) : null;
}

/**
 * Stores what a feed holds that the library doesn't have yet. Returns how many came in.
 * @param {{ key: string, section: string, kind?: string, name?: string, address?: string, platform?: string | null, platformId?: string | null, readOnArrival?: number | null, boards?: string | string[] | null }} source section as the frame names it (articles)
 * @param {any} feed what the fetch worker parsed
 * @param {number} [now]
 * @param {{ again?: boolean }} [how] again: everything the feed lists, stored again under the same keys (moving a
 *   source to another section): the items it already brought come too, and it's not news, so no read-on-arrival or tasks
 */
export async function storeNew(source, feed, now = Date.now(), { again = false } = {}) {
  const section = SECTION[/** @type {keyof typeof SECTION} */ (source.section)];
  const from = /** @type {(p: any, o: any) => any} */ (FROM_FEED[/** @type {keyof typeof FROM_FEED} */ (section)]);
  if (!from) return 0;
  // What a section's mapping needs to know about the source: a forum's name, a video's
  // platform, a post's network and account.
  const about = { sourceKind: source.kind, forum: source.name ?? null, platform: source.platform ?? null,
    network: source.platform ?? 'Web', account: source.platformId ?? source.name ?? source.address ?? '' };
  const known = new Set(again ? [] : /** @type {{ id: string }[]} */ (await library.query('checker.known', { key: source.key })).map((r) => r.id));
  // A source's first check brings its back catalog, which isn't news.
  const first = !again && known.size === 0;
  // An article you already added by hand from its link isn't brought in again.
  const pages = (feed.items ?? []).map((/** @type {any} */ i) => urlKey(i.url ?? null)).filter(Boolean);
  const yours = new Set(pages.length ? /** @type {{ url: string }[]} */ (await library.query('checker.addedUrls', { urls: pages })).map((r) => r.url) : []);
  if (section === 'Videos') await youtubeDetails((feed.items ?? []).filter((/** @type {any} */ i) => i.externalId && !known.has(i.externalId)), source.platform ?? null);
  const base = feed.link ?? undefined;
  const clean = (/** @type {string} */ html) => cleanForLibrary(html, base).html ?? '';
  /** @type {any[]} */ const changes = [];
  // An event the calendar changed is stored again: moved, canceled or moved online (7.2.4).
  // A post whose counts or words moved while it's new (9.2).
  const posts = section === 'Social' ? new Map(/** @type {any[]} */ (await library.query('checker.knownPosts', { key: source.key })).map((r) => [r.id, r])) : null;
  const events = section === 'Events' ? new Map(/** @type {any[]} */ (await library.query('checker.knownEvents', { key: source.key })).map((r) => [r.id, r])) : null;
  // A forum followed for some of its boards brings only their threads.
  const boards = section === 'Forums' ? boardsOf(source.boards) : null;
  // A thread with new replies or activity is stored again, and is unread again (8.3).
  const threads = section === 'Forums' ? new Map(/** @type {any[]} */ (await library.query('checker.knownThreads', { key: source.key })).map((r) => [r.id, r])) : null;
  // A feed of a forum's newest posts from many threads: grouped back into its threads (8.3.3).
  const grouped = section === 'Forums' ? postsByThread(source.address ?? '', feed) : null;
  /** @type {Map<string, Set<string>>} */ const seen = new Map();
  if (grouped) {
    for (const r of /** @type {{ thread: string, id: string }[]} */ (await library.query('checker.threadPostIds', { key: source.key }))) {
      if (!seen.has(r.thread)) seen.set(r.thread, new Set());
      seen.get(r.thread)?.add(r.id);
    }
  }
  const items = grouped ? grouped.map((g) => threadFromPosts(g, threads?.get(g.url) ?? null, seen.get(g.url) ?? null)) : feed.items ?? [];
  for (const item of items) {
    if (boards && item.categories?.[0] && !boards.includes(item.categories[0])) continue;
    const thread = item.externalId ? threads?.get(item.externalId) : null;
    if (thread) {
      const f = threadGrew(thread, from(item, { now, clean, ...about }));
      if (f) {
        try { changes.push((await store.storeFetched({ key: source.key, section }, f, now)).change); } catch (e) { console.warn('Skipped a thread', e); }
        if (thread.readAt && f.details.Replies > thread.repliesRead) changes.push(...store.markRead(thread.key, null));
      }
      continue;
    }
    const post = item.externalId ? posts?.get(item.externalId) : null;
    if (post) {
      const f = postMoved(post, from(item, { now, clean, ...about }), now);
      if (f) try { changes.push((await store.storeFetched({ key: source.key, section }, f, now)).change); } catch (e) { console.warn('Skipped a post', e); }
      continue;
    }
    const was = item.externalId ? events?.get(item.externalId) : null;
    if (was) {
      const f = eventChanged(was, from(item, { now, clean, ...about }), now);
      if (f) try { changes.push((await store.storeFetched({ key: source.key, section }, f, now)).change); } catch (e) { console.warn('Skipped an event', e); }
      continue;
    }
    if (!item.externalId || known.has(item.externalId) || (yours.size && yours.has(urlKey(item.url ?? null) ?? ''))) continue;
    known.add(item.externalId);
    const f = from(item, { now, clean, ...about });
    if (!f) continue;
    try { changes.push((await store.storeFetched({ key: source.key, section }, f, now)).change); } catch (e) { console.warn('Skipped an item', e); }
  }
  // An item deleted for good stays deleted, even while its source still lists it.
  const gone = new Set(/** @type {{ key: string }[]} */ (await library.query('checker.deleted', { keys: changes.map((c) => c.k) })).map((r) => r.key));
  const fresh = changes.filter((c) => !gone.has(c.k));
  // Its rule: what arrives is already read (6.5).
  if (!again && source.readOnArrival && fresh.length) fresh.push(...store.markRead(fresh.map((c) => /** @type {string} */ (c.k)), now));
  for (let i = 0; i < fresh.length; i += BATCH) await library.change(fresh.slice(i, i + BATCH));
  // Its rule: a task from each new item (5.2.6), off unless you turn it on.
  if (!again && /** @type {any} */ (source).taskEach && fresh.length) {
    const { taskFor } = await import('./tasks.js');
    const made = fresh.filter((c) => c.o === 'put' && c.t === 'Items').flatMap((c) => {
      const v = /** @type {any} */ (c.v);
      const base = taskFor({ title: v.Title, section: String(v.Section).toLowerCase(), words: v['ArticleDetails.WordCount'] ?? null,
        seconds: v['EpisodeDetails.DurationSeconds'] ?? v['VideoDetails.DurationSeconds'] ?? null, startsAt: v['EventDetails.StartsAt'] ?? null });
      return store.addTask({ title: base.title, estimateMinutes: base.estimateMinutes, dueAt: base.dueAt, fromItemKey: /** @type {string} */ (c.k), fromSourceKey: source.key, now }).changes;
    });
    for (let i = 0; i < made.length; i += BATCH) await library.change(made.slice(i, i + BATCH));
  }
  // Its rule, else its section's (Settings, Sections): new episodes and videos into Up next, at the end,
  // oldest first (10.11, 11.12). Not on a source's first check, which brings its back catalog, nor what's a week old.
  const queueRule = /** @type {any} */ (source).queue;
  const queueOn = queueRule != null ? Boolean(queueRule) : Boolean(QUEUE_DEFAULT[section] && pref(QUEUE_DEFAULT[section]));
  if (!again && !first && queueOn && fresh.length) {
    // A stream or premiere waits until it's playable; a Short only when Shorts show (11.12).
    const shorts = pref('videos.shorts') === 'show';
    const arrived = fresh.filter((c) => c.o === 'put' && c.t === 'Items').map((c) => ({ key: String(c.k), at: Number(/** @type {any} */ (c.v)?.PublishedAt) || now, kind: /** @type {any} */ (c.v)?.Kind }))
      .filter((x) => x.at >= now - WEEK && x.kind !== 'Live' && x.kind !== 'Premiere' && (shorts || x.kind !== 'Short')).sort((a, b) => a.at - b.at);
    if (arrived.length) {
      const list = /** @type {{ position: string }[]} */ (await library.query('upnext.list'));
      let last = list.at(-1)?.position ?? null;
      await library.change(arrived.flatMap((x) => { last = between(last, null); return store.queue(x.key, last, now); }));
    }
  }
  // Videos keeps the newest few unwatched from each channel, when Settings says so (11.12): the rest are
  // marked watched, never one begun, a favorite or in Up next (the back catalog's own rule, app/Backlog.jsx).
  const keepNewest = Number(pref('videos.keepNewest')) || 0;
  if (!again && section === 'Videos' && keepNewest > 0 && fresh.length) {
    const past = /** @type {{ key: string }[]} */ (await library.query('backlog.keys', { section: 'Videos', keep: keepNewest })).map((r) => r.key);
    for (let i = 0; i < past.length; i += BATCH) await library.change(store.markRead(past.slice(i, i + BATCH), now));
  }
  // The most kept from a source (Settings, Advanced, 12.15): past its newest few, the read ones with
  // nothing of yours on them go to the Trash. Events and Forums keep theirs (dates; threads you follow).
  const cap = Number(pref('advanced.keepPerSource')) || 0;
  if (!again && cap > 0 && fresh.length && CAPPED.has(section)) {
    const over = /** @type {{ key: string }[]} */ (await library.query('checker.overCap', { key: source.key, keep: cap })).map((r) => r.key);
    for (let i = 0; i < over.length; i += BATCH) await library.change(store.trashItems(over.slice(i, i + BATCH), now));
  }
  // The posts a grouped feed brought, kept with what this device already had of each thread.
  if (grouped) await keepFeedPosts(source.key, grouped, clean).catch((e) => console.warn('Thread posts', e));
  // New or changed events: their dates.
  if (section === 'Events' && fresh.length) await refreshEventDates(fresh.map((c) => /** @type {string} */ (c.k))).catch((e) => console.warn('Event dates', e));
  return fresh.length;
}

/**
 * An event as the calendar sends it now, when that differs from what's stored: its new
 * time keeps the old one (Rescheduled, from when), a cancellation or a move online says
 * so, and what changed for you is dated now (Needs attention reads it). Null when nothing
 * that matters changed.
 * @param {any} was what's stored @param {any} f what the calendar sends now @param {number} now
 */
export function eventChanged(was, f, now) {
  if (!f) return null;
  const d = f.details ?? {};
  const moved = d.StartsAt !== was.startsAt;
  let status = d.Status ?? null;
  let previous = was.previousStartsAt ?? null;
  if (!status) {
    if (moved) { status = 'Rescheduled'; previous = was.previousStartsAt ?? was.startsAt; }
    else if (was.status === 'Rescheduled') status = 'Rescheduled';
    else if (was.place && !d.Place && d.OnlineURL && !was.onlineUrl) status = 'Moved online';
    else if (was.status === 'Moved online' && !d.Place) status = 'Moved online';
  }
  status = status ?? 'Confirmed';
  if (status !== 'Rescheduled') previous = null;
  const same = !moved && (d.EndsAt ?? null) === (was.endsAt ?? null) && status === was.status && (d.Recurrence ?? null) === (was.recurrence ?? null)
    && (d.Place ?? null) === (was.place ?? null) && (d.OnlineURL ?? null) === (was.onlineUrl ?? null) && f.title === was.title;
  if (same) return null;
  const forYou = moved || status !== was.status;
  return { ...f, changedAt: forYou ? now : (was.changedAt ?? f.changedAt ?? null), details: { ...d, Status: status, PreviousStartsAt: previous } };
}

/**
 * With no answer on a video's shape, one this short with no live state is taken for a Short
 * (YouTube's feeds don't say). When the relay knows its shape, it decides: a tall video up to
 * three minutes is a Short, a wide one never is.
 */
export const SHORT_SECONDS = 60;

/**
 * What YouTube's feeds leave out (11.1): each new video's length, and whether it's a Short,
 * live or a premiere, from the relay's lookup with Seymour's key. Best effort: without an
 * answer the videos are stored as the feed has them.
 * @param {any[]} items parsed entries, changed in place
 * @param {string | null} platform
 */
export async function youtubeDetails(items, platform) {
  // Entries that already know their length (from the list route) need no lookup.
  const ids = items.filter((i) => !Number.isFinite(i.duration)).map((i) => ({ i, v: videoIdOf(i, platform) })).filter((x) => x.v?.platform === 'YouTube');
  for (let n = 0; n < ids.length; n += 50) {
    const batch = ids.slice(n, n + 50);
    try {
      const r = await fetch(`/api/svc/youtube/videos?ids=${batch.map((x) => x.v?.id).join(',')}`, { credentials: 'omit', headers: { accept: 'application/json' } });
      if (!r.ok) return;
      const by = new Map(/** @type {any[]} */ ((await r.json()).videos ?? []).map((v) => [v.id, v]));
      for (const { i, v } of batch) {
        const d = by.get(v?.id);
        if (!d) continue;
        if (Number.isFinite(d.duration)) i.duration = d.duration;
        i.videoKind = d.kind ?? (!d.shape && Number.isFinite(d.duration) && d.duration > 0 && d.duration <= SHORT_SECONDS ? 'Short' : null);
      }
    } catch { return; }
  }
}

/**
 * Check now, for a source as its page knows it (the query source.page): its page's button and
 * the panel's menu (round 18). @param {any} s
 */
export function checkFromPage(s) {
  const parse = (/** @type {string | null} */ v) => { try { return v ? JSON.parse(v) : {}; } catch { return {}; } };
  const rules = parse(s.rules);
  const options = parse(s.options);
  return checkSource({ key: s.key, section: s.section, kind: s.kind, name: s.name, address: s.address, platform: s.platform ?? null, platformId: s.platformId ?? null, etag: null, modified: null,
    errors: s.errors, health: s.health, checkEvery: s.checkEvery, readOnArrival: rules.readOnArrival ? 1 : 0, taskEach: rules.taskEach ? 1 : 0,
    queue: rules.queue == null ? null : rules.queue ? 1 : 0, boards: options.boards ?? null, watchPage: options.watchPage ? 1 : 0 });
}

/** Checks one source now: reads it, stores what's new, and notes how it went. @param {Due} s */
export async function checkSource(s) {
  const now = Date.now();
  // A show you follow (R13): TMDB's details and the episodes aired since (app/screen-reader.js).
  if (s.platform === 'TMDB') {
    const m = await import('./screen-reader.js');
    const r = /** @type {any} */ (s.kind === 'Series' ? await m.checkShow(s) : { ok: true, added: 0 });
    if (!r.ok) {
      const errors = s.errors + 1;
      await library.deviceWrite([{ table: 'Sources', key: s.key, values: { LastFetchedAt: now, ErrorCount: errors, Health: errors >= BROKEN_AFTER ? 'Broken' : s.health, NextFetchAt: now + Math.min(24 * 60, 30 * 2 ** Math.min(errors, 5)) * MINUTE } }]);
      return { ok: false, code: r.code, added: 0 };
    }
    await noteChecked(s.key, {}, now, s, (s.checkEvery ?? 720) * MINUTE);
    return { ok: true, added: r.added };
  }
  // A page watched for changes (6.10): read whole each time, an item when it changed.
  const r0 = s.watchPage ? await import('./page-watch.js').then((m) => m.checkWatchedPage(s, s.checkEvery ? s.checkEvery * MINUTE : usual(), now)) : null;
  if (r0?.ok) return r0;
  if (r0 && !online.value) return { ok: false, code: 'app.offline', added: 0 };
  if (r0) {
    const errors = s.errors + 1;
    await library.deviceWrite([{ table: 'Sources', key: s.key, values: { LastFetchedAt: now, ErrorCount: errors, Health: errors >= BROKEN_AFTER ? 'Broken' : s.health, NextFetchAt: now + Math.min(24 * 60, 15 * 2 ** Math.min(errors, 7)) * MINUTE } }]);
    return r0;
  }
  // A social account read through its network where it can be, its feed where it can't (9.1).
  const api = s.section === 'social' ? await import('./social-reader.js').then((m) => m.readSocial(s)).catch((e) => { console.warn('Social', e); return null; }) : null;
  const r = api ?? await fetchFeed({ url: s.address, etag: s.etag, modified: s.modified });
  // The connection went while it was being read: that's this device, not the source, so it
  // isn't counted toward Can't be read, and it's checked again once back online.
  if (!r.ok && !online.value) return { ok: false, code: 'app.offline', added: 0 };
  if (!r.ok) {
    const errors = s.errors + 1;
    // A source that keeps failing waits longer each time, up to a day.
    const wait = Math.min(24 * 60, 15 * 2 ** Math.min(errors, 7)) * MINUTE;
    await library.deviceWrite([{ table: 'Sources', key: s.key, values: { LastFetchedAt: now, ErrorCount: errors, Health: errors >= BROKEN_AFTER ? 'Broken' : s.health, NextFetchAt: now + wait } }]);
    return { ok: false, code: r.code, added: 0 };
  }
  const added = r.status === 304 ? 0 : await storeNew(s, r.feed, now);
  if (added) keepStorage();
  await noteChecked(s.key, r, now, s, s.checkEvery ? s.checkEvery * MINUTE : usual());
  return { ok: true, added };
}

/** A check that worked: fine, when, and the site's caching headers for next time. @param {string} key @param {any} r @param {Partial<Due>} [was] @param {number} [every] until the next check */
export function noteChecked(key, r, now = Date.now(), was = {}, every = usual()) {
  return library.deviceWrite([{ table: 'Sources', key, values: { LastFetchedAt: now, LastSuccessAt: now, ErrorCount: 0, Health: 'Fine', NextFetchAt: now + every,
    HttpETag: r.etag ?? was.etag ?? null, HttpLastModified: r.modified ?? was.modified ?? null } }]);
}

/* ------------------------------------------------------------------ every source that's due */

let running = false;
/** A check asked for while one was running (Bring your stuff's, r, a new source's): run once it ends. */
let asked = /** @type {{ all: boolean } | null} */ (null);
/** Checks the sources that are due, a few at once. Only the tab in charge does. */
export async function checkDue({ all = false } = {}) {
  if (library.state.value.role !== 'leader') return 0;
  // Without a connection every source would fail, and three failures mark a source Can't
  // be read: so nothing is checked offline, and checking starts again when it's back
  // (startChecking). Found in the review, November 20.
  if (!online.value) return 0;
  if (running) { asked = { all: all || Boolean(asked?.all) }; return 0; }
  running = true;
  try {
    // A section switched off is quiet: its sources wait until it's on again (Settings, Sections).
    const due = /** @type {Due[]} */ (await library.query('checker.due', { now: all ? Number.MAX_SAFE_INTEGER : Date.now() })).filter((d) => isOn(d.section));
    let i = 0;
    const next = async () => { while (i < due.length) { const s = due[(i += 1) - 1]; await checkSource(s).catch((e) => console.error('Checking', s.address, e)); } };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, due.length) }, next));
    // New premieres and streams become events, when that switch is on.
    if (due.some((d) => d.section === 'videos')) {
      await import('./screen-reader.js').then((m) => m.refreshPeople()).catch((e) => console.warn('TMDB people', e));
      await syncOccasions().catch((e) => console.warn('Occasions', e));
    }
    // The threads you follow, read whole where their platform allows (8.3).
    await import('./thread-reader.js').then((m) => m.keepThreadsCurrent()).catch((e) => console.warn('Threads', e));
    // YouTube's details fetched again within 30 days, as its rules ask (core/platform-refresh.js).
    await import('./platform-refresh.js').then((m) => m.refreshPlatforms()).catch((e) => console.warn('Refresh', e));
    return due.length;
  } finally {
    running = false;
    // One more run for whatever was asked meanwhile, so it's never dropped.
    if (asked) { const again = asked; asked = null; checkDue(again).catch((e) => console.error('Checking', e)); }
  }
}

/** Checks whenever this tab is in charge: at once, then every few minutes for what's due. */
export function startChecking() {
  let timer = 0;
  effect(() => {
    if (library.state.value.role !== 'leader') { clearInterval(timer); timer = 0; return; }
    if (timer) return;
    // Every event's dates, for the year around today (they move on as days pass), then checks.
    refreshEventDates().catch((e) => console.warn('Event dates', e)).finally(() => checkDue());
    timer = window.setInterval(() => checkDue(), 5 * MINUTE);
  });
  // Back online: whatever came due meanwhile is checked at once.
  let wasOnline = online.value;
  effect(() => {
    const now = online.value;
    if (now && !wasOnline && library.state.value.role === 'leader') checkDue().catch((e) => console.error('Checking', e));
    wasOnline = now;
  });
}
