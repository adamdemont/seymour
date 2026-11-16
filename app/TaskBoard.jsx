// Tasks as a Board and on a Calendar (5.4; R8 step 3). The Board's columns are statuses
// (To do, Doing, Waiting, Done), or a project's sections on its page; the Calendar is a
// month with tasks on their due days beside Events' events. Dragging a card to another
// column or day moves it; each card also has its own control for the same move, for the
// keyboard and for phones.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { formatDate, timeOfDay } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { pref } from './prefs.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { isDone, taskPath, dueWords, dayValue, dayStart, days } from './tasks.js';

const STATUS_COLUMNS = ['Open', 'Doing', 'Waiting', 'Done'];
const DRAG = 'application/x-seymour-task';

/** One card: its title, due date and project, and a control to move it. @param {{ x: any, at: ReturnType<typeof days>, move: any }} props */
function Card({ x, at, move }) {
  return (
    <li class={`fr-board__card ${isDone(x) ? 'is-done' : ''}`} draggable onDragStart={(e) => { e.dataTransfer?.setData(DRAG, x.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}>
      <a class="fr-board__title" href={href(taskPath(x.key))}>{x.title}</a>
      <span class="fr-hint">{[dueWords(x, at), x.project].filter(Boolean).join(' · ')}</span>
      {move}
    </li>
  );
}

/**
 * The Board: a column for each status, or for each of a project's sections.
 * @param {{ rows: any[], sections?: string[] | null }} props sections: a project's, to group by them
 */
export function TaskBoard({ rows, sections = null }) {
  const at = days();
  const [over, setOver] = useState(/** @type {string | null} */ (null));
  const bySection = Array.isArray(sections);
  const columns = bySection ? [...(sections ?? []), ''] : STATUS_COLUMNS;
  const inColumn = (/** @type {any} */ x, /** @type {string} */ c) => (bySection ? (x.section ?? '') === c : (x.status === 'Dropped' ? 'Done' : x.status) === c);
  const moveTo = (/** @type {any} */ x, /** @type {string} */ c) => {
    if (inColumn(x, c)) return;
    if (bySection) library.change(store.editTask(x.key, { projectSection: c || null }));
    else library.change(store.taskStatus(x.key, c, Date.now(), null, x.status));
  };
  const name = (/** @type {string} */ c) => (bySection ? c || t('frame.projects.noSection') : t(`frame.tasks.status.${c}`));
  return (
    <div class="fr-board">
      {columns.map((c) => {
        const list = rows.filter((x) => inColumn(x, c));
        return (
          <section key={c || '-'} class={`fr-board__col ${over === c ? 'is-over' : ''}`} aria-labelledby={`fr-board-${c || 'none'}`}
            onDragOver={(e) => { if (e.dataTransfer?.types.includes(DRAG)) { e.preventDefault(); setOver(c); } }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const k = e.dataTransfer?.getData(DRAG); const x = rows.find((r) => r.key === k); if (x) moveTo(x, c); }}>
            <h2 class="fr-label" id={`fr-board-${c || 'none'}`}>{name(c)} <span class="fr-muted fr-num">{list.length}</span></h2>
            <ul class="fr-board__list">
              {list.map((x) => (
                <Card key={x.key} x={x} at={at} move={(
                  <select class="fr-select fr-board__move" value={c} aria-label={t('frame.tasks.moveTask', { title: x.title })}
                    onChange={(e) => moveTo(x, /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                    {columns.map((o) => <option key={o || '-'} value={o}>{name(o)}</option>)}
                  </select>
                )} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The month's grid: six weeks from the week's first day (Settings). @param {number} month the first of the month */
function grid(month) {
  const ws = Number(pref('tasks.weekStart')) || 0;
  const first = new Date(month);
  first.setDate(1 - ((first.getDay() - ws + 7) % 7));
  return Array.from({ length: 42 }, (_, i) => { const d = new Date(first); d.setDate(first.getDate() + i); return d.getTime(); });
}

/**
 * The Calendar: a month of tasks on their due days, beside Events' events.
 * @param {{ rows: any[] }} props open tasks with a due date
 */
export function TaskCalendar({ rows }) {
  const at = days();
  const [month, setMonth] = useState(() => { const d = new Date(at.today); d.setDate(1); return d.getTime(); });
  const [over, setOver] = useState(/** @type {number | null} */ (null));
  const cells = grid(month);
  const lo = cells[0];
  const hi = new Date(cells[41]).setDate(new Date(cells[41]).getDate() + 1);
  const events = /** @type {any[]} */ (useQuery('events.list', { lo, hi, limit: 500 }).result.value ?? []);
  const shift = (/** @type {number} */ n) => { const d = new Date(month); d.setMonth(d.getMonth() + n); setMonth(d.getTime()); };
  const onDay = (/** @type {number} */ day) => {
    const end = new Date(day).setDate(new Date(day).getDate() + 1);
    const within = (/** @type {number} */ ms) => ms >= day && end > ms;
    return { tasks: rows.filter((x) => within(x.dueAt)), events: events.filter((e) => within(e.startsAt)) };
  };
  const moveTo = (/** @type {any} */ x, /** @type {number} */ day) => {
    const time = x.dueHasTime ? x.dueAt - (dayStart(dayValue(x.dueAt)) ?? x.dueAt) : 0;
    library.change(store.editTask(x.key, { dueAt: day + time }));
  };
  const mo = new Date(month).getMonth();
  return (
    <section class="fr-cal" aria-labelledby="fr-cal-title">
      <div class="fr-toolbar fr-cal__head">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => shift(-1)}><Icon name="prev" />{t('frame.events.previous')}</button>
        <h2 class="fr-cal__title" id="fr-cal-title">{formatDate({ month: 'long', year: 'numeric' }, new Date(month))}</h2>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { const d = new Date(at.today); d.setDate(1); setMonth(d.getTime()); }}>{t('frame.events.today')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => shift(1)}>{t('frame.events.next')}<Icon name="next" /></button>
      </div>
      <ol class="fr-cal__grid">
        {cells.slice(0, 7).map((d) => <li key={`h${d}`} class="fr-cal__dow" aria-hidden="true">{formatDate({ weekday: 'short' }, new Date(d))}</li>)}
        {cells.map((d) => {
          const here = onDay(d);
          return (
            <li key={d} class={`fr-cal__day ${new Date(d).getMonth() === mo ? '' : 'is-out'} ${d === at.today ? 'is-today' : ''} ${over === d ? 'is-over' : ''}`}
              aria-label={formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(d))}
              onDragOver={(e) => { if (e.dataTransfer?.types.includes(DRAG)) { e.preventDefault(); setOver(d); } }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const k = e.dataTransfer?.getData(DRAG); const x = rows.find((r) => r.key === k); if (x) moveTo(x, d); }}>
              <span class="fr-cal__n fr-num" aria-hidden="true">{new Date(d).getDate()}</span>
              {here.events.map((e) => <a key={`e${e.key}${e.startsAt}`} class="fr-cal__event" href={href(`/events/item/${encodeURIComponent(e.key)}`)}>{e.allDay ? e.title : `${timeOfDay(e.startsAt)} ${e.title}`}</a>)}
              {here.tasks.map((x) => (
                <a key={x.key} class="fr-cal__task" href={href(taskPath(x.key))} draggable onDragStart={(e) => { e.dataTransfer?.setData(DRAG, x.key); }}>
                  <span class="sy-visually-hidden">{t('frame.tasks.taskLabel')}</span>{x.dueHasTime ? `${timeOfDay(x.dueAt)} ${x.title}` : x.title}
                </a>
              ))}
            </li>
          );
        })}
      </ol>
      <p class="fr-hint">{t('frame.tasks.calendarHint')}</p>
    </section>
  );
}
