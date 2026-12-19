// Records (modules redesign, December 16): the changes for the modules whose rows are plain
// records, one commons table per kind of row (Pets, Vaccinations, Collections...). Each
// table's fields are listed once here, with their kind and limits, and every value a form or
// a table sends is checked against that before it's written: text is trimmed and cut to its
// length, a choice must be one of its options, a date is a date, a number is in range, a link
// is https, a reference is a row's key. What doesn't pass is left empty, never guessed.
//
// Pure: no library, no screen. Screens (app/RecordsScreen.jsx) describe how rows look.

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */

/**
 * text: one line; long: several lines; choice: one of options; date: YYYY-MM-DD; datetime: a
 * moment, as UTC milliseconds (a form's local date and time is read as local); partial:
 * 1985, 1985-09 or 1985-09-09; month: YYYY-MM; time: HH:MM; whole: an integer; number: any
 * number; money: dollars and cents; check: yes or no (1 or 0); url: https only; ref: the key of
 * a row in another table (sync turns it into that row's ID); multi: keys of several rows (a form's
 * own value, never a column: which résumés an entry is on, which references an application used).
 * @typedef {{ type: 'text' | 'long' | 'choice' | 'date' | 'datetime' | 'partial' | 'month' | 'time' | 'whole' | 'number' | 'money' | 'check' | 'url' | 'ref' | 'multi',
 *   max?: number, min?: number, options?: readonly string[], required?: boolean, ref?: string, last4?: boolean, digits?: number, checks?: readonly string[] }} FieldSpec
 * checks: a text of options ticked ("Résumé, References"), each one of these (the in-depth design's checklists).
 * digits: a number written with exactly so many digits (a provider's NPI), spaces and dashes taken out.
 * @typedef {{ name: string, fields: Record<string, FieldSpec> }} TableSpec
 */

import { TABLES } from './record-tables.js';
import { SPEC } from './sync-spec.js';

export { TABLES };

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const PARTIAL = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/**
 * One value checked against its field: the value to write, or null when it's empty or
 * doesn't pass (and `ok` false when something was given that didn't pass).
 * @param {FieldSpec} f @param {unknown} v @returns {{ ok: boolean, value: string | number | null }}
 */
export function cleanValue(f, v) {
  if (f.type === 'check') return { ok: true, value: v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0 };
  if (v == null || (typeof v === 'string' && !v.trim())) return { ok: true, value: null };
  const s = typeof v === 'string' ? v.trim() : v;
  /** @param {string | number | null} value */
  const out = (value) => ({ ok: value != null, value });
  switch (f.type) {
    case 'text': {
      if (typeof s !== 'string' && typeof s !== 'number') return out(null);
      const text = String(s).replace(/\s+/g, ' ');
      if (f.digits) { const d = text.replace(/[\s-]/g, ''); return out(d.length === f.digits && /^\d+$/.test(d) ? d : null); }
      return out(f.last4 ? text.replace(/\s/g, '').slice(-4) : text.slice(0, f.max ?? 200));
    }
    case 'long': return out(typeof s === 'string' ? s.replace(/\r\n?/g, '\n').slice(0, f.max ?? 4000) : null);
    case 'choice': return out(typeof s === 'string' && (f.options ?? []).includes(s) ? s : null);
    case 'date': return out(typeof s === 'string' && DAY.test(s) ? s : null);
    case 'datetime': {
      const ms = typeof s === 'number' ? s : typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s) ? new Date(s).getTime() : NaN;
      // 1970 to 2200: anything else is a typo.
      return out(Number.isInteger(ms) && ms > 0 && ms < 7_258_118_400_000 ? ms : null);
    }
    case 'partial': return out(typeof s === 'string' && PARTIAL.test(s) ? s : null);
    case 'month': return out(typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null);
    case 'time': return out(typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : null);
    case 'url': return out(typeof s === 'string' && /^https:\/\/[^\s/$.?#][^\s]*$/i.test(s) ? s.slice(0, 2000) : null);
    case 'ref': return out(typeof s === 'string' && s.length <= 200 ? s : null);
    case 'multi': {
      const list = Array.isArray(v) ? v : typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : null;
      return { ok: Array.isArray(list), value: /** @type {any} */ (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string' && x && x.length <= 200))] : null) };
    }
    case 'whole': case 'number': case 'money': {
      const n = typeof s === 'number' ? s : Number(String(s).replace(/[$,\s]/g, ''));
      if (!Number.isFinite(n)) return out(null);
      if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return out(null);
      if (f.type === 'whole') return out(Number.isInteger(n) ? n : null);
      return out(f.type === 'money' ? Math.round(n * 100) / 100 : n);
    }
    default: return out(null);
  }
}

/**
 * A row's values, each checked: the columns to write and the ones that didn't pass (a
 * required field left empty is one). Columns the table doesn't list are dropped.
 * @param {string} table @param {Record<string, unknown>} values @param {{ partial?: boolean }} [o] partial: only the columns given
 * @returns {{ v: Record<string, string | number | null>, bad: string[] }}
 */
export function cleanRow(table, values, { partial = false } = {}) {
  const spec = TABLES[table];
  if (!spec) throw new Error(`Not a records table: ${table}`);
  /** @type {Record<string, string | number | null>} */ const v = {};
  /** @type {string[]} */ const bad = [];
  for (const [col, f] of Object.entries(spec.fields)) {
    if (partial && !(col in values)) continue;
    const r = cleanValue(f, values[col]);
    if (!r.ok) bad.push(col);
    else if (f.required && r.value == null) bad.push(col);
    v[col] = r.value;
  }
  return { v, bad };
}

/**
 * A new row: its key and the change, or the fields that didn't pass.
 * @param {string} table @param {Record<string, unknown>} values @param {number} now @param {string | null} [own] a key of its own, else a random one
 * @returns {{ key: string, changes: Change[], bad: string[] }}
 */
export function addRecord(table, values, now, own = null) {
  const { v, bad } = cleanRow(table, values);
  const key = own ?? randomKey();
  if (bad.length) return { key, changes: [], bad };
  // Empty columns aren't sent: a put of a new row needs only what it has.
  const sent = Object.fromEntries(Object.entries(v).filter(([, x]) => x != null));
  /** @type {Change[]} */ const changes = [{ o: 'put', t: table, k: key, v: { ...sent, CreatedAt: now } }];
  // A key of its own (the same artist followed on two devices is one row): the row may be there
  // already, or in the Trash, so it's also given these values and brought back.
  // Columns only a put writes (the skill a PersonSkills row is for) aren't set again.
  if (own) {
    const fixed = new Set(/** @type {{ fixed?: string[] } | undefined} */ (/** @type {any} */ (SPEC)[table])?.fixed ?? []);
    changes.push({ o: 'set', t: table, k: key, v: { ...Object.fromEntries(Object.entries(sent).filter(([c]) => !fixed.has(c))), TrashedAt: null } });
  }
  return { key, changes, bad };
}

/**
 * A row's new values (only the columns given), or the fields that didn't pass.
 * @param {string} table @param {string} key @param {Record<string, unknown>} patch
 * @returns {{ changes: Change[], bad: string[] }}
 */
export function editRecord(table, key, patch) {
  const { v, bad } = cleanRow(table, patch, { partial: true });
  if (bad.length || !Object.keys(v).length) return { changes: [], bad };
  return { changes: [{ o: 'set', t: table, k: key, v }], bad };
}

/** A row to the Trash (it comes back with Undo or from the Trash). @param {string} table @param {string | string[]} keys @param {number} now @returns {Change[]} */
export const trashRecord = (table, keys, now) => (Array.isArray(keys) ? keys : [keys]).map((k) => ({ o: 'set', t: table, k, v: { TrashedAt: now } }));

/** The next date a yearly day comes round, on or after today (birthdays, occasions). @param {string} md MM-DD @param {string} today YYYY-MM-DD */
export function nextYearly(md, today) {
  const y = Number(today.slice(0, 4));
  const [m, d] = md.split('-').map(Number);
  const on = (/** @type {number} */ year) => {
    const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
    return `${year}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
  };
  return on(y) >= today ? on(y) : on(y + 1);
}

/** Whole days from one date to another (YYYY-MM-DD). @param {string} from @param {string} to */
export const daysBetween = (from, to) => Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86_400_000);

/** A date some days on (YYYY-MM-DD). @param {string} d @param {number} days */
export const addDays = (d, days) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + days)).toISOString().slice(0, 10);

/** Today on this device, YYYY-MM-DD. @param {Date} [d] */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
