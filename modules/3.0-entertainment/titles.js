// What you do to a title in the Entertainment tab (3.0.2 to 3.0.4): add one a source
// found, put it on a list, rate it, write notes about it, favorite it, refresh its
// details, move it to the Trash. Each is one change through the library, so it syncs as
// any other. Titles from a source take their key from it (db/keys.js), so a book added on
// two devices is one book.

import { library } from '../../core/library.js';
import { keyFor } from '../../db/keys.js';
import { notify } from '../../core/notices.js';
import { t } from '../../core/catalog.js';
import { titleSections, loadPart, feedType } from '../../core/modules.js';
import { serviceUsable } from '../../core/services.js';
import { unsubscribe, resubscribe } from '../../core/feed-actions.js';
import { formatDate } from '../../core/time.js';

/** @typedef {import('../../core/modules.js').ListId} ListId */
/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */
/** @typedef {import('../../core/modules.js').TitleSectionPlug} TitleSectionPlug */

/** The lists, in the order they show (3.0.3). @type {ListId[]} */
export const LISTS = ['want', 'doing', 'paused', 'done', 'dropped'];

/** Each list's Titles.Status, as the library keeps it whatever the section calls it. */
export const STATUS = /** @type {Record<ListId, string>} */ ({ want: 'Want to', doing: 'In progress', paused: 'On hold', done: 'Done', dropped: 'Dropped' });

/** The list a Titles.Status is, or null for none. */
export const listOf = (/** @type {string | null | undefined} */ status) => LISTS.find((l) => STATUS[l] === status) ?? null;

/** A section by its address (books) or its name (Books), among the modules that are on. */
export const sectionOf = (/** @type {string | null | undefined} */ slugOrName) => titleSections().find((s) => s.slug === slugOrName || s.section === slugOrName) ?? null;

/** What a list is called in a section: Want to Read, Reading... */
export const listName = (/** @type {TitleSectionPlug | null} */ section, /** @type {ListId} */ list) => section?.lists[list]?.() ?? t(`entertainment.list.${list}`);

/** Details older than this are read again from the source when the title opens. */
export const REFRESH_AFTER = 30 * 24 * 3600 * 1000;

/**
 * The whole status group (sync/spec.js: Status, StatusAt, StartedAt, FinishedAt,
 * TimesFinished) after a move to a list: starting it notes when; finishing it notes when
 * and counts one more time. Moving it back doesn't undo when it was started or finished.
 * @param {ListId | null} list
 * @param {{ status?: string | null, startedAt?: number | null, finishedAt?: number | null, times?: number | null } | null} before
 * @param {number} now
 */
export function statusChange(list, before, now) {
  const was = before ?? {};
  const finishing = list === 'done' && was.status !== STATUS.done;
  return {
    Status: list ? STATUS[list] : null,
    StatusAt: now,
    StartedAt: was.startedAt ?? (list === 'doing' || finishing ? now : null),
    FinishedAt: finishing ? now : was.finishedAt ?? null,
    TimesFinished: (Number(was.times) || 0) + (finishing ? 1 : 0),
  };
}

/** The key a title from a source goes in under: a key deleted for good moves along to the next, the same on every device. */
export async function titleKeyToAdd(/** @type {string} */ source, /** @type {string} */ sourceId) {
  let key = await keyFor.title(source, sourceId);
  while (await library.query('titles.deleted', { key })) key = await keyFor.next(key);
  return key;
}

const json = (/** @type {unknown} */ v) => (v && typeof v === 'object' && Object.keys(v).length ? JSON.stringify(v) : null);

/** A found title's details, as the about group carries them. @param {FoundTitle} f @param {number | null} refreshedAt */
const aboutOf = (f, refreshedAt) => ({
  Name: String(f.name).slice(0, 500), Creator: f.creator ?? null, ReleaseDate: f.releaseDate ?? null, Description: f.description ?? null,
  ImageURL: f.imageUrl ?? null, ExternalIDs: json(f.externalIds), Details: json({ ...(f.details ?? {}), ...(f.url ? { url: f.url } : {}) }), RefreshedAt: refreshedAt,
});

/* ------------------------------------------------------------------ titles that are feeds (3.5, 3.10) */

/** Titles.Source for a title that's a feed you follow: a podcast, a channel. Its SourceID is the feed's key. */
export const FEED = 'Feed';

/** A feed's description as plain words. */
const plain = (/** @type {unknown} */ html) => {
  const text = String(html ?? '').replace(/<\/(p|div)\s*>/gi, '\n\n').replace(/<(br|\/li)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();
  return text ? text.slice(0, 5000) : null;
};

/** A followed feed (feeds.one, or titles.unmade's row) as what its title says about it. @returns {FoundTitle} */
export const fromFeed = (/** @type {any} */ f, /** @type {string} */ kind) => ({
  sourceId: f.key, kind, name: String(f.name ?? ''), creator: null, releaseDate: null, description: plain(f.description), imageUrl: f.imageUrl ?? f.image ?? null, url: f.site ?? null,
});

/**
 * A title for each feed of a section's type that has none yet (3.5, 3.10), so each can
 * have a list, a rating and notes; named after its feed, so two devices make one. One
 * deleted for good stays deleted, and one in the Trash stays there.
 * @param {TitleSectionPlug} section
 * @returns {Promise<number>} how many were made
 */
export async function makeFeedTitles(section) {
  if (!section.feedType) return 0;
  const feeds = /** @type {any[]} */ (await library.query('titles.unmade', { feedType: section.feedType, section: section.section }));
  const now = Date.now();
  /** @type {import('../../core/library.js').LocalChange[]} */ const changes = [];
  for (const f of feeds) {
    const key = await keyFor.title(FEED, f.key);
    if (await library.query('titles.deleted', { key })) continue;
    changes.push({
      o: 'put', t: 'Titles', k: key,
      v: { Section: section.section, TitleKind: section.kind ?? 'Show', Source: FEED, SourceID: f.key, FeedID: f.key, CreatedAt: f.createdAt ?? now,
        ...aboutOf(fromFeed(f, section.kind ?? 'Show'), now), Status: null, StatusAt: null, StartedAt: null, FinishedAt: null, TimesFinished: 0 },
    });
  }
  if (changes.length) await library.change(changes);
  return changes.length;
}

/**
 * Follows a feed a source found (3.5: a podcast from Apple Podcasts) and answers its
 * title's source and id: the feed's key. One you'd stopped following picks up again.
 * @returns {Promise<{ feedKey: string }>}
 */
async function followFound(/** @type {FoundTitle} */ found) {
  const url = found.url ?? found.sourceId;
  const r = await library.request('subscribe', { url }, { write: true });
  if (!r?.ok && !r?.already) throw new Error(r?.reason ?? t('entertainment.find.followFailed'));
  if (r.already) {
    const feed = await library.query('feeds.byUrl', { url });
    if (feed?.status === 'Unsubscribed') await resubscribe(r.key, feed.name);
  }
  return { feedKey: r.key };
}

/**
 * Adds a title a source found to one of a section's lists (3.0.2, 3.0.3). One you
 * already have moves to that list instead, and comes back from the Trash if it was there.
 * A source that finds feeds (feeds) follows the feed first, and the title is the feed's.
 * @param {{ section: string, source: string, found: FoundTitle, list: ListId | null, refreshed?: boolean, feeds?: boolean }} args
 * @returns {Promise<string>} the title's key
 */
export async function addTitle({ section, source, found, list, refreshed = false, feeds = false }) {
  const now = Date.now();
  const feedKey = feeds ? (await followFound(found)).feedKey : null;
  if (feedKey) { source = FEED; found = { ...found, sourceId: feedKey }; }
  const key = await titleKeyToAdd(source, found.sourceId);
  const had = await library.query('titles.one', { key });
  if (had) {
    await library.change([
      { o: 'set', t: 'Titles', k: key, v: statusChange(list, had, now) },
      ...(had.trashedAt ? [{ o: /** @type {const} */ ('set'), t: 'Titles', k: key, v: { TrashedAt: null, TrashedWith: null } }] : []),
    ]);
    return key;
  }
  await library.change([{
    o: 'put', t: 'Titles', k: key,
    v: { Section: section, TitleKind: found.kind, Source: source, SourceID: found.sourceId, CreatedAt: now, ...aboutOf(found, refreshed ? now : null), ...statusChange(list, null, now),
      ...(feedKey ? { FeedID: feedKey } : {}) },
  }]);
  if (list) await library.logEvent('title.added', { title: found.name, list: listName(sectionOf(section), list) }, {});
  return key;
}

/** Moves a title to a list, or off every list (null). */
export async function setList(/** @type {any} */ title, /** @type {ListId | null} */ list) {
  await library.change([{ o: 'set', t: 'Titles', k: title.key, v: statusChange(list, title, Date.now()) }]);
}

/** Finished it again (3.0.3): one more time, and when. */
export async function finishedAgain(/** @type {any} */ title) {
  const now = Date.now();
  await library.change([{ o: 'set', t: 'Titles', k: title.key, v: { Status: STATUS.done, StatusAt: now, StartedAt: title.startedAt ?? null, FinishedAt: now, TimesFinished: (Number(title.times) || 0) + 1 } }]);
}

/** Your rating, 1 to 10 (shown as five stars in halves), or null to take it away (3.0.4). */
export const rate = (/** @type {string} */ key, /** @type {number | null} */ rating) => library.change([{ o: 'set', t: 'Titles', k: key, v: { Rating: rating == null ? null : Math.min(10, Math.max(1, Math.round(rating))) } }]);

export const favorite = (/** @type {string} */ key, on = true) => library.change([{ o: 'set', t: 'Titles', k: key, v: { FavoritedAt: on ? Date.now() : null } }]);

/* ------------------------------------------------------------------ notes */

const escape = (/** @type {string} */ s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** Notes as the library keeps them (Titles.Notes, HTML): a paragraph per blank-line-separated part, line breaks kept. Empty: null. */
export function notesToHtml(/** @type {string} */ text) {
  const parts = String(text ?? '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts.map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('') : null;
}

/** Notes back as text to edit. */
export function notesToText(/** @type {string | null | undefined} */ html) {
  if (!html) return '';
  return String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p>/gi, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
}

export const saveNotes = (/** @type {string} */ key, /** @type {string} */ text) => library.change([{ o: 'set', t: 'Titles', k: key, v: { Notes: notesToHtml(text) } }]);

/* ------------------------------------------------------------------ the Trash, and details again */

/** Moves a title to the Trash with Undo; its status, rating and notes come back with it. */
export async function trashTitle(/** @type {string} */ key, /** @type {string} */ name) {
  await library.change([{ o: 'set', t: 'Titles', k: key, v: { TrashedAt: Date.now(), TrashedWith: null } }]);
  await library.logEvent('title.deleted', { title: name }, {});
  notify(t('entertainment.notice.deleted', { name }), { undo: () => library.change([{ o: 'set', t: 'Titles', k: key, v: { TrashedAt: null, TrashedWith: null } }]) });
}

/**
 * Reads a title's details again from its source (3.0.2), when the source can and its
 * service is on: the about group as one set. Nothing changes when it can't, or the source
 * no longer knows it.
 * @param {any} title titles.one
 * @returns {Promise<'refreshed' | 'gone' | 'unavailable'>}
 */
export async function refreshTitle(title) {
  // A feed's title follows its feed: its name, picture, description and site.
  if (title.source === FEED) {
    const f = await library.query('feeds.one', { key: title.sourceId });
    if (!f) return 'gone';
    await library.change([{ o: 'set', t: 'Titles', k: title.key, v: aboutOf(fromFeed(f, title.kind), Date.now()) }]);
    return 'refreshed';
  }
  const plug = sectionOf(title.section)?.sources.find((s) => s.id === title.source) ?? null;
  if (!plug || (plug.service && !(await serviceUsable(plug.service)))) return 'unavailable';
  const part = await loadPart(plug.run);
  if (!part?.refresh) return 'unavailable';
  const found = await part.refresh(title.sourceId);
  if (!found) return 'gone';
  // What the source no longer says is kept as it was: a refresh only adds and corrects.
  const before = { name: title.name, creator: title.creator, releaseDate: title.released, description: title.description, imageUrl: title.image, url: null, externalIds: parse(title.externalIds), details: parse(title.details) };
  const merged = /** @type {FoundTitle} */ ({
    sourceId: title.sourceId, kind: title.kind, name: found.name || before.name, creator: found.creator ?? before.creator, releaseDate: found.releaseDate ?? before.releaseDate,
    description: found.description ?? before.description, imageUrl: found.imageUrl ?? before.imageUrl, url: found.url ?? /** @type {any} */ (before.details)?.url ?? null,
    externalIds: { ...(before.externalIds ?? {}), ...(found.externalIds ?? {}) }, details: { ...(before.details ?? {}), ...(found.details ?? {}) },
  });
  await library.change([{ o: 'set', t: 'Titles', k: title.key, v: aboutOf(merged, Date.now()) }]);
  return 'refreshed';
}

/* ------------------------------------------------------------------ following (3.0.5) */

/** A release's day, as its source dates it: an all-day date is the same day everywhere, so it's read in UTC. */
export function dayOf(/** @type {number} */ ms, allDay = true, now = Date.now()) {
  const sameYear = new Date(ms).getUTCFullYear() === new Date(now).getUTCFullYear();
  return formatDate({ month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), ...(allDay ? { timeZone: 'UTC' } : {}) }, new Date(ms));
}

/** The start of today, as all-day dates are kept (UTC midnight): releases from then on are still to come. */
export function startOfToday(now = new Date()) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Following needs the Calendars feed type: a title's new releases arrive as events on their dates. */
export const canFollow = () => !!feedType('Calendars');

/** The address a title's new releases arrive from, when its source can follow it. */
export const followAddress = (/** @type {any} */ title) => sectionOf(title.section)?.sources.find((s) => s.id === title.source)?.follow?.(title.sourceId) ?? null;

/**
 * Follows a title for its new releases (3.0.5): subscribes to its source's feed of them,
 * a Calendars feed checked once a day, and links it to the title (Titles.FeedID). A feed
 * you'd stopped following picks up again.
 * @returns {Promise<{ ok: boolean, key?: string, reason?: string }>}
 */
export async function followTitle(/** @type {any} */ title) {
  const url = followAddress(title);
  if (!url || !canFollow()) return { ok: false };
  const name = t('entertainment.follow.feedName', { name: title.name });
  const r = await library.request('subscribe', { url, type: 'Calendars', name }, { write: true });
  if (!r?.ok && !r?.already) return { ok: false, reason: r?.reason };
  if (r.already) {
    const feed = await library.query('feeds.byUrl', { url });
    if (feed?.status === 'Unsubscribed') await resubscribe(r.key, feed.name);
  } else {
    // Releases are announced weeks ahead: once a day is plenty, and kind to the source.
    await library.change([{ o: 'set', t: 'Feeds', k: r.key, v: { CheckEveryMinutes: 1440, SendNotices: null } }]);
  }
  await library.change([{ o: 'set', t: 'Titles', k: title.key, v: { FeedID: r.key } }]);
  return { ok: true, key: r.key };
}

/** Stops following (3.0.5): the feed stops being checked, its releases so far stay. */
export async function unfollowTitle(/** @type {any} */ title) {
  if (!title.feedKey) return;
  await unsubscribe(title.feedKey, t('entertainment.follow.feedName', { name: title.name }));
  await library.change([{ o: 'set', t: 'Titles', k: title.key, v: { FeedID: null } }]);
}

/** A JSON column as an object, or null. */
export function parse(/** @type {unknown} */ v) {
  if (v && typeof v === 'object') return /** @type {Record<string, any>} */ (v);
  try { const o = JSON.parse(String(v ?? '')); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
