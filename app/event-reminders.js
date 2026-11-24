// Event reminders (7.2.3): the times you asked to be reminded before an event, shown by
// the tab in charge while Seymour is open (a notice on the page, and a system notification
// when you've allowed them). Seymour has no server to wake a closed app, so a reminder that
// came due while it was closed shows when it next opens, for up to an hour after the event
// starts. What's been shown is this device's own, so each device reminds once.

import { effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import { timeOfDay } from '@core/time.js';
import { library } from './library.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { inQuietHours } from './events.js';
import * as store from '@db/v2/store.js';
import { notice } from './notify-log.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const parse = (/** @type {string | null} */ v) => { try { const x = v ? JSON.parse(v) : []; return Array.isArray(x) ? x.filter(Number.isFinite) : []; } catch { return []; } };

/**
 * The reminders due now that haven't been shown: each date's start less each reminder's
 * minutes, from when it came due until an hour after the event starts.
 * @param {{ key: string, title: string, startsAt: number, reminders: string | null }[]} rows
 * @param {Record<string, number>} shown
 * @param {number} now
 */
export function dueReminders(rows, shown, now) {
  const out = [];
  for (const r of rows) {
    for (const m of parse(r.reminders)) {
      const id = `${r.key}@${r.startsAt}@${m}`;
      if (shown[id] || r.startsAt - m * MINUTE > now || r.startsAt + HOUR < now) continue;
      out.push({ id, key: r.key, title: r.title, startsAt: r.startsAt, minutes: m });
    }
  }
  return out;
}

/** Asks to show notifications, once, when you first set a reminder. */
export function askToNotify() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

async function check() {
  const now = Date.now();
  const rows = /** @type {any[]} */ (await library.query('events.reminders', { from: now - HOUR, to: now + 2 * DAY }));
  const shown = /** @type {Record<string, number>} */ ({ ...(pref('events.reminded') ?? {}) });
  // In quiet hours, only an event starting within half an hour gets through.
  const quiet = inQuietHours(pref('events.quietHours'), now);
  const due = dueReminders(rows, shown, now).filter((r) => !quiet || r.startsAt - now <= 30 * MINUTE);
  // Tasks' reminders (5.3.2), the same way: once each, quiet hours kept. A task due on a day
  // with no time is due at the day's start, so its reminders count from 9 AM.
  const tasks = /** @type {any[]} */ (await library.query('tasks.reminders', { from: now - DAY, to: now + 2 * DAY }))
    .map((r) => ({ ...r, key: `task:${r.key}`, taskKey: r.key, startsAt: r.dueHasTime ? r.startsAt : r.startsAt + 9 * HOUR }));
  const taskDue = dueReminders(tasks, shown, now).filter((r) => !quiet || r.startsAt - now <= 30 * MINUTE);
  for (const r of taskDue) {
    shown[r.id] = now;
    const key = r.key.slice(5);
    const text = r.startsAt <= now ? t('frame.tasks.reminderNow', { title: r.title }) : t('frame.tasks.reminderAt', { title: r.title, time: timeOfDay(r.startsAt) });
    // Snooze an hour: a new due time, the first one kept (5.3.3).
    say(text, () => library.query('tasks.item', { key }).then((x) => { const v = /** @type {any} */ (x); if (v) library.change(store.editTask(key, { dueAt: Math.max(Date.now(), v.dueAt) + HOUR, dueHasTime: true, ...(v.snoozedFrom == null ? { snoozedFrom: v.dueAt } : {}) })); }),
      t('frame.tasks.snoozeHour'));
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { notice(t('frame.section.tasks'), { body: text, tag: r.id }, '/tasks'); } catch { /* the notice on the page is enough */ }
    }
  }
  if (!due.length) { if (taskDue.length) await setPref('events.reminded', shown); return; }
  for (const r of due) {
    shown[r.id] = now;
    const text = r.startsAt <= now ? t('frame.event.reminderNow', { title: r.title }) : t('frame.event.reminderAt', { title: r.title, time: timeOfDay(r.startsAt) });
    say(text);
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { notice(t('frame.section.events'), { body: text, tag: r.id }, '/events'); } catch { /* not allowed here: the notice on the page is enough */ }
    }
  }
  // Only the last few days are kept.
  for (const [id, at] of Object.entries(shown)) if (at < now - 3 * DAY) delete shown[id];
  await setPref('events.reminded', shown);
}

/** Checks every half minute while this tab is in charge. */
export function startReminders() {
  let timer = 0;
  effect(() => {
    if (library.state.value.role !== 'leader') { clearInterval(timer); timer = 0; return; }
    if (timer) return;
    check().catch((e) => console.warn('Reminders', e));
    timer = window.setInterval(() => { check().catch((e) => console.warn('Reminders', e)); }, 30_000);
  });
}
