// Whose is it? Search shows what a person wrote themselves first, and never counts the lists the app comes with as theirs.
import { addTo, fromDay, today } from './dates.js';
import { KEEP } from './starter.js';

/** Your own records are numbered from here up in a real library (ui/main.js); the app's own lists come before. */
const FROM = 100001;
/** Did this row come with the app: a standard list, a letter, a rule? One you added to such a list is yours. */
export const readyMade = (t, row) => !!row && (!!row.IsBuiltIn || !!row.LibraryKey || (Number(row.ID) < FROM && !!(t.meta?.reference || t.reference || KEEP.has(t.name) || t.name === 'IssuePoints')));

const MED = [[/^(?:doctors?|physicians?|specialists?|medical|health ?care)$/, /^(?:Medical facility|Dental office)$/, () => true], [/^(?:dentists?|orthodontists?)$/, /^Dental office$/, (w) => /dent|orthod/.test(w)], [/^(?:hospitals?|clinics?|urgent care)$/, /^Medical facility$/, null], [/^(?:pharmac(?:y|ies|ists?)|drug ?stores?)$/, /^Pharmacy$/, null], [/^(?:vets?|veterinarians?)$/, /^Vet clinic$/, null]];
/** "doctor" means the medical people and places you have, whatever they are called: search records in the order to show them. */
export function medical(s, q) {
  const w = String(q ?? '').toLowerCase().trim().replace(/^(?:my|our|the)\s+/, ''); const kind = MED.find(([re]) => re.test(w)); if (!kind) return [];
  const [, place, who] = kind; const rec = (t, r) => s.records.get(`${t}|${r.Key}`); const words = (t, r) => `${s.title(t, r)} ${Object.values(r).filter((v) => typeof v === 'string').join(' ')}`.toLowerCase();
  const people = who ? s.all('Doctors').filter((r) => who(`${words('Doctors', r)} ${s.where('PatientDoctors', { DoctorID: r.ID }).map((p) => words('PatientDoctors', p)).join(' ')}`)).map((r) => rec('Doctors', r)) : [];
  return [...people, ...s.all('Establishments').filter((r) => place.test(r.EstablishmentType ?? '')).map((r) => rec('Establishments', r))].filter(Boolean);
}

const SAVEDWHEN = '(today|yesterday|this morning|last night|this week|last week|(?:on |last )?(?:sun|mon|tues|wednes|thurs|fri|satur)day)';
const SAVED = [new RegExp(`^(?:show me |see |find |list |look at )?(?:what|things|stuff|everything|anything|notes|items|all)?(?: (?:have|did|had|that))?(?: (?:i|we))?(?:'ve)?(?: just)? ?(?:saved?|add(?:ed)?|put in|wrote down|write down|entered?|typed(?: in)?|recorded?) (?:in )?${SAVEDWHEN}$`), new RegExp(`^${SAVEDWHEN}(?:'s)? (?:saves|saved|added|entries|things|stuff)$`)];
/** The day or days a question like "what did I save yesterday" is about: { from, to, words }, or null. */
export function savedWhen(q) { const w = String(q ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[?.!]+$/, '').replace(/\s+/g, ' ').trim(); const m = SAVED.map((re) => re.exec(w)).find(Boolean); if (!m || /^(?:save|add|enter|record|put in|write down) /.test(w)) return null; const x = m[1].replace(/^on /, ''); const t = today(); const dow = (d) => new Date(fromDay(d, 12)).getDay(); if (/today|this morning/.test(x)) return { from: t, to: t, words: 'today' }; if (/yesterday|last night/.test(x)) { const d = addTo(t, -1, 'day'); return { from: d, to: d, words: 'yesterday' }; } if (x === 'this week') return { from: addTo(t, -dow(t), 'day'), to: t, words: x }; if (x === 'last week') { const d = addTo(t, -dow(t) - 7, 'day'); return { from: d, to: addTo(d, 6, 'day'), words: x }; } const n = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(x.replace('last ', '').slice(0, 3)); const d = addTo(t, -(((dow(t) - n + 7) % 7) || 7), 'day'); return { from: d, to: d, words: `on ${x.replace('last ', '').replace(/^./, (c) => c.toUpperCase())}` }; }
/** What you wrote down in those days, newest first, as search records. */
export function savedThen(s, q) {
  const w = savedWhen(q); if (!w) return []; const a = fromDay(w.from, 0); const b = fromDay(addTo(w.to, 1, 'day'), 0); const out = []; for (const [n, d] of s.data) { const t = s.tables.get(n); if (!t || OURS.has(n)) continue; for (const r of d.rows.values()) if (r.CreatedAt >= a && r.CreatedAt < b && !r.TrashedAt && !r.IsMe && isYours(s, t, r)) { const x = s.records.get(`${n}|${r.Key}`); if (x) out.push({ x, at: r.CreatedAt, id: r.ID }); } } return out.sort((p, r) => r.at - p.at || r.id - p.id).map((y) => y.x);
}

const STARTS = new Set(['my-calendar', 'my-journal', 'my-groceries']);
/** The app's own notes to itself: what a rule did, what a forecast turned out to be. */
const OURS = new Set(['RuleRuns', 'RuleActions', 'ForecastChecks', 'Facts', 'FactReports', 'OutsideServices', 'OutsideRequests', 'SuggestionMutes', 'ChangeBatches', 'RecordChanges', 'Captures', 'CaptureHints', 'Settings', 'ModuleSettings', 'RecordMarks', 'Notifications', 'Logs', 'RecentSearches', 'Dashboards', 'DashboardCards', 'AppDevices', 'LibraryExports']);
/** What an outside site answered has a fixed Key such as "nws:44101". It is yours only once something you made points at it: a book on your list, a show you went to. */
const fetched = (row) => String(row.Key ?? '').includes(':');
const leaned = (store, t, row) => (store.incoming?.get(t.name) ?? []).some(({ table, col }) => { for (const r of store.data.get(table)?.rows.values() ?? []) if (r[col] === row.ID && !r.TrashedAt && !fetched(r) && !readyMade(store.t(table), r)) return true; return false; });
/** Did you put this here yourself? Not the empty calendar, journal and list a library opens with, not a step inside a ready-made article or plan, and not what a rule or an outside site wrote. */
export function isYours(store, t, row) {
  if (!row || OURS.has(t.name) || readyMade(t, row)) return false; if (STARTS.has(row.Key)) return t.name === 'Lists' && store.where('ListItems', { ListID: row.ID }).length > 0;
  if (fetched(row)) return leaned(store, t, row); if (Number(row.ID) >= FROM) return true;
  return !t.columns.some((c) => c.references && (c.required || c.references === t.meta?.partOf) && c.references !== 'People' && row[c.name] && readyMade(store.t(c.references), store.get(c.references, row[c.name])));
}
/** Everything to hand over when someone takes their library out: a little wider than isYours, so a page you arranged goes along too. */
export function toTakeOut(store, t, row) {
  if (readyMade(t, row) || (STARTS.has(row.Key) && !(t.name === 'Lists' && isYours(store, t, row)))) return false; const up = t.meta?.partOf && t.columns.find((c) => c.references === t.meta.partOf); return !(up && Number(row.ID) < FROM && store.get(t.meta.partOf, row[up.name])?.IsBuiltIn);
}
/** "groceries" and "shopping list" mean the list you shop from, whatever it is called. */
const SHOP = /^(?:grocer(?:y|ies)(?: lists?)?|shopping(?: lists?)?|food (?:list|shopping)|(?:things|what) to buy)$/;
export function shoppingLists(s, q) { const w = String(q ?? '').toLowerCase().trim().replace(/^(?:my|our|the) +/, '').replace(/[?.!]+$/, ''); return SHOP.test(w) ? s.all('Lists').filter((l) => !l.IsBuiltIn && (l.ListType === 'Groceries' || /grocer|shopping/i.test(l.Name ?? ''))).map((l) => s.records.get(`Lists|${l.Key}`)).filter(Boolean) : []; }
/** What people look for first when a word fits many things of theirs. */
const FRONT = new Map(['People', 'Pets', 'Vehicles', 'Homes', 'RecurringTransactions', 'CalendarEvents', 'Tasks', 'Lists', 'Notes', 'PatientDoctors'].map((n, i) => [n, i]));
/** Your own rows for the search page, the everyday kinds first. The order within a kind stays, and so does a row whose name is exactly what was typed. */
export function mineFirst(store, rows, q = '') {
  const w = String(q).toLowerCase().trim(); const named = (r) => String(r.Title ?? '').toLowerCase() === w; const rank = (r) => (named(r) ? -1 : FRONT.get(r.EntityType) ?? 50);
  const kept = new Set(rows.filter((r) => r.EntityType === 'PatientDoctors').map((r) => store.byKey('PatientDoctors', r.EntityKey)?.DoctorID)); // One doctor is one line: whose doctor it is says the most.
  return rows.filter((r) => !(r.EntityType === 'Doctors' && kept.has(store.byKey('Doctors', r.EntityKey)?.ID)) && isYours(store, store.t(r.EntityType), store.byKey(r.EntityType, r.EntityKey))).map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map((x) => x.r);
}
