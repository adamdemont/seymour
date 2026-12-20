// A person's dates and keeping in touch (their page; the module research, Contacts top idea
// 4): a birthday, an anniversary or another yearly date, each an all-day event that repeats
// every year and shows in Events, Coming up and Countdown; and "reach out every…", a task
// that repeats counted from when you last did, so it never piles up. Nothing nags: no
// streaks, no overdue red; Tasks shows it like any other.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { nextRepeat, withFromCompletion } from '@core/task-repeat.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { say } from './toast.jsx';
import { useWords } from './words.js';
import { restoreRow } from './trash.js';
import { refreshEventDates } from './event-dates.js';
import { countdown } from './events.js';
import { dueWords, taskPath, days } from './tasks.js';
import { Icon } from './Icon.jsx';
import { dayWords, entryPath } from './journal.js';

/** How often to reach out: the rule the task repeats by (counted from when it's done), and its words. */
export const EVERY = /** @type {[string, string][]} */ ([['', 'never'], ['FREQ=WEEKLY;INTERVAL=2', 'twoWeeks'], ['FREQ=MONTHLY', 'month'],
  ['FREQ=MONTHLY;INTERVAL=3', 'threeMonths'], ['FREQ=MONTHLY;INTERVAL=6', 'sixMonths'], ['FREQ=YEARLY', 'year']]);
const KINDS = ['Birthday', 'Anniversary', 'Other'];
/** A rule as the choice it is, without "from when it's done". @param {string | null | undefined} rule */
const choiceOf = (rule) => String(rule ?? '').split(';').filter((x) => x && !/^X-FROM=/i.test(x)).join(';');

/** @param {{ p: { key: string, name: string } }} props */
export function PersonDates({ p }) {
  const ready = useWords('pdates');
  const now = Math.floor(Date.now() / 600_000) * 600_000;
  const dates = /** @type {any[]} */ (useQuery('people.dates', { key: p.key, now }).result.value ?? []);
  const touch = /** @type {any} */ (useQuery('people.touch', { key: p.key }).result.value);
  const written = /** @type {any} */ (useQuery('people.written', { key: p.key }).result.value);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState('Birthday');
  const [label, setLabel] = useState('');
  const [day, setDay] = useState('');
  if (!ready) return null;

  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const title = kind === 'Other' ? t('frame.pdates.title.Other', { name: p.name, what: label.trim() || t('frame.pdates.kind.Other') }) : t(`frame.pdates.title.${kind}`, { name: p.name });
    const made = await store.addPersonDate({ personKey: p.key, title, date: day, now: Date.now() });
    await library.change(made.changes);
    await refreshEventDates([made.key]).catch(() => 0);
    say(t('frame.pdates.added', { what: title }));
    setAdding(false); setDay(''); setLabel(''); setKind('Birthday');
  };
  const remove = async (/** @type {any} */ d) => {
    await library.change(store.trashItems([d.key], Date.now()));
    say(t('frame.pdates.removed', { what: d.title }), () => restoreRow('Posts', d.key), t('frame.undo'));
  };
  const every = async (/** @type {string} */ choice) => {
    const at = Date.now();
    if (!choice) {
      if (touch?.key) {
        await library.change(store.taskStatus(touch.key, 'Dropped', at, null, 'Open'));
        say(t('frame.pdates.touchOff', { name: p.name }), () => library.change(store.taskStatus(touch.key, 'Open', Date.now(), null, 'Dropped')), t('frame.undo'));
      }
      return;
    }
    const rule = withFromCompletion(choice, true);
    if (touch?.key) { await library.change(store.editTask(touch.key, { repeatRule: rule }, at)); return; }
    // The first one is due one interval from today, as if you'd just been in touch.
    const today = new Date(at); today.setHours(0, 0, 0, 0);
    const first = nextRepeat(rule, today.getTime(), at)?.dueAt ?? at;
    const made = store.keepInTouch({ personKey: p.key, name: p.name, title: t('frame.pdates.touchTitle', { name: p.name }), rule, dueAt: first, now: at });
    await library.change(made.changes);
    say(t('frame.pdates.touchOn', { name: p.name }));
  };
  const current = touch?.key ? choiceOf(touch.rule) : '';
  return (
    <section class="fr-saved__part fr-pdates" aria-labelledby="fr-person-dates">
      <h2 class="fr-label" id="fr-person-dates">{t('frame.pdates.title')}</h2>
      {Boolean(dates.length) && (
        <ul class="fr-rows">
          {dates.map((d) => (
            <li key={d.key} class="fr-rows__row">
              <a class="fr-saved-row__body" href={href(`/events/item/${encodeURIComponent(d.key)}${d.next ? `?at=${d.next}` : ''}`)}>
                <span>{d.title}</span>
                {d.next ? <span class="fr-rows__meta">{` · ${countdown({ startsAt: d.next, allDay: true }, now)}`}</span> : null}
              </a>
              <button type="button" class="fr-iconbtn" aria-label={t('frame.pdates.remove', { what: d.title })} onClick={() => remove(d)}><Icon name="close" /></button>
            </li>
          ))}
        </ul>
      )}
      {!adding && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.pdates.add')}</button>}
      {adding && (
        <form class="fr-addform fr-pdates__add" onSubmit={add}>
          <select class="fr-select" value={kind} aria-label={t('frame.pdates.kind')} onChange={(e) => setKind(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`frame.pdates.kind.${k}`)}</option>)}
          </select>
          {kind === 'Other' && <input class="fr-input" value={label} placeholder={t('frame.pdates.what')} aria-label={t('frame.pdates.what')} onInput={(e) => setLabel(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />}
          <input class="fr-input" type="date" value={day} aria-label={t('frame.pdates.day')} onInput={(e) => setDay(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <button type="submit" class="fr-btn fr-btn--primary" disabled={!day}>{t('frame.pdates.save')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAdding(false)}>{t('frame.pdates.cancel')}</button>
          <p class="fr-hint">{t('frame.pdates.yearHint')}</p>
        </form>
      )}
      <label class="fr-setrow fr-pdates__touch">
        <span class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.pdates.touch')}</span>
          <span class="fr-setrow__help">
            {touch?.key
              ? <a href={href(taskPath(touch.key))}>{t('frame.pdates.touchNext', { when: dueWords({ dueAt: touch.dueAt }, days()) })}</a>
              : t('frame.pdates.touchHelp')}
            {touch?.lastAt ? ` · ${t('frame.pdates.touchLast', { when: when(touch.lastAt, now) })}` : ''}
          </span>
        </span>
        {/* Not until what's set is known: a choice made sooner would start a second task. */}
        <select class="fr-select" value={current} disabled={touch == null} onChange={(e) => every(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {EVERY.map(([r, w]) => <option key={w} value={r}>{t(`frame.pdates.every.${w}`)}</option>)}
        </select>
      </label>
      {/* How often you've written about them (the module research, Contacts quick wins). */}
      {written?.n > 0 && (
        <p class="fr-hint fr-pdates__written">
          {t('frame.pdates.written', { n: written.n })}
          {written.lastKey ? <>{' · '}<a href={href(entryPath(written.lastKey))}>{t('frame.pdates.writtenLast', { day: dayWords(written.last) })}</a></> : null}
        </p>
      )}
    </section>
  );
}
