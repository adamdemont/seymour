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
/** Did you put this here yourself? Not the empty calendar, journal and list a library opens with, and not a line inside a ready-made list. */
export function isYours(store, t, row) {
  if (readyMade(t, row) || STARTS.has(row.Key)) return false; const up = t.meta?.partOf && t.columns.find((c) => c.references === t.meta.partOf); return !(up && Number(row.ID) < FROM && store.get(t.meta.partOf, row[up.name])?.IsBuiltIn);
}
