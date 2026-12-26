// node tools/dead-fields.mjs [D01 ...] : finds choices that change nothing. Runs each tool with every choice of each list and
// record picker, and names the fields where the answer never moves, and where the old choice's name stays in the answer.
import { readFileSync, readdirSync } from 'node:fs'; import { Store, loadSample } from '../app/core/store.js'; import { toolFields, toolCtx } from '../app/core/query.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir))); const store = new Store(json('data/tables.json'));
loadSample(store, readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`)), () => {});
const want = process.argv.slice(2).filter((x) => /^([A-Z]\d\d|X)$/.test(x)); const files = readdirSync(new URL('app/modules/', dir)).filter((f) => /^([A-Z]\d\d|X)\.js$/.test(f) && (!want.length || want.includes(f.slice(0, -3))));
const flat = (r) => { const seen = new WeakSet(); return JSON.stringify(r, (k, v) => { if (typeof v === 'function' || k === '__' || k === '__v') return undefined; if (v && typeof v === 'object') { if (seen.has(v)) return undefined; seen.add(v); } return v; }) ?? ''; };
const full = (l, base, all) => { const o = { ...base }; for (const f of l) if (all || o[f.key] === null || o[f.key] === undefined || o[f.key] === '') o[f.key] = f.type === 'number' ? 5 : f.type === 'money' ? 50 : f.type === 'date' ? '2026-12-20' : ['text', 'textarea'].includes(f.type) ? (o[f.key] || 'A made-up line') : f.type === 'select' ? ((x) => (x && typeof x === 'object' ? x.value : x))(f.options?.[1] ?? f.options?.[0]) ?? o[f.key] : f.type === 'row' ? f.rows[1]?.ID ?? f.rows[0]?.ID : f.type === 'checkbox' ? true : o[f.key]; return o; };
let fields = 0; const dead = []; const stale = [];
for (const f of files) {
  const code = f.slice(0, -3); const m = (await import(new URL(`app/modules/${f}`, dir))).default;
  for (const t of m.tools ?? []) {
    const l = toolFields(store, t); const base = Object.fromEntries(l.map((x) => [x.key, x.default ?? x.sample ?? null])); const run = (v) => { try { return flat(t.run(v, toolCtx(store)) ?? {}); } catch (e) { return `stopped: ${e.message}`; } };
    for (const x of l) {
      if (x.when) try { if (!x.when(base)) continue; } catch { continue; }
      const picks = x.type === 'row' ? x.rows.slice(0, 12).map((r) => r.ID) : x.type === 'select' ? (x.options ?? []).map((o) => (o && typeof o === 'object' ? o.value : o)) : x.type === 'checkbox' ? [false, true] : []; if (picks.length < 2) continue; fields++;
      const outs = picks.map((p) => run({ ...base, [x.key]: p })); const moves = (b) => new Set(picks.map((p) => run({ ...b, [x.key]: p }))).size > 1;
      if (new Set(outs).size === 1) { if (moves(full(l, base, false)) || moves(full(l, base, true))) continue; dead.push(`${code}--${t.key}  ${x.label} (${x.key}, ${picks.length} choices)`); continue; }
      if (x.type !== 'row') continue; const name = store.title(x.table, x.rows[0]); if (name.length < 6) continue;
      const left = outs.slice(1).filter((o) => { const r = JSON.parse(o.startsWith('{') ? o : '{}'); return [r.headline, r.text].some((s) => typeof s === 'string' && s.includes(name)); }).length; if (left && left === outs.length - 1) stale.push(`${code}--${t.key}  ${x.label}: "${name}" stays`);
    }
  }
}
console.log(`${fields} choices tried. ${dead.length} change nothing, ${stale.length} keep the old name.`); for (const x of dead) console.log(`  nothing  ${x}`); for (const x of stale) console.log(`  old      ${x}`);
