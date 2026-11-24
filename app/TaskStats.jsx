// Tasks' stats (5.6.1): over the last 7 or 30 days, what you completed each day, how many by
// their due date, the busiest projects, from posts against typed in, and where your time
// went, from the task timer (app/task-timer.js). A sheet from the Tasks screen.

import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { weekdayName } from '@core/time.js';
import { useQuery } from './library.js';
import { minutesWords } from './tasks.js';
import { Icon } from './Icon.jsx';
import { running } from './task-timer.js';
import { taskStats, dayOf, DAY } from './task-stats.js';

export const taskStatsOpen = signal(false);

function Stats() {
  const [days, setDays] = useState(7);
  // From the start of a day, so the queries' parameters hold still between renders.
  const since = dayOf(Date.now()) - (days - 1) * DAY;
  const done = /** @type {any[]} */ (useQuery('tasks.statsDone', { since }).result.value ?? []);
  const time = /** @type {any[]} */ (useQuery('tasks.statsTime', { since }).result.value ?? []);
  const s = taskStats(done, time, since, days);
  const most = Math.max(1, ...s.perDay.map((p) => p.n));
  return (
    <div class="fr-sheet__body">
      <div class="fr-seg" role="radiogroup" aria-label={t('frame.taskStats.range')}>
        {[7, 30].map((n) => <button key={n} type="button" role="radio" aria-checked={days === n} onClick={() => setDays(n)}>{t('frame.taskStats.days', { n })}</button>)}
      </div>
      <dl class="fr-stats">
        <div class="fr-stat"><dt>{t('frame.taskStats.done')}</dt><dd>{s.done.toLocaleString()}</dd></div>
        <div class="fr-stat"><dt>{t('frame.taskStats.onTime')}</dt><dd>{s.due ? `${Math.round((s.onTime / s.due) * 100)}%` : '–'}</dd></div>
        <div class="fr-stat"><dt>{t('frame.taskStats.logged')}</dt><dd>{s.minutes ? minutesWords(s.minutes) : '–'}</dd></div>
        <div class="fr-stat"><dt>{t('frame.taskStats.fromPosts')}</dt><dd>{t('frame.taskStats.fromOf', { n: s.fromPosts, of: s.done })}</dd></div>
      </dl>
      {days === 7 && (
        <section aria-labelledby="fr-taskstats-days">
          <h3 class="fr-label" id="fr-taskstats-days">{t('frame.taskStats.perDay')}</h3>
          <ol class="fr-taskstats__days">
            {s.perDay.map((p) => (
              <li key={p.day} aria-label={t('frame.taskStats.dayDone', { day: weekdayName(new Date(p.day).getDay()), n: p.n })}>
                <i style={{ height: `${Math.round((p.n / most) * 100)}%` }} aria-hidden="true" />
                <span aria-hidden="true">{weekdayName(new Date(p.day).getDay()).slice(0, 2)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {s.busiest.length > 0 && (
        <section aria-labelledby="fr-taskstats-busiest">
          <h3 class="fr-label" id="fr-taskstats-busiest">{t('frame.taskStats.busiest')}</h3>
          <ul class="fr-rows">{s.busiest.map(([name, n]) => <li key={name} class="fr-rows__row"><span class="fr-rows__body">{name}</span><span class="fr-muted fr-num">{t('frame.taskStats.completed', { n })}</span></li>)}</ul>
        </section>
      )}
      <section aria-labelledby="fr-taskstats-time">
        <h3 class="fr-label" id="fr-taskstats-time">{t('frame.taskStats.where')}</h3>
        {s.timeBy.length
          ? <ul class="fr-rows">{s.timeBy.map(([name, m]) => <li key={name} class="fr-rows__row"><span class="fr-rows__body">{name || t('frame.taskStats.noProject')}</span><span class="fr-muted fr-num">{minutesWords(m)}</span></li>)}</ul>
          : <p class="fr-hint">{running.value ? t('frame.taskStats.timing') : t('frame.taskStats.noTime')}</p>}
      </section>
    </div>
  );
}

export function TaskStats() {
  const open = taskStatsOpen.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { taskStatsOpen.value = false; };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-taskstats-title" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-taskstats-title">{t('frame.taskStats.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      {open && <Stats />}
    </dialog>
  );
}
