// Legal > Contracts' own code (expert pass, December 19): cancel a contract or subscription: whether
// the FTC Cooling-Off Rule's three days still apply (a sale at your home, or at a temporary place
// like a fair or hotel room), the auto-renewal notice deadline from the contract, the steps, and a
// dated cancellation letter, with a task to check that it was confirmed.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Letter, Links, Nothing, Steps, help, longDate, source, today } from '../Tools.jsx';
import { CLAUSES, clauses, coolingOffEnds } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const DAY = 86_400_000;

/** @param {ToolProps} p */
function Cancel({ all }) {
  useWords('contracts');
  const list = (all.contracts ?? []).filter((c) => !['Expired', 'Terminated'].includes(c.Status));
  const [pick, setPick] = useState(list[0]?.key ?? '');
  const [where, setWhere] = useState('');
  const [sold, setSold] = useState('');
  const [me, setMe] = useState('');
  if (!list.length) return <Nothing text={t('frame.contracts.first')} />;
  const c = list.find((x) => x.key === pick) ?? list[0];
  let notice = '';
  if (c.AutoRenews && c.ExpirationDate && Number(c.RenewalNoticeDays) > 0) {
    const d = new Date(`${String(c.ExpirationDate).slice(0, 10)}T12:00:00`);
    d.setDate(d.getDate() - Number(c.RenewalNoticeDays));
    notice = d.toISOString().slice(0, 10);
  }
  const cooling = where && where !== 'no' && sold ? coolingOffEnds(sold) : '';
  const now = today();
  const text = [
    now, '',
    t('frame.contracts.cl.to'), '',
    t('frame.contracts.cl.body', { name: c.Name, date: c.EffectiveDate ? longDate(String(c.EffectiveDate).slice(0, 10)) : '___' }),
    ...(cooling && now <= cooling ? ['', t('frame.contracts.cl.cooling')] : []),
    '', t('frame.contracts.cl.stop'), '', t('frame.contracts.cl.confirm'), '', t('frame.contracts.cl.end'), me || '___',
  ].join('\n');
  const sent = async () => {
    const at = Date.now();
    await library.change(addTask({ title: t('frame.contracts.checkTask', { name: c.Name }), dueAt: at + 10 * DAY, now: at }).changes);
    say(t('frame.contracts.reminded'));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ct-pick">{t('frame.contracts.which')}</label>
        <select id="fr-ct-pick" class="fr-input" value={c.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {list.map((x) => <option key={x.key} value={x.key}>{x.Name}</option>)}
        </select>
      </div>
      <Facts rows={[
        c.ExpirationDate ? [t('frame.contracts.ends'), longDate(String(c.ExpirationDate).slice(0, 10))] : null,
        notice ? [t('frame.contracts.noticeBy'), longDate(notice), notice < now ? 'bad' : 'good'] : null,
        c.AutoRenews ? [t('frame.contracts.renews'), t('frame.contracts.yes')] : null,
      ]} />
      {notice && notice < now && <p class="fr-toolwarn" role="status">{t('frame.contracts.late')}</p>}
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ct-where">{t('frame.contracts.where')}</label>
          <select id="fr-ct-where" class="fr-input" value={where} onChange={(e) => setWhere(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            <option value="">{t('frame.contracts.whereAsk')}</option>
            <option value="home">{t('frame.contracts.atHome')}</option>
            <option value="temp">{t('frame.contracts.atTemp')}</option>
            <option value="no">{t('frame.contracts.elsewhere')}</option>
          </select>
        </div>
        {where && where !== 'no' && (
          <div class="fr-formfield">
            <label class="fr-label" for="fr-ct-sold">{t('frame.contracts.soldOn')}</label>
            <input id="fr-ct-sold" class="fr-input" type="date" max={now} value={sold} onInput={(e) => setSold(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </div>
        )}
      </div>
      {cooling && <Facts rows={[[t('frame.contracts.coolingBy'), longDate(cooling), now <= cooling ? 'good' : 'bad']]} />}
      {where && where !== 'no' && <p class="fr-hint">{t('frame.contracts.coolingHow')}</p>}
      <Steps id={`contracts.cancel.${c.key}`} items={['read', 'how', 'write', 'card', 'keep'].map((id) => ({ id, text: t(`frame.contracts.cs.${id}`) }))} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ct-me">{t('frame.contracts.me')}</label>
        <input id="fr-ct-me" class="fr-input" autoComplete="name" value={me} onInput={(e) => setMe(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <Letter name="cancel-letter" label={t('frame.contracts.letter')} text={text} />
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={sent}><Icon name="alarm" />{t('frame.contracts.sent')}</button></p>
      <Links items={[source('ftc_cooling_off'), help('ftc_negative_option'), help('cfpb_complaint')]} />
    </>
  );
}

// The sentences of a pasted contract worth a second look, found on this device: renewal, cancelling,
// fees, disputes, dates and your data. It points; it doesn't advise.
function Read() {
  useWords('contracts');
  const [text, setText] = useState('');
  const found = text.trim().length > 40 ? clauses(text) : null;
  const total = found ? Object.values(found).reduce((s, l) => s + l.length, 0) : 0;
  return (
    <>
      <div class="fr-formfield is-wide">
        <label class="fr-label" for="fr-ct-read">{t('frame.contracts.rd.paste')}</label>
        <textarea id="fr-ct-read" class="fr-input" rows={8} maxLength={200_000} value={text} onInput={(e) => setText(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
        <span class="fr-hint">{t('frame.contracts.rd.private')}</span>
      </div>
      {found && <p class="fr-hint" role="status">{t('frame.contracts.rd.found', { n: total })}</p>}
      {found && CLAUSES.map(([k]) => found[k].length > 0 && (
        <section key={k}>
          <h3 class="fr-toolsheet__h">{t(`frame.contracts.rd.k.${k}`)}</h3>
          <ul class="fr-toollinks__list">{found[k].map((s, i) => <li key={i}>{s}</li>)}</ul>
        </section>
      ))}
      <p class="fr-hint">{t('frame.contracts.rd.how')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    read: { Sheet: Read, icon: 'file-check', uses: [] },
    cancel: { Sheet: Cancel, icon: 'file', uses: ['ftc_cooling_off', 'ftc_negative_option'] },
  },
};
