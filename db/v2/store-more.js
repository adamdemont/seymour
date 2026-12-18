// The write layer for the "See More" sections (December 11): My places, Watches, Jobs and
// Products, as changes like db/v2/store.js's. Kept apart so the first download, which loads
// store.js, doesn't carry them: only those sections' screens and checks load this.

import { randomKey } from '../keys.js';
import { orgKey } from './store-career.js';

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
    : { WatchType: 'Words', Query: String(target.words ?? '') || null };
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

const bit = (/** @type {boolean | null | undefined} */ v) => (v == null ? null : v ? 1 : 0);
const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
/** Today on this device, YYYY-MM-DD. @param {number} now */
const dayOf = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Stages that close an application, and the reason each gives (commons' ClosedReason). */
const CLOSES = /** @type {Record<string, string>} */ ({ Accepted: 'Accepted', Declined: 'Declined', Rejected: 'Rejected', Withdrawn: 'Withdrew' });

/**
 * A job to track (December 16, commons JobApplications): from a board you follow or typed in.
 * Its organization is the one of that name (made if it's new, keyed by its name).
 * A job from a remote job board gives its source (Job Board) and arrangement (Remote).
 * @param {{ title: string, company: string | null, location?: string | null, url?: string | null, pay?: string | null, boardJob?: string | null, source?: 'Job Board' | 'Company Website' | null, arrangement?: 'Remote' | 'Hybrid' | 'On-site' | null, stage?: string, now: number }} j
 */
export function addJobApplication(j) {
  const key = randomKey();
  const stage = j.stage ?? 'Saved';
  const company = cut(j.company, 200) ?? 'An organization';
  const org = orgKey(company);
  return { key, org, changes: /** @type {Change[]} */ ([
    { o: 'put', t: 'Organizations', k: org, v: { Name: company, TrashedAt: null, CreatedAt: j.now } },
    { o: 'put', t: 'JobApplications', k: key, v: {
      JobTitle: cut(j.title, 200) ?? 'A job', OrganizationID: org, Location: cut(j.location, 120), JobURL: cut(j.url, 2000)?.startsWith('https://') ? cut(j.url, 2000) : null,
      BoardJob: j.boardJob ?? null, Source: j.source ?? (j.boardJob ? 'Company Website' : null), WorkArrangement: j.arrangement ?? null, Notes: j.pay ? `Pay: ${cut(j.pay, 200)}` : null, Status: stage, StatusAt: j.now, AppliedDate: stage === 'Saved' ? null : dayOf(j.now), Priority: 'Medium', CreatedAt: j.now,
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
 * A job moves to a stage: when, a row in ApplicationStatusHistory, the day you applied the
 * first time it leaves Saved, and the day and reason it closed when it does (cleared if it
 * opens again).
 * @param {string} key @param {{ appliedDate: string | null }} was @param {string} stage @param {number} now
 */
export const jobStage = (key, was, stage, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'JobApplications', k: key, v: {
  Status: stage, StatusAt: now, AppliedDate: was.appliedDate ?? (stage === 'Saved' ? null : dayOf(now)),
  ClosedDate: CLOSES[stage] ? dayOf(now) : null, ClosedReason: CLOSES[stage] ?? null,
} }, jobStatus(key, stage, now)]);

/**
 * Products (December 11; docs/modules/products.md): a page whose price you track, and what
 * each check found. Removing one deletes it.
 * @param {{ url: string, title: string, store?: string | null, image?: string | null, price: number, currency?: string | null, inStock?: boolean | null, target?: number | null, now: number }} p
 */
export function addProduct(p) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Products', k: key, v: {
    ProductURL: p.url, Name: cut(p.title, 300) ?? p.url, Store: cut(p.store, 120), ImageURL: cut(p.image, 2000), Price: p.price, CurrencyCode: cut(p.currency, 3),
    InStock: bit(p.inStock), LowestPrice: p.price, LowestPriceAt: p.now,
    TargetPrice: p.target ?? null, CheckedAt: p.now, Position: p.now, CreatedAt: p.now,
  } }, productPrice(key, p.now, p.price, p.currency, p.inStock, p.url)]) };
}
/**
 * One price a product's page gave (ProductPrices, December 15; commons' table), written
 * once. Its key is the product's and the moment's, so a copy made on two devices is one row.
 * @param {string} productKey @param {number} at @param {number} price @param {string | null | undefined} currency @param {boolean | null | undefined} [inStock] @param {string | null} [url]
 */
export const productPrice = (productKey, at, price, currency, inStock = null, url = null) => /** @type {Change} */ ({ o: 'put', t: 'ProductPrices', k: `${productKey} ${at}`, v: {
  ProductID: productKey, Price: price, CurrencyCode: typeof currency === 'string' && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : null,
  InStock: bit(inStock), SourceURL: url ?? null, PriceDate: new Date(at).toISOString().slice(0, 10), CreatedAt: at,
} });
/**
 * What a check found: a ProductPrices row when the price changed (or a day passed), the
 * lowest kept; or why there was no price.
 * @param {string} key
 * @param {{ price: number | null, lowest: number | null, lowestAt: number | null, last: { at: number, price: number } | null }} was
 * @param {{ price: number, currency?: string | null, inStock?: boolean | null, title?: string | null, image?: string | null } | { problem: string }} found
 * @param {number} now
 */
export function productChecked(key, was, found, now) {
  if ('problem' in found) return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { CheckedAt: now, Problem: found.problem.slice(0, 60) } }]);
  const last = was.last;
  const same = Boolean(last && last.price === found.price && now - last.at < 86_400_000);
  const lower = was.lowest == null || found.price < was.lowest;
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: {
    Price: found.price, CurrencyCode: cut(found.currency, 3), InStock: bit(found.inStock),
    LowestPrice: lower ? found.price : was.lowest, LowestPriceAt: lower ? now : was.lowestAt, CheckedAt: now, Problem: null,
  } }, ...(same ? [] : [productPrice(key, now, found.price, found.currency, found.inStock)])]);
}
export const productTarget = (/** @type {string} */ key, /** @type {number | null} */ target) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { TargetPrice: target, TargetToldAt: null } }]);
export const productTold = (/** @type {string} */ key, /** @type {number | null} */ at) => /** @type {Change[]} */ ([{ o: 'set', t: 'Products', k: key, v: { TargetToldAt: at } }]);
export const removeProduct = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Products', k: key }]);

/** The belonging a bought product becomes, one per product on every device. @param {string} productKey */
export const boughtKey = (productKey) => `belonging:product:${productKey}`;
/**
 * A watched product bought (Shopping, Purchases): it stops being watched, and becomes something
 * you own, with the day and the price it was bought at, so Purchases shows it, its warranty can
 * be added, and Recalls checks it. Undo puts it back to Watching and the belonging in the Trash.
 * @param {{ key: string, title: string, price: number | null, currency: string | null }} p @param {string} day @param {number} now
 */
export function boughtProduct(p, day, now) {
  const k = boughtKey(p.key);
  return /** @type {Change[]} */ ([
    { o: 'set', t: 'Products', k: p.key, v: { Status: 'Purchased' } },
    { o: 'put', t: 'Belongings', k, v: { Name: cut(p.title, 200) ?? 'Thing', PurchaseDate: day, PurchasePrice: p.price, CurrencyCode: cut(p.currency, 3), CreatedAt: now } },
    { o: 'set', t: 'Belongings', k, v: { PurchaseDate: day, PurchasePrice: p.price, TrashedAt: null } },
  ]);
}
/** Undoing Bought it. @param {string} productKey @param {number} now */
export const unboughtProduct = (productKey, now) => /** @type {Change[]} */ ([
  { o: 'set', t: 'Products', k: productKey, v: { Status: 'Watching' } },
  { o: 'set', t: 'Belongings', k: boughtKey(productKey), v: { TrashedAt: now } },
]);

/**
 * Links and topics between any two records (commons 1.16.0 RecordLinks, RecordTopics, Interests;
 * docs/commons.md). A record is its table and Key. Keys come from what they join, so the same link
 * made on two devices is one row.
 */
export const RELATIONS = /** @type {const} */ (['Related', 'Part Of', 'About', 'From', 'At Company', 'Mentions', 'Same As', 'Other']);
/** @param {{ table: string, key: string }} from @param {string} relation @param {{ table: string, key: string }} to @param {number} now @param {string | null} [note] */
export function linkRecords(from, relation, to, now, note = null) {
  const rel = RELATIONS.includes(/** @type {any} */ (relation)) ? relation : 'Other';
  const key = `${from.table} ${from.key} ${rel} ${to.table} ${to.key}`;
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'RecordLinks', k: key, v: {
    FromEntityType: from.table, FromEntityKey: from.key, ToEntityType: to.table, ToEntityKey: to.key, RelationType: rel, Note: cut(note, 1000), CreatedAt: now,
  } }]) };
}
export const unlinkRecords = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'RecordLinks', k: key }]);
/** @param {{ table: string, key: string }} record @param {string} categoryKey @param {number} now @param {boolean} [primary] */
export function topicFor(record, categoryKey, now, primary = false) {
  const key = `${record.table} ${record.key} ${categoryKey}`;
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'RecordTopics', k: key, v: {
    EntityType: record.table, EntityKey: record.key, CategoryID: categoryKey, IsPrimary: primary ? 1 : 0, CreatedAt: now,
  } }]) };
}
export const removeTopic = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'RecordTopics', k: key }]);
/** @param {{ name: string, keywords?: string[], categoryKey?: string | null, now: number }} i */
export function addInterest(i) {
  const key = randomKey();
  const words = (i.keywords ?? []).map((w) => w.replace(/\s*,\s*/g, ' ').trim()).filter(Boolean).join(', ');
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Interests', k: key, v: {
    Name: cut(i.name, 120) ?? 'An interest', Keywords: words || null, CategoryID: i.categoryKey ?? null, IsFollowing: 1, CreatedAt: i.now,
  } }]) };
}
export const followInterest = (/** @type {string} */ key, /** @type {boolean} */ on) => /** @type {Change[]} */ ([{ o: 'set', t: 'Interests', k: key, v: { IsFollowing: on ? 1 : 0 } }]);
export const removeInterest = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'Interests', k: key }]);

/**
 * Government-issued documents (commons 1.17.0 PersonDocuments; docs/commons.md): IDs, licenses and
 * permits, records. Only the last four characters of a number are kept, whatever is typed.
 * The issuing place is a places-API key (state:US-FL).
 */
export const DOC_CATEGORIES = /** @type {const} */ (['ID', 'License or Permit', 'Record']);
/** The kinds of document in each category, in commons' words (PersonDocuments.DocumentType). */
export const DOC_TYPES = /** @type {Record<typeof DOC_CATEGORIES[number], string[]>} */ ({
  ID: ['Passport', 'Passport Card', "Driver's License", 'State ID', 'REAL ID', 'Trusted Traveler', 'Visa', 'Residence Permit', 'Other'],
  'License or Permit': ['Hunting License', 'Fishing License', 'Boating License', 'Pilot License', 'Professional License', 'Firearm Permit', 'Business License', 'Voter Registration', 'Other'],
  Record: ['Birth Certificate', 'Social Security Card', 'Marriage Certificate', 'Divorce Decree', 'Death Certificate', 'Adoption Record', 'Naturalization Certificate', 'Military Record (DD-214)', 'Vehicle Title', 'Property Deed', 'Will', 'Power of Attorney', 'Other'],
});
export const DOC_STATUSES = /** @type {const} */ (['Active', 'Expired', 'Renewing', 'Lost', 'Replaced', 'Surrendered']);
const lastFour = (/** @type {string | null | undefined} */ n) => { const s = String(n ?? '').replace(/[\s-]/g, ''); return s ? s.slice(-4) : null; };
const docDate = (/** @type {string | null | undefined} */ d) => (d && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(d) ? d : null);
/** @param {{ category: string, type: string, name?: string | null, placeKey?: string | null, number?: string | null, issued?: string | null, expires?: string | null, leadDays?: number | null, renewalUrl?: string | null, ruleId?: number | null, keptAt?: string | null, notes?: string | null, personKey?: string | null, now: number, key?: string }} d */
export function addDocument(d) {
  const category = DOC_CATEGORIES.includes(/** @type {any} */ (d.category)) ? d.category : 'Record';
  const key = d.key ?? randomKey();
  const url = d.renewalUrl && /^https:\/\//i.test(d.renewalUrl) ? cut(d.renewalUrl, 2000) : null;
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'PersonDocuments', k: key, v: {
    PersonID: d.personKey ?? null, Category: category, DocumentType: cut(d.type, 80) || 'Other', Name: cut(d.name ?? null, 200),
    IssuingPlaceKey: cut(d.placeKey ?? null, 80), DocumentLastFour: lastFour(d.number), IssueDate: docDate(d.issued), ExpirationDate: docDate(d.expires),
    RenewalLeadDays: Number.isInteger(d.leadDays) && /** @type {number} */ (d.leadDays) >= 0 ? d.leadDays : null, RenewalURL: url, RenewalRuleID: Number.isInteger(d.ruleId) ? d.ruleId : null,
    KeptAt: cut(d.keptAt ?? null, 200), Status: 'Active', Notes: cut(d.notes ?? null, 2000), CreatedAt: d.now,
  } }]) };
}
/**
 * Changes to a document you have. Only what's given changes; a number typed again keeps its last
 * four characters, and no number leaves the one kept (only Remove number clears it).
 * @param {string} key
 * @param {{ type?: string, name?: string | null, placeKey?: string | null, number?: string | null, clearNumber?: boolean, issued?: string | null, expires?: string | null,
 *   leadDays?: number | null, renewalUrl?: string | null, ruleId?: number | null, keptAt?: string | null, notes?: string | null }} d
 */
export function editDocument(key, d) {
  /** @type {Record<string, unknown>} */ const v = {};
  if ('type' in d) v.DocumentType = cut(d.type ?? null, 80) || 'Other';
  if ('name' in d) v.Name = cut(d.name ?? null, 200);
  if ('placeKey' in d) v.IssuingPlaceKey = cut(d.placeKey ?? null, 80);
  if (d.clearNumber) v.DocumentLastFour = null;
  else if (d.number) v.DocumentLastFour = lastFour(d.number);
  if ('issued' in d) v.IssueDate = docDate(d.issued);
  if ('expires' in d) v.ExpirationDate = docDate(d.expires);
  if ('leadDays' in d) v.RenewalLeadDays = Number.isInteger(d.leadDays) && /** @type {number} */ (d.leadDays) >= 0 ? d.leadDays : null;
  if ('renewalUrl' in d) v.RenewalURL = d.renewalUrl && /^https:\/\//i.test(d.renewalUrl) ? cut(d.renewalUrl, 2000) : null;
  if ('ruleId' in d) v.RenewalRuleID = Number.isInteger(d.ruleId) ? d.ruleId : null;
  if ('keptAt' in d) v.KeptAt = cut(d.keptAt ?? null, 200);
  if ('notes' in d) v.Notes = cut(d.notes ?? null, 2000);
  return Object.keys(v).length ? /** @type {Change[]} */ ([{ o: 'set', t: 'PersonDocuments', k: key, v }]) : [];
}
/** @param {string} key @param {string} status */
export const documentStatus = (key, status) => /** @type {Change[]} */ ([{ o: 'set', t: 'PersonDocuments', k: key, v: { Status: DOC_STATUSES.includes(/** @type {any} */ (status)) ? status : 'Active' } }]);
/** @param {string} key @param {string} expires */
export const renewDocument = (key, expires) => /** @type {Change[]} */ ([{ o: 'set', t: 'PersonDocuments', k: key, v: { ExpirationDate: docDate(expires), Status: 'Active' } }]);
/** A document to the Trash (restored from there or with Undo). @param {string} key @param {number} now */
export const removeDocument = (key, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'PersonDocuments', k: key, v: { TrashedAt: now } }]);

/* ------------------------------------------------------------------ lists (commons Lists, ListItems) */

export const LIST_TYPES = /** @type {const} */ (['Checklist', 'Wishlist', 'Reading List', 'Watchlist', 'Favorites', 'Ranking', 'Other']);
const listType = (/** @type {unknown} */ v) => (LIST_TYPES.includes(/** @type {any} */ (v)) ? /** @type {string} */ (v) : 'Checklist');
/** A new list, with its first items if any. @param {{ name: string, type?: string, about?: string | null, items?: string[], now: number, key?: string }} l */
export function addList(l) {
  const key = l.key ?? randomKey();
  /** @type {Change[]} */ const changes = [{ o: 'put', t: 'Lists', k: key, v: { Name: cut(l.name, 200) ?? 'List', Description: cut(l.about ?? null, 2000), ListType: listType(l.type), Visibility: 'Private', IsOrdered: l.type === 'Ranking' ? 1 : 0, CreatedAt: l.now } }];
  (l.items ?? []).forEach((text, i) => changes.push(...addListItem(key, text, i, l.now).changes));
  return { key, changes };
}
/** @param {string} key @param {{ name?: string, type?: string, about?: string | null }} v */
export function editList(key, v) {
  /** @type {Record<string, any>} */ const out = {};
  if (v.name !== undefined) out.Name = cut(v.name, 200) ?? 'List';
  if (v.type !== undefined) { out.ListType = listType(v.type); out.IsOrdered = v.type === 'Ranking' ? 1 : 0; }
  if (v.about !== undefined) out.Description = cut(v.about, 2000);
  return /** @type {Change[]} */ ([{ o: 'set', t: 'Lists', k: key, v: out }]);
}
/** A list to the Trash, items and all. @param {string} key @param {number} now */
export const removeList = (key, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'Lists', k: key, v: { TrashedAt: now } }]);
/** A copy of a list to start from (packing for the next trip): same items, none checked. @param {{ name: string, type?: string | null, about?: string | null }} l @param {string[]} items @param {string} name @param {number} now */
export const copyList = (l, items, name, now) => addList({ name, type: l.type ?? 'Checklist', about: l.about ?? null, items, now });
/** One item: plain text, or a link to a row with its text as the label. @param {string} listKey @param {string} text @param {number} sort @param {number} now @param {{ type: string, key: string }} [entity] */
export function addListItem(listKey, text, sort, now, entity) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'ListItems', k: key, v: {
    ListID: listKey, Text: cut(text, 500), SortOrder: sort, IsChecked: 0, EntityType: entity ? cut(entity.type, 80) : null, EntityKey: entity ? cut(entity.key, 200) : null, CreatedAt: now,
  } }]) };
}
/** @param {string} key @param {boolean} checked */
export const checkListItem = (key, checked) => /** @type {Change[]} */ ([{ o: 'set', t: 'ListItems', k: key, v: { IsChecked: checked ? 1 : 0 } }]);
/** @param {string} key @param {string} text */
export const editListItem = (key, text) => /** @type {Change[]} */ ([{ o: 'set', t: 'ListItems', k: key, v: { Text: cut(text, 500) } }]);
export const removeListItem = (/** @type {string} */ key) => /** @type {Change[]} */ ([{ o: 'del', t: 'ListItems', k: key }]);
/** The items in a new order: each gets its place. @param {string[]} keys */
export const orderListItems = (keys) => /** @type {Change[]} */ (keys.map((k, i) => ({ o: 'set', t: 'ListItems', k, v: { SortOrder: i } })));
/** Every checked item unchecked, to use a list again. @param {string[]} keys */
export const uncheckAll = (keys) => /** @type {Change[]} */ (keys.map((k) => ({ o: 'set', t: 'ListItems', k, v: { IsChecked: 0 } })));
