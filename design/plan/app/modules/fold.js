// Puts near-twin tools behind one name. Not a module. fold(module, [{ key, name, about, icon, label, parts: [[old key, 'What it says on the button'], ...] }])
// The first part keeps the place in the list, shows first and answers for the headline number. Features, tabs and Try lines follow by themselves.
export function fold(m, specs) {
  const moved = {};
  for (const spec of specs) {
    const parts = spec.parts.map(([k, label]) => ({ t: m.tools.find((t) => t.key === k), label })); const field = spec.field ?? 'show'; const fields = []; const maps = [];
    for (const { t, label } of parts) { const map = {}; for (const f of t.fields ?? []) { const same = fields.find((x) => x.key === f.key); if (same && same.type === f.type && same.table === f.table && same.label === f.label) { map[f.key] = f.key; same.uses.push(label); } else { const k = same ? `${t.key}-${f.key}` : f.key; map[f.key] = k; fields.push({ ...f, key: k, uses: [label] }); } } maps.push(map); }
    const names = parts.map((p) => p.label); const all = (f) => f.uses.length === names.length;
    // `when` hides a field that the picked page doesn't use.
    const out = fields.map(({ uses, ...f }) => ({ ...f, ...(all({ uses }) ? {} : { when: (v) => uses.includes(v[field] ?? names[0]) }) }));
    const pick = { key: field, label: spec.label ?? 'Show', type: 'select', options: names, default: names[0], buttons: true };
    const tool = { ...parts[0].t, basic: spec.basic ?? parts.some((p) => p.t.basic), resultFirst: false, key: spec.key, name: spec.name, about: spec.about, icon: spec.icon ?? parts[0].t.icon, features: [...new Set(parts.flatMap((p) => p.t.features))], fields: [pick, ...out], run: (v, c) => { const i = Math.max(0, names.indexOf(v[field])); return parts[i].t.run(Object.fromEntries(Object.entries(maps[i]).map(([a, b]) => [a, v[b]])), c); } };
    const at = m.tools.indexOf(parts[0].t); m.tools.splice(at, 1, tool); m.tools = m.tools.filter((t) => t === tool || !parts.some((p) => p.t === t));
    parts.forEach((p, i) => { moved[p.t.key] = { key: spec.key, say: i ? `Pick ${p.label}. ` : '' }; });
  }
  for (const f of Object.values(m.features)) { const x = /^tool:([a-z-]+)$/.exec(f.go ?? ''); const n = x && moved[x[1]]; if (n) { f.go = `tool:${n.key}`; f.try = n.say + f.try; } }
  for (const t of m.tabs) if (t.blocks) { const seen = new Set(); t.blocks = t.blocks.map((b) => (moved[b.tool] ? { ...b, tool: moved[b.tool].key } : b)).filter((b) => !b.tool || (!seen.has(b.tool) && seen.add(b.tool))); }
  for (const g of m.glance ?? []) if (moved[g.tool]) g.tool = moved[g.tool].key;
  return m;
}
/** Marks what shows when a person picks Simple: the few tabs and tools used most weeks. */
export function basics(m, tabs, tools) { const T = new Set(tabs.split(' ')); const K = new Set(tools.split(' ')); for (const t of m.tabs) if (T.has(t.id)) t.basic = true; for (const t of m.tools) if (K.has(t.key)) t.basic = true; return m; }
