// Sizes in words, for Saved and Settings, Storage.

import { t } from '@core/catalog.js';

/** A size in MB or GB (a megabyte at least). @param {number} bytes */
export function sizeWords(bytes) {
  const mb = bytes / 1_048_576;
  return mb >= 1024 ? t('frame.saved.gb', { n: (mb / 1024).toFixed(1) }) : t('frame.saved.mb', { n: Math.max(1, Math.round(mb)) });
}
