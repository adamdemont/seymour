// From what the feed reader parsed (core/feed-parse.js) to what the write layer stores
// (db/v2/store.js, storeFetched): one function per section, so each section slice (R3 to
// R7) starts from a tested mapping and adds what its own fetcher learns (an event's
// status, a video's views, a post's content warning).
//
// HTML is passed through `clean`, the sanitizer the library uses (security/), before it's
// stored; the default here leaves it as it is, for tests. An entry a section can't use (an
// episode with no audio, an event with no date) gives null, and the caller logs it.

import { icalMoment, knownZone } from '../../core/recurrence.js';
import { dateInText } from '../../core/event-text.js';
import { khorosBoard } from '../../core/forum-platform.js';
import { mediaOf, postKind } from '../../core/social-post.js';

/** @typedef {import('../../core/feed-parse.js').ParsedItem} ParsedItem */
/** @typedef {import('./store.js').Fetched} Fetched */

// The parser keeps a namespaced element as text, as { '#': text, '@attr': ... }, or as a
// list of either.
const list = (/** @type {any} */ v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const txt = (/** @type {any} */ v) => { const x = list(v)[0]; return x == null ? null : typeof x === 'object' ? (x['#'] ?? null) : String(x); };
const attr = (/** @type {any} */ v, /** @type {string} */ name) => { const x = list(v)[0]; return x && typeof x === 'object' ? (x[`@${name}`] ?? null) : null; };
const int = (/** @type {any} */ v) => { const n = Number.parseInt(String(v ?? ''), 10); return Number.isFinite(n) ? n : null; };
const yes = (/** @type {any} */ v) => /^(true|yes|explicit)$/i.test(String(v ?? '').trim());
const plain = (/** @type {string | null} */ html) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
const wordCount = (/** @type {string | null} */ html) => { const w = plain(html).trim(); return w ? w.split(/\s+/).length : 0; };

/**
 * What every section shares.
 * @param {ParsedItem} p
 * @param {{ now: number, clean?: (html: string) => string }} o
 * @returns {Fetched}
 */
function common(p, { now, clean = (h) => h }) {
  const media = p.media ?? null;
  return {
    externalId: p.externalId,
    title: p.name,
    author: p.author,
    url: p.url,
    publishedAt: p.publishedAt || now, // a feed with no dates: when it arrived
    changedAt: p.updatedAt,
    summary: p.summary == null ? null : clean(p.summary),
    content: p.content == null ? null : clean(p.content),
    imageUrl: p.image,
    media,
    commentsUrl: p.commentsUrl,
    sensitive: !!media?.some((m) => m.sensitive),
  };
}

/** @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string, sourceKind?: string }} o @returns {Fetched} */
export function articleFrom(p, o) {
  const f = common(p, o);
  const text = f.content ?? f.summary;
  const comments = int(txt(p.extra['slash:comments'])) ?? int(txt(p.extra['thr:total']));
  return {
    ...f,
    kind: o.sourceKind === 'Newsletter' ? 'Newsletter issue' : /\blive ?blog\b|\blive:/i.test(p.name) ? 'Liveblog' : 'Post',
    details: { WordCount: wordCount(text ?? null) || null, HasImages: /<img\b/i.test(text ?? '') || !!f.media?.length, CommentCount: comments },
  };
}

/** @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string }} o @returns {Fetched | null} */
export function episodeFrom(p, o) {
  const audio = p.enclosure && (!p.enclosure.type || /^(audio|video)\//.test(p.enclosure.type)) ? p.enclosure : null;
  if (!audio) return null;
  const type = String(txt(p.extra['itunes:episodeType']) ?? 'full').toLowerCase();
  const people = list(p.extra['podcast:person']).map((x) => ({ name: (typeof x === 'object' ? x['#'] : String(x))?.trim(), role: (typeof x === 'object' ? x['@role'] : null) ?? 'host', href: typeof x === 'object' ? x['@href'] ?? null : null }))
    .filter((x) => x.name);
  return {
    ...common(p, o),
    kind: type === 'trailer' ? 'Trailer' : type === 'bonus' ? 'Bonus' : 'Full',
    details: {
      AudioURL: audio.url, AudioType: audio.type, AudioBytes: audio.bytes, DurationSeconds: p.duration,
      Season: int(txt(p.extra['itunes:season'])), Number: int(txt(p.extra['itunes:episode'])), IsExplicit: yes(txt(p.extra['itunes:explicit'])),
      TranscriptURL: p.transcriptUrl ?? attr(p.extra['podcast:transcript'], 'url'), ChaptersURL: p.chaptersUrl ?? attr(p.extra['podcast:chapters'], 'url'),
      People: people.length ? people : null,
    },
  };
}

/** The platform and its id for a video, from the feed's own id or the page address. */
export function videoIdOf(/** @type {ParsedItem} */ p, /** @type {string | null} */ platform) {
  const yt = txt(p.extra['yt:videoId']) ?? p.url?.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/)?.[1];
  if (yt) return { platform: 'YouTube', id: yt };
  const vimeo = p.url?.match(/vimeo\.com\/(?:.*\/)?(\d+)/)?.[1];
  if (vimeo) return { platform: 'Vimeo', id: vimeo };
  const peertube = p.url?.match(/\/(?:videos\/watch|w)\/([\w-]+)/)?.[1];
  if (peertube) return { platform: platform ?? 'PeerTube', id: peertube };
  return null;
}

/** @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string, platform?: string | null }} o @returns {Fetched | null} */
export function videoFrom(p, o) {
  const v = videoIdOf(p, o.platform ?? null);
  if (!v) return null;
  const kind = /\/shorts\//.test(p.url ?? '') || p.videoKind === 'Short' ? 'Short' : p.videoKind === 'Live' ? 'Live' : p.videoKind === 'Premiere' ? 'Premiere' : 'Video';
  return { ...common(p, o), kind, details: { Platform: v.platform, VideoID: v.id, DurationSeconds: p.duration } };
}

/** A meeting link in an event's words: Zoom, Google Meet, Teams, Webex, Jitsi. */
const MEETING = /https:\/\/(?:[\w-]+\.)?(?:zoom\.us\/j|meet\.google\.com|teams\.microsoft\.com\/l\/meetup-join|[\w-]+\.webex\.com\/[\w/-]*j|meet\.jit\.si)\/[^\s<>"')]+/i;

/** An iCalendar DURATION ("PT1H30M", "P1D") in ms. @param {string} v */
export function isoDurationMs(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());
  if (!m) return null;
  const [, sign, w, d, h, mi, sec] = m;
  const ms = ((+(w ?? 0) * 7 + +(d ?? 0)) * 86_400 + +(h ?? 0) * 3600 + +(mi ?? 0) * 60 + +(sec ?? 0)) * 1000;
  return sign === '-' ? -ms : ms;
}

/** @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string }} o @returns {Fetched | null} */
export function eventFrom(p, o) {
  // An RSS calendar's item: its date is written at the top of its words.
  if (p.startTime == null) {
    // Some put it in their own elements (CivicPlus: EventDates, then EventTimes).
    const own = Object.values(p.extra ?? {}).map((v) => (typeof v === 'string' ? v : typeof v === 'object' && v ? String(/** @type {any} */ (v)['#text'] ?? '') : '')).filter(Boolean).join(', ');
    let w = dateInText(`${own} ${p.summary ?? ''} ${p.content ?? ''}`, { ref: p.publishedAt || null });
    // The Events Calendar (WordPress) puts the event's day in the item's date; its time
    // isn't one to trust, so the day alone (a site's iCal, when it has one, is followed instead).
    if (!w && p.publishedAt && /[?&]post_type=tribe_events\b/.test(p.externalId ?? '')) {
      const d = new Date(p.publishedAt);
      w = { startsAt: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), endsAt: null, allDay: true };
    }
    if (!w) return null;
    p = { ...p, startTime: w.startsAt, endTime: w.endsAt, allDay: w.allDay };
  }
  const ical = /** @type {any} */ (p.extra.ical) ?? {};
  const f = common(p, o);
  const words = plain(`${f.summary ?? ''} ${f.content ?? ''}`);
  // Placed in the event's own zone (TZID), not the device's (core/recurrence.js).
  const zone = ical.zone ?? null;
  const startsAt = /** @type {number} */ ((ical.start ? icalMoment(ical.start, zone)?.ms : null) ?? p.startTime);
  const endsAt = (ical.end ? icalMoment(ical.end, ical.endZone ?? zone)?.ms : null) ?? p.endTime
    ?? (ical.duration && isoDurationMs(ical.duration) ? startsAt + /** @type {number} */ (isoDurationMs(ical.duration)) : null);
  // Where: a link as the location, or a meeting link the calendar adds, is where it's held online.
  const place = p.location?.trim() || null;
  const placeIsLink = Boolean(place && /^https?:\/\//i.test(place));
  const meeting = ical.online ?? (placeIsLink ? place : null) ?? (`${f.summary ?? ''} ${f.content ?? ''}`.match(MEETING)?.[0] ?? null);
  const [lat, lon] = String(ical.geo ?? '').split(/[;,]/).map(Number);
  // iCalendar's STATUS is TENTATIVE, CONFIRMED or (spelled its own way) canceled.
  const status = String(ical.status ?? '').startsWith('CANCEL') ? 'Canceled' : null;
  return {
    ...f,
    kind: 'Event',
    details: {
      StartsAt: startsAt, EndsAt: endsAt, IsAllDay: p.allDay, TimeZone: knownZone(zone) ?? zone, Place: placeIsLink ? null : place,
      OnlineURL: meeting, Organizer: ical.organizer || null, Status: status,
      Latitude: Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : null, Longitude: Number.isFinite(lon) && Math.abs(lon) <= 180 ? lon : null,
      Recurrence: ical.recurrence?.length ? ical.recurrence.join('\n') : null,
      // Only when the listing says so plainly: "free" as a word, not "free parking".
      Cost: /\bfree\b(?!\s+(parking|wi-?fi|coffee|snacks))/i.test(words) ? 'Free' : null,
    },
  };
}

/** @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string, forum?: string | null }} o @returns {Fetched} */
export function threadFrom(p, o) {
  const replies = int(txt(p.extra['slash:comments'])) ?? int(txt(p.extra['thr:total'])) ?? int(txt(p.extra['discourse:topicReplyCount'])) ?? 0;
  return {
    ...common(p, o),
    kind: 'Thread',
    details: { Forum: o.forum ?? null, Board: p.categories[0] ?? khorosBoard(p.url) ?? null, Replies: replies, LastActivityAt: p.updatedAt ?? (p.publishedAt || o.now) },
  };
}

/**
 * A thread as its feed sends it now, when it has more replies or later activity than
 * what's stored; never fewer replies than were counted (a feed that doesn't give the
 * count doesn't undo one the thread's page gave). Null when nothing grew.
 * @param {any} was what's stored @param {any} f what the feed sends now
 */
export function threadGrew(was, f) {
  if (!f) return null;
  const d = f.details ?? {};
  const replies = Math.max(was.replies ?? 0, d.Replies ?? 0);
  const activity = Math.max(was.lastActivityAt ?? 0, d.LastActivityAt ?? 0) || null;
  const solved = d.IsSolved ? 1 : was.solved ? 1 : 0;
  if (replies === was.replies && activity === was.lastActivityAt && solved === (was.solved ? 1 : 0) && f.title === was.title) return null;
  return { ...f, details: { ...d, Replies: replies, LastActivityAt: activity, IsSolved: solved } };
}

/** How long a post's counts are kept current: after that they're as they were then. */
export const POST_COUNTS_FOR_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * A post its network sends again, when its counts or words moved while it's new enough to
 * follow (POST_COUNTS_FOR_MS): stored again with its network's counts, or the ones it had when
 * this answer has none (a feed's). Null otherwise.
 * @param {{ title: string | null, at: number | null, boosts: number | null, likes: number | null, replies: number | null }} was @param {Fetched | null} f @param {number} now
 */
export function postMoved(was, f, now) {
  if (!f || now - (was.at ?? 0) > POST_COUNTS_FOR_MS) return null;
  const d = f.details ?? {};
  const counts = { Boosts: d.Boosts ?? was.boosts, Likes: d.Likes ?? was.likes, Replies: d.Replies ?? was.replies };
  if (counts.Boosts === was.boosts && counts.Likes === was.likes && counts.Replies === was.replies && f.title === was.title) return null;
  return { ...f, details: { ...d, ...counts } };
}

/**
 * A social post (modules/social.md, 9.2): its words, pictures and the parts only posts have
 * (a link's card, a poll, the post it quotes or boosts, whom it replies to; core/social-post.js),
 * its kind, counts, content warning, hashtags and conversation. A boost is listed under the
 * account that wrote the post, "boosted by" the one you follow.
 * @param {ParsedItem} p @param {{ now: number, clean?: (html: string) => string, network: string, account: string }} o @returns {Fetched}
 */
export function postFrom(p, o) {
  const f = common(p, o);
  const post = /** @type {any} */ (p.details?.post ?? {});
  const text = `${f.summary ?? ''}${f.content ?? ''}`;
  // Mastodon's and others' feeds list hashtags as categories; the text carries the rest.
  const tags = new Set(p.categories.map((c) => c.replace(/^#/, '').toLowerCase()).filter(Boolean));
  for (const m of plain(text).matchAll(/(?:^|\s)#([\p{L}\p{N}_]{2,64})/gu)) tags.add(m[1].toLowerCase());
  const pictures = /** @type {any[]} */ (f.media ?? []).filter((m) => !m.kind);
  const repost = /** @type {any} */ (p.repostOf ?? null);
  const poll = post.poll && Array.isArray(post.poll.options) ? { kind: 'poll', options: post.poll.options.map((/** @type {any} */ x) => (typeof x === 'string' ? { title: x, votes: null } : { title: String(x?.title ?? ''), votes: Number.isFinite(x?.votes) ? x.votes : null })).filter((/** @type {any} */ x) => x.title),
    votes: Number.isFinite(post.poll.votes) ? post.poll.votes : null, closes: post.poll.closes ?? null } : null;
  const x = /** @type {import('../../core/social-post.js').Extras} */ ({
    pictures,
    card: post.card?.url ? { kind: 'card', url: post.card.url, title: post.card.title ?? null, description: post.card.description ?? null, image: post.card.image ?? null } : null,
    poll: /** @type {any} */ (poll),
    quote: repost?.kind === 'quote' ? { ...repost, kind: 'quote' } : null,
    boost: repost?.kind === 'boost' ? { ...repost, kind: 'boost' } : null,
    replyTo: post.replyTo && !post.replyTo.self ? { kind: 'reply', handle: post.replyTo.handle ?? null, url: post.replyTo.url ?? null, text: post.replyTo.text ?? null } : null,
  });
  const boost = x.boost;
  const counts = post.counts ?? {};
  const n = (/** @type {unknown} */ v) => (Number.isFinite(v) ? /** @type {number} */ (v) : null);
  const media = mediaOf(x);
  return {
    ...f,
    author: boost ? boost.author ?? f.author ?? o.account : f.author ?? o.account,
    kind: postKind(x),
    media: media.length ? media : null,
    language: post.lang ?? null,
    details: {
      Network: o.network, Account: boost ? boost.handle ?? o.account : post.handle ?? o.account, BoostedBy: boost ? post.handle ?? f.author ?? o.account : null,
      Conversation: p.thread ?? null, Boosts: n(counts.boosts), Likes: n(counts.likes), Replies: n(counts.replies), ContentWarning: post.cw ?? null,
      Hashtags: tags.size ? [...tags] : null, HasAltText: pictures.length > 0 && pictures.every((m) => m.alt), MentionsYou: false,
    },
  };
}

/** The mapping for a source's section. */
export const FROM_FEED = { Articles: articleFrom, Podcasts: episodeFrom, Videos: videoFrom, Events: eventFrom, Forums: threadFrom, Social: postFrom };
