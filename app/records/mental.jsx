// Mental (Health; Round 3, December 17, Adam’s notes): free crisis and support lines first, a
// coping plan (CopingTools, Seymour’s own until commons has one), therapists, sessions and
// conditions from Medical’s tables, and Journal’s mood.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { MEDICAL } from './medical.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: '988 Suicide & Crisis Lifeline', url: 'https://988lifeline.org/', about: 'Call or text 988, or chat online, any time. Free and private.' },
  { name: 'Crisis Text Line', url: 'https://www.crisistextline.org/', about: 'Text HOME to 741741 to reach a trained crisis counselor, any time.' },
  { name: 'Veterans Crisis Line', url: 'https://www.veteranscrisisline.net/', about: 'Call 988 and press 1, or text 838255, for veterans and their families.' },
  { name: 'The Trevor Project', url: 'https://www.thetrevorproject.org/get-help/', about: 'Crisis support for LGBTQ+ young people: call, text or chat, any time.' },
  { name: 'SAMHSA National Helpline', url: 'https://www.samhsa.gov/find-help/helplines/national-helpline', about: '1-800-662-4357: free, confidential treatment referrals, any time, in English and Spanish.' },
  { name: 'FindTreatment.gov', url: 'https://findtreatment.gov/', about: 'Find mental health and substance use treatment near you, including free and low-cost care.' },
  { name: 'NAMI HelpLine', url: 'https://www.nami.org/support-education/nami-helpline/', about: 'Information, support and referrals from the National Alliance on Mental Illness.' },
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
const medicalConditions = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (MEDICAL.tabs.find((x) => x.id === 'conditions'));

/** @type {RecordModule} */
export const MENTAL = {
  id: 'mental', group: 'health', icon: 'brain', picks: [...new Set([...(MEDICAL.picks ?? [])])],
  sub: (all) => (all.coping.length ? t('frame.mental.sub', { n: all.coping.length }) : t('frame.mental.subEmpty')),
  tabs: [
    {
      id: 'help', table: 'CopingTools', query: 'mental.coping', icon: 'call', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
    {
      id: 'coping', table: 'CopingTools', query: 'mental.coping', icon: 'handshake',
      fields: [{ col: 'Name', as: 'CopingToolsName', hint: true }, { col: 'ToolType', words: true }, { col: 'Steps', hint: true, wide: true, table: false }, { col: 'HelpfulRating', hint: true }],
      defaults: () => ({ ToolType: 'Calming' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.ToolType ? t(`frame.mental.o.ToolType.${r.ToolType}`) : null), (r.HelpfulRating ? t('frame.mental.m.HelpfulRating', { v: r.HelpfulRating }) : null)],
      text: (r) => r.Steps,
    },
    {
      ...medicalDoctors,
      query: 'mental.doctors',
      defaults: (rows, picks) => ({ ...medicalDoctors.defaults?.(rows, picks), Specialty: 'Therapist' }),
    },
    {
      ...medicalAppointments,
      query: 'mental.appointments',
      defaults: (rows, picks) => ({ ...medicalAppointments.defaults?.(rows, picks), AppointmentType: 'Therapy' }),
    },
    {
      ...medicalConditions,
      query: 'mental.conditions',
      defaults: (rows, picks) => ({ ...medicalConditions.defaults?.(rows, picks), ConditionType: 'Mental Health', Status: 'Active' }),
    },
  ],
  links: [{ id: 'mood', to: '/journal/mood' }],
};

export function MentalScreen() {
  useWords('medical', 'mental');
  return <RecordsScreen m={MENTAL} />;
}
