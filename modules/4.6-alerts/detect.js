// Is this feed an agency's alerts? (4.6; docs/modules/4.6-alerts.md) By CAP's elements or
// namespace (the National Weather Service, MeteoAlarm, Environment Canada and most
// agencies), GDACS's for disasters, or a known alert service's address.

import { t } from '../../core/catalog.js';
import { isAlert } from './cap.js';

const KNOWN = /^(api\.weather\.gov|alerts\.weather\.gov|feeds\.meteoalarm\.org|www\.gdacs\.org|gdacs\.org)$/i;

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  if (feed.namespaces.includes('gdacs')) return t('alerts.reason.gdacs');
  const total = feed.items.length;
  const withCap = feed.items.filter(isAlert).length;
  if (feed.namespaces.includes('cap') || (total && withCap * 2 >= total)) return t('alerts.reason.cap');
  let host = '';
  try { host = new URL(url).hostname; } catch { /* not an address */ }
  return KNOWN.test(host) ? t('alerts.reason.agency', { site: host }) : null;
}
