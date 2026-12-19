// Career > Work's own code (expert pass, December 19): what the job is worth with its benefits (and
// benefits not used yet), an open enrollment checklist with a deadline task, and a one-page case for
// a raise from your wins, reviews and pay, to bring to the conversation.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Letter, Links, Nothing, Steps, help, source, today, longDate, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** The current job: the latest without an end date. @param {any[]} jobs */
const currentJob = (jobs) => jobs.filter((j) => !j.EndDate).sort((a, b) => String(b.StartDate ?? '').localeCompare(String(a.StartDate ?? '')))[0] ?? null;
/** A job's pay for a year: hourly pay times its hours a week (40 if not said) times 52. @param {any} j */
const yearPay = (j) => {
  const p = Number(j?.EndingPay) || 0;
  if (!p) return 0;
  return j.PayPeriod === 'Hourly' ? p * (Number(j.HoursPerWeek) || 40) * 52 : p;
};

/** @param {ToolProps} p */
function BenefitsValue({ all }) {
  useWords('work');
  const jobs = /** @type {any[]} */ (useQuery('spec.profile.experience').result.value ?? []);
  const benefits = all.benefits ?? [];
  if (!benefits.length) return <Nothing text={t('frame.work.addBenefits')} />;
  const job = currentJob(jobs);
  const pay = yearPay(job);
  const employer = benefits.reduce((s, b) => s + (Number(b.EmployerValuePerYear) || 0), 0);
  const mine = benefits.reduce((s, b) => s + (Number(b.EmployeeCostPerYear) || 0), 0);
  const unused = benefits.filter((b) => !String(b.Election ?? '').trim() && (Number(b.EmployerValuePerYear) || 0) >= 0);
  return (
    <>
      <Facts rows={[
        pay > 0 && [t('frame.work.pay'), usd(Math.round(pay))],
        [t('frame.work.employerPays'), usd(Math.round(employer))],
        [t('frame.work.youPay'), usd(Math.round(mine))],
        pay > 0 && [t('frame.work.totalComp'), usd(Math.round(pay + employer)), 'good'],
      ]} />
      {!pay && <p class="fr-hint">{t('frame.work.noPay')}</p>}
      {unused.length > 0 && (
        <>
          <h3 class="fr-toolsheet__h">{t('frame.work.notUsing')}</h3>
          <ul class="fr-toollinks__list">{unused.map((b) => <li key={b.key}>{b.Name}{b.BenefitType ? ` (${t(`frame.work.o.BenefitType.${b.BenefitType}`)})` : ''}</li>)}</ul>
          <p class="fr-hint">{t('frame.work.notUsingHint')}</p>
        </>
      )}
    </>
  );
}

/** @param {ToolProps} p */
function OpenEnrollment({ all }) {
  useWords('work');
  const [due, setDue] = useState('');
  const health = (all.benefits ?? []).filter((b) => ['Health', 'Dental', 'Vision', 'HSA', 'FSA'].includes(b.BenefitType));
  const remind = async () => {
    if (!due) return;
    const at = new Date(`${due}T09:00:00`);
    at.setDate(at.getDate() - 3);
    await library.change(addTask({ title: t('frame.work.enrollTask', { date: longDate(due) }), dueAt: at.getTime(), now: Date.now() }).changes);
    say(t('frame.work.enrollSet'));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-oe-due">{t('frame.work.enrollDeadline')}</label>
        <input id="fr-oe-due" class="fr-input" type="date" min={today()} value={due} onInput={(e) => setDue(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      {due && <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={remind}><Icon name="alarm" />{t('frame.work.enrollRemind')}</button></p>}
      {health.length > 0 && <Facts heading={t('frame.work.nowYouHave')} rows={health.map((b) => /** @type {const} */ ([`${b.Name}${b.Election ? `: ${b.Election}` : ''}`, b.EmployeeCostPerYear ? t('frame.work.perYear', { cost: usd(Number(b.EmployeeCostPerYear)) }) : '—']))} />}
      <Steps id="work.openEnrollment" items={[
        { id: 'use', text: t('frame.work.oe.use') },
        { id: 'total', text: t('frame.work.oe.total') },
        { id: 'network', text: t('frame.work.oe.network') },
        { id: 'hsa', text: t('frame.work.oe.hsa') },
        { id: 'people', text: t('frame.work.oe.people') },
        { id: 'beneficiaries', text: t('frame.work.oe.beneficiaries') },
        { id: 'confirm', text: t('frame.work.oe.confirm') },
      ]} />
      <Links items={[help('healthcare_gov_p')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Raise({ all }) {
  useWords('work');
  const jobs = /** @type {any[]} */ (useQuery('spec.profile.experience').result.value ?? []);
  const job = currentJob(jobs);
  const since = (/** @type {any} */ r) => String(r.AchievedDate ?? '');
  const reviews = [...(all.reviews ?? [])].sort((a, b) => String(b.ReviewDate).localeCompare(String(a.ReviewDate)));
  const last = reviews[0];
  const wins = [...(all.wins ?? [])].filter((w) => !last || since(w) >= String(last.ReviewDate) || !since(w)).sort((a, b) => since(b).localeCompare(since(a)));
  if (!job && !wins.length) return <Nothing text={t('frame.work.raiseFirst')} />;
  const lines = [
    job ? t('frame.work.raise.role', { title: job.JobTitle, org: job.OrganizationIDName ?? '', since: job.StartDate ?? '' }) : '',
    pay(job),
    last ? t('frame.work.raise.lastReview', { date: last.ReviewDate, rating: last.Rating ?? '—', raise: last.RaisePercent != null ? `${last.RaisePercent}%` : '—' }) : '',
    '',
    wins.length ? t('frame.work.raise.wins') : '',
    ...wins.slice(0, 12).map((w) => `- ${w.Name}${w.AchievedDate ? ` (${w.AchievedDate})` : ''}${w.Description ? `: ${String(w.Description).replace(/\s+/g, ' ').slice(0, 240)}` : ''}`),
    '',
    t('frame.work.raise.market'),
    t('frame.work.raise.ask'),
  ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '');
  return (
    <>
      <Letter name="raise-case" label={t('frame.work.raise.label')} text={lines.join('\n').trim()} />
      <Links items={[source('bls_oews')]} />
    </>
  );
  /** @param {any} j */
  function pay(j) {
    const y = yearPay(j);
    return y ? t('frame.work.raise.pay', { pay: usd(Math.round(y)) }) : '';
  }
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'benefits-value': { Sheet: BenefitsValue, icon: 'gift', uses: [] },
    'open-enrollment': { Sheet: OpenEnrollment, icon: 'calendar-clock', uses: [] },
    raise: { Sheet: Raise, icon: 'trend', uses: ['bls_oews'] },
  },
};
