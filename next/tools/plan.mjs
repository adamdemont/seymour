// Reads next/schema/*.schema (commons' table format plus a few directives) and returns every table of the
// planned library. See ../README.md for the format. commons is private, so its checkout path comes from COMMONS
// (default: ../commons beside this repository); out/tables.json keeps the result for anyone without it.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMONS = process.env.COMMONS || path.resolve(HERE, '../../commons');
const { parseSpec } = await import(pathToFileURL(path.join(COMMONS, 'lib/schema/parse.js')));
const { loadCatalog } = await import(pathToFileURL(path.join(COMMONS, 'lib/schema/catalog.js')));

// Places come from the places API by key, so links to places tables become text keys.
const PLACES = new Set('Continents WorldRegions Countries Regions States Counties Localities MetroAreas Districts PostalCodes Legislators TimeZones Holidays'.split(' '));
// Never part of Seymour by default (Adam): religion, military, gambling. TMDB: license.
export const BANNED = /militar|veteran|\bVA\b|DD-214|SF-180|\bGI Bill\b|religio|worship|church|baptism|\bfaith\b|\bprayer|casino|lotter|gambl|sportsbook|fantasy (league|team)|\bbets?\b|betting|TMDB|Blue Star/i;
export const SECRET = /password(?!less)|passcode|\bPIN\b|CVV|SSN|SocialSecurityNumber|AccountNumber$|CardNumber$|SecretKey|PrivateKey|RecoveryCode$|SeedPhrase/;

export const DATE_KINDS = ['Expires', 'Due', 'Renews', 'CancelBy', 'ReturnBy', 'Starts', 'Ends', 'Happened', 'Birthday', 'Anniversary', 'FollowUp', 'Appointment', 'Expected', 'Service', 'SupportEnds', 'Deadline'];
export const MONEY_KINDS = ['Spent', 'Earned', 'Owed', 'OwedToYou', 'Owned', 'Price', 'Planned', 'Saved', 'Refunded'];

// "MyRole = Tenant, Subtenant", "PaidDate" (filled in), "not IsPlanned"; a dot reads the linked row: "LeaseID.MyRole = Tenant".
const moneyIf = (v) => { const m = /^(not\s+)?([\w.]+)(?:\s*=\s*(.+))?$/.exec(v.trim()); return { not: !!m[1], col: m[2], is: m[3] ? m[3].split(/\s*,\s*/) : null }; };
const clone = (x) => structuredClone(x);
function fromCommons(t) {
  const s = clone(t);
  const drop = new Set();
  const hasKey = (n) => s.columns.some((c) => c.name === n);
  const cols = [];
  for (const c of s.columns) {
    if (c.references === 'Users' || c.name === 'UserID') { drop.add(c.name); continue; }
    if (c.name === 'Key') { drop.add(c.name); continue; }
    if (/^(BirthYear|DeathYear)$/.test(c.name) && /Older form/.test(c.note || '')) { drop.add(c.name); continue; }
    if (/EntityID$/.test(c.name) && hasKey(c.name.replace(/ID$/, 'Key'))) {
      drop.add(c.name);
      const must = s.oneOf.some((o) => o.includes(c.name));
      const k = s.columns.find((x) => x.name === c.name.replace(/ID$/, 'Key'));
      if (must) k.required = true;
      k.note = null;
      continue;
    }
    if (BANNED.test(c.name)) { drop.add(c.name); continue; }
    if (c.references && PLACES.has(c.references)) {
      if (hasKey('PlaceKey') && c.name !== 'BirthLocalityID') { drop.add(c.name); continue; }
      const name = c.name.replace(/ID$/, 'Key');
      cols.push({ name, type: 'TEXT', required: c.required, note: `A places key from data.adamdemont.com${c.note ? `. ${c.note}` : ''}`, was: c.name });
      drop.add(c.name);
      continue;
    }
    if (c.options) c.options = c.options.filter((o) => !BANNED.test(o));
    if (c.note && BANNED.test(c.note)) c.note = null;
    cols.push(c);
  }
  const swap = new Map(cols.filter((c) => c.was).map((c) => [c.was, c.name]));
  const ren = (l) => l.map((x) => swap.get(x) ?? x);
  const gone = (x) => drop.has(x) && !swap.has(x);
  const mentions = (str) => [...drop].some((d) => new RegExp(`\\b${d}\\b`).test(str));
  return {
    name: s.name, description: BANNED.test(s.description || '') ? null : s.description, source: 'commons', columns: cols.map(({ was, ...c }) => c),
    unique: s.unique.map((u) => ({ u, had: u.some(gone) })).filter(({ u, had }) => !had || (u.includes('UserID') && !u.some((x) => /EntityID$/.test(x)))).map(({ u }) => ren(u.filter((x) => !gone(x)))).filter((u) => u.length),
    uniqueWhenPresent: s.uniqueWhenPresent.filter((u) => !u.some((x) => /EntityID$/.test(x))).map((u) => ren(u.filter((x) => !gone(x)))).filter((u) => u.length),
    oneOf: s.oneOf.map((l) => ren(l.filter((x) => !gone(x)))).filter((l) => l.length > 1),
    atMostOne: s.atMostOne.map((l) => ren(l.filter((x) => !gone(x)))).filter((l) => l.length > 1),
    checks: s.checks.filter((c) => !mentions(c)),
    indexes: s.indexes.map((l) => ren(l.filter((x) => !gone(x)))).filter((l) => l.length),
    uniqueWhere: s.uniqueWhere.filter((u) => !mentions(u.where) && !u.cols.some(gone)),
  };
}

const RULE = /^(unique\?|unique|index|oneof|atmostone|check)\s/;
/** One column line in commons' format, parsed by commons' own parser. */
function column(line, file, n) {
  const g = parseSpec(`group x\nname x\ncategory x\ntable X\n${line}\n`, `${file}:${n}`);
  return g.tables[0];
}
function mergeRules(t, x) {
  for (const k of ['unique', 'uniqueWhenPresent', 'oneOf', 'atMostOne', 'checks', 'indexes', 'uniqueWhere']) t[k].push(...x[k]);
}

export function loadPlan({ dir = path.join(HERE, 'schema'), lenient = false } = {}) {
  const { tables: commons } = loadCatalog();
  const errors = [];
  const tables = new Map();
  const extend = [];
  const sources = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.schema')).sort()) {
    let t = null; let mode = null;
    readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).forEach((raw, i) => {
      const n = i + 1; const at = `${f}:${n}`;
      const line = raw.replace(/^\s*#.*$/, '').trim();
      if (!line) return;
      const err = (m) => errors.push(`${at}: ${m}`);
      try {
        let m;
        if ((m = /^source\s+([a-z0-9-]+)\s*\|\s*(.*)$/.exec(line))) {
          const [name, url, key, license, cost, sends] = m[2].split(/\s*\|\s*/);
          if (sources.has(m[1])) return; // the first definition wins
          sources.set(m[1], { id: m[1], name, url, key, license, cost, sends, file: f });
          return;
        }
        if ((m = /^(use|table|extend)\s+([A-Za-z0-9]+)\s*(?:\|\s*(.*))?$/.exec(line))) {
          mode = m[1];
          const name = m[2];
          if (mode === 'extend') { t = { name, ext: true, adds: [], file: f, line: n, meta: { also: [], dates: [], money: [], blur: [] } }; extend.push(t); return; }
          if (tables.has(name)) { err(`${name} is already defined in ${tables.get(name).file}; use "extend ${name}"`); t = { dead: true, columns: [], unique: [], uniqueWhenPresent: [], oneOf: [], atMostOne: [], checks: [], indexes: [], uniqueWhere: [], meta: { also: [], dates: [], money: [], blur: [] } }; return; }
          if (mode === 'use') {
            const c = commons.get(name);
            if (!c?.spec) { err(`commons has no table ${name}`); t = null; return; }
            t = fromCommons(c.spec);
            if (m[3]) t.description = m[3];
          } else {
            if (commons.has(name)) err(`commons already has ${name}; write "use ${name}"`);
            t = { name, description: m[3] || null, source: 'new', columns: [], unique: [], uniqueWhenPresent: [], oneOf: [], atMostOne: [], checks: [], indexes: [], uniqueWhere: [] };
            if (!m[3]) err(`${name} needs a description after "|"`);
          }
          t.file = f; t.line = n; t.meta = { also: [], dates: [], money: [], blur: [] };
          tables.set(name, t);
          return;
        }
        if (!t) return err(`"${line.slice(0, 40)}" before any table`);
        if (line[0] === '@') {
          const [, k, v] = /^@(\w+)\s*(.*)$/.exec(line);
          const p = v.split(/\s*\|\s*/);
          if (k === 'home') t.meta.home = v.trim();
          else if (k === 'also') t.meta.also.push(...v.split(/[\s,]+/).filter(Boolean));
          else if (k === 'title') { const [a, ...more] = v.split(/\s*\|\s*/).map((x) => x.split(/\s*,\s*/)); t.meta.title = a; if (more.length) t.meta.titleElse = more; } // "A, B | C": C when A and B are empty
          else if (k === 'subtitle') t.meta.subtitle = v.split(/\s*,\s*/);
          else if (k === 'date') t.meta.dates.push({ col: p[0], kind: p[1], lead: p[2] ? Number(p[2]) : null, label: p[3] || null, at });
          else if (k === 'basic' || k === 'list') t.meta[k] = v.split(/[\s,]+/).filter(Boolean); // the fields a form shows first; the columns a list shows
          else if (k === 'group') { const m = /^([^:]+):\s*(.+)$/.exec(v.trim()); if (!m) err(`can't read @group ${v}`); else (t.meta.groups ??= []).push({ name: m[1].trim(), cols: m[2].split(/[\s,]+/).filter(Boolean) }); }
          else if (k === 'label') (t.meta.labels ??= {})[p[0]] = p[1];
          else if (k === 'note') { const m = /^(\w+)\s*\|\s*(.*)$/.exec(v); if (!m) err(`can't read @note ${v}`); else (t.notes ??= []).push({ col: m[1], text: m[2] || null, at }); } // the help a form shows, in place of the column's own note
          else if (k === 'done') { const m = /^([\w.]+)(?:\s*=\s*(.+?))?(?:\s+for\s+([A-Z]\w+(?:,\s*\w+)*))?$/.exec(v.trim()); if (!m) err(`can't read @done ${v}`); else (t.meta.done ??= []).push({ col: m[1], is: m[2] ? m[2].split(/\s*,\s*/) : null, dates: m[3] ? m[3].split(/\s*,\s*/) : null, at }); } // these dates stop needing you
          else if (k === 'money') t.meta.money.push({ col: p[0], kind: p[1], date: p[2] || null, if: p[3] ? p.slice(3).map(moneyIf) : null, at });
          else if (k === 'paid') (t.meta.paid ??= {})[p[0]] = p[1]; // the column that names this amount's own bank payment, when it isn't TransactionID
          else if (k === 'blur') t.meta.blur.push(...v.split(/[\s,]+/).filter(Boolean));
          else if (k === 'many') (t.meta.many ??= {})[p[0]] = (p[1] ?? '').split(/\s*,\s*/).filter(Boolean); // several picks in one TEXT column, kept as "Mon, Wed"
          else if (k === 'part') t.meta.partOf = v.trim(); // a row that only makes sense inside its parent
          else if (k === 'device') t.meta.device = true; // kept on this device, never synced
          else if (k === 'reference') t.meta.reference = true; // rows made only for the entries you use
          else err(`unknown directive @${k}`);
          return;
        }
        if (mode === 'table') {
          const x = column(line, f, n);
          for (const c of x.columns) { if (t.columns.some((y) => y.name === c.name)) err(`duplicate column ${c.name}`); else t.columns.push(c); }
          mergeRules(t, x);
          return;
        }
        const op = line[0]; const body = line.slice(1).trim();
        if (!'+-~'.includes(op)) return err(`inside "${mode}", start changes with + (add), - (remove) or ~ (replace)`);
        const act = { op, body, at, rule: RULE.test(body) };
        if (op !== '-') act.x = column(body, f, n);
        if (t.ext) t.adds.push(act); else apply(t, act, err);
      } catch (e) { err(e.message.replace(/^.*?: /, '')); }
    });
  }
  function apply(t, a, err) {
    if (a.op === '-') {
      if (a.rule) {
        const k = { unique: 'unique', 'unique?': 'uniqueWhenPresent', oneof: 'oneOf', atmostone: 'atMostOne', index: 'indexes', check: 'checks' }[a.body.split(/\s/)[0]];
        const v = a.body.replace(/^\S+\s+/, '');
        const before = t[k].length;
        t[k] = t[k].filter((r) => (Array.isArray(r) ? r.join(', ') !== v : !r.includes(v)));
        if (before === t[k].length) err(`no such rule to remove on ${t.name}: ${a.body}`);
        return;
      }
      const names = a.body.split(/[\s,]+/).filter(Boolean);
      for (const n of names) {
        if (!t.columns.some((c) => c.name === n)) { err(`${t.name} has no column ${n} to remove`); continue; }
        t.columns = t.columns.filter((c) => c.name !== n);
        const has = (s) => new RegExp(`\\b${n}\\b`).test(s);
        for (const k of ['unique', 'uniqueWhenPresent', 'indexes']) t[k] = t[k].filter((l) => !l.includes(n));
        for (const k of ['oneOf', 'atMostOne']) t[k] = t[k].map((l) => l.filter((c) => c !== n)).filter((l) => l.length > 1);
        t.checks = t.checks.filter((c) => !has(c));
        t.uniqueWhere = t.uniqueWhere.filter((u) => !u.cols.includes(n) && !has(u.where));
      }
      return;
    }
    if (a.rule) return mergeRules(t, a.x);
    for (const c of a.x.columns) {
      const i = t.columns.findIndex((y) => y.name === c.name);
      if (a.op === '~') { if (i < 0) err(`${t.name} has no column ${c.name} to replace`); else t.columns[i] = c; } else if (i >= 0) {
        const o = t.columns[i];
        if (t.source === 'commons' && !o.addedBy) err(`${t.name} already has ${c.name}`);
        else if (o.type !== c.type || o.references !== c.references) err(`${t.name}.${c.name} is defined differently by ${o.addedBy || t.file}`);
      } else t.columns.push({ ...c, addedBy: a.at });
    }
    t.checks.push(...a.x.checks.filter((c) => !t.checks.includes(c)));
  }
  for (const e of extend) {
    const t = tables.get(e.name);
    if (!t) { errors.push(`${e.file}:${e.line}: extend ${e.name}: no file defines it`); continue; }
    for (const a of e.adds) apply(t, a, (m) => errors.push(`${a.at}: ${m}`));
    t.meta.also.push(...e.meta.also);
    if (e.meta.many) t.meta.many = { ...t.meta.many, ...e.meta.many };
    for (const k of ['dates', 'money']) for (const x of e.meta[k]) if (!t.meta[k].some((y) => y.col === x.col)) t.meta[k].push(x);
    t.meta.blur.push(...e.meta.blur);
    if (e.meta.done) (t.meta.done ??= []).push(...e.meta.done);
    if (e.meta.labels) t.meta.labels = { ...e.meta.labels, ...t.meta.labels };
    for (const g of e.meta.groups ?? []) { const have = (t.meta.groups ??= []).find((x) => x.name === g.name); if (have) have.cols.push(...g.cols.filter((c) => !have.cols.includes(c))); else t.meta.groups.push(g); }
    for (const k of ['basic', 'list']) if (e.meta[k]) t.meta[k] = [...new Set([...(t.meta[k] ?? []), ...e.meta[k]])];
    for (const k of ['title', 'subtitle']) if (e.meta[k] && !t.meta[k]) t.meta[k] = e.meta[k];
  }
  for (const x of [...tables.values(), ...extend]) for (const n of x.notes ?? []) { const c = tables.get(x.name)?.columns.find((y) => y.name === n.col); if (!c) errors.push(`${n.at}: @note names missing column ${x.name}.${n.col}`); else if (n.text) c.note = n.text; else delete c.note; }
  // Optional links from commons whose table isn't in the plan are left out (and reported); required ones are errors.
  const dropped = []; const waiting = [];
  for (const t of tables.values()) {
    for (const c of [...t.columns]) {
      if (!c.references || tables.has(c.references)) continue;
      if (lenient && commons.get(c.references)?.spec) { waiting.push(`${t.file}:${t.line}: ${t.name}.${c.name} -> ${c.references}`); delete c.references; continue; }
      if (t.source === 'commons' && !c.addedBy && !c.required) { dropped.push(`${t.name}.${c.name} -> ${c.references}`); apply(t, { op: '-', body: c.name }, () => {}); } else errors.push(`${t.file}:${t.line}: ${t.name}.${c.name} links to ${c.references}, which isn't in the plan`);
    }
    t.meta.also = [...new Set(t.meta.also)].filter((x) => x !== t.meta.home);
  }
  return { tables, sources, errors, dropped, waiting };
}

export function loadFeatures(dir = path.join(HERE, 'features')) {
  const out = new Map(); const errors = [];
  if (!existsSync(dir)) return { out, errors };
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.map')).sort()) {
    readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).forEach((l, i) => {
      if (!l.trim() || l.startsWith('#')) return;
      const p = l.split(/\s+~\s+/);
      if (p.length !== 6) return errors.push(`${f}:${i + 1}: needs 6 parts split by " ~ ", has ${p.length}`);
      const [id, reads, writes, outside, logic, connects] = p.map((x) => x.trim());
      if (out.has(id)) errors.push(`${f}:${i + 1}: ${id} is mapped twice`);
      out.set(id, { id, reads, writes, outside, logic, connects, at: `${f}:${i + 1}` });
    });
  }
  return { out, errors };
}
/** "Tasks.Name,DueDate; People.*; Goals" -> [{ table, cols: [...] | ['*'] }] */
export function parseRefs(s) {
  if (!s || s === '-') return [];
  return s.split(/\s*;\s*/).filter(Boolean).map((p) => {
    const m = /^([A-Za-z0-9]+)(?:\.(.+))?$/.exec(p);
    return m ? { table: m[1], cols: m[2] ? m[2].split(/\s*,\s*/) : ['*'] } : { bad: p };
  });
}
