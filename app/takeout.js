// Take it all out (R15 step 5; prototype round 7): everything in one zip, readable without
// Seymour. Each part comes from the export its own screen makes (your sources' OPML,
// Tasks' CSV and JSON, Notes' and the Journal's Markdown, Saved's bookmarks file, an
// event's calendar file), plus your history and a README that says what each file is.
// Downloaded episodes come along only when asked; sign-ins and passwords never do.

import { t } from '@core/catalog.js';
import { wordsFor } from './words.js';
import { tasksCsv, tasksJson, tasksMarkdown } from '@core/task-io.js';
import { notesMarkdown, bookmarksHtml } from '@core/saved-io.js';
import { journalFile, historyCsv, readmeHtml, safeName, uniqueNames } from '@core/takeout.js';
import { makeZip } from '@core/zip-write.js';
import { formatDate } from '@core/time.js';
import { library } from './library.js';
import { calendarFile } from './calendar-export.js';
import { momentPath } from './notes.jsx';
import { linksOf, linkPath } from './journal.js';

const CACHE = 'seymour-offline';
const EXT = /** @type {Record<string, string>} */ ({ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/wav': 'wav' });

/**
 * The zip, made: each part, then the README. onStep says which part is being gathered.
 * @param {{ media: boolean, onStep?: (what: string) => void }} o
 * @returns {Promise<{ blob: Blob, name: string }>}
 */
export async function takeAllOut({ media, onStep = () => {} }) {
  await wordsFor('takeout');
  const now = Date.now();
  const origin = location.origin;
  /** @type {import('@core/zip-write.js').ZipEntry[]} */ const files = [];
  const unique = uniqueNames();
  const add = (/** @type {string} */ name, /** @type {string | Blob} */ data, store = false) => files.push({ name: unique(name), data, store, modified: now });
  /** @type {{ file: string, what: string, n?: string, opens: string }[]} */ const parts = [];
  const part = (/** @type {string} */ file, /** @type {string} */ key, /** @type {number | null} */ n) =>
    parts.push({ file, what: t(`frame.out.part.${key}`), n: n == null ? undefined : t('frame.out.count', { n }), opens: t(`frame.out.opens.${key}`) });

  onStep(t('frame.out.step.sources'));
  const opml = String(await library.call('opmlExport'));
  add('sources.opml', opml);
  part('sources.opml', 'sources', (opml.match(/xmlUrl=/g) ?? []).length);

  onStep(t('frame.out.step.notes'));
  const notes = /** @type {any[]} */ (await library.query('notes.list', { limit: 1_000_000 }));
  /** @type {Map<string, any[]>} */ const byThing = new Map();
  for (const m of notes) { const k = m.itemKey ?? m.sourceKey ?? m.key; byThing.set(k, [...(byThing.get(k) ?? []), m]); }
  for (const list of byThing.values()) {
    const first = list[0];
    add(`notes/${safeName(first.itemTitle ?? first.sourceName ?? '', t('frame.out.untitled'))}.md`, notesMarkdown(list.map((m) => ({ ...m, link: new URL(momentPath(m), origin).href }))));
  }
  if (notes.length) part('notes/', 'notes', notes.length);

  onStep(t('frame.out.step.journal'));
  const entries = /** @type {any[]} */ (await library.query('journal.export', {}));
  for (const e of entries) {
    const f = journalFile({ title: e.title, date: e.date, status: e.status, body: e.body ?? '', tags: JSON.parse(e.tags ?? '[]'),
      links: linksOf(e.links).map((l) => ({ name: l.name, url: new URL(linkPath(l), origin).href })) });
    add(f.name, f.text);
  }
  if (entries.length) part('journal/', 'journal', entries.length);

  onStep(t('frame.out.step.tasks'));
  const tasks = /** @type {any[]} */ (await library.query('tasks.export', { done: true }));
  if (tasks.length) {
    add('tasks.csv', tasksCsv(tasks));
    add('tasks.json', tasksJson(tasks));
    part('tasks.csv', 'tasksCsv', tasks.length);
    part('tasks.json', 'tasksJson', null);
    /** @type {Map<string, any[]>} */ const byProject = new Map();
    for (const r of tasks) if (r.project) byProject.set(r.project, [...(byProject.get(r.project) ?? []), r]);
    const keys = new Set(tasks.map((r) => r.key));
    for (const [name, rows] of byProject) {
      // A subtask goes with its task, even when it isn't in the project itself.
      const inIt = new Set(rows.map((r) => r.key));
      const subs = tasks.filter((r) => r.parentKey && inIt.has(r.parentKey) && !inIt.has(r.key) && keys.has(r.parentKey));
      add(`projects/${safeName(name)}.md`, tasksMarkdown([...rows, ...subs], name));
    }
    if (byProject.size) part('projects/', 'projects', byProject.size);
  }

  onStep(t('frame.out.step.events'));
  const events = /** @type {any[]} */ (await library.query('takeout.events'));
  if (events.length) {
    add('events.ics', calendarFile(events, now));
    part('events.ics', 'events', new Set(events.map((e) => e.key)).size);
  }

  onStep(t('frame.out.step.favorites'));
  const favorites = /** @type {any[]} */ (await library.query('saved.all', {}));
  if (favorites.length) {
    add('favorites.html', bookmarksHtml(favorites, t('frame.out.favoritesTitle')));
    part('favorites.html', 'favorites', favorites.length);
  }

  onStep(t('frame.out.step.history'));
  const history = /** @type {any[]} */ (await library.query('takeout.history'));
  if (history.length) {
    add('history.csv', historyCsv(history, (s) => t(`frame.section.${String(s).toLowerCase()}`)));
    part('history.csv', 'history', history.length);
  }

  if (media && typeof caches !== 'undefined') {
    onStep(t('frame.out.step.media'));
    const audio = /** @type {any[]} */ (await library.query('takeout.audio'));
    const cache = await caches.open(CACHE);
    let n = 0;
    for (const a of audio) {
      const r = await cache.match(a.path);
      if (!r) continue;
      const blob = await r.blob();
      const ext = EXT[String(a.type ?? blob.type).split(';')[0]] ?? 'mp3';
      add(`downloads/${safeName(a.show ?? '', t('frame.out.untitled'))}/${safeName(a.title)}.${ext}`, blob, true);
      n += 1;
    }
    if (n) part('downloads/', 'media', n);
  }

  const day = new Date(now).toISOString().slice(0, 10);
  const readme = readmeHtml({ title: t('frame.out.readme.title'), lead: t('frame.out.readme.lead'), made: t('frame.out.readme.made', { when: formatDate({ dateStyle: 'long', timeStyle: 'short' }, new Date(now)) }),
    columns: [t('frame.out.readme.file'), t('frame.out.readme.what'), t('frame.out.readme.opens')], parts, foot: [t('frame.out.never'), t('frame.out.readme.backup')] });
  files.unshift({ name: 'README.html', data: readme, modified: now });
  onStep(t('frame.out.step.zip'));
  return { blob: await makeZip(files, { now }), name: `Seymour everything ${day}.zip` };
}
