// Saved articles from read-later apps (8.1.2): the export files of Pocket (its CSV, and the
// older HTML page), Instapaper (CSV) and Omnivore (a ZIP of JSON files, or one of them),
// read on the device into one list. Nothing here touches the library; saved-import.js
// adds what's read.

/**
 * @typedef {{ url: string, title: string, savedAt: number | null, read: boolean, starred: boolean, tags: string[], author: string | null, summary: string | null }} SavedArticle
 * @typedef {{ app: 'Pocket' | 'Instapaper' | 'Omnivore', articles: SavedArticle[] }} SavedFile
 */

const MAX = 100_000;

/** RFC 4180 CSV: quoted fields, doubled quotes, line breaks inside quotes. Rows of strings. */
export function csvRows(/** @type {string} */ text) {
  /** @type {string[][]} */ const rows = [];
  let row = /** @type {string[]} */ ([]);
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i += 1; } else quoted = false; } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
      if (rows.length > MAX) break;
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const httpUrl = (/** @type {unknown} */ u) => {
  if (typeof u !== 'string') return null;
  try { const url = new URL(u.trim()); return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null; } catch { return null; }
};
const when = (/** @type {unknown} */ v) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n < 1e11 ? n * 1000 : n; // seconds, or already milliseconds
  const ms = Date.parse(String(v));
  return Number.isFinite(ms) ? ms : null;
};
const words = (/** @type {unknown} */ s, max = 500) => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim().slice(0, max) : null);
const tagList = (/** @type {unknown[]} */ list) => [...new Set(list.map((x) => words(typeof x === 'object' && x ? /** @type {any} */ (x).name : x, 60)).filter((x) => x !== null))].slice(0, 20);
const article = (/** @type {{ url: string | null, title?: string | null, savedAt?: number | null, read?: boolean, starred?: boolean, tags?: string[], author?: string | null, summary?: string | null }} */ a) => (a.url
  ? /** @type {SavedArticle} */ ({ title: words(a.title) ?? a.url, savedAt: a.savedAt ?? null, read: !!a.read, starred: !!a.starred, tags: a.tags ?? [], author: a.author ?? null, summary: a.summary ?? null, url: a.url })
  : null);

/** Rows with a header, as objects keyed by the header's names in lowercase. */
function byHeader(/** @type {string[][]} */ rows) {
  const [head, ...rest] = rows;
  const names = (head ?? []).map((h) => h.trim().toLowerCase());
  return rest.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ''])));
}

/** Pocket's CSV (2025): title, url, time_added, cursor, tags (a|b), status (unread or archive). */
function pocketCsv(/** @type {Record<string, string>[]} */ rows) {
  return rows.map((r) => article({ url: httpUrl(r.url), title: r.title, savedAt: when(r.time_added), read: /archive/i.test(r.status ?? ''), tags: tagList((r.tags ?? '').split('|')) }));
}

/** Instapaper's CSV: URL, Title, Selection, Folder (Unread, Archive, Starred or yours), Timestamp, and Tags in newer ones. */
function instapaperCsv(/** @type {Record<string, string>[]} */ rows) {
  return rows.map((r) => {
    const folder = (r.folder ?? '').trim();
    /** @type {unknown[]} */ let tags = [];
    try { const t = JSON.parse(r.tags || '[]'); tags = Array.isArray(t) ? t : []; } catch { tags = String(r.tags ?? '').split(','); }
    if (folder && !/^(unread|archive|starred)$/i.test(folder)) tags.push(folder);
    return article({ url: httpUrl(r.url), title: r.title, savedAt: when(r.timestamp), read: /^archive$/i.test(folder), starred: /^starred$/i.test(folder), tags: tagList(tags), summary: words(r.selection, 2000) });
  });
}

/** Pocket's older export, an HTML page: Unread, then Read Archive, each a list of links. */
function pocketHtml(/** @type {string} */ html) {
  /** @type {(SavedArticle | null)[]} */ const out = [];
  let read = false;
  for (const m of html.matchAll(/<h1[^>]*>([^<]*)<\/h1>|<a\s+([^>]*)>([^<]*)<\/a>/gi)) {
    if (m[1] != null) { read = /archive/i.test(m[1]); continue; }
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1].toLowerCase(), a[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"')]));
    out.push(article({ url: httpUrl(attrs.href), title: m[3].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), savedAt: when(attrs.time_added), read, tags: tagList((attrs.tags ?? '').split(',')) }));
  }
  return out;
}

/** Omnivore's metadata files: arrays of saved pages with their labels and state. */
function omnivoreJson(/** @type {unknown} */ list) {
  if (!Array.isArray(list)) return [];
  return list.map((/** @type {any} */ p) => article({
    url: httpUrl(p?.url ?? p?.originalUrl), title: p?.title, savedAt: when(p?.savedAt ?? p?.createdAt),
    read: p?.state === 'Archived' || !!p?.archivedAt || Number(p?.readingProgress ?? p?.readingProgressPercent) >= 98,
    tags: tagList(Array.isArray(p?.labels) ? p.labels : []), author: words(p?.author, 200), summary: words(p?.description, 2000),
  }));
}

/**
 * A ZIP's files, by name: stored or deflated, read with the browser's own decompressor.
 * @param {Uint8Array} bytes
 * @param {(name: string) => boolean} wanted
 * @returns {Promise<Map<string, Uint8Array>>}
 */
export async function unzip(bytes, wanted) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i -= 1) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a ZIP');
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  /** @type {Map<string, Uint8Array>} */ const out = new Map();
  for (let n = 0; n < count; n += 1) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('damaged ZIP');
    const method = v.getUint16(at + 10, true);
    const size = v.getUint32(at + 20, true);
    const nameLength = v.getUint16(at + 28, true);
    const extra = v.getUint16(at + 30, true);
    const comment = v.getUint16(at + 32, true);
    const local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (!wanted(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, new Uint8Array(await new Response(new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (data.slice())]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  }
  return out;
}

/**
 * Reads an export file, whichever app it's from; null when it's none of theirs.
 * @param {{ name: string, bytes: Uint8Array }} file
 * @returns {Promise<SavedFile | null>}
 */
export async function readSavedFile({ name, bytes }) {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (zip) {
    const files = await unzip(bytes, (n) => /(^|\/)metadata[^/]*\.json$/i.test(n));
    /** @type {(SavedArticle | null)[]} */ const all = [];
    for (const data of files.values()) { try { all.push(...omnivoreJson(JSON.parse(new TextDecoder().decode(data)))); } catch { /* not one of its files */ } }
    return files.size ? { app: 'Omnivore', articles: clean(all) } : null;
  }
  const text = new TextDecoder().decode(bytes);
  const trimmed = text.replace(/^﻿/, '').trimStart();
  if (trimmed.startsWith('[')) {
    try { const list = omnivoreJson(JSON.parse(trimmed)); return list.length ? { app: 'Omnivore', articles: clean(list) } : null; } catch { return null; }
  }
  if (/^<!DOCTYPE|^<html/i.test(trimmed) || /\.html?$/i.test(name)) {
    const list = pocketHtml(text);
    return list.length ? { app: 'Pocket', articles: clean(list) } : null;
  }
  const rows = csvRows(text);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  if (head.includes('url') && head.includes('time_added')) return { app: 'Pocket', articles: clean(pocketCsv(byHeader(rows))) };
  if (head.includes('url') && head.includes('folder')) return { app: 'Instapaper', articles: clean(instapaperCsv(byHeader(rows))) };
  return null;
}

/** Drops what isn't an article, and the same address twice (the first kept). */
function clean(/** @type {(SavedArticle | null)[]} */ list) {
  const seen = new Set();
  /** @type {SavedArticle[]} */ const out = [];
  for (const a of list) {
    if (!a || seen.has(a.url)) continue;
    seen.add(a.url);
    out.push(a);
    if (out.length >= MAX) break;
  }
  return out;
}
