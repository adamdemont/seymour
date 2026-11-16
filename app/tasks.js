// What the Tasks screens share (modules/projects-tasks.md; R8): the day's edges on this
// device, a task's due date in words, the groups the list falls into, and completing a
// task with Undo. Its history is written by the store (db/v2/store.js, taskStatus).

import { t } from '@core/catalog.js';
import { formatDate, timeOfDay } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { say } from './toast.jsx';

const DAY = 86_400_000;

/** Today's start, tomorrow's start and now on this device, to the minute. */
export function days() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const today = d.getTime();
  d.setDate(d.getDate() + 1);
  return { now, today, tomorrow: d.getTime() };
}

/** The start of a local day, for a date picked ("2026-11-20"). @param {string} value */
export function dayStart(value) {
  const [y, m, d] = value.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d).getTime() : null;
}
/** A local day as a date input writes it. @param {number | null} ms */
export const dayValue = (ms) => {
  if (ms == null) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A local time as a time input writes it. @param {number | null} ms */
export const timeValue = (ms) => {
  if (ms == null) return '';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Which group of the List a task's due date puts it in. @param {any} x @param {{ today: number, tomorrow: number }} at */
export function dueGroup(x, at) {
  if (x.someday) return 'someday';
  if (x.dueAt == null) return 'none';
  if (x.dueAt < at.today) return 'overdue';
  if (x.dueAt < at.tomorrow) return 'today';
  if (x.dueAt < at.tomorrow + DAY) return 'tomorrow';
  if (x.dueAt < at.today + 7 * DAY) return 'week';
  return 'later';
}
export const DUE_GROUPS = ['overdue', 'today', 'tomorrow', 'week', 'later', 'none', 'someday'];

/** A task's due date in words: "Today 5:00 PM", "Tomorrow", "Fri, Nov 20", "Someday". @param {any} x @param {{ today: number, tomorrow: number }} at */
export function dueWords(x, at) {
  if (x.someday) return t('frame.tasks.someday');
  if (x.dueAt == null) return '';
  const time = x.dueHasTime ? ` ${timeOfDay(x.dueAt)}` : '';
  const g = dueGroup(x, at);
  if (g === 'today') return `${t('frame.tasks.due.today')}${time}`;
  if (g === 'tomorrow') return `${t('frame.tasks.due.tomorrow')}${time}`;
  const sameYear = new Date(x.dueAt).getFullYear() === new Date(at.today).getFullYear();
  return `${formatDate(sameYear ? { weekday: 'short', month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short', day: 'numeric' }, new Date(x.dueAt))}${time}`;
}

/** Minutes in words: "20 min", "1 hr 30 min". @param {number | null} m */
export function minutesWords(m) {
  if (!m) return '';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? t('frame.tasks.hoursMinutes', { h, m: r }) : t('frame.tasks.hours', { n: h })) : t('frame.tasks.minutes', { n: r });
}

export const PRIORITIES = [0, 1, 2, 3, 4];
export const STATUSES = ['Open', 'Doing', 'Waiting', 'Done', 'Dropped'];
export const isDone = (/** @type {any} */ x) => x.status === 'Done' || x.status === 'Dropped';
export const taskPath = (/** @type {string} */ key) => `/tasks/${encodeURIComponent(key)}`;

/** Completes a task, or opens it again, with Undo. @param {{ key: string, title: string, status: string, waitingOn?: string | null }} x */
export async function toggleDone(x) {
  const now = Date.now();
  const to = isDone(x) ? 'Open' : 'Done';
  await library.change(store.taskStatus(x.key, to, now, null, x.status));
  say(t(to === 'Done' ? 'frame.tasks.completed' : 'frame.tasks.reopened', { title: x.title }), () => library.change(store.taskStatus(x.key, x.status, Date.now(), x.waitingOn ?? null, to)));
}
