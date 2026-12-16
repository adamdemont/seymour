// What saving a records-screen form writes (app/RecordsScreen.jsx), apart from the screen, so
// the form and a spreadsheet import (app/ImportPanel.jsx) save a row the same way: hidden fields
// cleared, the tab's `before`, form-only values checked and handed to `after`, a typed name for a
// ref matched to its row or made into one, then the row itself.

import { TABLES, addRecord, editRecord, cleanValue } from '../db/v2/records.js';

/** @typedef {import('@db/v2/store.js').Change} Change */
/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */

/** The key of a row made from a typed name: the same name gives the same key on every device. @param {string} prefix @param {string} name */
export const createdKey = (prefix, name) => `${prefix}:${name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unnamed'}`;

/**
 * The changes that save a form's values as a row of the tab's table (a new one, or `row`).
 * `made` collects the rows typed names made, across several saves (an import's rows naming
 * the same organization make it once), and picks gains them as they're made.
 * @param {import('./RecordsScreen.jsx').RecordTab} tab @param {{ [col: string]: any }} v
 * @param {any | null} row @param {Picks} picks @param {number} now
 * @param {Map<string, string>} [made] keys made so far, by "<table> <lowercase name>"
 * @returns {{ bad: string[], key: string, changes: Change[], values: { [col: string]: any }, typed: { [col: string]: string }, created: string[] }}
 */
export function recordChanges(tab, v, row, picks, now, made = new Map()) {
  const spec = TABLES[tab.table];
  const none = { key: '', changes: [], values: v, typed: {}, created: [] };
  /** @type {{ [col: string]: any }} */ let values = { ...v };
  for (const f of tab.fields) if (f.show && !f.show(v)) values[f.col] = null;
  if (tab.before) values = tab.before(values, row, picks);
  for (const f of tab.fields) if (row && f.addOnly) delete values[f.col];
  // Values that aren't the table's columns: checked, then kept for `after`.
  /** @type {{ [col: string]: any }} */ const extra = {};
  /** @type {string[]} */ const wrong = [];
  for (const f of tab.fields) {
    if (!f.virtual) continue;
    const c = f.show && !f.show(v) ? { ok: true, value: null } : cleanValue(f.virtual, values[f.col]);
    if (!c.ok) wrong.push(f.col);
    extra[f.col] = c.value;
    delete values[f.col];
  }
  if (wrong.length) return { ...none, bad: wrong };
  // A name typed for a ref: the row of that name, or a new one.
  /** @type {Change[]} */ const changes = [];
  /** @type {{ [col: string]: string }} */ const typed = {};
  /** @type {string[]} */ const created = [];
  for (const f of tab.fields) {
    if (!f.create || values[f.col] == null) continue;
    const name = String(values[f.col]).trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!name) { values[f.col] = null; continue; }
    typed[f.col] = name;
    const list = picks[f.pick ?? ''] ?? [];
    const found = list.find((p) => p.name.toLowerCase() === name.toLowerCase())?.key ?? made.get(`${f.create.table} ${name.toLowerCase()}`);
    if (found) { values[f.col] = found; continue; }
    /** @type {string} */ let key;
    /** @type {{ [col: string]: unknown } | null} */ let put;
    if (f.create.values) {
      // A row from a list: what's typed must be on it.
      const listed = f.create.values(name);
      if (!listed) { wrong.push(f.col); continue; }
      key = listed.key;
      put = list.some((p) => p.key === key) ? null : listed.values;
    } else {
      key = f.create.key ? f.create.key(name, picks) : createdKey(f.create.prefix, name);
      const extra = typeof f.create.extra === 'function' ? f.create.extra(name, picks) : f.create.extra ?? {};
      put = list.some((p) => p.key === key) ? null : { ...extra, ...(f.create.col ? { [f.create.col]: name } : {}) };
    }
    if (put && ![...made.values()].includes(key)) {
      // The rows a new one needs first (a doctor's person, a place's organization).
      changes.push(...(f.create.also?.(name, picks, now) ?? []));
      changes.push({ o: 'put', t: f.create.table, k: key, v: { ...put, TrashedAt: null, CreatedAt: now } });
      created.push(`${f.create.table} ${key}`);
    }
    made.set(`${f.create.table} ${name.toLowerCase()}`, key);
    values[f.col] = key;
  }
  if (wrong.length) return { ...none, bad: wrong };
  // A picked ref's name, for the title in the message (the row's own query isn't read yet).
  for (const f of tab.fields) if (f.pick && !f.create && spec.fields[f.col]?.type === 'ref' && values[f.col] != null) typed[f.col] = (picks[f.pick] ?? []).find((p) => p.key === values[f.col])?.name ?? '';
  const r = row ? { key: row.key, ...editRecord(tab.table, row.key, values) } : addRecord(tab.table, values, now, tab.keyOf?.(v, picks) ?? null);
  if (r.bad.length) return { ...none, bad: r.bad };
  const also = tab.after?.(r.key, { ...values, ...extra }, row, picks) ?? [];
  const first = tab.first?.({ ...values, ...extra }, row, picks) ?? [];
  return { bad: [], key: r.key, changes: [...first, ...changes, ...r.changes, ...also], values, typed, created };
}
