// Settings → Import and export (R15; prototype round 7): Bring things in (the drop zone and
// Recent imports), Take things out (your sources as OPML now; all of it as one zip in
// step 5), and Backup (R14).

import { t } from '@core/catalog.js';
import { library } from './library.js';
import { download } from './reading.js';
import { say } from './toast.jsx';
import { DropZone, RecentImports } from './ImportSheet.jsx';
import { BackupCard } from './BackupCard.jsx';

export function ImportExport() {
  const opml = async () => {
    const text = await library.call('opmlExport').catch(() => null);
    if (!text) { say(t('frame.imp.failed')); return; }
    download(`seymour-sources-${new Date().toISOString().slice(0, 10)}.opml`, String(text), 'text/x-opml');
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
            <span class="fr-setrow__label">{t('frame.imp.takeOpml')}</span>
            <span class="fr-setrow__help">{t('frame.imp.takeOpmlHelp')}</span>
          </span>
          <button type="button" class="fr-btn" onClick={opml}>{t('frame.imp.takeOpmlGo')}</button>
        </div>
      </section>
      <BackupCard />
    </>
  );
}
