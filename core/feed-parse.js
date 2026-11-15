// Reading a feed file into one shape, whatever its format (0.4.2): RSS 2.0, Atom, RDF
// (RSS 1.0), JSON Feed and iCalendar all come out as a feed with items that have the same
// fields. Runs in the fetch worker and in Node, so it uses no DOM: XML through
// fast-xml-parser, iCalendar through a line reader.
//
// Modules refine what comes out (an episode's enclosure, an event's dates), never re-read
// the file.

import { XMLParser, XMLValidator } from 'fast-xml-parser';

/**
 * @typedef {object} ParsedItem
 * @property {string} externalId the item's id in its feed (guid, id, UID), or its link, or a hash of its title and date
 * @property {string | null} url
 * @property {string} name
 * @property {string | null} author
 * @property {number} publishedAt ms; the feed's date, or 0 when it has none (the checker fills in the time it arrived)
 * @property {number | null} updatedAt
 * @property {string | null} summary HTML or text as the feed sent it, not yet sanitized
 * @property {string | null} content HTML as the feed sent it, not yet sanitized
 * @property {string | null} image
 * @property {{ url: string, type: string | null, bytes: number | null } | null} enclosure
 * @property {string[]} categories
 * @property {number | null} startTime events
 * @property {number | null} endTime events
 * @property {boolean} allDay events
 * @property {string | null} location events
 * @property {number | null} duration seconds (podcasts)
 * @property {string | null} commentsUrl
 * @property {string | null} transcriptUrl episodes: the transcript the feed offers, filled in by a module's refinement
 * @property {string | null} chaptersUrl episodes: the chapters file, the same way
 * @property {string | null} [videoKind] videos: Short, Live or Premiere (Items.VideoKind), filled in by a module
 * @property {string | null} [ownType] the type it takes from what it holds, when a module says so (a Short listed apart, Items.ContentType)
 * @property {boolean} [leaveOut] a module's refinement left it out (a Short while Shorts are hidden): it isn't written
 * @property {string[]} [authors] every author, when the feed names more than one (dc:creator or Atom's author, repeated)
 * @property {MediaPicture[]} [media] the pictures it carries in Media RSS or as image enclosures, when it has any (ItemBodies.Media)
 * @property {Record<string, unknown>} [details] what only one type has (ItemBodies.Details): a paper's authors, DOI and PDF, filled in by a module
 * @property {string | null} [severity] alerts: Extreme, Severe, Moderate, Minor or Unknown (Items.Severity), filled in by a module
 * @property {string | null} [area] alerts: the area or service affected (ItemBodies.AreaText), the same way
 * @property {boolean} [refresh] already in the library, it's updated when the feed changes it (an incident's new updates)
 * @property {string[]} [replaces] the ids of earlier items this one updates (an alert's references): it's sent as that item, again
 * @property {string | null} [version] releases: the version number (ItemBodies.Version), filled in by a module
 * @property {boolean} [prerelease] releases: a pre-release (Items.IsPrerelease), the same way
 * @property {boolean} [untitled] it had no title, so its name is the start of its text (a social post)
 * @property {boolean} [sensitive] marked sensitive by its author (Items.IsSensitive, 0.7.13): its pictures are blurred until tapped
 * @property {string | null} [parent] posts: the id of the post it replies to (ItemBodies.ParentExternalID)
 * @property {string | null} [thread] posts: the id of its conversation's first post (Items.ThreadExternalID)
 * @property {RepostOf | null} [repostOf] posts: the post it boosts or quotes (ItemBodies.RepostOf)
 * @property {string | null} [timeZone] events: the zone its times are in, an IANA name (ItemBodies.EventTimeZone), filled in by a module
 * @property {string | null} [recurrence] events: its repeat rules, RRULE, RDATE and EXDATE lines (ItemBodies.Recurrence), the same way
 * @property {Record<string, unknown>} extra the item's namespaced elements this reader doesn't use itself
 *   (podcast:transcript, itunes:episodeType...), as parsed, for modules to refine (core/modules.js)
 */

/**
 * @typedef {{ url: string, width: number | null, height: number | null, caption: string | null, alt: string | null, sensitive?: boolean, video?: string | null }} MediaPicture
 *   video: a video's own address, when the picture is its preview (a post's video)
 *
 * @typedef {{ kind: 'boost' | 'quote', author: string | null, handle: string | null, url: string | null, at: number | null, text?: string | null }} RepostOf
 *   who wrote the post that's boosted or quoted, its address and when; a quote's words, as text
 *
 * @typedef {object} ParsedFeed
 * @property {'RSS' | 'Atom' | 'RSS 1.0' | 'JSON Feed' | 'iCal'} format
 * @property {string} title
 * @property {string | null} description
 * @property {string | null} link the site
 * @property {string | null} image
 * @property {string | null} language
 * @property {string[]} namespaces XML namespaces seen (itunes, yt, media...), for type detection
 * @property {string | null} [generator] the software that made it, as the feed says (RSS's and Atom's generator), for type detection
 * @property {ParsedItem[]} items
 * @property {string[]} problems items that couldn't be read fully, in plain words
 */

export class NotAFeed extends Error {
  constructor(/** @type {string} */ message) { super(message); this.name = 'NotAFeed'; }
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#',
  cdataPropName: '#cdata',
  allowBooleanAttributes: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
  removeNSPrefix: false,
  alwaysCreateTextNode: false,
  isArray: (/** @type {string} */ name, /** @type {any} */ path) => /(^|\.)(item|entry|link|category|enclosure|author|media:content|media:thumbnail|media:group)$/.test(String(path)),
});

/** The text of a node that may be a string, { '#': text }, or { '#cdata': text }.
 * @param {any} node
 * @returns {string} */
function text(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return text(node[0]);
  if (typeof node === 'object') {
    if (node['#cdata'] != null) return String(Array.isArray(node['#cdata']) ? node['#cdata'].join('') : node['#cdata']);
    if (node['#'] != null) return String(node['#']);
    // Atom's type="xhtml": the content is child elements; keep it as text as best we can.
    /** @type {string[]} */ const parts = Object.entries(node).filter(([k]) => !k.startsWith('@')).map(([, v]) => text(v));
    return parts.join('');
  }
  return String(node);
}

const nonEmpty = (/** @type {string} */ s) => (s && s.trim() ? s.trim() : null);

/** A date in ms, or null. Accepts RFC 822, ISO 8601 and the common mistakes. */
export function toMs(/** @type {string | null | undefined} */ s) {
  if (!s) return null;
  const t = s.trim().replace(/\s+/g, ' ').replace(/ (UT|Z)$/, ' GMT');
  let ms = Date.parse(t);
  if (Number.isNaN(ms)) ms = Date.parse(t.replace(/^[A-Za-z]{3}, /, ''));
  if (Number.isNaN(ms)) ms = Date.parse(t.replace(/ ([+-]\d{4})$/, ' GMT$1'));
  return Number.isNaN(ms) ? null : ms;
}

/** An absolute address, or null. */
function abs(/** @type {string | null | undefined} */ u, /** @type {string | null} */ base) {
  if (!u) return null;
  try { return new URL(u.trim(), base || undefined).href; } catch { return null; }
}

/** A small stable id for items that give none. */
function hashId(/** @type {string} */ s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `h${(h >>> 0).toString(36)}`;
}

/** "1:02:03", "62:03" or "3723" seconds (itunes:duration). */
function seconds(/** @type {string | null} */ s) {
  if (!s) return null;
  const parts = s.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  return parts.reduce((a, b) => a * 60 + b, 0) || null;
}

/** The namespaces an XML root declares, by their usual prefix. */
function namespaces(/** @type {any} */ root) {
  const out = [];
  for (const [k, v] of Object.entries(root ?? {})) {
    if (k.startsWith('@xmlns:')) out.push(k.slice(7));
    else if (k === '@xmlns' && typeof v === 'string' && /youtube/.test(v)) out.push('yt');
  }
  return out;
}

// The namespaced elements read above, so `extra` carries only what modules might want.
const READ_HERE = new Set(['content:encoded', 'dc:creator', 'dc:date', 'dc:language', 'atom:updated', 'atom:link', 'itunes:author', 'itunes:summary', 'itunes:duration', 'itunes:image']);
// An element bigger than this (a long summary under another name) isn't worth carrying.
const EXTRA_MAX = 2000;

/** An item's namespaced elements this reader leaves alone, small ones only. @param {any} item */
function extrasOf(item) {
  /** @type {Record<string, unknown>} */ const out = {};
  for (const [k, v] of Object.entries(item ?? {})) {
    if (!k.includes(':') || k.startsWith('@') || READ_HERE.has(k) || k.startsWith('media:')) continue;
    if (JSON.stringify(v).length <= EXTRA_MAX) out[k] = v;
  }
  return out;
}

/** Every name in a repeated element (dc:creator, Atom's author), when there's more than one. */
function authorsOf(/** @type {unknown} */ list, /** @type {(x: any) => unknown} */ pick = (x) => x) {
  if (!Array.isArray(list) || list.length < 2) return null;
  const names = list.map((x) => nonEmpty(text(pick(x)))).filter((x) => x !== null);
  return names.length > 1 ? /** @type {string[]} */ (names).slice(0, 500) : null;
}

/** @param {any} item */
function enclosureOf(item, /** @type {string | null} */ base) {
  // The audio or video one when an item has several (a cover image is often listed first),
  // else the first that isn't an image (an episode with no type given), else none.
  const media = (/** @type {any} */ x) => /^(audio|video)\//.test(x['@type'] ?? '');
  const notImage = (/** @type {any} */ x) => !/^image\//.test(x['@type'] ?? '');
  const e = item.enclosure?.find(media) ?? item['media:content']?.find(media) ?? item.enclosure?.find(notImage) ?? null;
  if (!e) return null;
  const url = abs(e['@url'], base);
  if (!url) return null;
  const bytes = Number(e['@length'] ?? e['@fileSize']);
  return { url, type: nonEmpty(e['@type']) ?? null, bytes: Number.isFinite(bytes) && bytes > 0 ? bytes : null };
}

/** @param {any} item */
function imageOf(item, /** @type {string | null} */ base) {
  const thumb = item['media:thumbnail']?.[0] ?? item['media:group']?.[0]?.['media:thumbnail']?.[0];
  if (thumb?.['@url']) return abs(thumb['@url'], base);
  const mc = item['media:content']?.find((/** @type {any} */ m) => /^image\//.test(m['@type'] ?? '') || (m['@medium'] === 'image' && !/^(video|audio)\//.test(m['@type'] ?? '')));
  if (mc?.['@url']) return abs(mc['@url'], base);
  const itunes = item['itunes:image']?.['@href'];
  if (itunes) return abs(itunes, base);
  const enc = item.enclosure?.find((/** @type {any} */ e) => /^image\//.test(e['@type'] ?? ''));
  return enc ? abs(enc['@url'], base) : null;
}

/** A picture's words: markup gone, and short. */
const pictureWords = (/** @type {unknown} */ v) => {
  const s = nonEmpty(text(v));
  return s ? s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) || null : null;
};
const size = (/** @type {unknown} */ v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };

/**
 * Every picture an item carries in Media RSS (its media:content, or a media:group's) or
 * as an image enclosure, with its title and description, once each. A gallery's pictures.
 * @param {any} item
 * @param {string | null} base
 * @returns {MediaPicture[] | null}
 */
function mediaOf(item, base) {
  /** @type {MediaPicture[]} */ const out = [];
  const seen = new Set();
  const add = (/** @type {unknown} */ url, /** @type {Partial<MediaPicture>} */ more = {}) => {
    const u = typeof url === 'string' ? abs(url, base) : null;
    if (!u || seen.has(u)) return;
    seen.add(u);
    out.push({ url: u, width: more.width ?? null, height: more.height ?? null, caption: more.caption ?? null, alt: more.alt ?? null, ...(more.sensitive ? { sensitive: true } : {}) });
  };
  for (const g of [item, ...(item['media:group'] ?? [])]) {
    for (const m of g['media:content'] ?? []) {
      // An animated picture sent as a video file (Mastodon's GIFs) isn't one an <img> shows.
      const type = String(m['@type'] ?? '');
      if (!(/^image\//.test(type) || (m['@medium'] === 'image' && !/^(video|audio)\//.test(type)))) continue;
      // Media RSS's rating: "adult" is what Mastodon sends for a post marked sensitive.
      const sensitive = /^adult$/i.test(text(m['media:rating'] ?? g['media:rating']).trim());
      add(m['@url'], { width: size(m['@width']), height: size(m['@height']), caption: pictureWords(m['media:title'] ?? g['media:title']), alt: pictureWords(m['media:description'] ?? g['media:description']), ...(sensitive ? { sensitive } : {}) });
    }
  }
  for (const e of item.enclosure ?? []) if (/^image\//.test(e['@type'] ?? '')) add(e['@url']);
  for (const l of item.link ?? []) if (typeof l === 'object' && l['@rel'] === 'enclosure' && /^image\//.test(l['@type'] ?? '')) add(l['@href']);
  return out.length ? out.slice(0, 50) : null;
}

/** @param {any} item */
function categoriesOf(item) {
  const list = item.category ?? [];
  return [...new Set(list.map((/** @type {any} */ c) => nonEmpty(typeof c === 'object' ? c['@term'] ?? c['@label'] ?? text(c) : String(c))).filter(Boolean))];
}

/** @returns {ParsedItem} */
function blank() {
  return { externalId: '', url: null, name: '', author: null, publishedAt: 0, updatedAt: null, summary: null, content: null, image: null, enclosure: null, categories: [], startTime: null, endTime: null, allDay: false, location: null, duration: null, commentsUrl: null, transcriptUrl: null, chaptersUrl: null, extra: {} };
}

/** Fills in the id and title an item is missing; says what was missing. */
function finish(/** @type {ParsedItem} */ it, /** @type {string[]} */ problems) {
  if (!it.name) {
    it.untitled = true;
    const from = it.summary ?? it.content ?? '';
    it.name = from.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || it.url || '';
    if (!it.name) problems.push('an item has no title');
    it.name = it.name || 'Untitled';
  }
  if (!it.externalId) {
    it.externalId = it.url ?? hashId(`${it.name}\n${it.publishedAt}`);
    if (!it.url) problems.push(`"${it.name}" has no id or link`);
  }
  return it;
}

/* ------------------------------------------------------------------------ RSS 2.0 */

function rss(/** @type {any} */ root, /** @type {string | null} */ base) {
  const ch = root.rss?.channel ?? root.channel;
  if (!ch) throw new NotAFeed('an RSS file with no channel');
  const link = abs(text(ch.link?.find?.((/** @type {any} */ l) => typeof l === 'string' || l['#'] || l['#cdata']) ?? ch.link), base) ?? base;
  /** @type {string[]} */ const problems = [];
  const items = (ch.item ?? []).map((/** @type {any} */ i) => {
    const it = blank();
    const guid = i.guid;
    it.externalId = nonEmpty(text(guid)) ?? '';
    it.url = abs(nonEmpty(text(i.link)) ?? (guid && typeof guid === 'object' && guid['@isPermaLink'] !== 'false' && /^https?:/.test(text(guid)) ? text(guid) : null), link);
    it.name = nonEmpty(text(i.title)) ?? '';
    it.author = nonEmpty(text(i['dc:creator'])) ?? nonEmpty(text(i.author)) ?? nonEmpty(text(i['itunes:author'])) ?? null;
    const rssAuthors = authorsOf(i['dc:creator']);
    if (rssAuthors) it.authors = rssAuthors;
    it.publishedAt = toMs(text(i.pubDate)) ?? toMs(text(i['dc:date'])) ?? 0;
    it.updatedAt = toMs(text(i['atom:updated'])) ?? null;
    it.content = nonEmpty(text(i['content:encoded']));
    it.summary = nonEmpty(text(i.description)) ?? nonEmpty(text(i['itunes:summary']));
    if (it.content && it.summary === it.content) it.summary = null;
    it.image = imageOf(i, link);
    const rssMedia = mediaOf(i, link);
    if (rssMedia) it.media = rssMedia;
    it.enclosure = enclosureOf(i, link);
    it.categories = categoriesOf(i);
    it.duration = seconds(nonEmpty(text(i['itunes:duration'])));
    it.commentsUrl = abs(nonEmpty(text(i.comments)), link);
    it.extra = extrasOf(i);
    return finish(it, problems);
  });
  return /** @type {ParsedFeed} */ ({
    format: 'RSS', title: nonEmpty(text(ch.title)) ?? '', description: nonEmpty(text(ch.description)), link, generator: nonEmpty(text(ch.generator)),
    image: abs(nonEmpty(text(ch.image?.url)) ?? ch['itunes:image']?.['@href'], link), language: nonEmpty(text(ch.language)),
    namespaces: namespaces(root.rss ?? root), items, problems,
  });
}

/* ------------------------------------------------------------------------ RDF (RSS 1.0) */

function rdf(/** @type {any} */ root, /** @type {string | null} */ base) {
  const r = root['rdf:RDF'];
  const ch = r.channel;
  const link = abs(nonEmpty(text(ch?.link)), base) ?? base;
  /** @type {string[]} */ const problems = [];
  const items = (r.item ?? []).map((/** @type {any} */ i) => {
    const it = blank();
    it.url = abs(nonEmpty(text(i.link)) ?? i['@rdf:about'], link);
    it.externalId = nonEmpty(i['@rdf:about']) ?? '';
    it.name = nonEmpty(text(i.title)) ?? '';
    it.author = nonEmpty(text(i['dc:creator'])) ?? null;
    const rdfAuthors = authorsOf(i['dc:creator']);
    if (rdfAuthors) it.authors = rdfAuthors;
    it.publishedAt = toMs(text(i['dc:date'])) ?? 0;
    it.content = nonEmpty(text(i['content:encoded']));
    it.summary = nonEmpty(text(i.description));
    it.categories = categoriesOf(i);
    // Journals' RSS 1.0 feeds carry a paper's DOI and journal in PRISM's elements.
    it.extra = extrasOf(i);
    return finish(it, problems);
  });
  return /** @type {ParsedFeed} */ ({
    format: 'RSS 1.0', title: nonEmpty(text(ch?.title)) ?? '', description: nonEmpty(text(ch?.description)), link,
    image: abs(r.image?.['@rdf:resource'] ?? nonEmpty(text(r.image?.url)), link), language: nonEmpty(text(ch?.['dc:language'])),
    namespaces: namespaces(r), items, problems,
  });
}

/* ------------------------------------------------------------------------ Atom */

/** The href of the best <link> of a kind. */
function atomLink(/** @type {any[]} */ links, /** @type {string | null} */ base, rel = 'alternate') {
  const list = (links ?? []).filter((l) => typeof l === 'object');
  const pick = list.find((l) => (l['@rel'] ?? 'alternate') === rel && (rel !== 'alternate' || !l['@type'] || /html/.test(l['@type'])))
    ?? list.find((l) => (l['@rel'] ?? 'alternate') === rel);
  return abs(pick?.['@href'], base);
}

function atom(/** @type {any} */ root, /** @type {string | null} */ base) {
  const f = root.feed;
  const xmlBase = abs(f['@xml:base'], base) ?? base;
  const link = atomLink(f.link, xmlBase) ?? xmlBase;
  /** @type {string[]} */ const problems = [];
  const items = (f.entry ?? []).map((/** @type {any} */ e) => {
    const it = blank();
    const entryBase = abs(e['@xml:base'], xmlBase) ?? xmlBase;
    it.externalId = nonEmpty(text(e.id)) ?? '';
    it.url = atomLink(e.link, entryBase);
    it.name = nonEmpty(text(e.title)) ?? '';
    it.author = nonEmpty(text(e.author?.[0]?.name)) ?? nonEmpty(text(f.author?.[0]?.name)) ?? null;
    const atomAuthors = authorsOf(e.author, (a) => a?.name);
    if (atomAuthors) it.authors = atomAuthors;
    it.publishedAt = toMs(text(e.published)) ?? toMs(text(e.updated)) ?? 0;
    it.updatedAt = toMs(text(e.updated)) ?? null;
    it.content = nonEmpty(text(e.content));
    it.summary = nonEmpty(text(e.summary)) ?? nonEmpty(text(e['media:group']?.[0]?.['media:description']));
    it.image = imageOf(e, entryBase);
    const atomMedia = mediaOf(e, entryBase);
    if (atomMedia) it.media = atomMedia;
    const enc = (e.link ?? []).find((/** @type {any} */ l) => typeof l === 'object' && l['@rel'] === 'enclosure');
    if (enc?.['@href']) {
      const bytes = Number(enc['@length']);
      it.enclosure = { url: /** @type {string} */ (abs(enc['@href'], entryBase)), type: nonEmpty(enc['@type']) ?? null, bytes: Number.isFinite(bytes) && bytes > 0 ? bytes : null };
    }
    it.categories = categoriesOf(e);
    it.commentsUrl = atomLink(e.link, entryBase, 'replies');
    it.extra = extrasOf(e);
    return finish(it, problems);
  });
  return /** @type {ParsedFeed} */ ({
    format: 'Atom', title: nonEmpty(text(f.title)) ?? '', description: nonEmpty(text(f.subtitle)), link,
    generator: nonEmpty([text(f.generator), typeof f.generator === 'object' ? f.generator?.['@uri'] ?? '' : ''].filter(Boolean).join(' ')),
    image: abs(nonEmpty(text(f.logo)) ?? nonEmpty(text(f.icon)), xmlBase), language: nonEmpty(f['@xml:lang']),
    namespaces: namespaces(f), items, problems,
  });
}

/* ------------------------------------------------------------------------ JSON Feed */

function jsonFeed(/** @type {any} */ j, /** @type {string | null} */ base) {
  const link = abs(j.home_page_url, base) ?? base;
  /** @type {string[]} */ const problems = [];
  const items = (Array.isArray(j.items) ? j.items : []).map((/** @type {any} */ i) => {
    const it = blank();
    it.externalId = nonEmpty(String(i.id ?? '')) ?? '';
    it.url = abs(i.url ?? i.external_url, link);
    it.name = nonEmpty(i.title) ?? '';
    it.author = nonEmpty(i.authors?.[0]?.name ?? i.author?.name ?? j.authors?.[0]?.name ?? j.author?.name) ?? null;
    it.publishedAt = toMs(i.date_published) ?? 0;
    it.updatedAt = toMs(i.date_modified) ?? null;
    it.content = nonEmpty(i.content_html) ?? (i.content_text ? `<p>${String(i.content_text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>` : null);
    it.summary = nonEmpty(i.summary);
    it.image = abs(i.image ?? i.banner_image, link);
    const a = Array.isArray(i.attachments) ? i.attachments.find((/** @type {any} */ x) => /^(audio|video)\//.test(x.mime_type ?? '')) ?? i.attachments[0] : null;
    if (a?.url) it.enclosure = { url: /** @type {string} */ (abs(a.url, link)), type: nonEmpty(a.mime_type) ?? null, bytes: Number.isFinite(Number(a.size_in_bytes)) && a.size_in_bytes > 0 ? Number(a.size_in_bytes) : null };
    if (a?.duration_in_seconds) it.duration = Number(a.duration_in_seconds) || null;
    it.categories = Array.isArray(i.tags) ? i.tags.map(String) : [];
    return finish(it, problems);
  });
  return /** @type {ParsedFeed} */ ({
    format: 'JSON Feed', title: nonEmpty(j.title) ?? '', description: nonEmpty(j.description), link,
    image: abs(j.icon ?? j.favicon, link), language: nonEmpty(j.language), namespaces: [], items, problems,
  });
}

/* ------------------------------------------------------------------------ iCalendar */

/** Unfolds lines and splits "NAME;PARAM=x:value". */
function icalLines(/** @type {string} */ src) {
  const unfolded = src.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '');
  return unfolded.split('\n').filter(Boolean).map((line) => {
    const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    const head = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? '' : line.slice(colon + 1);
    const [name, ...params] = head.split(';');
    /** @type {Record<string, string>} */ const p = {};
    for (const q of params) { const eq = q.indexOf('='); if (eq > 0) p[q.slice(0, eq).toUpperCase()] = q.slice(eq + 1).replace(/^"|"$/g, ''); }
    return { name: name.toUpperCase(), params: p, value };
  });
}

const unescapeIcal = (/** @type {string} */ s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

/** An iCalendar date or date-time to ms; all-day dates are midnight UTC. */
function icalDate(/** @type {string} */ v, /** @type {Record<string, string>} */ params) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
  if (!m) return { ms: null, allDay: false };
  const [, y, mo, d, h, mi, s, z] = m;
  const allDay = params.VALUE === 'DATE' || !h;
  if (allDay) return { ms: Date.UTC(+y, +mo - 1, +d), allDay: true };
  if (z) return { ms: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)), allDay: false };
  // Floating or TZID time: taken in the device's zone here; the Calendars module applies
  // the zone from TZID (ItemBodies.EventTimeZone), from what's kept in extra.ical.
  return { ms: new Date(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)).getTime(), allDay: false };
}

function ical(/** @type {string} */ src, /** @type {string | null} */ base) {
  const lines = icalLines(src);
  let title = '';
  /** @type {string[]} */ const problems = [];
  /** @type {ParsedItem[]} */ const items = [];
  /** @type {ParsedItem | null} */ let cur = null;
  /** @type {string[]} */ let recurrence = [];
  /** @type {Record<string, string>} */ let raw = {};
  for (const l of lines) {
    if (l.name === 'X-WR-CALNAME' && !cur) title = unescapeIcal(l.value);
    else if (l.name === 'BEGIN' && l.value.toUpperCase() === 'VEVENT') { cur = blank(); recurrence = []; raw = {}; }
    else if (l.name === 'END' && l.value.toUpperCase() === 'VEVENT' && cur) {
      if (!cur.publishedAt) cur.publishedAt = cur.startTime ?? 0;
      // What a module needs to place the event in its own zone and repeat it: the start and
      // end as written, their zone, and the repeat rules (RRULE, RDATE, EXDATE lines).
      cur.extra.ical = { ...raw, ...(recurrence.length ? { recurrence } : {}) };
      items.push(finish(cur, problems));
      cur = null;
    } else if (cur) {
      switch (l.name) {
        case 'UID': cur.externalId = l.value.trim(); break;
        case 'SUMMARY': cur.name = unescapeIcal(l.value); break;
        case 'DESCRIPTION': cur.summary = unescapeIcal(l.value); break;
        case 'LOCATION': cur.location = unescapeIcal(l.value); break;
        case 'URL': cur.url = abs(l.value, base); break;
        case 'DTSTART': { const d = icalDate(l.value, l.params); cur.startTime = d.ms; cur.allDay = d.allDay; raw.start = l.value.trim(); if (l.params.TZID) raw.zone = l.params.TZID; break; }
        case 'DTEND': cur.endTime = icalDate(l.value, l.params).ms; raw.end = l.value.trim(); if (l.params.TZID) raw.endZone = l.params.TZID; break;
        case 'DURATION': raw.duration = l.value.trim(); break;
        case 'DTSTAMP': case 'CREATED': if (!cur.publishedAt) cur.publishedAt = icalDate(l.value, l.params).ms ?? 0; break;
        case 'LAST-MODIFIED': cur.updatedAt = icalDate(l.value, l.params).ms; break;
        case 'CATEGORIES': cur.categories = l.value.split(',').map((c) => unescapeIcal(c).trim()).filter(Boolean); break;
        case 'STATUS': raw.status = l.value.trim().toUpperCase(); break;
        case 'ORGANIZER': raw.organizer = unescapeIcal(l.params.CN ?? l.value.replace(/^mailto:/i, '')).trim(); break;
        case 'GEO': raw.geo = l.value.trim(); break;
        case 'X-GOOGLE-CONFERENCE': case 'X-MICROSOFT-SKYPETEAMSMEETINGURL': raw.online = l.value.trim(); break;
        case 'RRULE': case 'RDATE': case 'EXDATE': recurrence.push(`${l.name}${l.params.TZID ? `;TZID=${l.params.TZID}` : ''}${l.params.VALUE ? `;VALUE=${l.params.VALUE}` : ''}:${l.value}`); break;
        default: break;
      }
    }
  }
  return /** @type {ParsedFeed} */ ({ format: 'iCal', title, description: null, link: base, image: null, language: null, namespaces: [], items, problems });
}

/* ------------------------------------------------------------------------ the door */

/**
 * @param {string} src the file's text
 * @param {{ url?: string | null, contentType?: string | null }} [about]
 * @returns {ParsedFeed}
 */
export function parseFeed(src, { url = null, contentType = null } = {}) {
  const start = src.trimStart().slice(0, 600);
  const base = url ? (abs(url, null) ?? null) : null;
  if (/^BEGIN:VCALENDAR/i.test(start)) return ical(src, base);
  if (/^[{[]/.test(start)) {
    let j;
    try { j = JSON.parse(src); } catch { throw new NotAFeed('a JSON file that isn\'t valid JSON'); }
    if (j && typeof j === 'object' && /jsonfeed\.org/.test(String(j.version ?? '')) ) return jsonFeed(j, base);
    throw new NotAFeed('a JSON file that isn\'t a JSON Feed');
  }
  if (/<html[\s>]|<!doctype html/i.test(start) && !/<(rss|feed|rdf:RDF)[\s>]/i.test(start)) throw new NotAFeed('a web page');
  if (!/^<\?xml|^<(rss|feed|rdf:RDF)\b|^<!--/i.test(start) && !/xml/.test(contentType ?? '')) throw new NotAFeed('not a feed file');
  const valid = XMLValidator.validate(src);
  if (valid !== true) throw new NotAFeed(`XML that couldn't be read: ${valid.err.msg}`);
  /** @type {any} */ let root;
  try { root = parser.parse(src); } catch (e) { throw new NotAFeed(`XML that couldn't be read: ${/** @type {Error} */ (e).message}`); }
  if (root.rss) return rss(root, base);
  if (root.feed) return atom(root, base);
  if (root['rdf:RDF']) return rdf(root, base);
  if (root.channel) return rss(root, base);
  throw new NotAFeed(`an XML file that isn't a feed (<${Object.keys(root).find((k) => !k.startsWith('?')) ?? '?'}>)`);
}
