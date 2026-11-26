// Something that expires (5.3.7; the module research, Asset top idea 2, "dates that
// matter", added November 26): a passport, a license, a registration, insurance, a warranty,
// a domain or a membership. Its day becomes an occasion in Events and a task to deal with it
// ahead, early enough for its kind: months for a passport, weeks for a warranty. Pure.

/** The kinds, each with how early to start by default. */
export const KINDS = /** @type {const} */ (['passport', 'license', 'id', 'registration', 'insurance', 'warranty', 'domain', 'membership', 'other']);
export const LEADS = /** @type {const} */ (['2w', '1m', '2m', '3m', '6m', '9m']);
/** @type {Record<string, string>} US passports: renew about nine months before (travel.state.gov). */
const LEAD = { passport: '9m', license: '2m', id: '3m', registration: '1m', insurance: '1m', warranty: '1m', domain: '1m', membership: '2w', other: '1m' };
/** Kinds with a name of their own if none is typed: "your passport". */
export const NAMED = /** @type {const} */ (['passport', 'license', 'id', 'registration', 'insurance']);

/** How early to start for a kind. @param {string} kind */
export const leadFor = (kind) => LEAD[kind] ?? '1m';

/** A day so long before another, at local midnight. @param {number} day @param {string} lead "2w", "3m" */
export function before(day, lead) {
  const d = new Date(day);
  const n = Number(lead.slice(0, -1));
  if (lead.endsWith('w')) return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * n).getTime();
  // A month back from the 31st is the month's last day, not the 1st of the next.
  const back = new Date(d.getFullYear(), d.getMonth() - n, 1);
  const last = new Date(back.getFullYear(), back.getMonth() + 1, 0).getDate();
  return new Date(back.getFullYear(), back.getMonth(), Math.min(d.getDate(), last)).getTime();
}

/**
 * The task and the occasion for something that expires. Due so long before (today if that's
 * past); the occasion on the day itself, all day.
 * @param {{ kind: string, name: string, expires: number, lead: string, today: number, words: (key: string, v?: Record<string, string>) => string, expiresWords: string }} p
 *   words: the words for a key in the expire part, without its prefix
 */
export function expiryPlan(p) {
  const name = p.name.trim() || (NAMED.includes(/** @type {any} */ (p.kind)) ? p.words(`yours.${p.kind}`) : '');
  const task = ['insurance', 'warranty', 'domain'].includes(p.kind) ? p.kind : 'renew';
  const said = p.words(`occasion.${p.kind === 'warranty' ? 'warranty' : 'expires'}`, { name });
  return {
    title: p.words(`task.${task}`, { name }),
    dueAt: Math.max(p.today, before(p.expires, p.lead)),
    notes: p.words('notes', { day: p.expiresWords }),
    occasion: { title: said.charAt(0).toUpperCase() + said.slice(1), startsAt: p.expires },
  };
}
