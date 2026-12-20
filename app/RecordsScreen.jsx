// A records module's screen (modules redesign, December 16): the shared screen for modules
// whose rows are plain records (Pets, Collections, Garden, Medical...). A module describes its
// tabs (each a commons table, or part of one), the fields its form shows, and how a row reads
// as a card; this screen does the rest the same way everywhere: tabs with counts, a stats row,
// cards with their own quick actions, Change in an overlay form, Delete to the Trash with
// Undo, a Table view whose values change in place, and empty states that say what to add.
// Every value is checked by db/v2/records.js before it's written.
//
// Words, under frame.MODULE: tab.TAB, add.TAB, edit.TAB, empty.TAB.title and .text, f.COLUMN
// (and f.COLUMN.hint), and o.COLUMN.OPTION for options with words.

import { Fragment } from 'preact';
import { useState, useRef, useEffect, useLayoutEffect } from 'preact/hooks';
import { startAdd, takeStart } from './start-add.js';
import { t } from '@core/catalog.js';
import { TABLES, trashRecord, editRecord } from '@db/v2/records.js';
import { createdKey, recordChanges } from './record-save.js';
import { ImportPanel, csvOfRows } from './ImportPanel.jsx';
import { download } from './reading.js';
import { library, useQuery } from './library.js';
import { ScreenHead, Empty, ConfirmButton, AddButton } from './ui.jsx';
import { FormSheet, Field } from './FormSheet.jsx';
import { say } from './toast.jsx';
import { restoreRow } from './trash.js';
import { Icon } from './Icon.jsx';
import { PlaceField } from './PlaceField.jsx';
import { draftOf, clearDraft, keepDraft } from './drafts.js';
import { addTaskFromRecord } from './AddTask.jsx';
import { useWords } from './words.js';
import { route, navigate } from './router.js';
import { shownTabs, homeOf } from './modules/one-home.js';
import { isOn } from './sections-on.js';
import { ModuleTabs } from './ModuleTabs.jsx';
import { EditTable, useView } from './EditTable.jsx';
import { when as partialWhen } from './partial-dates.js';
import { DROPDOWN_MAX, loadList } from './spec/lists.js';
import { smartOf, smartDefaults, tidyValue, historyOf, sectionsOf, closest, SEARCHED } from './form-smart.js';
import { withFormExtras } from './spec/form-extras-apply.js';
import { linksFor, loadStateLinks } from './spec/form-rules.js';

/** @typedef {import('@db/v2/store.js').Change} Change */
/**
 * A field in a tab's form (and, unless table is false, a column of its Table view).
 * col: the column; wide: the form's whole width; hint: it has a hint (.f.<col>.hint);
 * words: its options have words (.o.<col>.<option>); pick: for a ref, the query listing the
 * rows to pick ({ key, name }), and for text, names to suggest; show: whether it's in the form, from the values so far.
 * virtual: a value the form asks for that isn't a column of the tab's table, with its kind; it
 * goes to `after` (a blood pressure reading's second number, a medicine's kind).
 * optional: may be left empty in the form though the table needs it, because the tab's `before`
 * fills it in (a meal's name from its recipe).
 * place: a place typed as you'd write it, with Find to match it to commons' places; the key
 * found goes in this column (PlaceKey), so the Places page can show the row.
 * addOnly: set when a row is added, never changed (a plant's garden and species, which sync keeps
 * fixed); not in the Table view.
 * create: for a ref, typing a name that isn't there yet makes that row (a plant species, a
 * garden): its table, its name column, and its key's prefix (the same name gives the same key on
 * every device), with the key's own form when the table already has one (key) and other values the
 * new row needs (extra).
 * create.values: for a row that comes from a list rather than from what's typed (an airport from
 * its code): its key and values, or null when what's typed isn't on the list (the field is
 * then marked to check). suggest: what's typed, as the list to pick from under the field
 * (each a value and its words), when the names to pick from aren't rows yet.
 * typeMax: how much may be typed when the tab's `before` cuts it down (an account number, of which
 * only the last four digits are kept: a pasted whole number mustn't be cut to its first four).
 * as: the words' name, when two tabs' columns share a name but not their words (a trip's Name is
 * "Trip", a booking's "Booking"): its label and hint are under .f.(as) instead.
 * label: how a picked row reads in the list, when its name alone isn't enough (a note's subject:
 * "Sam Rivera, a person").
 * loose: an address typed as plain text, because the tab's `before` tidies it (example.com becomes
 * https://example.com), where the browser's own address check would refuse it.
 * @typedef {{ col: string, wide?: boolean, hint?: boolean, words?: boolean, table?: boolean, pick?: string, show?: (v: { [col: string]: any }) => boolean, placeholder?: string, options?: readonly string[],
 *   create?: { table: string, col: string, prefix: string, key?: (name: string, picks: { [query: string]: { key: string, name: string }[] }) => string, extra?: { [col: string]: unknown } | ((name: string, picks: { [query: string]: { key: string, name: string }[] }) => { [col: string]: unknown }), also?: (name: string, picks: { [query: string]: { key: string, name: string }[] }, now: number) => Change[], values?: (name: string) => { key: string, values: { [col: string]: unknown } } | null },
 *   suggest?: (typed: string, picks: { [query: string]: { key: string, name: string }[] }) => { value: string, label: string }[], as?: string, addOnly?: boolean, virtual?: import('@db/v2/records.js').FieldSpec, optional?: boolean, place?: string,
 *   typeMax?: number, loose?: boolean, label?: (p: any) => string, aka?: string[], importOnly?: boolean, sheet?: (cell: string) => string | null | undefined,
 *   choices?: readonly (readonly [string, string])[], checks?: readonly string[], fills?: (value: any, v: { [col: string]: any }) => { [col: string]: any } | null | undefined,
 *   more?: boolean, size?: import('./form-smart.js').Size, section?: import('./form-smart.js').Section, list?: string, lookup?: string }} FormField
 * list: a standard list to pick from by its name (app/spec/lists.js: states, currencies), loaded when the form opens.
 * more: under More details (fields most people never change). size and section: where it sits, where app/form-smart.js's
 * rules (by what the field is) would put it elsewhere.
 * choices: a standard list to pick from (a state, a country, a currency), as [kept value, words shown]; a long one is typed into with suggestions.
 * checks: options of which any number may be ticked, kept as one text ("Résumé, References").
 * fills: what picking or typing this value fills in elsewhere in the form (a state's job boards, a ZIP code's city), never over what you typed.
 * sheet: what an import reads a cell as, where another app's export writes it its own way (Goodreads'
 * "to-read" shelf is Want To; a rating of 0 is none): a value, null for empty, or undefined to read it as usual.
 * importOnly: a value only an import gives, never in the form (a posting's pay as written, read into a range by `before`).
 * aka: other names a spreadsheet's column for it may have (a LinkedIn export's "Company Name"), for an import's matching.
 */
/**
 * A quick action on a card: the changes it makes and what it says after (with Undo when undo is
 * given), on the cards it's for (when). label is its words' key.
 * An action with open instead opens a tab's form, maybe filled in (a bullet for this job; with
 * row, that row's form with values changed, as an exam's score form opens marked Passed); run
 * may be async (copying a letter to the clipboard).
 * @typedef {Promise<Change[]>} LaterChanges
 * @typedef {{ id: string, icon: string, label: string, run?: (r: any) => LaterChanges | Change[], said?: (r: any) => string, undo?: (r: any) => Change[], primary?: boolean, when?: (r: any) => boolean,
 *   open?: (r: any) => { tab: string, values?: { [col: string]: any }, row?: string } }} QuickAction
 */
/**
 * A button above a tab's rows that acts on many of them (clear what's checked, shop for the
 * week), shown when it has something to do. Undo, if given, takes the rows it ran on. A tool with
 * open instead opens the module's own panel (a bank file's import), shown on an empty tab too.
 * @typedef {{ id: string, icon: string, label: string, when: (rows: any[]) => boolean, run?: (rows: any[]) => Change[], said?: (rows: any[]) => string, undo?: (rows: any[]) => Change[], open?: () => void, primary?: boolean }} TabTool
 */
/**
 * One tab: a table's rows (from a query, with key and the table's columns; a ref column holds
 * its row's key), maybe filtered and sorted.
 * @typedef {{
 *   id: string, table: string, query: string, filter?: (r: any) => boolean, sort?: (a: any, b: any) => number,
 *   fields: FormField[], defaults?: (rows: any[], picks: { [query: string]: { key: string, name: string }[] }) => { [col: string]: any },
 *   before?: (v: { [col: string]: any }, row: any | null, picks: { [query: string]: { key: string, name: string }[] }) => { [col: string]: any },
 *   first?: (v: { [col: string]: any }, row: any | null, picks: { [query: string]: { key: string, name: string }[] }) => Change[], after?: (key: string, v: { [col: string]: any }, row: any | null, picks: { [query: string]: { key: string, name: string }[] }) => Change[],
 *   title: (r: any, typed?: { [col: string]: string }) => string, meta?: (r: any) => (string | null | false | undefined)[], text?: (r: any) => string | null | undefined,
 *   badges?: (r: any) => ({ text: string, tone?: 'bad' | 'warn' | 'ok' | 'going' } | null | false)[], tone?: (r: any) => 'bad' | 'warn' | 'ok' | null,
 *   actions?: QuickAction[], stats?: (rows: any[], all: { [tab: string]: any[] }) => { label: string, value: string | number, note?: string, bad?: boolean, spark?: number[] }[],
 *   noTable?: boolean, addable?: boolean, icon?: string, tools?: TabTool[],
 *   toForm?: (row: any) => { [col: string]: any }, meter?: (r: any) => { value: number, max: number, tone?: 'bad' | 'warn' | 'ok' | null, label: string } | null,
 *   lookup?: Lookup, keyOf?: (v: { [col: string]: any }, picks: { [query: string]: { key: string, name: string }[] }) => string | null,
 *   view?: (rows: any[], all: { [tab: string]: any[] }, shownAs: string) => import('preact').ComponentChildren,
 *   count?: (rows: any[]) => number | null, addTo?: string, always?: boolean,
 *   headAdd?: { label: string, open: () => void }, headImport?: { label: string, open: () => void }, tableView?: boolean,
 *   chips?: { id: string, test: (r: any) => boolean }[], links?: (r: any) => ({ href: string, text: string, icon?: string } | null | false | undefined)[], noImport?: boolean,
 *   head?: (rows: any[], all: { [tab: string]: any[] }) => import('preact').ComponentChildren,
 *   formLinks?: (v: { [col: string]: any }) => ({ href: string, text: string } | null | false | undefined)[],
 * }} RecordTab
 * formLinks: pages worth opening while you fill the form in, built from what it says so far (the job boards of the state you picked).
 * chips: ways to narrow the tab's cards (Active, Closed), the first shown at first; words
 * frame.(module).chip.(tab).(id). links: pages a card opens in a new tab (the posting, the meeting);
 * a link to one of Seymour's own pages (starting with /) opens in place.
 * head: something the tab shows above its cards (Questions' practice round).
 * view: a tab that sums up the module's rows (Authors, Trends, Spending, Deadlines) instead of
 * listing them as cards; it has no Table, count says what its tab's number counts (authors, not
 * books), addTo names the tab whose Add its button opens (Add a book, from Authors), and always
 * shows it with no rows of its own (Deadlines are worked out, not kept). A view that is a whole
 * list of its own (Movies, from Watchlist's screen) names its page's Add and Import (headAdd,
 * headImport: word keys and what they open) and, with tableView, gets the List and Table switch.
 * toForm: a row's values as its form shows them, where they differ from what's stored (an amount
 * spent, shown without the minus a bank file gives it). meter: how far along a row is, as a bar
 * with its words (spent of a month's plan). lookup: a search of a free public catalog, from this
 * device, that fills the form in (a book's author and pages from Open Library). keyOf: a new
 * row's own key, from what the form says (an artist's MusicBrainz id), instead of a random one.
 */
/**
 * A search that fills a form in: shown under the field `after`, it searches for what `query` takes
 * from the form, and a match picked sets its values (and `_from`, the match itself, for the tab's
 * `before` and `first`: its id makes the row's key). Words: frame.<module>.lookup (the button) and
 * frame.<module>.lookupFailed, or a tab's own (words: that key, and the same key ending Failed), where a module has more than one lookup.
 * credit: words naming the catalog and its license, shown under what it found, where its license asks for credit.
 * when: whether the form shows it at all, from what it says so far (power companies for an electric account only).
 * @typedef {{ after: string, query: (v: { [col: string]: any }) => string, find: LookupFind, words?: string, credit?: string, when?: (v: { [col: string]: any }) => boolean }} Lookup
 * @typedef {{ id: string, name: string, detail: string, values: { [col: string]: any } }} LookupHit
 */
/**
 * @callback LookupFind
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<LookupHit[]>}
 */
/**
 * @typedef {{ id: string, group: string, icon: string, tabs: RecordTab[], sub: (all: { [tab: string]: any[] }) => string, picks?: string[],
 *   intro?: (all: { [tab: string]: any[] }) => import('preact').ComponentChildren, note?: string,
 *   outro?: (all: { [tab: string]: any[] }, tab: string) => import('preact').ComponentChildren,
 *   links?: { id: string, to: string }[], about?: string }} RecordModule
 * about: the module's id in Modules, when it isn't the module's own (Résumé is "career").
 * links: tabs that open another screen (Notes' Highlights is Saved's), after the module's own.
 * outro: what the module shows under its tab (the design's modules: free help to open).
 */

export { createdKey };
/** Cards shown at first, and how many more each Show more adds: a long log stays quick. */
const PAGE = 100;
/** Whether a query hasn't answered yet. @param {unknown} x */
const isNull = (x) => x === null;
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;

/** A date in words: "Mar 2, 2026", "Mar 2026" or "2026". @param {unknown} d */
export const day = (d) => (typeof d === 'string' && /^\d{4}(-\d{2}){0,2}$/.test(d) ? partialWhen(d) : '');
/** Dollars: "$1,204.50". @param {unknown} n */
export const dollars = (n) => (typeof n === 'number' ? n.toLocaleString(undefined, { style: 'currency', currency: 'USD' }) : '');

/** A moment as a datetime-local input's value, in this device's time. @param {number} ms */
const localInput = (ms) => {
  const d = new Date(ms);
  const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
/** "Tue, Mar 2, 3:30 PM", with the year when it isn't this one. @param {unknown} ms */
export const moment = (ms) => (typeof ms === 'number' ? new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : '');

/** An option's words. @param {RecordModule} m @param {FormField} f @param {string} o */
const optionWord = (m, f, o) => (f.words ? t(`frame.${m.id}.o.${f.col}.${o}`) : o);

/** @param {{ m: RecordModule }} props */
export function RecordsScreen({ m: given }) {
  // The forms pass's fields on this module's forms (app/spec/form-extras-apply.js).
  const m = withFormExtras(given);
  const ready = useWords(/** @type {any} */ (m.id));
  // Every tab's rows (their counts show on the tabs), and the rows a ref can pick from.
  const results = m.tabs.map((x) => /** @type {any[] | null} */ (useQuery(x.query).result.value ?? null));
  const pickRows = (m.picks ?? []).map((q) => /** @type {{ key: string, name: string }[] | null} */ (useQuery(q).result.value ?? null));
  const [view, setView] = useView(m.id);
  const [form, setForm] = useState(/** @type {{ tab: RecordTab, row: any | null, prefill?: { [col: string]: any } } | null} */ (null));
  const [shownN, setShownN] = useState(PAGE);
  const [chosen, setChosen] = useState(/** @type {{ [tab: string]: string }} */ ({}));
  const [importing, setImporting] = useState(/** @type {RecordTab | null} */ (null));
  // A tab whose list lives in another module opens it there (app/modules/one-home.js); the rest show as always.
  const shown = shownTabs(m.id, m.tabs, isOn);
  const askedTab = route.value.params.tab;
  const moved = askedTab ? homeOf(m.id, askedTab, isOn) : null;
  useEffect(() => { if (moved) navigate(moved, { replace: true }); }, [moved]);
  const tab = shown.find((x) => x.id === askedTab) ?? shown[0] ?? m.tabs[0];
  const loading = !ready || results.some(isNull) || pickRows.some(isNull);
  // Follow anything (app/start-add.js): Add asked this module to add what was typed.
  const asked = startAdd.value;
  useEffect(() => {
    if (loading || asked?.module !== m.id) return;
    const s = takeStart(m.id);
    if (s) setForm({ tab: m.tabs.find((x) => x.id === s.tab) ?? tab, row: null, prefill: s.values });
  }, [loading, asked]);
  if (loading) return <div class={`fr-screen fr-resume fr-g-${m.group}`} />;
  /** @type {{ [tab: string]: any[] }} */ const all = {};
  m.tabs.forEach((x, i) => { all[x.id] = rowsOf(x, /** @type {any[]} */ (results[i])); });
  /** @type {{ [query: string]: { key: string, name: string }[] }} */ const picks = Object.fromEntries((m.picks ?? []).map((q, i) => [q, /** @type {any[]} */ (pickRows[i])]));
  const chip = tab.chips?.find((c) => c.id === chosen[tab.id]) ?? tab.chips?.[0] ?? null;
  const rows = chip ? all[tab.id].filter(chip.test) : all[tab.id];
  const has = rows.length > 0 || Boolean(tab.view && tab.always);
  const canImport = !tab.view && !tab.noImport && tab.addable !== false;
  const openForm = (/** @type {{ tab: string, values?: { [col: string]: any }, row?: string }} */ o) => {
    const to = m.tabs.find((x) => x.id === o.tab) ?? tab;
    setForm({ tab: to, row: o.row ? all[to.id].find((r) => r.key === o.row) ?? null : null, prefill: o.values });
  };
  const canTable = (!tab.noTable && !tab.view && rows.length > 0) || Boolean(tab.tableView && rows.length > 0);
  // A tab you don't add to (Past, Gone, a view) still has the page's Add: its module's first table you do (Round 2: one Add on every page).
  const addTab = (tab.addTo && m.tabs.find((x) => x.id === tab.addTo)) || (tab.addable === false || tab.view ? m.tabs.find((x) => x.addable !== false && !x.view && !x.addTo) : null) || tab;
  const addable = addTab.addable !== false;
  const tools = (tab.tools ?? []).filter((x) => (x.open || rows.length > 0) && x.when(rows));
  const page = rows.slice(0, shownN);
  return (
    <div class={`fr-screen fr-resume fr-g-${m.group}`}>
      <ScreenHead title={t(`frame.section.${m.id}`)} sub={m.sub(all)}
        actions={(canImport || tab.headImport) && (
          <>
            {tab.headImport && <button type="button" class="fr-btn" onClick={tab.headImport.open}><Icon name="upload" />{t(tab.headImport.label)}</button>}
            {canImport && <button type="button" class="fr-btn" onClick={() => setImporting(tab)}><Icon name="upload" />{t('frame.records.import')}</button>}
            {canImport && rows.length > 0 && <button type="button" class="fr-btn" onClick={() => {
              const d = new Date();
              download(`seymour-${m.id}-${tab.id}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`, csvOfRows(m, tab, rows, picks), 'text/csv');
            }}><Icon name="download" />{t('frame.records.export')}</button>}
          </>
        )}
        add={tab.headAdd ? { label: t(tab.headAdd.label), onClick: tab.headAdd.open } : addable ? { label: t(`frame.${m.id}.add.${addTab.id}`), onClick: () => setForm({ tab: addTab, row: null }) } : null} />
      <ModuleTabs base={`/${m.id}`} module={m.about ?? m.id} label={t(`frame.section.${m.id}`)} current={tab.id}
        tabs={[...shown.map((x) => ({ id: x.id, label: t(`frame.${m.id}.tab.${x.id}`), n: x.count ? x.count(all[x.id]) ?? undefined : all[x.id].length })), ...shownTabs(m.id, m.links ?? [], isOn).map((l) => ({ id: l.id, label: t(`frame.${m.id}.tab.${l.id}`), to: l.to }))]}
        view={canTable ? { value: view, onChange: setView } : undefined} />
      {m.intro?.(all)}
      {tab.head?.(rows, all)}
      {importing && <ImportPanel m={m} tab={importing} rows={all[importing.id]} picks={picks} onClose={() => setImporting(null)} />}
      {tab.chips && all[tab.id].length > 0 && (
        <div class="fr-chips fr-records__chips" role="group" aria-label={t('frame.records.show')}>
          {tab.chips.map((c) => (
            <button key={c.id} type="button" class="fr-chip" aria-pressed={chip?.id === c.id} onClick={() => { setChosen((was) => ({ ...was, [tab.id]: c.id })); setShownN(PAGE); }}>
              {t(`frame.${m.id}.chip.${tab.id}.${c.id}`)} <span class="fr-chip__n">{all[tab.id].filter(c.test).length}</span>
            </button>
          ))}
        </div>
      )}
      {form && <RecordForm m={m} tab={form.tab} row={form.row} prefill={form.prefill} rows={all[form.tab.id]} picks={picks} onClose={() => setForm(null)} />}
      {tab.stats && has && (
        <dl class="fr-stats fr-recalls__stats fr-records__stats">
          {tab.stats(rows, all).map((s) => (
            <div key={s.label} class="fr-stat"><dt>{s.label}</dt><dd class={`fr-num ${s.bad ? 'fr-recalls__bad' : ''}`}>{s.value}{s.spark && <Spark values={s.spark} />}{s.note && <span class="fr-records__note">{s.note}</span>}</dd></div>
          ))}
        </dl>
      )}
      {tools.length > 0 && (
        <p class="fr-records__tools">
          {tools.map((x) => (
            <button key={x.id} type="button" class={`fr-btn ${x.primary ? 'fr-btn--primary' : ''}`} onClick={async () => {
              if (x.open) { x.open(); return; }
              const was = rows.slice();
              await library.change(x.run?.(was) ?? []);
              say(x.said?.(was) ?? '', x.undo ? () => library.change(/** @type {(r: any[]) => Change[]} */ (x.undo)(was)) : undefined, x.undo ? t('frame.undo') : undefined);
            }}><Icon name={x.icon} />{t(x.label)}</button>
          ))}
        </p>
      )}
      {!has && chip && all[tab.id].length > 0 && <p class="fr-hint fr-records__none" role="status">{t('frame.records.noneHere')}</p>}
      {!has && !(chip && all[tab.id].length > 0) && (
        <Empty title={t(`frame.${m.id}.empty.${tab.id}.title`)} text={t(`frame.${m.id}.empty.${tab.id}.text`)}>
          {addable && (
            <p class="fr-empty__actions">
              <AddButton label={t(`frame.${m.id}.add.${addTab.id}`)} icon={addTab.icon ?? 'plus'} onClick={() => setForm({ tab: addTab, row: null })} />
              {canImport && <button type="button" class="fr-btn" onClick={() => setImporting(tab)}><Icon name="upload" />{t('frame.records.importFrom')}</button>}
            </p>
          )}
        </Empty>
      )}
      {rows.length > 0 && canTable && !tab.view && view === 'table' && <RecordTable m={m} tab={tab} rows={page} picks={picks} />}
      {has && tab.view && tab.view(rows, all, view)}
      {rows.length > 0 && !tab.view && !(canTable && view === 'table') && (
        <ul class="fr-resume__list">{page.map((r) => <RecordCard key={r.key} m={m} tab={tab} r={r} onEdit={() => setForm({ tab, row: r })} onOpen={openForm} />)}</ul>
      )}
      {!tab.view && page.length !== rows.length && (
        <p class="fr-records__more">
          <button type="button" class="fr-btn" onClick={() => setShownN((n) => n + PAGE)}>{t('frame.records.more', { n: Math.min(PAGE, rows.length - page.length), left: rows.length - page.length })}</button>
        </p>
      )}
      {m.note && rows.length > 0 && <p class="fr-recalls__note"><Icon name="lock" />{t(m.note)}</p>}
      {m.outro?.(all, tab.id)}
    </div>
  );
}

/**
 * A small line of values, oldest first, for a stat's trend; the stat's own words say what it
 * shows, so the line is hidden from screen readers.
 * @param {{ values: number[] }} props
 */
function Spark({ values }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 96 + 2).toFixed(1)},${(22 - ((v - lo) / span) * 20).toFixed(1)}`).join(' ');
  return <svg class="fr-records__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" focusable="false"><polyline points={pts} /></svg>;
}

/** A tab's rows, filtered and sorted. @param {RecordTab} x @param {any[]} rows */
function rowsOf(x, rows) {
  const kept = x.filter ? rows.filter(x.filter) : rows.slice();
  return x.sort ? kept.sort(x.sort) : kept;
}

/** @param {{ m: RecordModule, tab: RecordTab, r: any, onEdit: () => void, onOpen: (o: { tab: string, values?: { [col: string]: any }, row?: string }) => void }} props */
function RecordCard({ m, tab, r, onEdit, onOpen }) {
  const links = /** @type {{ href: string, text: string, icon?: string }[]} */ ((tab.links?.(r) ?? []).filter(Boolean));
  const title = tab.title(r);
  const meta = (tab.meta?.(r) ?? []).filter(Boolean);
  const text = tab.text?.(r);
  const badges = /** @type {{ text: string, tone?: string }[]} */ ((tab.badges?.(r) ?? []).filter(Boolean));
  const tone = tab.tone?.(r) ?? null;
  const meter = tab.meter?.(r) ?? null;
  const [menu, setMenu] = useState(/** @type {{ x: number, y: number } | null} */ (null));
  const remove = async () => {
    await library.change(trashRecord(tab.table, r.key, Date.now()));
    say(t('frame.records.removed', { name: title }), () => restoreRow(tab.table, r.key), t('frame.undo'));
  };
  return (
    <li class={`fr-resume__row fr-recalls__card fr-records__card ${tone ? `fr-records__card--${tone}` : ''}`}
      // Right-click (or press and hold) a card for what you can do with it; double-click to change it.
      onContextMenu={(e) => { if ((/** @type {HTMLElement} */ (e.target)).closest('a, input, textarea, select')) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
      onDblClick={(e) => { if (!(/** @type {HTMLElement} */ (e.target)).closest('a, button, input, textarea, select')) onEdit(); }}>
      {menu && <CardMenu at={menu} title={title} onClose={() => setMenu(null)} items={[
        { id: 'change', label: t('frame.records.change'), run: onEdit },
        { id: 'task', label: t('frame.thread.addTask'), run: () => addTaskFromRecord({ table: tab.table, key: r.key, title, path: `/${m.id}/${tab.id}` }) },
        { id: 'copy', label: t('frame.records.copyName'), run: async () => { await navigator.clipboard.writeText(title); say(t('frame.records.copied', { name: title })); } },
        ...links.filter((l) => !l.href.startsWith('/')).map((l) => ({ id: l.href, label: l.text, run: () => { window.open(l.href, '_blank', 'noopener,noreferrer'); } })),
        { id: 'delete', label: t('frame.records.remove'), danger: true, run: remove },
      ]} />}
      <div class="fr-recalls__main">
        <div class="fr-resume__name fr-records__name">
          {title}
          {badges.map((b) => <span key={b.text} class={`fr-badge fr-recalls__badge fr-records__badge--${b.tone ?? 'plain'}`}>{b.text}</span>)}
        </div>
        {meta.length > 0 && <div class="fr-resume__meta">{meta.join(' · ')}</div>}
        {meter && (
          <div class={`fr-records__meter ${meter.tone ? `fr-records__meter--${meter.tone}` : ''}`}>
            <span class="fr-records__bar" role="img" aria-label={meter.label}><span style={{ width: `${Math.max(0, Math.min(100, meter.max > 0 ? (meter.value / meter.max) * 100 : 0))}%` }} /></span>
            <span class="fr-records__metertext" aria-hidden="true">{meter.label}</span>
          </div>
        )}
        {text && <p class="fr-recalls__p fr-records__text">{text}</p>}
        <div class="fr-resume__actions">
          {(tab.actions ?? []).filter((a) => !a.when || a.when(r)).map((a) => (
            <button key={a.id} type="button" class={`fr-btn ${a.primary ? 'fr-btn--primary' : ''}`} onClick={async () => {
              if (a.open) { onOpen(a.open(r)); return; }
              const changes = (await a.run?.(r)) ?? [];
              if (changes.length) await library.change(changes);
              if (a.said) say(a.said(r), a.undo ? () => library.change(/** @type {(r: any) => Change[]} */ (a.undo)(r)) : undefined, a.undo ? t('frame.undo') : undefined);
            }}><Icon name={a.icon} />{t(a.label)}</button>
          ))}
          {links.map((l) => (l.href.startsWith('/')
            ? <a key={l.href} class="fr-btn fr-btn--quiet" href={l.href}><Icon name={l.icon ?? 'arrow-right'} />{l.text}</a>
            : <a key={l.href} class="fr-btn fr-btn--quiet" href={l.href} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{l.text}</a>))}
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onEdit}><Icon name="edit" />{t('frame.records.change')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => addTaskFromRecord({ table: tab.table, key: r.key, title, path: `/${m.id}/${tab.id}` })}><Icon name="tasks" />{t('frame.thread.addTask')}</button>
          <ConfirmButton icon="trash" class="fr-btn--quiet" label={t('frame.records.remove')} confirm={t('frame.records.removeConfirm')} onConfirm={remove} />
        </div>
      </div>
    </li>
  );
}

/**
 * A card's menu, where it was right-clicked or held: its own buttons' actions in one place, moved
 * between with the arrow keys; Escape, Tab or a press anywhere else closes it. Delete goes to the
 * Trash with Undo, as the card's own Delete does.
 * @param {{ at: { x: number, y: number }, title: string, onClose: () => void, items: { id: string, label: string, danger?: boolean, run: () => unknown }[] }} props
 */
function CardMenu({ at, title, onClose, items }) {
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(at.x, innerWidth - r.width - 8)), top: Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) });
    /** @type {HTMLElement | null} */ (el.querySelector('[role="menuitem"]'))?.focus();
  }, [at.x, at.y]);
  const keys = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return; }
    const list = /** @type {HTMLElement[]} */ ([...(ref.current?.querySelectorAll('[role="menuitem"]') ?? [])]);
    const i = list.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null;
    if (to == null) return;
    e.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  };
  return (
    <>
      <div class="fr-rowmenu__away" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div ref={ref} class="fr-rowmenu" role="menu" aria-label={title} style={{ left: `${pos.left}px`, top: `${pos.top}px` }} onKeyDown={keys}>
        <p class="fr-rowmenu__head">{title}</p>
        {items.map((x) => (
          <button key={x.id} type="button" role="menuitem" class={`fr-rowmenu__item ${x.danger ? 'is-danger' : ''}`}
            onClick={() => { onClose(); Promise.resolve(x.run()).catch((err) => console.warn('Card:', err?.message ?? String(err))); }}>{x.label}</button>
        ))}
      </div>
    </>
  );
}

/**
 * A summing-up tab's list (a view: Authors, Trends, Spending, Deadlines): one card a line, each
 * with its name, what's known about it, a badge or a bar, and maybe a link or a button.
 * @param {{ label?: string, items: { key: string, title: string, meta?: (string | null | false | undefined)[], badge?: { text: string, tone?: string } | null,
 *   meter?: { value: number, max: number, tone?: string | null, label: string } | null, link?: { href: string, text: string } | null,
 *   action?: { text: string, icon: string, run: () => void } | null, tone?: string | null }[] }} props
 */
export function SummaryList({ label, items }) {
  return (
    <ul class="fr-resume__list fr-records__summary" aria-label={label}>
      {items.map((x) => {
        const meta = (x.meta ?? []).filter(Boolean);
        return (
          <li key={x.key} class={`fr-resume__row fr-recalls__card fr-records__card ${x.tone ? `fr-records__card--${x.tone}` : ''}`}>
            <div class="fr-recalls__main">
              <div class="fr-resume__name fr-records__name">
                {x.title}
                {x.badge && <span class={`fr-badge fr-recalls__badge fr-records__badge--${x.badge.tone ?? 'plain'}`}>{x.badge.text}</span>}
              </div>
              {meta.length > 0 && <div class="fr-resume__meta">{meta.join(' · ')}</div>}
              {x.meter && (
                <div class={`fr-records__meter ${x.meter.tone ? `fr-records__meter--${x.meter.tone}` : ''}`}>
                  <span class="fr-records__bar" role="img" aria-label={x.meter.label}><span style={{ width: `${Math.max(0, Math.min(100, x.meter.max > 0 ? (x.meter.value / x.meter.max) * 100 : 0))}%` }} /></span>
                  <span class="fr-records__metertext" aria-hidden="true">{x.meter.label}</span>
                </div>
              )}
              {(x.link || x.action) && (
                <div class="fr-resume__actions">
                  {x.action && <button type="button" class="fr-btn" onClick={x.action.run}><Icon name={x.action.icon} />{x.action.text}</button>}
                  {x.link && <a class="fr-btn fr-btn--quiet" href={x.link.href} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{x.link.text}</a>}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** A tab's rows as a table whose values change in place. @param {{ m: RecordModule, tab: RecordTab, rows: any[], picks: { [query: string]: { key: string, name: string }[] } }} props */
function RecordTable({ m, tab, rows, picks }) {
  const spec = TABLES[tab.table];
  /** @type {import('./EditTable.jsx').Column<any>[]} */
  const columns = tab.fields.filter((f) => f.table !== false && !f.addOnly && !f.virtual).map((f) => {
    const s = spec.fields[f.col];
    const base = { id: f.col, label: t(`frame.${m.id}.f.${f.as ?? f.col}`), get: (/** @type {any} */ r) => r[f.col], required: s.required };
    if (f.choices) {
      const word = (/** @type {unknown} */ v) => (typeof v === 'string' && v ? f.choices?.find((c) => c[0] === v)?.[1] ?? v : '');
      return f.choices.length > DROPDOWN_MAX ? { ...base, type: /** @type {const} */ ('text'), readOnly: () => true, show: (/** @type {any} */ _, /** @type {unknown} */ v) => word(v) }
        : { ...base, type: /** @type {const} */ ('select'), options: [...(s.required ? [] : [/** @type {[string, string]} */ (['', t('frame.records.none')])]), ...f.choices.map((c) => /** @type {[string, string]} */ ([c[0], c[1]]))], show: (/** @type {any} */ _, /** @type {unknown} */ v) => word(v) };
    }
    if (f.checks) return { ...base, type: /** @type {const} */ ('text'), readOnly: () => true };
    switch (s.type) {
      case 'choice': return { ...base, type: /** @type {const} */ ('select'), options: [...(s.required ? [] : [/** @type {[string, string]} */ (['', t('frame.records.none')])]), ...(f.options ?? s.options ?? []).map((o) => /** @type {[string, string]} */ ([o, optionWord(m, f, o)]))],
        show: (/** @type {any} */ _, /** @type {unknown} */ v) => (typeof v === 'string' && v ? optionWord(m, f, v) : '') };
      case 'ref': {
        const list = picks[f.pick ?? ''] ?? [];
        return { ...base, type: /** @type {const} */ ('select'), options: [...(s.required ? [] : [/** @type {[string, string]} */ (['', t('frame.records.none')])]), ...list.map((p) => /** @type {[string, string]} */ ([p.key, p.name]))],
          show: (/** @type {any} */ _, /** @type {unknown} */ v) => list.find((p) => p.key === v)?.name ?? '' };
      }
      case 'date': return { ...base, type: /** @type {const} */ ('date'), show: (/** @type {any} */ _, /** @type {unknown} */ v) => day(v) };
      case 'partial': return { ...base, type: /** @type {const} */ ('text'), valid: (/** @type {string} */ x) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(x), show: (/** @type {any} */ _, /** @type {unknown} */ v) => day(v) };
      case 'whole': case 'number': return { ...base, type: /** @type {const} */ ('number'), min: s.min, max: s.max, step: s.type === 'whole' ? 1 : undefined, num: true };
      case 'money': return { ...base, type: /** @type {const} */ ('money'), min: s.min ?? 0, num: true, show: (/** @type {any} */ _, /** @type {unknown} */ v) => dollars(v) };
      case 'check': return { ...base, type: /** @type {const} */ ('check') };
      case 'datetime': return { ...base, type: /** @type {const} */ ('text'), readOnly: () => true, show: (/** @type {any} */ _, /** @type {unknown} */ v) => moment(v) };
      case 'url': return { ...base, type: /** @type {const} */ ('text'), valid: (/** @type {string} */ x) => /^https:\/\/\S+$/i.test(x) };
      default: return { ...base, type: /** @type {const} */ ('text'), maxLength: s.max };
    }
  });
  return <EditTable label={t(`frame.${m.id}.tab.${tab.id}`)} rows={rows} rowKey={(r) => r.key} rowName={(r) => tab.title(r)} columns={columns}
    save={(r, patch) => {
      // A place typed again in the table no longer matches the key Find gave it.
      /** @type {{ [col: string]: unknown }} */ const p = { ...patch };
      for (const f of tab.fields) if (f.place && f.col in p) p[f.place] = null;
      return editRecord(tab.table, r.key, p).changes;
    }} />;
}

/** Add or change one row, in an overlay. @param {{ m: RecordModule, tab: RecordTab, row: any | null, prefill?: { [col: string]: any }, rows: any[], picks: { [query: string]: { key: string, name: string }[] }, onClose: () => void }} props */
function RecordForm({ m, tab, row, prefill, rows, picks, onClose }) {
  const spec = TABLES[tab.table];
  // What each field is (its width, section, list, unit, keyboard: app/form-smart.js), and the values a new row starts with.
  const smart = new Map(tab.fields.map((f) => [f.col, smartOf(f, f.virtual ?? spec.fields[f.col] ?? { type: 'text' })]));
  const zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } })();
  const starts = () => ({ ...smartDefaults(tab.fields.filter((f) => !f.show && !f.virtual && !f.importOnly), spec.fields, new Date(), zone), ...(tab.defaults?.(rows, picks) ?? {}) });
  // The standard lists and suggestions the fields use by what they are (currencies, time zones, units), loaded once.
  const [lists, setLists] = useState(/** @type {Map<string, readonly (readonly [string, string])[]>} */ (new Map()));
  useEffect(() => {
    let on = true;
    const names = [...new Set([...smart.values()].flatMap((x) => [x.choices, x.suggest]).concat(tab.fields.map((f) => f.list)).filter((x) => typeof x === 'string'))];
    Promise.all(names.map((n) => loadList(/** @type {string} */ (n)).then((c) => /** @type {const} */ ([n, c]), () => /** @type {const} */ ([n, []])))).then((x) => { if (on && x.length) setLists(new Map(/** @type {any} */ (x))); });
    return () => { on = false; };
  }, [tab]);
  /** A field with what its kind adds (a list to pick from). @param {FormField} f @returns {FormField} */
  const withList = (f) => { const c = f.list ?? smart.get(f.col)?.choices; const l = c ? lists.get(c) : null; return l && l.length && !f.choices ? { ...f, choices: l } : f; };
  const named = (/** @type {FormField} */ f, /** @type {unknown} */ k) => (f.create ? (picks[f.pick ?? ''] ?? []).find((p) => p.key === k)?.name ?? null : k);
  const multi = (/** @type {unknown} */ x) => { if (Array.isArray(x)) return x; try { const v = JSON.parse(String(x ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
  const start = () => (row ? { ...Object.fromEntries(tab.fields.map((f) => [f.col, f.virtual?.type === 'multi' ? multi(row[f.col]) : named(f, row[f.col] ?? null)])),
    ...Object.fromEntries(tab.fields.filter((f) => f.place).map((f) => [/** @type {string} */ (f.place), row[/** @type {string} */ (f.place)] ?? null])), ...(tab.toForm?.(row) ?? {}), ...(prefill ?? {}) }
    : { ...starts(), ...(prefill ?? {}), ...(draft ? draftOf(draft).value : {}) });
  // A new row's typing is kept until it's added or cleared, like the other add forms: closing
  // it (Close, keep it, Escape, a click outside) keeps it. Not when it opened filled in from a
  // card, so a draft never mixes with another row's values.
  const draft = row || prefill ? null : `records:${m.id}:${tab.id}`;
  const [v, setV] = useState(/** @type {{ [col: string]: any }} */ (start));
  const first = useRef(/** @type {{ [col: string]: any }} */ (row || prefill ? {} : starts()));
  // Kept as each change is made, not after the next paint: Escape can close the form first.
  const now = useRef(v);
  const change = (/** @type {(was: { [col: string]: any }) => { [col: string]: any }} */ next) => {
    now.current = next(now.current);
    setV(now.current);
    // Only what was typed: a default (like today's date) is worked out again next time.
    if (draft) keepDraft(draft, Object.fromEntries(Object.entries(now.current).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(first.current[k]))));
  };
  const [bad, setBad] = useState(/** @type {string[]} */ ([]));
  const filled = useRef(/** @type {{ [col: string]: any }} */ ({}));
  const set = (/** @type {string} */ col, /** @type {any} */ x) => {
    const fills = tab.fields.find((f) => f.col === col)?.fills;
    change((was) => {
      const next = { ...was, [col]: x };
      // What a pick fills in goes only where nothing's been typed yet, or where it filled in before.
      const more = fills?.(x, next) ?? {};
      for (const [k, y] of Object.entries(more)) if (next[k] == null || next[k] === '' || filled.current[k] === next[k]) { next[k] = y; filled.current[k] = y; }
      return next;
    });
    setBad((b) => b.filter((c) => c !== col));
  };
  // A tab's own links, or the shared ones for what its fields are (a state's jobs and help: app/spec/form-rules.js).
  const [, setLinksReady] = useState(0);
  useEffect(() => { loadStateLinks().then(() => setLinksReady(1)); }, []);
  const links = /** @type {{ href: string, text: string }[]} */ (((tab.formLinks ? tab.formLinks(v) : linksFor(m.group, tab.fields, v).map((l) => ({ href: l.href, text: t(l.word, l.vars) }))) ?? []).filter(Boolean));
  const shown = tab.fields.filter((f) => (!f.show || f.show(v)) && !(row && f.addOnly) && !f.importOnly);
  const missing = shown.some((f) => !f.optional && (f.virtual ?? spec.fields[f.col])?.required && (v[f.col] == null || String(v[f.col]).trim() === ''));
  const save = async () => {
    const r = recordChanges(tab, v, row, picks, Date.now());
    if (r.bad.length) { setBad(r.bad); return; }
    await library.change(r.changes);
    const name = tab.title({ ...(row ?? {}), ...v, ...r.values, key: r.key }, r.typed);
    say(t(row ? 'frame.records.saved' : 'frame.records.added', { name }));
    if (draft) clearDraft(draft);
    onClose();
  };
  const id = `fr-rec-${m.id}-${tab.id}`;
  return (
    <FormSheet sized open onClose={onClose} id={id} title={t(`frame.${m.id}.${row ? 'edit' : 'add'}.${tab.id}`)} onSubmit={save}
      onClear={() => { if (draft) clearDraft(draft); change(() => (row ? start() : { ...starts(), ...(prefill ?? {}) })); if (draft) clearDraft(draft); setBad([]); }} submit={row ? t('frame.records.save') : t(`frame.${m.id}.add.${tab.id}`)} canSubmit={!missing}>
      {sectionsOf(shown, (f) => /** @type {import('./form-smart.js').Smart} */ (smart.get(f.col))).map((sec, i, all) => {
        const body = sec.fields.map((f) => (
          <Fragment key={f.col}>
            {f.place
              ? <PlaceField id={`${id}-${f.col}`} label={t(`frame.${m.id}.f.${f.as ?? f.col}`)} value={v[f.col] ?? ''} placeKey={v[/** @type {string} */ (f.place)] ?? null}
                onChange={(label, key) => { set(f.col, label || null); change((was) => ({ ...was, [/** @type {string} */ (f.place)]: key })); }} />
              : <RecordField m={m} f={withList(f)} spec={f.virtual ?? spec.fields[f.col]} value={v[f.col]} bad={bad.includes(f.col)} picks={picks} onChange={(x) => set(f.col, x)}
                smart={smart.get(f.col)} lists={lists} rows={rows} formId={id} />}
            {tab.lookup?.after === f.col && (!tab.lookup.when || tab.lookup.when(v)) && <LookupPanel m={m} lookup={tab.lookup} v={v} onPick={(hit) => { change((was) => ({ ...was, ...hit.values, _from: hit })); setBad([]); }} />}
          </Fragment>
        ));
        if (sec.id === 'more') {
          // Folded away, unless one of them says something of its own (or needs fixing).
          const said = sec.fields.some((f) => bad.includes(f.col) || (v[f.col] != null && v[f.col] !== '' && v[f.col] !== starts()[f.col] && !(Array.isArray(v[f.col]) && !v[f.col].length)));
          return (
            <details key="more" class="fr-formmore" open={said || undefined}>
              <summary class="fr-formmore__sum"><Icon name="chev" />{t('frame.form.sec.more', { n: sec.fields.length })}</summary>
              <div class="fr-formmore__body">{body}</div>
            </details>
          );
        }
        const heads = all.filter((x) => x.id !== 'more').length > 1;
        return (
          <Fragment key={sec.id}>
            {heads && sec.id !== 'main' && <h3 class="fr-formsec">{t(`frame.form.sec.${sec.id}`)}</h3>}
            {body}
          </Fragment>
        );
      })}
      {links.length > 0 && (
        <div class="fr-formfield is-wide fr-records__formlinks">
          <p class="fr-label">{t('frame.records.formLinks')}</p>
          <ul class="fr-records__linklist">
            {links.map((l) => <li key={l.href}><a href={l.href} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{l.text}</a></li>)}
          </ul>
        </div>
      )}
      {bad.length > 0 && <p class="fr-hint fr-records__error" role="alert">{t('frame.records.check', { fields: bad.map((c) => t(`frame.${m.id}.f.${tab.fields.find((f) => f.col === c)?.as ?? c}`)).join(', ') })}</p>}
    </FormSheet>
  );
}

/**
 * A catalog search under a field: what it found, each a button that fills the form in. Its
 * status line is read out as it changes (searching, how many it found, or that it couldn't).
 * @param {{ m: RecordModule, lookup: Lookup, v: { [col: string]: any }, onPick: (hit: LookupHit) => void }} props
 */
function LookupPanel({ m, lookup, v, onPick }) {
  const [state, setState] = useState(/** @type {{ busy: boolean, hits: LookupHit[] | null, failed: boolean, picked: string | null }} */ ({ busy: false, hits: null, failed: false, picked: null }));
  const q = lookup.query(v).trim();
  const button = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const run = async () => {
    if (!navigator.onLine) { setState({ busy: false, hits: null, failed: true, picked: null }); return; }
    setState({ busy: true, hits: null, failed: false, picked: null });
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 12_000);
    try {
      const hits = await lookup.find(q, stop.signal);
      setState({ busy: false, hits, failed: false, picked: null });
    } catch {
      setState({ busy: false, hits: null, failed: true, picked: null });
    } finally { clearTimeout(timer); }
  };
  const status = state.busy ? t('frame.records.looking') : state.failed ? t(lookup.words ? `${lookup.words}Failed` : `frame.${m.id}.lookupFailed`)
    : state.picked ? t('frame.records.lookupUsed', { name: state.picked }) : state.hits ? t('frame.records.lookupFound', { n: state.hits.length }) : '';
  return (
    <div class="fr-formfield is-wide fr-records__lookup">
      <p class="fr-records__lookupbar">
        <button ref={button} type="button" class="fr-btn" disabled={!q || state.busy} onClick={run}><Icon name="search" />{t(lookup.words ?? `frame.${m.id}.lookup`)}</button>
        <span class="fr-hint" role="status">{status}</span>
      </p>
      {state.hits && state.hits.length > 0 && (
        <ul class="fr-records__hits">
          {state.hits.map((h) => (
            <li key={h.id}>
              <button type="button" class="fr-records__hit" onClick={() => { onPick(h); setState({ busy: false, hits: null, failed: false, picked: h.name }); button.current?.focus(); }}>
                <span class="fr-records__hitname">{h.name}</span>
                {h.detail && <span class="fr-hint">{h.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {lookup.credit && Boolean(state.hits?.length) && <p class="fr-hint">{t(lookup.credit)}</p>}
    </div>
  );
}

/**
 * A standard list's closest names for a name typed into a pick (a school, a medicine), less the ones
 * already in your own list. @param {FormField} f @param {string} typed
 * @param {{ [query: string]: { key: string, name: string }[] }} picks @param {Map<string, readonly (readonly [string, string])[]> | undefined} lists
 */
function lookedUp(f, typed, picks, lists) {
  const mine = new Set((picks[f.pick ?? ''] ?? []).map((p) => p.name.toLowerCase()));
  return closest(lists?.get(f.lookup ?? '') ?? [], typed, 20).filter(([v]) => !mine.has(v.toLowerCase()));
}

/**
 * One field of the form, by its kind.
 * @param {{ m: RecordModule, f: FormField, spec: import('@db/v2/records.js').FieldSpec, value: any, bad: boolean, picks: { [query: string]: { key: string, name: string }[] }, onChange: (v: any) => void,
 *   smart?: import('./form-smart.js').Smart, lists?: Map<string, readonly (readonly [string, string])[]>, rows?: any[], formId?: string }} props
 */
function RecordField({ m, f, spec, value, bad, picks, onChange, smart, lists, rows, formId }) {
  const label = t(`frame.${m.id}.f.${f.as ?? f.col}`);
  const size = smart ? ` fr-size-${smart.size}` : '';
  const hint = f.hint ? t(`frame.${m.id}.f.${f.as ?? f.col}.hint`) : spec.type === 'partial' ? t('frame.records.partialHint') : undefined;
  const common = { 'aria-invalid': bad ? /** @type {const} */ ('true') : undefined, required: spec.required && !f.optional };
  const s = value == null ? '' : spec.type === 'datetime' && typeof value === 'number' ? localInput(value) : String(value);
  if (spec.type === 'multi') {
    const list = picks[f.pick ?? ''] ?? [];
    const on = new Set(Array.isArray(value) ? value : []);
    return (
      <fieldset class={`fr-formfield fr-records__multi ${f.wide !== false ? 'is-wide' : ''}${size}`}>
        <legend class="fr-label">{label}</legend>
        {hint && <p class="fr-hint">{hint}</p>}
        {list.length === 0 && <p class="fr-hint">{t(`frame.${m.id}.f.${f.as ?? f.col}.none`)}</p>}
        <div class="fr-records__multilist">
          {list.map((p) => (
            <label key={p.key} class="fr-check">
              <input type="checkbox" checked={on.has(p.key)} onChange={(e) => {
                const next = new Set(on);
                if (/** @type {HTMLInputElement} */ (e.currentTarget).checked) next.add(p.key); else next.delete(p.key);
                onChange([...next]);
              }} />
              <span>{p.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (spec.type === 'check') {
    return (
      <label class={`fr-check fr-formfield ${f.wide ? 'is-wide' : ''}${size}`}>
        <input type="checkbox" checked={value === 1 || value === true} onChange={(e) => onChange(/** @type {HTMLInputElement} */ (e.currentTarget).checked ? 1 : 0)} />
        <span>{label}{f.hint && <span class="fr-hint fr-records__checkhint">{hint}</span>}</span>
      </label>
    );
  }
  if (f.checks) {
    const on = new Set(s ? s.split(', ') : []);
    return (
      <fieldset class={`fr-formfield fr-records__multi ${f.wide !== false ? 'is-wide' : ''}${size}`}>
        <legend class="fr-label">{label}</legend>
        {hint && <p class="fr-hint">{hint}</p>}
        <div class="fr-records__multilist">
          {f.checks.map((o) => (
            <label key={o} class="fr-check">
              <input type="checkbox" checked={on.has(o)} onChange={(e) => {
                const next = new Set(on);
                if (/** @type {HTMLInputElement} */ (e.currentTarget).checked) next.add(o); else next.delete(o);
                onChange(/** @type {readonly string[]} */ (f.checks).filter((x) => next.has(x)).join(', ') || null);
              }} />
              <span>{optionWord(m, f, o)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  /** @type {import('preact').ComponentChildren} */ let input;
  if (f.choices && f.choices.length > DROPDOWN_MAX) {
    // A long list (job titles): type, and pick from what matches; the words are kept as typed
    // until one matches, and the list's value is kept once one does.
    const list = `fr-rec-list-${m.id}-${f.col}`;
    const shownAs = f.choices.find((c) => c[0] === s)?.[1] ?? s;
    const q = shownAs.toLowerCase();
    const hits = q.length < 2 ? [] : f.choices.filter((c) => c[1].toLowerCase().includes(q)).slice(0, 40);
    input = (
      <>
        <input class="fr-input" type="text" value={shownAs} autoComplete="off" list={list} onInput={(e) => { const typed = val(e); onChange(f.choices?.find((c) => c[1] === typed)?.[0] ?? typed); }} {...common} />
        <datalist id={list}>{hits.map((c) => <option key={c[0]} value={c[1]} />)}</datalist>
      </>
    );
  } else if (f.choices) {
    input = (
      <select class="fr-select" value={s} onChange={(e) => onChange(val(e) || null)} {...common}>
        <option value="">{spec.required ? t('frame.records.pick') : t('frame.records.none')}</option>
        {s && !f.choices.some((c) => c[0] === s) && <option value={s}>{s}</option>}
        {f.choices.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
      </select>
    );
  } else if ((spec.type === 'ref' && f.create) || (spec.type === 'text' && f.pick)) {
    const list = `fr-rec-list-${m.id}-${f.col}`;
    input = (
      <>
        <input class="fr-input" type="text" value={s} autoComplete="off" list={list} maxLength={spec.type === 'text' ? spec.max : 120} placeholder={f.placeholder} onInput={(e) => onChange(val(e))} {...common} />
        <datalist id={list}>{f.suggest ? f.suggest(s, picks).map((o) => <option key={o.value} value={o.value} label={o.label} />) : (picks[f.pick ?? ''] ?? []).map((p) => <option key={p.key} value={p.name} />)}
          {f.lookup && lookedUp(f, s, picks, lists).map(([v, where]) => <option key={`l-${v}-${where}`} value={v} label={where || undefined} />)}</datalist>
      </>
    );
  } else if (spec.type === 'choice' || spec.type === 'ref') {
    const options = spec.type === 'ref' ? (picks[f.pick ?? ''] ?? []).map((p) => /** @type {[string, string]} */ ([p.key, f.label ? f.label(p) : p.name])) : (f.options ?? spec.options ?? []).map((o) => /** @type {[string, string]} */ ([o, optionWord(m, f, o)]));
    input = (
      <>
        <select class="fr-select" value={s} onChange={(e) => onChange(val(e) || null)} {...common}>
          <option value="">{spec.required ? t('frame.records.pick') : t('frame.records.none')}</option>
          {options.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
        {/* Nothing to pick from yet: say so, rather than a dropdown that can't be filled. */}
        {spec.type === 'ref' && options.length === 0 && <p class="fr-hint fr-records__nothing" data-nothing>{t('frame.records.nothingToPick')}</p>}
      </>
    );
  } else if (spec.type === 'long') {
    input = <textarea class="fr-input fr-records__long" rows={3} maxLength={spec.max} value={s} onInput={(e) => onChange(val(e))} {...common} />;
  } else {
    // A url box takes what's typed as text, then adds https:// when you leave it (app/form-smart.js), so "example.com" is never refused.
    const kind = f.loose || smart?.tidy === 'url' ? 'text' : smart?.type ?? { date: 'date', datetime: 'datetime-local', time: 'time', month: 'month', url: 'url', whole: 'number', number: 'number', money: 'text' }[/** @type {string} */ (spec.type)] ?? 'text';
    // Suggestions as you type: a standard list (units, colors) or what you've written in earlier rows.
    // A long list (colleges, banks, medicine names) offers the closest names to what's typed, with where or what they are beside them.
    const found = smart?.suggest && SEARCHED.has(smart.suggest) ? closest(lists?.get(smart.suggest) ?? [], s) : null;
    const words = found ? found.map((c) => c[0]) : smart?.suggest ? (lists?.get(smart.suggest) ?? []).map((c) => c[1]) : smart?.history && rows ? historyOf(rows, f.col) : [];
    const beside = found ? new Map(found.map((c) => [c[0], c[1]])) : null;
    const sug = words.length ? `${formId ?? 'fr-rec'}-${f.col}-sug` : undefined;
    const box = (
      <input class="fr-input" type={/** @type {any} */ (kind)} value={s} autoComplete="off" placeholder={f.placeholder ?? (smart?.tidy ? t(`frame.form.ph.${smart.tidy}`) : undefined)} list={sug}
        inputMode={/** @type {any} */ (smart?.inputMode ?? (spec.type === 'money' ? 'decimal' : spec.type === 'partial' || spec.digits ? 'numeric' : spec.type === 'url' ? 'url' : undefined))}
        autoCapitalize={spec.type === 'url' || smart?.tidy === 'email' ? 'off' : undefined} spellcheck={spec.type === 'url' || smart?.tidy === 'email' ? false : undefined}
        min={spec.type === 'whole' || spec.type === 'number' ? spec.min : undefined} max={spec.type === 'whole' || spec.type === 'number' ? spec.max : undefined}
        step={spec.type === 'number' ? 'any' : undefined} maxLength={spec.type === 'text' ? f.typeMax ?? spec.max : undefined}
        onInput={(e) => onChange(val(e))}
        onBlur={smart?.tidy ? (e) => { const was = val(e); const now = tidyValue(smart.tidy, was); if (now !== was) onChange(now); } : undefined} {...common} />
    );
    input = (
      <>
        {smart?.prefix || smart?.suffix
          ? <span class="fr-affix">{smart.prefix && <span class="fr-affix__pre" aria-hidden="true" data-text={smart.prefix} />}{box}{smart.suffix && <span class="fr-affix__post" aria-hidden="true" data-text={smart.suffix} />}</span>
          : box}
        {sug && <datalist id={sug}>{words.map((w, i) => <option key={`${i}-${w}`} value={w} label={beside?.get(w) || undefined} />)}</datalist>}
      </>
    );
  }
  // The unit shows beside the box; a screen reader hears it with the label.
  return <Field label={label} hint={hint} wide={f.wide || spec.type === 'long'} size={smart?.size}>{input}</Field>;
}
