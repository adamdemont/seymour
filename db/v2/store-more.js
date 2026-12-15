// The write layer for the "See More" sections (December 11): My places, Watches, Jobs and
// Products, as changes like db/v2/store.js's. Kept apart so the first download, which loads
// store.js, doesn't carry them: only those sections' screens and checks load this.

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */
/**
 * A place of yours (My places, December 11): what you call it and where it is, kept to two
 * decimals (about a kilometer). Removing one deletes it.
 * Its key in commons' places data (ref) comes along when the search gave one.
 * @param {{ name: string, label?: string | null, lat: number, lon: number, country?: string | null, ref?: string | null, position?: number, now: number }} p
 */
export function addPlace(p) {
  const key = randomKey();
  const put = /** @type {Change} */ ({ o: 'put', t: 'SavedPlaces', k: key, v: {
    Name: p.name.trim().slice(0, 80) || (p.label ?? '').slice(0, 80), ...placeWhere(p), PlaceKey: placeRef(p.ref), SortOrder: Math.round(p.position ?? p.now), CreatedAt: p.now,
  } });
  return { key, changes: /** @type {Change[]} */ ([put]) };
}
/** A key from commons' places data, or null: locality:gn4155995, postal:US-33901. @param {unknown} ref */
export const placeRef = (ref) => (typeof ref === 'string' && /^[a-z]+:[A-Za-z0-9._-]{1,60}$/.test(ref) ? ref : null);
/** A place's key in commons' places data (SavedPlaces.PlaceKey), found later. @param {string} key @param {string} ref */
export const placeKey = (key, ref) => /** @type {Change[]} */ ([{ o: 'set', t: 'SavedPlaces', k: key, v: { PlaceKey: ref } }]);
/** Where a place is, rounded. @param {{ label?: string | null, lat: number, lon: number, country?: string | null }} p */
const placeWhere = (p) => ({ Label: p.label?.trim().slice(0, 200) || null, Latitude: Math.round(p.lat * 100) / 100, Longitude: Math.round(p.lon * 100) / 100,
  Country: typeof p.country === 'string' && /^[a-z]{2}$/i.test(p.country) ? p.country.toUpperCase() : null });
export const renamePlace = (/** @type {string} */ key, /** @type {string} */ name) => /** @type {Change[]} */ ([{ o: 'set', t: 'SavedPlaces', k: key, v: { Name: name.trim().slice(0, 80) } }]);
export const movePlace = (/** @type {string} */ key, /** @type {{ label?: string | null, lat: number, lon: number, country?: string | null }} */ p) => /** @type {Change[]} */ ([{ o: 'set', t: 'SavedPlaces', k: key, v: placeWhere(p) }]);
export const placePosition = (/** @type {string} */ key, /** @type {number} */ position) => /** @type {Change[]} */ ([{ o: 'set', t: 'SavedPlaces', k: key, v: { SortOrder: Math.round(position) } }]);
export const removePlace = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'SavedPlaces', k: key }]);

/**
 * A watch (Watches, December 11): Weather's warnings for a place, or new titles with some
 * words. Removing one deletes it.
 * @param {{ kind: 'Weather' | 'Words', name: string, target: Record<string, unknown>, now: number }} w
 */
export function addWatch(w) {
  const key = randomKey();
  const target = /** @type {Record<string, any>} */ (w.target);
  const v = w.kind === 'Weather'
    ? { WatchType: 'Weather', EntityType: 'SavedPlaces', EntityKey: String(target.place ?? '') || null }
    : { WatchType: 'Search', Query: String(target.words ?? '') || null };
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Watches', k: key, v: {
    ...v, Name: w.name.trim().slice(0, 120), Rule: JSON.stringify(w.target), LastCheckedAt: w.now, Position: w.now, CreatedAt: w.now,
  } }]) };
}
export const pauseWatch = (/** @type {string} */ key, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'Watches', k: key, v: { IsActive: at ? 0 : 1 } }]);
export const removeWatch = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Watches', k: key }]);
/**
 * What a check found (WatchHits, one row each, keyed so two devices make one) and when it
 * looked. @param {string} key @param {{ id: string, at: number, title: string, path: string }[]} found @param {number} now
 */
export const watchChecked = (key, found, now) => /** @type {Change[]} */ ([
  ...found.map((f) => /** @type {Change} */ ({ o: 'put', t: 'WatchHits', k: `${key} ${f.id}`, v: {
    WatchID: key, FoundAt: f.at, Summary: String(f.title).slice(0, 300), URL: f.path ?? null, DedupeKey: f.id, CreatedAt: now,
  } })),
  { o: 'set', t: 'Watches', k: key, v: { LastCheckedAt: now } },
]);

/**
 * Jobs (December 11; docs/modules/jobs.md): a company's board you follow, and the jobs you
 * track with where each stands. Removing either deletes it.
 * @param {{ company: string, ats: string, org: string, now: number }} b
 */
export function addJobBoard(b) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'JobBoards', k: key, v: { Company: b.company.trim().slice(0, 120) || b.org, Ats: b.ats, Org: b.org.toLowerCase(), Position: b.now, CreatedAt: b.now } }]) };
}
export const renameJobBoard = (/** @type {string} */ key, /** @type {string} */ company) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobBoards', k: key, v: { Company: company.trim().slice(0, 120) } }]);
/** A saved job search that tells you about new matches. @param {{ name: string, query: Record<string, unknown>, seen: string[], now: number }} s */
export function addJobSearch(s) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'JobSearches', k: key, v: { Name: s.name.trim().slice(0, 120), Query: JSON.stringify(s.query), Seen: JSON.stringify(s.seen.slice(-1000)), Hits: '[]', CheckedAt: s.now, CreatedAt: s.now } }]) };
}
/** @param {string} key @param {string[]} seen @param {unknown[]} hits @param {number} now */
export const jobSearchChecked = (key, seen, hits, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobSearches', k: key, v: { Seen: JSON.stringify(seen.slice(-1000)), Hits: JSON.stringify(hits.slice(0, 20)), CheckedAt: now } }]);
export const removeJobSearch = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'JobSearches', k: key }]);
export const removeJobBoard = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'JobBoards', k: key }]);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
/** The job itself, cut to size. @param {{ title?: string, company?: string | null, location?: string | null, url?: string | null, pay?: string | null }} j */
const jobOf = (j) => ({ Title: cut(j.title, 200) ?? 'A job', Company: cut(j.company, 120), Location: cut(j.location, 200), Url: cut(j.url, 2000), Pay: cut(j.pay, 120) });
/**
 * @param {{ title: string, company?: string | null, location?: string | null, url?: string | null, pay?: string | null, boardJob?: string | null, stage?: string, now: number }} j
 */
export function addJobApplication(j) {
  const key = randomKey();
  const stage = j.stage ?? 'Saved';
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'JobApplications', k: key, v: {
    ...jobOf(j), BoardJob: j.boardJob ?? null, Stage: stage, StageAt: j.now, AppliedAt: stage === 'Saved' ? null : j.now,
    History: JSON.stringify([{ stage, at: j.now }]), CreatedAt: j.now,
  } }, jobStatus(key, stage, j.now)]) };
}
/**
 * A stage a tracked job reached (ApplicationStatusHistory, December 15; commons' table),
 * written once, keyed by the job and the moment.
 * @param {string} applicationKey @param {string} status @param {number} at
 */
export const jobStatus = (applicationKey, status, at) => /** @type {Change} */ ({ o: 'put', t: 'ApplicationStatusHistory', k: `${applicationKey} ${at}`, v: {
  JobApplicationID: applicationKey, Status: String(status).slice(0, 40), ChangedAt: at, CreatedAt: at,
} });
/**
 * A job's History (December 11) as ApplicationStatusHistory rows, for one tracked before
 * December 15; every device makes the same rows.
 * @param {string} applicationKey @param {{ stage: string, at: number }[]} history
 */
export const jobStatusesFrom = (applicationKey, history) => /** @type {Change[]} */ (history
  .filter((h) => Number.isFinite(h?.at) && typeof h?.stage === 'string')
  .map((h) => jobStatus(applicationKey, h.stage, h.at)));
export const editJobApplication = (/** @type {string} */ key, /** @type {Parameters<typeof jobOf>[0]} */ j) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: jobOf(j) }]);
/**
 * A job moves to a stage: when, added to its history, and the day you applied the first
 * time it leaves Saved.
 * @param {string} key @param {{ stage: string, history: { stage: string, at: number }[], appliedAt: number | null }} was @param {string} stage @param {number} now
 */
export const jobStage = (key, was, stage, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: {
  Stage: stage, StageAt: now, AppliedAt: was.appliedAt ?? (stage === 'Saved' ? null : now), History: JSON.stringify([...was.history, { stage, at: now }].slice(-50)),
} }, jobStatus(key, stage, now)]);
export const jobNext = (/** @type {string} */ key, /** @type {string | null} */ step, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: { NextStep: cut(step, 300), NextAt: at } }]);
export const jobNotes = (/** @type {string} */ key, /** @type {string | null} */ contact, /** @type {string | null} */ notes) => /** @type {Change[]} */ ([
  { o: 'set', t: 'JobApplications', k: key, v: { Contact: cut(contact, 300), Notes: cut(notes, 10000) } }]);
export const removeJobApplication = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'JobApplications', k: key }]);

/**
 * Products (December 11; docs/modules/products.md): a page whose price you track, and what
 * each check found. Removing one deletes it.
 * @param {{ url: string, title: string, store?: string | null, image?: string | null, price: number, currency?: string | null, inStock?: boolean | null, target?: number | null, now: number }} p
 */
export function addProduct(p) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Products', k: key, v: {
    Url: p.url, Title: cut(p.title, 300) ?? p.url, Store: cut(p.store, 120), ImageUrl: cut(p.image, 2000), Price: p.price, Currency: cut(p.currency, 3),
    InStock: p.inStock == null ? null : p.inStock ? 1 : 0, Lowest: p.price, LowestAt: p.now, History: JSON.stringify([{ at: p.now, price: p.price }]),
    Target: p.target ?? null, CheckedAt: p.now, Position: p.now, CreatedAt: p.now,
  } }, productPrice(key, p.now, p.price, p.currency)]) };
}
/**
 * One price a product's page gave (ProductPrices, December 15; commons' table), written
 * once. Its key is the product's and the moment's, so a copy made on two devices is one row.
 * @param {string} productKey @param {number} at @param {number} price @param {string | null | undefined} currency
 */
export const productPrice = (productKey, at, price, currency) => /** @type {Change} */ ({ o: 'put', t: 'ProductPrices', k: `${productKey} ${at}`, v: {
  ProductID: productKey, Price: price, CurrencyCode: typeof currency === 'string' && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : null,
  PriceDate: new Date(at).toISOString().slice(0, 10), CreatedAt: at,
} });
/**
 * A product's History (December 11) as ProductPrices rows, for one made before December 15;
 * every device makes the same rows, so it's safe to run on each.
 * @param {string} productKey @param {{ at: number, price: number }[]} history @param {string | null} currency
 */
export const productPricesFrom = (productKey, history, currency) => /** @type {Change[]} */ (history
  .filter((x) => Number.isFinite(x?.at) && Number.isFinite(x?.price))
  .map((x) => productPrice(productKey, x.at, x.price, currency)));
/**
 * What a check found: the price added to the history when it changed (or a day passed),
 * the lowest kept; or why there was no price.
 * @param {string} key
 * @param {{ price: number | null, lowest: number | null, lowestAt: number | null, history: { at: number, price: number }[] }} was
 * @param {{ price: number, currency?: string | null, inStock?: boolean | null, title?: string | null, image?: string | null } | { problem: string }} found
 * @param {number} now
 */
export function productChecked(key, was, found, now) {
  if ('problem' in found) return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { CheckedAt: now, Problem: found.problem.slice(0, 60) } }]);
  const last = was.history[was.history.length - 1];
  const history = last && last.price === found.price && now - last.at < 86_400_000 ? was.history : [...was.history, { at: now, price: found.price }].slice(-200);
  const lower = was.lowest == null || found.price < was.lowest;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: {
    Price: found.price, Currency: cut(found.currency, 3), InStock: found.inStock == null ? null : found.inStock ? 1 : 0,
    Lowest: lower ? found.price : was.lowest, LowestAt: lower ? now : was.lowestAt, History: JSON.stringify(history), CheckedAt: now, Problem: null,
  } }, ...(history === was.history ? [] : [productPrice(key, now, found.price, found.currency)])]);
}
export const productTarget = (/** @type {string} */ key, /** @type {number | null} */ target) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { Target: target, TargetToldAt: null } }]);
export const productTold = (/** @type {string} */ key, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { TargetToldAt: at } }]);
export const removeProduct = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Products', k: key }]);
