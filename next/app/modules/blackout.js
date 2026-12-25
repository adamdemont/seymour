// Covers private numbers in typed words before they are shared. When unsure it covers: a covered thing can be uncovered, a sent one can't be taken back. Not a module.
import { today } from '../core/dates.js';

export const KINDS = { passport: ['Passport and travel IDs', 'passport number'], alien: ['A-Numbers and immigration cases', 'immigration number'], license: ['License and plate numbers', 'license number'], member: ['Member, policy and claim IDs', 'member or policy number'], medical: ['Medical record numbers', 'medical number'], account: ['Account and loan numbers', 'account number'], card: ['Card numbers', 'card number'], ssn: ['Social Security numbers', 'Social Security number'], tax: ['Tax IDs', 'tax ID'], secret: ['Passwords and PINs', 'password or PIN'], born: ['Birth dates', 'birth date'], address: ['Addresses', 'address'], email: ['Email addresses', 'email'], phone: ['Phone numbers', 'phone number'], sign: ['Signatures', 'signature'], other: ['Other IDs and long numbers', 'number'], old: ['Old dates that could be a birth date', 'date'], link: ['Private links', 'link'] };
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DAY = `(?:(?:18|19|20)\\d\\d[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/. ]\\d{1,2}[-/. ](?:(?:18|19|20)\\d\\d|\\d\\d)|${MON} ?\\d{1,2}(?:st|nd|rd|th)?,? ?(?:(?:18|19|20)\\d\\d|'?\\d\\d)|\\d{1,2}(?:st|nd|rd|th)?[- ](?:of )?${MON}[-, ]{0,2}(?:18|19|20)\\d\\d)`;
const EDGE = '(?<![\\dA-Za-z][-./]?)'; const TAIL = '(?![-./]?\\d)(?![A-Za-z])';
// Words that say what the number after them is. `sure` ones count without "number" or a colon.
const LABELS = [
  ['ssn', "social security|social|ssn|ss|s\\.s\\.n?\\.?|seguro social"], ['tax', 'ein|itin|tin|ptin|tax(?:payer)? id(?:entification)?|employer id(?:entification)?|federal id'],
  ['passport', 'passports?(?: card| book)?|pasaporte|global entry|known traveler|ktn|redress|visa (?=number|no\\b|#)'], ['alien', 'alien(?: registration)?|a-?number|a#|a-?no\\.?|green card|uscis|receipt (?=number|no\\b|#)|sevis|i-94|naturalization|certificate of citizenship|permanent resident(?: card)?|work permit|ead'],
  ['license', "(?:driver'?s?|drivers|driving|state|professional|nursing)? ?licen[sc]e(?: plate)?|licencia|dl|state id|plates?|tag (?=number|no\\b|#)|vin|registration|permit"],
  ['medical', 'medicare|medicaid|mrn|medical record|patient|chart|rx|prescription|npi|dea'], ['secret', 'pin|passcode|access code|(?<=, ?|and |the )code|security code|verification code|cvv|cvc|gate code|door code|alarm code|lock ?box(?: code)?|combination'],
  ['card', 'credit card|debit card|card|visa|mastercard|amex|american express|discover'], ['account', 'accounts?|acct|a/c|cuenta|checking|savings|routing|aba|iban|swift|bic|sort code|loan|mortgage|escrow|bank'],
  ['member', "member(?:ship)?|subscriber|policy|p[oó]liza|claim|insurance|certificate|group|plan (?=number|no\\b|#|id)|beneficiary|enrollee|contract|customer|client|loyalty|frequent flyer|rewards"],
  ['phone', 'phone|cell|mobile|tel(?:ephone)?|fax|tel[eé]fono|pager'],
  ['other', "badge|employee|student|staff|case|docket|file|parcel|confirmation|reservation|booking|record locator|order|invoice|tracking|serial|reference|ref|identification|identity|user|login|username|id"],
];
const FILL = "(?:[ \\t:=#.(]|-(?= |\\d{2,4}(?!\\d))|\\n(?!\\n)|\\b(?:number|numbers|numero|n[uú]mero|no|num|nbr|nr|id|code|card|is|was|es|my|the|are|ending|ends|in|with|of|digits|last|four|full|new|old|holder)\\b)";
const SUF = "street|st|avenue|ave|av|road|rd|lane|ln|drive|dr|court|ct|boulevard|blvd|way|place|pl|terrace|ter|circle|cir|trail|trl|parkway|pkwy|pike|highway|hwy|square|sq|loop|alley|aly|crescent|cres|path|row|run|ridge|crossing|xing|cove|cv|point|pt|plaza|plz|bend|commons|extension|ext|expressway|expy|turnpike|tpke|mews|close|gardens|hill|hollow|landing|walk|esplanade";
const NOT_ST = new Set('minute minutes min mins hour hours day days week weeks month months year years mile miles block blocks to the a an of in for and or at is as by from on people percent more less than with it was were are if when that this visits per'.split(' '));
const STATES = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|PR|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|Ohio|Pennsylvania|Michigan|New York|California|Texas|Florida|Indiana|Illinois|Kentucky';
const digits = (x) => (x.match(/\d/g) ?? []).length; const bare = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const G = '\uE000'; const OK = '\uE001';

/** The words cleaned of hidden characters, and every private thing in them: { t, found: [{ at, end, kind, text, near }] }. */
export function findPrivate(words) {
  const t = String(words ?? '').replace(/\r\n?/g, '\n').replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, '').replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\uE000\uE001]/g, ' ');
  // Same length as t, so places match: odd spaces and dashes read as plain ones, and what is dealt with is blanked out.
  let m = t.replace(/[^\S\n]/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[’‘]/g, "'"); const plain = m; const found = [];
  const blank = (a, b, c) => { m = m.slice(0, a) + m.slice(a, b).replace(/[^\n]/g, c) + m.slice(b); };
  const cover = (kind, a, b) => { while (a < b && /[\s:,;.]/.test(m[a])) a += 1; while (b > a && /[\s,;:]/.test(m[b - 1])) b -= 1; let i = a; while (i < b) { while (i < b && (m[i] === G || m[i] === '\n')) i += 1; let j = i; while (j < b && m[j] !== G && m[j] !== '\n') j += 1; if (m.slice(i, j).replace(new RegExp(OK, 'g'), '1').trim()) found.push({ at: i, end: j, kind }); i = j; } blank(a, b, G); };
  const each = (kind, re, f = () => true) => { for (const x of [...m.matchAll(re)]) { const g = x[1] ?? x[0]; const a = x.index + (x[1] === undefined ? 0 : x[0].lastIndexOf(x[1])); if (m.slice(a, a + g.length) !== g) continue; if (f(g, x)) cover(kind, a, a + g.length); } };
  const restOrNext = (kind, re, test = () => true) => { for (const x of [...m.matchAll(re)]) { let a = x.index + x[0].length; let e = m.indexOf('\n', a); if (e < 0) e = m.length; if (!m.slice(a, e).replace(/[_\s.]/g, '')) { const n = /\n[^\S\n]*(\S[^\n]*)/y; n.lastIndex = e; let y = n.exec(m); while (!y && m[e] === '\n') { e += 1; n.lastIndex = e; y = n.exec(m); } if (!y) continue; a = e + y[0].length - y[1].length; e = a + y[1].length; } const gap = /\S( {3,}|\t| (?=(?:date|phone|tel|cell|email|dob|ssn)\b))/i.exec(m.slice(a, e)); if (gap && gap.index) e = a + gap.index + 1; if (test(m.slice(a, e))) cover(kind, a, e); } };

  each('link', /https?:\/\/[^\s]*(?:\?|[\w-]{20,}|\d{5,})[^\s]*/gi);
  each('email', /(?<![\w.+'-])[\w.+'-]{1,80} ?(?:@|\(at\)|\[at\]) ?[\w-]{1,80}(?:(?:\.| ?(?:\(dot\)|\[dot\]) ?)[\w-]+)+/gi); each('email', /(?<![\w.+-])[\w.+-]{1,80} at [\w-]{1,80} dot (?:com|org|net|edu|gov|us)\b/gi);
  restOrNext('secret', /\b(?:password|passphrase|contrase[nñ]a|security answer|recovery (?:key|code|phrase))\b[^\S\n]*(?:[:=]|is\b)/gi);
  // Birth dates: after the word, or anywhere below a heading that says it.
  const BORN = "\\b(?:born|birth ?(?:dates?|years?|months?)|(?:dates?|years?) of birth|birthdays?|d\\.? ?o\\.? ?b\\.?|fecha de nacimiento|nacid[oa]|nacimiento)";
  for (const x of [...m.matchAll(new RegExp(`${BORN}[^\\n]*`, 'gi'))]) { const line = m.slice(m.lastIndexOf('\n', x.index) + 1, x.index) + x[0]; if (digits(line) || !/\w {2,}\w|\t|\||,/.test(line)) continue; const from = x.index + x[0].length; const end = m.slice(from).search(/\n\s*\n/); const to = end < 0 ? m.length : from + end; for (const d of [...m.slice(from, to).matchAll(new RegExp(EDGE + DAY + TAIL, 'gi'))]) cover('born', from + d.index, from + d.index + d[0].length); }
  each('born', new RegExp(`${BORN}(?![a-z])[^\\d\\n${G}]{0,40}?\\n?[^\\d\\n${G}]{0,20}?(${DAY}|\\d{8}|${MON} \\d{1,2}(?:st|nd|rd|th)?\\b|\\d{1,2}[-/]\\d{4}|(?:19|20)\\d\\d)(?!\\d)`, 'gi'));
  // Signatures.
  each('sign', /\/s\/ ?[^\n]{2,40}/gi); each('sign', /(?:[Ss]igned|[Ss]ealed)(?: by|,)?:?\s+((?:[A-Z][\w.'-]*[ ]?){1,4})/g); restOrNext('sign', /^[^\S\n]*(?:[\w']+ ){0,3}(?:signature|signed|initials|firma)(?: of [\w ]{1,20})?[^\S\n]*(?:[:=]|(?=\n))/gim, (x) => /[a-z]/i.test(x) && x.trim().split(/\s+/).length < 6 && !/^\s*date/i.test(x));
  restOrNext('sign', /^[^\S\n]*(?:best|love|with thanks|yours(?: truly| sincerely| faithfully)?|yours (?:truly|sincerely|faithfully)|sincerely(?: yours)?|respectfully(?: submitted)?|(?:best|kind|warm)(?: regards| wishes)|regards|cordially|thank you|thanks|atentamente)[^\S\n]*,[^\S\n]*(?=\n)/gim, (x) => x.trim().length < 45 && x.trim().split(/\s+/).length < 6);
  // Addresses.
  restOrNext('address', /(?<!(?:e-?mail|web|ip) )\b(?:address|direcci[oó]n|domicilio)(?: line)?(?: \d)?[^\S\n]*[:=]/gi);
  const UNIT = '(?:,? *(?:(?:apt|apartment|unit|suite|ste|floor|fl|room|rm|lot|trailer|bldg|building)\\b\\.? *#?|#) ?[\\w-]+)*'; const DIR = '(?:n|s|e|w|ne|nw|se|sw|north|south|east|west)';
  const okSt = (g) => !g.toLowerCase().split(/[ ,]+/).slice(1).some((w, i) => NOT_ST.has(w) && !(i === 0 && w === 'the'));
  each('address', new RegExp(`\\b(?:one|two|three|four|five|six|seven|eight|nine|ten)(?: [A-Z][\\w'-]+){1,3} (?:Street|Avenue|Road|Lane|Drive|Court|Boulevard|Way|Place|Terrace|Circle|Parkway|Square|Plaza)\\b${UNIT}`, 'gi'), (g) => okSt(g));
  each('address', new RegExp(`(?<![\\w$.,/])(?:[NSEW]\\d+ ?[NSEW]\\d+|\\d{1,6}(?:-\\d{1,4})?[a-z]?)(?: 1/2)?(?: ${DIR}\\b\\.?)?(?: [\\w.'-]+){1,4}? (?:${SUF})\\b\\.?(?: ${DIR}\\b\\.?)?${UNIT}`, 'gi'), okSt);
  each('address', new RegExp(`(?<![\\w$.,/])\\d{1,6}[a-z]?(?: ${DIR}\\b\\.?)? (?:broadway|(?:calle|avenida|rue|via|avenue|av|paseo|camino) [\\w.'-]+(?: [A-Z][\\w'-]+)?|(?:n|s|e|w|north|south|east|west)\\.? \\d{1,3}(?:st|nd|rd|th)\\b|(?:(?:state|county|us|u\\.s\\.|old|township) )*(?:route|rte|rt|highway|hwy|road|cr|sr) \\d+[a-z]?)\\b${UNIT}`, 'gi'));
  each('address', /\b(?:p\.? ?o\.?|post office) *box *#? ?[\w-]+|\b(?:rural route|r\.?r\.?|hc) *\d+,? *box *\d+\w?|\b(?:county|state) (?:road|route|highway) \d+,? (?:box|lot|unit|apt) *\w+|\bcalle [\w'-]+(?: [\w'-]+)? \d+\b/gi);
  each('address', new RegExp(`(?<![A-Za-z.'-])(?:[A-Z][A-Za-z.'-]{1,30} ){0,2}[A-Z][A-Za-z.'-]{1,30},? (?:${STATES})\\.?,? +\\d{5}(?:-\\d{4})?(?![\\w-])`, 'g')); each('address', new RegExp(`(?<![a-z.'-])[a-z.'-]{1,30}(?: [a-z.'-]{1,30})?, ?(?:${STATES}) +\\d{5}(?:-\\d{4})?(?![\\w-])`, 'gi')); each('address', /\bzip(?: ?code)?:? *(\d{5}(?:-\d{4})?)\b/gi); each('address', /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b|\b[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}\b/g);
  for (const f of found.filter((x) => x.kind === 'address')) { const y = /^, ?[A-Z][\w'-]+(?: [A-Z][\w'-]+){0,2}(?=[ .]*(?:\n|$)|,)/.exec(m.slice(f.end)); if (y) { f.end += y[0].length; blank(f.at, f.end, G); } }
  // Shapes that say what they are without a word beside them.
  each('account', /(?<![\dA-Za-z])[A-Z]{2}\d\d(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?(?![\dA-Za-z])/g);
  each('ssn', /(?<![\dA-Za-z])(?:\d{3}|[Xx*•]{3})([- .]?)(?:\d{2}|[Xx*•]{2})\1\d{4}(?![\dA-Za-z])/g, (g, x) => { if (!x[1] && !/[Xx*•]/.test(g)) return false; cover('ssn', x.index, x.index + x[0].length); return false; });
  each('card', /(?<![\dA-Za-z])\d(?:[ -]?\d){12,18}(?![\dA-Za-z])/g, (g) => /^(?:\d{4}[ -]?){3}|^3\d{3}[ -]?\d{6}/.test(g)); each('card', /\b(?:exp(?:ires|iration|iry)?(?: date)?\.?|valid (?:thru|through)):? *(\d\d ?[/-] ?(?:\d{4}|\d\d))(?![/\d-])/gi);
  each('alien', /(?<![\dA-Za-z])A[- ]?\d{3}[- ]?\d{3}[- ]?\d{2,3}(?![\dA-Za-z])|\b(?:EAC|WAC|LIN|SRC|NBC|MSC|IOE|YSC)[- ]?\d[\d -]{8,12}\d\b|\bN00\d{8}\b/g);
  each('phone', /(?<![\dA-Za-z])\+\d(?:[ ().-]{0,2}\d){7,14}(?!\d)/g);
  // A word such as "account", then its number.
  for (const [kind, w] of LABELS) for (const x of [...m.matchAll(new RegExp(`(?<![\\w-])(?:${w})(?![a-z])(?:'s)?(${FILL}{0,14})`, 'gi'))]) {
    const said = x[1] ?? ''; const strong = /[:#=]|\b(?:number|n[uú]mero|no|num|nbr|id|code)\b/i.test(said) || /[#]|\b(?:id|pin|ssn|ein|itin|tin|vin|mrn|dl|iban|plates?)$|code$|#$/i.test(x[0].slice(0, x[0].length - said.length)); const a = x.index + x[0].length; let e = a; const tok = /[A-Za-z0-9*•]+/y; let pend = a;
    for (;;) { tok.lastIndex = pend; const y = tok.exec(m); if (!y) break; const z = y[0]; const joined = pend > a && /[-./_]/.test(m[pend - 1]); const after = m.slice(tok.lastIndex); const num = /[\d*•]/.test(z) || /^[Xx]{2,}$/.test(z); const lead = /^[A-Z]{1,4}$/.test(z) && /^[ -./]?[A-Z]{0,3}\d/.test(after); const link1 = /^[A-Za-z]{1,12}$/.test(z) && /^[-_/.][A-Za-z0-9]*\d/.test(after); if (!num && !joined && !lead && !link1) break; e = tok.lastIndex; if (/^(?:[-._/,]| ?[-/] ?)[A-Za-z0-9*•]/.test(after)) pend = e + /^ ?[-._/,] ?/.exec(after)[0].length; else if (/^ [A-Za-z0-9*•]/.test(after)) pend = e + 1; else break; }
    const v = m.slice(a, e); const n = digits(v); if (e > a && (n >= 3 || (strong && n >= 1 && bare(v).length >= 2) || /[*•]|[Xx]{3}/.test(v))) { cover(kind, a, e); continue; }
    const caps = /^[A-Z]{5,}\b/.exec(m.slice(a)); if (caps && /[#]|\b(?:number|no|num|id|code)\b/i.test(said)) cover(kind, a, a + caps[0].length);
  }
  each('other', /\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)[ ,-]+){3,}(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/gi);
  // Dates and amounts. New dates and money stay; full dates from years back are covered, because one may be a birth date.
  const now = today(); const yr = Number(now.slice(0, 4)); const yearIn = (d) => { const y = /(?:18|19|20)\d\d/.exec(d); if (y) return Number(y[0]); const q = Number(/(\d\d)$/.exec(d)?.[1] ?? 99); return q > (yr % 100) + 10 ? 1900 + q : 2000 + q; };
  const real = (d) => { const p = /^(\d+)[-/. ](\d+)[-/. ](\d+)$/.exec(d); if (!p) return true; const [x, y, z] = p.slice(1).map(Number); return p[1].length === 4 ? y >= 1 && y <= 12 && z >= 1 && z <= 31 : x >= 1 && y >= 1 && Math.max(x, y) <= 31 && Math.min(x, y) <= 12; };
  for (const x of [...m.matchAll(new RegExp(EDGE + DAY + TAIL, 'gi'))]) { if (!real(x[0]) || /^\d{1,2}([- .])\d{1,2}\1\d\d$/.test(x[0])) continue; const y = yearIn(x[0]); if (y <= yr - 5) cover('old', x.index, x.index + x[0].length); else if (y <= yr + 60) blank(x.index, x.index + x[0].length, OK); }
  for (const re of [/\$ ?\d{1,3}(?:,\d{3})*(?:\.\d\d?)?(?![\d,-])|\$ ?\d{1,7}(?:\.\d\d?)?(?![\d,-])/g, /(?<![\w.,/-])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\w,-])/g, /(?<![\w.,/-])\d{1,7}\.\d{1,2}(?![\w-]|[.,/]\d)/g, /(?<![\w./-])(?:19|20)\d\d ?[-/] ?(?:(?:19|20)\d\d|\d\d)(?![\w/-])/g, /(?<![\w-])(?:Q[1-4]|FY|H[12])[- ]?20\d\d\b/gi, /(?<![\w-])\d{1,2}:\d\d(?::\d\d)?(?: ?[ap]m)?/gi, /(?<![\w-])(?:1040|1065|1095|1098|1099|1120)(?:-[A-Z]{1,4})?(?![\w-])/g, /(?<![\w./-])\d{1,5} ?(?:mg|mcg|ml|lbs?|oz|ft|mi|miles|kwh|kw|gb|mb|sq)\b/gi]) for (const x of [...m.matchAll(re)]) blank(x.index, x.index + x[0].length, OK);
  // Everything else that is long, whatever it is.
  each('tax', /(?<![\dA-Za-z])\d{2}-\d{7}(?![\dA-Za-z])/g); each('phone', /(?<![\dA-Za-z])(?:1[ .-]?)?\(?\d{3}\)?[ .\/-]{0,3}\d{3} ?[ .-] ?\d{4}(?: ?(?:x|ext\.?|extension) ?\d{1,6})?(?![\dA-Za-z])|(?<![\w.-])\d{3}[-.]\d{4}(?![\w-])/gi);
  each('other', /(?<![A-Za-z0-9])(?:[A-Z]{1,3} ?)?\d+[A-Z]{0,3}(?:(?: ?[-._/,] ?| |-\n)[A-Z]{0,3}\d+[A-Z]{0,3})+(?![A-Za-z0-9])/g, (g) => digits(g) >= (/[-._/,]/.test(g) ? 5 : 7));
  each('other', /(?<![A-Za-z0-9])[A-Za-z0-9*•]+(?:[-._/,][A-Za-z0-9*•]+)*(?![A-Za-z0-9])/g, (g) => digits(g) >= 5 || (digits(g) >= 2 && /[*•]{2}|[Xx]{3}/.test(g)) || (/^[A-Z]{1,4}-?\d{4}$|^\d{4}-?[A-Z]{2,4}$/.test(g) && !/^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|FY|AD|BC)/.test(g)));
  found.sort((a, b) => a.at - b.at); for (const f of found) { f.text = t.slice(f.at, f.end); f.near = plain.slice(plain.lastIndexOf('\n', f.at - 1) + 1, f.at); for (const o of found) if (o !== f && o.end <= f.at) f.near = f.near.replace(t.slice(o.at, o.end), '...'); f.near = f.near.replace(/[\s:#,.-]+$/, '').split(/\s+/).slice(-4).join(' '); }
  return { t, found };
}

/** The copy to share. `keep` is a kind to leave showing, `show` the exact things to uncover, `also` more words to cover. */
export function coverUp(words, { keep = null, show = '', also = '' } = {}) {
  const { t, found } = findPrivate(words); const odd = []; const list = (x) => String(x ?? '').split(/[;\n]|,(?!\d)/).map((y) => y.trim()).filter(Boolean); const open = new Set(found.filter((f) => f.kind === keep));
  for (const w of list(show)) { const b = bare(w); if (!b) continue; const same = found.filter((f) => bare(f.text) === b); const part = same.length ? same : b.length >= 3 ? found.filter((f) => bare(f.text).includes(b)) : []; const kinds = new Set(part.map((f) => bare(f.text))); if (!part.length) odd.push(`"${w}" isn't one of the covered things`); else if (kinds.size > 1) odd.push(`"${w}" fits ${kinds.size} covered things. Type more of the one you want`); else for (const f of part) open.add(f); }
  // Words the person asked to cover win over everything they left showing.
  const more = list(also).filter((w) => w.length > 1 || odd.push(`"${w}" is too short to cover`) < 0); const hits = new Map(more.map((w) => [w, 0])); const spans = found.filter((f) => !open.has(f)).map((f) => ({ ...f }));
  for (const w of more) for (const x of t.matchAll(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi'))) { const at = x.index; const end = at + x[0].length; hits.set(w, hits.get(w) + 1); if (spans.some((q) => q.at <= at && q.end >= end)) continue; const cross = spans.filter((q) => q.at < end && q.end > at); const one = { at: Math.min(at, ...cross.map((q) => q.at)), end: Math.max(end, ...cross.map((q) => q.end)), kind: cross[0]?.kind ?? 'own', text: x[0], near: '' }; for (const q of cross) spans.splice(spans.indexOf(q), 1); spans.push(one); }
  for (const [w, n] of hits) if (!n) odd.push(`"${w}" isn't on the page, so nothing was covered for it`);
  spans.sort((a, b) => a.at - b.at); let out = ''; let at = 0; const bits = []; for (const q of spans) { bits.push(t.slice(at, q.at)); out += `${t.slice(at, q.at)}[${KINDS[q.kind]?.[1] ?? 'words'} covered]`; at = q.end; } bits.push(t.slice(at)); out += t.slice(at);
  const left = [...new Set(bits.flatMap((x) => x.match(/[$(+]?[\w*][\w*.,/:-]*/g) ?? []).map((x) => x.replace(/[.,:/-]+$/, '')).filter((x) => digits(x) >= 3))];
  return { text: out, spans, open: [...open], left, odd };
}
