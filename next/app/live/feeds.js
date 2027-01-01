// Reads any feed address: RSS, Atom, RSS 1.0, JSON Feed, podcast feeds and calendar files (iCalendar), and puts what they say into Posts, Events or CalendarEvents.
// No DOM is used, so it runs in tests. Everything it returns is plain text, numbers, days and https addresses, never HTML.
//
// READING
//   await readFeed(net, words, url, { service, most })  asks for the address and reads it. net is the first argument of get(net, x, s). service: 'feeds' unless you name another.
//       When the address is a web page that names its feed, that feed is asked for instead (one more question). Throws NoAnswer in plain words when there is no feed.
//   parseFeed(text, { url, most })   the same without asking: { format, title, description, link, image, language, author, categories, explicit, kind, items, events, self }
//       kind: 'Articles', 'Podcast', 'Videos' or 'Calendar' (words of Feeds.FeedType)
//       items (newest first): { id, url, title, author, at, updated, summary, text, image, tags, audio: { url, type, bytes }, seconds, season, episode, episodeType, explicit, transcripts: [{ url, type }], chaptersUrl, people: [{ name, role, url }] }
//       events (soonest first): { id, title, at, end, day, endDay, allDay, place, url, text, tags, canceled, zone, rule, skip }   at and end are ms, or null for a whole day; day is '2026-12-25'
//   eventDates(events, from, to, most)   the same events with repeats spelled out as single dates between two days ('2026-12-25')
//   feedLinks(html, base)            the feeds a web page offers: [{ url, title, type }]
//
// SAVING (inside a job's or lookup's keep, w is its keeper)
//   keepPosts(s, w, feed, parsed, { type, most, extra })   feed is a Feeds row. type: a Posts.PostType, 'Article' by default. extra(item) adds columns. Returns { fresh: [Posts rows added], count }
//   keepEvents(s, w, prefix, parsed, { set, days, most })  Events rows with Keys starting with prefix. set: columns for every one ({ EventType: 'Community meeting', HostOrganizationID: 1 }) or a function of the event
//   keepCalendar(s, w, calendar, parsed, { days, most })   CalendarEvents rows of one Calendars row (repeats stay one row with their rule)
//   keepHealth(s, w, feed, why)      the feed's FeedHealth row: why is null when it answered
//   followRows({ url, name, kind, sourceKind, more, source })   the Sources and Feeds rows that follow a new feed, for an item's rows. at: how many rows come before them in your list. more: more Feeds columns, source: more Sources columns
//   isFollowed(s, url)               the Feeds row of that address, if there is one
//
// JOBS (already in the list: don't make another for the same feeds)
//   feedJobs: 'feed-posts' reads every followed Feeds row except podcasts and calendars into Posts (every 3 hours); 'feed-events' reads followed Feeds of type Calendar into Events (daily);
//   'feed-calendars' reads Calendars with a SourceURL into CalendarEvents (daily). C06's own job reads podcasts.
//   showUnder('feed-posts', ['E03/news'])   puts the "From ..., 5 minutes ago" line of that job under your tool too. Call it once when your file loads.
import { addTo, asDay, clock, fromDay, noonUTC, toDay } from '../core/dates.js';
import { repeatDays } from '../core/repeat.js';
import { Problem } from '../core/store.js';
import { NoAnswer } from './net.js';
import { https, long, plain, str, asIs } from './keep.js';

const DAY = 24 * 60;
/* ---- XML into small nodes: { n: name, a: attributes, k: children, t: text } ---- */
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', copy: '©', reg: '®', trade: '™', eacute: 'é', bull: '•', middot: '·' };
const code = (n) => (n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '');
export const unescape = (t) => (t.includes('&') ? t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? code(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : NAMED[e.toLowerCase()] ?? m)) : t);
const DEEP = 400; // no feed goes further down than this
/** Forgiving on purpose: a stray tag or a missing end never loses the rest of the feed. */
export function readXml(src, { most = 400000 } = {}) {
  const root = { n: '', a: {}, k: [], t: '' }; const open = [root]; const within = new Map(); /* how many of each name are open, so a stray ending costs nothing */ let i = 0; let count = 0; const end = src.length;
  const say = (t) => { open.at(-1).t += t; };
  while (i < end) {
    const lt = src.indexOf('<', i); if (lt < 0) { say(unescape(src.slice(i))); break; } if (lt > i) say(unescape(src.slice(i, lt)));
    if (src.startsWith('<![CDATA[', lt)) { const e = src.indexOf(']]>', lt); say(src.slice(lt + 9, e < 0 ? end : e)); i = e < 0 ? end : e + 3; continue; }
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt); i = e < 0 ? end : e + 3; continue; }
    if (src[lt + 1] === '?' || src[lt + 1] === '!') { const e = src.indexOf('>', lt); i = e < 0 ? end : e + 1; continue; }
    if (src[lt + 1] === '/') { const e = src.indexOf('>', lt); if (e < 0) break; const n = src.slice(lt + 2, e).trim().toLowerCase(); if (within.get(n)) for (let x = null; x !== n;) { x = open.pop().n; within.set(x, within.get(x) - 1); } i = e + 1; continue; }
    const m = /^([a-z_][\w:.-]*)/i.exec(src.slice(lt + 1, lt + 80)); if (!m) { say('<'); i = lt + 1; continue; }
    let e = lt + 1; let q = null; while (e < end && (q || src[e] !== '>')) { if (q) { if (src[e] === q) q = null; } else if (src[e] === '"' || src[e] === "'") q = src[e]; e++; } if (e >= end) break;
    if (++count > most) break;
    const node = { n: m[1].toLowerCase(), a: {}, k: [], t: '' }; for (const x of src.slice(lt + 1 + m[1].length, e).matchAll(/(?<![\w:.-])([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.a[x[1].toLowerCase()] = unescape(x[2] ?? x[3]);
    open.at(-1).k.push(node); if (src[e - 1] !== '/' && open.length < DEEP) { open.push(node); within.set(node.n, (within.get(node.n) ?? 0) + 1); } i = e + 1;
  }
  return root;
}
const all = (x, ...names) => (x?.k ?? []).filter((c) => names.includes(c.n)); const one = (x, ...names) => { for (const n of names) { const c = (x?.k ?? []).find((y) => y.n === n); if (c) return c; } return null; };
/** All the words of a node, its children's too (Atom's xhtml). */
const words = (x) => (!x ? '' : x.k.length ? `${x.t} ${x.k.map(words).join(' ')}` : x.t); const say = (x, ...names) => { for (const n of names) { const v = words(one(x, n)).trim(); if (v) return v; } return null; };
const line = (v, max = 300) => str(plain(v ?? ''), max); const kids = (x, n) => all(x, n).map((c) => c);
const link = (v, base) => { if (!v) return null; try { return https(new URL(v.trim(), base || undefined).href); } catch { return null; } };
/** The date styles feeds use, with their usual mistakes. */
export function feedDate(v) { const t = String(v ?? '').trim().replace(/\s+/g, ' ').replace(/ (UT|Z)$/, ' GMT'); if (!t) return null; for (const x of [t, t.replace(/^[A-Za-z]+, /, ''), t.replace(/ ([+-]\d{4})$/, ' GMT$1')]) { const n = Date.parse(x); if (Number.isFinite(n)) return n; } return null; }
const length = (v) => { const p = String(v ?? '').trim().split(':').map(Number); return !v || p.some((x) => !Number.isFinite(x) || x < 0) ? null : Math.round(p.reduce((a, b) => a * 60 + b, 0)) || null; };
const int = (v) => { const n = Number.parseInt(v ?? '', 10); return n > 0 && n < 1e6 ? n : null; }; const yes = (v) => /^(yes|true|explicit)$/i.test(String(v ?? '').trim());
export const shortId = (t) => { let a = 2166136261; let b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) ^ c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

/* ---- What a feed says ---- */
function item(x, base, atom, author) {
  const links = all(x, 'link'); const url = atom ? link((links.find((l) => (l.a.rel ?? 'alternate') === 'alternate') ?? links[0])?.a.href, base) : link(say(x, 'link'), base) ?? (one(x, 'guid')?.a.ispermalink !== 'false' ? link(/^https?:/.test(say(x, 'guid') ?? '') ? say(x, 'guid') : null, base) : null) ?? link(x.a['rdf:about'], base);
  const group = one(x, 'media:group'); const files = [...all(x, 'enclosure').map((e) => ({ url: e.a.url, type: e.a.type, bytes: e.a.length })), ...links.filter((l) => l.a.rel === 'enclosure').map((l) => ({ url: l.a.href, type: l.a.type, bytes: l.a.length })), ...[...all(x, 'media:content'), ...all(group, 'media:content')].map((m) => ({ url: m.a.url, type: m.a.type ?? (m.a.medium === 'image' ? 'image/' : ''), bytes: m.a.filesize }))].filter((f) => f.url);
  const sound = files.find((f) => /^(audio|video)\//.test(f.type ?? '')) ?? files.find((f) => /\.(mp3|m4a|aac|ogg|opus)(\?|$)/i.test(f.url)); const pic = one(x, 'itunes:image')?.a.href ?? one(x, 'media:thumbnail')?.a.url ?? one(group, 'media:thumbnail')?.a.url ?? files.find((f) => /^image\//.test(f.type ?? ''))?.url;
  const long1 = say(x, 'content:encoded', 'content'); const short = say(x, 'description', 'summary', 'itunes:summary', 'subtitle') ?? say(group, 'media:description'); const text = plain(long1 ?? short ?? '', 20000); const title = line(say(x, 'title')) ?? line(short ?? long1, 120) ?? url; if (!title) return null; const at = feedDate(say(x, 'pubdate', 'published', 'dc:date', 'issued', 'updated')); const id = str(say(x, 'guid', 'id'), 500) ?? url ?? shortId(`${title}|${at}`); const kind = line(say(x, 'itunes:episodetype'), 20)?.toLowerCase();
  return { id, url, title, author: line(say(one(x, 'author'), 'name') ?? say(x, 'dc:creator', 'itunes:author', 'author'), 120) ?? author, at, updated: feedDate(say(x, 'updated', 'atom:updated')), summary: long(plain(short ?? long1 ?? ''), 600), text, image: link(pic, base), tags: [...new Set(all(x, 'category').map((c) => line(c.a.label ?? c.a.term ?? words(c), 60)).filter(Boolean))].slice(0, 12),
    audio: sound && link(sound.url, base) ? { url: link(sound.url, base), type: str(sound.type, 60), bytes: int(sound.bytes) === null ? (Number(sound.bytes) > 0 ? Math.round(Number(sound.bytes)) : null) : int(sound.bytes) } : null, seconds: length(say(x, 'itunes:duration')) ?? length(one(group, 'media:content')?.a.duration), season: int(say(x, 'itunes:season', 'podcast:season')), episode: int(say(x, 'itunes:episode', 'podcast:episode')), episodeType: kind === 'trailer' ? 'Trailer' : kind === 'bonus' ? 'Bonus' : 'Full', explicit: yes(say(x, 'itunes:explicit')),
    transcripts: all(x, 'podcast:transcript').map((t) => ({ url: link(t.a.url, base), type: str(t.a.type, 60) })).filter((t) => t.url).slice(0, 6), chaptersUrl: link(one(x, 'podcast:chapters')?.a.url, base), people: persons(x, base) };
}
const persons = (x, base) => all(x, 'podcast:person').map((p) => ({ name: line(words(p), 120), role: line(p.a.role ?? 'host', 40)?.toLowerCase(), url: link(p.a.href, base) })).filter((p) => p.name).slice(0, 20);
const newest = (l, most) => l.filter(Boolean).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, most); const NONE = { description: null, link: null, image: null, language: null, author: null, categories: [], explicit: false, people: [], items: [], events: [], self: null };
const kindOf = (items, x) => (items.filter((i) => /^audio\//.test(i.audio?.type ?? '') || /\.(mp3|m4a)(\?|$)/i.test(i.audio?.url ?? '')).length > items.length / 2 ? 'Podcast' : /youtube\.com|vimeo\.com/.test(x ?? '') ? 'Videos' : 'Articles');
function xmlFeed(text, url, most) {
  const root = readXml(text); const rss = one(root, 'rss'); const rdf = one(root, 'rdf:rdf'); const atom = one(root, 'feed'); const ch = one(rss ?? rdf ?? root, 'channel') ?? atom; if (!ch) return null; const site = atom ? link((all(atom, 'link').find((l) => (l.a.rel ?? 'alternate') === 'alternate' && l.a.href) ?? null)?.a.href, url) : link(all(ch, 'link').map((l) => l.t.trim()).find(Boolean), url); const base = site ?? url; const author = line(say(ch, 'itunes:author') ?? say(one(ch, 'author'), 'name'), 120);
  const items = newest([...all(ch, 'item', 'entry'), ...(rdf ? all(rdf, 'item') : [])].map((x) => item(x, base, !!atom, author)), most);
  return { ...NONE, format: atom ? 'Atom' : 'RSS', title: line(say(ch, 'title'), 200), description: long(plain(say(ch, 'description', 'subtitle', 'itunes:summary') ?? ''), 1500), link: site, image: link(one(ch, 'itunes:image')?.a.href ?? say(one(ch, 'image'), 'url') ?? say(ch, 'logo', 'icon'), base), language: line(say(ch, 'language') ?? atom?.a['xml:lang'], 12), author, categories: [...new Set(kids(ch, 'itunes:category').flatMap((c) => [c.a.text, ...all(c, 'itunes:category').map((d) => d.a.text)]).map((c) => line(c, 60)).filter(Boolean))].slice(0, 8), explicit: yes(say(ch, 'itunes:explicit')), serial: /serial/i.test(say(ch, 'itunes:type') ?? ''), done: yes(say(ch, 'itunes:complete')), people: persons(ch, base), funding: all(ch, 'podcast:funding').map((f) => ({ url: link(f.a.url, base), text: line(words(f), 120) })).filter((f) => f.url).slice(0, 4), kind: kindOf(items, url), items, self: link([...all(ch, 'atom:link'), ...all(ch, 'link')].find((l) => l.a.rel === 'self')?.a.href, base) };
}
function jsonFeed(text, url, most) {
  let j; try { j = JSON.parse(text); } catch { return null; } if (!/jsonfeed\.org/.test(String(j?.version ?? ''))) return null; const base = link(j.home_page_url, url) ?? url;
  const items = newest((Array.isArray(j.items) ? j.items : []).map((i) => { const a = (Array.isArray(i.attachments) ? i.attachments : []).find((x) => /^(audio|video)\//.test(x?.mime_type ?? '')); const text1 = plain(i.content_html ?? '', 20000) ?? long(i.content_text, 20000); const title = str(i.title) ?? str(text1, 120) ?? link(i.url, base); return title && { id: str(String(i.id ?? i.url ?? title), 500), url: link(i.url ?? i.external_url, base), title, author: str(i.authors?.[0]?.name ?? i.author?.name ?? j.authors?.[0]?.name ?? j.author?.name, 120), at: feedDate(i.date_published), updated: feedDate(i.date_modified), summary: long(str(i.summary, 600) ?? text1, 600), text: text1, image: link(i.image ?? i.banner_image, base), tags: (Array.isArray(i.tags) ? i.tags : []).map((t) => str(t, 60)).filter(Boolean).slice(0, 12), audio: a && link(a.url, base) ? { url: link(a.url, base), type: str(a.mime_type, 60), bytes: a.size_in_bytes > 0 ? Math.round(a.size_in_bytes) : null } : null, seconds: a?.duration_in_seconds > 0 ? Math.round(a.duration_in_seconds) : null, season: null, episode: null, episodeType: 'Full', explicit: false, transcripts: [], chaptersUrl: null, people: [] }; }), most);
  return { ...NONE, format: 'JSON Feed', title: str(j.title, 200), description: long(j.description, 1500), link: link(j.home_page_url, url), image: link(j.icon ?? j.favicon, base), language: str(j.language, 12), author: str(j.authors?.[0]?.name ?? j.author?.name, 120), kind: kindOf(items, url), items, self: link(j.feed_url, url) };
}

/* ---- Calendar files ---- */
const WINDOWS = { 'eastern standard time': 'America/New_York', 'central standard time': 'America/Chicago', 'mountain standard time': 'America/Denver', 'us mountain standard time': 'America/Phoenix', 'pacific standard time': 'America/Los_Angeles', 'alaskan standard time': 'America/Anchorage', 'hawaiian standard time': 'Pacific/Honolulu', 'gmt standard time': 'Europe/London', utc: 'UTC' };
export const zoneName = (z) => { const t = WINDOWS[String(z ?? '').toLowerCase()] ?? String(z ?? '').replace(/^\/[^/]+\/[^/]+\//, ''); if (!t) return null; try { return new Intl.DateTimeFormat('en-US', { timeZone: t }) && t; } catch { return null; } };
/** A clock time in a zone, as ms. Without a zone it is the time here. */
export function atZone(day, min, zone) { const [y, m, d] = day.split('-').map(Number); if (!zone) return fromDay(day, 0) + (new Date(y, m - 1, d, 0, min) - new Date(y, m - 1, d)); const want = Date.UTC(y, m - 1, d, 0, min); const seen = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }; let at = want - (seen(want) - want); at -= seen(at) - want; return at; }
const unIcs = (t) => t.replace(/\\n/gi, '\n').replace(/\\([,;:\\"])/g, '$1');
function stamp(p, zone) { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(p?.v.trim() ?? ''); if (!m) return null; const day = `${m[1]}-${m[2]}-${m[3]}`; if (!m[4] || p.par.VALUE === 'DATE') return { day, at: null }; const min = Number(m[4]) * 60 + Number(m[5]); const at = m[7] ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]) : atZone(day, min, zoneName(p.par.TZID) ?? zone); return { day: toDay(at), at, written: day, min }; }
const lasts = (v) => { const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(String(v ?? '').trim()); return m ? ((Number(m[1] ?? 0) * 7 + Number(m[2] ?? 0)) * 1440 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0)) * 6e4 : 0; };
function calendarFile(text, url, most) {
  let name = null; let about = null; let zone = null; let e = null; let deep = 0; const events = [];
  for (const l of text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const m = /^([A-Za-z0-9-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):([\s\S]*)$/.exec(l); if (!m) continue; const n = m[1].toUpperCase(); const p = { v: m[3], par: Object.fromEntries([...m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)].map((x) => [x[1].toUpperCase(), x[2].replace(/^"|"$/g, '')])) };
    if (n === 'BEGIN') { if (/^VEVENT$/i.test(p.v.trim())) { e = {}; deep = 0; } else if (e) deep++; continue; }
    if (n === 'END') { if (/^VEVENT$/i.test(p.v.trim()) && e) { const x = event(e, zone, url); if (x) events.push(x); e = null; } else if (e) deep--; continue; }
    if (!e) { if (n === 'X-WR-CALNAME') name = str(unIcs(p.v), 200); if (n === 'X-WR-CALDESC') about = long(unIcs(p.v), 1000); if (n === 'X-WR-TIMEZONE') zone = zoneName(p.v.trim()); continue; }
    if (!deep) { if (n === 'EXDATE') (e.EXDATE ??= []).push(...p.v.split(',').map((v) => ({ v, par: p.par }))); else e[n] ??= p; }
  }
  const moved = new Map(); for (const x of events) if (x.instead) moved.set(x.uid, [...(moved.get(x.uid) ?? []), x.instead]); for (const x of events) if (x.rule && moved.has(x.uid)) x.skip.push(...moved.get(x.uid));
  const seen = new Set(); return { ...NONE, format: 'iCal', kind: 'Calendar', title: name, description: about, link: null, events: events.filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at ?? 0) - (b.at ?? 0))).slice(-most) };
}
function event(e, zone, base) {
  const a = stamp(e.DTSTART, zone); if (!a) return null; const b = stamp(e.DTEND, zone); const text = plain(unIcs(e.DESCRIPTION?.v ?? '')); const title = line(unIcs(e.SUMMARY?.v ?? '')) ?? 'Event'; const allDay = a.at === null; const until = allDay ? (b ? addTo(b.day, -1, 'day') : e.DURATION ? addTo(a.day, Math.max(0, Math.round(lasts(e.DURATION.v) / 864e5) - 1), 'day') : a.day) : null; const end = allDay ? null : b?.at ?? (e.DURATION ? a.at + lasts(e.DURATION.v) : null); const instead = stamp(e['RECURRENCE-ID'], zone)?.day ?? null; const uid = asIs(e.UID?.v, 300) ?? shortId(`${title}|${a.day}`); const rule = asIs(e.RRULE?.v.toUpperCase(), 300);
  return { id: instead ? `${uid}#${instead}` : uid, uid, instead, title, at: a.at, end: end !== null && end >= (a.at ?? 0) ? end : null, day: a.day, endDay: allDay ? (until < a.day ? a.day : until) : end ? toDay(end) : a.day, allDay, place: line(unIcs(e.LOCATION?.v ?? ''), 300), url: link(e.URL?.v, base) ?? https(/https:\/\/[^\s"<>)]+/.exec(text ?? '')?.[0]), text, tags: (e.CATEGORIES?.v ?? '').split(/(?<!\\),/).map((c) => line(unIcs(c), 60)).filter(Boolean).slice(0, 8), canceled: /^CANCELL?ED$/i.test(e.STATUS?.v.trim() ?? '') || /^\W*cancell?ed\b/i.test(title), zone: zoneName(e.DTSTART.par.TZID) ?? zone, rule: rule && /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)\b/.test(rule) ? rule : null, skip: (e.EXDATE ?? []).map((x) => stamp(x, zone)?.day).filter(Boolean) };
}
/** Repeats become single dates. Each keeps its id with the day after it, so it is saved once. */
export function eventDates(events, from, to, most = 400) {
  const out = []; for (const x of events) { if (!x.rule) { if (x.endDay >= from && x.day <= to) out.push(x); continue; } const skip = new Set(x.skip); const long1 = x.end ? x.end - x.at : 0; const clockTime = x.at === null ? null : x.at - fromDay(x.day, 0); for (const d of repeatDays(x.rule, x.day, from, to).slice(0, 120)) { if (skip.has(d)) continue; const at = clockTime === null ? null : hour(d, x.at); out.push({ ...x, id: `${x.id}#${d}`, day: d, endDay: x.at === null ? addTo(d, Math.round((fromDay(x.endDay, 12) - fromDay(x.day, 12)) / 864e5), 'day') : d, at, end: at && long1 ? at + long1 : null, rule: null }); } }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at ?? 0) - (b.at ?? 0))).slice(0, most);
}
const hour = (d, at) => { const t = new Date(at); const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x, t.getHours(), t.getMinutes()).getTime(); };

/** Reads the text of any feed, or null when it isn't one. */
export function tryFeed(text, { url = null, most = 200 } = {}) { const t = String(text ?? '').replace(/^\uFEFF/, '').trimStart(); if (/^BEGIN:VCALENDAR/i.test(t)) return calendarFile(t, url, Math.max(most, 600)); if (t[0] === '{') return jsonFeed(t, url, most); return /<(rss|feed|rdf:rdf|channel)[\s>]/i.test(t.slice(0, 3000)) && !/^<!doctype html|^<html/i.test(t) ? xmlFeed(t, url, most) : null; }
export function parseFeed(text, o) { const f = tryFeed(text, o); if (!f) throw new NoAnswer('none', 'That address is not a feed or a calendar.'); return f; }
export function feedLinks(html, base) { const out = []; const page = String(html ?? '').slice(0, 600000); for (const m of page.slice(0, page.lastIndexOf('>') + 1).matchAll(/<link\b[^>]*>/gi)) { const a = Object.fromEntries([...m[0].matchAll(/(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((x) => [x[1].toLowerCase(), unescape(x[2] ?? x[3] ?? x[4])])); if (!/\balternate\b/i.test(a.rel ?? '') || !/rss|atom|feed\+json|calendar/i.test(a.type ?? '') || /comments/i.test(a.title ?? '')) continue; const url = link(a.href, base); if (url && !out.some((o) => o.url === url)) out.push({ url, title: line(a.title, 120), type: a.type }); } return out; }
/** webcal: and feed: addresses are https ones with another name. */
export const feedAddress = (v) => { const t = String(v ?? '').trim().replace(/^(webcals?|feed):(\/\/)?(?=https?:)/i, '').replace(/^(webcals?|feed|http):\/\//i, 'https://'); return https(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? `https://${t}` : t); };
export async function readFeed(net, saying, address, { service = 'feeds', most = 200 } = {}) {
  const url = feedAddress(address); if (!url) throw new NoAnswer('none', 'That is not a web address.'); const text = await net.text(service, saying, url); const f = tryFeed(text, { url, most }); if (f) return { ...f, url };
  const next = feedLinks(text, url)[0]; if (!next || next.url === url) throw new NoAnswer('none', 'No feed or calendar was found at that address.'); return { ...parseFeed(await net.text(service, saying, next.url), { url: next.url, most }), url: next.url };
}

/* ---- Into the lists ---- */
const safe = (f) => { try { return f(); } catch (e) { if (e instanceof Problem) return null; throw e; } }; // One odd row never loses the rest.
export const isFollowed = (s, url) => { const u = feedAddress(url); return u ? s.where('Feeds', (f) => feedAddress(f.FeedURL) === u)[0] ?? null : null; };
export function keepPosts(s, w, feed, parsed, { type = 'Article', most = null, extra = null } = {}) {
  const src = s.get('Sources', feed.SourceID); const scope = feed.FetchScope ?? src?.FetchScope; const n = most ?? (scope === 'Latest few' ? Math.min(100, feed.FetchLatestCount ?? 10) : 40); const have = new Map(s.where('Posts', { FeedID: feed.ID }, { trashed: true }).map((p) => [p.ExternalID, p])); const firstTime = !have.size; const now = clock.now(); const fresh = []; const seen = new Set();
  for (const i of parsed.items.slice(0, n)) {
    const id = i.id.slice(0, 500); if (seen.has(id)) continue; seen.add(id); const old = have.get(id); const at = Math.min(i.at ?? old?.PublishedAt ?? now, now);
    const set = { FeedID: feed.ID, ExternalID: id, Name: i.title, Summary: i.summary, PostURL: i.url, AuthorName: i.author, PublishedAt: at, ImageURL: i.image, OrganizationID: src?.OrganizationID ?? old?.OrganizationID ?? null, PostType: old?.PostType ?? type, EditedAt: i.updated && i.updated > at + 6e4 ? i.updated : null, ...(extra?.(i) ?? {}) };
    // Everything already in the feed on the first day is not news: only the newest few start unread.
    const row = safe(() => w.put('Posts', old?.Key ?? `feed:${feed.Key}:${shortId(id)}`, set, { first: firstTime && fresh.length >= 10 ? { ReadAt: now } : {} })); if (!row) continue; if (!old) fresh.push(row);
    if (i.text && i.text !== i.summary) safe(() => w.put('PostBodies', s.one('PostBodies', { PostID: row.ID })?.Key ?? `${row.Key}:text`, { PostID: row.ID, Content: i.text }));
  }
  const old = now - (feed.KeepUnreadDays ?? 90) * 864e5; const gone = new Set(s.where('Posts', (p) => p.FeedID === feed.ID && p.Key.startsWith('feed:') && p.PublishedAt < old && !seen.has(p.ExternalID) && !p.ReadAt && !p.OpenedAt && !p.SavedAt && !p.KeepUnread && !p.WorkID && !p.EventID, { trashed: true }).map((p) => p.ID)); if (gone.size) { w.sweep('PostBodies', (b) => gone.has(b.PostID)); w.sweep('Posts', (p) => gone.has(p.ID)); }
  return { fresh, count: seen.size };
}
export function keepEvents(s, w, prefix, parsed, { set = {}, days = 180, most = 300 } = {}) {
  const from = asDay(clock.now()); const mine = new Set(); const fresh = []; const list = eventDates(parsed.events ?? [], addTo(from, -1, 'day'), addTo(from, days, 'day'), most);
  for (const x of list) { const key = `${prefix}:${shortId(x.id)}`; mine.add(key); const old = s.byKey('Events', key); const row = safe(() => w.put('Events', key, { EventType: 'Other', Name: x.title, StartTime: x.at, EndTime: x.end, EventDate: x.day, IsTimeSet: x.at === null ? 0 : 1, Status: x.canceled ? 'Canceled' : 'Scheduled', PlaceName: x.place, Description: x.text, InfoURL: x.url, TimeZone: x.zone, ...(old && x.at && old.StartTime && old.StartTime !== x.at ? { OriginalStartTime: old.OriginalStartTime ?? old.StartTime } : {}), ...(typeof set === 'function' ? set(x) : set) })); if (row && !old) fresh.push(row); }
  // A date that left the calendar goes, unless it is over or someone made a plan around it.
  const planned = new Set([...s.all('PersonEvents'), ...s.where('CalendarEvents', (c) => c.EventID)].map((p) => p.EventID)); if (list.length < most) w.sweep('Events', (e) => e.Key.startsWith(`${prefix}:`) && (e.EventDate ?? asDay(e.StartTime)) >= from && !planned.has(e.ID), mine); return { fresh, count: list.length };
}
export function keepCalendar(s, w, cal, parsed, { days = 400, most = 600 } = {}) {
  const from = asDay(clock.now()); const mine = new Set(); const prefix = `ics:${cal.Key}:`; const have = new Map(s.where('CalendarEvents', (e) => e.CalendarID === cal.ID && e.ExternalID, { trashed: true }).map((e) => [e.ExternalID, e])); const plainRule = (x) => x.rule && !x.skip.length; const list = [...(parsed.events ?? []).filter(plainRule), ...eventDates((parsed.events ?? []).filter((x) => !plainRule(x)), addTo(from, -30, 'day'), addTo(from, days, 'day'), most)].slice(0, most);
  for (const x of list) { const id = x.id.slice(0, 300); const old = have.get(id); const key = old?.Key ?? `${prefix}${shortId(x.id)}`; mine.add(key); safe(() => w.put('CalendarEvents', key, { CalendarID: cal.ID, Title: x.title, StartAt: x.at ?? noonUTC(x.day), EndAt: x.allDay ? (x.endDay > x.day ? noonUTC(x.endDay) : null) : x.end, IsAllDay: x.allDay ? 1 : 0, LocationText: x.place, Description: x.text, RecurrenceRule: x.rule ?? null, Status: x.canceled ? 'Canceled' : 'Confirmed', ExternalID: id, InfoURL: x.url }, { first: { EventKind: 'Other', TimeZone: x.zone, LifeArea: cal.LifeArea ?? null, ...(cal.CountsAsBusy ? {} : { ShowAs: 'Free' }) } })); }
  if (list.length < most) w.sweep('CalendarEvents', (e) => e.CalendarID === cal.ID && e.Key.startsWith(prefix) && (e.RecurrenceRule || asDay(e.StartAt) >= from), mine); return list.length;
}
export function keepHealth(s, w, feed, why = null) { const now = clock.now(); const old = s.one('FeedHealth', { FeedID: feed.ID }); safe(() => w.put('FeedHealth', old?.Key ?? `health:${feed.Key}`, why ? { FeedID: feed.ID, Health: (old?.FailuresInRow ?? 0) >= 2 ? 'Broken' : old?.Health ?? 'Not checked', LastFetchedAt: now, FailuresInRow: (old?.FailuresInRow ?? 0) + 1, LastError: str(why, 200) } : { FeedID: feed.ID, Health: 'Fine', LastFetchedAt: now, LastSuccessAt: now, FailuresInRow: 0, LastError: null, SuggestedFix: null })); }
export function followRows({ url, name, kind = 'Articles', sourceKind = 'Site', format = 'RSS', site = null, about = null, image = null, more = {}, source = {}, at = 0 }) { return [{ table: 'Sources', set: { Name: name, SourceKind: sourceKind, WebsiteURL: site, Description: about, ImageURL: image, FollowedSinceDate: asDay(clock.now()), ...source } }, { table: 'Feeds', set: { SourceID: `@${at}`, Name: name, FeedType: kind, FeedURL: feedAddress(url), FeedFormat: format, Status: 'Following', FoundBy: 'You pasted it', WebsiteURL: site, ...more } }]; }

/* ---- The checks that run by themselves ---- */
const POST = { Newsletter: 'Newsletter', Videos: 'Video', Social: 'Social post', Forum: 'Forum thread', Photos: 'Photo', Jobs: 'Job', Products: 'Product', Releases: 'Release', 'Service status': 'Status update', Government: 'Official notice', Weather: 'Official notice' };
const isReal = (u) => { const a = feedAddress(u); return !!a && !/(^|\.)example\.(com|org|net)$/.test(new URL(a).hostname); };
export const following = (s, f) => s.where('Feeds', (x) => x.Status === 'Following' && !['Email', 'None', 'Web page', 'API'].includes(x.FeedFormat) && isReal(x.FeedURL) && s.get('Sources', x.SourceID)?.IsOn && f(x)); const subject = (f) => ({ key: f.Key, row: f, label: f.Name });
/** Asks for one followed feed; a feed that fails is remembered as such, so the feed's own page can say it. */
export const getFeed = (saying, opts) => async (net, x, s) => { try { return { feed: await readFeed(net, saying, x.row.FeedURL, opts) }; } catch (e) { if (!['failed', 'none'].includes(e.kind)) throw e; return { why: e.message }; } };
export const feedJobs = [
  { id: 'feed-posts', service: 'feeds', name: 'Feeds you follow', every: 180, atMost: 120, tools: [], needs: (s) => following(s, (f) => !['Podcast', 'Calendar', 'Saved by you', 'Web page'].includes(f.FeedType)).map(subject), missing: () => 'Follow a feed first, and its posts arrive by themselves.', get: getFeed('A feed you follow', { most: 100 }), keep(s, { row: f }, a, w) { keepHealth(s, w, f, a.why); if (a.why) return 0; return keepPosts(s, w, f, a.feed, { type: POST[f.FeedType] ?? 'Article' }).count; } },
  { id: 'feed-events', service: 'feeds', name: 'Event calendars you follow', every: DAY, atMost: 12, tools: [], needs: (s) => following(s, (f) => f.FeedType === 'Calendar' && !s.one('Calendars', { FeedID: f.ID })).map(subject), missing: () => 'Follow a calendar first, and its dates arrive by themselves.', get: getFeed('A calendar you follow'), keep(s, { row: f }, a, w) { keepHealth(s, w, f, a.why); if (a.why) return 0; const src = s.get('Sources', f.SourceID); return keepEvents(s, w, `feed:${f.Key}`, a.feed, { set: { HostOrganizationID: src?.OrganizationID ?? null, HostName: src?.Name ?? f.Name } }).count; } },
  { id: 'feed-calendars', service: 'feeds', name: 'Calendars you subscribe to', every: DAY, atMost: 12, tools: ['K02/bring'], needs: (s) => s.where('Calendars', (c) => isReal(c.SourceURL) && c.CalendarKind === 'Subscribed' && !c.ModuleCode).map(subject), missing: () => 'Add a calendar with its web address first, and its dates arrive by themselves.', get: (net, x) => readFeed(net, 'A calendar you subscribe to', x.row.SourceURL), keep: (s, { row: c }, a, w) => keepCalendar(s, w, c, a) },
];
export function showUnder(id, tools) { const j = feedJobs.find((x) => x.id === id); if (!j) throw new Error(`No feed job called ${id}.`); for (const t of tools) if (!j.tools.includes(t)) j.tools.push(t); }
