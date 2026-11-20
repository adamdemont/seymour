// The Journal as Markdown (R12 step 2; modules/journal.md, 14.3): each entry under its day,
// oldest first, with its title, status, tags and what it links to, its text as written.
// And entries read from another app's export (R15 step 4): Day One's JSON, Journey's
// zip, Daylio's CSV, or a folder of Markdown notes (Obsidian's daily notes and the like).
// Read from the files only; photos are counted and come in a later update. Pure.

import { readCsv } from './task-io.js';

/**
 * @typedef {{ title?: string | null, date: string, status: string, body: string, tags?: string[], links?: { name: string | null, url: string }[] }} JournalOut
 */

/** One entry. @param {JournalOut} e */
function entry(e) {
  const out = [`## ${e.date}${e.title?.trim() ? ` · ${e.title.trim()}` : ''}`, ''];
  const facts = [];
  if (e.status === 'Draft') facts.push('Draft');
  if (e.tags?.length) facts.push(e.tags.map((g) => `#${g}`).join(' '));
  if (facts.length) out.push(`*${facts.join(' · ')}*`, '');
  if (e.body.trim()) out.push(e.body.trim(), '');
  if (e.links?.length) out.push('Linked to:', ...e.links.map((l) => `- [${(l.name ?? l.url).replace(/[[\]]/g, '')}](${l.url})`), '');
  return out.join('\n');
}

/**
 * Entries as one Markdown file, oldest day first.
 * @param {JournalOut[]} entries @param {{ title?: string }} [o]
 */
export function journalMarkdown(entries, { title = 'Journal' } = {}) {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return [`# ${title}`, '', ...sorted.map(entry)].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/* ------------------------------------------------------------------ reading another app's export */

/**
 * An entry as another app had it: the day it's about (YYYY-MM-DD where it was written),
 * a title if it had one, its text as Markdown, tags, when it was written, how many photos
 * it had (they come later). other: a note that isn't a daily note, which comes in only if
 * asked; moodOnly: a Daylio entry with a mood and no words.
 * @typedef {{ date: string, title: string | null, body: string, tags: string[], at: number | null, photos: number, other?: boolean, moodOnly?: boolean }} JournalIn
 * @typedef {'dayone' | 'journey' | 'daylio' | 'markdown'} JournalFrom
 */

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** The day a moment fell on in a time zone (here when it's missing or unknown). @param {number} ms @param {string | null | undefined} zone */
export function dayIn(ms, zone) {
  if (zone) {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch { /* not a zone this browser knows */ }
  }
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
/** Text an app kept as HTML (Journey's, Daylio's newer notes), as Markdown: paragraphs, breaks, bold, italics, links, lists, headings. @param {string} html */
export function htmlToMarkdown(html) {
  let s = String(html ?? '');
  if (!/<[a-z][^>]*>/i.test(s)) return s.replace(/&(#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : ENTITIES[e.toLowerCase()] ?? m)).trim();
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${'#'.repeat(+n)} ${t.trim()}\n\n`)
    .replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/li>/gi, '')
    .replace(/<\/(p|div|ul|ol|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return s.replace(/&(#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : ENTITIES[e.toLowerCase()] ?? m))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** A title from a first line that's a heading (# Like this), and the text after it. @param {string} text */
function headed(text) {
  const m = /^#{1,3}\s+(.+?)\s*\n+([\s\S]*)$/.exec(text.trim()) ?? /^#{1,3}\s+(.+?)\s*$/.exec(text.trim());
  return m ? { title: m[1].trim(), body: (m[2] ?? '').trim() } : { title: null, body: text.trim() };
}

/**
 * Day One's JSON export (a zip of each journal's .json and its media): each entry's text
 * (Markdown; a first-line heading as its title), the day in the time zone it was written
 * in, its tags, its place; starred ones tagged Starred; with more than one journal, each
 * entry tagged with its journal's name. Day One's photo references are taken out of the
 * text and counted.
 * @param {any} data @param {string | null} journal its name, when the zip has more than one
 */
function fromDayOne(data, journal) {
  return /** @type {any[]} */ (data.entries ?? []).map((e) => {
    const at = Date.parse(e.creationDate);
    const text = String(e.text ?? '').replace(/!\[[^\]]*\]\(dayone-moment:\/\/[^)]*\)[ \t]*/g, '').replace(/[ \t]+\n/g, '\n').replace(/\\([.!\-()[\]#*+_>])/g, '$1');
    const { title, body } = headed(text);
    const place = [e.location?.placeName, e.location?.localityName].filter(Boolean).join(', ');
    const tags = [...(e.tags ?? []).map(String), ...(e.starred ? ['Starred'] : []), ...(journal ? [journal] : [])];
    return { date: dayIn(Number.isFinite(at) ? at : Date.now(), e.timeZone), title, body: place ? `${body}\n\n*${place}*`.trim() : body, tags: [...new Set(tags)],
      at: Number.isFinite(at) ? at : null, photos: (e.photos ?? []).length + (e.videos ?? []).length };
  }).filter((e) => e.body || e.title);
}

/** One of Journey's entries (one JSON file each in its zip): HTML or Markdown text, the day in its time zone, its tags, its place. @param {any} e */
function fromJourney(e) {
  const at = Number(e.date_journal);
  const text = String(e.text ?? '');
  const md = e.type === 'markdown' ? text.trim() : htmlToMarkdown(text);
  const { title, body } = headed(md);
  const place = String(e.address ?? '').trim();
  return { date: dayIn(Number.isFinite(at) ? at : Date.now(), e.timezone), title: title ?? (String(e.title ?? '').trim() || null), body: place ? `${body}\n\n*${place}*`.trim() : body,
    tags: (e.tags ?? []).map(String).filter(Boolean), at: Number.isFinite(at) ? at : null, photos: (e.photos ?? []).length };
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/**
 * Daylio's CSV (More → Export entries → CSV): full_date (or year and date), time, mood,
 * activities (apart by " | ") and the note with its title. Each entry's mood opens its
 * text; its activities are its tags. An entry with a mood and no words is marked so.
 * @param {string[][]} rows
 */
function fromDaylio(rows) {
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (/** @type {string} */ n) => head.indexOf(n);
  /** @type {JournalIn[]} */ const out = [];
  for (const r of rows.slice(1)) {
    const cell = (/** @type {string} */ n) => (col(n) >= 0 ? (r[col(n)] ?? '').trim() : '');
    let date = cell('full_date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const m = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(cell('date'));
      const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
      if (!m || mo < 0 || !/^\d{4}$/.test(cell('year'))) continue;
      date = `${cell('year')}-${pad(mo + 1)}-${pad(+m[2])}`;
    }
    const t = /^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/.exec(cell('time'));
    const [y, mo, d] = date.split('-').map(Number);
    const hour = t ? (+t[1] % (t[3] ? 12 : 24)) + (t[3] && /p/i.test(t[3]) ? 12 : 0) : 12;
    const note = htmlToMarkdown(cell('note'));
    const mood = cell('mood');
    out.push({ date, title: htmlToMarkdown(cell('note_title')) || null, body: [mood ? `Mood: ${mood}` : '', note].filter(Boolean).join('\n\n'),
      tags: cell('activities').split(/\s*\|\s*/).filter(Boolean), at: new Date(y, mo - 1, d, hour, t ? +t[2] : 0).getTime(), photos: 0, moodOnly: !note && !cell('note_title') });
  }
  return out;
}

/** Front matter (--- … ---) at the top of a note: its fields, simply read, and the text after it. @param {string} text */
function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { fields: /** @type {Record<string, string | string[]>} */ ({}), body: text };
  /** @type {Record<string, string | string[]>} */ const fields = {};
  let list = /** @type {string | null} */ (null);
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && list) { fields[list] = [...(/** @type {string[]} */ (fields[list]) ?? []), item[1].trim().replace(/^["']|["']$/g, '')]; continue; }
    const kv = /^([A-Za-z_][\w -]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const k = kv[1].trim().toLowerCase();
    const v = kv[2].trim();
    if (!v) { list = k; fields[k] = []; continue; }
    list = null;
    fields[k] = /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : v.replace(/^["']|["']$/g, '');
  }
  return { fields, body: m[2] };
}

/**
 * A Markdown note from a folder (Obsidian's daily notes, Logseq's journals, any notes): a
 * daily note is one named for its day (2026-11-19.md, 2026_11_19.md, 2026-11-19 Thursday.md)
 * or whose front matter says its date; any other note is marked other, dated by its front
 * matter or the file's own date. Front matter tags join the tags; embedded pictures are
 * counted.
 * @param {string} name @param {string} text @param {number | null} modified
 * @returns {JournalIn | null}
 */
function fromNote(name, text, modified) {
  const base = name.split('/').at(-1)?.replace(/\.(md|markdown)$/i, '') ?? '';
  const { fields, body } = frontMatter(String(text ?? '').replace(/^﻿/, ''));
  const named = /^(\d{4})[-_.](\d{2})[-_.](\d{2})(?:\s*[-–—·,]?\s*(.*))?$/.exec(base);
  const said = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fields.date ?? fields.day ?? ''));
  const made = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fields.created ?? fields.updated ?? ''));
  // A list keeps each tag whole (a tag can have a space in it); a plain value is tags apart by commas or spaces.
  const tags = [fields.tags, fields.tag].flatMap((x) => (Array.isArray(x) ? x : typeof x === 'string' ? x.split(/[,\s]+/) : [])).map((x) => String(x).trim().replace(/^#/, '')).filter(Boolean);
  const photos = (body.match(/!\[\[[^\]]+\.(png|jpe?g|gif|webp|heic)\]\]|!\[[^\]]*\]\([^)]+\.(png|jpe?g|gif|webp|heic)\)/gi) ?? []).length;
  const words = body.trim();
  if (!words) return null;
  const m = named ?? said;
  if (m) {
    const rest = named ? (named[4] ?? '').trim() : '';
    const title = String(fields.title ?? '').trim() || (rest && !/^(mon|tues|wednes|thurs|fri|satur|sun)day$/i.test(rest) ? rest : null);
    return { date: `${m[1]}-${m[2]}-${m[3]}`, title, body: words, tags, at: null, photos };
  }
  const d = made ? `${made[1]}-${made[2]}-${made[3]}` : modified ? dayIn(modified, null) : null;
  if (!d) return null;
  return { date: d, title: String(fields.title ?? '').trim() || base.trim() || null, body: words, tags, at: null, photos, other: true };
}

/** Whether a CSV's header is Daylio's. @param {string[]} head */
const isDaylio = (head) => { const h = head.map((x) => x.trim().toLowerCase()); return h.includes('mood') && h.includes('activities') && (h.includes('full_date') || (h.includes('year') && h.includes('date'))); };

/**
 * Journal entries from another app's files, as its zip holds them or one file alone: Day
 * One's journal JSON, Journey's entries, Daylio's CSV, or Markdown notes. Null when none
 * of them is there.
 * @param {{ name: string, text: string, modified?: number | null }[]} files
 * @returns {{ from: JournalFrom, entries: JournalIn[] } | null}
 */
export function readJournalFiles(files) {
  const useful = files.filter((f) => !/(^|\/)(__MACOSX|\.)/.test(f.name));
  /** @type {{ name: string, data: any }[]} */ const json = [];
  for (const f of useful.filter((x) => /\.json$/i.test(x.name))) { try { json.push({ name: f.name, data: JSON.parse(f.text) }); } catch { /* not JSON */ } }
  const dayOne = json.filter((j) => Array.isArray(j.data?.entries) && (j.data.metadata?.version || j.data.entries.some((/** @type {any} */ e) => e?.creationDate && 'text' in e)));
  if (dayOne.length) {
    const many = dayOne.length > 1;
    return { from: 'dayone', entries: dayOne.flatMap((j) => fromDayOne(j.data, many ? j.name.split('/').at(-1)?.replace(/\.json$/i, '') ?? null : null)) };
  }
  const journey = json.filter((j) => j.data && typeof j.data === 'object' && 'date_journal' in j.data && 'text' in j.data);
  if (journey.length) return { from: 'journey', entries: journey.map((j) => fromJourney(j.data)).filter((e) => e.body || e.title).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)) };
  for (const f of useful.filter((x) => /\.csv$/i.test(x.name))) {
    const rows = readCsv(f.text);
    if (rows.length && isDaylio(rows[0])) return { from: 'daylio', entries: fromDaylio(rows).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)) };
  }
  const notes = useful.filter((x) => /\.(md|markdown)$/i.test(x.name)).map((f) => fromNote(f.name, f.text, f.modified ?? null)).filter((e) => e != null);
  if (notes.length) return { from: 'markdown', entries: /** @type {JournalIn[]} */ (notes).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) };
  return null;
}
