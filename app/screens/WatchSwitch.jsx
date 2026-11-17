// Videos' two parts (R13): Channels and Movies and shows.

import { t } from '@core/catalog.js';
import { href } from '../router.js';

/** Channels or Movies and shows, at the top of Videos. @param {{ on: 'channels' | 'watch' }} props */
export function WatchSwitch({ on }) {
  return (
    <nav class="fr-seg fr-watch-switch" aria-label={t('frame.section.videos')}>
      <a href={href('/videos')} aria-current={on === 'channels' ? 'page' : undefined}>{t('frame.watch.channels')}</a>
      <a href={href('/videos/watch')} aria-current={on === 'watch' ? 'page' : undefined}>{t('frame.watch.title')}</a>
    </nav>
  );
}
