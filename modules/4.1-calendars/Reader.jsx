// An event's part of the reader (4.1.1, 4.1.5): when it is, start to end (a repeating
// event's next date, the ones after it below), in the zone
// Settings → Calendars picks, with its own zone's time beside it when that differs; all
// day; that it repeats, and its next dates; where, with a map; and Add to calendar: the
// event's calendar file to open in the device's calendar, or Google Calendar or Outlook
// with it filled in.

import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { useQuery } from '../../core/use-query.js';
import { saveToDevice } from '../../core/offline.js';
import { build } from '../../core/formats.js';
import { Icon } from '../../app/components/Icon.jsx';
import { dateTimeIn, timeIn, dayOf, shownZone, zoneName } from './show.js';
import { googleLink, outlookLink, mapLink, deviceKind } from './links.js';

const DAY = 86_400_000;

/** A start and end as one span: the end's time alone when it's the same day. */
function span(/** @type {number} */ start, /** @type {number | null} */ end, /** @type {boolean} */ allDay) {
  if (allDay) {
    const last = end && end - DAY > start ? end - DAY : null; // an all-day end is the day after
    return last ? t('calendars.span', { start: dateTimeIn(start, true), end: dateTimeIn(last, true) }) : dateTimeIn(start, true);
  }
  if (!end || end <= start) return dateTimeIn(start, false);
  return t('calendars.span', { start: dateTimeIn(start, false), end: dayOf(start, false) === dayOf(end, false) ? timeIn(end) : dateTimeIn(end, false) });
}

/** @param {{ item: any }} props */
export default function EventPart({ item }) {
  const next = useQuery('calendar.next', { key: item.key, from: Math.floor(Date.now() / 3_600_000) * 3_600_000 });
  if (!item.startTime) return null;
  const allDay = !!item.allDay;
  const shown = shownZone();
  const own = item.timeZone && !allDay && item.timeZone !== (shown ?? Intl.DateTimeFormat().resolvedOptions().timeZone) ? item.timeZone : null;
  const repeats = !!item.recurrence;
  const upcoming = /** @type {any[]} */ (next.result.value ?? []);
  // A repeating event shows its next date, and the ones after it below.
  const when = repeats && upcoming[0] ? { start: upcoming[0].start, end: upcoming[0].end ?? null } : { start: item.startTime, end: item.endTime ?? null };
  const dates = repeats ? upcoming.slice(1) : [];
  const event = { name: item.name, start: item.startTime, end: item.endTime ?? null, allDay, location: item.location ?? null, url: item.url ?? null };
  const sameTab = setting('links_same_tab') === true;
  const saveIcs = async () => { const made = await build('ics', item); saveToDevice(made.blob, made.name); };
  return (
    <section class="event" aria-label={t('calendars.when')}>
      <p class="body event__when"><Icon name="type-calendars" />
        <span>{span(when.start, when.end, allDay)}{allDay && <span class="caption muted"> {t('calendars.allDay')}</span>}</span>
      </p>
      {own && <p class="caption muted event__own">{t('calendars.ownTime', { time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: own }).format(when.start), zone: zoneName(when.start, own) })}</p>}
      {repeats && (
        <div class="event__repeats">
          <p class="caption event__repeatsLabel"><Icon name="repost" />{t('calendars.repeats')}</p>
          {dates.length > 0 && <ul class="caption event__next" aria-label={t('calendars.next')}>{dates.map((d) => <li key={d.start}>{span(d.start, d.end ?? null, allDay)}</li>)}</ul>}
        </div>
      )}
      {item.location && (
        <p class="body event__where">
          <span>{item.location}</span>
          <a class="sy-btn sy-btn--quiet label" href={mapLink(item.location, deviceKind())} target={sameTab ? undefined : '_blank'} rel="noopener noreferrer">{t('calendars.map')}</a>
        </p>
      )}
      <div class="event__add" role="group" aria-label={t('calendars.add')}>
        <button class="sy-btn label" type="button" onClick={saveIcs}><Icon name="plus" />{t('calendars.addFile')}</button>
        <a class="sy-btn sy-btn--quiet label" href={googleLink(event)} target="_blank" rel="noopener noreferrer">{t('calendars.addGoogle')}</a>
        <a class="sy-btn sy-btn--quiet label" href={outlookLink(event)} target="_blank" rel="noopener noreferrer">{t('calendars.addOutlook')}</a>
      </div>
    </section>
  );
}
