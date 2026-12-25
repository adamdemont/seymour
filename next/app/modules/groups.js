/** Puts a module's tools in order under a few plain headings, so a long list reads as short ones. Each line of `map` is a heading and its tool keys. */
export const inGroups = (map, tools) => {
  const at = new Map(Object.entries(map).flatMap(([group, keys], i) => keys.split(' ').map((k, j) => [k, { group, n: i * 100 + j }])));
  return tools.map((t) => ({ ...noBlanks(t), group: at.get(t.key)?.group ?? 'More' })).sort((a, b) => (at.get(a.key)?.n ?? 9999) - (at.get(b.key)?.n ?? 9999));
};

/** Keeps a tab short: after the first few blocks (`{ tab: how many stay open }`), each list or tool folds to one line that says what is there. */
export const foldAfter = (map, tabs) => tabs.map((t) => (map[t.id] === undefined || !t.blocks ? t : { ...t, blocks: t.blocks.map((b, i) => (i < map[t.id] ? b : { ...b, fold: true })) }));

/** One tool that does a few near jobs. The first choice picks the job, and only that job's fields show. `parts` is [[button words, tool], ...]. */
export const oneTool = ({ ask = 'What do you want to do?', parts, ...tool }) => ({
  ...tool, features: [...new Set(parts.flatMap(([, t]) => t.features ?? []))],
  fields: [{ key: 'job', label: ask, type: 'select', buttons: true, options: parts.map(([name]) => name), default: parts[0][0] }, ...parts.flatMap(([name, t]) => (t.fields ?? []).map((f) => ({ ...f, key: `${t.key}_${f.key}`, when: (v) => v.job === name && (!f.when || f.when(own(v, t))) })))],
  run: (v, ctx) => { const t = (parts.find(([name]) => name === v.job) ?? parts[0])[1]; return t.run(own(v, t), ctx); },
});
const own = (v, t) => Object.fromEntries((t.fields ?? []).map((f) => [f.key, v[`${t.key}_${f.key}`]]));
/** Folds near tools of a list into one: `{ key: [settings, [[button words, key], ...]] }`. */
export const joinTools = (map, tools) => {
  const by = new Map(tools.map((t) => [t.key, t])); const gone = new Set(Object.values(map).flatMap(([, parts]) => parts.map(([, k]) => k)));
  return [...tools.filter((t) => !gone.has(t.key)), ...Object.entries(map).map(([key, [set, parts]]) => oneTool({ key, ...set, parts: parts.map(([name, k]) => [name, by.get(k)]) }))];
};
/** A column nobody has filled in yet stays out of a tool's table. */
export const noBlanks = (t) => ({ ...t, run: (v, ctx) => {
  const r = t.run(v, ctx); const x = r?.table; if (!(x?.rows?.length > 2) || x.cols.length < 3) return r;
  const keep = x.cols.map((_, i) => x.rows.some((row) => row[i] !== '' && row[i] !== null && row[i] !== undefined));
  return keep.every(Boolean) ? r : { ...r, table: { ...x, cols: x.cols.filter((_, i) => keep[i]), rows: x.rows.map((row) => row.filter((_, i) => keep[i])) } };
} });
