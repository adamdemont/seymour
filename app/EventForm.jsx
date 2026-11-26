// An event you add yourself, or change after: what it is, the day, all day or its times,
// where, notes, and whether it repeats (every day, week, month or year, as for a
// birthday). Used by Add for Events and by Edit on the page of an event you added.
// core/event-form.js turns the fields into the event the library keeps.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { eventFromForm, formFromEvent, REPEATS } from '@core/event-form.js';
import { eventFromWords } from '@core/event-words.js';
import { hereZone } from './events.js';
import { Field } from './FormSheet.jsx';
import { useWords } from './words.js';

/** Today here, as YYYY-MM-DD. */
const todayIs = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Loaded the first time it's needed (app/event-form-mount.js), with its own words.
 * @param {{ from?: any, edit?: boolean, onSave: (e: any) => unknown, onCancel?: () => void }} props
 */
export function EventForm(props) {
  if (!useWords('eventform')) return null;
  return <Form {...props} />;
}

/** @param {{ from?: any, edit?: boolean, onSave: (e: any) => unknown, onCancel?: () => void }} props */
function Form({ from, edit = false, onSave, onCancel }) {
  // Edit starts from the event as it is (from: its row on the event page).
  const [f, setF] = useState(() => (from ? formFromEvent(from) : null) ?? { title: '', date: todayIs(), allDay: false, start: '', end: '', place: '', notes: '', repeat: '' });
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const set = (/** @type {Partial<typeof f>} */ v) => { setF({ ...f, ...v }); setError(null); };
  // Describe it (adding only): a line of words fills the fields below, to check and save.
  const [words, setWords] = useState('');
  const [read, setRead] = useState(/** @type {'filled' | 'noDay' | null} */ (null));
  const fill = (/** @type {Event} */ e) => {
    e.preventDefault();
    const w = eventFromWords(words, Date.now());
    if (!w) return;
    setF({ ...f, title: w.title || f.title, date: w.date ?? f.date, allDay: w.date ? w.allDay : f.allDay, start: w.start, end: w.end, place: w.place || f.place, repeat: w.repeat || f.repeat });
    setRead(w.date ? 'filled' : 'noDay');
    setError(null);
  };
  const value = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
  const save = (/** @type {Event} */ e) => {
    e.preventDefault();
    const made = eventFromForm(f, hereZone());
    if ('error' in made) { setError(made.error); return; }
    onSave(made);
  };
  return (
    <>
    {!edit && (
      <form class="fr-addform fr-eventform__words" onSubmit={fill}>
        <input class="fr-input" value={words} placeholder={t('frame.eventForm.wordsPlaceholder')} aria-label={t('frame.eventForm.words')}
          onInput={(e) => { setWords(/** @type {HTMLInputElement} */ (e.currentTarget).value); setRead(null); }} />
        <button type="submit" class="fr-btn" disabled={!words.trim()}>{t('frame.eventForm.fill')}</button>
        {read && <p class="fr-hint" role="status">{t(`frame.eventForm.read.${read}`)}</p>}
      </form>
    )}
    <form class="fr-eventform" onSubmit={save}>
      <div class="fr-eventform__grid">
        <Field label={t('frame.eventForm.title')} wide>
          <input class="fr-input" value={f.title} onInput={(e) => set({ title: value(e) })} />
        </Field>
        <Field label={t('frame.eventForm.date')}>
          <input class="fr-input" type="date" value={f.date} onInput={(e) => set({ date: value(e) })} />
        </Field>
        <label class="fr-formfield fr-formfield--check">
          <input type="checkbox" checked={f.allDay} onChange={(e) => set({ allDay: /** @type {HTMLInputElement} */ (e.currentTarget).checked })} />{t('frame.eventForm.allDay')}
        </label>
        {!f.allDay && (
          <Field label={t('frame.eventForm.start')} hint={t('frame.eventForm.startHint')}>
            <input class="fr-input" type="time" value={f.start} onInput={(e) => set({ start: value(e) })} />
          </Field>
        )}
        {!f.allDay && (
          <Field label={t('frame.eventForm.end')}>
            <input class="fr-input" type="time" value={f.end} onInput={(e) => set({ end: value(e) })} />
          </Field>
        )}
        <Field label={t('frame.eventForm.place')}>
          <input class="fr-input" value={f.place} onInput={(e) => set({ place: value(e) })} />
        </Field>
        <Field label={t('frame.eventForm.repeat')}>
          <select class="fr-select" value={f.repeat} onChange={(e) => set({ repeat: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
            {REPEATS.map((r) => <option key={r} value={r}>{t(`frame.eventForm.repeat.${r || 'none'}`)}</option>)}
          </select>
        </Field>
        <Field label={t('frame.eventForm.notes')} wide>
          <textarea class="fr-formfield__long" value={f.notes} onInput={(e) => set({ notes: /** @type {HTMLTextAreaElement} */ (e.currentTarget).value })} />
        </Field>
      </div>
      {error && <p class="fr-error" role="alert">{t(`frame.eventForm.error.${error}`)}</p>}
      <div class="fr-toolbar">
        <button type="submit" class="fr-btn fr-btn--primary">{edit ? t('frame.eventForm.save') : t('frame.eventForm.add')}</button>
        {onCancel && <button type="button" class="fr-btn fr-btn--quiet" onClick={onCancel}>{t('frame.eventForm.cancel')}</button>}
      </div>
    </form>
    </>
  );
}
