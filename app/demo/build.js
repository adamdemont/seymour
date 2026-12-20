// Demo Mode's builder (docs/demo.md): fills the demo library so every module's every tab has rows. It
// walks the modules as the app itself has them at that moment — every records module (app/records)
// and every module of the design (app/spec/manifest.js through specModule) — so a module, tab or
// column added later gets rows with nothing written for it. For each tab that has no rows yet, it
// makes a few, saved exactly as that tab's own form saves them (app/record-save.js): the tab's
// defaults, then the design's sample rows for that tab (pop culture first, app/demo/design-rows.js),
// then a value worked out from each column's kind and name (app/demo/values.js), names typed for
// the rows they name (a person, an organization), and picks of rows made earlier. What it couldn't
// fill is listed (missing), so the browser test can say which tab came out empty.

import { TABLES, cleanValue, addRecord } from '../../db/v2/records.js';
import { QUERIES } from '../../db/v2/queries.js';
import { recordChanges } from '../record-save.js';
import { SPEC_MODULES } from '../spec/manifest.js';
import { specModule } from '../spec/SpecScreen.jsx';
import { withFormExtras } from '../spec/form-extras-apply.js';
import { loadList } from '../spec/lists.js';
import { OWN_FILES } from '../spec/own.js';
import { DESIGN_ROWS } from './design-rows.js';
import { demoValue, bankFor, PEOPLE, KINGDOMS } from './values.js';
import { loadAirports } from '../airports.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */

/** Values common lists hold (airport codes), tried for a field whose row comes from a list. */
const LISTED = ['CMH', 'LAX', 'JFK', 'SYD', 'ORD', 'LHR'];
const NEED = Symbol('need');
/** A moment as a form's date-and-time input gives it: local, to the minute. @param {number} ms */
const localText = (ms) => { const d = new Date(ms); const p = (/** @type {number} */ n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

/** Rows made on each tab that has none. */
export const PER_TAB = 3;

/** Every records module the app has: the hand-built ones, found by their shape, and the design's. @returns {Promise<RecordModule[]>} */
export async function allModules() {
  /** @type {RecordModule[]} */ const out = [];
  // @ts-expect-error Vite's import.meta.glob: every file there, each loaded when asked for.
  const files = /** @type {Record<string, () => Promise<any>>} */ (import.meta.glob('../records/*.jsx'));
  for (const load of Object.values(files)) {
    const mod = /** @type {Record<string, any>} */ (await load());
    for (const x of Object.values(mod)) if (x && typeof x === 'object' && typeof x.id === 'string' && Array.isArray(x.tabs) && x.tabs.every((/** @type {any} */ t) => t && typeof t.query === 'string')) out.push(withFormExtras(x));
  }
  for (const M of SPEC_MODULES) {
    const names = [...new Set(M.tabs.flatMap((x) => x.fields.map((f) => f.list ?? '').filter(Boolean)))];
    const lists = new Map(await Promise.all(names.map(async (n) => /** @type {const} */ ([n, await loadList(n).catch(() => [])]))));
    const file = /** @type {Record<string, () => Promise<{ default: any }>>} */ (OWN_FILES)[M.sid];
    const own = file ? (await file().catch(() => ({ default: {} }))).default : {};
    out.push(specModule(M, /** @type {any} */ (lists), own));
  }
  // A field picked from a standard list by name (the forms pass's fields) gets that list, so its sample is one of it.
  for (const m of out) for (const T of m.tabs) for (const f of T.fields) if (f.list && !f.choices) f.choices = await loadList(f.list).catch(() => []);
  // One of each (a module two screens share appears once).
  return [...new Map(out.map((m) => [m.id, m])).values()];
}

const isTypedName = (/** @type {any} */ f) => Boolean(f.create);

/**
 * One demo row's form values for a tab: what its form would hold after a person filled it in.
 * @param {RecordModule} m @param {RecordTab} T @param {number} i @param {Record<string, { key: string, name: string }[]>} picks @param {Date} today
 */
export function formValues(m, T, i, picks, today) {
  const spec = TABLES[T.table];
  const exact = DESIGN_ROWS[`${m.id}.${T.id}`];
  const design = exact ?? DESIGN_ROWS[`@${T.table}`] ?? [];
  const row = design.length ? design[i % design.length] : {};
  // Each tab starts at its own place in the banks, so two tabs that make rows by name (Medical's doctors,
  // Dental's dentists) don't make the same row twice with different values.
  const o = [...`${m.id}.${T.id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  /** @type {Record<string, any>} */ const v = { ...(T.defaults?.([], picks) ?? {}) };
  /** @type {{ col: string, table: string }[]} */ const need = [];
  for (const f of T.fields) {
    const fs = f.virtual ?? spec?.fields[f.col];
    if (!fs || f.importOnly) continue;
    const given = row[f.col];
    const options = f.options ?? fs.options;
    if (fs.type === 'ref' || f.create) {
      // A name typed for the row it names, or a row made earlier picked.
      if (f.create?.values) {
        // A row from a list (an airport from its code): the design's value, what the field suggests, or a common one.
        const tries = [given, ...(f.suggest?.(String(given ?? ''), picks) ?? []).map((x) => x.value), ...LISTED].filter((x) => typeof x === 'string' && x);
        const hit = tries.slice(i).find((x) => f.create?.values?.(String(x))) ?? tries.find((x) => f.create?.values?.(String(x)));
        if (hit) v[f.col] = hit;
      } else if (isTypedName(f)) {
        const ref = f.create?.table ?? '';
        // A name from another module's rows of the same table (a bird, in Flora) would name the wrong kind of row.
        const ours = Boolean(exact) && typeof given === 'string' && given && !/^\d+$/.test(given) && (row._pop || !/People|Contacts/.test(ref));
        const extra = typeof f.create?.extra === 'object' ? /** @type {Record<string, any>} */ (f.create.extra) : {};
        const bank = KINGDOMS[extra.Kingdom] ?? (extra.Kingdom ? KINGDOMS.Bacteria : bankFor(ref));
        v[f.col] = ours ? given : String(bank[(i * 5 + o) % bank.length] ?? PEOPLE[i]);
      } else if (f.choices?.length) {
        v[f.col] = f.choices.find((c) => c[0] === given || c[1] === given)?.[0] ?? demoValue(T.table, f.col, { type: 'text' }, i, { today, choices: f.choices });
      } else {
        const list = picks[f.pick ?? ''] ?? [];
        if (list.length) v[f.col] = (list.find((p) => p.name === given) ?? list[i % list.length]).key;
        else if (fs.type === 'ref' && fs.ref && fs.required && TABLES[fs.ref]) need.push({ col: f.col, table: fs.ref });
      }
      continue;
    }
    // A name or title from the design's everyday sample person gives way to a pop culture one (Adam, December 20).
    const named = fs.type === 'text' && !row._pop && /(Name|Title)$/.test(f.col) && !/(Org|Company|Brand)/.test(f.col);
    if (!named && given != null && given !== '' && !(f.col in v && fs.type === 'choice' && !options?.includes(String(given)))) {
      const c = cleanValue(options ? { ...fs, options } : fs, fs.type === 'check' ? /^(yes|true|1|y)$/i.test(String(given)) : given);
      // Words and names come from the pop culture bank unless the design's row is one of ours (DESIGN_ROWS puts those first).
      if (c.ok && c.value != null) { v[f.col] = c.value; continue; }
    }
    if (v[f.col] != null && v[f.col] !== '') continue; // the tab's own default (a status, today's date)
    const x = demoValue(T.table, f.col, options ? { ...fs, options } : fs, fs.type === 'text' ? i + o : i, { today, choices: f.choices, checks: f.checks });
    // A form's own date and time is typed as the device's local time (a flight's Leaves), as the input gives it.
    if (x != null) v[f.col] = f.virtual && fs.type === 'datetime' && typeof x === 'number' ? localText(x) : x;
  }
  // A place typed as words keeps its words; its key stays empty (Find matches it in the app).
  // `need`: required picks with nothing to pick yet (a certification), made by the builder first.
  return Object.defineProperty(v, NEED, { value: need, enumerable: false });
}

/** A row of a table nothing else fills (a certification a résumé line picks), from its fields alone. @param {string} table @param {number} i @param {Date} today @param {number} now */
function plainRow(table, i, today, now) {
  const spec = TABLES[table];
  /** @type {Record<string, any>} */ const v = {};
  for (const [col, f] of Object.entries(spec.fields)) {
    if (f.type === 'ref') continue;
    const x = demoValue(table, col, f, i, { today });
    if (x != null) v[col] = x;
  }
  const name = Object.keys(spec.fields).find((c) => /Name$|^Title$/.test(c) && spec.fields[c].type === 'text');
  if (name) v[name] = String(bankFor(table)[(i * 3) % bankFor(table).length]);
  return addRecord(table, v, now, `demo:${table}:${i}`);
}

/** Ways to vary a row that its tab doesn't show yet (Reading, not Want to read; a trip that's over). @param {RecordTab} T @param {Record<string, any>} v */
function* variants(T, v) {
  const spec = TABLES[T.table];
  const kind = (/** @type {any} */ f) => (f.virtual ?? spec.fields[f.col])?.type;
  const dated = T.fields.filter((f) => ['date', 'datetime', 'month', 'partial'].includes(kind(f)));
  const shift = (/** @type {number} */ days) => Object.fromEntries(dated.map((f) => {
    const k = kind(f);
    const ms = Date.now() + days * 86_400_000 + dated.indexOf(f) * 3_600_000;
    return [f.col, k === 'datetime' ? (f.virtual ? localText(ms) : ms) : k === 'month' ? new Date(ms).toISOString().slice(0, 7) : new Date(ms).toISOString().slice(0, 10)];
  }));
  if (dated.length) { yield { ...v, ...shift(-120) }; yield { ...v, ...shift(30) }; }
  const choices = T.fields.filter((f) => kind(f) === 'choice').sort((a, b) => Number(!/Status|Stage|Kind|Type/.test(a.col)) - Number(!/Status|Stage|Kind|Type/.test(b.col))).slice(0, 3);
  for (const f of choices) for (const o of (f.options ?? (f.virtual ?? spec.fields[f.col])?.options ?? []).slice(0, 10)) {
    yield { ...v, [f.col]: o };
    if (dated.length) yield { ...v, [f.col]: o, ...shift(-120) };
  }
  // Yes-or-no columns, the form's and the table's own (a note in Archive is IsArchived).
  for (const col of Object.keys(spec.fields).filter((c) => spec.fields[c].type === 'check')) yield { ...v, [col]: 1 };
}

/**
 * Fills every tab that has no rows. Writes through `change`, telling `progress` as it goes.
 * @param {{ query: (name: string) => Promise<any>, change: (c: any[]) => Promise<any> }} lib
 * @param {{ now?: number, progress?: (done: number, total: number) => void, modules?: RecordModule[] }} [o]
 * @returns {Promise<{ filled: string[], missing: { tab: string, why: string }[] }>}
 */
export async function fillTabs(lib, { now = Date.now(), progress = () => {}, modules } = {}) {
  const all = modules ?? await allModules();
  await loadAirports().catch(() => {}); // a flight's airports come from this list
  const today = new Date(now);
  const tabs = all.flatMap((m) => m.tabs.filter((T) => !T.view || T.fields?.length).map((T) => ({ m, T })));
  /** @type {string[]} */ const filled = [];
  /** @type {{ tab: string, why: string }[]} */ const missing = [];
  const shows = async (/** @type {RecordTab} */ T) => { const r = /** @type {any[]} */ (await lib.query(T.query).catch(() => [])); return (T.filter ? r.filter(T.filter) : r).length > 0; };
  // Twice: a tab that picks rows another tab makes (an invoice's payments, a contract's duties) fills on the second pass.
  for (const pass of [0, 1]) {
    let done = 0;
    for (const { m, T } of tabs) {
      progress(done++ + pass * tabs.length, tabs.length * 2);
      const id = `${m.id}.${T.id}`;
      if (!QUERIES[T.query] || !TABLES[T.table]) continue;
      if (await shows(T)) { if (pass === 1 && !filled.includes(id)) filled.push(id); continue; }
      /** @type {Record<string, { key: string, name: string }[]>} */ const picks = {};
      const loadPicks = async () => { for (const q of new Set([...(m.picks ?? []), ...T.fields.map((f) => f.pick).filter(Boolean)])) picks[/** @type {string} */ (q)] = await lib.query(/** @type {string} */ (q)).catch(() => []); };
      await loadPicks();
      /** @type {Map<string, string>} */ const made = new Map();
      let why = '';
      /** Saves one row as the tab's form would; the reason it couldn't, or ''. @param {Record<string, any>} v @param {string} key */
      const save = async (v, key) => {
        try {
          const tab = { ...T, keyOf: (/** @type {any} */ x, /** @type {any} */ p) => T.keyOf?.(x, p) ?? key };
          let r = recordChanges(tab, v, null, picks, now, made);
          if (r.bad.length) { for (const col of r.bad) v[col] = null; r = recordChanges(tab, v, null, picks, now, made); }
          if (r.bad.length) return `refused ${r.bad.join(', ')}`;
          await lib.change(r.changes);
          return '';
        } catch (e) { return `threw ${String(/** @type {any} */ (e)?.message ?? e)}`; }
      };
      for (let i = 0; i < PER_TAB; i += 1) {
        const v = formValues(m, T, i, picks, today);
        const need = /** @type {{ col: string, table: string }[]} */ (/** @type {any} */ (v)[NEED] ?? []);
        if (need.length) {
          // Rows a required pick needs first, then picked.
          for (const n of need) { const r = plainRow(n.table, i, today, now); if (!r.bad.length) await lib.change(r.changes).catch(() => {}); }
          await loadPicks();
          Object.assign(v, formValues(m, T, i, picks, today));
        }
        why = (await save(v, `demo:${m.id}:${T.id}:${i}`)) || why;
      }
      // Not shown yet: the row varied until the tab shows one (a status, dates in the past).
      if (!(await shows(T))) {
        let k = 0;
        for (const v of variants(T, formValues(m, T, 0, picks, today))) {
          if (k > 40) break;
          const w = await save({ ...v }, `demo:${m.id}:${T.id}:v${k++}`);
          if (w) why = w; else if (await shows(T)) break;
        }
      }
      if (await shows(T)) { if (!filled.includes(id)) filled.push(id); } else if (pass === 1) missing.push({ tab: id, why: why || 'its query shows none of the rows made' });
    }
  }
  progress(1, 1);
  return { filled, missing };
}
