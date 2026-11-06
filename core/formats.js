// Download by type (0.3.13): an item made into a file on the device. An article (and any
// item with text) becomes Word, PDF, a web page, Markdown or plain text; an event a
// calendar file; an episode its audio as published. Loaded only when the Download dialog
// opens. Nothing here uses a library: the item's text, sanitized as it was for the reader
// (security/sanitize.js), is read into a list of blocks (headings, paragraphs, list items,
// quotes, code, images) that each format writes in its own way; Word and PDF are their own
// small writers (core/docx.js, core/pdf.js).
//
// The rules from docs/security.md, "Files Seymour makes": a web page carries its own
// policy refusing every script; a calendar file escapes every value, so a hostile title
// can't add an alarm or a hidden field; file names lose what a file system treats
// specially.

import { sanitizer$ } from './clean.js';
import { t } from './catalog.js';
import { exact } from './time.js';

/** Every format, in the order the dialog lists them, with its file's extension and type. */
export const FORMATS = {
  published: { ext: '', type: '' },
  ics: { ext: 'ics', type: 'text/calendar;charset=utf-8' },
  docx: { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pdf: { ext: 'pdf', type: 'application/pdf' },
  html: { ext: 'html', type: 'text/html;charset=utf-8' },
  md: { ext: 'md', type: 'text/markdown;charset=utf-8' },
  txt: { ext: 'txt', type: 'text/plain;charset=utf-8' },
};
export const DOCUMENTS = ['docx', 'pdf', 'html', 'md', 'txt'];

/**
 * The formats an item downloads as, the likeliest first: its audio as published for an
 * episode, a calendar file for an event, then the documents. An item type can say its own
 * (ItemTypePlug.downloads, core/modules.js).
 * @param {any} item items.one
 * @param {string[] | undefined} [own] the item type's list
 * @param {string | null} [first] the format its type's Default download format setting picks, put first when it's one of them
 */
export function formatsFor(item, own, first = null) {
  const all = [...(item.mediaUrl ? ['published'] : []), ...(item.startTime ? ['ics'] : []), ...DOCUMENTS];
  const list = own ? own.filter((f) => all.includes(f)) : all;
  return first && list.includes(first) ? [first, ...list.filter((f) => f !== first)] : list;
}

/** A file name from a title, with what a file system treats specially taken out (docs/security.md). */
export function fileName(/** @type {string} */ title, /** @type {string} */ ext) {
  const base = String(title ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 100)
    .replace(/[\s.]+$/, '');
  const safe = !base || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? t('download.untitled') : base;
  return ext ? `${safe}.${ext}` : safe;
}

/** The extension of an episode's file, from its type or address. */
export function mediaExt(/** @type {string | null} */ type, /** @type {string | null} */ url) {
  const byType = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/flac': 'flac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm' };
  const known = /** @type {Record<string, string>} */ (byType)[String(type ?? '').split(';')[0].trim().toLowerCase()];
  if (known) return known;
  try { const m = /\.([a-z0-9]{2,5})$/i.exec(new URL(String(url)).pathname); if (m) return m[1].toLowerCase(); } catch { /* no address */ }
  return 'mp3';
}

/* ------------------------------------------------------------------ the item as blocks */

/** @typedef {{ text: string, bold?: boolean, italic?: boolean, code?: boolean, href?: string | null }} Run */
/**
 * @typedef {{ type: 'heading', level: number, runs: Run[] } | { type: 'para', runs: Run[], quote?: boolean }
 *   | { type: 'item', runs: Run[], ordered: boolean, n: number, depth: number, quote?: boolean } | { type: 'code', text: string }
 *   | { type: 'rule' } | { type: 'image', src: string, alt: string }} Block
 */

/** The item's text as the reader shows it, sanitized again, parsed into an inert document. */
export function documentOf(/** @type {any} */ item) {
  const html = item.fullContent ?? item.content ?? item.summary ?? '';
  const clean = sanitizer$().item(html, { base: item.url ?? null, image: (/** @type {string} */ u) => u }).html;
  return new DOMParser().parseFromString(/** @type {any} */ (clean), 'text/html');
}

const BLOCKS = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'address', 'center', 'nav', 'caption']);

/**
 * The blocks of a document's body, in order. Text keeps bold, italic, code and links;
 * an image anywhere is a block of its own; a table's rows are paragraphs, cells joined.
 * @param {Element} root
 * @returns {Block[]}
 */
export function blocksOf(root) {
  /** @type {Block[]} */ const out = [];
  /** @type {Run[] | null} */ let runs = null;
  /** @type {{ bold: boolean, italic: boolean, code: boolean, href: string | null }} */ let style = { bold: false, italic: false, code: false, href: null };
  let quote = false;
  /** @type {{ ordered: boolean, n: number, depth: number } | null} */ let list = null;
  const flush = (/** @type {(r: Run[]) => Block} */ make = (r) => (list ? { type: 'item', runs: r, ...list, quote } : { type: 'para', runs: r, quote })) => {
    if (runs && runs.some((r) => r.text.trim())) out.push(make(tidy(runs)));
    runs = null;
  };
  const add = (/** @type {string} */ text) => {
    if (!text) return;
    runs ??= [];
    const last = runs.at(-1);
    if (last && last.bold === style.bold && last.italic === style.italic && last.code === style.code && last.href === style.href) last.text += text;
    else runs.push({ text, ...style });
  };
  const walk = (/** @type {Node} */ node) => {
    if (node.nodeType === 3) { add(String(node.nodeValue).replace(/\s+/g, ' ')); return; }
    if (node.nodeType !== 1) return;
    const el = /** @type {Element} */ (node);
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') { add('\n'); return; }
    if (tag === 'img') {
      const src = el.getAttribute('src') ?? '';
      if (/^https?:|^data:image\//i.test(src)) { flush(); out.push({ type: 'image', src, alt: el.getAttribute('alt') ?? '' }); }
      return;
    }
    if (tag === 'hr') { flush(); out.push({ type: 'rule' }); return; }
    if (tag === 'pre') { flush(); out.push({ type: 'code', text: (el.textContent ?? '').replace(/\n$/, '') }); return; }
    if (/^h[1-6]$/.test(tag)) {
      flush();
      const was = style; style = { ...style, bold: true };
      el.childNodes.forEach(walk);
      style = was;
      flush((r) => ({ type: 'heading', level: Number(tag[1]), runs: r }));
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      flush();
      const outer = list;
      let n = Number(el.getAttribute('start')) || 1;
      for (const li of el.children) {
        if (li.tagName.toLowerCase() !== 'li') { walk(li); continue; }
        list = { ordered: tag === 'ol', n, depth: (outer?.depth ?? 0) + 1 };
        li.childNodes.forEach(walk);
        flush();
        n += 1;
      }
      list = outer;
      return;
    }
    if (tag === 'blockquote') { flush(); const was = quote; quote = true; el.childNodes.forEach(walk); flush(); quote = was; return; }
    if (tag === 'table') {
      flush();
      for (const tr of el.querySelectorAll('tr')) {
        const cells = [...tr.children].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (cells.length) out.push({ type: 'para', runs: [{ text: cells.join(' | ') }], quote });
      }
      return;
    }
    if (tag === 'li') { flush(); el.childNodes.forEach(walk); flush(); return; }
    if (BLOCKS.has(tag)) { flush(); el.childNodes.forEach(walk); flush(); return; }
    const was = style;
    if (tag === 'b' || tag === 'strong') style = { ...style, bold: true };
    else if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'dfn') style = { ...style, italic: true };
    else if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') style = { ...style, code: true };
    else if (tag === 'a' && /^https?:|^mailto:/i.test(el.getAttribute('href') ?? '')) style = { ...style, href: el.getAttribute('href') };
    el.childNodes.forEach(walk);
    style = was;
  };
  root.childNodes.forEach(walk);
  flush();
  return out;
}

/** Runs with the spaces at a block's edges and around line breaks taken off. */
function tidy(/** @type {Run[]} */ runs) {
  const out = runs.map((r) => ({ ...r, text: r.text.replace(/ *\n */g, '\n') }));
  if (out[0]) out[0].text = out[0].text.replace(/^\s+/, '');
  const last = out.at(-1);
  if (last) last.text = last.text.replace(/\s+$/, '');
  return out.filter((r) => r.text);
}

/** A run list's plain text. */
export const plain = (/** @type {Run[]} */ runs) => runs.map((r) => r.text).join('');

/** What every document says above the text: the title, then the feed, author and date, then the original's address. */
export function headOf(/** @type {any} */ item) {
  const by = [item.feedName, item.author, item.publishedAt ? exact(item.publishedAt) : null].filter(Boolean).join(' · ');
  return { title: String(item.name ?? '') || t('download.untitled'), by, url: item.url ?? null };
}

/* ------------------------------------------------------------------ Markdown and text */

const mdText = (/** @type {string} */ s) => s.replace(/([\\`*_[\]<>#|])/g, '\\$1');
/** An address as a Markdown link takes it: brackets and spaces escaped, so it can't end the link early. */
const mdUrl = (/** @type {string} */ u) => u.replace(/[()<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

function mdRuns(/** @type {Run[]} */ runs) {
  return runs.map((r) => {
    if (r.code) return `\`${r.text.replace(/`/g, '\u02cb')}\``;
    let s = mdText(r.text).replace(/\n/g, '  \n');
    if (r.bold && s.trim()) s = `**${s}**`;
    if (r.italic && s.trim()) s = `*${s}*`;
    if (r.href) s = `[${s}](${mdUrl(r.href)})`;
    return s;
  }).join('');
}

/** Markdown (CommonMark), with the title as the first heading. */
export function toMarkdown(/** @type {any} */ item, /** @type {Block[]} */ blocks) {
  const head = headOf(item);
  const lines = [`# ${mdText(head.title)}`, ''];
  if (head.by) lines.push(`*${mdText(head.by)}*`, '');
  if (head.url) lines.push(`[${mdText(t('download.original'))}](${mdUrl(head.url)})`, '');
  blocks.forEach((b, i) => {
    if (b.type === 'heading') lines.push(`${'#'.repeat(Math.min(6, b.level + 1))} ${mdRuns(b.runs.map((r) => ({ ...r, bold: false }))).replace(/\n/g, ' ')}`, '');
    else if (b.type === 'para') lines.push(`${b.quote ? '> ' : ''}${mdRuns(b.runs).replace(/\n/g, b.quote ? '\n> ' : '\n')}`, '');
    else if (b.type === 'item') lines.push(`${b.quote ? '> ' : ''}${'   '.repeat(b.depth - 1)}${b.ordered ? `${b.n}.` : '-'} ${mdRuns(b.runs).replace(/\n/g, ' ')}`);
    else if (b.type === 'code') lines.push('```', b.text.replace(/^```/gm, '\u02cb\u02cb\u02cb'), '```', '');
    else if (b.type === 'rule') lines.push('---', '');
    else if (b.type === 'image') lines.push(`![${mdText(b.alt)}](${b.src.startsWith('data:') ? '' : mdUrl(b.src)})`, '');
    if (b.type === 'item' && blocks[i + 1]?.type !== 'item') lines.push('');
  });
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

const linked = (/** @type {Run[]} */ runs) => runs.map((r) => (r.href && r.href !== r.text.trim() && !r.href.startsWith('mailto:') ? `${r.text} (${r.href})` : r.text)).join('');

/** Plain text: the title underlined, then each block as a paragraph, links in brackets after their words. */
export function toText(/** @type {any} */ item, /** @type {Block[]} */ blocks) {
  const head = headOf(item);
  const lines = [head.title, '='.repeat(Math.min(72, Math.max(3, head.title.length))), ''];
  if (head.by) lines.push(head.by);
  if (head.url) lines.push(head.url);
  if (head.by || head.url) lines.push('');
  blocks.forEach((b, i) => {
    if (b.type === 'heading') lines.push(plain(b.runs).replace(/\n/g, ' '), '');
    else if (b.type === 'para') lines.push(`${b.quote ? '> ' : ''}${linked(b.runs).replace(/\n/g, b.quote ? '\n> ' : '\n')}`, '');
    else if (b.type === 'item') lines.push(`${'  '.repeat(b.depth - 1)}${b.ordered ? `${b.n}.` : '\u2022'} ${linked(b.runs).replace(/\n/g, ' ')}`);
    else if (b.type === 'code') lines.push(...b.text.split('\n').map((l) => `    ${l}`), '');
    else if (b.type === 'rule') lines.push('* * *', '');
    else if (b.type === 'image') lines.push(`[${b.alt ? t('download.imageOf', { alt: b.alt }) : t('download.image')}]`, '');
    if (b.type === 'item' && blocks[i + 1]?.type !== 'item') lines.push('');
  });
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/* ------------------------------------------------------------------ a web page */

const escapeHtml = (/** @type {string} */ s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** The policy a downloaded page carries: no scripts, frames, forms or outside styles, ever. */
export const PAGE_POLICY = "default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";

/**
 * A web page that stands alone: its own policy refusing every script, no referrer, the
 * images inside it where they could be fetched (so it opens offline), plain styles.
 * @param {any} item
 * @param {Document} doc documentOf(item)
 * @param {Map<string, { blob: Blob }>} images fetched images by address
 */
export async function toWebPage(item, doc, images) {
  const head = headOf(item);
  for (const img of doc.querySelectorAll('img')) {
    img.removeAttribute('srcset');
    img.removeAttribute('loading');
    const got = images.get(img.getAttribute('src') ?? '');
    if (got) img.setAttribute('src', await dataUrl(got.blob));
  }
  for (const s of doc.querySelectorAll('picture source')) s.remove();
  const lang = (document.documentElement.lang || 'en').replace(/[^\w-]/g, '');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${PAGE_POLICY}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Seymour">
<title>${escapeHtml(head.title)}</title>
<style>
body { margin: 0 auto; max-width: 42rem; padding: 2rem 1.25rem 4rem; font: 1.0625rem/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1a2029; background: #fbfcfd; }
h1 { font-size: 1.9rem; line-height: 1.2; margin: 0 0 .5rem; } .by { color: #59616e; margin: 0 0 1.5rem; }
img, video { max-width: 100%; height: auto; } pre { overflow-x: auto; padding: .75rem; background: #f1f3f5; }
blockquote { margin: 1rem 0; padding-left: 1rem; border-left: 3px solid #dce0e5; color: #343b46; } a { color: #247735; }
@media (prefers-color-scheme: dark) { body { color: #d9e2f2; background: #111c31; } .by, blockquote { color: #b7c3d9; } pre { background: #18243c; } a { color: #45a857; } }
</style>
</head>
<body>
<article>
<h1>${escapeHtml(head.title)}</h1>
<p class="by">${escapeHtml(head.by)}${head.url ? `${head.by ? ' · ' : ''}<a href="${escapeHtml(head.url)}" rel="noopener noreferrer">${escapeHtml(t('download.original'))}</a>` : ''}</p>
${doc.body.innerHTML}
</article>
</body>
</html>
`;
}

async function dataUrl(/** @type {Blob} */ blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/png'};base64,${btoa(s)}`;
}

/* ------------------------------------------------------------------ a calendar file */

/** A value escaped as iCalendar's TEXT (RFC 5545 3.3.11): no line can end it early. */
export const icsText = (/** @type {unknown} */ s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');

/** Lines folded at 75 octets, as iCalendar wants, never inside a character. */
export function icsFold(/** @type {string} */ line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const icsDate = (/** @type {number} */ ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDay = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

/**
 * An event as a calendar file (4.1.5's Add to calendar uses the same): its times in UTC,
 * or its days for an all-day event; its repeat rules only as the rule lines they are.
 * @param {any} item items.one, with startTime
 * @param {Block[]} blocks its text, for the description
 */
export function toCalendar(item, blocks, now = Date.now()) {
  const start = Number(item.startTime);
  const allDay = !!item.allDay;
  const end = item.endTime ? Number(item.endTime) : allDay ? start + 86_400_000 : start + 3_600_000;
  const description = blocks.map((b) => (b.type === 'code' ? b.text : 'runs' in b ? linked(b.runs) : '')).filter(Boolean).join('\n\n').slice(0, 8000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seymour//Seymour feed reader//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsText(item.key)}@seymourfeeds.com`,
    `DTSTAMP:${icsDate(now)}`,
    allDay ? `DTSTART;VALUE=DATE:${icsDay(start)}` : `DTSTART:${icsDate(start)}`,
    allDay ? `DTEND;VALUE=DATE:${icsDay(Math.max(end, start + 86_400_000))}` : `DTEND:${icsDate(Math.max(end, start))}`,
    `SUMMARY:${icsText(item.name)}`,
  ];
  if (item.location) lines.push(`LOCATION:${icsText(item.location)}`);
  if (description) lines.push(`DESCRIPTION:${icsText(description)}`);
  if (item.url && /^https?:\/\/[^\s"]+$/i.test(item.url)) lines.push(`URL:${item.url}`);
  for (const rule of String(item.recurrence ?? '').split(/\r?\n/)) if (/^(RRULE|RDATE|EXDATE)[;:][\x20-\x7e]+$/.test(rule) && !/\\|BEGIN|END/i.test(rule.slice(5))) lines.push(rule);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}

/* ------------------------------------------------------------------ images */

/**
 * The images a document holds, fetched: from the item's saved copy first, then through the
 * relay with the image proxy on (so their sites never see this device, as when they show),
 * or straight from their sites where those allow it, then the relay, with it off. An image
 * that can't be fetched is left out (or, in a web page, left at its address).
 * @param {string[]} urls
 * @param {Map<string, Blob>} saved the item's saved images
 * @param {{ device?: string, proxy?: boolean }} [how] device: this device's id, for the relay's allowance
 * @returns {Promise<Map<string, { blob: Blob }>>}
 */
export async function fetchImages(urls, saved, { device = '', proxy = true } = {}) {
  /** @type {Map<string, { blob: Blob }>} */ const out = new Map();
  for (const url of [...new Set(urls)].slice(0, 40)) {
    const kept = saved.get(url);
    if (kept) { out.set(url, { blob: kept }); continue; }
    if (url.startsWith('data:')) continue;
    const blob = (proxy ? null : await imageFrom(url, { mode: 'cors' }).catch(() => null))
      ?? await imageFrom(`/api/fetch?url=${encodeURIComponent(url)}`, { headers: device ? { 'x-seymour-device': device } : {} }, true).catch(() => null);
    if (blob) out.set(url, { blob });
  }
  return out;
}

async function imageFrom(/** @type {string} */ url, /** @type {RequestInit} */ init, relay = false) {
  const r = await fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15_000) });
  const status = relay ? Number(r.headers.get('x-seymour-status') ?? 0) : r.status;
  if (status < 200 || status >= 300) return null;
  const blob = await r.blob();
  if (blob.size > 10 * 1024 * 1024 || !/^image\//.test(blob.type || 'image/')) return null;
  return blob;
}

/**
 * An image drawn onto white and made a JPEG no wider than maxWidth pixels, for Word and
 * PDF (both read JPEG; any format the browser can show goes in).
 * @returns {Promise<{ bytes: Uint8Array, width: number, height: number } | null>}
 */
export async function asJpeg(/** @type {Blob} */ blob, maxWidth = 1600) {
  /** @type {any} */ let source = null;
  let w = 0, h = 0;
  try { source = await createImageBitmap(blob); w = source.width; h = source.height; } catch {
    const url = URL.createObjectURL(blob);
    try { const img = new Image(); img.src = url; await img.decode(); source = img; w = img.naturalWidth; h = img.naturalHeight; } catch { source = null; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  if (!source || !w || !h) return null;
  const scale = Math.min(1, maxWidth / w);
  const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  source.close?.();
  const out = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!out) return null;
  return { bytes: new Uint8Array(await /** @type {Blob} */ (out).arrayBuffer()), width, height };
}

/* ------------------------------------------------------------------ making one */

/**
 * Makes an item into a file in one of the formats (not "published", which is the saved
 * episode itself).
 * @param {string} format
 * @param {any} item items.one
 * @param {{ savedImages?: Map<string, Blob>, device?: string, proxy?: boolean }} [opts] device: this device's id, for the relay's allowance; proxy: the image proxy is on
 * @returns {Promise<{ blob: Blob, name: string }>}
 */
export async function build(format, item, { savedImages = new Map(), device = '', proxy = true } = {}) {
  const f = /** @type {Record<string, { ext: string, type: string }>} */ (FORMATS)[format];
  if (!f || format === 'published') throw new Error(`no format ${format}`);
  const doc = documentOf(item);
  const blocks = blocksOf(doc.body);
  const name = fileName(item.name, f.ext);
  const imageUrls = [...blocks.filter((b) => b.type === 'image').map((b) => /** @type {any} */ (b).src)];
  if (format === 'md') return { blob: new Blob([toMarkdown(item, blocks)], { type: f.type }), name };
  if (format === 'txt') return { blob: new Blob([toText(item, blocks)], { type: f.type }), name };
  if (format === 'ics') return { blob: new Blob([toCalendar(item, blocks)], { type: f.type }), name };
  const images = await fetchImages(imageUrls, savedImages, { device, proxy });
  if (format === 'html') return { blob: new Blob([await toWebPage(item, doc, images)], { type: f.type }), name };
  if (format === 'docx') {
    const { toWord } = await import('./docx.js');
    return { blob: new Blob([/** @type {BlobPart} */ (/** @type {unknown} */ (await toWord(item, blocks, images)))], { type: f.type }), name };
  }
  const { toPdf } = await import('./pdf.js');
  return { blob: new Blob([/** @type {BlobPart} */ (/** @type {unknown} */ (await toPdf(item, blocks, images)))], { type: f.type }), name };
}
