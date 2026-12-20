// The design's new modules on the shared records screen (Adam, December 19): each module of
// app/spec/manifest.js (written by scripts/spec-app.mjs from the expert teams' design) becomes a
// records module — tabs with counts, cards, overlay forms, the Table view, the Trash with Undo —
// with every field the design lists, in its kind: dropdowns of the standard lists (states,
// countries, job titles…), names typed that make the row they name (a person, an organization),
// options as the design words them. A module's own code (app/spec/modules.js) adds what the
// design works out (sums, due dates, views, tools) and what a pick fills in or links to.
// Nothing is shown that doesn't work: a tab that sums others, a worked-out column and a tool
// appear only once their code does.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { RecordsScreen, day, moment, dollars } from '../RecordsScreen.jsx';
import { TABLES } from '@db/v2/records.js';
import { QUERIES } from '@db/v2/queries.js';
import { SPEC_MODULES } from './manifest.js';
import { loadList, socOf } from './lists.js';
import { linksFor, fillsFor, loadStateLinks } from './form-rules.js';
import { OWN } from './modules.js';
import { OWN_FILES } from './own.js';

/** Standard lists a typed name is looked up in, by the design's source or by table and column (app/spec/lists.js). */
const LOOKUPS = /** @type {Record<string, string>} */ ({ rxnorm: 'medicationNames', 'Medications.Name': 'medicationNames' });
import { ToolStrip, FreeHelp } from './Tools.jsx';

/** @typedef {import('./manifest.js').SpecModule} SpecModule */
/** @typedef {import('./manifest.js').SpecField} SpecField */
/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {readonly (readonly [string, string])[]} Choices */

/** The key prefix of a row a typed name makes, where the app has one already. */
const PREFIX = /** @type {Record<string, string>} */ ({ People: 'person', Organizations: 'org', Establishments: 'place', Brands: 'brand', Skills: 'skill' });
/** Date columns whose coming or past date is worth a badge. */
const DUE = /(Due|Expires|Expiration|Renew|Deadline|Ends|EndDate|NextAt|Next[A-Z]|ReviewDate|FollowUp|Until|By$)/;

export const byId = new Map(SPEC_MODULES.map((m) => [m.sid, m]));

/** A value as a card shows it. @param {SpecField} f @param {any} r @param {Map<string, Choices>} lists @param {string} sid */
function shown(f, r, lists, sid) {
  const v = r[f.col];
  if (v == null || v === '') return null;
  const label = t(`frame.${sid}.f.${f.as ?? f.col}`);
  switch (f.kind) {
    case 'ref': return r[`${f.col}Name`] ?? null;
    case 'date': case 'month': return `${label}: ${day(v)}`;
    case 'datetime': return moment(v);
    case 'money': return `${label}: ${dollars(v)}`;
    case 'pct': return `${label}: ${v}%`;
    case 'rating': return '★'.repeat(Math.max(0, Math.min(5, Number(v)))) || null;
    case 'bool': return v === 1 ? label : null;
    case 'url': case 'file': return null;
    case 'last4': return `${label}: …${v}`;
    case 'long': return null;
    case 'int': case 'num': case 'year': case 'dur': return `${label}: ${v}`;
    default: {
      const list = f.list ? lists.get(f.list) : null;
      return list ? list.find((c) => c[0] === v)?.[1] ?? String(v) : String(v);
    }
  }
}

/** Days from today to a date (negative when past). @param {string} d */
const daysTo = (d) => Math.round((new Date(`${d.slice(0, 10)}T12:00:00`).getTime() - new Date(new Date().toDateString()).getTime() - 12 * 3_600_000) / 86_400_000);

/**
 * The records module for one of the design's modules.
 * @param {SpecModule} M @param {Map<string, Choices>} lists @param {import('./modules.js').OwnCode} [loaded] the module's own code (app/spec/own/<id>.jsx)
 * @returns {RecordModule}
 */
export function specModule(M, lists, loaded) {
  const own = loaded ?? OWN[M.sid] ?? {};
  const picks = new Set();
  /** @type {RecordTab[]} */ const tabs = [];
  for (const T of M.tabs) {
    const mine = own.tabs?.[T.id] ?? {};
    if (!T.query && !mine.query) continue; // a tab that sums others up shows once its code does (own.tabs[id].view)
    const query = mine.query ?? /** @type {string} */ (T.query);
    if (!QUERIES[query] || !TABLES[T.table]) continue;
    const table = TABLES[T.table];
    /** @type {FormField[]} */ const fields = [];
    for (const f of T.fields) {
      if (f.calc || !table.fields[f.col]) continue;
      /** @type {FormField} */ const ff = { col: f.col, as: f.as, hint: f.hint, table: f.card || f.req ? undefined : false };
      if (f.kind === 'pick') ff.words = true;
      if (f.kind === 'checks') { ff.checks = f.options; ff.words = true; }
      if (f.list) ff.choices = lists.get(f.list) ?? [];
      if (f.ref && table.fields[f.col].type === 'ref') {
        const q = `spec.names.${f.ref}`;
        if (QUERIES[q]) {
          ff.pick = q; picks.add(q);
          if (f.refName) ff.create = { table: f.ref, col: f.refName, prefix: PREFIX[f.ref] ?? f.ref.toLowerCase(), ...(f.refStarts ? { extra: f.refStarts } : {}) };
        }
      }
      if (f.kind === 'long') ff.wide = true;
      // Commons' columns the design didn't ask for, and the design's own "adv" ones: under More details.
      if (f.adv) ff.more = true;
      // A name a standard list knows (December 20, commons 1.31): medicine names from RxNorm, as you type.
      const look = LOOKUPS[f.auto ?? ''] ?? LOOKUPS[`${f.ref ?? T.table}.${f.refName ?? f.col}`];
      if (look) ff.lookup = look;
      // A file is a link to where it's kept (your Drive, Dropbox or iCloud), said in its box.
      if (f.kind === 'file') ff.placeholder = t('frame.form.ph.file');
      if (f.addOnly) ff.addOnly = true;
      if (f.kind === 'place' && f.place && table.fields[f.place]) ff.place = f.place;
      const fills = fillsFor(f, T.fields, { socOf });
      if (fills) ff.fills = fills;
      Object.assign(ff, mine.fields?.[f.col] ?? {});
      fields.push(ff);
    }
    const nameF = T.fields.find((f) => f.col === T.nameCol);
    const card = T.fields.filter((f) => (f.card || f.req) && f.col !== T.nameCol && !f.priv && !f.calc && table.fields[f.col]);
    const urls = T.fields.filter((f) => (f.kind === 'url' || f.kind === 'file') && table.fields[f.col]);
    const dues = T.fields.filter((f) => (f.kind === 'date' || f.kind === 'month') && DUE.test(f.col) && table.fields[f.col]);
    const longs = T.fields.filter((f) => f.kind === 'long' && f.card && table.fields[f.col]);
    /** @type {RecordTab} */
    const tab = {
      id: T.id, table: T.table, query, icon: T.icon, fields,
      title: (r, typed) => {
        const v = nameF?.kind === 'ref' ? r[`${T.nameCol}Name`] ?? typed?.[T.nameCol] : r[T.nameCol];
        const list = nameF?.list ? lists.get(nameF.list) : null;
        return String((list ? list.find((c) => c[0] === v)?.[1] : null) ?? v ?? typed?.[T.nameCol] ?? '');
      },
      meta: (r) => card.slice(0, 6).map((f) => shown(f, r, lists, M.sid)),
      text: longs.length ? (r) => r[longs[0].col] : undefined,
      links: (r) => urls.map((f) => r[f.col] && { href: r[f.col], text: t(`frame.${M.sid}.f.${f.as ?? f.col}`) }),
      badges: (r) => dues.map((f) => {
        const v = r[f.col];
        if (typeof v !== 'string' || v.length < 10) return null;
        const n = daysTo(v);
        if (n < 0) return { text: t('frame.spec.past', { what: t(`frame.${M.sid}.f.${f.as ?? f.col}`), date: day(v) }), tone: /** @type {const} */ ('bad') };
        if (n <= 30) return { text: t('frame.spec.soon', { what: t(`frame.${M.sid}.f.${f.as ?? f.col}`), date: day(v) }), tone: /** @type {const} */ ('warn') };
        return null;
      }),
      tone: (r) => {
        const n = dues.map((f) => (typeof r[f.col] === 'string' && r[f.col].length >= 10 ? daysTo(r[f.col]) : null)).filter((x) => x != null);
        return n.some((x) => /** @type {number} */ (x) < 0) ? 'bad' : n.some((x) => /** @type {number} */ (x) <= 30) ? 'warn' : null;
      },
      // Pages worth opening for what the form says so far (a state's jobs, a job title's pay): app/spec/form-rules.js.
      formLinks: (v) => linksFor(M.group, T.fields, v, { socOf, label: (list, value) => lists.get(list)?.find((c) => c[0] === value)?.[1] ?? null }).map((l) => ({ href: l.href, text: t(l.word, l.vars) })),
      // A new row says which tab it's from (a shared table), or starts as the tab shows (a retirement account, a camera's Belongings row).
      before: T.shared || T.sets ? (v, row) => (row ? v : { ...v, ...(T.shared ? { RowTab: `${M.sid}.${T.id}` } : {}), ...(T.sets ?? {}) }) : undefined,
      // A status starts at its first option (Active, Not started, Planned); so does any other choice the form needs.
      // A yes-or-no that starts as yes is ticked.
      // Commons' own default comes first (a lease starts Active, rent is due on the 1st).
      defaults: () => ({
        ...Object.fromEntries(T.fields.filter((f) => f.kind === 'pick' && f.options && table.fields[f.col] && (f.req || /Status$/.test(f.col))).map((f) => [f.col, f.def && f.options?.includes(f.def) ? f.def : /** @type {string[]} */ (f.options)[0]])),
        ...Object.fromEntries(T.fields.filter((f) => f.def != null && f.kind !== 'pick' && table.fields[f.col] && !['bool', 'calc', 'ref', 'date', 'datetime'].includes(f.kind)).map((f) => [f.col, ['int', 'num', 'money', 'year', 'pct', 'rating', 'dur'].includes(f.kind) ? Number(f.def) : f.def])),
        ...Object.fromEntries(T.fields.filter((f) => f.on && table.fields[f.col]).map((f) => [f.col, 1])),
      }),
      ...mine.tab,
    };
    tabs.push(tab);
  }
  for (const [id, view] of Object.entries(own.views ?? {})) tabs.splice(view.at ?? tabs.length, 0, view.tab(lists));
  for (const q of own.picks ?? []) picks.add(q);
  return {
    id: M.sid, group: M.group, icon: M.icon, tabs, picks: [...picks],
    sub: (all) => own.sub?.(all) ?? t(`frame.${M.sid}.sub`),
    intro: (all) => (
      <>
        {own.intro?.(all)}
        {own.tools && <ToolStrip M={M} tools={own.tools} all={all} lists={lists} />}
      </>
    ),
    outro: () => <FreeHelp M={M} />,
  };
}

/** The lists a module's forms pick from. @param {SpecModule} M */
const listsOf = (M) => [...new Set(M.tabs.flatMap((x) => x.fields.map((f) => f.list ?? '').filter(Boolean)))];

/** @param {{ id: string }} props */
export function SpecScreen({ id }) {
  const M = byId.get(id);
  const [lists, setLists] = useState(/** @type {Map<string, Choices> | null} */ (null));
  const [own, setOwn] = useState(/** @type {{ id: string, code: import('./modules.js').OwnCode } | null} */ (null));
  useEffect(() => {
    if (!M) return;
    let on = true;
    const names = listsOf(M);
    Promise.all([loadStateLinks(), ...names.map((n) => loadList(n).then((c) => /** @type {const} */ ([n, c])))]).then(([, ...x]) => { if (on) setLists(new Map(/** @type {[string, Choices][]} */ (x))); })
      .catch(() => { if (on) setLists(new Map()); });
    // The module's own code, where it has some; the module shows without it if it doesn't load.
    const file = OWN_FILES[/** @type {keyof typeof OWN_FILES} */ (id)];
    if (file) file().then((x) => { if (on) setOwn({ id, code: x.default }); }).catch(() => { if (on) setOwn({ id, code: {} }); });
    else setOwn({ id, code: {} });
    return () => { on = false; };
  }, [id]);
  if (!M || !lists || own?.id !== id) return null;
  const screen = <RecordsScreen key={id} m={specModule(M, lists, own.code)} />;
  return screen; // a sensitive module's passcode is asked around it (app/Frame.jsx, app/ModuleLock.jsx)
}
