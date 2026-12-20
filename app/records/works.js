// What Books and Games share (Entertainment, December 16): you and a work (commons
// PersonWorks on Works), its stars, and the changes that write a work beside your row. A work's
// key comes from its catalog id when a search found it (the same book added on two devices is
// one book), else from what was typed.

import { t } from '@core/catalog.js';
import { today } from '@db/v2/records.js';
import { createdKey } from '../RecordsScreen.jsx';

/** @typedef {import('@db/v2/store.js').Change} Change */

/** Five stars, kept as commons' 1-10. */
export const STARS = /** @type {const} */ (['5', '4', '3', '2', '1']);
/** Stars from a rating, or null. @param {unknown} rating */
export const starsOf = (rating) => (typeof rating === 'number' && rating > 0 ? String(Math.max(1, Math.min(5, Math.round(rating / 2)))) : null);
/** A rating from stars, or null. @param {unknown} stars */
export const ratingOf = (stars) => (stars == null || stars === '' ? null : Math.max(1, Math.min(5, Number(stars))) * 2);
/** "Rated 4 of 5". @param {unknown} rating */
export const rated = (rating) => { const s = starsOf(rating); return s ? t('frame.works.rated', { n: s }) : null; };

/** A name tidied: spaces squeezed, cut short. @param {unknown} x @param {number} [n] */
export const tidy = (x, n = 300) => String(x ?? '').trim().replace(/\s+/g, ' ').slice(0, n);
/** Names typed with commas, each once. @param {unknown} x */
export const names = (x) => [...new Map(String(x ?? '').split(',').map((s) => tidy(s, 120)).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()].slice(0, 10);

/**
 * The key of a work: its catalog id's (book:ol-ol123w) or one made from what was typed.
 * @param {string} prefix @param {{ _from?: { id: string } | null }} v @param {string} typed
 */
export const workKey = (prefix, v, typed) => (v._from?.id ? `${prefix}:${v._from.id.toLowerCase()}` : createdKey(prefix, typed));

/**
 * A work made or changed: a put makes it if it's new (a put never changes a row another device
 * already made), and a set gives it what the form says.
 * @param {string} key @param {string} type commons WorkType @param {{ [col: string]: unknown }} cols
 * @returns {Change[]}
 */
export const workChanges = (key, type, cols) => [
  { o: 'put', t: 'Works', k: key, v: { WorkType: type, ...cols, CreatedAt: Date.now() } },
  { o: 'set', t: 'Works', k: key, v: { ...cols, TrashedAt: null } },
];

/**
 * Its authors (or makers): each a credit with the name as typed, no People row. Names no longer
 * given go to the Trash (a credit's key is kept for good); new ones are made, or brought back.
 * @param {string} work @param {string} role @param {string[]} now @param {string[]} was
 * @returns {Change[]}
 */
export function creditChanges(work, role, now, was) {
  const key = (/** @type {string} */ n) => `${work}>${createdKey(role.toLowerCase(), n)}`;
  const keep = new Set(now.map(key));
  /** @type {Change[]} */ const out = [];
  for (const n of was) if (!keep.has(key(n))) out.push({ o: 'set', t: 'WorkCredits', k: key(n), v: { TrashedAt: Date.now() } });
  now.forEach((n, i) => {
    out.push({ o: 'put', t: 'WorkCredits', k: key(n), v: { WorkID: work, CreditRole: role, CreditedAs: n, BillingOrder: i, CreatedAt: Date.now() } });
    out.push({ o: 'set', t: 'WorkCredits', k: key(n), v: { CreditedAs: n, BillingOrder: i, TrashedAt: null } });
  });
  return out;
}

/**
 * A quick action that moves a row to another status, with Undo putting back what it changed.
 * @param {string} module @param {{ id: string, icon: string, when: (r: any) => boolean, to: (r: any) => { [col: string]: unknown } }} a
 * @returns {import('../RecordsScreen.jsx').QuickAction}
 */
export const statusAction = (module, a) => ({
  id: a.id, icon: a.icon, label: `frame.${module}.do.${a.id}`, when: a.when,
  run: (r) => [{ o: 'set', t: 'PersonWorks', k: r.key, v: a.to(r) }],
  said: (r) => t(`frame.${module}.said.${a.id}`, { name: r.Title }),
  undo: (r) => [{ o: 'set', t: 'PersonWorks', k: r.key, v: Object.fromEntries(Object.keys(a.to(r)).map((c) => [c, r[c] ?? null])) }],
});

export { today };
