// node tools/check.mjs [area file prefix] [--write]
// Checks the plan: every link resolves, every table builds in SQLite, every feature maps to real columns, content rules.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { loadPlan, loadFeatures, parseRefs, BANNED, SECRET, DATE_KINDS, MONEY_KINDS, HERE } from './plan.mjs';
import { fullSql, tableSql, guessTitle } from './sql.mjs';

const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const plan = JSON.parse(readFileSync(path.join(HERE, 'plan.json'), 'utf8'));
const { tables, sources, errors, dropped, waiting } = loadPlan({ lenient: Boolean(only) });
const warn = [];
const mods = new Set([...Object.keys(plan.mods), 'J02', 'X']);
const E = (at, m) => errors.push(`${at}: ${m}`);
for (const t of tables.values()) {
  const at = `${t.file}:${t.line} ${t.name}`;
  const col = (n) => t.columns.find((c) => c.name === n);
  if (!t.meta.home) E(at, 'needs @home <module code>');
  for (const m of [t.meta.home, ...t.meta.also]) if (m && !mods.has(m)) E(at, `unknown module ${m}`);
  if (t.columns.length > 94) E(at, `${t.columns.length} columns (limit 94 plus the 5 standard ones)`);
  for (const n of [...(t.meta.title ?? []), ...(t.meta.titleElse ?? []).flat()]) if (!/^['"]/.test(n) && !col(n)) E(at, `@title names missing column ${n}`);
  if (!t.meta.title && !t.meta.partOf && !guessTitle(t).length) E(at, 'needs @title');
  for (const g of t.meta.groups ?? []) for (const n of g.cols) if (!col(n)) E(at, `@group ${g.name} names missing column ${n}`);
  for (const n of Object.keys(t.meta.labels ?? {})) if (!col(n)) E(at, `@label names missing column ${n}`);
  for (const k of ['basic', 'list']) for (const n of t.meta[k] ?? []) if (!col(n)) E(at, `@${k} names missing column ${n}`);
  if (t.meta.basic) for (const c of t.columns) if (c.required && c.default === undefined && !t.meta.basic.includes(c.name) && !/^Entity(Type|Key)$/.test(c.name)) E(at, `@basic leaves out ${c.name}, which is needed`);
  for (const d of t.meta.done ?? []) { const c = d.col.includes('.') ? { type: 'x' } : col(d.col); if (!c) E(d.at, `@done names missing column ${t.name}.${d.col}`); else if (d.is && c.options) for (const o of d.is) if (!c.options.includes(o)) E(d.at, `@done: ${t.name}.${d.col} has no choice "${o}"`); for (const x of d.dates ?? []) if (!t.meta.dates.some((y) => y.col === x)) E(d.at, `@done: ${t.name}.${x} has no @date line`); }
  for (const d of t.meta.dates) { const c = col(d.col); if (!c) E(d.at, `@date names missing column ${t.name}.${d.col}`); else if (!/^DATE/.test(c.type)) E(d.at, `${t.name}.${d.col} isn't a date`); if (!DATE_KINDS.includes(d.kind)) E(d.at, `@date kind "${d.kind}" must be one of ${DATE_KINDS.join(', ')}`); }
  for (const [c, x] of Object.entries(t.meta.paid ?? {})) if (!col(c) || col(x)?.references !== 'Transactions') E(at, `@paid ${c} | ${x}: needs an amount and a link to Transactions`);
  for (const d of t.meta.money) { if (!col(d.col)) E(d.at, `@money names missing column ${t.name}.${d.col}`); if (d.date && !col(d.date)) E(d.at, `@money date column ${d.date} missing`); for (const w of d.if ?? []) { const c = w.col.includes('.') ? { type: 'x' } : col(w.col); if (!c) E(d.at, `@money condition names missing column ${t.name}.${w.col}`); else if (w.is && c.options) for (const o of w.is) if (!c.options.includes(o)) E(d.at, `@money: ${t.name}.${w.col} has no choice "${o}"`); } if (!MONEY_KINDS.includes(d.kind)) E(d.at, `@money kind "${d.kind}" must be one of ${MONEY_KINDS.join(', ')}`); }
  for (const [n, l] of Object.entries(t.meta.many ?? {})) { const c = col(n); if (!c) E(at, `@many names missing column ${n}`); else if (c.type !== 'TEXT' || c.options) E(at, `@many ${n} must be plain TEXT without choices`); if (!l.length) E(at, `@many ${n} lists no choices`); }
  for (const b of t.meta.blur) if (!col(b)) E(at, `@blur names missing column ${b}`);
  if (t.meta.partOf && !tables.has(t.meta.partOf)) E(at, `@part names missing table ${t.meta.partOf}`);
  if (BANNED.test(`${t.name} ${t.description}`)) E(at, 'religion, military or gambling content');
  for (const c of t.columns) {
    if (BANNED.test(`${c.name} ${(c.options || []).join(' ')} ${c.note || ''}`)) E(at, `${c.name}: religion, military or gambling content (or TMDB)`);
    if (SECRET.test(c.name)) E(at, `${c.name} looks like a secret; last four characters only`);
    if (!/^[A-Z][A-Za-z0-9]*$/.test(c.name)) E(at, `${c.name} must be PascalCase`);
    if (/^Is|^Has|^Can/.test(c.name) && c.type !== 'BOOLEAN') warn.push(`${at}: ${c.name} reads like a yes/no but is ${c.type}`);
    if (c.type === 'DATE' && !/Date$|^Birthdate$|By$|On$|At$|Until$/.test(c.name)) warn.push(`${at}: date column ${c.name}`);
    if (c.references && !/ID$/.test(c.name)) E(at, `link ${c.name} must end in ID`);
    if (['ID', 'Key', 'CreatedAt', 'UpdatedAt', 'TrashedAt'].includes(c.name)) E(at, `${c.name} is added automatically`);
  }
  for (const c of t.columns) if (c.type === 'DATE' && /Expir|Renew|Due|Deadline|CancelBy/.test(c.name) && !t.meta.dates.some((d) => d.col === c.name)) warn.push(`${at}: ${c.name} has no @date line, so it can't reach Home, the radar or reminders`);
}
const feats = loadFeatures(); errors.push(...feats.errors);
const known = new Map(plan.features.map((f) => [f.id, f]));
const used = new Map(); const usedCols = new Map();
const STD = new Set(['ID', 'Key', 'TrashedAt', 'CreatedAt', 'UpdatedAt', '*']);
const REG = { Records: 'EntityType EntityKey Title Subtitle ModuleCode TrashedAt CreatedAt UpdatedAt', RecordDates: 'EntityType EntityKey DateField DateKind Label DateValue MonthDay LeadDays IsDone ModuleCode', RecordMoney: 'EntityType EntityKey MoneyField MoneyKind Amount MoneyDate TransactionKey ModuleCode', RecordsSearch: 'EntityType EntityKey Title Body' };
for (const f of feats.out.values()) {
  if (!known.has(f.id)) E(f.at, `no such feature ${f.id}`);
  let n = 0;
  for (const r of [...parseRefs(f.reads), ...parseRefs(f.writes)]) {
    if (r.bad) { E(f.at, `can't read "${r.bad}"`); continue; }
    n++;
    if (REG[r.table]) { for (const c of r.cols) if (c !== '*' && !REG[r.table].split(' ').includes(c)) E(f.at, `${r.table} has no column ${c}`); continue; }
    const t = tables.get(r.table);
    if (!t) { E(f.at, `no table ${r.table}`); continue; }
    used.set(r.table, (used.get(r.table) || 0) + 1);
    for (const c of r.cols) { if (!STD.has(c) && !t.columns.some((x) => x.name === c)) E(f.at, `${r.table} has no column ${c}`); else usedCols.set(`${r.table}.${c}`, 1); }
  }
  for (const s of f.outside === '-' ? [] : f.outside.split(/[\s,]+/)) if (!sources.has(s)) E(f.at, `no source "${s}" (add a "source" line)`);
  if (!n && f.outside === '-') E(f.at, `${f.id} uses no table and no source`);
  if (f.logic.length < 25) E(f.at, `${f.id}: say how it works`);
  for (const m of f.connects === '-' ? [] : f.connects.split(/[\s,]+/)) if (!mods.has(m)) E(f.at, `unknown module "${m}" in connects`);
}
let sqlOk = false;
if (!errors.some((e) => /isn't in the plan|can't read column|duplicate/.test(e))) {
  const db = new DatabaseSync(':memory:');
  try { db.exec(fullSql(tables)); sqlOk = true; } catch (e) {
    let hit = '';
    const d2 = new DatabaseSync(':memory:');
    for (const t of tables.values()) try { d2.exec(tableSql(t)); } catch (x) { hit = `${t.file} ${t.name}: ${x.message}`; errors.push(`SQL ${hit}`); }
    if (!hit) errors.push(`SQL: ${e.message}`);
  }
}
const missing = plan.features.filter((f) => !feats.out.has(f.id) && (!only || f.id.startsWith(only)));
const pick = (l) => (only ? l.filter((x) => x.startsWith(only) || x.includes(` ${only}`) || new RegExp(`^${only}[-.\\d]`).test(x)) : l);
const showE = only ? errors.filter((e) => e.startsWith(only.toLowerCase()) || e.startsWith(only)) : errors;
console.log(`${tables.size} tables, ${[...tables.values()].reduce((a, t) => a + t.columns.length + 5, 0)} columns (${[...tables.values()].filter((t) => t.source === 'new').length} new), ${feats.out.size}/${plan.features.length} features mapped, ${sources.size} sources, SQL ${sqlOk ? 'builds' : 'does not build'}`);
console.log(`${errors.length} errors${only ? ` (${showE.length} in ${only})` : ''}`); console.log(showE.slice(0, 60).join('\n'));
if (only && waiting.length) console.log(`-- links waiting for another area to define the table (fine for now): ${[...new Set(waiting.filter((w) => w.toLowerCase().startsWith(only[0].toLowerCase())).map((w) => w.split(' -> ')[1]))].join(' ')}`);
const idle = [...tables.values()].filter((t) => !used.has(t.name) && (!only || t.file.toLowerCase().startsWith(only[0].toLowerCase())));
if (process.argv.includes('--more') || only) { console.log(`-- warnings\n${warn.filter((w) => !only || w.toLowerCase().startsWith(only[0].toLowerCase())).slice(0, 40).join('\n')}`); console.log(`-- tables no feature uses: ${idle.map((t) => t.name).join(' ')}`); console.log(`-- features not mapped (${missing.length}): ${missing.slice(0, 80).map((f) => f.id).join(' ')}`); }
if (process.argv.includes('--write') && sqlOk) {
  mkdirSync(path.join(HERE, 'out'), { recursive: true });
  writeFileSync(path.join(HERE, 'out/library.sql'), fullSql(tables) + '\n');
  writeFileSync(path.join(HERE, 'out/tables.json'), JSON.stringify([...tables.values()].map(({ line, ...t }) => t)));
  writeFileSync(path.join(HERE, 'out/dropped-links.txt'), dropped.join('\n'));
}
process.exitCode = errors.length ? 1 : 0;
