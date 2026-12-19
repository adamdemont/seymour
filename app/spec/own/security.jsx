// Technology > Security and privacy's own code (expert pass, December 19): a sign-in checkup across
// your accounts (no two-step sign-in, text-message codes, no password manager entry) with a
// password leak check that sends only five characters of the password's hash, a privacy checkup for
// phone, browser and big platforms, and California's free one-request data broker deletion.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord, editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { timesLeaked } from '../../tech-checks.js';
import { Facts, Links, Nothing, Steps, help, source, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Checkup({ all }) {
  useWords('security');
  const accounts = (all.accounts ?? []).filter((a) => a.Status !== 'Closed');
  const [pw, setPw] = useState('');
  const [leak, setLeak] = useState(/** @type {number | null} */ (null));
  const [busy, setBusy] = useState(false);
  const name = (/** @type {any} */ a) => a.OrganizationIDName || a.Username || t('frame.security.ck.account');
  const noMfa = accounts.filter((a) => !a.MFAEnabled);
  const sms = accounts.filter((a) => a.MFAEnabled && a.MFAMethod === 'SMS');
  const noManager = accounts.filter((a) => !a.PasswordManagerEntry);
  const check = async () => {
    setBusy(true); setLeak(null);
    try { setLeak(await timesLeaked(pw)); } catch { say(t('frame.security.ck.offline')); } finally { setBusy(false); setPw(''); }
  };
  return (
    <>
      {accounts.length
        ? <Facts rows={[
          [t('frame.security.ck.noMfa'), String(noMfa.length), noMfa.length ? 'bad' : 'good'],
          [t('frame.security.ck.sms'), String(sms.length), sms.length ? 'bad' : 'good'],
          [t('frame.security.ck.noManager'), String(noManager.length), noManager.length ? 'bad' : 'good'],
        ]} />
        : <Nothing text={t('frame.security.ck.first')} />}
      {noMfa.length > 0 && <Facts heading={t('frame.security.ck.fixFirst')} rows={noMfa.slice(0, 10).map((a) => [name(a), t('frame.security.ck.turnOn')])} />}
      <Steps id="security.checkup" items={['email', 'manager', 'passkeys', 'recovery', 'updates'].map((id) => ({ id, text: t(`frame.security.ck.s.${id}`) }))} />
      <form class="fr-toolform" onSubmit={(e) => { e.preventDefault(); if (pw) check(); }}>
        <label class="fr-label" for="fr-sec-pw">{t('frame.security.ck.pw')}</label>
        <input id="fr-sec-pw" class="fr-input" type="password" autoComplete="off" value={pw} onInput={(e) => setPw(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <p class="fr-hint">{t('frame.security.ck.pwHow')}</p>
        <p class="fr-toolletter__actions"><button type="submit" class="fr-btn" disabled={!pw || busy}><Icon name="search" />{t('frame.security.ck.check')}</button></p>
      </form>
      {leak !== null && <p class={leak ? 'fr-toolwarn' : 'fr-hint'} role="status">{leak ? t('frame.security.ck.leaked', { n: leak }) : t('frame.security.ck.clean')}</p>}
      <Links items={[help('cisa_secure')]} />
    </>
  );
}

function PrivacyCheckup() {
  useWords('security');
  return (
    <>
      <Steps heading={t('frame.security.pc.phone')} id="security.privacy.phone" items={['perms', 'location', 'ads', 'lock'].map((id) => ({ id, text: t(`frame.security.pc.${id}`) }))} />
      <Steps heading={t('frame.security.pc.browser')} id="security.privacy.browser" items={['cookies', 'extensions', 'saved'].map((id) => ({ id, text: t(`frame.security.pc.${id}`) }))} />
      <Steps heading={t('frame.security.pc.accounts')} id="security.privacy.accounts" items={['google', 'apple', 'microsoft', 'meta', 'history'].map((id) => ({ id, text: t(`frame.security.pc.${id}`) }))} />
      <Links items={[source('apple_privacy'), help('privacy_guides'), help('cisa_secure')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Drop({ all }) {
  useWords('security');
  const name = t('frame.security.dr.row');
  const had = (all.brokers ?? []).find((r) => r.Name === name);
  const mark = async () => {
    const values = { Name: name, OptOutType: 'Data broker', Status: 'Done', DoneDate: today(), URL: help('cppa_drop').href, RowTab: 'security.brokers' };
    await library.change(had ? editRecord('OptOuts', had.key, values).changes : addRecord('OptOuts', values, Date.now(), 'optout:cppa-drop').changes);
    say(t('frame.security.dr.saved'));
  };
  return (
    <>
      <Steps id="security.drop" items={['who', 'verify', 'list', 'check'].map((id) => ({ id, text: t(`frame.security.dr.${id}`) }))} />
      <Links items={[help('cppa_drop'), source('broker_list')]} />
      {had?.Status === 'Done'
        ? <Facts rows={[[t('frame.security.dr.done'), String(had.DoneDate ?? '')]]} />
        : <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={mark}><Icon name="done" />{t('frame.security.dr.did')}</button></p>}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    checkup: { Sheet: Checkup, icon: 'shield-check', uses: [] },
    'privacy-checkup': { Sheet: PrivacyCheckup, icon: 'shield', uses: [] },
    drop: { Sheet: Drop, icon: 'trash', uses: [] },
  },
};
