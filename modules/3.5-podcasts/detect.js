// Is this feed a podcast? (3.5; docs/modules/3.5-podcasts.md) Its items carry audio
// files: half of them or more, or a fifth in a feed with the iTunes or Podcasting 2.0
// tags. A blog with the odd episode stays a blog; those episodes still play (0.4.6).

import { t } from '../../core/catalog.js';
import { isAudio } from '../../core/media.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ feed }) {
  const total = feed.items.length;
  const audio = feed.items.filter((it) => isAudio(it.enclosure)).length;
  const tagged = feed.namespaces.includes('itunes') || feed.namespaces.includes('podcast');
  if (!total) return tagged ? t('podcasts.reason.empty') : null;
  if (!audio) return null;
  if (tagged && audio * 5 >= total) return t('podcasts.reason.tagged', { n: audio, total });
  if (audio * 2 >= total) return t('podcasts.reason.audio', { n: audio, total });
  return null;
}
