// Add, for Events: one event (modules/events.md, Add; 7.3). Paste an event's page, and
// Seymour reads the event it describes for search engines; or a link to a calendar file
// with one event; or open a calendar file you saved (a Facebook event's export is one);
// or type it in yourself (app/EventForm.jsx): a birthday, an appointment, plans.
// A page that links its whole calendar offers to follow it too. Facebook and Eventbrite
// don't share their events with other apps, and the sheet says so.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { completeAddress, feedLinks } from '@core/addresses.js';
import { calendarAddress, calendarLinks } from '@core/calendar-links.js';
import { eventOnPage } from '@core/event-page.js';
import { parseFeed } from '@core/feed-parse.js';
import { cleanForLibrary } from '@core/clean.js';
import * as store from '@db/v2/store.js';
import { eventFrom } from '@db/v2/from-feed.js';
import { library } from './library.js';
import { fetchFeed, fetchPage } from './checker.js';
import { refreshEventDates } from './event-dates.js';
import { navigate } from './router.js';
import { whenWords } from './events.js';
import { eventPath } from './screens/Events.jsx';
import { Icon } from './Icon.jsx';
import { useEventForm } from './event-form-mount.js';

/** @typedef {Parameters<typeof store.addEvent>[0]} NewEvent */

/** A calendar file's events as ones to add. @param {any} feed @param {number} now @returns {NewEvent[]} */
function eventsInFile(feed, now) {
  return (feed.items ?? []).map((/** @type {any} */ p) => eventFrom(p, { now, clean: (h) => cleanForLibrary(h, null).html ?? '' })).filter(Boolean).map((/** @type {any} */ f) => ({
    title: f.title || t('frame.addEvent.untitled'), startsAt: f.details.StartsAt, endsAt: f.details.EndsAt ?? null, allDay: Boolean(f.details.IsAllDay),
    zone: f.details.TimeZone ?? null, place: f.details.Place ?? null, onlineUrl: f.details.OnlineURL ?? null, organizer: f.details.Organizer ?? null,
    cost: f.details.Cost ?? null, status: f.details.Status ?? null, recurrence: f.details.Recurrence ?? null, summary: f.summary ?? null, url: f.url ?? null, uid: f.externalId ?? null, now,
  }));
}

/**
 * @param {{ onFollow: (url: string, feed: any, result: any) => unknown, onClose: () => void }} props
 */
export function AddEvent({ onFollow, onClose }) {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState(/** @type {'idle' | 'finding' | 'found' | 'done'} */ ('idle'));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [events, setEvents] = useState(/** @type {NewEvent[]} */ ([]));
  const [calendar, setCalendar] = useState(/** @type {{ url: string, feed: any, result: any } | null} */ (null));
  const [alsoFollow, setAlsoFollow] = useState(false);
  const [done, setDone] = useState(/** @type {{ keys: string[], first: NewEvent, followed: boolean } | null} */ (null));
  const [typing, setTyping] = useState(false);
  const EventForm = useEventForm(typing);
  // One you typed in: kept like one from a link, with no link.
  const addTyped = async (/** @type {any} */ ev) => {
    const now = Date.now();
    const made = await store.addEvent({ ...ev, url: null, uid: null, now });
    await library.change(made.changes);
    await refreshEventDates([made.key]).catch(() => 0);
    setDone({ keys: [made.key], first: { ...ev, now }, followed: false });
    setTyping(false);
    setPhase('done');
  };

  const reset = () => { setText(''); setPhase('idle'); setError(null); setEvents([]); setCalendar(null); setAlsoFollow(false); setDone(null); setTyping(false); };

  const find = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const raw = text.trim();
    if (!raw) return;
    setPhase('finding');
    setError(null);
    setCalendar(null);
    const now = Date.now();
    try {
      const cal = calendarAddress(raw);
      if (cal && 'error' in cal) { setError(cal.error); setPhase('idle'); return; }
      const address = cal?.url ?? completeAddress(raw);
      if (!address) { setError('invalid'); setPhase('idle'); return; }
      const r = await fetchFeed({ url: address, fresh: true });
      if (r.ok && r.feed?.format === 'iCal') {
        const found = eventsInFile(r.feed, now);
        // A whole calendar: follow it instead (or add one of its events).
        if (found.length > 1) setCalendar({ url: r.finalUrl ?? address, feed: r.feed, result: r });
        setEvents(found.slice(0, 1));
        if (!found.length) setError('noEvent');
        setPhase(found.length ? 'found' : 'idle');
        return;
      }
      const page = r.code === 'feed.not-a-feed' && r.html ? r : await fetchPage({ url: address });
      const html = page.html ?? '';
      if (!html) { setError('unreachable'); setPhase('idle'); return; }
      const base = page.finalUrl ?? address;
      const one = eventOnPage(html, base);
      // The calendar the page links to, offered to follow too.
      const links = [...feedLinks(html, base).map((l) => l.url).filter((u) => /\.ics|calendar|ical/i.test(u)), ...calendarLinks(html, base)];
      for (const url of links.slice(0, 3)) {
        const c = await fetchFeed({ url, fresh: true });
        if (c.ok && c.feed?.format === 'iCal') { setCalendar({ url: c.finalUrl ?? url, feed: c.feed, result: c }); break; }
      }
      if (!one) { setError('noEvent'); setPhase('idle'); return; }
      setEvents([{ ...one, uid: one.url, now }]);
      setPhase('found');
    } catch (err) {
      console.error('Add an event', err);
      setError('unreachable');
      setPhase('idle');
    }
  };

  const openFile = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!file) return;
    setError(null);
    try {
      const feed = parseFeed(await file.text(), { contentType: 'text/calendar' });
      const found = eventsInFile(feed, Date.now());
      if (!found.length) { setError('noEvent'); return; }
      setCalendar(null);
      setEvents(found.slice(0, 200));
      setPhase('found');
    } catch {
      setError('notCalendar');
    }
  };

  const add = async () => {
    const keys = [];
    for (const ev of events) {
      const made = await store.addEvent(ev);
      await library.change(made.changes);
      keys.push(made.key);
    }
    await refreshEventDates(keys).catch(() => 0);
    let followed = false;
    if (alsoFollow && calendar) { await onFollow(calendar.url, calendar.feed, calendar.result); followed = true; }
    setDone({ keys, first: events[0], followed });
    setPhase('done');
  };

  if (phase === 'done' && done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{done.keys.length === 1 ? t('frame.addEvent.added', { title: done.first.title }) : t('frame.addEvent.addedMany', { n: done.keys.length })}</p>
        {done.followed && <p class="fr-hint">{t('frame.addEvent.followedToo')}</p>}
        <div class="fr-toolbar">
          {done.keys.length === 1 && <button type="button" class="fr-btn fr-btn--primary" onClick={() => { onClose(); navigate(eventPath(done.keys[0], done.first.startsAt)); }}>{t('frame.addEvent.open')}</button>}
          <button type="button" class="fr-btn" onClick={reset}>{t('frame.add.another')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClose}>{t('frame.add.close')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addEvent.lead')}</p>
      <form class="fr-addform" onSubmit={find}>
        <input class="fr-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text}
          placeholder={t('frame.addEvent.placeholder')} aria-label={t('frame.addEvent.what')} aria-describedby={error ? 'fr-addev-error' : undefined}
          onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={phase === 'finding'}>{phase === 'finding' ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      <div class="fr-toolbar">
        <label class="fr-btn fr-btn--quiet fr-filebtn">
          <Icon name="events" />{t('frame.addEvent.file')}
          <input type="file" accept=".ics,text/calendar" class="sy-visually-hidden" onChange={openFile} />
        </label>
        <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={typing} onClick={() => setTyping(!typing)}><Icon name="plus" />{t('frame.addEvent.typeIt')}</button>
      </div>
      {typing && EventForm && <EventForm onSave={addTyped} onCancel={() => setTyping(false)} />}
      {error && <p class="fr-error" id="fr-addev-error" role="alert">{t(`frame.addEvent.error.${error}`)}</p>}
      {phase === 'found' && events.length > 0 && (
        <>
          <ul class="fr-rows" aria-label={t('frame.addEvent.foundLabel')}>
            {events.slice(0, 5).map((ev) => (
              <li key={`${ev.uid}@${ev.startsAt}`} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{ev.title}</p>
                  <p class="fr-rows__meta">{[whenWords(ev), ev.place ?? (ev.onlineUrl ? t('frame.events.online') : ''), ev.cost].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
          {events.length > 5 && <p class="fr-hint">{t('frame.addEvent.andMore', { n: events.length - 5 })}</p>}
          {calendar && (
            <label class="fr-setrow">
              <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.addEvent.alsoFollow', { name: calendar.feed.title || new URL(calendar.url).hostname })}</span>
                <span class="fr-setrow__help">{t('frame.addEvent.alsoFollowHelp', { n: calendar.feed.items?.length ?? 0 })}</span></span>
              <input type="checkbox" role="switch" class="fr-switch" checked={alsoFollow} onChange={(e) => setAlsoFollow(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            </label>
          )}
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={add}>{events.length === 1 ? t('frame.addEvent.add') : t('frame.addEvent.addMany', { n: events.length })}</button>
          </div>
        </>
      )}
    </div>
  );
}
