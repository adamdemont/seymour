// Medical (Health; modules redesign, December 16; prototype "Medical"): your medicines,
// conditions and allergies, appointments and measurements, ready for the next doctor visit.
// Commons Medications, PersonMedications, MedicationDoses, MedicalConditions, Appointments and
// HealthMeasurements, your own rows (no person or pet named). Seymour reads numbers back to you
// as you gave them: it never rates a reading or suggests a dose.

import { findMedicines } from '../rxnav.js';
import { t } from '@core/catalog.js';
import { daysBetween, today } from '@db/v2/records.js';
import { RecordsScreen, day, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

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

/** @type {RecordModule} */
export const MEDICAL = {
  id: 'medical', group: 'health', icon: 'heart-pulse', picks: ['medical.medicineNames'], note: 'frame.medical.note',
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
        { col: 'MedicationID', pick: 'medical.medicineNames', hint: true, create: { table: 'Medications', col: 'Name', prefix: 'medicine' } },
        { col: 'MedicationType', virtual: KIND, words: true },
        { col: 'Dosage', hint: true }, { col: 'Frequency', words: true }, { col: 'Instructions', hint: true, table: false },
        { col: 'LastFilledDate', hint: true, table: false }, { col: 'DaysSupply', hint: true, table: false }, { col: 'NextRefillDate', hint: true }, { col: 'RefillsRemaining', hint: true }, { col: 'StartDate', table: false }, { col: 'EndDate', table: false }, { col: 'Status', words: true },
      ],
      // A medicine's strengths and forms from RxNorm, the U.S. National Library of Medicine's list (app/rxnav.js).
      lookup: { after: 'MedicationID', query: (v) => (typeof v.MedicationID === 'string' && !v.MedicationID.includes(':') ? v.MedicationID : ''), find: findMedicines },
      defaults: () => ({ MedicationType: 'Prescription', Frequency: 'Daily', Status: 'Active' }),
      // Filled on a day with so many days' supply: the refill is due when it runs out, unless you set its day yourself.
      before: (v) => (!v.NextRefillDate && v.LastFilledDate && v.DaysSupply ? { ...v, NextRefillDate: refillFrom(String(v.LastFilledDate), Number(v.DaysSupply)) } : v),
      // The kind belongs to the medicine itself, kept on its own row.
      after: (key, v) => (v.MedicationID && v.MedicationType ? [{ o: 'set', t: 'Medications', k: v.MedicationID, v: { MedicationType: v.MedicationType } }] : []),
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
      ],
      text: (r) => r.Instructions,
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
        { col: 'ResolvedDate', show: (v) => v.Status === 'Resolved', table: false }, { col: 'Notes', table: false }],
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
      ],
      text: (r) => r.Notes,
    },
    {
      id: 'appointments', table: 'Appointments', query: 'medical.appointments', icon: 'stethoscope',
      fields: [{ col: 'AppointmentType', words: true, options: VISIT_TYPES }, { col: 'ScheduledAt' }, { col: 'Status', words: true },
        { col: 'Reason', wide: true }, { col: 'DurationMinutes', table: false }, { col: 'Notes', table: false }],
      defaults: () => ({ AppointmentType: 'Checkup', Status: 'Scheduled' }),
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
      meta: (r) => [moment(r.ScheduledAt), r.DurationMinutes ? t('frame.medical.minutes', { n: r.DurationMinutes }) : null, r.Reason],
      text: (r) => r.Notes,
      actions: [{
        id: 'done', icon: 'done', label: 'frame.medical.markDone',
        when: (r) => (r.Status === 'Scheduled' || r.Status === 'Rescheduled') && r.ScheduledAt <= Date.now() + 86_400_000,
        run: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: 'Completed' } }],
        said: (r) => t('frame.medical.doneSaid', { what: t(`frame.medical.o.AppointmentType.${r.AppointmentType}`) }),
        undo: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: r.Status } }],
      }],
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
