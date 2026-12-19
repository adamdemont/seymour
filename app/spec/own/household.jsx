// Family > Household's own code (expert pass, December 19): chores passed along fairly each week,
// an emergency card from what Health, Pets, Insurance and Contacts already keep, and a sheet for a
// babysitter or house-sitter. Cards and sheets are words you copy or download: nothing is sent.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Letter, Nothing } from '../Tools.jsx';
import { rotated } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */


/** @param {ToolProps} p */
function Rotate({ all }) {
  useWords('household');
  const chores = (all.chores ?? []).filter((c) => c.IsActive !== 0);
  const names = new Map(chores.filter((c) => c.AssignedPersonID).map((c) => [c.AssignedPersonID, c.AssignedPersonIDName]));
  const people = [...names.keys()].sort((a, b) => String(names.get(a)).localeCompare(String(names.get(b))));
  if (people.length < 2) return <Nothing text={t('frame.household.rotateFirst')} />;
  /** @param {any[]} list */
  const points = (list) => people.map((k) => /** @type {const} */ ([String(names.get(k)), t('frame.household.points', { n: list.filter((c) => c.AssignedPersonID === k).reduce((s, c) => s + (Number(c.Points) || 1), 0) })]));
  const moves = rotated(chores, people);
  const after = chores.map((c) => ({ ...c, AssignedPersonID: moves.find((m) => m.key === c.key)?.to ?? c.AssignedPersonID }));
  const run = async () => {
    await library.change(moves.flatMap((m) => editRecord('Chores', m.key, { AssignedPersonID: m.to }).changes));
    say(t('frame.household.rotated', { n: moves.length }));
  };
  return (
    <>
      <Facts heading={t('frame.household.now')} rows={points(chores)} />
      <Facts heading={t('frame.household.after')} rows={points(after)} />
      <p class="fr-hint">{t('frame.household.rotateHint')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={run}><Icon name="repeat" />{t('frame.household.rotateNow')}</button></p>
    </>
  );
}

/** The emergency card's lines, from what the app already keeps about you (and your pets). */
export function useCard() {
  const rows = (/** @type {string} */ q) => /** @type {any[]} */ (useQuery(q).result.value ?? []);
  const conditions = rows('medical.conditions').filter((c) => c.Status !== 'Resolved');
  const medicines = rows('medical.medicines').filter((m) => m.Status === 'Active');
  const doctors = rows('medical.doctors');
  const policies = rows('insurance.policies').filter((p) => p.Status === 'Active' && ['Health', 'Dental', 'Vision'].includes(p.PolicyType));
  const people = rows('contacts.list').filter((c) => c.relationship === 'Family');
  const pets = rows('pets.list').filter((p) => !p.DeathDate);
  const allergies = conditions.filter((c) => c.ConditionType === 'Allergy');
  const other = conditions.filter((c) => c.ConditionType !== 'Allergy');
  const list = (/** @type {string} */ h, /** @type {string[]} */ xs) => (xs.length ? [h, ...xs.map((x) => `- ${x}`), ''] : []);
  return [
    ...list(t('frame.household.card.allergies'), allergies.map((a) => `${a.Name}${a.Reaction ? `: ${a.Reaction}` : ''}`)),
    ...list(t('frame.household.card.conditions'), other.map((c) => c.Name)),
    ...list(t('frame.household.card.medicines'), medicines.map((m) => [m.MedicineName, m.Strength, m.Dosage, m.Frequency].filter(Boolean).join(', '))),
    ...list(t('frame.household.card.doctors'), doctors.map((d) => [d.PersonName, d.Specialty, d.Phone].filter(Boolean).join(', '))),
    // The last four of a member number only: never the whole number.
    ...list(t('frame.household.card.insurance'), policies.map((p) => [p.Provider ?? p.Name, p.PolicyType, p.LastFour ? t('frame.household.card.endsIn', { last: p.LastFour }) : ''].filter(Boolean).join(', '))),
    ...list(t('frame.household.card.contacts'), people.map((c) => `${c.name} (${c.relationship})`)),
    ...list(t('frame.household.card.pets'), pets.map((p) => [p.Name, p.Species, p.Breed, p.MicrochipID ? t('frame.household.card.chip') : ''].filter(Boolean).join(', '))),
  ];
}

// Whose card, and the card from what the app keeps.
function Emergency() {
  useWords('household');
  const [name, setName] = useState('');
  const lines = useCard();
  const text = [t('frame.household.card.title', { name: name || t('frame.household.card.me') }), '', ...lines, t('frame.household.card.call')].join('\n');
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ec-name">{t('frame.household.card.name')}</label>
        <input id="fr-ec-name" class="fr-input" autoComplete="name" value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      {lines.length === 0 && <Nothing text={t('frame.household.card.empty')} />}
      <Letter name="emergency-card" label={t('frame.household.card.label')} text={text} />
    </>
  );
}

// A sheet for a sitter: your notes and the emergency card.
function Sitter() {
  useWords('household');
  const lines = useCard();
  const [f, setF] = useState({ address: '', bedtime: '', rules: '', wifi: '', back: '' });
  /** @param {keyof typeof f} k */
  const field = (k) => (
    <div class="fr-formfield" key={k}>
      <label class="fr-label" for={`fr-sit-${k}`}>{t(`frame.household.sit.${k}`)}</label>
      {k === 'rules'
        ? <textarea id={`fr-sit-${k}`} class="fr-input" rows={3} value={f[k]} onInput={(e) => setF({ ...f, [k]: /** @type {HTMLTextAreaElement} */ (e.currentTarget).value })} />
        : <input id={`fr-sit-${k}`} class="fr-input" value={f[k]} onInput={(e) => setF({ ...f, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value })} />}
    </div>
  );
  const text = [
    t('frame.household.sit.title'), '',
    f.address && `${t('frame.household.sit.address')}: ${f.address}`,
    f.back && `${t('frame.household.sit.back')}: ${f.back}`,
    f.bedtime && `${t('frame.household.sit.bedtime')}: ${f.bedtime}`,
    f.wifi && `${t('frame.household.sit.wifi')}: ${f.wifi}`,
    f.rules && `\n${t('frame.household.sit.rules')}:\n${f.rules}`, '',
    ...lines,
    t('frame.household.card.call'),
  ].filter((x) => typeof x === 'string').join('\n').replace(/\n{3,}/g, '\n\n');
  return (
    <>
      {field('address')}{field('back')}{field('bedtime')}{field('wifi')}{field('rules')}
      <p class="fr-hint">{t('frame.household.sit.never')}</p>
      <Letter name="sitter-sheet" label={t('frame.household.sit.label')} text={text} />
    </>
  );
}

/** Whole years since a date given as 1985, 1985-09 or 1985-09-09 (null when unknown). @param {unknown} born */
function ageOf(born) {
  const m = typeof born === 'string' ? /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(born) : null;
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const md = (now.getMonth() + 1) * 100 + now.getDate();
  if (m[2] && md < Number(m[2]) * 100 + Number(m[3] ?? 1)) age--;
  return 0 > age ? null : age;
}

// Who's in the household: family from People, the children in Parenting, the people you care for, with
// each one's age and the allergies Health keeps for them.
function Members() {
  useWords('household');
  const contacts = /** @type {any[]} */ (useQuery('contacts.list').result.value ?? []);
  const kids = /** @type {any[]} */ (useQuery('spec.parenting.kids').result.value ?? []);
  const cared = /** @type {any[]} */ (useQuery('spec.caregiving.recipients').result.value ?? []);
  const conditions = /** @type {any[]} */ (useQuery('spec.medicines.conditions').result.value ?? []);
  /** @type {Map<string, { name: string, rel: string, age: number | null }>} */ const people = new Map();
  for (const k of kids) people.set(k.key, { name: k.Name, rel: t('frame.household.mb.child'), age: ageOf(k.Birthdate) });
  for (const c of cared) if (!people.has(c.key)) people.set(c.key, { name: c.Name, rel: t('frame.household.mb.cared'), age: null });
  for (const c of contacts) if (c.relationship === 'Family' && !people.has(c.personKey)) people.set(c.personKey, { name: c.name, rel: t('frame.household.mb.family'), age: null });
  if (!people.size) return <Nothing text={t('frame.household.mb.first')} />;
  const allergies = (/** @type {string} */ key) => conditions.filter((x) => x.PersonID === key && x.ConditionType === 'Allergy').map((x) => x.Name);
  return (
    <section class="fr-toolsheet" aria-labelledby="fr-mb-h">
      <h2 class="fr-toolsheet__h" id="fr-mb-h">{t('frame.household.mb.h', { n: people.size })}</h2>
      <ul class="fr-toollinks__list">
        {[...people].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([key, p]) => {
          const a = allergies(key);
          return (
            <li key={key}>
              <strong>{p.name}</strong>{' '}
              <span class="fr-hint">{[p.rel, p.age != null ? t('frame.household.mb.age', { n: p.age }) : '', a.length ? t('frame.household.mb.allergies', { list: a.join(', ') }) : ''].filter(Boolean).join(' · ')}</span>
            </li>
          );
        })}
      </ul>
      <p class="fr-hint">{t('frame.household.mb.card')}</p>
    </section>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    members: {
      at: 0,
      tab: () => ({ id: 'members', table: 'Chores', query: 'spec.household.chores', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: () => <Members />, count: () => null }),
    },
  },
  tools: {
    rotate: { Sheet: Rotate, icon: 'repeat', uses: [] },
    emergency: { Sheet: Emergency, icon: 'id-card', uses: [] },
    sitter: { Sheet: Sitter, icon: 'house', uses: [] },
  },
};
