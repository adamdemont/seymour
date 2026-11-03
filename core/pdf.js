// A PDF made on the device (0.3.13), with no library: the item's blocks (core/formats.js)
// laid out on US Letter pages in the PDF's own Helvetica and Courier, which every PDF
// reader has, so nothing is embedded but the images. Text is real text: it can be
// selected, searched and read aloud, and links stay links.
//
// Those built-in fonts cover Western European text (Windows-1252, "WinAnsi"), plus what
// can be spelled with it: an accent dropped (ő is o) or a lookalike (ł is l). A block with
// anything else (Greek, Cyrillic, Chinese, Arabic...) is drawn by the browser, which has
// the device's fonts, and placed as a picture of the text, so nothing shows as boxes.
// Images are JPEGs drawn on the device (formats.js, asJpeg). Streams are compressed with
// the browser's own deflate where it has one.

import { headOf, asJpeg, plain } from './formats.js';

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 64;
const WIDTH = PAGE_W - 2 * MARGIN;
const FOOT = 40;

// Widths of characters 32 to 126 in thousandths of the size: Helvetica, and Helvetica Bold
// (Adobe's font metrics; the slanted faces share them, and every Courier glyph is 600).
const HELVETICA = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278,
  584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584];
const HELVETICA_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333,
  584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
  389, 280, 389, 584];
// WinAnsi's codes 128 to 159, from the characters they stand for.
const HIGH = new Map([[0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89],
  [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96],
  [0x2014, 0x97], [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f]]);
// Widths of the codes above 127 that aren't a letter with an accent (those take their letter's).
const WIDE = new Map([[0x80, 556], [0x82, 222], [0x83, 556], [0x84, 333], [0x85, 1000], [0x86, 556], [0x87, 556], [0x88, 333], [0x89, 1000], [0x8b, 333], [0x8c, 1000],
  [0x91, 222], [0x92, 222], [0x93, 333], [0x94, 333], [0x95, 350], [0x96, 556], [0x97, 1000], [0x98, 333], [0x99, 1000], [0x9b, 333], [0x9c, 944], [0xa0, 278],
  [0xa1, 333], [0xa6, 260], [0xa8, 333], [0xa9, 737], [0xaa, 370], [0xac, 584], [0xad, 333], [0xae, 737], [0xaf, 333], [0xb0, 400], [0xb1, 584], [0xb2, 333],
  [0xb3, 333], [0xb4, 333], [0xb6, 537], [0xb7, 278], [0xb8, 333], [0xb9, 333], [0xba, 365], [0xbc, 834], [0xbd, 834], [0xbe, 834], [0xbf, 611], [0xc6, 1000],
  [0xd7, 584], [0xde, 667], [0xdf, 611], [0xe6, 889], [0xf0, 556], [0xf7, 584], [0xfe, 556]]);
// The letter each accented one is measured as: À to ÿ.
const LIKE = 'AAAAAA CEEEEIIIIDNOOOOO OUUUUY  aaaaaa ceeeeiiiidnooooo ouuuuy y';
// Lookalikes for what WinAnsi lacks, and spaces and joiners that are just spacing.
const LOOKS = new Map([['\u0142', 'l'], ['\u0141', 'L'], ['\u0111', 'd'], ['\u0110', 'D'], ['\u0131', 'i'], ['\u0127', 'h'], ['\u0126', 'H'], ['\u0140', 'l'], ['\u013f', 'L'],
  ['\u0167', 't'], ['\u0166', 'T'], ['\u2010', '-'], ['\u2011', '-'], ['\u2012', '-'], ['\u2212', '-'], ['\u2032', "'"], ['\u2033', '"'], ['\t', ' '], ['\u2028', ' '], ['\u2029', ' ']]);
const SPACE = /[\u2000-\u200a\u202f\u205f\u3000]/;
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff\u00ad]/;

/** A character's WinAnsi code, -1 to leave it out (an invisible joiner), or null if it has none. */
function codeOf(/** @type {string} */ ch) {
  const c = /** @type {number} */ (ch.codePointAt(0));
  if (c >= 32 && c < 127) return c;
  if (c >= 0xa0 && c <= 0xff) return c;
  const high = HIGH.get(c);
  if (high) return high;
  if (SPACE.test(ch)) return 32;
  if (INVISIBLE.test(ch)) return -1;
  return null;
}

/**
 * A string as WinAnsi bytes, spelling what it can't hold with a lookalike or without its
 * accent; null when something still can't be written (the block is drawn instead).
 * @returns {number[] | null}
 */
export function winAnsi(/** @type {string} */ s) {
  /** @type {number[]} */ const out = [];
  for (const ch of s) {
    let c = codeOf(ch);
    if (c === null) {
      const swap = LOOKS.get(ch) ?? ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      const codes = [...swap].map(codeOf);
      if (!swap || codes.some((x) => x === null)) return null;
      for (const x of codes) if (/** @type {number} */ (x) >= 0) out.push(/** @type {number} */ (x));
      continue;
    }
    if (c >= 0) out.push(c);
  }
  return out;
}

/** A WinAnsi code's width, in thousandths of the size. */
function width(/** @type {number} */ c, /** @type {boolean} */ bold, /** @type {boolean} */ mono) {
  if (mono) return 600;
  const table = bold ? HELVETICA_BOLD : HELVETICA;
  if (c >= 32 && c < 127) return table[c - 32];
  if (c >= 0xc0) { const like = LIKE[c - 0xc0]; if (like && like !== ' ') return table[like.charCodeAt(0) - 32]; }
  if (c === 0x8a || c === 0x9a || c === 0x8e || c === 0x9e || c === 0x9f) return table['SsZzY'.charCodeAt([0x8a, 0x9a, 0x8e, 0x9e, 0x9f].indexOf(c)) - 32];
  return WIDE.get(c) ?? 556;
}

const FONT = { regular: 'F1', bold: 'F2', italic: 'F3', boldItalic: 'F4', mono: 'F5' };
const fontOf = (/** @type {{ bold?: boolean, italic?: boolean, code?: boolean }} */ r) => (r.code ? FONT.mono : r.bold && r.italic ? FONT.boldItalic : r.bold ? FONT.bold : r.italic ? FONT.italic : FONT.regular);
const hex = (/** @type {number[]} */ bytes) => bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
const n = (/** @type {number} */ x) => (Math.round(x * 100) / 100).toString();

/** A text string for the document's details: UTF-16, as PDF wants for anything beyond ASCII. */
function textString(/** @type {string} */ s) {
  let out = 'FEFF';
  for (let i = 0; i < s.length; i += 1) out += s.charCodeAt(i).toString(16).padStart(4, '0');
  return `<${out}>`;
}

/* ------------------------------------------------------------------ laying out */

/** @typedef {{ text: string, bytes: number[], font: string, w: number, href: string | null, space: boolean }} Piece */

/**
 * @param {any} item
 * @param {import('./formats.js').Block[]} blocks
 * @param {Map<string, { blob: Blob }>} images
 * @returns {Promise<Uint8Array>}
 */
export async function toPdf(item, blocks, images) {
  const head = headOf(item);
  /** @type {{ ops: string[], links: { rect: number[], href: string }[], images: Set<number> }[]} */ const pages = [];
  /** @type {{ bytes: Uint8Array, width: number, height: number }[]} */ const pictures = [];
  let page = /** @type {any} */ (null);
  let y = 0;
  const newPage = () => { page = { ops: [], links: [], images: new Set() }; pages.push(page); y = PAGE_H - MARGIN; };
  const room = (/** @type {number} */ h) => { if (!page || y - h < MARGIN + FOOT * 0.25) newPage(); };
  newPage();

  /** Lays out runs as lines of pieces no wider than the width; null if they can't be written in the built-in fonts. */
  const lines = (/** @type {import('./formats.js').Run[]} */ runs, /** @type {number} */ size, /** @type {number} */ max) => {
    /** @type {Piece[][]} */ const out = [[]];
    let used = 0;
    for (const r of runs) {
      const font = fontOf(r);
      const bold = font === FONT.bold || font === FONT.boldItalic;
      for (const part of r.text.split(/(\n| +)/)) {
        if (!part) continue;
        if (part === '\n') { out.push([]); used = 0; continue; }
        const bytes = winAnsi(part);
        if (!bytes) return null;
        const w = bytes.reduce((s, c) => s + width(c, bold, font === FONT.mono), 0) * size / 1000;
        const space = /^ +$/.test(part);
        const line = /** @type {Piece[]} */ (out.at(-1));
        if (space) { if (line.length) { line.push({ text: part, bytes, font, w, href: r.href ?? null, space }); used += w; } continue; }
        if (used + w > max && line.length) {
          while (line.length && line.at(-1)?.space) used -= /** @type {Piece} */ (line.pop()).w;
          out.push([]); used = 0;
        }
        // A word wider than a line is broken where it has to be.
        if (w > max) {
          let chunk = [];
          let cw = 0;
          for (const c of bytes) {
            const x = width(c, bold, font === FONT.mono) * size / 1000;
            if (cw + x > max && chunk.length) { /** @type {Piece[]} */ (out.at(-1)).push({ text: '', bytes: chunk, font, w: cw, href: r.href ?? null, space: false }); out.push([]); chunk = []; cw = 0; }
            chunk.push(c); cw += x;
          }
          /** @type {Piece[]} */ (out.at(-1)).push({ text: '', bytes: chunk, font, w: cw, href: r.href ?? null, space: false });
          used = cw;
          continue;
        }
        /** @type {Piece[]} */ (out.at(-1)).push({ text: part, bytes, font, w, href: r.href ?? null, space });
        used += w;
      }
    }
    for (const line of out) while (line.length && line.at(-1)?.space) line.pop();
    return out;
  };

  /** Draws laid-out lines from the current height, starting new pages as needed. */
  const draw = (/** @type {Piece[][]} */ laid, /** @type {{ size: number, lead: number, x: number, color?: string, bar?: boolean }} */ s) => {
    for (const line of laid) {
      room(s.lead);
      y -= s.lead;
      let x = s.x;
      if (s.bar) page.ops.push(`0.75 0.75 0.75 RG 1.5 w ${n(s.x - 10)} ${n(y - 3)} m ${n(s.x - 10)} ${n(y + s.size)} l S`);
      for (const p of line) {
        page.ops.push(`BT ${p.href ? '0.02 0.33 0.75 rg' : s.color ?? '0 0 0 rg'} /${p.font} ${n(s.size)} Tf 1 0 0 1 ${n(x)} ${n(y)} Tm <${hex(p.bytes)}> Tj ET`);
        if (p.href) {
          // Underlined, spaces between its words included; each word is a link.
          page.ops.push(`0.02 0.33 0.75 RG 0.5 w ${n(x)} ${n(y - 1.5)} m ${n(x + p.w)} ${n(y - 1.5)} l S`);
          if (!p.space) page.links.push({ rect: [x, y - 3, x + p.w, y + s.size], href: p.href });
        }
        x += p.w;
      }
    }
  };

  /**
   * A block the built-in fonts can't write, drawn by the browser and placed as pictures of
   * its lines: as many as fit on the page, then the rest on the next.
   */
  const drawn = async (/** @type {string} */ text, /** @type {{ size: number, lead: number, x: number, bold?: boolean, italic?: boolean }} */ s) => {
    const set = wrapped(text, { ...s, width: PAGE_W - MARGIN - s.x });
    if (!set) return;
    let from = 0;
    while (from < set.lines.length) {
      const fits = Math.floor((y - MARGIN - FOOT * 0.25) / s.lead);
      if (fits < 1) { newPage(); continue; }
      const upto = Math.min(set.lines.length, from + fits);
      const pic = await picture(set, from, upto);
      if (!pic) return;
      const h = (upto - from) * s.lead;
      y -= h;
      pictures.push(pic);
      page.images.add(pictures.length);
      page.ops.push(`q ${n(pic.width / SCALE)} 0 0 ${n(h)} ${n(s.x)} ${n(y)} cm /Im${pictures.length} Do Q`);
      from = upto;
    }
  };

  const text = async (/** @type {import('./formats.js').Run[]} */ runs, /** @type {{ size: number, lead: number, x: number, color?: string, bar?: boolean, bold?: boolean, italic?: boolean }} */ s) => {
    const laid = lines(runs, s.size, PAGE_W - MARGIN - s.x);
    if (laid) draw(laid, s); else await drawn(plain(runs), s);
  };

  // The title, then who and when, then the original's address.
  await text([{ text: head.title, bold: true }], { size: 22, lead: 27, x: MARGIN });
  y -= 4;
  if (head.by) await text([{ text: head.by }], { size: 10, lead: 14, x: MARGIN, color: '0.35 0.35 0.35 rg' });
  if (head.url) await text([{ text: head.url, href: head.url }], { size: 10, lead: 14, x: MARGIN });
  y -= 14;

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (b.type === 'heading') {
      const size = [0, 17, 15, 13][b.level] ?? 12;
      y -= 10;
      room(size * 3); // a heading never sits alone at a page's foot
      await text(b.runs.map((r) => ({ ...r, bold: true })), { size, lead: size * 1.3, x: MARGIN, bold: true });
      y -= 4;
    } else if (b.type === 'para') {
      const x = MARGIN + (b.quote ? 18 : 0);
      await text(b.quote ? b.runs.map((r) => ({ ...r, italic: true })) : b.runs, { size: 11, lead: 15.5, x, bar: b.quote, italic: b.quote, color: b.quote ? '0.25 0.25 0.25 rg' : undefined });
      y -= 7;
    } else if (b.type === 'item') {
      const x = MARGIN + 18 * b.depth;
      const mark = b.ordered ? `${b.n}.` : '\u2022';
      const laid = lines(b.runs, 11, PAGE_W - MARGIN - x);
      if (laid) {
        room(15.5);
        const markBytes = /** @type {number[]} */ (winAnsi(mark));
        const markW = markBytes.reduce((s, c) => s + width(c, false, false), 0) * 11 / 1000;
        page.ops.push(`BT 0 0 0 rg /F1 11 Tf 1 0 0 1 ${n(x - 6 - markW)} ${n(y - 15.5)} Tm <${hex(markBytes)}> Tj ET`);
        draw(laid, { size: 11, lead: 15.5, x });
      } else await drawn(`${mark} ${plain(b.runs)}`, { size: 11, lead: 15.5, x: x - 12 });
      y -= blocks[i + 1]?.type === 'item' ? 2 : 7;
    } else if (b.type === 'code') {
      for (const line of b.text.split('\n')) {
        const laid = lines([{ text: line || ' ', code: true }], 9, WIDTH - 8);
        if (laid) draw(laid, { size: 9, lead: 12, x: MARGIN + 8, color: '0.15 0.15 0.15 rg' }); else await drawn(line, { size: 9, lead: 12, x: MARGIN + 8 });
      }
      y -= 8;
    } else if (b.type === 'rule') {
      room(14);
      y -= 7;
      page.ops.push(`0.7 0.7 0.7 RG 0.75 w ${n(MARGIN)} ${n(y)} m ${n(PAGE_W - MARGIN)} ${n(y)} l S`);
      y -= 7;
    } else if (b.type === 'image') {
      const got = images.get(b.src);
      const jpeg = got ? await asJpeg(got.blob).catch(() => null) : null;
      if (!jpeg) { if (b.alt) { await text([{ text: b.alt, italic: true }], { size: 10, lead: 14, x: MARGIN, color: '0.35 0.35 0.35 rg' }); y -= 6; } continue; }
      let w = Math.min(WIDTH, jpeg.width * 0.75);
      let h = (jpeg.height * w) / jpeg.width;
      const tallest = PAGE_H - 2 * MARGIN - FOOT;
      if (h > tallest) { w = (w * tallest) / h; h = tallest; }
      room(h);
      y -= h;
      pictures.push(jpeg);
      page.images.add(pictures.length);
      page.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(MARGIN + (WIDTH - w) / 2)} ${n(y)} cm /Im${pictures.length} Do Q`);
      y -= 10;
    }
  }

  // Page numbers at each page's foot.
  pages.forEach((p, i) => {
    const label = /** @type {number[]} */ (winAnsi(`${i + 1} / ${pages.length}`));
    const w = label.reduce((s, c) => s + width(c, false, false), 0) * 9 / 1000;
    p.ops.push(`BT 0.45 0.45 0.45 rg /F1 9 Tf 1 0 0 1 ${n((PAGE_W - w) / 2)} ${n(FOOT * 0.6)} Tm <${hex(label)}> Tj ET`);
  });
  return write({ title: head.title, author: item.author ?? '', lang: document.documentElement.lang || 'en-US', pages, pictures });
}

const SCALE = 3;

/**
 * Text the built-in fonts can't write, broken into lines as the browser measures it with
 * the device's fonts: words where there are spaces, characters where there aren't
 * (Chinese, Japanese).
 */
function wrapped(/** @type {string} */ text, /** @type {{ size: number, lead: number, width: number, bold?: boolean, italic?: boolean }} */ s) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${s.italic ? 'italic ' : ''}${s.bold ? 'bold ' : ''}${s.size * SCALE}px system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif`;
  ctx.font = font;
  const max = s.width * SCALE;
  /** @type {string[]} */ const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.match(/\S+\s*|\s+/g) ?? ['']) {
      if (ctx.measureText(line + word).width <= max) { line += word; continue; }
      if (line) lines.push(line.trimEnd());
      line = '';
      if (ctx.measureText(word).width <= max) { line = word; continue; }
      for (const ch of word) { if (ctx.measureText(line + ch).width > max && line) { lines.push(line); line = ''; } line += ch; }
    }
    lines.push(line.trimEnd());
  }
  return { lines, font, lead: s.lead * SCALE, width: Math.ceil(max), rtl: /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(text) };
}

/**
 * Some of those lines drawn at three times the size, black on white, as a JPEG.
 * @param {{ lines: string[], font: string, lead: number, width: number, rtl: boolean }} set
 * @returns {Promise<{ bytes: Uint8Array, width: number, height: number } | null>}
 */
async function picture(set, /** @type {number} */ from, /** @type {number} */ upto) {
  const canvas = document.createElement('canvas');
  canvas.width = set.width;
  canvas.height = Math.max(1, Math.ceil((upto - from) * set.lead));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.font = set.font;
  ctx.direction = set.rtl ? 'rtl' : 'ltr';
  ctx.textAlign = set.rtl ? 'right' : 'left';
  set.lines.slice(from, upto).forEach((line, i) => ctx.fillText(line, set.rtl ? canvas.width : 0, (i + 0.72) * set.lead));
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) return null;
  return { bytes: new Uint8Array(await /** @type {Blob} */ (blob).arrayBuffer()), width: canvas.width, height: canvas.height };
}

/* ------------------------------------------------------------------ the file */

/** A link's address in ASCII, as a PDF link action holds it. */
function ascii(/** @type {string} */ url) {
  try { return encodeURI(decodeURI(url)); } catch { return url.replace(/[^\x21-\x7e]/g, ''); }
}

/** zlib-wrapped deflate, as PDF's FlateDecode reads it, or null where the browser can't. */
async function flate(/** @type {Uint8Array} */ bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([/** @type {BlobPart} */ (/** @type {unknown} */ (bytes))]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

/**
 * @param {{ title: string, author: string, lang: string, pages: { ops: string[], links: { rect: number[], href: string }[], images: Set<number> }[], pictures: { bytes: Uint8Array, width: number, height: number }[] }} doc
 */
async function write(doc) {
  const enc = new TextEncoder();
  /** @type {(Uint8Array | string)[][]} */ const objects = [];
  const add = (/** @type {(Uint8Array | string)[]} */ parts) => { objects.push(parts); return objects.length; };
  const stream = async (/** @type {string} */ dict, /** @type {Uint8Array} */ data, compress = true) => {
    const packed = compress ? await flate(data) : null;
    const body = packed && packed.length < data.length ? packed : data;
    return add([`<< ${dict}${body === packed ? ' /Filter /FlateDecode' : ''} /Length ${body.length} >>\nstream\n`, body, '\nendstream']);
  };
  const catalog = add([]); // filled in once the pages are numbered
  const tree = add([]);
  const info = add([`<< /Title ${textString(doc.title)}${doc.author ? ` /Author ${textString(doc.author)}` : ''} /Producer (Seymour) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z) >>`]);
  const fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier']
    .map((name) => add([`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`]));
  /** @type {number[]} */ const pictureRefs = [];
  for (const p of doc.pictures) pictureRefs.push(await stream(`/Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, p.bytes, false));
  const fontDict = `/Font << ${fonts.map((ref, i) => `/F${i + 1} ${ref} 0 R`).join(' ')} >>`;
  /** @type {number[]} */ const kids = [];
  for (const p of doc.pages) {
    const content = await stream('', enc.encode(p.ops.join('\n')));
    const annots = p.links.map((l) => add([`<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(n).join(' ')}] /Border [0 0 0] /A << /S /URI /URI <${hex([...enc.encode(ascii(l.href))])}> >> >>`]));
    const xobjects = [...p.images].map((i) => `/Im${i} ${pictureRefs[i - 1]} 0 R`).join(' ');
    kids.push(add([`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << ${fontDict}${xobjects ? ` /XObject << ${xobjects} >>` : ''} >> /Contents ${content} 0 R${annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : ''} >>`]));
  }
  objects[catalog - 1] = [`<< /Type /Catalog /Pages ${tree} 0 R /Lang ${textString(doc.lang)} /ViewerPreferences << /DisplayDocTitle true >> >>`];
  objects[tree - 1] = [`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`];
  /** @type {Uint8Array[]} */ const out = [];
  let offset = 0;
  const emit = (/** @type {Uint8Array | string} */ part) => { const b = typeof part === 'string' ? enc.encode(part) : part; out.push(b); offset += b.length; };
  emit('%PDF-1.4\n');
  emit(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  /** @type {number[]} */ const offsets = [];
  objects.forEach((parts, i) => {
    offsets.push(offset);
    emit(`${i + 1} 0 obj\n`);
    for (const p of parts) emit(p);
    emit('\nendobj\n');
  });
  const xref = offset;
  emit(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  emit(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const all = new Uint8Array(offset);
  let at = 0;
  for (const b of out) { all.set(b, at); at += b.length; }
  return all;
}
