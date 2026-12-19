// Health > Reproductive health's own code (expert pass, December 19): where its rows are kept. They
// stay on this device unless you turn syncing on (sync/kinds.js holds them, both ways), and one
// step erases them all for good, the Trash's too.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { emptied } from '@db/v2/store.js';
import { pref, setPref } from '../../prefs.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts } from '../Tools.jsx';

// Sync on or off, what that means for backups, and erasing everything.
function Privacy() {
  useWords('reproductive');
  const rows = /** @type {{ tbl: string, key: string }[]} */ (useQuery('privacy.reproductive').result.value ?? []);
  const [syncs, setSyncs] = useState(pref('sync.reproductive') === true);
  const [sure, setSure] = useState(false);
  const flip = async (/** @type {boolean} */ on) => { setSyncs(on); await setPref('sync.reproductive', on); };
  const erase = async () => {
    /** @type {Record<string, string[]>} */ const by = {};
    for (const r of rows) (by[r.tbl] ??= []).push(r.key);
    await library.change(emptied(by));
    setSure(false);
    say(t('frame.reproductive.erased', { n: rows.length }));
  };
  return (
    <>
      <label class="fr-check">
        <input type="checkbox" role="switch" class="fr-switch" checked={syncs} onChange={(e) => flip(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        <span>{t('frame.reproductive.syncs')}</span>
      </label>
      <p class="fr-hint" role="status">{syncs ? t('frame.reproductive.on') : t('frame.reproductive.off')}</p>
      <p class="fr-hint">{t('frame.reproductive.backup')}</p>
      <Facts rows={[[t('frame.reproductive.kept'), rows.length]]} />
      {!sure
        ? <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--danger" disabled={!rows.length} onClick={() => setSure(true)}><Icon name="trash" />{t('frame.reproductive.erase')}</button></p>
        : (
          <div class="fr-toolwarn" role="alert">
            <p>{t('frame.reproductive.sure', { n: rows.length })}</p>
            <p class="fr-toolletter__actions">
              <button type="button" class="fr-btn fr-btn--danger" onClick={erase}>{t('frame.reproductive.eraseNow')}</button>
              <button type="button" class="fr-btn" onClick={() => setSure(false)}>{t('frame.reproductive.keep')}</button>
            </p>
          </div>
        )}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    privacy: { Sheet: Privacy, icon: 'lock', uses: [] },
  },
};
