// Places (Local; the prototype Adam approved, December 16): a page for each of your places
// (My places, shared with Weather). Each page gathers its weather, its climate and seasons,
// who represents it in Congress, the holidays ahead, what else in Seymour is there, and what
// it is (ZIP, county, metro area, time zone), and its sun and moon (worked out on the device). Everything but the weather comes from commons'
// places data through the relay, asked with only the place's key and kept on this device a
// week. What the data doesn't know stays off the page: nothing is guessed.

import { useEffect, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { formatDate } from '@core/time.js';
import { useQuery } from '../library.js';
import { route, href } from '../router.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { FindPlace, Forecast, svc } from './Weather.jsx';
import { MemberCard } from './Civic.jsx';
import { startAdd, takeStart } from '../start-add.js';
import { SunMoon } from '../SunMoon.jsx';

/** @typedef {import('./Weather.jsx').Place} Place */
/**
 * @typedef {{ ref: string | null, type: string | null, name: string | null, zip: string | null, town: string | null, townKey: string | null, county: string | null,
 *   state: { code: string, name: string | null } | null, country: string | null, metro: string | null, timeZone: string | null,
 *   climate: { avgHigh: number | null, avgLow: number | null, summerHigh: number | null, winterLow: number | null, rain: number | null, snow: number | null,
 *     lastFreeze: string | null, firstFreeze: string | null, freezeFree: number | null, from: string | null, period: string | null } | null,
 *   districts: { shortName: string, name: string | null, share: number | null, isPrimary: boolean }[],
 *   holidays: { name: string, date: string, observed: string | null, type: string | null, state: string | null }[], credit: string }} About
 */

const WEEK = 7 * 86_400_000;
const KEPT = 'seymour.placeAbout';

/** What the relay said about a place, kept on this device a week. @param {string} ref @returns {{ at: number, body: About } | null} */
function kept(ref) {
  try { const all = JSON.parse(localStorage.getItem(KEPT) ?? '{}'); const v = all?.[ref]; return v && typeof v.at === 'number' && v.body ? v : null; } catch { return null; }
}
/** @param {string} ref @param {About} body */
function keep(ref, body) {
  try {
    const all = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
    all[ref] = { at: Date.now(), body };
    // At most 20 places kept, the newest.
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(0, 20);
    localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(keys.map((k) => [k, all[k]]))));
  } catch { /* kept for this visit only */ }
}

/** A place's facts from commons, once a week. @param {string | null} ref */
function useAbout(ref) {
  const [state, setState] = useState(/** @type {{ body: About | null, busy: boolean, failed: boolean }} */ ({ body: ref ? kept(ref)?.body ?? null : null, busy: false, failed: false }));
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!ref) { setState({ body: null, busy: false, failed: false }); return undefined; }
    const k = kept(ref);
    setState({ body: k?.body ?? null, busy: !k || Date.now() - k.at > WEEK, failed: false });
    if (k && Date.now() - k.at < WEEK) return undefined;
    let live = true;
    svc(`/api/svc/places/about?ref=${encodeURIComponent(ref)}`)
      .then((/** @type {About} */ body) => { if (!live) return; keep(ref, body); setState({ body, busy: false, failed: false }); })
      .catch(() => { if (live) setState((s) => ({ ...s, busy: false, failed: true })); });
    return () => { live = false; };
  }, [ref, tries]);
  return { ...state, retry: () => setTries(tries + 1) };
}

export function PlacesScreen() {
  const ready = useWords('weather');
  const civicReady = useWords('civic');
  const places = /** @type {Place[] | null} */ (useQuery('places.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  // Follow anything (app/start-add.js): a ZIP code or a city typed in Add.
  const asked = startAdd.value;
  useEffect(() => {
    if (places === null || !ready || asked?.module !== 'places') return;
    const s = takeStart('places');
    if (s) { setTyped(String(s.values.q ?? '')); setAdding(true); }
  }, [places === null, ready, asked]);
  if (!ready || !civicReady || places === null) return <div class="fr-screen fr-places" />;
  const id = route.value.params.id;
  const place = id ? places.find((p) => p.key === id) : null;
  if (id && place) return <PlacePage place={place} />;
  return (
    <div class="fr-screen fr-places">
      <ScreenHead title={t('frame.section.places')} sub={places.length ? t('frame.places.sub', { n: places.length }) : t('frame.places.subEmpty')}
        actions={<button type="button" class="fr-btn fr-btn--primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.wx.add')}</button>} />
      {(adding || !places.length) && <FindPlace key={typed} start={typed} count={places.length} nameAs={places.length ? '' : t('frame.places.homeName')} onDone={() => setAdding(false)} onCancel={places.length ? () => setAdding(false) : undefined} />}
      {!places.length && <Empty title={t('frame.places.empty.title')} text={t('frame.places.empty.text')} />}
      {places.length > 0 && (
        <ul class="fr-places__grid">
          {places.map((p) => <PlaceCard key={p.key} place={p} />)}
        </ul>
      )}
    </div>
  );
}

/** One place on the list: its name, where it is and what commons knows in a line. @param {{ place: Place }} props */
function PlaceCard({ place }) {
  const { body } = useAbout(place.ref);
  const facts = body ? [body.county, body.metro ? t('frame.places.metroOf', { name: body.metro }) : null, body.districts[0]?.shortName ? t('frame.places.district', { code: body.districts[0].shortName }) : null].filter(Boolean).join(' · ') : '';
  return (
    <li class="fr-setcard fr-places__card">
      <a class="fr-places__link" href={href(`/places/${place.key}`)}>
        <span class="fr-places__icon"><Icon name="pin" /></span>
        <span><span class="fr-places__name">{place.name}</span><span class="fr-hint fr-places__label">{place.label ?? ''}</span>{facts && <span class="fr-hint fr-places__facts">{facts}</span>}</span>
        <Icon name="chev" />
      </a>
    </li>
  );
}

/** A place's page. @param {{ place: Place }} props */
function PlacePage({ place }) {
  const about = useAbout(place.ref);
  const a = about.body;
  const refs = [place.ref, a?.townKey].filter((x) => typeof x === 'string');
  const linked = /** @type {{ kind: string, key: string, name: string, line: string | null }[]} */ (useQuery('places.linked', { refs }).result.value ?? []);
  const sub = a ? [a.zip, a.county, a.metro ? t('frame.places.metroOf', { name: a.metro }) : null].filter(Boolean).join(' · ') : place.label ?? '';
  return (
    <div class="fr-screen fr-places fr-places--one">
      <ScreenHead title={place.name} sub={sub} actions={<>
        <a class="fr-btn" href={href('/places')}><Icon name="pin" />{t('frame.places.all')}</a>
        <a class="fr-btn" href={href(`/weather/${place.key}`)}><Icon name="weather" />{t('frame.places.forecast')}</a>
      </>} />
      <div class="fr-places__cols">
        <section class="fr-places__wx" aria-labelledby="pl-wx">
          <h2 class="fr-places__h" id="pl-wx">{t('frame.places.weather')}</h2>
          <Forecast place={place} />
        </section>
        <div class="fr-places__side">
          {!place.ref && <p class="fr-setcard fr-hint" role="note">{t('frame.places.noRef')}</p>}
          {place.ref && !a && <p class="fr-setcard fr-hint" role="status">{about.busy ? t('frame.places.loading') : about.failed ? <>{t('frame.places.failed')} <button type="button" class="fr-btn fr-btn--quiet" onClick={about.retry}>{t('frame.wx.retry')}</button></> : ''}</p>}
          {a?.climate && <Climate c={a.climate} tz={a.timeZone} />}
          <SunMoon lat={place.lat} lon={place.lon} tz={a?.timeZone ?? null} />
          {a && a.country === 'US' && a.state && <Represented about={a} />}
          {a && a.holidays.length > 0 && <Holidays list={a.holidays} />}
          <Linked rows={linked} />
          {a && <AboutPlace a={a} />}
        </div>
      </div>
    </div>
  );
}

/** "Feb 10" from "02-10". @param {string} md */
const monthDay = (md) => formatDate({ month: 'short', day: 'numeric' }, new Date(2026, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5))));

/** @param {{ c: NonNullable<About['climate']>, tz: string | null }} props */
function Climate({ c, tz }) {
  /** @type {[string, string][]} */
  const rows = [];
  if (c.avgHigh != null && c.avgLow != null) rows.push([t('frame.places.climate.year'), t('frame.places.climate.hiLo', { hi: Math.round(c.avgHigh), lo: Math.round(c.avgLow) })]);
  if (c.summerHigh != null) rows.push([t('frame.places.climate.summer'), t('frame.places.climate.deg', { n: Math.round(c.summerHigh) })]);
  if (c.winterLow != null) rows.push([t('frame.places.climate.winter'), t('frame.places.climate.deg', { n: Math.round(c.winterLow) })]);
  if (c.lastFreeze) rows.push([t('frame.places.climate.lastFreeze'), monthDay(c.lastFreeze)]);
  if (c.firstFreeze) rows.push([t('frame.places.climate.firstFreeze'), monthDay(c.firstFreeze)]);
  if (c.freezeFree != null) rows.push([t('frame.places.climate.season'), t('frame.places.climate.days', { n: Math.round(c.freezeFree) })]);
  if (c.rain != null) rows.push([t('frame.places.climate.rain'), t('frame.places.climate.inches', { n: num(Math.round(c.rain * 10) / 10) })]);
  if (c.snow != null && c.snow > 0) rows.push([t('frame.places.climate.snow'), t('frame.places.climate.inches', { n: num(Math.round(c.snow * 10) / 10) })]);
  if (tz) rows.push([t('frame.places.climate.tz'), tz.replace(/_/g, ' ')]);
  return (
    <section class="fr-setcard" aria-labelledby="pl-climate">
      <h2 class="fr-setcard__title" id="pl-climate"><Icon name="thermometer" />{t('frame.places.climate.title')}</h2>
      <dl class="fr-kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p class="fr-hint">{c.from ? t('frame.places.climate.from', { from: c.from }) : t('frame.places.climate.normals')}</p>
    </section>
  );
}

/** Senators and representative, from the ZIP's main congressional district. @param {{ about: About }} props */
function Represented({ about }) {
  const state = /** @type {{ code: string }} */ (about.state).code;
  const main = about.districts.find((d) => d.isPrimary) ?? about.districts[0];
  const district = main ? (/-AL$/i.test(main.shortName) ? 'AL' : (main.shortName.match(/-(\d+)$/)?.[1] ?? '')) : '';
  const [found, setFound] = useState(/** @type {any} */ (null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    svc(`/api/svc/places/officials?${new URLSearchParams({ state, district })}`).then((r) => { if (live) setFound(r); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [state, district]);
  const members = found ? [...(found.senators ?? []), ...(found.district?.representative ? [found.district.representative] : []), ...(found.delegates ?? [])] : [];
  return (
    <section class="fr-setcard" aria-labelledby="pl-reps">
      <h2 class="fr-setcard__title" id="pl-reps"><Icon name="vote" />{t('frame.places.reps')}</h2>
      {about.districts.length > 1 && <p class="fr-hint">{t('frame.places.repsSplit', { list: about.districts.map((d) => d.shortName).join(', '), main: main?.shortName ?? '' })}</p>}
      {!found && <p class="fr-hint" role="status">{failed ? t('frame.civic.failed') : t('frame.civic.loading')}</p>}
      {members.length > 0 && <ul class="fr-civic__grid">{members.map((m) => <MemberCard key={m.name} m={m} />)}</ul>}
      {found && !district && <p class="fr-hint">{t('frame.places.noDistrict')}</p>}
      <p class="fr-hint"><a href={href('/civic')}>{t('frame.places.civic')}</a></p>
    </section>
  );
}

/** @param {{ list: About['holidays'] }} props */
function Holidays({ list }) {
  const day = (/** @type {string} */ d) => formatDate({ weekday: 'short', month: 'short', day: 'numeric', year: d.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }, new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))));
  return (
    <section class="fr-setcard" aria-labelledby="pl-hols">
      <h2 class="fr-setcard__title" id="pl-hols"><Icon name="calendar" />{t('frame.places.holidays')}</h2>
      <ul class="fr-rows">
        {list.slice(0, 6).map((h) => (
          <li key={h.name + h.date} class="fr-rows__row"><div class="fr-rows__body">
            <p class="fr-rows__title">{h.name}</p>
            <p class="fr-rows__meta">{[day(h.observed ?? h.date), h.observed && h.observed !== h.date ? t('frame.places.observed', { date: day(h.date) }) : null, h.type].filter(Boolean).join(' · ')}</p>
          </div></li>
        ))}
      </ul>
    </section>
  );
}

const LINK = /** @type {Record<string, (key: string) => string>} */ ({ job: () => '/jobs/applications', search: () => '/jobs/searches', work: () => '/resume/experience', school: () => '/schools', home: () => '/maintenance' });

/** @param {{ rows: { kind: string, key: string, name: string, line: string | null }[] }} props */
function Linked({ rows }) {
  return (
    <section class="fr-setcard" aria-labelledby="pl-linked">
      <h2 class="fr-setcard__title" id="pl-linked"><Icon name="link" />{t('frame.places.linked')}</h2>
      {rows.length ? (
        <ul class="fr-rows">
          {rows.map((r) => (
            <li key={r.kind + r.key} class="fr-rows__row"><div class="fr-rows__body">
              <p class="fr-rows__title"><a href={href(LINK[r.kind]?.(r.key) ?? '/places')}>{r.name}</a></p>
              <p class="fr-rows__meta">{[t(`frame.places.kind.${r.kind}`), r.line].filter(Boolean).join(' · ')}</p>
            </div></li>
          ))}
        </ul>
      ) : <p class="fr-hint">{t('frame.places.linkedNone')}</p>}
    </section>
  );
}

/** @param {{ a: About }} props */
function AboutPlace({ a }) {
  /** @type {[string, string][]} */
  const rows = [];
  if (a.zip) rows.push([t('frame.places.zip'), a.zip]);
  if (a.town && a.town !== a.name) rows.push([t('frame.places.town'), a.town]);
  if (a.county) rows.push([t('frame.places.county'), a.county]);
  if (a.state?.name) rows.push([t('frame.places.state'), a.state.name]);
  if (a.metro) rows.push([t('frame.places.metro'), a.metro]);
  if (a.districts.length) rows.push([t('frame.places.districts'), a.districts.map((d) => (d.share != null && a.districts.length > 1 ? `${d.shortName} (${Math.round(d.share * 100)}%)` : d.shortName)).join(', ')]);
  return (
    <section class="fr-setcard" aria-labelledby="pl-about">
      <h2 class="fr-setcard__title" id="pl-about"><Icon name="pin" />{t('frame.places.about')}</h2>
      <dl class="fr-kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p class="fr-hint">{t('frame.places.credit')}</p>
    </section>
  );
}
