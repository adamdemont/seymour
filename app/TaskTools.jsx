// The rest of Tasks (modules/projects-tasks.md, 5.4 and 5.6; R8 step 4): Focus (one task at
// a time: the most pressing first), Timeline (tasks from their start to their due date,
// week by week), Today planning (pick what today holds and see the time it adds up to),
// Weekly review, and Export and Import.

import { useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { tasksCsv, tasksJson, tasksMarkdown, tasksIcs, readTaskExport } from '@core/task-io.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { useMenuDismiss } from './ui.jsx';
import { download } from './reading.js';
import { days, dueWords, minutesWords, toggleDone, isDone, taskPath } from './tasks.js';

const DAY = 86_400_000;

/** Focus: the most pressing open task, not blocked; Done, Skip. @param {{ rows: any[] }} props */
export function FocusView({ rows }) {
  const at = days();
  const [skipped, setSkipped] = useState(/** @type {string[]} */ ([]));
  const ready = rows.filter((x) => !isDone(x) && !x.blocked && !skipped.includes(x.key))
    .sort((a, b) => (a.dueAt ?? 9e15) - (b.dueAt ?? 9e15) || b.priority - a.priority);
  const x = ready[0];
  if (!x) {
    return (
      <div class="fr-empty">
        <h2 class="fr-empty__title">{t('frame.tasks.focus.none')}</h2>
        {skipped.length > 0 && <button type="button" class="fr-btn" onClick={() => setSkipped([])}>{t('frame.tasks.focus.again')}</button>}
      </div>
    );
  }
  return (
    <section class="fr-focus" aria-labelledby="fr-focus-title">
      <p class="fr-hint">{t('frame.tasks.focus.left', { n: ready.length })}</p>
      <h2 class="fr-focus__title" id="fr-focus-title"><a class="fr-plain" href={href(taskPath(x.key))}>{x.title}</a></h2>
      <p class="fr-reader__byline">{[dueWords(x, at), x.project, minutesWords(x.estimate), x.priority ? t(`frame.tasks.priority.${x.priority}`) : ''].filter(Boolean).map((w) => <span key={w}>{w}</span>)}</p>
      <div class="fr-toolbar">
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => toggleDone(x)}><Icon name="check" />{t('frame.tasks.completeButton')}</button>
        <button type="button" class="fr-btn" onClick={() => setSkipped([...skipped, x.key])}>{t('frame.tasks.focus.skip')}</button>
      </div>
    </section>
  );
}

/** Timeline: each dated task as a bar from its start (or the day it was made) to its due date, four weeks at a time. @param {{ rows: any[] }} props */
export function TimelineView({ rows }) {
  const at = days();
  const [from, setFrom] = useState(at.today);
  const span = 28;
  const to = from + span * DAY;
  const inRange = (/** @type {any} */ x) => x.dueAt != null && x.dueAt >= from && to > (x.startAt ?? x.dueAt);
  const shown = rows.filter(inRange).sort((a, b) => a.dueAt - b.dueAt);
  const pct = (/** @type {number} */ ms) => Math.min(100, Math.max(0, ((ms - from) / (span * DAY)) * 100));
  return (
    <section class="fr-timeline" aria-labelledby="fr-timeline-title">
      <div class="fr-toolbar fr-cal__head">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setFrom(from - 7 * DAY)}><Icon name="prev" />{t('frame.events.previous')}</button>
        <h2 class="fr-cal__title" id="fr-timeline-title">{t('frame.tasks.timeline.range', { from: formatDate({ month: 'short', day: 'numeric' }, new Date(from)), to: formatDate({ month: 'short', day: 'numeric' }, new Date(to - DAY)) })}</h2>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setFrom(at.today)}>{t('frame.events.today')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setFrom(from + 7 * DAY)}>{t('frame.events.next')}<Icon name="next" /></button>
      </div>
      <div class="fr-timeline__weeks" aria-hidden="true">{[0, 1, 2, 3].map((w) => <span key={w}>{formatDate({ month: 'short', day: 'numeric' }, new Date(from + w * 7 * DAY))}</span>)}</div>
      {shown.length ? (
        <ul class="fr-timeline__rows">
          {shown.map((x) => {
            const start = Math.max(from, x.startAt ?? Math.min(x.dueAt, Math.max(from, x.createdAt)));
            const left = pct(start);
            const width = Math.max(1.5, pct(x.dueAt + DAY) - left);
            return (
              <li key={x.key} class="fr-timeline__row">
                <a class="fr-timeline__name" href={href(taskPath(x.key))}>{x.title}</a>
                <span class="fr-timeline__track"><i class={x.dueAt < at.today ? 'is-late' : ''} style={{ marginInlineStart: `${left}%`, width: `${width}%` }} title={dueWords(x, at)} /></span>
                <span class="sy-visually-hidden">{dueWords(x, at)}</span>
              </li>
            );
          })}
        </ul>
      ) : <p class="fr-hint">{t('frame.tasks.timeline.none')}</p>}
    </section>
  );
}

/** Today planning (5.4.3): today's tasks and the time they add up to; pull in others for today. @param {{ rows: any[] }} props */
export function TodayPlan({ rows }) {
  const at = days();
  const [open, setOpen] = useState(false);
  const notToday = (/** @type {any} */ x) => !x.someday && (x.dueAt == null || x.dueAt >= at.tomorrow);
  const others = /** @type {any[]} */ (useQuery('tasks.list', { ...at, list: 'open', limit: 200 }).result.value ?? []).filter(notToday);
  const planned = rows.reduce((n, x) => n + (x.estimate ?? 0), 0);
  return (
    <section class="fr-today-plan" aria-labelledby="fr-today-plan">
      <p class="fr-hint" id="fr-today-plan">
        {planned ? t('frame.tasks.plan.planned', { time: minutesWords(planned), n: rows.length }) : t('frame.tasks.plan.count', { n: rows.length })}
        <button type="button" class="fr-link fr-budget__off" aria-expanded={open} onClick={() => setOpen(!open)}>{t('frame.tasks.plan.add')}</button>
      </p>
      {open && (others.length ? (
        <ul class="fr-rows" aria-label={t('frame.tasks.plan.label')}>
          {others.slice(0, 30).map((x) => (
            <li key={x.key} class="fr-rows__row">
              <div class="fr-rows__body"><p class="fr-rows__title">{x.title}</p><p class="fr-rows__meta">{[dueWords(x, at), minutesWords(x.estimate)].filter(Boolean).join(' · ')}</p></div>
              <button type="button" class="fr-btn" onClick={() => library.change(store.editTask(x.key, { dueAt: at.today + (x.dueHasTime && x.dueAt ? x.dueAt - new Date(x.dueAt).setHours(0, 0, 0, 0) : 0), someday: false }))}>{t('frame.tasks.plan.today')}</button>
            </li>
          ))}
        </ul>
      ) : <p class="fr-hint">{t('frame.tasks.plan.nothing')}</p>)}
    </section>
  );
}

/** Weekly review (5.4.4): stale tasks, projects with nothing next, what's waiting. */
function WeeklyReview() {
  // Two weeks ago, to the hour, so the question asked stays the same while it's open.
  const before = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 14 * DAY;
  const rows = /** @type {any[]} */ (useQuery('tasks.review', { before }).result.value ?? []);
  const part = (/** @type {string} */ kind, /** @type {string} */ path) => {
    const list = rows.filter((r) => r.kind === kind);
    return (
      <section aria-labelledby={`fr-review-${kind}`}>
        <h3 class="fr-label" id={`fr-review-${kind}`}>{t(`frame.tasks.review.${kind}`, { n: list.length })}</h3>
        {list.length ? <ul class="fr-task-links">{list.map((r) => <li key={r.key}><a class="fr-link" href={href(`${path}/${encodeURIComponent(r.key)}`)}>{r.title}</a></li>)}</ul>
          : <p class="fr-hint">{t('frame.tasks.review.clear')}</p>}
      </section>
    );
  };
  return (
    <section class="fr-setcard" aria-labelledby="fr-review">
      <h2 class="fr-setcard__title" id="fr-review">{t('frame.tasks.review.title')}</h2>
      {part('stale', '/tasks')}
      {part('idle', '/projects')}
      {part('waiting', '/tasks')}
    </section>
  );
}

/**
 * Bringing another app's tasks in: a project for each list named (one there already is
 * used), tags by name, subtasks under their task.
 * @param {ReturnType<typeof readTaskExport>['tasks']} tasks
 */
async function importTasks(tasks) {
  const now = Date.now();
  const projects = /** @type {any[]} */ (await library.query('projects.list', { today: 0, archived: true }));
  const tags = /** @type {any[]} */ (await library.query('panel.tags'));
  /** @type {Map<string, string>} */ const projectKey = new Map(projects.map((p) => [p.name.toLowerCase(), p.key]));
  /** @type {Map<string, string>} */ const tagKey = new Map(tags.map((g) => [g.name.toLowerCase(), g.key]));
  /** @type {any[]} */ const changes = [];
  /** @type {string[]} */ const keys = [];
  tasks.forEach((x, i) => {
    let pk = null;
    if (x.project) {
      pk = projectKey.get(x.project.toLowerCase()) ?? null;
      if (!pk) { const made = store.addProject({ name: x.project, now }); changes.push(...made.changes); pk = made.key; projectKey.set(x.project.toLowerCase(), pk); }
    }
    const made = store.addTask({ title: x.title, notes: x.notes ?? null, dueAt: x.dueAt ?? null, dueHasTime: x.dueHasTime, priority: x.priority ?? 0, estimateMinutes: x.estimate ?? null,
      projectKey: pk, parentKey: x.parent != null ? keys[x.parent] ?? null : null, status: x.done ? 'Done' : 'Open', now });
    keys[i] = made.key;
    changes.push(...made.changes);
    if (x.done) changes.push({ o: 'set', t: 'Tasks', k: made.key, v: { CompletedAt: now } });
    if (x.repeat) changes.push(...store.editTask(made.key, { repeatRule: x.repeat }, now).filter((c) => c.t === 'Tasks'));
    for (const name of x.tags ?? []) {
      let g = tagKey.get(name.toLowerCase());
      if (!g) { const madeTag = store.addTag({ name, now }); changes.push(...madeTag.changes); g = madeTag.key; tagKey.set(name.toLowerCase(), g); }
      changes.push(...store.tagTask(made.key, g, true, now));
    }
  });
  for (let i = 0; i < changes.length; i += 500) await library.change(changes.slice(i, i + 500));
  return tasks.length;
}

/** More: Export, Import, Weekly review (shown at once on the review's day). @param {{ review?: boolean }} props */
export function TasksMore({ review: reviewDay = false }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const [review, setReview] = useState(reviewDay);
  const [found, setFound] = useState(/** @type {{ from: string, tasks: any[], name: string } | null} */ (null));
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  const exportAs = async (/** @type {'csv' | 'json' | 'md' | 'ics'} */ kind) => {
    const rows = /** @type {any[]} */ (await library.query('tasks.export', { done: true }));
    const day = new Date().toISOString().slice(0, 10);
    if (kind === 'csv') download(`seymour-tasks-${day}.csv`, tasksCsv(rows), 'text/csv');
    if (kind === 'json') download(`seymour-tasks-${day}.json`, tasksJson(rows), 'application/json');
    if (kind === 'md') download(`seymour-tasks-${day}.md`, tasksMarkdown(rows, t('frame.section.tasks')), 'text/markdown');
    if (kind === 'ics') download(`seymour-tasks-${day}.ics`, tasksIcs(rows), 'text/calendar');
    if (ref.current) ref.current.open = false;
  };
  const read = async (/** @type {File} */ file) => {
    setProblem(null);
    const r = readTaskExport(await file.text(), file.name);
    if (!r.from || !r.tasks.length) { setFound(null); setProblem(t('frame.tasks.io.unknown')); return; }
    setFound({ from: r.from, tasks: r.tasks, name: file.name });
  };
  return (
    <>
      <details class="fr-menu" ref={ref}>
        <summary class="fr-btn fr-btn--quiet"><Icon name="more" />{t('frame.tasks.more')}</summary>
        <div class="fr-menu__body">
          <p class="fr-menu__head">{t('frame.tasks.io.export')}</p>
          {(/** @type {const} */ (['csv', 'json', 'md', 'ics'])).map((k) => <button key={k} type="button" class="fr-menu__item" onClick={() => exportAs(k)}>{t(`frame.tasks.io.as.${k}`)}</button>)}
          <label class="fr-menu__item">{t('frame.tasks.io.import')}
            <input type="file" class="sy-visually-hidden" accept=".csv,.json,.ics,text/csv,application/json,text/calendar"
              onChange={(e) => { const f = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0]; if (f) { read(f); if (ref.current) ref.current.open = false; } }} />
          </label>
          <button type="button" class="fr-menu__item" aria-pressed={review} onClick={() => { setReview(!review); if (ref.current) ref.current.open = false; }}>{t('frame.tasks.review.title')}</button>
        </div>
      </details>
      {problem && <p class="fr-error" role="alert">{problem}</p>}
      {found && (
        <section class="fr-setcard fr-task-import" aria-labelledby="fr-task-import">
          <h2 class="fr-setcard__title" id="fr-task-import">{t('frame.tasks.io.found', { n: found.tasks.length, from: t(`frame.tasks.io.from.${found.from}`), name: found.name })}</h2>
          <ul class="fr-task-links">{found.tasks.slice(0, 8).map((x, i) => <li key={i}>{x.title}{x.project ? <span class="fr-hint">{` · ${x.project}`}</span> : null}</li>)}</ul>
          {found.tasks.length > 8 && <p class="fr-hint">{t('frame.tasks.io.andMore', { n: found.tasks.length - 8 })}</p>}
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={async () => { const n = await importTasks(found.tasks); setFound(null); say(t('frame.tasks.io.imported', { n })); }}>{t('frame.tasks.io.importN', { n: found.tasks.length })}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setFound(null)}>{t('frame.post.cancel')}</button>
          </div>
        </section>
      )}
      {review && <WeeklyReview />}
    </>
  );
}
