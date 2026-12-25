// Whose is it? Search shows what a person wrote themselves first, and never counts the lists the app comes with as theirs.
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
