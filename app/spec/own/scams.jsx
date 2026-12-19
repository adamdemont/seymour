// Safety > Scams' own code (expert pass, December 19): if you've been scammed, a recovery list built
// from how you paid and what you gave away (saved to your Recovery tab), and a scam talk for family
// with a code word for "emergency" calls.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Letter, Links, Steps, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** What each way of paying (or giving away) calls for, first things first. */
const BY = /** @type {Record<string, string[]>} */ ({
  card: ['cardCall', 'cardDispute'],
  bank: ['bankCall', 'bankRecall'],
  app: ['appReport', 'appBank'],
  gift: ['giftCall', 'giftKeep'],
  crypto: ['cryptoExchange', 'cryptoIc3'],
  cash: ['cashPolice'],
  info: ['infoFreeze', 'infoIdTheft'],
  access: ['accessOff', 'accessScan', 'accessPasswords'],
});
const ALWAYS = ['report', 'passwords', 'watch', 'recovery'];

/** @param {ToolProps} p */
function Scammed({ all }) {
  useWords('scams');
  const [ways, setWays] = useState(/** @type {string[]} */ ([]));
  const steps = [...ways.flatMap((w) => BY[w]), ...ALWAYS];
  const have = new Set((all.recovery ?? []).map((r) => r.Title));
  const toAdd = steps.map((s) => t(`frame.scams.sc.${s}`)).filter((x) => !have.has(x));
  const toggle = (/** @type {string} */ w) => setWays((xs) => (xs.includes(w) ? xs.filter((x) => x !== w) : [...xs, w]));
  const save = async () => {
    const now = Date.now();
    await library.change(toAdd.flatMap((title) => addRecord('Tasks', { Title: title, Status: 'Open', RowTab: 'safety.scams.recovery', CreatedAt: now }, now).changes));
    say(t('frame.scams.sc.saved', { n: toAdd.length }));
  };
  return (
    <>
      <p class="fr-hint">{t('frame.scams.sc.first')}</p>
      <fieldset class="fr-toolform">
        <legend class="fr-label">{t('frame.scams.sc.how')}</legend>
        {Object.keys(BY).map((w) => (
          <label key={w} class="fr-check"><input type="checkbox" checked={ways.includes(w)} onChange={() => toggle(w)} />{t(`frame.scams.sc.way.${w}`)}</label>
        ))}
      </fieldset>
      <ol class="fr-toollinks__list">{steps.map((s) => <li key={s}>{t(`frame.scams.sc.${s}`)}</li>)}</ol>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!toAdd.length} onClick={save}><Icon name="tasks" />{t('frame.scams.sc.add')}</button></p>
      <Links items={[help('reportfraud_ftc'), help('identitytheft_gov'), help('ic3'), source('ftc_giftcards'), help('ftc_p2p_scams'), help('aarp_fraud_helpline')]} />
    </>
  );
}

function Family() {
  useWords('scams');
  const [word, setWord] = useState('');
  const text = [t('frame.scams.fm.hi'), '', t('frame.scams.fm.body'), '', t('frame.scams.fm.word', { word: word || '___' }), '', t('frame.scams.fm.rules'), '', t('frame.scams.fm.end')].join('\n');
  return (
    <>
      <Steps id="scams.family" items={['talk', 'signs', 'word', 'hangup', 'trusted', 'alerts', 'helpline'].map((id) => ({ id, text: t(`frame.scams.fm.s.${id}`) }))} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-sc-word">{t('frame.scams.fm.wordLabel')}</label>
        <input id="fr-sc-word" class="fr-input" autoComplete="off" value={word} onInput={(e) => setWord(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <p class="fr-hint">{t('frame.scams.fm.wordHow')}</p>
      </div>
      <Letter name="family-scam-talk" label={t('frame.scams.fm.label')} text={text} />
      <Links items={[help('aarp_fraud_helpline'), help('eldercare_locator')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    scammed: { Sheet: Scammed, icon: 'shield', uses: [] },
    family: { Sheet: Family, icon: 'users', uses: [] },
  },
};
