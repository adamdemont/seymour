// Recent notifications (12.7; Settings, Notifications): the last few Seymour showed on this
// device, newest first, with when and what they said, and Clear. Kept on this device only.
// Every system notification Seymour shows comes through notice(), with a sound or silent as
// Settings, Notifications says.

import { pref, setPref } from './prefs.js';
import { t } from '@core/catalog.js';
import { lockSet } from './lock.js';

/** How many are kept. */
export const KEPT = 30;

/** @typedef {{ at: number, title: string, body: string, path: string | null }} Shown */

/** Notes one notice as shown. @param {{ title: string, body: string, path?: string | null }} n @param {number} [now] */
export function noteShown(n, now = Date.now()) {
  const was = /** @type {Shown[]} */ (Array.isArray(pref('notify.log')) ? pref('notify.log') : []);
  setPref('notify.log', [{ at: now, title: String(n.title).slice(0, 120), body: String(n.body ?? '').slice(0, 300), path: n.path ?? null }, ...was].slice(0, KEPT)).catch(() => {});
}

/** @returns {Shown[]} */
export const shownLately = () => /** @type {Shown[]} */ (Array.isArray(pref('notify.log')) ? pref('notify.log') : []);

/**
 * Shows a system notification, with a sound or silent as Settings says, and notes it. Throws
 * where the browser shows them only from a service worker, as new Notification does.
 * @param {string} title @param {NotificationOptions} options @param {string | null} [path] what it opens
 */
export function notice(title, options, path = null) {
  // With a passcode set (0.19), a notification says only that something's new, not what.
  const hide = lockSet.value;
  const shown = new Notification(hide ? t('frame.lock.notifyTitle') : title, { ...options, ...(hide ? { body: t('frame.lock.notifyBody'), image: undefined } : {}), silent: pref('notify.sound') === false });
  noteShown({ title, body: options.body ?? '', path });
  return shown;
}
