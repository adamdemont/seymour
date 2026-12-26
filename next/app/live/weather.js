// The forecast, warnings and the nearest station's reading for each saved place, from the National Weather Service (US); past its seven days, and outside the US, MET Norway.
import { addTo, asDay, clock, fromDay } from '../core/dates.js';
import { NoAnswer } from './net.js';
import { long, num, round, str, asIs, when } from './keep.js';

const NWS = 'National Weather Service'; const MET = 'MET Norway'; const HOUR = 36e5; const API = 'https://api.weather.gov';
const f = (c) => (c === null ? null : (c * 9) / 5 + 32); const mph = (k) => (k === null ? null : k * 0.621371); const inch = (mm) => (mm === null ? null : mm / 25.4);
/** "2026-12-25T06:00:00+00:00/P1DT3H" as [start, hours]. */
export function span(t) { const [a, b = ''] = String(t).split('/'); const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(b); const n = m ? Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0) + Number(m[3] ?? 0) / 60 : 1; return [Date.parse(a), Math.max(1, Math.round(n))]; }
/** One grid series, spread over its hours. Amounts (rain, snow, ice) are shared between the hours; the rest repeats. */
export function byHour(series, { share = false, turn = (x) => x } = {}) { const out = new Map(); for (const v of series?.values ?? []) { const [at, n] = span(v.validTime); const x = num(v.value); if (x === null || !Number.isFinite(at)) continue; for (let i = 0; i < n; i++) out.set(at + i * HOUR, turn(share ? x / n : x)); } return out; }
const say = (code) => { const c = String(code ?? '').replace(/_(day|night|polartwilight)$/, ''); const W = { clearsky: 'Clear', fair: 'Mostly clear', partlycloudy: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog' }; if (W[c]) return W[c]; const t = c.replace('andthunder', ''); const how = /^light/.test(t) ? 'Light ' : /^heavy/.test(t) ? 'Heavy ' : ''; const k = t.replace(/^(light|heavy)/, '').replace(/^s?(?=now|leet)/, (m) => m); const K = { rain: 'rain', rainshowers: 'rain showers', snow: 'snow', snowshowers: 'snow showers', sleet: 'sleet', sleetshowers: 'sleet showers' }[k]; if (!K) return null; const x = `${how}${K}${/andthunder/.test(c) ? ' and thunder' : ''}`; return x[0].toUpperCase() + x.slice(1); };
const kindOf = (h) => ((h.IceInches ?? 0) > 0.005 ? 'Freezing rain' : (h.SnowInches ?? 0) > 0.02 ? ((h.TemperatureF ?? 30) > 34 ? 'Mix' : 'Snow') : (h.PrecipitationInches ?? 0) > 0.005 ? 'Rain' : null);

const sky = (c) => (c === null || c === undefined ? null : c < 13 ? 'Clear' : c < 38 ? 'Mostly clear' : c < 63 ? 'Partly cloudy' : c < 88 ? 'Mostly cloudy' : 'Cloudy');
/** Every hour the grid knows, in the units people here use. */
export function hoursOf(grid, words = []) {
  const p = grid?.properties ?? {}; const S = { TemperatureF: byHour(p.temperature, { turn: f }), FeelsLikeF: byHour(p.apparentTemperature, { turn: f }), DewPointF: byHour(p.dewpoint, { turn: f }), HumidityPercent: byHour(p.relativeHumidity), WindSpeedMph: byHour(p.windSpeed, { turn: mph }), WindGustMph: byHour(p.windGust, { turn: mph }), WindDirectionDegrees: byHour(p.windDirection), PrecipitationChancePercent: byHour(p.probabilityOfPrecipitation), PrecipitationInches: byHour(p.quantitativePrecipitation, { share: true, turn: inch }), SnowInches: byHour(p.snowfallAmount, { share: true, turn: inch }), IceInches: byHour(p.iceAccumulation, { share: true, turn: inch }), ThunderChancePercent: byHour(p.probabilityOfThunder), CloudCoverPercent: byHour(p.skyCover), VisibilityMiles: byHour(p.visibility, { turn: (m) => m / 1609.344 }) };
  const D = { TemperatureF: 0, FeelsLikeF: 0, DewPointF: 0, WindSpeedMph: 0, WindGustMph: 0, PrecipitationInches: 3, SnowInches: 2, IceInches: 3, VisibilityMiles: 1 }; const text = new Map(words.map((w) => [when(w.startTime), w])); const out = [];
  for (const at of [...S.TemperatureF.keys()].sort((a, b) => a - b)) { const h = { at }; for (const [k, m] of Object.entries(S)) h[k] = m.has(at) ? round(m.get(at), D[k] ?? 0) : null; const w = text.get(at); h.IsDaytime = w ? !!w.isDaytime : null; h.PrecipitationKind = kindOf(h); h.Conditions = str(w?.shortForecast, 120) ?? h.PrecipitationKind ?? sky(h.CloudCoverPercent); out.push(h); }
  return out;
}
const vals = (l, k) => l.map((h) => h[k]).filter((x) => x !== null && x !== undefined); const top = (l, k) => (vals(l, k).length ? Math.max(...vals(l, k)) : null); const least = (l, k) => (vals(l, k).length ? Math.min(...vals(l, k)) : null); const sum = (l, k, d = 2) => (vals(l, k).length ? round(vals(l, k).reduce((a, b) => a + b, 0), d) : null); const mean = (l, k) => (vals(l, k).length ? Math.round(vals(l, k).reduce((a, b) => a + b, 0) / vals(l, k).length) : null);
/** Whole days out of the hours. The low is the coming night's, the one that decides about pipes and plants. */
export function daysOf(hours, grid, periods = []) {
  const p = grid?.properties ?? {}; const hi = new Map(); const lo = new Map();
  for (const v of p.maxTemperature?.values ?? []) hi.set(asDay(span(v.validTime)[0]), round(f(num(v.value)))); for (const v of p.minTemperature?.values ?? []) lo.set(asDay(span(v.validTime)[0]), round(f(num(v.value))));
  const days = [...new Set(hours.map((h) => asDay(h.at)))]; const out = [];
  for (const day of days) {
    const l = hours.filter((h) => asDay(h.at) === day); if (!l.length) continue; const night = hours.filter((h) => h.at >= fromDay(day, 18) && h.at < fromDay(day, 18) + 14 * HOUR); const awake = l.filter((h) => { const x = new Date(h.at).getHours(); return x >= 7 && x < 21; });
    const HighF = hi.get(day) ?? top(l, 'TemperatureF'); const LowF = lo.get(day) ?? least(night.length ? night : l, 'TemperatureF'); const w = periods.filter((x) => asDay(when(x.startTime)) === day); const main = w.find((x) => x.isDaytime) ?? w[0]; const o = { day, HighF, LowF, FeelsLikeF: HighF >= 80 ? top(awake.length ? awake : l, 'FeelsLikeF') : least(awake.length ? awake : l, 'FeelsLikeF'), PrecipitationChancePercent: top(l, 'PrecipitationChancePercent'), WindSpeedMph: top(l, 'WindSpeedMph'), WindGustMph: top(l, 'WindGustMph'), HumidityPercent: mean(l, 'HumidityPercent'), DewPointF: mean(l, 'DewPointF'), PrecipitationInches: sum(l, 'PrecipitationInches'), SnowInches: sum(l, 'SnowInches', 1), IceInches: sum(l, 'IceInches'), ThunderChancePercent: top(l, 'ThunderChancePercent'), CloudCoverPercent: mean(l, 'CloudCoverPercent'), VisibilityMiles: least(l, 'VisibilityMiles') };
    o.PrecipitationKind = (o.IceInches ?? 0) >= 0.01 ? 'Freezing rain' : (o.SnowInches ?? 0) >= 0.1 ? 'Snow' : (o.PrecipitationInches ?? 0) >= 0.01 ? 'Rain' : null; o.PeriodName = str(main?.name, 60); o.Conditions = str(main?.shortForecast, 190); o.Details = w.length ? long(w.map((x) => `${x.name}: ${x.detailedForecast}`).join('\n'), 1500) : null; if (l.length >= 6 || w.length) out.push(o);
  }
  return out;
}
/** MET Norway's answer (the relay's trimmed form: Celsius, meters a second, millimeters) as hours. */
export function metHours(a) { return (a?.series ?? []).map((x, i, l) => { const n = Math.max(1, Math.round(((l[i + 1]?.at ?? x.at + HOUR) - x.at) / HOUR)); const t = num(x.temp); return { at: x.at, n, TemperatureF: round(f(t)), FeelsLikeF: round(feels(f(t), x.wind === null ? null : x.wind * 2.23694, num(x.humid))), HumidityPercent: round(num(x.humid)), WindSpeedMph: x.wind === null ? null : round(x.wind * 2.23694), WindGustMph: x.gust === null || x.gust === undefined ? null : round(x.gust * 2.23694), WindDirectionDegrees: round(num(x.from)), PrecipitationInches: round(inch(num(x.rain)), 3), Conditions: say(x.symbol) }; }); }
/** What the Weather Service's own formulas say it feels like: wind chill at 50° and under, heat index from 80° up. */
export function feels(t, wind, humid) {
  if (t === null) return null; if (t <= 50 && wind !== null && wind > 3) return 35.74 + 0.6215 * t - 35.75 * wind ** 0.16 + 0.4275 * t * wind ** 0.16;
  if (t >= 80 && humid !== null && humid >= 40) return -42.379 + 2.04901523 * t + 10.14333127 * humid - 0.22475541 * t * humid - 6.83783e-3 * t * t - 5.481717e-2 * humid * humid + 1.22874e-3 * t * t * humid + 8.5282e-4 * t * humid * humid - 1.99e-6 * t * t * humid * humid; return t;
}
const HAZARD = [[/tsunami/i, 'Tsunami'], [/tornado/i, 'Tornado'], [/storm surge/i, 'Storm surge'], [/hurricane|tropical/i, 'Hurricane or tropical storm'], [/thunderstorm/i, 'Thunderstorm'], [/flood|hydrologic/i, 'Flood'], [/blizzard|winter|snow|lake effect/i, 'Winter storm'], [/ice storm|freezing rain|ice /i, 'Ice'], [/freeze|frost/i, 'Frost or freeze'], [/heat/i, 'Heat'], [/cold|wind chill/i, 'Cold'], [/red flag|fire/i, 'Fire weather'], [/air quality|smoke|dust|ashfall|stagnation/i, 'Smoke or air quality'], [/fog/i, 'Fog'], [/surf|rip current|beach|coastal|lakeshore|marine|gale|small craft|seas/i, 'Coastal or surf'], [/wind/i, 'Wind'], [/earthquake/i, 'Earthquake'], [/volcano/i, 'Volcano']];
export const hazardOf = (e) => HAZARD.find(([r]) => r.test(e))?.[1] ?? 'Other';
export const levelOf = (e, x = '') => (/emergency/i.test(e) || /EMERGENCY (?:FOR|IS)/.test(x) ? 'Emergency' : /warning/i.test(e) ? 'Warning' : /watch/i.test(e) ? 'Watch' : /statement|outlook|message/i.test(e) ? 'Statement' : 'Advisory');
const one = (list, v, other = 'Unknown') => (list.includes(v) ? v : other);

const has = (x) => x !== null && x !== undefined; const spot = (p) => `${round(p.Latitude, 2)},${round(p.Longitude, 2)}`;
const lately = (p, now) => !p.UntilDate || p.UntilDate >= asDay(now); const WATCHED = ['Childhood', 'Wish'];
/** Places the weather is kept for: near-duplicates share one. */
export const spots = (s) => s.where('SavedPlaces', (p) => has(p.Latitude) && has(p.Longitude) && !WATCHED.includes(p.PlaceType) && lately(p, clock.now())).sort((a, b) => Number(!!b.IsDefault) - Number(!!a.IsDefault) || (a.SortOrder ?? 99) - (b.SortOrder ?? 99)).slice(0, 8);

/** What each source said 1, 3 and 7 days ahead, kept once (the day's first answer) so it can be checked against the real day later. */
function guesses(s, p, w, now) {
  const t = asDay(now); for (const n of [1, 3, 7]) { const day = addTo(t, n, 'days'); for (const [id, prov] of [['nws', NWS], ['met', MET]]) { const f = s.byKey('WeatherForecasts', `${id}:${p.Key}:d:${day}`); if (!f || !has(f.HighF) || !has(f.LowF) || s.where('ForecastChecks', { SavedPlaceID: p.ID, Provider: prov, TargetDate: day, DaysAhead: n }, { trashed: true }).length) continue; w.put('ForecastChecks', `check:${id}:${p.Key}:${day}:${n}`, { SavedPlaceID: p.ID, Provider: prov, TargetDate: day, DaysAhead: n, SavedAt: now, HighF: f.HighF, LowF: f.LowF, RainChancePercent: f.PrecipitationChancePercent, RainInches: f.PrecipitationInches, SnowInches: f.SnowInches, Conditions: f.Conditions }); } }
  const old = addTo(t, -400, 'days'); w.sweep('ForecastChecks', (c) => c.Key.startsWith('check:') && c.TargetDate < old);
}

export const forecast = {
  id: 'forecast', service: 'nws', name: 'Forecast', every: 60, tools: ['I05/now', 'I05/forecast', 'I05/wear', 'I05/best-hour', 'I05/move-plans', 'I05/drive', 'I05/trip-weather', 'I05/school', 'I05/wall', 'I05/score', 'F03/best-window', 'J04/frost', 'C02/light'],
  needs: (s) => spots(s).map((p) => ({ key: p.Key, row: p, label: p.Name })), missing: (s) => (s.all('SavedPlaces').length ? null : 'Save the town you live in, and the forecast fills in by itself.'),
  async get(net, { row: p, label }) {
    const at = spot(p); const out = { us: true }; const about = `The forecast near ${label}`;
    try { out.point = (await net.json('nws', about, `${API}/points/${at}`)).properties; } catch (e) { if (e.kind !== 'none') throw e; out.us = false; }
    if (out.us) { const g = `${API}/gridpoints/${out.point.gridId}/${out.point.gridX},${out.point.gridY}`; out.grid = await net.json('nws', about, g); [out.hourly, out.days] = await Promise.all([net.json('nws', about, `${g}/forecast/hourly`), net.json('nws', about, `${g}/forecast`)].map((x) => x.catch(() => null))); }
    out.met = await net.relay('met-norway', `The later days near ${label}`, `/api/svc/weather?lat=${round(p.Latitude, 2)}&lon=${round(p.Longitude, 2)}`).catch((e) => { if (!out.us) throw e; return null; });
    if (!out.us && !out.met?.series?.length) throw new NoAnswer('none', 'No forecast covers that spot.'); return out;
  },
  keep(s, { row: p }, a, w) {
    const now = clock.now(); const mine = new Set(); const put = (key, set) => { mine.add(key); w.put('WeatherForecasts', key, { SavedPlaceID: p.ID, ...set }); }; let last = null;
    if (a.us) {
      const q = a.point; w.fill('SavedPlaces', p, { TimeZone: str(q.timeZone, 60), ForecastOffice: `${q.gridId} ${q.gridX},${q.gridY}`, ForecastZoneCode: asIs(String(q.forecastZone ?? '').split('/').pop(), 12) });
      const at = when(a.grid.properties.updateTime) ?? now; const hours = hoursOf(a.grid, a.hourly?.properties?.periods).filter((h) => h.at > now - 2 * HOUR); const days = daysOf(hoursOf(a.grid, a.hourly?.properties?.periods), a.grid, a.days?.properties?.periods).filter((d) => d.day >= asDay(now));
      for (const { at: t, ...h } of hours) put(`nws:${p.Key}:h:${t}`, { ForecastFor: t, PeriodType: 'Hour', Provider: NWS, ...h }); for (const { day, ...d } of days) { put(`nws:${p.Key}:d:${day}`, { ForecastFor: fromDay(day, 12), PeriodType: 'Day', Provider: NWS, IssuedAt: at, ...d }); last = day; }
    }
    if (a.met) {
      const all = metHours(a.met); const by = new Map(); for (const h of all) { const d = asDay(h.at); if (!by.has(d)) by.set(d, []); by.get(d).push(h); } const at = a.met.updated ?? now;
      for (const [day, l] of by) { if (day < asDay(now) || l.length < 3) continue; const noon = l.reduce((x, h) => (Math.abs(new Date(h.at).getHours() - 13) < Math.abs(new Date(x.at).getHours() - 13) ? h : x)); const night = all.filter((h) => h.at >= fromDay(day, 18) && h.at < fromDay(day, 18) + 14 * HOUR); const HighF = top(l, 'TemperatureF'); put(`met:${p.Key}:d:${day}`, { ForecastFor: fromDay(day, 12), PeriodType: 'Day', Provider: MET, IssuedAt: at, HighF, LowF: least(night.length ? night : l, 'TemperatureF'), FeelsLikeF: HighF >= 80 ? top(l, 'FeelsLikeF') : least(l, 'FeelsLikeF'), PrecipitationInches: sum(l, 'PrecipitationInches'), WindSpeedMph: top(l, 'WindSpeedMph'), WindGustMph: top(l, 'WindGustMph'), HumidityPercent: mean(l, 'HumidityPercent'), Conditions: noon.Conditions, PeriodName: null }); }
      if (!a.us) for (const { at: t, n, ...h } of all) if (n === 1 && t > now - 2 * HOUR) put(`met:${p.Key}:h:${t}`, { ForecastFor: t, PeriodType: 'Hour', Provider: MET, ...h });
    }
    w.sweep('WeatherForecasts', (r) => r.SavedPlaceID === p.ID && r.Provider !== 'My guess' && r.Provider !== 'National Hurricane Center', mine); if (p.ID === spots(s)[0]?.ID) guesses(s, p, w, now); return last;
  },
};
export const warnings = {
  id: 'warnings', service: 'nws', name: 'Warnings', every: 10, tools: ['I05/warnings', 'I05/now', 'I05/storm'],
  needs: (s) => spots(s).filter((p) => p.AlertsOn).map((p) => ({ key: p.Key, row: p, label: p.Name })), missing: forecast.missing,
  async get(net, { row: p, label }) { try { return await net.json('nws', `Warnings near ${label}`, `${API}/alerts/active?point=${spot(p)}`); } catch (e) { if (e.kind === 'none') return { features: [] }; throw e; } },
  keep(s, { row: p }, a, w) {
    const here = new Set(); const l = (a.features ?? []).map((x) => x.properties ?? {}).filter((x) => x.event && x.status !== 'Test' && x.status !== 'Exercise' && x.messageType !== 'Cancel');
    for (const x of l) {
      const key = `nws:${String(x.id ?? x.event).slice(0, 150)}`; const level = levelOf(x.event, `${x.headline ?? ''} ${x.description ?? ''}`); const hazard = hazardOf(x.event); const old = (x.references ?? []).map((q) => s.byKey('WeatherAlerts', `nws:${String(q.identifier ?? '').slice(0, 150)}`)).find(Boolean);
      const row = w.put('WeatherAlerts', key, { ExternalID: String(x.id ?? key), Event: str(x.event, 120), Severity: one(['Minor', 'Moderate', 'Severe', 'Extreme'], x.severity), Urgency: one(['Immediate', 'Expected', 'Future', 'Past'], x.urgency), Certainty: one(['Observed', 'Likely', 'Possible', 'Unlikely'], x.certainty), Headline: str(x.headline, 400), Description: long(x.description, 6000), Instructions: long(x.instruction, 3000), AreaDescription: str(x.areaDesc, 600), EffectiveAt: when(x.effective), OnsetAt: when(x.onset), EndsAt: when(x.ends), ExpiresAt: when(x.expires), SenderName: str(x.senderName, 120), HazardType: hazard, AlertLevel: level, Status: 'Active', ReplacesAlertID: old?.ID ?? null });
      const place = `${key}:${p.Key}`; here.add(place); const gone = old && s.byKey('WeatherAlertPlaces', `${old.Key}:${p.Key}`); w.put('WeatherAlertPlaces', place, { WeatherAlertID: row.ID, SavedPlaceID: p.ID, HazardType: hazard, AlertLevel: level, IsHome: p.IsDefault ? 1 : 0 }, { first: { ShownAt: clock.now(), ...(gone?.DismissedAt && gone.AlertLevel === level ? { DismissedAt: gone.DismissedAt } : {}), ...(gone?.SeenAt ? { SeenAt: gone.SeenAt } : {}) } });
    }
    // A warning that is over stays two weeks, marked as ended, then goes.
    for (const x of s.where('WeatherAlertPlaces', (q) => q.SavedPlaceID === p.ID && q.Key.startsWith('nws:') && !here.has(q.Key))) { const al = s.get('WeatherAlerts', x.WeatherAlertID); if (!al) continue; if (al.Status === 'Active') w.put('WeatherAlerts', al.Key, { Status: 'Ended', EndsAt: Math.min(al.EndsAt ?? Infinity, clock.now()) }); else if ((al.EndsAt ?? al.ExpiresAt ?? 0) < clock.now() - 14 * 864e5) { w.sweep('WeatherAlertPlaces', (q) => q.WeatherAlertID === al.ID); w.sweep('WeatherAlerts', (q) => q.ID === al.ID); } }
    return l.length;
  },
};
export const station = {
  id: 'station', service: 'nws', name: 'Nearest station', every: 60, tools: ['I05/now', 'I05/station'], needs: (s) => spots(s).filter((p) => p.ForecastOffice).slice(0, 3).map((p) => ({ key: p.Key, row: p, label: p.Name })),
  async get(net, { row: p, label }) {
    const [o, g] = String(p.ForecastOffice).split(' '); const l = (await net.json('nws', `Weather stations near ${label}`, `${API}/gridpoints/${o}/${g}/stations`)).features ?? [];
    for (const x of l.slice(0, 3)) { const id = x.properties?.stationIdentifier; if (!id) continue; try { const r = await net.json('nws', `The latest reading at ${x.properties.name}`, `${API}/stations/${id}/observations/latest`); if (num(r.properties?.temperature?.value) !== null) return { x, r: r.properties }; } catch (e) { if (e.kind !== 'none') throw e; } } throw new NoAnswer('none', 'No station near there is reporting.');
  },
  keep(s, { row: p }, { x, r }, w) {
    const id = x.properties.stationIdentifier; const at = when(r.timestamp); const v = (k) => num(r[k]?.value); const st = w.put('WeatherStations', `nws:${id}:${p.Key}`, { StationCode: id, Name: str(x.properties.name, 120), Provider: NWS, Latitude: x.geometry?.coordinates?.[1] ?? null, Longitude: x.geometry?.coordinates?.[0] ?? null, ElevationFeet: round((num(x.properties.elevation?.value) ?? NaN) * 3.28084) || null, SavedPlaceID: p.ID, LastReadingAt: at, Status: 'Working' });
    const t = f(v('temperature')); w.put('WeatherObservations', `nws:${id}:${p.Key}:${at}`, { WeatherStationID: st.ID, ObservedAt: at, TemperatureF: round(t, 1), FeelsLikeF: round(f(v('windChill') ?? v('heatIndex')) ?? t, 1), HumidityPercent: round(v('relativeHumidity')), DewPointF: round(f(v('dewpoint')), 1), WindSpeedMph: round(mph(v('windSpeed')), 1), WindGustMph: round(mph(v('windGust')), 1), WindDirectionDegrees: round(v('windDirection')), PressureInHg: v('barometricPressure') === null ? null : round(v('barometricPressure') / 3386.389, 2), VisibilityMiles: v('visibility') === null ? null : round(v('visibility') / 1609.344, 1), Conditions: str(r.textDescription, 120) });
    w.sweep('WeatherObservations', (q) => q.Key.startsWith('nws:') && q.ObservedAt < clock.now() - 14 * 864e5); return 1;
  },
};
