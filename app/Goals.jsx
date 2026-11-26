// Goals (/projects, at the top; 4.6; the module research, Task Manager top idea 2, added
// November 26): what your projects add up to. Each goal with why it matters, by when, how
// far along its projects are (counted as a project's is, with the projects inside them) and
// how it's doing; its projects, one taken out or put under it; add, change, Mark done and
// Delete with Undo. A project's page has its goal too (app/screens/Project.jsx).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { restoreRow } from './trash.js';
import { useWords } from './words.js';
import { days, dayStart, dayValue, dueWords } from './tasks.js';
import { Progress, healthOf, projectPath } from './ProjectProgress.jsx';

const STATUSES = ['Active', 'Paused', 'Done'];
const parse = (/** @type {string | null} */ v) => { try { return v ? JSON.parse(v) : []; } catch { return []; } };

/** A project put under a goal, or taken out (goal null). @param {string} projectKey @param {string | null} goalKey */
export async function setProjectGoal(projectKey, goalKey) {
  const now = /** @type {any} */ (await library.query('projects.item', { key: projectKey }));
  await library.change(store.projectGoal(projectKey, goalKey, Boolean(now?.hasGoal), Date.now()));
}

/**
 * A goal's form, new or to change.
 * @param {{ goal?: any, areas: { area: string }[], onDone: () => void }} props
 */
function GoalForm({ goal, areas, onDone }) {
  const [name, setName] = useState(goal?.name ?? '');
  const [why, setWhy] = useState(goal?.why ?? '');
  const [area, setArea] = useState(goal?.area ?? '');
  const [due, setDue] = useState(goal?.dueAt ? dayValue(goal.dueAt) : '');
  const [status, setStatus] = useState(goal?.status ?? 'Active');
  const save = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const dueAt = due ? dayStart(due) : null;
    if (goal) {
      await library.change(store.editGoal(goal.key, { name, why, area, dueAt, status }));
    } else {
      await library.change(store.addGoal({ name, why, area, dueAt, now: Date.now() }).changes);
      say(t('frame.goals.added', { name: name.trim() }));
    }
    onDone();
  };
  const text = (/** @type {(v: string) => void} */ set) => (/** @type {Event} */ e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value);
  return (
    <form class="fr-goal-form" onSubmit={save} aria-label={goal ? t('frame.goals.editOne', { name: goal.name }) : t('frame.goals.add')}>
      <label class="fr-formfield is-wide">
        <span class="fr-label">{t('frame.goals.name')}</span>
        <input class="fr-input" value={name} placeholder={t('frame.goals.namePlaceholder')} onInput={text(setName)} />
      </label>
      <label class="fr-formfield is-wide">
        <span class="fr-label">{t('frame.goals.why')}</span>
        <input class="fr-input" value={why} placeholder={t('frame.goals.whyPlaceholder')} onInput={text(setWhy)} />
      </label>
      <label class="fr-formfield">
        <span class="fr-label">{t('frame.goals.dueAt')}</span>
        <input class="fr-input" type="date" value={due} onInput={text(setDue)} />
      </label>
      <label class="fr-formfield">
        <span class="fr-label">{t('frame.goals.area')}</span>
        <input class="fr-input" list="fr-goal-areas" value={area} onInput={text(setArea)} />
        <datalist id="fr-goal-areas">{areas.map((a) => <option key={a.area} value={a.area} />)}</datalist>
      </label>
      {goal && (
        <label class="fr-formfield">
          <span class="fr-label">{t('frame.goals.status')}</span>
          <select class="fr-select" value={status} onChange={(e) => setStatus(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`frame.goals.status.${s}`)}</option>)}
          </select>
        </label>
      )}
      <div class="fr-goal-form__do">
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!name.trim()}>{t('frame.goals.save')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={onDone}>{t('frame.goals.cancel')}</button>
      </div>
    </form>
  );
}

/**
 * One goal.
 * @param {{ g: any, at: ReturnType<typeof days>, projects: any[], onEdit: () => void }} props
 */
function GoalCard({ g, at, projects, onEdit }) {
  const under = /** @type {{ key: string, name: string, color: string | null }[]} */ (parse(g.projects));
  const pct = g.total ? Math.round((g.done / g.total) * 100) : 0;
  const health = g.status === 'Active' ? healthOf(g, at) : null;
  const free = projects.filter((p) => p.status !== 'Archived' && !under.some((u) => u.key === p.key));
  const put = async (/** @type {string} */ key) => {
    await setProjectGoal(key, g.key);
    say(t('frame.goals.putSaid', { project: projects.find((p) => p.key === key)?.name ?? '', goal: g.name }));
  };
  const takeOut = async (/** @type {{ key: string, name: string }} */ p) => {
    await setProjectGoal(p.key, null);
    say(t('frame.goals.tookOut', { project: p.name, goal: g.name }), () => setProjectGoal(p.key, g.key), t('frame.undo'));
  };
  const toggleDone = async () => {
    const was = g.status;
    const next = was === 'Done' ? 'Active' : 'Done';
    await library.change(store.editGoal(g.key, { status: next }));
    if (next === 'Done') say(t('frame.goals.doneSaid', { name: g.name }), () => library.change(store.editGoal(g.key, { status: was })), t('frame.undo'));
  };
  const remove = async () => {
    await library.change(store.trash('Goals', g.key, Date.now()));
    say(t('frame.goals.deleted', { name: g.name }), () => restoreRow('Goals', g.key), t('frame.undo'));
  };
  const meta = [g.area, g.dueAt ? t('frame.goals.by', { when: dueWords({ dueAt: g.dueAt }, at) }) : null, t('frame.goals.projectsN', { n: under.length })].filter(Boolean).join(' · ');
  const finished = g.status === 'Active' && g.total > 0 && g.done === g.total;
  return (
    <li class={`fr-goal-card is-${String(g.status).toLowerCase()}`}>
      <div class="fr-goal-card__head">
        <h3 class="fr-goal-card__name">{g.name}</h3>
        {g.status !== 'Active' && <span class="fr-badge">{t(`frame.goals.status.${g.status}`)}</span>}
        {health && <span class={`fr-badge fr-health-${health}`}>{t(`frame.projects.health.${health}`)}</span>}
      </div>
      {g.why && <p class="fr-goal-card__why">{g.why}</p>}
      <span class="fr-hint">{meta}</span>
      <Progress pct={pct} label={t('frame.projects.doneOf', { done: g.done, total: g.total })} />
      {finished && <span class="fr-hint">{t('frame.goals.allDone')}</span>}
      {under.length
        ? (
          <ul class="fr-goal-card__projects">
            {under.map((p) => (
              <li key={p.key}>
                <span class="fr-swatch" style={p.color ? { background: p.color } : undefined} />
                <a href={href(projectPath(p.key))}>{p.name}</a>
                <button type="button" class="fr-iconbtn" aria-label={t('frame.goals.takeOut', { name: p.name })} onClick={() => takeOut(p)}><Icon name="close" /></button>
              </li>
            ))}
          </ul>
        )
        : <span class="fr-hint">{t('frame.goals.noProjects')}</span>}
      <div class="fr-goal-card__do">
        {free.length > 0 && g.status !== 'Done' && (
          <select class="fr-select" value="" aria-label={t('frame.goals.putProject', { name: g.name })}
            onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; if (v) put(v); }}>
            <option value="">{t('frame.goals.putShort')}</option>
            {free.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        )}
        <button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.goals.editOne', { name: g.name })} onClick={onEdit}>{t('frame.goals.edit')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={toggleDone}><Icon name="check" />{g.status === 'Done' ? t('frame.goals.reopen') : t('frame.goals.markDone')}</button>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.goals.delete', { name: g.name })} onClick={remove}><Icon name="trash" /></button>
      </div>
    </li>
  );
}

/**
 * Goals, at the top of Projects; done ones on request.
 */
export function GoalsPanel() {
  const ready = useWords('goals');
  const at = days();
  const all = /** @type {any[] | undefined} */ (useQuery('goals.list', { today: at.today, done: true }).result.value);
  const [showDone, setShowDone] = useState(false);
  // Every project not archived, whatever Projects' search shows, to put under a goal.
  const projects = /** @type {any[]} */ (useQuery('projects.list', { today: at.today }).result.value ?? []);
  const areas = /** @type {{ area: string }[]} */ (useQuery('projects.areas').result.value ?? []);
  const [editing, setEditing] = useState(/** @type {string | null} */ (null));
  if (!ready || !all) return null;
  const done = all.filter((g) => g.status === 'Done').length;
  const rows = showDone ? all : all.filter((g) => g.status !== 'Done');
  return (
    <section class="fr-goals" aria-labelledby="fr-goals-title">
      <div class="fr-goals__head">
        <h2 class="fr-label" id="fr-goals-title">{t('frame.goals.title')}</h2>
        <span class="fr-goals__do">
          {done > 0 && <button type="button" class={`fr-chip ${showDone ? 'is-on' : ''}`} aria-pressed={showDone} onClick={() => setShowDone(!showDone)}>{showDone && <Icon name="check" />}{t('frame.goals.doneToo', { n: done })}</button>}
          {editing !== 'new' && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEditing('new')}><Icon name="plus" />{t('frame.goals.add')}</button>}
        </span>
      </div>
      {!all.length && editing !== 'new' && <p class="fr-hint">{t('frame.goals.none')}</p>}
      {editing === 'new' && <GoalForm areas={areas} onDone={() => setEditing(null)} />}
      {rows.length > 0 && (
        <ul class="fr-goal-cards">
          {rows.map((g) => (editing === g.key
            ? <li key={g.key} class="fr-goal-card is-editing"><GoalForm goal={g} areas={areas} onDone={() => setEditing(null)} /></li>
            : <GoalCard key={g.key} g={g} at={at} projects={projects} onEdit={() => setEditing(g.key)} />))}
        </ul>
      )}
    </section>
  );
}
