// Health > Medicines' own code (expert pass, December 19; pharmacist, physician, patient advocate):
// refill reminders as tasks, a medicine's official label and plain-language page, questions to take
// to your pharmacist about everything you take together, and ways to pay less. RxNav's interaction
// checker was retired on January 2, 2024 (NLM's RxNav FAQ, checked December 19, 2026), and no free
// source replaces it, so Seymour sends you to the pharmacist with the whole list instead of guessing.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Letter, Links, Nothing, Steps, help, longDate, today } from '../Tools.jsx';
import { refillsDue } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** A medicine's name as a card shows it, with whose it is. @param {any} m */
const nameOf = (m) => [m.MedicationIDName ?? '', m.Dosage ?? ''].filter(Boolean).join(' ') + (m.PersonIDName ? ` (${m.PersonIDName})` : '');
/** The medicines still taken. @param {any[]} rows */
const active = (rows) => rows.filter((m) => m.Status !== 'Stopped' && m.MedicationIDName);

// DailyMed's search by name (its help page's own example, checked December 19, 2026) and MedlinePlus's
// A to Z of medicines.
/** @param {string} name */
const dailymed = (name) => `https://www.dailymed.nlm.nih.gov/dailymed/search.cfm?adv=1&query=${encodeURIComponent(`NAME:(${name})`)}`;
const MEDLINEPLUS = 'https://medlineplus.gov/druginformation.html';

/** @param {ToolProps} p */
function Refills({ all }) {
  useWords('medicines');
  const due = refillsDue(all.medicines ?? []);
  const now = today();
  if (!due.length) return <Nothing text={t('frame.medicines.rf.none')} />;
  const remind = async () => {
    let n = 0;
    for (const { med, by } of due) {
      if (now > by) continue;
      const at = new Date(`${by}T09:00:00`);
      at.setDate(at.getDate() - 3);
      const title = med.PharmacyEstablishmentIDName ? t('frame.medicines.rf.taskAt', { med: nameOf(med), pharmacy: med.PharmacyEstablishmentIDName })
        : t('frame.medicines.rf.task', { med: nameOf(med) });
      await library.change(addTask({ title, dueAt: Math.max(at.getTime(), Date.now()), now: Date.now() }).changes);
      n++;
    }
    say(t('frame.medicines.rf.added', { n }));
  };
  return (
    <>
      <Facts heading={t('frame.medicines.rf.h')} rows={due.map(({ med, by }) => (now > by ? /** @type {const} */ ([nameOf(med), longDate(by), 'bad']) : [nameOf(med), soon() >= by ? t('frame.medicines.rf.soon', { date: longDate(by) }) : longDate(by)]))} />
      <p class="fr-hint">{t('frame.medicines.rf.how')}</p>
      <p><button type="button" class="fr-btn fr-btn--primary" onClick={remind}><Icon name="tasks" />{t('frame.medicines.rf.remind')}</button></p>
    </>
  );
}
/** A week from today. */
function soon() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** @param {ToolProps} p */
function Label({ all }) {
  useWords('medicines');
  const meds = [...new Set(active(all.medicines ?? []).map((m) => String(m.MedicationIDName)))];
  const [pick, setPick] = useState('');
  const [typed, setTyped] = useState('');
  const name = (typed.trim() || pick || meds[0] || '').slice(0, 100);
  return (
    <>
      {meds.length > 0 && (
        <div class="fr-formfield">
          <label class="fr-label" for="md-label-pick">{t('frame.medicines.lb.pick')}</label>
          <select id="md-label-pick" class="fr-input" value={pick || meds[0]} onChange={(e) => { setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value); setTyped(''); }}>
            {meds.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      )}
      <div class="fr-formfield">
        <label class="fr-label" for="md-label-typed">{t('frame.medicines.lb.typed')}</label>
        <input id="md-label-typed" class="fr-input" type="text" autoComplete="off" maxLength={100} value={typed} onInput={(e) => setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      {name ? (
        <Links heading={t('frame.medicines.lb.for', { name })} items={[
          { href: dailymed(name), text: t('frame.medicines.lb.dailymed'), note: t('frame.medicines.lb.dailymedNote') },
          { href: MEDLINEPLUS, text: t('frame.medicines.lb.medlineplus'), note: t('frame.medicines.lb.medlineplusNote', { name }) },
        ]} />
      ) : <Nothing text={t('frame.medicines.lb.first')} />}
    </>
  );
}

/** @param {ToolProps} p */
function Interactions({ all }) {
  useWords('medicines');
  const meds = active(all.medicines ?? []);
  if (!meds.length) return <Nothing text={t('frame.medicines.ix.none')} />;
  const text = [
    t('frame.medicines.ix.intro'),
    '',
    ...meds.map((m) => `- ${nameOf(m)}${m.Frequency ? `, ${m.Frequency.toLowerCase()}` : ''}`),
    `- ${t('frame.medicines.ix.also')}`,
    '',
    t('frame.medicines.ix.questions'),
    `1. ${t('frame.medicines.ix.q1')}`,
    `2. ${t('frame.medicines.ix.q2')}`,
    `3. ${t('frame.medicines.ix.q3')}`,
    `4. ${t('frame.medicines.ix.q4')}`,
  ].join('\n');
  return (
    <>
      <p class="fr-toolwarn">{t('frame.medicines.ix.why')}</p>
      <Letter name="pharmacist" text={text} label={t('frame.medicines.ix.letter')} />
      <Facts rows={[[t('frame.medicines.ix.mtm'), t('frame.medicines.ix.mtmWhat')]]} />
    </>
  );
}

// Ways to pay less, and where to look.
function Price() {
  useWords('medicines');
  return (
    <>
      <Steps id="medicines.price" heading={t('frame.medicines.pr.h')} items={['generic', 'supply', 'cash', 'maker', 'medicare'].map((id) => ({ id, text: t(`frame.medicines.pr.${id}`) }))} />
      <Links heading={t('frame.medicines.pr.where')} items={[help('cost_plus'), help('needymeds'), help('medicare_extra_help')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    refills: { Sheet: Refills, icon: 'alarm', uses: [] },
    label: { Sheet: Label, icon: 'file', uses: [] },
    interactions: { Sheet: Interactions, icon: 'shield', uses: [] },
    price: { Sheet: Price, icon: 'cash', uses: [] },
  },
};
