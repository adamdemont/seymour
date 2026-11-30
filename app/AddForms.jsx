// The add forms as overlays (asked for November 19): a new task, project or journal
// entry with all its details at once, over the screen you're on. A click outside, Escape
// or "Close, keep it" closes the form and keeps what you typed (app/drafts.js) until you
// add it or press Clear. Tasks' quick-add box stays, with Details to carry on in the form.

import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { REPEATS } from '@core/task-repeat.js';
import { library, useQuery } from './library.js';
import { pref } from './prefs.js';
import { navigate } from './router.js';
import { say } from './toast.jsx';
import { FormSheet, Field } from './FormSheet.jsx';
import { draftOf, setDraft, clearDraft } from './drafts.js';
import { dayStart, dayValue, defaultReminders, PROJECT_COLORS } from './tasks.js';

/** Which add form is open: task, project or entry; null when none. */
export const addForm = signal(/** @type {null | 'task' | 'project' | 'entry'} */ (null));
const close = () => { addForm.value = null; };

const ESTIMATES = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240];
const REMINDERS = [0, 10, 60, 1440];
const REPEAT_KEYS = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
/** Typed tags, as names: "#home, errands" → ["home", "errands"]. @param {string} text */
const tagNames = (text) => [...new Set(String(text ?? '').split(/[,\n]/).map((x) => x.trim().replace(/^#/, '')).filter(Boolean))];

/** The changes that file a thing under tags by name, making the new ones. */
function tagChanges(/** @type {string[]} */ names, /** @type {any[]} */ known, /** @type {(tagKey: string) => any[]} */ apply, /** @type {number} */ now) {
  /** @type {any[]} */ const changes = [];
  for (const name of names) {
    const hit = known.find((g) => g.name.toLowerCase() === name.toLowerCase());
    let key = hit?.key;
    if (!key) { const made = store.addTag({ name, now }); changes.push(...made.changes); key = made.key; }
    changes.push(...apply(/** @type {string} */ (key)));
  }
  return changes;
}

/** All three, mounted once by the frame. */
export function AddForms() {
  return (
    <>
      <TaskForm />
      <ProjectForm />
      <EntryForm />
    </>
  );
}

/* ------------------------------------------------------------------ a task */

/**
 * Opens the task form with what the quick-add box worked out, kept in the form's draft.
 * @param {import('@core/quick-add.js').Quick} q
 */
export function openTaskForm(q) {
  setDraft('task', {
    title: q.title, due: q.dueAt != null ? dayValue(q.dueAt) : '', time: q.dueAt != null && q.dueHasTime ? new Date(q.dueAt).toTimeString().slice(0, 5) : '',
    priority: q.priority || 0, estimate: q.estimate || '', someday: Boolean(q.someday), tags: q.tags.join(', '),
    repeat: Object.entries(REPEATS).find(([, r]) => r === q.repeat)?.[0] ?? '', project: '',
  });
  addForm.value = 'task';
}

function TaskForm() {
  const d = draftOf('task').value;
  const projects = /** @type {any[]} */ (useQuery('tasks.projects').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const [busy, setBusy] = useState(false);
  const set = (/** @type {string} */ k) => (/** @type {Event} */ e) => {
    const el = /** @type {HTMLInputElement} */ (e.currentTarget);
    setDraft('task', { [k]: el.type === 'checkbox' ? el.checked : el.value });
  };
  const add = async () => {
    const title = String(d.title ?? '').trim();
    if (!title) return;
    setBusy(true);
    const now = Date.now();
    const day = d.due ? dayStart(d.due) : null;
    const [h, m] = String(d.time ?? '').split(':').map(Number);
    const dueAt = day != null && d.time ? day + ((h || 0) * 60 + (m || 0)) * 60_000 : day;
    const made = store.addTask({ title, now, notes: String(d.notes ?? '').trim() || null, dueAt, dueHasTime: Boolean(day != null && d.time), startAt: d.start ? dayStart(d.start) : null,
      someday: Boolean(d.someday) && dueAt == null, priority: Number(d.priority) || 0, estimateMinutes: Number(d.estimate) || null, projectKey: d.project || null });
    const changes = [...made.changes];
    if (d.repeat && REPEATS[d.repeat]) changes.push(...store.editTask(made.key, { repeatRule: REPEATS[d.repeat] }, now).filter((c) => c.t === 'Tasks'));
    const reminder = d.reminder === '' || d.reminder == null ? (dueAt != null ? defaultReminders() : null) : [Number(d.reminder)];
    if (dueAt != null && reminder) changes.push(...store.editTask(made.key, { reminders: reminder }, now));
    changes.push(...tagChanges(tagNames(d.tags), tags, (k) => store.tagTask(made.key, k, true, now), now));
    await library.change(changes);
    setBusy(false);
    clearDraft('task');
    close();
    say(t('frame.form.taskAdded', { title }), () => navigate(`/tasks/${encodeURIComponent(made.key)}`), t('frame.form.open'));
  };
  return (
    <FormSheet open={addForm.value === 'task'} onClose={close} id="fr-taskform" title={t('frame.form.newTask')} onSubmit={add} onClear={() => clearDraft('task')}
      submit={t('frame.tasks.add')} canSubmit={Boolean(String(d.title ?? '').trim())} busy={busy}>
      <Field label={t('frame.form.title')} wide>
        <input class="fr-input" type="text" value={d.title ?? ''} onInput={set('title')} autoComplete="off" autoFocus />
      </Field>
      <Field label={t('frame.tasks.col.project')}>
        <select class="fr-select" value={d.project ?? ''} onChange={set('project')}>
          <option value="">{t('frame.form.noProject')}</option>
          {projects.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
      </Field>
      <Field label={t('frame.tasks.col.priority')}>
        <select class="fr-select" value={String(d.priority ?? 0)} onChange={set('priority')}>
          {[0, 1, 2, 3, 4].map((p) => <option key={p} value={p}>{t(`frame.tasks.priority.${p}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.tasks.col.due')}>
        <input class="fr-input" type="date" value={d.due ?? ''} onChange={set('due')} />
      </Field>
      <Field label={t('frame.form.dueTime')}>
        <input class="fr-input" type="time" value={d.time ?? ''} disabled={!d.due} onChange={set('time')} />
      </Field>
      <Field label={t('frame.tasks.col.start')} hint={t('frame.form.startHint')}>
        <input class="fr-input" type="date" value={d.start ?? ''} onChange={set('start')} />
      </Field>
      <Field label={t('frame.tasks.col.estimate')}>
        <select class="fr-select" value={String(d.estimate ?? '')} onChange={set('estimate')}>
          <option value="">{t('frame.form.none')}</option>
          {ESTIMATES.map((m) => <option key={m} value={m}>{t('frame.form.minutes', { n: m })}</option>)}
        </select>
      </Field>
      <Field label={t('frame.form.repeat')}>
        <select class="fr-select" value={d.repeat ?? ''} onChange={set('repeat')}>
          <option value="">{t('frame.form.noRepeat')}</option>
          {REPEAT_KEYS.map((k) => <option key={k} value={k}>{t(`frame.form.repeat.${k}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.form.reminder')}>
        <select class="fr-select" value={d.reminder ?? ''} disabled={!d.due} onChange={set('reminder')}>
          <option value="">{t('frame.form.reminderDefault')}</option>
          {REMINDERS.map((m) => <option key={m} value={m}>{t(`frame.form.reminder.${m}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.tasks.col.tags')} hint={t('frame.form.tagsHint')}>
        <input class="fr-input" type="text" value={d.tags ?? ''} onInput={set('tags')} autoComplete="off" list="fr-form-tags" />
      </Field>
      <label class="fr-formfield fr-formfield--check">
        <input type="checkbox" checked={Boolean(d.someday)} disabled={Boolean(d.due)} onChange={set('someday')} />
        <span>{t('frame.tasks.someday')}</span>
      </label>
      <Field label={t('frame.form.notes')} wide>
        <textarea value={d.notes ?? ''} onInput={set('notes')} />
      </Field>
      <datalist id="fr-form-tags">{tags.map((g) => <option key={g.key} value={g.name} />)}</datalist>
    </FormSheet>
  );
}

/* ------------------------------------------------------------------ a project */


function ProjectForm() {
  const d = draftOf('project').value;
  const templates = /** @type {any[]} */ (useQuery('projects.templates').result.value ?? []);
  const [busy, setBusy] = useState(false);
  const set = (/** @type {string} */ k) => (/** @type {Event} */ e) => setDraft('project', { [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value });
  const chosen = templates.find((x) => x.key === d.template) ?? null;
  const asks = chosen ? store.placeholdersOf(chosen) : [];
  const answers = /** @type {Record<string, string>} */ (d.answers ?? {});
  const ready = chosen ? asks.every((k) => answers[k]?.trim()) : Boolean(String(d.name ?? '').trim());
  const add = async () => {
    if (!ready) return;
    setBusy(true);
    const now = Date.now();
    let key;
    if (chosen) {
      const made = store.useTemplate(chosen, Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v.trim()])), /** @type {number} */ ((d.start ? dayStart(d.start) : null) ?? dayStart(dayValue(now))), now);
      await library.change(made.changes);
      key = made.key;
    } else {
      const made = store.addProject({ name: String(d.name), now, area: String(d.area ?? '').trim() || null, notes: String(d.notes ?? '').trim() || null,
        dueAt: d.due ? dayStart(d.due) : null, color: d.color || null });
      await library.change(made.changes);
      key = made.key;
    }
    setBusy(false);
    clearDraft('project');
    close();
    navigate(`/projects/${encodeURIComponent(key)}`);
  };
  return (
    <FormSheet open={addForm.value === 'project'} onClose={close} id="fr-projectform" title={t('frame.form.newProject')} onSubmit={add} onClear={() => clearDraft('project')}
      submit={t('frame.projects.addButton')} canSubmit={ready} busy={busy}>
      {templates.length > 0 && (
        <Field label={t('frame.projects.fromTemplate')} wide>
          <select class="fr-select" value={d.template ?? ''} onChange={(e) => setDraft('project', { template: /** @type {HTMLSelectElement} */ (e.currentTarget).value, answers: {} })}>
            <option value="">{t('frame.projects.noTemplate')}</option>
            {templates.map((x) => <option key={x.key} value={x.key}>{t('frame.projects.templateNamed', { name: x.name })}</option>)}
          </select>
        </Field>
      )}
      {chosen ? (
        <>
          {asks.map((k) => (
            <Field key={k} label={k}>
              <input class="fr-input" type="text" value={answers[k] ?? ''} onInput={(e) => setDraft('project', { answers: { ...answers, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value } })} />
            </Field>
          ))}
          <Field label={t('frame.projects.startsOn')}>
            <input class="fr-input" type="date" value={d.start ?? ''} onChange={set('start')} />
          </Field>
        </>
      ) : (
        <>
          <Field label={t('frame.projects.name')} wide>
            <input class="fr-input" type="text" value={d.name ?? ''} onInput={set('name')} autoComplete="off" autoFocus />
          </Field>
          <Field label={t('frame.form.area')} hint={t('frame.form.areaHint')}>
            <input class="fr-input" type="text" value={d.area ?? ''} onInput={set('area')} autoComplete="off" />
          </Field>
          <Field label={t('frame.tasks.col.due')}>
            <input class="fr-input" type="date" value={d.due ?? ''} onChange={set('due')} />
          </Field>
          <fieldset class="fr-formfield is-wide fr-colors-field">
            <legend class="fr-label">{t('frame.form.color')}</legend>
            <div class="fr-colors" role="radiogroup" aria-label={t('frame.form.color')}>
              {PROJECT_COLORS.map((c, n) => (
                <button key={c} type="button" role="radio" class="fr-colors__one" style={{ background: c }} aria-checked={d.color === c}
                  aria-label={t('frame.form.colorN', { n: n + 1 })} onClick={() => setDraft('project', { color: d.color === c ? '' : c })} />
              ))}
            </div>
          </fieldset>
          <Field label={t('frame.form.notes')} wide>
            <textarea value={d.notes ?? ''} onInput={set('notes')} />
          </Field>
        </>
      )}
    </FormSheet>
  );
}

/* ------------------------------------------------------------------ a journal entry */

/** Opens the entry form, for a day if given. @param {string} [day] */
export function openEntryForm(day) {
  if (day) setDraft('entry', { date: day });
  addForm.value = 'entry';
}

function EntryForm() {
  const d = draftOf('entry').value;
  const cats = /** @type {any[]} */ (useQuery('panel.categories').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const [busy, setBusy] = useState(false);
  const set = (/** @type {string} */ k) => (/** @type {Event} */ e) => setDraft('entry', { [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value });
  const status = d.status ?? (pref('journal.newStatus') === 'Draft' ? 'Draft' : 'Final');
  const ready = Boolean(String(d.title ?? '').trim() || String(d.body ?? '').trim());
  const add = async () => {
    if (!ready) return;
    setBusy(true);
    const now = Date.now();
    const made = store.addJournalEntry({ date: d.date || dayValue(now), title: String(d.title ?? '').trim() || null, body: String(d.body ?? ''), status, categoryKey: d.category || null, now });
    const changes = [...made.changes, ...tagChanges(tagNames(d.tags), tags, (k) => store.tagJournal(made.key, k, true, now), now)];
    await library.change(changes);
    setBusy(false);
    clearDraft('entry');
    close();
    say(t('frame.form.entrySaved'), () => navigate(`/journal/${encodeURIComponent(made.key)}`), t('frame.form.open'));
  };
  return (
    <FormSheet open={addForm.value === 'entry'} onClose={close} id="fr-entryform" title={t('frame.form.newEntry')} onSubmit={add} onClear={() => clearDraft('entry')}
      submit={t('frame.form.save')} canSubmit={ready} busy={busy}>
      <Field label={t('frame.form.titleOptional')} wide>
        <input class="fr-input" type="text" value={d.title ?? ''} onInput={set('title')} autoComplete="off" autoFocus />
      </Field>
      {/* What you write comes next to its title; the day, status, category and tags after it. */}
      <Field label={t('frame.form.text')} wide hint={t('frame.form.textHint')}>
        <textarea class="fr-formfield__long" value={d.body ?? ''} onInput={set('body')} />
      </Field>
      <Field label={t('frame.form.day')}>
        <input class="fr-input" type="date" value={d.date ?? dayValue(Date.now())} onChange={set('date')} />
      </Field>
      <Field label={t('frame.form.status')}>
        <select class="fr-select" value={status} onChange={set('status')}>
          <option value="Final">{t('frame.journal.final')}</option>
          <option value="Draft">{t('frame.journal.draft')}</option>
        </select>
      </Field>
      <Field label={t('frame.form.category')}>
        <select class="fr-select" value={d.category ?? ''} onChange={set('category')}>
          <option value="">{t('frame.form.noCategory')}</option>
          {cats.map((c) => <option key={c.key} value={c.key}>{c.parentKey ? `${cats.find((p) => p.key === c.parentKey)?.name ?? ''} / ${c.name}` : c.name}</option>)}
        </select>
      </Field>
      <Field label={t('frame.tasks.col.tags')} hint={t('frame.form.tagsHint')}>
        <input class="fr-input" type="text" value={d.tags ?? ''} onInput={set('tags')} autoComplete="off" list="fr-form-tags" />
      </Field>
    </FormSheet>
  );
}
