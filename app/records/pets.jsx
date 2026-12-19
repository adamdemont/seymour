// Pets (Home; modules redesign, December 16; prototype "Pets"): your pets, their vaccines and
// their vet visits, on commons Pets, Vaccinations and Appointments. A vaccine's next due date
// comes from its latest dose; "Given today" logs the next dose and moves the due date on by the
// same interval as before. Nothing is guessed: a vaccine with no next date has none.

import { t } from '@core/catalog.js';
import { daysBetween, addDays, today } from '@db/v2/records.js';
import { RecordsScreen, day, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

const SOON = 30;
const VISIT_TYPES = /** @type {const} */ (['Vet Visit', 'Vaccination', 'Checkup', 'Dental Cleaning', 'Grooming', 'Urgent Care', 'Emergency', 'Lab Work', 'Specialist', 'Other']);

/** "3 years old", "7 months old", from a birth date as precise as it's known. @param {string | null} birth @param {string} now */
export function age(birth, now) {
  if (!birth) return '';
  const y = Number(birth.slice(0, 4)), m = birth.length >= 7 ? Number(birth.slice(5, 7)) : null;
  const ny = Number(now.slice(0, 4)), nm = Number(now.slice(5, 7)), nd = Number(now.slice(8, 10));
  if (m == null) return ny - y > 0 ? t('frame.pets.ageYears', { n: ny - y }) : '';
  let months = (ny - y) * 12 + (nm - m);
  if (birth.length === 10 && nd < Number(birth.slice(8, 10))) months -= 1;
  if (months < 0) return '';
  return months >= 24 ? t('frame.pets.ageYears', { n: Math.floor(months / 12) }) : t('frame.pets.ageMonths', { n: months });
}

/** Whether a due date is past, soon (within 30 days) or later. @param {string | null} due @param {string} now */
export function dueState(due, now) {
  if (!due) return null;
  const d = daysBetween(now, due);
  return d < 0 ? 'overdue' : d <= SOON ? 'soon' : 'later';
}

/** A due date as a badge. @param {string | null} due @param {string} now @param {string} [words] */
const dueBadge = (due, now, words = 'frame.pets') => {
  const s = dueState(due, now);
  if (s === 'overdue') return { text: t(`${words}.overdue`, { date: day(due) }), tone: /** @type {const} */ ('bad') };
  if (s === 'soon') return { text: t(`${words}.dueSoon`, { date: day(due) }), tone: /** @type {const} */ ('warn') };
  return null;
};

/** @type {RecordModule} */
export const PETS = {
  id: 'pets', group: 'health', icon: 'paw', picks: ['pets.names'],
  sub: (all) => {
    const living = all.pets.filter((p) => !p.DeathDate);
    if (!all.pets.length) return t('frame.pets.subEmpty');
    const due = all.vaccines.filter((v) => v.IsLatest && dueState(v.NextDueDate, today()) !== 'later' && v.NextDueDate).length;
    return due ? t('frame.pets.subDue', { pets: t('frame.pets.nPets', { n: living.length }), n: due }) : t('frame.pets.sub', { pets: t('frame.pets.nPets', { n: living.length }) });
  },
  tabs: [
    {
      id: 'pets', table: 'Pets', query: 'pets.list', icon: 'paw',
      fields: [{ col: 'Name' }, { col: 'Species', words: true }, { col: 'Breed' }, { col: 'Sex', words: true }, { col: 'Birthdate' }, { col: 'IsSpayedNeutered' },
        { col: 'MicrochipID', hint: true }, { col: 'DeathDate', hint: true, table: false }, { col: 'Notes', table: false }],
      defaults: () => ({ Species: 'Dog' }),
      title: (r) => r.Name,
      badges: (r) => [r.DeathDate ? { text: t('frame.pets.inMemory') } : dueBadge(r.NextVaccineDue, today(), 'frame.pets.vaccine')],
      tone: (r) => (r.DeathDate ? null : dueState(r.NextVaccineDue, today()) === 'overdue' ? 'bad' : dueState(r.NextVaccineDue, today()) === 'soon' ? 'warn' : null),
      meta: (r) => [
        [t(`frame.pets.o.Species.${r.Species}`), r.Breed].filter(Boolean).join(', '),
        r.Sex && r.Sex !== 'Unknown' ? t(`frame.pets.o.Sex.${r.Sex}`) : null,
        r.DeathDate ? t('frame.pets.lived', { from: r.Birthdate ? day(r.Birthdate) : '?', to: day(r.DeathDate) }) : age(r.Birthdate, today()),
        !r.DeathDate && r.NextVaccineDue && dueState(r.NextVaccineDue, today()) === 'later' ? t('frame.pets.nextVaccine', { date: day(r.NextVaccineDue) }) : null,
        !r.DeathDate && r.NextVisitAt ? t('frame.pets.nextVisit', { when: moment(r.NextVisitAt) }) : null,
        r.MicrochipID ? t('frame.pets.chip', { id: r.MicrochipID }) : null,
      ],
      text: (r) => r.Notes,
      stats: (rows, all) => {
        const living = rows.filter((p) => !p.DeathDate);
        const due = all.vaccines.filter((v) => v.IsLatest && v.NextDueDate && dueState(v.NextDueDate, today()) !== 'later');
        const next = all.visits.filter((v) => v.ScheduledAt >= Date.now() && (v.Status === 'Scheduled' || v.Status === 'Rescheduled')).sort((a, b) => a.ScheduledAt - b.ScheduledAt)[0];
        return [
          { label: t('frame.pets.stat.pets'), value: living.length },
          { label: t('frame.pets.stat.due'), value: due.length, bad: due.some((v) => dueState(v.NextDueDate, today()) === 'overdue'), note: due.map((v) => v.PetName).filter((x, i, a) => a.indexOf(x) === i).join(', ') || undefined },
          { label: t('frame.pets.stat.visit'), value: next ? moment(next.ScheduledAt) : t('frame.pets.stat.none'), note: next ? `${next.PetName}, ${t(`frame.pets.o.AppointmentType.${next.AppointmentType}`)}` : undefined },
        ];
      },
    },
    {
      id: 'vaccines', table: 'Vaccinations', query: 'pets.vaccines', icon: 'shield-check',
      fields: [{ col: 'PetID', pick: 'pets.names' }, { col: 'VaccineName', hint: true }, { col: 'DateGiven' }, { col: 'NextDueDate', hint: true }, { col: 'DoseNumber' }, { col: 'LotNumber', table: false }],
      defaults: () => ({ DateGiven: today() }),
      title: (r, typed) => [r.VaccineName, r.PetName ?? typed?.PetID].filter(Boolean).join(', '),
      badges: (r) => [r.IsLatest ? dueBadge(r.NextDueDate, today()) : { text: t('frame.pets.earlierDose') }],
      tone: (r) => (!r.IsLatest ? null : dueState(r.NextDueDate, today()) === 'overdue' ? 'bad' : dueState(r.NextDueDate, today()) === 'soon' ? 'warn' : 'ok'),
      meta: (r) => [
        t('frame.pets.given', { date: day(r.DateGiven) }),
        r.NextDueDate && r.IsLatest ? t('frame.pets.due', { date: day(r.NextDueDate) }) : null,
        r.DoseNumber ? t('frame.pets.dose', { n: r.DoseNumber }) : null,
        r.LotNumber ? t('frame.pets.lot', { lot: r.LotNumber }) : null,
      ],
      actions: [{
        id: 'again', icon: 'done', label: 'frame.pets.givenToday', when: (r) => Boolean(r.IsLatest),
        run: (r) => {
          const now = today();
          const gap = r.NextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(r.DateGiven) ? daysBetween(r.DateGiven, r.NextDueDate) : null;
          return [{ o: 'put', t: 'Vaccinations', k: againKey(r.key, now), v: { PetID: r.PetID, VaccineName: r.VaccineName, DoseNumber: r.DoseNumber ? r.DoseNumber + 1 : null,
            DateGiven: now, NextDueDate: gap && gap > 0 ? addDays(now, gap) : null, TrashedAt: null, CreatedAt: Date.now() } },
            // Out of the Trash if it was undone earlier today (a put keeps a set's TrashedAt).
            { o: 'set', t: 'Vaccinations', k: againKey(r.key, now), v: { TrashedAt: null } }];
        },
        said: (r) => t('frame.pets.givenSaid', { name: r.VaccineName, pet: r.PetName }),
        // To the Trash, not deleted: a deleted key can never be used again, and pressing it again
        // the same day puts the same key back.
        undo: (r) => [{ o: 'set', t: 'Vaccinations', k: againKey(r.key, today()), v: { TrashedAt: Date.now() } }],
      }],
    },
    {
      id: 'visits', table: 'Appointments', query: 'pets.visits', icon: 'stethoscope',
      fields: [{ col: 'PetID', pick: 'pets.names' }, { col: 'AppointmentType', words: true, options: VISIT_TYPES }, { col: 'ScheduledAt' }, { col: 'Status', words: true },
        { col: 'Reason', wide: true }, { col: 'DurationMinutes', table: false }, { col: 'Notes', table: false }],
      defaults: () => ({ AppointmentType: 'Vet Visit', Status: 'Scheduled' }),
      sort: (a, b) => {
        const now = Date.now();
        const up = (/** @type {any} */ x) => x.ScheduledAt >= now - 86_400_000 && (x.Status === 'Scheduled' || x.Status === 'Rescheduled');
        if (up(a) !== up(b)) return up(a) ? -1 : 1;
        return up(a) ? a.ScheduledAt - b.ScheduledAt : b.ScheduledAt - a.ScheduledAt;
      },
      title: (r, typed) => [t(`frame.pets.o.AppointmentType.${r.AppointmentType}`), r.PetName ?? typed?.PetID].filter(Boolean).join(', '),
      badges: (r) => [
        (r.Status === 'Scheduled' || r.Status === 'Rescheduled') && r.ScheduledAt >= Date.now() && { text: t('frame.pets.upcoming'), tone: /** @type {const} */ ('going') },
        r.Status !== 'Scheduled' && { text: t(`frame.pets.o.Status.${r.Status}`), tone: r.Status === 'Completed' ? /** @type {const} */ ('ok') : undefined },
      ],
      meta: (r) => [moment(r.ScheduledAt), r.DurationMinutes ? t('frame.pets.minutes', { n: r.DurationMinutes }) : null, r.Reason],
      text: (r) => r.Notes,
      actions: [{
        id: 'done', icon: 'done', label: 'frame.pets.markDone',
        when: (r) => (r.Status === 'Scheduled' || r.Status === 'Rescheduled') && r.ScheduledAt <= Date.now() + 86_400_000,
        run: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: 'Completed' } }],
        said: (r) => t('frame.pets.doneSaid', { pet: r.PetName }),
        undo: (r) => [{ o: 'set', t: 'Appointments', k: r.key, v: { Status: r.Status } }],
      }],
    },
  ],
};

/** The key of a dose given again: the same on every device for the same dose and day. @param {string} key @param {string} on */
const againKey = (key, on) => `${key}+${on}`;

export function PetsScreen() {
  useWords('pets');
  return <RecordsScreen m={PETS} />;
}
