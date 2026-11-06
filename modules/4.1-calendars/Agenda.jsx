// The Events list as an agenda (4.1.1): each date an event happens on, in order, under its
// day's heading, a repeating event on every one of its dates; past events left out unless
// Show past events is on, and none further ahead than Show events up to. The list's own
// layout for events (core/modules.js, ItemTypePlug.ownLayout). The dates come from
// EventDates, worked out on this device (dates.js), which it asks for as it opens.

import { useEffect } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { navigate } from '../../core/router.js';
import { useQuery } from '../../core/use-query.js';
import { Icon } from '../../app/components/Icon.jsx';
import { ensureDates, aheadMs } from './dates.js';
import { dayOf, dayHeading, timeIn } from './show.js';

const DAY = 86_400_000;

/** @param {{ rows: any[], hrefOf: (row: any) => string, selected: string | null, label: string }} props */
export default function Agenda({ hrefOf, selected, label }) {
  // The start of today, so today's earlier events stay listed; the hour keeps the query steady.
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const from = setting('calendars_past') === true ? 0 : hour - DAY;
  const q = useQuery('calendar.agenda', { from, to: hour + aheadMs() });
  useEffect(() => { ensureDates().catch((e) => console.error('event dates', e)); }, []);
  const today = dayOf(Date.now(), false);
  const all = /** @type {any[]} */ (q.result.value ?? []).filter((r) => setting('calendars_past') === true || dayOf(r.end ?? r.start, !!r.allDay) >= today || (r.end ?? r.start) >= Date.now());
  /** @type {Map<string, any[]>} */ const days = new Map();
  for (const r of all) {
    const day = dayOf(r.start, !!r.allDay);
    const list = days.get(day) ?? [];
    list.push(r);
    days.set(day, list);
  }
  // The open event is marked once, on its first date listed.
  /** @type {Set<string>} */ const marked = new Set();
  const isSelected = (/** @type {any} */ r) => { if (r.key !== selected || marked.has(r.key)) return false; marked.add(r.key); return true; };
  if (!q.loading.value && !all.length) return <p class="body muted agenda__none" role="status">{setting('calendars_past') === true ? t('calendars.none') : t('calendars.noneAhead')}</p>;
  return (
    <div class="agenda" aria-label={label} aria-busy={q.loading.value ? 'true' : 'false'}>
      {[...days].map(([day, list]) => (
        <section key={day} class="agenda__day" aria-labelledby={`day-${day}`}>
          <h2 class="label agenda__date" id={`day-${day}`}>{day === today ? t('calendars.today', { date: dayHeading(day) }) : dayHeading(day)}</h2>
          <ul class="agenda__list">
            {list.map((r) => (
              <li key={`${r.key} ${r.start}`} class={`agenda__event${r.unread ? ' is-unread' : ''}${isSelected(r) ? ' is-selected' : ''}`} data-type="calendars"
                onClick={(e) => { if (e.target instanceof Element && e.target.closest('a, button')) return; navigate(hrefOf(r)); }}>
                <span class="caption sy-num agenda__time">{r.allDay ? t('calendars.allDay') : timeIn(r.start)}</span>
                <span class="sy-unread" role="img" aria-label={r.unread ? t('items.unreadMark') : t('items.readMark')} />
                <span class="agenda__what">
                  <a class="body items__link agenda__name" href={hrefOf(r)}>{r.name}</a>
                  {(r.location || r.feedName) && <span class="caption muted agenda__where">{[r.location, r.feedName].filter(Boolean).join(' · ')}</span>}
                </span>
                {r.repeats ? <span class="agenda__repeats" title={t('calendars.repeats')}><Icon name="repost" label={t('calendars.repeats')} /></span> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
