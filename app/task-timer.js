// A task's timer (5.1.1, 5.6.1): Start timer on a task, Stop logs the minutes in its history
// (TaskEvents, Time), and Tasks' stats add them up. One runs at a time, kept on this device
// so it carries on through a reload; starting another stops the first.

import { signal, effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { pref, setPref, loaded } from './prefs.js';
import { say } from './toast.jsx';

/** @typedef {{ key: string, title: string, startedAt: number }} Running */

/** The timer running on this device, or null. */
export const running = signal(/** @type {Running | null} */ (null));
effect(() => { if (loaded.value) running.value = /** @type {Running | null} */ (pref('tasks.timer') ?? null); });

/** Minutes for a time run, never less than one. @param {number} ms */
export const minutesOf = (ms) => Math.max(1, Math.round(ms / 60_000));

/** A running time as 12:03 or 1:02:03. @param {number} ms */
export function clockWords(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(r).padStart(2, '0')}`;
}

/** Stops the timer, logging its minutes on its task. */
export async function stopTimer(now = Date.now()) {
  const r = running.value;
  if (!r) return;
  running.value = null;
  await setPref('tasks.timer', null);
  const minutes = minutesOf(now - r.startedAt);
  await library.change(store.taskEvent(r.key, 'Time', now, { minutes, from: r.startedAt }));
  say(t('frame.timer.logged', { n: minutes, title: r.title }));
}

/** Starts a timer on a task, stopping any other first. @param {{ key: string, title: string }} task */
export async function startTimer(task, now = Date.now()) {
  if (running.value?.key === task.key) return;
  if (running.value) await stopTimer(now);
  const r = { key: task.key, title: task.title, startedAt: now };
  running.value = r;
  await setPref('tasks.timer', r);
}
