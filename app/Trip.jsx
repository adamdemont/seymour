// A project that's a trip (4.7; the module research, Travel top idea 1, added November 26):
// on a project's page, "A trip" with its first and last day and where; then the trip day
// by day: your events those days (going, maybe, favorited or added by you), the project's
// tasks due each day, what you wrote, and how each day went. Joins over what's already in
// Seymour; nothing is copied. Before it starts, how long until; during it, Write about today.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { useWords } from './words.js';
import { dayValue, taskPath, isDone } from './tasks.js';
import { dayWords, entryPath, today } from './journal.js';
import { timeWords } from './events.js';
import { openEntryForm } from './AddForms.jsx';
import { moodWord } from './CheckIn.jsx';
import { Icon } from './Icon.jsx';

const DAY = 86_400_000;
/** The days from one to another, as YYYY-MM-DD, at most 60. @param {string} from @param {string} to */
export function daysOf(from, to) {
  const [y, m, d] = from.split('-').map(Number);
  /** @type {string[]} */ const out = [];
  for (let i = 0; i < 60; i += 1) {
    const day = dayValue(new Date(y, m - 1, d + i).getTime());
    if (day > to) break;
    out.push(day);
  }
  return out;
}
/** A YYYY-MM-DD as midnight here and midnight UTC. @param {string} day */
const local = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const utc = (/** @type {string} */ day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
/** The day after, as YYYY-MM-DD. @param {string} day */
const nextDay = (day) => { const [y, m, d] = day.split('-').map(Number); return dayValue(new Date(y, m - 1, d + 1).getTime()); };
/** The day an event falls on: an all-day one's own, a timed one's here. @param {{ startsAt: number, allDay: number | boolean }} e */
const dayOfEvent = (e) => (e.allDay ? new Date(e.startsAt).toISOString().slice(0, 10) : dayValue(e.startsAt));

/** A trip's writes, one at a time, each on what the last one left. */
let writes = Promise.resolve();
/**
 * Changes a trip: only what's given (startsOn, endsOn, place), the rest as it is now, read
 * fresh, so two changes made in a row never undo each other; null for not a trip.
 * @param {string} key @param {{ startsOn?: string | null, endsOn?: string | null, place?: string } | null} v
 */
function saveTrip(key, v) {
  writes = writes.then(async () => {
    const now = /** @type {any} */ (await library.query('projects.item', { key }));
    const next = v === null ? null : {
      startsOn: v.startsOn !== undefined ? v.startsOn : now?.tripStart ?? null,
      endsOn: v.endsOn !== undefined ? v.endsOn : now?.tripEnd ?? null,
      ...(v.place !== undefined ? { place: v.place } : {}),
    };
    if (next && next.startsOn && (!next.endsOn || next.endsOn < next.startsOn)) next.endsOn = next.startsOn;
    await library.change(store.projectTrip(key, next, Boolean(now?.hasTrip), Date.now()));
  }).catch((e) => console.warn('Trip', e));
  return writes;
}

/** "A trip" on a project's page: its days and where. @param {{ p: any }} props */
export function TripRow({ p }) {
  const ready = useWords('trip');
  const [place, setPlace] = useState(p.tripPlace ?? '');
  const [on, setOn] = useState(Boolean(p.tripStart));
  // Apart, so a day saved while "Where" is being typed in doesn't wipe what's typed.
  useEffect(() => { setPlace(p.tripPlace ?? ''); }, [p.key, p.tripPlace]);
  useEffect(() => { setOn(Boolean(p.tripStart)); }, [p.key, p.tripStart]);
  if (!ready) return null;
  const set = (/** @type {any} */ v) => saveTrip(p.key, v);
  const toggle = (/** @type {boolean} */ yes) => {
    setOn(yes);
    if (!yes && p.tripStart) saveTrip(p.key, null);
  };
  const date = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value || null;
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text">
        <span class="fr-setrow__label" id="fr-project-trip">{t('frame.trip.label')}</span>
        {!on && <span class="fr-setrow__help">{t('frame.trip.help')}</span>}
      </span>
      <span class="fr-task-field__value fr-trip-fields">
        <label class="fr-formfield--check">
          <input type="checkbox" checked={on} aria-describedby="fr-project-trip" onChange={(e) => toggle(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          <span>{t('frame.trip.isTrip')}</span>
        </label>
        {on && (
          <>
            <input class="fr-input" type="date" value={p.tripStart ?? ''} aria-label={t('frame.trip.from')} onChange={(e) => set({ startsOn: date(e) })} />
            <input class="fr-input" type="date" value={p.tripEnd ?? ''} min={p.tripStart ?? undefined} aria-label={t('frame.trip.to')} onChange={(e) => set({ endsOn: date(e) })} />
            <input class="fr-input" type="text" value={place} placeholder={t('frame.trip.wherePlaceholder')} aria-label={t('frame.trip.where')}
              onInput={(e) => setPlace(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={() => { if (place.trim() !== (p.tripPlace ?? '')) set({ place }); }} />
          </>
        )}
      </span>
    </div>
  );
}

/** The trip day by day, once it has its days. @param {{ p: any, tasks: any[] }} props */
export function TripDays({ p, tasks }) {
  const ready = useWords('trip');
  const moods = useWords('checkin');
  const from = p.tripStart ?? '';
  const to = p.tripEnd ?? p.tripStart ?? '';
  const events = /** @type {any[]} */ (useQuery('trips.events', from ? { lo: local(from), hi: local(nextDay(to)), loDay: utc(from), hiDay: utc(nextDay(to)) } : { lo: 0, hi: 0, loDay: 0, hiDay: 0 }).result.value ?? []);
  const entries = /** @type {any[]} */ (useQuery('trips.journal', { from, to }).result.value ?? []);
  const checks = /** @type {any[]} */ (useQuery('checkins.range', { from, to }).result.value ?? []);
  if (!ready || !from) return null;
  const now = today();
  const days = daysOf(from, to);
  const byDay = (/** @type {any[]} */ list, /** @type {(x: any) => string} */ dayOf) => {
    /** @type {Map<string, any[]>} */ const m = new Map();
    for (const x of list) { const d = dayOf(x); if (!m.has(d)) m.set(d, []); m.get(d)?.push(x); }
    return m;
  };
  const ev = byDay(events, dayOfEvent);
  const tk = byDay(tasks.filter((x) => x.dueAt != null), (x) => dayValue(x.dueAt));
  const je = byDay(entries, (x) => x.date);
  const mood = Object.fromEntries(checks.map((c) => [c.day, c.mood]));
  const until = Math.round((local(from) - local(now)) / DAY);
  const status = now < from ? t('frame.trip.until', { n: until }) : now > to ? t('frame.trip.over') : t('frame.trip.dayOf', { n: days.indexOf(now) + 1, of: days.length });
  return (
    <section class="fr-trip" aria-labelledby="fr-trip-title">
      <h2 class="fr-label" id="fr-trip-title">{t('frame.trip.dayByDay')}</h2>
      <p class="fr-hint">{[p.tripPlace, status].filter(Boolean).join(' · ')}</p>
      <ol class="fr-trip__days">
        {days.map((d) => {
          const things = [...(ev.get(d) ?? []).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startsAt - b.startsAt)];
          const due = tk.get(d) ?? [];
          const wrote = je.get(d) ?? [];
          const empty = !things.length && !due.length && !wrote.length;
          return (
            <li key={d} class={`fr-trip__day ${d === now ? 'is-today' : ''}`} aria-labelledby={`fr-trip-${d}`}>
              <h3 class="fr-trip__head" id={`fr-trip-${d}`}>
                {dayWords(d)}
                {moods && mood[d] ? <span class={`fr-mood is-${mood[d]}`}>{moodWord(mood[d])}</span> : null}
              </h3>
              {empty && <p class="fr-hint">{t('frame.trip.nothing')}</p>}
              <ul class="fr-trip__things">
                {things.map((e) => (
                  <li key={`${e.key}-${e.startsAt}`}>
                    <Icon name="events" />
                    <a href={href(`/events/item/${encodeURIComponent(e.key)}?at=${e.startsAt}`)}>{e.title}</a>
                    <span class="fr-hint">{[timeWords(e), e.place].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
                {due.map((x) => (
                  <li key={x.key} class={isDone(x) ? 'is-done' : ''}>
                    <Icon name={isDone(x) ? 'check' : 'tasks'} />
                    <a href={href(taskPath(x.key))}>{x.title}</a>
                  </li>
                ))}
                {wrote.map((j) => (
                  <li key={j.key}>
                    <Icon name="journal" />
                    <a href={href(entryPath(j.key))}>{j.title || j.excerpt || t('frame.trip.entry')}</a>
                  </li>
                ))}
              </ul>
              {d === now && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => openEntryForm(d)}><Icon name="plus" />{t('frame.trip.write')}</button>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
