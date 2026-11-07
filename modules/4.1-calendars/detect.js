// Is this feed a calendar? (4.1; docs/modules/4.1-calendars.md) A calendar file
// (iCalendar), saying which software made it when its address tells (Meetup, Mobilizon,
// Gancio, The Events Calendar); The Events Calendar's and Mobilizon's other feeds by
// their address; any other feed when seven in ten of its items or more are dated ahead.

import { t } from '../../core/catalog.js';
import { softwareOf } from './addresses.js';

const text = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? String(/** @type {any} */ (v)['#'] ?? '') : '');

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  const software = softwareOf(url);
  if (feed.format === 'iCal') return software ? t(`calendars.reason.${software}`) : t('calendars.reason.file');
  if (software === 'eventsCalendar' || software === 'mobilizon') return t(`calendars.reason.${software}`);
  const total = feed.items.length;
  if (total < 3) return null;
  const now = Date.now();
  const ahead = feed.items.filter((it) => { const s = it.startTime ?? Date.parse(text(it.extra?.['ev:startdate'])); return Number.isFinite(s) && s >= now - 86_400_000; }).length;
  return ahead * 10 >= total * 7 ? t('calendars.reason.dates', { n: ahead, total }) : null;
}
