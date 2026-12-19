// Weather (December 11; docs/modules/weather.md): a section you turn on, with one page per
// place in My places. Now, the next 24 hours and the next nine days from MET Norway, and in
// the United States the National Weather Service's warnings first, all through the relay
// with the place rounded to about a kilometer (relay/src/weather.js). Places are found by
// city, town or ZIP code, or by "Use my location", asked only when tapped
// (relay/src/places.js), and kept in the synced Places table. Units: weather.units.

import { useEffect, useRef, useState } from 'preact/hooks';
import { startAdd, takeStart } from '../start-add.js';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import * as tasks from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, navigate, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { allow, permission } from '../notify.js';
import { skyOf, tempIn, windIn, rainIn, offsetFor, daysOf, hoursOf, compass } from '../weather-math.js';
import { SunMoon } from '../SunMoon.jsx';
import { plansFrom, movedDue, localDay, GOOD_LOW_C, GOOD_HIGH_C } from '../weather-plans.js';
import '../weather.css';

/** @typedef {{ key: string, name: string, label: string | null, lat: number, lon: number, country: string | null, position: number, ref: string | null, hasRefRow: number }} Place */
/** @typedef {{ name: string, label: string, lat: number, lon: number, country: string | null, ref?: string | null }} Found */
/** @typedef {import('../weather-math.js').FullPoint} FullPoint */
/** @typedef {{ id: string, event: string, severity: string, urgency: string | null, headline: string | null, description: string | null, instruction: string | null, area: string | null, sender: string | null, onset: number | null, ends: number | null }} Alert */

/** A relay service, asked as this device, never with cookies. @param {string} path */
export async function svc(path) {
  const r = await fetch(path, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

// Places found before December 15 have no key in commons' places data: the town nearest
// them is asked once, when Weather first shows them on this device.
const askedForKey = new Set();
/** @param {Place} place */
async function fillPlaceKey(place) {
  if (place.hasRefRow || askedForKey.has(place.key) || !navigator.onLine) return;
  askedForKey.add(place.key);
  try {
    const r = await svc(`/api/svc/places/find?lat=${place.lat}&lon=${place.lon}`);
    const ref = store.placeRef(r?.results?.[0]?.ref);
    if (ref) library.change(store.placeKey(place.key, ref));
  } catch { /* asked again the next time the app starts */ }
}

/** Whether to show °F, mph and inches (the default) or °C, km/h and mm. */
const usUnits = () => pref('weather.units') !== 'metric';

export function WeatherScreen() {
  const places = /** @type {Place[] | null} */ (useQuery('places.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [typed, setTyped] = useState('');
  const ready = useWords('weather');
  const watchWords = useWords('watches');
  // Follow anything (app/start-add.js): a ZIP code or a city typed in Add.
  const asked = startAdd.value;
  useEffect(() => {
    if (places === null || !ready || asked?.module !== 'weather') return;
    const s = takeStart('weather');
    if (s) { setTyped(String(s.values.q ?? '')); setAdding(true); }
  }, [places === null, ready, asked]);
  if (places === null || !ready || !watchWords) return <div class="fr-screen fr-wx" />;
  const first = places.find((p) => p.key === pref('weather.place')) ?? places[0];
  const onAlerts = route.value.path === '/weather/alerts';
  const onPlans = route.value.path === '/weather/plans';
  const wanted = route.value.params.id;
  const place = (wanted && places.find((p) => p.key === wanted)) || first;
  const title = t('frame.section.weather');
  if (!places.length) {
    return (
      <div class="fr-screen fr-wx">
        <ScreenHead title={title} add={{ label: t('frame.wx.add'), expanded: true, onClick: () => /** @type {HTMLInputElement | null} */ (document.getElementById('wx-q'))?.focus() }} />
        <Empty title={t('frame.wx.empty.title')} text={t('frame.wx.empty.text')} />
        <FindPlace key={typed} count={0} start={typed} onDone={(key) => navigate(`/weather/${key}`)} />
      </div>
    );
  }
  const actions = (
    <>
      <button type="button" class="fr-btn" aria-expanded={managing} onClick={() => { setManaging(!managing); setAdding(false); }}>{t('frame.wx.manage')}</button>
    </>
  );
  return (
    <div class="fr-screen fr-wx">
      <ScreenHead title={title} sub={onAlerts ? t('frame.wx.allAlertsSub') : onPlans ? t('frame.wx.plansSub') : place?.label ?? undefined} actions={actions} add={{ label: t('frame.wx.add'), expanded: adding, onClick: () => { setAdding(!adding); setManaging(false); } }} />
      {!onAlerts && !onPlans && places.length > 1 && (
        <nav class="fr-toolbar fr-chips fr-wx__places" aria-label={t('frame.wx.places')}>
          {places.map((p) => (
            <a key={p.key} class={`fr-chip ${p.key === place?.key ? 'is-on' : ''}`} href={href(`/weather/${p.key}`)} aria-current={p.key === place?.key ? 'page' : undefined}>{p.name}</a>
          ))}
        </nav>
      )}
      {adding && <FindPlace key={typed} count={places.length} start={typed} onDone={(key) => { setAdding(false); setTyped(''); navigate(`/weather/${key}`); }} onCancel={() => { setAdding(false); setTyped(''); }} />}
      {managing && <ManagePlaces places={places} first={first?.key ?? null} />}
      {onAlerts && <AllAlerts places={places} />}
      {onPlans && <Plans places={places} first={first ?? null} />}
      {!onAlerts && !onPlans && place && <Forecast key={place.key} place={place} />}
      {!onAlerts && !onPlans && place && <div class="fr-wx__sun"><SunMoon lat={place.lat} lon={place.lon} /></div>}
    </div>
  );
}

/**
 * Alerts (prototype Weather, Alerts): the National Weather Service's warnings for every place
 * you keep in the United States, one place after another, then the places with none. Asked
 * through the relay with each place rounded to about a kilometer, as its own page asks.
 * @param {{ places: Place[] }} props
 */
export function AllAlerts({ places }) {
  const us = places.filter((p) => p.country === 'US');
  const [got, setGot] = useState(/** @type {Record<string, Alert[] | 'failed'>} */ ({}));
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    for (const p of us) {
      once(`/api/svc/weather/alerts?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`, 5 * 60_000)
        .then((/** @type {any} */ r) => { if (live) setGot((g) => ({ ...g, [p.key]: Array.isArray(r?.alerts) ? r.alerts : [] })); })
        .catch(() => { if (live) setGot((g) => ({ ...g, [p.key]: 'failed' })); });
    }
    return () => { live = false; };
  }, [us.map((p) => p.key).join(' '), tries]);
  const locale = getFormatLocale();
  if (!us.length) return <Empty title={t('frame.wx.allAlerts.noUS.title')} text={t('frame.wx.allAlerts.noUS.text')} />;
  const loading = us.some((p) => !(p.key in got));
  const warned = us.filter((p) => Array.isArray(got[p.key]) && /** @type {Alert[]} */ (got[p.key]).length > 0);
  const calm = us.filter((p) => Array.isArray(got[p.key]) && !/** @type {Alert[]} */ (got[p.key]).length);
  const failed = us.filter((p) => got[p.key] === 'failed');
  return (
    <div class="fr-wx__body fr-wx__all">
      {warned.map((p) => {
        const offset = offsetFor(p.lon);
        const time = (/** @type {number} */ at, /** @type {Intl.DateTimeFormatOptions} */ o) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(new Date(at + offset));
        return (
          <section key={p.key} class="fr-setcard fr-wx__place" aria-labelledby={`wx-a-${p.key}`}>
            <h2 class="fr-setcard__title" id={`wx-a-${p.key}`}><a href={href(`/weather/${p.key}`)}>{p.name}</a>{p.label && <span class="fr-hint"> · {p.label}</span>}</h2>
            <Warnings alerts={/** @type {Alert[]} */ (got[p.key])} failed={false} time={time} titled={false} />
          </section>
        );
      })}
      {loading && <p class="fr-muted" role="status">{t('frame.wx.allAlerts.loading')}</p>}
      {!loading && !warned.length && !failed.length && <p class="fr-wx__calm fr-hint" role="status">{t('frame.wx.allAlerts.none', { n: calm.length })}</p>}
      {warned.length > 0 && calm.length > 0 && <p class="fr-hint fr-wx__calm">{t('frame.wx.allAlerts.calm', { places: calm.map((p) => p.name).join(', ') })}</p>}
      {failed.length > 0 && (
        <p class="fr-wx__note" role="status">{t('frame.wx.allAlerts.failed', { places: failed.map((p) => p.name).join(', ') })}{' '}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { failed.forEach((p) => kept.delete(`/api/svc/weather/alerts?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`)); setGot({}); setTries(tries + 1); }}>{t('frame.wx.retry')}</button></p>
      )}
      {us.length !== places.length && <p class="fr-hint">{t('frame.wx.allAlerts.onlyUS')}</p>}
      <p class="fr-hint">{t('frame.wx.allAlerts.credit')}</p>
    </div>
  );
}

/**
 * Plans (the prototype's Weather, Plans; app/weather-plans.js): the next nine days against
 * what you have planned. Outdoor tasks on a wet day at your first place, with Move to the next
 * dry day; a freezing night at any place, with Add a task; and the good days to be outside.
 * The forecasts are the ones the Forecast tab asks for (kept half an hour), so this asks
 * nothing new.
 * @param {{ places: Place[], first: Place | null }} props
 */
function Plans({ places, first }) {
  const [got, setGot] = useState(/** @type {Record<string, FullPoint[] | 'failed'>} */ ({}));
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    for (const p of places) {
      once(`/api/svc/weather?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`, 30 * 60_000)
        .then((/** @type {any} */ r) => { if (live) setGot((g) => ({ ...g, [p.key]: Array.isArray(r?.series) ? r.series : [] })); })
        .catch(() => { if (live) setGot((g) => ({ ...g, [p.key]: 'failed' })); });
    }
    return () => { live = false; };
  }, [places.map((p) => p.key).join(' '), tries]);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const until = new Date(start); until.setDate(until.getDate() + 9);
  const due = /** @type {{ key: string, title: string, dueAt: number }[] | undefined} */ (useQuery('weather.tasks', { from: start.getTime(), until: until.getTime() }).result.value);
  const us = usUnits();
  const locale = getFormatLocale();
  const deg = (/** @type {number} */ c) => t(us ? 'frame.weather.f' : 'frame.weather.c', { n: tempIn(c, us) });
  const today = localDay(Date.now());
  const next = new Date(start); next.setDate(next.getDate() + 1);
  const tomorrow = localDay(next.getTime());
  const dayName = (/** @type {string} */ day) => (day === today ? t('frame.wx.today').toLowerCase() : day === tomorrow ? t('frame.wx.tomorrow').toLowerCase()
    : new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)));
  const loading = places.some((p) => !(p.key in got)) || !due;
  const failed = places.filter((p) => got[p.key] === 'failed');
  const daysAt = (/** @type {Place} */ p) => { const s = got[p.key]; return Array.isArray(s) ? daysOf(s, offsetFor(p.lon)).slice(0, 9) : null; };
  const placeDays = places.map((p) => ({ key: p.key, name: p.name, days: daysAt(p) })).filter((p) => p.days !== null);
  const home = first ? placeDays.find((p) => p.key === first.key) ?? null : null;
  const plans = loading ? [] : plansFrom({
    home: /** @type {any} */ (home), places: /** @type {any} */ (placeDays),
    tasks: (due ?? []).map((x) => ({ key: x.key, title: x.title, day: localDay(x.dueAt) })),
  });
  const dueAt = new Map((due ?? []).map((x) => [x.key, x.dueAt]));
  const move = (/** @type {{ key: string, title: string, day: string }} */ task, /** @type {string} */ to) => {
    const was = dueAt.get(task.key);
    if (was == null) return;
    library.change(tasks.editTask(task.key, { dueAt: movedDue(was, task.day, to) }));
    say(t('frame.wx.plans.moved', { task: task.title, day: dayName(to) }), () => library.change(tasks.editTask(task.key, { dueAt: was })), t('frame.undo'));
  };
  const freezeTask = (/** @type {string} */ place, /** @type {string} */ day) => {
    const at = new Date(`${day}T00:00:00`); at.setDate(at.getDate() - (day > today ? 1 : 0));
    const made = tasks.addTask({ title: t('frame.wx.plans.freezeTask', { place }), dueAt: at.getTime(), now: Date.now() });
    library.change(made.changes);
    say(t('frame.wx.plans.taskAdded', { day: dayName(localDay(at.getTime())) }), () => library.change(tasks.trash('Tasks', made.key, Date.now())), t('frame.undo'));
  };
  return (
    <div class="fr-wx__body fr-wx__plans">
      {loading && <p class="fr-muted" role="status">{t('frame.wx.plans.loading')}</p>}
      {!loading && !plans.length && !failed.length && <Empty title={t('frame.wx.plans.none.title')} text={t('frame.wx.plans.none.text')} />}
      {plans.length > 0 && (
        <ul class="fr-wx__planlist">
          {plans.map((p) => {
            if (p.kind === 'rain') {
              return (
                <li key={`r-${p.task.key}`} class="fr-wx__plan">
                  <span class="fr-wx__planicon"><Icon name="droplet" /></span>
                  <span class="fr-wx__plantext">
                    <strong>{t('frame.wx.plans.rain', { task: p.task.title, day: dayName(p.task.day), rain: `${rainIn(p.rain, us)} ${t(us ? 'frame.wx.in' : 'frame.wx.mm')}` })}</strong>
                    <span class="fr-hint">{p.to ? t('frame.wx.plans.rainTo', { day: capital(dayName(p.to)) }) : t('frame.wx.plans.rainNoDry')}</span>
                  </span>
                  {p.to && <button type="button" class="fr-btn" onClick={() => move(p.task, /** @type {string} */ (p.to))}>{t('frame.wx.plans.move', { day: dayName(p.to) })}</button>}
                </li>
              );
            }
            if (p.kind === 'freeze') {
              return (
                <li key={`f-${p.place.key}`} class="fr-wx__plan">
                  <span class="fr-wx__planicon fr-wx__planicon--cold"><Icon name="snowflake" /></span>
                  <span class="fr-wx__plantext">
                    <strong>{t(p.hard ? 'frame.wx.plans.hardFreeze' : 'frame.wx.plans.freeze', { place: p.place.name, day: dayName(p.day) })}</strong>
                    <span class="fr-hint">{t('frame.wx.plans.low', { low: deg(p.lo) })}</span>
                  </span>
                  <button type="button" class="fr-btn" onClick={() => freezeTask(p.place.name, p.day)}>{t('frame.wx.plans.addTask')}</button>
                </li>
              );
            }
            return (
              <li key="good" class="fr-wx__plan">
                <span class="fr-wx__planicon fr-wx__planicon--good"><Icon name="sprout" /></span>
                <span class="fr-wx__plantext">
                  <strong>{t('frame.wx.plans.good', { n: p.days.length, place: p.place.name })}</strong>
                  <span class="fr-hint">{t('frame.wx.plans.goodDays', { days: p.days.map((d) => capital(dayName(d))).join(', '), from: deg(GOOD_LOW_C), to: deg(GOOD_HIGH_C) })}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {failed.length > 0 && (
        <p class="fr-wx__note" role="status">{t('frame.wx.plans.failed', { places: failed.map((p) => p.name).join(', ') })}{' '}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { failed.forEach((p) => kept.delete(`/api/svc/weather?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`)); setGot({}); setTries(tries + 1); }}>{t('frame.wx.retry')}</button></p>
      )}
      <p class="fr-hint">{t('frame.wx.plans.how')}</p>
    </div>
  );
}
const capital = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Finding a place: words or a ZIP code, or this device's location when asked; the one
 * picked goes into My places under its town's name.
 * nameAs: what to call the place picked (Home, in first-run setup), instead of its town's name.
 * @param {{ count: number, start?: string, onDone: (key: string) => void, onCancel?: () => void, nameAs?: string }} props
 */
export function FindPlace({ count, start = '', onDone, onCancel, nameAs = '' }) {
  const [q, setQ] = useState(start);
  const [found, setFound] = useState(/** @type {Found[] | null} */ (null));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [credit, setCredit] = useState('');
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { input.current?.focus(); }, []);
  const add = (/** @type {Found} */ f, name = nameAs || f.name) => {
    const { key, changes } = store.addPlace({ name, label: f.label, lat: f.lat, lon: f.lon, country: f.country, ref: f.ref ?? null, position: count, now: Date.now() });
    library.change(changes);
    say(t('frame.wx.added', { place: name }));
    onDone(key);
  };
  const search = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const words = q.trim();
    if (!words) return;
    setBusy(true); setNote(''); setFound(null);
    try {
      const r = await svc(`/api/svc/places/find?q=${encodeURIComponent(words)}`);
      const list = /** @type {Found[]} */ (Array.isArray(r?.results) ? r.results : []);
      setFound(list);
      setCredit(typeof r?.credit === 'string' ? r.credit : '');
      if (!list.length) setNote(t('frame.wx.find.none', { q: words }));
    } catch { setNote(t('frame.wx.find.failed')); }
    setBusy(false);
  };
  // Opened with words already typed (Follow anything): found at once, nothing to press.
  const form = useRef(/** @type {HTMLFormElement | null} */ (null));
  useEffect(() => { if (start.trim()) form.current?.requestSubmit(); }, []);
  const here = () => {
    if (!navigator.geolocation) { setNote(t('frame.wx.here.denied')); return; }
    setBusy(true); setNote('');
    navigator.geolocation.getCurrentPosition(async (pos) => {
      // Rounded here, before it goes anywhere: about a kilometer.
      const lat = Math.round(pos.coords.latitude * 100) / 100;
      const lon = Math.round(pos.coords.longitude * 100) / 100;
      try {
        const r = await svc(`/api/svc/places/find?lat=${lat}&lon=${lon}`);
        const f = /** @type {Found | undefined} */ (r?.results?.[0]);
        add(f ?? { name: t('frame.wx.here.name'), label: `${lat}, ${lon}`, lat, lon, country: null });
      } catch { add({ name: t('frame.wx.here.name'), label: `${lat}, ${lon}`, lat, lon, country: null }); }
      setBusy(false);
    }, () => { setBusy(false); setNote(t('frame.wx.here.denied')); }, { enableHighAccuracy: false, maximumAge: 600_000, timeout: 15_000 });
  };
  return (
    <section class="fr-setcard fr-wx__find" aria-labelledby="wx-find">
      <h2 class="fr-setcard__title" id="wx-find">{t('frame.wx.add')}</h2>
      <form ref={form} class="fr-toolbar" onSubmit={search} role="search">
        <label class="sy-visually-hidden" for="wx-q">{t('frame.wx.find.label')}</label>
        <input id="wx-q" ref={input} class="fr-input fr-wx__q" type="search" autoComplete="off" enterKeyHint="search" value={q}
          placeholder={t('frame.wx.find.placeholder')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy || !q.trim()}>{t('frame.wx.find.go')}</button>
        <button type="button" class="fr-btn" disabled={busy} onClick={here} aria-describedby="wx-here-help"><Icon name="map" />{t('frame.wx.here')}</button>
        {onCancel && <button type="button" class="fr-btn fr-btn--quiet" onClick={onCancel}>{t('frame.wx.cancel')}</button>}
      </form>
      <p class="fr-setrow__help" id="wx-here-help">{t('frame.wx.here.help')}</p>
      {note && <p class="fr-wx__note" role="status">{note}</p>}
      {found && found.length > 0 && (
        <>
          <ul class="fr-wx__found">
            {found.map((f) => (
              <li key={`${f.lat},${f.lon},${f.label}`}>
                <button type="button" class="fr-btn" aria-label={t('frame.wx.find.add', { place: f.label })} onClick={() => add(f)}><Icon name="plus" />{f.label}</button>
              </li>
            ))}
          </ul>
          {credit && <p class="fr-hint">{t('frame.wx.find.credit', { credit })}</p>}
        </>
      )}
    </section>
  );
}

/** My places: rename, make first, remove; and the units. @param {{ places: Place[], first: string | null }} props */
function ManagePlaces({ places, first }) {
  const [editing, setEditing] = useState(/** @type {string | null} */ (null));
  const [name, setName] = useState('');
  const us = usUnits();
  return (
    <section class="fr-setcard fr-wx__manage" aria-labelledby="wx-manage">
      <h2 class="fr-setcard__title" id="wx-manage">{t('frame.wx.places')}</h2>
      <ul class="fr-wx__list">
        {places.map((p) => (
          <li key={p.key} class="fr-setrow">
            {editing === p.key ? (
              <form class="fr-toolbar" onSubmit={(e) => { e.preventDefault(); if (name.trim()) library.change(store.renamePlace(p.key, name)); setEditing(null); }}>
                <label class="sy-visually-hidden" for={`wx-name-${p.key}`}>{t('frame.wx.renameLabel', { place: p.name })}</label>
                <input id={`wx-name-${p.key}`} class="fr-input" value={name} maxLength={80} autoFocus onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
                <button type="submit" class="fr-btn fr-btn--primary">{t('frame.wx.save')}</button>
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEditing(null)}>{t('frame.wx.cancel')}</button>
              </form>
            ) : (
              <>
                <div class="fr-setrow__text">
                  <span class="fr-setrow__label">{p.name}{p.key === first && <span class="fr-chip fr-chip--static">{t('frame.wx.isFirst')}</span>}</span>
                  {p.label && <p class="fr-setrow__help">{p.label}</p>}
                </div>
                <div class="fr-toolbar">
                  <button type="button" class="fr-btn" onClick={() => { setEditing(p.key); setName(p.name); }}>{t('frame.wx.rename')}</button>
                  {p.key !== first && <button type="button" class="fr-btn" onClick={() => setPref('weather.place', p.key)}>{t('frame.wx.first')}</button>}
                  <ConfirmButton label={t('frame.wx.remove')} confirm={t('frame.wx.removeConfirm', { place: p.name })}
                    onConfirm={() => { library.change(store.removePlace(p.key)); say(t('frame.wx.removed', { place: p.name })); if (route.value.params.id === p.key) navigate('/weather'); }} />
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <fieldset class="fr-wx__units">
        <legend class="fr-setrow__label">{t('frame.wx.units')}</legend>
        {['us', 'metric'].map((u) => (
          <label key={u} class="fr-check">
            <input type="radio" name="wx-units" checked={(u === 'us') === us} onChange={() => setPref('weather.units', u)} />
            <span>{t(`frame.wx.units.${u}`)}</span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}

/** Each place's forecast and warnings, asked once a page and again after half an hour. */
const kept = new Map();
/** @param {string} path @param {number} ms */
function once(path, ms) {
  const k = kept.get(path);
  if (k && Date.now() - k.at < ms) return k.p;
  const p = svc(path).catch((e) => { kept.delete(path); throw e; });
  kept.set(path, { at: Date.now(), p });
  return p;
}

/** One place's weather. @param {{ place: Place }} props */
export function Forecast({ place }) {
  useEffect(() => { fillPlaceKey(place); }, [place.key]);
  const [series, setSeries] = useState(/** @type {FullPoint[] | null} */ (null));
  const [alerts, setAlerts] = useState(/** @type {Alert[] | null} */ (null));
  const [failed, setFailed] = useState(false);
  const [alertsFailed, setAlertsFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const us = usUnits();
  const where = `lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`;
  const inUS = place.country === 'US';
  useEffect(() => {
    let live = true;
    setFailed(false);
    once(`/api/svc/weather?${where}`, 30 * 60_000)
      .then((/** @type {any} */ r) => { if (live) setSeries(Array.isArray(r?.series) ? r.series : []); })
      .catch(() => { if (live) setFailed(true); });
    if (inUS) {
      once(`/api/svc/weather/alerts?${where}`, 5 * 60_000)
        .then((/** @type {any} */ r) => { if (live) { setAlerts(Array.isArray(r?.alerts) ? r.alerts : []); setAlertsFailed(false); } })
        .catch(() => { if (live) setAlertsFailed(true); });
    }
    return () => { live = false; };
  }, [where, tries]);
  const locale = getFormatLocale();
  const offset = offsetFor(place.lon);
  const own = offset === -new Date().getTimezoneOffset() * 60_000;
  const time = (/** @type {number} */ at, /** @type {Intl.DateTimeFormatOptions} */ o) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(new Date(at + offset));
  const deg = (/** @type {number} */ c) => t(us ? 'frame.weather.f' : 'frame.weather.c', { n: tempIn(c, us) });
  const sky = (/** @type {string | null} */ s) => { const k = skyOf(s); return k ? t(`frame.weather.sky.${k}`) : ''; };
  const windUnit = t(us ? 'frame.wx.mph' : 'frame.wx.kmh');
  const rainUnit = t(us ? 'frame.wx.in' : 'frame.wx.mm');

  if (failed && !series) {
    return (
      <div class="fr-wx__body" role="status">
        <p>{t('frame.wx.failed')}</p>
        <button type="button" class="fr-btn" onClick={() => setTries(tries + 1)}>{t('frame.wx.retry')}</button>
      </div>
    );
  }
  if (!series) return <p class="fr-wx__body fr-muted" role="status">{t('frame.wx.loading')}</p>;
  const hours = hoursOf(series, 24);
  const now = hours[0];
  const days = daysOf(series, offset).slice(0, 9);
  const today = days[0];
  const dir = now ? compass(now.from) : null;
  const dayName = (/** @type {string} */ day, /** @type {number} */ i) => (i === 0 ? t('frame.wx.today') : i === 1 ? t('frame.wx.tomorrow')
    : new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)));
  return (
    <div class="fr-wx__body">
      {inUS && <Warnings alerts={alerts} failed={alertsFailed} time={time} />}
      {inUS && <WarnMe place={place} />}
      {now && (
        <section class="fr-setcard fr-wx__now" aria-labelledby="wx-now">
          <h2 class="sy-visually-hidden" id="wx-now">{t('frame.wx.now')}</h2>
          <div class="fr-wx__nowmain">
            <Glyph symbol={now.symbol} big />
            <span class="fr-wx__temp">{deg(now.temp)}</span>
            <span class="fr-wx__sky">{sky(now.symbol)}</span>
          </div>
          <ul class="fr-wx__facts">
            {today && <li>{t('frame.wx.hiLo', { hi: tempIn(today.hi, us), lo: tempIn(today.lo, us) })}</li>}
            {now.wind != null && <li>{dir ? t('frame.wx.windFrom', { n: windIn(now.wind, us), unit: windUnit, dir: t(`frame.wx.dir.${dir}`) }) : t('frame.wx.wind', { n: windIn(now.wind, us), unit: windUnit })}
              {now.gust != null && now.gust > now.wind + 2 ? `, ${t('frame.wx.gust', { n: windIn(now.gust, us) })}` : ''}</li>}
            {now.humid != null && <li>{t('frame.wx.humid', { n: Math.round(now.humid) })}</li>}
          </ul>
        </section>
      )}
      {hours.length > 0 && (
        <section class="fr-setcard" aria-labelledby="wx-hours">
          <h2 class="fr-setcard__title" id="wx-hours">{t('frame.wx.hours')}</h2>
          <ol class="fr-wx__hours" tabIndex={0} aria-labelledby="wx-hours">
            {hours.map((p) => (
              <li key={p.at}>
                <span class="fr-wx__h">{time(p.at, { hour: 'numeric' })}</span>
                <Glyph symbol={p.symbol} label={sky(p.symbol)} />
                <span class="fr-wx__t">{`${tempIn(p.temp, us)}°`}</span>
                <span class="fr-wx__r">{p.rain && rainIn(p.rain, us) > 0 ? `${rainIn(p.rain, us)} ${rainUnit}` : ''}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {days.length > 0 && (
        <section class="fr-setcard" aria-labelledby="wx-days">
          <h2 class="fr-setcard__title" id="wx-days">{t('frame.wx.days', { n: days.length })}</h2>
          <ul class="fr-wx__days">
            {days.map((d, i) => (
              <li key={d.day}>
                <span class="fr-wx__dname">{dayName(d.day, i)}</span>
                <Glyph symbol={d.symbol} label={sky(d.symbol)} />
                <span class="fr-wx__dsky">{sky(d.symbol)}</span>
                <span class="fr-wx__drain">{d.rain >= 0.1 ? t('frame.wx.rainDay', { n: rainIn(d.rain, us), unit: rainUnit }) : t('frame.wx.dry')}</span>
                <span class="fr-wx__dtemp"><strong>{`${tempIn(d.hi, us)}°`}</strong>{` / ${tempIn(d.lo, us)}°`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p class="fr-hint">{t('frame.wx.credit')}{own ? '' : ` ${t('frame.wx.localTime')}`}</p>
    </div>
  );
}

/**
 * The Weather Service's warnings, worst first: what, how bad, until when, and what to do.
 * @param {{ alerts: Alert[] | null, failed: boolean, time: (at: number, o: Intl.DateTimeFormatOptions) => string, titled?: boolean }} props
 */
function Warnings({ alerts, failed, time, titled = true }) {
  if (failed && !alerts) return <p class="fr-wx__note" role="status">{t('frame.wx.alerts.failed')}</p>;
  if (!alerts) return null;
  if (!alerts.length) return <p class="fr-hint fr-wx__calm">{t('frame.wx.alerts.none')}</p>;
  const when = (/** @type {number} */ at) => time(at, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <section class="fr-wx__alerts" aria-labelledby={titled ? 'wx-alerts' : undefined} aria-label={titled ? undefined : t('frame.wx.alerts')}>
      {titled && <h2 class="fr-setcard__title" id="wx-alerts">{t('frame.wx.alerts')}</h2>}
      {alerts.map((a) => (
        <article key={a.id} class={`fr-wx__alert is-${a.severity.toLowerCase()}`}>
          <h3 class="fr-wx__aname"><Icon name="warn" />{a.event} <span class="fr-chip fr-chip--static">{t(`frame.wx.alert.sev.${a.severity}`)}</span></h3>
          {a.headline && <p>{a.headline}</p>}
          <p class="fr-hint">{[a.onset && a.onset > Date.now() ? t('frame.wx.alert.from', { when: when(a.onset) }) : null, a.ends ? t('frame.wx.alert.until', { when: when(a.ends) }) : null, a.sender].filter(Boolean).join(' · ')}</p>
          {(a.instruction || a.description) && (
            <details>
              <summary>{t('frame.wx.alert.more')}</summary>
              {a.instruction && <p class="fr-wx__do">{a.instruction}</p>}
              {a.description && <p class="fr-wx__desc">{a.description}</p>}
            </details>
          )}
        </article>
      ))}
    </section>
  );
}

/**
 * A small drawing of the sky (kept here, not in the first download's icons).
 * @param {{ symbol: string | null, big?: boolean, label?: string }} props
 */
function Glyph({ symbol, big = false, label }) {
  const kind = skyOf(symbol);
  const night = (symbol ?? '').endsWith('_night');
  const sun = night ? <path d="M15.5 4.5a6 6 0 1 0 4 9.5 5 5 0 0 1-4-9.5z" /> : <><circle cx="12" cy="10" r="3.5" /><path d="M12 3v1.5M12 15.5V17M5 10h1.5M17.5 10H19M7 5l1 1M16 14l1 1M7 15l1-1M16 6l1-1" /></>;
  const cloud = <path d="M7 19h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 19z" />;
  const drops = (/** @type {number} */ n) => <path d={['M9 21l-1 2', 'M13 21l-1 2', 'M17 21l-1 2'].slice(0, n).join(' ')} />;
  /** @type {Record<string, any>} */
  const draw = {
    clearsky: sun,
    fair: sun,
    partlycloudy: <><g transform="translate(-3 -3) scale(.8)">{sun}</g>{cloud}</>,
    cloudy: cloud,
    fog: <path d="M4 9h16M6 13h12M4 17h16" />,
    lightrain: <>{cloud}{drops(1)}</>,
    rain: <>{cloud}{drops(2)}</>,
    heavyrain: <>{cloud}{drops(3)}</>,
    sleet: <>{cloud}<path d="M9 21l-1 2M14 22h.01" /></>,
    snow: <>{cloud}<path d="M9 22h.01M13 22h.01M17 22h.01" /></>,
    thunder: <>{cloud}<path d="M12 19l-2 3h3l-1 2" /></>,
  };
  return (
    <svg class={`fr-wx__glyph ${big ? 'is-big' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
      {kind ? draw[kind] : cloud}
    </svg>
  );
}

/** "Tell me about new warnings here": a Weather watch for this place (app/watches.js), on or off. @param {{ place: Place }} props */
function WarnMe({ place }) {
  const watches = /** @type {{ key: string, kind: string, target: string }[]} */ (useQuery('watches.list').result.value ?? []);
  const mine = watches.find((w) => { try { return w.kind === 'Weather' && JSON.parse(w.target).place === place.key; } catch { return false; } });
  const on = async () => {
    library.change(store.addWatch({ kind: 'Weather', name: t('frame.watches.weatherName', { place: place.name }), target: { place: place.key }, now: Date.now() }).changes);
    say(t('frame.watches.weatherAdded', { place: place.name }));
    if (permission() === 'default') await allow();
  };
  return (
    <div class="fr-toolbar">
      {mine
        ? <button type="button" class="fr-btn" onClick={() => library.change(store.removeWatch(mine.key))}><Icon name="bell" />{t('frame.watches.weatherOff')}</button>
        : <button type="button" class="fr-btn" onClick={on}><Icon name="bell" />{t('frame.watches.weatherOn')}</button>}
      <a class="fr-btn fr-btn--quiet" href={href('/watches')}>{t('frame.screen.watches')}</a>
    </div>
  );
}
