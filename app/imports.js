// Bring things in (R15 step 1; prototype round 7, approved November 19): one drop zone
// for any export file. Each reader here recognizes its files and makes a plan: which app
// made it, what lands where and how many, the history that comes along, what's here
// already and is skipped, the first few rows, and the optional parts. Nothing changes
// until Bring it in, which goes through the library's import ledger (importRun), so
// Undo can take out exactly what an import made. Readers are added step by step
// (docs/r15-plan.md); a Seymour backup opens Restore, and movie and show history opens
// Movies and shows, which match each title first.

import { t } from '@core/catalog.js';
import { readTaskExport } from '@core/task-io.js';
import { readSavedExport } from '@core/saved-io.js';
import { readWatchHistory } from '@core/watch-import.js';
import { importOpml } from '@db/v2/opml.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { linksChanges } from './saved-import.js';
import { checkDue } from './checker.js';

/**
 * @typedef {{ where: string, n: number, detail?: string, option?: string }} Land a part and where it goes; option: a part you can leave out
 * @typedef {{ title: string, meta: string }} Row
 * @typedef {{ reader: string, app: string, kind: string, lands: Land[], history: string[], dupes: number, sample: Row[],
 *   build?: (off: Record<string, boolean>) => Promise<{ changes: any[], what: string }>,
 *   handoff?: 'backup' | 'watch', choices?: ('tasks' | 'links')[], as?: Record<string, Plan> }} Plan
 */

/** Parts that stay out unless you ask for them; the rest come in unless left out. */
export const OUT_BY_DEFAULT = new Set(['archived', 'other', 'offered']);

const lower = (/** @type {string} */ s) => s.toLowerCase();
const OPML_APPS = ['Feedly', 'Inoreader', 'Feedbin', 'NetNewsWire', 'NewsBlur', 'The Old Reader', 'Pocket Casts', 'Overcast', 'AntennaPod', 'Castro', 'Podcast Addict'];

/** Which keys of a table are here already. @param {string} table @param {string[]} keys */
async function existing(table, keys) {
  if (!keys.length) return new Set();
  const rows = /** @type {{ key: string }[]} */ (await library.query('imports.existing', { table, keys }));
  return new Set(rows.map((r) => r.key));
}

/** @param {string} text @param {string} name @returns {Promise<Plan | null>} */
async function opmlPlan(text, name) {
  if (!/<opml[\s>]/i.test(text)) return null;
  const now = Date.now();
  const r = await importOpml(text, now);
  if (!r.sources) return null;
  const head = text.slice(0, 2000);
  const app = OPML_APPS.find((a) => head.toLowerCase().includes(lower(a))) ?? '';
  const sources = r.changes.filter((c) => c.t === 'Sources' && c.o === 'put');
  const here = await existing('Sources', sources.map((c) => c.k));
  const categories = r.changes.filter((c) => c.t === 'Categories' && c.o === 'put');
  const bySection = /** @type {Record<string, number>} */ ({});
  for (const c of sources) if (!here.has(c.k)) bySection[c.v.Section] = (bySection[c.v.Section] ?? 0) + 1;
  return {
    reader: 'opml', app: app || t('frame.imp.app.opml'), kind: t('frame.imp.kind.opml', { file: name }),
    lands: [
      ...Object.entries(bySection).map(([section, n]) => ({ where: t(`frame.section.${section.toLowerCase()}`), n, detail: t('frame.imp.land.sources') })),
      ...(categories.length ? [{ where: t('frame.imp.where.categories'), n: categories.length, detail: t('frame.imp.land.folders') }] : []),
    ],
    history: [t('frame.imp.history.opmlOnly')],
    dupes: here.size,
    sample: sources.slice(0, 4).map((c) => ({ title: String(c.v.Name ?? ''), meta: t(`frame.section.${String(c.v.Section).toLowerCase()}`) })),
    build: async () => {
      // A source you follow already stays as it is: nothing about it changes.
      const keep = r.changes.filter((c) => !(c.k && here.has(c.k) && (c.t === 'Sources' || c.t === 'SourceTags')));
      const n = sources.length - here.size;
      return { changes: keep, what: t('frame.imp.what.sources', { n }) };
    },
  };
}

/** Bringing another app's tasks in: a project for each list (one there already is used), tags by name, subtasks under their task. @param {ReturnType<typeof readTaskExport>['tasks']} tasks */
export async function taskChanges(tasks) {
  const now = Date.now();
  const projects = /** @type {any[]} */ (await library.query('projects.list', { today: 0, archived: true }));
  const tags = /** @type {any[]} */ (await library.query('panel.tags'));
  /** @type {Map<string, string>} */ const projectKey = new Map(projects.map((p) => [p.name.toLowerCase(), p.key]));
  /** @type {Map<string, string>} */ const tagKey = new Map(tags.map((g) => [g.name.toLowerCase(), g.key]));
  /** @type {any[]} */ const changes = [];
  /** @type {string[]} */ const keys = [];
  let newProjects = 0;
  let newTags = 0;
  tasks.forEach((x, i) => {
    let pk = null;
    if (x.project) {
      pk = projectKey.get(x.project.toLowerCase()) ?? null;
      if (!pk) { const made = store.addProject({ name: x.project, now }); changes.push(...made.changes); pk = made.key; projectKey.set(x.project.toLowerCase(), pk); newProjects += 1; }
    }
    const made = store.addTask({ title: x.title, notes: x.notes ?? null, dueAt: x.dueAt ?? null, dueHasTime: x.dueHasTime, priority: x.priority ?? 0, estimateMinutes: x.estimate ?? null,
      projectKey: pk, parentKey: x.parent != null ? keys[x.parent] ?? null : null, status: x.done ? 'Done' : 'Open', now });
    keys[i] = made.key;
    changes.push(...made.changes);
    if (x.done) changes.push({ o: 'set', t: 'Tasks', k: made.key, v: { CompletedAt: /** @type {any} */ (x).doneAt ?? now } });
    if (x.repeat) changes.push(...store.editTask(made.key, { repeatRule: x.repeat }, now).filter((c) => c.t === 'Tasks'));
    for (const name of x.tags ?? []) {
      let g = tagKey.get(name.toLowerCase());
      if (!g) { const madeTag = store.addTag({ name, now }); changes.push(...madeTag.changes); g = madeTag.key; tagKey.set(name.toLowerCase(), g); newTags += 1; }
      changes.push(...store.tagTask(made.key, g, true, now));
    }
  });
  return { changes, tasks: tasks.length, projects: newProjects, tags: newTags };
}

/** Another app's tasks, brought in through the import ledger, so Recent imports can undo them. @param {ReturnType<typeof readTaskExport>['tasks']} tasks @param {string} app */
export async function importTasks(tasks, app = '') {
  const r = await taskChanges(tasks);
  await library.importRun({ app: app || t('frame.imp.app.tasks'), what: t('frame.imp.what.tasks', { n: r.tasks }), changes: r.changes });
  return r;
}

const TASK_APPS = /** @type {Record<string, string>} */ ({ todoist: 'Todoist', ticktick: 'TickTick', ics: '', seymour: 'Seymour', csv: '' });

/** @param {ReturnType<typeof readTaskExport>} found @returns {Plan} */
function tasksPlan(found) {
  const all = found.tasks;
  const open = all.filter((x) => !x.done);
  const done = all.filter((x) => x.done);
  const projects = new Set(all.map((x) => x.project).filter(Boolean));
  const tags = new Set(all.flatMap((x) => x.tags ?? []));
  const app = TASK_APPS[found.from ?? ''] || t(found.from === 'ics' ? 'frame.imp.app.ics' : 'frame.imp.app.tasks');
  const history = [];
  if (done.length) history.push(t('frame.imp.history.done'));
  if (all.some((x) => x.repeat)) history.push(t('frame.imp.history.repeats'));
  if (all.some((x) => x.parent != null)) history.push(t('frame.imp.history.subtasks'));
  return {
    reader: 'tasks', app, kind: t(`frame.imp.kind.tasks.${found.from}`),
    lands: [
      ...(projects.size ? [{ where: t('frame.imp.where.projects'), n: projects.size, detail: [...projects].slice(0, 4).join(', ') }] : []),
      { where: t('frame.imp.where.tasks'), n: open.length, detail: t('frame.imp.land.tasks') },
      ...(done.length ? [{ where: t('frame.imp.where.done'), n: done.length, detail: t('frame.imp.land.done'), option: 'done' }] : []),
      ...(tags.size ? [{ where: t('frame.imp.where.tags'), n: tags.size }] : []),
    ],
    history, dupes: 0,
    sample: all.slice(0, 4).map((x) => ({ title: x.title, meta: [x.project, x.done ? t('frame.imp.sample.done') : ''].filter(Boolean).join(' · ') })),
    build: async (off) => {
      const keep = off.done ? all.filter((x) => !x.done) : all;
      // Subtasks keep their parents: an index into the list as kept.
      const index = new Map(all.map((x, i) => [i, keep.indexOf(x)]));
      const tasks = keep.map((x) => ({ ...x, parent: x.parent != null ? (index.get(x.parent) ?? -1) >= 0 ? index.get(x.parent) : null : null }));
      const r = await taskChanges(tasks);
      return { changes: r.changes, what: t('frame.imp.what.tasks', { n: r.tasks }) };
    },
  };
}

const LINK_APPS = /** @type {Record<string, string>} */ ({ bookmarks: '', pocket: 'Pocket', instapaper: 'Instapaper', raindrop: 'Raindrop', omnivore: 'Omnivore', seymour: 'Seymour', csv: '' });

/** @param {NonNullable<ReturnType<typeof readSavedExport>>} found @returns {Promise<Plan>} */
async function linksPlan(found) {
  const r = await linksChanges(found.links);
  const tags = new Set(found.links.flatMap((l) => l.tags));
  const notes = found.links.filter((l) => l.note).length;
  const history = [t('frame.imp.history.savedAt')];
  if (notes) history.push(t('frame.imp.history.notes'));
  return {
    reader: 'links', app: LINK_APPS[found.app] || t(found.app === 'bookmarks' ? 'frame.imp.app.bookmarks' : 'frame.imp.app.links'), kind: t(`frame.imp.kind.links.${found.app}`),
    lands: [{ where: t('frame.imp.where.favorites'), n: r.added, detail: t('frame.imp.land.links') }, ...(tags.size ? [{ where: t('frame.imp.where.tags'), n: r.tags }] : [])],
    history, dupes: r.already,
    sample: found.links.slice(0, 4).map((l) => ({ title: l.title, meta: (() => { try { return new URL(l.url).hostname.replace(/^www\./, ''); } catch { return ''; } })() })),
    build: async () => {
      const again = await linksChanges(found.links); // as it is now: something may have come in meanwhile
      return { changes: again.changes, what: t('frame.imp.what.links', { n: again.added }) };
    },
  };
}

/**
 * Works out what a file is and what bringing it in would do. Null when no reader knows
 * it; a plan with choices when it's a plain table Seymour can read more than one way.
 * @param {File} file @returns {Promise<Plan | null>}
 */
export async function readAny(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (/\.seymour$/i.test(file.name) || String.fromCharCode(...head) === 'SEY1') {
    return { reader: 'backup', app: 'Seymour', kind: t('frame.imp.kind.backup'), lands: [], history: [], dupes: 0, sample: [], handoff: 'backup' };
  }
  const text = (await file.text()).replace(/^﻿/, '');
  const opml = await opmlPlan(text, file.name);
  if (opml) return opml;
  const watch = /\.(csv|json)$/i.test(file.name) ? readWatchHistory([{ name: file.name, text }]) : null;
  if (watch) return { reader: 'watch', app: t(`frame.imp.app.watch.${watch.app}`), kind: t('frame.imp.kind.watch'), lands: [], history: [], dupes: 0, sample: [], handoff: 'watch' };
  const links = readSavedExport(text);
  const tasks = readTaskExport(text, file.name);
  if (links && links.links.length && links.app !== 'csv') return linksPlan(links);
  if (tasks.from && tasks.from !== 'csv' && tasks.tasks.length) return tasksPlan(tasks);
  // A plain table: say what it holds, and its columns are read that way.
  /** @type {Record<string, Plan>} */ const as = {};
  if (tasks.from === 'csv' && tasks.tasks.length) as.tasks = tasksPlan(tasks);
  if (links && links.links.length) as.links = await linksPlan(links);
  const choices = /** @type {('tasks' | 'links')[]} */ (Object.keys(as));
  if (choices.length === 1 && !(links && tasks.from === 'csv')) return as[choices[0]];
  if (choices.length) return { reader: 'unknown', app: '', kind: t('frame.imp.kind.table', { rows: Math.max(tasks.tasks.length, links?.links.length ?? 0) }), lands: [], history: [], dupes: 0, sample: [], choices, as };
  return null;
}

/** Brings a plan in, with the parts left out as asked. @param {Plan} plan @param {Record<string, boolean>} off @param {string} file */
export async function bringIn(plan, off, file) {
  if (!plan.build) return null;
  const { changes, what } = await plan.build(off);
  const r = await library.importRun({ app: plan.app, what, file, changes });
  if (plan.reader === 'opml') checkDue({ all: true }).catch(() => {}); // the new sources' items, now
  return { ...r, what };
}

/** Undoes an import from Recent imports. @param {number} id */
export const undoImport = (id) => library.importUndo(id);
