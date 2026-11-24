// Settings → Import and export (R15; prototype round 7): Bring things in (the drop zone,
// Switching from…, and Recent imports), Take things out (everything as one zip, or your
// sources as OPML), and Backup (R14).

import { t } from '@core/catalog.js';
import { localDay } from '@core/time.js';
import { useWords } from './words.js';
import { library } from './library.js';
import { download } from './reading.js';
import { say } from './toast.jsx';
import { DropZone, RecentImports } from './ImportSheet.jsx';
import { BackupCard } from './BackupCard.jsx';
import { TakeoutSheet, takingOut } from './TakeoutSheet.jsx';
import { CalendarFeedsSheet, feedsOpen } from './CalendarFeeds.jsx';

/** Drawn once its words are in (app/words.js). */
export function ImportExport() {
  return useWords('imports', 'takeout') ? <ImportExportHere /> : null;
}

function ImportExportHere() {
  const opml = async () => {
    const text = await library.call('opmlExport').catch(() => null);
    if (!text) { say(t('frame.imp.failed')); return; }
    download(`seymour-sources-${localDay()}.opml`, String(text), 'text/x-opml');
  };
  return (
    <>
      <section class="fr-setcard" aria-labelledby="group-bring">
        <h2 class="fr-setcard__title" id="group-bring">{t('frame.imp.bringTitle')}</h2>
        <DropZone />
        <RecentImports />
      </section>
      <section class="fr-setcard" aria-labelledby="group-take">
        <h2 class="fr-setcard__title" id="group-take">{t('frame.imp.take')}</h2>
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.out.takeAll')}</span>
            <span class="fr-setrow__help">{t('frame.out.takeAllHelp')}</span>
          </span>
          <button type="button" class="fr-btn" onClick={() => { takingOut.value = true; }}>{t('frame.out.takeAllGo')}</button>
        </div>
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.cal.title')}</span>
            <span class="fr-setrow__help">{t('frame.cal.rowHelp')}</span>
          </span>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { feedsOpen.value = true; }}>{t('frame.cal.open')}</button>
        </div>
        <div class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t('frame.imp.takeOpml')}</span>
            <span class="fr-setrow__help">{t('frame.imp.takeOpmlHelp')}</span>
          </span>
          <button type="button" class="fr-btn" onClick={opml}>{t('frame.imp.takeOpmlGo')}</button>
        </div>
      </section>
      <BackupCard />
      <TakeoutSheet />
      <CalendarFeedsSheet />
    </>
  );
}
