// Events' calendar views (modules/events.md, Views; prototype round 1): a week of days, a
// month grid, cards, a year of dots with On this day, and Free this weekend?. Each shows
// the dates Events' query found for its period; dated tasks join Week and Month in R8.

import { t } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { href } from './router.js';
import { useQuery } from './library.js';
import { DAY, addDays, dayOf, dayWords, timeWords, whenWords, countdown, dateKey, startOfDay } from './events.js';
import { EventBadges, whereWords, eventPath } from './screens/Events.jsx';
import { newClass } from './since.js';

/** @param {any[]} rows @param {number} day */
const onDay = (rows, day) => rows.filter((e) => dayOf(e) === day).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startsAt - b.startsAt);
const weekdayShort = (/** @type {number} */ day) => formatDate({ weekday: 'short' }, new Date(day));

/** A date as a small link: its time and title. @param {{ e: any, clashes: Set<string>, short?: boolean }} props */
function Chip({ e, clashes, short = false }) {
  const cls = `fr-calev ${e.going === 'Going' ? 'is-going' : ''} ${e.status === 'Canceled' ? 'is-off' : ''} ${clashes.has(dateKey(e)) ? 'is-clash' : ''}`;
  return (
    <a class={cls} href={href(eventPath(e.key, e.startsAt))} title={`${whenWords(e)} · ${e.title}`}>
      {!short && !e.allDay ? <span class="fr-calev__time fr-num">{timeWords({ startsAt: e.startsAt })}</span> : null}
      <span class="fr-calev__title">{e.title}</span>
    </a>
  );
}

/** Seven days side by side (stacked on a phone). @param {{ rows: any[], start: number, now: number, clashes: Set<string> }} props */
export function WeekView({ rows, start, now, clashes }) {
  const today = startOfDay(now);
  return (
    <ol class="fr-week">
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => {
        const list = onDay(rows, day);
        return (
          <li key={day} class={`fr-week__day ${day === today ? 'is-today' : ''}`} aria-label={dayWords(day, now)}>
            <p class="fr-week__head"><span>{weekdayShort(day)}</span> <span class="fr-num">{new Date(day).getDate()}</span></p>
            {list.length ? list.map((e) => <Chip key={dateKey(e)} e={e} clashes={clashes} />) : <p class="fr-week__none">{t('frame.events.nothing')}</p>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A month as a grid of weeks: each day's dates, three at most, then how many more.
 * @param {{ rows: any[], start: number, now: number, firstDay: number, clashes: Set<string>, onDay: (day: number) => void }} props
 */
export function MonthView({ rows, start, now, firstDay, clashes, onDay: openDay }) {
  const today = startOfDay(now);
  const month = new Date(start).getMonth();
  const first = addDays(start, -((new Date(start).getDay() - (firstDay % 7) + 7) % 7));
  const weeks = [];
  for (let w = first; weeks.length < 6 && (weeks.length < 4 || new Date(w).getMonth() === month); w = addDays(w, 7)) weeks.push(w);
  return (
    <div class="fr-month">
      <div class="fr-month__heads" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d) => <span key={d}>{weekdayShort(d)}</span>)}
      </div>
      {weeks.map((w) => (
        <div key={w} class="fr-month__week">
          {Array.from({ length: 7 }, (_, i) => addDays(w, i)).map((day) => {
            const list = onDay(rows, day);
            const out = new Date(day).getMonth() !== month;
            return (
              <div key={day} class={`fr-month__day ${out ? 'is-out' : ''} ${day === today ? 'is-today' : ''}`}>
                <span class="fr-month__n fr-num"><span aria-hidden="true">{new Date(day).getDate()}</span><span class="sy-visually-hidden">{dayWords(day, now)}</span></span>
                {list.slice(0, 3).map((e) => <Chip key={dateKey(e)} e={e} clashes={clashes} short />)}
                {list.length > 3 && <button type="button" class="fr-link fr-month__more" onClick={() => openDay(day)}>{t('frame.events.moreThatDay', { n: list.length - 3 })}</button>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Each date as a card: how far off, title, when, where and cost. @param {{ rows: any[], now: number, clashes: Set<string> }} props */
export function CardsView({ rows, now, clashes }) {
  return (
    <ul class="fr-vgrid fr-evcards">
      {rows.map((e) => (
        <li key={dateKey(e)} data-private={e.private ? '' : undefined} class={`fr-evcard ${e.status === 'Canceled' ? 'fr-event--off' : ''}${newClass('events', e.arrivedAt)}`}>
          <p class="fr-evcard__soon">{countdown(e, now)}</p>
          <p class="fr-rows__title"><EventBadges e={e} clash={clashes.has(dateKey(e))} /><a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a></p>
          <p class="fr-rows__meta">{whenWords(e, now)}</p>
          <p class="fr-rows__meta">{[whereWords(e), e.cost].filter(Boolean).join(' · ')}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * A year: each month's days as dots, filled where something happens and marked where you're
 * going; a month opens in Month. Then On this day: what you went to around today in earlier years.
 * @param {{ rows: any[], start: number, now: number, firstDay: number, onMonth: (offset: number) => void }} props
 */
export function YearView({ rows, start, now, firstDay, onMonth }) {
  /** @type {Map<number, { n: number, going: boolean }>} */ const days = new Map();
  for (const e of rows) {
    const d = dayOf(e);
    const was = days.get(d) ?? { n: 0, going: false };
    days.set(d, { n: was.n + 1, going: was.going || e.going === 'Going' });
  }
  const year = new Date(start).getFullYear();
  const thisMonth = new Date(now).getFullYear() * 12 + new Date(now).getMonth();
  return (
    <>
      <div class="fr-year">
        {Array.from({ length: 12 }, (_, m) => {
          const first = new Date(year, m, 1).getTime();
          const lead = (new Date(first).getDay() - (firstDay % 7) + 7) % 7;
          const length = new Date(year, m + 1, 0).getDate();
          const count = Array.from({ length }, (_, i) => days.get(addDays(first, i))?.n ?? 0).reduce((a, b) => a + b, 0);
          return (
            <section key={m} class="fr-year__month" aria-label={`${formatDate({ month: 'long' }, new Date(first))}: ${t('frame.events.dayCount', { n: count })}`}>
              <button type="button" class="fr-link fr-year__name" onClick={() => onMonth(year * 12 + m - thisMonth)}>{formatDate({ month: 'long' }, new Date(first))}</button>
              <div class="fr-year__dots" aria-hidden="true">
                {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
                {Array.from({ length }, (_, i) => {
                  const d = days.get(addDays(first, i));
                  return <span key={i} class={`fr-year__dot ${d ? 'has' : ''} ${d?.going ? 'going' : ''} ${addDays(first, i) === startOfDay(now) ? 'today' : ''}`} />;
                })}
              </div>
            </section>
          );
        })}
      </div>
      <OnThisDay now={now} />
    </>
  );
}

/** What you went to within a few days of today's date in earlier years (7.2.7). @param {{ now: number }} props */
function OnThisDay({ now }) {
  const went = /** @type {any[]} */ (useQuery('events.went', { before: startOfDay(now) - 200 * DAY }).result.value ?? []);
  const today = new Date(now);
  const near = went.filter((e) => {
    const d = new Date(dayOf(e));
    const same = new Date(today.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.abs(same - startOfDay(now)) <= 3 * DAY;
  });
  return (
    <section class="fr-setcard" aria-labelledby="ev-onthisday">
      <h2 class="fr-setcard__title" id="ev-onthisday">{t('frame.events.onThisDay')}</h2>
      {near.length ? (
        <ul class="fr-rows">
          {near.map((e) => {
            const years = today.getFullYear() - new Date(dayOf(e)).getFullYear();
            return (
              <li key={dateKey(e)} data-private={e.private ? '' : undefined} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title"><a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a></p>
                  <p class="fr-rows__meta">{[dayWords(dayOf(e), now), t('frame.events.yearsAgo', { n: years }), e.goingNote].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p class="fr-hint">{t('frame.events.onThisDayNone')}</p>}
    </section>
  );
}

/**
 * Free this weekend? (7.1.1): the coming weekend's dates that don't clash with what you're
 * going to, soonest first.
 * @param {{ rows: any[], now: number, onClose: () => void }} props
 */
export function FreeWeekend({ rows, now, onClose }) {
  return (
    <section class="fr-setcard fr-free" aria-labelledby="ev-free">
      <div class="fr-free__head">
        <h2 class="fr-setcard__title" id="ev-free">{t('frame.events.freeTitle')}</h2>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.events.freeClose')}</button>
      </div>
      {rows.length ? (
        <ul class="fr-rows">
          {rows.map((e) => (
            <li key={dateKey(e)} data-private={e.private ? '' : undefined} class="fr-rows__row fr-event">
              <span class="fr-event__time fr-num">{dayWords(dayOf(e), now)} · {timeWords(e)}</span>
              <div class="fr-rows__body">
                <p class="fr-rows__title"><a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a></p>
                <p class="fr-rows__meta">{[whereWords(e), e.cost, e.sourceName].filter(Boolean).join(' · ')}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p class="fr-hint">{t('frame.events.freeNone')}</p>}
    </section>
  );
}
