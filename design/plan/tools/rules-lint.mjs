// Checks every rule's table, field, option and checklist name against the schema.
import { loadPlan } from './plan.mjs'; import { rules } from '../app/rules/rules.js'; import { checklists } from '../app/content/checklists.js';
import { readFileSync } from 'node:fs';
const T = new Map(JSON.parse(readFileSync(new URL('../out/tables.json', import.meta.url))).map((t) => [t.name, new Map([...t.columns, ...['ID','Key','CreatedAt','UpdatedAt','TrashedAt'].map((name) => ({ name, type: 'x' }))].map((c) => [c.name, c]))]));
const errs = [];
export function lint() {
  for (const r of rules) {
    const E = (m) => errs.push(`${r.key} ${m}`);
    const col = (vars, base, path, where) => { const ps = path.split('.'); let t = base; if (ps[0] in vars) { t = vars[ps.shift()]; } if (['today','now','year'].includes(ps[0]) && t === base) return null; let c = null; for (const p of ps) { if (p === 'title') return null; if (t === null) return null; const cols = T.get(t); if (!cols) { E(`no table ${t}`); return null; } c = cols.get(p); if (!c) { E(`${where}: ${t} has no ${p} (${path})`); return null; } t = c.references ?? t; } return c; };
    const text = (vars, base, s, where) => { if (Array.isArray(s)) return s.forEach((x) => text(vars, base, x, where)); if (typeof s !== 'string') return; for (const m of s.matchAll(/\{([^{}]+)\}/g)) { const p = m[1].split('|')[0].trim().split(/\s/); col(vars, base, p[0], where); if (p[2] && /[a-z]/i.test(p[2])) col(vars, base, p[2], where); } };
    const conds = (vars, base, list, outer, where) => { for (const c of list ?? []) { if (c.any) { c.any.forEach((x) => conds(vars, base, x, outer, where)); continue; } if (c.changed) { col(vars, base, c.changed, where); continue; } if (c.exists || c.missing) { const q = c.exists || c.missing; conds(vars, q.table, q.where, base, where); continue; } const k = col(vars, base, c[0], where); if (k?.options && ['is','isnt','in','notin'].includes(c[1])) for (const v of [c[2]].flat()) if (typeof v === 'string' && !v.includes('{') && !k.options.includes(v)) E(`${where}: ${base}.${c[0]} has no option "${v}" (${k.options.join('|')})`); if (k?.type === 'BOOLEAN' && k.default === undefined && c[1] === 'is' && c[2] === 0) E(`${where}: ${base}.${c[0]} can be empty, so "is 0" misses rows; use isnt 1`); text(vars, outer ?? base, c[2], where); } };
    const steps = (vars, base, list) => { for (const s of list ?? []) { conds(vars, base, s.if, null, 'if');
      if (s.table && !T.has(s.table)) { E(`no table ${s.table}`); continue; } if (s.add && !T.has(s.add)) { E(`no table ${s.add}`); continue; }
      if (s.where) conds(vars, s.table, s.where, base, s.find ?? s.each ?? s.sum);
      if (s.find) vars[s.find] = s.table; if (s.sum) vars[s.sum] = null; if (s.each) steps({ ...vars, [s.each]: s.table }, base, s.do);
      const tt = s.add ?? (s.change && vars[s.change]); if (s.change && !(s.change in vars)) E(`no var ${s.change}`);
      if (s.set) for (const [k, v] of Object.entries(s.set)) { const c = T.get(tt)?.get(k); if (!c) E(`${tt} has no ${k}`); else if (c.options && typeof v === 'string' && !v.includes('{') && !c.options.includes(v)) E(`${tt}.${k} has no option "${v}" (${c.options.join('|')})`); text(vars, base, v, `${tt}.${k}`); }
      if (s.add) { for (const c of T.get(tt).values()) if (c.required && c.default === undefined && !(c.name in s.set) && !(s.about && /^Entity/.test(c.name))) E(`${tt} needs ${c.name}`); conds(vars, tt, s.unless, base, 'unless'); if (s.as) vars[s.as] = tt; }
      if (s.checklist && !checklists.some((c) => c.key === s.checklist)) E(`no checklist ${s.checklist}`); } };
    const vars = { row: r.trigger.table, before: r.trigger.table }; if (!T.has(r.trigger.table)) { E(`no table ${r.trigger.table}`); continue; }
    conds(vars, r.trigger.table, r.trigger.if, null, 'trigger'); text(vars, r.trigger.table, r.trigger.once, 'once'); steps(vars, r.trigger.table, r.look); text(vars, r.trigger.table, r.say, 'say'); steps(vars, r.trigger.table, r.do);
  }
  for (const c of checklists) { if (!T.get('TaskTemplates').get('TemplateKind').options?.includes(c.kind)) errs.push(`checklist kind ${c.kind}: ${T.get('TaskTemplates').get('TemplateKind').options}`); }
  return errs;
}
if (process.argv[1].endsWith('rules-lint.mjs')) { const e = [...new Set(lint())]; console.log(e.join('\n')); console.log(`${rules.length} rules, ${e.length} problems`); }
