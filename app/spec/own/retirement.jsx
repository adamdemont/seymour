// Finances > Retirement's own code (expert pass, December 19): whether you get the whole employer
// match, old employers to check for retirement money you left behind, and when to claim Social
// Security, worked out from your own estimate with the Social Security Administration's rules.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from '../../library.js';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/**
 * A match as people write it: "50% up to 6%", "100% of the first 4%", "dollar for dollar up to 5%",
 * "up to 3%". Returns the share matched (1 = dollar for dollar) and the share of pay it stops at.
 * @param {unknown} text
 */
export function parseMatch(text) {
  const s = String(text ?? '').toLowerCase();
  const pcts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]));
  if (!pcts.length) return null;
  const upTo = pcts[pcts.length - 1];
  const rate = pcts.length > 1 ? pcts[0] / 100 : 1;
  return { rate, upTo };
}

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

/**
 * Full retirement age (Social Security Administration): 66 for 1943 to 1954, two months more for each
 * year from 1955, and 67 from 1960. In months.
 * @param {number} born
 */
export function fullAgeMonths(born) {
  if (born <= 1954) return 66 * 12;
  if (born >= 1960) return 67 * 12;
  return 66 * 12 + (born - 1954) * 2;
}

/**
 * A monthly benefit claimed at an age (in months), from the benefit at full retirement age: 5/9 of 1%
 * less a month for the first 36 months early and 5/12 of 1% for each month before that; 2/3 of 1%
 * more a month after it, up to 70.
 * @param {number} atFull @param {number} age @param {number} full
 */
export function benefitAt(atFull, age, full) {
  if (age < full) {
    const early = full - age;
    const cut = Math.min(early, 36) * (5 / 9) / 100 + Math.max(early - 36, 0) * (5 / 12) / 100;
    return atFull * (1 - cut);
  }
  return atFull * (1 + (Math.min(age, 70 * 12) - full) * (2 / 3) / 100);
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

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    match: { Sheet: Match, icon: 'coins', uses: [] },
    lost: { Sheet: Lost, icon: 'search', uses: [] },
    when: { Sheet: When, icon: 'calendar-clock', uses: [] },
  },
};
