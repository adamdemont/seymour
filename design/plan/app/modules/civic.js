// Shared by the seven Government modules: names, dates, links, letters and the plain-word texts they all use.
import { addTo, asDay, daysBetween, nice, niceTime, today as now } from '../core/dates.js';
import { mailing } from '../core/letters.js';
import { STATES, placeName } from '../core/places.js';

export { addTo, asDay, daysBetween, nice, niceTime, mailing, STATES, placeName };
export const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? 0 : Number(v));
export const usd = (n, cents = null) => { const v = num(n); const c = cents ?? (Math.abs(v) < 1000 && Math.round(v * 100) % 100 !== 0); return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 })}`; };
export const big = (n) => { const v = num(n); return v >= 1e9 ? `$${(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)} million` : usd(v, false); };
export const many = (n, one, more = `${one}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : more}`;
export const list = (l) => (l.length < 2 ? l.join('') : l.length === 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const flat = (...l) => l.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== '' && x !== 0);
export const by = (f, down = false) => (a, b) => { const x = f(a) ?? ''; const y = f(b) ?? ''; return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1); };
export const sum = (l, f) => l.reduce((s, x) => s + num(f ? f(x) : x), 0);
export const low = (s) => (s ? s[0].toLowerCase() + s.slice(1) : '');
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
const LITTLE = new Set('a an and are as at be but by can do does for from had has have how i if in into is it its me my no not of on or our so that the their them there they this to was we what when where which who why will with you your'.split(' '));
export const plain = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
export const stem = (w) => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(?<!s)s$/, '').replace(/(ing|ed)$/, '') : w.length === 4 ? w.replace(/(?<!s)s$/, '') : w);
export const words = (s) => [...new Set(plain(s).split(' ').filter((w) => w.length > 1 && !LITTLE.has(w)).map(stem))];
/** How many of the words you typed are in a text. */
export const hits = (asked, text) => { const t = new Set(plain(text).split(' ').map(stem)); return words(asked).filter((w) => t.has(w)).length; };
export const best = (asked, l, textOf) => l.map((x) => [x, hits(asked, textOf(x))]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([x]) => x);

// ---- Places ----------------------------------------------------------------------------------------------------
export const stateOf = (store, placeKey) => { const k = String(placeKey ?? ''); if (/^state:/.test(k)) return k; const zip = /postal:US-(\d{5})/.exec(k)?.[1]; if (zip) { const z = Number(zip.slice(0, 3)); return z >= 430 && z <= 459 ? 'state:US-OH' : z >= 800 && z <= 816 ? 'state:US-CO' : z >= 100 && z <= 149 ? 'state:US-NY' : z >= 150 && z <= 196 ? 'state:US-PA' : z >= 480 && z <= 499 ? 'state:US-MI' : null; } const c = /county:US-(\d\d)/.exec(k)?.[1]; return { 39: 'state:US-OH', '08': 'state:US-CO', 36: 'state:US-NY', 42: 'state:US-PA', 26: 'state:US-MI' }[c] ?? null; };
export const stateName = (k) => { if (!k) return 'Your state'; const c = String(k ?? '').split('-').at(-1); return k === 'state:CA-ON' ? 'Ontario' : STATES.find((s) => s.code === c)?.name ?? placeName(k) ?? c; };
export const RULE_STATES = ['state:US-OH', 'state:US-CO', 'state:US-NY', 'state:US-PA', 'state:US-MI', 'state:CA-ON'];
export const stateOptions = (keys = RULE_STATES) => keys.map((k) => ({ value: k, label: stateName(k) }));
export const homePlace = (store) => store.byKey('SavedPlaces', 'place-home') ?? store.all('SavedPlaces')[0] ?? null;
export const homeState = (store) => stateOf(store, homePlace(store)?.PlaceKey) ?? 'state:US-OH';

// ---- Officials -------------------------------------------------------------------------------------------------
export const serving = (store, today = now()) => store.all('OfficeHolders').filter((h) => !h.EndDate || h.EndDate > today);
export const holderOf = (store, officeId, today = now()) => serving(store, today).find((h) => h.OfficeID === officeId) ?? null;
export const seat = (store, h) => store.get('Offices', h?.OfficeID);
export const who = (store, h) => (h ? person(store, h.PersonID) : '');
export const party = (store, h) => { const p = store.get('PoliticalParties', h?.PoliticalPartyID); return p ? org(store, p.OrganizationID) || p.Abbreviation : 'No party'; };
export const phoneOf = (store, h, casework = false) => { const l = store.where('OfficeHolderOffices', { OfficeHolderID: h?.ID }).filter((o) => o.Phone).sort(by((o) => (casework && o.TakesCasework ? 0 : 1) * 10 + num(o.SortOrder))); return l[0] ?? null; };
/** What a kind of office does, for seats with no text of their own. */
export const SEAT_GUIDE = [
  [/U\.S\. House/, 'Votes on federal laws, taxes and spending, and helps people who are stuck with a federal agency.', 'Cannot change state law, city rules or a court decision.', 'The House can remove a member by a two-thirds vote. Voters decide every two years.', 'A special election.'],
  [/State House/, 'Writes state law and the state budget: schools, roads, health rules, rent law and licenses.', 'Cannot fix a city street or change a federal benefit.', 'The chamber can remove a member. Voters decide every two years.', 'In Ohio, members of the same party in that chamber choose someone.'],
  [/State Senate/, 'Writes state law and the state budget, and votes on some of the governor\'s picks.', 'Cannot fix a city street or change a federal benefit.', 'The chamber can remove a member. Voters decide every four years.', 'In Ohio, members of the same party in that chamber choose someone.'],
  [/Mayor/, 'Runs the city day to day, proposes the budget and signs or vetoes ordinances.', 'Cannot change school rules, water rates or state law.', 'See the city charter.', 'See the city charter.'],
  [/Council/, 'Votes on city ordinances, zoning and the final budget.', 'Cannot run a department or change state law.', 'See the city charter.', 'See the city charter.'],
  [/Judge|Court/, 'Decides cases: small claims, evictions, traffic and minor crimes in a city court.', 'Cannot give you advice about your case or talk about it outside court.', 'A state process for judges. Voters decide at the end of a term.', 'The governor names someone until the next election.'],
  [/School/, 'Sets school rules, lines and the budget, and hires the superintendent.', 'Cannot change state tests or handle one child\'s grade.', 'Voters decide at the end of a term.', 'The rest of the board chooses someone.'],
  [/Water/, 'Sets water rates and decides which pipes get replaced.', 'Cannot change the city budget or sewer rules it does not own.', 'Whoever appoints the board decides.', 'Whoever appoints the board decides.'],
  [/association/i, 'Runs a private association under its own rules.', 'It is not a government. It cannot change city law or ignore state and federal law.', 'The rules say how owners can call a vote.', 'The board usually chooses someone.'],
  [/./, 'Advises or decides on one part of local government.', 'Ask the clerk what it can and cannot decide.', 'Ask the clerk.', 'Ask the clerk.'],
];
export const guideFor = (o) => { const g = SEAT_GUIDE.find(([re]) => re.test(o?.Name ?? '')); return { does: g[1], cannot: g[2], removed: g[3], vacancy: g[4] }; };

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
export const holidayOn = (d) => { const y = Number(d.slice(0, 4)); return [...holidays(y), ...holidays(y + 1)].find(([x]) => x === d)?.[1] ?? null; };
export const weekdayOf = (d) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).getDay(); };
export const isOpenDay = (d) => { const w = weekdayOf(d); return w !== 0 && w !== 6 && !holidayOn(d); };
export const nextOpen = (d) => { let x = d; for (let i = 0; i < 14 && !isOpenDay(x); i++) x = addTo(x, 1, 'days'); return x; };
export const lastOpen = (d) => { let x = d; for (let i = 0; i < 14 && !isOpenDay(x); i++) x = addTo(x, -1, 'days'); return x; };
export const openDays = (d, n) => { let x = d; for (let left = n; left > 0;) { x = addTo(x, 1, 'days'); if (isOpenDay(x)) left--; } return x; };
export const openDaysBetween = (a, b) => { let n = 0; for (let x = addTo(a, 1, 'days'); x <= b && n < 2000; x = addTo(x, 1, 'days')) if (isOpenDay(x)) n++; return n; };
export const countFrom = (d, n, unit) => (unit === 'Business days' || unit === 'Working days' ? openDays(d, n) : addTo(d, n, unit === 'Years' ? 'years' : unit === 'Months' ? 'months' : 'days'));

// ---- Letters ---------------------------------------------------------------------------------------------------
export const homeAddress = (store) => { const p = homePlace(store); return (p?.AddressID && mailing(store, p.AddressID)) || ''; };
export const myPhone = (store) => { const me = store.me()?.ID; return store.where('PersonPhones', { PersonID: me })[0]?.Phone ?? ''; };
export const signOff = (store, address = true) => flat(person(store, store.me()?.ID), address && homeAddress(store)).join('\n');
export const letter = (store, { to, about, body, today, address = true }) => flat(nice(today), to, about && `About: ${about}`, lines(body), `Thank you,\n${signOff(store, address)}`).join('\n\n');
export const yesNo = (v) => (v ? 'Yes' : 'No');
export const when = (ms) => (typeof ms === 'number' ? `${nice(asDay(ms), { weekday: true })} at ${niceTime(ms)}` : ms ? nice(ms, { weekday: true }) : '');
export const FAMILY = ['p-rowan', 'p-morgan', 'p-elliott', 'p-newt', 'p-agatha', 'p-ash'];
export const familyPick = (store, keys = FAMILY) => keys.map((k) => store.byKey('People', k)).filter(Boolean).map((p) => ({ value: p.ID, label: person(store, p.ID) }));
export const age = (p, today = now()) => { const b = p?.Birthdate; if (!b) return null; const [y, m = '01', d = '01'] = String(b).split('-'); const [ty, tm, td] = today.split('-'); return Number(ty) - Number(y) - (`${tm}-${td}` < `${m}-${d}` ? 1 : 0); };

/** Links from any record keep the ID as text, so compare as text. */
export const same = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
/** How you open a letter to someone in a seat. */
export const honor = (store, h) => { const t = store.get('Offices', h?.OfficeID)?.Title ?? ''; const last = who(store, h).split(' ').at(-1); return `${/representative/i.test(t) ? 'Representative' : /senator/i.test(t) ? 'Senator' : /mayor/i.test(t) ? 'Mayor' : /judge/i.test(t) ? 'Judge' : /council/i.test(t) ? 'Council Member' : /board|chair/i.test(t) ? 'Board Member' : 'President'} ${last}`; };
/** The calendar new plans go on: yours first. */
export const calOf = (store) => (store.byKey('Calendars', 'cal-me') ?? store.all('Calendars')[0])?.ID ?? null;
