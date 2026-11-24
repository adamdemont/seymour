// Favorites in and out of Seymour (R9; modules/saved.md 3.4.2, 3.6). Out: all of them, a
// section's or a tag's, as a browser bookmarks file, Markdown, CSV or JSON, each opening in
// the app it's for. In: a browser's bookmarks file, or a Pocket, Instapaper, Raindrop or
// Omnivore export (or Seymour's own JSON), read from the file alone, each link with its
// title, date, tags and note; and a guess at each link's section, as the main Add guesses.

import { readCsv } from './task-io.js';
import { localDay } from './time.js';

/**
 * @typedef {{ title: string, url?: string | null, section: string, sourceName?: string | null, favoritedAt: number, doneAt?: number | null,
 *   tags?: string | null, why?: string | null }} Favorite
 */

const SECTION_NAMES = /** @type {Record<string, string>} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });
const tagList = (/** @type {Favorite} */ f) => (f.tags ? f.tags.split(', ').filter(Boolean) : []);
const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (/** @type {number} */ ms) => localDay(ms); // the day on this device's calendar, as the person saved it

/**
 * The Netscape bookmarks file every browser imports: a folder per section, each link with
 * the date it was favorited and its tags.
 * @param {Favorite[]} rows @param {string} title
 */
export function bookmarksHtml(rows, title) {
  const bySection = groupBySection(rows);
  const out = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', `<TITLE>${esc(title)}</TITLE>`, `<H1>${esc(title)}</H1>`, '<DL><p>'];
  for (const [section, list] of bySection) {
    out.push(`  <DT><H3>${esc(SECTION_NAMES[section] ?? section)}</H3>`, '  <DL><p>');
    for (const f of list) {
      if (!f.url) continue;
      const tags = tagList(f);
      out.push(`    <DT><A HREF="${esc(f.url)}" ADD_DATE="${Math.floor(f.favoritedAt / 1000)}"${tags.length ? ` TAGS="${esc(tags.join(','))}"` : ''}>${esc(f.title)}</A>`);
      if (f.why) out.push(`    <DD>${esc(f.why)}`);
    }
    out.push('  </DL><p>');
  }
  out.push('</DL><p>');
  return `${out.join('\n')}\n`;
}

/** Markdown: a heading per section, a link a line, tags and why after it. @param {Favorite[]} rows @param {string} title */
export function favoritesMarkdown(rows, title) {
  const out = [`# ${title}`, ''];
  for (const [section, list] of groupBySection(rows)) {
    out.push(`## ${SECTION_NAMES[section] ?? section}`, '');
    for (const f of list) {
      const name = f.title.replace(/([[\]])/g, '\\$1');
      const tags = tagList(f).map((g) => `#${g.replace(/\s+/g, '-')}`).join(' ');
      const bits = [f.sourceName, `favorited ${day(f.favoritedAt)}`, f.doneAt ? `done ${day(f.doneAt)}` : '', tags].filter(Boolean).join(' · ');
      out.push(`- ${f.url ? `[${name}](${f.url})` : name} — ${bits}`);
      if (f.why) out.push(`  > ${f.why}`);
    }
    out.push('');
  }
  return out.join('\n');
}

const CSV_HEAD = ['Title', 'URL', 'Section', 'Source', 'Favorited', 'Done', 'Tags', 'Why I saved it'];
const cell = (/** @type {unknown} */ v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV with a header row, dates as YYYY-MM-DD. @param {Favorite[]} rows */
export function favoritesCsv(rows) {
  const lines = [CSV_HEAD.join(',')];
  for (const f of rows) {
    lines.push([f.title, f.url ?? '', SECTION_NAMES[f.section] ?? f.section, f.sourceName ?? '', day(f.favoritedAt), f.doneAt ? day(f.doneAt) : '', tagList(f).join('; '), f.why ?? ''].map(cell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** JSON Seymour reads back (format "seymour-favorites"). @param {Favorite[]} rows */
export function favoritesJson(rows) {
  return `${JSON.stringify({ format: 'seymour-favorites', version: 1, favorites: rows.map((f) => ({
    title: f.title, url: f.url ?? null, section: f.section, source: f.sourceName ?? null, favoritedAt: new Date(f.favoritedAt).toISOString(),
    doneAt: f.doneAt ? new Date(f.doneAt).toISOString() : null, tags: tagList(f), why: f.why ?? null,
  })) }, null, 2)}\n`;
}

/** The export a format names: its text, file type and extension. @param {'html' | 'md' | 'csv' | 'json'} format @param {Favorite[]} rows @param {string} title */
export function exportFavorites(format, rows, title) {
  if (format === 'html') return { text: bookmarksHtml(rows, title), type: 'text/html', ext: 'html' };
  if (format === 'md') return { text: favoritesMarkdown(rows, title), type: 'text/markdown', ext: 'md' };
  if (format === 'csv') return { text: favoritesCsv(rows), type: 'text/csv', ext: 'csv' };
  return { text: favoritesJson(rows), type: 'application/json', ext: 'json' };
}

/** @param {Favorite[]} rows */
function groupBySection(rows) {
  /** @type {Map<string, Favorite[]>} */ const m = new Map();
  for (const f of rows) {
    const list = m.get(f.section) ?? [];
    list.push(f);
    m.set(f.section, list);
  }
  return m;
}

/**
 * @typedef {{ kind: string, quote?: string | null, note?: string | null, atSeconds?: number | null, createdAt: number, itemTitle?: string | null,
 *   url?: string | null, section?: string | null, sourceName?: string | null, link: string }} Moment
 * link: the moment in Seymour, as an absolute address.
 */

const clockOf = (/** @type {number} */ s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/**
 * Notes as Markdown (3.5.2): a heading per thing they're on, with links back to it and to
 * Seymour; each quote as a quote, each note under it, its kind and date.
 * @param {Moment[]} rows
 */
export function notesMarkdown(rows) {
  const out = ['# Notes from Seymour', ''];
  /** @type {Map<string, Moment[]>} */ const on = new Map();
  for (const m of rows) {
    const k = `${m.itemTitle ?? m.sourceName ?? ''}\u0000${m.url ?? ''}`;
    on.set(k, [...(on.get(k) ?? []), m]);
  }
  for (const list of on.values()) {
    const first = list[0];
    out.push(`## ${first.itemTitle ?? first.sourceName ?? 'Notes'}`);
    const about = [first.section ? (SECTION_NAMES[first.section] ?? first.section) : '', first.itemTitle ? first.sourceName : '', first.url ? `[Original](${first.url})` : '',
      `[In Seymour](${first.link.replace(/#.*$/, '').replace(/\?t=\d+$/, '')})`].filter(Boolean).join(' · ');
    out.push(about, '');
    for (const m of list) {
      if (m.quote) out.push(...m.quote.split('\n').map((l) => `> ${l}`));
      if (m.note) out.push(m.note);
      const at = m.atSeconds != null ? ` at [${clockOf(m.atSeconds)}](${m.link})` : '';
      out.push(`— ${m.kind}${at}, ${day(m.createdAt)}`, '');
    }
  }
  return out.join('\n');
}

/** @typedef {{ url: string, title: string, savedAt: number | null, tags: string[], note: string | null, content?: string | null, author?: string | null }} ImportedLink content: the article's text, when the export carries it (Inoreader, Feedbin) */

/** Folders every browser has, which aren't tags. */
const ROOT_FOLDERS = new Set(['bookmarks bar', 'bookmarks toolbar', 'bookmarks menu', 'other bookmarks', 'mobile bookmarks', 'favorites bar', 'favorites', 'bookmarks', 'imported',
  'articles', 'events', 'forums', 'social', 'podcasts', 'videos', 'unread', 'archive', 'starred', 'unsorted']);
const unescape = (/** @type {string} */ s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
const isLink = (/** @type {string} */ u) => /^https?:\/\//i.test(u);
/** A date from seconds, milliseconds or text. @param {unknown} v */
function dateOf(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n < 1e11 ? n * 1000 : n;
  const d = Date.parse(String(v));
  return Number.isFinite(d) ? d : null;
}
const tagsIn = (/** @type {string | null | undefined} */ s, /** @type {RegExp} */ sep) => [...new Set((s ?? '').split(sep).map((g) => g.trim().replace(/^#/, '')).filter(Boolean))];

/**
 * A browser's bookmarks file (and Pocket's old HTML export): each link, its date, its TAGS,
 * and the folder it's in as a tag (but not the browser's own folders).
 * @param {string} html @returns {ImportedLink[]}
 */
export function readBookmarksHtml(html) {
  /** @type {ImportedLink[]} */ const out = [];
  /** @type {string[]} */ const folders = [];
  const re = /<H3[^>]*>([\s\S]*?)<\/H3>|<\/DL>|<A\s([^>]*)>([\s\S]*?)<\/A>(?:\s*<DD>([^<]*))?/gi;
  let pending = /** @type {string | null} */ (null);
  for (const m of html.matchAll(re)) {
    if (m[1] != null) { pending = unescape(m[1]); continue; }
    if (m[0].toUpperCase() === '</DL>') { folders.pop(); continue; }
    if (pending != null) { folders.push(pending); pending = null; }
    const attrs = m[2];
    const attr = (/** @type {string} */ name) => new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(attrs)?.[1] ?? null;
    const url = unescape(attr('HREF') ?? '');
    if (!isLink(url)) continue;
    const folder = folders.at(-1);
    const tags = tagsIn(unescape(attr('TAGS') ?? ''), /,/);
    if (folder && !ROOT_FOLDERS.has(folder.toLowerCase()) && !tags.includes(folder)) tags.push(folder);
    out.push({ url, title: unescape(m[3].replace(/<[^>]+>/g, '')) || url, savedAt: dateOf(attr('ADD_DATE') ?? attr('time_added')), tags, note: m[4] ? unescape(m[4]) || null : null });
  }
  return out;
}

/** CSV rows as objects by lowercased header. @param {string} text */
function csvObjects(text) {
  const [head, ...rows] = readCsv(text);
  const names = (head ?? []).map((h) => h.trim().toLowerCase());
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ''])));
}

/**
 * Which app an export file came from, and its links. Pocket (CSV: title, url, time_added,
 * tags with |), Instapaper (CSV: URL, Title, Selection, Folder, Timestamp, Tags), Raindrop
 * (CSV: title, note, excerpt, url, folder, tags, created), Omnivore (JSON: labels,
 * savedAt), Seymour's own JSON, a browser's bookmarks file, or any CSV with a URL column.
 * @param {string} text @returns {{ app: 'bookmarks' | 'pocket' | 'instapaper' | 'raindrop' | 'omnivore' | 'seymour' | 'csv', links: ImportedLink[] } | null}
 */
export function readSavedExport(text) {
  const t = text.replace(/^\uFEFF/, '').trim();
  if (/^<!DOCTYPE NETSCAPE-Bookmark-file/i.test(t) || /<DT>\s*<A\s/i.test(t) || /<a\s[^>]*time_added=/i.test(t)) return { app: /time_added=/i.test(t) ? 'pocket' : 'bookmarks', links: readBookmarksHtml(t) };
  if (t.startsWith('{') || t.startsWith('[')) {
    let data;
    try { data = JSON.parse(t); } catch { return null; }
    if (data?.format === 'seymour-favorites') {
      return { app: 'seymour', links: (data.favorites ?? []).filter((/** @type {any} */ f) => isLink(f.url ?? '')).map((/** @type {any} */ f) => ({ url: f.url, title: f.title || f.url, savedAt: dateOf(f.favoritedAt), tags: Array.isArray(f.tags) ? f.tags : [], note: f.why ?? null })) };
    }
    const list = Array.isArray(data) ? data : null;
    if (list && list.some((x) => x && typeof x === 'object' && 'url' in x)) {
      return { app: 'omnivore', links: list.filter((x) => isLink(x?.url ?? '')).map((x) => ({ url: x.url, title: x.title || x.url, savedAt: dateOf(x.savedAt ?? x.createdAt),
        tags: (x.labels ?? []).map((/** @type {any} */ l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean), note: x.note ?? null })) };
    }
    return null;
  }
  const rows = csvObjects(t);
  const has = (/** @type {string} */ c) => rows.length > 0 && c in rows[0];
  if (!rows.length) return null;
  if (has('time_added')) return { app: 'pocket', links: rows.filter((r) => isLink(r.url)).map((r) => ({ url: r.url, title: r.title || r.url, savedAt: dateOf(r.time_added), tags: tagsIn(r.tags, /\|/), note: null })) };
  if (has('selection') && has('folder') && has('timestamp')) {
    return { app: 'instapaper', links: rows.filter((r) => isLink(r.url)).map((r) => {
      const tags = tagsIn((r.tags ?? '').replace(/^\[|\]$/g, '').replace(/"/g, ''), /,/);
      if (r.folder && !ROOT_FOLDERS.has(r.folder.toLowerCase()) && !tags.includes(r.folder)) tags.push(r.folder);
      return { url: r.url, title: r.title || r.url, savedAt: dateOf(r.timestamp), tags, note: r.selection || null };
    }) };
  }
  if (has('excerpt') && has('folder') && has('created')) {
    return { app: 'raindrop', links: rows.filter((r) => isLink(r.url)).map((r) => {
      const tags = tagsIn(r.tags, /,/);
      if (r.folder && !ROOT_FOLDERS.has(r.folder.toLowerCase()) && !tags.includes(r.folder)) tags.push(r.folder);
      return { url: r.url, title: r.title || r.url, savedAt: dateOf(r.created), tags, note: r.note || null };
    }) };
  }
  const col = ['url', 'link', 'address', 'href'].find(has);
  if (!col) return null;
  return { app: 'csv', links: rows.filter((r) => isLink(r[col])).map((r) => ({ url: r[col], title: r.title || r.name || r[col], savedAt: dateOf(r.created ?? r.date ?? r.added ?? r.favorited),
    tags: tagsIn(r.tags, /[,;|]/), note: r.note || r['why i saved it'] || null })) };
}

/**
 * Which section a link belongs in, from the link alone, as the main Add would put it: a
 * video's page, a thread, a post on an open network; anything else an article.
 * @param {string} address
 * @returns {{ section: 'videos', platform: string, id: string } | { section: 'forums' } | { section: 'social', network: string, account: string } | { section: 'articles' }}
 */
export function guessSection(address) {
  let u;
  try { u = new URL(address); } catch { return { section: 'articles' }; }
  const host = u.hostname.replace(/^(www|m|mobile)\./, '');
  const path = u.pathname;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = u.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(path)?.[1];
    if (id) return { section: 'videos', platform: 'YouTube', id };
  }
  if (host === 'youtu.be' && /^\/[\w-]{11}/.test(path)) return { section: 'videos', platform: 'YouTube', id: path.slice(1, 12) };
  if (host === 'vimeo.com' && /^\/\d+/.test(path)) return { section: 'videos', platform: 'Vimeo', id: /^\/(\d+)/.exec(path)?.[1] ?? '' };
  if (host === 'news.ycombinator.com' && path === '/item' && u.searchParams.get('id')) return { section: 'forums' };
  if (host === 'lobste.rs' && /^\/s\/\w+/.test(path)) return { section: 'forums' };
  if (/\/t\/[^/]+\/\d+/.test(path)) return { section: 'forums' }; // Discourse
  if (/^\/questions\/\d+/.test(path) && /(stackoverflow\.com|stackexchange\.com|superuser\.com|serverfault\.com|askubuntu\.com)$/.test(host)) return { section: 'forums' };
  if (host === 'bsky.app') {
    const m = /^\/profile\/([^/]+)\/post\/\w+/.exec(path);
    if (m) return { section: 'social', network: 'Bluesky', account: `@${m[1]}` };
  }
  const masto = /^\/@([\w.-]+)(?:@([\w.-]+))?\/(\d{6,})\/?$/.exec(path);
  if (masto) return { section: 'social', network: 'Mastodon', account: `@${masto[1]}@${masto[2] ?? u.hostname}` };
  return { section: 'articles' };
}
