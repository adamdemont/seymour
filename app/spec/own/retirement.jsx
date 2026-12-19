// Finances > Retirement's own code (expert pass, December 19): whether you get the whole employer
// match, old employers to check for retirement money you left behind, and when to claim Social
// Security, worked out from your own estimate with the Social Security Administration's rules.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from '../../library.js';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';
import { benefitAt, fullAgeMonths, parseMatch } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */


/** @param {ToolProps} p */
function Match({ all }) {
  useWords('retirement');
  const plans = (all.retirement ?? []).filter((r) => String(r.EmployerMatch ?? '').trim());
  if (!plans.length) return <Nothing text={t('frame.retirement.addMatch')} />;
  return (
    <>
      {plans.map((r) => {
        const m = parseMatch(r.EmployerMatch);
        const mine = Number(r.ContributionPercent);
        if (!m) return <Facts key={r.key} heading={r.Name} rows={[[t('frame.retirement.match'), r.EmployerMatch], [t('frame.retirement.cantRead'), '—']]} />;
        const has = Number.isFinite(mine) && r.ContributionPercent != null && r.ContributionPercent !== '';
        const full = has && mine >= m.upTo;
        return (
          <Facts key={r.key} heading={r.Name} rows={[
            [t('frame.retirement.match'), r.EmployerMatch],
            has && [t('frame.retirement.youPut'), `${mine}%`],
            [t('frame.retirement.forFull'), `${m.upTo}%`],
            has && (full
              ? [t('frame.retirement.full'), t('frame.retirement.yes'), 'good']
              : [t('frame.retirement.full'), t('frame.retirement.raiseTo', { pct: m.upTo, left: Math.round((m.upTo - mine) * m.rate * 100) / 100 }), 'bad']),
            !has && [t('frame.retirement.youPut'), t('frame.retirement.addPct')],
          ]} />
        );
      })}
      <p class="fr-hint">{t('frame.retirement.matchHint')}</p>
    </>
  );
}

// Old employers from Profile, each to check.
function Lost() {
  useWords('retirement');
  const jobs = /** @type {any[]} */ (useQuery('spec.profile.experience').result.value ?? []);
  const old = jobs.filter((j) => j.EndDate).sort((a, b) => String(b.EndDate).localeCompare(String(a.EndDate)));
  return (
    <>
      {old.length > 0
        ? <Steps id="retirement.lost" heading={t('frame.retirement.oldJobs')} items={old.map((j) => ({ id: j.key, text: `${j.OrganizationIDName ?? j.JobTitle} (${j.StartDate ?? ''} to ${j.EndDate})`, note: j.JobTitle }))} />
        : <Nothing text={t('frame.retirement.noOldJobs')} />}
      <p class="fr-hint">{t('frame.retirement.lostHow')}</p>
      <Links items={[help('dol_lost_found'), help('pbgc_search'), help('my_ssa')]} />
    </>
  );
}



/** @param {ToolProps} p */
function When({ all }) {
  useWords('retirement');
  const est = (all.ssa ?? []).find((r) => Number(r.ExpectedAmount) > 0);
  const [born, setBorn] = useState('');
  const [amount, setAmount] = useState(est ? String(est.ExpectedAmount) : '');
  const year = Number(born);
  const pay = Number(amount);
  const ok = year > 1899 && new Date().getFullYear() >= year && pay > 0;
  const full = ok ? fullAgeMonths(year) : 0;
  const ages = [62, 63, 64, 65, 66, 67, 68, 69, 70];
  const at = (/** @type {number} */ a) => benefitAt(pay, a * 12, full);
  // Break-even: the age when waiting from 62 to a later age has paid as much in total.
  const breakEven = (/** @type {number} */ later) => {
    const a = at(62); const b = at(later);
    if (b <= a) return null;
    return later + (a * (later - 62) * 12) / ((b - a) * 12);
  };
  const fa = `${Math.floor(full / 12)}${full % 12 ? t('frame.retirement.andMonths', { n: full % 12 }) : ''}`;
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ss-born">{t('frame.retirement.born')}</label>
        <input id="fr-ss-born" class="fr-input" inputMode="numeric" maxLength={4} value={born} onInput={(e) => setBorn(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, ''))} />
      </div>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ss-pay">{t('frame.retirement.atFull')}</label>
        <input id="fr-ss-pay" class="fr-input" inputMode="decimal" value={amount} onInput={(e) => setAmount(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, ''))} />
        <p class="fr-hint">{t('frame.retirement.atFullHint')}</p>
      </div>
      {ok && (
        <>
          <Facts heading={t('frame.retirement.fullAge', { age: fa })} rows={ages.map((a) => /** @type {const} */ ([t('frame.retirement.claimAt', { age: a }), t('frame.retirement.perMonth', { pay: usd(Math.round(at(a))) })]))} />
          <Facts heading={t('frame.retirement.breakEven')} rows={[67, 70].map((a) => { const b = breakEven(a); return b ? /** @type {const} */ ([t('frame.retirement.waitTo', { age: a }), t('frame.retirement.byAge', { age: Math.round(b * 10) / 10 })]) : null; })} />
          <p class="fr-hint">{t('frame.retirement.whenHint')}</p>
        </>
      )}
      <Links items={[help('my_ssa')]} />
    </>
  );
}

/**
 * On track? A plain check of what you've set up against a target income: each plan's match, the
 * monthly income Social Security and pensions are expected to pay, and that income as a share of
 * what you earn now (a common planners' rule of thumb aims for 70 to 80 percent).
 * @param {{ all: { [tab: string]: any[] } }} p
 */
function Readiness({ all }) {
  const [pay, setPay] = useState('');
  const plans = all.retirement ?? [];
  const short = plans.filter((r) => { const m = parseMatch(r.EmployerMatch); return m && Number(r.ContributionPercent) < m.upTo; });
  const unchecked = plans.filter((r) => !r.BeneficiariesCheckedDate);
  const ssa = (all.ssa ?? []).reduce((n, r) => n + (Number(r.ExpectedAmount) || 0), 0);
  const pensions = [...(all.pensions ?? []).map((r) => Number(r.ExpectedAmount) || 0), ...plans.map((r) => Number(r.MonthlyBenefitEstimate) || 0)].reduce((a, b) => a + b, 0);
  const now = Number(pay.replace(/[^\d.]/g, ''));
  const share = now > 0 ? Math.round(((ssa + pensions) / now) * 100) : null;
  return (
    <div>
      <Facts rows={[
        [t('frame.retirement.rd.plans'), String(plans.length)],
        plans.length ? [t('frame.retirement.rd.short'), String(short.length), short.length ? 'bad' : 'good'] : null,
        plans.length ? [t('frame.retirement.rd.unchecked'), String(unchecked.length), unchecked.length ? 'bad' : 'good'] : null,
        [t('frame.retirement.rd.ssa'), ssa ? usd(ssa) : t('frame.retirement.rd.none')],
        [t('frame.retirement.rd.pensions'), pensions ? usd(pensions) : t('frame.retirement.rd.none')],
        share != null ? [t('frame.retirement.rd.share'), `${share}%`, share < 70 ? 'bad' : 'good'] : null,
      ]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-rt-pay">{t('frame.retirement.rd.pay')}</label>
        <input id="fr-rt-pay" class="fr-input fr-input--short" inputMode="decimal" value={pay} onInput={(e) => setPay(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <p class="fr-hint">{t('frame.retirement.rd.how')}</p>
    </div>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    readiness: {
      tab: () => ({ id: 'readiness', table: 'Accounts', query: 'spec.retirement.retirement', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: (_rows, all) => <Readiness all={all} />, count: () => null }),
    },
  },
  tools: {
    match: { Sheet: Match, icon: 'coins', uses: [] },
    lost: { Sheet: Lost, icon: 'search', uses: [] },
    when: { Sheet: When, icon: 'calendar-clock', uses: [] },
  },
};
