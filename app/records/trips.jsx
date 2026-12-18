// Trips (Travel; modules redesign, December 16; prototype "Trips"): where you're going and when,
// the plans for each day, what's booked, and what to pack. Commons Trips, ItineraryItems,
// Reservations and PackingItems; flights are their own module (app/records/flights.jsx) and show
// here too. The next trip opens the screen: how long until it, what's booked and packed, an ID
// that runs out before you're back, and the trip day by day with your plans, bookings, flights
// and the calendar's events those days. A confirmation code keeps its last four characters only.

import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { today, daysBetween } from '@db/v2/records.js';
import { RecordsScreen, day, dollars, moment } from '../RecordsScreen.jsx';
import { library, useQuery } from '../library.js';
import { travelFeed, tripAdvisories } from '../travel-status.js';
import { href, route } from '../router.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { loadAirports, clockIn, dayIn } from '../airports.js';
import { daysOf, tripState, isPast, nextTrip, tripDays, weekday, localDay } from './travel.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */

const yes = /** @type {const} */ ('ok');
const soon = /** @type {const} */ ('warn');
const going = /** @type {const} */ ('going');
const bad = /** @type {const} */ ('bad');

/** A row's trip, from the columns its query adds (TripStart, TripEnd, TripStatus). @param {any} r */
const tripOf = (r) => ({ StartDate: r.TripStart, EndDate: r.TripEnd, Status: r.TripStatus });
/** Whether a plan, booking or packed thing belongs to a trip that's behind you. @param {any} r */
const forPastTrip = (r) => Boolean(r.TripID) && isPast(tripOf(r), today());

/** "Thu, Dec 24 to Sun, Dec 27 (4 days)", or that it has no dates yet. @param {any} r */
export function whenWords(r) {
  const now = today();
  const { start, end } = daysOf(r);
  if (!start || !end) return t('frame.trips.noDates');
  const n = daysBetween(start, end) + 1;
  return start === end ? weekday(start, now) : t('frame.trips.span', { from: weekday(start, now), to: weekday(end, now), n });
}

/** "In 9 days", "Tomorrow", "Day 2 of 4". @param {any} r */
function stateWords(r) {
  const s = tripState(r, today());
  if (s.state === 'coming') return s.n === 1 ? t('frame.trips.tomorrow') : t('frame.trips.inDays', { n: s.n });
  if (s.state === 'on') return t('frame.trips.dayOf', { n: s.n, of: s.of });
  return null;
}

/** A link typed without its https:// gets it. @param {unknown} s */
const https = (s) => (typeof s === 'string' && s.trim() && !/^[a-z]+:\/\//i.test(s.trim()) ? `https://${s.trim()}` : s);

/** A trip in a list to pick from: its name, and its first day when it has one. @param {any} p */
const tripLabel = (p) => (p.start ? `${p.name} (${weekday(p.start, today())})` : p.name);
/** The trip a new row goes on: the next one. @param {{ [q: string]: any[] }} picks */
const nextTripKey = (picks) => {
  const live = (picks['travel.tripNames'] ?? []).map((p) => ({ key: p.key, Name: p.name, StartDate: p.start, EndDate: p.end, Status: p.status, CreatedAt: 0 }));
  return nextTrip(live, today())?.key ?? null;
};
const TRIP = /** @type {FormField} */ ({ col: 'TripID', pick: 'travel.tripNames', label: tripLabel });

/** The State Department's advisories, once asked for (only when a trip flies abroad). @type {import('@preact/signals').Signal<import('../travel-status.js').Advisory[] | null>} */
const ADVISORIES = signal(null);
const STATE_DEPT = 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html';
/** An upcoming trip's countries with their advisories, highest level first (none until the list is here). @param {any} r */
const advisoriesOf = (r) => (ADVISORIES.value && r.Countries && tripState(r, today()).state !== 'over' ? tripAdvisories(r.Countries, ADVISORIES.value) : []);
const levelTone = (/** @type {number} */ n) => (n >= 3 ? bad : n === 2 ? soon : undefined);

/** Upcoming trips' head: asks for the advisories when a trip flies abroad, and credits them. @param {{ rows: any[] }} props */
function Advisories({ rows }) {
  const abroad = rows.some((r) => r.Countries);
  useEffect(() => {
    if (!abroad || ADVISORIES.value) return;
    travelFeed('advisories', library.info?.deviceId ?? '').then((a) => { ADVISORIES.value = Array.isArray(a?.advisories) ? a.advisories : []; }, () => { /* the cards say nothing then */ });
  }, [abroad]);
  if (!abroad || !ADVISORIES.value) return null;
  return <p class="fr-hint fr-trips__credit">{t('frame.trips.advisoryCredit')} <a href={STATE_DEPT} target="_blank" rel="noopener noreferrer">{t('frame.trips.stateDept')}</a></p>;
}

/** @type {RecordTab} */
const UPCOMING = {
  id: 'upcoming', table: 'Trips', query: 'travel.trips', icon: 'luggage', filter: (r) => !isPast(r, today()),
  fields: [
    { col: 'Name', as: 'TripName', hint: true, wide: true }, { col: 'StartDate' }, { col: 'EndDate' },
    { col: 'Status', words: true, options: ['Planning', 'Booked', 'In Progress', 'Completed', 'Cancelled'] }, { col: 'Purpose', words: true },
    { col: 'EstimatedCost', hint: true }, { col: 'Notes', wide: true, table: false },
  ],
  defaults: () => ({ Status: 'Planning' }),
  // A last day before the first is read as a one-day trip.
  before: (v) => ({ ...v, EndDate: v.StartDate && v.EndDate && v.EndDate < v.StartDate ? v.StartDate : v.EndDate }),
  sort: (a, b) => String(daysOf(a).start ?? '9999').localeCompare(String(daysOf(b).start ?? '9999')) || String(a.Name).localeCompare(String(b.Name)),
  title: (r) => r.Name,
  meta: (r) => [
    whenWords(r),
    r.Purpose ? t(`frame.trips.o.Purpose.${r.Purpose}`) : null,
    r.Flights ? t('frame.trips.nFlights', { n: r.Flights }) : null,
    r.Bookings ? t('frame.trips.nBookings', { n: r.Bookings }) : null,
    r.Plans ? t('frame.trips.nPlans', { n: r.Plans }) : null,
    r.Booked != null && r.EstimatedCost != null ? t('frame.trips.bookedOf', { booked: dollars(r.Booked), of: dollars(r.EstimatedCost) })
      : r.Booked != null ? t('frame.trips.booked', { amount: dollars(r.Booked) }) : r.EstimatedCost != null ? t('frame.trips.planned', { amount: dollars(r.EstimatedCost) }) : null,
    ...advisoriesOf(r).map((c) => (c.a ? t('frame.trips.advisory', { country: c.name, level: c.a.level, words: c.a.words }) : t('frame.trips.noAdvisory', { country: c.name }))),
  ],
  head: (rows) => <Advisories rows={rows} />,
  // Each country's advisory on the State Department's site.
  links: (r) => advisoriesOf(r).map((c) => ({ href: c.a?.link ?? STATE_DEPT, text: t('frame.trips.readAdvisory', { country: c.name }), icon: 'shield' })),
  badges: (r) => {
    const s = tripState(r, today());
    const words = stateWords(r);
    return [
      words ? { text: words, tone: s.state === 'on' ? yes : 14 >= s.n ? going : undefined } : null,
      r.Status === 'Booked' && { text: t('frame.trips.o.Status.Booked'), tone: yes },
      r.Status === 'Planning' && { text: t('frame.trips.o.Status.Planning') },
      ...advisoriesOf(r).filter((c) => (c.a?.level ?? 0) >= 2).slice(0, 1).map((c) => ({ text: t('frame.trips.levelIn', { level: c.a?.level ?? 0, country: c.name }), tone: levelTone(c.a?.level ?? 0) })),
    ];
  },
  meter: (r) => (r.Packing ? { value: r.Packed, max: r.Packing, tone: r.Packed === r.Packing ? yes : null, label: t('frame.trips.packedOf', { n: r.Packed, of: r.Packing }) } : null),
  text: (r) => r.Notes,
  actions: [{
    id: 'booked', icon: 'check', label: 'frame.trips.markBooked', when: (r) => r.Status === 'Planning',
    run: (r) => [{ o: 'set', t: 'Trips', k: r.key, v: { Status: 'Booked' } }],
    said: (r) => t('frame.trips.bookedSaid', { name: r.Name }),
    undo: (r) => [{ o: 'set', t: 'Trips', k: r.key, v: { Status: r.Status } }],
  }],
  stats: (rows) => {
    const now = today();
    const coming = rows.map((r) => tripState(r, now)).filter((s) => s.state === 'coming').sort((a, b) => a.n - b.n);
    const on = rows.some((r) => tripState(r, now).state === 'on');
    return [
      { label: t('frame.trips.stat.trips'), value: rows.length },
      { label: t('frame.trips.stat.next'), value: on ? t('frame.trips.stat.now') : coming[0] ? t('frame.trips.stat.days', { n: coming[0].n }) : '–' },
      { label: t('frame.trips.stat.booked'), value: dollars(rows.reduce((s, r) => s + (r.Booked ?? 0), 0)) },
    ];
  },
};

/** @type {RecordTab} */
const PLANS = {
  id: 'plans', table: 'ItineraryItems', query: 'travel.plans', icon: 'map', filter: (r) => !forPastTrip(r),
  fields: [
    { ...TRIP, addOnly: true }, { col: 'Name', as: 'PlanName', hint: true, wide: true }, { col: 'ItemType', words: true },
    { col: 'StartAt' }, { col: 'EndAt' }, { col: 'Cost' }, { col: 'URL', hint: true, loose: true, table: false }, { col: 'Notes', wide: true, table: false },
  ],
  defaults: (rows, picks) => ({ TripID: nextTripKey(picks) }),
  before: (v) => ({ ...v, URL: https(v.URL), EndAt: v.StartAt && v.EndAt && v.EndAt < v.StartAt ? null : v.EndAt }),
  sort: (a, b) => (a.StartAt ?? 9e15) - (b.StartAt ?? 9e15) || String(a.Name).localeCompare(String(b.Name)),
  title: (r) => r.Name,
  meta: (r) => [
    r.TripName,
    r.StartAt != null ? (r.EndAt != null ? t('frame.trips.fromTo', { from: moment(r.StartAt), to: localDay(r.EndAt) === localDay(r.StartAt) ? clock(r.EndAt) : moment(r.EndAt) }) : moment(r.StartAt)) : t('frame.trips.anyTime'),
    r.ItemType ? t(`frame.trips.o.ItemType.${r.ItemType}`) : null,
    r.Cost != null ? dollars(r.Cost) : null,
    r.URL ? host(r.URL) : null,
  ],
  text: (r) => r.Notes,
};

/** "3:30 PM" on this device's clock. @param {number} ms */
const clock = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** A link's site, for a card. @param {string} url */
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; } };

const KINDS = ['Lodging', 'Car Rental', 'Train', 'Bus', 'Ferry', 'Cruise', 'Tour', 'Restaurant', 'Event', 'Other'];
const ICONS = /** @type {Record<string, string>} */ ({ Lodging: 'bed', 'Car Rental': 'car', Train: 'ticket', Bus: 'ticket', Ferry: 'ticket', Cruise: 'ticket', Tour: 'map', Restaurant: 'utensils', Event: 'ticket', Other: 'booking' });
/** Days until a free cancellation ends, when that's within a week and still ahead. @param {any} r */
const cancelSoon = (r) => {
  if (r.CancellationDeadline == null || r.Status === 'Cancelled' || r.CancellationDeadline < Date.now()) return null;
  const n = daysBetween(today(), localDay(r.CancellationDeadline));
  return n <= 7 ? n : null;
};

/** A booking on no trip that ended over a month ago. @param {any} r */
const longOver = (r) => r.TripID == null && r.EndAt != null && Date.now() - 30 * 86_400_000 > r.EndAt;

/** @type {RecordTab} */
const BOOKINGS = {
  id: 'bookings', table: 'Reservations', query: 'travel.bookings', icon: 'booking', filter: (r) => !forPastTrip(r) && !longOver(r),
  fields: [
    { col: 'Name', as: 'BookingName', hint: true, wide: true }, { col: 'ReservationType', words: true, options: KINDS }, TRIP,
    { col: 'StartAt', hint: true }, { col: 'EndAt' }, { col: 'Status', words: true },
    { col: 'ConfirmationCode', hint: true, typeMax: 40, table: false }, { col: 'Cost' }, { col: 'IsPaid' },
    { col: 'CancellationDeadline', hint: true, table: false }, { col: 'PartySize', table: false }, { col: 'Details', hint: true, wide: true, table: false },
    { col: 'BookingURL', hint: true, loose: true, table: false }, { col: 'Notes', wide: true, table: false },
  ],
  defaults: (rows, picks) => ({ ReservationType: 'Lodging', Status: 'Confirmed', TripID: nextTripKey(picks) }),
  before: (v) => ({ ...v, BookingURL: https(v.BookingURL), EndAt: v.StartAt && v.EndAt && v.EndAt < v.StartAt ? null : v.EndAt }),
  sort: (a, b) => (a.StartAt ?? 9e15) - (b.StartAt ?? 9e15) || String(a.Name).localeCompare(String(b.Name)),
  title: (r) => r.Name,
  meta: (r) => [
    t(`frame.trips.o.ReservationType.${r.ReservationType}`),
    r.TripName,
    r.StartAt != null ? (r.EndAt != null ? t('frame.trips.fromTo', { from: moment(r.StartAt), to: moment(r.EndAt) }) : moment(r.StartAt)) : null,
    r.ConfirmationCode ? t('frame.trips.code', { code: r.ConfirmationCode }) : null,
    r.Cost != null ? t(r.IsPaid ? 'frame.trips.costPaid' : 'frame.trips.cost', { amount: dollars(r.Cost) }) : null,
    r.Details,
  ],
  badges: (r) => {
    const n = cancelSoon(r);
    return [
      r.Status === 'Cancelled' && { text: t('frame.trips.o.Status.Cancelled'), tone: bad },
      r.Status === 'Pending' && { text: t('frame.trips.o.Status.Pending'), tone: soon },
      n != null && { text: n === 0 ? t('frame.trips.cancelToday') : t('frame.trips.cancelIn', { n }), tone: soon },
    ];
  },
  text: (r) => r.Notes,
  actions: [{
    id: 'paid', icon: 'card', label: 'frame.trips.markPaid', when: (r) => r.Cost != null && !r.IsPaid && r.Status !== 'Cancelled',
    run: (r) => [{ o: 'set', t: 'Reservations', k: r.key, v: { IsPaid: 1 } }],
    said: (r) => t('frame.trips.paidSaid', { name: r.Name }),
    undo: (r) => [{ o: 'set', t: 'Reservations', k: r.key, v: { IsPaid: 0 } }],
  }],
  stats: (rows) => {
    const live = rows.filter((r) => r.Status !== 'Cancelled');
    return [
      { label: t('frame.trips.stat.bookings'), value: live.length },
      { label: t('frame.trips.stat.booked'), value: dollars(live.reduce((s, r) => s + (r.Cost ?? 0), 0)) },
      { label: t('frame.trips.stat.toPay'), value: dollars(live.filter((r) => !r.IsPaid).reduce((s, r) => s + (r.Cost ?? 0), 0)) },
    ];
  },
};

/** @type {RecordTab} */
const PACKING = {
  id: 'packing', table: 'PackingItems', query: 'travel.packing', icon: 'backpack', filter: (r) => !forPastTrip(r),
  fields: [{ ...TRIP, addOnly: true }, { col: 'Name', as: 'PackName', hint: true }, { col: 'Category', words: true }, { col: 'Quantity' }, { col: 'IsPacked' }],
  defaults: (rows, picks) => ({ TripID: nextTripKey(picks), Quantity: 1 }),
  title: (r) => (r.Quantity > 1 ? t('frame.trips.qty', { name: r.Name, n: r.Quantity }) : r.Name),
  meta: (r) => [r.TripName, r.Category ? t(`frame.trips.o.Category.${r.Category}`) : null],
  badges: (r) => [r.IsPacked === 1 && { text: t('frame.trips.packed'), tone: yes }],
  actions: [
    {
      id: 'pack', icon: 'check', label: 'frame.trips.pack', primary: true, when: (r) => r.IsPacked !== 1,
      run: (r) => [{ o: 'set', t: 'PackingItems', k: r.key, v: { IsPacked: 1 } }],
      said: (r) => t('frame.trips.packSaid', { name: r.Name }),
      undo: (r) => [{ o: 'set', t: 'PackingItems', k: r.key, v: { IsPacked: 0 } }],
    },
    {
      id: 'unpack', icon: 'undo', label: 'frame.trips.unpack', when: (r) => r.IsPacked === 1,
      run: (r) => [{ o: 'set', t: 'PackingItems', k: r.key, v: { IsPacked: 0 } }],
      said: (r) => t('frame.trips.unpackSaid', { name: r.Name }),
      undo: (r) => [{ o: 'set', t: 'PackingItems', k: r.key, v: { IsPacked: 1 } }],
    },
  ],
  tools: [{
    id: 'unpackAll', icon: 'restart', label: 'frame.trips.unpackAll', when: (rows) => rows.filter((r) => r.IsPacked === 1).length > 1,
    run: (rows) => rows.filter((r) => r.IsPacked === 1).map((r) => ({ o: /** @type {const} */ ('set'), t: 'PackingItems', k: r.key, v: { IsPacked: 0 } })),
    said: (rows) => t('frame.trips.unpackedAll', { n: rows.filter((r) => r.IsPacked === 1).length }),
    undo: (rows) => rows.filter((r) => r.IsPacked === 1).map((r) => ({ o: /** @type {const} */ ('set'), t: 'PackingItems', k: r.key, v: { IsPacked: 1 } })),
  }],
  stats: (rows) => [
    { label: t('frame.trips.stat.toPack'), value: rows.filter((r) => r.IsPacked !== 1).length },
    { label: t('frame.trips.stat.packed'), value: rows.filter((r) => r.IsPacked === 1).length },
  ],
};

/** @type {RecordTab} */
const PAST = {
  ...UPCOMING, id: 'past', icon: 'history', addable: false, filter: (r) => isPast(r, today()), actions: [], stats: undefined, meter: undefined, head: undefined, links: undefined,
  sort: (a, b) => String(daysOf(b).start ?? '').localeCompare(String(daysOf(a).start ?? '')),
  badges: (r) => [r.Status === 'Cancelled' && { text: t('frame.trips.o.Status.Cancelled'), tone: bad }],
  meta: (r) => [
    whenWords(r),
    r.Flights ? t('frame.trips.nFlights', { n: r.Flights }) : null,
    r.Plans ? t('frame.trips.nPlans', { n: r.Plans }) : null,
    r.Booked != null && r.Status !== 'Cancelled' ? t('frame.trips.spent', { amount: dollars(r.Booked) }) : null,
  ],
};

/** @type {RecordModule} */
export const TRIPS = {
  id: 'trips', group: 'local', icon: 'luggage', picks: ['travel.tripNames'],
  // Travel (Round 3: a Local module): flights and vehicles are its views, with tabs of their own.
  links: [{ id: 'flights', to: '/flights' }, { id: 'vehicles', to: '/vehicles' }],
  sub: (all) => {
    const next = nextTrip(all.upcoming, today());
    if (!next) return all.past.length ? t('frame.trips.subNone') : t('frame.trips.subEmpty');
    const words = stateWords(next);
    return words ? t('frame.trips.sub', { name: next.Name, when: words.toLowerCase() }) : t('frame.trips.subOpen', { name: next.Name });
  },
  intro: (all) => ((route.value.params.tab ?? 'upcoming') === 'upcoming' ? <NextTrip trips={all.upcoming} plans={all.plans} bookings={all.bookings} /> : null),
  tabs: [UPCOMING, PLANS, BOOKINGS, PACKING, PAST],
};

/** A YYYY-MM-DD as midnight here, and as midnight UTC (an all-day event's day). @param {string} d */
const local = (d) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getTime();
const utc = (/** @type {string} */ d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

/**
 * The trip you're on or going on next: how long until it, what's booked and packed, an ID
 * that runs out before you're back, and its days one by one.
 * @param {{ trips: any[], plans: any[], bookings: any[] }} props
 */
function NextTrip({ trips, plans, bookings }) {
  const now = today();
  const trip = nextTrip(trips, now);
  const { start, end } = daysOf(trip ?? {});
  const flights = /** @type {any[]} */ (useQuery('travel.flights').result.value ?? []);
  const ids = /** @type {any[]} */ (useQuery('travel.ids', { by: end ?? '' }).result.value ?? []);
  const last = end ? tripDays(start ?? end, end).at(-1) ?? end : '';
  const next = last ? new Date(+last.slice(0, 4), +last.slice(5, 7) - 1, +last.slice(8, 10) + 1) : null;
  const nextDay = next ? `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}` : '';
  const events = /** @type {any[]} */ (useQuery('trips.events', start && nextDay ? { lo: local(start), hi: local(nextDay), loDay: utc(start), hiDay: utc(nextDay) } : { lo: 0, hi: 0, loDay: 0, hiDay: 0 }).result.value ?? []);
  // Flights read their times in their airports' own clocks: nothing to load for that, the
  // zones come with each flight; the list is warmed for adding one.
  useEffect(() => { if (flights.length) loadAirports().catch(() => {}); }, [flights.length > 0]);
  if (!trip) return null;
  const mine = flights.filter((f) => f.TripID === trip.key);
  const myPlans = plans.filter((p) => p.TripID === trip.key);
  const myBookings = bookings.filter((b) => b.TripID === trip.key && b.Status !== 'Cancelled');
  const words = stateWords(trip);
  /** @type {Map<string, { at: number, icon: string, text: string, link?: string }[]>} */ const byDay = new Map();
  const put = (/** @type {string} */ d, /** @type {{ at: number, icon: string, text: string, link?: string }} */ x) => { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d)?.push(x); };
  for (const f of mine) {
    const leg = t('frame.trips.day.flight', { flight: f.FlightNumber ?? '', from: f.DepCode, to: f.ArrCode, at: clockIn(f.DepartureAt, f.DepZone), lands: clockIn(f.ArrivalAt, f.ArrZone) }).trim();
    put(dayIn(f.DepartureAt, f.DepZone), { at: f.DepartureAt, icon: 'takeoff', text: leg, link: '/flights' });
  }
  for (const b of myBookings) {
    if (b.StartAt != null) put(localDay(b.StartAt), { at: b.StartAt, icon: ICONS[b.ReservationType] ?? 'booking', text: t(`frame.trips.day.start.${b.ReservationType === 'Lodging' || b.ReservationType === 'Car Rental' ? b.ReservationType : 'Other'}`, { name: b.Name, at: clock(b.StartAt) }), link: '/trips/bookings' });
    if (b.EndAt != null && (b.ReservationType === 'Lodging' || b.ReservationType === 'Car Rental')) put(localDay(b.EndAt), { at: b.EndAt, icon: ICONS[b.ReservationType], text: t(`frame.trips.day.end.${b.ReservationType}`, { name: b.Name, at: clock(b.EndAt) }), link: '/trips/bookings' });
  }
  for (const p of myPlans) if (p.StartAt != null) put(localDay(p.StartAt), { at: p.StartAt, icon: 'map', text: t('frame.trips.day.plan', { name: p.Name, at: clock(p.StartAt) }), link: '/trips/plans' });
  for (const e of events) {
    const d = e.allDay ? new Date(e.startsAt).toISOString().slice(0, 10) : localDay(e.startsAt);
    put(d, { at: e.allDay ? 0 : e.startsAt, icon: 'calendar', text: e.allDay ? e.title : t('frame.trips.day.event', { name: e.title, at: clock(e.startsAt) }), link: `/events/item/${encodeURIComponent(e.key)}?at=${e.startsAt}` });
  }
  const days = start && end ? tripDays(start, end) : [];
  const packed = trip.Packed ?? 0;
  const cut = start && end ? daysBetween(start, end) + 1 - days.length : 0;
  return (
    <section class="fr-setcard fr-trips__next" aria-labelledby="fr-trips-next">
      <h2 class="fr-setcard__title fr-trips__title" id="fr-trips-next"><Icon name="luggage" />{t(tripState(trip, now).state === 'on' ? 'frame.trips.onTrip' : 'frame.trips.nextTrip', { name: trip.Name })}</h2>
      <p class="fr-hint">{[whenWords(trip), words].filter(Boolean).join(' · ')}</p>
      <ul class="fr-trips__facts">
        <li><a href={href('/flights')}><Icon name="plane" />{mine.length ? t('frame.trips.nFlights', { n: mine.length }) : t('frame.trips.noFlights')}</a></li>
        <li><a href={href('/trips/bookings')}><Icon name="booking" />{myBookings.length ? t('frame.trips.nBookings', { n: myBookings.length }) : t('frame.trips.noBookings')}</a></li>
        <li><a href={href('/trips/packing')}><Icon name="backpack" />{trip.Packing ? t('frame.trips.packedOf', { n: packed, of: trip.Packing }) : t('frame.trips.noPacking')}</a></li>
        {(trip.Booked != null || trip.EstimatedCost != null) && <li><span><Icon name="dollar" />{trip.EstimatedCost != null ? t('frame.trips.bookedOf', { booked: dollars(trip.Booked ?? 0), of: dollars(trip.EstimatedCost) }) : t('frame.trips.booked', { amount: dollars(trip.Booked) })}</span></li>}
      </ul>
      {ids.length > 0 && (
        <ul class="fr-trips__ids">
          {ids.map((d) => (
            <li key={d.key} class="fr-trips__id">
              <Icon name="id-card" />
              <span>{t(d.expires < (start ?? end ?? '') ? 'frame.trips.idExpired' : 'frame.trips.idRunsOut', { name: d.name ?? d.type, date: day(d.expires) })}</span>
              <a href={href('/documents/ids')}>{t('frame.trips.idOpen')}</a>
            </li>
          ))}
        </ul>
      )}
      {days.length > 0 && (
        <>
          <h3 class="fr-label fr-trips__daysHead">{t('frame.trips.dayByDay')}</h3>
          <ol class="fr-trips__days">
            {days.map((d) => {
              const things = (byDay.get(d) ?? []).sort((a, b) => a.at - b.at);
              return (
                <li key={d} class={`fr-trips__day ${d === now ? 'is-today' : ''}`}>
                  <h4 class="fr-trips__dayname">{weekday(d, now)}</h4>
                  {things.length === 0 && <p class="fr-hint">{t('frame.trips.dayFree')}</p>}
                  {things.length > 0 && (
                    <ul class="fr-trips__things">
                      {things.map((x, i) => <li key={`${x.icon}-${i}`}><Icon name={x.icon} />{x.link ? <a href={href(x.link)}>{x.text}</a> : x.text}</li>)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          {cut ? <p class="fr-hint">{t('frame.trips.longTrip', { n: days.length })}</p> : null}
        </>
      )}
    </section>
  );
}

export function TripsScreen() {
  useWords('trips');
  return <RecordsScreen m={TRIPS} />;
}
