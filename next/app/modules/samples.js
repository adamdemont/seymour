// Example words for boxes a person types in. Not a module. A field with `sample` starts empty and says "For example: ..." under the box.
// While every box is empty the tool shows that example, clearly marked and never saved. The first thing you type clears all of it, so sample words never mix with yours.
const blank = (x) => x === null || x === undefined || x === '';
const TYPED = new Set(['text', 'textarea', 'number', 'money']);
const shown = (f, x) => (f.type === 'money' ? `$${x}` : `${x}`);
const hint = (f, x) => (typeof x === 'function' || String(x).length > 90 || /\n/.test(String(x)) ? undefined : `For example: ${shown(f, x)}`);
export function sampled(t) {
  const with1 = (t.fields ?? []).filter((f) => f.sample !== undefined); if (!with1.length) return t;
  const own = t.fields.filter((f) => TYPED.has(f.type) && f.default === undefined); const one = with1.length === 1 && with1[0].type === 'text' ? with1[0] : null;
  return { ...t, resultFirst: false, fields: t.fields.map((f) => (f.sample === undefined ? f : { ...f, help: f.help ?? hint(f, f.sample) })), run(v, ctx) {
    if ([...own, ...with1.filter((f) => f.default === undefined)].some((f) => !blank(v[f.key])) || t.real?.(v)) return t.run(v, ctx);
    const ex = Object.fromEntries(with1.map((f) => [f.key, typeof f.sample === 'function' ? f.sample(ctx) : f.sample])); const { save, ...r } = t.run({ ...v, ...ex }, ctx) ?? {}; const what = one && String(ex[one.key]).length <= 60 ? ` "${ex[one.key]}"` : '';
    return { ...r, headline: `Example${what}: ${r.headline ?? ''}`, lines: [{ label: 'Only an example', value: 'It goes away when you type yours.' }, ...(r.lines ?? [])] };
  } };
}
export const samples = (m) => { m.tools = m.tools.map(sampled); return m; };
