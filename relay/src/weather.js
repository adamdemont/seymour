// The weather line on an event's page (7.2.8; modules/events.md): MET Norway's forecast for
// where the event is, through the relay so the forecast service never sees the device. MET
// Norway's Locationforecast is free and open (CC BY 4.0, commercial use allowed), asks
// for an application that says who it is and for answers kept until they expire, and
// takes coordinates to four decimals at most: the relay sends two (about a kilometer), so
// nearby events share one cached answer and no exact address leaves Seymour.
//
//   GET /api/svc/weather?lat=..&lon=..  →  { updated, series: [{ at, temp, symbol, rain, wind, gust, from, humid }], credit }
//   GET /api/svc/weather/alerts?lat=..&lon=..  →  { alerts: [{ id, event, severity, ... }], credit } (US only)

import { USER_AGENT } from './fetcher.js';

export const WEATHER = { api: 'https://api.met.no/weatherapi/locationforecast/2.0/compact', minSeconds: 30 * 60, maxSeconds: 6 * 3600, timeoutMs: 10_000 };
export const MET_CREDIT = 'MET Norway (CC BY 4.0)';

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});

/** A coordinate to two decimals, or null when it isn't one. @param {string | null} s @param {number} max */
function coord(s, max) {
  const n = Number(s);
  return s !== null && s.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 : null;
}

/** MET Norway's answer, cut to what the line shows: each time's temperature, sky and rain. @param {any} data */
export function trimmedForecast(data) {
  const series = [];
  for (const s of Array.isArray(data?.properties?.timeseries) ? data.properties.timeseries : []) {
    const at = Date.parse(s?.time);
    const temp = s?.data?.instant?.details?.air_temperature;
    if (!Number.isFinite(at) || typeof temp !== 'number') continue;
    const next = s.data.next_1_hours ?? s.data.next_6_hours ?? s.data.next_12_hours ?? null;
    const symbol = typeof next?.summary?.symbol_code === 'string' ? next.summary.symbol_code.slice(0, 40) : null;
    const rain = typeof next?.details?.precipitation_amount === 'number' ? next.details.precipitation_amount : null;
    const d = s.data.instant.details;
    const num = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    // The Weather section's page (December 11) shows wind and humidity too; the event line ignores them.
    series.push({ at, temp, symbol, rain, wind: num(d.wind_speed), gust: num(d.wind_speed_of_gust), from: num(d.wind_from_direction), humid: num(d.relative_humidity) });
  }
  const updated = Date.parse(data?.properties?.meta?.updated_at);
  return { updated: Number.isFinite(updated) ? updated : null, series, credit: MET_CREDIT };
}

export async function weatherForecast(request, env, ctx, url) {
  const lat = coord(url.searchParams.get('lat'), 90);
  const lon = coord(url.searchParams.get('lon'), 180);
  if (lat === null || lon === null) return answer({ error: 'invalid_request', error_description: 'Send lat and lon as numbers.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/weather?v=2&lat=${lat}&lon=${lon}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(`${WEATHER.api}?lat=${lat}&lon=${lon}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(WEATHER.timeoutMs),
    });
  } catch { return answer({ error: 'unavailable', error_description: "MET Norway's forecast didn't answer." }, 502); }
  if (!r.ok) { r.body?.cancel(); return answer({ error: 'unavailable', error_description: `MET Norway's forecast answered ${r.status}.` }, 502); }
  const body = trimmedForecast(await r.json().catch(() => null));
  // Kept until MET Norway says the forecast expires: at least half an hour, at most six.
  const expires = Date.parse(r.headers.get('expires') ?? '');
  const seconds = Math.min(WEATHER.maxSeconds, Math.max(WEATHER.minSeconds, Number.isFinite(expires) ? Math.round((expires - Date.now()) / 1000) : 0));
  if (cache && body.series.length) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${seconds}`)));
  return answer(body);
}

// Warnings for a place in the United States (the Weather section, December 11): the National
// Weather Service's active alerts for a point. Its data is open and free for any purpose; it
// asks for a User-Agent that names the application. Coordinates go to two decimals, the
// answer is kept five minutes, and outside the US it answers no alerts.
export const ALERTS = { api: 'https://api.weather.gov/alerts/active', seconds: 300, keep: 12, timeoutMs: 10_000 };
export const NWS_CREDIT = 'US National Weather Service';
const SEVERITY = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];

/** The alerts as Weather shows them, worst first. @param {any} data */
export function trimmedAlerts(data) {
  const str = (/** @type {unknown} */ v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const when = (/** @type {unknown} */ v) => { const n = Date.parse(String(v ?? '')); return Number.isFinite(n) ? n : null; };
  const alerts = [];
  const seen = new Set();
  for (const f of Array.isArray(data?.features) ? data.features : []) {
    const p = f?.properties ?? {};
    const event = str(p.event, 120);
    if (!event || p.status === 'Test' || p.messageType === 'Cancel') continue;
    const id = str(p.id, 200) ?? str(f.id, 200) ?? event;
    if (seen.has(id)) continue;
    seen.add(id);
    alerts.push({
      id, event, severity: SEVERITY.includes(p.severity) ? p.severity : 'Unknown', urgency: str(p.urgency, 20),
      headline: str(p.headline, 400), description: str(p.description, 4000), instruction: str(p.instruction, 2000),
      area: str(p.areaDesc, 400), sender: str(p.senderName, 120),
      onset: when(p.onset ?? p.effective), ends: when(p.ends ?? p.expires),
    });
  }
  alerts.sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || (a.onset ?? 0) - (b.onset ?? 0));
  return { alerts: alerts.slice(0, ALERTS.keep), credit: NWS_CREDIT };
}

export async function weatherAlerts(request, env, ctx, url) {
  const lat = coord(url.searchParams.get('lat'), 90);
  const lon = coord(url.searchParams.get('lon'), 180);
  if (lat === null || lon === null) return answer({ error: 'invalid_request', error_description: 'Send lat and lon as numbers.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/weather/alerts?v=1&lat=${lat}&lon=${lon}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let r;
  try {
    r = await fetch(`${ALERTS.api}?point=${lat},${lon}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/geo+json' },
      signal: AbortSignal.timeout(ALERTS.timeoutMs),
    });
  } catch { return answer({ error: 'unavailable', error_description: "The National Weather Service didn't answer." }, 502); }
  // A point outside its area is a 400 from the Weather Service: no alerts, not a failure.
  if (r.status === 400 || r.status === 404) { r.body?.cancel(); return answer({ alerts: [], credit: NWS_CREDIT }); }
  if (!r.ok) { r.body?.cancel(); return answer({ error: 'unavailable', error_description: `The National Weather Service answered ${r.status}.` }, 502); }
  const body = trimmedAlerts(await r.json().catch(() => null));
  if (cache) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${ALERTS.seconds}`)));
  return answer(body);
}
