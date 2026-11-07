// A release's part of the reader (5.1.1): its version number above the notes, with
// Show the version above the notes on, and a Pre-release label when it's one.

import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';

/** @param {{ item: any }} props */
export default function ReleasePart({ item }) {
  const showVersion = setting('software_show_version') !== false && !!item.version;
  if (!showVersion && !item.prerelease) return null;
  return (
    <div class="release">
      {showVersion && <span class="release__version sy-num">{t('software.reader.version', { version: item.version })}</span>}
      {item.prerelease ? <span class="release__pre caption">{t('software.reader.prerelease')}</span> : null}
    </div>
  );
}
