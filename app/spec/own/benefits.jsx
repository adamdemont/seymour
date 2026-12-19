// Government > Benefits' own code (expert pass, December 19): a renewal kit (the program's page, the
// papers still to gather, a reminder, and a check that it was received) and an appeal of a denial
// (the deadline as a task, how to ask for a hearing, and free legal aid).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { editRecord } from '@db/v2/records.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, longDate, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Each program's own page, from the design's checked programs. */
const PAGE = /** @type {Record<string, string>} */ ({
  SNAP: 'snap', Medicaid: 'medicaid', CHIP: 'chip', WIC: 'wic', SSI: 'ssa_disability', SSDI: 'ssa_disability',
  Unemployment: 'c1s_ui', 'Housing voucher': 'section8', LIHEAP: 'liheap', Lifeline: 'lifeline', 'Child care': 'childcare_gov',
});
/** Days from today to a date (YYYY-MM-DD). @param {string} d */
const daysTo = (d) => Math.round((new Date(`${d}T12:00:00`).getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86_400_000);
/** A date some days before another, at 9 AM. @param {string} d @param {number} n */
const before = (d, n) => { const x = new Date(`${d}T09:00:00`); x.setDate(x.getDate() - n); return x.getTime(); };

/** @param {{ cases: any[], value: string, onChange: (k: string) => void }} props */
function CasePick({ cases, value, onChange }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for="fr-bn-case">{t('frame.benefits.case')}</label>
      <select id="fr-bn-case" class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {cases.map((c) => <option key={c.key} value={c.key}>{`${t(`frame.benefits.o.Program.${c.Program}`)}${c.PersonIDName ? `, ${c.PersonIDName}` : ''}`}</option>)}
      </select>
    </div>
  );
}

/** @param {ToolProps} p */
function Renew({ all }) {
  useWords('benefits');
  const cases = (all.cases ?? []).filter((c) => !['Denied', 'Ended'].includes(c.Status));
  const [pick, setPick] = useState(cases.find((c) => c.RenewalDate)?.key ?? cases[0]?.key ?? '');
  if (!cases.length) return <Nothing text={t('frame.benefits.renewFirst')} />;
  const c = cases.find((x) => x.key === pick) ?? cases[0];
  const papers = (all.papers ?? []).filter((x) => x.Status !== 'Done');
  const left = c.RenewalDate ? daysTo(c.RenewalDate) : null;
  const program = t(`frame.benefits.o.Program.${c.Program}`);
  const remind = async () => {
    await library.change(addTask({ title: t('frame.benefits.renewTask', { program }), dueAt: before(c.RenewalDate, 30), now: Date.now() }).changes);
    say(t('frame.benefits.reminded'));
  };
  const sent = async () => {
    const now = Date.now();
    await library.change([
      ...editRecord('BenefitCases', c.key, { Status: 'Renewing' }).changes,
      ...addTask({ title: t('frame.benefits.checkTask', { program }), dueAt: now + 14 * 86_400_000, now }).changes,
    ]);
    say(t('frame.benefits.sentSaved'));
  };
  return (
    <>
      <CasePick cases={cases} value={c.key} onChange={setPick} />
      <Facts rows={[
        c.RenewalDate ? [t('frame.benefits.renewBy'), longDate(c.RenewalDate)] : [t('frame.benefits.renewBy'), t('frame.benefits.noDate')],
        left != null && [t('frame.benefits.daysLeft'), String(left), left < 30 ? 'bad' : 'good'],
        [t('frame.benefits.papersLeft'), String(papers.length)],
      ]} />
      {papers.length > 0 && <ul class="fr-toollinks__list">{papers.map((x) => <li key={x.key}>{x.Title}</li>)}</ul>}
      <Steps id={`benefits.renew.${c.key}`} items={['form', 'income', 'household', 'address', 'copies', 'send', 'receipt'].map((id) => ({ id, text: t(`frame.benefits.rn.${id}`) }))} />
      <p class="fr-toolletter__actions">
        {c.RenewalDate && <button type="button" class="fr-btn" onClick={remind}><Icon name="alarm" />{t('frame.benefits.remind')}</button>}
        <button type="button" class="fr-btn fr-btn--primary" onClick={sent}><Icon name="done" />{t('frame.benefits.sent')}</button>
      </p>
      <Links items={[PAGE[c.Program] ? help(PAGE[c.Program]) : help('usagov_benefits_p')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Appeal({ all }) {
  useWords('benefits');
  const cases = all.cases ?? [];
  const denied = cases.filter((c) => ['Denied', 'Appealing'].includes(c.Status));
  const list = denied.length ? denied : cases;
  const [pick, setPick] = useState(list[0]?.key ?? '');
  const [notice, setNotice] = useState('');
  const [days, setDays] = useState('');
  if (!list.length) return <Nothing text={t('frame.benefits.appealFirst')} />;
  const c = list.find((x) => x.key === pick) ?? list[0];
  const n = Number(days);
  let due = '';
  if (notice && n > 0) { const d = new Date(`${notice}T12:00:00`); d.setDate(d.getDate() + n); due = d.toISOString().slice(0, 10); }
  const program = t(`frame.benefits.o.Program.${c.Program}`);
  const save = async () => {
    const now = Date.now();
    await library.change([
      ...editRecord('BenefitCases', c.key, { Status: 'Appealing' }).changes,
      ...addTask({ title: t('frame.benefits.appealTask', { program, date: longDate(due) }), dueAt: before(due, 7), now }).changes,
    ]);
    say(t('frame.benefits.appealSaved'));
  };
  return (
    <>
      <CasePick cases={list} value={c.key} onChange={setPick} />
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ap-notice">{t('frame.benefits.noticeDate')}</label>
          <input id="fr-ap-notice" class="fr-input" type="date" max={today()} value={notice} onInput={(e) => setNotice(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ap-days">{t('frame.benefits.daysToAppeal')}</label>
          <input id="fr-ap-days" class="fr-input" inputMode="numeric" value={days} onInput={(e) => setDays(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 3))} />
        </div>
      </div>
      <p class="fr-hint">{t('frame.benefits.daysHint')}</p>
      {due && (
        <>
          <Facts rows={[[t('frame.benefits.appealBy'), longDate(due), daysTo(due) < 10 ? 'bad' : 'good'], [t('frame.benefits.daysLeft'), String(daysTo(due))]]} />
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="alarm" />{t('frame.benefits.appealSave')}</button></p>
        </>
      )}
      <Steps id={`benefits.appeal.${c.key}`} items={['read', 'ask', 'keep', 'evidence', 'help', 'hearing'].map((id) => ({ id, text: t(`frame.benefits.ap.${id}`) }))} />
      <Links items={[help('lsc_find'), ...(PAGE[c.Program] ? [help(PAGE[c.Program])] : [])]} />
    </>
  );
}

// What you say about your household, and the programs each points to (the design's checked programs).
// No income limits are guessed here: each program checks income its own way, by state and household size.
const SITUATIONS = /** @type {const} */ ([
  ['income', ['SNAP', 'Medicaid', 'Lifeline', 'LIHEAP', 'Housing voucher']],
  ['young', ['WIC', 'head_start', 'Child care']],
  ['kids', ['CHIP', 'Child care']],
  ['jobLost', ['Unemployment', 'SNAP', 'Medicaid']],
  ['disability', ['SSI', 'SSDI', 'Medicaid']],
  ['older', ['benefitscheckup', 'meals_on_wheels', 'SSI']],
  ['energy', ['LIHEAP']],
  ['phone', ['Lifeline']],
  ['insurance', ['Medicaid', 'healthcare_gov_p']],
  ['veteran', ['va_benefits']],
  ['taxes', ['vita']],
]);

/** Programs worth a look for what's ticked, and the ones you have a case for already. @param {{ all: { [tab: string]: any[] } }} p */
function Screener({ all }) {
  useWords('benefits');
  const [on, setOn] = useState(/** @type {Set<string>} */ (new Set()));
  const have = new Set((all.cases ?? []).map((c) => String(c.Program)));
  /** @type {Map<string, string[]>} */ const why = new Map();
  for (const [id, programs] of SITUATIONS) if (on.has(id)) for (const p of programs) why.set(p, [...(why.get(p) ?? []), id]);
  const items = [...why].map(([p, ids]) => {
    const prog = PAGE[p] ? help(PAGE[p]) : help(p);
    const name = PAGE[p] ? t(`frame.benefits.o.Program.${p}`) : prog.text;
    return { href: prog.href, text: name, note: [have.has(p) ? t('frame.benefits.sc.have') : '', ids.map((x) => t(`frame.benefits.sc.why.${x}`)).join(' ')].filter(Boolean).join(' ') };
  }).filter((x) => x.href);
  const toggle = (/** @type {string} */ id) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <section class="fr-toolsheet" aria-labelledby="fr-sc-h">
      <h2 class="fr-toolsheet__h" id="fr-sc-h">{t('frame.benefits.sc.h')}</h2>
      <fieldset class="fr-toolform">
        <legend class="fr-label">{t('frame.benefits.sc.legend')}</legend>
        {SITUATIONS.map(([id]) => (
          <label class="fr-check" key={id}><input type="checkbox" checked={on.has(id)} onChange={() => toggle(id)} /> {t(`frame.benefits.sc.q.${id}`)}</label>
        ))}
      </fieldset>
      {items.length > 0 ? <Links heading={t('frame.benefits.sc.may')} items={items} /> : <p class="fr-hint">{t('frame.benefits.sc.tick')}</p>}
      <p class="fr-hint">{t('frame.benefits.sc.how')}</p>
      <Links items={[help('usagov_benefits_p'), help('findhelp_211')]} />
    </section>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    screener: {
      at: 2,
      tab: () => ({ id: 'screener', table: 'BenefitCases', query: 'spec.benefits.cases', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: (_rows, all) => <Screener all={all} />, count: () => null }),
    },
  },
  tools: {
    renew: { Sheet: Renew, icon: 'repeat', uses: [] },
    appeal: { Sheet: Appeal, icon: 'gavel', uses: [] },
  },
};
