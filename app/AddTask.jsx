// Add Task on anything you follow (modules/projects-tasks.md, 5.2.1, 5.2.4; R8 step 4): a
// task made from an article, an episode, a video, a thread, a post or an event, its verb and
// estimate from what it is (Read, with the minutes from its length; Listen and Watch, from
// the running time; Read the thread; Look at; Prepare for, due the day before an event), the
// link back kept. The item then shows its task's status, with Add another. A highlight, a
// transcript line, a chapter or a bookmark makes a task that keeps its quote and time.

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { linkRecords } from '@db/v2/store-more.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { taskPath, isDone, taskFor, defaultReminders } from './tasks.js';

/** A time in an episode or a video: 12:30, 1:02:05. @param {number} s */
export const clockOf = (s) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = Math.floor(s % 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(r).padStart(2, '0')}`; };

/** Makes the task, says so, and offers Undo. @param {{ key: string } & Parameters<typeof taskFor>[0]} item @param {{ momentKey?: string, title?: string }} [more] */
export async function addTaskFrom(item, more = {}) {
  const base = taskFor(item);
  const made = store.addTask({ title: more.title ?? base.title, estimateMinutes: more.momentKey ? null : base.estimateMinutes, dueAt: base.dueAt,
    fromItemKey: item.key, fromMomentKey: more.momentKey ?? null, now: Date.now() });
  await library.change([...made.changes, ...(base.dueAt != null && defaultReminders() ? store.editTask(made.key, { reminders: defaultReminders() }) : [])]);
  say(t('frame.addTask.added', { title: more.title ?? base.title }), () => library.change(store.trash('Tasks', made.key, Date.now())));
  return made.key;
}

/**
 * A task from a module's row (Tasks > Modules): titled with the row, linked back to it (RecordLinks
 * "Tasks [task] From [table] [row]", its Note the module page the row is on), with Undo.
 * @param {{ table: string, key: string, title: string, path: string }} row
 */
export async function addTaskFromRecord(row) {
  const now = Date.now();
  const made = store.addTask({ title: row.title, now });
  const link = linkRecords({ table: 'Tasks', key: made.key }, 'From', { table: row.table, key: row.key }, now, row.path);
  await library.change([...made.changes, ...link.changes]);
  say(t('frame.addTask.added', { title: row.title }), () => library.change([...store.trash('Tasks', made.key, Date.now()),
    { o: 'set', t: 'RecordLinks', k: link.key, v: { TrashedAt: Date.now() } }]), t('frame.undo'));
  return made.key;
}

/**
 * The button on an item's page: Add Task, or its task's status with Add another.
 * @param {{ item: { key: string } & Parameters<typeof taskFor>[0], short?: boolean }} props
 */
export function AddTaskButton({ item, short = false }) {
  const tasks = /** @type {any[]} */ (useQuery('tasks.fromItem', { key: item.key }).result.value ?? []);
  // short: in the reader's bar, the words are only for a screen reader on a phone (polish pass, November 23).
  /** @param {string} text */
  const words = (text) => { if (!short) return text; return <span class="fr-reader__label">{text}</span>; };
  if (!tasks.length) {
    return <button type="button" class="fr-btn fr-btn--quiet" onClick={() => addTaskFrom(item)}><Icon name="tasks" />{words(t('frame.thread.addTask'))}</button>;
  }
  const first = tasks[0];
  return (
    <span class="fr-addtask">
      <a class="fr-btn fr-btn--quiet" href={href(taskPath(first.key))}><Icon name={isDone(first) ? 'check' : 'tasks'} />
        {words(t('frame.addTask.status', { status: t(`frame.tasks.status.${first.status}`), n: tasks.length }))}</a>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => addTaskFrom(item)}>{short && <Icon name="plus" />}{words(t('frame.addTask.another'))}</button>
    </span>
  );
}

/**
 * Make a task from a moment: a highlight's words, or a time in an episode or a video.
 * @param {{ item: { key: string, title: string, section: string }, moment: { key: string, quote?: string | null, note?: string | null, at?: number | null }, label: string }} props
 */
export function TaskFromMoment({ item, moment, label }) {
  const words = (moment.note || moment.quote || '').trim().replace(/\s+/g, ' ');
  const at = moment.at != null ? clockOf(moment.at) : null;
  const title = words ? (words.length > 90 ? `${words.slice(0, 88)}…` : words) : at ? t('frame.addTask.atMoment', { title: item.title, time: at }) : t('frame.addTask.fromMoment', { title: item.title });
  return (
    <button type="button" class="fr-btn fr-btn--quiet" aria-label={label} onClick={() => addTaskFrom(item, { momentKey: moment.key, title })}>
      <Icon name="tasks" /><span class="fr-addtask__short">{t('frame.addTask.short')}</span>
    </button>
  );
}
