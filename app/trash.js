// The Trash as the frame writes it (db/v2/trash.js says what restoring and emptying do):
// the rows are read with the frame's queries, then sent as changes through the merge, so
// every device ends the same. Emptying deletes children before what they belong to.

import { effect } from '@preact/signals';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { pref, loaded } from './prefs.js';

const DAY = 86_400_000;
const ORDER = ['JournalEntries', 'Highlights', 'Tasks', 'Items', 'SavedViews', 'MutedWords', 'Projects', 'People', 'Sources', 'Tags', 'Categories'];

/** Keys by table, in the order deletes can be applied. @param {{ t: string, key: string }[]} rows */
function byTable(rows) {
  /** @type {Record<string, string[]>} */ const out = {};
  for (const table of ORDER) for (const r of rows) if (r.t === table) (out[table] ??= []).push(r.key);
  for (const r of rows) if (!ORDER.includes(r.t)) (out[r.t] ??= []).push(r.key);
  return out;
}

/** Takes a row out of the Trash with what went with it. @param {string} table @param {string} key */
export async function restoreRow(table, key) {
  const alongside = /** @type {{ t: string, key: string }[]} */ (await library.query('frame.trashedWith', { key }));
  await library.change(store.restored(byTable([{ t: table, key }, ...alongside])));
}

/** Deletes one row for good now, with what went with it (a source's items, except favorites). @param {string} table @param {string} key */
export async function deleteRow(table, key) {
  const alongside = /** @type {{ t: string, key: string }[]} */ (await library.query('frame.trashedWith', { key }));
  const items = table === 'Sources' ? /** @type {{ key: string }[]} */ (await library.query('frame.sourceItemsDue', { key })).map((r) => ({ t: 'Items', key: r.key })) : [];
  await library.change(store.emptied(byTable([...alongside, ...items, { t: table, key }])));
}

/** Empties the Trash of what went in before `before` (now: everything). */
export async function emptyBefore(before = Date.now() + 1) {
  const rows = /** @type {{ t: string, key: string }[]} */ (await library.query('frame.trashDue', { before }));
  if (rows.length) await library.change(store.emptied(byTable(rows)));
  return rows.length;
}

/** Empties what has been in the Trash longer than the setting says, now and every six hours. */
export function startTrashEmptying() {
  let timer = 0;
  const run = () => {
    const days = Number(pref('trash.emptyAfterDays'));
    if (days > 0) emptyBefore(Date.now() - days * DAY).catch((e) => console.error('Emptying the Trash', e));
  };
  let started = false;
  const stop = effect(() => {
    if (!loaded.value || started) return;
    started = true;
    run();
    timer = window.setInterval(run, 6 * 3600_000);
  });
  return () => { stop(); clearInterval(timer); };
}
