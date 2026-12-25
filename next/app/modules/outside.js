// Geography's folded pages: one place, one question at a time. Not a module.
import { home, stateOfPlace, miles, placeField, pointOf, daylight, moon, low, cap, d, by, say, links } from './nature.js';
import { addTo, asDay, clock, daysBetween, nice, niceTime, today } from '../core/dates.js';
import * as L from './nature-land.js';
import * as W from './nature-water.js';

/* ---------- the ground at one place ---------- */
const homeAt = (s, place) => { const p = s.get('SavedPlaces', place) ?? home(s); return s.where('Homes', (h) => h.PlaceKey && h.PlaceKey === p?.PlaceKey)[0] ?? null; };
export const GROUND = { Rock: L.ground, Soil: L.soil, 'Radon and slides': (v, c) => { const h = homeAt(c.store, v.place); return L.risk({ home: h?.ID ?? null, place: v.place }, c); }, 'Where rain goes': W.watershed, 'Drought and flood': W.drought, Maps: L.maps };
export const groundFields = [placeField(), { key: 'what', label: 'Show', type: 'select', options: Object.keys(GROUND), default: 'Rock', buttons: true }];
export const ground = (v, c) => (GROUND[v.what] ?? L.ground)(v, c);

/* ---------- the water right now ---------- */
export const waters = ({ store: s }) => { const w = s.all('WaterPlaces'); const level = (x) => W.latest(s, x, 'Water level'); return [
  ...w.filter((x) => !['Boat ramp or launch', 'Waterfall', 'Reservoir'].includes(x.WaterType) && x.SwimmingAllowed !== 'Not allowed' && !x.IsSpotPrivate).map((x) => ({ value: `swim:${x.ID}`, label: `Swim: ${x.Name}` })),
  ...s.where('WaterRanges', { Measure: 'River flow' }).map((g) => ({ value: `river:${g.ID}`, label: `River: ${g.Name}` })),
  ...w.filter((x) => !x.IsSpotPrivate && !s.where('WaterRanges', { WaterPlaceID: x.ID, Measure: 'River flow' }).length && W.latest(s, x, 'River flow')).map((x) => ({ value: `flow:${x.ID}`, label: `River: ${x.Name}` })),
  ...w.filter((x) => ['Reservoir', 'Lake'].includes(x.WaterType) && level(x)).map((x) => ({ value: `lake:${x.ID}`, label: `Lake level and ramps: ${x.Name}` })),
  ...w.filter((x) => ['Lake beach', 'Ocean beach', 'Surf break', 'Bay or sound'].includes(x.WaterType) && W.latest(s, x, 'Wave height')).map((x) => ({ value: `waves:${x.ID}`, label: `Waves and wind: ${x.Name}` })),
  { value: 'watch', label: 'Everything I am watching' }]; };
export const firstWater = (c) => { const l = waters(c); const w = c.store.byKey('WaterPlaces', 'j-wp-headlands'); return l.find((x) => x.value === `swim:${w?.ID}`)?.value ?? l[0].value; };
export function waterNow(v, c) {
  const [kind, id0] = String(v.water ?? 'watch').split(':'); const id = Number(id0); if (kind === 'swim') return W.swim({ water: id }, c); if (kind === 'lake') return W.lakes({ lake: id }, c); if (kind === 'waves') return W.surf({ water: id }, c); if (kind === 'flow') return W.rivers({ water: id }, c);
  if (kind === 'river') { const g = c.store.get('WaterRanges', id); const r = W.rivers({ range: id }, c); return g ? { ...r, save: { label: g.IsAlertOn ? 'Stop watching this one' : 'Tell me when it is in range', rows: [{ table: 'WaterRanges', id: g.ID, set: { IsAlertOn: g.IsAlertOn ? 0 : 1 } }] } } : r; }
  return W.waterAlerts({}, c);
}

/* ---------- what to see this month ---------- */
export const monthSee = (v, c) => (v.what === 'Whales, turtles and fish runs' ? W.marine(v, c) : W.falls(v, c));

/* ---------- before you go ---------- */
const HABIT = { Cave: 'Cave', 'Tide pooling': 'Tide pool', Climb: 'Climbing wall', 'Beach day': 'Beach', Hike: 'Trail', Walk: 'Trail' };
export const abouts = (c) => { const s = c.store; return [...s.where('Outings', (o) => o.Status === 'Planned' && (!o.OutingDate || o.OutingDate >= today())).sort(by((o) => o.OutingDate ?? '9999')).map((o) => ({ value: `trip:${o.ID}`, label: `Trip: ${o.Name}` })), ...L.conditionSpots(c).filter(Boolean).map((n) => ({ value: `place:${n}`, label: `What it was like: ${n}` })), ...L.habitKinds(c).map((k) => ({ value: `kind:${k}`, label: `Good manners: ${k}` }))]; };
export function beforeGo(v, c) {
  const x = String(v.about ?? ''); const k = x.slice(0, x.indexOf(':')); const id = x.slice(x.indexOf(':') + 1); if (k === 'place') return L.conditions({ spot: id }, c); if (k === 'kind') return L.habits({ kind: id }, c); if (k !== 'trip') return say('Plan a trip first, and its alerts show here.');
  const o = c.store.get('Outings', Number(id)); const r = L.alerts({ outing: Number(id) }, c); const kinds = L.habitKinds(c); const hk = kinds.find((q) => q === HABIT[o?.OutingType]); const h = hk ? c.store.where('PlaceHabits', { PlaceKind: hk }).sort(by((q) => q.SortOrder)).slice(0, 2) : []; return { ...r, steps: [...(r.steps ?? []), ...h.map((q) => q.HabitText)] };
}

/* ---------- read the land ---------- */
const ROADS = ['The road trip', 'The lake drive', 'A trail'];
export const lands = (c) => [...ROADS.map((r) => ({ value: `on:${r}`, label: `Rocks along ${r === 'A trail' ? 'a trail' : r.replace('The', 'the')}` })), ...L.landformTypes(c).map((t) => ({ value: `type:${t}`, label: `How it formed: ${t}` }))];
export const readLand = (v, c) => { const [k, x] = String(v.about ?? 'on:The road trip').split(':'); return k === 'type' ? L.landform({ type: x }, c) : L.roadRocks({ on: x }, c); };

/* ---------- miles and lists ---------- */
export const counts = ({ store: s }) => ['On foot', 'On the water', 'Everything', ...s.where('Lists', (l) => l.ListType === 'Bucket list' && s.where('ListItems', { ListID: l.ID }).some((i) => i.EntityType === 'Landforms' || i.EntityType === 'Establishments')).map((l) => ({ value: `list:${l.ID}`, label: l.Name }))];
export const tallyUp = (v, c) => (String(v.kind).startsWith('list:') ? L.bagList({ list: Number(String(v.kind).slice(5)) }, c) : L.totals(v, c));

/* ---------- outside today: one answer, then the few things behind it ---------- */
export function outsideToday(v, { store: s, today: now }) {
  const h = home(s); const at = pointOf(s, h); const down = at ? daylight(now, at)?.down : null; const late = !v.day && (down ? clock.now() > down : new Date(clock.now()).getHours() >= 18); const day = v.day || (late ? addTo(now, 1, 'days') : now); const f = L.forecast(s, day); const sun = at ? daylight(day, at) : null; const n = s.where('LocalNotices', (x) => !['Done', 'Dismissed'].includes(x.Status) && x.StartsAt && asDay(x.StartsAt) <= day && (!x.EndsAt || asDay(x.EndsAt) >= day) && ['Algae bloom', 'Swim advisory', 'Beach closed', 'Fire limits', 'High water', 'Trail damage', 'Closure'].includes(x.NoticeType) && (!/^state:/.test(x.PlaceKey ?? '') || x.PlaceKey === `state:US-${stateOfPlace(s, h)}`));
  const wa = s.where('WeatherAlertPlaces', (a) => a.IsHome && !a.DismissedAt).filter(() => daysBetween(now, day) <= 2); const wet = f && Number(f.PrecipitationChancePercent ?? 0) >= 60; const cold = f && f.HighF <= 20; const hot = f && f.HighF >= 95; const windy = (f?.WindSpeedMph ?? 0) >= 25; const snow = /snow|ice|sleet/i.test(f?.Conditions ?? '');
  const next = s.where('Outings', (o) => o.Status === 'Planned' && o.OutingDate >= day).sort(by((o) => o.OutingDate))[0]; const done = s.where('Outings', (o) => o.Status === 'Done' && o.TrailID).map((o) => o.TrailID); const near = (x) => { const e = s.get('Establishments', x.EstablishmentID); const m = e?.Latitude ? miles(at, { lat: e.Latitude, lng: e.Longitude }) : null; return m !== null && m <= 30; }; const t = s.all('Trails').filter((x) => near(x) && x.LengthMiles && x.LengthMiles <= 4 && !s.where('LocalNotices', (q) => q.TrailID === x.ID && !['Done', 'Dismissed'].includes(q.Status)).length).sort((a, b) => Number(done.includes(b.ID)) - Number(done.includes(a.ID)) || a.LengthMiles - b.LengthMiles)[0];
  const rg = s.where('WaterRanges', (g) => g.Measure === 'River flow' && g.IsAlertOn); const rivers = rg.map((g) => ({ g, r: W.rivers({ range: g.ID }, { store: s, today: now }) })); const m = moon(new Date(`${day}T21:00:00`).getTime()); const clear = f && /clear|partly|sunny/i.test(f.Conditions ?? '');
  const why = hot ? 'heat' : cold ? 'cold' : windy ? 'wind' : wet ? low(f.Conditions) : null; const when = day === now ? 'today' : late ? 'tomorrow' : nice(day, { weekday: true, short: true });
  if (!f && !next && !t) return say('Save your home and a trail or two, and this page says what is good outside.', { steps: ['Start with one walk you already know. Add it on the Trails tab.', 'Add your home under Places for daylight, stars and weather.'], links: links({ label: 'Find a national park', url: 'https://www.nps.gov/findapark/index.htm' }, { label: 'Public land trips and permits', url: 'https://www.recreation.gov' }) });
  return { warn: n[0] && n[0].NoticeType !== 'Closure' ? `${n[0].Title}. ${n[0].WhatToDoText ?? ''}`.trim() : null,
    headline: !f ? `No forecast saved for ${when}.` : why ? `Better indoors ${when}: ${why}.` : `Fine for a walk ${when}${sun?.down ? `, before ${niceTime(sun.down)}` : ''}${snow ? '. Wear grip on your boots' : f.HighF < 40 ? '. Dress warm' : ''}.`,
    lines: [...(late ? [{ label: 'It is dark now', value: 'This is for tomorrow', note: 'Going out tonight? Take a light, and tell someone where.' }] : []), ...(f ? [{ label: 'Weather', value: `${f.HighF}° and ${f.LowF}°`, note: f.Conditions ?? '' }] : []), ...(sun?.up ? [{ label: 'Daylight', value: `${niceTime(sun.up)} to ${niceTime(sun.down)}` }] : []), ...(t ? [{ label: 'A short walk you know', value: t.Name, note: [`${t.LengthMiles} miles`, low(t.Difficulty ?? ''), t.IsWheelchairFriendly ? 'marked good for wheels, so call and check' : ''].filter(Boolean).join(', ') }] : []), ...rivers.slice(0, 2).map(({ g, r }) => ({ label: 'Water you watch', value: s.get('WaterPlaces', g.WaterPlaceID)?.IsSpotPrivate ? 'A private spot' : g.Name, note: cap(String(r.headline).split(': ').at(-1)) })), { label: 'Stars', value: m.lit > 0.6 ? 'A bright moon' : clear ? 'Worth a look' : 'Clouds likely', note: `${m.name}, ${Math.round(m.lit * 100)}% lit` }, ...(next ? [{ label: 'Your next trip', value: next.Name, note: next.OutingDate === day ? 'Today' : d(next.OutingDate) }] : []), ...n.filter((x, i) => i || x.NoticeType === 'Closure').slice(0, 2).map((x) => ({ label: 'Also', value: x.Title }))],
    steps: [next && daysBetween(now, next.OutingDate) <= 7 ? `Leave a trip plan for ${next.Name}.` : null, wa.length ? 'There is a weather warning for home. Read it under Weather first.' : null].filter(Boolean) };
}
