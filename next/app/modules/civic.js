// Shared by the seven Government modules: names, dates, links, letters and the plain-word texts they all use.
import { addTo, asDay, daysBetween, nice, niceTime, today as now } from '../core/dates.js';
import { mailing } from '../core/letters.js';
import { STATES, placeChain, placeName } from '../core/places.js';
import { closedOn } from '../core/closed.js';
import { hoursOn } from './community.js';

export { addTo, asDay, daysBetween, nice, niceTime, mailing, STATES, placeName };
export const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? 0 : Number(v));
export const usd = (n, cents = null) => { const v = num(n); const c = cents ?? (Math.abs(v) < 1000 && Math.round(v * 100) % 100 !== 0); return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 })}`; };
export const big = (n) => { const v = num(n); return v >= 1e9 ? `$${(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)} million` : usd(v, false); };
export const many = (n, one, more = `${one}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : more}`;
export const list = (l) => (l.length < 2 ? l.join('') : l.length === 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const flat = (...l) => l.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== '' && x !== 0);
export const by = (f, down = false) => (a, b) => { const x = f(a) ?? ''; const y = f(b) ?? ''; return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1); };
export const sum = (l, f) => l.reduce((s, x) => s + num(f ? f(x) : x), 0);
export const low = (s) => (s ? (/^I(['’ ]|$)/.test(s) ? s : s[0].toLowerCase() + s.slice(1)) : '');
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const trim = (s) => String(s ?? '').trim().replace(/[.!?]+$/, '');
export const lines = (s) => String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
export const real = (u) => /^https:\/\//.test(u ?? '') && !/\.example\.(org|com|net|edu)(\/|$)/.test(u);
/** Sample pages are made up, so a button to one would lead nowhere. Those fall back to the official page given. */
export const link = (label, url, fallback = null, fallbackLabel = null) => (real(url) ? { label, url } : fallback ? { label: fallbackLabel ?? label, url: fallback } : null);
export const uniqLinks = (...l) => { const seen = new Set(); return flat(...l).filter((x) => !seen.has(x.url) && seen.add(x.url)).slice(0, 5); };
export const site = (u) => String(u ?? '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
export const inDays = (d, today = now()) => { const n = daysBetween(today, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`; };

export const person = (store, id) => { const p = store.get('People', id); return p ? [p.Prefix, p.KnownBy || p.FirstName, p.LastName].filter(Boolean).join(' ') : ''; };
export const org = (store, id) => store.get('Organizations', id)?.Name ?? '';
export const bodyName = (store, id) => org(store, store.get('GovernmentBodies', id)?.OrganizationID);
export const key = (store, table, k) => store.byKey(table, k);
export const idOf = (store, table, k) => store.byKey(table, k)?.ID ?? null;
export const issueName = (store, id) => store.get('Issues', id)?.Name ?? '';
export const lawName = (l) => (!l ? '' : l.LawType === 'Ballot measure' || !l.Citation ? l.Name : `${l.Name} (${l.Citation})`);

// ---- Word matching ---------------------------------------------------------------------------------------------
const LITTLE = new Set('a an and are as at be but by can do does for from had has have how i if in into is it its me my no not of on or our so that the their them there they this to was we what when where which who why will with you your too much very just all any some am im ive been being were wasnt wont cant dont isnt didnt doesnt arent hasnt wouldnt should would could may might about while got he she him her who whose please okay ok also only really still again'.split(' '));
export const plain = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
export const stem = (w) => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(x|ch|sh|ss)es$/, '$1').replace(/(?<!s)s$/, '').replace(/(ing|ed)$/, '').replace(/([^aeiouls])\1$/, '$1').replace(/(?<=.{4})e$/, '') : w.length === 4 ? w.replace(/(?<!s)s$/, '') : w);
export const words = (s) => [...new Set(plain(s).split(' ').filter((w) => w.length > 1 && !LITTLE.has(w)).map(stem))];
/** How many of the words you typed are in a text. */
export const hits = (asked, text) => { const t = new Set(plain(text).split(' ').map(stem)); return words(asked).filter((w) => t.has(w)).length; };
/** Words so common that one of them alone doesn't settle anything: "marriage license" isn't a dog license. */
const LOOSE = new Set(words('get report change replace renew card license permit bill price cost rate street road city county state federal form file case rule law office pay money help complain complaint home house late fix need lost new apply ask court start business company year keep build run put use make buy raise lower go want find people person someone copy paper papers problem local government vote votes voting election ballot public high low down name close open big old bad good broken broke fell late long time day use set count thing stuff way right work live person city town state'));
/** One slip of the keys in a longer word ("certifcate"), or two in a long one. */
const slips = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
export const closeTo = (w, known) => { if (w.length < 6) return null; const max = w.length > 8 ? 2 : 1; let best = null; for (const k of known) if (k.length > 4 && k[0] === w[0] && Math.abs(k.length - w.length) <= max) { const n = slips(w, k); if (n <= max && (!best || n < best.n)) best = { k, n }; } return best?.k ?? null; };
/** Words that ask for nothing in particular. */
const VAGUE = new Set(words('help problem people person someone something need want money paper papers local government thing stuff question office new get find bad good idea work'));
const stems = new WeakMap(); const byStem = (m) => { if (!stems.has(m)) stems.set(m, Object.fromEntries(Object.entries(m).map(([k, v]) => [stem(k), v]))); return stems.get(m); };
/** How much of what was typed has to match before a tool gives one answer. Below this it says "not sure" and lists the closest. */
export const SURE = 0.6;
/** Finds rows by everyday words, best first: [{ x, score, share }]. share is how much of what was typed the row covers, so a tool can say "not sure" instead of a wrong answer.
 *  textOf gives [title, other words]; also maps a typed word to others that mean the same. */
export const find = (asked, l, textOf, also0 = {}) => { const also = byStem(also0); const rows = l.map((x) => { const [a, b = ''] = [textOf(x)].flat(); return { x, ta: new Set(plain(a).split(' ').map(stem)), tb: new Set(plain(b).split(' ').map(stem)) }; }); const known = new Set(rows.flatMap((r) => [...r.ta, ...r.tb])); const ws = words(asked).map((w) => (known.has(w) || also[w] || LOOSE.has(w) ? w : closeTo(w, known) ?? w)).map((w) => [w, ...words(also[w] ?? '')]); if (!ws.length) return []; const loose = ws.every(([w]) => LOOSE.has(w)); const weigh = (w) => (LOOSE.has(w) && !loose ? 0.25 : 1); const all = ws.reduce((s, [w]) => s + weigh(w), 0); const sure = (n) => (loose && ws.length > 1 && n < all ? 0.4 : 1) * (n / all); if (ws.every(([w]) => VAGUE.has(w))) return []; return rows.map(({ x, ta, tb }) => { let score = 0; let got = 0; for (const alt of ws) { const n = weigh(alt[0]); const t = alt.some((w) => ta.has(w)); if (t || alt.some((w) => tb.has(w))) { got += n; score += n * (t ? 1.5 : 1); } } return { x, score, share: sure(got) }; }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score); };
/** Everyday words for the errands offices list. */
export const SAME = { ssn: 'social security number', foodstamp: 'snap', stamp: 'snap', ebt: 'snap', bmv: 'license', dmv: 'license', garbage: 'trash', layoff: 'unemployment', fired: 'unemployment', wed: 'marriage', married: 'marriage', marry: 'marriage', deer: 'animal', dog: 'dog animal', cat: 'animal', deceased: 'death died', dead: 'dead', visa: 'immigration', citizenship: 'immigration citizen', move: 'move address', moved: 'move address', shutoff: 'electric gas', speed: 'speed traffic', speeding: 'speed ticket' };
export const best = (asked, l, textOf) => l.map((x) => [x, hits(asked, textOf(x))]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([x]) => x);

// ---- Places ----------------------------------------------------------------------------------------------------
/** A ZIP you saved knows its state through its address or its county. */
const STATE_OF_ZIP = (store, k) => { if (!/^postal:/.test(k)) return null; for (const p of store.where('SavedPlaces', { PlaceKey: k })) { const a = store.get('Addresses', p.AddressID); if (a?.StateKey) return a.StateKey; if (p.CountyKey) return stateOf(store, p.CountyKey); } return store.all('Addresses').find((a) => a.StateKey && k.endsWith(`-${a.PostalCodeText}`))?.StateKey ?? null; };
export const stateOf = (store, placeKey) => { const k = String(placeKey ?? ''); if (/^state:/.test(k)) return k; const code = STATE_OF_ZIP(store, k); if (code) return code; const known = placeChain(k).find((x) => /^state:/.test(x)); if (known) return known; const zip = /postal:US-(\d{5})/.exec(k)?.[1]; if (zip) { const z = Number(zip.slice(0, 3)); return z >= 430 && z <= 459 ? 'state:US-OH' : z >= 800 && z <= 816 ? 'state:US-CO' : z >= 100 && z <= 149 ? 'state:US-NY' : z >= 150 && z <= 196 ? 'state:US-PA' : z >= 480 && z <= 499 ? 'state:US-MI' : null; } const c = /county:US-(\d\d)/.exec(k)?.[1]; return { 39: 'state:US-OH', '08': 'state:US-CO', 36: 'state:US-NY', 42: 'state:US-PA', 26: 'state:US-MI' }[c] ?? null; };
/** The districts one of your places is in today. What the Census said for the exact address wins over the usual district of the ZIP. */
export const districtsOf = (store, placeId, today = now()) => { const l = store.where('PlaceDistricts', { SavedPlaceID: placeId }).filter((d) => !d.ValidUntilDate || d.ValidUntilDate > today); const exact = new Set(l.filter((d) => d.Key.startsWith('addr:')).map((d) => d.DistrictType)); return l.filter((d) => !(d.Key.startsWith('about:') && exact.has(d.DistrictType))); };
export const stateName = (k) => { if (!k) return 'Your state'; const c = String(k ?? '').split('-').at(-1); return k === 'state:CA-ON' ? 'Ontario' : STATES.find((s) => s.code === c)?.name ?? placeName(k) ?? c; };
export const RULE_STATES = ['state:US-OH', 'state:US-CO', 'state:US-NY', 'state:US-PA', 'state:US-MI', 'state:CA-ON'];
/** Every state, since people live in all of them. One without rules saved says so. */
export const stateOptions = () => [...STATES.map((x) => ({ value: x.key, label: x.name })), { value: 'state:CA-ON', label: 'Ontario' }];
export const homePlace = (store) => store.byKey('SavedPlaces', 'place-home') ?? store.where('SavedPlaces', (p) => p.IsDefault)[0] ?? store.all('SavedPlaces')[0] ?? null;
/** The state you live in, from your own place, or null: nothing is ever guessed. */
export const homeState = (store) => { const p = homePlace(store); return stateOf(store, p?.PlaceKey) ?? store.get('Addresses', p?.AddressID)?.StateKey ?? store.where('Homes', (h) => !h.MoveOutDate).map((h) => stateOf(store, h.PlaceKey) ?? store.get('Addresses', h.AddressID)?.StateKey).find(Boolean) ?? null; };

// ---- Officials -------------------------------------------------------------------------------------------------
export const serving = (store, today = now()) => store.all('OfficeHolders').filter((h) => !h.EndDate || h.EndDate > today);
export const holderOf = (store, officeId, today = now()) => serving(store, today).find((h) => h.OfficeID === officeId) ?? null;
export const seat = (store, h) => store.get('Offices', h?.OfficeID);
export const who = (store, h) => (h ? person(store, h.PersonID) : '');
export const party = (store, h) => { const p = store.get('PoliticalParties', h?.PoliticalPartyID); return p ? org(store, p.OrganizationID) || p.Abbreviation : 'No party'; };
export const phoneOf = (store, h, casework = false) => { const l = store.where('OfficeHolderOffices', { OfficeHolderID: h?.ID }).filter((o) => o.Phone).sort(by((o) => (casework && o.TakesCasework ? 0 : 1) * 10 + num(o.SortOrder))); return l[0] ?? null; };
/** What a kind of office does, for seats with no text of their own: the row for your state wins over the national one. */
export const kindOf = (store, o) => {
  const own = store.get('OfficeKinds', o?.OfficeKindID); const all = store.all('OfficeKinds'); const state = own && o.StateKey && all.find((k) => k.Name === own.Name && k.Level === own.Level && k.PlaceKey === o.StateKey); if (state || own) return state || own;
  const t = plain(`${o?.Title ?? ''} ${o?.Name ?? ''}`); return all.filter((k) => lines(String(k.TitleWords ?? '').replace(/,/g, '\n')).some((w) => t.includes(plain(w).trim()))).sort((a, b) => (b.PlaceKey === o?.StateKey) - (a.PlaceKey === o?.StateKey))[0] ?? null;
};
export const guideFor = (store, o) => { const k = kindOf(store, o); const national = k && store.all('OfficeKinds').find((x) => x.Name === k.Name && x.Level === k.Level && x.PlaceKey === 'country:US'); const f = (c) => k?.[c] ?? national?.[c] ?? 'Ask the clerk.'; return { kind: k, does: f('WhatItDoes'), cannot: f('WhatItCannotDo'), removed: f('HowRemoved'), vacancy: f('HowVacancyFilled') }; };

/** How an official's vote compares with your own position on the same bill. Raw votes, never a grade. */
export const SIDE = { For: 'Yea', 'Leaning for': 'Yea', Against: 'Nay', 'Leaning against': 'Nay' };
export function myVotes(store) {
  const out = new Map(); for (const p of store.all('Positions').slice().sort(by((x) => x.RecordedDate))) { const side = SIDE[p.Stance]; if (!side) continue; const vs = p.VoteID ? [store.get('Votes', p.VoteID)] : p.LawID ? store.where('Votes', (v) => v.LawID === p.LawID && !v.IsProcedural) : []; for (const v of vs) if (v) out.set(v.ID, { side, p, vote: v }); } return out;
}

// ---- Days offices are closed --------------------------------------------------------------------------------------
const nth = (y, m, wd, n) => { const first = new Date(y, m - 1, 1).getDay(); return `${y}-${String(m).padStart(2, '0')}-${String(1 + ((wd - first + 7) % 7) + (n - 1) * 7).padStart(2, '0')}`; };
const lastMon = (y, m) => { const days = new Date(y, m, 0).getDate(); const wd = new Date(y, m - 1, days).getDay(); return `${y}-${String(m).padStart(2, '0')}-${String(days - ((wd - 1 + 7) % 7)).padStart(2, '0')}`; };
const seen = (d) => { const [y, m, x] = d.split('-').map(Number); const wd = new Date(y, m - 1, x).getDay(); return wd === 6 ? addTo(d, -1, 'days') : wd === 0 ? addTo(d, 1, 'days') : d; };
export const holidays = (y) => [
  [seen(`${y}-01-01`), 'New Year\'s Day'], [nth(y, 1, 1, 3), 'Martin Luther King Jr. Day'], [nth(y, 2, 1, 3), 'Presidents\' Day'], [lastMon(y, 5), 'Last Monday in May'], [seen(`${y}-06-19`), 'Juneteenth'], [seen(`${y}-07-04`), 'Independence Day'], [nth(y, 9, 1, 1), 'Labor Day'], [nth(y, 10, 1, 2), 'Columbus Day or Indigenous Peoples\' Day'], [seen(`${y}-11-11`), 'November 11 holiday'], [nth(y, 11, 4, 4), 'Thanksgiving'], [seen(`${y}-12-25`), 'Christmas Day']];
const computed = (d) => { const y = Number(d.slice(0, 4)); return [...holidays(y), ...holidays(y + 1)].find(([x]) => x === d)?.[1] ?? null; };
/** The closed-days list decides where it reaches. Days outside it use the legal holidays worked out above. */
const covered = (store, d) => { const l = store.where('ClosedDays', { WhoCloses: 'Federal offices' }).map((c) => c.ClosedDate ?? c.HolidayDate).filter(Boolean).sort(); return l.length > 0 && d >= l[0] && d <= l.at(-1); };
export const holidayOn = (d, store = null, group = 'Federal offices') => { if (!store || !covered(store, d)) return computed(d); const why = closedOn(store, d, group); return why === 'a Saturday' || why === 'a Sunday' ? null : why; };
export const weekdayOf = (d) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).getDay(); };
export const isOpenDay = (d, store = null, group) => { const w = weekdayOf(d); return w !== 0 && w !== 6 && !holidayOn(d, store, group); };
export const nextOpen = (d, store = null, group) => { let x = d; for (let i = 0; i < 14 && !isOpenDay(x, store, group); i++) x = addTo(x, 1, 'days'); return x; };
export const lastOpen = (d, store = null, group) => { let x = d; for (let i = 0; i < 14 && !isOpenDay(x, store, group); i++) x = addTo(x, -1, 'days'); return x; };
export const openDays = (d, n, store = null, group) => { let x = d; for (let left = n; left > 0;) { x = addTo(x, 1, 'days'); if (isOpenDay(x, store, group)) left--; } return x; };
export const openDaysBetween = (a, b, store = null, group) => { let n = 0; for (let x = addTo(a, 1, 'days'); x <= b && n < 2000; x = addTo(x, 1, 'days')) if (isOpenDay(x, store, group)) n++; return n; };
export const countFrom = (d, n, unit, store = null) => (unit === 'Business days' || unit === 'Working days' ? openDays(d, n, store) : addTo(d, n, unit === 'Years' ? 'years' : unit === 'Months' ? 'months' : 'days'));

// ---- Letters ---------------------------------------------------------------------------------------------------
export const homeAddress = (store) => { const p = homePlace(store); return (p?.AddressID && mailing(store, p.AddressID)) || ''; };
export const myPhone = (store) => { const me = store.me()?.ID; return store.where('PersonPhones', { PersonID: me })[0]?.Phone ?? ''; };
export const signOff = (store, address = true) => flat(person(store, store.me()?.ID), address && homeAddress(store)).join('\n');
export const letter = (store, { to, about, body, today, address = true }) => flat(nice(today), to, about && `About: ${about}`, lines(body), `Thank you,\n${signOff(store, address)}`).join('\n\n');
/** Every fact row says when somebody last read its page. An empty date is never called checked. */
export const seenOn = (r, f = 'CheckedDate') => (r?.[f] ? `Checked ${nice(r[f])}` : 'Not checked yet');
export const source = (r, name = null) => { const n = name ?? r?.SourceName ?? (real(r?.SourceURL) ? site(r.SourceURL) : ''); return flat(n, seenOn(r)).join('. '); };
/** A word in plain English: the word itself, then its other forms, then the closest meaning. */
/** The word inside a question ("what is a caucus"), or one typed with a slip. Never a word that only shows up in another one's meaning. */
const inOrder = (q, l, forms) => { const asked = words(q); const all = l.flatMap((w) => [w.Word.toLowerCase(), ...forms(w)].filter(Boolean).map((f) => ({ w, f: words(f) }))).filter((x) => x.f.length).sort((a, b) => b.f.length - a.f.length); const known = new Set(all.flatMap((x) => x.f)); const fixed = new Set(asked.map((a) => (known.has(a) ? a : closeTo(a, known) ?? a))); const hit = all.find((x) => x.f.every((f) => fixed.has(f))); return hit && hit.f.length / fixed.size >= 0.5 ? hit.w : null; };
export const wordFor = (store, asked, topics = null) => { const q = trim(asked).toLowerCase(); if (!q) return null; const l = store.all('PlainWords').filter((w) => !topics || topics.includes(w.WordTopic)); const forms = (w) => String(w.OtherForms ?? '').toLowerCase().split(',').map((x) => x.trim()); return l.find((w) => w.Word.toLowerCase() === q || forms(w).includes(q)) ?? l.find((w) => q.length > 2 && ` ${w.Word.toLowerCase()} ${forms(w).join(' ')}${q.length > 4 ? '' : ' '}`.includes(` ${q}${q.length > 4 ? '' : ' '}`)) ?? inOrder(q, l, forms) ?? null; };
/** The steps of a ready-made list, in order. */
export const stepsOf = (store, templateId) => (templateId ? store.where('TaskTemplateItems', { TaskTemplateID: templateId }).sort(by((x) => num(x.SortOrder))).map((x) => `${trim(x.Name)}.`) : []);
export const townOf = (store) => { const p = homePlace(store); const a = store.get('Addresses', p?.AddressID); return a?.CityText ?? placeName(p?.PlaceKey) ?? ''; };
/** Your city's own office, and the number that came from its official page. */
export const cityHall = (store) => store.all('GovernmentBodies').find((g) => /City or town/.test(g.BodyType ?? '')) ?? null;
export const yesNo = (v) => (v ? 'Yes' : 'No');
export const when = (ms) => (typeof ms === 'number' ? `${nice(asDay(ms), { weekday: true })} at ${niceTime(ms)}` : ms ? nice(ms, { weekday: true }) : '');
export const FAMILY = ['p-rowan', 'p-morgan', 'p-elliott', 'p-newt', 'p-agatha', 'p-ash'];
export const familyPick = (store, keys = FAMILY) => keys.map((k) => store.byKey('People', k)).filter(Boolean).map((p) => ({ value: p.ID, label: person(store, p.ID) }));
export const age = (p, today = now()) => { const b = p?.Birthdate; if (!b) return null; const [y, m = '01', d = '01'] = String(b).split('-'); const [ty, tm, td] = today.split('-'); return Number(ty) - Number(y) - (`${tm}-${td}` < `${m}-${d}` ? 1 : 0); };

/** Links from any record keep the ID as text, so compare as text. */
export const same = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
/** How you open a letter to someone in a seat. */
export const honor = (store, h) => { const last = who(store, h).split(' ').at(-1); const o = store.get('Offices', h?.OfficeID); const t = h?.AddressAs ?? kindOf(store, o)?.LetterTitle ?? ''; return t.includes(last) ? t : `${t} ${t.trim().startsWith('The Honorable') ? who(store, h) : last}`.trim(); };
/** The calendar new plans go on: yours first. */
export const calOf = (store) => (store.byKey('Calendars', 'cal-me') ?? store.all('Calendars')[0])?.ID ?? null;

// ---- Hours, closings and papers --------------------------------------------------------------------------------------
const GROUP = { National: 'Federal offices', Federal: 'Federal offices', State: 'State offices', County: 'County offices', Local: 'City offices' };
/** Whose holidays an office keeps. */
export const closerOf = (store, g) => (/post office/i.test(g?.OfficeType ?? '') ? 'Mail' : /licens/i.test(g?.OfficeType ?? '') ? 'State offices' : GROUP[store.get('GovernmentBodies', g?.GovernmentBodyID)?.JurisdictionLevel] ?? 'Federal offices');
/** One office on one day: { text, start, closed }. Its own closed days win, then the holidays its group keeps, then its hours. */
export function officeDay(store, e, d, group) {
  const own = e?.OrganizationID && store.where('ClosedDays', { WhoCloses: 'One office' }).find((c) => c.OrganizationID === e.OrganizationID && (c.ClosedDate ?? c.HolidayDate) === d); if (own && !own.ClosesEarlyAt) return { text: `Closed for ${low(own.Name)}`, closed: true };
  const h = holidayOn(d, store, group); if (h) return { text: `Closed for ${h === 'Last Monday in May' ? 'the May holiday' : h}`, closed: true };
  const x = hoursOn(store, e, d); if (x.unknown) return { text: '', closed: false }; if (!x.spans.length) return { text: 'Closed', closed: true };
  const say = (m) => (m === 720 ? 'noon' : clock(m)); return { text: `${x.spans.map(([a, b]) => `${say(a)} to ${say(b)}`).join(', ')}${own?.ClosesEarlyAt ? `, closing early for ${low(own.Name)}` : ''}`, start: x.spans[0][0], closed: false };
}
const clock = (m) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const ID_TYPES = ["Driver's license", 'State ID', 'REAL ID', 'Passport', 'Passport card'];
/** Everything one person has on file that could answer a request for papers. */
export function papersOnFile(store, who, caseKey = null) {
  const me = store.me()?.ID; const mine = (id) => same(id ?? me, who); return [
    ...store.where('PersonDocuments', (d) => mine(d.PersonID) && ['Active', 'Renewing'].includes(d.Status)).map((d) => ({ table: 'PersonDocuments', id: d.ID, key: d.Key, name: d.Name, type: d.DocumentType, words: d.Name ?? '', date: d.IssueDate ?? null, until: d.ExpirationDate ?? null })),
    ...store.where('Attachments', (a) => (a.PersonID ? same(a.PersonID, who) : caseKey && a.EntityType === 'BenefitCases' && a.EntityKey === caseKey)).map((a) => ({ table: 'Attachments', id: a.ID, key: a.Key, name: a.Name || a.FileName, type: a.DocumentType, words: `${a.Name ?? ''} ${a.FileName ?? ''}`, date: a.DocumentDate ?? null, until: a.ExpirationDate ?? null })),
    ...store.all('PayStubs').filter((p) => p.PayDate && mine(store.get('IncomeSources', p.IncomeSourceID)?.PersonID)).map((p) => ({ table: 'PayStubs', id: p.ID, key: p.Key, name: 'Pay stub', type: 'Statement', words: 'pay stub', date: p.PayDate }))];
}
/** What an errand or a program asks you to bring, each with what you already have: { label, state, hit, need, note, row }. Either-or papers count once. */
export function papersFor(store, reqs, who, today = now(), caseKey = null) {
  const have = papersOnFile(store, who, caseKey); const one = (r) => {
    const w = String(r.MatchWords ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean); const id = /photo id/i.test(`${r.Label} ${r.OneOfGroup ?? ''}`);
    const l = r.RequirementType !== 'Document' ? [] : have.filter((d) => (id ? ID_TYPES.includes(d.type) : w.length ? w.some((x) => d.words.toLowerCase().includes(x)) && (d.table !== 'PersonDocuments' || d.type === r.DocumentType) : d.type === r.DocumentType)).sort(by((d) => d.date, true)); const hit = l[0] ?? null;
    const old = hit && ((r.MaxAgeDays && hit.date && daysBetween(hit.date, today) > r.MaxAgeDays) || (hit.until && hit.until < today)); return { row: r, label: r.Label, need: !!r.IsRequired, hit, state: !hit ? 'Missing' : old ? 'Too old' : 'Ready' };
  };
  const out = []; const groups = new Set(); const rank = { Ready: 0, 'Too old': 1, Missing: 2 };
  for (const r of reqs) { if (!r.OneOfGroup) { out.push(one(r)); continue; } if (groups.has(r.OneOfGroup)) continue; groups.add(r.OneOfGroup); const l = reqs.filter((x) => x.OneOfGroup === r.OneOfGroup).map(one).sort((a, b) => rank[a.state] - rank[b.state]); out.push(l.length > 1 && l[0].state === 'Missing' ? { ...l[0], label: `${r.OneOfGroup}: ${l.map((x) => low(x.label)).join(', or ')}` } : l[0]); }
  return out.map((x) => ({ ...x, note: flat(x.row.MustBeOriginal && x.row.RequirementType === 'Document' && 'The original, not a copy', x.row.MaxAgeDays && `From the last ${x.row.MaxAgeDays >= 180 ? many(Math.round(x.row.MaxAgeDays / 30.4), 'month') : many(x.row.MaxAgeDays, 'day')}`, x.row.AppliesWhenText && `Only if: ${low(trim(x.row.AppliesWhenText))}`, x.row.Notes).join('. ') }));
}

/** The family's own records that one "could affect me" point describes. */
export const recordsHit = (store, p) => { let f = {}; try { f = JSON.parse(p.AffectsFilters ?? '{}'); } catch { f = {}; } if (!p.AffectsTable || !store.tables.has(p.AffectsTable)) return []; return store.all(p.AffectsTable).filter((r) => !r.EndDate && r.Status !== 'Ended' && Object.entries(f).every(([k, x]) => r[k] === x)); };
const LIVE_LAW = ['Introduced', 'In committee', 'Passed chamber', 'Passed both chambers', 'Sent to executive', 'On the ballot', 'Comment open', 'Enacted', 'Final'];
/** What a bill or rule touches in this family, read from their own records: homes, work, children in school, requests, passports. */
export function lawTouches(store, law, today) {
  const out = []; const add = (t) => { if (t && !out.includes(t)) out.push(t); }; const text = plain(`${law.WhoItAffects ?? ''} ${law.Summary ?? ''}`); const says = (re) => re.test(text); const fam = familyPick(store).map((f) => store.get('People', f.value));
  for (const p of store.where('IssuePoints', { IssueID: law.IssueID, PointType: 'Could affect me' })) if (law.IssueID) for (const r of recordsHit(store, p)) if (p.AffectsTable !== 'Homes' || !law.WhoItAffects || /\b(home|homes|homeowners?|tax|taxes)\b/i.test(law.WhoItAffects)) add(`${store.title(p.AffectsTable, r)}: ${low(p.PointText.replace(/[.]$/, ''))}`);
  if (says(/\bschool students\b|\bstudents\b/)) for (const p of fam) { const a = age(p, today); if (a >= 5 && a <= 18) add(`${p.KnownBy ?? p.FirstName}, ${a}, is of school age`); }
  if (says(/\brent(ers|al|ed)?\b|\blandlords?\b|\btenants?\b/)) for (const l of store.all('Leases').filter((x) => x.Status === 'Active')) add(`${store.title('Leases', l)}: a lease on file`);
  if (says(/\bpassports?\b/)) for (const d of store.where('PersonDocuments', { DocumentType: 'Passport' }).filter((x) => x.ExpirationDate && x.ExpirationDate <= addTo(today, 12, 'months') && x.ExpirationDate >= today)) add(`${store.title('PersonDocuments', d)} runs out ${nice(d.ExpirationDate)}`);
  if (says(/\brecords request|\boffice for records\b/)) for (const r of store.all('RecordsRequests').filter((x) => /public/i.test(x.RequestType ?? '') && !x.ReceivedDate && !['Received', 'Denied', 'Closed', 'Withdrawn'].includes(x.Status))) add(`You are waiting on "${r.Subject ?? r.AgencyName}"`);
  return out;
}
/** Every open bill, rule and ballot question that touches this family, with the next day that counts. */
export const lawsThatTouch = (store, today) => store.all('Laws').filter((l) => LIVE_LAW.includes(l.Status) && !(l.EffectiveDate && l.EffectiveDate < today)).map((law) => { const vote = store.get('Elections', law.ElectionID)?.ElectionDate; const [on, what] = law.CommentsCloseDate >= today ? [law.CommentsCloseDate, 'Comments close'] : vote >= today && law.Status === 'On the ballot' ? [vote, 'You vote'] : law.EffectiveDate ? [law.EffectiveDate, ['Enacted', 'Final'].includes(law.Status) ? 'Starts' : 'Would start'] : [null, law.NextStepText ?? 'No date yet']; return { law, on, what, hits: lawTouches(store, law, today) }; }).filter((x) => x.hits.length).sort((a, b) => ((a.on ?? '9') < (b.on ?? '9') ? -1 : 1));
