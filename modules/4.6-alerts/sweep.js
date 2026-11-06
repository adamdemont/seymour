// What the Alerts module does after each round of checks (core/modules.js, afterCheck),
// in the tab in charge (4.6.1): an alert that has expired stops counting as unread (Alerts
// in the unread count: Open alerts only) and goes to the Trash a day after it expires, or
// at once, as Expired alerts says; a favorite or one saved for later stays. A severe or
// extreme alert that has just arrived gets a notice until it's dismissed (Notice for
// Severe and Extreme alerts). The Status pages module does the same for its incidents.

import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { notify } from '../../core/notices.js';
import { t } from '../../core/catalog.js';

const DAY = 86_400_000;
const NOTICED = 'seymour.alerts.noticed';
const MOST = 3;

/**
 * Ended items of a feed type: read once they've ended, and in the Trash after a while.
 * @param {string} feedType
 * @param {number} now
 * @param {{ markRead: boolean, trashAfter: number | null }} how
 */
export async function putAway(feedType, now, { markRead, trashAfter }) {
  /** @type {import('../../core/library.js').LocalChange[]} */ const changes = [];
  if (markRead) {
    for (const r of await library.query('alerts.ended', { feedType, before: now })) if (!r.readAt) changes.push({ o: 'set', t: 'Items', k: r.key, v: { ReadAt: now } });
  }
  if (trashAfter !== null) {
    for (const r of await library.query('alerts.ended', { feedType, before: now - trashAfter })) {
      if (!r.favoritedAt && !r.savedAt) changes.push({ o: 'set', t: 'Items', k: r.key, v: { TrashedAt: now } });
    }
  }
  if (changes.length) await library.change(changes);
  return changes.length;
}

/** The last time this device gave notices for a feed type's arrivals. */
function noticedSince(/** @type {string} */ feedType, /** @type {number} */ now) {
  try { const v = Number(JSON.parse(localStorage.getItem(NOTICED) ?? '{}')?.[feedType]); return Number.isFinite(v) && v > 0 ? v : now - DAY; } catch { return now - DAY; }
}
function noticed(/** @type {string} */ feedType, /** @type {number} */ at) {
  try { const all = JSON.parse(localStorage.getItem(NOTICED) ?? '{}') ?? {}; all[feedType] = at; localStorage.setItem(NOTICED, JSON.stringify(all)); } catch { /* not kept: notices may repeat once */ }
}

/** Notices for the severe and extreme alerts that arrived since the last ones, the first few each, then how many more. */
export async function noticeArrivals(/** @type {number} */ now) {
  const since = noticedSince('Alerts', now);
  const rows = /** @type {any[]} */ (await library.query('alerts.arrived', { feedType: 'Alerts', since, now }));
  noticed('Alerts', now);
  for (const r of rows.slice(0, MOST)) {
    notify(r.area ? t('alerts.notice', { name: r.name, area: r.area }) : t('alerts.noticeNoArea', { name: r.name }), { kind: r.severity === 'Extreme' ? 'danger' : 'warn', href: `/items/all/${encodeURIComponent(r.key)}`, hrefLabel: t('alerts.open'), ms: 0 });
  }
  if (rows.length > MOST) notify(t('alerts.noticeMore', { n: rows.length - MOST }), { kind: 'warn', href: '/items/type/Alert', hrefLabel: t('alerts.openAll'), ms: 0 });
  return rows.length;
}

/** @param {{ now: number }} run */
export default async function sweep({ now }) {
  const expired = String(setting('alerts_expired') ?? 'day');
  await putAway('Alerts', now, { markRead: setting('alerts_unread') !== 'all', trashAfter: expired === 'keep' ? null : expired === 'now' ? 0 : DAY });
  if (setting('alerts_notice_severe') !== false) await noticeArrivals(now);
}
