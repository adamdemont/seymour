// What the Tasks screens share (modules/projects-tasks.md; R8): the day's edges on this
// device, a task's due date in words, the groups the list falls into, and completing a
// task with Undo. Its history is written by the store (db/v2/store.js, taskStatus).

import { t } from '@core/catalog.js';
import { formatDate, timeOfDay } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { say } from './toast.jsx';
import { nextRepeat } from '@core/task-repeat.js';
import { pref } from './prefs.js';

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

/** Each section's verb for a task made from one of its items (5.2.1). */
const VERB = /** @type {Record<string, string>} */ ({ articles: 'read', podcasts: 'listen', videos: 'watch', forums: 'thread', social: 'look', events: 'prepare' });

/**
 * What a task made from an item starts as: its title, estimate and due date.
 * @param {{ title: string, section: string, words?: number | null, seconds?: number | null, startsAt?: number | null }} item
 */
export function taskFor(item) {
  const verb = VERB[item.section] ?? 'look';
  const minutes = item.section === 'articles' && item.words ? Math.max(1, Math.round(item.words / 230))
    : item.seconds ? Math.max(1, Math.round(item.seconds / 60)) : null;
  // Prepare for: due the day before, at the start of that day.
  let dueAt = null;
  if (verb === 'prepare' && item.startsAt) { const d = new Date(item.startsAt); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 1); dueAt = Math.max(d.getTime(), days().today); }
  return { title: t(`frame.addTask.verb.${verb}`, { title: item.title }), estimateMinutes: minutes, dueAt, verb };
}

/** The reminders a new task with a due date starts with (Settings, Sections, Tasks), or null. */
export function defaultReminders() {
  const m = Number(pref('tasks.defaultReminder'));
  return Number.isFinite(m) && m >= 0 ? [m] : null;
}

/** A short, quiet tone when a task is done, when Settings asks for one. */
export function doneSound() {
  if (pref('tasks.sounds') !== true || typeof AudioContext === 'undefined') return;
  try {
    const ctx = new AudioContext();
    const tone = ctx.createOscillator();
    const level = ctx.createGain();
    tone.frequency.value = 880;
    level.gain.setValueAtTime(0.05, ctx.currentTime);
    level.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    tone.connect(level).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.25);
    tone.onended = () => ctx.close();
  } catch { /* no sound here */ }
}

export const PRIORITIES = [0, 1, 2, 3, 4];
export const STATUSES = ['Open', 'Doing', 'Waiting', 'Done', 'Dropped'];
export const isDone = (/** @type {any} */ x) => x.status === 'Done' || x.status === 'Dropped';
export const taskPath = (/** @type {string} */ key) => `/tasks/${encodeURIComponent(key)}`;

/**
 * Completes a task, or opens it again, with Undo. A repeating one done makes its next
 * (db/v2/store.js, repeatTask); Undo takes that one away again.
 * @param {{ key: string, title: string, status: string, waitingOn?: string | null, repeat?: string | null, dueAt?: number | null, fromKey?: string | null, fromSection?: string | null }} x
 */
export async function toggleDone(x) {
  // A habit (5.3.6) isn't completed: today is marked done.
  if (/** @type {any} */ (x).perWeek != null && !isDone(x)) { const { habitToday } = await import('./Habit.jsx'); await habitToday(x); return; }
  const now = Date.now();
  const to = isDone(x) ? 'Open' : 'Done';
  /** @type {any[]} */ const changes = store.taskStatus(x.key, to, now, null, x.status);
  /** @type {{ key: string, subs: string[] } | null} */ let made = null;
  if (to === 'Done' && x.repeat && x.dueAt != null) {
    const next = nextRepeat(x.repeat, x.dueAt, now);
    if (next) {
      const [full, subs, tags] = await Promise.all([library.query('tasks.item', { key: x.key }), library.query('tasks.subtasks', { key: x.key }), library.query('tasks.tagsOf', { key: x.key })]);
      const r = store.repeatTask(/** @type {any} */ (full), next, { subtasks: /** @type {any[]} */ (subs).map((s) => s.title), tags: /** @type {any[]} */ (tags).map((g) => g.key),
        favorite: Boolean(/** @type {any} */ (full)?.favorite), now });
      changes.push(...r.changes);
      const kids = /** @type {any[]} */ (r.changes).filter((c) => c.o === 'put' && c.t === 'Tasks' && c.v.ParentTaskID === r.key).map((c) => c.k);
      made = { key: r.key, subs: kids };
    }
  }
  await library.change(changes);
  if (to === 'Done') doneSound();
  const undo = () => library.change([
    ...store.taskStatus(x.key, x.status, Date.now(), x.waitingOn ?? null, to),
    ...(made ? [/** @type {any} */ ({ o: 'set', t: 'Tasks', k: x.key, v: { RepeatRule: x.repeat } }), ...store.trash('Tasks', made.key, Date.now(), { Tasks: made.subs })] : []),
  ]);
  // A Read task done offers to mark its article read too (5.5).
  if (to === 'Done' && !made && /** @type {any} */ (x).fromSection === 'articles' && /** @type {any} */ (x).fromKey) {
    const article = /** @type {any} */ (x).fromKey;
    say(t('frame.tasks.completed', { title: x.title }), () => library.change(store.markRead(article, Date.now())), t('frame.addTask.markArticleRead'));
    return;
  }
  const said = made && x.dueAt != null ? t('frame.tasks.completedNext', { title: x.title, when: dueWords({ dueAt: /** @type {any} */ (changes.find((c) => c.k === made?.key && c.o === 'put'))?.v.DueAt }, days()) })
    : t(to === 'Done' ? 'frame.tasks.completed' : 'frame.tasks.reopened', { title: x.title });
  say(said, undo);
}

/** Snoozing a task: a new due date, the first one kept (5.3.3). @param {{ key: string, dueAt: number | null, snoozedFrom?: number | null }} x @param {number} to */
export const snoozeChanges = (x, to) => store.editTask(x.key, { dueAt: to, ...(x.snoozedFrom == null && x.dueAt != null ? { snoozedFrom: x.dueAt } : {}) });

/** A task whose day has passed, moved to today at its own time of day if it had one, its first due date kept (5.3.3). @param {any} x @param {number} today */
export const toTodayChanges = (x, today) => snoozeChanges(x, today + (x.dueHasTime ? x.dueAt - new Date(x.dueAt).setHours(0, 0, 0, 0) : 0));

/**
 * A fresh start (5.3.3): every task from an earlier day moved to today at once, with Undo
 * putting each back on its day. Nothing is marked late in red; the List calls them From earlier.
 * @param {{ today: number, tomorrow: number }} at
 */
export async function moveEarlierToToday(at) {
  const late = /** @type {any[]} */ (await library.query('tasks.list', { ...at, list: 'overdue', limit: 500 }));
  if (!late.length) return;
  await library.change(late.flatMap((x) => toTodayChanges(x, at.today)));
  say(t('frame.tasks.movedToday', { n: late.length }), () => library.change(late.flatMap((x) => store.editTask(x.key, { dueAt: x.dueAt, snoozedFrom: x.snoozedFrom ?? null }))));
}

/**
 * A fresh start for the long-left ones (5.3.3; the module research, Tasks quick wins): tasks
 * from over two weeks ago to Someday, out of the way without being lost; repeating ones
 * stay. Undo puts each back on its day.
 * @param {{ today: number, tomorrow: number }} at
 */
export async function oldToSomeday(at) {
  const late = /** @type {any[]} */ (await library.query('tasks.list', { ...at, list: 'overdue', limit: 500 }));
  const old = late.filter((x) => x.dueAt != null && x.dueAt < at.today - 14 * 86_400_000 && !x.repeat);
  if (!old.length) { say(t('frame.tasks.noneOld')); return; }
  await library.change(old.flatMap((x) => store.editTask(x.key, { someday: true, dueAt: null, snoozedFrom: x.snoozedFrom ?? x.dueAt })));
  say(t('frame.tasks.movedSomeday', { n: old.length }), () => library.change(old.flatMap((x) => store.editTask(x.key, { someday: false, dueAt: x.dueAt, snoozedFrom: x.snoozedFrom ?? null }))));
}

/** The colors a project can take (the panel's category colors). */
export const PROJECT_COLORS = ['#d9534f', '#e8833a', '#d4a72c', '#4f9d5d', '#2f8f8f', '#3b7dd8', '#7a5cc8', '#b05595', '#7d8590'];
