// Courses (Education; modules redesign, December 15; prototype "Courses"): what you're
// learning, what you plan to and what you finished, on commons Courses and PersonCourses.
// Tabs In progress, Planned and Completed. A course in progress shows how far along you are
// and what's next; finishing one dates it.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as career from '@db/v2/store-career.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';
import { when } from '../partial-dates.js';

/** @typedef {{ key: string, courseKey: string, name: string, provider: string, url: string | null, hours: number | null, status: string, start: string | null, done: string | null, percent: number | null, next: string | null, cert: string | null }} Course */

const TABS = /** @type {const} */ ({ now: 'In Progress', planned: 'Planned', done: 'Completed' });
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function CoursesScreen() {
  const ready = useWords('courses');
  const rows = /** @type {Course[] | null} */ (useQuery('career.courses').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useView('courses');
  const tab = /** @type {keyof typeof TABS} */ (Object.keys(TABS).find((x) => x === route.value.params.tab) ?? 'now');
  if (!ready || rows === null) return <div class="fr-screen fr-resume fr-g-education" />;
  const shown = rows.filter((c) => c.status === TABS[tab]);
  const count = (/** @type {string} */ s) => rows.filter((c) => c.status === s).length;
  return (
    <div class="fr-screen fr-resume fr-g-education">
      <ScreenHead title={t('frame.section.courses')} sub={t('frame.courses.sub', { now: count('In Progress'), done: count('Completed') })}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.courses.add')}</button>} />
      <ModuleTabs base="/courses" module="learning" label={t('frame.section.courses')} current={tab}
        tabs={Object.entries(TABS).map(([id, s]) => ({ id, label: t(`frame.courses.tab.${id}`), n: count(s) }))} view={{ value: view, onChange: setView }} />
      <CourseForm key={tab} open={adding} status={TABS[tab]} onClose={() => setAdding(false)} />
      {shown.length ? view === 'table' ? <CoursesTable rows={shown} label={t(`frame.courses.tab.${tab}`)} /> : <ul class="fr-resume__list">{shown.map((c) => <CourseRow key={c.key} c={c} />)}</ul>
        : <Empty title={t(`frame.courses.empty.${tab}.title`)} text={t(`frame.courses.empty.${tab}.text`)} />}
    </div>
  );
}

/** Courses as a table you change in place (app/EditTable.jsx). @param {{ rows: Course[], label: string }} props */
function CoursesTable({ rows, label }) {
  const statusWord = (/** @type {unknown} */ v) => t(`frame.courses.tab.${Object.entries(TABS).find(([, s]) => s === v)?.[0] ?? 'planned'}`);
  /** @type {import('../EditTable.jsx').Column<Course>[]} */
  const columns = [
    { id: 'name', label: t('frame.courses.name'), type: 'text', get: (c) => c.name, required: true, maxLength: 200 },
    { id: 'status', label: t('frame.courses.status'), type: 'select', get: (c) => c.status, required: true,
      options: Object.values(TABS).map((s) => /** @type {[string, string]} */ ([s, statusWord(s)])), show: (_, v) => statusWord(v) },
    { id: 'percent', label: t('frame.courses.col.percent'), type: 'number', get: (c) => c.percent, min: 0, max: 100, show: (_, v) => (typeof v === 'number' ? `${v}%` : '') },
    { id: 'next', label: t('frame.courses.col.next'), type: 'text', get: (c) => c.next, maxLength: 200 },
    { id: 'start', label: t('frame.courses.col.start'), type: 'date', get: (c) => c.start, show: (_, v) => (typeof v === 'string' ? when(v) : '') },
  ];
  return <EditTable label={label} rows={rows} rowKey={(c) => c.key} rowName={(c) => c.name} columns={columns}
    save={(c, p, undo) => undo && 'status' in p ? [
      { o: 'set', t: 'PersonCourses', k: c.key, v: { Status: c.status, StartDate: c.start, CompletedDate: c.done, ProgressPercent: c.percent, NextStep: c.next } },
      ...('name' in p ? [/** @type {import('@db/v2/store.js').Change} */ ({ o: 'set', t: 'Courses', k: c.courseKey, v: { Name: String(p.name) } })] : []),
    ] : [
      ...('name' in p ? [/** @type {import('@db/v2/store.js').Change} */ ({ o: 'set', t: 'Courses', k: c.courseKey, v: { Name: String(p.name) } })] : []),
      ...('status' in p ? career.courseStatus(c.key, String(p.status), today(), /** @type {string | null} */ (p.start ?? c.start)) : []),
      ...('percent' in p || 'next' in p ? career.courseProgress(c.key, { ...('percent' in p ? { percent: /** @type {number | null} */ (p.percent) } : {}), ...('next' in p ? { next: /** @type {string | null} */ (p.next) } : {}) }) : []),
      ...('start' in p ? [/** @type {import('@db/v2/store.js').Change} */ ({ o: 'set', t: 'PersonCourses', k: c.key, v: { StartDate: p.start } })] : []),
    ]} />;
}

/** @param {{ c: Course }} props */
function CourseRow({ c }) {
  const [next, setNext] = useState(c.next ?? '');
  const set = (/** @type {string} */ s) => {
    library.change(career.courseStatus(c.key, s, today(), c.start));
    say(t(`frame.courses.moved.${s}`, { name: c.name }));
  };
  const meta = [c.provider, c.hours ? t('frame.courses.hours', { n: c.hours }) : '',
    c.status === 'Completed' && c.done ? t('frame.courses.finished', { date: when(c.done) }) : c.start ? t('frame.courses.started', { date: when(c.start) }) : ''].filter(Boolean);
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{c.name}</a> : c.name}</div>
        <div class="fr-resume__meta">{meta.join(' · ')}</div>
        {c.status === 'In Progress' && <>
          <div class="fr-lists__bar" role="progressbar" aria-label={t('frame.courses.progressOf', { name: c.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.percent ?? 0}><span style={{ width: `${c.percent ?? 0}%` }} /></div>
          <div class="fr-courses__progress">
            <label>{t('frame.courses.percent')} <input class="fr-input fr-courses__pct" type="number" min="0" max="100" step="5" value={c.percent ?? 0}
              onChange={(e) => library.change(career.courseProgress(c.key, { percent: Number(val(e)) || 0 }))} /></label>
            <label class="fr-courses__next">{t('frame.courses.next')} <input class="fr-input" type="text" maxLength={200} value={next} placeholder={t('frame.courses.nextPlaceholder')}
              onInput={(e) => setNext(val(e))} onBlur={() => next !== (c.next ?? '') && library.change(career.courseProgress(c.key, { next }))} /></label>
          </div>
        </>}
      </div>
      <div class="fr-resume__acts">
        {c.status === 'Planned' && <button type="button" class="fr-btn fr-btn--primary" onClick={() => set('In Progress')}><Icon name="play" />{t('frame.courses.start')}</button>}
        {c.status === 'In Progress' && <button type="button" class="fr-btn fr-btn--primary" onClick={() => set('Completed')}><Icon name="done" />{t('frame.courses.finish')}</button>}
        {c.status === 'Completed' && <button type="button" class="fr-btn" onClick={() => set('In Progress')}><Icon name="restart" />{t('frame.courses.reopen')}</button>}
        <ConfirmButton icon="trash" label={t('frame.courses.remove')} confirm={t('frame.courses.removeConfirm')} onConfirm={() => {
          library.change(career.trashRow('PersonCourses', c.key, Date.now()));
          say(t('frame.courses.removed', { name: c.name }), () => restoreRow('PersonCourses', c.key), t('frame.undo'));
        }} />
      </div>
    </li>
  );
}

/** @param {{ open: boolean, status: string, onClose: () => void }} props */
function CourseForm({ open, status, onClose }) {
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  const courses = /** @type {{ key: string }[]} */ (useQuery('career.courseNames').result.value ?? []);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [url, setUrl] = useState('');
  const [hours, setHours] = useState('');
  const [state, setState] = useState(status === 'Completed' ? 'Planned' : status);
  const [next, setNext] = useState('');
  const reset = () => { setName(''); setProvider(''); setUrl(''); setHours(''); setNext(''); };
  const save = () => {
    const pk = career.orgKey(provider);
    library.change(career.addCourse({ name, provider: { name: provider, exists: orgs.some((o) => o.key === pk) }, courseExists: courses.some((c) => c.key === career.courseKey(pk, name)),
      url, hours: hours ? Number(hours) : null, status: state, start: state === 'In Progress' ? today() : null, next }, Date.now()).changes);
    say(t('frame.courses.added', { name: name.trim() }));
    reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-courseform" title={t('frame.courses.add')} onSubmit={save} onClear={reset} submit={t('frame.courses.addIt')} canSubmit={!!name.trim() && !!provider.trim()}>
      <Field label={t('frame.courses.name')} wide><input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" placeholder={t('frame.courses.namePlaceholder')} onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.courses.provider')}>
        <input class="fr-input" type="text" value={provider} maxLength={200} required autoComplete="off" list="fr-providers" placeholder={t('frame.courses.providerPlaceholder')} onInput={(e) => setProvider(val(e))} />
        <datalist id="fr-providers">{orgs.map((o) => <option key={o.key} value={o.name} />)}</datalist>
      </Field>
      <Field label={t('frame.courses.status')}>
        <select class="fr-select" value={state} onChange={(e) => setState(val(e))}>
          <option value="Planned">{t('frame.courses.tab.planned')}</option>
          <option value="In Progress">{t('frame.courses.tab.now')}</option>
        </select>
      </Field>
      <Field label={t('frame.courses.link')} wide><input class="fr-input" type="url" value={url} placeholder="https://" onInput={(e) => setUrl(val(e))} /></Field>
      <Field label={t('frame.courses.hoursLabel')}><input class="fr-input" type="number" inputMode="decimal" min="0" max="2000" step="0.5" value={hours} onInput={(e) => setHours(val(e))} /></Field>
      {state === 'In Progress' && <Field label={t('frame.courses.next')}><input class="fr-input" type="text" value={next} maxLength={200} placeholder={t('frame.courses.nextPlaceholder')} onInput={(e) => setNext(val(e))} /></Field>}
    </FormSheet>
  );
}
