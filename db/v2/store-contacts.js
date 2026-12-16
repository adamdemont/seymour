// Contacts changes (Personal; modules redesign, December 15), on commons 1.20.0's Contacts and
// Interactions. A contact is a People row you keep in touch with: its key is "contact:<person
// key>", so marking the same person on two devices is one row. Each time you were in touch is
// an Interactions row. Contacts.ReachOutEveryDays (1 to 3650) says how often you'd like to
// be; when the next time falls is worked out from the latest interaction, never stored.

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */

export const RELATIONSHIPS = /** @type {const} */ (['Family', 'Friend', 'Coworker', 'Client', 'Mentor', 'Recruiter', 'Other']);
export const INTERACTION_TYPES = /** @type {const} */ (['Call', 'Message', 'Email', 'Coffee', 'Meeting', 'Event', 'Other']);
/** How often, in days, offered in the form (empty = no reminder). */
export const CADENCES = /** @type {const} */ ([7, 14, 30, 91, 182, 365]);

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string | null} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const day = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const every = (/** @type {unknown} */ n) => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 3650 ? n : null);

/** A contact's key from its person's. @param {string} personKey */
export const contactKey = (personKey) => `contact:${personKey}`;

/**
 * Someone to keep in touch with: a person you already have, or a new one by name.
 * @param {{ name: string, personKey?: string | null, relationship: string, every?: number | null }} c @param {number} now
 */
export function addContact(c, now) {
  /** @type {Change[]} */
  const changes = [];
  let personKey = c.personKey ?? null;
  if (!personKey) {
    personKey = randomKey();
    changes.push({ o: 'put', t: 'People', k: personKey, v: { Name: c.name.trim().replace(/\s+/g, ' ').slice(0, 200), CreatedAt: now } });
  }
  const key = contactKey(personKey);
  changes.push({ o: 'put', t: 'Contacts', k: key, v: { PersonID: personKey, Relationship: oneOf(RELATIONSHIPS, c.relationship, 'Other'), ReachOutEveryDays: every(c.every), TrashedAt: null, CreatedAt: now } });
  return { key, personKey, changes };
}

/** A new relationship or how often. @param {string} key @param {{ relationship: string, every?: number | null }} c */
export const editContact = (key, c) => /** @type {Change[]} */ ([{ o: 'set', t: 'Contacts', k: key, v: { Relationship: oneOf(RELATIONSHIPS, c.relationship, 'Other'), ReachOutEveryDays: every(c.every) } }]);

/**
 * A time you were in touch.
 * @param {{ personKey: string, type: string, date: string, notes?: string | null }} i @param {number} now
 */
export function logInteraction(i, now) {
  const key = randomKey();
  const date = day(i.date);
  if (!date) throw new Error('logInteraction: date must be YYYY-MM-DD');
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'Interactions', k: key, v: {
    PersonID: null, ContactPersonID: i.personKey, InteractionType: oneOf(INTERACTION_TYPES, i.type, 'Other'), InteractionDate: date, Notes: cut(i.notes, 2000), CreatedAt: now,
  } }]) };
}

/** A contact or an interaction to the Trash. @param {'Contacts' | 'Interactions'} table @param {string} key @param {number} now */
export const trashRow = (table, key, now) => /** @type {Change[]} */ ([{ o: 'set', t: table, k: key, v: { TrashedAt: now } }]);

const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000);

/**
 * Days until you meant to be in touch again (0 or less = now), or null with no reminder set.
 * Never in touch yet counts as now.
 * @param {string | null} last the latest interaction's date @param {number | null} everyDays @param {string} today YYYY-MM-DD
 */
export function dueIn(last, everyDays, today) {
  if (!everyDays) return null;
  if (!last || !/^\d{4}-\d{2}-\d{2}/.test(last)) return 0;
  return dayNumber(last) + everyDays - dayNumber(today);
}

/**
 * People from a contacts file (core/vcard.js) as contacts, with their birthdays and
 * anniversaries as yearly Occasions (Gifts). Someone you already have by name is not made
 * twice: they become a contact if they aren't one, and get a date only if they have none of
 * that kind. Returns every row it made, so Undo can put them all in the Trash.
 * @param {{ name: string, birthday: { year: number | null, md: string } | null, anniversary: { year: number | null, md: string } | null }[]} cards
 * @param {{ key: string, name: string, contact: number, birthday: number, anniversary: number }[]} known people you have, by name
 * @param {{ relationship: string, dates: boolean, remind: number, words: { birthday: (name: string) => string, anniversary: (name: string) => string } }} o
 * @param {number} now
 */
export function importContacts(cards, known, o, now) {
  /** @type {Change[]} */
  const changes = [];
  /** @type {{ t: string, k: string }[]} */
  const made = [];
  const byName = new Map(known.map((p) => [p.name.trim().replace(/\s+/g, ' ').toLowerCase(), p]));
  let added = 0, dates = 0;
  for (const c of cards) {
    const had = byName.get(c.name.toLowerCase());
    let personKey = had?.key ?? null;
    if (!personKey) {
      personKey = randomKey();
      changes.push({ o: 'put', t: 'People', k: personKey, v: { Name: c.name, CreatedAt: now } });
      made.push({ t: 'People', k: personKey });
    }
    if (!had?.contact) {
      const key = contactKey(personKey);
      changes.push({ o: 'put', t: 'Contacts', k: key, v: { PersonID: personKey, Relationship: oneOf(RELATIONSHIPS, o.relationship, 'Other'), ReachOutEveryDays: null, TrashedAt: null, CreatedAt: now } });
      made.push({ t: 'Contacts', k: key });
      added++;
    }
    if (!o.dates) continue;
    for (const [kind, d] of /** @type {const} */ ([['Birthday', c.birthday], ['Anniversary', c.anniversary]])) {
      if (!d || (kind === 'Birthday' ? had?.birthday : had?.anniversary)) continue;
      const key = randomKey();
      changes.push({ o: 'put', t: 'Occasions', k: key, v: {
        PersonID: personKey, Name: (kind === 'Birthday' ? o.words.birthday : o.words.anniversary)(c.name).slice(0, 200), OccasionType: kind,
        OccasionDate: d.year ? `${d.year}-${d.md}` : null, MonthDay: d.md, RemindDaysBefore: o.remind, CreatedAt: now,
      } });
      made.push({ t: 'Occasions', k: key });
      dates++;
    }
  }
  return { changes, made, added, dates };
}

/** Undo an import: everything it made goes to the Trash. @param {{ t: string, k: string }[]} made @param {number} now */
export const unimport = (made, now) => /** @type {Change[]} */ (made.map((m) => ({ o: 'set', t: m.t, k: m.k, v: { TrashedAt: now } })));
