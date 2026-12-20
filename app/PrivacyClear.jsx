// Settings → Privacy → Clear (prototype round 1; 12.12): history by kind, each with Undo
// (recent searches, how far you've read, where you were in episodes and videos); Clear all
// data on this device (asks first, then asks again); and Remove Seymour's folder from my
// cloud (disconnects and deletes the library's files there; this device keeps its copy).
// The last two use Disconnect's pieces (app/sync.js).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { say } from './toast.jsx';
import { useSync, placeName, disconnect, clearThisDevice } from './sync.js';
import { library, useQuery } from './library.js';
import { pref, setPref } from './prefs.js';
import { recent, clearRecent } from './recent.js';

/** A place kept in each of these sections, forgotten, with Undo putting each back. @param {{ key: string, progress: number }[]} rows @param {string} done */
async function forget(rows, done) {
  if (!rows.length) return;
  const keys = rows.map((r) => r.key);
  await library.change(store.forgetProgress(keys, Date.now()));
  say(t(done, { n: rows.length }), () => library.change(rows.flatMap((r) => store.progress(r.key, r.progress, Date.now()))), t('frame.undo'));
}

/** One kind of history: what it is, how much there is, and Clear. @param {{ label: string, help: string, n: number, go: () => unknown }} props */
function HistoryRow({ label, help, n, go }) {
  return (
    <div class="fr-setrow">
      <span class="fr-setrow__text">
        <span class="fr-setrow__label">{label}</span>
        <span class="fr-setrow__help">{help}</span>
      </span>
      <button type="button" class="fr-btn fr-btn--quiet" disabled={!n} onClick={go}>{t('frame.clear.go')}</button>
    </div>
  );
}

export function PrivacyClear() {
  const s = useSync();
  const [asked, setAsked] = useState(/** @type {'all' | 'all-again' | 'folder' | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const place = s.connected ? placeName(s.folder.provider) : '';
  const reading = /** @type {{ key: string, progress: number }[]} */ (useQuery('privacy.progress', { sections: ['Articles'] }).result.value ?? []);
  const playback = /** @type {{ key: string, progress: number }[]} */ (useQuery('privacy.progress', { sections: ['Podcasts', 'Videos'] }).result.value ?? []);
  const searches = /** @type {string[]} */ (pref('search.recent') ?? []);
  const clearSearches = () => { const was = searches; setPref('search.recent', []); say(t('frame.clear.searchesDone'), () => setPref('search.recent', was), t('frame.undo')); };
  const opened = recent.value;
  const clearOpened = () => { const was = opened; clearRecent(); say(t('frame.clear.recentDone'), () => { recent.value = was; try { localStorage.setItem('seymour.recent', JSON.stringify(was)); } catch { /* kept for this visit */ } }, t('frame.undo')); };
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
      <HistoryRow label={t('frame.clear.searches')} help={t('frame.clear.searchesHelp', { n: searches.length })} n={searches.length} go={clearSearches} />
      <HistoryRow label={t('frame.clear.recent')} help={t('frame.clear.recentHelp', { n: opened.length })} n={opened.length} go={clearOpened} />
      <HistoryRow label={t('frame.clear.reading')} help={t('frame.clear.readingHelp', { n: reading.length })} n={reading.length} go={() => forget(reading, 'frame.clear.readingDone')} />
      <HistoryRow label={t('frame.clear.playback')} help={t('frame.clear.playbackHelp', { n: playback.length })} n={playback.length} go={() => forget(playback, 'frame.clear.playbackDone')} />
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
