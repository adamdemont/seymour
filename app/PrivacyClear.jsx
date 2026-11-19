// Settings → Privacy → Clear (prototype round 1): Clear all data on this device (asks
// first, then asks again), and Remove Seymour's folder from my cloud (disconnects and
// deletes the library's files there; this device keeps its copy). Both use Disconnect's
// pieces (app/sync.js).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from './toast.jsx';
import { useSync, placeName, disconnect, clearThisDevice } from './sync.js';

export function PrivacyClear() {
  const s = useSync();
  const [asked, setAsked] = useState(/** @type {'all' | 'all-again' | 'folder' | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const place = s.connected ? placeName(s.folder.provider) : '';
  const clearAll = async () => {
    if (asked !== 'all-again') { setAsked(asked === 'all' ? 'all-again' : 'all'); return; }
    setBusy(true);
    if (s.connected) await disconnect({ keep: 'all' });
    else await clearThisDevice();
  };
  const removeFolder = async () => {
    if (asked !== 'folder') { setAsked('folder'); return; }
    setBusy(true);
    const code = await disconnect({ keep: 'keep', deleteFolder: true });
    setBusy(false);
    setAsked(null);
    if (code) { setProblem(t(`frame.sync.error.${code}`, { place })); return; }
    say(t('frame.sync.disconnectedDeleted', { place }));
  };
  return (
    <section class="fr-setcard" aria-labelledby="group-clear">
      <h2 class="fr-setcard__title" id="group-clear">{t('frame.clear.title')}</h2>
      <div class="fr-setrow">
        <span class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.clear.all')}</span>
          <span class="fr-setrow__help">{t('frame.clear.allHelp')}</span>
          {asked === 'all' && <span class="fr-setrow__help fr-error" role="alert">{t('frame.clear.allSure')}</span>}
          {asked === 'all-again' && <span class="fr-setrow__help fr-error" role="alert">{t('frame.clear.allSureAgain')}</span>}
        </span>
        <span class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--danger" disabled={busy} onClick={clearAll}>{t(asked === 'all-again' ? 'frame.sync.allGo' : asked === 'all' ? 'frame.clear.allYes' : 'frame.clear.allGo')}</button>
          {(asked === 'all' || asked === 'all-again') && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAsked(null)}>{t('frame.sync.cancel')}</button>}
        </span>
      </div>
      <div class="fr-setrow">
        <span class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.clear.folder')}</span>
          <span class="fr-setrow__help">{s.connected ? t('frame.clear.folderHelp', { place }) : t('frame.clear.folderNone')}</span>
          {asked === 'folder' && <span class="fr-setrow__help fr-error" role="alert">{t('frame.clear.folderSure', { place })}</span>}
          {problem && <span class="fr-setrow__help fr-error" role="alert">{problem}</span>}
        </span>
        <span class="fr-toolbar">
          <button type="button" class={asked === 'folder' ? 'fr-btn fr-btn--danger' : 'fr-btn fr-btn--quiet'} disabled={busy || !s.connected} onClick={removeFolder}>{t(asked === 'folder' ? 'frame.clear.folderYes' : 'frame.clear.folderGo')}</button>
          {asked === 'folder' && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAsked(null)}>{t('frame.sync.cancel')}</button>}
        </span>
      </div>
    </section>
  );
}
