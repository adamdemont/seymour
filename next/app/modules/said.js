// Dates, spans of dates and work hours the way people type them: "Spring break March 22-26", "2/15", "3 to 11", "8-4", "nights".
import { daysBetween } from '../core/dates.js';

const M = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const p2 = (n) => String(n).padStart(2, '0');
const real = (d) => { const x = new Date(`${d}T12:00:00Z`); return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d; };
/** The year nobody typed: this one, or the next when that day is well past. */
const place = (mo, d, y, today, back) => { if (y) { const x = `${String(y).length === 2 ? `20${y}` : y}-${p2(mo)}-${p2(d)}`; return real(x) ? x : null; } const year = Number(today.slice(0, 4)); const x = `${year}-${p2(mo)}-${p2(d)}`; if (!real(x)) return null; if (back) return x > today ? `${year - 1}${x.slice(4)}` : x; return daysBetween(x, today) > 60 ? `${year + 1}${x.slice(4)}` : x; };
const ONE = `(?:(\\d{4})-(\\d\\d)-(\\d\\d)|${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d\\d))?)`;
const TO = '\\s*(?:-|to|through|thru|until|till)\\s*';
const get = (m, i, today, back) => (m[i] ? place(m[i + 1], m[i + 2], m[i], today, back) : m[i + 3] ? place(M.indexOf(m[i + 3].slice(0, 3).toLowerCase()) + 1, m[i + 4], m[i + 5], today, back) : m[i + 6] ? place(m[i + 6], m[i + 7], m[i + 8], today, back) : null);
/** One date or a span in a line, and the words around it. Null when the line has no date that can be read. */
export function readSpan(text, today, { back = false } = {}) {
  const s = String(text ?? '').replace(/[\u2012-\u2015]/g, '-'); let m; let from; let until = null;
  if ((m = new RegExp(`\\b${ONE}${TO}${ONE}(?![\\d/])`, 'i').exec(s))) { from = get(m, 1, today, back); until = get(m, 10, today, back); }
  else if ((m = new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?${TO}(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?![\\d:/]|\\s*[ap]\\.?m)`, 'i').exec(s))) { const mo = M.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; from = place(mo, m[2], m[4], today, back); until = from && `${from.slice(0, 8)}${p2(m[3])}`; if (until && !real(until)) until = null; }
  else if ((m = new RegExp(`\\b${ONE}(?![\\d/])`, 'i').exec(s))) from = get(m, 1, today, back);
  if (!from) return null; if (until && until < from) until = `${Number(until.slice(0, 4)) + 1}${until.slice(4)}`; if (until && daysBetween(from, until) > 200) until = null;
  const rest = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\b(?:sun|mon|tue(?:s)?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?\b\.?,?/gi, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/^[\s,:;.()-]+|[\s,:;()-]+$/g, '').replace(/\s*\b(?:on|from|is|are|by)$/i, '').trim();
  return { from, until: until && until > from ? until : null, rest };
}

const at = (h, m, ap) => { h = Number(h); m = Number(m ?? 0); if (h > 24 || m > 59 || (ap && (h < 1 || h > 12))) return null; if (ap) h = (h % 12) + (/^p/i.test(ap) ? 12 : 0); return (h % 24) * 60 + m; };
const say24 = (n) => `${p2(Math.floor(n / 60))}:${p2(n % 60)}`;
const T1 = '(\\d{1,2})(?::(\\d\\d))?\\s*([ap])?\\.?(?:m\\.?)?';
/** One time of day as "15:00". "3" and other bare hours say what was guessed. Null when it isn't a time. */
export function readTime(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/^(?:at|by|around|about)\s+/, ''); if (/^(noon|midday)$/.test(s)) return { at: '12:00', sure: true }; if (s === 'midnight') return { at: '00:00', sure: true };
  const four = /^(\d{1,2})(\d\d)\s*([ap])?\.?(?:m\.?)?$/.exec(s); if (four && Number(four[1]) < 24 && s.length >= 3) { const n = at(four[1], four[2], four[3]); if (n !== null) return { at: say24(n), sure: !!four[3] || four[1].length === 2 }; }
  const m = new RegExp(`^${T1}$`).exec(s); if (!m) return null; let n = at(m[1], m[2], m[3]); if (n === null) return null; const h = Number(m[1]); const sure = !!m[3] || h > 12 || h === 0 || /^0/.test(m[1]); if (!sure && h >= 1 && h <= 6) n += 720; return { at: say24(n), sure };
}
/** Hours of work: "3 to 11", "8-4", "7p-7a". Returns start, end, whether it ends the next day, and whether morning or evening was a guess. */
export function readHours(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/[\u2012-\u2015]/g, '-').replace(/\bnoon\b/g, '12pm').replace(/\bmidnight\b/g, '12am'); const m = new RegExp(`(?:^|\\s)${T1}${TO}${T1}(?=$|[\\s,.])`).exec(s); if (!m) return null;
  const both = (h, mm, ap) => { if (ap || Number(h) > 12 || Number(h) === 0 || /^0/.test(h)) return [at(h, mm, ap)]; return [at(h, mm, 'a'), at(h, mm, 'p')]; }; const as = both(m[1], m[2], m[3]); const bs = both(m[4], m[5], m[6]); if ([...as, ...bs].includes(null)) return null;
  let a = as[0]; const h = Number(m[1]); const sure = as.length === 1; if (as.length > 1) a = (h >= 5 && h <= 11) ? as[0] : as[1]; let b = bs[0]; if (bs.length > 1) b = bs.map((x) => [((x - a + 1440) % 1440) || 1440, x]).sort((x, y) => x[0] - y[0])[0][1];
  if (!sure && bs.length === 1) a = as.map((x) => [((b - x + 1440) % 1440) || 1440, x]).sort((x, y) => x[0] - y[0])[0][1];
  return { start: say24(a), end: say24(b), overnight: b <= a, minutes: ((b - a + 1440) % 1440) || 1440, sure };
}
export const TIME_HELP = 'Such as 7:30 am, 3pm or 15:00.';
