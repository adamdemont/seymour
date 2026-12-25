// Reads dates out of a calendar file (.ics) or words copied from a web page: team schedules, tour dates, episode lists. Not a module.
import { asDay, fromDay, today, toDay } from '../core/dates.js';

const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const p2 = (n) => String(n).padStart(2, '0');
const real = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? `${y}-${p2(m)}-${p2(d)}` : null; };
/** No year written: the next time that day comes around. */
const soonest = (m, d) => { const y = Number(today().slice(0, 4)); const a = real(y, m, d); return a && a >= today() ? a : real(y + 1, m, d) ?? a; };
const clean = (s) => s.replace(/\s+/g, ' ').replace(/^[\s,;:|.@-]+|[\s,;:|@-]+$/g, '').trim();

/** One line of words: { day, min (minutes after midnight, or null), text } or null when it holds no date. */
export function readLine(line) {
  let s = ` ${String(line).replace(/[\u2012-\u2015]/g, '-').replace(/\t/g, ' ')} `; let day = null; const cut = (m) => { s = s.replace(m[0], ' '); }; let m;
  if ((m = /\b(\d{4})-(\d\d)-(\d\d)\b/.exec(s))) day = real(+m[1], +m[2], +m[3]);
  else if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d\d))?\b/.exec(s))) day = m[3] ? real(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1], +m[2]) : soonest(+m[1], +m[2]);
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/i.exec(s))) { const k = MON.indexOf(m[1].toLowerCase()) + 1; day = m[3] ? real(+m[3], k, +m[2]) : soonest(k, +m[2]); }
  if (!day) return null; cut(m); let min = null; const t = /\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b\.?/i.exec(s) ?? /\b(\d{1,2}):(\d\d)\b/.exec(s) ?? /\bat (\d{1,2})(?!\d|:| \w)/i.exec(s);
  if (t) { let h = +t[1]; const mm = +(t[2] ?? 0); if (/p/i.test(t[3] ?? '') && h < 12) h += 12; if (/a/i.test(t[3] ?? '') && h === 12) h = 0; if (h < 24 && mm < 60) { min = h * 60 + mm; cut(t); } }
  s = s.replace(/\b(mon|tues?|wed(nes)?|thu(rs?)?|fri|sat(ur)?|sun)(day)?\b\.?,?/i, ' '); return { day, min, text: clean(s) };
}
const unfold = (t) => t.replace(/\r/g, '').replace(/\n[ \t]/g, '');
const plainText = (v) => clean(v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1'));
function readIcs(text) {
  return unfold(text).split('BEGIN:VEVENT').slice(1).map((b) => {
    const get = (k) => new RegExp(`^${k}((?:;[^:\\n]*)?):(.*)$`, 'm').exec(b.split('END:VEVENT')[0]); const s = get('DTSTART'); const m = s && /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?/.exec(s[2].trim()); if (!m || /CANCELLED/.test(get('STATUS')?.[2] ?? '')) return null;
    let day = real(+m[1], +m[2], +m[3]); let min = m[4] ? +m[4] * 60 + +m[5] : null; if (m[6] === 'Z') { const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); day = toDay(at); const d = new Date(at); min = d.getHours() * 60 + d.getMinutes(); }
    return day ? { day, min, text: plainText(get('SUMMARY')?.[2] ?? ''), place: plainText(get('LOCATION')?.[2] ?? '') || null } : null;
  }).filter(Boolean);
}
/** "Fri Jan 15 Akron, Sat Jan 16 Columbus" is two lines. "1/9 & 1/16 at 10" is two dates that share what follows. */
const perDate = (line) => { const D1 = /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\d{1,2}\/\d{1,2}|\d{4}-\d\d-\d\d)/i; const bits = line.split(/\s*(?:[,;&]|\band\b)\s*(?=(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\d{1,2}\/\d{1,2}))/i); if (bits.length < 2 || !bits.every((b) => D1.test(b))) return [line]; const bare = (b) => !b.replace(D1, '').replace(/\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i, '').trim(); const rest = bits.at(-1).replace(D1, ' '); return bits.map((b) => (bare(b) ? `${b} ${rest}` : b)); };
/** Every date in the text, in order: { list: [{ day, min, text, place }], missed: lines with words but no date }. */
export function readDates(text) {
  const t = String(text ?? ''); if (/BEGIN:VEVENT/.test(t)) return { list: readIcs(t).sort((a, b) => (a.day < b.day ? -1 : 1)), missed: 0 };
  const lines = t.split('\n').filter((l) => l.trim()).flatMap(perDate); const list = lines.map(readLine).filter(Boolean); return { list: list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)), missed: lines.length - list.length };
}
export const whenOf = (x, usual = 0) => fromDay(x.day, 0) + (x.min ?? usual) * 6e4;
export const isNext = (x) => asDay(x.day) >= today();
