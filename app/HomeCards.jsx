// Today's cards from the modules (the prototype Adam approved, December 16): the forecast at
// your first place, your next trip, your job search and money this week. Each reads its own
// module's tables (or the weather service Weather already uses) and links to the module.
// Empty means unknown: a card with nothing to say says so and offers the first step.

import { useEffect, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { useQuery, library } from './library.js';
import { href } from './router.js';
import { pref } from './prefs.js';
import { skyOf, tempIn, offsetFor, daysOf, pointAt } from './weather-math.js';
import { ACTIVE } from './jobs-math.js';

const DAY = 86_400_000;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const cash = (/** @type {number} */ n) => usd.format(Math.abs(n));
/** A YYYY-MM-DD day as a date at local midnight. @param {string} d */
const localDay = (d) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, (m || 1) - 1, x || 1).getTime(); };
/** Whether a day falls from one time to another. @param {number} at @param {number} from @param {number} to */
function within(at, from, to) { return from <= at && at <= to; }
const midnight = (/** @type {number} */ at) => { const d = new Date(at); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** "Today", "Tomorrow", "Fri" or "Dec 22". @param {number} at @param {number} now */
function dayWords(at, now) {
  const n = Math.round((midnight(at) - midnight(now)) / DAY);
  if (n === 0) return t('frame.home.card.today');
  if (n === 1) return t('frame.home.card.tomorrow');
  const o = n > 1 && n < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' };
  return new Intl.DateTimeFormat(getFormatLocale(), /** @type {Intl.DateTimeFormatOptions} */ (o)).format(new Date(at));
}

/** The forecast's points, asked once each half hour from the same service Weather uses. */
const asked = new Map();
/** @param {string} where */
function series(where) {
  const k = asked.get(where);
  if (k && Date.now() - k.at < 30 * 60_000) return k.p;
  const p = fetch(`/api/svc/weather?${where}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } })
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((r) => (Array.isArray(r?.series) ? r.series : []))
    .catch((e) => { asked.delete(where); throw e; });
  asked.set(where, { at: Date.now(), p });
  return p;
}

/** Forecast: now and the next five days at your first place (Weather's pick). */
export function ForecastCard() {
  const places = /** @type {any[] | undefined} */ (useQuery('places.list').result.value);
  const place = places?.find((p) => p.key === pref('weather.place')) ?? places?.[0];
  const where = place ? `lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}` : '';
  const [points, setPoints] = useState(/** @type {any[] | null} */ (null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!where) return undefined;
    let live = true;
    setFailed(false);
    series(where).then((/** @type {any[]} */ s) => { if (live) setPoints(s); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [where]);
  if (!places) return null;
  if (!place) return <p class="fr-wempty">{t('frame.home.card.noPlace')} <a href={href('/places')}>{t('frame.home.card.addPlace')}</a></p>;
  if (failed) return <p class="fr-wempty">{t('frame.home.card.noForecast', { place: place.name })}</p>;
  if (!points) return <p class="fr-wempty" aria-busy="true">{t('frame.home.card.loading')}</p>;
  const us = pref('weather.units') !== 'metric';
  const deg = (/** @type {number} */ c) => `${tempIn(c, us)}°`;
  const offset = offsetFor(place.lon);
  const days = daysOf(points, offset);
  const now = pointAt(points, Date.now());
  const sky = (/** @type {string | null} */ s) => { const k = skyOf(s); return k ? t(`frame.weather.sky.${k}`) : ''; };
  if (!days.length) return <p class="fr-wempty">{t('frame.home.card.noForecast', { place: place.name })}</p>;
  const today = days[0];
  return (
    <div class="fr-hcard-wx">
      <p class="fr-hcard-wx__where"><a href={href(`/places/${place.key}`)}>{place.name}</a>{place.label ? <span class="fr-hint"> · {place.label}</span> : null}</p>
      <div class="fr-hcard-wx__now">
        <span class="fr-hcard-wx__deg">{now ? deg(now.temp) : deg(today.hi)}</span>
        <span><span class="fr-hcard-wx__sky">{sky(now?.symbol ?? today.symbol)}</span><span class="fr-hint">{t('frame.home.card.hiLo', { hi: deg(today.hi), lo: deg(today.lo) })}</span></span>
      </div>
      <ol class="fr-hcard-wx__days">
        {days.slice(1, 6).map((d) => (
          <li key={d.day}>
            <span class="fr-hint">{new Intl.DateTimeFormat(getFormatLocale(), { weekday: 'short' }).format(new Date(localDay(d.day)))}</span>
            <b>{deg(d.hi)}</b><span class="fr-hint">{deg(d.lo)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Your next trip in the coming month: when, and how the packing is going. */
export function TripCard() {
  const trips = /** @type {any[] | undefined} */ (useQuery('travel.trips').result.value);
  if (!trips) return null;
  const now = Date.now();
  const today = midnight(now);
  const open = trips.filter((x) => x.StartDate && !['Completed', 'Cancelled'].includes(x.Status));
  const next = open.find((x) => within(localDay(x.StartDate), today, today + 45 * DAY))
    ?? open.find((x) => x.EndDate && within(today, localDay(x.StartDate), localDay(x.EndDate)));
  if (!next) return <p class="fr-wempty">{t('frame.home.card.noTrip')} <a href={href('/trips')}>{t('frame.home.card.planTrip')}</a></p>;
  const days = Math.round((localDay(next.StartDate) - today) / DAY);
  return (
    <ul class="fr-wlist">
      <li class="fr-wrow"><a href={href('/trips')}>
        <span class="fr-wrow__title">{days > 0 ? t('frame.home.card.tripIn', { name: next.Name, n: String(days) }) : t('frame.home.card.tripNow', { name: next.Name })}</span>
        <span class="fr-rows__meta">{[dayWords(localDay(next.StartDate), now), next.Bookings ? t('frame.home.card.bookings', { n: next.Bookings }) : null, next.Flights ? t('frame.home.card.flights', { n: next.Flights }) : null].filter(Boolean).join(' · ')}</span>
      </a></li>
      {next.Packing > 0 && (
        <li class="fr-wrow"><a href={href('/trips/packing')}>
          <span class="fr-wrow__title">{t('frame.home.card.packed', { n: String(next.Packed), all: String(next.Packing) })}</span>
          <span class="fr-meter" aria-hidden="true"><span style={{ width: `${Math.round(next.Packed / next.Packing * 100)}%` }} /></span>
        </a></li>
      )}
    </ul>
  );
}

/** Job search: what's next (an interview, a step you set), and applications waiting on a reply. */
export function JobsCard() {
  const tracked = /** @type {any[] | undefined} */ (useQuery('jobs.tracked').result.value);
  if (!tracked) return null;
  const active = tracked.filter((j) => ACTIVE.includes(j.stage));
  if (!active.length) return <p class="fr-wempty">{t('frame.home.card.noJobs')} <a href={href('/jobs/openings')}>{t('frame.home.card.findJobs')}</a></p>;
  const now = Date.now();
  const job = (/** @type {any} */ j) => (j.location ? t('frame.home.card.jobAt', { title: j.title, org: j.company, where: j.location }) : t('frame.home.card.jobAtRemote', { title: j.title, org: j.company }));
  // An interview, or a next step you set, still ahead today or later; then applications with no
  // reply after a week.
  const soonest = (/** @type {any} */ j) => Math.min(...[j.interviewAt, j.nextAt].filter((x) => x && x >= midnight(now)), Infinity);
  const coming = active.filter((j) => soonest(j) !== Infinity).sort((a, b) => soonest(a) - soonest(b)).slice(0, 2);
  const appliedMs = (/** @type {any} */ j) => (j.appliedDate && /^\d{4}-\d{2}-\d{2}$/.test(j.appliedDate) ? new Date(`${j.appliedDate}T09:00`).getTime() : null);
  const waiting = active.filter((j) => j.stage === 'Applied' && appliedMs(j) && now - /** @type {number} */ (appliedMs(j)) >= 7 * DAY && !coming.includes(j))
    .sort((a, b) => /** @type {number} */ (appliedMs(a)) - /** @type {number} */ (appliedMs(b))).slice(0, 2);
  const time = (/** @type {number} */ at) => new Intl.DateTimeFormat(getFormatLocale(), { hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  return (
    <>
      <ul class="fr-wlist">
        {coming.map((j) => (
          <li key={j.key} class="fr-wrow"><a href={href(soonest(j) === j.interviewAt ? '/jobs/interviews' : '/jobs/applications')}>
            <span class="fr-wrow__title">{job(j)}</span>
            <span class="fr-rows__meta">{`${soonest(j) === j.interviewAt ? t('frame.home.card.interview') : j.nextStep || t(`frame.home.card.stage.${j.stage}`)} · ${dayWords(soonest(j), now)} ${time(soonest(j))}`}</span>
          </a></li>
        ))}
        {waiting.map((j) => (
          <li key={j.key} class="fr-wrow"><a href={href('/jobs/applications')}>
            <span class="fr-wrow__title">{job(j)}</span>
            <span class="fr-rows__meta">{t('frame.home.card.noReply', { n: String(Math.floor((now - /** @type {number} */ (appliedMs(j))) / DAY)) })}</span>
          </a></li>
        ))}
      </ul>
      <p class="fr-hint">{t('frame.home.card.activeJobs', { n: active.length })}</p>
    </>
  );
}

/** Money this week: bills due in the next seven days (from Bills), and what's at or under your price (Shopping). */
export function MoneyCard() {
  const bills = /** @type {any[] | undefined} */ (useQuery('bills.list').result.value);
  const products = /** @type {any[] | undefined} */ (useQuery('products.list').result.value);
  if (!bills || !products) return null;
  const now = Date.now();
  const today = midnight(now);
  const due = bills.filter((b) => b.active !== 0 && b.due && within(localDay(b.due), today, today + 6 * DAY));
  const under = products.filter((p) => p.target != null && p.price != null && within(p.price, 0, p.target));
  if (!due.length && !under.length) {
    return <p class="fr-wempty">{bills.length ? t('frame.home.card.noBillsWeek') : <>{t('frame.home.card.noBills')} <a href={href('/bills')}>{t('frame.home.card.addBill')}</a></>}</p>;
  }
  const total = due.reduce((s, b) => s + Math.abs(b.amount ?? 0), 0);
  return (
    <>
      <ul class="fr-wlist">
        {due.slice(0, 5).map((b) => (
          <li key={b.key} class="fr-wrow"><a href={href('/bills')}>
            <span class="fr-wrow__title">{`${b.payee}, ${cash(b.amount ?? 0)}`}</span>
            <span class="fr-rows__meta">{`${dayWords(localDay(b.due), now)} · ${t(b.autopay ? 'frame.home.card.autopayOn' : 'frame.home.card.autopayOff')}`}</span>
          </a></li>
        ))}
        {under.slice(0, 3).map((p) => (
          <li key={p.key} class="fr-wrow"><a href={href('/products')}>
            <span class="fr-wrow__title">{t('frame.home.card.underTarget', { title: p.title })}</span>
            <span class="fr-rows__meta">{t('frame.home.card.nowAt', { price: cash(p.price) })}</span>
          </a></li>
        ))}
      </ul>
      {due.length > 0 && <p class="fr-hint">{t('frame.home.card.weekTotal', { total: cash(total), n: due.length })}</p>}
    </>
  );
}
