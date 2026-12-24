// node tools/links.mjs   For every feature that the plan says works with another module: is there a real link for it?
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadPlan, loadFeatures, parseRefs, HERE } from './plan.mjs';
const p = JSON.parse(readFileSync(path.join(HERE, 'plan.json'), 'utf8'));
const { tables } = loadPlan(); const { out } = loadFeatures();
const code = new Map(Object.values(p.mods).map((m) => [`${m.name} (${m.group})`, m.code]));
let want = 0; const gaps = [];
for (const f of p.features) for (const a of (f.also || '').split(/,\s*(?![^()]*\))/).filter(Boolean)) {
  const c = code.get(a); if (!c) { if (a !== 'Every module') gaps.push(`${f.id} ? ${a}`); continue; }
  want++;
  const m = out.get(f.id); if (!m) continue;
  const refs = [...parseRefs(m.reads), ...parseRefs(m.writes)].map((r) => tables.get(r.table)).filter(Boolean);
  const ok = refs.some((t) => t.meta.home === c || t.meta.also.includes(c) || t.file.startsWith('x-') || t.columns.some((x) => x.references && tables.get(x.references)?.meta.home === c));
  if (!ok) gaps.push(`${f.id} ${f.name} -> ${c} ${a}`);
}
// Modules reachable from each module through links between their tables.
const pair = new Set();
for (const t of tables.values()) for (const c of t.columns) if (c.references) { const r = tables.get(c.references); if (r && r.meta.home !== t.meta.home) pair.add(`${t.meta.home}>${r.meta.home}`); }
console.log(`${want} connections in the plan, ${gaps.length} without a link; ${pair.size} module pairs joined by a direct link; ${[...tables.values()].reduce((a, t) => a + t.columns.filter((c) => c.references).length, 0)} links in all`);
console.log(gaps.join('\n'));
