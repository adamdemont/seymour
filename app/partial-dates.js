// Partial dates in words (commons DATE columns hold 1985, 1985-09 or 1985-09-09): for Résumé,
// Schools and any module whose dates can be just a year or a month.

import { t, getFormatLocale } from '@core/catalog.js';

/** 2022, Mar 2022 or Mar 2, 2022. @param {string} d */
export function when(d) {
  const [y, m, day] = d.split('-').map(Number);
  if (!m) return String(y);
  return new Intl.DateTimeFormat(getFormatLocale(), { year: 'numeric', month: 'short', day: day ? 'numeric' : undefined }).format(new Date(y, m - 1, day || 1));
}
/** "Mar 2022 to now", "2017 to May 2019". @param {string | null} start @param {string | null} end */
export const span = (start, end) => (start ? t('frame.when.span', { from: when(start), to: end ? when(end) : t('frame.when.now') }) : end ? when(end) : '');
