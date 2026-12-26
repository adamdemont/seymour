// Plain yes or no questions about who and what is at home, for a page's `for`. Each answers false only when Seymour is sure enough:
// a new library has said nothing about its home yet, so "we don't know" keeps home, car and work pages. Children and pets are only there once added.
import { today, addTo, asDay } from './dates.js';
/** The newest miles written down for a car, from a reading or a fill: { miles, day }, or null. */
export const milesNow = (s, v) => ['OdometerReadings', 'FuelLogs'].filter((n) => s.tables.has(n)).flatMap((n) => { const d = s.t(n).meta.dates[0]?.col; return s.where(n, { VehicleID: v.ID }).filter((r) => Number(r.Odometer) > 0 && r[d]).map((r) => ({ miles: Number(r.Odometer), day: asDay(r[d]) })); }).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.miles - a.miles))[0] ?? null;

const ID = (me) => me?.ID ?? null;
const active = (r) => !r.TrashedAt && (!r.UntilDate || r.UntilDate >= today());
/** Someone under 18 in the family, expected babies too. */
export const kids = (s) => s.all('FamilyMembers').some((f) => f.IsChild) || s.all('People').some((p) => p.Birthdate && (p.PersonKind ?? 'Private') === 'Private' && !p.IsDeceased && String(p.Birthdate) > addTo(today(), -18, 'year')) || s.all('Pregnancies').length > 0;
/** Two or more grown people: a partner, a roommate, a parent at home. */
export const others = (s, me) => s.all('People').some((p) => p.ID !== ID(me) && (p.PersonKind ?? 'Private') === 'Private');
export const pets = (s, ...kinds) => s.all('Pets').some((p) => !kinds.length || kinds.includes(p.Species));
const homes = (s) => s.all('Homes');
/** Ground to look after. A balcony doesn't count. */
export const yard = (s) => { const h = homes(s); return !h.length || h.some((x) => x.HasYard) || h.some((x) => x.HasYard === null && ['House', 'Townhouse', 'Mobile home', 'Cabin'].includes(x.HomeType)) || s.all('Lawns').length > 0; };
export const owns = (s) => { const h = homes(s); return !h.length || h.some((x) => x.Ownership === 'Own' || !x.Ownership); };
export const rents = (s) => { const h = homes(s); return !h.length || h.some((x) => !x.Ownership || x.Ownership !== 'Own') || s.all('Leases').some((l) => !['Ended', 'Terminated'].includes(l.Status)); };
/** Work of your own: a side job, clients, invoices. */
export const business = (s) => s.all('PersonOrganizations').some((j) => active(j) && (['Gig or side work', 'Self-employment'].includes(j.RoleKind) || ['Freelance', 'Gig', 'Contract'].includes(j.EmploymentType))) || s.all('Employees').some((e) => ['1099 contractor', 'Self-employed'].includes(e.TaxStatus)) || ['Clients', 'Invoices', 'BusinessEquipment'].some((t) => s.all(t).length > 0);
/** Is there at least one row in any of these lists? */
export const any = (...tables) => (s) => tables.some((t) => s.all(t).length > 0);
/** Someone here who acts, sings, plays, tells jokes or works a show, not only watches one. */
export const performs = (s) => s.all('PersonOrganizations').some((j) => active(j) && j.RoleKind === 'Performer or member') || any('Auditions', 'ScriptLines', 'ComedySets', 'ProductionConflicts')(s);
export const partner = (s, me) => s.all('PersonRelationships').some((r) => ['Spouse', 'Partner'].includes(r.RelationshipType) && (r.PersonID === ID(me) || r.RelatedPersonID === ID(me)));
/** Everyone the emergency page is for, you first: your family and household, anyone you or a care team look after, and anyone living whose allergies, medicines or conditions are written down. */
export function forEmergency(s) {
  const me = s.me(); const ids = [me?.ID]; const T = (t, f = () => true) => (s.tables.has(t) ? s.all(t).filter(f) : []); ids.push(...T('FamilyMembers', (f) => f.IsActive !== 0).sort((a, b) => (a.SortOrder ?? 99) - (b.SortOrder ?? 99)).map((f) => f.PersonID), ...T('HouseholdMembers', (m) => ['Active', 'Invited'].includes(m.Status) && !['Sitter', 'Other'].includes(m.Role)).map((m) => m.PersonID), ...T('CareTeamMembers', (c) => c.IsActive !== 0).map((c) => c.CaredForPersonID));
  ids.push(...T('Allergies', (r) => !['Outgrown', 'Ruled out'].includes(r.Status)).map((r) => r.PersonID), ...T('PersonMedications', (r) => !r.EndDate && !['Not started', 'Stopped', 'Finished', 'Considering'].includes(r.Status)).map((r) => r.PersonID), ...T('MedicalConditions', (r) => !/Resolved|Past|Ruled out/.test(r.Status ?? '')).map((r) => r.PersonID));
  return [...new Set(ids.filter(Boolean))].map((id) => s.get('People', id)).filter((p) => p && !p.TrashedAt && !p.IsDeceased && !p.DeathDate && (p.PersonKind ?? 'Private') === 'Private');
}
