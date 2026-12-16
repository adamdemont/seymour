// Events (/events; modules/events.md, Table; prototype round 1): every date the calendars
// you follow have coming up, soonest first, a repeating event on each of its dates. A
// table (on a computer) or an agenda by day (the phone's default), with search and the
// filters: Upcoming only, Favorites, When, time of day, Online, Free only, Going or maybe,
// Status, a calendar, and Past. Canceled dates are struck through; a changed time says so.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead, orderedCols, shownWith } from '../col-menu.js';
import { href, route, navigate } from '../router.js';
import { useSourceLink } from '../source-link.js';
import { ScreenHead, Empty, useMenuDismiss, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { ShowDone, DoneMark, doneOf, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { DAY, dayOf, dayWords, timeWords, whenWords, ownZoneWords, countdown, rangeOf, partOfDay, dateKey, clashesIn, periodOf, freeThisWeekend } from '../events.js';
import { WeekView, MonthView, CardsView, YearView, FreeWeekend } from '../EventViews.jsx';
import { formatDate } from '@core/time.js';
import { firstDayOfWeek } from '@core/catalog.js';
import { clock } from '../player.js';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote } from '../Since.jsx';
import { newClass } from '../since.js';
import { Filters, changedFilters } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';

/** When something arrived in the library (New since you were last here). @param {any} x */
const arrived = (x) => x.arrivedAt;

const MORE = 300;
const VIEWS = ['table', 'agenda', 'week', 'month', 'map', 'cards', 'year'];
const CALENDAR_VIEWS = ['week', 'month', 'year'];
const VIEW_ICON = /** @type {Record<string, string>} */ ({ table: 'table', agenda: 'rows', week: 'week', month: 'month', map: 'map', cards: 'cards', year: 'stats' });
const STATUSES = ['Confirmed', 'Canceled', 'Rescheduled', 'Moved online'];
/** The table's columns after Title, and which way each sorts first. */
const COLUMNS = /** @type {[string, string | null, boolean][]} */ ([
  ['when', 'when', true], ['where', 'where', true], ['source', 'source', true], ['category', null, true], ['ends', null, true], ['duration', 'duration', false],
  ['tags', null, true], ['favorite', null, true], ['going', null, true], ['recurring', null, true], ['cost', 'cost', true], ['organizer', null, true],
  ['status', 'status', true], ['inCalendar', null, true],
]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
const START = { day: 0, upcoming: true, past: false, favorites: false, going: false, free: false, online: false, range: '', tod: '', status: '', source: '', q: '', sort: 'when', asc: true, limit: MORE };
const filters = signal(START);
const setFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
/** How far Week, Month and Year have moved from now. */
const periods = signal({ week: 0, month: 0, year: 0 });
const freeOpen = signal(false);

export const eventPath = (/** @type {string} */ key, /** @type {number} */ at) => `/events/item/${encodeURIComponent(key)}?at=${at}`;
export const calendarPath = (/** @type {string} */ key) => `/events/source/${encodeURIComponent(key)}`;

/** Canceled, Rescheduled, Moved online, Going, Maybe, Clash, Repeats. @param {{ e: any, clash: boolean }} props */
export function EventBadges({ e, clash }) {
  return (
    <>
      {e.status === 'Canceled' && <span class="fr-badge fr-badge--warn">{t('frame.events.status.Canceled')}</span>}
      {e.status === 'Rescheduled' && <span class="fr-badge fr-badge--live">{t('frame.events.status.Rescheduled')}</span>}
      {e.status === 'Moved online' && <span class="fr-badge">{t('frame.events.status.Moved online')}</span>}
      {e.going === 'Going' && <span class="fr-badge fr-badge--going">{t('frame.events.going.Going')}</span>}
      {e.going === 'Maybe' && <span class="fr-badge">{t('frame.events.going.Maybe')}</span>}
      {clash && <span class="fr-badge fr-badge--warn" title={t('frame.events.clashHelp')}>{t('frame.events.clash')}</span>}
      {Boolean(e.repeats) && <span class="fr-badge" title={t('frame.events.repeats')} aria-label={t('frame.events.repeats')}>↻</span>}
    </>
  );
}

/** Where: the venue, Online, or nothing. @param {any} e */
export const whereWords = (e) => (e.place || (e.onlineUrl ? t('frame.events.online') : ''));

/** @param {{ e: any }} props */
function TitleLink({ e }) {
  return (
    <>
      <a href={href(eventPath(e.key, e.startsAt))}>{e.title}</a>
      {e.alsoIn ? <span class="fr-hint fr-event__also">{t('frame.events.alsoIn', { names: e.alsoIn })}</span> : null}
    </>
  );
}

/** @param {{ rows: any[], now: number, clashes: Set<string> }} props */
function EventTable({ rows, now, clashes }) {
  const f = filters.value;
  const cols = /** @type {string[]} */ (pref('events.columns'));
  const shown = orderedCols(cols, COLUMNS);
  /** @param {string} sort */
  const sorting = (sort) => ({ asc: f.sort === sort ? f.asc : null, set: (/** @type {boolean} */ asc) => setFilters({ sort, asc }) });
  /** @param {any} e @param {string} id */
  const cell = (e, id) => {
    switch (id) {
      case 'when': return (
        <td class={e.status === 'Canceled' ? 'fr-event__off' : undefined}>
          {whenWords(e, now)}
          <span class="fr-hint fr-event__soon">{[countdown(e, now), ownZoneWords(e), e.status === 'Rescheduled' && e.previousStartsAt ? t('frame.events.movedFrom', { when: dayWords(dayOf({ startsAt: e.previousStartsAt, allDay: e.allDay }), now) }) : ''].filter(Boolean).join(' · ')}</span>
        </td>
      );
      case 'where': return <td>{whereWords(e)}</td>;
      case 'source': return <td>{e.sourceKey ? <a class="fr-link fr-plain" href={href(calendarPath(e.sourceKey))}>{e.sourceName}</a> : t('frame.articles.yours')}</td>;
      case 'category': return <td class="fr-muted">{e.category ?? ''}</td>;
      case 'ends': return <td class="fr-muted">{e.endsAt && !e.allDay ? timeWords({ startsAt: e.endsAt }) : ''}</td>;
      case 'duration': return <td class="fr-num fr-muted">{e.allDay ? t('frame.events.allDay') : e.endsAt && e.endsAt > e.startsAt ? clock((e.endsAt - e.startsAt) / 1000) : ''}</td>;
      case 'tags': return <td class="fr-muted">{e.tags ?? ''}</td>;
      case 'favorite': return <td>{e.favoritedAt ? <><Icon name="saved" /><span class="sy-visually-hidden">{t('frame.articles.col.favorite')}</span><DoneMark x={e} /></> : null}</td>;
      case 'going': return <td>{e.going ? t(`frame.events.going.${e.going}`) : ''}</td>;
      case 'recurring': return <td class="fr-muted">{e.repeats ? t('frame.events.repeats') : ''}</td>;
      case 'cost': return <td>{e.cost ?? ''}</td>;
      case 'organizer': return <td class="fr-muted">{e.organizer ?? ''}</td>;
      case 'status': return <td>{t(`frame.events.status.${e.status}`)}</td>;
      case 'inCalendar': return <td>{e.addedToCalendarAt ? <><Icon name="check" /><span class="sy-visually-hidden">{t('frame.events.col.inCalendar')}</span></> : null}</td>;
      default: return <td />;
    }
  };
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-events-table">
        <caption class="sy-visually-hidden">{t('frame.section.events')}</caption>
        <thead>
          <tr>
            <th scope="col" aria-sort={f.sort === 'title' ? (f.asc ? 'ascending' : 'descending') : undefined} {...colHead({ id: 'title', sort: sorting('title') })}>
              <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === 'title' ? { asc: !f.asc } : { sort: 'title', asc: true })}>
                {t('frame.events.col.title')}{f.sort === 'title' && <Icon name={f.asc ? 'up' : 'down'} />}
              </button>
            </th>
            {shown.map(([id, sort, up]) => (
              <th key={id} scope="col" class={id === 'duration' ? 'fr-num' : undefined} aria-sort={sort && f.sort === sort ? (f.asc ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, prefKey: 'events.columns', sort: sort ? sorting(sort) : undefined })}>
                {sort ? (
                  <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === sort ? { asc: !f.asc } : { sort, asc: up })}>
                    {t(`frame.events.col.${id}`)}{f.sort === sort && <Icon name={f.asc ? 'up' : 'down'} />}
                  </button>
                ) : t(`frame.events.col.${id}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={dateKey(e)} data-private={e.private ? '' : undefined} class={`${e.status === 'Canceled' ? 'is-read fr-event--off' : ''}${newClass('events', e.arrivedAt)}` || undefined}>
              <th scope="row" class="fr-table__title"><EventBadges e={e} clash={clashes.has(dateKey(e))} /><TitleLink e={e} /></th>
              {shown.map(([id]) => <Fragmentless key={id}>{cell(e, id)}</Fragmentless>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Renders its one child as it is (a keyed wrapper for a table cell). @param {{ children: any }} props */
function Fragmentless({ children }) { return children; }

/** Day by day: each day's dates with their times. @param {{ rows: any[], now: number, clashes: Set<string> }} props */
function Agenda({ rows, now, clashes }) {
  /** @type {Map<number, any[]>} */ const days = new Map();
  for (const e of rows) { const d = dayOf(e); if (!days.has(d)) days.set(d, []); days.get(d)?.push(e); }
  return (
    <div class="fr-agenda">
      {[...days.entries()].map(([day, list]) => (
        <section key={day} class="fr-agenda__day" aria-labelledby={`day-${day}`}>
          <h2 class="fr-label fr-agenda__head" id={`day-${day}`}>{dayWords(day, now)} <span class="fr-muted">{countdown({ startsAt: day, allDay: false, endsAt: day + DAY - 1 }, now)}</span></h2>
          <ul class="fr-rows">
            {list.map((e) => (
              <li key={dateKey(e)} data-private={e.private ? '' : undefined} class={`fr-rows__row fr-event ${e.status === 'Canceled' ? 'is-read fr-event--off' : ''}${newClass('events', e.arrivedAt)}`}>
                <span class="fr-event__time fr-num">{timeWords(e)}</span>
                <div class="fr-rows__body">
                  <p class="fr-rows__title"><EventBadges e={e} clash={clashes.has(dateKey(e))} /><TitleLink e={e} /></p>
                  <p class="fr-rows__meta">{[...new Set([whereWords(e), e.sourceName, ownZoneWords(e)])].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Which columns the table shows, on this device. */
function ColumnsMenu() {
  const cols = /** @type {string[]} */ (pref('events.columns'));
  const flip = (/** @type {string} */ id, /** @type {boolean} */ on) => setPref('events.columns', on ? shownWith(cols, id, COLUMNS.map(([c]) => c)) : cols.filter((c) => c !== id));
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  return (
    <details class="fr-menu" ref={ref} data-columns-menu>
      <summary class="fr-btn fr-btn--quiet"><Icon name="columns" />{t('frame.articles.columns')}</summary>
      <fieldset class="fr-menu__body">
        <legend class="sy-visually-hidden">{t('frame.articles.columns')}</legend>
        {COLUMNS.map(([id]) => (
          <label key={id} class="fr-menu__item">
            <input type="checkbox" checked={cols.includes(id)} onChange={(e) => flip(id, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
            {t(`frame.events.col.${id}`)}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

/** What a period is called: "Nov 16 to 22", "November 2026", "2026". @param {'week' | 'month' | 'year'} kind @param {{ start: number, end: number }} p @param {number} now */
function periodName(kind, p, now) {
  if (kind === 'year') return String(new Date(p.start).getFullYear());
  if (kind === 'month') return formatDate({ month: 'long', year: 'numeric' }, new Date(p.start));
  return t('frame.events.weekOf', { from: dayWords(p.start, now), to: dayWords(p.end - DAY, now) });
}

/** The Map view (7.1.1), and MapLibre with it, load only when it's chosen. @param {{ rows: any[], now: number }} props */
function MapMount({ rows, now }) {
  const [Map, setMap] = useState(/** @type {any} */ (null));
  useEffect(() => { import('../EventMap.jsx').then((m) => setMap(() => m.EventMap)).catch(() => {}); }, []);
  return Map ? <Map rows={rows} now={now} /> : <div class="fr-event-map" aria-busy="true" />;
}

function viewNow() {
  const v = pref('events.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'agenda' : 'table';
}

export function EventsScreen() {
  // Calendar's tabs (app/hub-tabs.jsx) open a view: /events?view=month.
  const askedView = route.value.query?.get('view') ?? '';
  useEffect(() => { if (VIEWS.includes(askedView)) { setPref('events.view', askedView); navigate('/events', { replace: true }); } }, [askedView]);
  useFromSaved(setFilters, { upcoming: false });
  useSourceLink('events', (source) => setFilters({ ...START, upcoming: false, source }));
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const view = viewNow();
  const calendarView = CALENDAR_VIEWS.includes(view);
  const firstDay = firstDayOfWeek();
  const period = calendarView ? periodOf(/** @type {'week' | 'month' | 'year'} */ (view), periods.value[/** @type {'week' | 'month' | 'year'} */ (view)], now, firstDay) : null;
  const range = period ? { lo: period.start, hi: period.end } : f.day ? { lo: f.day, hi: f.day + DAY } : f.past ? { lo: null, hi: now } : f.upcoming ? rangeOf(f.range, now) : { lo: null, hi: f.range ? rangeOf(f.range, now).hi : null };
  const cat = useCategoryFilter();
  const params = { cat: cat.key, lo: range.lo, hi: range.hi, fts: fts || null, favorites: f.favorites, done: doneOf(f), going: f.going, free: f.free, online: f.online, status: f.status || null, source: f.source || null,
    sort: f.sort, asc: f.past && f.sort === 'when' ? !f.asc : f.asc, limit: f.limit };
  const got = /** @type {any[] | undefined} */ (useQuery('events.list', params).result.value);
  // While a new answer comes, the last one stays, but only for the same view and period:
  // another period's dates would show in the wrong place.
  const shape = period ? `${view}:${period.start}` : 'list';
  const last = useRef(/** @type {{ shape: string, rows: any[] }} */ ({ shape: '', rows: [] }));
  if (got) last.current = { shape, rows: got };
  const all = got ?? (last.current.shape === shape ? last.current.rows : []);
  const rows = useMemo(() => (f.tod ? all.filter((e) => partOfDay(e) === f.tod || partOfDay(e) === 'allDay') : all), [all, f.tod]);
  const totals = /** @type {any} */ (useQuery('events.totals', { now }).result.value);
  const calendars = /** @type {{ key: string, name: string }[]} */ (useQuery('events.calendars').result.value ?? []);
  const clashes = useMemo(() => clashesIn(rows), [rows]);
  const weekend = rangeOf('weekend', now);
  const weekendRows = /** @type {any[]} */ (useQuery('events.list', { lo: freeOpen.value ? weekend.lo : 0, hi: freeOpen.value ? weekend.hi : 0, limit: 300 }).result.value ?? []);
  const free = useMemo(() => freeThisWeekend(weekendRows, weekendRows), [weekendRows]);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const shownAll = rows[0]?.shown ?? 0;
  const more = Math.max(0, shownAll - all.length);
  const narrowed = Boolean(f.day || f.q.trim() || f.favorites || f.going || f.free || f.online || f.range || f.tod || f.status || f.source || f.past || !f.upcoming);
  const clashCount = new Set([...clashes].map((k) => k.split('@')[0])).size;
  const sub = totals ? [
    // None at all: the empty card below says so, without "0 coming up" above it.
    !rows.length ? '' : f.past ? t('frame.events.subPast', { n: rows.length }) : t('frame.events.sub', { n: rows.length }),
    totals.going ? t('frame.events.goingCount', { n: totals.going }) : '',
    clashCount ? t('frame.events.clashCount', { n: clashCount }) : '',
  ].filter(Boolean).join(' · ') : '';
  const chip = (/** @type {'upcoming' | 'favorites' | 'going' | 'free' | 'online' | 'past'} */ id) => (
    <button type="button" class={`fr-chip ${f[id] ? 'is-on' : ''}`} aria-pressed={f[id]}
      onClick={() => setFilters({ [id]: !f[id], ...(id === 'past' && !f.past ? { upcoming: false } : {}), ...(id === 'upcoming' && !f.upcoming ? { past: false } : {}), limit: MORE })}>
      {f[id] && <Icon name="check" />}{t(`frame.events.filter.${id}`)}
    </button>
  );
  const select = (/** @type {'range' | 'tod' | 'status' | 'source'} */ id, /** @type {string} */ label, /** @type {[string, string][]} */ options) => (
    <select class="fr-select" value={f[id]} aria-label={label} onChange={(e) => setFilters({ [id]: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
      {options.map(([v, words]) => <option key={v} value={v}>{words}</option>)}
    </select>
  );
  const add = () => { addOpen.value = { section: 'events' }; };
  return (
    <div class={`fr-screen fr-events${totals?.items === 0 ? ' is-blank' : ''}`}>
      <ScreenHead title={titleWith('events', cat.name)} sub={sub} actions={<>
        {totals?.items !== 0 && <button type="button" class="fr-btn" aria-pressed={freeOpen.value} onClick={() => { freeOpen.value = !freeOpen.value; }}>{t('frame.events.free')}</button>}
        <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
      </>} />
      <CategoryChip section="events" name={cat.name} />
      <SinceNote section="events" rows={rows} arrived={arrived} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.events.search')} aria-label={t('frame.events.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <ViewMenu icon={VIEW_ICON[view]} name={t(`frame.events.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.events.view.${v}`)} title={t(`frame.events.view.${v}`)} onClick={() => setPref('events.view', v)}>
                <Icon name={VIEW_ICON[v]} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.events.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
        {view === 'table' && <ColumnsMenu />}
        {/* A printable agenda for a week or a trip (7.4): what's shown, without the controls. */}
        {(view === 'agenda' || view === 'week') && Boolean(rows.length) && <button type="button" class="fr-btn fr-btn--quiet fr-events__print" onClick={() => print()}>{t('frame.events.print')}</button>}
      </div>
      <Filters id="fr-events-filters" on={changedFilters(f, START)}>
        <div class="fr-toolbar fr-chips">
          {Boolean(f.day) && !calendarView && (
            <button type="button" class="fr-chip is-on" aria-pressed="true" onClick={() => setFilters({ day: 0 })}><Icon name="close" />{t('frame.events.onlyDay', { day: dayWords(f.day, now) })}</button>
          )}
          {!calendarView && !f.day && chip('upcoming')}
          {chip('favorites')}
          <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
          {!calendarView && !f.day && select('range', t('frame.events.when'), [['', t('frame.events.range.any')], ['today', t('frame.events.range.today')], ['weekend', t('frame.events.range.weekend')], ['week', t('frame.events.range.week')], ['month', t('frame.events.range.month')]])}
          {select('tod', t('frame.events.timeOfDay'), [['', t('frame.events.tod.any')], ['morning', t('frame.events.tod.morning')], ['afternoon', t('frame.events.tod.afternoon')], ['evening', t('frame.events.tod.evening')]])}
          {chip('online')}
          {chip('free')}
          {chip('going')}
          {select('status', t('frame.events.col.status'), [['', t('frame.events.anyStatus')], ...STATUSES.map((s) => /** @type {[string, string]} */ ([s, t(`frame.events.status.${s}`)]))])}
          {calendars.length > 1 && select('source', t('frame.events.calendar'), [['', t('frame.events.everyCalendar')], ...calendars.map((c) => /** @type {[string, string]} */ ([c.key, c.name]))])}
          {!calendarView && !f.day && chip('past')}
        </div>
      </Filters>
      {period && (
        <div class="fr-toolbar fr-period">
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { periods.value = { ...periods.value, [view]: periods.value[/** @type {'week' | 'month' | 'year'} */ (view)] - 1 }; }}><Icon name="prev" />{t('frame.events.previous')}</button>
          <h2 class="fr-period__name">{periodName(/** @type {'week' | 'month' | 'year'} */ (view), period, now)}</h2>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { periods.value = { ...periods.value, [view]: 0 }; }}>{t('frame.events.today')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { periods.value = { ...periods.value, [view]: periods.value[/** @type {'week' | 'month' | 'year'} */ (view)] + 1 }; }}>{t('frame.events.next')}<Icon name="next" /></button>
        </div>
      )}
      {freeOpen.value && <FreeWeekend rows={free} now={now} onClose={() => { freeOpen.value = false; }} />}
      {totals && totals.items === 0 && (
        <Empty title={t('frame.events.none')} text={t('frame.events.noneText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="plus" />{t('frame.add.title')}</button>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && !calendarView && (narrowed
        ? (
          <Empty title={t('frame.articles.noMatch')} text={t('frame.events.noMatchText')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        )
        : (
          <Empty title={t('frame.events.nothingSoon')} text={t('frame.events.nothingSoonText')}>
            <button type="button" class="fr-btn" onClick={() => setFilters({ upcoming: false, limit: MORE })}>{t('frame.events.showAll')}</button>
          </Empty>
        ))}
      {Boolean(rows.length) && view === 'table' && <EventTable rows={rows} now={now} clashes={clashes} />}
      {Boolean(rows.length) && view === 'agenda' && <Agenda rows={rows} now={now} clashes={clashes} />}
      {Boolean(rows.length) && view === 'map' && <MapMount rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'cards' && <CardsView rows={rows} now={now} clashes={clashes} />}
      {Boolean(totals?.items) && view === 'week' && period && <WeekView rows={rows} start={period.start} now={now} clashes={clashes} />}
      {Boolean(totals?.items) && view === 'month' && period && <MonthView rows={rows} start={period.start} now={now} firstDay={firstDay} clashes={clashes} onDay={(day) => { setFilters({ day }); setPref('events.view', 'agenda'); }} />}
      {Boolean(totals?.items) && view === 'year' && period && (
        <YearView rows={rows} start={period.start} now={now} firstDay={firstDay} onMonth={(offset) => { periods.value = { ...periods.value, month: offset }; setPref('events.view', 'month'); }} />
      )}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}
