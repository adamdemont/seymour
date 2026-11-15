// A calendar's page, its own parts (modules/events.md, A calendar's page; 7.3.1): how far
// ahead it publishes, its time zone, a reminder for each of its events you go to, and its
// coming dates, beside what every source's page has (app/screens/Source.jsx).

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { useQuery } from './library.js';
import { href } from './router.js';
import { dayWords, dayOf, whenWords, hereZone } from './events.js';
import { eventPath } from './screens/Events.jsx';
import { REMIND } from './screens/Event.jsx';

/** @param {{ s: any, options: Record<string, any>, now: number, change: (c: any[]) => unknown }} props */
export function CalendarFacts({ s, options, now, change }) {
  const facts = /** @type {any} */ (useQuery('events.calendarFacts', { key: s.key, now }).result.value);
  const zone = facts?.zone && facts.zone !== hereZone() ? facts.zone : null;
  return (
    <section class="fr-setcard" aria-labelledby="src-calendar">
      <h2 class="fr-setcard__title" id="src-calendar">{t('frame.calendar.title')}</h2>
      <p class="fr-hint">{[
        facts ? t('frame.calendar.coming', { n: facts.coming ?? 0 }) : '',
        facts?.furthest ? t('frame.calendar.through', { when: dayWords(dayOf({ startsAt: facts.furthest }), now) }) : '',
        zone ? t('frame.calendar.zone', { zone }) : '',
      ].filter(Boolean).join(' · ')}</p>
      <label class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.calendar.remind')}</span><span class="fr-setrow__help">{t('frame.calendar.remindHelp')}</span></span>
        <select class="fr-select" value={String(options.remind ?? '')} onChange={(e) => {
          const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
          change(store.editSource(s.key, { options: { ...options, remind: v === '' ? undefined : Number(v) } }));
        }}>
          <option value="">{t('frame.calendar.remind.setting')}</option>
          {REMIND.map((m) => <option key={m} value={String(m)}>{t(`frame.event.remind.${m}`)}</option>)}
        </select>
      </label>
    </section>
  );
}

/** The calendar's next dates. @param {{ sourceKey: string, now: number }} props */
export function ComingUp({ sourceKey, now }) {
  const rows = /** @type {any[]} */ (useQuery('events.list', { lo: now, source: sourceKey, limit: 12 }).result.value ?? []);
  return (
    <section aria-labelledby="src-coming">
      <h2 class="fr-label fr-source__label" id="src-coming">{t('frame.calendar.comingUp')}</h2>
      {rows.length ? (
        <ul class="fr-rows">
          {rows.map((e) => (
            <li key={`${e.key}@${e.startsAt}`} class={`fr-rows__row ${e.status === 'Canceled' ? 'is-read fr-event--off' : ''}`}>
              <div class="fr-rows__body">
                <p class="fr-rows__title"><a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a></p>
                <p class="fr-rows__meta">{[whenWords(e, now), e.place].filter(Boolean).join(' · ')}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p class="fr-hint">{t('frame.calendar.nothingComing')}</p>}
    </section>
  );
}
