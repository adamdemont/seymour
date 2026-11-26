// A task from words typed anywhere (Search's Add Task, 2.2.4; R10): read as Tasks' quick
// add reads them (core/quick-add.js), its project and tags made when they're new, its
// default reminder when it has a due date.

import { parseQuick } from '@core/quick-add.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { pref } from './prefs.js';
import { defaultReminders } from './tasks.js';

/** The words, read as quick add reads them. @param {string} text @param {number} [now] */
export const readQuick = (text, now = Date.now()) => parseQuick(text, now, { weekStart: Number(pref('tasks.weekStart')) || 1, currency: String(pref('tasks.currency') ?? 'USD') });

/**
 * Makes the task the words say.
 * @param {string} text @returns {Promise<{ key: string, title: string } | null>}
 */
export async function quickTask(text) {
  const now = Date.now();
  const q = readQuick(text, now);
  if (!q.title) return null;
  /** @type {any[]} */ const changes = [];
  let projectKey = null;
  if (q.project) {
    const projects = /** @type {any[]} */ (await library.query('tasks.projects'));
    const known = projects.find((p) => p.name.toLowerCase() === q.project?.toLowerCase());
    if (known) projectKey = known.key;
    else { const made = store.addProject({ name: q.project, now }); changes.push(...made.changes); projectKey = made.key; }
  }
  const a = store.addTask({ title: q.title, now, dueAt: q.dueAt, dueHasTime: q.dueHasTime, someday: q.someday, priority: q.priority, estimateMinutes: q.estimate, projectKey });
  changes.push(...a.changes);
  if (q.repeat) changes.push(...store.editTask(a.key, { repeatRule: q.repeat }, now).filter((c) => c.t === 'Tasks'));
  if (q.amount) changes.push(...store.taskAmount(a.key, q.amount, false, now));
  if (q.dueAt != null && defaultReminders()) changes.push(...store.editTask(a.key, { reminders: defaultReminders() }, now));
  if (q.tags.length) {
    const tags = /** @type {any[]} */ (await library.query('panel.tags'));
    for (const name of q.tags) {
      let g = tags.find((x) => x.name.toLowerCase() === name.toLowerCase())?.key;
      if (!g) { const made = store.addTag({ name, now }); changes.push(...made.changes); g = made.key; }
      changes.push(...store.tagTask(a.key, g, true, now));
    }
  }
  await library.change(changes);
  return { key: a.key, title: q.title };
}
