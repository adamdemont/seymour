// Home (R10 steps 3 and 4; modules/home.md, prototype round 1): a dashboard of widgets,
// each answering one question and opening the table it summarizes. Nothing is
// recommended: everything comes from what you follow, your tasks and your taxonomy.

import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact, formatDate } from '@core/time.js';
import { useQuery } from '../library.js';
import { href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { contentOrder } from '../sections.js';
import { Icon } from '../Icon.jsx';
import { clock as nowClock } from '../Panel.jsx';
import { useAttention } from '../attention.js';
import { addOpen } from '../Add.jsx';
import { play, clock, current, playing, toggle, skip, next, time, length } from '../player.js';
import { days, dueWords, minutesWords, isDone, toggleDone, taskPath } from '../tasks.js';

const DAY = 86_400_000;
const CONTENT = ['articles', 'events', 'forums', 'social', 'podcasts', 'videos'];

/**
 * The widgets Home can show, in their first order, which are on at first and how wide
 * (columns of three on a computer). filterable: takes a category, tag or source.
 * @type {{ type: string, on: boolean, size: number, filterable?: boolean }[]}
 */
export const WIDGETS = [
  { type: 'attention', on: true, size: 3 },
  { type: 'continue', on: true, size: 3 },
  { type: 'upnext', on: true, size: 1 },
  { type: 'tasks', on: true, size: 1 },
  { type: 'coming', on: true, size: 1 },
  { type: 'counts', on: true, size: 3 },
  { type: 'newest', on: true, size: 2, filterable: true },
  { type: 'saved', on: true, size: 1 },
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
];
export const WIDGET = Object.fromEntries(WIDGETS.map((w) => [w.type, w]));

/** @typedef {{ id: string, type: string, on: boolean, size: number, filter?: string | null }} Placed */

/** This device's layout: yours, or the first one. @returns {Placed[]} */
export function layout() {
  const mine = /** @type {Placed[] | null} */ (pref('home.layout'));
  if (Array.isArray(mine) && mine.length) {
    // A widget added to Seymour since the layout was saved joins it, off.
    const have = new Set(mine.map((w) => w.type));
    return [...mine.filter((w) => WIDGET[w.type]), ...WIDGETS.filter((w) => !have.has(w.type)).map((w) => ({ id: w.type, type: w.type, on: false, size: w.size }))];
  }
  return WIDGETS.map((w) => ({ id: w.type, type: w.type, on: w.on, size: w.size }));
}

/** Where a widget's header goes: the table it summarizes. @param {Placed} w */
export function widgetPath(w) {
  if (w.type.startsWith('section-')) return `/${w.type.slice(8)}`;
  return ({
    attention: '/needs-attention', continue: '/podcasts', upnext: '/queue', tasks: '/tasks', coming: '/events', counts: '/home', newest: '/articles',
    saved: '/saved', bytag: '/saved', notes: '/saved/notes', bycat: '/home', stats: '/articles', quickadd: '/home', minutes: '/home', car: '/car',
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

/** Left, in minutes. @param {number | null} duration @param {number | null} at */
const leftOf = (duration, at) => Math.max(0, Math.round(((duration ?? 0) - (at ?? 0)) / 60));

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
  const rows = /** @type {any[]} */ (useQuery('home.continue').result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.continue.empty')}</p>;
  const total = rows.reduce((a, x) => a + leftOf(x.duration, x.progress), 0);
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
              <span class="fr-rows__meta">{x.sourceName ?? ''} · {t('frame.home.left', { time: minutesWords(leftOf(x.duration, x.progress)) || t('frame.home.aMinute') })}</span>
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
  const total = rows.reduce((a, x) => a + leftOf(x.duration, x.progress), 0);
  return (
    <>
      <p class="fr-wsub">{t('frame.home.queued', { n: rows.length, time: minutesWords(total) })}</p>
      <ul class="fr-wlist">{rows.slice(0, 5).map((x) => <Row key={x.key} x={x} now={Date.now()} extra={minutesWords(leftOf(x.duration, x.progress))} />)}</ul>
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
                <span class={`fr-rows__meta ${x.dueAt < at.today ? 'fr-overdue' : ''}`}>{dueWords(x, at)}{x.project ? ` · ${x.project}` : ''}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : <p class="fr-wempty">{t('frame.home.tasks.empty')}</p>}
      <div class="fr-wfoot"><a class="fr-btn fr-btn--quiet" href={href('/tasks')}><Icon name="plus" />{t('frame.home.addTask')}</a></div>
    </>
  );
}

function Coming() {
  const today = days().today;
  const rows = /** @type {any[]} */ (useQuery('events.list', { lo: Math.floor(Date.now() / 600_000) * 600_000, hi: today + 7 * DAY, limit: 30 }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.home.coming.empty')}</p>;
  /** @type {Map<number, any[]>} */ const byDay = new Map();
  for (const e of rows) {
    const d = new Date(e.startsAt); d.setHours(0, 0, 0, 0);
    byDay.set(d.getTime(), [...(byDay.get(d.getTime()) ?? []), e]);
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

function Counts() {
  const { now, todayEnd } = nowClock();
  const counts = Object.fromEntries(/** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []).map((r) => [r.section, r.count]));
  return (
    <div class="fr-tiles">
      {['tasks', ...contentOrder(pref('panel.sectionOrder'))].map((id) => (
        <a key={id} class="fr-tile" href={href(`/${id}`)}>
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

function Saved() {
  const rows = /** @type {any[]} */ (useQuery('saved.recent', { done: false, limit: 5 }).result.value ?? []);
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

function Notes() {
  const rows = /** @type {any[]} */ (useQuery('notes.list', { limit: 4 }).result.value ?? []);
  if (!rows.length) return <p class="fr-wempty">{t('frame.saved.noNotes')}</p>;
  return (
    <ul class="fr-wlist">
      {rows.map((m) => (
        <li key={m.key} class="fr-wrow">
          <a href={href(m.itemKey ? `/${m.section}/item/${encodeURIComponent(m.itemKey)}` : '/saved/notes')}>
            <span class={`fr-wrow__title fr-note__text ${m.kind === 'Highlight' ? 'is-quote' : ''}`}>{m.quote || m.note || ''}</span>
            <span class="fr-rows__meta">{m.itemTitle ? t('frame.notes.on', { what: m.itemTitle }) : ''}</span>
          </a>
        </li>
      ))}
    </ul>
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
    case 'counts': return <Counts />;
    case 'newest': return <Newest w={w} lastLooked={lastLooked} />;
    case 'saved': return <Saved />;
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
function useHidden() {
  const a = useAttention();
  return (/** @type {Placed} */ w) => w.type === 'attention' && !a.count;
}

export function HomeScreen() {
  const [lastLooked] = useState(() => Number(pref('home.lastLooked')) || 0);
  // Leaving Home: what was new is what came after now.
  useEffect(() => () => { setPref('home.lastLooked', Date.now()); }, []);
  const hidden = useHidden();
  const shown = layout().filter((w) => w.on && !hidden(w));
  return (
    <div class="fr-screen fr-home">
      <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.section.home')}</h1>
      <div class="fr-wgrid">
        {shown.map((w) => (
          <section key={w.id} class="fr-widget" style={{ '--w-size': String(w.size) }} aria-labelledby={`fr-w-${w.id}`}>
            <header class="fr-widget__head">
              <h2 id={`fr-w-${w.id}`}><a href={href(widgetPath(w))}>{widgetName(w)}</a></h2>
            </header>
            <div class="fr-widget__body"><WidgetBody w={w} lastLooked={lastLooked} /></div>
          </section>
        ))}
      </div>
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
      : <p class="fr-wempty">{t('frame.home.upnext.empty')}</p>;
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
