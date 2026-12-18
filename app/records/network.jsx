// Network (Career; Round 2, December 16, from Adam's notes: "Network (References, Recruiters,
// etc.)"): the people you know through work, on the same People and Contacts rows as Personal's
// Contacts, so nobody is kept twice. People (coworkers, clients, mentors: where they work now,
// how to reach them, how often you'd like to be in touch), Recruiters (the agency, the jobs
// they've brought you), References (moved here from Jobs: who'll speak for you) and Log (each
// call, coffee or message, tied to a company or an application when it was about one).
// Jobs reads this back: an application or organization says who you know there.

import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { contactKey, dueIn } from '@db/v2/store-contacts.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { personKey, reachRows, workRows } from './career.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/store.js').Change} Change */
/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */

const PERSON = { table: 'People', col: 'Name', prefix: 'person' };
const ORG = { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey };

/** The key of the person a form names: one you have by that name, or the one the name makes. @param {unknown} typed @param {Picks} picks */
export function personOf(typed, picks) {
  const name = String(typed ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!name) return null;
  return (picks['people.names'] ?? []).find((p) => p.name.toLowerCase() === name.toLowerCase())?.key ?? personKey(name);
}

/** Days since a date as precise as it's known (a year or month counts from its first day). @param {unknown} d */
const ago = (d) => daysBetween(String(d ?? '').slice(0, 10).padEnd(10, '-01').slice(0, 10), today());

/** Days until you meant to be in touch (0 or less = now), or null with no reminder. @param {any} r */
export const touchIn = (r) => dueIn(r.LastDate ?? null, r.ReachOutEveryDays ?? null, today());

/** "Last in touch Dec 3 (Coffee)", or that you haven't logged a talk yet. @param {any} r */
const lastLine = (r) => (r.LastDate
  ? t('frame.network.lastTalk', { date: day(r.LastDate), how: r.LastType ? t(`frame.network.o.InteractionType.${r.LastType}`) : '' })
  : t('frame.network.noTalks'));

/** Where someone works: "Engineering Manager at Acme". @param {any} r */
const workLine = (r) => (r.OrgName ? (r.JobTitle ? t('frame.network.titleAt', { title: r.JobTitle, org: r.OrgName }) : t('frame.network.at', { org: r.OrgName })) : r.JobTitle || null);

/** A card's ways to reach someone. @param {any} r */
const reach = (r) => [
  r.Email && { href: `mailto:${r.Email}`, text: t('frame.network.email') },
  r.Phone && { href: `tel:${String(r.Phone).replace(/[^\d+]/g, '')}`, text: t('frame.network.call') },
  r.LinkedInSlug && { href: `https://www.linkedin.com/in/${encodeURIComponent(r.LinkedInSlug)}`, text: 'LinkedIn' },
];

/** @type {FormField[]} */
const REACH = [
  { col: 'Email', virtual: { type: 'text', max: 254 }, aka: ['Email Address', 'E-mail'] },
  { col: 'Phone', virtual: { type: 'text', max: 40 }, aka: ['Phone Number', 'Mobile'] },
  { col: 'LinkedIn', virtual: { type: 'text', max: 200 }, hint: true, aka: ['LinkedIn URL', 'Profile URL'] },
];

/**
 * A contact tab (People or Recruiters): a Contacts row keyed by its person, with where they
 * work, how to reach them and a note kept on the person.
 * @param {'people' | 'recruiters'} id @param {FormField[]} lead the fields before where they work @param {string} orgWords
 * @returns {RecordTab}
 */
const contactTab = (id, lead, orgWords) => ({
  id, table: 'Contacts', query: `network.${id}`, icon: id === 'people' ? 'users' : 'briefcase',
  fields: [
    { col: 'PersonID', pick: 'people.names', create: PERSON, addOnly: true, aka: ['Full Name', 'Name', 'First Name'] },
    ...lead,
    { col: 'WorksAt', as: orgWords, pick: 'career.orgs', virtual: { type: 'text', max: 200 }, aka: ['Company', 'Company Name', 'Organization', 'Agency'] },
    { col: 'JobTitle', virtual: { type: 'text', max: 200 }, aka: ['Position', 'Title', 'Job Title'] },
    ...REACH,
    { col: 'ReachOutEveryDays', hint: true },
    { col: 'Note', wide: true, table: false, virtual: { type: 'long', max: 2000 }, aka: ['Notes'] },
  ],
  defaults: () => (id === 'people' ? { Relationship: 'Coworker' } : {}),
  before: (v) => (id === 'recruiters' ? { ...v, Relationship: 'Recruiter' } : v),
  keyOf: (v, picks) => { const p = personOf(v.PersonID, picks); return p ? contactKey(p) : null; },
  toForm: (row) => ({ WorksAt: row.OrgName, JobTitle: row.JobTitle, Email: row.Email, Phone: row.Phone, LinkedIn: row.LinkedInSlug, Note: row.Note }),
  after: (_, v, row, picks) => {
    const now = Date.now(), p = /** @type {string | null} */ (v.PersonID ?? row?.PersonID ?? null);
    if (!p) return [];
    /** @type {Change[]} */ const out = [...reachRows(p, v, row, now), ...workRows(p, v.WorksAt, v.JobTitle, row, picks['career.orgs'] ?? [], orgKey, now)];
    if (v.Note !== undefined) out.push({ o: 'set', t: 'People', k: p, v: { Note: v.Note } });
    return out;
  },
  title: (r, typed) => r.PersonName ?? typed?.PersonID ?? '',
  chips: [{ id: 'all', test: () => true }, { id: 'due', test: (r) => 0 >= (touchIn(r) ?? 1) }],
  badges: (r) => {
    const n = touchIn(r);
    return [
      id === 'people' && r.Relationship !== 'Coworker' && { text: t(`frame.network.o.Relationship.${r.Relationship}`) },
      n != null && 0 >= n && { text: t('frame.network.touchNow'), tone: 'warn' },
      n != null && n > 0 && 7 >= n && { text: t('frame.network.touchSoon', { n }) },
      r.ReferenceKey && { text: t('frame.network.isReference'), tone: 'ok' },
      r.Jobs > 0 && { text: t('frame.network.nJobs', { n: r.Jobs }), tone: 'going' },
    ];
  },
  meta: (r) => [workLine(r), lastLine(r), r.ReachOutEveryDays ? t('frame.network.every', { n: r.ReachOutEveryDays }) : null, r.Email, r.Phone],
  text: (r) => r.Note,
  links: reach,
  actions: [
    { id: 'log', icon: 'plus', label: 'frame.network.act.log', primary: true,
      open: (r) => ({ tab: 'log', values: { ContactPersonID: r.PersonName, InteractionDate: today(), InteractionType: 'Message', OrganizationID: r.OrgName ?? null } }) },
    { id: 'reference', icon: 'users', label: 'frame.network.act.reference', when: (r) => !r.ReferenceKey && r.Relationship !== 'Recruiter',
      open: (r) => ({ tab: 'references', values: { ReferencePersonID: r.PersonName, Relationship: r.Relationship === 'Client' ? 'Client' : r.Relationship === 'Coworker' ? 'Coworker' : 'Other', IsActive: 1 } }) },
  ],
  stats: (rows) => {
    const due = rows.filter((r) => 0 >= (touchIn(r) ?? 1)).length;
    const month = rows.filter((r) => r.LastDate && 30 >= ago(r.LastDate)).length;
    return [
      { label: t(`frame.network.stat.${id}`), value: rows.length },
      { label: t('frame.network.stat.due'), value: due, bad: due > 0 },
      { label: t('frame.network.stat.month'), value: month },
    ];
  },
});

/** @type {RecordModule} */
export const NETWORK = {
  id: 'network', group: 'career', icon: 'users',
  picks: ['people.names', 'career.orgs', 'resume.jobNames', 'jobs.applicationNames'],
  sub: (all) => {
    const n = (all.people?.length ?? 0) + (all.recruiters?.length ?? 0);
    if (!n && !all.references?.length) return t('frame.network.subEmpty');
    const due = [...(all.people ?? []), ...(all.recruiters ?? [])].filter((r) => 0 >= (touchIn(r) ?? 1)).length;
    const people = t('frame.network.nPeople', { n });
    return due ? t('frame.network.subDue', { people, n: due }) : t('frame.network.subAll', { people });
  },
  tabs: [
    contactTab('people', [{ col: 'Relationship', words: true, options: ['Coworker', 'Client', 'Mentor'] }], 'WorksAt'),
    contactTab('recruiters', [], 'Agency'),
    {
      id: 'references', table: 'WorkReferences', query: 'jobs.references', icon: 'verified',
      fields: [
        { col: 'ReferencePersonID', pick: 'people.names', create: PERSON, addOnly: true, aka: ['Full Name', 'Name', 'Reference'] },
        { col: 'Relationship', words: true },
        { col: 'PersonOrganizationID', pick: 'resume.jobNames', hint: true, aka: ['Where'] },
        ...REACH,
        { col: 'PermissionDate', hint: true }, { col: 'IsActive' },
      ],
      defaults: () => ({ IsActive: 1 }),
      toForm: (row) => ({ Email: row.Email, Phone: row.Phone, LinkedIn: row.LinkedInSlug }),
      after: (_, v, row) => {
        const p = v.ReferencePersonID ?? row?.ReferencePersonID;
        return p ? reachRows(p, v, row, Date.now()) : [];
      },
      title: (r, typed) => r.PersonName ?? typed?.ReferencePersonID ?? '',
      chips: [{ id: 'active', test: (r) => r.IsActive === 1 }, { id: 'all', test: () => true }],
      badges: (r) => [!r.IsActive && { text: t('frame.network.notAsking') }, r.Used > 0 && { text: t('frame.network.usedN', { n: r.Used }) }],
      meta: (r) => [
        r.Relationship && t(`frame.network.o.Relationship.${r.Relationship}`) + (r.JobOrg ? ` · ${[r.JobTitle, r.JobOrg].filter(Boolean).join(', ')}` : ''),
        r.Email, r.Phone, r.PermissionDate && t('frame.network.okd', { date: day(r.PermissionDate) }),
      ],
      links: reach,
      actions: [
        { id: 'log', icon: 'plus', label: 'frame.network.act.log',
          open: (r) => ({ tab: 'log', values: { ContactPersonID: r.PersonName, InteractionDate: today(), InteractionType: 'Message' } }) },
      ],
    },
    {
      id: 'log', table: 'Interactions', query: 'network.log', icon: 'chat',
      fields: [
        { col: 'ContactPersonID', pick: 'people.names', create: PERSON, aka: ['Name', 'Person', 'With'] },
        { col: 'InteractionType', words: true, aka: ['Type', 'How'] },
        { col: 'InteractionDate', aka: ['Date', 'When'] },
        { col: 'OrganizationID', pick: 'career.orgs', create: ORG, hint: true, aka: ['Company', 'Organization'] },
        { col: 'JobApplicationID', pick: 'jobs.applicationNames', hint: true, table: false },
        { col: 'Notes', wide: true, aka: ['Note', 'Notes'] },
      ],
      defaults: () => ({ InteractionDate: today(), InteractionType: 'Message' }),
      title: (r, typed) => r.PersonName ?? typed?.ContactPersonID ?? '',
      chips: [{ id: 'recent', test: (r) => 30 >= ago(r.InteractionDate) }, { id: 'all', test: () => true }],
      badges: (r) => [r.InteractionType && { text: t(`frame.network.o.InteractionType.${r.InteractionType}`) }],
      meta: (r) => [day(r.InteractionDate), r.JobTitle ? t('frame.network.aboutJob', { job: [r.JobTitle, r.JobOrg].filter(Boolean).join(', ') }) : r.OrgName],
      text: (r) => r.Notes,
      stats: (rows) => {
        const month = rows.filter((r) => 30 >= ago(r.InteractionDate));
        return [
          { label: t('frame.network.stat.talks30'), value: month.length },
          { label: t('frame.network.stat.people30'), value: new Set(month.map((r) => r.ContactPersonID)).size },
        ];
      },
    },
  ],
};

export function NetworkScreen() {
  useWords('network');
  return <RecordsScreen m={NETWORK} />;
}
