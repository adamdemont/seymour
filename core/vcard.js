// Reads a contacts file (vCard: .vcf, versions 2.1, 3.0 and 4.0), the kind a phone, Google
// Contacts, Outlook or Apple Contacts exports, on the device (Contacts, Import; December 16).
// It keeps only what Seymour has a place for: each person's name, birthday and anniversary.
// Phone numbers, addresses and email addresses are read past and never kept.

/** @typedef {{ name: string, birthday: { year: number | null, md: string } | null, anniversary: { year: number | null, md: string } | null }} Card */

/** Most people a file gives in one go. */
export const MAX_CARDS = 5000;

/** Joins folded lines (a line starting with a space or tab goes on the one before). @param {string} text */
function unfold(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  /** @type {string[]} */
  const out = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && out.length) out[out.length - 1] += line.slice(1);
    // Version 2.1's quoted-printable lines end in "=" when they go on.
    else if (out.length && /;ENCODING=QUOTED-PRINTABLE/i.test(out[out.length - 1]) && out[out.length - 1].endsWith('=')) out[out.length - 1] = out[out.length - 1].slice(0, -1) + line;
    else out.push(line);
  }
  return out;
}

/** Quoted-printable bytes as UTF-8 text. @param {string} s */
function fromQuoted(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(s.charCodeAt(i) & 0xff);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** A value's escapes undone (\, \; \n). @param {string} s */
const unescape = (s) => s.replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c));

/** One line as its property name, parameters and value. @param {string} line */
function lineOf(line) {
  const at = line.indexOf(':');
  if (at < 1) return null;
  const head = line.slice(0, at).split(';');
  const name = head[0].replace(/^[^.]*\./, '').toUpperCase();
  const params = head.slice(1).join(';').toUpperCase();
  let value = line.slice(at + 1);
  if (/ENCODING=QUOTED-PRINTABLE/.test(params)) value = fromQuoted(value);
  return { name, params, value };
}

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * A date in any of the forms vCard files use: 1990-11-25, 19901125, --11-25, --1125,
 * 1990-11-25T00:00:00Z. Apple writes year 1604 for "no year". Anything else gives null.
 * @param {string} v @returns {{ year: number | null, md: string } | null}
 */
export function dayOf(v) {
  const s = v.trim();
  const m = /^(\d{4}|--)-?(\d{2})-?(\d{2})(?:T.*)?$/.exec(s);
  if (!m) return null;
  const month = Number(m[2]), day = Number(m[3]);
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= DAYS[month - 1])) return null;
  const y = m[1] === '--' ? null : Number(m[1]);
  const year = y !== null && y > 1604 && y <= new Date().getUTCFullYear() ? y : null;
  if (year !== null && month === 2 && day === 29 && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) return null;
  return { year, md: `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

/** A name from N (family;given;middle;prefix;suffix) when there's no FN. @param {string} v */
function fromParts(v) {
  const [family = '', given = '', middle = '', prefix = '', suffix = ''] = v.split(/(?<!\\);/).map(unescape);
  return [prefix, given, middle, family, suffix].map((x) => x.trim()).filter(Boolean).join(' ');
}

/**
 * The people in a contacts file. A card with no name is skipped; the same name twice is one
 * person (the first birthday found is kept).
 * @param {string} text @returns {{ cards: Card[], skipped: number }}
 */
export function readVcards(text) {
  /** @type {Map<string, Card>} */
  const byName = new Map();
  let skipped = 0;
  /** @type {{ fn: string, n: string, bday: string, anniversary: string, label: Map<string, string>, abdates: Map<string, string> } | null} */
  let card = null;
  for (const raw of unfold(text)) {
    const line = lineOf(raw);
    if (!line) continue;
    if (line.name === 'BEGIN' && /^VCARD$/i.test(line.value.trim())) { card = { fn: '', n: '', bday: '', anniversary: '', label: new Map(), abdates: new Map() }; continue; }
    if (!card) continue;
    const group = /^([^.;:]+)\./.exec(raw)?.[1] ?? '';
    if (line.name === 'FN') card.fn = unescape(line.value).trim();
    else if (line.name === 'N') card.n = fromParts(line.value);
    else if (line.name === 'BDAY') card.bday = line.value;
    else if (line.name === 'ANNIVERSARY' || line.name === 'X-ANNIVERSARY') card.anniversary = line.value;
    // Apple Contacts: item1.X-ABDATE:2010-06-12 with item1.X-ABLabel:_$!<Anniversary>!$_
    else if (line.name === 'X-ABDATE' && group) card.abdates.set(group, line.value);
    else if (line.name === 'X-ABLABEL' && group) card.label.set(group, line.value);
    else if (line.name === 'END' && /^VCARD$/i.test(line.value.trim())) {
      if (!card.anniversary) for (const [g, v] of card.abdates) if (/anniversary/i.test(card.label.get(g) ?? '')) card.anniversary = v;
      const name = (card.fn || card.n).replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!name) skipped++;
      else {
        const key = name.toLowerCase();
        const had = byName.get(key);
        const birthday = card.bday ? dayOf(card.bday) : null;
        const anniversary = card.anniversary ? dayOf(card.anniversary) : null;
        if (had) { had.birthday ??= birthday; had.anniversary ??= anniversary; }
        else if (byName.size >= MAX_CARDS) skipped++;
        else byName.set(key, { name, birthday, anniversary });
      }
      card = null;
    }
  }
  return { cards: [...byName.values()], skipped };
}

/** Is this text a contacts file? @param {string} text */
export const isVcard = (text) => /^\s*BEGIN:VCARD/i.test(text.replace(/^﻿/, ''));
