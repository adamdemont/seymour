// Reading a spreadsheet on this device (December 16): rows pasted from Excel, Numbers or Google
// Sheets (tab-separated), a .csv or .tsv file, or an .xlsx workbook, each as a header row and
// the rows under it. Nothing leaves the device and nothing is installed for it: an .xlsx file is
// a zip of XML, opened here with the browser's own DecompressionStream. Also reads the zip a
// LinkedIn data export comes in (app/records/LinkedInImport.jsx). Pure apart from DecompressionStream.

import { readZip } from '../core/zip.js';

/** @typedef {{ name: string, headers: string[], rows: string[][] }} Sheet */

/** Most rows read from one sheet: an import is a person's own list, not a data dump. */
export const MAX_ROWS = 5000;

/**
 * Delimited text as rows of cells (RFC 4180 quoting: a quoted cell may hold the delimiter,
 * line breaks and doubled quotes). The delimiter is a tab when the first line has one (a
 * paste from a spreadsheet), else a comma, else a semicolon.
 * @param {string} text @returns {string[][]}
 */
export function parseDelimited(text) {
  const src = text.replace(/^﻿/, '');
  const first = src.slice(0, src.search(/\r?\n|$/));
  const d = first.includes('\t') ? '\t' : first.includes(',') || !first.includes(';') ? ',' : ';';
  /** @type {string[][]} */ const rows = [];
  /** @type {string[]} */ let row = [];
  let cell = '', i = 0, quoted = false;
  while (i < src.length) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (c === '"') { quoted = false; i++; continue; }
      cell += c; i++; continue;
    }
    if (c === '"' && cell === '') { quoted = true; i++; continue; }
    if (c === d) { row.push(cell); cell = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      row.push(cell); cell = '';
      rows.push(row); row = [];
      if (c === '\r' && src[i + 1] === '\n') i++;
      i++;
      if (rows.length > MAX_ROWS + 1) break;
      continue;
    }
    cell += c; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Rows with their first as the headers (blank headers named by their column letter). @param {string} name @param {string[][]} rows @returns {Sheet} */
export function sheetOf(name, rows) {
  const [head = [], ...rest] = rows;
  const width = Math.max(head.length, ...rest.slice(0, 200).map((r) => r.length));
  const headers = Array.from({ length: width }, (_, i) => (head[i] ?? '').trim() || columnName(i));
  return { name, headers, rows: rest.slice(0, MAX_ROWS).map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').trim())) };
}

/** A column's letters: A, B ... Z, AA. @param {number} i from 0 */
export function columnName(i) {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/**
 * A zip file's entries by name, each read when asked (core/zip.js: stored or deflated, as
 * spreadsheets and exports are). Throws on a file that isn't a zip.
 * @param {ArrayBuffer} buf @returns {Map<string, () => Promise<Uint8Array>>}
 */
export function unzip(buf) {
  return new Map(readZip(new Uint8Array(buf)).map((f) => [f.name, f.bytes]));
}

/** XML text's entities decoded. @param {string} s */
const unxml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (_, e) => {
  const k = e.toLowerCase();
  if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return "'"; if (k === 'amp') return '&';
  return String.fromCodePoint(k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
});
/** The text of every <t> in a piece of XML, joined (a rich-text cell has several). @param {string} xml */
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');

/**
 * An .xlsx workbook's sheets, each as headers and rows of text. A date cell reads as Excel
 * keeps it (a day count); the importer turns those into dates for date fields.
 * @param {ArrayBuffer} buf @returns {Promise<Sheet[]>}
 */
export async function readXlsx(buf) {
  const zip = unzip(buf);
  const text = async (/** @type {string} */ name) => { const f = zip.get(name); return f ? new TextDecoder().decode(await f()) : ''; };
  const book = await text('xl/workbook.xml');
  if (!book) throw new Error('not-xlsx');
  const rels = await text('xl/_rels/workbook.xml.rels');
  /** @type {Record<string, string>} */ const target = {};
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1], to = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && to) target[id] = to.startsWith('/') ? to.slice(1) : `xl/${to}`;
  }
  const shared = [...(await text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  /** @type {Sheet[]} */ const sheets = [];
  for (const m of book.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unxml(/\bname="([^"]*)"/.exec(m[0])?.[1] ?? '');
    const rid = /\br:id="([^"]+)"/.exec(m[0])?.[1] ?? '';
    const xml = await text(target[rid] ?? '');
    if (!xml) continue;
    /** @type {string[][]} */ const rows = [];
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      /** @type {string[]} */ const row = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1];
        const type = /\bt="([^"]+)"/.exec(c[1])?.[1] ?? 'n';
        const body = c[2] ?? '';
        const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        const value = type === 's' ? shared[Number(raw)] ?? '' : type === 'inlineStr' ? texts(body) : type === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : raw != null ? unxml(raw) : '';
        const col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length;
        row[col] = value;
      }
      rows.push(Array.from(row, (x) => x ?? ''));
      if (rows.length > MAX_ROWS + 1) break;
    }
    const kept = rows.filter((x) => x.some((y) => y.trim() !== ''));
    if (kept.length) sheets.push(sheetOf(name, kept));
  }
  return sheets;
}

/**
 * A file the person picked, as sheets: .xlsx, or delimited text (.csv, .tsv, .txt).
 * @param {File} file @returns {Promise<Sheet[]>}
 */
export async function readFile(file) {
  if (file.size > 30_000_000) throw new Error('too-big');
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) return readXlsx(buf);
  const rows = parseDelimited(new TextDecoder().decode(buf));
  return rows.length ? [sheetOf(file.name.replace(/\.[^.]+$/, ''), rows)] : [];
}

/** Words to match a header to a field by: lowercase letters and digits only. @param {string} s */
export const matchable = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** A date Excel keeps as a day count (1 = January 1, 1900), as YYYY-MM-DD. @param {number} n */
const excelDay = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000).toISOString().slice(0, 10);

/**
 * A date as written in a spreadsheet, as precise as it says: YYYY-MM-DD, YYYY-MM or YYYY. Reads
 * 2024-03-05, 2024/03/05, 3/5/2024 (month first, as in the US), Mar 5, 2024, March 2024, 2024, and Excel's
 * day counts. Anything else is null, never guessed.
 * @param {string} s @returns {string | null}
 */
export function readDate(s) {
  const x = s.trim();
  if (!x) return null;
  let m;
  if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[T ].*)?$/.exec(x))) return okDate(+m[1], +m[2], m[3] ? +m[3] : null);
  // 2024/03/15, as Goodreads and StoryGraph exports write a day.
  if ((m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(x))) return okDate(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(x))) return okDate(m[3].length === 2 ? 2000 + +m[3] - (+m[3] > 50 ? 100 : 0) : +m[3], +m[1], +m[2]);
  if ((m = /^(\d{1,2})\/(\d{4})$/.exec(x))) return okDate(+m[2], +m[1], null);
  if ((m = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i.exec(x)) && MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) return okDate(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  if ((m = /^(\d{1,2}) ([a-z]{3,9})\.?,? (\d{4})$/i.exec(x)) && MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) >= 0) return okDate(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  if ((m = /^([a-z]{3,9})\.? (\d{4})$/i.exec(x)) && MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) return okDate(+m[2], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, null);
  if (/^\d{4}$/.test(x)) return okDate(+x, null, null);
  if (/^\d{5}(\.\d+)?$/.test(x) && +x > 10000 && +x < 80000) return excelDay(+x);
  return null;
}
/** @param {number} y @param {number | null} mo @param {number | null} d */
function okDate(y, mo, d) {
  if (y < 1000 || y > 2200) return null;
  if (mo == null) return String(y);
  if (mo < 1 || mo > 12) return null;
  if (d == null) return `${y}-${p2(mo)}`;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d >= 1 && d <= last ? `${y}-${p2(mo)}-${p2(d)}` : null;
}

/** Yes or no as a spreadsheet writes it: yes, y, true, x, 1 (and no, n, false, 0, blank). @param {string} s */
export const readYes = (s) => /^(y|yes|true|x|1|✓|✔)$/i.test(s.trim());
