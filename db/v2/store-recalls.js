// Recalls changes (Government; modules redesign, December 16), on commons 1.22.1's Brands,
// Belongings and Recalls. A vehicle's NHTSA recalls are kept as they're found (they're for
// that make, model and year, so they're yours). A CPSC recall for a thing is only offered:
// matching a brand and model is a guess, so it's kept once you say it's yours ("Open") or that
// it isn't ("Not Applicable", never offered again). Nothing here reads the library; callers say
// whether a named brand is there already.

import { randomKey } from '../keys.js';
import { organization } from './store-career.js';

/** @typedef {import('./store.js').Change} Change */

export const CATEGORIES = /** @type {const} */ (['Appliance', 'Electronics', 'Furniture', 'Kitchenware', 'Tools', 'Sports', 'Clothing', 'Jewelry', 'Art', 'Other']);
export const STATUSES = /** @type {const} */ (['Open', 'Scheduled', 'Repaired', 'Not Applicable']);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const date = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(d) ? d : null);
const https = (/** @type {unknown} */ u) => (typeof u === 'string' && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim().slice(0, 2000) : null);
const norm = (/** @type {string} */ s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** A brand's key from its name: the same name on two devices is one row. @param {string} name */
export const brandKey = (name) => `brand:${norm(name)}`;
/** A recall's key: the same recall for the same vehicle or thing is one row on every device. @param {'nhtsa' | 'cpsc'} source @param {string} campaign @param {string} ownerKey */
export const recallKey = (source, campaign, ownerKey) => `recall:${source}:${campaign}:${ownerKey}`;

/**
 * The brand by name, made when it isn't there yet, with its organization when that isn't
 * there either (a job or a pro may have named it already).
 * @param {{ name: string, exists: boolean, orgExists?: boolean }} b @param {number} now @returns {{ key: string, changes: Change[] }}
 */
export function brand(b, now) {
  const name = cut(b.name, 120);
  if (!name) throw new Error('A brand needs a name');
  const key = brandKey(name);
  if (b.exists) return { key, changes: [] };
  const org = organization({ name, exists: Boolean(b.orgExists) }, now);
  return { key, changes: [...org.changes, { o: 'put', t: 'Brands', k: key, v: { OrganizationID: org.key, Name: name, CreatedAt: now } }] };
}

/** @typedef {{ name: string, category?: string | null, brand?: { name: string, exists: boolean, orgExists?: boolean } | null, model?: string | null, purchased?: string | null, warranty?: string | null, notes?: string | null }} BelongingIn */

/** @param {BelongingIn} b @param {string | null} brandKeyNow */
const belongingColumns = (b, brandKeyNow) => ({
  Name: cut(b.name, 200) ?? 'Thing', Category: oneOf(CATEGORIES, b.category, null), BrandID: brandKeyNow, ModelNumber: cut(b.model, 100),
  PurchaseDate: date(b.purchased), WarrantyEndDate: date(b.warranty), Notes: cut(b.notes, 2000),
});

/** Something you own, to check for recalls. @param {BelongingIn} b @param {number} now */
export function addBelonging(b, now) {
  const made = b.brand?.name?.trim() ? brand(b.brand, now) : null;
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([...(made?.changes ?? []), { o: 'put', t: 'Belongings', k: key, v: { ...belongingColumns(b, made?.key ?? null), CreatedAt: now } }]) };
}
/** Changes to a thing; a brand named anew is made too. @param {string} key @param {BelongingIn} b @param {number} now */
export function editBelonging(key, b, now) {
  const made = b.brand?.name?.trim() ? brand(b.brand, now) : null;
  return /** @type {Change[]} */ ([...(made?.changes ?? []), { o: 'set', t: 'Belongings', k: key, v: belongingColumns(b, made?.key ?? null) }]);
}

/**
 * @typedef {{ campaign: string, date: string | null, component: string | null, summary: string | null, consequence: string | null, remedy: string | null, parkIt?: boolean, parkOutside?: boolean, url: string | null }} VehicleRecall
 * @typedef {{ id: number, number: string | null, date: string | null, title: string | null, description: string | null, url: string | null, products: { name: string | null, model: string | null, units: string | null }[], makers: string[], hazard: string | null, remedy: string | null }} ProductRecall
 */

/**
 * The vehicle's recalls not kept yet, kept as Open. A "park it" or "park outside" warning leads
 * the hazard, since that's what to do first.
 * @param {string} vehicleKey @param {VehicleRecall[]} found @param {Set<string>} known keys already kept @param {number} now
 */
export function vehicleRecalls(vehicleKey, found, known, now) {
  /** @type {Change[]} */
  const changes = [];
  for (const r of found) {
    const k = recallKey('nhtsa', r.campaign, vehicleKey);
    if (known.has(k)) continue;
    known.add(k);
    const warn = r.parkIt ? 'PARK IT: NHTSA says not to drive it until it is fixed.' : r.parkOutside ? 'PARK OUTSIDE: NHTSA says to park it outside and away from buildings until it is fixed.' : null;
    changes.push({ o: 'put', t: 'Recalls', k, v: {
      VehicleID: vehicleKey, Source: 'NHTSA', CampaignNumber: r.campaign, Component: cut(r.component, 200), Summary: cut(r.summary, 1500), IssuedDate: date(r.date),
      Hazard: cut([warn, r.consequence].filter(Boolean).join(' '), 1200), Remedy: cut(r.remedy, 1000), URL: https(r.url), Status: 'Open', CreatedAt: now,
    } });
  }
  return changes;
}

/** A CPSC recall's campaign: its recall number, else its id. @param {ProductRecall} r */
const campaignOf = (r) => r.number ?? String(r.id);

/**
 * A CPSC recall you said is yours (Open) or isn't (Not Applicable).
 * @param {string} belongingKey @param {ProductRecall} r @param {'Open' | 'Not Applicable'} status @param {number} now
 */
export function keepProductRecall(belongingKey, r, status, now) {
  const products = r.products.map((p) => [p.name, p.model ? `(${p.model})` : null].filter(Boolean).join(' ')).filter(Boolean).join('; ');
  return /** @type {Change[]} */ ([{ o: 'put', t: 'Recalls', k: recallKey('cpsc', campaignOf(r), belongingKey), v: {
    BelongingID: belongingKey, Source: 'CPSC', CampaignNumber: cut(campaignOf(r), 40), Component: cut(products, 300), Summary: cut(r.title, 300), IssuedDate: date(r.date),
    Hazard: cut(r.hazard, 1200), Remedy: cut(r.remedy, 1000), URL: https(r.url), Status: status, CreatedAt: now,
  } }]);
}

/** Open, scheduled, fixed or not yours; fixed sets the day. @param {string} key @param {string} status @param {string} today YYYY-MM-DD */
export const setRecallStatus = (key, status, today) => /** @type {Change[]} */ ([{ o: 'set', t: 'Recalls', k: key, v: {
  Status: oneOf(STATUSES, status, 'Open'), RepairedDate: status === 'Repaired' ? date(today) : null,
} }]);

const alnum = (/** @type {string} */ s) => s.normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const wordIn = (/** @type {string} */ word, /** @type {string} */ text) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
/** Words too common to say two things are the same kind. */
const COMMON = new Set(['the', 'and', 'with', 'for', 'set', 'kit', 'pack', 'new', 'model', 'series', 'inch', 'black', 'white', 'my', 'our', 'old']);

/**
 * How well a CPSC recall fits a thing, or null: 'model' when the brand and the model number
 * both appear (strong), 'kind' when the brand and a word of the thing's name do (worth asking).
 * Either way it's only offered; you say whether it's yours.
 * @param {{ name: string, brand: string | null, model: string | null }} thing @param {ProductRecall} r
 * @returns {'model' | 'kind' | null}
 */
export function matchLevel(thing, r) {
  if (!thing.brand) return null;
  const said = [r.title ?? '', ...r.makers, ...r.products.map((p) => p.name ?? '')];
  if (!said.some((s) => wordIn(thing.brand ?? '', s))) return null;
  const model = thing.model ? alnum(thing.model) : '';
  if (model.length >= 3) {
    const texts = [...r.products.map((p) => p.model ?? ''), r.description ?? '', r.title ?? ''];
    const tokens = texts.flatMap((t) => t.split(/[\s,;/()]+|\band\b|\bor\b/i)).map(alnum).filter(Boolean);
    // The model written with any dashes, dots or spaces ("HW 1500-C"), but never as part of a longer one.
    const spelled = new RegExp(`(?<![\\p{L}\\p{N}][.\\-]?)${[...model].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s.\\-]?')}(?![.\\-]?[\\p{L}\\p{N}])`, 'iu');
    if (tokens.includes(model) || texts.some((t) => spelled.test(t))) return 'model';
  }
  const words = norm(thing.name).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !COMMON.has(w) && w !== norm(thing.brand ?? ''));
  const about = [r.title ?? '', ...r.products.map((p) => p.name ?? '')].join(' ');
  // "blender" also finds "blenders".
  return words.some((w) => wordIn(w, about) || wordIn(`${w}s`, about) || wordIn(`${w}es`, about)) ? 'kind' : null;
}
