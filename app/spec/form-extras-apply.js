// The forms pass's fields on the app's own hand-built forms (Adam, December 20: "the number of relevant
// form fields for each form"): app/spec/form-extras.js (written by scripts/spec-app.mjs from
// design/everything/specs/forms.js) lists, by module and tab, the fields each form adds; this puts them
// at the end of that tab's form, in their kind, the way the design's own modules' fields are made
// (app/spec/SpecScreen.jsx): a standard list to pick from, options with words, a name typed that makes
// the row it names, under More details when the experts said so. A field the module already has is
// left as the module made it.

import { QUERIES } from '@db/v2/queries.js';
import { TABLES } from '@db/v2/records.js';
import { FORM_EXTRAS } from './form-extras.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */

/** The key prefix of a row a typed name makes, where the app has one already (as app/spec/SpecScreen.jsx). */
const PREFIX = /** @type {Record<string, string>} */ ({ People: 'person', Organizations: 'org', Establishments: 'place', Brands: 'brand', Skills: 'skill' });

/** Whether a module has fields from the forms pass. @param {string} id */
export const hasExtras = (id) => Object.keys(FORM_EXTRAS).some((k) => k.startsWith(`${id}.`));

/**
 * A module with the forms pass's fields added to its tabs' forms (the same module when it has none).
 * @param {RecordModule} m @returns {RecordModule}
 */
export function withFormExtras(m) {
  if (!hasExtras(m.id)) return m;
  const picks = new Set(m.picks ?? []);
  const tabs = m.tabs.map((tab) => {
    const extra = FORM_EXTRAS[/** @type {keyof typeof FORM_EXTRAS} */ (`${m.id}.${tab.id}`)];
    const table = TABLES[tab.table];
    if (!extra || !table || tab.addable === false) return tab;
    const have = new Set(tab.fields.map((f) => f.col));
    /** @type {FormField[]} */ const add = [];
    for (const f of extra) {
      if (have.has(f.col) || !table.fields[f.col]) continue;
      /** @type {FormField} */ const ff = { col: f.col, hint: f.hint, table: f.card ? undefined : false };
      if (f.kind === 'pick') ff.words = true;
      if (f.kind === 'checks') { ff.checks = f.options; ff.words = true; }
      if (f.list) ff.list = f.list;
      if (f.kind === 'long') ff.wide = true;
      if (f.adv) ff.more = true;
      if (f.ref && table.fields[f.col].type === 'ref') {
        const q = `spec.names.${f.ref}`;
        if (!QUERIES[q]) continue;
        ff.pick = q; picks.add(q);
        if (f.refName) ff.create = { table: f.ref, col: f.refName, prefix: PREFIX[f.ref] ?? f.ref.toLowerCase() };
      }
      add.push(ff);
    }
    return add.length ? { ...tab, fields: [...tab.fields, ...add] } : tab;
  });
  return { ...m, tabs, picks: [...picks] };
}
