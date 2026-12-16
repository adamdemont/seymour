// Flights (Travel; modules redesign, December 16; prototype "Flights"): your flights, each leg
// with its airports and times as the airports' own clocks say them, the trip it's part of, your
// seat, and the last four characters of the confirmation code. Commons Reservations (a flight
// is one of type Flight) and FlightSegments, with Airports. An airport is typed by its code (or
// found by its city) from commons' Airports list, a static file loaded only while Flights is
// open (app/airports.js); its row is made the first time a flight uses it. Seymour doesn't
// check a flight's status (that takes a paid service): Status is yours to set, and the next
// flight links to a status page you open yourself.

import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { randomKey } from '@db/keys.js';
import { RecordsScreen, dollars } from '../RecordsScreen.jsx';
import { route } from '../router.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { library } from '../library.js';
import { delaysAt, delaysMatter, reasonWords, travelFeed } from '../travel-status.js';
import { loadAirports, airportOf, findAirports, airportWords, zonedMs, localIn, clockIn, dateIn, dayIn } from '../airports.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/store.js').Change} Change */

/** A flight is behind you six hours after it lands. */
const AFTER_MS = 6 * 3_600_000;
const done = (/** @type {any} */ r) => Date.now() - AFTER_MS > r.ArrivalAt;

/** A flight number as airlines write it: "g4 1215" or "G41215" reads "G4 1215". @param {unknown} s */
export function flightNumber(s) {
  if (typeof s !== 'string') return null;
  const m = s.trim().toUpperCase().replace(/\s+/g, ' ').match(/^([A-Z0-9]{2}|[A-Z]{3})\s?(\d{1,4}[A-Z]?)$/);
  if (m && /[A-Z]/.test(m[1])) return `${m[1]} ${m[2]}`;
  return s.trim().replace(/\s+/g, ' ').slice(0, 12) || null;
}

/** The airport a form's field names: from this library's own, else from the list. @param {unknown} typed @param {{ [q: string]: any[] }} picks */
function airportIn(typed, picks) {
  const code = typeof typed === 'string' ? typed.trim().toUpperCase().slice(0, 3) : '';
  const mine = (picks['travel.airports'] ?? []).find((p) => p.name === code);
  if (mine) return { code, zone: /** @type {string} */ (mine.zone), city: mine.city };
  const a = airportOf(typed);
  return a ? { code: a.code, zone: a.zone, city: a.city } : null;
}

/** An airport's code from its key (airport:TPA) or from what's typed. @param {unknown} k */
const codeOf = (k) => String(k ?? '').replace(/^airport:/, '').trim().toUpperCase().slice(0, 3);
/** An airport's row, for the first flight that uses it. @param {string} typed */
const airportRow = (typed) => {
  const a = airportOf(typed);
  return a ? { key: `airport:${a.code}`, values: { Code: a.code, ICAOCode: a.icao, Name: a.name, TimeZone: a.zone, City: a.city, Region: a.region, CountryCode: a.country } } : null;
};
const AIRPORT = { table: 'Airports', col: 'Code', prefix: 'airport', values: airportRow };
/** The list under an airport field: up to 8 airports for what's typed. @param {string} typed */
const suggest = (typed) => findAirports(typed).map((a) => ({ value: a.code, label: airportWords(a) }));

/** "G4 1215 · TPA to AVL". @param {any} r @param {{ [col: string]: string }} [typed] */
const titleOf = (r, typed) => {
  const from = r.DepCode ?? typed?.DepartureAirportID?.toUpperCase(), to = r.ArrCode ?? typed?.ArrivalAirportID?.toUpperCase();
  const path = t('frame.flights.route', { from: from ?? '', to: to ?? '' });
  return r.FlightNumber ? t('frame.flights.title', { flight: r.FlightNumber, route: path }) : path;
};
/** "+1" when a flight lands on a later day than it left, as each airport's clock says. @param {any} r */
const plusDays = (r) => {
  const n = daysBetween(dayIn(r.DepartureAt, r.DepZone), dayIn(r.ArrivalAt, r.ArrZone));
  return n > 0 ? n : 0;
};
/** "Thu, Dec 24 · 10:05 AM Tampa to 11:32 AM Asheville". @param {any} r */
const timesOf = (r) => t('frame.flights.times', {
  date: dateIn(r.DepartureAt, r.DepZone), leaves: clockIn(r.DepartureAt, r.DepZone), from: r.DepCity ?? r.DepCode,
  lands: clockIn(r.ArrivalAt, r.ArrZone), to: r.ArrCity ?? r.ArrCode,
}) + (plusDays(r) ? ` ${t('frame.flights.nextDay', { n: plusDays(r) })}` : '');
/** Days until a flight leaves, by this device's calendar. @param {any} r */
const daysTo = (r) => daysBetween(today(), dayIn(r.DepartureAt, Intl.DateTimeFormat().resolvedOptions().timeZone));

const FIELDS = /** @type {FormField[]} */ ([
  { col: 'FlightNumber', hint: true },
  { col: 'DepartureAirportID', pick: 'travel.airports', hint: true, create: AIRPORT, suggest },
  { col: 'Leaves', virtual: { type: 'datetime', required: true }, hint: true, table: false },
  { col: 'ArrivalAirportID', pick: 'travel.airports', create: AIRPORT, suggest },
  { col: 'Lands', virtual: { type: 'datetime', required: true }, hint: true, table: false },
  { col: 'Trip', virtual: { type: 'ref', ref: 'Trips' }, pick: 'travel.tripNames', label: (p) => (p.start ? `${p.name} (${dateIn(Date.parse(`${p.start}T12:00:00Z`), 'UTC')})` : p.name), table: false },
  { col: 'Seats', hint: true }, { col: 'CabinClass', words: true }, { col: 'DepartureTerminal', table: false },
  { col: 'Code', virtual: { type: 'text', max: 4, last4: true }, hint: true, typeMax: 40, table: false },
  { col: 'Status', words: true, hint: true },
]);

/** The FAA's airport delays, once asked for (only when a U.S. flight leaves or lands within two days). @type {import('@preact/signals').Signal<{ delays: import('../travel-status.js').Delay[], updated: number } | null>} */
const DELAYS = signal(null);
/**
 * What the FAA says now about a flight's airports: a ground stop or ground delay program for
 * its destination holds it before it leaves; departure delays where it leaves; arrival delays
 * where it lands; a closure at either.
 * @param {any} r
 */
function delaysFor(r) {
  if (!DELAYS.value || !delaysMatter(r, Date.now())) return [];
  const from = delaysAt(r.DepCode, DELAYS.value.delays), to = delaysAt(r.ArrCode, DELAYS.value.delays);
  return [
    ...[...from, ...to].filter((d) => d.kind === 'closed'),
    ...to.filter((d) => d.kind === 'groundStop' || d.kind === 'groundDelay'),
    ...from.filter((d) => d.kind === 'departures'),
    ...to.filter((d) => d.kind === 'arrivals'),
  ];
}
/** A delay in words: "Ground stop for JFK until 5:30 pm EST", "Departures from LGA 15 to 29 minutes late". @param {import('../travel-status.js').Delay} d */
const delayWords = (d) => t(`frame.flights.delay.${d.kind}${(d.kind === 'groundStop' || d.kind === 'closed') && !d.until ? 'Open' : ''}`, { airport: d.airport, avg: d.avg ?? '', min: d.min ?? '', max: d.max ?? '', until: d.until ?? '' })
  + (reasonWords(d.reason) ? ` (${t(`frame.flights.reason.${reasonWords(d.reason)}`)})` : '');

/** Upcoming flights' head: asks the FAA when a U.S. flight is near, and says when it answered. @param {{ rows: any[] }} props */
function Delays({ rows }) {
  const near = rows.some((r) => delaysMatter(r, Date.now()) && (r.DepCountry === 'US' || r.ArrCountry === 'US'));
  useEffect(() => {
    if (!near) return;
    travelFeed('delays', library.info?.deviceId ?? '').then((a) => { DELAYS.value = { delays: Array.isArray(a?.delays) ? a.delays : [], updated: Number(a?.updated) || Date.now() }; }, () => { /* the cards say nothing then */ });
  }, [near]);
  if (!near || !DELAYS.value) return null;
  return (
    <p class="fr-hint fr-trips__credit">
      {t('frame.flights.delayCredit', { time: new Date(DELAYS.value.updated).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) })}{' '}
      <a href="https://nasstatus.faa.gov/" target="_blank" rel="noopener noreferrer">{t('frame.flights.faa')}</a>
    </p>
  );
}

/** @type {RecordTab} */
const UPCOMING = {
  id: 'upcoming', table: 'FlightSegments', query: 'travel.flights', icon: 'plane', filter: (r) => !done(r),
  fields: FIELDS,
  defaults: (rows, picks) => {
    const live = /** @type {any[]} */ (picks['travel.tripNames'] ?? []).find((p) => !['Completed', 'Cancelled'].includes(p.status) && (p.end ?? p.start ?? '9999') >= today());
    return { Trip: live?.key ?? null };
  },
  toForm: (r) => ({ Leaves: localIn(r.DepartureAt, r.DepZone), Lands: localIn(r.ArrivalAt, r.ArrZone), Trip: r.TripID, Code: r.ConfirmationCode }),
  // Times are the airports' own clocks: read in each airport's time zone. A new flight is a
  // booking (Reservations, type Flight) with this leg on it.
  before: (v, row, picks) => {
    const from = airportIn(v.DepartureAirportID, picks), to = airportIn(v.ArrivalAirportID, picks);
    return {
      ...v, FlightNumber: flightNumber(v.FlightNumber),
      DepartureAt: from ? zonedMs(v.Leaves, from.zone) : null, ArrivalAt: to ? zonedMs(v.Lands, to.zone) : null,
      ...(row ? {} : { ReservationID: randomKey(), SortOrder: 0 }),
    };
  },
  first: (v, row) => {
    const values = {
      TripID: v.Trip ?? null, Name: [v.FlightNumber, t('frame.flights.route', { from: codeOf(v.DepartureAirportID), to: codeOf(v.ArrivalAirportID) })].filter(Boolean).join(' · '),
      ConfirmationCode: v.Code ?? null, StartAt: v.DepartureAt ?? null, EndAt: v.ArrivalAt ?? null,
    };
    if (row) return [{ o: 'set', t: 'Reservations', k: row.ReservationID, v: values }];
    return [{ o: 'put', t: 'Reservations', k: v.ReservationID, v: { ReservationType: 'Flight', Status: 'Confirmed', IsPaid: 0, ...values, TrashedAt: null, CreatedAt: Date.now() } }];
  },
  sort: (a, b) => a.DepartureAt - b.DepartureAt,
  head: (rows) => <Delays rows={rows} />,
  title: titleOf,
  meta: (r) => [
    timesOf(r),
    r.TripName,
    r.Seats ? t('frame.flights.seat', { seats: r.Seats }) : null,
    r.CabinClass && r.CabinClass !== 'Economy' ? t(`frame.flights.o.CabinClass.${r.CabinClass}`) : null,
    r.DepartureTerminal ? t('frame.flights.terminal', { terminal: r.DepartureTerminal }) : null,
    r.ConfirmationCode ? t('frame.flights.code', { code: r.ConfirmationCode }) : null,
  ],
  badges: (r) => {
    const n = daysTo(r);
    const left = r.DepartureAt <= Date.now();
    return [
      r.Status === 'Cancelled' && { text: t('frame.flights.o.Status.Cancelled'), tone: /** @type {const} */ ('bad') },
      r.Status === 'Delayed' && { text: t('frame.flights.o.Status.Delayed'), tone: /** @type {const} */ ('warn') },
      ...delaysFor(r).slice(0, 2).map((d) => ({ text: delayWords(d), tone: d.kind === 'closed' || d.kind === 'groundStop' ? /** @type {const} */ ('bad') : /** @type {const} */ ('warn') })),
      r.Status !== 'Cancelled' && (left ? { text: t('frame.flights.inAir'), tone: /** @type {const} */ ('going') }
        : n === 0 ? { text: t('frame.flights.today'), tone: /** @type {const} */ ('going') }
          : n === 1 ? { text: t('frame.flights.tomorrow'), tone: /** @type {const} */ ('going') }
            : 30 >= n && { text: t('frame.flights.inDays', { n }) }),
    ];
  },
  stats: (rows, all) => {
    const next = rows.find((r) => r.Status !== 'Cancelled' && r.DepartureAt > Date.now());
    const y = String(new Date().getFullYear());
    const thisYear = [...rows, ...all.past].filter((r) => dayIn(r.DepartureAt, r.DepZone).startsWith(y) && r.Status !== 'Cancelled').length;
    return [
      { label: t('frame.flights.stat.coming'), value: rows.filter((r) => r.Status !== 'Cancelled').length },
      { label: t('frame.flights.stat.next'), value: next ? (daysTo(next) === 0 ? t('frame.flights.today') : t('frame.flights.stat.days', { n: daysTo(next) })) : '–' },
      { label: t('frame.flights.stat.year', { year: y }), value: thisYear },
    ];
  },
};

/** @type {RecordTab} */
const PAST = {
  ...UPCOMING, id: 'past', icon: 'landing', addable: false, filter: done, head: undefined,
  sort: (a, b) => b.DepartureAt - a.DepartureAt,
  badges: (r) => [r.Status === 'Cancelled' && { text: t('frame.flights.o.Status.Cancelled'), tone: /** @type {const} */ ('bad') }],
  stats: (rows) => {
    const y = String(new Date().getFullYear());
    return [
      { label: t('frame.flights.stat.flown'), value: rows.filter((r) => r.Status !== 'Cancelled').length },
      { label: t('frame.flights.stat.year', { year: y }), value: rows.filter((r) => dayIn(r.DepartureAt, r.DepZone).startsWith(y) && r.Status !== 'Cancelled').length },
      { label: t('frame.flights.stat.spent'), value: dollars(rows.reduce((s, r) => s + (r.Cost ?? 0), 0)) },
    ];
  },
};

/** @type {RecordModule} */
export const FLIGHTS = {
  id: 'flights', group: 'travel', icon: 'plane', picks: ['travel.tripNames', 'travel.airports'], note: 'frame.flights.note',
  sub: (all) => {
    const next = all.upcoming.find((r) => r.Status !== 'Cancelled');
    if (!next) return all.past.length ? t('frame.flights.subNone') : t('frame.flights.subEmpty');
    return t('frame.flights.sub', { n: all.upcoming.length, title: titleOf(next), date: dateIn(next.DepartureAt, next.DepZone) });
  },
  intro: (all) => ((route.value.params.tab ?? 'upcoming') === 'upcoming' ? <NextFlight flight={all.upcoming.find((r) => r.Status !== 'Cancelled') ?? null} /> : null),
  tabs: [UPCOMING, PAST],
};

/**
 * The next flight, big: where from and to, as each airport's clock says, and a link to its
 * status on FlightAware (opened by you, in a new tab: Seymour sends nothing there). The
 * airports list is loaded here, so adding a flight can find airports.
 * @param {{ flight: any | null }} props
 */
function NextFlight({ flight }) {
  const [, setReady] = useState(false);
  useEffect(() => { loadAirports().then(() => setReady(true)).catch(() => {}); }, []);
  if (!flight) return null;
  const status = flight.FlightNumber ? `https://www.flightaware.com/live/flight/${encodeURIComponent(flight.FlightNumber.replace(/\s+/g, ''))}` : null;
  return (
    <section class="fr-setcard fr-flights__next" aria-labelledby="fr-flights-next">
      <h2 class="fr-setcard__title fr-flights__title" id="fr-flights-next"><Icon name="plane" />{t('frame.flights.next', { title: titleOf(flight) })}</h2>
      <div class="fr-flights__route">
        <p class="fr-flights__end">
          <span class="fr-flights__code">{flight.DepCode}</span>
          <span class="fr-hint">{t('frame.flights.leaves', { city: flight.DepCity ?? flight.DepName, at: clockIn(flight.DepartureAt, flight.DepZone), date: dateIn(flight.DepartureAt, flight.DepZone) })}</span>
        </p>
        <Icon name="plane" />
        <p class="fr-flights__end fr-flights__end--to">
          <span class="fr-flights__code">{flight.ArrCode}</span>
          <span class="fr-hint">{t('frame.flights.lands', { city: flight.ArrCity ?? flight.ArrName, at: clockIn(flight.ArrivalAt, flight.ArrZone), date: dateIn(flight.ArrivalAt, flight.ArrZone) })}</span>
        </p>
      </div>
      <p class="fr-hint">{[flight.TripName, flight.Seats ? t('frame.flights.seat', { seats: flight.Seats }) : null, t('frame.flights.clocks')].filter(Boolean).join(' · ')}</p>
      {status && (
        <p class="fr-flights__links">
          <a class="fr-btn fr-btn--quiet" href={status} target="_blank" rel="noopener noreferrer" aria-label={t('frame.flights.statusOf', { flight: flight.FlightNumber })}>
            <Icon name="ext" />{t('frame.flights.status')}
          </a>
        </p>
      )}
    </section>
  );
}

export function FlightsScreen() {
  useWords('flights');
  return <RecordsScreen m={FLIGHTS} />;
}
