// Dental (Health; Round 3, December 17, Adam’s notes): dentists and visits from Medical’s Doctors
// and Appointments, treatment plans (DentalTreatments, Seymour’s own until commons has one), and
// free or low-cost care.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';
import { MEDICAL } from './medical.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Find a health center (HRSA)', url: 'https://findahealthcenter.hrsa.gov/', about: 'Community health centers with dental care, charging by what you can pay.' },
  { name: 'Dental schools (ADA)', url: 'https://www.ada.org/resources/careers/dental-schools', about: 'Dental schools offer care at lower cost by students under supervision.' },
  { name: 'Low-cost dental care (NIDCR)', url: 'https://www.nidcr.nih.gov/health-info/finding-low-cost-dental-care', about: 'Every way to find free or low-cost dental care, from the National Institutes of Health.' },
  { name: 'Medicaid and CHIP dental', url: 'https://www.insurekidsnow.gov/coverage/dental', about: 'Free or low-cost dental coverage for children, and for adults in many states.' },
  { name: 'Mission of Mercy free clinics', url: 'https://www.adafoundation.org/mission-of-mercy', about: 'Free two-day dental clinics held around the country.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

const medicalDoctors = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (MEDICAL.tabs.find((x) => x.id === 'doctors'));
const medicalAppointments = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (MEDICAL.tabs.find((x) => x.id === 'appointments'));

/** @type {RecordModule} */
export const DENTAL = {
  id: 'dental', group: 'health', icon: 'smile', picks: [...new Set([...(MEDICAL.picks ?? [])])],
  sub: (all) => (all.doctors.length ? t('frame.dental.sub', { n: all.doctors.length }) : t('frame.dental.subEmpty')),
  tabs: [
    {
      ...medicalDoctors,
      query: 'dental.doctors',
      defaults: (rows, picks) => ({ ...medicalDoctors.defaults?.(rows, picks), Specialty: 'Dentist' }),
    },
    {
      ...medicalAppointments,
      query: 'dental.appointments',
      defaults: (rows, picks) => ({ ...medicalAppointments.defaults?.(rows, picks), AppointmentType: 'Dental Cleaning' }),
    },
    {
      id: 'treatments', table: 'DentalTreatments', query: 'dental.treatments', icon: 'file-check',
      fields: [{ col: 'Procedure', words: true }, { col: 'Tooth', hint: true }, { col: 'Status', words: true }, { col: 'PlannedDate' }, { col: 'DoneDate' }, { col: 'Cost' }, { col: 'InsurancePays', hint: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Procedure: 'Filling', Status: 'Planned' }),
      title: (r) => (r.Procedure ? t(`frame.dental.o.Procedure.${r.Procedure}`) : ''),
      badges: (r) => [r.Status && { text: t(`frame.dental.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Planned': 'going', 'Scheduled': 'going', 'Done': 'ok', 'Declined': null }))[r.Status] }],
      meta: (r) => [r.Tooth, (r.PlannedDate ? day(r.PlannedDate) : null), (r.DoneDate ? day(r.DoneDate) : null), (r.Cost != null ? t('frame.dental.m.Cost', { v: dollars(r.Cost) }) : null), (r.InsurancePays != null ? t('frame.dental.m.InsurancePays', { v: dollars(r.InsurancePays) }) : null)],
      text: (r) => r.Notes,
      chips: [{ id: 'open', test: (r) => r.Status === 'Planned' || r.Status === 'Scheduled' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'done', icon: 'done', label: 'frame.dental.act.done', when: (r) => r.Status === 'Planned' || r.Status === 'Scheduled',
        run: (r) => [{ o: 'set', t: 'DentalTreatments', k: r.key, v: { Status: 'Done', DoneDate: today() } }],
        said: (r) => t('frame.dental.act.doneSaid', { name: (r.Procedure ? t(`frame.dental.o.Procedure.${r.Procedure}`) : '') }),
        undo: (r) => [{ o: 'set', t: 'DentalTreatments', k: r.key, v: { Status: r.Status, DoneDate: r.DoneDate } }],
      }],
    },
    {
      id: 'help', table: 'Doctors', query: 'dental.doctors', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function DentalScreen() {
  useWords('medical', 'dental');
  return <RecordsScreen m={DENTAL} />;
}
