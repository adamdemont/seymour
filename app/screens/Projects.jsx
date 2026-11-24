// Projects (/projects; modules/projects-tasks.md, Projects, 4.1; prototype round 2; R8
// step 3): a table (Project, Area, Open, Progress, Due, Next task, Status) or cards, each
// project with its open tasks, progress, next task and how it's doing; a project inside
// another under it, its progress rolled up. Archived projects on request. Add Project, or
// one from a template, its questions asked. Projects done a month ago are archived.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref, loaded } from '../prefs.js';
import { href, navigate } from '../router.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { addForm } from '../AddForms.jsx';
import { days, dueWords, dayStart, dayValue } from '../tasks.js';

const DAY = 86_400_000;
const VIEWS = ['table', 'cards'];
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
export const projectPath = (/** @type {string} */ key) => `/projects/${encodeURIComponent(key)}`;
export { PROJECT_COLORS } from '../tasks.js';

/**
 * How a project is doing (4.2.2): overdue (its due date or a task's has passed), at risk
 * (due within a week with less than half done), stalled (open tasks, nothing done in two
 * weeks), or on track.
 * @param {any} p @param {ReturnType<typeof days>} at
 */
export function healthOf(p, at) {
  if (p.status === 'Done' || p.status === 'Archived' || !p.total) return null;
  if (p.overdue || (p.dueAt != null && p.dueAt < at.today && p.open)) return 'overdue';
  if (p.dueAt != null && p.dueAt < at.today + 7 * DAY && p.done / p.total < 0.5) return 'risk';
  if (p.open && p.lastDone && p.lastDone < at.now - 14 * DAY) return 'stalled';
  return 'onTrack';
}
/** Progress, with what's inside rolled up. @param {any} p @param {any[]} all */
export function rolled(p, all) {
  const kids = all.filter((x) => x.parentKey === p.key);
  const total = p.total + kids.reduce((n, k) => n + k.total, 0);
  const done = p.done + kids.reduce((n, k) => n + k.done, 0);
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** A project's progress bar. @param {{ pct: number, label: string }} props */
export function Progress({ pct, label }) {
  return (
    <span class="fr-progress" role="img" aria-label={label}>
      <span class="fr-progress__bar"><i style={{ width: `${pct}%` }} /></span>
      <span class="fr-num fr-muted" aria-hidden="true">{`${pct}%`}</span>
    </span>
  );
}

export function ProjectsScreen() {
  const at = days();
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState('');
  const rows = /** @type {any[] | undefined} */ (useQuery('projects.list', { today: at.today, archived, q }).result.value);
  const loose = /** @type {Record<string, number> | undefined} */ (useQuery('tasks.counts', at).result.value);
  // Archive rules (4.4): done this long ago (Settings, Sections; a month unless you say),
  // archived; its tasks stay searchable. Never leaves them be.
  // Once settings are read, so Never is never taken for the default.
  const ready = loaded.value;
  useEffect(() => {
    if (!ready) return;
    const days = Number(pref('projects.archiveAfter') ?? 30);
    if (!days) return;
    library.query('projects.toArchive', { before: Date.now() - days * DAY }).then((r) => {
      const keys = /** @type {any[]} */ (r).map((x) => x.key);
      if (keys.length) library.change(keys.flatMap((k) => store.editProject(k, { status: 'Archived' })));
    }).catch(() => 0);
  }, [ready]);
  // Unless chosen on this device, a table on a wide screen and cards on a phone, where a table's columns run off the side.
  const view = VIEWS.includes(pref('projects.view')) ? pref('projects.view') : narrow?.matches ? 'cards' : 'table';
  const all = rows ?? [];
  const tops = all.filter((p) => !p.parentKey || !all.some((x) => x.key === p.parentKey));
  const ordered = tops.flatMap((p) => [p, ...all.filter((x) => x.parentKey === p.key)]);
  const open = all.reduce((n, p) => n + p.open, 0);
  const sub = rows ? [t('frame.projects.sub', { n: all.length }), t('frame.projects.subOpen', { n: open }), loose ? t('frame.projects.subLoose', { n: Math.max(0, loose.open - all.filter((p) => p.status !== 'Archived').reduce((n, p) => n + p.open, 0)) }) : ''].filter(Boolean).join(' · ') : '';
  const health = (/** @type {any} */ p) => { const h = healthOf(p, at); return h ? <span class={`fr-badge fr-health-${h}`}>{t(`frame.projects.health.${h}`)}</span> : null; };
  return (
    <div class="fr-screen fr-projects">
      <ScreenHead title={t('frame.section.projects')} sub={sub}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => { addForm.value = 'project'; }}><Icon name="plus" />{t('frame.form.newProject')}</button>} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.projects.search')} aria-label={t('frame.projects.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
          {VIEWS.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.projects.view.${v}`)} title={t(`frame.projects.view.${v}`)} onClick={() => setPref('projects.view', v)}>
              <Icon name={v === 'table' ? 'table' : 'cards'} />
              <span class="fr-art-views__name" aria-hidden="true">{t(`frame.projects.view.${v}`)}</span>
            </button>
          ))}
        </div>
        <button type="button" class={`fr-chip ${archived ? 'is-on' : ''}`} aria-pressed={archived} onClick={() => setArchived(!archived)}>{archived && <Icon name="check" />}{t('frame.projects.showArchived')}</button>
      </div>
      {rows && !all.length && <Empty title={q ? t('frame.articles.noMatch') : t('frame.projects.none')} text={q ? undefined : t('frame.projects.noneText')} />}
      {Boolean(all.length) && view === 'table' && (
        <div class="fr-tablewrap">
          <table class="fr-table fr-projects-table">
            <caption class="sy-visually-hidden">{t('frame.section.projects')}</caption>
            <thead><tr>{['name', 'area', 'open', 'progress', 'due', 'next', 'status'].map((c) => <th key={c} scope="col">{t(`frame.projects.col.${c}`)}</th>)}</tr></thead>
            <tbody>
              {ordered.map((p) => {
                const r = rolled(p, all);
                const inner = Boolean(p.parentKey) && all.some((x) => x.key === p.parentKey);
                return (
                  <tr key={p.key} class={inner ? 'is-inner' : ''}>
                    <th scope="row" class="fr-table__title"><span class="fr-swatch" style={p.color ? { background: p.color } : undefined} /><a href={href(projectPath(p.key))}>{p.name}</a></th>
                    <td class="fr-muted">{p.area ?? ''}</td>
                    <td class="fr-num">{p.open}</td>
                    <td><Progress pct={r.pct} label={t('frame.projects.doneOf', { done: r.done, total: r.total })} /></td>
                    <td class="fr-num">{p.dueAt ? dueWords({ dueAt: p.dueAt }, at) : ''}</td>
                    <td class="fr-muted">{p.next ? `${p.next}${p.nextDue ? ` · ${dueWords({ dueAt: p.nextDue }, at)}` : ''}` : ''}</td>
                    <td>{t(`frame.projects.status.${p.status}`)} {health(p)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {Boolean(all.length) && view === 'cards' && (
        <ul class="fr-project-cards">
          {ordered.map((p) => {
            const r = rolled(p, all);
            return (
              <li key={p.key} class="fr-project-card" style={p.color ? { borderTopColor: p.color } : undefined}>
                <a class="fr-project-card__name" href={href(projectPath(p.key))}>{p.name}</a>
                <span class="fr-hint">{[p.area, p.parentKey ? all.find((x) => x.key === p.parentKey)?.name : null, t('frame.projects.openN', { n: p.open })].filter(Boolean).join(' · ')}</span>
                <Progress pct={r.pct} label={t('frame.projects.doneOf', { done: r.done, total: r.total })} />
                {p.next && <span class="fr-hint">{t('frame.projects.nextIs', { title: p.next })}</span>}
                <span>{health(p)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
