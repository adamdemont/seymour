// What people type into a tool, handled the same way everywhere. Not a module.
// careful(module): a sample never mixes with your words, a long sample can be copied and tried, and a name that isn't on the list is never answered with another one.
// titleField() and chosen(): the logging tools take a title that isn't in the library yet.
import { rowsFor } from '../core/query.js';
import { and, plain } from './entertainment.js';
import { samples } from './samples.js';

const blank = (x) => x === null || x === undefined || x === '';
/** An empty box that must name one of your own records: ask, rather than answer about a different one. `urgent: true` on a tool turns this off, so help is never held back. */
const missing = (t, v, store) => (t.urgent || !Array.isArray(t.fields) ? null : t.fields.find((f) => f.type === 'row' && !f.optional && blank(v[f.key]) && (!f.when || f.when(v)) && rowsFor(store, f).length));
/** Reads "7", "7pm", "7:30 p.m.", "730", "noon" or "19:30" as 24-hour text. With no am or pm, 1 to 11 is the half of the day named by `half`; for a meal, 1 to 9 is afternoon or evening; for a night, 1 to 4 is after midnight. */
export function timeOfDay(text, half = 'pm') {
  const x = String(text ?? '').toLowerCase().replace(/^\s*(at|by|around|about)\s+/, '').trim(); if (x === 'noon' || x === 'midday') return '12:00'; if (x === 'midnight') return '00:00';
  const NUMS = 'one two three four five six seven eight nine ten eleven twelve'.split(' '); const w = /^(?:(half|quarter|a quarter|ten|twenty|five|10|20|5) (past|after|to|till|before|of) )?(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2})((?: |$).*)?$/.exec(x); if (w && (w[1] || !/^\d/.test(w[3]))) { let hh = /^\d/.test(w[3]) ? Number(w[3]) : NUMS.indexOf(w[3]) + 1; let mm = { half: 30, quarter: 15, 'a quarter': 15, ten: 10, 10: 10, twenty: 20, 20: 20, five: 5, 5: 5 }[w[1]] ?? 0; const rest = String(w[4] ?? '').trim(); const half0 = /^thirty$/.test(rest) && !w[1]; if (half0) mm = 30; if (w[1] && !/past|after/.test(w[2])) { hh = hh === 1 ? 12 : hh - 1; mm = 60 - mm; } return timeOfDay(`${hh}:${String(mm).padStart(2, '0')}${half0 ? '' : ` ${rest}`}`.trim(), half); }
  const m = /^(\d{1,2})(?:[:.]?(\d\d))?\s*(?:o'?clock)?\s*(?:([ap])\.?\s?m?\.?|in the (morning|afternoon|evening)|at (night))?$/.exec(x); if (!m) return null; let h = Number(m[1]); const min = Number(m[2] ?? 0); const p = m[3] ?? (m[4] === 'morning' ? 'a' : m[4] || m[5] ? 'p' : null); if (h > 23 || min > 59 || (p && (h > 12 || !h))) return null;
  if (p === 'p' && h < 12) h += 12; else if (p === 'a' && h === 12) h = 0; else if (!p && half === 'pm' && h > 0 && h < 12 && !/^0/.test(x)) h += 12; else if (!p && half === 'meal' && h > 0 && h < 10 && !/^0/.test(x)) h += 12; else if (!p && half === 'night' && h > 0 && h < 13) h = h === 12 ? 0 : h > 4 ? h + 12 : h; return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
/** A box marked time: 'am' or 'pm' reaches the tool as 24-hour text, or the tool says it can't read it. Never a quiet guess at another time. */
export function careful(m) {
  for (const t of m.tools) {
    const run = t.run; const long = (Array.isArray(t.fields) ? t.fields : []).find((f) => f.type === 'textarea' && f.sample !== undefined);
    const times = (Array.isArray(t.fields) ? t.fields : []).filter((f) => f.time);
    t.run = (v0, ctx) => {
      const v = { ...v0 }; for (const f of times) if (!blank(v[f.key])) { const x = timeOfDay(v[f.key], f.time); if (!x) return { headline: `${f.label}: "${v[f.key]}" isn't a time I can read`, steps: ['Type it like 7:30 PM, 7pm or noon.'] }; v[f.key] = x; }
      const f = missing(t, v, ctx.store); if (f) return { headline: `${f.label.replace(/[?.]$/, '')}: nothing picked yet`, steps: ['Pick one from the list. If it isn\'t there, add it first. Nothing is saved or answered until you do.'] };
      const r = run(v, ctx) ?? {}; if (!long || r.text) return r; const ex = typeof long.sample === 'function' ? long.sample(ctx) : long.sample;
      return ex && v[long.key] === ex ? { ...r, text: ex, steps: [...(r.steps ?? []), 'To try it for real, copy the example below and paste it into the box. Undo takes it all back.'] } : r;
    };
  }
  return samples(m);
}

const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
/** "the iron giant" becomes "The Iron Giant". Capital letters you typed yourself stay as they are. */
export const titled = (x) => { const t = String(x ?? '').trim().replace(/\s+/g, ' '); return t !== t.toLowerCase() ? t : t.split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^[a-z]/, (c) => c.toUpperCase()))).join(' '); };
/** How many letters differ, up to 3. Catches "moonstuck" and "draclua". */
const apart = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 3; for (let i = 0; i < a.length - 1; i++) if (a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2) === b) return 1; let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row.at(-1); };
/** Finds a typed name in a list: the exact ones, then the ones close enough to ask about. */
export function closest(list, text, nameOf = (x) => x.Name) {
  const q = plain(text); if (!q) return { hits: [], near: [] }; const names = list.map((x) => ({ x, n: plain(nameOf(x)) })).filter((y) => y.n); const hits = names.filter((y) => y.n === q).map((y) => y.x);
  const words = q.split(' ').filter((w) => w.length > 2 && !SMALL.has(w));
  const near = hits.length ? [] : names.filter((y) => apart(y.n, q) <= (q.length > 7 ? 2 : q.length > 3 ? 1 : 0) || (words.length > 0 && words.every((w) => ` ${y.n} `.includes(` ${w} `)))).slice(0, 4).map((y) => y.x); return { hits, near };
}
/** The words that carry meaning: "frequency of the local npr" gives ["npr"]. `more` drops words that mean nothing to one tool. */
const FILLER = new Set('a an and any are at by can do does did find for from get got have how i in into is it its me my need of on or our please some something someone that the their there these they this to us want was we what when where which who why with would you your about called named like'.split(' '));
export const gist = (text, more = '') => { const drop = new Set(String(more).split(' ')); return plain(text).split(' ').filter((w) => w && !FILLER.has(w) && !drop.has(w)); };
/** Words that describe a thing instead of naming it: "that movie with the shark". Never saved as a title. */
export const describes = (t) => /^\s*(?:that|the one|some|a|an|this)\b.*\b(?:movie|film|show|book|novel|song|record|album|one|thing|dvd|disc)\b|\b(?:movie|film|book|novel|song|record|album|one) (?:about|with|where|that|by|from)\b/i.test(String(t ?? ''));
export const titleField = (what, more = {}) => ({ key: 'new', label: `Not on the list? Type the ${what}`, type: 'text', help: 'A year is optional, such as Arrival (2016).', ...more });
/** The title a person picked or typed. Typed words win. Gives { work }, or { fresh } to add, or { ask } when it can't tell. */
export function chosen(store, id, text, types, kind = types[0]) {
  const raw = String(text ?? '').trim(); if (!raw) return { work: store.get('Works', id) ?? null }; const m = /^(.+?)\s*\((\d{4})\)$/.exec(raw); const list = store.where('Works', (w) => types.includes(w.WorkType)); const whole = closest(list, raw);
  const t = m && !whole.hits.length ? m[1] : raw; const year = t === raw ? null : m[2]; const found = t === raw ? whole : closest(list, t); const hits = found.hits.filter((w) => !year || !w.ReleaseDate || String(w.ReleaseDate).startsWith(year));
  if (hits.length === 1) return { work: hits[0] }; if (hits.length > 1) return { ask: `You have ${hits.length} called ${hits[0].Name}. Add the year, or pick one from the list.` };
  return { fresh: { WorkType: kind, Name: titled(t), ReleaseDate: year }, near: found.hits.length ? found.hits : found.near };
}
/** The line that says a title is new, and names any close ones you already have. */
export const newLine = (c) => [{ label: 'New to your library', value: `${c.fresh.Name}${c.fresh.ReleaseDate ? `, ${c.fresh.ReleaseDate}` : ''}`, note: 'Saving adds it. Other facts can wait.' }, ...(c.near?.length ? [{ label: 'Did you mean', value: and(c.near.map((w) => w.Name)), note: 'If so, type or pick that one instead.' }] : [])];
/** A plain list of titles, one on a line, read as if it were a file with headings. A real file comes back as it was. */
export function listAsFile(text, shelf = '') {
  const whole = String(text ?? '').replace(/^\uFEFF/, '').trim(); const oneLine = !/[\n;\t"]/.test(whole) && whole.includes(',') && !/\b(?:title|name|date|year|rating|const|author|isbn)\b/i.test(whole); const t = oneLine ? whole.split(/\s*,\s*(?:and\s+)?/).filter(Boolean).join('\n') : whole.split('\n').filter((x) => !/^\s*(?:i|we|my \w+) (?:just |have |had )?(?:read|watched|saw|seen|played|like|love|finished)\b/i.test(x)).join('\n'); const l = t.split('\n').map((x) => x.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '').trim()).filter(Boolean); if (!l.length || /^[[{<]/.test(t) || /[,;\t]/.test(l[0]) || /^(name|title|game)s?$/i.test(l[0])) return { text: t, plain: false };
  const cell = (x) => `"${String(x).replace(/"/g, '""')}"`; return { plain: true, text: ['Title,Year,Author,Exclusive Shelf', ...l.map((x) => { const y = /^(.+?)\s*\((\d{4})\)$/.exec(x); const by = /^(.+?)\s+by\s+(.+)$/i.exec(y?.[1] ?? x); return [titled(by?.[1] ?? y?.[1] ?? x), y?.[2] ?? '', titled(by?.[2] ?? ''), shelf].map(cell).join(','); })].join('\n') };
}
