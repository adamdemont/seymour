// What a person means when they look for an old entry: "when was i sad", "last christmas", "newt in march 2024".
import { addTo, nice } from '../core/dates.js';
import { holiday } from './ask.js';

const LOW = /\b(sad|low|down|rough|bad|awful|terrible|upset|depressed|unhappy|crying|cried|anxious|angry|mad|lonely)\b/i;
const GOOD = /\b(happy|happiest|good|great|best|glad|joyful|proud)\b/i;
const FILL = new Set('the a an i im me my we us our was were is are am be been did do does had has have when what where who why how which that this it of in on at to for from with and or about day days time times entry entries journal wrote write writing find show got get went last first ever feel feeling felt mood really very so then there any all some during around'.split(' '));
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SEASON = { spring: ['03-01', '05-31'], summer: ['06-01', '08-31'], fall: ['09-01', '11-30'], autumn: ['09-01', '11-30'] };
const p2 = (n) => String(n).padStart(2, '0');
const end = (y, m) => addTo(addTo(`${y}-${p2(m)}-01`, 1, 'month'), -1, 'day');

/** Returns { words, mood, from, until, said }: the words left to look for, and what was read from the rest. */
export function readRecall(text, today) {
  let s = ` ${String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}'/-]+/gu, ' ').trim()} `; let from = null; let until = null; const said = []; const Y = Number(today.slice(0, 4)); let m;
  const cutOut = (x) => { s = s.replace(x[0], ' '); }; const span = (a, b, label) => { from = a; until = b > today ? today : b; said.push(label ?? (a === b ? nice(a) : `${nice(a)} to ${nice(until)}`)); };
  if ((m = /\b(yesterday|today)\b/.exec(s))) { const d = m[1] === 'today' ? today : addTo(today, -1, 'day'); cutOut(m); span(d, d); }
  else if ((m = /\b(?:last|past|this) (week|month|year)\b/.exec(s))) { const u = m[1]; const now = m[0].startsWith('this'); cutOut(m); if (u === 'year') { const y = now ? Y : Y - 1; span(`${y}-01-01`, `${y}-12-31`); } else if (u === 'month') { const a = addTo(`${today.slice(0, 7)}-01`, now ? 0 : -1, 'month'); span(a, end(a.slice(0, 4), Number(a.slice(5, 7)))); } else span(addTo(today, -7, 'day'), today); }
  else if ((m = /\b(?:last |this |in )?(spring|summer|fall|autumn)(?: (?:of )?(\d{4}))?\b/.exec(s)) && (m[2] || /last|this|in /.test(m[0]))) { const [a, b] = SEASON[m[1]]; let y = Number(m[2] ?? Y); if (!m[2] && (`${y}-${a}` > today || (/last/.test(m[0]) && `${y}-${b}` >= today))) y -= 1; cutOut(m); span(`${y}-${a}`, `${y}-${b}`); }
  else if ((m = /\b(?:last |on |this )?((?:christmas|new year'?s) eve|christmas|xmas|thanksgiving|halloween|new year'?s(?: day)?|easter|valentine'?s?(?: day)?|mother'?s day|father'?s day|(?:4th|fourth) of july)(?: (?:in |of )?(\d{4}))?\b/.exec(s))) {
    let y = Number(m[2] ?? Y); let d = holiday(`${m[1]} ${y}`, today); if (d && !m[2] && d > today) d = holiday(`${m[1]} ${y -= 1}`, today); if (d) { cutOut(m); span(addTo(d, -1, 'day'), addTo(d, 1, 'day')); } }
  else if ((m = new RegExp(`\\b(?:in |last )?(${MON.join('|')})(?: (\\d{4}))?\\b`).exec(s)) && (m[1] !== 'may' && m[1] !== 'march' ? true : m[2] || /^(in|last) /.test(m[0]))) { const mo = MON.indexOf(m[1]) + 1; let y = Number(m[2] ?? Y); if (!m[2] && `${y}-${p2(mo)}-01` > today) y -= 1; cutOut(m); span(`${y}-${p2(mo)}-01`, end(y, mo), `${m[1][0].toUpperCase()}${m[1].slice(1)} ${y}`); }
  else if ((m = /\b(?:in )?((?:19|20)\d\d)\b/.exec(s))) { cutOut(m); span(`${m[1]}-01-01`, `${m[1]}-12-31`, m[1]); }
  let mood = null; const feel = /\b(when|days?|times?|was i|i was|felt|feel|feeling|mood)\b/.test(s) || !s.trim().includes(' ');
  if (feel && (m = LOW.exec(s))) { mood = 'Low days'; cutOut(m); said.push('days marked low'); } else if (feel && (m = GOOD.exec(s))) { mood = 'Good days'; cutOut(m); said.push('days marked good'); }
  const every = s.trim().split(/\s+/).filter(Boolean); const meat = every.filter((w) => !FILL.has(w.replace(/'/g, ''))); return { words: meat.length || said.length ? meat.join(' ') : every.join(' '), mood, from, until, said };
}
