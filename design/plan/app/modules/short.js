// Keeps a module short to read. Not a module.
import { fold } from './fold.js';
import { inGroups } from './groups.js';

/** tidyModule(module, { open, join, groups })
 *  open:   { tab id: ['tool:key' or a list's name, ...] } what stays open, in this order. The rest of the tab folds to one line each, below.
 *  join:   near tools behind one name, as in fold.js.
 *  words:  { tool key: 'the everyday words people type in Search' }.
 *  groups: headings for the list of tools, as in groups.js. */
export function tidyModule(m, { open = {}, join = [], groups, words = {} }) {
  if (join.length) fold(m, join);
  m.tabs = m.tabs.map((t) => {
    if (!open[t.id] || !t.blocks) return t;
    const at = (b) => open[t.id].indexOf(b.tool ? `tool:${b.tool}` : b.name); const lost = open[t.id].filter((x) => !t.blocks.some((b) => x === (b.tool ? `tool:${b.tool}` : b.name)));
    if (lost.length) throw new Error(`${m.code}, tab ${t.id}: nothing here is called ${lost.join(' or ')}`);
    return { ...t, blocks: [...t.blocks.filter((b) => at(b) >= 0).sort((a, b) => at(a) - at(b)).map((b) => ({ ...b, fold: false })), ...t.blocks.filter((b) => at(b) < 0).map((b) => ({ ...b, fold: true }))] };
  });
  for (const [k, w] of Object.entries(words)) { const t = m.tools.find((x) => x.key === k); if (!t) throw new Error(`${m.code}: no tool called ${k}`); t.words = `${t.words ?? ''} ${w}`.trim(); }
  if (groups) { const all = Object.values(groups).join(' ').split(/\s+/); const no = all.filter((k) => !m.tools.some((t) => t.key === k)); if (no.length) throw new Error(`${m.code}: no tool called ${no.join(', ')}`); m.tools = inGroups(groups, m.tools); }
  return m;
}
