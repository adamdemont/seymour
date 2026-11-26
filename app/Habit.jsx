// Gentle habits (5.3.6; the module research, Journal and routines top idea 14, added November
// 26): a task you mean to do so many times a week, not every day. On a task's page, the Habit
// row: not a habit, or once to seven times a week, and a break. Tasks' Habits list shows each
// one's week as seven days you can mark Done, Skip or Rest, how many of this week's are done,
// and the share of recent weeks you kept: never a streak, so a bad week is one week, not a
// reset. Checking a habit off anywhere in Tasks marks today done (app/tasks.js toggleDone).

import { t, getFormatLocale } from '@core/catalog.js';
import { weekOf, tally, keptWeeks, dayKey } from '@core/habit.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { useWords } from './words.js';
import { pref } from './prefs.js';
import { taskPath } from './tasks.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

const WEEKS = 8;
const CYCLE = /** @type {const} */ ([null, 'Done', 'Skip', 'Rest']);
const weekStart = () => Number(pref('tasks.weekStart')) || 0;

/** A habit's day marked (or cleared, at null), the row read fresh so it's made once. @param {string} key @param {string} day @param {'Done' | 'Skip' | 'Rest' | null} kind */
export async function markDay(key, day, kind) {
  const now = /** @type {any} */ (await library.query('habits.mark', { key, day }));
  await library.change(store.markHabit(key, day, kind, Boolean(now?.saved), Date.now()));
  return /** @type {'Done' | 'Skip' | 'Rest' | null} */ (now?.kind ?? null);
}

/** Today done, or not, for a habit checked off in a list, with Undo. @param {{ key: string, title: string }} x */
export async function habitToday(x) {
  const day = dayKey(new Date());
  const was = /** @type {any} */ (await library.query('habits.mark', { key: x.key, day }))?.kind ?? null;
  const to = was === 'Done' ? null : 'Done';
  await markDay(x.key, day, to);
  say(t(to ? 'frame.tasks.habitDone' : 'frame.tasks.habitUndone', { title: x.title }), () => markDay(x.key, day, was));
}

/** The Habit row on a task's page. @param {{ x: any }} props */
export function HabitRow({ x }) {
  const ready = useWords('habit');
  const h = /** @type {any} */ (useQuery('habits.of', { key: x.key }).result.value);
  if (!ready) return null;
  const set = async (/** @type {string} */ v) => {
    const per = v ? Number(v) : null;
    const now = /** @type {any} */ (await library.query('habits.of', { key: x.key }));
    await library.change(store.taskHabit(x.key, per, Boolean(now?.saved), Date.now()));
  };
  const on = h?.perWeek != null;
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-task-habit">{t('frame.habit.label')}</span></span>
      <span class="fr-task-field__value">
        <select class="fr-select" value={on ? String(h.perWeek) : ''} aria-labelledby="fr-task-habit" onChange={(e) => set(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.habit.none')}</option>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={String(n)}>{t('frame.habit.perWeek', { n })}</option>)}
        </select>
        {on && <BreakButton x={x} paused={h.pausedAt != null} />}
        {on && <a class="fr-btn fr-btn--quiet" href={href('/tasks?list=habits')}>{t('frame.habit.see')}</a>}
        <span class="fr-hint">{t('frame.habit.help')}</span>
      </span>
    </div>
  );
}

/** A break, or back from it. @param {{ x: { key: string }, paused: boolean }} props */
function BreakButton({ x, paused }) {
  return (
    <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={paused} onClick={() => library.change(store.pauseHabit(x.key, !paused, Date.now()))}>
      {t(paused ? 'frame.habit.resume' : 'frame.habit.pause')}
    </button>
  );
}

/** Tasks' Habits list: each habit's week, this week's count, and the weeks kept. */
export function Habits() {
  const ready = useWords('habit');
  const today = dayKey(new Date());
  const start = weekStart();
  const week = weekOf(today, start);
  const first = new Date(`${week[0]}T00:00`);
  const from = dayKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7 * WEEKS));
  const rows = /** @type {any[] | undefined} */ (useQuery('habits.list', { from, to: week[6] }).result.value);
  if (!ready || !rows) return null;
  return (
    <ul class="fr-habits" aria-label={t('frame.tasks.list.habits')}>
      {rows.map((h) => <HabitCard key={h.key} h={h} week={week} today={today} start={start} />)}
    </ul>
  );
}

/** @param {{ h: any, week: string[], today: string, start: number }} props */
function HabitCard({ h, week, today, start }) {
  /** @type {Record<string, string>} */ const marks = h.marks ? JSON.parse(h.marks) : {};
  const paused = h.pausedAt != null;
  const now = tally(week, marks, h.perWeek);
  const kept = paused ? null : keptWeeks({ today, weekStart: start, perWeek: h.perWeek, since: dayKey(new Date(h.since)), marks, weeks: WEEKS });
  const dayName = new Intl.DateTimeFormat(getFormatLocale(), { weekday: 'narrow' });
  const longDay = new Intl.DateTimeFormat(getFormatLocale(), { weekday: 'long', month: 'long', day: 'numeric' });
  const at = (/** @type {string} */ d) => new Date(`${d}T00:00`);
  const next = (/** @type {string} */ d) => CYCLE[(CYCLE.indexOf(/** @type {any} */ (marks[d] ?? null)) + 1) % CYCLE.length];
  return (
    <li class={`fr-habit ${paused ? 'is-paused' : ''}`}>
      <div class="fr-habit__head">
        <a class="fr-habit__title" href={href(taskPath(h.key))}>{h.title}</a>
        <span class="fr-hint">{t('frame.habit.perWeek', { n: h.perWeek })}</span>
      </div>
      {paused ? <p class="fr-hint">{t('frame.habit.onBreak')}</p> : <>
        <div class="fr-habit__week" role="group" aria-label={t('frame.habit.week')}>
          {week.map((d) => {
            const later = until(today, d);
            const state = later ? 'later' : (marks[d] ?? 'none');
            return (
              <button key={d} type="button" class={`fr-habit__day is-${state.toLowerCase()} ${d === today ? 'is-today' : ''}`} disabled={later}
                aria-label={t('frame.habit.day', { day: longDay.format(at(d)), state: t(`frame.habit.state.${state}`) })}
                title={t(`frame.habit.state.${state}`)} onClick={() => markDay(h.key, d, next(d))}>
                <span aria-hidden="true">{dayName.format(at(d))}</span>
              </button>
            );
          })}
        </div>
        <p class="fr-hint fr-habit__now" role="status">{now.kept ? t('frame.habit.keptWeek', { n: now.done }) : t('frame.habit.thisWeek', { done: now.done, need: now.need })}</p>
        <div class="fr-habit__today">
          <button type="button" class={`fr-btn ${marks[today] === 'Done' ? '' : 'fr-btn--primary'}`} aria-pressed={marks[today] === 'Done'}
            onClick={() => markDay(h.key, today, marks[today] === 'Done' ? null : 'Done')}><Icon name="check" />{t('frame.habit.doneToday')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={marks[today] === 'Skip'} onClick={() => markDay(h.key, today, marks[today] === 'Skip' ? null : 'Skip')}>{t('frame.habit.skipToday')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={marks[today] === 'Rest'} onClick={() => markDay(h.key, today, marks[today] === 'Rest' ? null : 'Rest')}>{t('frame.habit.restToday')}</button>
        </div>
        {kept ? <p class="fr-hint fr-habit__kept">{t('frame.habit.kept', { kept: kept.kept, of: kept.of })}
          <span class="fr-habit__bar" aria-hidden="true"><span style={{ width: `${Math.round((100 * kept.kept) / kept.of)}%` }} /></span></p>
          : <p class="fr-hint">{t('frame.habit.firstWeek')}</p>}
      </>}
      <BreakButton x={h} paused={paused} />
    </li>
  );
}

/** Whether a day is still to come. @param {string} today @param {string} d */
const until = (today, d) => d.localeCompare(today) > 0;
