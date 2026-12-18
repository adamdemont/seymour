// Travel advisories and airport delays (Round 2, December 16; relay/src/travel-status.js): the
// State Department's level for each country your trips fly to, and the FAA's delays at the
// airports of flights in the next two days. Each is asked only when a screen has something to
// match it to, and kept on the page (advisories six hours, delays five minutes). The matching
// helpers are pure, for their tests.

/** @typedef {{ country: string, level: number, words: string, updated: string | null, link: string | null }} Advisory */
/** @typedef {{ airport: string, kind: string, reason: string | null, avg?: string | null, max?: string | null, min?: string | null, trend?: string | null, until?: string | null }} Delay */

/** A country's name as both lists can agree on it: lowercase, no accents, no "the", no parenthesis. @param {string} s */
export const countryWords = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/\([^)]*\)/g, ' ').replace(/&/g, ' and ').replace(/[’'.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');

/** Where the State Department names a country differently from the usual English name (ISO code: its names). */
const ALSO = /** @type {Record<string, string[]>} */ ({
  MM: ['burma'], CD: ['democratic republic of the congo'], CG: ['republic of the congo'], HK: ['hong kong'], MO: ['macau', 'macao'],
  CZ: ['czech republic', 'czechia'], TR: ['turkey', 'turkiye'], VA: ['holy see'], FM: ['micronesia', 'federated states of micronesia'],
  CV: ['cabo verde', 'cape verde'], IL: ['israel the west bank and gaza'], PS: ['israel the west bank and gaza'], KP: ['north korea'], KR: ['south korea'],
});

/** A country's English name from its two-letter code ("OM" is Oman), or null. @param {string} code */
export function countryName(code) {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? null; } catch { return null; }
}

/**
 * The advisory for a country by its two-letter code, or null when the list doesn't name it in a
 * way Seymour can match (then the State Department's own page is the place to look).
 * @param {string} code @param {Advisory[]} list
 */
export function advisoryFor(code, list) {
  const c = String(code ?? '').toUpperCase();
  const names = new Set([countryName(c), ...(ALSO[c] ?? [])].filter(Boolean).map((n) => countryWords(/** @type {string} */ (n))));
  return list.find((a) => names.has(countryWords(a.country))) ?? null;
}

/** A trip's countries' advisories, highest level first. @param {string | null | undefined} codes "OM,FR" @param {Advisory[]} list */
export function tripAdvisories(codes, list) {
  return String(codes ?? '').split(',').filter(Boolean).map((c) => ({ code: c, name: countryName(c) ?? c, a: advisoryFor(c, list) }))
    .sort((x, y) => (y.a?.level ?? 0) - (x.a?.level ?? 0));
}

/** The delays at an airport by its code. @param {string} code @param {Delay[]} list */
export const delaysAt = (code, list) => list.filter((d) => d.airport === String(code ?? '').toUpperCase());

/** An FAA reason in plain words where it's one of the usual codes; otherwise as written. @param {string | null | undefined} r */
export function reasonWords(r) {
  const s = String(r ?? '');
  if (!s) return null;
  if (/\b(WX|TSTMS?|thunderstorms?|weather|SWAP|snow|ice|fog|low ceilings?|visibility)\b/i.test(s)) return 'weather';
  if (/\bwind\b/i.test(s)) return 'wind';
  if (/\b(VOL|volume)\b/i.test(s)) return 'traffic';
  if (/\b(RWY|runway)\b/i.test(s)) return 'runway';
  if (/\b(EQ|EQUIP|equipment|outage)\b/i.test(s)) return 'equipment';
  if (/\b(STAFF|staffing)\b/i.test(s)) return 'staffing';
  return null;
}

/** Whether a flight is close enough for today's delays to matter: leaving or landing within two days. @param {any} f @param {number} now */
export const delaysMatter = (f, now) => f.Status !== 'Cancelled' && // (its API's spelling)
  f.ArrivalAt > now - 3_600_000 && f.DepartureAt < now + 2 * 86_400_000;

/** @type {Map<string, { at: number, p: Promise<any> }>} */ const kept = new Map();
/** One of the relay's travel answers, kept on the page. @param {'advisories' | 'delays'} which @param {string} device */
export function travelFeed(which, device) {
  const k = kept.get(which);
  if (k && Date.now() - k.at < (which === 'advisories' ? 6 * 3_600_000 : 300_000)) return k.p;
  const p = fetch(`/api/svc/travel/${which}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': device } }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }).catch((e) => { kept.delete(which); throw e; });
  kept.set(which, { at: Date.now(), p });
  return p;
}
