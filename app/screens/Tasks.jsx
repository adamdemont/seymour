// Tasks (/tasks; modules/projects-tasks.md, Tasks; prototype round 2; R8 step 1): your
// to-dos, open first and soonest due. A table (on a computer) and a list grouped by when
// they're due (the phone's default); the smart lists as chips with their counts; search,
// project, tag and priority. Checking one off completes it, with Undo. A task's page holds
// the rest (Task.jsx).

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { href } from '../router.js';
import { ScreenHead, Empty, useMenuDismiss } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { days, dueGroup, dueWords, minutesWords, toggleDone, isDone, taskPath, DUE_GROUPS } from '../tasks.js';

const MORE = 300;
const VIEWS = ['table', 'list'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', list: 'rows' });
export const LISTS = ['open', 'today', 'overdue', 'upcoming', 'anytime', 'someday', 'waiting', 'doing', 'fromposts', 'favorites', 'done'];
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

/** What's beside a task's title: its checklist done of all, favorite, blocked. @param {{ x: any }} props */
function TitleMarks({ x }) {
  return (
    <>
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
  const shown = COLUMNS.filter(([id]) => cols.includes(id));
  const ascNow = f.asc ?? ['due', 'title', 'project', 'start'].includes(f.sort);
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
            <th scope="col" aria-sort={f.sort === 'title' ? (ascNow ? 'ascending' : 'descending') : undefined}>{sortButton('title', t('frame.tasks.col.task'))}</th>
            {shown.map(([id, sort]) => (
              <th key={id} scope="col" aria-sort={sort && f.sort === sort ? (ascNow ? 'ascending' : 'descending') : undefined}>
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
  return (
    <div class="fr-task-list">
      {order.map((g) => (
        <section key={g} aria-labelledby={`fr-tasks-${g}`}>
          {byDue && <h2 class="fr-label" id={`fr-tasks-${g}`}>{t(`frame.tasks.group.${g}`)} <span class="fr-muted fr-num">{(groups.get(g) ?? []).length}</span></h2>}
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
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('tasks.columns', on ? COLUMNS.map(([c]) => c).filter((c) => c === id || cols.includes(c)) : cols.filter((c) => c !== id));
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  return (
    <details class="fr-menu" ref={ref}>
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

/** A task typed in: its title, in the list you're looking at (Today makes it due today). @param {{ at: ReturnType<typeof days> }} props */
function NewTask({ at }) {
  const [title, setTitle] = useState('');
  const list = filters.value.list;
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const words = title.trim();
    if (!words) return;
    const now = Date.now();
    const a = store.addTask({ title: words, now, dueAt: list === 'today' ? at.today : null, someday: list === 'someday',
      status: list === 'doing' ? 'Doing' : 'Open', projectKey: filters.value.project || null });
    const more = [...(filters.value.tag ? store.tagTask(a.key, filters.value.tag, true, now) : []), ...(list === 'favorites' ? store.favoriteTask(a.key, true, now) : [])];
    await library.change([...a.changes, ...more]);
    setTitle('');
  };
  return (
    <form class="fr-addform fr-task-new" onSubmit={add}>
      <Icon name="plus" />
      <input class="fr-input" type="text" value={title} placeholder={t('frame.tasks.newPlaceholder')} aria-label={t('frame.tasks.new')} autoComplete="off"
        onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <button type="submit" class="fr-btn fr-btn--primary" disabled={!title.trim()}>{t('frame.tasks.add')}</button>
    </form>
  );
}

function viewNow() {
  const v = pref('tasks.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'list' : 'table';
}

export function TasksScreen() {
  const at = days();
  const f = filters.value;
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const params = { ...at, list: f.list, project: f.project || null, tag: f.tag || null, priority: f.priority, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit };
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
  const view = viewNow();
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
  return (
    <div class="fr-screen fr-tasks">
      <ScreenHead title={t('frame.section.tasks')} sub={sub} />
      <NewTask at={at} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.tasks.search')} aria-label={t('frame.tasks.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
          {VIEWS.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.tasks.view.${v}`)} title={t(`frame.tasks.view.${v}`)} onClick={() => setPref('tasks.view', v)}>
              <Icon name={VIEW_ICON[v]} />
              <span class="fr-art-views__name" aria-hidden="true">{t(`frame.tasks.view.${v}`)}</span>
            </button>
          ))}
        </div>
        {view === 'table' && <ColumnsMenu />}
      </div>
      <div class="fr-toolbar fr-chips" role="group" aria-label={t('frame.tasks.lists')}>
        {LISTS.map((id) => (
          <button key={id} type="button" class={`fr-chip ${f.list === id ? 'is-on' : ''}`} aria-pressed={f.list === id}
            onClick={() => setTaskFilters({ list: id, limit: MORE, ...(id === 'done' ? { sort: 'completed', asc: undefined } : f.sort === 'completed' ? { sort: 'due', asc: undefined } : {}) })}>
            {t(`frame.tasks.list.${id}`)}{counts ? <span class="fr-num fr-muted">{` ${counts[id] ?? 0}`}</span> : null}
          </button>
        ))}
      </div>
      <div class="fr-toolbar fr-chips">
        {projects.length > 0 && select('project', t('frame.tasks.col.project'), [['', t('frame.tasks.everyProject')], ...projects.map((p) => /** @type {[string, string]} */ ([p.key, p.name]))])}
        {tags.length > 0 && select('tag', t('frame.tasks.col.tags'), [['', t('frame.tasks.everyTag')], ...tags.map((g) => /** @type {[string, string]} */ ([g.key, `#${g.name}`]))])}
        {select('priority', t('frame.tasks.col.priority'), [['', t('frame.tasks.everyPriority')], ...[4, 3, 2, 1, 0].map((p) => /** @type {[string, string]} */ ([String(p), t(`frame.tasks.priority.${p}`)]))])}
      </div>
      {counts && total === 0 && <Empty title={t('frame.tasks.none')} text={t('frame.tasks.noneText')} />}
      {counts && total > 0 && !rows.length && (narrowed
        ? <Empty title={t('frame.articles.noMatch')}><button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = { ...START, list: f.list }; }}>{t('frame.articles.clear')}</button></Empty>
        : <Empty title={t(`frame.tasks.empty.${f.list}`)}>{f.list !== 'open' && <button type="button" class="fr-btn" onClick={() => setTaskFilters({ list: 'open' })}>{t('frame.tasks.list.open')}</button>}</Empty>)}
      {Boolean(rows.length) && view === 'table' && <TaskTable rows={rows} at={at} />}
      {Boolean(rows.length) && view === 'list' && <TaskList rows={rows} at={at} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setTaskFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}

