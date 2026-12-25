// Keeps tabs short on a phone. Not a module. tidy(module, { tab: ['what stays open'] }): a block stays open when its tool key or list name is named;
// a tab that isn't named keeps its first block open. Everything else waits behind one line. Tools are grouped by the tab they belong to.
export function tidy(m, open = {}, answerFirst = []) {
  for (const t of m.tabs) if (t.blocks) t.blocks = t.blocks.map((b, i) => ((open[t.id] ? open[t.id].includes(b.tool ?? b.name) : i === 0) ? { ...b, fold: false } : { ...b, fold: true }));
  const at = new Map(m.tabs.flatMap((t, i) => (t.blocks ?? []).filter((b) => b.tool).map((b, j) => [b.tool, { group: t.name, n: i * 100 + j }])).reverse()); const n = (t) => at.get(t.key)?.n ?? 9999;
  m.tools = m.tools.map((t) => ({ ...t, group: t.group ?? at.get(t.key)?.group ?? 'More', ...(answerFirst.includes(t.key) ? { resultFirst: true } : {}) })).sort((a, b) => n(a) - n(b)); return m;
}
