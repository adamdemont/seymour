// Is this feed a status page's incidents? (5.5; docs/modules/5.5-status.md) By its address
// (Atlassian Statuspage's history.rss and .atom, a status site's feed) or by its items:
// most of them lead their updates with a state in bold (Investigating, Resolved...).

import { t } from '../../core/catalog.js';
import { stateOf } from './incident.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  let host = '';
  let path = '';
  try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname.toLowerCase(); } catch { /* not an address */ }
  if (/\/history\.(rss|atom)$/.test(path)) return t('status.reason.page', { site: host });
  if (/^status\.|\.statuspage\.io$|status/.test(host) && /\/(feed|rss|atom|incidents|history)(\.(rss|atom|xml))?$/.test(path)) return t('status.reason.page', { site: host });
  const total = feed.items.length;
  if (total < 2) return null;
  const withStates = feed.items.filter((it) => stateOf(it.content ?? it.summary)).length;
  return withStates * 2 >= total ? t('status.reason.states', { n: withStates, total }) : null;
}
