// Legal > Matters' own code (expert pass, December 19): a dated demand letter filled from the
// matter, free legal help for your state and kind of problem, and what to bring to a hearing (with a
// one-page summary of the matter, its dates and papers).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Facts, Letter, Links, Nothing, Steps, help, longDate, source, today, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const STATES = ISSUERS.filter((p) => p.key.startsWith('state:'));
const dateOf = (/** @type {unknown} */ x) => (typeof x === 'number' ? new Date(x).toISOString().slice(0, 10) : String(x ?? '').slice(0, 10));

/** @param {{ list: any[], value: string, onChange: (k: string) => void }} p */
function MatterPick({ list, value, onChange }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for="fr-mt-pick">{t('frame.matters.matter')}</label>
      <select id="fr-mt-pick" class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {list.map((m) => <option key={m.key} value={m.key}>{m.Name}</option>)}
      </select>
    </div>
  );
}

/** @param {ToolProps} p */
function Demand({ all }) {
  useWords('matters');
  const list = (all.matters ?? []).filter((m) => m.Status !== 'Closed');
  const [pick, setPick] = useState(list[0]?.key ?? '');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [days, setDays] = useState('14');
  if (!list.length) return <Nothing text={t('frame.matters.first')} />;
  const m = list.find((x) => x.key === pick) ?? list[0];
  const due = new Date(`${today()}T12:00:00`);
  due.setDate(due.getDate() + (Number(days) || 14));
  const money = Number(amount.replace(/[^\d.]/g, ''));
  const text = [
    today(), '',
    t('frame.matters.dm.dear', { to: to || '___' }), '',
    t('frame.matters.dm.about', { name: m.Name }),
    m.Description ? `\n${m.Description}\n` : '',
    money ? t('frame.matters.dm.ask', { amount: usd(money), date: longDate(due.toISOString().slice(0, 10)) }) : t('frame.matters.dm.askFix', { date: longDate(due.toISOString().slice(0, 10)) }),
    '', t('frame.matters.dm.next'), '', t('frame.matters.dm.end'),
  ].join('\n');
  return (
    <>
      <MatterPick list={list} value={m.key} onChange={setPick} />
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-mt-to">{t('frame.matters.dm.toLabel')}</label>
          <input id="fr-mt-to" class="fr-input" value={to} onInput={(e) => setTo(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-mt-amt">{t('frame.matters.dm.amount')}</label>
          <input id="fr-mt-amt" class="fr-input" inputMode="decimal" value={amount} onInput={(e) => setAmount(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-mt-days">{t('frame.matters.dm.days')}</label>
          <input id="fr-mt-days" class="fr-input fr-input--short" inputMode="numeric" value={days} onInput={(e) => setDays(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 2))} />
        </div>
      </div>
      <Letter name="demand-letter" label={t('frame.matters.dm.label')} text={text} />
      <p class="fr-hint">{t('frame.matters.dm.how')}</p>
      <Links items={[help('court_self_help'), help('lawhelp')]} />
    </>
  );
}

function FindHelp() {
  useWords('matters');
  const [st, setSt] = useState('');
  const local = st ? linksFor('legal', [{ col: 'State', list: 'states' }], { State: st }).map((l) => ({ href: l.href, text: t(l.word, l.vars) })) : [];
  return (
    <>
      <Steps id="matters.help" items={['aid', 'answers', 'court', 'referral', 'military', 'deadline'].map((id) => ({ id, text: t(`frame.matters.hp.${id}`) }))} />
      <Links items={[help('lsc_find'), help('lawhelp'), help('aba_free_legal_answers'), help('court_self_help'), source('usa_legal_aid'), help('stateside_legal')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-mt-st">{t('frame.matters.state')}</label>
        <select id="fr-mt-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.matters.pickState')}</option>
          {STATES.map((p) => <option key={p.key} value={p.key.slice(-2).toUpperCase()}>{p.name}</option>)}
        </select>
      </div>
      {local.length > 0 && <Links items={local} />}
    </>
  );
}

/** @param {ToolProps} p */
function Bring({ all }) {
  useWords('matters');
  const list = all.matters ?? [];
  const [pick, setPick] = useState(list.find((m) => m.Status !== 'Closed')?.key ?? list[0]?.key ?? '');
  if (!list.length) return <Nothing text={t('frame.matters.first')} />;
  const m = list.find((x) => x.key === pick) ?? list[0];
  const dates = (all.deadlines ?? []).filter((d) => d.LegalMatterID === m.key).sort((a, b) => String(a.DueAt).localeCompare(String(b.DueAt)));
  const papers = (all.filings ?? []).filter((d) => d.LegalMatterID === m.key);
  const next = dates.find((d) => d.Status !== 'Done' && dateOf(d.DueAt) >= today());
  const text = [
    m.Name, m.CourtCaseNumber ? t('frame.matters.br.case', { n: m.CourtCaseNumber }) : '',
    m.AttorneyPersonIDName ? t('frame.matters.br.lawyer', { name: m.AttorneyPersonIDName }) : '', '',
    t('frame.matters.br.dates'), ...dates.map((d) => `- ${dateOf(d.DueAt)}: ${d.Name}${d.Location ? ` (${d.Location})` : ''}`), '',
    t('frame.matters.br.papers'), ...papers.map((d) => `- ${d.DocumentDate ? `${d.DocumentDate}: ` : ''}${d.Name}`),
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  return (
    <>
      <MatterPick list={list} value={m.key} onChange={setPick} />
      {next && <Facts rows={[[t('frame.matters.br.next'), `${longDate(dateOf(next.DueAt))}: ${next.Name}`]]} />}
      <Steps id={`matters.bring.${m.key}`} items={['copies', 'id', 'evidence', 'witnesses', 'notes', 'early', 'dress', 'speak'].map((id) => ({ id, text: t(`frame.matters.br.s.${id}`) }))} />
      <Letter name="matter-summary" label={t('frame.matters.br.summary')} text={text} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    demand: { Sheet: Demand, icon: 'file', uses: [] },
    help: { Sheet: FindHelp, icon: 'scale', uses: [] },
    bring: { Sheet: Bring, icon: 'file-check', uses: [] },
  },
};
