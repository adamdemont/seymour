// "When this, then that." Rules are data (rules/*.json). Each one watches a table, checks its conditions, then asks or
// acts. Everything it does is one step you can undo, and every run keeps the reason.
import { addTo, today, asDay, daysBetween, nice, clock, toDay } from './dates.js';
import { fits } from './query.js';
import { savedRule, scheduledDay, isOwn } from './myrules.js';

export const at = (ctx, path) => {
  if (path === 'today') return today(); if (path === 'now') return clock.now(); if (path === 'year') return Number(today().slice(0, 4));
  const parts = path.split('.'); let table; let v;
  if (parts[0] in ctx.vars) { ({ table, row: v } = ctx.vars[parts.shift()] ?? {}); } else ({ table, row: v } = ctx.vars.self ?? ctx.vars.row);
  if (!parts.length) return v;
  for (const p of parts) { if (v === null || v === undefined) return null; const c = table && ctx.store.t(table).byName.get(p); if (p === 'title') return ctx.store.title(table, v); v = v[p]; if (c?.references && parts.indexOf(p) < parts.length - 1) { v = ctx.store.get(c.references, v); table = c.references; } }
  return v ?? null;
};
/** "{EndDate - 30 days}", "{OrganizationID.Name}", "{today}". A lone placeholder keeps its type; in a sentence it's written out. */
export function value(ctx, s) {
  if (typeof s !== 'string' || !s.includes('{')) return s;
  const one = (x) => {
    // "path + 30 days | what to say when it's empty"
    let cut = -1; for (let i = 0, d = 0; i < x.length; i++) { if (x[i] === '{') d++; else if (x[i] === '}') d--; else if (x[i] === '|' && !d) { cut = i; break; } }
    const expr = (cut < 0 ? x : x.slice(0, cut)).trim();
    const m = /^([\w.]+)(?:\s*([+-])\s*(\d+|[\w.]+)\s*(minute|hour|day|week|month|year)s?)?$/.exec(expr);
    if (!m) throw new Error(`can't read {${x}}`);
    let v = at(ctx, m[1]);
    if (v !== null && v !== undefined && m[2]) { const n = /^\d+$/.test(m[3]) ? Number(m[3]) : Number(at(ctx, m[3]) ?? 0); v = addTo(v, (m[2] === '-' ? -1 : 1) * n, m[4]); }
    if ((v === null || v === undefined || v === '') && cut >= 0) { const f = x.slice(cut + 1).trim(); return /^\d+$/.test(f) ? Number(f) : f === '' ? null : value(ctx, f); }
    return v ?? null;
  };
  const parts = []; let i = 0;
  while (i < s.length) { if (s[i] !== '{') { let j = s.indexOf('{', i); if (j < 0) j = s.length; parts.push(s.slice(i, j)); i = j; continue; } let d = 0; let j = i; do { if (s[j] === '{') d++; if (s[j] === '}') d--; j++; } while (d && j < s.length); parts.push({ x: s.slice(i + 1, j - 1) }); i = j; }
  if (parts.length === 1) { const v = one(parts[0].x); return v && typeof v === 'object' ? v.ID : v; }
  return parts.map((q) => { if (typeof q === 'string') return q; const v = one(q.x); return v === null ? '' : typeof v === 'number' && v > 1e11 ? nice(v) : /^\d{4}-\d\d(-\d\d)?$/.test(String(v)) ? nice(v) : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v); }).join('').replace(/\s+([.,?])/g, '$1').replace(/ {2,}/g, ' ').trim();
}
const OPS = {
  is: (a, b) => (a ?? null) === (b ?? null), isnt: (a, b) => (a ?? null) !== (b ?? null), in: (a, b) => b.includes(a), notin: (a, b) => !b.includes(a),
  filled: (a) => a !== null && a !== undefined && a !== '', empty: (a) => a === null || a === undefined || a === '',
  gt: (a, b) => a !== null && Number(a) > Number(b), gte: (a, b) => a !== null && Number(a) >= Number(b), lt: (a, b) => a !== null && Number(a) < Number(b), lte: (a, b) => a !== null && Number(a) <= Number(b),
  // Days from today: within [0, 14] = today through two weeks out.
  within: (a, b) => { if (!a) return false; const n = daysBetween(today(), a); return n >= b[0] && n <= b[1]; },
  before: (a, b) => a !== null && b !== null && asDay(a) < asDay(b), after: (a, b) => a !== null && b !== null && asDay(a) > asDay(b), onOrBefore: (a, b) => a !== null && b !== null && asDay(a) <= asDay(b), onOrAfter: (a, b) => a !== null && b !== null && asDay(a) >= asDay(b),
  has: (a, b) => a !== null && b !== null && String(a).toLowerCase().includes(String(b).toLowerCase()), sameText: (a, b) => a !== null && b !== null && String(a).trim().toLowerCase() === String(b).trim().toLowerCase(),
  yearly: (a, b) => { if (!a || String(a).length !== 10) return false; const md = String(a).slice(5); const y = Number(today().slice(0, 4)); return [y, y + 1].some((k) => { const n = daysBetween(today(), `${k}-${md}`); return n >= b[0] && n <= b[1]; }); },
  // An empty person means you, and so does your own row.
  me: (a, b, ctx) => { const id = ctx.store.me()?.ID; const mine = a === null || a === undefined || a === id; return b === false ? !mine : mine; },
  month: (_, b) => b.includes(Number(today().slice(5, 7))),
};
/** Filters with their {blanks} filled in. A link may be named by the other record's Key or its ID. */
const filled = (ctx, f) => (typeof f === 'string' ? (f.includes('{') ? value(ctx, f) ?? '(nothing)' : f) : Array.isArray(f) ? f.map((x) => filled(ctx, x)) : f && typeof f === 'object' ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, filled(ctx, v)])) : f);
/** The question a rule asks, with its counts in plain words: nothing is said about 0 plants, and 1 plant is not "1 plants". */
export function sayCounts(ctx, s) {
  if (!/\{\w+\.count\}/.test(s ?? '')) return value(ctx, s); const M = '\u0001';
  let t = value(ctx, s.replace(/\{(\w+)\.count\}/g, (all, k) => { const n = ctx.vars?.[k]?.row?.count; return n === undefined ? all : `${M}${n}${M}`; })); if (!t) return t;
  t = t.replace(/((?:\u0001\d+\u0001 [a-z]+(?:, | and )){2,})([^.?!]+)/, (_, l, last) => { const on = [...l.split(/, | and /).filter((x) => x && !x.startsWith(`${M}0${M}`)), last]; return on.length > 1 ? `${on.slice(0, -1).join(', ')} and ${on.at(-1)}` : on[0]; });
  const kept = t.split(/(?<=[.?!;])\s+/).filter((x) => !x.includes(`${M}0${M}`)).join(' ').replace(/;$/, '.'); t = kept || t.replaceAll(`${M}0${M}`, 'no');
  return t.replace(/\u00011\u0001 ((?:saved|other|tender|gift) )?([a-z]+?)(ies|s)\b( are\b| use\b| match\b)?/g, (_, a = '', w, end, verb = '') => `1 ${a}${w}${end === 'ies' ? 'y' : ''}${{ ' are': ' is', ' use': ' uses', ' match': ' matches' }[verb] ?? ''}`).replaceAll(M, '');
}
export function test(ctx, conds = []) {
  return conds.every((c) => {
    // The same filters a saved view uses: {"Status": ["Sold", "Lost"], "CoverageEndDate": null}.
    if (c.fits) { const me = c.on ? ctx.vars[c.on] : ctx.vars.self ?? ctx.vars.row; return fits(ctx.store, me.table, me.row, filled(ctx, c.fits)); }
    if (c.any) return c.any.some((x) => test(ctx, x));
    if (c.exists || c.missing) { const q = c.exists || c.missing; const n = pick(ctx, q).length; return c.exists ? n >= (q.atLeast ?? 1) : n === 0; }
    if (c.changed) return !ctx.old || ctx.old[c.changed] !== ctx.vars.row.row[c.changed];
    const [path, op, raw] = c; if (!OPS[op]) throw new Error(`unknown test ${op}`);
    return OPS[op](at(ctx, path), Array.isArray(raw) ? raw.map((x) => value(ctx, x)) : value(ctx, raw), ctx);
  });
}
/** Rows of a table that match; inside `where`, plain names are that table's own columns and {…} reads the rule's row. */
export function pick(ctx, { table, where = [], sort = null, limit = 50 }) {
  const list = ctx.store.all(table).filter((r) => test({ ...ctx, vars: { ...ctx.vars, self: { table, row: r } }, old: null }, where.map((c) => (Array.isArray(c) ? [c[0], c[1], Array.isArray(c[2]) ? c[2].map((x) => value(ctx, x)) : value(ctx, c[2])] : c.fits ? { fits: filled(ctx, c.fits) } : c))));
  if (sort) { const [f, dir] = sort.split(' '); list.sort((a, b) => ((a[f] ?? '') < (b[f] ?? '') ? -1 : 1) * (dir === 'down' ? -1 : 1)); }
  return list.slice(0, limit);
}
/** What a rule makes gets a key from the reason it was made, so two devices that both ran it hold one row and not two. */
const free = (store, table, key) => (store.byKey(table, key) ? null : key); const madeKey = (ctx, did, table, n = did.made) => (ctx.run ? free(ctx.store, table, `${ctx.run}-${n}`) : null);
export function steps(ctx, list, did) {
  for (const s of list) {
    if (s.add) did.made = (did.made ?? 0) + 1;
    if (s.if && !test(ctx, s.if)) continue;
    if (s.find) { const r = pick(ctx, { ...s, limit: 1 })[0]; ctx.vars[s.find] = r ? { table: s.table, row: r } : { table: s.table, row: null }; if (!r && s.needed) return false; continue; }
    if (s.each) { const rows = pick(ctx, s); did.counts[s.each] = (did.counts[s.each] ?? 0) + rows.length; for (const r of rows) { const inner = { ...ctx, vars: { ...ctx.vars, [s.each]: { table: s.table, row: r } } }; steps(inner, s.do, did); } continue; }
    if (s.sum) { const rows = pick(ctx, s); did.counts[s.sum] = rows.reduce((a, r) => a + Number(r[s.field] ?? 0), 0); ctx.vars[s.sum] = { table: null, row: { total: did.counts[s.sum], count: rows.length } }; continue; }
    if (s.add) {
      if (s.unless && pick(ctx, { table: s.add, where: s.unless }).length) continue;
      const set = Object.fromEntries(Object.entries(s.set).map(([k, v]) => [k, value(ctx, v)]).filter(([, v]) => v !== null && v !== ''));
      if (s.about) { const a = ctx.vars[s.about]; set.EntityType = a.table; set.EntityKey = a.row.Key; }
      if (s.once && ctx.store.one(s.add, set)) continue;
      const row = ctx.store.save(s.add, set, { key: madeKey(ctx, did, s.add) }); did.rows.push({ table: s.add, key: row.Key }); if (s.as) ctx.vars[s.as] = { table: s.add, row }; continue;
    }
    if (s.change) { const x = ctx.vars[s.change]; if (!x?.row) continue; const set = Object.fromEntries(Object.entries(s.set).map(([k, v]) => [k, value(ctx, v)])); const now = ctx.store.get(x.table, x.row.ID); if (Object.entries(set).every(([k, v]) => now[k] === v)) continue; x.row = ctx.store.save(x.table, set, { id: x.row.ID }); did.rows.push({ table: x.table, key: x.row.Key, changed: true }); continue; }
    if (s.mark) { const x = ctx.vars[s.mark]; if (!x?.row) continue; const w = { EntityType: x.table, EntityKey: x.row.Key }; const m = ctx.store.save('RecordMarks', { ...w, ...s.set }, { id: ctx.store.one('RecordMarks', w)?.ID ?? null, key: free(ctx.store, 'RecordMarks', `mark-${x.table}-${x.row.Key}`) }); did.rows.push({ table: 'RecordMarks', key: m.Key }); continue; }
    if (s.link) { const [a, b] = s.link.map((n) => ctx.vars[n]); if (!a?.row || !b?.row) continue; const w = { FromEntityType: a.table, FromEntityKey: a.row.Key, ToEntityType: b.table, ToEntityKey: b.row.Key, RelationType: s.as ?? 'Related' }; if (!ctx.store.one('RecordLinks', w)) { const r = ctx.store.save('RecordLinks', w, { key: madeKey(ctx, did, 'RecordLinks', did.rows.length) }); did.rows.push({ table: 'RecordLinks', key: r.Key }); } continue; }
    if (s.checklist) { did.rows.push(...startChecklist(ctx.store, s.checklist, value(ctx, s.date ?? '{today}'), s.about ? ctx.vars[s.about] : null, null, ctx.run ? `${ctx.run}-list` : null)); continue; }
    throw new Error(`unknown step ${JSON.stringify(s).slice(0, 80)}`);
  }
  return true;
}
/** Turns a saved set of steps into real tasks dated from the day. */
export function startChecklist(store, key, day, about = null, notBefore = null, made = null) {
  let n = 0; const keyed = (t) => (made ? { key: free(store, t, `${made}-${n++}`) } : {});
  const tpl = store.byKey('TaskTemplates', key); if (!tpl) throw new Error(`no checklist ${key}`);
  const proj = store.save('Projects', { Name: tpl.Name, Status: 'In progress', StartDate: day, ...(about ? { EntityType: about.table, EntityKey: about.row.Key } : {}) }, keyed('Projects')); const out = [{ table: 'Projects', key: proj.Key }];
  for (const i of store.where('TaskTemplateItems', { TaskTemplateID: tpl.ID }).sort((a, b) => (a.SortOrder ?? 0) - (b.SortOrder ?? 0))) { const r = store.save('Tasks', { Name: i.Name, Description: i.Description, Priority: i.Priority, ProjectID: proj.ID, TaskTemplateID: tpl.ID, ModuleCode: i.ModuleCode, RelatedURL: i.LinkURL, DueDate: i.DueOffsetDays === null ? null : [addTo(day, i.DueOffsetDays, 'day'), notBefore ?? ''].sort().at(-1), ...(about ? { EntityType: about.table, EntityKey: about.row.Key } : {}) }, keyed('Tasks')); out.push({ table: 'Tasks', key: r.Key }); }
  return out;
}

/** What a ready-made rule's row can say about itself, so the page can show it and a copy keeps it. */
const facts = (r) => { const c = (r.trigger.if ?? []).find((x) => x.changed)?.changed ?? null; const v = c && (r.trigger.if ?? []).find((x) => x[0] === c && x[1] === 'is')?.[2]; const once = /^\{(\w+)\}$/.exec(r.trigger.once ?? '')?.[1]; return { TriggerField: c, TriggerValue: typeof v === 'string' && !v.includes('{') ? v : null, OncePer: once === 'today' ? 'Day' : r.trigger.once ? 'New value' : 'Record', OncePerField: once && once !== 'today' ? once : null, LookFirst: r.look?.length ? JSON.stringify(r.look) : null }; };
export class RuleEngine {
  constructor(store, rules) {
    this.store = store; this.rules = rules; this.busy = false;
    const rec = store.recording; store.recording = false;
    for (const r of rules) if (!store.one('Rules', { RuleKey: r.key })) store.save('Rules', { RuleKey: r.key, Name: r.name, WhenText: r.when, ThenText: r.then, WhyText: r.why, TriggerTable: r.trigger.table, TriggerEvent: r.trigger.daily ? 'Daily check' : r.trigger.event === 'added' ? 'Added' : 'Changed', Condition: JSON.stringify(r.trigger.if ?? []), ...facts(r), Mode: r.mode, ModuleCodes: r.modules.join(',') }, { key: `rule-${r.key}` });
    store.recording = rec;
    store.after.push((n, row, old) => { if (!this.busy && store.recording !== false) this.onWrite(n, row, old); });
  }
  /** The ready-made rules and yours. Yours are read again whenever one of them, or one of their steps, changes. */
  every() {
    const own = []; for (const x of this.store.data.get('Rules').rows.values()) if (!x.TrashedAt && isOwn(x)) own.push(x); const seen = [...own, ...this.store.data.get('RuleActions').rows.values()];
    if (seen.length !== this.seen?.length || seen.some((x, i) => x !== this.seen[i])) { this.seen = seen; this.list = [...this.rules, ...own.map((x) => { try { return savedRule(this.store, x, this.rules); } catch { return null; } }).filter(Boolean)]; } return this.list;
  }
  rowOf(r) { return r.id ? this.store.get('Rules', r.id) : this.store.byKey('Rules', `rule-${r.key}`); }
  ruleOf(row) { return row && this.every().find((r) => (r.id ? r.id === row.ID : r.key === row.RuleKey && row.Key === `rule-${r.key}`)); }
  isOn(r) { const x = this.rowOf(r); if (!x?.IsOn || x.TrashedAt || x.PausedUntilDate > today()) return false; return (r.id ? r.modules : r.modules.slice(0, 1)).every((m) => this.store.one('ModuleSettings', { ModuleCode: m })?.IsOn !== 0); }
  onWrite(n, row, old) { const gone = !!row.TrashedAt; if (gone && (!old || old.TrashedAt)) return; for (const r of this.every()) if (!r.trigger.daily && r.trigger.table === n && gone === (r.trigger.event === 'trashed') && !(r.trigger.event === 'added' && old) && !(r.trigger.event === 'changed' && !old)) this.consider(r, row, old); }
  /** The once-a-day pass, for rules about time passing. */
  daily() {
    let n = 0; for (const r of this.every()) { if (!r.trigger.daily) continue;
      if (r.trigger.schedule) { const x = this.rowOf(r); const day = scheduledDay(r.trigger.schedule, x.CreatedAt); const about = x.EntityKey ? this.store.byKey(x.EntityType, x.EntityKey) : x; if (day && about) n += this.consider({ ...r, trigger: { ...r.trigger, table: x.EntityKey ? x.EntityType : 'Rules', once: day } }, about, null) ? 1 : 0; continue; }
      for (const row of this.store.all(r.trigger.table)) n += this.consider(r, row, null) ? 1 : 0; } return n;
  }
  /** Ideas waiting for an answer: not put off, and about something still here. */
  waiting() { const t = clock.now(); return this.store.where('RuleRuns', { Status: 'Suggested' }).filter((r) => { const x = this.store.byKey(r.EntityType, r.EntityKey); return x && !(r.SnoozedUntil > t) && !this.store.secret(r.EntityType, x) && (!x.TrashedAt || this.ruleOf(this.store.get('Rules', r.RuleID))?.trigger.event === 'trashed'); }); }
  consider(r, row, old) {
    if (r.only && r.only !== row.Key) return null; if (!this.isOn(r)) return null;
    const ctx = { store: this.store, vars: { row: { table: r.trigger.table, row }, before: { table: r.trigger.table, row: old } }, old };
    if (!test(ctx, r.trigger.if)) return null;
    const dedupe = `${r.key}|${row.Key}|${r.trigger.once ? value(ctx, r.trigger.once) : ''}`;
    if (this.store.one('RuleRuns', { DedupeKey: dedupe })) return null;
    if (this.store.where('SuggestionMutes', (m) => m.SuggestionKind === r.key && (!m.EntityKey || m.EntityKey === row.Key) && (!m.MutedUntilDate || m.MutedUntilDate >= today())).length) return null;
    const rule = this.rowOf(r); if (rule.RestDays && this.store.where('RuleRuns', (x) => x.RuleID === rule.ID && x.EntityKey === row.Key && x.Status !== 'Undone' && daysBetween(toDay(x.CreatedAt), today()) < rule.RestDays).length) return null;
    for (const s of r.look ?? []) if (steps(ctx, [s], { rows: [], counts: {} }) === false) return null;
    if (r.trigger.then && !test(ctx, r.trigger.then)) return null;
    const run = this.store.save('RuleRuns', { RuleID: rule.ID, EntityType: r.trigger.table, EntityKey: row.Key, Status: 'Suggested', Explanation: sayCounts(ctx, r.say)?.replace(/\$(\d{4,})(?=\D|$)/g, (_, n) => `$${Number(n).toLocaleString('en-US')}`), DedupeKey: dedupe, ...(r.wait ? { SnoozedUntil: addTo(clock.now(), r.wait, 'day') } : {}) }, { key: free(this.store, 'RuleRuns', `run-${dedupe.replaceAll('|', '-')}`) });
    if (rule.Mode === 'By itself') this.act(run.ID, old);
    return run;
  }
  /** Does what the rule says, as one undoable step. */
  act(runId, old = null, skip = []) {
    const run = this.store.get('RuleRuns', runId); const rule = this.store.get('Rules', run.RuleID); const r = this.ruleOf(rule);
    const row = this.store.byKey(run.EntityType, run.EntityKey); if (!r || !row) return null;
    const did = { rows: [], counts: {} }; const was = this.busy; this.busy = true;
    try {
      const ctx = { store: this.store, vars: { row: { table: run.EntityType, row }, before: { table: run.EntityType, row: old } }, old, run: `by-${run.Key}` };
      const go = () => { for (const s of r.look ?? []) steps(ctx, [s], did); for (const [i, x] of r.do.entries()) { if (skip.includes(x.step)) continue; did.made = (i + 1) * 100; if (steps(ctx, [x], did) === false) break; } };
      const outer = this.store.batch; const who = this.store.who; this.store.batch = null;
      this.store.group(run.Explanation, 'Rule', go, 'Rule'); this.store.batch = outer; this.store.who = who;
      this.store.save('RuleRuns', { Status: rule.Mode === 'By itself' ? 'Done' : 'Accepted', AnsweredAt: clock.now(), ChangeBatchID: did.rows.length ? this.store.lastBatch : null }, { id: runId });
      this.store.save('Rules', { LastRanAt: clock.now(), AcceptedCount: rule.AcceptedCount + 1 }, { id: rule.ID });
    } catch (e) { this.store.save('RuleRuns', { Status: 'Failed', ProblemText: e.message }, { id: runId }); if (this.strict) throw e; } finally { this.busy = was; }
    return did;
  }
  decline(runId) { const run = this.store.get('RuleRuns', runId); const rule = this.store.get('Rules', run.RuleID); this.store.save('RuleRuns', { Status: 'Declined', AnsweredAt: clock.now() }, { id: runId }); this.store.save('Rules', { DeclinedCount: rule.DeclinedCount + 1 }, { id: rule.ID }); }
}
