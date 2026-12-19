// Technology > Digital life's own code (expert pass, December 19): closing accounts you no longer use
// (download first, then the site's delete page through JustDeleteMe, then mark it closed), and what to
// clear before paying for more cloud storage.

import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Links, Nothing, Steps, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Cleanup({ all }) {
  useWords('digitallife');
  const open = (all.social ?? []).filter((a) => a.Status !== 'Closed');
  const close = async (/** @type {any} */ a) => {
    await library.change(editRecord('OnlineAccounts', a.key, { Status: 'Closed' }).changes);
    say(t('frame.digitallife.cl.closed', { name: a.OrganizationIDName || a.Username || '' }));
  };
  return (
    <>
      <Steps id="digitallife.cleanup" items={['download', 'money', 'email', 'delete'].map((id) => ({ id, text: t(`frame.digitallife.cl.${id}`) }))} />
      <Links items={[help('justdeleteme')]} />
      {open.length
        ? <ul class="fr-toollinks__list">{open.map((a) => (
          <li key={a.key}>{a.OrganizationIDName || a.Username}{' '}
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => close(a)}><Icon name="done" />{t('frame.digitallife.cl.mark')}</button>
          </li>
        ))}</ul>
        : <Nothing text={t('frame.digitallife.cl.first')} />}
    </>
  );
}

function Storage() {
  useWords('digitallife');
  return (
    <>
      <Steps id="digitallife.storage" items={['see', 'videos', 'dupes', 'backups', 'mail', 'shared', 'local'].map((id) => ({ id, text: t(`frame.digitallife.st.${id}`) }))} />
      <Links items={[source('google_takeout'), source('apple_privacy')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    cleanup: { Sheet: Cleanup, icon: 'trash', uses: [] },
    storage: { Sheet: Storage, icon: 'box', uses: [] },
  },
};
