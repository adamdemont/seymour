// A project's page (/projects/:key; modules/projects-tasks.md, 4.2; prototype round 2's
// project sheet; R8 step 3): its name and color, progress and how it's doing; area, due
// date, status, the project it's part of, its goal, the defaults its new tasks start with; its
// sections; notes; its tasks by section, as a list or a Board, with a new task typed in
// straight into it; Save as a template, Archive, Delete with Undo.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { days, dayStart, dayValue, dueWords, minutesWords, isDone, taskPath, PRIORITIES } from '../tasks.js';
import { DoneBox, PriorityMark } from './Tasks.jsx';
import { TaskBoard } from '../TaskBoard.jsx';
import { PROJECT_COLORS, Progress, healthOf, projectPath } from './Projects.jsx';
import { setProjectGoal } from '../Goals.jsx';
import { TripRow, TripDays } from '../Trip.jsx';
import { useWords } from '../words.js';
import { ClashNote } from '../Clashes.jsx';

const STATUSES = ['Active', 'On hold', 'Done', 'Archived'];
/** A project's options are written one at a time, each on what the last one left. */
let writes = Promise.resolve();
const parse = (/** @type {string | null} */ v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

/** One labeled row. @param {{ label: string, id: string, children: any }} props */
function Row({ label, id, children }) {
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id={id}>{label}</span></span>
      <span class="fr-task-field__value">{children}</span>
    </div>
  );
}

export function ProjectScreen() {
  const key = route.value.params.id;
  const at = days();
  const p = /** @type {any} */ (useQuery('projects.item', { key }).result.value);
  const tasks = /** @type {any[]} */ (useQuery('projects.tasks', { key }).result.value ?? []);
  const list = /** @type {any[]} */ (useQuery('projects.list', { today: at.today, archived: true }).result.value ?? []);
  const children = /** @type {any[]} */ (useQuery('projects.children', { key }).result.value ?? []);
  const areas = /** @type {any[]} */ (useQuery('projects.areas').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const goals = /** @type {any[]} */ (useQuery('goals.options').result.value ?? []);
  const goalWords = useWords('goals');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [area, setArea] = useState('');
  const [section, setSection] = useState('');
  const [title, setTitle] = useState('');
  const [board, setBoard] = useState(false);
  // Each box follows its own field only, so one saved doesn't put back what's being typed in another.
  useEffect(() => { if (p) setName(p.name); }, [p?.key, p?.name]);
  useEffect(() => { if (p) setNotes(p.notes ?? ''); }, [p?.key, p?.notes]);
  useEffect(() => { if (p) setArea(p.area ?? ''); }, [p?.key, p?.area]);

  // While it loads, the page still has its heading (read out as Projects), so it's never a page with none.
  if (p === undefined) return <div class="fr-screen" aria-busy="true"><h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.section.projects')}</h1></div>;
  if (p === null || p.trashedAt) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.projects.gone')}</h1>
        <Empty title={t('frame.projects.gone')}><a class="fr-btn" href={href('/projects')}>{t('frame.section.projects')}</a></Empty>
      </div>
    );
  }
  const edit = (/** @type {any} */ v) => library.change(store.editProject(p.key, v));
  // Read fresh, so two changes made in a row don't undo each other; defaults are merged.
  const options = (/** @type {{ parentKey?: string | null, defaults?: any }} */ v) => {
    writes = writes.then(async () => {
      const now_ = /** @type {any} */ (await library.query('projects.item', { key: p.key }));
      const next = v.defaults ? { ...v, defaults: { ...(parse(now_?.defaults) ?? {}), ...v.defaults } } : v;
      await library.change(store.projectOptions(p.key, next, Boolean(now_?.hasOptions), Date.now()));
    }).catch((e) => console.warn('Project options', e));
  };
  const sections = /** @type {string[]} */ (parse(p.sections) ?? []);
  const defaults = /** @type {{ priority?: number, estimate?: number | null, tags?: string[] }} */ (parse(p.defaults) ?? {});
  const me = list.find((x) => x.key === p.key) ?? { total: tasks.length, done: tasks.filter(isDone).length, open: tasks.filter((x) => !isDone(x)).length, overdue: 0 };
  const kids = list.filter((x) => x.parentKey === p.key);
  const total = me.total + kids.reduce((n, k) => n + k.total, 0);
  const done = me.done + kids.reduce((n, k) => n + k.done, 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const health = healthOf({ ...me, status: p.status, dueAt: p.dueAt }, at);
  const left = tasks.filter((x) => !isDone(x)).reduce((n, x) => n + (x.estimate ?? 0), 0);
  // A project can't sit inside one of its own.
  const parents = list.filter((x) => x.key !== p.key && x.parentKey !== p.key && x.status !== 'Archived');
  const addTask = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    const made = store.addTask({ title: title.trim(), projectKey: p.key, priority: defaults.priority ?? 0, estimateMinutes: defaults.estimate ?? null, now });
    await library.change([...made.changes, ...(section ? store.editTask(made.key, { projectSection: section }) : []), ...(defaults.tags ?? []).flatMap((g) => store.tagTask(made.key, g, true, now))]);
    setTitle('');
  };
  const saveTemplate = async () => {
    await library.change(store.addTemplate({ name: p.name, sections, tasks: tasks.map((x) => ({ title: x.title, dueAt: x.dueAt, priority: x.priority, section: x.section })) }, at.today, Date.now()).changes);
    say(t('frame.projects.templateSaved', { name: p.name }));
  };
  const remove = async () => {
    const all = /** @type {any[]} */ (await library.query('projects.tasks', { key: p.key }));
    const subs = (await Promise.all(all.map((x) => library.query('tasks.subtasks', { key: x.key })))).flat().map((x) => /** @type {any} */ (x).key);
    await library.change(store.trashProject(p.key, [...all.map((x) => x.key), ...subs], Date.now()));
    say(t('frame.projects.deleted', { name: p.name }), () => restoreRow('Projects', p.key));
    navigate('/projects');
  };
  const groups = [...sections, ''].map((s) => [s, tasks.filter((x) => (x.section ?? '') === s)]).filter(([s, l]) => s || l.length);
  return (
    <article class="fr-screen fr-project-page" aria-labelledby="fr-title">
      {p.parentKey && <p class="fr-hint"><a class="fr-link" href={href(projectPath(p.parentKey))}><Icon name="back" />{t('frame.projects.partOf', { name: p.parentName })}</a></p>}
      <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{p.name}</h1>
      <div class="fr-project-page__head">
        <span class="fr-swatch fr-swatch--big" style={p.color ? { background: p.color } : undefined} />
        <input class="fr-task-page__title" value={name} aria-label={t('frame.projects.name')}
          onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
          onBlur={() => { if (name.trim() && name.trim() !== p.name) edit({ name }); else setName(p.name); }}
          onKeyDown={(e) => { if (e.key === 'Enter') /** @type {HTMLInputElement} */ (e.currentTarget).blur(); }} />
      </div>
      <ClashNote table="Projects" rowKey={p.key} />
      <p class="fr-reader__byline">
        <Progress pct={pct} label={t('frame.projects.doneOf', { done, total })} />
        <span>{t('frame.projects.doneOf', { done, total })}</span>
        {left ? <span class="fr-muted">{t('frame.projects.left', { time: minutesWords(left) })}</span> : null}
        {health && <span class={`fr-badge fr-health-${health}`}>{t(`frame.projects.health.${health}`)}</span>}
      </p>
      {p.tripStart && <TripDays p={p} tasks={tasks} />}
      <section aria-labelledby="fr-project-tasks">
        <div class="fr-toolbar fr-project-tasks__head">
          <h2 class="fr-label" id="fr-project-tasks">{t('frame.section.tasks')}</h2>
          <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={board} onClick={() => setBoard(!board)}><Icon name="cards" />{t('frame.tasks.view.board')}</button>
        </div>
        <form class="fr-addform" onSubmit={addTask}>
          <input class="fr-input" type="text" value={title} placeholder={t('frame.projects.taskPlaceholder')} aria-label={t('frame.projects.newTask')} onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          {sections.length > 0 && (
            <select class="fr-select" value={section} aria-label={t('frame.projects.inSection')} onChange={(e) => setSection(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
              <option value="">{t('frame.projects.noSection')}</option>
              {sections.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <button type="submit" class="fr-btn fr-btn--primary" disabled={!title.trim()}>{t('frame.tasks.add')}</button>
        </form>
        {board ? <TaskBoard rows={tasks} sections={sections} /> : groups.map(([s, l]) => (
          <div key={String(s) || '-'}>
            {sections.length > 0 && <h3 class="fr-label">{s || t('frame.projects.noSection')} <span class="fr-muted fr-num">{/** @type {any[]} */ (l).filter((x) => !isDone(x)).length}</span></h3>}
            <ul class="fr-rows">
              {/** @type {any[]} */ (l).map((x) => (
                <li key={x.key} class={`fr-rows__row fr-task ${isDone(x) ? 'is-done' : ''} ${x.blocked ? 'is-blocked' : ''}`}>
                  <DoneBox x={x} />
                  <div class="fr-rows__body">
                    <p class="fr-rows__title"><PriorityMark p={x.priority} /><a href={href(taskPath(x.key))}>{x.title}</a></p>
                    <p class="fr-rows__meta">{[dueWords(x, at), minutesWords(x.estimate)].filter(Boolean).join(' · ')}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!tasks.length && <p class="fr-hint">{t('frame.projects.noTasks')}</p>}
        {children.length > 0 && <p class="fr-hint">{t('frame.projects.inside')} {children.map((c, i) => <a key={c.key} class="fr-link" href={href(projectPath(c.key))}>{`${i ? ', ' : ''}${c.name}`}</a>)}</p>}
      </section>
      <section aria-labelledby="fr-project-notes">
        <h2 class="fr-label" id="fr-project-notes">{t('frame.tasks.notes')}</h2>
        <textarea class="fr-input fr-task-notes" rows={3} value={notes} aria-labelledby="fr-project-notes" onInput={(e) => setNotes(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)}
          onBlur={() => { if (notes !== (p.notes ?? '')) edit({ notes: notes || null }); }} />
      </section>
      <h2 class="fr-label" id="fr-project-details">{t('frame.tasks.details')}</h2>
      <section class="fr-setcard" aria-labelledby="fr-project-details">
        <Row label={t('frame.projects.color')} id="fr-project-color">
          <span class="fr-colors" role="radiogroup" aria-labelledby="fr-project-color">
            {PROJECT_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={c} class="fr-colors__one" style={{ background: c }} onClick={() => edit({ color: c })} />)}
          </span>
        </Row>
        <Row label={t('frame.projects.col.area')} id="fr-project-area">
          <input class="fr-input" type="text" list="fr-project-areas" value={area} placeholder={t('frame.projects.areaPlaceholder')} aria-labelledby="fr-project-area"
            onInput={(e) => setArea(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={() => { if (area.trim() !== (p.area ?? '')) edit({ area: area.trim() || null }); }} />
          <datalist id="fr-project-areas">{areas.map((a) => <option key={a.area} value={a.area} />)}</datalist>
        </Row>
        <Row label={t('frame.projects.col.due')} id="fr-project-due">
          <input class="fr-input" type="date" value={dayValue(p.dueAt)} aria-labelledby="fr-project-due" onChange={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).value; edit({ dueAt: v ? dayStart(v) : null }); }} />
        </Row>
        <Row label={t('frame.projects.col.status')} id="fr-project-status">
          <select class="fr-select" value={p.status} aria-labelledby="fr-project-status" onChange={(e) => edit({ status: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`frame.projects.status.${s}`)}</option>)}
          </select>
        </Row>
        <Row label={t('frame.projects.partOfLabel')} id="fr-project-parent">
          <select class="fr-select" value={p.parentKey ?? ''} aria-labelledby="fr-project-parent" disabled={children.length > 0}
            onChange={(e) => options({ parentKey: /** @type {HTMLSelectElement} */ (e.currentTarget).value || null })}>
            <option value="">{t('frame.projects.noParent')}</option>
            {parents.filter((x) => !x.parentKey).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          {children.length > 0 && <span class="fr-hint">{t('frame.projects.holds', { names: children.map((c) => c.name).join(', ') })}</span>}
        </Row>
        {goalWords && (
          <Row label={t('frame.goals.label')} id="fr-project-goal">
            <select class="fr-select" value={p.goalKey ?? ''} aria-labelledby="fr-project-goal" onChange={(e) => setProjectGoal(p.key, /** @type {HTMLSelectElement} */ (e.currentTarget).value || null)}>
              <option value="">{t('frame.goals.noGoal')}</option>
              {goals.filter((g) => g.status !== 'Done' || g.key === p.goalKey).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
            </select>
            <span class="fr-hint">{t('frame.goals.help')}</span>
          </Row>
        )}
        <TripRow p={p} />
        <Row label={t('frame.projects.defaults')} id="fr-project-defaults">
          <select class="fr-select" value={String(defaults.priority ?? 0)} aria-label={t('frame.projects.defaultPriority')} onChange={(e) => options({ defaults: { priority: Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || undefined } })}>
            {PRIORITIES.map((n) => <option key={n} value={String(n)}>{t(`frame.tasks.priority.${n}`)}</option>)}
          </select>
          <select class="fr-select" value={String(defaults.estimate ?? 0)} aria-label={t('frame.projects.defaultEstimate')} onChange={(e) => options({ defaults: { estimate: Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || undefined } })}>
            {[0, 5, 15, 30, 60, 120].map((m) => <option key={m} value={String(m)}>{m ? minutesWords(m) : t('frame.tasks.noEstimate')}</option>)}
          </select>
          {tags.length > 0 && (
            <select class="fr-select" value={defaults.tags?.[0] ?? ''} aria-label={t('frame.projects.defaultTag')} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; options({ defaults: { tags: v ? [v] : undefined } }); }}>
              <option value="">{t('frame.projects.noTag')}</option>
              {tags.map((g) => <option key={g.key} value={g.key}>{`#${g.name}`}</option>)}
            </select>
          )}
        </Row>
        <Row label={t('frame.projects.sections')} id="fr-project-sections">
          {sections.map((s) => (
            <span key={s} class="fr-chip">{s}
              <button type="button" class="fr-iconbtn" aria-label={t('frame.projects.removeSection', { name: s })} onClick={() => edit({ sections: sections.filter((x) => x !== s) })}><Icon name="close" /></button>
            </span>
          ))}
          <form class="fr-addform" onSubmit={(e) => {
            e.preventDefault();
            const input = /** @type {HTMLInputElement} */ (/** @type {HTMLFormElement} */ (e.currentTarget).elements.namedItem('section'));
            const v = input.value.trim();
            if (v && !sections.includes(v)) edit({ sections: [...sections, v] });
            input.value = '';
          }}>
            <input class="fr-input" name="section" type="text" placeholder={t('frame.projects.sectionPlaceholder')} aria-label={t('frame.projects.addSection')} />
            <button type="submit" class="fr-btn">{t('frame.tasks.add')}</button>
          </form>
        </Row>
      </section>
      <div class="fr-toolbar">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={saveTemplate}>{t('frame.projects.saveTemplate')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => edit({ status: p.status === 'Archived' ? 'Active' : 'Archived' })}>{p.status === 'Archived' ? t('frame.projects.unarchive') : t('frame.projects.archive')}</button>
        <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" onClick={remove}><Icon name="trash" />{t('frame.tasks.delete')}</button>
      </div>
    </article>
  );
}
