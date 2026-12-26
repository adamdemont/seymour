// Example words for boxes a person types in. Not a module. A field with `sample` starts empty, and the example shows as gray words inside the box (core/query.js).
// Until something is typed the tool answers as it does for an empty box, and offers nothing to save.
const blank = (x) => x === null || x === undefined || x === '';
const TYPED = new Set(['text', 'textarea', 'number', 'money']);
export function sampled(t) {
  const with1 = (t.fields ?? []).filter((f) => f.sample !== undefined); if (!with1.length) return t;
  const own = t.fields.filter((f) => TYPED.has(f.type) && f.default === undefined);
  return { ...t, resultFirst: false, run(v, ctx) {
    const r = t.run(v, ctx) ?? {}; if ([...own, ...with1.filter((f) => f.default === undefined)].some((f) => !blank(v[f.key])) || t.real?.(v)) return r;
    const { save, also, ...rest } = r; return rest;
  } };
}
export const samples = (m) => { m.tools = m.tools.map(sampled); return m; };
