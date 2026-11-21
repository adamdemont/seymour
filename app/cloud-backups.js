// Automatic backups (round 9, item 2): once a cloud is connected, a backup of the whole
// library goes into backups/ beside it, weekly by default, keeping 4, encrypted with the
// passphrase when there is one (workers/library-ops.js, cloudBackups). Whichever device
// syncs first once one is due makes it, and says so in a setting that syncs
// ('backup.newest'), so the others don't ask the cloud every minute.

import { library } from './library.js';
import { pref, setPref } from './prefs.js';

const DAY = 86_400_000;
let triedThisVisit = false;
/** When a try last failed: the next waits an hour, so a full cloud isn't sent the whole library every minute. */
let failedAt = 0;

/** The choices, as Settings, Import and export shows them. */
export const backupChoices = () => ({ on: pref('backup.auto') !== false, every: Number(pref('backup.every')) || 7, keep: Number(pref('backup.keep')) || 4 });

/**
 * After a sync: a backup made if one is due. The synced 'backup.newest' says when the last
 * was, so most syncs ask nothing of the cloud; with none known yet, the cloud is asked once a visit.
 * @param {string} device this device's name, for the backup's header
 */
export async function backupIfDue(device) {
  const { on, every, keep } = backupChoices();
  if (!on) return null;
  const newest = /** @type {{ at: number } | null} */ (pref('backup.newest'));
  if (newest ? Date.now() - newest.at < (every - 1) * DAY : triedThisVisit) return null;
  if (Date.now() - failedAt < 3_600_000) return null;
  const r = /** @type {any} */ (await library.cloudBackups({ make: 'due', every, keep, device }).catch(() => null));
  if (r && !r.error) triedThisVisit = true;
  else { console.warn('Automatic backup:', r?.error?.code ?? 'no answer', r?.error?.detail ?? ''); failedAt = ['full', 'permission', 'locked'].includes(r?.error?.code) ? Date.now() : 0; } // a full cloud, an ended sign-in or a locked library waits an hour; anything else (still connecting, a dropped connection) tries after the next sync, which just reached the cloud
  if (r?.made) await setPref('backup.newest', { at: r.made, device });
  else if (!newest && r?.backups?.length) await setPref('backup.newest', { at: Date.parse(`${r.backups[0].day}T12:00:00Z`), device: '' }); // made before this was kept
  return r;
}

/** Back up now, into the cloud. @param {string} device */
export async function backupNow(device) {
  const { keep } = backupChoices();
  const r = /** @type {any} */ (await library.cloudBackups({ make: 'now', keep, device }).catch(() => null));
  if (r?.made) await setPref('backup.newest', { at: r.made, device });
  return r;
}
