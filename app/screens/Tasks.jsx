// Tasks (/tasks; modules/projects-tasks.md, Tasks; prototype round 2; R8 step 1): your
// to-dos, open first and soonest due. A table (on a computer) and a list grouped by when
// they're due (the phone's default); the smart lists as chips with their counts; search,
// project, tag and priority. Checking one off completes it, with Undo. A task's page holds
// the rest (Task.jsx).

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, num } from '@core/catalog.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead, orderedCols, shownWith } from '../col-menu.js';
import { href, route } from '../router.js';
import { taskListNow } from '../hub-tabs.jsx';
import { ScreenHead, Empty, useMenuDismiss, SearchEverything } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { TaskStats, taskStatsOpen } from '../TaskStats.jsx';
import { TimerPill } from '../TaskTimer.jsx';
import { useFromSaved } from '../favorites.jsx';
import { days, dueGroup, dueWords, minutesWords, toggleDone, isDone, taskPath, defaultReminders, toTodayChanges, moveEarlierToToday, oldToSomeday, DUE_GROUPS } from '../tasks.js';
import { parseQuick } from '@core/quick-add.js';
import { myCurrency, money, AddTrial, BillTotals } from '../TaskAmount.jsx';
import { Habits } from '../Habit.jsx';
import { AddExpiring } from '../Expiring.jsx';
import { repeatSentence } from '@core/task-repeat.js';
import { TaskBoard, TaskCalendar } from '../TaskBoard.jsx';
import { FocusView, TimelineView, TodayPlan, TasksMore } from '../TaskTools.jsx';
import { addForm, openTaskForm } from '../AddForms.jsx';
import { Filters, changedFilters, phone } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';
import { HeadMore } from '../HeadMore.jsx';
import { topOfSection } from '../modules/registry.js';

/** @typedef {import('@core/quick-add.js').Quick} Quick */

const MORE = 300;
const VIEWS = ['table', 'list', 'board', 'calendar', 'timeline', 'focus'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', list: 'rows', board: 'cards', calendar: 'events', timeline: 'stats', focus: 'eye' });
export const LISTS = ['open', 'today', 'overdue', 'upcoming', 'anytime', 'someday', 'waiting', 'doing', 'fromposts', 'modules', 'favorites', 'bills', 'habits', 'done'];
/** The table's columns after Task, and the sort each header gives (null: none). */
const COLUMNS = /** @type {[string, string | null][]} */ ([
  ['due', 'due'], ['project', 'project'], ['priority', 'priority'], ['status', 'status'], ['start', 'start'], ['estimate', 'estimate'],
  ['tags', null], ['from', null], ['created', 'created'], ['completed', 'completed'],
]);
const START = { list: 'open', project: '', tag: '', priority: '', q: '', sort: 'due', asc: /** @type {boolean | undefined} */ (undefined), limit: MORE };
const filters = signal(START);
export const setTaskFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;

/** Priority as marks: "!!!" for high. @param {{ p: number }} props */
export function PriorityMark({ p }) {
  if (!p) return null;
  return <span class={`fr-prio fr-prio--${p}`} title={t(`frame.tasks.priority.${p}`)}>{'!'.repeat(Math.min(p, 3))}<span class="sy-visually-hidden">{t(`frame.tasks.priority.${p}`)}</span></span>;
}

/** What's beside a task's title: what it costs (5.3.4), a habit's times a week (5.3.6), its checklist done of all, favorite, blocked. @param {{ x: any }} props */
function TitleMarks({ x }) {
  return (
    <>
      {x.amount != null && x.currency ? <span class="fr-chip fr-chip--static fr-task__amount">{money(x.amount, x.currency)}</span> : null}
      {x.perWeek != null ? <span class="fr-chip fr-chip--static">{t('frame.tasks.habitChip', { n: x.perWeek })}</span> : null}
      {Boolean(x.subs) && <span class="fr-hint fr-num">{` ${x.subsDone}/${x.subs}`}</span>}
      {Boolean(x.favorite) && <span class="fr-task__fav" title={t('frame.reader.favorite')}><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.reader.favorite')}</span></span>}
      {Boolean(x.blocked) && <span class="fr-badge">{t('frame.tasks.blocked')}</span>}
    </>
  );
}

/** The check that completes a task. @param {{ x: any }} props */
export function DoneBox({ x }) {
  return (
    <input type="checkbox" class="fr-task__check" checked={isDone(x)} aria-label={t(isDone(x) ? 'frame.tasks.reopen' : 'frame.tasks.complete', { title: x.title })}
      onChange={() => toggleDone(x)} />
  );
}

/** @param {{ rows: any[], at: ReturnType<typeof days> }} props */
function TaskTable({ rows, at }) {
  const f = filters.value;
  const cols = /** @type {string[]} */ (pref('tasks.columns'));
  const shown = orderedCols(cols, COLUMNS);
  const ascNow = f.asc ?? ['due', 'title', 'project', 'start'].includes(f.sort);
  /** @param {string} sort */
  const sorting = (sort) => ({ asc: f.sort === sort ? ascNow : null, set: (/** @type {boolean} */ asc) => setTaskFilters({ sort, asc }) });
  const sortButton = (/** @type {string} */ sort, /** @type {string} */ words) => (
    <button type="button" class="fr-sort" onClick={() => setTaskFilters(f.sort === sort ? { asc: !ascNow } : { sort, asc: undefined })}>
      {words}{f.sort === sort && <Icon name={ascNow ? 'up' : 'down'} />}
    </button>
  );
  /** @param {any} x @param {string} id */
  const cell = (x, id) => {
    const late = !isDone(x) && x.dueAt != null && x.dueAt < at.today;
    switch (id) {
      case 'due': return <td class={`fr-num ${late ? 'fr-warn-text' : ''}`}>{dueWords(x, at)}</td>;
      case 'project': return <td>{x.project ? <><span class="fr-swatch" style={x.projectColor ? { background: x.projectColor } : undefined} />{x.project}</> : ''}</td>;
      case 'priority': return <td>{x.priority ? t(`frame.tasks.priority.${x.priority}`) : ''}</td>;
      case 'status': return <td class="fr-muted">{t(`frame.tasks.status.${x.status}`)}{x.status === 'Waiting' && x.waitingOn ? ` · ${x.waitingOn}` : ''}</td>;
      case 'start': return <td class="fr-num fr-muted">{x.startAt ? dueWords({ dueAt: x.startAt }, at) : ''}</td>;
      case 'estimate': return <td class="fr-num">{minutesWords(x.estimate)}</td>;
      case 'tags': return <td class="fr-muted">{x.tags ?? ''}</td>;
      case 'from': return <td class="fr-muted">{x.fromKey ? <a class="fr-link fr-plain" href={href(`/${x.fromSection}/item/${encodeURIComponent(x.fromKey)}`)}>{x.fromTitle}</a> : ''}</td>;
      case 'created': return <td class="fr-num fr-muted">{dueWords({ dueAt: x.createdAt }, at)}</td>;
      case 'completed': return <td class="fr-num fr-muted">{x.completedAt ? dueWords({ dueAt: x.completedAt }, at) : ''}</td>;
      default: return <td />;
    }
  };
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-tasks-table">
        <caption class="sy-visually-hidden">{t('frame.section.tasks')}</caption>
        <thead>
          <tr>
            <th scope="col" class="fr-task__checkcol"><span class="sy-visually-hidden">{t('frame.tasks.done')}</span></th>
            <th scope="col" aria-sort={f.sort === 'title' ? (ascNow ? 'ascending' : 'descending') : undefined} {...colHead({ id: 'title', sort: sorting('title') })}>{sortButton('title', t('frame.tasks.col.task'))}</th>
            {shown.map(([id, sort]) => (
              <th key={id} scope="col" aria-sort={sort && f.sort === sort ? (ascNow ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, prefKey: 'tasks.columns', sort: sort ? sorting(sort) : undefined })}>
                {sort ? sortButton(sort, t(`frame.tasks.col.${id}`)) : t(`frame.tasks.col.${id}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.key} class={`${isDone(x) ? 'is-done' : ''} ${x.blocked ? 'is-blocked' : ''}`}>
              <td class="fr-task__checkcol"><DoneBox x={x} /></td>
              <th scope="row" class="fr-table__title"><PriorityMark p={x.priority} /><a href={href(taskPath(x.key))}>{x.title}</a><TitleMarks x={x} /></th>
              {shown.map(([id]) => <Cell key={id}>{cell(x, id)}</Cell>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Renders its one child as it is (a keyed wrapper for a table cell). @param {{ children: any }} props */
function Cell({ children }) { return children; }

/** The list: grouped by when they're due, each row its check, title and what's known of it. @param {{ rows: any[], at: ReturnType<typeof days> }} props */
function TaskList({ rows, at }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  const byDue = filters.value.sort === 'due' && filters.value.list !== 'done';
  for (const x of rows) {
    const g = byDue ? dueGroup(x, at) : 'all';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)?.push(x);
  }
  const order = byDue ? DUE_GROUPS.filter((g) => groups.has(g)) : ['all'];
  // Sorted by when they're due, only the last group shown can run on past Show more: its count says so with a +
  // (found November 23: "Overdue 300" with 321 overdue).
  const cut = (rows[0]?.shown ?? 0) > rows.length ? order.at(-1) : null;
  const countOf = (/** @type {string} */ g) => { const n = (groups.get(g) ?? []).length; return g === cut ? `${n}+` : String(n); };
  return (
    <div class="fr-task-list">
      {order.map((g) => (
        <section key={g} aria-labelledby={`fr-tasks-${g}`}>
          {byDue && <h2 class="fr-label" id={`fr-tasks-${g}`}>{t(`frame.tasks.group.${g}`)} <span class="fr-muted fr-num">{countOf(g)}</span></h2>}
          <ul class="fr-rows" aria-labelledby={byDue ? `fr-tasks-${g}` : undefined} aria-label={byDue ? undefined : t('frame.section.tasks')}>
            {(groups.get(g) ?? []).map((x) => {
              const late = !isDone(x) && x.dueAt != null && x.dueAt < at.today;
              const meta = [dueWords(x, at), x.project, minutesWords(x.estimate), x.status === 'Waiting' ? t('frame.tasks.waitingOn', { on: x.waitingOn ?? '' }) : x.status === 'Doing' ? t('frame.tasks.status.Doing') : '',
                x.tags ? x.tags.split(', ').map((/** @type {string} */ n) => `#${n}`).join(' ') : ''].filter(Boolean);
              return (
                <li key={x.key} class={`fr-rows__row fr-task ${isDone(x) ? 'is-done' : ''} ${x.blocked ? 'is-blocked' : ''}`}>
                  <DoneBox x={x} />
                  <div class="fr-rows__body">
                    <p class="fr-rows__title"><PriorityMark p={x.priority} /><a href={href(taskPath(x.key))}>{x.title}</a><TitleMarks x={x} /></p>
                    {Boolean(meta.length) && <p class={`fr-rows__meta ${late ? 'is-late' : ''}`}>{meta.join(' · ')}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ColumnsMenu() {
  const cols = /** @type {string[]} */ (pref('tasks.columns'));
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('tasks.columns', on ? shownWith(cols, id, COLUMNS.map(([c]) => c)) : cols.filter((c) => c !== id));
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  return (
    <details class="fr-menu" ref={ref} data-columns-menu>
      <summary class="fr-btn fr-btn--quiet"><Icon name="columns" />{t('frame.articles.columns')}</summary>
      <fieldset class="fr-menu__body">
        <legend class="sy-visually-hidden">{t('frame.articles.columns')}</legend>
        {COLUMNS.map(([id]) => (
          <label key={id} class="fr-menu__item">
            <input type="checkbox" checked={cols.includes(id)} onChange={(e) => flip(id, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            {t(`frame.tasks.col.${id}`)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

/**
 * Quick add (5.2.2): a task in plain words, each part found shown as a chip before Enter.
 * It lands in the list you're looking at: Today makes it due today, a tag or project
 * chosen goes with it. A project named that isn't there yet is made.
 * @param {{ at: ReturnType<typeof days> }} props
 */
function NewTask({ at }) {
  const [text, setText] = useState('');
  const projects = /** @type {any[]} */ (useQuery('tasks.projects').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const f = filters.value;
  const ws = Number(pref('tasks.weekStart')) || 0;
  const cur = myCurrency();
  const q = text.trim() ? parseQuick(text, Date.now(), { weekStart: ws || 1, currency: cur }) : null;
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!q?.title) return;
    const now = Date.now();
    /** @type {any[]} */ const changes = [];
    let projectKey = f.project || null;
    if (q.project) {
      const known = projects.find((p) => p.name.toLowerCase() === q.project?.toLowerCase());
      if (known) projectKey = known.key;
      else { const made = store.addProject({ name: q.project, now }); changes.push(...made.changes); projectKey = made.key; }
    }
    const dueAt = q.dueAt ?? (f.list === 'today' && !q.someday ? at.today : null);
    const a = store.addTask({ title: q.title, now, dueAt, dueHasTime: q.dueHasTime, someday: q.someday || f.list === 'someday', priority: q.priority, estimateMinutes: q.estimate,
      status: f.list === 'doing' ? 'Doing' : 'Open', projectKey });
    changes.push(...a.changes);
    if (q.repeat) changes.push(...store.editTask(a.key, { repeatRule: q.repeat }, now).filter((c) => c.t === 'Tasks'));
    if (q.amount) changes.push(...store.taskAmount(a.key, q.amount, false, now));
    if (dueAt != null && defaultReminders()) changes.push(...store.editTask(a.key, { reminders: defaultReminders() }, now));
    const tagKeys = new Set(f.tag ? [f.tag] : []);
    for (const name of q.tags) {
      const known = tags.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (known) tagKeys.add(known.key);
      else { const made = store.addTag({ name, now }); changes.push(...made.changes); tagKeys.add(made.key); }
    }
    for (const k of tagKeys) changes.push(...store.tagTask(a.key, k, true, now));
    if (f.list === 'favorites') changes.push(...store.favoriteTask(a.key, true, now));
    await library.change(changes);
    setText('');
  };
  const addLines = async (/** @type {string[]} */ lines) => {
    const now = Date.now();
    /** @type {any[]} */ const changes = [];
    for (const line of lines) {
      const p = parseQuick(line, now, { weekStart: ws || 1, currency: cur });
      if (!p.title) continue;
      const a = store.addTask({ title: p.title, now, dueAt: p.dueAt, dueHasTime: p.dueHasTime, someday: p.someday, priority: p.priority, estimateMinutes: p.estimate, projectKey: f.project || null });
      changes.push(...a.changes, ...(p.repeat ? store.editTask(a.key, { repeatRule: p.repeat }, now).filter((c) => c.t === 'Tasks') : []), ...(p.amount ? store.taskAmount(a.key, p.amount, false, now) : []),
        ...(p.dueAt != null && defaultReminders() ? store.editTask(a.key, { reminders: defaultReminders() }, now) : []));
    }
    await library.change(changes);
    say(t('frame.tasks.pasted', { n: lines.length }));
  };
  /** A found part, in words. @param {Quick['found'][number]} part */
  const chip = (part) => {
    if (!q) return '';
    if (part.kind === 'due') return q.dueAt != null ? dueWords(q, at) : part.text;
    if (part.kind === 'repeat') return q.repeat ? repeatSentence(q.repeat) : part.text;
    if (part.kind === 'priority') return t(`frame.tasks.priority.${q.priority}`);
    if (part.kind === 'estimate') return minutesWords(q.estimate);
    if (part.kind === 'someday') return t('frame.tasks.someday');
    if (part.kind === 'amount') return q.amount ? money(q.amount.minor, q.amount.currency) : part.text;
    return part.text;
  };
  return (
    <form class="fr-task-new" onSubmit={add}>
      <div class="fr-addform">
        <Icon name="plus" />
        <input class="fr-input" type="text" value={text} placeholder={t('frame.tasks.newPlaceholder')} aria-label={t('frame.tasks.new')} autoComplete="off"
          aria-describedby="fr-task-new-found" onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
          onPaste={(e) => {
            // Lines pasted in at once: a task each (5.2.5).
            const lines = (e.clipboardData?.getData('text') ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim()).filter(Boolean);
            if (lines.length < 2) return;
            e.preventDefault();
            addLines(lines);
          }} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!q?.title}>{t('frame.tasks.add')}</button>
        <button type="button" class="fr-btn" disabled={!q?.title} onClick={() => { if (q) { openTaskForm(q); setText(''); } }}>{t('frame.form.details')}</button>
      </div>
      <p class="fr-task-new__found" id="fr-task-new-found" aria-live="polite">
        {q && q.found.length > 0 && q.found.map((part, i) => <span key={i} class={`fr-chip fr-chip--small fr-chip--${part.kind}`}>{chip(part)}</span>)}
        {q && q.found.length > 0 && <span class="sy-visually-hidden">{t('frame.tasks.foundTitle', { title: q.title })}</span>}
      </p>
    </form>
  );
}

function viewNow() {
  const v = pref('tasks.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'list' : 'table';
}

export function TasksScreen() {
  useFromSaved((v) => { if (v.favorites) setTaskFilters({ list: 'favorites' }); });
  // A link can open a list: /tasks?list=habits.
  const asked = route.value.query?.get('list') ?? '';
  useEffect(() => { if (LISTS.includes(asked)) setTaskFilters({ list: asked, limit: MORE }); }, [asked]);
  const at = days();
  const f = filters.value;
  // Tasks' tabs (app/hub-tabs.jsx) show which list this is.
  useEffect(() => { taskListNow.value = f.list; }, [f.list]);
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  // The overdue rule (Settings): moved to today, their first due date kept.
  useEffect(() => {
    if (pref('tasks.overdue') !== 'today') return;
    library.query('tasks.list', { ...at, list: 'overdue', limit: 500 }).then((r) => {
      const late = /** @type {any[]} */ (r);
      if (late.length) library.change(late.flatMap((x) => toTodayChanges(x, at.today)));
    }).catch(() => 0);
  }, [at.today, pref('tasks.overdue')]);
  // Weekly review (Settings): on the week's first day, Tasks opens with it.
  const reviewDay = pref('tasks.weeklyReview') === true && new Date(at.today).getDay() === (Number(pref('tasks.weekStart')) || 0);
  const view = viewNow();
  // The Board shows every status, the Calendar every dated task: their own lists.
  const list = view === 'board' ? 'board' : view === 'calendar' || view === 'timeline' ? 'dated' : f.list;
  const params = { ...at, list, project: f.project || null, tag: f.tag || null, priority: f.priority, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit };
  const got = /** @type {any[] | undefined} */ (useQuery('tasks.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  const rows = got ?? last.current;
  const counts = /** @type {Record<string, number> | undefined} */ (useQuery('tasks.counts', at).result.value);
  const projects = /** @type {any[]} */ (useQuery('tasks.projects').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setTaskFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const shownAll = rows[0]?.shown ?? 0;
  const more = Math.max(0, shownAll - rows.length);
  const total = counts ? counts.open + counts.done : 0;
  const narrowed = Boolean(f.q.trim() || f.project || f.tag || f.priority !== '');
  const sub = counts ? [t('frame.tasks.sub.open', { n: counts.open }), t('frame.tasks.sub.today', { n: counts.today }), counts.overdue ? t('frame.tasks.sub.overdue', { n: counts.overdue }) : ''].filter(Boolean).join(' · ') : '';
  const select = (/** @type {'project' | 'tag' | 'priority'} */ id, /** @type {string} */ label, /** @type {[string, string][]} */ options) => (
    <select class="fr-select" value={String(f[id])} aria-label={label} onChange={(e) => setTaskFilters({ [id]: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
      {options.map(([v, w]) => <option key={v} value={v}>{w}</option>)}
    </select>
  );
  const selects = (
    <>
      {projects.length > 0 && select('project', t('frame.tasks.col.project'), [['', t('frame.tasks.everyProject')], ...projects.map((p) => /** @type {[string, string]} */ ([p.key, p.name]))])}
      {tags.length > 0 && select('tag', t('frame.tasks.col.tags'), [['', t('frame.tasks.everyTag')], ...tags.map((g) => /** @type {[string, string]} */ ([g.key, `#${g.name}`]))])}
      {select('priority', t('frame.tasks.col.priority'), [['', t('frame.tasks.everyPriority')], ...[4, 3, 2, 1, 0].map((p) => /** @type {[string, string]} */ ([String(p), t(`frame.tasks.priority.${p}`)]))])}
    </>
  );
  return (
    <div class="fr-screen fr-tasks">
      <ScreenHead title={t('frame.section.tasks')} sub={sub}
        actions={<>
          <HeadMore>
            <button type="button" class={phone.value ? 'fr-btn' : 'fr-iconbtn'} aria-label={t('frame.taskStats.title')} title={t('frame.taskStats.title')} onClick={() => { taskStatsOpen.value = true; }}><Icon name="stats" />{phone.value && t('frame.taskStats.title')}</button>
            <AddTrial quiet />
            <AddExpiring quiet />
          </HeadMore>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addForm.value = 'task'; }}><Icon name="plus" />{t('frame.form.newTask')}</button>
        </>} />
      <TaskStats />
      <TimerPill />
      <NewTask at={at} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.tasks.search')} aria-label={t('frame.tasks.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <ViewMenu icon={VIEW_ICON[view]} name={t(`frame.tasks.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.tasks.view.${v}`)} title={t(`frame.tasks.view.${v}`)} onClick={() => setPref('tasks.view', v)}>
                <Icon name={VIEW_ICON[v]} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.tasks.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
        {view === 'table' && <ColumnsMenu />}
        <TasksMore review={reviewDay} />
      </div>
      {/* Bills only once a task has an amount, Habits once one is a habit. On a phone, the lists are one
          menu and the rest fold behind Filters, so the tasks start near the top (UX review, November 29). */}
      {(view === 'table' || view === 'list' || view === 'focus') && (phone.value ? (
        <div class="fr-toolbar">
          <select class="fr-select" value={f.list} aria-label={t('frame.tasks.lists')}
            onChange={(e) => { const id = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setTaskFilters({ list: id, limit: MORE, ...(id === 'done' ? { sort: 'completed', asc: undefined } : f.sort === 'completed' ? { sort: 'due', asc: undefined } : {}) }); }}>
            {LISTS.filter((id) => !['bills', 'habits'].includes(id) || counts?.[id] || f.list === id).map((id) => (
              <option key={id} value={id}>{t(`frame.tasks.list.${id}`)}{counts ? ` (${num(counts[id] ?? 0)})` : ''}</option>
            ))}
          </select>
          <Filters id="fr-tasks-filters" on={changedFilters({ ...f, list: START.list }, START)}>{selects}</Filters>
        </div>
      ) : <div class="fr-toolbar fr-chips" role="group" aria-label={t('frame.tasks.lists')}>
        {LISTS.filter((id) => !['bills', 'habits'].includes(id) || counts?.[id] || f.list === id).map((id) => (
          <button key={id} type="button" class={`fr-chip ${f.list === id ? 'is-on' : ''} ${counts && !counts[id] && f.list !== id ? 'is-empty' : ''}`} aria-pressed={f.list === id}
            onClick={() => setTaskFilters({ list: id, limit: MORE, ...(id === 'done' ? { sort: 'completed', asc: undefined } : f.sort === 'completed' ? { sort: 'due', asc: undefined } : {}) })}>
            {t(`frame.tasks.list.${id}`)}{counts?.[id] ? <span class="fr-num fr-muted">{` ${counts[id]}`}</span> : null}
          </button>
        ))}
      </div>)}
      {!(phone.value && (view === 'table' || view === 'list' || view === 'focus')) && <div class="fr-toolbar fr-chips">{selects}</div>}
      {f.list === 'bills' && <BillTotals />}
      {f.list === 'habits' && (view === 'table' || view === 'list' || view === 'focus') && <Habits />}
      {counts && total === 0 && <Empty title={t('frame.tasks.none')} text={t('frame.tasks.noneText')} />}
      {counts && total > 0 && !rows.length && (view === 'table' || view === 'list') && (narrowed
        ? <Empty title={t('frame.articles.noMatch')}><button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = { ...START, list: f.list }; }}>{t('frame.articles.clear')}</button></Empty>
        : <Empty title={t(`frame.tasks.empty.${f.list}`)} text={f.list === 'modules' ? t('frame.tasks.modules.emptyText') : undefined}>{f.list !== 'open' && <button type="button" class="fr-btn" onClick={() => setTaskFilters({ list: 'open' })}>{t('frame.tasks.list.open')}</button>}</Empty>)}
      {Boolean(counts?.overdue) && ['open', 'today', 'overdue'].includes(f.list) && (view === 'table' || view === 'list' || view === 'focus') && (
        <p class="fr-hint fr-earlier">{t('frame.tasks.earlier', { n: counts?.overdue ?? 0 })}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => moveEarlierToToday(at)}>{t('frame.tasks.toToday')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => oldToSomeday(at)}>{t('frame.tasks.toSomeday')}</button></p>
      )}
      {f.list === 'today' && (view === 'table' || view === 'list') && counts && total > 0 && <TodayPlan rows={rows} />}
      {f.list === 'modules' && (view === 'table' || view === 'list') && <FromModules />}
      {Boolean(rows.length) && view === 'table' && f.list !== 'habits' && f.list !== 'modules' && <TaskTable rows={rows} at={at} />}
      {Boolean(rows.length) && view === 'list' && f.list !== 'habits' && f.list !== 'modules' && <TaskList rows={rows} at={at} />}
      {counts && total > 0 && view === 'board' && <TaskBoard rows={rows} />}
      {counts && total > 0 && view === 'calendar' && <TaskCalendar rows={rows} />}
      {counts && total > 0 && view === 'timeline' && <TimelineView rows={rows} />}
      {counts && total > 0 && view === 'focus' && f.list !== 'habits' && <FocusView rows={rows} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setTaskFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}

/**
 * Tasks > Modules (the prototype's): open tasks made from something, a card for each module they
 * came from, each task with its due date and a way back to the row, post or source it came from.
 */
function FromModules() {
  const at = days();
  const rows = /** @type {{ key: string, title: string, dueAt: number | null, dueHasTime: number, status: string, repeat: string | null,
    linkPath: string | null, itemSection: string | null, itemKey: string | null, fromHighlight: number, feedKey: string | null, fromName: string | null }[]} */ (useQuery('tasks.fromModules').result.value ?? []);
  // Where each came from: a module row's page, a post's page, the highlights, or Feeds' sources.
  const pathOf = (/** @type {typeof rows[number]} */ r) => r.linkPath ?? (r.itemKey ? `/${r.itemSection}/item/${encodeURIComponent(r.itemKey)}` : r.fromHighlight ? '/saved/notes' : r.feedKey ? '/feeds/sources' : null);
  /** @type {Map<string, typeof rows>} */ const by = new Map();
  for (const r of rows) {
    const section = (pathOf(r) ?? '').split('/')[1] ?? '';
    const id = topOfSection(section)?.section ?? section;
    if (!id) continue;
    by.set(id, [...(by.get(id) ?? []), r]);
  }
  const ids = [...by.keys()].sort((a, b) => t(`frame.section.${a}`).localeCompare(t(`frame.section.${b}`)));
  return (
    <div class="fr-taskmods">
      {ids.map((id) => {
        const name = t(`frame.section.${id}`);
        return (
          <section key={id} class="fr-taskmods__card" aria-label={t('frame.tasks.modules.label', { module: name })}>
            <h2 class="fr-taskmods__h"><Icon name={id} />{name}</h2>
            <ul class="fr-taskmods__list">
              {(by.get(id) ?? []).map((r) => (
                <li key={r.key} class="fr-taskmods__row">
                  <input type="checkbox" checked={isDone(r)} aria-label={r.title} onChange={() => toggleDone(/** @type {any} */ (r))} />
                  <div class="fr-taskmods__main">
                    <a class="fr-taskmods__title" href={href(taskPath(r.key))}>{r.title}</a>
                    <div class="fr-taskmods__meta">{[dueWords(/** @type {any} */ (r), at), r.fromName ? t('frame.tasks.modules.from', { name: r.fromName }) : ''].filter(Boolean).join(' · ')}</div>
                  </div>
                  {pathOf(r) && <a class="fr-btn fr-btn--quiet" href={href(/** @type {string} */ (pathOf(r)))}>{t('frame.tasks.modules.open', { module: name })}</a>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
