// Recalls (modules redesign, December 16): safety recalls for your vehicles and the things you
// own, from two free US government services with no key: NHTSA (vehicles, by make, model and
// year) and CPSC (consumer products, through SaferProducts.gov). Both are public domain.
// Neither sees the person: only the relay asks, and a question carries only a make, model and
// year, or a brand name, never a serial number, a VIN or anything else about the person.
// Answers are cut to what Seymour shows and held in the edge cache, so many devices asking
// about the same car or brand cost NHTSA and CPSC one request a day.
//
//   /api/svc/recalls/vehicle?make=&model=&year=   NHTSA recalls for one vehicle
//   /api/svc/recalls/products?brand=               CPSC recalls naming a brand (the last 15 years)
//   /api/svc/recalls/recent                        CPSC recalls from the last 14 days

import { USER_AGENT } from './fetcher.js';

export const RECALLS = {
  nhtsa: 'https://api.nhtsa.gov/recalls/recallsByVehicle',
  cpsc: 'https://www.saferproducts.gov/RestWebServices/Recall',
  timeoutMs: 12_000,
  maxResults: 60,
  years: 15,
  recentDays: 14,
};
const CACHE = { vehicle: 86_400, products: 86_400, recent: 21_600 };

const answer = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
});
const refuse = (status, error, why) => answer({ error, error_description: why }, status);

/** @param {unknown} v */
const str = (v, max = 500) => (typeof v === 'string' && v.replace(/\s+/g, ' ').trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);
/** @param {unknown} v */
const https = (v) => (typeof v === 'string' && /^https:\/\/[^\s"<>]{1,490}$/.test(v) ? v : null);
/** @param {unknown} v */
const yes = (v) => v === true || v === 'true' || v === 'Y';

/** Which question a path asks, or null. @param {string} pathname */
export const recallsRoute = (pathname) => {
  const m = /^\/api\/svc\/recalls\/(vehicle|products|recent)$/.exec(pathname);
  return m ? m[1] : null;
};

/**
 * NHTSA's report date as YYYY-MM-DD. NHTSA writes DD/MM/YYYY; a day part over 12 that can only
 * be a month-first date is read that way, and anything else unreadable stays empty.
 * @param {unknown} v
 */
export function nhtsaDate(v) {
  if (typeof v !== 'string') return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());
  if (!m) return null;
  let [d, mo] = [Number(m[1]), Number(m[2])];
  if (mo > 12 && d <= 12) [d, mo] = [mo, d];
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
  return `${m[3]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** NHTSA's answer for one vehicle, trimmed and newest first. @param {any} data */
export function trimVehicle(data) {
  const all = Array.isArray(data?.results) ? data.results : Array.isArray(data?.Results) ? data.Results : [];
  const seen = new Set();
  const out = [];
  for (const r of all) {
    const campaign = typeof r?.NHTSACampaignNumber === 'string' && /^[0-9A-Z]{6,14}$/.test(r.NHTSACampaignNumber.trim()) ? r.NHTSACampaignNumber.trim() : null;
    if (!campaign || seen.has(campaign)) continue;
    seen.add(campaign);
    out.push({
      campaign, date: nhtsaDate(r.ReportReceivedDate), component: str(r.Component, 200), summary: str(r.Summary, 1500),
      consequence: str(r.Consequence, 1000), remedy: str(r.Remedy, 1000), parkIt: yes(r.parkIt), parkOutside: yes(r.parkOutSide ?? r.parkOutside),
      url: `https://www.nhtsa.gov/recalls?nhtsaId=${encodeURIComponent(campaign)}`,
    });
  }
  return out.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).slice(0, RECALLS.maxResults);
}

/** Names from a CPSC list of { Name }. @param {unknown} list @param {number} n */
const names = (list, n = 10) => (Array.isArray(list) ? list : []).map((x) => str(x?.Name, 120)).filter(Boolean).slice(0, n);

/** One CPSC recall, trimmed. @param {any} r */
export function trimProduct(r) {
  const id = Number.isInteger(r?.RecallID) ? r.RecallID : Number.isInteger(Number(r?.RecallID)) && r?.RecallID !== '' && r?.RecallID != null ? Number(r.RecallID) : null;
  const date = typeof r?.RecallDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.RecallDate) ? r.RecallDate.slice(0, 10) : null;
  const url = https(r?.URL);
  return {
    id, number: str(r?.RecallNumber, 20), date, title: str(r?.Title, 300), description: str(r?.Description, 1500),
    url: url && /^https:\/\/(www\.)?cpsc\.gov\//.test(url) ? url : null,
    products: (Array.isArray(r?.Products) ? r.Products : []).slice(0, 10).map((/** @type {any} */ p) => ({ name: str(p?.Name, 200), model: str(p?.Model, 300), units: str(p?.NumberOfUnits, 80) })).filter((p) => p.name || p.model),
    makers: [...new Set([...names(r?.Manufacturers), ...names(r?.Importers), ...names(r?.Distributors)])].slice(0, 12),
    sellers: names(r?.Retailers, 6),
    hazard: str(names(r?.Hazards, 5).join(' '), 1000),
    remedy: str(names(r?.Remedies, 5).join(' '), 1000),
    options: (Array.isArray(r?.RemedyOptions) ? r.RemedyOptions : []).map((/** @type {any} */ o) => str(o?.Option, 40)).filter(Boolean).slice(0, 5),
  };
}

/** A brand as a whole word, any case. @param {string} brand */
const wordOf = (brand) => new RegExp(`(^|[^\\p{L}\\p{N}])${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');

/** Does a trimmed recall name the brand as a word, in its title, its makers or its products? @param {ReturnType<typeof trimProduct>} r @param {string} brand */
export const namesBrand = (r, brand) => {
  const w = wordOf(brand);
  return [r.title, ...r.makers, ...r.products.map((p) => p.name)].some((s) => s && w.test(s));
};

/** CPSC answers merged by recall, newest first. @param {any[]} lists @param {string | null} brand */
export function trimProducts(lists, brand) {
  /** @type {Map<number, ReturnType<typeof trimProduct>>} */
  const byId = new Map();
  for (const list of lists) for (const raw of Array.isArray(list) ? list : []) {
    const r = trimProduct(raw);
    if (r.id == null || !r.title || byId.has(r.id)) continue;
    if (brand && !namesBrand(r, brand)) continue;
    byId.set(r.id, r);
  }
  return [...byId.values()].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).slice(0, RECALLS.maxResults);
}

const clean = (/** @type {string | null} */ v, max) => (v ?? '').replace(/[^\p{L}\p{N} .&'+/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const dayOf = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10);

/** What to ask for a question, or a refusal. @param {string} q @param {URL} url @param {number} [now] */
export function recallsRequest(q, url, now = Date.now()) {
  const p = url.searchParams;
  if (q === 'vehicle') {
    const make = clean(p.get('make'), 40);
    const model = clean(p.get('model'), 60);
    const year = Number(p.get('year'));
    const top = new Date(now).getUTCFullYear() + 2;
    if (!make || !model) return { refuse: 'Send the make and model.' };
    if (!Number.isInteger(year) || year < 1950 || year > top) return { refuse: 'Send the model year, like 2019.' };
    return { cacheKey: `vehicle/${make.toLowerCase()}/${model.toLowerCase()}/${year}`, href: `${RECALLS.nhtsa}?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${year}` };
  }
  if (q === 'products') {
    const brand = clean(p.get('brand'), 60);
    if (brand.length < 2) return { refuse: 'Send a brand name of two letters or more.' };
    const since = `${new Date(now).getUTCFullYear() - RECALLS.years}-01-01`;
    const base = `${RECALLS.cpsc}?format=json&RecallDateStart=${since}`;
    return { cacheKey: `products/${brand.toLowerCase()}/${since}`, brand, hrefs: [`${base}&RecallTitle=${encodeURIComponent(brand)}`, `${base}&Manufacturer=${encodeURIComponent(brand)}`] };
  }
  const since = dayOf(now - RECALLS.recentDays * 86_400_000);
  return { cacheKey: `recent/${since}`, brand: null, hrefs: [`${RECALLS.cpsc}?format=json&RecallDateStart=${since}`] };
}

/** One request out, JSON back. @param {string} href */
async function get(href) {
  try {
    const r = await fetch(href, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(RECALLS.timeoutMs) });
    if (!r.ok) { r.body?.cancel(); return { status: r.status }; }
    return { status: 200, data: await r.json() };
  } catch {
    return { status: 502 };
  }
}

/** The relay's answer to one question. */
export async function recalls(request, env, ctx, url, q) {
  const ask = recallsRequest(q, url);
  if (ask.refuse) return refuse(400, 'invalid_request', ask.refuse);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${url.origin}/api/svc/recalls/cache?v=1&k=${encodeURIComponent(ask.cacheKey)}`);
  const kept = cache ? await cache.match(key) : null;
  if (kept) return new Response(kept.body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-seymour-cache': 'hit' } });
  let body;
  if (q === 'vehicle') {
    const r = await get(/** @type {string} */ (ask.href));
    // NHTSA answers 400 for a make or model it doesn't know: that's no recalls, not a failure.
    if (r.status === 400 || r.status === 404) body = { recalls: [] };
    else if (r.status === 429) return refuse(429, 'slow_down', 'NHTSA asked to slow down.');
    else if (r.status !== 200) return refuse(502, 'unavailable', "NHTSA didn't answer.");
    else body = { recalls: trimVehicle(r.data) };
  } else {
    const got = await Promise.all(/** @type {string[]} */ (ask.hrefs).map(get));
    if (got.every((r) => r.status !== 200)) return refuse(502, 'unavailable', "CPSC didn't answer.");
    body = { recalls: trimProducts(got.filter((r) => r.status === 200).map((r) => r.data), ask.brand ?? null), partial: got.some((r) => r.status !== 200) };
  }
  if (cache && !body.partial) ctx?.waitUntil?.(cache.put(key, answer(body, 200, `public, max-age=${CACHE[/** @type {keyof typeof CACHE} */ (q)]}`)));
  return answer(body);
}
