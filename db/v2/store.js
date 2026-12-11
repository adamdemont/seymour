// The write layer of schema version 2: everything a source sends and everything you do,
// as the changes the library worker applies through the merge and sends to your other
// devices (workers/library-ops.js: { o: put | set | del, t, k | ks, v }, links as keys).
// Pure: it reads nothing and writes nothing itself, so the same change lands the same way
// on every device. Slice R2 wires it to the worker; the tests run it through two devices.
//
// What's worked out on the way in, so it never has to be worked out per query: the page
// address as Mentions matches it (Items.URLKey), the links in the text (ItemBodies.Links),
// the same story from another source (Items.StoryHash). The source's filing isn't sent:
// each device works it out from the source (Items.SourceCategoryID), so devices that get
// changes in different orders still agree.

import { keyFor, randomKey, storyHash } from '../keys.js';
import { yearlyFrom } from '../../core/yearly.js';
import { urlKey, linksIn } from './links.js';
import { identityKey, identityValue } from './people.js';

/** @typedef {{ o: 'put' | 'set' | 'del', t: string, k?: string, ks?: string[], v?: Record<string, any> }} Change */

export const SECTIONS = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];
/** @type {Record<string, string>} */
export const DETAIL_TABLE = { Articles: 'ArticleDetails', Events: 'EventDetails', Forums: 'ThreadDetails', Social: 'PostDetails', Podcasts: 'EpisodeDetails', Videos: 'VideoDetails' };
/** @type {Record<string, string>} */
const DEFAULT_KIND = { Articles: 'Post', Events: 'Event', Forums: 'Thread', Social: 'Post', Podcasts: 'Full', Videos: 'Video' };

// The detail columns a source sends, per section (the fixed ones in db/v2/sync-spec.js).
/** @type {Record<string, string[]>} */
const SENT = {
  ArticleDetails: ['WordCount', 'HasImages', 'CommentCount', 'IsPaywalled'],
  EventDetails: ['StartsAt', 'EndsAt', 'IsAllDay', 'TimeZone', 'Place', 'Address', 'Latitude', 'Longitude', 'OnlineURL', 'Cost', 'Organizer', 'Status',
    'PreviousStartsAt', 'Recurrence', 'SeriesKey'],
  ThreadDetails: ['Forum', 'Board', 'Replies', 'LastActivityAt', 'IsSolved', 'AnswerPostID'],
  PostDetails: ['Network', 'Account', 'BoostedBy', 'Conversation', 'Boosts', 'Likes', 'Replies', 'ContentWarning', 'HasAltText', 'Hashtags', 'MentionsYou'],
  EpisodeDetails: ['DurationSeconds', 'Season', 'Number', 'AudioURL', 'AudioType', 'AudioBytes', 'ChaptersURL', 'TranscriptURL', 'IsExplicit', 'People'],
  VideoDetails: ['Platform', 'VideoID', 'DurationSeconds', 'StartsAt', 'Views', 'HasCaptions', 'Chapters', 'Playlist', 'CanDownload'],
};
const JSON_COLUMNS = new Set(['Hashtags', 'People', 'Chapters', 'Media']);
const json = (/** @type {any} */ v) => (v == null ? null : typeof v === 'string' ? v : JSON.stringify(v));
const bool = (/** @type {any} */ v) => (v ? 1 : 0);

/* ------------------------------------------------------------------ sources */

/**
 * Following a source: its key comes from the address it was first added with, so two
 * devices that follow the same address make one source.
 * @param {{ section: string, kind: string, name: string, address: string, format: string, website?: string | null, platform?: string | null,
 *   platformId?: string | null, imageUrl?: string | null, categoryKey?: string | null, fetchScope?: string, fetchLatest?: number, now: number }} s
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function followSource(s) {
  if (!SECTIONS.includes(s.section)) throw new Error(`Not a section: ${s.section}`);
  const key = await keyFor.feed(s.address);
  return {
    key,
    changes: [{ o: 'put', t: 'Sources', k: key, v: {
      Section: s.section, SourceKind: s.kind, Name: s.name, Address: s.address, Format: s.format, WebsiteURL: s.website ?? null,
      Platform: s.platform ?? null, PlatformID: s.platformId ?? null, ImageURL: s.imageUrl ?? null, CategoryID: s.categoryKey ?? null,
      FetchScope: s.fetchScope ?? 'Only new', FetchLatest: s.fetchLatest ?? null, CreatedAt: s.now,
    } }],
  };
}

/** Following, Paused (kept, not checked) or Muted (kept, left out of counts) (0.4.6). */
export const sourceStatus = (/** @type {string | string[]} */ keys, /** @type {'Following' | 'Paused' | 'Muted'} */ status) =>
  [/** @type {Change} */ ({ o: 'set', t: 'Sources', ...many(keys), v: { Status: status } })];

/** Unfollowing: the source goes to the Trash with its items, except favorites (0.9.2). */
export const unfollow = (/** @type {string} */ sourceKey, /** @type {number} */ now) => /** @type {Change[]} */ ([{ o: 'set', t: 'Sources', k: sourceKey, v: { TrashedAt: now, TrashedWith: null } }]);

/** Filing a source files its items, except those you filed yourself (a trigger on each device). */
/**
 * What you set for one source (6.5): its name, how often it's checked (minutes; empty =
 * the refresh setting), its options (full text or summary) and rules (mark read on arrival,
 * words that fold its posts). Options and rules are written whole.
 * @param {string} sourceKey
 * @param {{ name?: string, checkEvery?: number | null, options?: Record<string, any> | null, rules?: Record<string, any> | null }} v
 */
export function editSource(sourceKey, v) {
  /** @type {Record<string, any>} */ const out = {};
  if (v.name !== undefined) out.Name = v.name.trim();
  if (v.checkEvery !== undefined) out.CheckEveryMinutes = v.checkEvery;
  if (v.options !== undefined) out.Options = v.options && Object.keys(v.options).length ? JSON.stringify(v.options) : null;
  if (v.rules !== undefined) out.Rules = v.rules && Object.keys(v.rules).length ? JSON.stringify(v.rules) : null;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Sources', k: sourceKey, v: out }]);
}

export const fileSource = (/** @type {string} */ sourceKey, /** @type {string | null} */ categoryKey) => [{ o: 'set', t: 'Sources', k: sourceKey, v: { CategoryID: categoryKey } }];

/* ------------------------------------------------------------------ items from a source */

/**
 * An item as a source sent it, ready to store. `details` holds the section's columns by
 * their schema names (StartsAt, Replies, Account, AudioURL, VideoID...).
 * @typedef {{ externalId: string, title: string, author?: string | null, url?: string | null, publishedAt: number, changedAt?: number | null,
 *   kind?: string, summary?: string | null, content?: string | null, imageUrl?: string | null, media?: any, language?: string | null,
 *   commentsUrl?: string | null, sensitive?: boolean, trackersRemoved?: number, details?: Record<string, any> }} Fetched
 */

/**
 * Storing what a source sent: one put carrying the item, its text and its section's
 * details. Sent again when the source changes it (an event moved, new replies), the put
 * replaces what the source sent and keeps everything you chose.
 * @param {{ key: string, section: string, categoryKey?: string | null }} source
 * @param {Fetched} f
 * @param {number} now
 * @returns {Promise<{ key: string, change: Change }>}
 */
export async function storeFetched(source, f, now) {
  const key = await keyFor.item(source.key, f.externalId);
  const page = urlKey(f.url);
  const table = DETAIL_TABLE[source.section];
  /** @type {Record<string, any>} */
  const v = {
    SourceID: source.key, Section: source.section, Kind: f.kind ?? DEFAULT_KIND[source.section], Title: f.title, Author: f.author ?? null,
    URL: f.url ?? null, URLKey: page, PublishedAt: f.publishedAt, ChangedAt: f.changedAt ?? null,
    StoryHash: page ? await storyHash(page) : null, IsSensitive: bool(f.sensitive), TrackersRemoved: f.trackersRemoved ?? 0,
    AddedBy: 'Source', OriginItemID: null, CreatedAt: now,
    'ItemBodies.ExternalID': f.externalId, 'ItemBodies.Summary': f.summary ?? null, 'ItemBodies.Content': f.content ?? null,
    'ItemBodies.ImageURL': f.imageUrl ?? null, 'ItemBodies.Media': json(f.media), 'ItemBodies.Language': f.language ?? null,
    'ItemBodies.CommentsURL': f.commentsUrl ?? null,
    'ItemBodies.Links': JSON.stringify(linksIn(`${f.summary ?? ''}${f.content ?? ''}`, f.url ?? null)),
  };
  // A column the source didn't send is left out: the put then carries the schema's default
  // for it (0 for a flag), the same on every device.
  for (const col of SENT[table]) {
    const value = f.details?.[col];
    if (value === undefined || value === null) continue;
    v[`${table}.${col}`] = JSON_COLUMNS.has(col) ? json(value) : typeof value === 'boolean' ? bool(value) : value;
  }
  if (source.section === 'Events' && v['EventDetails.StartsAt'] == null) throw new Error('An event needs StartsAt');
  if (source.section === 'Podcasts' && !v['EpisodeDetails.AudioURL']) throw new Error('An episode needs AudioURL');
  if (source.section === 'Videos' && !(v['VideoDetails.Platform'] && v['VideoDetails.VideoID'])) throw new Error('A video needs Platform and VideoID');
  if (source.section === 'Social' && !(v['PostDetails.Network'] && v['PostDetails.Account'])) throw new Error('A post needs Network and Account');
  return { key, change: { o: 'put', t: 'Items', k: key, v } };
}

/**
 * One article you added from a link (modules/articles.md, Add): no source, what Seymour
 * fetched from its page as its text, and your choices (favorite, read, filed) as their own
 * changes after the put, as you'd make them by hand.
 * @param {{ url: string, title: string, author?: string | null, publishedAt?: number | null, html?: string | null, excerpt?: string | null,
 *   imageUrl?: string | null, words?: number | null, favorite?: boolean, read?: boolean, categoryKey?: string | null, now: number }} a
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addArticle(a) {
  const key = randomKey();
  const page = urlKey(a.url);
  const html = a.html ?? null;
  /** @type {Change[]} */
  const changes = [{ o: 'put', t: 'Items', k: key, v: {
    SourceID: null, Section: 'Articles', Kind: 'Post', Title: a.title, Author: a.author ?? null, URL: a.url, URLKey: page,
    PublishedAt: a.publishedAt ?? a.now, StoryHash: page ? await storyHash(page) : null, AddedBy: 'You', OriginItemID: null, CreatedAt: a.now,
    'ItemBodies.ExternalID': a.url, 'ItemBodies.Summary': a.excerpt ?? null, 'ItemBodies.Content': html, 'ItemBodies.ImageURL': a.imageUrl ?? null,
    'ItemBodies.Links': JSON.stringify(linksIn(html ?? '', a.url)),
    'ArticleDetails.WordCount': a.words || null, 'ArticleDetails.HasImages': /<img\b/i.test(html ?? '') || !!a.imageUrl ? 1 : 0,
  } }];
  if (a.favorite) changes.push(...favorite(key, a.now));
  if (a.read) changes.push(...markRead(key, a.now));
  if (a.categoryKey) changes.push(...fileItems(key, a.categoryKey));
  return { key, changes };
}

/**
 * One post you added from its link (modules/social.md, Add one post): no account followed,
 * kept as its network sent it. Its key comes from its id, so adding it twice is one post.
 * @param {Fetched} f @param {number} now
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addPost(f, now) {
  const { key, change } = await storeFetched({ key: 'you:social', section: 'Social' }, f, now);
  /** @type {any} */ (change).v = { .../** @type {any} */ (change).v, SourceID: null, AddedBy: 'You' };
  return { key, changes: [change] };
}

/**
 * A link you kept (Saved's import, the share sheet; R9) as a video or a post: no source, as
 * the link says. Its key comes from its address, so keeping it twice is one item.
 * @param {'Videos' | 'Social'} section @param {Fetched} f @param {number} now
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addKept(section, f, now) {
  const { key, change } = await storeFetched({ key: `you:${section.toLowerCase()}`, section }, f, now);
  /** @type {any} */ (change).v = { .../** @type {any} */ (change).v, SourceID: null, AddedBy: 'You' };
  return { key, changes: [change] };
}

/**
 * One thread you added from a link (modules/forums.md, Add one thread): no forum followed,
 * its first post as its text, followed so it keeps tracking new replies (8.6). Its id is its
 * address, so the same thread from a forum you follow later is the same thread.
 * @param {{ url: string, title: string, author?: string | null, publishedAt?: number | null, html?: string | null, forum?: string | null, board?: string | null,
 *   replies?: number, solution?: string | null, lastActivityAt?: number | null, now: number }} x
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addThread(x) {
  const key = randomKey();
  const page = urlKey(x.url);
  const html = x.html ?? null;
  /** @type {Change[]} */
  const changes = [{ o: 'put', t: 'Items', k: key, v: {
    SourceID: null, Section: 'Forums', Kind: 'Thread', Title: x.title, Author: x.author ?? null, URL: x.url, URLKey: page,
    PublishedAt: x.publishedAt ?? x.now, StoryHash: page ? await storyHash(page) : null, AddedBy: 'You', OriginItemID: null, CreatedAt: x.now,
    'ItemBodies.ExternalID': x.url, 'ItemBodies.Content': html, 'ItemBodies.Links': JSON.stringify(linksIn(html ?? '', x.url)),
    'ThreadDetails.Forum': x.forum ?? null, 'ThreadDetails.Board': x.board ?? null, 'ThreadDetails.Replies': x.replies ?? 0,
    'ThreadDetails.LastActivityAt': x.lastActivityAt ?? x.publishedAt ?? x.now, 'ThreadDetails.IsSolved': x.solution ? 1 : 0,
    ...(x.solution ? { 'ThreadDetails.AnswerPostID': x.solution } : {}),
  } }];
  changes.push(...followThread(key, x.now));
  return { key, changes };
}

/**
 * A muted word (0.12): a phrase that folds matching items to one line, everywhere or in some
 * sections, for good or until a date. Removing one deletes it.
 * @param {{ phrase: string, wholeWord?: boolean, sections?: string[] | null, expiresAt?: number | null, now: number }} m
 */
export function addMutedWord(m) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'MutedWords', k: key, v: { Phrase: m.phrase.trim(), WholeWord: m.wholeWord === false ? 0 : 1,
    Sections: m.sections?.length ? JSON.stringify(m.sections) : null, ExpiresAt: m.expiresAt ?? null, CreatedAt: m.now } }]) };
}
export const removeMutedWord = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'MutedWords', k: key }]);

/**
 * A place of yours (My places, December 11): what you call it and where it is, kept to two
 * decimals (about a kilometer). Removing one deletes it.
 * @param {{ name: string, label?: string | null, lat: number, lon: number, country?: string | null, position?: number, now: number }} p
 */
export function addPlace(p) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Places', k: key, v: { Name: p.name.trim().slice(0, 80) || (p.label ?? '').slice(0, 80), ...placeWhere(p), Position: p.position ?? p.now, CreatedAt: p.now } }]) };
}
/** Where a place is, rounded. @param {{ label?: string | null, lat: number, lon: number, country?: string | null }} p */
const placeWhere = (p) => ({ Label: p.label?.trim().slice(0, 200) || null, Lat: Math.round(p.lat * 100) / 100, Lon: Math.round(p.lon * 100) / 100,
  Country: typeof p.country === 'string' && /^[a-z]{2}$/i.test(p.country) ? p.country.toUpperCase() : null });
export const renamePlace = (/** @type {string} */ key, /** @type {string} */ name) => /** @type {Change[]} */ ([{ o: 'set', t: 'Places', k: key, v: { Name: name.trim().slice(0, 80) } }]);
export const movePlace = (/** @type {string} */ key, /** @type {{ label?: string | null, lat: number, lon: number, country?: string | null }} */ p) => /** @type {Change[]} */ ([{ o: 'set', t: 'Places', k: key, v: placeWhere(p) }]);
export const placePosition = (/** @type {string} */ key, /** @type {number} */ position) => /** @type {Change[]} */ ([{ o: 'set', t: 'Places', k: key, v: { Position: position } }]);
export const removePlace = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Places', k: key }]);

/**
 * A watch (Watches, December 11): Weather's warnings for a place, or new titles with some
 * words. Removing one deletes it.
 * @param {{ kind: 'Weather' | 'Words', name: string, target: Record<string, unknown>, now: number }} w
 */
export function addWatch(w) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Watches', k: key, v: { Kind: w.kind, Name: w.name.trim().slice(0, 120), Target: JSON.stringify(w.target), Seen: '[]', Hits: '[]', CheckedAt: w.now, Position: w.now, CreatedAt: w.now } }]) };
}
export const pauseWatch = (/** @type {string} */ key, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'Watches', k: key, v: { PausedAt: at } }]);
export const removeWatch = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Watches', k: key }]);
/** What a check found: the ids now told, the latest hits, and when. @param {string} key @param {string[]} seen @param {unknown[]} hits @param {number} now */
export const watchChecked = (key, seen, hits, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'Watches', k: key, v: { Seen: JSON.stringify(seen.slice(-200)), Hits: JSON.stringify(hits.slice(0, 20)), CheckedAt: now } }]);

/**
 * Jobs (December 11; docs/modules/jobs.md): a company's board you follow, and the jobs you
 * track with where each stands. Removing either deletes it.
 * @param {{ company: string, ats: string, org: string, now: number }} b
 */
export function addJobBoard(b) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'JobBoards', k: key, v: { Company: b.company.trim().slice(0, 120) || b.org, Ats: b.ats, Org: b.org.toLowerCase(), Position: b.now, CreatedAt: b.now } }]) };
}
export const renameJobBoard = (/** @type {string} */ key, /** @type {string} */ company) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobBoards', k: key, v: { Company: company.trim().slice(0, 120) } }]);
export const removeJobBoard = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'JobBoards', k: key }]);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
/** The job itself, cut to size. @param {{ title?: string, company?: string | null, location?: string | null, url?: string | null, pay?: string | null }} j */
const jobOf = (j) => ({ Title: cut(j.title, 200) ?? 'A job', Company: cut(j.company, 120), Location: cut(j.location, 200), Url: cut(j.url, 2000), Pay: cut(j.pay, 120) });
/**
 * @param {{ title: string, company?: string | null, location?: string | null, url?: string | null, pay?: string | null, boardJob?: string | null, stage?: string, now: number }} j
 */
export function addJobApplication(j) {
  const key = randomKey();
  const stage = j.stage ?? 'Saved';
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'JobApplications', k: key, v: {
    ...jobOf(j), BoardJob: j.boardJob ?? null, Stage: stage, StageAt: j.now, AppliedAt: stage === 'Saved' ? null : j.now,
    History: JSON.stringify([{ stage, at: j.now }]), CreatedAt: j.now,
  } }]) };
}
export const editJobApplication = (/** @type {string} */ key, /** @type {Parameters<typeof jobOf>[0]} */ j) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: jobOf(j) }]);
/**
 * A job moves to a stage: when, added to its history, and the day you applied the first
 * time it leaves Saved.
 * @param {string} key @param {{ stage: string, history: { stage: string, at: number }[], appliedAt: number | null }} was @param {string} stage @param {number} now
 */
export const jobStage = (key, was, stage, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: {
  Stage: stage, StageAt: now, AppliedAt: was.appliedAt ?? (stage === 'Saved' ? null : now), History: JSON.stringify([...was.history, { stage, at: now }].slice(-50)),
} }]);
export const jobNext = (/** @type {string} */ key, /** @type {string | null} */ step, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: { NextStep: cut(step, 300), NextAt: at } }]);
export const jobNotes = (/** @type {string} */ key, /** @type {string | null} */ contact, /** @type {string | null} */ notes) => /** @type {Change[]} */ ([
  { o: 'set', t: 'JobApplications', k: key, v: { Contact: cut(contact, 300), Notes: cut(notes, 10000) } }]);
export const removeJobApplication = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'JobApplications', k: key }]);

/**
 * Products (December 11; docs/modules/products.md): a page whose price you track, and what
 * each check found. Removing one deletes it.
 * @param {{ url: string, title: string, store?: string | null, image?: string | null, price: number, currency?: string | null, inStock?: boolean | null, target?: number | null, now: number }} p
 */
export function addProduct(p) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Products', k: key, v: {
    Url: p.url, Title: cut(p.title, 300) ?? p.url, Store: cut(p.store, 120), ImageUrl: cut(p.image, 2000), Price: p.price, Currency: cut(p.currency, 3),
    InStock: p.inStock == null ? null : p.inStock ? 1 : 0, Lowest: p.price, LowestAt: p.now, History: JSON.stringify([{ at: p.now, price: p.price }]),
    Target: p.target ?? null, CheckedAt: p.now, Position: p.now, CreatedAt: p.now,
  } }]) };
}
/**
 * What a check found: the price added to the history when it changed (or a day passed),
 * the lowest kept; or why there was no price.
 * @param {string} key
 * @param {{ price: number | null, lowest: number | null, lowestAt: number | null, history: { at: number, price: number }[] }} was
 * @param {{ price: number, currency?: string | null, inStock?: boolean | null, title?: string | null, image?: string | null } | { problem: string }} found
 * @param {number} now
 */
export function productChecked(key, was, found, now) {
  if ('problem' in found) return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { CheckedAt: now, Problem: found.problem.slice(0, 60) } }]);
  const last = was.history[was.history.length - 1];
  const history = last && last.price === found.price && now - last.at < 86_400_000 ? was.history : [...was.history, { at: now, price: found.price }].slice(-200);
  const lower = was.lowest == null || found.price < was.lowest;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: {
    Price: found.price, Currency: cut(found.currency, 3), InStock: found.inStock == null ? null : found.inStock ? 1 : 0,
    Lowest: lower ? found.price : was.lowest, LowestAt: lower ? now : was.lowestAt, History: JSON.stringify(history), CheckedAt: now, Problem: null,
  } }]);
}
export const productTarget = (/** @type {string} */ key, /** @type {number | null} */ target) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { Target: target, TargetToldAt: null } }]);
export const productTold = (/** @type {string} */ key, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { TargetToldAt: at } }]);
export const removeProduct = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Products', k: key }]);

/**
 * One episode you added from a link (modules/podcasts.md, Add): its audio, and what its page
 * said, with no show.
 * @param {{ audioUrl: string, pageUrl?: string | null, title: string, author?: string | null, publishedAt?: number | null, html?: string | null,
 *   imageUrl?: string | null, duration?: number | null, audioType?: string | null, now: number }} e
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addEpisode(e) {
  const key = randomKey();
  const page = urlKey(e.pageUrl ?? e.audioUrl);
  return { key, changes: [{ o: 'put', t: 'Items', k: key, v: {
    SourceID: null, Section: 'Podcasts', Kind: 'Full', Title: e.title, Author: e.author ?? null, URL: e.pageUrl ?? null, URLKey: page,
    PublishedAt: e.publishedAt ?? e.now, StoryHash: page ? await storyHash(page) : null, AddedBy: 'You', OriginItemID: null, CreatedAt: e.now,
    'ItemBodies.ExternalID': e.audioUrl, 'ItemBodies.Summary': null, 'ItemBodies.Content': e.html ?? null, 'ItemBodies.ImageURL': e.imageUrl ?? null,
    'ItemBodies.Links': JSON.stringify(linksIn(e.html ?? '', e.pageUrl ?? null)),
    'EpisodeDetails.AudioURL': e.audioUrl, 'EpisodeDetails.AudioType': e.audioType ?? null, 'EpisodeDetails.DurationSeconds': e.duration ?? null,
  } }] };
}

/**
 * One event you added (modules/events.md, Add one event from a link): from its page or a
 * calendar file, with no calendar to follow. Its id is the file's UID or the page's address,
 * so the same event from a calendar you follow later shows once, "also in" (7.3.5).
 * @param {{ title: string, startsAt: number, endsAt?: number | null, allDay?: boolean, zone?: string | null, place?: string | null, address?: string | null,
 *   onlineUrl?: string | null, organizer?: string | null, cost?: string | null, summary?: string | null, url?: string | null, imageUrl?: string | null,
 *   status?: string | null, recurrence?: string | null, uid?: string | null, now: number }} e
 * @returns {Promise<{ key: string, changes: Change[] }>}
 */
export async function addEvent(e) {
  const key = randomKey();
  const page = urlKey(e.url ?? null);
  /** @type {Record<string, any>} */ const v = {
    SourceID: null, Section: 'Events', Kind: 'Event', Title: e.title, URL: e.url ?? null, URLKey: page, PublishedAt: e.now,
    StoryHash: page ? await storyHash(page) : null, AddedBy: 'You', OriginItemID: null, CreatedAt: e.now,
    'ItemBodies.ExternalID': e.uid ?? e.url ?? `event:${key}`, 'ItemBodies.Summary': e.summary ?? null, 'ItemBodies.ImageURL': e.imageUrl ?? null,
    'EventDetails.StartsAt': e.startsAt, 'EventDetails.EndsAt': e.endsAt ?? null, 'EventDetails.IsAllDay': e.allDay ? 1 : 0,
  };
  const optional = { TimeZone: e.zone, Place: e.place, Address: e.address, OnlineURL: e.onlineUrl, Organizer: e.organizer, Cost: e.cost, Status: e.status, Recurrence: e.recurrence };
  for (const [col, value] of Object.entries(optional)) if (value != null) v[`EventDetails.${col}`] = value;
  return { key, changes: [{ o: 'put', t: 'Items', k: key, v }] };
}

/**
 * An event you added, changed (Edit on its page): its title, when, where, notes and repeat.
 * A put, as a checked source's item is written again, since its notes (ItemBodies) are only
 * ever written whole; what you said about it (Going, a favorite, reminders) is in columns
 * it leaves alone, and its key, link and when it was added stay as they were.
 * @param {string} key
 * @param {{ title: string, startsAt: number, endsAt: number | null, allDay: boolean, zone: string | null, place: string | null, summary: string | null, recurrence: string | null }} e
 * @param {{ createdAt: number, publishedAt: number, externalId: string, url: string | null }} was what it was added with, kept
 */
export const editEvent = (key, e, was) => /** @type {Change[]} */ ([{ o: 'put', t: 'Items', k: key, v: {
  SourceID: null, Section: 'Events', Kind: 'Event', Title: e.title, URL: was.url, AddedBy: 'You', PublishedAt: was.publishedAt, CreatedAt: was.createdAt,
  'ItemBodies.ExternalID': was.externalId, 'ItemBodies.Summary': e.summary,
  'EventDetails.StartsAt': e.startsAt, 'EventDetails.EndsAt': e.endsAt, 'EventDetails.IsAllDay': e.allDay ? 1 : 0,
  'EventDetails.TimeZone': e.zone, 'EventDetails.Place': e.place, 'EventDetails.Recurrence': e.recurrence,
} }]);

/**
 * An occasion: an event made from a post, a premiere, a podcast's schedule or a favorite's
 * anniversary (0.13), linked back to where it came from; or a public holiday (7.8), with its
 * own externalId.
 * @param {{ originKey: string | null, title: string, startsAt: number, endsAt?: number | null, allDay?: boolean, place?: string | null, onlineUrl?: string | null, key?: string, externalId?: string, now: number }} o
 */
export function occasion(o) {
  // One made for you by a switch has a key from where it came from, so every device makes the same one.
  const key = o.key ?? randomKey();
  return { key, change: /** @type {Change} */ ({ o: 'put', t: 'Items', k: key, v: {
    SourceID: null, Section: 'Events', Kind: 'Occasion', Title: o.title, PublishedAt: o.now, AddedBy: 'Occasion', OriginItemID: o.originKey, CreatedAt: o.now,
    'ItemBodies.ExternalID': o.externalId ?? `occasion:${key}`, 'EventDetails.StartsAt': o.startsAt, 'EventDetails.EndsAt': o.endsAt ?? null,
    'EventDetails.IsAllDay': o.allDay ? 1 : 0, 'EventDetails.Place': o.place ?? null, 'EventDetails.OnlineURL': o.onlineUrl ?? null,
  } }) };
}

/** The key of the occasion a switch makes from an item, the same on every device. @param {string} kind @param {string} originKey */
export const occasionKey = (kind, originKey) => keyFor.item(`occasion:${kind}`, originKey);

/* ------------------------------------------------------------------ what you do with items */

const many = (/** @type {string | string[]} */ keys) => (Array.isArray(keys) ? (keys.length === 1 ? { k: keys[0] } : { ks: keys }) : { k: keys });
const setItems = (/** @type {string | string[]} */ keys, /** @type {Record<string, any>} */ v) => [{ o: /** @type {const} */ ('set'), t: 'Items', ...many(keys), v }];

/** Read, played or watched; at = null for unread. One change however many items. */
export const markRead = (/** @type {string | string[]} */ keys, /** @type {number | null} */ at) => setItems(keys, { ReadAt: at });
/** Favorite, or not; unfavoriting clears Done too. */
export const favorite = (/** @type {string | string[]} */ keys, /** @type {number | null} */ at) => setItems(keys, at == null ? { FavoritedAt: null } : { FavoritedAt: at }).concat(at == null ? setItems(keys, { DoneAt: null }) : []);
/** Done on a favorite: it leaves the default Favorites filter and stays a favorite (0.9.3). */
export const done = (/** @type {string | string[]} */ keys, /** @type {number | null} */ at) => setItems(keys, { DoneAt: at });
/** Muting a thread or a post: kept, folded, out of the counts. */
export const mute = (/** @type {string | string[]} */ keys, /** @type {number | null} */ at) => setItems(keys, { MutedAt: at });
/** Where you are in an episode, a video or an article; coalesced, so one goes per sync. */
export const progress = (/** @type {string} */ key, /** @type {number | null} */ value, /** @type {number} */ at) => setItems(key, { Progress: value, ProgressAt: at });
/** Where you were, forgotten for many at once (Settings, Privacy, Clear; 12.12): read or played stays as it is. */
export const forgetProgress = (/** @type {string[]} */ keys, /** @type {number} */ at) => setItems(keys, { Progress: null, ProgressAt: at });
/** Filing by you, which comes before the source's. null = back to following the source. */
export const fileItems = (/** @type {string | string[]} */ keys, /** @type {string | null} */ categoryKey) => setItems(keys, { CategoryID: categoryKey, FiledBy: categoryKey ? 'You' : null });
/** Going, Maybe or No, with a note (7.2.2). */
export const going = (/** @type {string} */ key, /** @type {string | null} */ answer, /** @type {string | null} */ note = null) => setItems(key, { 'EventDetails.Going': answer, 'EventDetails.GoingNote': note });
/** Where you've read a thread to: "42 · 7 new" and "New replies start here" (8.1, 8.2). */
/** Registered or Ticket bought, or neither (7.2.2). */
export const ticket = (/** @type {string} */ key, /** @type {string | null} */ value) => setItems(key, { 'EventDetails.Ticket': value });
/** An event's reminders, as minutes before it starts (7.2.3); empty for none. */
/** Where an event is, found from its address (app/event-place.js), kept with it. @param {string} key @param {number} lat @param {number} lon */
export const eventPlace = (key, lat, lon) => setItems(key, { 'EventDetails.Latitude': lat, 'EventDetails.Longitude': lon });
export const eventReminders = (/** @type {string} */ key, /** @type {number[] | null} */ minutes) => setItems(key, { 'EventDetails.Reminders': minutes?.length ? JSON.stringify(minutes) : null });
/** When it went into your calendar (7.2.1). */
export const addedToCalendar = (/** @type {string} */ key, /** @type {number | null} */ at) => setItems(key, { 'EventDetails.AddedToCalendarAt': at });
export const readThreadTo = (/** @type {string} */ key, /** @type {number} */ repliesRead, /** @type {string | null} */ lastPostId) =>
  setItems(key, { 'ThreadDetails.RepliesRead': repliesRead, 'ThreadDetails.LastReadPostID': lastPostId });
/** Following a thread: new replies float it up (8.2.1). */
/**
 * Threads read to their last reply (Mark read, Mark all read): read now, every reply
 * counted as read. Their new replies mark them unread again (app/checker.js).
 * @param {{ key: string, replies: number, lastPostId?: string | null }[]} threads @param {number} at
 */
export const threadsRead = (threads, at) => threads.flatMap((x) => setItems(x.key, { ReadAt: at, 'ThreadDetails.RepliesRead': x.replies,
  ...(x.lastPostId !== undefined ? { 'ThreadDetails.LastReadPostID': x.lastPostId } : {}) }));

/**
 * What a thread's forum says of it when it's read whole: how many replies, the accepted
 * answer, the last activity. These are what its source sends, so they change by a put of
 * the thread as stored with them changed, the same on every device that reads it.
 * @param {Record<string, any>} stored the thread's sent columns by schema name, Key included ('forums.stored')
 * @param {{ replies: number, solution: string | null, lastActivityAt: number | null }} c
 * @returns {Change}
 */
export function threadCounted(stored, c) {
  const { Key: key, ...v } = stored;
  for (const k of Object.keys(v)) if (v[k] === null) delete v[k];
  return { o: 'put', t: 'Items', k: key, v: { ...v, 'ThreadDetails.Replies': c.replies, 'ThreadDetails.IsSolved': c.solution ? 1 : 0,
    ...(c.solution ? { 'ThreadDetails.AnswerPostID': c.solution } : {}), ...(c.lastActivityAt ? { 'ThreadDetails.LastActivityAt': c.lastActivityAt } : {}) } };
}

export const followThread = (/** @type {string} */ key, /** @type {number | null} */ at) => setItems(key, { 'ThreadDetails.FollowedAt': at });

/** Link rows (tags, Up next, blockers) are created once and switched on and off. */
const toggle = (/** @type {string} */ t, /** @type {string} */ k, /** @type {boolean} */ on, /** @type {number} */ now, extra = {}) => /** @type {Change[]} */ (on
  // As version 1 does (modules/3.5-podcasts/upnext.js): switching on is a set of its own,
  // and other columns follow in a separate set. One set spanning both groups could leave a
  // device that had the row switched off with the old values (the random runs found it).
  ? [{ o: 'put', t, k, v: { CreatedAt: now, ...extra } }, { o: 'set', t, k, v: { present: true } }, ...(Object.keys(extra).length ? [{ o: 'set', t, k, v: extra }] : [])]
  : [{ o: 'set', t, k, v: { present: false } }]);
export const tagItem = (/** @type {string} */ itemKey, /** @type {string} */ tagKey, on = true, now = Date.now()) => toggle('ItemTags', `${itemKey} ${tagKey}`, on, now);
export const tagSource = (/** @type {string} */ sourceKey, /** @type {string} */ tagKey, on = true, now = Date.now()) => toggle('SourceTags', `${sourceKey} ${tagKey}`, on, now);
/** A favorite's place in your order for a tag (its page's Mixed view). @param {string} tagKey @param {string} itemKey @param {string} position @param {boolean} exists */
export const orderInTag = (tagKey, itemKey, position, exists, now = Date.now()) => (exists
  ? /** @type {Change[]} */ ([{ o: 'set', t: 'TagItemOrder', k: `${tagKey} ${itemKey}`, v: { Position: position } }])
  : toggle('TagItemOrder', `${tagKey} ${itemKey}`, true, now, { Position: position }));
/** A tag's page: its note and date, and its clear-after-Done rule. */
export function tagPage(/** @type {string} */ key, /** @type {{ note?: string | null, date?: number | null, clearAfterDays?: number | null }} */ v) {
  /** @type {Record<string, any>} */ const out = {};
  if (v.note !== undefined) out.Note = v.note?.trim() || null;
  if (v.date !== undefined) out.NoteDate = v.date;
  if (v.clearAfterDays !== undefined) out.ClearAfterDoneDays = v.clearAfterDays;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Tags', k: key, v: out }]);
}
export const tagTask = (/** @type {string} */ taskKey, /** @type {string} */ tagKey, on = true, now = Date.now()) => toggle('TaskTags', `${taskKey} ${tagKey}`, on, now);
/**
 * Your rating of a movie or special (ItemRatings, 11.14): half stars, 1 to 10, or null to
 * clear it. The first time, its row is made.
 * @param {string} itemKey @param {number | null} stars @param {boolean} exists @param {number} now
 */
export function rate(itemKey, stars, exists, now) {
  if (stars != null && !(Number.isInteger(stars) && stars >= 1 && stars <= 10)) throw new Error(`A rating is 1 to 10 half stars: ${stars}`);
  return exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'ItemRatings', k: itemKey, v: { Stars: stars } }]) : toggle('ItemRatings', itemKey, true, now, { Stars: stars });
}
/** Watched again (ItemViewings, 11.15): a movie or special on another day. @param {string} itemKey @param {number} at @param {number} now */
export function watchedAgain(itemKey, at, now) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'ItemViewings', k: key, v: { ItemID: itemKey, WatchedAt: at, RemovedAt: null, CreatedAt: now } }]) };
}
/** A time watched again taken off, or put back (at null). @param {string} key @param {number | null} at */
export const removeViewing = (key, at) => /** @type {Change[]} */ ([{ o: 'set', t: 'ItemViewings', k: key, v: { RemovedAt: at } }]);
/* Remember this (3.5.4; added November 26). */
/** A highlight or note to remember, first back on `dueAt` (tomorrow, here). @param {string} momentKey @param {number} dueAt @param {number} now */
export const rememberMoment = (momentKey, dueAt, now) => toggle('MomentCards', momentKey, true, now, { GapDays: 0, DueAt: dueAt, Reps: 0, Lapses: 0, LastAt: null, PausedAt: null });
/** An answer: the card as core/recall.js nextReview leaves it. @param {string} momentKey @param {{ gapDays: number, dueAt: number, reps: number, lapses: number, lastAt: number }} r */
export const reviewMoment = (momentKey, r) => /** @type {Change[]} */ ([{ o: 'set', t: 'MomentCards', k: momentKey, v: { GapDays: r.gapDays, DueAt: r.dueAt, Reps: r.reps, Lapses: r.lapses, LastAt: r.lastAt } }]);
/** Stop remembering it, or go on (at null). @param {string} momentKey @param {number | null} at */
export const pauseMoment = (momentKey, at) => /** @type {Change[]} */ ([{ o: 'set', t: 'MomentCards', k: momentKey, v: { PausedAt: at } }]);
/** Up next: position is a fractional index (between its neighbors). */
export const queue = (/** @type {string} */ itemKey, /** @type {string | null} */ position, now = Date.now()) =>
  position == null ? toggle('UpNext', itemKey, false, now) : toggle('UpNext', itemKey, true, now, { Position: position });

/* ------------------------------------------------------------------ the Trash */

/** Deleting: into the Trash, with what goes alongside named by the row it went with. */
export function trash(/** @type {string} */ table, /** @type {string} */ key, /** @type {number} */ now, /** @type {Record<string, string[]>} */ alongside = {}) {
  /** @type {Change[]} */
  const out = [{ o: 'set', t: table, k: key, v: TRASHED_WITH.has(table) ? { TrashedAt: now, TrashedWith: null } : { TrashedAt: now } }];
  for (const [t, keys] of Object.entries(alongside)) {
    if (keys.length) out.push({ o: 'set', t, ...many(keys), v: TRASHED_WITH.has(t) ? { TrashedAt: now, TrashedWith: key } : { TrashedAt: now } });
  }
  return out;
}
const TRASHED_WITH = new Set(['Categories', 'Sources', 'Items', 'Tasks']);
/** Several items into the Trash at once, each on its own (the most kept from a source, 12.15). @param {string[]} keys @param {number} now */
export const trashItems = (keys, now) => (keys.length ? /** @type {Change[]} */ ([{ o: 'set', t: 'Items', ...many(keys), v: { TrashedAt: now, TrashedWith: null } }]) : []);
/** Restoring and emptying, from what db/v2/trash.js changed on this device: sets and deletes for the rest. */
export const restored = (/** @type {Record<string, string[]>} */ byTable) => Object.entries(byTable).map(([t, keys]) =>
  /** @type {Change} */ ({ o: 'set', t, ...many(keys), v: TRASHED_WITH.has(t) ? { TrashedAt: null, TrashedWith: null } : { TrashedAt: null } }));
export const emptied = (/** @type {Record<string, string[]>} */ byTable) => Object.entries(byTable).flatMap(([t, keys]) => keys.map((k) => /** @type {Change} */ ({ o: 'del', t, k })));

/* ------------------------------------------------------------------ people */

/**
 * Your answer to "Is this the same person?" (decided November 11). Yes links the byline,
 * account or guest to the person; No is remembered so it's never suggested again. A new
 * person can be made in the same answer.
 * @param {{ personKey?: string, newPersonName?: string, kind: 'Byline' | 'Account' | 'Guest' | 'Host' | 'Channel' | 'TMDB', value: string,
 *   sourceKey?: string | null, answer: 'Yes' | 'No', now: number }} a
 * @returns {Promise<{ personKey: string | null, changes: Change[] }>}
 */
export async function answerPerson(a) {
  /** @type {Change[]} */
  const changes = [];
  let personKey = a.personKey ?? null;
  // No about a name with no person yet (two places with the same name aren't one person): remembered, never asked again.
  if (!personKey && a.answer === 'No') personKey = null;
  else if (!personKey) {
    if (!a.newPersonName) throw new Error('An answer needs a person');
    personKey = randomKey();
    changes.push({ o: 'put', t: 'People', k: personKey, v: { Name: a.newPersonName.trim(), CreatedAt: a.now } });
  }
  const value = identityValue(a.value);
  const sourceKey = a.kind === 'Byline' || a.kind === 'Channel' ? a.sourceKey ?? null : null;
  const k = await identityKey(a.kind, value, sourceKey);
  changes.push({ o: 'put', t: 'PersonIdentities', k, v: { Kind: a.kind, Value: value, SourceID: sourceKey, PersonID: personKey, Answer: a.answer, CreatedAt: a.now } },
    // A changed mind on another device is newer than the put: the answer is its own group.
    { o: 'set', t: 'PersonIdentities', k, v: { PersonID: personKey, Answer: a.answer } });
  return { personKey, changes };
}
/** A person you add yourself (People, Add a person): a friend, a contact, anyone; their name, and a note if you like. */
export function addPerson(/** @type {{ name: string, note?: string | null, now: number }} */ p) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'People', k: key, v: { Name: p.name.trim().replace(/\s+/g, ' '), Note: p.note?.trim() || null, CreatedAt: p.now } })] };
}
/**
 * A date of someone's, added on their page (a birthday, an anniversary): a yearly all-day
 * event, tied to them by its ExternalID ("person:<their key>:…"), so their page lists it
 * and its page says whose it is. Kept as midnight UTC of its day, as every all-day event is.
 * @param {{ personKey: string, title: string, date: string, now: number }} p date: YYYY-MM-DD
 */
export function addPersonDate(p) {
  const [born, m, d] = p.date.split('-').map(Number);
  // A birthday given with the year they were born starts this year (core/yearly.js).
  const y = yearlyFrom(born, m, d, p.now);
  return addEvent({ title: p.title, startsAt: Date.UTC(y, m - 1, d), endsAt: null, allDay: true, recurrence: 'RRULE:FREQ=YEARLY',
    uid: `person:${p.personKey}:${randomKey()}`, url: null, now: p.now });
}
/**
 * Keep in touch: a task to reach out to someone, repeating every so often, counted from
 * when you last did. Their page's link goes with it (and with each repeat, as a task's links
 * do), marked with their key, so their page finds it.
 * @param {{ personKey: string, name: string, title: string, rule: string, dueAt: number, now: number }} p
 */
export function keepInTouch(p) {
  const made = addTask({ title: p.title, dueAt: p.dueAt, now: p.now });
  return { key: made.key, changes: [...made.changes, ...editTask(made.key, { repeatRule: p.rule, webLinks: [{ title: p.name, url: `/people/${encodeURIComponent(p.personKey)}`, person: p.personKey }] }, p.now)] };
}
export const followPerson = (/** @type {string} */ personKey, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'People', k: personKey, v: { FollowedAt: at } }]);

/* ------------------------------------------------------------------ the taxonomy */

/**
 * A category, or a subcategory under one (0.5). Two levels only: the schema refuses a third.
 * Position is a fractional index (core/position.js); empty sorts A to Z.
 * @param {{ name: string, parentKey?: string | null, color?: string | null, position?: string, now: number }} c
 */
export function addCategory(c) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Categories', k: key, v: {
    Name: c.name, ParentID: c.parentKey ?? null, Color: c.color ?? null, Position: c.position ?? '', CreatedAt: c.now,
  } })] };
}
/** A saved view (2.3.4): a search, or a table's filters, kept by name. @param {{ section: string, name: string, definition: any, position?: string, now: number }} v */
export function addView(v) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'SavedViews', k: key, v: { Section: v.section, Name: v.name.trim(), Definition: JSON.stringify(v.definition),
    Position: v.position ?? '', CreatedAt: v.now } })] };
}
/** A tag (0.5.2), shared by items, sources, tasks, moments and journal entries. */
export function addTag(/** @type {{ name: string, color?: string | null, position?: string, now: number }} */ g) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Tags', k: key, v: { Name: g.name, Color: g.color ?? null, Position: g.position ?? '', CreatedAt: g.now } })] };
}
/** Renaming, recoloring, re-nesting or dragging a category or tag into place. */
export function editTaxonomy(/** @type {'Categories' | 'Tags'} */ table, /** @type {string} */ key, /** @type {{ name?: string, color?: string | null, parentKey?: string | null, position?: string }} */ v) {
  /** @type {Record<string, any>} */ const out = {};
  if (v.name !== undefined) out.Name = v.name;
  if (v.color !== undefined) out.Color = v.color;
  if (v.position !== undefined) out.Position = v.position;
  if (v.parentKey !== undefined && table === 'Categories') out.ParentID = v.parentKey;
  return [/** @type {Change} */ ({ o: 'set', t: table, k: key, v: out })];
}

/* ------------------------------------------------------------------ moments and tasks */

/**
 * A highlight, a bookmark, a note, an event or account note, or "Why I saved it" (0.9.4).
 * @param {{ kind: string, itemKey?: string | null, sourceKey?: string | null, quote?: string | null, note?: string | null, anchor?: any,
 *   atSeconds?: number | null, color?: string | null, now: number }} m
 */
export function addMoment(m) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Moments', k: key, v: {
    Kind: m.kind, ItemID: m.itemKey ?? null, SourceID: m.sourceKey ?? null, Quote: m.quote ?? null, Note: m.note ?? null,
    Anchor: json(m.anchor), AtSeconds: m.atSeconds ?? null, Color: m.color ?? null, CreatedAt: m.now,
  } })] };
}

/** Your note on a moment changed (its quote stays as it was). */
export const noteMoment = (/** @type {string} */ key, /** @type {string | null} */ quote, /** @type {string | null} */ note) =>
  /** @type {Change[]} */ ([{ o: 'set', t: 'Moments', k: key, v: { Quote: quote, Note: note?.trim() || null } }]);

/**
 * A task (5.1): typed, or made from a post, a moment or a source's rule. Its history starts
 * with Created (TaskEvents, added in R8).
 * @param {{ title: string, notes?: string | null, status?: string, dueAt?: number | null, dueHasTime?: boolean, startAt?: number | null, someday?: boolean,
 *   priority?: number, estimateMinutes?: number | null, projectKey?: string | null, parentKey?: string | null, position?: string,
 *   fromItemKey?: string | null, fromMomentKey?: string | null, fromSourceKey?: string | null, now: number }} t
 */
export function addTask(t) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Tasks', k: key, v: {
    Title: t.title, Notes: t.notes ?? null, Status: t.status ?? 'Open', DueAt: t.dueAt ?? null, DueHasTime: bool(t.dueHasTime), StartAt: t.startAt ?? null,
    IsSomeday: bool(t.someday), Priority: t.priority ?? 0,
    EstimateMinutes: t.estimateMinutes ?? null, ProjectID: t.projectKey ?? null, ParentTaskID: t.parentKey ?? null, Position: t.position ?? '',
    FromItemID: t.fromItemKey ?? null, FromMomentID: t.fromMomentKey ?? null, FromSourceID: t.fromSourceKey ?? null, CreatedAt: t.now,
  } }), ...taskEvent(key, 'Created', t.now)] };
}
/**
 * One line of a task's history (TaskEvents): written once, never changed.
 * @param {string} taskKey @param {string} kind Created, Done, Reopened, Dropped, Waiting, Doing, Repeated, Time @param {number} at @param {any} [detail]
 */
export const taskEvent = (taskKey, kind, at, detail = null) =>
  [/** @type {Change} */ ({ o: 'put', t: 'TaskEvents', k: randomKey(), v: { TaskID: taskKey, Kind: kind, At: at, Detail: detail == null ? null : JSON.stringify(detail), CreatedAt: at } })];
/** Done, dropped, waiting, doing or back to open; completing stamps CompletedAt, and the history says so. */
export const taskStatus = (/** @type {string} */ key, /** @type {string} */ status, /** @type {number} */ now, waitingOn = /** @type {string | null} */ (null), was = /** @type {string | null} */ (null)) =>
  [/** @type {Change} */ ({ o: 'set', t: 'Tasks', k: key, v: { Status: status, WaitingOn: status === 'Waiting' ? waitingOn : null, CompletedAt: status === 'Done' ? now : null } }),
    ...taskEvent(key, status === 'Open' ? (was === 'Done' || was === 'Dropped' ? 'Reopened' : 'Open') : status, now, status === 'Waiting' && waitingOn ? { on: waitingOn } : null)];
/** The columns of a task you change by hand, each in its own group (db/v2/sync-spec.js). */
const TASK_FIELDS = /** @type {Record<string, string>} */ ({
  title: 'Title', notes: 'Notes', dueAt: 'DueAt', dueHasTime: 'DueHasTime', startAt: 'StartAt', someday: 'IsSomeday', priority: 'Priority',
  estimateMinutes: 'EstimateMinutes', projectKey: 'ProjectID', projectSection: 'ProjectSection', parentKey: 'ParentTaskID', position: 'Position',
  repeatRule: 'RepeatRule', reminders: 'Reminders', webLinks: 'WebLinks', snoozedFrom: 'SnoozedFrom',
});
const TASK_JSON = new Set(['Reminders', 'WebLinks']);
const TASK_FLAGS = new Set(['DueHasTime', 'IsSomeday']);
/**
 * Changing a task by hand: only what's given. A new due date is noted in its history.
 * @param {string} key @param {Partial<Record<keyof typeof TASK_FIELDS, any>>} v @param {number} [now]
 */
export function editTask(key, v, now = Date.now()) {
  /** @type {Record<string, any>} */ const out = {};
  for (const [k, value] of Object.entries(v)) {
    const col = TASK_FIELDS[k];
    if (!col) throw new Error(`Not a task field: ${k}`);
    out[col] = TASK_JSON.has(col) ? (value == null ? null : JSON.stringify(value)) : TASK_FLAGS.has(col) ? bool(value) : col === 'Title' ? String(value).trim() : value;
  }
  /** @type {Change[]} */ const changes = [{ o: 'set', t: 'Tasks', k: key, v: out }];
  if ('DueAt' in out) changes.push(...taskEvent(key, 'Due', now, { due: out.DueAt }));
  return changes;
}
/**
 * A project (4.1): its name, and what else is known when it's made (Add Project, or quick
 * add's @Name for a project that isn't there yet).
 * @param {{ name: string, area?: string | null, notes?: string | null, dueAt?: number | null, color?: string | null, position?: string, now: number }} p
 */
export function addProject(p) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Projects', k: key, v: { Name: p.name.trim(), Area: p.area ?? null, Notes: p.notes ?? null, Status: 'Active',
    DueAt: p.dueAt ?? null, Color: p.color ?? null, Position: p.position ?? '', CreatedAt: p.now } })] };
}

/** The columns of a project you change by hand, each in its own group. */
const PROJECT_FIELDS = /** @type {Record<string, string>} */ ({ name: 'Name', area: 'Area', notes: 'Notes', status: 'Status', dueAt: 'DueAt', color: 'Color', sections: 'ProjectSections', position: 'Position' });
/** Changing a project by hand: only what's given. @param {string} key @param {Partial<Record<keyof typeof PROJECT_FIELDS, any>>} v */
export function editProject(key, v) {
  /** @type {Record<string, any>} */ const out = {};
  for (const [k, value] of Object.entries(v)) {
    const col = PROJECT_FIELDS[k];
    if (!col) throw new Error(`Not a project field: ${k}`);
    out[col] = col === 'ProjectSections' ? (value?.length ? JSON.stringify(value) : null) : col === 'Name' ? String(value).trim() : value;
  }
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Projects', k: key, v: out }]);
}
/**
 * A project's options (ProjectOptions, added in R8): the project it sits inside, its defaults
 * for new tasks. The first time, its row is made.
 * @param {string} key @param {{ parentKey?: string | null, defaults?: { priority?: number, estimate?: number | null, tags?: string[] } | null }} v
 * @param {boolean} exists whether it has options already @param {number} now
 */
export function projectOptions(key, v, exists, now) {
  if (v.parentKey === key) throw new Error('A project can\'t sit inside itself');
  /** @type {Record<string, any>} */ const out = {};
  if (v.parentKey !== undefined) out.ParentID = v.parentKey;
  if (v.defaults !== undefined) out.Defaults = v.defaults && Object.keys(v.defaults).length ? JSON.stringify(v.defaults) : null;
  return exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'ProjectOptions', k: key, v: out }]) : toggle('ProjectOptions', key, true, now, out);
}
/* Goals (4.6; added November 26). */
/** A goal: what your projects add up to. @param {{ name: string, why?: string | null, area?: string | null, dueAt?: number | null, now: number }} g */
export function addGoal(g) {
  const key = randomKey();
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'Goals', k: key, v: {
    Name: g.name.trim().replace(/\s+/g, ' '), Why: g.why?.trim() || null, Area: g.area?.trim() || null, DueAt: g.dueAt ?? null, Status: 'Active', CreatedAt: g.now,
  } })] };
}
const GOAL_FIELDS = /** @type {Record<string, string>} */ ({ name: 'Name', why: 'Why', area: 'Area', dueAt: 'DueAt', status: 'Status', position: 'Position' });
/** Changing a goal: only what's given. @param {string} key @param {Partial<Record<keyof typeof GOAL_FIELDS, any>>} v */
export function editGoal(key, v) {
  /** @type {Record<string, any>} */ const out = {};
  for (const [k, value] of Object.entries(v)) {
    const col = GOAL_FIELDS[k];
    if (!col) throw new Error(`Not a goal field: ${k}`);
    out[col] = typeof value === 'string' ? (col === 'Name' ? value.trim().replace(/\s+/g, ' ') : value.trim() || null) : value;
  }
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Goals', k: key, v: out }]);
}
/**
 * The goal a project is under, or none (ProjectGoals). The first time, its row is made.
 * @param {string} projectKey @param {string | null} goalKey @param {boolean} exists whether it has had one @param {number} now
 */
export const projectGoal = (projectKey, goalKey, exists, now) => (exists
  ? /** @type {Change[]} */ ([{ o: 'set', t: 'ProjectGoals', k: projectKey, v: { GoalID: goalKey } }])
  : toggle('ProjectGoals', projectKey, true, now, { GoalID: goalKey }));

/* A day's check-in (14.5; added November 26). */
const CHECK_IN = /** @type {Record<string, string>} */ ({ mood: 'Mood', energy: 'Energy' });
/**
 * How a day went: its mood or energy, 1 to 5, or null to clear one. The first time, the
 * day's row is made, its key the day itself, so two devices checking in make one row.
 * @param {string} day YYYY-MM-DD @param {{ mood?: number | null, energy?: number | null }} v @param {boolean} exists @param {number} now
 */
export function checkIn(day, v, exists, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Not a day: ${day}`);
  /** @type {Record<string, number | null>} */ const out = {};
  for (const [k, value] of Object.entries(v)) {
    if (!CHECK_IN[k]) throw new Error(`Not part of a check-in: ${k}`);
    if (value != null && !(Number.isInteger(value) && value >= 1 && value <= 5)) throw new Error(`A check-in is 1 to 5: ${value}`);
    out[CHECK_IN[k]] = value ?? null;
  }
  return /** @type {Change[]} */ (exists
    ? [{ o: 'set', t: 'DayCheckIns', k: day, v: out }]
    : [{ o: 'put', t: 'DayCheckIns', k: day, v: { Day: day, Mood: null, Energy: null, ...out, CreatedAt: now } }]);
}

/**
 * A project as a trip (ProjectTrips, 4.7): its first and last day and where, or null for
 * not a trip (its days cleared). The first time, its row is made.
 * @param {string} projectKey @param {{ startsOn: string | null, endsOn: string | null, place?: string | null } | null} v @param {boolean} exists @param {number} now
 */
export function projectTrip(projectKey, v, exists, now) {
  const day = (/** @type {string | null | undefined} */ d) => { if (d != null && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Not a day: ${d}`); return d ?? null; };
  const startsOn = day(v?.startsOn);
  let endsOn = day(v?.endsOn);
  if (startsOn && endsOn && endsOn < startsOn) endsOn = startsOn;
  /** @type {Record<string, any>} */ const out = { StartsOn: startsOn, EndsOn: endsOn };
  if (v === null || v.place !== undefined) out.Place = v?.place?.trim() || null;
  return exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'ProjectTrips', k: projectKey, v: out }]) : toggle('ProjectTrips', projectKey, true, now, out);
}
/** A project to the Trash, with its tasks (and theirs), so restoring it brings them back. @param {string} key @param {string[]} taskKeys @param {number} now */
export const trashProject = (key, taskKeys, now) => trash('Projects', key, now, { Tasks: taskKeys });
/** A template made from a project: its sections and tasks, dated from today. @param {{ name: string, sections: string[], tasks: { title: string, dueAt?: number | null, priority?: number, section?: string | null }[] }} p @param {number} today @param {number} now */
export function addTemplate(p, today, now) {
  const key = randomKey();
  const body = { sections: p.sections, tasks: p.tasks.map((x) => ({ title: x.title, days: x.dueAt != null ? Math.round((x.dueAt - today) / 86_400_000) : null, priority: x.priority ?? 0, section: x.section ?? null })) };
  return { key, changes: [/** @type {Change} */ ({ o: 'put', t: 'ProjectTemplates', k: key, v: { Name: p.name, Body: JSON.stringify(body), CreatedAt: now } })] };
}
/**
 * A project from a template (4.3): its placeholders filled ("Trip to {where}"), each task
 * due that many days from the day chosen.
 * @param {{ name: string, body: string }} tpl @param {Record<string, string>} answers @param {number} start the local day it starts @param {number} now
 */
export function useTemplate(tpl, answers, start, now) {
  const fill = (/** @type {string} */ s) => s.replace(/\{([^{}]+)\}/g, (m, k) => answers[k] ?? m);
  /** @type {{ sections?: string[], tasks?: { title: string, days?: number | null, priority?: number, section?: string | null }[] }} */ let body = {};
  try { body = JSON.parse(tpl.body) ?? {}; } catch { body = {}; }
  const project = addProject({ name: fill(tpl.name), now });
  /** @type {Change[]} */ const changes = [...project.changes];
  if (body.sections?.length) changes.push(...editProject(project.key, { sections: body.sections.map(fill) }));
  (body.tasks ?? []).forEach((x, i) => {
    const t = addTask({ title: fill(x.title), dueAt: x.days == null ? null : new Date(start).setDate(new Date(start).getDate() + x.days), priority: x.priority ?? 0,
      projectKey: project.key, position: String.fromCharCode(66 + Math.min(i, 60)), now });
    changes.push(...t.changes, ...(x.section ? editTask(t.key, { projectSection: fill(x.section) }) : []));
  });
  return { key: project.key, changes };
}
/** The placeholders a template asks for, in order. @param {{ name: string, body: string }} tpl */
export function placeholdersOf(tpl) {
  return [...new Set([...`${tpl.name} ${tpl.body}`.matchAll(/\{([^{}"]+)\}/g)].map((m) => m[1]))];
}

/**
 * A repeating task done (5.3.1): the next one, made with what this one had (its checklist
 * open again, its tags, its reminders), due on the rule's next date; this one's history
 * says so. The repeat moves to the new task, so the done one no longer repeats.
 * @param {{ key: string, title: string, notes?: string | null, dueAt: number, dueHasTime?: boolean | number, startAt?: number | null, priority?: number,
 *   estimate?: number | null, projectKey?: string | null, section?: string | null, reminders?: string | null, webLinks?: string | null, amount?: number | null, currency?: string | null }} x
 * @param {{ dueAt: number, rule: string }} next
 * @param {{ subtasks: string[], tags: string[], favorite?: boolean, now: number }} more
 */
export function repeatTask(x, next, more) {
  const made = addTask({ title: x.title, notes: x.notes ?? null, dueAt: next.dueAt, dueHasTime: Boolean(x.dueHasTime), priority: x.priority ?? 0, estimateMinutes: x.estimate ?? null,
    startAt: x.startAt != null ? next.dueAt - (x.dueAt - x.startAt) : null, projectKey: x.projectKey ?? null, now: more.now });
  /** @type {Record<string, any>} */ const v = { RepeatRule: next.rule };
  if (x.section) v.ProjectSection = x.section;
  if (x.reminders) v.Reminders = x.reminders;
  if (x.webLinks) v.WebLinks = x.webLinks;
  /** @type {Change[]} */ const changes = [...made.changes, { o: 'set', t: 'Tasks', k: made.key, v }];
  more.subtasks.forEach((title, i) => changes.push(...addTask({ title, parentKey: made.key, position: String.fromCharCode(66 + Math.min(i, 60)), projectKey: x.projectKey ?? null, now: more.now }).changes));
  for (const tag of more.tags) changes.push(...tagTask(made.key, tag, true, more.now));
  if (more.favorite) changes.push(...favoriteTask(made.key, true, more.now));
  // A bill's amount goes on to the next one (5.3.4).
  if (x.amount != null && x.currency) changes.push(...taskAmount(made.key, { minor: x.amount, currency: x.currency }, false, more.now));
  changes.push({ o: 'set', t: 'Tasks', k: x.key, v: { RepeatRule: null } }, ...taskEvent(x.key, 'Repeated', more.now, { next: made.key, due: next.dueAt }));
  return { key: made.key, changes };
}

/**
 * A task's amount (TaskAmounts, 5.3.4): what a bill, subscription or renewal costs, in the
 * currency's smallest unit, or null to clear it. The first time, its row is made.
 * @param {string} taskKey @param {{ minor: number, currency: string } | null} a @param {boolean} exists @param {number} now
 */
export function taskAmount(taskKey, a, exists, now) {
  if (a && !(Number.isInteger(a.minor) && a.minor >= 0 && /^[A-Z]{3}$/.test(a.currency))) throw new Error(`Not an amount: ${JSON.stringify(a)}`);
  const v = { Amount: a?.minor ?? null, Currency: a?.currency ?? null };
  return exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'TaskAmounts', k: taskKey, v }]) : toggle('TaskAmounts', taskKey, true, now, v);
}
/* Habits (5.3.6; added November 26). */
/** A task as a habit, so many times a week, or not (null). @param {string} taskKey @param {number | null} perWeek @param {boolean} exists @param {number} now */
export function taskHabit(taskKey, perWeek, exists, now) {
  if (perWeek != null && !(Number.isInteger(perWeek) && perWeek >= 1 && perWeek <= 7)) throw new Error(`A habit is 1 to 7 times a week: ${perWeek}`);
  return exists ? /** @type {Change[]} */ ([{ o: 'set', t: 'TaskHabits', k: taskKey, v: { PerWeek: perWeek } }]) : toggle('TaskHabits', taskKey, true, now, { PerWeek: perWeek, PausedAt: null, ResumedAt: null });
}
/** A habit on a break (on), or back from it, its weeks counted from now. @param {string} taskKey @param {boolean} on @param {number} now */
export const pauseHabit = (taskKey, on, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'TaskHabits', k: taskKey, v: on ? { PausedAt: now, ResumedAt: null } : { PausedAt: null, ResumedAt: now } }]);
/** A habit's day marked Done, Skip or Rest, or cleared (null). @param {string} taskKey @param {string} day YYYY-MM-DD @param {'Done' | 'Skip' | 'Rest' | null} kind @param {boolean} exists @param {number} now */
export function markHabit(taskKey, day, kind, exists, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Not a day: ${day}`);
  if (kind != null && !['Done', 'Skip', 'Rest'].includes(kind)) throw new Error(`Not a habit mark: ${kind}`);
  const k = `${taskKey} ${day}`;
  return /** @type {Change[]} */ (exists ? [{ o: 'set', t: 'HabitDays', k, v: { Kind: kind } }] : [{ o: 'put', t: 'HabitDays', k, v: { TaskID: taskKey, Day: day, Kind: kind, CreatedAt: now } }]);
}
/** Favorite on a task (TaskFavorites, added in R8): the Favorites list. */
export const favoriteTask = (/** @type {string} */ key, on = true, now = Date.now()) => toggle('TaskFavorites', key, on, now);
/** Blocked by (5.1.2): `key` can't start until `blockerKey` is done. */
export const blockTask = (/** @type {string} */ key, /** @type {string} */ blockerKey, on = true, now = Date.now()) => {
  if (key === blockerKey) throw new Error('A task can\'t block itself');
  return toggle('TaskBlockers', `${key} ${blockerKey}`, on, now);
};

/* ------------------------------------------------------------------ movies and shows (R13) */

// A show you follow is a source (kind Series); its episodes, movies and stand-up specials
// are items in Videos, told apart by their kind. TMDB's numbers make their keys, so two
// devices following or adding the same one make one.
export const SCREEN_KINDS = ['Episode', 'Movie', 'Special'];
const tmdbPage = (/** @type {string} */ path) => `https://www.themoviedb.org/${path}`;

/** A day TMDB writes (YYYY-MM-DD) as a time: its noon, UTC, plus minutes to keep a day's episodes in order. @param {string | null | undefined} day @param {number} [order] */
export function airTime(day, order = 0) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12) + order * 60_000;
}

/**
 * Following a show: a source in Videos, checked twice a day for new episodes.
 * @param {{ id: number, name: string, imageUrl?: string | null, overview?: string | null, now: number }} t
 */
export async function followShow(t) {
  const f = await followSource({ section: 'Videos', kind: 'Series', name: t.name, address: tmdbPage(`tv/${t.id}`), website: tmdbPage(`tv/${t.id}`), format: 'API',
    platform: 'TMDB', platformId: `tv/${t.id}`, imageUrl: t.imageUrl ?? null, now: t.now });
  Object.assign(/** @type {any} */ (f.changes[0]).v, { Description: t.overview ?? null, CheckEveryMinutes: 720 });
  return f;
}

/**
 * One episode of a show you follow, once it has aired.
 * @param {{ key: string, id: number, name: string }} show
 * @param {{ season: number, n: number, title?: string | null, airDate: string, runtime?: number | null, overview?: string | null, still?: string | null }} e
 * @param {number} now
 */
export function storeEpisode(show, e, now) {
  return storeFetched({ key: show.key, section: 'Videos' }, {
    externalId: `s${e.season}e${e.n}`, kind: 'Episode', title: e.title || `Episode ${e.n}`, author: show.name,
    url: tmdbPage(`tv/${show.id}/season/${e.season}/episode/${e.n}`), publishedAt: /** @type {number} */ (airTime(e.airDate, e.n)),
    summary: e.overview ?? null, imageUrl: e.still ?? null,
    details: { Platform: 'TMDB', VideoID: `tv/${show.id}/${e.season}/${e.n}`, DurationSeconds: e.runtime ? e.runtime * 60 : null, Playlist: `Season ${e.season}` },
  }, now);
}

/**
 * A movie or a stand-up special you added: on your watchlist (a favorite), watched (read,
 * and Done when it was a favorite), or neither. Its key comes from TMDB's number.
 * @param {{ id: number, name: string, special?: boolean, runtime?: number | null, overview?: string | null, poster?: string | null, releaseDay?: string | null,
 *   watchlist?: boolean, watchedAt?: number | null, now: number }} t
 */
export async function addTitle(t) {
  const release = airTime(t.releaseDay ?? null);
  const { key, changes } = await addKept('Videos', {
    externalId: `tmdb:movie/${t.id}`, kind: t.special ? 'Special' : 'Movie', title: t.name, url: tmdbPage(`movie/${t.id}`),
    publishedAt: release ?? t.now, summary: t.overview ?? null, imageUrl: t.poster ?? null,
    details: { Platform: 'TMDB', VideoID: `movie/${t.id}`, DurationSeconds: t.runtime ? t.runtime * 60 : null, StartsAt: release && release > t.now ? release : null },
  }, t.now);
  if (t.watchlist) changes.push(...favorite(key, t.now));
  if (t.watchedAt) changes.push(...watched(key, t.watchedAt, Boolean(t.watchlist)));
  return { key, changes };
}

/** Watched (or not): read, and Done when it's on your watchlist. @param {string | string[]} keys @param {number | null} at @param {boolean} [listed] */
export const watched = (keys, at, listed = true) => [...markRead(keys, at), ...(listed ? done(keys, at) : [])];

/* ------------------------------------------------------------------ journal */

const JOURNAL_TARGETS = ['Items', 'People', 'Tasks', 'Projects', 'Sources'];
const day = (/** @type {string} */ d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Not a day: ${d}`); return d; };

/**
 * A journal entry (added November 14): the day it's about (YYYY-MM-DD, your time zone),
 * an optional title, the text, Draft or Final, and anything it links to.
 * @param {{ date: string, title?: string | null, body?: string, status?: 'Draft' | 'Final', categoryKey?: string | null,
 *   links?: { table: string, key: string }[], now: number }} e
 */
export function addJournalEntry(e) {
  const key = randomKey();
  /** @type {Change[]} */
  const changes = [{ o: 'put', t: 'JournalEntries', k: key, v: {
    Title: e.title ?? null, Body: e.body ?? '', EntryDate: day(e.date), Status: e.status ?? 'Final', CategoryID: e.categoryKey ?? null, CreatedAt: e.now,
  } }];
  for (const l of e.links ?? []) changes.push(...linkJournal(key, l.table, l.key, true, e.now));
  return { key, changes };
}
/** Changing an entry: any of its title, text, day, status or category. */
export function editJournalEntry(/** @type {string} */ key, /** @type {{ title?: string | null, body?: string, date?: string, status?: string, categoryKey?: string | null }} */ v) {
  /** @type {Record<string, any>} */ const out = {};
  if ('title' in v) out.Title = v.title;
  if ('body' in v) out.Body = v.body;
  if ('date' in v) out.EntryDate = day(/** @type {string} */ (v.date));
  if ('status' in v) out.Status = v.status;
  if ('categoryKey' in v) out.CategoryID = v.categoryKey;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'JournalEntries', k: key, v: out }]);
}
/** Linking an entry to an item, person, task, project or source, or unlinking it. */
export function linkJournal(/** @type {string} */ entryKey, /** @type {string} */ table, /** @type {string} */ targetKey, on = true, now = Date.now()) {
  if (!JOURNAL_TARGETS.includes(table)) throw new Error(`A journal entry can't link to ${table}`);
  const k = `${entryKey} ${table} ${targetKey}`;
  return /** @type {Change[]} */ (on
    ? [{ o: 'put', t: 'JournalLinks', k, v: { EntryID: entryKey, TargetTable: table, TargetKey: targetKey, LinkedAt: now, CreatedAt: now } },
      { o: 'set', t: 'JournalLinks', k, v: { LinkedAt: now } }]
    : [{ o: 'set', t: 'JournalLinks', k, v: { LinkedAt: null } }]);
}
export const tagJournal = (/** @type {string} */ entryKey, /** @type {string} */ tagKey, on = true, now = Date.now()) => toggle('JournalTags', `${entryKey} ${tagKey}`, on, now);
/**
 * "Write about this" on any item: a draft entry for today, linked to it, starting with the
 * quote you highlighted, if any.
 * @param {{ itemKey: string, title: string, quote?: string | null, date: string, now: number }} w
 */
export const writeAbout = (w) => addJournalEntry({ date: w.date, title: null, status: 'Draft', now: w.now,
  body: w.quote ? `> ${w.quote.replace(/\n/g, '\n> ')}\n\n` : '', links: [{ table: 'Items', key: w.itemKey }] });

/* ------------------------------------------------------------------ changed on two devices (R16) */

/**
 * Settling a clash two devices noticed (db/v2/conflicts.js, docs/r16-plan.md): Keep it as is
 * ('kept'), the other version instead ('other': changed back to it, now, so it wins
 * everywhere), or both ('both', long text only: a journal entry's other text becomes a draft
 * entry for the same day with its links; task or project notes keep both, one under the
 * other). The clash is marked settled first, so the change that follows doesn't count as
 * changing it again.
 * @param {{ key: string, table: string, rowKey: string, group: string, keptValues: Record<string, any>, otherValues: Record<string, any> }} c
 * @param {'kept' | 'other' | 'both'} how
 * @param {number} now
 * @param {{ date?: string, title?: string | null, links?: { table: string, key: string }[] }} [entry] for Keep both on a journal entry: its day, title and links
 */
export function settleClash(c, how, now, entry = {}) {
  /** @type {Change[]} */
  const changes = [{ o: 'set', t: 'Conflicts', k: c.key, v: { Resolution: how, ResolvedAt: now } }];
  if (how === 'other') changes.push({ o: 'set', t: c.table, k: c.rowKey, v: c.otherValues });
  if (how === 'both' && c.table === 'JournalEntries') {
    const date = entry.date;
    if (!date) throw new Error('Keep both needs the entry’s day');
    changes.push(...addJournalEntry({ body: String(c.otherValues.Body ?? ''), date, title: entry.title ?? null, status: 'Draft', links: entry.links ?? [], now }).changes);
  } else if (how === 'both') {
    const kept = String(c.keptValues.Notes ?? '').trim();
    const other = String(c.otherValues.Notes ?? '').trim();
    changes.push({ o: 'set', t: c.table, k: c.rowKey, v: { Notes: [kept, other].filter(Boolean).join('\n\n') } });
  }
  return changes;
}
