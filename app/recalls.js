// Recalls, through the relay (relay/src/recalls.js): NHTSA for your vehicles and CPSC for the
// brands of things you own, checked at most once a day on this device when Recalls opens (or
// when you ask). A vehicle's recalls are kept in the library as they're found; a thing's are
// only offered, so what's offered (and the recent recalls that aren't yours) is kept on this
// device alone, trimmed, until the next check. The relay hears a make, model and year or a
// brand name, never a serial number, a VIN or anything about you.

import { signal } from '@preact/signals';
import * as store from '@db/v2/store-recalls.js';
import { library } from './library.js';

const DAY = 20 * 3_600_000;
const SAVED = 'seymour.recalls';
/** Brands asked about in one check: the relay allows each device 30 questions a minute. */
const MAX_BRANDS = 25;

/**
 * @typedef {import('@db/v2/store-recalls.js').ProductRecall} ProductRecall
 * @typedef {{ thingKey: string, level: 'model' | 'kind', recall: ProductRecall }} Offer
 * @typedef {{ id: number, title: string | null, date: string | null, url: string | null }} Recent
 * @typedef {{ at: number, offers: Offer[], recent: Recent[], vehiclesAt: number, failed: boolean, sig?: string }} Found
 */

/** @returns {Found} */
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    if (v && typeof v.at === 'number' && Array.isArray(v.offers) && Array.isArray(v.recent)) return { vehiclesAt: 0, failed: false, ...v };
  } catch { /* nothing kept */ }
  return { at: 0, offers: [], recent: [], vehiclesAt: 0, failed: false };
}

/** What the last check found; `checking` while one runs. */
export const found = signal(load());
export const checking = signal(false);

/** One question to the relay; a failure comes back as { error }. @param {'vehicle' | 'products' | 'recent'} q @param {Record<string, string>} params @returns {Promise<any>} */
export async function ask(q, params = {}) {
  try {
    const r = await fetch(`/api/svc/recalls/${q}?${new URLSearchParams(params)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    const body = await r.json().catch(() => null);
    return r.ok ? body : { error: body?.error ?? 'unavailable' };
  } catch {
    return { error: 'offline' };
  }
}

/**
 * @typedef {{ key: string, year: number | null, make: string | null, model: string | null, status: string }} VehicleRef
 * @typedef {{ key: string, name: string, brand: string | null, model: string | null }} ThingRef
 */

/** What a check covers: each vehicle's make, model and year and each thing's brand and model. A change means checking again. @param {VehicleRef[]} vehicles @param {ThingRef[]} things */
export const signature = (vehicles, things) => [
  ...vehicles.filter((v) => v.status === 'Active' && v.make && v.model && v.year).map((v) => `v:${v.key}:${v.make}:${v.model}:${v.year}`),
  ...things.filter((x) => x.brand).map((x) => `t:${x.key}:${x.brand}:${x.model ?? ''}:${x.name}`),
].sort().join('|');

/**
 * Checks your vehicles and things, when the last check is a day old, what's checked has
 * changed, or `force`. Vehicle
 * recalls not kept yet go into the library as Open; things' matches are offered.
 * @param {{ vehicles: VehicleRef[], things: ThingRef[], kept: Set<string>, force?: boolean }} o
 */
export async function checkAll({ vehicles, things, kept, force = false }) {
  // One check at a time; asked again meanwhile (something was added), the newest ask runs after.
  if (checking.value) { queued = { vehicles, things, kept, force: force || Boolean(queued?.force) }; return; }
  const was = found.value;
  const sig = signature(vehicles, things);
  if (!force && Date.now() - was.at < DAY && was.sig === sig) return;
  checking.value = true;
  let failed = false;
  try {
    // Vehicles: one question per make, model and year.
    const now = Date.now();
    /** @type {import('@db/v2/store.js').Change[]} */
    const changes = [];
    const known = new Set(kept);
    for (const v of vehicles) {
      if (v.status !== 'Active' || !v.make || !v.model || !v.year) continue;
      const got = await ask('vehicle', { make: v.make, model: v.model, year: String(v.year) });
      if (got?.error) { failed = true; if (got.error === 'slow_down' || got.error === 'offline') break; continue; }
      changes.push(...store.vehicleRecalls(v.key, Array.isArray(got?.recalls) ? got.recalls : [], known, now));
    }
    if (changes.length) await library.change(changes);
    // Things: one question per brand; the matches are offered.
    /** @type {Map<string, ThingRef[]>} */
    const byBrand = new Map();
    for (const th of things) if (th.brand) {
      const b = th.brand.trim().toLowerCase();
      byBrand.set(b, [...(byBrand.get(b) ?? []), th]);
    }
    /** @type {Offer[]} */
    const offers = [];
    for (const [b, list] of [...byBrand].slice(0, MAX_BRANDS)) {
      const got = await ask('products', { brand: b });
      if (got?.error) { failed = true; if (got.error === 'slow_down' || got.error === 'offline') break; continue; }
      for (const r of /** @type {ProductRecall[]} */ (Array.isArray(got?.recalls) ? got.recalls : [])) {
        for (const th of list) {
          const level = store.matchLevel(th, r);
          if (level) offers.push({ thingKey: th.key, level, recall: r });
        }
      }
    }
    const rec = await ask('recent');
    const recent = rec?.error ? was.recent : (Array.isArray(rec?.recalls) ? rec.recalls : []).slice(0, 12).map((/** @type {ProductRecall} */ r) => ({ id: r.id, title: r.title, date: r.date, url: r.url }));
    if (rec?.error) failed = true;
    save({ at: Date.now(), offers, recent, vehiclesAt: Date.now(), failed, sig });
  } finally {
    checking.value = false;
    const next = queued;
    queued = null;
    if (next) await checkAll(next);
  }
}
/** @type {{ vehicles: VehicleRef[], things: ThingRef[], kept: Set<string>, force?: boolean } | null} */
let queued = null;

/** @param {Found} f */
function save(f) {
  found.value = f;
  try { localStorage.setItem(SAVED, JSON.stringify(f)); } catch { /* full: kept for this visit */ }
}

/** An offer answered (yours or not): it leaves the list, and the library keeps the answer. @param {Offer} o @param {'Open' | 'Not Applicable'} status */
export async function answer(o, status) {
  await library.change(store.keepProductRecall(o.thingKey, o.recall, status, Date.now()));
  save({ ...found.value, offers: found.value.offers.filter((x) => x !== o) });
}

/** Forget what this device found (Settings, or a thing deleted). */
export function forgetFound() {
  try { localStorage.removeItem(SAVED); } catch { /* nothing kept */ }
  found.value = { at: 0, offers: [], recent: [], vehiclesAt: 0, failed: false };
}
