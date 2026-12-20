// Medical (Health; modules redesign, December 16; prototype "Medical"): your medicines,
// conditions and allergies, appointments and measurements, ready for the next doctor visit.
// Commons Medications, PersonMedications, MedicationDoses, MedicalConditions, Appointments and
// HealthMeasurements, your own rows (no person or pet named). Seymour reads numbers back to you
// as you gave them: it never rates a reading or suggests a dose.

// Round 2 (December 16, Adam: "doctors, facilities"): Doctors and Places of care, looked up in
// the national provider registry (app/npi.js), and every appointment, medicine and diagnosis tied
// to the doctor and place it's with, so a doctor's card shows your next visit, what they
// prescribed and what they diagnosed, and a medicine shows the pharmacy to call for a refill.

import { findMedicines } from '../rxnav.js';
import { directions, findCarePlaces, findDoctors, registryPage } from '../npi.js';
import { t } from '@core/catalog.js';
import { daysBetween, today } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { createdKey } from '../record-save.js';
import { RecordsScreen, day, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { personKey, reachRows } from './career.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

const REFILL_SOON = 7;
const VISIT_TYPES = /** @type {const} */ (['Checkup', 'Dental Cleaning', 'Eye Exam', 'Specialist', 'Urgent Care', 'Emergency', 'Telehealth', 'Therapy', 'Lab Work', 'Vaccination', 'Other']);
const TYPES = /** @type {const} */ (['Blood Pressure Systolic', 'Weight', 'Heart Rate', 'Blood Glucose', 'Temperature', 'Oxygen Saturation', 'Cholesterol', 'Body Fat', 'Height', 'Other']);
/** Each kind of measurement's unit (imperial, as commons wants); Other takes yours. */
export const UNITS = /** @type {{ [type: string]: string }} */ ({
  'Blood Pressure Systolic': 'mmHg', 'Blood Pressure Diastolic': 'mmHg', Weight: 'lb', 'Heart Rate': 'bpm', 'Blood Glucose': 'mg/dL',
  Temperature: '°F', 'Oxygen Saturation': '%', Cholesterol: 'mg/dL', 'Body Fat': '%', Height: 'in',
});
const NUMBER = /** @type {import('@db/v2/records.js').FieldSpec} */ ({ type: 'number', min: 0, max: 400 });
const KIND = /** @type {import('@db/v2/records.js').FieldSpec} */ ({ type: 'choice', options: ['Prescription', 'Over-the-counter', 'Supplement'], required: true });

/** A number as people write it: no trailing zeros. @param {number} n */
const num = (n) => String(Math.round(n * 10) / 10);

/** A reading with its unit: "120/78 mmHg", "172 lb", "98.6 °F". @param {any} r */
export function reading(r) {
  const v = r.MeasurementType === 'Blood Pressure Systolic' && r.Diastolic != null ? `${num(r.Value)}/${num(r.Diastolic)}` : num(r.Value);
  return r.Unit === '%' ? `${v}%` : `${v} ${r.Unit}`;
}

/** Where a reading sits against the range your lab or doctor gave, if one was given. @param {any} r */
export function inRange(r) {
  if (r.ReferenceLow != null && r.Value < r.ReferenceLow) return 'below';
  if (r.ReferenceHigh != null && r.Value > r.ReferenceHigh) return 'above';
  return null;
}

/** A measurement's name: its kind's word, or the name given for Other. @param {any} r */
const measureName = (r) => (r.MeasurementType === 'Other' ? r.Name || t('frame.medical.o.MeasurementType.Other') : t(`frame.medical.o.MeasurementType.${r.MeasurementType}`));

/** The latest reading of a kind, its trend (oldest first, the last 12) and how it moved. @param {any[]} rows @param {string} type */
function latest(rows, type) {
  const of = rows.filter((r) => r.MeasurementType === type);
  if (!of.length) return null;
  return { r: of[0], spark: of.slice(0, 12).map((r) => r.Value).reverse() };
}

/** Whether a refill is due soon or past. @param {string | null} on @param {string} now */
function refillState(on, now) {
  if (!on) return null;
  const d = daysBetween(now, on);
  if (0 > d) return 'late';
  return REFILL_SOON >= d ? 'soon' : null;
}

/** The dose each medicine's "Took it" logged last. @type {Map<string, string>} */
const lastDose = new Map();

/** The day a supply runs out: filled on a YYYY-MM-DD day, lasting so many days. @param {string} filled @param {number} days */
export function refillFrom(filled, days) {
  const [y, m, d] = filled.split('-').map(Number);
  const at = new Date(Date.UTC(y, m - 1, d + days));
  return at.toISOString().slice(0, 10);
}

/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */

const same = (/** @type {string} */ a, /** @type {string} */ b) => a.toLowerCase() === b.toLowerCase();
/** The person a doctor's typed name means: one you have by that name, or a new one. @param {string} name @param {Picks} picks */
const personFor = (name, picks) => (picks['people.names'] ?? []).find((p) => same(p.name, name))?.key ?? personKey(name);
/** A doctor's key: one per person. @param {string} person */
export const doctorKey = (person) => `doctor:${person}`;
/** A place of care's row: one per place. @param {string} place */
export const careKey = (place) => `${place}>care`;
/**
 * The organization a place of care is run by: the place's name without its street ("Walgreens
 * (1525 Colonial Blvd)" is run by Walgreens). An office known only by its address gets an
 * office: key, so it never shows among the companies Jobs and Network pick from.
 * @param {string} name
 */
export const runBy = (name) => {
  const org = name.replace(/\s*\([^)]*\)$/, '').trim() || name;
  return { name: org, key: /^\d/.test(org) ? createdKey('office', org) : orgKey(org) };
};

/** A doctor typed by name (in an appointment, a medicine, a diagnosis): their person and their Doctors row. */
const DOCTOR = /** @type {NonNullable<FormField['create']>} */ ({
  table: 'Doctors', col: '', prefix: 'doctor',
  key: (name, picks) => doctorKey(personFor(name, picks)),
  // Commons needs a specialty: a doctor first met by name is Other until you say more on Doctors.
  extra: (name, picks) => ({ PersonID: personFor(name, picks), Specialty: 'Other' }),
  also: (name, picks, now) => ((picks['people.names'] ?? []).some((p) => same(p.name, name)) ? [] : [{ o: 'put', t: 'People', k: personKey(name), v: { Name: name, TrashedAt: null, CreatedAt: now } }]),
});
/** A place of care typed by name: the place, and the organization that runs it. */
const PLACE = /** @type {NonNullable<FormField['create']>} */ ({
  table: 'Establishments', col: 'Name', prefix: 'place',
  extra: (name) => ({ OrganizationID: runBy(name).key, EstablishmentType: 'Medical Facility' }),
  also: (name, picks, now) => {
    const org = runBy(name);
    return (picks['career.orgs'] ?? []).some((p) => p.key === org.key) ? [] : [{ o: 'put', t: 'Organizations', k: org.key, v: { Name: org.name, TrashedAt: null, CreatedAt: now } }];
  },
});
const PERSON = { table: 'People', col: 'Name', prefix: 'person', key: (/** @type {string} */ name) => personKey(name) };

/** The kind of place a doctor works at, from their specialty. @param {string | null | undefined} s */
export const careForSpecialty = (s) => ({ Dentist: 'Dental Office', Orthodontist: 'Dental Office', Optometrist: 'Eye Care', Ophthalmologist: 'Eye Care', Veterinarian: 'Veterinary Clinic' })[String(s)] ?? 'Clinic';
/** The kind of place a visit is at, from the kind of visit. @param {string | null | undefined} a */
export const careForVisit = (a) => ({ 'Urgent Care': 'Urgent Care', Emergency: 'Hospital', 'Dental Cleaning': 'Dental Office', 'Eye Exam': 'Eye Care', 'Lab Work': 'Laboratory', 'Vet Visit': 'Veterinary Clinic', Telehealth: 'Other' })[String(a)] ?? 'Clinic';
/** The visit a doctor usually means, from their specialty. @param {string | null | undefined} s */
const visitFor = (s) => ({ Dentist: 'Dental Cleaning', Orthodontist: 'Specialist', Optometrist: 'Eye Exam', Ophthalmologist: 'Eye Exam', Therapist: 'Therapy', Psychiatrist: 'Therapy', 'Primary Care': 'Checkup', Pediatrics: 'Checkup', 'Physical Therapist': 'Therapy' })[String(s)] ?? 'Specialist';

/**
 * A place of care's own row, when a place was just named somewhere else (a doctor's office, a
 * visit's place, a pharmacy): its kind from what named it. A place you already have keeps its own.
 * @param {string | null | undefined} place @param {string} type @param {Picks} picks @param {number} now
 * @returns {Change[]}
 */
export const careRow = (place, type, picks, now) => (!place || (picks['medical.placeNames'] ?? []).some((p) => p.key === place) ? []
  : [{ o: 'put', t: 'MedicalFacilities', k: careKey(place), v: { EstablishmentID: place, FacilityType: type, TrashedAt: null, CreatedAt: now } }]);

/** A place's name for a picked key (what a create field holds in the form). @param {string | null | undefined} key @param {Picks} picks */
const placeName = (key, picks) => (picks['medical.placeNames'] ?? []).find((p) => p.key === key)?.name ?? null;

/** The street and city of an address ("3900 Broadway, Fort Myers"), to name an office known only by it. @param {unknown} a */
export const streetOf = (a) => String(a ?? '').split(',').slice(0, 2).map((x) => x.trim()).filter(Boolean).join(', ').slice(0, 200);

/** A tel: link's number. @param {string} p */
const tel = (p) => `tel:${p.replace(/[^\d+]/g, '')}`;
/** "https://" before a site typed without it. @param {unknown} u */
const site = (u) => (typeof u === 'string' && u.trim() && !/^https?:\/\//i.test(u.trim()) ? `https://${u.trim()}` : u);

/** @type {FormField[]} */
const PLACE_FIELDS = [
  { col: 'Address', virtual: { type: 'text', max: 300 }, wide: true, hint: true, aka: ['Street Address', 'Location'] },
  { col: 'Phone', virtual: { type: 'text', max: 40 }, aka: ['Phone Number'] },
];

/** @type {RecordModule} */
export const MEDICAL = {
  id: 'medical', group: 'health', icon: 'heart-pulse', picks: ['medical.medicineNames', 'people.names', 'career.orgs', 'medical.doctorNames', 'medical.placeNames', 'medical.pharmacyNames', 'insurance.healthNames'], note: 'frame.medical.note',
  sub: (all) => {
    const active = all.medicines.filter((m) => m.Status === 'Active');
    const next = all.appointments.filter((a) => a.ScheduledAt >= Date.now() && a.Status === 'Scheduled').sort((a, b) => a.ScheduledAt - b.ScheduledAt)[0];
    if (!active.length && !next && !all.measurements.length && !all.conditions.length) return t('frame.medical.subEmpty');
    return [t('frame.medical.nMedicines', { n: active.length }), next ? t('frame.medical.subNext', { when: moment(next.ScheduledAt) }) : null].filter(Boolean).join(' ');
  },
  tabs: [
    {
      id: 'medicines', table: 'PersonMedications', query: 'medical.medicines', icon: 'pill',
      fields: [
        { col: 'MedicationID', pick: 'medical.medicineNames', hint: true, create: { table: 'Medications', col: 'Name', prefix: 'medicine' }, lookup: 'medicationNames' },
        { col: 'MedicationType', virtual: KIND, words: true },
        { col: 'Dosage', hint: true }, { col: 'Frequency', words: true }, { col: 'Instructions', hint: true, table: false },
        { col: 'LastFilledDate', hint: true, table: false }, { col: 'DaysSupply', hint: true, table: false }, { col: 'NextRefillDate', hint: true }, { col: 'RefillsRemaining', hint: true }, { col: 'StartDate', table: false }, { col: 'EndDate', table: false }, { col: 'Status', words: true },
        { col: 'PrescribedByDoctorID', pick: 'medical.doctorNames', create: DOCTOR, hint: true, table: false, aka: ['Prescriber', 'Doctor'] },
        { col: 'PharmacyEstablishmentID', pick: 'medical.pharmacyNames', create: PLACE, hint: true, table: false, aka: ['Pharmacy'] },
      ],
      // A medicine's strengths and forms from RxNorm, the U.S. National Library of Medicine's list (app/rxnav.js).
      lookup: { after: 'MedicationID', query: (v) => (typeof v.MedicationID === 'string' && !v.MedicationID.includes(':') ? v.MedicationID : ''), find: findMedicines },
      defaults: () => ({ MedicationType: 'Prescription', Frequency: 'Daily', Status: 'Active' }),
      // Filled on a day with so many days' supply: the refill is due when it runs out, unless you set its day yourself.
      before: (v) => (!v.NextRefillDate && v.LastFilledDate && v.DaysSupply ? { ...v, NextRefillDate: refillFrom(String(v.LastFilledDate), Number(v.DaysSupply)) } : v),
      // The kind belongs to the medicine itself, kept on its own row.
      // A pharmacy named here for the first time is a place of care too.
      after: (key, v, row, picks) => [
        ...(v.MedicationID && v.MedicationType ? [{ o: /** @type {const} */ ('set'), t: 'Medications', k: v.MedicationID, v: { MedicationType: v.MedicationType } }] : []),
        ...careRow(v.PharmacyEstablishmentID, 'Pharmacy', picks, Date.now()),
      ],
      title: (r, typed) => [r.MedicineName ?? typed?.MedicationID, r.Dosage].filter(Boolean).join(', '),
      badges: (r) => {
        const s = r.Status === 'Active' ? refillState(r.NextRefillDate, today()) : null;
        return [
          r.Status !== 'Active' && { text: t(`frame.medical.o.Status.${r.Status}`) },
          s === 'late' && { text: t('frame.medical.refillLate', { date: day(r.NextRefillDate) }), tone: /** @type {const} */ ('bad') },
          s === 'soon' && { text: t('frame.medical.refillSoon', { date: day(r.NextRefillDate) }), tone: /** @type {const} */ ('warn') },
        ];
      },
      tone: (r) => (r.Status !== 'Active' ? null : refillState(r.NextRefillDate, today()) === 'late' ? 'bad' : refillState(r.NextRefillDate, today()) === 'soon' ? 'warn' : null),
      meta: (r) => [
        t(`frame.medical.o.MedicationType.${r.MedicationType}`),
        r.Frequency ? t(`frame.medical.o.Frequency.${r.Frequency}`) : null,
        r.LastTakenAt ? t('frame.medical.lastTaken', { when: moment(r.LastTakenAt) }) : null,
        r.NextRefillDate && !refillState(r.NextRefillDate, today()) && r.Status === 'Active' ? t('frame.medical.refillOn', { date: day(r.NextRefillDate) }) : null,
        r.RefillsRemaining != null ? t('frame.medical.refillsLeft', { n: r.RefillsRemaining }) : null,
        r.Status === 'Stopped' && r.EndDate ? t('frame.medical.stopped', { date: day(r.EndDate) }) : null,
        r.PrescriberName ? t('frame.medical.prescribedBy', { name: r.PrescriberName }) : null,
        r.PharmacyName ? t('frame.medical.filledAt', { name: r.PharmacyName }) : null,
      ],
      text: (r) => r.Instructions,
      // A refill is a phone call: the pharmacy's number on the card.
      links: (r) => [r.PharmacyPhone && r.Status === 'Active' && { href: tel(r.PharmacyPhone), text: t('frame.medical.callPharmacy'), icon: 'call' }],
      stats: (rows, all) => {
        const active = rows.filter((m) => m.Status === 'Active');
        const refills = active.filter((m) => refillState(m.NextRefillDate, today()));
        const next = all.appointments.filter((a) => a.ScheduledAt >= Date.now() && a.Status === 'Scheduled').sort((a, b) => a.ScheduledAt - b.ScheduledAt)[0];
        return [
          { label: t('frame.medical.stat.medicines'), value: active.length },
          { label: t('frame.medical.stat.refills'), value: refills.length, bad: refills.some((m) => refillState(m.NextRefillDate, today()) === 'late'), note: refills.map((m) => m.MedicineName).join(', ') || undefined },
          { label: t('frame.medical.stat.appointment'), value: next ? moment(next.ScheduledAt) : t('frame.medical.stat.none'), note: next ? t(`frame.medical.o.AppointmentType.${next.AppointmentType}`) : undefined },
        ];
      },
      actions: [{
        id: 'took', icon: 'done', label: 'frame.medical.tookIt', when: (r) => r.Status === 'Active',
        // A dose is keyed by its own moment (a medicine can be taken more than once a day), and
        // that key is kept so Undo takes back this one; a deleted key is never used again.
        run: (r) => {
          const at = Date.now();
          lastDose.set(r.key, `${r.key}@${at}`);
          return [{ o: 'put', t: 'MedicationDoses', k: `${r.key}@${at}`, v: { PersonMedicationID: r.key, TakenAt: at, Status: 'Taken', CreatedAt: at } }];
        },
        said: (r) => t('frame.medical.tookSaid', { name: r.MedicineName }),
        undo: (r) => [{ o: 'del', t: 'MedicationDoses', k: lastDose.get(r.key) ?? `${r.key}@none` }],
      }],
    },
    {
      id: 'conditions', table: 'MedicalConditions', query: 'medical.conditions', icon: 'shield',
      fields: [{ col: 'Name', hint: true }, { col: 'ConditionType', words: true }, { col: 'Severity', words: true },
        { col: 'Reaction', hint: true, show: (v) => v.ConditionType === 'Allergy' }, { col: 'Status', words: true }, { col: 'DiagnosedDate' },
        { col: 'ResolvedDate', show: (v) => v.Status === 'Resolved', table: false },
        { col: 'DiagnosedByDoctorID', pick: 'medical.doctorNames', create: DOCTOR, hint: true, table: false, aka: ['Diagnosed by', 'Doctor'] }, { col: 'Notes', table: false }],
      defaults: () => ({ ConditionType: 'Allergy', Status: 'Active' }),
      title: (r) => r.Name,
      badges: (r) => [
        r.ConditionType === 'Allergy' ? { text: r.Severity ? t(`frame.medical.allergy.${r.Severity}`) : t('frame.medical.allergy'), tone: r.Severity === 'Severe' ? /** @type {const} */ ('bad') : /** @type {const} */ ('warn') } : null,
        r.Status !== 'Active' && { text: t(`frame.medical.o.CStatus.${r.Status}`), tone: r.Status === 'Resolved' ? /** @type {const} */ ('ok') : undefined },
      ],
      meta: (r) => [
        r.ConditionType !== 'Allergy' ? t(`frame.medical.o.ConditionType.${r.ConditionType}`) : null,
        r.ConditionType !== 'Allergy' && r.Severity ? t(`frame.medical.o.Severity.${r.Severity}`) : null,
        r.Reaction ? t('frame.medical.reaction', { what: r.Reaction }) : null,
        r.DiagnosedDate ? t('frame.medical.since', { date: day(r.DiagnosedDate) }) : null,
        r.ResolvedDate ? t('frame.medical.resolved', { date: day(r.ResolvedDate) }) : null,
        r.DiagnosedByName ? t('frame.medical.diagnosedBy', { name: r.DiagnosedByName }) : null,
      ],
      text: (r) => r.Notes,
    },
    {
      id: 'appointments', table: 'Appointments', query: 'medical.appointments', icon: 'calendar-clock',
      fields: [{ col: 'AppointmentType', words: true, options: VISIT_TYPES }, { col: 'ScheduledAt' }, { col: 'Status', words: true },
        { col: 'DoctorID', pick: 'medical.doctorNames', create: DOCTOR, hint: true, aka: ['Doctor', 'Provider'] },
        { col: 'EstablishmentID', as: 'Place', pick: 'medical.placeNames', create: PLACE, hint: true, aka: ['Place', 'Location', 'Clinic'] },
        { col: 'InsurancePolicyID', pick: 'insurance.healthNames', hint: true, table: false },
        { col: 'Reason', wide: true }, { col: 'DurationMinutes', table: false }, { col: 'Notes', table: false }],
      defaults: () => ({ AppointmentType: 'Checkup', Status: 'Scheduled' }),
      // A visit with a doctor is at their office unless you say otherwise.
      before: (v, row, picks) => {
        if (v.EstablishmentID || !v.DoctorID) return v;
        const doctor = (picks['medical.doctorNames'] ?? []).find((d) => d.key === v.DoctorID || same(d.name, String(v.DoctorID)));
        const office = placeName(/** @type {any} */ (doctor)?.office, picks);
        return office ? { ...v, EstablishmentID: office } : v;
      },
      after: (key, v, row, picks) => careRow(v.EstablishmentID, careForVisit(v.AppointmentType), picks, Date.now()),
      sort: (a, b) => {
        const now = Date.now();
        const up = (/** @type {any} */ x) => x.ScheduledAt >= now - 86_400_000 && (x.Status === 'Scheduled' || x.Status === 'Rescheduled');
        if (up(a) !== up(b)) return up(a) ? -1 : 1;
        return up(a) ? a.ScheduledAt - b.ScheduledAt : b.ScheduledAt - a.ScheduledAt;
      },
      title: (r) => t(`frame.medical.o.AppointmentType.${r.AppointmentType}`),
      badges: (r) => [
        (r.Status === 'Scheduled' || r.Status === 'Rescheduled') && r.ScheduledAt >= Date.now() && { text: t('frame.medical.upcoming'), tone: /** @type {const} */ ('going') },
        r.Status !== 'Scheduled' && { text: t(`frame.medical.o.AStatus.${r.Status}`), tone: r.Status === 'Completed' ? /** @type {const} */ ('ok') : undefined },
      ],
      meta: (r) => [moment(r.ScheduledAt), r.DurationMinutes ? t('frame.medical.minutes', { n: r.DurationMinutes }) : null,
        r.DoctorName ? t('frame.medical.with', { name: r.DoctorName }) : null, r.PlaceName ? t('frame.medical.at', { name: r.PlaceName }) : null, r.Reason,
        r.PolicyName ? t('frame.medical.billedTo', { name: r.PolicyName }) : null],
      text: (r) => r.Notes,
      links: (r) => {
        const up = r.ScheduledAt >= Date.now() - 86_400_000 && (r.Status === 'Scheduled' || r.Status === 'Rescheduled');
        return [up && r.PlaceAddress && { href: directions(r.PlaceAddress), text: t('frame.medical.directions'), icon: 'pin' }, up && r.PlacePhone && { href: tel(r.PlacePhone), text: t('frame.medical.call'), icon: 'call' }];
      },
      actions: [{
        id: 'done', icon: 'done', label: 'frame.medical.markDone',
        when: (r) => (r.Status === 'Scheduled' || r.Status === 'Rescheduled') && r.ScheduledAt <= Date.now() + 86_400_000,
        run: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: 'Completed' } }],
        said: (r) => t('frame.medical.doneSaid', { what: t(`frame.medical.o.AppointmentType.${r.AppointmentType}`) }),
        undo: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'doctors', table: 'Doctors', query: 'medical.doctors', icon: 'stethoscope',
      fields: [
        { col: 'PersonID', pick: 'people.names', create: PERSON, addOnly: true, hint: true, aka: ['Name', 'Doctor', 'Provider', 'Full Name'] },
        { col: 'Specialty', words: true },
        { col: 'EstablishmentID', as: 'Office', pick: 'medical.placeNames', create: PLACE, hint: true, aka: ['Office', 'Practice', 'Clinic'] },
        { col: 'Address', as: 'OfficeAddress', virtual: { type: 'text', max: 300 }, wide: true, hint: true, table: false, aka: ['Address', 'Office Address'] },
        { col: 'Phone', virtual: { type: 'text', max: 40 }, aka: ['Phone Number', 'Office Phone'] },
        { col: 'NPI', hint: true, typeMax: 14, table: false },
        { col: 'AcceptingNewPatients', table: false },
        { col: 'Note', virtual: { type: 'long', max: 2000 }, wide: true, table: false, aka: ['Notes'] },
      ],
      // The national provider registry: their specialty, number, office address and phone.
      lookup: { after: 'PersonID', words: 'frame.medical.lookupDoctors', query: (v) => (typeof v.PersonID === 'string' && !v.PersonID.includes(':') ? v.PersonID : ''), find: findDoctors },
      defaults: () => ({ Specialty: 'Primary Care' }),
      keyOf: (v, picks) => {
        const name = String(v.PersonID ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
        if (!name) return null;
        return doctorKey((picks['people.names'] ?? []).find((p) => p.key === name)?.key ?? personFor(name, picks));
      },
      // An office the registry gives only an address for is named by its street.
      before: (v) => (!v.EstablishmentID && v.Address ? { ...v, EstablishmentID: streetOf(v.Address) || null } : v),
      toForm: (row) => ({ Address: row.PlaceAddress, Phone: row.OwnPhone, Note: row.Note }),
      after: (_, v, row, picks) => {
        const now = Date.now(), p = /** @type {string | null} */ (v.PersonID ?? row?.PersonID ?? null);
        const office = /** @type {string | null} */ (v.EstablishmentID ?? null);
        /** @type {Change[]} */ const out = [];
        if (p) out.push(...reachRows(p, { Phone: v.Phone }, row ? { Phone: row.OwnPhone } : null, now));
        if (p && v.Note !== undefined) out.push({ o: 'set', t: 'People', k: p, v: { Note: v.Note } });
        if (office && v.Address) out.push({ o: 'set', t: 'Establishments', k: office, v: { AddressText: v.Address } });
        out.push(...careRow(office, careForSpecialty(v.Specialty ?? row?.Specialty), picks, now));
        return out;
      },
      title: (r, typed) => r.PersonName ?? typed?.PersonID ?? '',
      badges: (r) => [
        r.Specialty && r.Specialty !== 'Other' && { text: t(`frame.medical.o.Specialty.${r.Specialty}`) },
        r.NextVisit && { text: t('frame.medical.nextVisit', { when: moment(r.NextVisit) }), tone: /** @type {const} */ ('going') },
      ],
      meta: (r) => [
        // An office named by its street reads once, as its address.
        r.PlaceName && !(r.PlaceAddress ?? '').startsWith(r.PlaceName) ? r.PlaceName : null, r.PlaceAddress, r.Phone,
        r.LastVisit ? t('frame.medical.lastSeen', { date: day(today(new Date(r.LastVisit))) }) : null,
        r.Medicines ? t('frame.medical.nPrescribed', { n: r.Medicines }) : null,
        r.Conditions ? t('frame.medical.nDiagnosed', { n: r.Conditions }) : null,
        r.AcceptingNewPatients === 1 ? t('frame.medical.taking') : null,
      ],
      text: (r) => r.Note,
      links: (r) => [
        r.Phone && { href: tel(r.Phone), text: t('frame.medical.call'), icon: 'call' },
        r.PlaceAddress && { href: directions(r.PlaceAddress), text: t('frame.medical.directions'), icon: 'pin' },
        r.NPI && { href: registryPage(r.NPI), text: t('frame.medical.registry'), icon: 'verified' },
      ],
      actions: [{ id: 'book', icon: 'calendar', label: 'frame.medical.book', primary: true,
        open: (r) => ({ tab: 'appointments', values: { DoctorID: r.PersonName, EstablishmentID: r.PlaceName ?? null, AppointmentType: visitFor(r.Specialty), Status: 'Scheduled' } }) }],
      stats: (rows) => {
        const next = rows.filter((r) => r.NextVisit).sort((a, b) => a.NextVisit - b.NextVisit)[0];
        return [
          { label: t('frame.medical.stat.doctors'), value: rows.length },
          { label: t('frame.medical.stat.appointment'), value: next ? moment(next.NextVisit) : t('frame.medical.stat.none'), note: next?.PersonName },
        ];
      },
    },
    {
      id: 'places', table: 'MedicalFacilities', query: 'medical.places', icon: 'building',
      fields: [
        { col: 'EstablishmentID', as: 'PlaceName', pick: 'medical.placeNames', create: PLACE, addOnly: true, hint: true, aka: ['Name', 'Pharmacy', 'Clinic', 'Hospital'] },
        { col: 'FacilityType', words: true },
        ...PLACE_FIELDS,
        { col: 'Website', virtual: { type: 'url' }, loose: true, table: false, aka: ['Website URL', 'URL'] },
        { col: 'AcceptsWalkIns' }, { col: 'HasEmergencyServices', table: false },
      ],
      lookup: { after: 'EstablishmentID', words: 'frame.medical.lookupPlaces', query: (v) => (typeof v.EstablishmentID === 'string' && !v.EstablishmentID.startsWith('place:') ? v.EstablishmentID : ''), find: findCarePlaces },
      defaults: () => ({ FacilityType: 'Clinic' }),
      keyOf: (v, picks) => {
        const name = String(v.EstablishmentID ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
        if (!name) return null;
        const place = (picks['medical.placeNames'] ?? []).find((p) => p.key === name || same(p.name, name))?.key ?? createdKey('place', name);
        return careKey(place);
      },
      before: (v) => ({ ...v, Website: site(v.Website) }),
      toForm: (row) => ({ Address: row.AddressText, Phone: row.Phone, Website: row.WebsiteURL }),
      after: (_, v, row) => {
        const place = /** @type {string | null} */ (v.EstablishmentID ?? row?.EstablishmentID ?? null);
        return place ? [{ o: 'set', t: 'Establishments', k: place, v: { AddressText: v.Address ?? null, Phone: v.Phone ?? null, WebsiteURL: v.Website ?? null } }] : [];
      },
      title: (r, typed) => r.Name ?? typed?.EstablishmentID ?? '',
      badges: (r) => [
        { text: t(`frame.medical.o.FacilityType.${r.FacilityType}`) },
        r.AcceptsWalkIns === 1 && { text: t('frame.medical.walkIns'), tone: /** @type {const} */ ('ok') },
        r.HasEmergencyServices === 1 && { text: t('frame.medical.emergency'), tone: /** @type {const} */ ('warn') },
        r.NextVisit && { text: t('frame.medical.nextVisit', { when: moment(r.NextVisit) }), tone: /** @type {const} */ ('going') },
      ],
      meta: (r) => [r.AddressText, r.Phone, r.DoctorNames ? t('frame.medical.doctorsHere', { names: r.DoctorNames }) : null, r.Medicines ? t('frame.medical.nFilled', { n: r.Medicines }) : null],
      links: (r) => [
        r.Phone && { href: tel(r.Phone), text: t('frame.medical.call'), icon: 'call' },
        r.AddressText && { href: directions(r.AddressText), text: t('frame.medical.directions'), icon: 'pin' },
        r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.medical.website'), icon: 'globe' },
      ],
      actions: [{ id: 'book', icon: 'calendar', label: 'frame.medical.book', when: (r) => r.FacilityType !== 'Pharmacy',
        open: (r) => ({ tab: 'appointments', values: { EstablishmentID: r.Name, AppointmentType: r.FacilityType === 'Urgent Care' ? 'Urgent Care' : r.FacilityType === 'Laboratory' ? 'Lab Work' : 'Checkup', Status: 'Scheduled' } }) }],
      chips: [{ id: 'all', test: () => true }, { id: 'pharmacies', test: (r) => r.FacilityType === 'Pharmacy' }, { id: 'walkIns', test: (r) => r.AcceptsWalkIns === 1 || r.FacilityType === 'Urgent Care' }],
    },
    {
      id: 'measurements', table: 'HealthMeasurements', query: 'medical.measurements', icon: 'activity',
      fields: [
        { col: 'MeasurementType', words: true, options: TYPES },
        { col: 'Name', show: (v) => v.MeasurementType === 'Other' },
        { col: 'Value', hint: true },
        { col: 'Diastolic', virtual: { ...NUMBER, required: true }, hint: true, show: (v) => v.MeasurementType === 'Blood Pressure Systolic' },
        { col: 'Unit', show: (v) => v.MeasurementType === 'Other', table: false },
        { col: 'MeasuredAt' },
        { col: 'ReferenceLow', hint: true, table: false, show: (v) => v.MeasurementType !== 'Blood Pressure Systolic' },
        { col: 'ReferenceHigh', table: false, show: (v) => v.MeasurementType !== 'Blood Pressure Systolic' },
        { col: 'Notes', table: false },
      ],
      defaults: (rows) => ({ MeasurementType: rows[0]?.MeasurementType ?? 'Blood Pressure Systolic', MeasuredAt: Date.now() }),
      before: (v) => (v.MeasurementType && v.MeasurementType !== 'Other' ? { ...v, Unit: UNITS[v.MeasurementType] } : v),
      // A blood pressure reading's second number is its own row, keyed after the first.
      after: (key, v, row) => {
        /** @type {Change[]} */ const out = [];
        const dia = `${key}:dia`;
        if (v.MeasurementType === 'Blood Pressure Systolic' && v.Diastolic != null) {
          const at = v.MeasuredAt ?? row?.MeasuredAt;
          out.push({ o: 'put', t: 'HealthMeasurements', k: dia, v: { MeasurementType: 'Blood Pressure Diastolic', Value: v.Diastolic, Unit: 'mmHg', MeasuredAt: at, TrashedAt: null, CreatedAt: Date.now() } });
          out.push({ o: 'set', t: 'HealthMeasurements', k: dia, v: { Value: v.Diastolic, MeasuredAt: at, TrashedAt: null } });
        } else if (row?.Diastolic != null) out.push({ o: 'set', t: 'HealthMeasurements', k: dia, v: { TrashedAt: Date.now() } });
        return out;
      },
      title: (r) => `${measureName(r)}: ${reading(r)}`,
      badges: (r) => [inRange(r) && { text: t(`frame.medical.${inRange(r)}`), tone: /** @type {const} */ ('warn') }],
      meta: (r) => [moment(r.MeasuredAt), r.ReferenceLow != null || r.ReferenceHigh != null ? t('frame.medical.range', { low: r.ReferenceLow != null ? num(r.ReferenceLow) : '…', high: r.ReferenceHigh != null ? num(r.ReferenceHigh) : '…' }) : null],
      text: (r) => r.Notes,
      stats: (rows) => {
        const bp = latest(rows, 'Blood Pressure Systolic'), weight = latest(rows, 'Weight'), heart = latest(rows, 'Heart Rate');
        return [
          bp && { label: t('frame.medical.stat.bp'), value: reading(bp.r).replace(' mmHg', ''), note: day(today(new Date(bp.r.MeasuredAt))), spark: bp.spark },
          weight && { label: t('frame.medical.stat.weight'), value: reading(weight.r), note: day(today(new Date(weight.r.MeasuredAt))), spark: weight.spark },
          heart && { label: t('frame.medical.stat.heart'), value: reading(heart.r), note: day(today(new Date(heart.r.MeasuredAt))), spark: heart.spark },
        ].filter((x) => x != null).map((x) => /** @type {any} */ (x));
      },
    },
  ],
};

export function MedicalScreen() {
  useWords('medical');
  return <RecordsScreen m={MEDICAL} />;
}
