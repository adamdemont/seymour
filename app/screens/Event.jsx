// An event's page (/events/item/:key?at=<start>; modules/events.md, An event's page; 7.2):
// when (and its own zone), where, with Directions or the link to join, cost and organizer;
// what changed (canceled, moved from when, moved online) and clashes with what you're going
// to; Going, Maybe or Not going with a note, and Registered or Ticket bought; Add to
// calendar (a file, Google Calendar, Outlook); a reminder; favorite; its words; a repeating
// event's next dates; and after it, You went with a note.

import { useEffect, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { ItemText } from '../components/ItemText.jsx';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { FavoriteBar, offerDone } from '../favorites.jsx';
import { HeadMore } from '../HeadMore.jsx';
import { say } from '../toast.jsx';
import { pref } from '../prefs.js';
import { DAY, dayOf, dayWords, timeWords, whenWords, ownZoneWords, countdown } from '../events.js';
import { EventBadges, whereWords, eventPath, calendarPath } from './Events.jsx';
import { askToNotify } from '../event-reminders.js';
import { icsFor, googleLink, outlookLink, directionsLink } from '../calendar-export.js';
import { WeatherLine } from '../WeatherLine.jsx';
import { inPerson } from '../place-words.js';
import { remembering } from '../history-pause.js';
import { useEventForm } from '../event-form-mount.js';
import { refreshEventDates } from '../event-dates.js';

/** Reminder choices, as minutes before it starts; -1 = none. */
export const REMIND = [-1, 0, 15, 60, 1440];
const parseList = (/** @type {string | null} */ v) => { try { const x = v ? JSON.parse(v) : []; return Array.isArray(x) ? x.filter(Number.isFinite) : []; } catch { return []; } };

/** The ways to add it, the one Settings chose first. @param {string} first */
const calendarsInOrder = (first) => [first, ...['file', 'google', 'outlook'].filter((w) => w !== first)];

/** Saves a file the person downloads. @param {string} name @param {string} text @param {string} type */
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * A canceled event's tasks (the module research, Tasks quick win 12): the ones still open
 * that were made from it, with Drop them and Undo.
 * @param {{ eventKey: string }} props
 */
function CanceledTasks({ eventKey }) {
  const open = /** @type {any[]} */ (useQuery('tasks.fromItem', { key: eventKey }).result.value ?? []).filter((x) => x.status !== 'Done' && x.status !== 'Dropped');
  if (!open.length) return null;
  const drop = async () => {
    const now = Date.now();
    await library.change(open.flatMap((x) => store.taskStatus(x.key, 'Dropped', now, null, x.status)));
    say(t('frame.event.tasksDropped', { n: open.length }), () => library.change(open.flatMap((x) => store.taskStatus(x.key, x.status, Date.now(), null, 'Dropped'))), t('frame.undo'));
  };
  return (
    <p class="fr-reader__note fr-event-tasks" role="note">
      {t('frame.event.canceledTasks', { n: open.length, titles: open.map((x) => x.title).join(', ') })}
      {' '}<button type="button" class="fr-btn fr-btn--quiet" onClick={drop}>{t('frame.event.dropTasks', { n: open.length })}</button>
    </p>
  );
}

export function EventScreen() {
  const key = route.value.params.id;
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const e = /** @type {any} */ (useQuery('events.item', { key }).result.value);
  const asked = Number(route.value.query.get('at'));
  // The date it was opened at; otherwise its next one, or its first.
  const upcoming = /** @type {{ startsAt: number, endsAt: number | null }[]} */ (useQuery('events.dates', { key, from: now, limit: 8 }).result.value ?? []);
  const at = Number.isFinite(asked) && asked > 0 ? asked : upcoming[0]?.startsAt ?? e?.firstStartsAt ?? 0;
  const length = e?.firstEndsAt && e.firstEndsAt > e.firstStartsAt ? e.firstEndsAt - e.firstStartsAt : null;
  const date = e ? { ...e, startsAt: at, endsAt: length == null ? null : at + length } : null;
  const overlapping = /** @type {{ key: string, title: string, startsAt: number }[]} */ (useQuery('events.overlapping', {
    key, start: date?.startsAt ?? 0, end: date ? (date.endsAt ?? date.startsAt + 3_600_000) : 0 }).result.value ?? []);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(e?.goingNote ?? ''); }, [e?.key, e?.goingNote]);
  // An event you typed in yourself: Edit changes what it is, when, where, notes and repeat.
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); }, [key]);
  // A date of someone's, added on their page (store.addPersonDate): whose it is.
  const personKey = String(e?.externalId ?? '').startsWith('person:') ? String(e.externalId).split(':')[1] : '';
  const person = /** @type {any} */ (useQuery('people.item', { key: personKey }).result.value);
  const EventForm = useEventForm(editing);
  // The map (7.2): when asked for, or always if Settings says so; per event as you go.
  const [mapShown, setMapShown] = useState(() => pref('events.map') === 'always');
  useEffect(() => { setMapShown(pref('events.map') === 'always'); }, [key]);
  // Opening it is seeing it: a change Needs attention listed is taken as seen.
  useEffect(() => { if (e && !e.inTrash && remembering() && (!e.readAt || (e.changedAt && e.readAt < e.changedAt))) library.change(store.markRead(e.key, Date.now())); }, [e?.key, e?.changedAt]);

  if (e === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (e === null || e.inTrash || !date) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.event.gone')}</h1>
        <Empty title={t('frame.event.gone')} text={t('frame.event.goneText')}><a class="fr-btn" href={href('/events')}>{t('frame.section.events')}</a></Empty>
      </div>
    );
  }
  const change = (/** @type {any[]} */ c) => library.change(c);
  const past = (date.endsAt ?? date.startsAt + (date.allDay ? DAY : 0)) < now;
  const reminders = parseList(e.reminders);
  const going = e.going ?? null;
  const answer = (/** @type {string | null} */ v) => {
    const next = going === v ? null : v;
    change(store.going(e.key, next, next ? (note.trim() || null) : null));
    // Settings can add everything you're going to, to your calendar.
    if (next === 'Going' && pref('events.autoAdd') && !e.addedToCalendarAt) addTo(String(pref('events.addTo') ?? 'file'));
    // Going adds the default reminder, and to your calendar when Settings says so.
    if (next === 'Going' && !reminders.length) {
      const own = (() => { try { return JSON.parse(e.sourceOptions ?? '{}').remind; } catch { return undefined; } })();
      const def = Number(own ?? pref('events.defaultReminder'));
      if (Number.isFinite(def) && def >= 0) change(store.eventReminders(e.key, [def]));
    }
  };
  const exported = { key: e.key, title: e.title, startsAt: date.startsAt, endsAt: date.endsAt, allDay: e.allDay, place: e.place, address: e.address, onlineUrl: e.onlineUrl, url: e.url, summary: null, reminders };
  const added = () => change(store.addedToCalendar(e.key, Date.now()));
  /** Adds it to the calendar chosen: a file, or Google's or Outlook's page in a new tab. @param {string} where */
  const addTo = (where) => {
    if (where === 'google' || where === 'outlook') { window.open(where === 'google' ? googleLink(exported) : outlookLink(exported), '_blank', 'noopener,noreferrer'); added(); } else saveIcs();
  };
  // Share as text (the module research, Events quick win 12): "Sat, Mar 3 · 7 PM · Main
  // Library", and its page; the phone's share sheet where there is one, else copied.
  const share = async () => {
    const day = new Date(dayOf(date)).toLocaleDateString(getFormatLocale(), { weekday: 'short', month: 'short', day: 'numeric' });
    const text = [e.title, [day, e.allDay ? '' : timeWords({ ...date, allDay: false }), e.place].filter(Boolean).join(' · '), e.url ?? ''].filter(Boolean).join('\n');
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title: e.title, text }); return; }
    } catch (err) { if (/** @type {any} */ (err)?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); say(t('frame.event.shareCopied')); } catch { say(t('frame.event.shareFailed')); }
  };
  const saveIcs = () => { download(`${e.title.replace(/[^\w -]+/g, '').trim().slice(0, 60) || 'event'}.ics`, icsFor(exported), 'text/calendar'); added(); say(t('frame.event.icsSaved')); };
  const directions = e.place || e.address || e.lat != null ? directionsLink(e) : null;
  const zoneNote = ownZoneWords(date);
  const nextDates = upcoming.filter((d) => d.startsAt !== date.startsAt).slice(0, 5);
  // Notes you typed in are plain text, kept as you wrote them; a page's or a calendar's are its own words.
  const typedNotes = e.addedBy === 'You' && !e.url && Boolean(e.summary) && !e.content;
  return (
    <div class="fr-screen fr-event-page">
      <div class="fr-head fr-event-page__head">
        <div class="fr-datebox" aria-hidden="true">
          <span class="fr-datebox__m">{new Date(dayOf(date)).toLocaleDateString(getFormatLocale(), { month: 'short' })}</span>
          <span class="fr-datebox__d fr-num">{new Date(dayOf(date)).getDate()}</span>
        </div>
        <div class="fr-event-page__title">
          <h1 id="fr-title" tabIndex={-1}>{e.title}</h1>
          <p class="fr-head__sub"><EventBadges e={{ ...e, repeats: Boolean(e.recurrence) }} clash={overlapping.length > 0 && going === 'Going'} />
            {[countdown(date, now), e.sourceName].filter(Boolean).join(' · ')}
            {person ? <> · <a class="fr-link" href={href(`/people/${encodeURIComponent(person.key)}`)}><Icon name="people" />{person.name}</a></> : null}
          </p>
        </div>
      </div>
      {e.status === 'Canceled' && <p class="fr-reader__note fr-event-note--warn" role="note">{going === 'Going' ? t('frame.event.canceledGoing') : t('frame.event.canceled')}</p>}
      {e.status === 'Canceled' && <CanceledTasks eventKey={e.key} />}
      {e.status === 'Rescheduled' && e.previousStartsAt && <p class="fr-reader__note" role="note">{t('frame.event.rescheduled', { when: whenWords({ startsAt: e.previousStartsAt, allDay: e.allDay }, now) })}</p>}
      {e.status === 'Moved online' && <p class="fr-reader__note" role="note">{t('frame.event.movedOnline')}</p>}
      {going === 'Going' && overlapping.length > 0 && (
        <p class="fr-reader__note fr-event-note--warn" role="note">
          {t('frame.event.clashes')} {overlapping.map((o, i) => <span key={o.key}>{i ? ', ' : ''}<a href={href(eventPath(o.key, o.startsAt))}>{o.title}</a></span>)}
        </p>
      )}
      <dl class="fr-event-facts">
        <div><dt>{t('frame.events.col.when')}</dt><dd class={e.status === 'Canceled' ? 'fr-event__off' : undefined}>{dayWords(dayOf(date), now)}<br />{timeWords(date)}{zoneNote ? <span class="fr-hint fr-event-page__zone">{zoneNote}</span> : null}</dd></div>
        <div>
          <dt>{t('frame.events.col.where')}</dt>
          <dd>
            {whereWords(e) || t('frame.event.noPlace')}
            {e.address && e.address !== e.place ? <><br /><span class="fr-hint">{e.address}</span></> : null}
          </dd>
        </div>
        <WeatherLine e={e} at={date.startsAt} />
        {e.cost ? <div><dt>{t('frame.events.col.cost')}</dt><dd>{e.cost}</dd></div> : null}
        {e.organizer ? <div><dt>{t('frame.events.col.organizer')}</dt><dd>{e.organizer}</dd></div> : null}
        {e.category ? <div><dt>{t('frame.events.col.category')}</dt><dd>{e.category}</dd></div> : null}
      </dl>
      {mapShown && inPerson(e) && <SnippetMount e={e} />}
      <div class="fr-toolbar">
        {inPerson(e) ? <button type="button" class="fr-btn" aria-expanded={mapShown} onClick={() => setMapShown(!mapShown)}><Icon name="map" />{mapShown ? t('frame.event.map.hide') : t('frame.event.map.show')}</button> : null}
        {directions ? <a class="fr-btn" href={directions} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.event.directions')}</a> : null}
        {e.onlineUrl ? <a class="fr-btn" href={e.onlineUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.event.join')}</a> : null}
        <FavoriteBar x={e} change={change} words={[t('frame.event.favorite'), t('frame.event.favorited')]} />
        <HeadMore>
          {e.url ? <a class="fr-btn fr-btn--quiet" href={e.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.event.page')}</a> : null}
          <AddTaskButton item={{ key: e.key, title: e.title, section: 'events', startsAt: at || null }} />
          <WriteAboutButton item={{ key: e.key, title: e.title }} />
          {e.addedBy === 'You' && !e.url && !editing && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEditing(true)}>{t('frame.event.edit')}</button>}
        </HeadMore>
      </div>
      {editing && EventForm && (
        <section class="fr-setcard" aria-label={t('frame.event.edit')}>
          <EventForm from={e} edit onCancel={() => setEditing(false)}
            onSave={async (/** @type {any} */ v) => { await change(store.editEvent(e.key, v, e)); await refreshEventDates([e.key]).catch(() => 0); setEditing(false); say(t('frame.event.saved'));
              // The page shows the date it was opened at: now the edited one.
              navigate(eventPath(e.key, v.startsAt), { replace: true }); }} />
        </section>
      )}
      {!past && e.status !== 'Canceled' && (
        <section class="fr-setcard" aria-labelledby="ev-you">
          <h2 class="fr-setcard__title" id="ev-you">{t('frame.event.you')}</h2>
          <div class="fr-seg" role="radiogroup" aria-label={t('frame.event.youGoing')}>
            {['Going', 'Maybe', 'No'].map((v) => (
              <button key={v} type="button" role="radio" aria-checked={going === v} onClick={() => answer(v)}>{t(`frame.events.going.${v}`)}</button>
            ))}
          </div>
          {Boolean(going) && (
            <label class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.note')}</span></span>
              <input class="fr-input" value={note} placeholder={t('frame.event.notePlaceholder')} onInput={(ev) => setNote(/** @type {HTMLInputElement} */ (ev.currentTarget).value)}
                onBlur={() => { if ((note.trim() || null) !== (e.goingNote ?? null)) change(store.going(e.key, going, note.trim() || null)); }} />
            </label>
          )}
          {going === 'Going' && (
            <label class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.ticket')}</span></span>
              <select class="fr-select" value={e.ticket ?? ''} onChange={(ev) => change(store.ticket(e.key, /** @type {HTMLSelectElement} */ (ev.currentTarget).value || null))}>
                <option value="">{t('frame.event.ticket.none')}</option>
                <option value="Registered">{t('frame.event.ticket.Registered')}</option>
                <option value="Ticket bought">{t('frame.event.ticket.Ticket bought')}</option>
              </select>
            </label>
          )}
          <label class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.remind')}</span><span class="fr-setrow__help">{t('frame.event.remindHelp')}</span></span>
            <select class="fr-select" value={String(reminders[0] ?? -1)} onChange={(ev) => { const m = Number(/** @type {HTMLSelectElement} */ (ev.currentTarget).value); change(store.eventReminders(e.key, m >= 0 ? [m] : null)); if (m >= 0) askToNotify(); }}>
              {REMIND.map((m) => <option key={m} value={String(m)}>{t(`frame.event.remind.${m}`)}</option>)}
            </select>
          </label>
          <div class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.addToCalendar')}</span><span class="fr-setrow__help">{e.addedToCalendarAt ? t('frame.event.inCalendar') : t('frame.event.addHelp')}</span></span>
            <div class="fr-toolbar">
              {calendarsInOrder(String(pref('events.addTo') ?? 'file')).map((where, i) => (where === 'file'
                ? <button key={where} type="button" class={`fr-btn ${i ? 'fr-btn--quiet' : ''}`} onClick={saveIcs}><Icon name="events" />{t('frame.event.ics')}</button>
                : <a key={where} class={`fr-btn ${i ? 'fr-btn--quiet' : ''}`} href={where === 'google' ? googleLink(exported) : outlookLink(exported)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={added}>{t(`frame.event.${where}`)}</a>))}
              <button type="button" class="fr-btn fr-btn--quiet" onClick={share}>{t('frame.event.share')}</button>
            </div>
          </div>
        </section>
      )}
      {past && (
        <section class="fr-setcard" aria-labelledby="ev-went">
          <h2 class="fr-setcard__title" id="ev-went">{t('frame.event.afterwards')}</h2>
          <label class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.went')}</span></span>
            <input type="checkbox" role="switch" class="fr-switch" checked={going === 'Going'} onChange={(ev) => change(store.going(e.key, /** @type {HTMLInputElement} */ (ev.currentTarget).checked ? 'Going' : null, note.trim() || null))} />
          </label>
          {going === 'Going' && (
            <label class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.event.wentNote')}</span></span>
              <input class="fr-input" value={note} placeholder={t('frame.event.wentPlaceholder')} onInput={(ev) => setNote(/** @type {HTMLInputElement} */ (ev.currentTarget).value)}
                onBlur={() => { if ((note.trim() || null) !== (e.goingNote ?? null)) change(store.going(e.key, 'Going', note.trim() || null)); }} />
            </label>
          )}
        </section>
      )}
      {typedNotes && <p class="fr-event-page__notes">{e.summary}</p>}
      {!typedNotes && (e.content || e.summary) && <div class="fr-reader__text fr-event-page__text"><ItemText html={e.content ?? e.summary} base={e.url} /></div>}
      {Boolean(e.recurrence) && (
        <section aria-labelledby="ev-dates">
          <h2 class="fr-label" id="ev-dates">{t('frame.event.otherDates')}</h2>
          {nextDates.length ? (
            <ul class="fr-rows">
              {nextDates.map((d) => (
                <li key={d.startsAt} class="fr-rows__row"><a href={href(eventPath(e.key, d.startsAt))}>{whenWords({ ...d, allDay: e.allDay }, now)}</a></li>
              ))}
            </ul>
          ) : <p class="fr-hint">{t('frame.event.noMoreDates')}</p>}
          <p class="fr-hint">{t('frame.event.seriesHelp')}</p>
        </section>
      )}
      {e.sourceKey && <p class="fr-hint"><a class="fr-link" href={href(calendarPath(e.sourceKey))}>{t('frame.event.fromCalendar', { name: e.sourceName })}</a></p>}
    </div>
  );
}

/** The map on an event's page, loaded only when it's shown (MapLibre is large). @param {{ e: any }} props */
function SnippetMount({ e }) {
  const [Snippet, setSnippet] = useState(/** @type {any} */ (null));
  useEffect(() => { import('../EventMapSnippet.jsx').then((m) => setSnippet(() => m.EventMapSnippet)).catch(() => {}); }, []);
  return Snippet ? <Snippet e={e} /> : <div class="fr-event-snippet fr-event-snippet__map" aria-busy="true" />;
}
