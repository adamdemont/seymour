// Checking feeds and subscribing (0.4), in the tab in charge. The fetch worker does the
// network and the reading (workers/fetch.js); this side works out each new item's key and
// type, cleans its HTML, writes it through the library, keeps the feed's fetch status,
// and logs what happened (docs/logs.md). Any tab can ask: library.request('check') and
// library.request('subscribe') run here through library.handle().
//
// When: on opening, every "Check every" minutes while open (the Updates setting, 60 by
// default), and on Check now. Four feeds at once. A feed that fails checks less often
// the more it fails, up to a day. Unchanged feeds (304) cost one request and no reading.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { detectType, feedType, feedTypeOff, refineItems, platformOf, platformPart, platformNamed, itemType, allModules, loadPart } from './modules.js';
import { fetchOlder, startOlder } from './older-items.js';
import { isAudio } from './media.js';
import { cleanForLibrary, wordCount } from './clean.js';
import { keyFor, itemKeyToFetch, storyHash } from '../db/keys.js';
import { cleanLink } from '../security/trackers.js';
import { parseRules, matches, actionValues } from './rules.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import { scriptURL } from './trusted.js';
import { keepOffline } from './offline.js';
import { setting } from './settings.js';
import workerUrl from '../workers/fetch.js?worker&url';

const AT_ONCE = 4;
const DEFAULT_EVERY_MINUTES = 60;
const MAX_EVERY_MINUTES = 24 * 60;
const MINUTE = 60_000;

/* ------------------------------------------------------------------ the worker */

/** @type {Worker | null} */ let worker = null;
let seq = 0;
/** @type {Map<number, (r: any) => void>} */ const calls = new Map();

function fetcher() {
  if (worker) return worker;
  worker = new Worker(scriptURL(workerUrl), { type: 'module', name: 'fetch' });
  worker.onmessage = ({ data }) => { const call = calls.get(data.id); if (call) { calls.delete(data.id); call(data); } };
  worker.onerror = (e) => { console.error('fetch worker', e.message); };
  return worker;
}

/** @param {{ url: string, etag?: string | null, modified?: string | null, fresh?: boolean }} job */
export function fetchFeed(job) {
  return new Promise((resolve) => {
    const id = (seq += 1);
    calls.set(id, resolve);
    fetcher().postMessage({ ...job, id, op: 'feed', relay: '', device: library.info?.deviceId ?? '' });
  });
}

/** A whole web page, for the article extractor (1.1.2). @param {{ url: string }} job */
export function fetchPage(job) {
  return new Promise((resolve) => {
    const id = (seq += 1);
    calls.set(id, resolve);
    fetcher().postMessage({ ...job, id, op: 'page', relay: '', device: library.info?.deviceId ?? '' });
  });
}

/* ------------------------------------------------------------------ items */

/** The address a feed is filed under: lowercase scheme and host, no fragment. */
export function normalizeFeedUrl(/** @type {string} */ raw) {
  const u = new URL(raw);
  u.hash = '';
  return u.href;
}

/**
 * The type an item takes from what it holds, when that differs from its feed's (0.4.6).
 * @param {import('./feed-parse.js').ParsedItem} it
 * @param {string} feedItemType
 */
export function contentTypeOf(it, feedItemType) {
  const mime = it.enclosure?.type ?? '';
  if (isAudio(it.enclosure) && feedItemType !== 'Episode') return 'Episode';
  if (/^video\//.test(mime) && feedItemType !== 'Video') return 'Video';
  // A type whose items carry their own times (an alert's onset and expiry) isn't an Event for having them.
  if (it.startTime && feedItemType !== 'Event' && !itemType(feedItemType)?.timed) return 'Event';
  return null;
}

/**
 * What a feed's platform knows that its feed file doesn't (a video's length, 3.10.4),
 * filled into its new items before they're written. A platform that fails changes nothing.
 * @param {string} platform Feeds.Platform
 * @param {string} platformId
 * @param {import('./feed-parse.js').ParsedItem[]} items
 */
async function fillFromPlatform(platform, platformId, items) {
  if (!items.length) return;
  const part = await platformPart(platform);
  if (!part?.fill) return;
  try { await part.fill(items, platformId); } catch (e) { console.error(`filling in from ${platform}`, e); }
}

/**
 * A feed's newest items from its platform, when the platform reads them better than the
 * feed's file does (Bluesky's and Mastodon's reposts, replies and pictures, 2.1.1), in the
 * shape the fetch worker answers with; null when it has no such part or didn't answer, so
 * the file is read as usual. A platform whose feeds have no file (3.0.5) answers why it
 * failed instead, as a fetch would, since there's nothing else to read.
 * @param {{ platform?: string | null, platformId?: string | null }} feed
 */
async function latestFromPlatform(feed) {
  if (!feed.platform || !feed.platformId) return null;
  const fileless = !!platformNamed(feed.platform)?.fileless;
  const part = await platformPart(feed.platform);
  const started = Date.now();
  const failed = (/** @type {string} */ reason, /** @type {number} */ status = 0) => (fileless ? { ok: false, code: 'feed.unreachable', reason, via: 'Direct', status, ms: Date.now() - started, bytes: null } : null);
  if (!part?.latest) return failed('its module is off');
  try {
    const got = await part.latest(feed.platformId);
    if (!got) return failed('it answered nothing');
    const own = got.feed ?? null;
    return {
      ok: true, status: 200, via: got.via, ms: Date.now() - started, bytes: null, fromPlatform: true, only: !!got.only || fileless,
      feed: /** @type {import('./feed-parse.js').ParsedFeed} */ ({ format: fileless ? 'API' : 'RSS', title: own?.title ?? '', description: own?.description ?? null, link: own?.link ?? null, image: own?.image ?? null, language: null, namespaces: [], items: got.items, problems: [] }),
    };
  } catch (e) {
    console.error(`newest items from ${feed.platform}`, e);
    return failed(String(/** @type {any} */ (e)?.message ?? e), Number(/** @type {any} */ (e)?.status) || 0);
  }
}

/**
 * A reply whose conversation its platform didn't name (a Mastodon thread, 2.1.1) joins
 * its parent's: the parent's own when it's in the feed already or arriving with it, else
 * the parent itself. Sets each one's thread, in place.
 * @param {string} feedKey
 * @param {import('./feed-parse.js').ParsedItem[]} items
 * @param {(keys: string[]) => Promise<{ key: string, thread: string | null }[]>} [threadsOf] the threads of items already here, by key
 */
export async function threadsFromParents(feedKey, items, threadsOf = (keys) => library.query('items.threads', { keys })) {
  const open = items.filter((it) => it.parent && it.thread === undefined);
  if (!open.length) return;
  const byId = new Map(items.map((it) => [it.externalId, it]));
  /** @type {Map<string, string>} */ const keys = new Map();
  for (const it of open) if (it.parent && !byId.has(it.parent)) keys.set(it.parent, await keyFor.item(feedKey, it.parent));
  const rows = keys.size ? await threadsOf([...keys.values()]).catch(() => []) : [];
  const known = new Map(rows.map((r) => [r.key, r.thread]));
  /** @type {(it: import('./feed-parse.js').ParsedItem, depth?: number) => string | null} */
  const resolve = (it, depth = 0) => {
    if (it.thread !== undefined || !it.parent || depth > 50) return it.thread ?? it.externalId;
    const p = byId.get(it.parent);
    it.thread = p ? resolve(p, depth + 1) : (known.get(keys.get(it.parent) ?? '') ?? it.parent);
    return it.thread ?? null;
  };
  for (const it of open) resolve(it);
}

/**
 * The library changes for new items of a feed: Items rows with their bodies. The modules
 * refine each item first (an episode's transcript and chapters, core/modules.js), and the
 * feed's platform fills in what the file leaves out; an item a module leaves out (a Short
 * while Shorts are hidden) isn't written.
 * @param {{ key: string, itemType: string, forgive: string | null, categoryKey?: string | null, name?: string, platform?: string | null, platformId?: string | null, type?: string }} feed
 * @param {import('./feed-parse.js').ParsedItem[]} items
 * @param {number} now
 * @param {import('./rules.js').Rule[]} [rules] run on each item as it arrives (0.5.11)
 * @param {(key: string) => string | null} [deleteStampOf] an item key's delete stamp, if it was deleted for good
 * @param {import('./feed-parse.js').ParsedFeed | null} [parsed] the feed the items came in, for the modules' refinements;
 *   null when they're refined already, or came from a platform
 */
export async function itemChanges(feed, items, now, rules = [], deleteStampOf = () => null, parsed = null) {
  /** @type {import('./library.js').LocalChange[]} */ const changes = [];
  if (parsed) await refineItems(items, parsed, { itemType: feed.itemType, platform: feed.platform ?? null, feedType: feed.type });
  if (feed.platform && feed.platformId) await fillFromPlatform(feed.platform, feed.platformId, items.filter((it) => !it.leaveOut));
  await threadsFromParents(feed.key, items);
  let trackers = 0;
  // Sensitive content on Hide (0.7.13): what its author marked sensitive isn't added.
  const hideSensitive = setting('sensitive') === 'hide';
  for (const it of items) {
    if (it.leaveOut || (it.sensitive && hideSensitive)) continue;
    const contentType = it.ownType ?? contentTypeOf(it, feed.itemType);
    const key = await itemKeyToFetch(feed.key, it.externalId, feed.forgive, deleteStampOf);
    if (!key) continue;
    const link = it.url ? cleanLink(it.url) : { url: null, removed: 0 };
    const content = cleanForLibrary(it.content, link.url);
    const summary = cleanForLibrary(it.summary, link.url);
    const removed = link.removed + content.trackers + summary.trackers;
    trackers += removed;
    const words = wordCount(content.text || summary.text);
    const story = link.url ? await storyHash(link.url) : null;
    /** @type {Record<string, unknown>} */ let ruled = {};
    /** @type {string[]} */ const tagged = [];
    for (const rule of rules) {
      if (!matches(rule, { name: it.name, content: content.text || summary.text, author: it.author, url: link.url, feedName: feed.name ?? '', type: contentType ?? feed.itemType, words, startTime: it.startTime, version: it.version ?? null })) continue;
      ruled = { ...ruled, ...actionValues(rule.actions, {}, now) };
      if (rule.actions.tag) tagged.push(rule.actions.tag);
    }
    changes.push({
      o: 'put', t: 'Items', k: key,
      v: {
        FeedID: feed.key, ContentType: contentType, VideoKind: it.videoKind ?? null, Name: it.name.slice(0, 500), AuthorName: it.author,
        PublishedAt: it.publishedAt || now, StartTime: it.startTime, EndTime: it.endTime, IsAllDay: it.allDay ? 1 : 0, IsPrerelease: it.prerelease ? 1 : 0, Severity: it.severity ?? null,
        IsSensitive: it.sensitive ? 1 : 0, ThreadExternalID: it.thread ?? null,
        DurationSeconds: it.duration, WordCount: words || null, StoryHash: story, TrackersRemoved: removed, CategoryID: feed.categoryKey ?? null, FiledBy: feed.categoryKey ? 'Feed' : null, CreatedAt: now,
        'ItemBodies.ExternalID': it.externalId, 'ItemBodies.ItemURL': link.url, 'ItemBodies.Summary': summary.html, 'ItemBodies.Content': content.html,
        'ItemBodies.ImageURL': it.image, 'ItemBodies.MediaURL': it.enclosure?.url ?? null, 'ItemBodies.MediaType': it.enclosure?.type ?? null,
        'ItemBodies.MediaBytes': it.enclosure?.bytes ?? null, 'ItemBodies.LocationText': it.location, 'ItemBodies.CommentsURL': it.commentsUrl, 'ItemBodies.AreaText': it.area ?? null,
        'ItemBodies.TranscriptURL': it.transcriptUrl ?? null, 'ItemBodies.ChaptersURL': it.chaptersUrl ?? null, 'ItemBodies.Version': it.version ?? null,
        'ItemBodies.ParentExternalID': it.parent ?? null, 'ItemBodies.EventTimeZone': it.timeZone ?? null, 'ItemBodies.Recurrence': it.recurrence ?? null,
        ...(it.repostOf ? { 'ItemBodies.RepostOf': JSON.stringify(it.repostOf) } : {}),
        ...(it.details ? { 'ItemBodies.Details': JSON.stringify(it.details) } : {}),
        ...(it.media?.length ? { 'ItemBodies.Media': JSON.stringify(it.media) } : {}),
        ...ruled,
      },
    });
    for (const tag of tagged) changes.push({ o: 'put', t: 'ItemTags', k: `${key} ${tag}`, v: { CreatedAt: now } }, { o: 'set', t: 'ItemTags', k: `${key} ${tag}`, v: { present: true } });
  }
  return { changes, trackers };
}

/**
 * Items already here that their feed has changed, as a module asked (ParsedItem.refresh:
 * an incident's new updates; ParsedItem.replaces: an alert that updates an earlier one):
 * their feed's columns go out again as a put sent again, and they're unread once more.
 * One whose words and times are as they were isn't touched.
 * @param {{ id: number, key: string }} feed
 * @param {import('./feed-parse.js').ParsedItem[]} items the feed's items, refined
 * @param {Set<string>} known the ids of the feed's items already here
 * @returns {Promise<{ changes: import('./library.js').LocalChange[], updated: Set<import('./feed-parse.js').ParsedItem> }>}
 */
export async function updateChanges(feed, items, known) {
  /** @type {Map<string, import('./feed-parse.js').ParsedItem>} */ const byTarget = new Map();
  for (const it of items) {
    if (it.leaveOut) continue;
    const target = it.refresh && known.has(it.externalId) ? it.externalId : (it.replaces ?? []).find((id) => known.has(id));
    // The newest wins: an alert updated twice in one feed is sent once, as its latest.
    if (target && (!byTarget.has(target) || (it.publishedAt || 0) >= (byTarget.get(target)?.publishedAt || 0))) byTarget.set(target, it);
  }
  /** @type {import('./library.js').LocalChange[]} */ const changes = [];
  /** @type {Set<import('./feed-parse.js').ParsedItem>} */ const updated = new Set(items.filter((it) => !it.refresh && it.replaces?.some((id) => known.has(id))));
  if (!byTarget.size) return { changes, updated };
  const rows = await library.query('items.byExternalIds', { feedId: feed.id, ids: [...byTarget.keys()] });
  for (const row of /** @type {any[]} */ (rows)) {
    const it = byTarget.get(row.externalId);
    if (!it) continue;
    updated.add(it);
    const link = it.url ? cleanLink(it.url) : { url: row.url ?? null, removed: 0 };
    const content = cleanForLibrary(it.content, link.url);
    const summary = cleanForLibrary(it.summary, link.url);
    const fixed = {
      StartTime: it.startTime ?? null, EndTime: it.endTime ?? null, IsAllDay: it.allDay ? 1 : 0, Severity: it.severity ?? null,
      'ItemBodies.Summary': summary.html, 'ItemBodies.Content': content.html, 'ItemBodies.AreaText': it.area ?? null,
      'ItemBodies.LocationText': it.location ?? null, 'ItemBodies.EventTimeZone': it.timeZone ?? null, 'ItemBodies.Recurrence': it.recurrence ?? null,
    };
    // An event moved, or its place or repeats changed (4.1.1), is an update too.
    const same = row.name === it.name.slice(0, 500) && row.summary === fixed['ItemBodies.Summary'] && row.content === fixed['ItemBodies.Content']
      && row.endTime === fixed.EndTime && row.severity === fixed.Severity && row.area === fixed['ItemBodies.AreaText']
      && row.startTime === fixed.StartTime && row.location === fixed['ItemBodies.LocationText'] && row.recurrence === fixed['ItemBodies.Recurrence'];
    if (same) continue;
    changes.push({ o: 'put', again: true, t: 'Items', k: row.key, v: fixed }, { o: 'set', t: 'Items', k: row.key, v: { Name: it.name.slice(0, 500), ReadAt: null } });
  }
  return { changes, updated };
}

/* ------------------------------------------------------------------ settings */

async function checkEveryMinutes() {
  try {
    const rows = await library.query('settings.all');
    const row = rows.find((/** @type {any} */ r) => r.key === 'feed_fetch_interval_minutes');
    const n = row ? Number(JSON.parse(row.value)) : NaN;
    return Number.isFinite(n) && n >= 15 ? n : DEFAULT_EVERY_MINUTES;
  } catch { return DEFAULT_EVERY_MINUTES; }
}

/** When to check a feed next: its own interval or the setting, doubled per failure up to a day. */
function nextFetchAt(/** @type {number} */ now, /** @type {number} */ every, /** @type {number} */ errors) {
  const minutes = Math.min(MAX_EVERY_MINUTES, every * 2 ** Math.min(errors, 8));
  return now + minutes * MINUTE;
}

/** The rules to run on arriving items. */
export async function activeRules() {
  try { return parseRules(await library.query('rules.all')); } catch { return []; }
}

/** Items deleted for good, so a feed can't bring them back (0.1.2) unless forgiven (0.4.17). */
export async function deletedItems() {
  try {
    const rows = await library.query('sync.deletedItems');
    const map = new Map(rows.map((/** @type {any} */ r) => [r.key, r.stamp]));
    return (/** @type {string} */ k) => map.get(k) ?? null;
  } catch { return () => null; }
}

/* ------------------------------------------------------------------ checking */

/** @typedef {{ id: number, key: string, name: string, url: string, type: string, etag: string | null, modified: string | null, errors: number, checkEvery: number | null, forgive: string | null, categoryKey: string | null, keepOffline?: number, platform?: string | null, platformId?: string | null }} DueFeed */

/**
 * One feed: fetch, read, write what's new, keep its status. Returns what to count.
 * @param {DueFeed} feed
 * @param {{ every: number, now: number, fresh: boolean }} run
 */
async function checkOne(feed, run) {
  // A feed followed before its platform was known (a YouTube channel added as a blog)
  // learns it now, so its lengths and history come too.
  if (!feed.platform) {
    const p = platformOf(feed.url);
    if (p) { await library.change([{ o: 'set', t: 'Feeds', k: feed.key, v: { Platform: p.platform, PlatformID: p.platformId } }]).catch(() => {}); Object.assign(feed, p); }
  }
  // A fileless platform's feed (3.0.5) is read only from it; any other falls back on its file.
  /** @type {any} */ const r = (await latestFromPlatform(feed)) ?? await fetchFeed({ url: feed.url, etag: feed.etag, modified: feed.modified, fresh: run.fresh });
  const now = Date.now();
  const every = feed.checkEvery ?? run.every;
  await library.request('logRequest', { details: { url: feed.url, purpose: 'feed', via: r.via, status: r.status, failure: r.ok ? null : r.code, ms: r.ms, bytes: r.bytes ?? null, feedId: feed.id } }, { write: true }).catch(() => {});
  if (!r.ok) {
    const errors = feed.errors + 1;
    await library.logProblem(r.code, { feed: feed.name, reason: r.reason }, { feedId: feed.id, detail: r.reason });
    await library.deviceWrite([{ table: 'Feeds', key: feed.key, values: { LastFetchedAt: now, ErrorCount: errors, NextFetchAt: nextFetchAt(now, every, errors) } }]);
    return { newItems: 0, failed: true };
  }
  /** @type {Record<string, unknown>} */ const status = { LastFetchedAt: now, LastSuccessAt: now, ErrorCount: 0, NextFetchAt: nextFetchAt(now, every, 0) };
  let newItems = 0;
  if (r.status !== 304) {
    // The file's validators stay as they were when the platform answered instead.
    if (!r.fromPlatform) {
      status.HttpETag = r.etag ?? null;
      status.HttpLastModified = r.modified ?? null;
    }
    const known = new Set((await library.query('items.externalIds', { feedId: feed.id })).map((/** @type {any} */ x) => x.externalId));
    const itemType = feedType(feed.type)?.itemType ?? detectType({ url: feed.url, feed: r.feed }).itemType;
    // Refined before the new ones are picked out, since a module may give an item the id
    // it's known by (a release, by its page, so its platform's history matches it).
    await refineItems(r.feed.items, r.feed, { itemType, platform: feed.platform ?? null, feedType: feed.type });
    // What the feed changed in items already here, when a module asks (an incident's updates).
    const updates = await updateChanges(feed, r.feed.items, known);
    const fresh = r.feed.items.filter((/** @type {any} */ it) => !known.has(it.externalId) && !updates.updated.has(it));
    const { changes } = await itemChanges({ key: feed.key, itemType, forgive: feed.forgive, categoryKey: feed.categoryKey, name: feed.name, platform: feed.platform, platformId: feed.platformId, type: feed.type }, fresh, now, await activeRules(), await deletedItems(), null);
    if (changes.length || updates.changes.length) await library.change([...changes, ...updates.changes]);
    // A feed kept offline on this device saves each new item as it arrives (0.3.3).
    const arrived = changes.filter((c) => c.t === 'Items' && c.o === 'put').map((c) => /** @type {string} */ (c.k));
    // Only the items count as new; the tags a rule adds come in the same changes.
    newItems = arrived.length;
    if (feed.keepOffline && arrived.length) await keepOffline(arrived, { reason: 'Feed' }).catch((e) => console.error('keeping new items offline', e));
    if (r.feed.problems.length) await library.logProblem('feed.unreadable', { feed: feed.name, reason: r.feed.problems[0] }, { feedId: feed.id, detail: r.feed.problems.join('\n') });
  }
  await library.deviceWrite([{ table: 'Feeds', key: feed.key, values: status }]);
  if (feed.errors > 0) await library.logClear('feed-ok', { feedId: feed.id });
  return { newItems, failed: false };
}

let checking = /** @type {Promise<any> | null} */ (null);

/**
 * Checks the feeds that are due, or all of them (Check now). One check at a time; a
 * second call while one runs joins it.
 * @param {{ all?: boolean, keys?: string[] }} [opts]
 */
export function checkFeeds({ all = false, keys } = {}) {
  if (checking) return checking;
  checking = (async () => {
    const now = Date.now();
    const every = await checkEveryMinutes();
    /** @type {DueFeed[]} */ let due = await library.query('feeds.due', { all: all || !!keys, now });
    if (keys) due = due.filter((f) => keys.includes(f.key));
    // A module that's switched off isn't checked: its feeds wait, as they were (0.13.1).
    due = due.filter((f) => !feedTypeOff(f.type));
    let checked = 0, newItems = 0, failed = 0;
    const queue = [...due];
    const workers = Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        try {
          const r = await checkOne(f, { every, now, fresh: all });
          checked += 1; newItems += r.newItems; if (r.failed) failed += 1;
        } catch (e) {
          failed += 1;
          console.error(`checking ${f.name}`, e);
        }
      }
    });
    await Promise.all(workers);
    if (checked || failed) await library.logEvent('feeds.checked', { checked, newItems, failed: failed || undefined }, {}).catch(() => {});
    // Each module's work after a round of checks (expired alerts read and put away).
    for (const m of allModules()) {
      if (!m.afterCheck) continue;
      try { await (await loadPart(m.afterCheck))?.({ now: Date.now() }); } catch (e) { console.error(`after checking, ${m.name}`, e); }
    }
    return { checked, newItems, failed };
  })().finally(() => { checking = null; });
  return checking;
}

/* ------------------------------------------------------------------ subscribing */

/**
 * Subscribes to a feed address (0.4.1, 0.4.7, 0.4.9): fetches it, detects its type
 * unless one is given, writes the feed and every item it holds, unread.
 * @param {{ url: string, type?: string | null, name?: string | null, categoryKey?: string | null }} args
 */
export async function subscribe({ url, type = null, name = null, categoryKey = null }) {
  const address = normalizeFeedUrl(url);
  const existing = await library.query('feeds.byUrl', { url: address });
  if (existing && !existing.trashedAt) return { already: true, key: existing.key, name: existing.name };
  const platform = platformOf(address);
  // A fileless platform's feed (3.0.5: an artist's new releases) is its newest items, with no file to read.
  const fileless = platform && platformNamed(platform.platform)?.fileless ? await latestFromPlatform(platform) : null;
  /** @type {any} */ const r = fileless ?? await fetchFeed({ url: address, fresh: true });
  await library.request('logRequest', { details: { url: address, purpose: 'subscribe', via: r.via, status: r.status, failure: r.ok ? null : r.code, ms: r.ms, bytes: r.bytes ?? null } }, { write: true }).catch(() => {});
  if (!r.ok) return { ok: false, code: r.code, reason: r.reason, html: r.html ?? null, finalUrl: r.finalUrl ?? address };
  const now = Date.now();
  const detected = detectType({ url: address, feed: r.feed });
  const chosen = type ?? detected.type;
  const key = await keyFor.feed(address);
  const feedName = (name ?? r.feed.title ?? '').trim() || new URL(address).hostname;
  /** @type {import('./library.js').LocalChange[]} */ const changes = [{
    o: 'put', t: 'Feeds', k: key,
    v: {
      FeedType: chosen, TypeSource: type ? 'You' : 'Detected', TypeReason: type ? null : detected.reason, Name: feedName.slice(0, 200),
      Description: r.feed.description, WebsiteURL: r.feed.link, FeedURL: address, FeedFormat: r.feed.format, ImageURL: r.feed.image,
      CategoryID: categoryKey, Status: 'Active', CreatedAt: now, Platform: platform?.platform ?? null, PlatformID: platform?.platformId ?? null,
    },
  }];
  const itemType = type ? (feedType(type)?.itemType ?? detected.itemType) : detected.itemType;
  // A platform that reads the newest items better than the file does (2.1.1) gives the
  // first ones too; the file's others come beside them.
  /** @type {any} */ const better = platform && !fileless ? await latestFromPlatform(platform) : null;
  const theirs = new Set(better?.feed.items.map((/** @type {import('./feed-parse.js').ParsedItem} */ it) => it.externalId) ?? []);
  const first = better ? { ...r.feed, items: [...better.feed.items, ...(better.only ? [] : r.feed.items.filter((/** @type {import('./feed-parse.js').ParsedItem} */ it) => !theirs.has(it.externalId)))] } : r.feed;
  const items = await itemChanges({ key, itemType, forgive: null, categoryKey, name: feedName, platform: platform?.platform, platformId: platform?.platformId, type: chosen }, first.items, now, await activeRules(), await deletedItems(), first);
  await library.change([...changes, ...items.changes]);
  const row = await library.query('feeds.one', { key });
  await library.deviceWrite([{ table: 'Feeds', key, values: { LastFetchedAt: now, LastSuccessAt: now, ErrorCount: 0, NextFetchAt: nextFetchAt(now, await checkEveryMinutes(), 0), HttpETag: r.etag ?? null, HttpLastModified: r.modified ?? null } }]);
  await library.logEvent('feed.added', { feed: feedName, items: items.changes.length || undefined }, { feedId: row?.id ?? null });
  await library.logEvent('feed.type-detected', { feed: feedName, type: detected.type, reason: detected.reason }, { feedId: row?.id ?? null });
  // A platform's history comes in the background (10.1.1, 3.10.3: a channel's uploads).
  if (platform) fetchOlder(key).catch((e) => console.error('older items', e));
  return { ok: true, key, name: feedName, type: chosen, reason: detected.reason, items: items.changes.length };
}

/* ------------------------------------------------------------------ the schedule */

let started = false;

/** Wires the handlers and the schedule into this tab. Only the tab in charge checks. */
export function startChecking() {
  if (started || !library) return;
  started = true;
  library.handle('check', (args) => checkFeeds(args));
  library.handle('subscribe', (args) => subscribe(args));
  startOlder();
  /** @type {ReturnType<typeof setInterval> | null} */ let timer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */ let opening = null;
  effect(() => {
    const s = library.state.value;
    const inCharge = s.role === 'leader' && s.open;
    const scheduled = () => checkFeeds().then((r) => { if (r.newItems > 0) notify(t('notice.newItems', { n: r.newItems }), { kind: 'ok', href: '/items/unread' }); }).catch(() => {});
    if (inCharge && !timer) {
      opening = setTimeout(scheduled, 1500);
      timer = setInterval(scheduled, 5 * MINUTE); // feeds.due decides what's actually due
    } else if (!inCharge && timer) {
      clearInterval(timer); timer = null;
      if (opening) { clearTimeout(opening); opening = null; }
    }
  });
}
