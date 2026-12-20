// Builds the in-depth design's new modules into the app (Adam, December 19: "an app that only
// needs me to create the additional API keys"). The design (design/everything/specs) lists every
// group, module, tab and column with its kind, words and help; this writes, from it:
//
//   db/v2/schema.sql          the design's new tables, between the "spec tables" markers
//   db/v2/spec-tables.js      their fields for db/v2/records.js (every value checked before it's written)
//   db/v2/spec-sync.js        how they sync (every column its own group; refs and parents)
//   db/v2/spec-queries.js     each tab's rows and each table's names, for the screens
//   app/spec/manifest.js      the modules, tabs and fields the shared screen shows (app/spec/SpecScreen.jsx)
//   app/catalog/spec/*.js     their words, one part a module, loaded with its screen
//
// Modules the app already had (scripts/spec-app-map.js) are left to their own code. Nothing the
// design leaves unsaid is guessed: a column worked out from others (calc) or a tab that sums up
// others (from: view) shows only once its module's code works it out (app/spec/views.js).
//
//   node scripts/spec-app.mjs          (then npm run db:types; tests in app/spec/spec.test.js)

import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { specFiles } from '../design/everything/tools/spec-order.mjs';
import { isReligious } from '../core/no-religion.js';
import { TABLES as RECORD_TABLES } from '../db/v2/record-tables.js';
import { SPEC as SYNC_SPEC } from '../db/v2/sync-spec.js';
import { MAPPED, LIST_REFS, ITEM, HELD, COMMONS_TABLE, COMMONS_NAMES, COMMONS_HIDDEN, APP_TABS } from './spec-app-map.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const at = (/** @type {string} */ p) => path.join(root, p);

/** The design, as the prototype and the workbook read it. */
export function loadDesign() {
  const dir = at('design/everything/specs');
  /** @type {any} */ const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of specFiles(dir)) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx);
  return ctx.SEY;
}

/** The app's tables today: name -> its columns. */
function appTables(sql) {
  /** @type {Map<string, Set<string>>} */ const out = new Map();
  for (const m of sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\)/g)) out.set(m[1], new Set([...m[2].matchAll(/^\s+([A-Z]\w*) [A-Z]/gm)].map((x) => x[1])));
  return out;
}

const camel = (/** @type {string} */ s) => s.replace(/[^A-Za-z0-9]+(\w)/g, (_, c) => c.toUpperCase());
const quote = (/** @type {string} */ s) => `'${String(s).replace(/'/g, "''")}'`;
const js = (/** @type {unknown} */ v) => JSON.stringify(v);
/** "client" from "Client", "an account" from "Account". */
const aOr = (/** @type {string} */ w) => (/^[aeiou]/i.test(w) && !/^(one|uni|use|usu|uti|ure|eu)/i.test(w) ? 'an ' : 'a ') + w;
const lower = (/** @type {string} */ w) => (/^[A-Z]{2,}/.test(w) || /^[A-Z][a-z]*[A-Z]/.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1));

/**
 * A design column: [name, kind, label, help, flags]. Kinds: text long code email phone tags place
 * file last4 month time year int num money pct rating dur date datetime bool url pick:A|B checks:A|B
 * ref:Table calc. Flags: req list adv new priv more fed auto=… via=….
 */
/** Design columns named like SQL words (Where, With, Group): the app keeps them under a plainer name. */
export const RENAMED = { Action: 'ActionText', From: 'FromWhere', When: 'WhenAt', Where: 'WherePlace', Raise: 'RaisePct', Match: 'MatchText', Left: 'LeftAmount', Group: 'GroupName',
  Check: 'CheckAmount', Limit: 'LimitText', With: 'WithPeople', Instead: 'InsteadText', Following: 'IsFollowing', For: 'ForWhom', Trigger: 'TriggerText', On: 'OnWhat' };

/** The text column beside a place column: PlaceKey's words are PlaceName. */
export const placeText = (/** @type {string} */ col) => `${col.replace(/Key$/, '')}Name`;

function readCol(/** @type {any[]} */ c) {
  const [design, kind, label, help = '', flags = ''] = c;
  const name = RENAMED[/** @type {keyof typeof RENAMED} */ (design)] ?? design;
  const f = String(flags).split(/\s+/).filter(Boolean);
  const auto = f.find((x) => x.startsWith('auto='))?.slice(5) ?? null;
  const via = f.find((x) => x.startsWith('via='))?.slice(4) ?? null;
  const [base, rest = ''] = String(kind).split(/:(.*)/s);
  return { name, kind: base, arg: rest, label: label || name, help, req: f.includes('req'), list: f.includes('list'), adv: f.includes('adv'), priv: f.includes('priv'), auto, via, text: placeText(name),
    /** @type {string | undefined} */ def: undefined, extra: false, hidden: false };
}

/** A column of one of the design's tables, in commons' spelling (COMMONS_NAMES, COMMONS_TABLE). */
function colOf(/** @type {string} */ table, /** @type {any[]} */ raw) {
  const c = readCol(raw);
  const names = /** @type {Record<string, string>} */ (COMMONS_NAMES[/** @type {keyof typeof COMMONS_NAMES} */ (table)] ?? {});
  if (names[c.text]) c.text = names[c.text];
  if (names[c.name]) c.name = names[c.name];
  if (c.kind === 'ref') c.arg = COMMONS_TABLE[/** @type {keyof typeof COMMONS_TABLE} */ (c.arg)] ?? c.arg;
  return c;
}

/** Words for a commons column the design doesn't name: BillingEmail is "Billing email", IsAllDay "All day". */
export function wordsOf(/** @type {string} */ name) {
  const parts = name.replace(/ID$/, '').replace(/^Is(?=[A-Z])/, '').split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
  return parts.map((w, i) => (/^[A-Z0-9]+$/.test(w) && w.length > 1 ? w : i ? w.toLowerCase() : w)).join(' ').replace(/\bMm\b/, 'mm').replace(/\bMbps\b/i, 'Mbps');
}

/** Commons stores "Cancelled"; Seymour's words say "Canceled" (American English). The same option either way. */
const sameOption = (/** @type {string} */ a, /** @type {string} */ b) => a.toLowerCase().replace(/cancel+ed/g, 'canceled') === b.toLowerCase().replace(/cancel+ed/g, 'canceled');
/** What an option is shown as. */
export const optionWords = (/** @type {string} */ o) => o.replace(/([Cc])ancel+ed/g, '$1anceled');

/** The SQL a column is kept as. */
function sqlOf(/** @type {ReturnType<typeof readCol>} */ c, /** @type {boolean} */ notNull) {
  const nn = notNull ? ' NOT NULL' : '';
  const chk = (/** @type {string} */ test) => (notNull ? ` CHECK (${test})` : ` CHECK (${c.name} IS NULL OR ${test})`);
  switch (c.kind) {
    case 'pick': return `TEXT${nn}${chk(`${c.name} IN (${c.arg.split('|').map(quote).join(', ')})`)}`;
    case 'date': return `TEXT${nn}${chk(`${c.name} GLOB '[0-9][0-9][0-9][0-9]*'`)}`;
    case 'month': return `TEXT${nn}${chk(`${c.name} GLOB '[0-9][0-9][0-9][0-9]*'`)}`;
    case 'time': return `TEXT${nn}${chk(`${c.name} GLOB '[0-2][0-9]:[0-5][0-9]'`)}`;
    case 'last4': return `TEXT${nn}${chk(`length(${c.name}) <= 4`)}`;
    case 'bool': return `INTEGER${chk(`${c.name} IN (0, 1)`)}`;
    case 'datetime': case 'int': case 'year': case 'rating': case 'dur': return `INTEGER${nn}`;
    case 'num': case 'money': case 'pct': return `REAL${nn}`;
    default: return `TEXT${nn}`;
  }
}

/** A commons default, as SQL ('' for none). */
function defaultOf(/** @type {ReturnType<typeof readCol>} */ c) {
  if (c.def == null) return '';
  // "today" and "now" are commons' words for the moment a row is made; the app fills those in, not SQL.
  if (['date', 'month', 'datetime', 'time'].includes(c.kind) && !/^\d{4}/.test(c.def)) return '';
  if (c.kind === 'bool') return ` DEFAULT ${/^(true|1)$/i.test(c.def) ? 1 : 0}`;
  if (['int', 'year', 'rating', 'dur', 'num', 'money', 'pct'].includes(c.kind)) return Number.isFinite(Number(c.def)) ? ` DEFAULT ${Number(c.def)}` : '';
  return ` DEFAULT ${quote(c.def)}`;
}

/** The field a column is checked as (db/v2/records.js FieldSpec), as code. */
function fieldOf(/** @type {ReturnType<typeof readCol>} */ c, /** @type {string | null} */ ref) {
  const req = c.req ? ', required: true' : '';
  switch (c.kind) {
    case 'pick': return `{ type: 'choice', options: ${js(c.arg.split('|'))}${req} }`;
    case 'checks': return `{ type: 'text', max: 1000, checks: ${js(c.arg.split('|'))}${req} }`;
    case 'long': return `{ type: 'long', max: 10000${req} }`;
    case 'date': return /year optional|or just the year|partial/i.test(c.help) ? `{ type: 'partial'${req} }` : `{ type: 'date'${req} }`;
    case 'month': return `{ type: 'partial'${req} }`;
    case 'time': return `{ type: 'time'${req} }`;
    case 'datetime': return `{ type: 'datetime'${req} }`;
    case 'bool': return `{ type: 'check' }`;
    case 'int': case 'dur': return `{ type: 'whole', min: 0, max: 1000000000${req} }`;
    case 'year': return `{ type: 'whole', min: 1000, max: 2200${req} }`;
    case 'rating': return `{ type: 'whole', min: 1, max: 5${req} }`;
    case 'pct': return `{ type: 'number', min: -1000, max: 1000${req} }`;
    case 'num': return `{ type: 'number', min: -1000000000000, max: 1000000000000${req} }`;
    case 'money': return `{ type: 'money', min: 0, max: 100000000${req} }`;
    case 'url': case 'file': return `{ type: 'url'${req} }`;
    case 'email': return `{ type: 'text', max: 254${req} }`;
    case 'phone': return `{ type: 'text', max: 40${req} }`;
    case 'last4': return `{ type: 'text', max: 4, last4: true${req} }`;
    case 'code': return `{ type: 'text', max: 60${req} }`;
    case 'tags': return `{ type: 'text', max: 1000${req} }`;
    case 'ref': return ref ? `{ type: 'ref', ref: ${js(ref)}${req} }` : `{ type: 'text', max: 200${req} }`;
    default: return `{ type: 'text', max: 300${req} }`;
  }
}

export function build() {
  const S = loadDesign();
  // Commons first: the two tables commons names otherwise take its names.
  for (const g of S.groups) for (const m of g.modules) for (const t of m.tabs) t.table = COMMONS_TABLE[/** @type {keyof typeof COMMONS_TABLE} */ (t.table)] ?? t.table;
  const SHAPES = /** @type {{ commons: string, tables: Record<string, { columns: any[] }> }} */ (JSON.parse(fs.readFileSync(at('design/everything/commons/shapes.json'), 'utf8')));
  const schema = fs.readFileSync(at('db/v2/schema.sql'), 'utf8');
  const BEGIN = '-- BEGIN spec tables (scripts/spec-app.mjs: the in-depth design\'s new tables; do not edit by hand)';
  const END = '-- END spec tables';
  // The app's own tables, less the columns this script added to them last time (each line ends "-- spec column").
  const handSql = (schema.includes(BEGIN) ? schema.slice(0, schema.indexOf(BEGIN)) + schema.slice(schema.indexOf(END) + END.length) : schema).replace(/^.*-- spec column\n/gm, '');
  const have = appTables(handSql);
  const sections = new Set(fs.readFileSync(at('app/sections.js'), 'utf8').match(/id: '[a-zA-Z]+'/g)?.map((x) => x.slice(5, -1)) ?? []);
  const routes = new Set(fs.readFileSync(at('app/router.js'), 'utf8').match(/\['\/[a-z-]*/g)?.map((x) => x.slice(3)) ?? []);
  const parts = new Set(Object.keys((fs.readFileSync(at('app/catalog/parts.js'), 'utf8').match(/^ {2}(\w+):/gm) ?? []).reduce((a, x) => ({ ...a, [x.trim().slice(0, -1)]: 1 }), {})));

  /** Every new table: name -> { cols: Map<col, readCol>, name: its name column, tabs } */
  /** @type {Map<string, { cols: Map<string, any>, nameCol: string, tabs: string[], labels: Map<string, string>, colTabs?: Map<string, Set<string>> }>} */
  const tables = new Map();
  /** @type {any[]} */ const modules = [];
  /** @type {Record<string, string>} */ const gaps = {};

  for (const g of S.groups) for (const m of g.modules) {
    const key = `${g.id}.${m.id}`;
    if (MAPPED[key]) continue;
    for (const t of m.tabs) {
      if (t.from === 'view') continue;
      if (have.has(t.table)) continue; // an app table: its module's pass adds what's missing
      const T = tables.get(t.table) ?? { cols: new Map(), nameCol: '', tabs: [], labels: new Map() };
      T.tabs.push(`${key}.${t.id}`);
      for (const raw of t.cols) {
        const c = colOf(t.table, raw);
        if (c.kind === 'calc' || c.via) continue;
        (T.colTabs ??= new Map()).set(c.name, (T.colTabs.get(c.name) ?? new Set()).add(`${key}.${t.id}`));
        const was = T.cols.get(c.name);
        if (was && was.kind === 'pick' && c.kind === 'pick') { was.arg = [...new Set([...was.arg.split('|'), ...c.arg.split('|')])].join('|'); continue; }
        if (!was) T.cols.set(c.name, { ...c });
        // A place keeps its key (commons places) and the words it was typed as, for the card.
        if (c.kind === 'place' && !T.cols.has(c.text)) T.cols.set(c.text, readCol([c.text, 'text', c.label, '', '']));
      }
      if (!T.nameCol) {
        const cols = t.cols.map((/** @type {any[]} */ raw) => colOf(t.table, raw)).filter((c) => c.kind !== 'calc' && !c.via);
        // What a row is called: its first required words, else what it's of (a habit, a child), else its first words.
        const named = cols.find((c) => c.req && (c.kind === 'text' || c.kind === 'code')) ?? cols.find((c) => c.req && (c.kind === 'ref' || c.kind === 'pick' || c.kind === 'place'))
          ?? cols.find((c) => c.req) ?? cols.find((c) => c.kind === 'text') ?? cols[0];
        T.nameCol = (named?.kind === 'place' ? named.text : named?.name) ?? 'Name';
      }
      tables.set(t.table, T);
    }
  }

  // A table two tabs share: a column only one of them shows can't be required (the other's form couldn't fill it in).
  for (const T of tables.values()) for (const c of T.cols.values()) if (c.req && T.tabs.length > 1 && (T.colTabs?.get(c.name)?.size ?? 0) < T.tabs.length) c.req = false;

  // Refs to tables the design names but nobody lists (an office, a sports team): a small table of names.
  for (const T of [...tables.values()]) for (const c of T.cols.values()) {
    if (c.kind !== 'ref') continue;
    if (LIST_REFS[c.arg]) continue;
    if (!have.has(c.arg) && !tables.has(c.arg)) tables.set(c.arg, { cols: new Map([['Name', readCol(['Name', 'text', 'Name', '', 'req list'])]]), nameCol: 'Name', tabs: [], labels: new Map() });
  }

  const isTable = (/** @type {string} */ n) => have.has(n) || tables.has(n);
  // Commons first: each table takes commons' shape (design/everything/commons/shapes.json): its columns in its
  // order, with its options and kinds; the design's columns commons lacks stay after them (Seymour's own). What
  // a form must have stays the design's: a column commons requires that a person can't always fill in (a
  // calendar, the person a row is about: one library is one person's) is optional here.
  const notCommons = [];
  /** @type {string[]} */ const ownCols = [];
  /** @type {string[]} */ const ownOptions = [];
  const COMMONS_SKIP = new Set(['ID', 'Key', 'UserID', 'CreatedAt', 'UpdatedAt', 'TrashedAt']);
  const SQL_OF_KIND = (/** @type {string} */ k) => (['datetime', 'int', 'year', 'rating', 'dur', 'bool'].includes(k) ? 'INTEGER' : ['num', 'money', 'pct'].includes(k) ? 'REAL' : k === 'ref' ? 'REF' : 'TEXT');
  const SQL_OF_TYPE = (/** @type {any} */ cc) => (cc.ref ? 'REF' : /^(INTEGER|BOOLEAN|DATETIME)$/.test(cc.type) ? 'INTEGER' : /^(REAL|DECIMAL)/.test(cc.type) ? 'REAL' : 'TEXT');
  /** @type {string[]} */ const kindFixes = [];
  /** @type {string[]} */ const dropped = [];
  for (const [name, T] of tables) {
    const C = SHAPES.tables[name];
    if (!C) { notCommons.push(name); continue; }
    const next = new Map();
    for (const cc of C.columns) {
      if (COMMONS_SKIP.has(cc.name)) continue;
      const mine = T.cols.get(cc.name);
      if (mine) {
        if (cc.options) cc.options = keptOptions(name, cc);
        if (cc.options && (mine.kind === 'pick' || mine.kind === 'text')) {
          const extra = mine.kind === 'pick' ? mine.arg.split('|').filter((/** @type {string} */ o) => !cc.options.some((/** @type {string} */ x) => sameOption(x, o))) : [];
          for (const o of extra) ownOptions.push(`${name}.${cc.name}: ${o}`);
          mine.kind = 'pick'; mine.arg = [...cc.options, ...extra].join('|');
        }
        // A whole number in commons (a VA rating) is one here too; commons' decimals stay decimals.
        const want = SQL_OF_TYPE(cc); const got = SQL_OF_KIND(mine.kind);
        if (want !== got && want !== 'REF' && got !== 'REF' && !(want === 'TEXT' && ['date', 'month', 'time'].includes(mine.kind))) {
          kindFixes.push(`${name}.${cc.name}: ${mine.kind} -> ${cc.type}`);
          mine.kind = want === 'INTEGER' ? (cc.type === 'BOOLEAN' ? 'bool' : cc.type === 'DATETIME' ? 'datetime' : 'int') : want === 'REAL' ? 'num' : 'text';
        }
        if (cc.default != null && cc.default !== 'now' && !mine.req) mine.def = String(cc.default);
        // What a new row's form starts at, required or not (a lease is Active, rent is due on the 1st).
        if (cc.default != null && cc.default !== 'now') mine.formDef = String(cc.default);
        next.set(cc.name, mine);
        continue;
      }
      if (cc.options) cc.options = keptOptions(name, cc);
      const c = fromCommons(cc);
      if (c) next.set(cc.name, c);
    }
    for (const [k, c] of T.cols) if (!next.has(k)) { next.set(k, c); ownCols.push(`${name}.${k}`); }
    T.cols = next;
  }
  if (notCommons.length) throw new Error(`Not in commons ${SHAPES.commons} (ask the commons thread, then rerun scripts/commons-shapes.mjs): ${notCommons.join(', ')}`);

  /** Commons' options less anything religious (no religion in Seymour, Adam December 19: genealogy's "Church Record"). */
  function keptOptions(/** @type {string} */ table, /** @type {any} */ cc) {
    const kept = cc.options.filter((/** @type {string} */ o) => !isReligious(o));
    for (const o of cc.options) if (!kept.includes(o)) dropped.push(`${table}.${cc.name}: ${o}`);
    return kept;
  }

  /** A commons column the design doesn't name, as a column of Seymour's (or null: a link to a table Seymour doesn't keep). */
  function fromCommons(/** @type {any} */ cc) {
    const c = readCol([cc.name, 'text', wordsOf(cc.name), '', 'adv']);
    c.extra = true; c.hidden = COMMONS_HIDDEN.test(cc.name);
    if (cc.default != null && cc.default !== 'now') c.def = String(cc.default);
    const listOf = { CurrencyCode: 'Currencies', CountryCode: 'Countries', StateCode: 'States', LanguageCode: 'Languages' }[/** @type {string} */ (cc.name)];
    if (cc.ref || listOf) {
      const to = cc.ref ?? listOf;
      if (!LIST_REFS[to] && !isTable(to)) return null;
      c.kind = 'ref'; c.arg = to; return c;
    }
    const t = String(cc.type);
    c.kind = t === 'DATE' ? 'date' : t === 'DATETIME' ? 'datetime' : t === 'BOOLEAN' ? 'bool' : t === 'TIME' ? 'time'
      : t === 'INTEGER' ? (/Year$/.test(cc.name) ? 'year' : 'int')
      : /^(REAL|DECIMAL)/.test(t) ? (/Percent$/.test(cc.name) ? 'pct' : /(Cost|Price|Rent|Fee|Deposit|Budget|Balance|Amount|Pay|Value|Payment|Income)(PerYear|PerMonth)?$/.test(cc.name) ? 'money' : 'num')
      : cc.options ? 'pick' : /URL$/.test(cc.name) ? 'url' : /Email$/.test(cc.name) ? 'email' : /Phone$/.test(cc.name) ? 'phone' : /LastFour$/.test(cc.name) ? 'last4'
      : /^(Notes|Description|Feedback|Goals)$/.test(cc.name) ? 'long' : 'text';
    if (c.kind === 'pick') c.arg = cc.options.join('|');
    return c;
  }
  /** The name column of any table a ref can point at. */
  const recordTables = fs.readFileSync(at('db/v2/record-tables.js'), 'utf8');
  const nameOf = (/** @type {string} */ table) => tables.get(table)?.nameCol ?? recordTables.match(new RegExp(`\\n  ${table}: \\{ name: '(\\w+)'`))?.[1]
    ?? (have.get(table)?.has('Name') ? 'Name' : have.get(table)?.has('Title') ? 'Title' : null);

  /** The name column of a table when it's typed words, so a typed name can make a row there. */
  const typedName = (/** @type {string} */ table) => {
    const n = nameOf(table);
    const c = tables.get(table)?.cols.get(n ?? '');
    if (!n || (c && ['ref', 'pick', 'date', 'datetime', 'int', 'num', 'money'].includes(c.kind))) return null;
    // An app table: every other column a new row must have is a choice it can start at (else pick a row instead).
    if (!tables.has(table) && have.has(table)) return appStarts(table, n) ? n : null;
    // A row made from a typed name needs nothing else it can't start with (a status starts at its first option).
    const T = tables.get(table);
    if (T && [...T.cols.values()].some((x) => x.req && x.name !== n && (x.kind !== 'pick' || (!x.arg.split('|').includes('Other') && !/Status$/.test(x.name))))) return null;
    return n;
  };
  /** An app table's columns a new row must have (NOT NULL, no default), beyond its key and name: each a choice it starts at ("Other" where there is one), or null when one isn't a choice. */
  function appStarts(/** @type {string} */ table, /** @type {string} */ name) {
    const body = handSql.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\)`))?.[1] ?? '';
    /** @type {Record<string, string>} */ const out = {};
    for (const line of body.split('\n')) {
      const m = line.match(/^\s+([A-Z]\w*) (?:TEXT|INTEGER|REAL)\b(.*)$/);
      if (!m || !/NOT NULL/.test(m[2]) || /DEFAULT/.test(m[2]) || ['ID', 'Key', name].includes(m[1])) continue;
      const opts = m[2].match(/IN \(([^)]*)\)/)?.[1].match(/'([^']*)'/g)?.map((x) => x.slice(1, -1));
      // Only a state a new row is honestly in (a status's first step) or "Other": never a guess at what it is.
      if (!opts?.length || (!opts.includes('Other') && !/Status$/.test(m[1]))) return null;
      out[m[1]] = opts.includes('Other') ? 'Other' : opts[0];
    }
    return out;
  }
  /** What a row made from a typed name starts with: each required choice at its first option. */
  const startsWith = (/** @type {string} */ table) => {
    if (!tables.has(table) && have.has(table)) { const a = appStarts(table, nameOf(table) ?? ''); return a && Object.keys(a).length ? a : null; }
    const T = tables.get(table);
    const picks = T ? [...T.cols.values()].filter((x) => x.req && x.kind === 'pick') : [];
    return picks.length ? Object.fromEntries(picks.map((x) => [x.name, x.arg.split('|').includes('Other') ? 'Other' : x.arg.split('|')[0]])) : null;
  };

  // -------------------------------------------------------------- tabs on the app's own tables
  // A tab of the design that keeps its rows in a table the app has already (a retirement account is an
  // Accounts row, a camera is one of your Belongings) shows those rows, filtered as APP_TABS says
  // (scripts/spec-app-map.js), so they're one row in every module that shows them. A column the design
  // asks for that the table lacks is added to it, in commons' spelling ("-- spec column").
  /** The columns of an app table as its SQL says. @param {string} table */
  const handCols = (table) => {
    const body = handSql.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\)`))?.[1] ?? '';
    /** @type {Map<string, { type: string, notNull: boolean, def: boolean, value?: string | number, options: string[] | null, ref: string | null }>} */ const out = new Map();
    for (const line of body.split('\n')) {
      const m = line.match(/^\s+([A-Z]\w*) (TEXT|INTEGER|REAL)\b(.*)$/);
      if (!m) continue;
      const rest = m[3].replace(/--.*$/, '');
      const opts = rest.match(/\bIN \(([^)]*)\)/)?.[1].match(/'([^']*)'/g)?.map((x) => x.slice(1, -1)) ?? null;
      const d = rest.match(/DEFAULT (?:'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?))(?=[\s,]|$)/);
      out.set(m[1], { type: m[2], notNull: /NOT NULL/.test(rest), def: /DEFAULT/.test(rest), value: d ? (d[1] != null ? d[1].replace(/''/g, "'") : Number(d[2])) : undefined, options: opts?.length ? opts : null, ref: rest.match(/REFERENCES (\w+)/)?.[1] ?? null });
    }
    return out;
  };
  // The app's own records tables (db/v2/record-tables.js): what their screens require.
  /** @type {Record<string, Record<string, { required?: boolean }>>} */
  const handFields = Object.fromEntries(Object.entries(RECORD_TABLES).map(([n, x]) => [n, /** @type {any} */ (x).fields]));
  const SYNCED = new Set([...fs.readFileSync(at('db/v2/sync-spec.js'), 'utf8').matchAll(/^ {2}([A-Z]\w*): \{$/gm)].map((x) => x[1]));
  /** tab key -> its table, columns, filter and what a new row starts with */
  /** @type {Map<string, { table: string, cols: Map<string, any>, nameCol: string, where: string, sets: Record<string, any>, order: string }>} */ const appTabs = new Map();
  /** app table -> the columns added to it */
  /** @type {Map<string, Map<string, any>>} */ const addCols = new Map();
  /** @type {string[]} */ const appGaps = [];
  for (const g of S.groups) for (const m of g.modules) for (const t of m.tabs) {
    const key = `${g.id}.${m.id}`; const tk = `${key}.${t.id}`;
    const A = /** @type {Record<string, any>} */ (APP_TABS)[tk];
    if (!A || MAPPED[key] || t.from === 'view' || !have.has(t.table)) continue;
    const hc = handCols(t.table);
    if (!hc.has('Key') || !hc.has('TrashedAt')) throw new Error(`${tk}: ${t.table} has no Key or TrashedAt, so the records screen can't keep its rows`);
    const C = SHAPES.tables[t.table];
    const cols = new Map();
    const want = (/** @type {any} */ c) => {
      const h = hc.get(c.name);
      const cc = C?.columns.find((x) => x.name === c.name);
      if (h) {
        // The app's column decides: its options, its link, whether a row must have it.
        if (h.options && c.kind !== 'checks') { c.kind = 'pick'; c.arg = h.options.join('|'); }
        if (A.options?.[c.name]) { c.kind = 'pick'; c.arg = A.options[c.name].join('|'); }
        if (h.ref) { if (c.kind !== 'ref') c.kind = 'ref'; c.arg = h.ref; }
        if (h.type === 'INTEGER' && ['num', 'money', 'pct'].includes(c.kind)) c.kind = 'int';
        if (h.type === 'REAL' && ['int', 'year', 'rating'].includes(c.kind)) c.kind = 'num';
        if (h.type === 'INTEGER' && /^(date|month)$/.test(c.kind)) c.kind = 'datetime';
        c.req = (h.notNull && !h.def) || c.req;
        c.exists = true;
      } else {
        if (c.kind === 'ref' && !LIST_REFS[c.arg] && !isTable(c.arg)) { appGaps.push(`${tk}.${c.name}: links to ${c.arg}, which Seymour doesn't keep`); return; }
        if (cc?.options && c.kind !== 'checks') { c.kind = 'pick'; c.arg = keptOptions(t.table, cc).join('|'); }
        // Added to a table other screens also write: never required, so their rows stay valid.
        c.req = false; c.exists = false;
        (addCols.get(t.table) ?? addCols.set(t.table, new Map()).get(t.table)).set(c.name, c);
      }
      cols.set(c.name, c);
    };
    for (const raw of t.cols) {
      const c = colOf(t.table, raw);
      if (c.kind === 'calc' || c.via) continue;
      want(c);
      if (c.kind === 'place') {
        // The place's key is filled only when what's typed is a place Seymour knows (a town, a ZIP code), so
        // a row needs it only where the table says so.
        if (!hc.get(c.name)?.notNull) c.req = false;
        want(readCol([c.text, 'text', c.label, '', '']));
      }
    }
    let where = ''; /** @type {Record<string, any>} */ let sets = { ...(A.sets ?? {}) };
    if (A.where === 'tab') {
      const rowTab = tk; // the design's own name for the tab, the same on every device
      if (!hc.has('RowTab')) (addCols.get(t.table) ?? addCols.set(t.table, new Map()).get(t.table)).set('RowTab', { ...readCol(['RowTab', 'text', 'RowTab', '', '']), exists: false, hidden: true });
      where = ` AND x.RowTab = ${quote(rowTab)}`; sets = { ...sets, RowTab: rowTab };
    } else if (A.where && typeof A.where === 'object') {
      for (const [col, v] of Object.entries(A.where)) { where += ` AND x.${col} = ${typeof v === 'number' ? v : quote(String(v))}`; sets[col] = v; }
    } else if (typeof A.where === 'string') where = ` AND ${A.where}`;
    // A column the app's own screens require (records' TABLES) that this tab doesn't ask for starts with the
    // table's default.
    // Without a default, the form asks for it too (an expense's account, a checkup's kind of visit).
    const hand = /** @type {Record<string, any>} */ (handFields[t.table] ?? {});
    const asked = (/** @type {string} */ n, /** @type {any} */ f) => {
      const kind = f?.type === 'ref' ? `ref:${f.ref}` : f?.type === 'choice' ? `pick:${f.options.join('|')}` : f?.type === 'partial' || f?.type === 'date' ? 'date'
        : f?.type === 'long' ? 'long' : f?.type === 'money' ? 'money' : f?.type === 'whole' ? 'int' : f?.type === 'number' ? 'num' : f?.type === 'datetime' ? 'datetime'
        // A column only the SQL knows (a saved place's latitude; a text field here may be this script's own
        // last output, merged into TABLES): its type says.
        : f?.type === 'text' || !f ? (hc.get(n)?.type === 'REAL' ? 'num' : hc.get(n)?.type === 'INTEGER' ? 'int' : 'text') : null;
      if (!kind) return false;
      want({ ...readCol([n, kind, wordsOf(n), '', 'req list']), asked: true });
      return cols.has(n);
    };
    let waits = '';
    for (const [n, f] of Object.entries(hand)) {
      if (!f.required || cols.has(n) || n in sets) continue;
      const h = hc.get(n);
      if (h?.value !== undefined) sets[n] = h.value;
      else if (!asked(n, f)) { waits = n; break; }
    }
    if (waits) { appGaps.push(`${tk}: ${t.table} rows need ${waits}, which this tab doesn't ask for`); continue; }
    for (const [n, h] of hc) if (h.notNull && !h.def && !['ID', 'Key'].includes(n) && !cols.has(n) && !(n in sets)) asked(n, hand[n]);
    // Every column a new row must have is in the form or set by the tab, or the tab waits.
    const missing = [...hc].filter(([n, h]) => h.notNull && !h.def && !['ID', 'Key'].includes(n) && !cols.has(n) && !(n in sets)).map(([n]) => n);
    if (missing.length) { appGaps.push(`${tk}: ${t.table} rows need ${missing.join(', ')}, which this tab doesn't ask for`); continue; }
    appTabs.set(tk, { table: t.table, cols, nameCol: A.name ?? nameOf(t.table) ?? [...cols.keys()][0], where, sets, order: hc.has('UpdatedAt') ? 'x.UpdatedAt DESC' : 'x.ID DESC' });
  }
  // -------------------------------------------------------------- the app's own forms (forms pass)
  // Fields the forms pass adds to the app's hand-built forms (SEY.handForms in design/everything/specs/forms.js):
  // a column the table lacks is added like a tab's ("-- spec column", never required); the fields go to
  // app/spec/form-extras.js, which the records screen appends to that tab's form; their words go in a marked
  // block of the module's own words file.
  /** @type {Record<string, any[]>} */ const handExtras = {};
  /** @type {Record<string, Record<string, string>>} */ const handWords = {};
  for (const x of S.pendingHand ?? []) {
    const [mid] = x.to.split('.');
    const hc = handCols(x.table);
    if (!hc.size) throw new Error(`forms pass ${x.to}: no app table ${x.table}`);
    const W = (handWords[mid] ??= {});
    const fields = (handExtras[x.to] ??= []);
    for (const raw of x.cols) {
      const c = colOf(x.table, raw);
      const h = hc.get(c.name);
      if (h) {
        if (h.options) { c.kind = 'pick'; c.arg = h.options.join('|'); }
        if (h.ref) { c.kind = 'ref'; c.arg = h.ref; }
      } else {
        if (c.kind === 'ref' && !LIST_REFS[c.arg] && !isTable(c.arg)) throw new Error(`forms pass ${x.to}.${c.name}: links to ${c.arg}, which Seymour doesn't keep`);
        c.req = false;
        (addCols.get(x.table) ?? addCols.set(x.table, new Map()).get(x.table)).set(c.name, { ...c, exists: false });
      }
      const ref = c.kind === 'ref' && !LIST_REFS[c.arg] && isTable(c.arg) ? c.arg : null;
      const list = c.kind === 'ref' && LIST_REFS[c.arg] ? LIST_REFS[c.arg] : null;
      W[`frame.${mid}.f.${c.name}`] = c.label;
      if (c.help) W[`frame.${mid}.f.${c.name}.hint`] = c.help;
      if (c.kind === 'pick' || c.kind === 'checks') for (const o of c.arg.split('|')) W[`frame.${mid}.o.${c.name}.${o}`] = optionWords(o);
      fields.push({ col: c.name, kind: c.kind, ...(ref ? { ref, ...(typedName(ref) ? { refName: typedName(ref) } : {}) } : {}), ...(list ? { list } : {}),
        ...(c.kind === 'pick' || c.kind === 'checks' ? { options: c.arg.split('|') } : {}), card: c.list || undefined, adv: c.adv || undefined, priv: c.priv || undefined, hint: c.help ? true : undefined });
    }
  }

  // The columns added to app tables, in their CREATE TABLE after Key.
  let handWithCols = handSql;
  for (const [table, cs] of addCols) {
    const re = new RegExp(`(CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?\\n\\s+Key TEXT[^\\n]*\\n)`);
    if (!re.test(handWithCols)) throw new Error(`No Key line in ${table}`);
    const lines = [...cs.values()].map((c) => {
      if (c.kind === 'ref' && isTable(c.arg)) return `  ${c.name} INTEGER REFERENCES ${c.arg} (ID) ON DELETE SET NULL, -- spec column\n`;
      return `  ${c.name} ${sqlOf(c, false)}${defaultOf(c)}, -- spec column\n`;
    }).join('');
    handWithCols = handWithCols.replace(re, (x) => x + lines);
  }

  // -------------------------------------------------------------- schema
  let sql = `${BEGIN}\n-- Each is one kind of row of the in-depth design (December 18-19), keyed like every records table:\n-- Key is the row's own key on every device; TrashedAt is the Trash; times are UTC milliseconds.\n`;
  /** @type {string[]} */ const order = [...tables.keys()].sort();
  // Tables before the tables that point at them.
  const sorted = []; const seen = new Set();
  const visit = (/** @type {string} */ n) => { if (seen.has(n)) return; seen.add(n); for (const c of tables.get(n)?.cols.values() ?? []) if (c.kind === 'ref' && tables.has(c.arg) && c.arg !== n) visit(c.arg); sorted.push(n); };
  order.forEach(visit);
  for (const name of sorted) {
    const T = tables.get(name); if (!T) continue;
    const lines = ['  ID INTEGER PRIMARY KEY AUTOINCREMENT', '  Key TEXT NOT NULL UNIQUE'];
    /** @type {string[]} */ const checks = [];
    for (const c of T.cols.values()) {
      if (c.name === 'ID' || c.name === 'Key') continue;
      if (c.kind === 'ref' && isTable(c.arg)) lines.push(`  ${c.name} INTEGER REFERENCES ${c.arg} (ID) ON DELETE SET NULL`);
      else {
        const s = sqlOf(c, c.req);
        const m = s.match(/^(\w+(?: NOT NULL)?)( CHECK \(.*\))?$/s);
        lines.push(`  ${c.name} ${m ? m[1] : s}${defaultOf(c)}`);
        if (m?.[2]) checks.push(`  ${m[2].trim()}`);
      }
    }
    lines.push('  RowTab TEXT', '  TrashedAt INTEGER', "  CreatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))", "  UpdatedAt INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))");
    sql += `CREATE TABLE IF NOT EXISTS ${name} (\n${[...lines, ...checks].join(',\n')}\n) STRICT;\n`;
  }
  sql += END;
  const at2 = handWithCols.lastIndexOf('PRAGMA user_version');
  const nextSchema = `${handWithCols.slice(0, at2).replace(/\n+$/, '\n')}${sql}\n${handWithCols.slice(at2)}`;

  // -------------------------------------------------------------- fields and sync
  let tjs = '// Generated by scripts/spec-app.mjs from the in-depth design: the fields of its new tables. Do not edit.\n\n/** @type {Record<string, import(\'./records.js\').TableSpec>} */\nexport const SPEC_TABLES = {\n';
  let sjs = '// Generated by scripts/spec-app.mjs from the in-depth design: how its new tables sync. Do not edit.\n// Every column is its own group, so two devices changing different columns both keep theirs.\n\n/** @type {Record<string, any>} */\nexport const SPEC_SYNC = {\n';
  for (const name of sorted) {
    const T = tables.get(name); if (!T) continue;
    const fields = [...T.cols.values()].filter((c) => c.name !== 'ID' && c.name !== 'Key').map((c) => `    ${c.name}: ${fieldOf(c, c.kind === 'ref' && isTable(c.arg) ? c.arg : null)},`);
    tjs += `  ${name}: { name: ${js(T.nameCol)}, fields: {\n${fields.join('\n')}\n    RowTab: { type: 'text', max: 100 },\n  } },\n`;
    const refs = [...T.cols.values()].filter((c) => c.kind === 'ref' && isTable(c.arg));
    const groups = [...T.cols.values()].filter((c) => c.name !== 'ID' && c.name !== 'Key').map((c) => `${camel(c.name.charAt(0).toLowerCase() + c.name.slice(1))}: [${js(c.name)}]`);
    sjs += `  ${name}: {\n    key: 'Key', fixed: ['CreatedAt', 'RowTab'],\n    groups: { ${groups.join(', ')}, trash: ['TrashedAt'] },\n${refs.length ? `    refs: { ${refs.map((c) => `${c.name}: ${js(c.arg)}`).join(', ')} },\n` : ''}  },\n`;
  }
  tjs += '};\n'; sjs += `};\n\n/** The new tables in the order sync sends them: a table before the tables that point at it. */\nexport const SPEC_SYNC_ORDER = ${js(sorted)};\n`;

  // -------------------------------------------------------------- modules, queries, words
  let qjs = '// Generated by scripts/spec-app.mjs from the in-depth design: each new tab\'s rows and each new table\'s\n// names. A ref column reads as its row\'s key, with the row\'s name beside it (<column>Name). Do not edit.\n\n/** @type {Record<string, { sql: string, tables: string[], bind: () => unknown[], shape: \'rows\' }>} */\nexport const SPEC_QUERIES = {\n';
  for (const name of sorted) {
    const T = tables.get(name); if (!T) continue;
    const nc = T.cols.get(T.nameCol);
    const refd = nc?.kind === 'ref' && isTable(nc.arg) ? nc.arg : null;
    const expr = refd ? `(SELECT r.${nameOf(refd) ?? 'Key'} FROM ${refd} r WHERE r.ID = x.${T.nameCol})` : `x.${T.nameCol}`;
    qjs += `  ${js(`spec.names.${name}`)}: {\n    sql: ${js(`SELECT x.Key AS key, COALESCE(${expr}, '') AS name FROM ${name} x WHERE x.TrashedAt IS NULL ORDER BY 2 COLLATE NOCASE LIMIT 5000`)},\n    tables: ${js([name, ...(refd ? [refd] : [])])}, bind: () => [], shape: 'rows',\n  },\n`;
  }
  // Names of the app's own tables the new ones point at (People, Organizations…), for their pickers.
  const appRefs = new Set([...tables.values()].flatMap((T) => [...T.cols.values()].filter((c) => c.kind === 'ref' && have.has(c.arg)).map((c) => c.arg)));
  for (const g of S.groups) for (const m of g.modules) if (!MAPPED[`${g.id}.${m.id}`]) for (const t of m.tabs) for (const raw of t.cols) { const c = colOf(t.table, raw); if (c.kind === 'ref' && have.has(c.arg)) appRefs.add(c.arg); }
  for (const name of [...appRefs].sort()) {
    const n = nameOf(name);
    if (!n || !have.get(name)?.has('Key')) continue;
    qjs += `  ${js(`spec.names.${name}`)}: {\n    sql: ${js(`SELECT Key AS key, ${n} AS name FROM ${name} WHERE ${have.get(name)?.has('TrashedAt') ? 'TrashedAt IS NULL' : '1'} ORDER BY ${n} COLLATE NOCASE LIMIT 20000`)},\n    tables: [${js(name)}], bind: () => [], shape: 'rows',\n  },\n`;
  }
  const words = /** @type {Record<string, Record<string, any>>} */ ({});
  // The Modules screen's words (frame.mod.<module id>.name and .what): the app's own modules by their id in
  // app/modules/registry.js, the new ones by their section.
  const registry = fs.readFileSync(at('app/modules/registry.js'), 'utf8');
  const handId = new Map([...registry.matchAll(/\{ id: '(\w+)', group: '\w+', section: '(\w+)'/g)].map((x) => [x[2], x[1]]));
  /** @type {Record<string, string>} */ const modWords = {};
  for (const g of S.groups) for (const m of g.modules) { const sec = MAPPED[`${g.id}.${m.id}`]; const id = sec && handId.get(sec); if (id) modWords[`frame.mod.${id}.name`] = m.name; }
  const sectionWords = /** @type {Record<string, string>} */ (Object.fromEntries(S.groups.map((g) => [`frame.group.${g.id}`, g.name])));
  // The modules the app had already take the design's names (Posts is Inbox, Budget is Banking).
  for (const g of S.groups) for (const m of g.modules) { const sec = MAPPED[`${g.id}.${m.id}`]; if (sec) sectionWords[`frame.section.${sec}`] = m.name; }
  for (const g of S.groups) for (const m of g.modules) {
    const key = `${g.id}.${m.id}`;
    if (MAPPED[key]) continue;
    let sid = m.id;
    if (sections.has(sid) || routes.has(sid) || parts.has(sid) || modules.some((x) => x.sid === sid) || /^(home|search|settings|trash|more|modules)$/.test(sid)) sid = camel(`${g.id}-${m.id}`);
    if (sections.has(sid) || routes.has(sid) || parts.has(sid)) throw new Error(`No free section id for ${key}`);
    const W = (words[sid] = {});
    const p = `frame.${sid}.`;
    sectionWords[`frame.section.${sid}`] = m.name;
    W[`${p}sub`] = m.pitch;
    const tabs = [];
    for (const t of m.tabs) {
      const app = appTabs.get(`${key}.${t.id}`);
      const stored = Boolean(app) || (t.from !== 'view' && tables.has(t.table) && !have.has(t.table));
      if (t.from !== 'view' && !stored) { gaps[`${key}.${t.id}`] = `${t.table} is an app table: its columns come in this module's pass`; }
      const cols = t.cols.map((/** @type {any[]} */ raw) => colOf(t.table, raw));
      const T = app ? { cols: app.cols, nameCol: app.nameCol, tabs: [`${key}.${t.id}`] } : stored ? tables.get(t.table) : null;
      const nameCol = T?.nameCol ?? cols[0]?.name;
      const nameLabel = cols.find((c) => c.name === nameCol)?.label ?? t.name;
      const fields = [];
      const usedLabels = new Map(Object.entries(W).filter(([k]) => k.startsWith(`${p}f.`)).map(([k, v]) => [k.slice(p.length + 2), v]));
      // Commons' columns the design doesn't show go in the form too, under "More" (adv), but not its bookkeeping.
      const extras = T ? [...T.cols.values()].filter((c) => ((c.extra && !c.hidden) || c.asked) && !cols.some((d) => d.name === c.name)) : [];
      for (const c of [...cols, ...extras]) {
        if (c.via) continue;
        const kept = T?.cols.get(c.name);
        if (kept && !c.extra) { c.kind = c.kind === 'place' ? c.kind : kept.kind; c.arg = c.kind === 'place' ? c.arg : kept.arg; c.req = kept.req; }
        const ref = c.kind === 'ref' ? (LIST_REFS[c.arg] ? null : c.arg) : null;
        const list = c.kind === 'ref' && LIST_REFS[c.arg] ? LIST_REFS[c.arg] : null;
        let as = c.name;
        if (usedLabels.has(as) && usedLabels.get(as) !== c.label) as = `${t.id}_${c.name}`;
        usedLabels.set(as, c.label);
        W[`${p}f.${as}`] = c.label;
        if (c.help) W[`${p}f.${as}.hint`] = c.help;
        if (c.kind === 'pick' || c.kind === 'checks') for (const o of c.arg.split('|')) W[`${p}o.${as}.${o}`] = optionWords(o);
        if (c.kind === 'place') { fields.push({ col: c.text, place: c.name, kind: 'place', req: c.req || undefined, card: c.list || undefined, hint: c.help ? true : undefined, as: as === c.text ? undefined : as }); continue; }
        fields.push({ col: c.name, as: as === c.name ? undefined : as, kind: c.kind, ...(ref && isTable(ref) ? { ref, ...(typedName(ref) ? { refName: typedName(ref), ...(startsWith(ref) ? { refStarts: startsWith(ref) } : {}) } : {}) } : {}), ...(list ? { list } : {}),
          ...(c.kind === 'pick' || c.kind === 'checks' ? { options: c.arg.split('|') } : {}), req: c.req || undefined, card: c.list || undefined, adv: c.adv || undefined, priv: c.priv || undefined,
          hint: c.help ? true : undefined, auto: c.auto ?? undefined, calc: c.kind === 'calc' || undefined,
          // Commons' default, as the form's starting value (never for a yes-or-no: its "on" says that).
          def: c.kind !== 'bool' ? (kept?.formDef ?? kept?.def ?? c.formDef ?? c.def ?? undefined) : undefined,
          // A yes-or-no that starts as yes (a chore is active, a gift is deductible): ticked on a new row.
          on: (c.kind === 'bool' && /^(true|1)$/i.test(String(c.def ?? ''))) || undefined,
          // A column sync keeps as it was put (a work's type): set when the row is added, never changed.
          addOnly: /** @type {any} */ (SYNC_SPEC)[t.table]?.fixed?.includes(c.name) || undefined });
      }
      W[`${p}tab.${t.id}`] = t.name;
      const [one, many] = ITEM[/** @type {keyof typeof ITEM} */ (`${sid}.${t.id}`)] ?? [lower(nameLabel), lower(t.name)];
      W[`${p}add.${t.id}`] = `Add ${aOr(one)}`;
      W[`${p}edit.${t.id}`] = `Change this ${one}`;
      W[`${p}empty.${t.id}.title`] = `No ${many} yet`;
      W[`${p}empty.${t.id}.text`] = t.about ?? '';
      if (t.filter) W[`${p}filter.${t.id}`] = t.filter;
      const query = `spec.${sid}.${t.id}`;
      if (stored && T) {
        const sel = ['x.Key AS key'];
        for (const c of T.cols.values()) {
          if (c.name === 'ID' || c.name === 'Key') continue;
          if (c.kind === 'ref' && isTable(c.arg)) {
            const rn = nameOf(c.arg);
            sel.push(`(SELECT r.Key FROM ${c.arg} r WHERE r.ID = x.${c.name}) AS ${c.name}`);
            if (rn) sel.push(`(SELECT r.${rn} FROM ${c.arg} r WHERE r.ID = x.${c.name}) AS ${c.name}Name`);
          } else sel.push(`x.${c.name}`);
        }
        const shared = T.tabs.length > 1;
        const where = app ? `x.TrashedAt IS NULL${app.where}` : `x.TrashedAt IS NULL${shared ? ` AND (x.RowTab IS NULL OR x.RowTab = ${quote(`${sid}.${t.id}`)})` : ''}`;
        qjs += `  ${js(query)}: {\n    sql: ${js(`SELECT ${sel.join(', ')} FROM ${t.table} x WHERE ${where} ORDER BY ${app ? app.order : 'x.UpdatedAt DESC'} LIMIT 5000`)},\n    tables: ${js([t.table, ...[...T.cols.values()].filter((c) => c.kind === 'ref' && isTable(c.arg)).map((c) => c.arg)].filter((x, i, a) => a.indexOf(x) === i))}, bind: () => [], shape: 'rows',\n  },\n`;
      }
      tabs.push({ id: t.id, table: t.table, query: stored ? query : null, view: t.from === 'view' || undefined, shown: t.view ?? undefined, shared: (T && T.tabs.length > 1) || undefined, nameCol, icon: t.icon ?? undefined,
        ...(app && Object.keys(app.sets).length ? { sets: app.sets } : {}), fields });
    }
    for (const tool of m.tools ?? []) { W[`${p}tool.${tool.id}`] = tool.name; W[`${p}tool.${tool.id}.about`] = tool.about; }
    modWords[`frame.mod.${sid}.name`] = m.name;
    modWords[`frame.mod.${sid}.what`] = m.pitch;
    modules.push({ sid, key, group: g.id, icon: m.icon, tabs, tools: (m.tools ?? []).map((x) => ({ id: x.id, status: x.status, uses: x.uses })), links: m.links ?? [], data: m.data ?? [], see: m.see ?? [],
      sensitive: S.sensitive?.[key] ?? undefined });
  }
  qjs += '};\n';
  // A module none of whose tabs keeps rows yet (all on app tables or views) waits for its own pass:
  // it isn't in the app until then, so nothing empty is shown.
  const waiting = modules.filter((m) => !m.tabs.some((/** @type {any} */ x) => x.query) || HELD.has(m.key));
  for (const m of waiting) { gaps[m.key] = 'module waits for its pass: no tab keeps rows yet'; modules.splice(modules.indexOf(m), 1); delete words[m.sid]; delete modWords[`frame.mod.${m.sid}.name`]; delete modWords[`frame.mod.${m.sid}.what`]; }
  const unnamed = modules.flatMap((m) => m.tabs.filter((t) => t.query && !ITEM[/** @type {keyof typeof ITEM} */ (`${m.sid}.${t.id}`)]).map((t) => `${m.sid}.${t.id}`));
  if (unnamed.length) throw new Error(`Name a row of these tabs in scripts/spec-app-map.js ITEM: ${unnamed.join(', ')}`);

  // The app tables' fields the new tabs write, and how the columns added to them sync.
  /** @type {Map<string, Map<string, any>>} */ const appFields = new Map();
  for (const a of appTabs.values()) for (const c of a.cols.values()) (appFields.get(a.table) ?? appFields.set(a.table, new Map()).get(a.table)).set(c.name, c);
  for (const [table, cs] of addCols) for (const c of cs.values()) (appFields.get(table) ?? appFields.set(table, new Map()).get(table)).set(c.name, c);
  tjs += `\n/** The app's own tables' fields the design's tabs write (merged into TABLES where it lacks them). */\n/** @type {Record<string, import('./records.js').TableSpec>} */\nexport const SPEC_APP_TABLES = {\n`;
  for (const [table, cs] of [...appFields].sort((a, b) => a[0].localeCompare(b[0]))) {
    const fields = [...cs.values()].map((c) => `    ${c.name}: ${c.name === 'RowTab' ? "{ type: 'text', max: 100 }" : fieldOf(c, c.kind === 'ref' && isTable(c.arg) ? c.arg : null)},`);
    const named = nameOf(table) ?? [...appTabs.values()].find((a) => a.table === table)?.nameCol ?? 'Name';
    tjs += `  ${table}: { name: ${js(named)}, fields: {\n${fields.join('\n')}\n  } },\n`;
  }
  tjs += '};\n';
  sjs += `\n/** How the columns this script added to the app's own tables sync (merged into SPEC). */\n/** @type {Record<string, { groups: Record<string, string[]>, refs?: Record<string, string> }>} */\nexport const SPEC_SYNC_APP = {\n`;
  for (const [table, cs] of [...addCols].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!SYNCED.has(table)) continue;
    const refs = [...cs.values()].filter((c) => c.kind === 'ref' && isTable(c.arg));
    sjs += `  ${table}: {\n    groups: { ${[...cs.values()].map((c) => `spec${c.name}: [${js(c.name)}]`).join(', ')} },\n${refs.length ? `    refs: { ${refs.map((c) => `${c.name}: ${js(c.arg)}`).join(', ')} },\n` : ''}  },\n`;
  }
  sjs += '};\n';
  for (const x of appGaps) gaps[x.split(':')[0]] = x.split(': ').slice(1).join(': ');

  // -------------------------------------------------------------- write
  const out = /** @type {Record<string, string>} */ ({
    'db/v2/schema.sql': nextSchema,
    'db/v2/spec-tables.js': tjs,
    'db/v2/spec-sync.js': sjs,
    'db/v2/spec-queries.js': qjs,
    'app/spec/manifest.js': `// Generated by scripts/spec-app.mjs from the in-depth design (design/everything/specs): the modules the\n// shared screen (app/spec/SpecScreen.jsx) builds, their tabs and their fields. Do not edit; change the\n// design and run the script again.\n\n/** @typedef {{ col: string, as?: string, kind: string, place?: string, ref?: string, refName?: string, refStarts?: Record<string, string>, list?: string, options?: string[], def?: string, req?: boolean, card?: boolean, adv?: boolean, priv?: boolean, hint?: boolean, auto?: string, calc?: boolean, on?: boolean, addOnly?: boolean }} SpecField */\n/** @typedef {{ id: string, table: string, query: string | null, view?: boolean, shown?: string, shared?: boolean, nameCol: string, icon?: string, sets?: Record<string, any>, fields: SpecField[] }} SpecTab */\n/** @typedef {{ sid: string, key: string, group: string, icon: string, tabs: SpecTab[], tools: { id: string, status: string, uses: string[] }[], links: { to: string, how: string }[], data: string[], see: string[], sensitive?: string }} SpecModule */\n\n/** @type {SpecModule[]} */\nexport const SPEC_MODULES = ${JSON.stringify(modules, null, 0).replace(/\},\{"sid"/g, '},\n  {"sid"').replace(/^\[/, '[\n  ').replace(/\]$/, ',\n]')};`,
    'app/spec/index.js': `// Generated by scripts/spec-app.mjs: the in-depth design's new modules, just what the panel, the\n// addresses and the switches need in the first download; their tabs and fields are in app/spec/manifest.js,\n// loaded with their screen. Do not edit.\n\n/** @typedef {{ sid: string, key: string, group: string, icon: string, tables: string[], sensitive?: string }} SpecEntry */\n\n/** @type {SpecEntry[]} */\nexport const SPEC_MODULES = [\n${modules.map((m) => `  ${js({ sid: m.sid, key: m.key, group: m.group, icon: m.icon, tables: [...new Set(m.tabs.map((x) => x.table))], ...(m.sensitive ? { sensitive: m.sensitive } : {}) })},`).join('\n')}\n];\n\n/** Every module of the design in its order, by group (Core first, then A to Z by name): "group.module". */\nexport const SPEC_ORDER = ${js(S.groups.flatMap((g) => g.modules.map((m) => `${g.id}.${m.id}`)))};\n\n/** The design's groups: id, icon, and whether it's Core (always on). Names are words (frame.group.<id>). */\nexport const SPEC_GROUPS = ${js(S.groups.map((g) => ({ id: g.id, icon: g.icon, core: Boolean(g.core) || undefined })))};\n\n/** The app's sections for the design's modules it had already (scripts/spec-app-map.js). */\nexport const SPEC_MAPPED = ${js(MAPPED)};\n`,
    'app/catalog/spec/en-sections.js': `// Generated by scripts/spec-app.mjs: the names of the design's new modules, in the first download.\n\n/** @type {Record<string, string>} */\nexport default ${JSON.stringify(sectionWords, null, 2)};\n`,
    'app/catalog/spec/en-mods.js': `// Generated by scripts/spec-app.mjs: each module's name and what it's for on the Modules screen (part of\n// app/catalog/en-modules.js). A module the app had already takes the design's name (Posts is Inbox). Do not edit.\n\n/** @type {Record<string, string>} */\nexport default ${JSON.stringify(modWords, null, 2)};\n`,
    'app/catalog/spec/parts.js': `// Generated by scripts/spec-app.mjs: each new module's words are a part of their own (app/words.js).\n\nexport const SPEC_PARTS = ${JSON.stringify(Object.fromEntries(modules.map((m) => [m.sid, `frame.${m.sid}.`])), null, 2)};\n`,
    'app/catalog/spec/files.js': `// Generated by scripts/spec-app.mjs: where each new module's words load from (app/words.js).\n\nexport const SPEC_FILES = {\n${modules.map((m) => `  ${m.sid}: () => import('./en-${m.sid}.js'),`).join('\n')}\n};\n`,
  });
  // -------------------------------------------------------------- connections (db/v2/link-queries.js)
  // Everything that points at a person, an organization, a home… (an organization page's accounts,
  // policies, jobs and visits): for each table three or more others link to, one query listing the rows
  // of every table that names a row of it, and which module shows each table (app/spec/homes.js).
  // Only for what a person thinks of as a thing with a history (not a category or a feed).
  const LINKED = new Set(['Organizations', 'People', 'Homes', 'Vehicles', 'Accounts', 'Pets', 'Doctors', 'Establishments', 'Trips', 'InsurancePolicies', 'Clients', 'Assets']);
  const all = appTables(nextSchema);
  /** @type {Map<string, { table: string, col: string }[]>} */ const into = new Map();
  for (const m2 of nextSchema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\)/g)) {
    const cols = all.get(m2[1]);
    if (!cols?.has('Key') || !cols.has('TrashedAt') || !cols.has('UpdatedAt')) continue;
    for (const r of m2[2].matchAll(/^\s+([A-Z]\w*) INTEGER[^\n]*REFERENCES (\w+) \(ID\)/gm)) (into.get(r[2]) ?? into.set(r[2], []).get(r[2]))?.push({ table: m2[1], col: r[1] });
  }
  const nameExpr = (/** @type {string} */ table) => {
    const n = /** @type {any} */ (RECORD_TABLES)[table]?.name ?? tables.get(table)?.nameCol ?? (all.get(table)?.has('Name') ? 'Name' : null);
    if (!n || !all.get(table)?.has(n)) return 'NULL';
    return n.endsWith('ID') ? 'NULL' : `x.${n}`;
  };
  /** @type {Record<string, [string, string, string | null][]>} */ const linkFrom = {};
  for (const [target, from] of [...into].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (from.length < 3 || !all.get(target)?.has('Key') || !LINKED.has(target)) continue;
    linkFrom[target] = from.map((f) => { const n = nameExpr(f.table); return [f.table, f.col, n === 'NULL' ? null : n.slice(2)]; });
  }
  const lq = `// Generated by scripts/spec-app.mjs: what links to a row (a person's accounts, an organization's\n// policies and visits), for every table three or more others name: each table and column that names\n// it, and the column that names that row. Do not edit.\n\n/** @type {Record<string, [string, string, string | null][]>} */\nconst FROM = {\n${Object.entries(linkFrom).map(([k, v]) => `  ${k}: ${js(v)},`).join('\n')}\n};\n\n/** @param {[string, string, string | null][]} from @param {string} target */\nconst sqlOf = (from, target) => \`\${from.map(([t, c, n]) => \`SELECT '\${t}' AS tbl, '\${c}' AS col, x.Key AS key, \${n ? \`x.\${n}\` : 'NULL'} AS name, x.UpdatedAt AS at FROM \${t} x WHERE x.\${c} = (SELECT ID FROM \${target} WHERE Key = ?) AND x.TrashedAt IS NULL\`).join(' UNION ALL ')} ORDER BY at DESC LIMIT 500\`;\n\n/** @type {Record<string, { sql: string, tables: string[], bind: (p: { key: string }) => string[], shape: 'rows' }>} */\nexport const LINK_QUERIES = Object.fromEntries(Object.entries(FROM).map(([target, from]) => [\`links.\${target}\`, {\n  sql: sqlOf(from, target), tables: [target, ...new Set(from.map((f) => f[0]))], bind: (p) => Array(from.length).fill(p.key), shape: /** @type {const} */ ('rows'),\n}]));\n`;
  // Which module shows each table: the design's (its first tab with the table) or the app's own (app/modules/registry.js).
  /** @type {Record<string, string>} */ const home = {};
  for (const mm of modules) for (const tb of mm.tabs) if (tb.query && !tb.view) home[tb.table] ??= `${mm.sid}/${tb.id}`;
  const registrySrc = fs.readFileSync(at('app/modules/registry.js'), 'utf8');
  for (const r of registrySrc.matchAll(/\{ id: '\w+', group: '\w+', section: '(\w+)', commons: \[([^\]]*)\]/g)) for (const tb of r[2].match(/'\w+'/g) ?? []) home[tb.slice(1, -1)] ??= r[1];
  out['db/v2/link-queries.js'] = lq;
  out['app/spec/homes.js'] = `// Generated by scripts/spec-app.mjs: the module (and tab) that shows each table, for links to a row's\n// module from what links to it. Do not edit.\n\n/** @type {Record<string, string>} */\nexport const TABLE_HOME = ${JSON.stringify(Object.fromEntries(Object.keys(home).sort().map((k) => [k, home[k]])), null, 0).replace(/,"/g, ',\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}')};\n`;

  // -------------------------------------------------------------- app/spec/sources.js
  // The free help each module points to (the design's programs: official pages a person opens) and the
  // data its tools use (for the credit a license asks for). Only https addresses, and nothing religious.
  /** @type {Record<string, any>} */ const programs = {}; /** @type {Record<string, any>} */ const data = {};
  // Sources the modules' own code names too (help('irs_ein') in app/spec/own/*.jsx).
  const ownDir0 = at('app/spec/own');
  const named = fs.existsSync(ownDir0) ? fs.readdirSync(ownDir0).filter((f) => f.endsWith('.jsx')).flatMap((f) => [...fs.readFileSync(path.join(ownDir0, f), 'utf8').matchAll(/\b(help|source)\('([a-z0-9_]+)'/g)].map((x) => {
    if (x[1] === 'help' ? !S.P[x[2]] : !/^https:\/\//.test(S.D[x[2]]?.url ?? '')) throw new Error(`app/spec/own names ${x[1]}('${x[2]}'), which isn't one of the design's ${x[1] === 'help' ? 'programs' : 'data sources with a page'}`);
    return x[2];
  })) : [];
  for (const id of [...modules.flatMap((m) => [...m.see, ...m.data, ...m.tools.flatMap((x) => x.uses)]), ...named]) {
    if (id.includes('.')) continue;
    const P = S.P[id]; const D = S.D[id];
    if (P && /^https:\/\//.test(P.url) && !isReligious(`${P.name} ${P.why ?? ''} ${P.who ?? ''}`)) programs[id] = { name: P.name, url: P.url, kind: P.kind, ...(P.who ? { who: P.who } : {}), ...(P.why ? { why: P.why } : {}) };
    if (D && !isReligious(`${D.name} ${D.note ?? ''}`)) data[id] = { name: D.name, by: D.by, ...(/^https:\/\//.test(D.url ?? '') ? { url: D.url } : {}), license: D.license, use: D.use, ...(D.credit ? { credit: D.credit } : {}) };
  }
  const sortObj = (/** @type {Record<string, any>} */ o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  out['app/spec/sources.js'] = `// Generated by scripts/spec-app.mjs from the design's programs and data sources\n// (design/everything/specs/programs*.js, data*.js): the free help the new modules link to, and the data\n// their tools use, with each source's license. Do not edit; change the design and run the script again.\n\n/** @typedef {{ name: string, url: string, kind: string, who?: string, why?: string }} Program */\n/** @typedef {{ name: string, by: string, url?: string, license: string, use: string, credit?: string }} DataSource */\n\n/** @type {Record<string, Program>} */\nexport const PROGRAMS = ${JSON.stringify(sortObj(programs), null, 0).replace(/\},"/g, '},\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}')};\n\n/** @type {Record<string, DataSource>} */\nexport const DATA = ${JSON.stringify(sortObj(data), null, 0).replace(/\},"/g, '},\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}')};\n`;
  // Each module's own code (app/spec/own/<sid>.jsx), loaded with its screen, and its words
  // (app/catalog/spec/own/<sid>.js), loaded with the module's own.
  const ownDir = at('app/spec/own');
  const ownFiles = fs.existsSync(ownDir) ? fs.readdirSync(ownDir) : [];
  const ownCode = modules.filter((m) => ownFiles.includes(`${m.sid}.jsx`)).map((m) => m.sid);
  const ownWordDir = at('app/catalog/spec/own');
  const ownWordFiles = fs.existsSync(ownWordDir) ? fs.readdirSync(ownWordDir) : [];
  const ownWords = new Set(modules.filter((m) => ownWordFiles.includes(`${m.sid}.js`)).map((m) => m.sid));
  out['app/spec/own.js'] = `// Generated by scripts/spec-app.mjs: the modules with code of their own (app/spec/own/<id>.jsx), each\n// loaded with its screen. Do not edit; add a file there and run the script again.\n\n/** @type {Record<string, () => Promise<{ default: import('./modules.js').OwnCode }>>} */\nexport const OWN_FILES = {\n${ownCode.map((sid) => `  ${sid}: () => import('./own/${sid}.jsx'),`).join('\n')}\n};\n`;
  out['app/catalog/spec/files.js'] = `// Generated by scripts/spec-app.mjs: where each new module's words load from (app/words.js), with its\n// own code's words (app/catalog/spec/own/<id>.js) where it has them.\n\nexport const SPEC_FILES = {\n${modules.map((m) => ownWords.has(m.sid)
    ? `  ${m.sid}: () => Promise.all([import('./en-${m.sid}.js'), import('./own/${m.sid}.js')]).then(([a, b]) => ({ default: { ...a.default, ...b.default } })),`
    : `  ${m.sid}: () => import('./en-${m.sid}.js'),`).join('\n')}\n};\n`;

  // -------------------------------------------------------------- docs/data-model.md
  const DOC_BEGIN = '<!-- BEGIN spec tables (scripts/spec-app.mjs; do not edit by hand) -->';
  const DOC_END = '<!-- END spec tables -->';
  const doc = fs.readFileSync(at('docs/data-model.md'), 'utf8');
  const handDoc = doc.includes(DOC_BEGIN) ? doc.slice(0, doc.indexOf(DOC_BEGIN)).replace(/\n+$/, '\n') + doc.slice(doc.indexOf(DOC_END) + DOC_END.length).replace(/^\n+/, '') : doc;
  const described = new Set();
  const groupName = Object.fromEntries(S.groups.map((g) => [g.id, g.name]));
  let md = `${DOC_BEGIN}\n\n## The in-depth design's tables (December 19)\n\nEach new module of the design (design/everything/specs) keeps its rows in tables of its own, written by\n\`scripts/spec-app.mjs\`. Every one has Key, RowTab (the tab a row was added from, when tables are shared), TrashedAt,\nCreatedAt and UpdatedAt.\n\n`;
  for (const g of S.groups) for (const m of g.modules) {
    const mod = modules.find((x) => x.key === `${g.id}.${m.id}`);
    if (!mod) continue;
    const mine = m.tabs.filter((t) => t.from !== 'view' && tables.has(t.table) && !described.has(t.table) && (described.add(t.table), true));
    md += `- ${m.name} (${groupName[g.id]}): ${mine.length ? mine.map((t) => `\`${t.table}\` (${String(t.about ?? t.name).replace(/\.$/, '')})`).join('; ') : 'no new tables'}.\n`;
  }
  const rest = [...tables.keys()].filter((n) => !described.has(n)).sort();
  if (rest.length) md += `- Names the new tables point at, kept for picking: ${rest.map((n) => `\`${n}\``).join(', ')}.\n`;
  if (appTabs.size) {
    md += `\n### Tabs on the app's own tables\n\nSome tabs of the design keep their rows in a table the app already had (\`APP_TABS\` in\n\`scripts/spec-app-map.js\`). Columns the tab needs that the table lacked are added to it (marked \`-- spec column\`\nin db/v2/schema.sql, never required); a tab that shares the table with other tabs sets RowTab, or a value such\nas AccountType, on the rows it adds and shows only those.\n\n`;
    for (const [tk, a] of [...appTabs].sort((x, y) => x[0].localeCompare(y[0]))) {
      const added = [...(addCols.get(a.table)?.keys() ?? [])].filter((c) => a.cols.has(c) && c !== 'RowTab');
      const how = a.sets && Object.keys(a.sets).length ? `rows with ${Object.entries(a.sets).map(([k, v]) => `${k} ${v}`).join(', ')}` : 'every row';
      md += `- \`${tk}\`: \`${a.table}\`, ${how}${added.length ? `; adds ${added.map((c) => `\`${c}\``).join(', ')}` : ''}.\n`;
    }
  }
  out['docs/data-model.md'] = `${handDoc.replace(/\n+$/, '\n')}\n${md}\n${DOC_END}\n`;
  for (const m of modules) out[`app/catalog/spec/en-${m.sid}.js`] = `// Generated by scripts/spec-app.mjs from the in-depth design: ${m.key}'s words. Do not edit.\n\n/** @type {Record<string, import('../../../core/catalog.js').Entry>} */\nexport default ${JSON.stringify(words[m.sid], null, 2)};\n`;
  // The forms pass's fields on the app's own forms, and their words in each module's words file.
  out['app/spec/form-extras.js'] = `// Generated by scripts/spec-app.mjs from the forms pass (design/everything/specs/forms.js, SEY.handForms):\n// fields the app's hand-built forms add, by module and tab. app/spec/form-extras-apply.js puts them in the form. Do not edit.\n\n/** @type {Record<string, import('./manifest.js').SpecField[]>} */\nexport const FORM_EXTRAS = {\n${Object.entries(handExtras).map(([k, v]) => `  ${js(k)}: ${js(v)},`).join('\n')}\n};\n`;
  const wordFile = new Map([...fs.readFileSync(at('app/words.js'), 'utf8').matchAll(/^ {4}(\w+): \(\) => import\('\.\/catalog\/(en-[\w-]+\.js)'\)/gm)].map((x) => [x[1], x[2]]));
  const HB = '  // BEGIN forms pass (scripts/spec-app.mjs from design/everything/specs/forms.js; do not edit by hand)';
  const HE = '  // END forms pass';
  for (const [mid, file] of wordFile) {
    const f = `app/catalog/${file}`;
    const was = fs.readFileSync(at(f), 'utf8');
    const bare = was.includes(HB) ? was.slice(0, was.indexOf(HB)) + was.slice(was.indexOf(HE) + HE.length + 1) : was;
    const W = Object.entries(handWords[mid] ?? {}).filter(([k]) => !bare.includes(`'${k}'`));
    if (!W.length) { if (bare !== was) out[f] = bare; continue; }
    const end = bare.lastIndexOf('};');
    out[f] = `${bare.slice(0, end)}${HB}\n${W.map(([k, v]) => `  ${js(k)}: ${js(v)},`).join('\n')}\n${HE}\n${bare.slice(end)}`;
  }
  for (const mid of Object.keys(handWords)) if (!wordFile.has(mid)) throw new Error(`forms pass: no words file for ${mid} in app/words.js`);
  return { out, modules, tables, gaps, shape: { commons: SHAPES.commons, kindFixes, ownCols, ownOptions, dropped } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { out, modules, tables, gaps, shape } = build();
  fs.mkdirSync(at('app/catalog/spec'), { recursive: true });
  fs.mkdirSync(at('app/spec'), { recursive: true });
  for (const f of fs.readdirSync(at('app/catalog/spec'))) if (f !== 'own' && !out[`app/catalog/spec/${f}`]) fs.rmSync(at(`app/catalog/spec/${f}`));
  for (const [f, s] of Object.entries(out)) fs.writeFileSync(at(f), s);
  fs.writeFileSync(at('design/everything/app-gaps.json'), `${JSON.stringify(gaps, null, 2)}\n`);
  // What Seymour keeps beyond commons' shape: columns and options to offer commons (P-02).
  fs.writeFileSync(at('design/everything/commons/seymour-own.json'), `${JSON.stringify(shape, null, 2)}\n`);
  console.log(`${modules.length} new modules, ${tables.size} new tables, ${Object.keys(gaps).length} tabs on app tables left to their module's pass`);
}
