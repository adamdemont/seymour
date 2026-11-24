// The weather line on an event's page (7.2.8; modules/events.md): MET Norway's forecast for
// where the event is, through the relay so the forecast service never sees the device. MET
// Norway's Locationforecast is free and open (CC BY 4.0, commercial use allowed), asks
// for an application that says who it is and for answers kept until they expire, and
// takes coordinates to four decimals at most: the relay sends two (about a kilometer), so
// nearby events share one cached answer and no exact address leaves Seymour.
//
//   GET /api/svc/weather?lat=..&lon=..  →  { updated, series: [{ at, temp, symbol, rain }], credit }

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
    series.push({ at, temp, symbol, rain });
  }
  const updated = Date.parse(data?.properties?.meta?.updated_at);
  return { updated: Number.isFinite(updated) ? updated : null, series, credit: MET_CREDIT };
}

export async function weatherForecast(request, env, ctx, url) {
  const lat = coord(url.searchParams.get('lat'), 90);
  const lon = coord(url.searchParams.get('lon'), 180);
  if (lat === null || lon === null) return answer({ error: 'invalid_request', error_description: 'Send lat and lon as numbers.' }, 400);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/weather?v=1&lat=${lat}&lon=${lon}`);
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
