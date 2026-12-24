/** Puts a module's tools in order under a few plain headings, so a long list reads as short ones. Each line of `map` is a heading and its tool keys. */
export const inGroups = (map, tools) => {
  const at = new Map(Object.entries(map).flatMap(([group, keys], i) => keys.split(' ').map((k, j) => [k, { group, n: i * 100 + j }])));
  return tools.map((t) => ({ ...t, group: at.get(t.key)?.group ?? 'More' })).sort((a, b) => (at.get(a.key)?.n ?? 9999) - (at.get(b.key)?.n ?? 9999));
};
