// Home (R10 steps 3 and 4; modules/home.md, prototype round 1): a dashboard of widgets,
// each answering one question and opening the table it summarizes. Nothing is
// recommended: everything comes from what you follow, your tasks and your taxonomy.

import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, num } from '@core/catalog.js';
import { when, exact, formatDate, localDay, partOfDay, sameDayBefore } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { href, navigate } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { myContent, isOn } from '../sections-on.js';
import { Icon } from '../Icon.jsx';
import { useMenuDismiss } from '../ui.jsx';
import { say } from '../toast.jsx';
import { clock as nowClock } from '../Panel.jsx';
import { useAttention } from '../attention.js';
import { addOpen } from '../add-open.js';
import { play, clock, current, playing, toggle, skip, next, time, length } from '../player.js';
import { today, entryTitle, entryPath, excerptOf } from '../journal.js';
import { playSpeed, minutesLeftAt } from '../speed-time.js';
import { openEntryForm } from '../AddForms.jsx';
import { days, dueWords, minutesWords, isDone, toggleDone, taskPath } from '../tasks.js';
import { WORDS_A_MINUTE } from '../articles.js';
import { dayOf as eventDay, countdown } from '../events.js';
import { online } from '../app-shell.js';
import { Welcome } from '../Starters.jsx';
import { Guide } from '../Guide.jsx';
import { singleKeys } from '../rows.js';
import { lookOpen, lookDay, LOOK_COUNT } from '../look.js';
import { CheckIn } from '../CheckIn.jsx';
import { BillsDue } from '../TaskAmount.jsx';
import { Briefing } from '../Briefing.jsx';
import { ChangedCard } from './Changed.jsx';
import { datesAhead, windowOf, DATE_MODULES } from '../dates-ahead.js';

const DAY = 86_400_000;
const CONTENT = ['articles', 'events', 'forums', 'social', 'podcasts', 'videos'];

/**
 * The widgets Home can show, in their first order, which are on at first and how wide
 * (columns of three on a computer). filterable: takes a category, tag or source.
 * @type {{ type: string, on: boolean, size: number, filterable?: boolean }[]}
 */
export const WIDGETS = [
  { type: 'attention', on: true, size: 3 },
  { type: 'dates', on: true, size: 3 },
  { type: 'continue', on: true, size: 3 },
  { type: 'picks', on: true, size: 2 },
  { type: 'upnext', on: true, size: 1 },
  { type: 'tasks', on: true, size: 1 },
  { type: 'coming', on: true, size: 1 },
  { type: 'counts', on: true, size: 3 },
  { type: 'newest', on: true, size: 2, filterable: true },
  { type: 'saved', on: true, size: 1 },
  { type: 'people', on: true, size: 1 },
  { type: 'onthisday', on: true, size: 1 },
  { type: 'section-videos', on: true, size: 3, filterable: true },
  { type: 'section-podcasts', on: true, size: 2, filterable: true },
  { type: 'minutes', on: true, size: 1 },
  { type: 'bytag', on: true, size: 2 },
  { type: 'notes', on: true, size: 1 },
  { type: 'section-articles', on: false, size: 2, filterable: true },
  { type: 'section-events', on: false, size: 1, filterable: true },
  { type: 'section-forums', on: false, size: 2, filterable: true },
  { type: 'section-social', on: false, size: 1, filterable: true },
  { type: 'bycat', on: false, size: 1 },
  { type: 'stats', on: false, size: 2 },
  { type: 'quickadd', on: false, size: 1 },
  { type: 'car', on: false, size: 1 },
  { type: 'journal', on: false, size: 1 },
  { type: 'countdown', on: false, size: 1 },
  { type: 'bills', on: false, size: 1 },
  { type: 'briefing', on: false, size: 2 },
];
export const WIDGET = Object.fromEntries(WIDGETS.map((w) => [w.type, w]));
/** Widgets that join a saved layout switched on: new kinds of thing you'd want to see at once. */
const JOIN_ON = new Set(['dates']);

/** @typedef {{ id: string, type: string, on: boolean, size: number, filter?: string | null }} Placed */

/** This device's layout: yours, or the first one. @returns {Placed[]} */
export function layout() {
  const mine = /** @type {Placed[] | null} */ (pref('home.layout'));
  if (Array.isArray(mine) && mine.length) {
    // A widget added to Seymour since the layout was saved joins it, off (Dates ahead, on).
    const have = new Set(mine.map((w) => w.type));
    const kept = mine.filter((w) => WIDGET[w.type]);
    const added = WIDGETS.filter((w) => !have.has(w.type)).map((w) => ({ id: w.type, type: w.type, on: JOIN_ON.has(w.type), size: w.size }));
    // One that joins on goes near the top, after Needs attention, where it'll be seen.
    const top = added.filter((w) => w.on), rest = added.filter((w) => !w.on);
    const at = kept.findIndex((w) => w.type === 'attention') + 1;
    return [...kept.slice(0, at), ...top, ...kept.slice(at), ...rest];
  }
  return WIDGETS.map((w) => ({ id: w.type, type: w.type, on: w.on, size: w.size }));
}

/** Where a widget's header goes: the table it summarizes. @param {Placed} w */
export function widgetPath(w) {
  if (w.type.startsWith('section-')) return `/${w.type.slice(8)}`;
  return ({
    attention: '/needs-attention', continue: '/podcasts', picks: '/home', upnext: '/queue', tasks: '/tasks', coming: '/events', dates: '/modules', counts: '/home', newest: '/articles',
    saved: '/saved', bytag: '/saved', people: '/people', onthisday: '/journal', journal: '/journal', notes: '/saved/notes', bycat: '/home', stats: '/articles', quickadd: '/home', minutes: '/home', car: '/car',
    countdown: '/events', bills: '/tasks', briefing: '/home',
  })[w.type] ?? '/home';
}

/** An item's page. @param {any} x */
const itemPath = (x) => `/${x.section}/item/${encodeURIComponent(x.key)}`;

/** A row in a widget: what it is, from where, when. @param {{ x: any, now: number, extra?: string }} props */
function Row({ x, now, extra }) {
  return (
    <li class={`fr-wrow ${x.readAt ? 'is-read' : ''}`}>
      <a href={href(itemPath(x))}>
        <span class="fr-wrow__title">{x.title}</span>
        <span class="fr-rows__meta">{t(`frame.section.${x.section}`)}{x.sourceName ? ` · ${x.sourceName}` : ''}{x.publishedAt ? ` · ${when(x.publishedAt, now)}` : ''}{extra ? ` · ${extra}` : ''}</span>
      </a>
    </li>
  );
}

/**
 * What's left of an episode, a video or an article, in minutes as you'll hear or watch it:
 * at its speed (app/speed-time.js), unless Settings, Playback says times are at 1×.
 * @param {{ section: string, duration: number | null, progress: number | null, sourceOptions?: string | null }} x
 */
const leftAt = (x) => {
  const speed = pref('playback.timeAtSpeed') === false ? 1 : playSpeed(x, { playback: pref('playback.speed'), videos: pref('videos.speed') });
  return { min: minutesLeftAt(x.duration, x.progress, speed), speed };
};
/** The same in words: "25 min left", or "25 min left at 1.5×" when the speed isn't 1×. @param {any} x */
const leftWords = (x) => {
  const l = leftAt(x);
  const time = minutesWords(l.min) || t('frame.home.aMinute');
  return l.speed === 1 ? t('frame.home.left', { time }) : t('frame.home.leftAt', { time, speed: num(l.speed) });
};
/** Up next's: "25 min", or "25 min at 1.5×". @param {any} x */
const timeWords = (x) => {
  const l = leftAt(x);
  const time = minutesWords(l.min) || t('frame.home.aMinute');
  return l.speed === 1 ? time : t('frame.home.timeAt', { time, speed: num(l.speed) });
};

function Attention() {
  const a = useAttention();
  if (!a.count) return null;
  return (
    <ul class="fr-wlist">
      {a.open.map((s) => (
        <li key={s.key} class="fr-wrow fr-wrow--split">
          <span><span class="fr-wrow__title">{s.name}</span><span class="fr-rows__meta">{t(`frame.home.health.${s.health}`)}</span></span>
          <a class="fr-btn" href={href('/needs-attention')}>{t('frame.home.look')}</a>
        </li>
      ))}
      {a.events.slice(0, 3).map((/** @type {any} */ e) => (
        <li key={e.key} class="fr-wrow"><a href={href(`/events/item/${encodeURIComponent(e.key)}`)}><span class="fr-wrow__title">{e.title}</span><span class="fr-rows__meta">{t('frame.home.eventChanged')}</span></a></li>
      ))}
    </ul>
  );
}

function Continue() {
  // From the start of a day, so the query's parameters hold still between renders.
  const since = new Date().setHours(0, 0, 0, 0) - 14 * 86_400_000;
  const rows = /** @type {any[]} */ (useQuery('home.continue', { wpm: WORDS_A_MINUTE, since }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.continue.empty')}</p>;
  const total = rows.reduce((a, x) => a + leftAt(x).min, 0);
  return (
    <>
      <p class="fr-wsub">{t('frame.home.leftInAll', { time: minutesWords(total) })}</p>
      <ul class="fr-wcards">
        {rows.map((x) => (
          <li key={x.key} class="fr-wcard">
            <a href={href(itemPath(x))}>
              <span class="fr-wcard__art">{x.imageUrl ? <img src={x.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Icon name={x.section} />}
                <span class="fr-wcard__bar"><i style={{ width: `${Math.min(100, Math.round((x.progress / (x.duration || 1)) * 100))}%` }} /></span></span>
              <span class="fr-wrow__title">{x.title}</span>
              <span class="fr-rows__meta">{x.sourceName ?? ''} · <span class="fr-keep">{leftWords(x)}</span></span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function UpNext() {
  const rows = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.upnext.empty')}</p>;
  const total = rows.reduce((a, x) => a + leftAt(x).min, 0);
  return (
    <>
      <p class="fr-wsub">{t('frame.home.queued', { n: rows.length, time: minutesWords(total) })}</p>
      <ul class="fr-wlist">{rows.slice(0, 5).map((x) => <Row key={x.key} x={x} now={Date.now()} extra={timeWords(x)} />)}</ul>
      <div class="fr-wfoot"><button type="button" class="fr-btn fr-btn--primary" onClick={() => play(rows[0].key)}><Icon name="play" />{t('frame.home.playAll')}</button></div>
    </>
  );
}

function Tasks() {
  const at = days();
  const rows = /** @type {any[]} */ (useQuery('home.tasks', { until: at.today + 4 * DAY, now: Math.floor(Date.now() / 60_000) * 60_000 }).result.value ?? []);
  return (
    <>
      {rows.length ? (
        <ul class="fr-wlist">
          {rows.map((x) => (
            <li key={x.key} class="fr-wrow fr-wrow--task">
              <input type="checkbox" class="fr-task__check" checked={isDone(x)} aria-label={t('frame.tasks.complete', { title: x.title })} onChange={() => toggleDone(x)} />
              <a href={href(taskPath(x.key))}>
                <span class="fr-wrow__title">{x.title}</span>
                <span class={`fr-rows__meta ${x.dueAt < at.today ? 'is-late' : ''}`}>{dueWords(x, at)}{x.project ? ` · ${x.project}` : ''}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : <p class="fr-wempty">{t('frame.home.tasks.empty')}</p>}
      <div class="fr-wfoot"><a class="fr-btn fr-btn--quiet" href={href('/tasks')}><Icon name="plus" />{t('frame.home.addTask')}</a></div>
    </>
  );
}

/**
 * Countdown (the module research, Events quick wins): the next events you're going to or
 * favorited, however far off, each with how long until it ("In 12 days") and its day. A
 * private category's stay off Home; a canceled one drops out.
 */
function Countdown() {
  const lo = Math.floor(Date.now() / 600_000) * 600_000;
  const going = /** @type {any[]} */ (useQuery('events.list', { lo, going: true, limit: 20 }).result.value ?? []);
  const favs = /** @type {any[]} */ (useQuery('events.list', { lo, favorites: true, limit: 20 }).result.value ?? []);
  // Each event once, at its next date.
  /** @type {Map<string, any>} */ const first = new Map();
  for (const e of [...going, ...favs]) {
    if (e.private || e.status === 'Canceled') continue;
    if (!first.has(e.key) || e.startsAt < first.get(e.key).startsAt) first.set(e.key, e);
  }
  const rows = [...first.values()].sort((a, b) => a.startsAt - b.startsAt).slice(0, 5);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.countdown.empty')}</p>;
  const now = Date.now();
  return (
    <ul class="fr-wlist">
      {rows.map((e) => (
        <li key={e.key} class="fr-wrow">
          <a href={href(`/events/item/${encodeURIComponent(e.key)}?at=${e.startsAt}`)}>
            <span class="fr-wrow__title">{e.title}</span>
            <span class="fr-rows__meta">{countdown(e, now)} · {formatDate({ weekday: 'short', month: 'short', day: 'numeric' }, new Date(eventDay(e)))}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Coming() {
  const today = days().today;
  // A private category's (0.19) are kept off Home, here and in the widgets below.
  const rows = /** @type {any[]} */ (useQuery('events.list', { lo: Math.floor(Date.now() / 600_000) * 600_000, hi: today + 7 * DAY, limit: 30 }).result.value ?? []).filter((r) => !r.private);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.coming.empty')}</p>;
  /** @type {Map<number, any[]>} */ const byDay = new Map();
  // An all-day date is kept as midnight UTC: its own day, wherever you are.
  for (const e of rows) {
    const d = eventDay(e);
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }
  // Two events at once on the same day: each marked.
  /** @param {any} e @param {any[]} list */
  function clash(e, list) {
    const end = (/** @type {any} */ x) => x.endsAt ?? x.startsAt + 3_600_000;
    return list.some((o) => o !== e && !e.allDay && !o.allDay && end(e) > o.startsAt && end(o) > e.startsAt);
  }
  return (
    <div>
      {[...byDay].map(([d, list]) => (
        <div key={d}>
          <p class="fr-wday">{d === today ? t('frame.home.today') : d === today + DAY ? t('frame.home.tomorrow') : formatDate({ weekday: 'short', month: 'short', day: 'numeric' }, new Date(d))}</p>
          <ul class="fr-wlist">
            {list.map((e) => (
              <li key={`${e.key}:${e.startsAt}`} class="fr-wrow">
                <a href={href(`/events/item/${encodeURIComponent(e.key)}?at=${e.startsAt}`)}>
                  <span class="fr-wrow__title">{e.going === 'Going' ? <span class="fr-badge">{t('frame.home.going')}</span> : null}{clash(e, list) ? <span class="fr-badge fr-badge--warn">{t('frame.home.clash')}</span> : null}{e.title}</span>
                  <span class="fr-rows__meta">{e.allDay ? t('frame.home.allDay') : formatDate({ hour: 'numeric', minute: '2-digit' }, new Date(e.startsAt))}{e.place ? ` · ${e.place}` : ''}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** At most this many rows in Dates ahead; the rest are counted. */
const DATES_SHOWN = 8;

/**
 * Dates ahead (December 16): what's coming up in your modules, from the dates they keep
 * (app/dates-ahead.js): renewals, refills, vaccines, visits, warranties, domains, upkeep,
 * harvests, releases and occasions. A switched-off module's dates stay off Home.
 */
function DatesAhead() {
  const day = today();
  const win = windowOf(day);
  const rows = /** @type {any[]} */ (useQuery('home.dates', win).result.value ?? []);
  const list = datesAhead(rows, day, Date.now()).filter((r) => isOn(r.module));
  if (!list.length) return <p class="fr-wempty">{t('frame.home.dates.empty')}</p>;
  const more = list.length - DATES_SHOWN;
  /** @param {number} n */
  const away = (n) => (n === 0 ? t('frame.home.today') : n === 1 ? t('frame.home.tomorrow') : n < 0 ? t('frame.home.dates.late', { n: -n }) : t('frame.home.dates.in', { n }));
  return (
    <div>
      <ul class="fr-wlist">
        {list.slice(0, DATES_SHOWN).map((r) => (
          <li key={`${r.module}:${r.key}`} class="fr-wrow">
            <a href={href(r.tab ? `/${r.module}/${r.tab}` : `/${r.module}`)}>
              <span class="fr-wrow__title">
                {r.late ? <><span class="fr-badge fr-badge--warn">{t('frame.home.dates.lateBadge')}</span>{' '}</> : null}
                {r.whose ? t('frame.home.dates.whose', { name: r.name ?? '', whose: r.whose }) : r.name}
              </span>
              <span class="fr-rows__meta">
                {t(`frame.home.dates.kind.${r.kind}`)} · {away(r.days)}{' · '}
                {r.at != null ? formatDate({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, new Date(r.at))
                  : formatDate({ weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }, new Date(`${r.date}T00:00:00Z`))}
                {' · '}{t(`frame.section.${r.module}`)}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {more > 0 ? <p class="fr-wsub">{t('frame.home.dates.more', { n: more })}</p> : null}
    </div>
  );
}

function Counts() {
  const { now, todayEnd } = nowClock();
  const counts = Object.fromEntries(/** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []).map((r) => [r.section, r.count]));
  return (
    <div class="fr-tiles">
      {[...(isOn('tasks') ? ['tasks'] : []), ...myContent()].map((id) => (
        <a key={id} class={`fr-tile ${(counts[id] ?? 0) === 0 ? 'is-zero' : ''}`} href={href(`/${id}`)}>
          <span class="fr-tile__name"><Icon name={id} />{t(`frame.section.${id}`)}</span>
          <span class="fr-tile__big fr-num">{counts[id] ?? 0}</span>
          <span class="fr-tile__sub">{t(`frame.count.${id}`)}</span>
        </a>
      ))}
    </div>
  );
}

/** Newest, with a line where you last looked. @param {{ w: Placed, lastLooked: number }} props */
function Newest({ w, lastLooked }) {
  const rows = /** @type {any[]} */ (useQuery('home.newest', { filter: w.filter ?? null, limit: 10 }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.nothingYet')}</p>;
  const now = Date.now();
  const at = rows.findIndex((x) => lastLooked >= x.publishedAt);
  return (
    <ul class="fr-wlist">
      {rows.map((x, i) => (
        <Fragment key={x.key}>
          {i === at && Boolean(lastLooked) && <li class="fr-since" role="separator">{t('frame.home.since')}</li>}
          <Row x={x} now={now} />
        </Fragment>
      ))}
      {Boolean(lastLooked) && at === -1 && <li class="fr-since" role="separator">{t('frame.home.allNew')}</li>}
    </ul>
  );
}

/**
 * Today's picks: the newest unread from each source, the ones you open most first, with why
 * when there's a reason worth saying.
 */
function Picks() {
  const [at] = useState(() => Date.now());
  const rows = /** @type {any[]} */ (useQuery('home.picks', { since: at - 60 * DAY, fresh: at - 3 * DAY, limit: 6 }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.picks.empty')}</p>;
  // Only a reason that sets one apart: on a new library everything would be "new to you".
  const why = (/** @type {any} */ x) => (x.kept >= 2 ? t('frame.home.picks.kept') : x.got >= 6 && x.read * 3 >= x.got * 2 ? t('frame.home.picks.most') : '');
  return (
    <ul class="fr-wlist">
      {rows.map((x) => <Row key={x.key} x={x} now={at} extra={why(x)} />)}
    </ul>
  );
}

/** A section's widget. @param {{ w: Placed }} props */
function Section({ w }) {
  const id = w.type.slice(8);
  const v2 = id[0].toUpperCase() + id.slice(1);
  const rows = /** @type {any[]} */ (useQuery('home.section', { section: v2, filter: w.filter ?? null, limit: id === 'videos' ? 8 : 5, now: Math.floor(Date.now() / 600_000) * 600_000 }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t(`frame.home.section.empty.${id}`)} <button type="button" class="fr-link" onClick={() => { addOpen.value = { section: id }; }}>{t('frame.home.addHere')}</button></p>;
  const now = Date.now();
  if (id === 'videos') {
    return (
      <ul class="fr-wcards fr-wcards--video">
        {rows.map((x) => (
          <li key={x.key} class="fr-wcard">
            <a href={href(itemPath(x))}>
              <span class="fr-wcard__art">{x.imageUrl ? <img src={x.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Icon name="videos" />}
                {x.duration ? <span class="fr-wcard__dur fr-num">{clock(x.duration)}</span> : null}</span>
              <span class="fr-wrow__title">{x.title}</span>
              <span class="fr-rows__meta">{x.sourceName ?? ''} · {when(x.publishedAt, now)}</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (id === 'podcasts') {
    return (
      <ul class="fr-wlist">
        {rows.map((x) => (
          <li key={x.key} class="fr-wrow fr-wrow--task">
            <button type="button" class="fr-iconbtn" aria-label={t('frame.home.playThis', { title: x.title })} onClick={() => play(x.key)}><Icon name={current.value?.key === x.key && playing.value ? 'pause' : 'play'} /></button>
            <a href={href(itemPath(x))}><span class="fr-wrow__title">{x.title}</span><span class="fr-rows__meta">{x.sourceName ?? ''}{x.duration ? ` · ${minutesWords(Math.round(x.duration / 60))}` : ''}</span></a>
          </li>
        ))}
      </ul>
    );
  }
  if (id === 'events') return <ul class="fr-wlist">{rows.map((x) => <Row key={x.key} x={{ ...x, publishedAt: null }} now={now} extra={exact(x.startsAt)} />)}</ul>;
  return <ul class="fr-wlist">{rows.map((x) => <Row key={x.key} x={x} now={now} />)}</ul>;
}

function People() {
  const rows = /** @type {any[]} */ (useQuery('home.people').result.value ?? []);
  const now = Date.now();
  return <ul class="fr-wlist">{rows.map((x) => <Row key={x.key} x={x} now={now} />)}</ul>;
}

/** On this day: journal entries about this day in earlier years, then highlights and notes made on it. */
function OnThisDayWidget() {
  const day = today();
  const rows = /** @type {any[]} */ (useQuery('journal.onThisDay', { today: day }).result.value ?? []);
  const notes = /** @type {any[]} */ (useQuery('notes.onThisDay', { days: sameDayBefore(day), limit: 5 }).result.value ?? []);
  return (
    <ul class="fr-wlist">
      {rows.map((e) => (
        <li key={e.key} class="fr-wrow">
          <a href={href(entryPath(e.key))}>
            <span class="fr-wrow__title">{entryTitle(e)}</span>
            <span class="fr-rows__meta">{t('frame.journal.yearsAgo', { n: e.yearsAgo })}{excerptOf(e.excerpt ?? '') ? ` · ${excerptOf(e.excerpt ?? '').slice(0, 80)}` : ''}</span>
          </a>
        </li>
      ))}
      {notes.map((m) => (
        <li key={m.key} class="fr-wrow fr-wrow--note">
          <a href={href(m.itemKey ? `/${m.section}/item/${encodeURIComponent(m.itemKey)}` : '/saved/notes')}>
            <span class={`fr-wrow__title fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{m.quote || m.note}</span>
            <span class="fr-rows__meta">{t('frame.journal.yearsAgo', { n: m.yearsAgo })}{m.itemTitle ?? m.sourceName ? ` · ${t('frame.notes.on', { what: m.itemTitle ?? m.sourceName })}` : ''}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * A quick line to today's entry (14.3; the module research, Journal quick wins): typed on
 * Home, it goes at the end of today's latest entry as a paragraph of its own, or starts
 * today's entry when there's none, without leaving Home.
 * @param {string} day
 * @param {string | null} into the entry to add to, if any
 * @param {string} line
 */
async function addLine(day, into, line) {
  const words = line.trim();
  if (!words) return null;
  if (into) {
    const e = /** @type {any} */ (await library.query('journal.item', { key: into }));
    if (e && !e.trashedAt) {
      const body = String(e.body ?? '').replace(/\s+$/, '');
      await library.change(store.editJournalEntry(into, { body: body ? `${body}\n\n${words}` : words }));
      return into;
    }
  }
  const made = store.addJournalEntry({ date: day, body: words, status: pref('journal.newStatus') === 'Draft' ? 'Draft' : 'Final', now: Date.now() });
  await library.change(made.changes);
  return made.key;
}

/** Today's entry: how today's going, what you've written today, or a start. */
function TodayEntry() {
  const day = today();
  const rows = /** @type {any[]} */ (useQuery('journal.list', { day, limit: 3 }).result.value ?? []).filter((r) => !r.private);
  const [line, setLine] = useState('');
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const key = await addLine(day, rows[0]?.key ?? null, line);
    if (!key) return;
    setLine('');
    say(t('frame.home.lineAdded'), () => navigate(entryPath(key)), t('frame.home.lineOpen'));
  };
  return (
    <>
      <CheckIn day={day} today compact />
      <form class="fr-addform fr-wline" onSubmit={add}>
        <input class="fr-input" value={line} placeholder={t('frame.home.linePlaceholder')} aria-label={t('frame.home.line')}
          onInput={(e) => setLine(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={!line.trim()}>{t('frame.home.lineAdd')}</button>
      </form>
      {rows.length > 0 && (
        <ul class="fr-wlist">
          {rows.map((e) => (
            <li key={e.key} class="fr-wrow">
              <a href={href(entryPath(e.key))}>
                <span class="fr-wrow__title">{entryTitle(e)}</span>
                <span class="fr-rows__meta">{t('frame.journal.words', { n: e.words ?? 0 })}{e.status === 'Draft' ? ` · ${t('frame.journal.draft')}` : ''}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <button type="button" class="fr-btn" onClick={() => openEntryForm(day)}><Icon name="plus" />{rows.length ? t('frame.home.journalMore') : t('frame.home.journalStart')}</button>
    </>
  );
}

function Saved() {
  const rows = /** @type {any[]} */ (useQuery('saved.recent', { done: false, limit: 5 }).result.value ?? []).filter((r) => !r.private);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.saved.empty')}</p>;
  const now = Date.now();
  return <ul class="fr-wlist">{rows.map((x) => <Row key={x.key} x={{ ...x, publishedAt: null }} now={now} extra={t('frame.saved.favoritedWhen', { when: when(x.favoritedAt, now) })} />)}</ul>;
}

function ByTag() {
  const rows = /** @type {any[]} */ (useQuery('saved.tags', { done: false }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.saved.noTags')}</p>;
  return (
    <div class="fr-tiles">
      {rows.slice(0, 6).map((g) => (
        <a key={g.key} class="fr-tile" href={href(`/saved/tag/${encodeURIComponent(g.key)}`)} style={g.color ? { borderTopColor: g.color } : undefined}>
          <span class="fr-tile__name">#{g.name}</span><span class="fr-tile__big fr-num">{g.n}</span>
          <span class="fr-tile__sub">{String(g.sections ?? '').split(',').filter(Boolean).map((s) => t(`frame.section.${s}`)).join(', ')}</span>
        </a>
      ))}
    </div>
  );
}

/** Where a note on Home goes: its item's page, else Notes. @param {any} m */
const notePath = (m) => (m.itemKey ? `/${m.section}/item/${encodeURIComponent(m.itemKey)}` : '/saved/notes');

function Notes() {
  const rows = /** @type {any[]} */ (useQuery('notes.list', { limit: 4 }).result.value ?? []).filter((r) => !r.private);
  // From your notes (3.5.3): the first of today's Look again, when it isn't among the latest.
  const look = Number(pref('notes.lookAgain') ?? LOOK_COUNT);
  const older = /** @type {any[]} */ (useQuery('notes.lookAgain', { ...lookDay(), limit: look ? 1 : 0 }).result.value ?? []);
  const from = older[0] && !rows.some((r) => r.key === older[0].key) ? older[0] : null;
  if (!rows.length) return <p class="fr-wempty">{t('frame.saved.noNotes')}</p>;
  return (
    <>
      <ul class="fr-wlist">
        {rows.map((m) => (
          <li key={m.key} class="fr-wrow">
            <a href={href(notePath(m))}>
              <span class={`fr-wrow__title fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{m.quote || m.note || ''}</span>
              <span class="fr-rows__meta">{m.itemTitle ? t('frame.notes.on', { what: m.itemTitle }) : ''}</span>
            </a>
          </li>
        ))}
      </ul>
      {from && (
        <div class="fr-wfrom">
          <p class="fr-label">{t('frame.notes.fromNotes')}</p>
          <div class="fr-wrow fr-wrow--split">
            <a href={href(notePath(from))}>
              <span class={`fr-wrow__title fr-note__text ${from.kind === 'Highlight' ? 'is-quote' : ''}`}>{from.quote || from.note || ''}</span>
              <span class="fr-rows__meta">{from.itemTitle ? t('frame.notes.on', { what: from.itemTitle }) : ''}</span>
            </a>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { lookOpen.value = true; }}>{t('frame.notes.lookAgain')}</button>
          </div>
        </div>
      )}
    </>
  );
}

function ByCategory() {
  const rows = /** @type {any[]} */ (useQuery('home.byCategory').result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.bycat.empty')}</p>;
  const most = Math.max(...rows.map((r) => r.unread));
  return (
    <ul class="fr-bars">
      {rows.map((c) => (
        <li key={c.key}><a href={href(`/cat/${encodeURIComponent(c.key)}`)}>
          <span class="fr-bars__name">{c.name}</span>
          <span class="fr-bars__track"><i style={{ width: `${Math.round((c.unread / most) * 100)}%`, background: c.color ?? undefined }} /></span>
          <span class="fr-num">{c.unread}</span>
        </a></li>
      ))}
    </ul>
  );
}

function Stats() {
  const since = days().today - 6 * DAY;
  const s = /** @type {any} */ (useQuery('home.stats', { since }).result.value);
  if (!s) return null;
  const stat = (/** @type {number | string} */ n, /** @type {string} */ label) => <div class="fr-stat"><span class="fr-stat__n fr-num">{n}</span><span class="fr-stat__l">{label}</span></div>;
  return (
    <>
      <div class="fr-stats">
        {stat(s.arrived, t('frame.home.stats.arrived'))}{stat(s.read, t('frame.home.stats.read'))}{stat(s.listened, t('frame.home.stats.listened'))}
        {stat(s.watched, t('frame.home.stats.watched'))}{stat(minutesWords(Math.round(s.seconds / 60)) || '0', t('frame.home.stats.time'))}
      </div>
      <p class="fr-wsub">{t('frame.home.stats.week')}{s.busiest ? ` · ${t('frame.home.stats.busiest', { name: s.busiest })}` : ''}</p>
    </>
  );
}

function QuickAdd() {
  const [text, setText] = useState('');
  return (
    <form class="fr-quickadd" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { addOpen.value = { text: text.trim() }; setText(''); } }}>
      <input class="fr-input" value={text} placeholder={t('frame.home.quickadd.placeholder')} aria-label={t('frame.home.quickadd.label')} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <button type="submit" class="fr-btn fr-btn--primary">{t('frame.home.quickadd.go')}</button>
    </form>
  );
}

const BUDGETS = [10, 20, 30, 60];
/** I have N minutes, across Articles, Podcasts and Videos: what fits, shortest first. */
function Minutes() {
  const [n, setN] = useState(20);
  const rows = /** @type {any[]} */ (useQuery('home.fits', { minutes: n }).result.value ?? []);
  // As many as fit together in the time.
  /** @type {any[]} */ const pick = [];
  let used = 0;
  for (const x of rows) { if (used + x.seconds <= n * 60) { pick.push(x); used += x.seconds; } }
  return (
    <>
      <div class="fr-seg" role="radiogroup" aria-label={t('frame.home.minutes.label')}>
        {BUDGETS.map((m) => <button key={m} type="button" role="radio" aria-checked={n === m} onClick={() => setN(m)}>{minutesWords(m)}</button>)}
      </div>
      {pick.length ? <ul class="fr-wlist">{pick.map((x) => <Row key={x.key} x={x} now={Date.now()} extra={minutesWords(Math.max(1, Math.round(x.seconds / 60)))} />)}</ul>
        : <p class="fr-wempty">{t('frame.home.minutes.none')}</p>}
    </>
  );
}

function Car() {
  return (
    <div class="fr-wcar">
      <p>{t('frame.home.car.what')}</p>
      <a class="fr-btn fr-btn--primary" href={href('/car')}><Icon name="play" />{t('frame.home.car.open')}</a>
    </div>
  );
}

/** One widget's body. @param {{ w: Placed, lastLooked: number }} props */
export function WidgetBody({ w, lastLooked }) {
  switch (w.type) {
    case 'attention': return <Attention />;
    case 'continue': return <Continue />;
    case 'upnext': return <UpNext />;
    case 'tasks': return <Tasks />;
    case 'coming': return <Coming />;
    case 'dates': return <DatesAhead />;
    case 'counts': return <Counts />;
    case 'newest': return <Newest w={w} lastLooked={lastLooked} />;
    case 'picks': return <Picks />;
    case 'saved': return <Saved />;
    case 'people': return <People />;
    case 'onthisday': return <OnThisDayWidget />;
    case 'journal': return <TodayEntry />;
    case 'countdown': return <Countdown />;
    case 'bills': return <BillsDue />;
    case 'briefing': return <Briefing />;
    case 'bytag': return <ByTag />;
    case 'notes': return <Notes />;
    case 'bycat': return <ByCategory />;
    case 'stats': return <Stats />;
    case 'quickadd': return <QuickAdd />;
    case 'minutes': return <Minutes />;
    case 'car': return <Car />;
    default: return w.type.startsWith('section-') && CONTENT.includes(w.type.slice(8)) ? <Section w={w} /> : null;
  }
}

/** A widget's name: its own, or its section's, with its filter. @param {Placed} w @param {(f: string) => string} [filterName] */
export function widgetName(w, filterName) {
  const base = w.type.startsWith('section-') ? t(`frame.section.${w.type.slice(8)}`) : t(`frame.home.w.${w.type}`);
  return w.filter && filterName ? `${base}: ${filterName(w.filter)}` : base;
}

/** Needs attention shows only when something's wrong (1.1.1). */
/** The section a widget shows, so it hides while that section is switched off (Settings, Sections); Home for the rest. @param {Placed} w */
function sectionOfWidget(w) {
  if (w.type.startsWith('section-')) return w.type.slice(8);
  return /** @type {Record<string, string>} */ ({ tasks: 'tasks', bills: 'tasks', journal: 'journal', coming: 'events' })[w.type] ?? 'home';
}

function useHidden() {
  const a = useAttention();
  // From people you follow: only once you follow someone whose work is here.
  const people = /** @type {any[]} */ (useQuery('home.people').result.value ?? []);
  // On this day: only when you wrote, highlighted or noted something on this day in an
  // earlier year, and the setting is on.
  const day = today();
  const otd = /** @type {any[]} */ (useQuery('journal.onThisDay', { today: day }).result.value ?? []);
  const otdNotes = /** @type {any[]} */ (useQuery('notes.onThisDay', { days: sameDayBefore(day), limit: 5 }).result.value ?? []);
  return (/** @type {Placed} */ w) => !isOn(sectionOfWidget(w)) || (w.type === 'attention' && !a.count) || (w.type === 'people' && !people.length)
    || (w.type === 'onthisday' && ((!otd.length && !otdNotes.length) || pref('journal.onThisDay') === false))
    // Dates ahead: only once a module it gathers from is on.
    || (w.type === 'dates' && !DATE_MODULES.some(isOn));
}

/** Saves this device's layout. @param {Placed[]} next */
const saveLayout = (next) => setPref('home.layout', next);

/** Mornings Tasks and Coming up first; evenings Continue and Up next (1.2.1). @param {Placed[]} list @param {number} hour */
function byTimeOfDay(list, hour) {
  const first = hour < 12 ? ['attention', 'tasks', 'coming'] : hour >= 18 ? ['attention', 'continue', 'upnext'] : null;
  if (!first) return list;
  const rank = (/** @type {Placed} */ w) => (first.includes(w.type) ? first.indexOf(w.type) : first.length);
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/** A widget's filter, in words: a category's or tag's name, a source's. @param {any[]} cats @param {any[]} tags @param {any[]} srcs */
const namer = (cats, tags, srcs) => (/** @type {string} */ f) => {
  const [kind, key] = [f.slice(0, 3), f.slice(4)];
  const list = kind === 'cat' ? cats : kind === 'tag' ? tags : srcs;
  const name = list.find((x) => x.key === key)?.name ?? key;
  return kind === 'tag' ? `#${name}` : name;
};

/** One widget, with its header: its name and count, Open, fold on a phone, and its menu. @param {{ w: Placed, list: Placed[], count: number | null, lastLooked: number, name: string, index: number, phone: boolean }} props */
function Widget({ w, list, count, lastLooked, name, index, phone }) {
  const folded = phone && Boolean(/** @type {Record<string, boolean>} */ (pref('home.collapsed'))?.[w.id]);
  const menu = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(menu);
  const change = (/** @type {Partial<Placed> | null} */ v) => saveLayout(list.map((x) => (x.id === w.id ? (v ? { ...x, ...v } : null) : x)).filter((x) => x !== null));
  const close = () => { if (menu.current) menu.current.open = false; };
  const fold = () => setPref('home.collapsed', { .../** @type {any} */ (pref('home.collapsed')), [w.id]: !folded });
  const duplicate = () => { const i = list.findIndex((x) => x.id === w.id); const copy = { ...w, id: `${w.type}-${Date.now().toString(36)}` }; saveLayout([...list.slice(0, i + 1), copy, ...list.slice(i + 1)]); close(); };
  return (
    <section class="fr-widget" style={{ '--w-size': String(w.size) }} aria-labelledby={`fr-w-${w.id}`} data-widget={w.id} data-index={index} tabIndex={-1}>
      <header class="fr-widget__head">
        <h2 id={`fr-w-${w.id}`}><a href={href(widgetPath(w))}>{name}</a></h2>
        {count ? <span class="fr-count fr-num" aria-label={t('frame.home.countOf', { n: count })}>{count}</span> : null}
        {phone && <button type="button" class="fr-iconbtn" aria-expanded={!folded} aria-label={folded ? t('frame.home.unfold', { name }) : t('frame.home.fold', { name })} onClick={fold}><Icon name="chev" class={`fr-foldchev${folded ? '' : ' is-open'}`} /></button>}
        <details class="fr-menu" ref={menu}>
          <summary class="fr-iconbtn" aria-label={t('frame.home.menu', { name })}><Icon name="more" /></summary>
          <div class="fr-menu__body" role="group" aria-label={t('frame.home.menu', { name })}>
            {!phone && [1, 2, 3].map((n) => <button key={n} type="button" class="fr-menu__item" aria-pressed={w.size === n} onClick={() => { change({ size: n }); close(); }}>{t('frame.home.size', { n })}</button>)}
            {WIDGET[w.type]?.filterable && <button type="button" class="fr-menu__item" onClick={() => { close(); customizing.value = w.id; }}>{t('frame.home.filter')}</button>}
            {WIDGET[w.type]?.filterable && <button type="button" class="fr-menu__item" onClick={duplicate}>{t('frame.home.duplicate')}</button>}
            <button type="button" class="fr-menu__item" onClick={() => { close(); change(w.id === w.type ? { on: false } : null); say(t('frame.home.hidden', { name }), () => saveLayout(list), t('frame.undo')); }}>{t('frame.home.hide')}</button>
          </div>
        </details>
      </header>
      {!folded && <div class="fr-widget__body"><WidgetBody w={w} lastLooked={lastLooked} /></div>}
    </section>
  );
}

/** Customize Home: what's on, in what order, how wide, and with what filter; this device's. @param {{ list: Placed[], filterName: (f: string) => string, cats: any[], tags: any[], srcs: any[] }} props */
function Customize({ list, filterName, cats, tags, srcs }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const open = customizing.value;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => { customizing.value = null; };
  const set = (/** @type {string} */ id, /** @type {Partial<Placed>} */ v) => saveLayout(list.map((x) => (x.id === id ? { ...x, ...v } : x)));
  const move = (/** @type {number} */ i, /** @type {number} */ by) => { const next = [...list]; const [x] = next.splice(i, 1); next.splice(i + by, 0, x); saveLayout(next); };
  const copy = async () => {
    await setPref('home.sharedLayout', { layout: list, from: navigator.userAgent.includes('Mobile') ? 'phone' : 'computer', at: Date.now() });
    await setPref('home.sharedSeen', Date.now());
    say(t('frame.home.copied'));
  };
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-home-custom" onClose={close} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-home-custom">{t('frame.home.customize')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p class="fr-hint">{t('frame.home.thisDevice')}</p>
        <ul class="fr-rows fr-custom">
          {list.map((w, i) => (
            <li key={w.id} class={`fr-rows__row fr-custom__row ${open === w.id ? 'is-picked' : ''}`}>
              <label class="fr-task-inline fr-custom__on">
                <input type="checkbox" checked={w.on} onChange={(e) => set(w.id, { on: /** @type {HTMLInputElement} */ (e.currentTarget).checked })} />
                {widgetName(w, filterName)}
              </label>
              {WIDGET[w.type]?.filterable && (
                <select class="fr-select" value={w.filter ?? ''} aria-label={t('frame.home.filterOf', { name: widgetName(w) })} onChange={(e) => set(w.id, { filter: /** @type {HTMLSelectElement} */ (e.currentTarget).value || null })}>
                  <option value="">{t('frame.home.everything')}</option>
                  {cats.length > 0 && <optgroup label={t('frame.home.categories')}>{cats.map((c) => <option key={c.key} value={`cat:${c.key}`}>{c.name}</option>)}</optgroup>}
                  {tags.length > 0 && <optgroup label={t('frame.home.tags')}>{tags.map((g) => <option key={g.key} value={`tag:${g.key}`}>#{g.name}</option>)}</optgroup>}
                  {srcs.length > 0 && <optgroup label={t('frame.home.sources')}>{srcs.map((x) => <option key={x.key} value={`src:${x.key}`}>{x.name}</option>)}</optgroup>}
                </select>
              )}
              <span class="fr-seg" role="radiogroup" aria-label={t('frame.home.sizeOf', { name: widgetName(w) })}>
                {[1, 2, 3].map((n) => <button key={n} type="button" role="radio" aria-checked={w.size === n} onClick={() => set(w.id, { size: n })}>{n}</button>)}
              </span>
              {/* Up and down stay together when the row wraps (glitch hunt 2, November 24). */}
              <span class="fr-custom__move">
                <button type="button" class="fr-iconbtn" disabled={i === 0} aria-label={t('frame.saved.moveUp', { title: widgetName(w) })} onClick={() => move(i, -1)}><Icon name="up" /></button>
                <button type="button" class="fr-iconbtn" disabled={i === list.length - 1} aria-label={t('frame.saved.moveDown', { title: widgetName(w) })} onClick={() => move(i, 1)}><Icon name="down" /></button>
              </span>
            </li>
          ))}
        </ul>
        <label class="fr-task-inline"><input type="checkbox" checked={Boolean(pref('home.timeOfDay'))} onChange={(e) => setPref('home.timeOfDay', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{t('frame.home.timeOfDay')}</label>
        <p class="fr-hint">{t('frame.home.timeOfDayHelp')}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn" onClick={copy}>{t('frame.home.copy')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPref('home.layout', null)}>{t('frame.home.reset')}</button>
        </div>
      </div>
    </dialog>
  );
}

/** Which widget the Customize sheet is open on (an id), true for the whole sheet, or closed. */
const customizing = signal(/** @type {string | boolean | null} */ (null));

const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 899px)') : null;

/** The packed grid's row, and the gap kept under each widget, in pixels (frame.css, .fr-wgrid.is-packed). */
const ROW_UNIT = 2;
const ROW_GAP = 14;

export function HomeScreen() {
  const [lastLooked] = useState(() => Number(pref('home.lastLooked')) || 0);
  const [phone, setPhone] = useState(Boolean(narrow?.matches));
  useEffect(() => { const on = () => setPhone(Boolean(narrow?.matches)); narrow?.addEventListener('change', on); return () => narrow?.removeEventListener('change', on); }, []);
  // Leaving Home: what was new is what came after now.
  useEffect(() => () => { setPref('home.lastLooked', Date.now()); }, []);
  const hidden = useHidden();
  const { now, todayEnd } = nowClock();
  const counts = Object.fromEntries(/** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []).map((r) => [r.section, r.count]));
  const queue = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  const fresh = /** @type {any[]} */ (useQuery('home.new', { since: lastLooked }).result.value ?? []);
  const updated = /** @type {number | null} */ (useQuery('home.updated').result.value ?? null);
  const cats = /** @type {any[]} */ (useQuery('panel.categories').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const srcs = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []);
  // Nothing in the library at all yet, and Welcome not put away: Welcome in place of the empty
  // widgets. Switching a module on counts as starting: its dates belong on Home at once.
  const started = /** @type {string[] | null} */ (pref('sections.on'));
  const newcomer = useQuery('home.empty').result.value === 1 && !pref('start.dismissed') && !(Array.isArray(started) && started.length);
  const shared = /** @type {any} */ (pref('home.sharedLayout'));
  const list = layout();
  const hour = new Date().getHours();
  const shown = (pref('home.timeOfDay') ? byTimeOfDay(list, hour) : list).filter((w) => w.on && !hidden(w));
  const filterName = namer(cats, tags, srcs);
  const countOf = (/** @type {Placed} */ w) => (w.type.startsWith('section-') ? counts[w.type.slice(8)] ?? 0 : w.type === 'tasks' ? counts.tasks ?? 0 : w.type === 'upnext' ? queue.length : null);
  // On a computer, each widget takes the height it needs and the next one fills in under a
  // short one, so a quiet row beside a long list leaves no hole (design review, November 29).
  // Packed before the first paint, so the widgets don't jump into place (a layout shift of 0.1 on a computer).
  const grid = useRef(/** @type {HTMLDivElement | null} */ (null));
  useLayoutEffect(() => {
    const g = grid.current;
    if (!g || phone || typeof ResizeObserver !== 'function') return;
    const fit = (/** @type {HTMLElement} */ slot) => {
      const w = /** @type {HTMLElement | null} */ (slot.firstElementChild);
      if (w) slot.style.gridRowEnd = `span ${Math.max(1, Math.ceil((w.getBoundingClientRect().height + ROW_GAP) / ROW_UNIT))}`;
    };
    const seen = new ResizeObserver((all) => { for (const e of all) fit(/** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.target).parentElement)); });
    const watch = () => { for (const slot of /** @type {HTMLElement[]} */ ([...g.children])) { fit(slot); if (slot.firstElementChild) seen.observe(slot.firstElementChild); } };
    watch();
    g.classList.add('is-packed');
    const added = new MutationObserver(watch);
    added.observe(g, { childList: true });
    return () => { seen.disconnect(); added.disconnect(); g.classList.remove('is-packed'); for (const slot of /** @type {HTMLElement[]} */ ([...g.children])) slot.style.gridRowEnd = ''; };
  }, [phone, newcomer]);
  // Drag a widget to move it, on a computer.
  const dragged = useRef(/** @type {string | null} */ (null));
  const drop = (/** @type {string} */ onto) => {
    const from = dragged.current;
    dragged.current = null;
    if (!from || from === onto) return;
    const next = list.filter((w) => w.id !== from);
    next.splice(next.findIndex((w) => w.id === onto), 0, /** @type {Placed} */ (list.find((w) => w.id === from)));
    saveLayout(next);
  };
  // j and k move between widgets, Enter opens one, r reads your sources now (1.2.6).
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(/** @type {HTMLElement} */ (e.target)?.tagName ?? '') || document.querySelector('dialog[open]') || (e.key.length === 1 && !singleKeys())) return;
      const all = [...document.querySelectorAll('.fr-widget')];
      const at = all.indexOf(/** @type {Element} */ (document.activeElement?.closest('.fr-widget')));
      if (e.key === 'j' || e.key === 'k') { e.preventDefault(); /** @type {HTMLElement | undefined} */ (all[Math.max(0, Math.min(all.length - 1, at + (e.key === 'j' ? 1 : -1)))])?.focus(); }
      else if (e.key === 'Enter' && at >= 0 && document.activeElement?.classList.contains('fr-widget')) { e.preventDefault(); /** @type {HTMLElement | null} */ (all[at].querySelector('.fr-widget__head h2 a'))?.click(); }
      else if (e.key === 'r') { e.preventDefault(); /** @type {any} */ (window).seymour?.checkDue?.({ all: true }); say(t('frame.home.refreshing')); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const catchUp = async () => {
    const keys = fresh.map((x) => x.key);
    if (!keys.length) return;
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.home.caughtUp', { n: keys.length }), () => library.change(store.markRead(keys, null)), t('frame.undo'));
  };
  const today = formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date());
  const greet = t(`frame.home.${partOfDay(hour)}`);
  const line = [t('frame.home.newItems', { n: fresh.length }), counts.tasks ? t('frame.home.tasksDue', { n: counts.tasks }) : '', counts.events ? t('frame.home.eventsSoon', { n: counts.events }) : '',
    queue.length ? t('frame.home.queuedLine', { time: minutesWords(queue.reduce((a, x) => a + leftAt(x).min, 0)) || t('frame.home.aMinute') }) : ''].filter(Boolean).join(', ');
  const offline = !online.value;
  const quiet = ['tasks', ...CONTENT].every((id) => !counts[id]);
  const offer = shared && shared.at > Number(pref('home.sharedSeen')) && JSON.stringify(shared.layout) !== JSON.stringify(list);
  return (
    <div class="fr-screen fr-home">
      <div class="fr-head">
        <div>
          <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{t('frame.home.hello', { greet, today })}</h1>
{!newcomer &&           <p class="fr-head__sub">{line}. <span class="fr-muted">{offline ? t('frame.home.offline') : updated ? t('frame.home.updated', { when: when(updated, Date.now()) }) : ''}</span></p>}
        </div>
        <div class="fr-toolbar">
          {fresh.length > 0 && <button type="button" class="fr-btn" onClick={catchUp}><Icon name="check" />{t('frame.home.catchUp')}</button>}
          {/* Nothing to arrange yet while Welcome is up. */}
          {!newcomer && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { customizing.value = true; }}><Icon name="settings" />{t('frame.home.customize')}</button>}
        </div>
      </div>
      {offer && (
        <div class="fr-setcard fr-home__offer" role="note">
          <span>{t('frame.home.offered', { from: t(`frame.home.from.${shared.from}`) })}</span>
          <span class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => { saveLayout(shared.layout); setPref('home.sharedSeen', Date.now()); }}>{t('frame.home.useIt')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPref('home.sharedSeen', Date.now())}>{t('frame.home.keepMine')}</button>
          </span>
        </div>
      )}
      {newcomer && <Welcome />}
      {/* Getting started (app/Guide.jsx): after Welcome, until its steps are done or it's hidden. */}
      {!newcomer && <Guide />}
      {/* What changed, first on Today (modules redesign, December 15; design round 1, screen 1). */}
      {!newcomer && <ChangedCard />}
      {quiet && !newcomer && <p class="fr-caughtup"><Icon name="check" /> <span><b>{t('frame.home.nothingNew')}</b> {t('frame.home.nothingNewText')}</span></p>}
      {!newcomer && <div class="fr-wgrid" ref={grid}>
        {shown.map((w, i) => (
          <div key={w.id} class="fr-wslot" style={{ '--w-size': String(w.size) }} draggable={!phone}
            onDragStart={(e) => { dragged.current = w.id; e.dataTransfer?.setData('text/x-seymour-widget', w.id); }}
            onDragOver={(e) => { if (dragged.current) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); drop(w.id); }}>
            <Widget w={w} list={list} count={countOf(w)} lastLooked={lastLooked} name={widgetName(w, filterName)} index={i} phone={phone} />
          </div>
        ))}
      </div>}
      {!newcomer && <p class="fr-hint">{t('frame.home.hint')}</p>}
      <Customize list={list} filterName={filterName} cats={cats} tags={tags} srcs={srcs} />
    </div>
  );
}

/** Car mode (1.1.14): the player made large, for a phone on the dashboard. */
export function CarScreen() {
  const queue = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  const p = current.value;
  return (
    <div class="fr-screen fr-car">
      <h1 class="fr-car__title" id="fr-title" tabIndex={-1}>{p ? p.title : t('frame.home.car.nothing')}</h1>
      {p && <p class="fr-car__show">{p.sourceName ?? ''}</p>}
      <CarControls queue={queue} />
      <a class="fr-btn fr-btn--quiet" href={href('/home')}>{t('frame.home.car.leave')}</a>
    </div>
  );
}

/** @param {{ queue: any[] }} props */
function CarControls({ queue }) {
  const p = current.value;
  if (!p) {
    return queue.length
      ? <button type="button" class="fr-car__big" onClick={() => play(queue[0].key)}><Icon name="play" /><span>{t('frame.home.car.playNext', { title: queue[0].title })}</span></button>
      : (
        <>
          <p class="fr-wempty">{t('frame.home.upnext.empty')}</p>
          {/* Big, easy targets to go and find something, as everything else in car mode is. */}
          <a class="fr-car__big" href={href('/podcasts')}><Icon name="podcasts" /><span>{t('frame.section.podcasts')}</span></a>
          <a class="fr-car__big" href={href('/videos')}><Icon name="videos" /><span>{t('frame.section.videos')}</span></a>
        </>
      );
  }
  const left = Math.max(0, (length.value || 0) - (time.value || 0));
  const back = Number(pref('playback.back'));
  const fwd = Number(pref('playback.forward'));
  return (
    <>
      <p class="fr-car__time fr-num">{t('frame.home.car.left', { time: clock(Math.round(left)) })}</p>
      <div class="fr-car__row">
        <button type="button" class="fr-car__btn" aria-label={t('frame.player.back', { n: back })} onClick={() => skip(-back)}><Icon name="rewind" /></button>
        <button type="button" class="fr-car__btn fr-car__btn--main" aria-label={playing.value ? t('frame.player.pause') : t('frame.player.play')} onClick={toggle}><Icon name={playing.value ? 'pause' : 'play'} /></button>
        <button type="button" class="fr-car__btn" aria-label={t('frame.player.forward', { n: fwd })} onClick={() => skip(fwd)}><Icon name="forward" /></button>
      </div>
      <button type="button" class="fr-car__big" disabled={!queue.length} onClick={() => next()}><Icon name="next" /><span>{queue.length ? t('frame.home.car.next', { title: queue[0].title }) : t('frame.home.car.noNext')}</span></button>
    </>
  );
}
