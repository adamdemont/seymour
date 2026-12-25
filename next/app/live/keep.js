// Puts what a site answered into the lists every screen reads. A row keeps one Key, so the same news is never added twice, and nothing is written when nothing changed.
import { nameCase, plainCase } from '../core/official.js';
const same = (a, b) => (a ?? null) === (b ?? null) || (a === 1 && b === true) || (a === 0 && b === false) || (a !== null && b !== null && typeof a !== typeof b && String(a) === String(b));

/** put(table, key, set, { only }) saves one row. only: fields filled just the first time, so what the person changed later stays. */
export function keeper(s) {
  let changed = 0;
  return {
    get changed() { return changed; },
    put(table, key, set, { first = {} } = {}) {
      const old = s.byKey(table, key); if (old && Object.entries(set).every(([k, v]) => same(s.clean(s.t(table), s.t(table).byName.get(k), v), old[k]))) return old;
      changed++; return s.save(table, old ? set : { ...first, ...set }, old ? { id: old.ID } : { key });
    },
    /** Changes a row the person owns, only where it is still empty. */
    fill(table, row, set) { const add = Object.fromEntries(Object.entries(set).filter(([k, v]) => v !== null && v !== undefined && (row[k] === null || row[k] === ''))); if (!Object.keys(add).length) return row; changed++; return s.save(table, add, { id: row.ID }); },
    /** Old answers go away for good, not to the Trash: they were never the person's. */
    sweep(table, f, keep = new Set()) { for (const r of s.where(table, f, { trashed: true })) if (!keep.has(r.Key)) { changed++; s.drop(table, r.ID); } },
  };
}
export const num = (v) => { const n = typeof v === 'string' && !v.trim() ? NaN : Number(v ?? NaN); return Number.isFinite(n) ? n : null; };
/** One line of official text. A name that came all in capitals is put in ordinary letters. */
/** An ID, a code or a rule: never put in ordinary letters. */
export const asIs = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);
export const str = (v, max = 300) => (typeof v === 'string' && v.trim() ? nameCase(v.replace(/\s+/g, ' ').trim()).slice(0, max) : null);
export const long = (v, max = 4000) => (typeof v === 'string' && v.trim() ? plainCase(v.trim()).slice(0, max) : null);
export const when = (v) => { const n = Date.parse(v ?? ''); return Number.isFinite(n) ? n : null; };
export const https = (v) => (typeof v === 'string' && /^https?:\/\/[^\s"<>]+$/i.test(v) && v.length < 500 ? v.replace(/^http:/i, 'https:') : null);
export const round = (n, d = 0) => (n === null || n === undefined ? null : Math.round(n * 10 ** d) / 10 ** d);
/** Takes out each script and style with what is in it. Looks for an ending once, so a page made of openings can't hold the app up. */
const unscripted = (v) => { const open = /<(script|style)/gi; const gone = new Set(); const out = []; let i = 0; for (let m; (m = open.exec(v));) { const n = m[1].toLowerCase(); if (gone.has(n)) continue; const shut = n === 'script' ? /<\/script>/gi : /<\/style>/gi; shut.lastIndex = open.lastIndex; if (!shut.exec(v)) { gone.add(n); continue; } out.push(v.slice(i, m.index), ' '); i = open.lastIndex = shut.lastIndex; } return i ? out.join('') + v.slice(i) : v; };
const untagged = (v) => { const e = v.lastIndexOf('>') + 1; return v.slice(0, e).replace(/<[^>]+>/g, '') + v.slice(e); };
/** Words out of a page or feed, with the markup gone. Never put on a page as HTML. */
export const plain = (v, max = 4000) => { if (typeof v !== 'string') return null; const t = untagged(unscripted(v).replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, '\n')).replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|rdquo|ldquo|mdash|ndash|hellip);/gi, (m, e) => { const N = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' }; if (e[0] !== '#') return N[e.toLowerCase()]; const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; }).replace(/[^\S\n]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim(); return t ? t.slice(0, max) : null; };
/** The first `n` of a list, one at a time, so a site is never asked many things at once. */
export async function each(list, f) { const out = []; for (const x of list) out.push(await f(x)); return out; }
