// Keeps a module short to read. Not a module.
import { fold } from './fold.js';
import { inGroups } from './groups.js';

/** tidyModule(module, { open, join, groups, add, basic, suits })
 *  open:   { tab id: ['tool:key' or a list's name, ...] } what stays open, in this order. The rest of the tab folds to one line each, below.
 *  join:   near tools behind one name, as in fold.js.
 *  words:  { tool key: 'the everyday words people type in Search' }.
 *  add:    [[tool, tab id], ...] tools made elsewhere, and the tab that shows them.
 *  basic:  'tab ids / tool keys' that show in Simple.
 *  suits:  { tab id: [(store, me) => true or false, 'why it is off'] }, as `for` in core/tabs.js.
 *  groups: headings for the list of tools, as in groups.js. */
export function tidyModule(m, { open = {}, join = [], groups, words = {}, add = [], basic = '', suits = {} }) {
  for (const [tool, tab] of add) { const t = m.tabs.find((x) => x.id === tab); if (!t?.blocks) throw new Error(`${m.code}: no tab ${tab} with blocks for ${tool.key}`); m.tools.push(tool); t.blocks.push({ tool: tool.key }); }
  for (const [id, [f, why]] of Object.entries(suits)) { const t = m.tabs.find((x) => x.id === id); if (!t) throw new Error(`${m.code}: no tab ${id}`); t.for = f; t.why = why; }
  if (join.length) fold(m, join);
  m.tabs = m.tabs.map((t) => {
    if (!open[t.id] || !t.blocks) return t;
    const at = (b) => open[t.id].indexOf(b.tool ? `tool:${b.tool}` : b.name); const lost = open[t.id].filter((x) => !t.blocks.some((b) => x === (b.tool ? `tool:${b.tool}` : b.name)));
    if (lost.length) throw new Error(`${m.code}, tab ${t.id}: nothing here is called ${lost.join(' or ')}`);
    return { ...t, blocks: [...t.blocks.filter((b) => at(b) >= 0).sort((a, b) => at(a) - at(b)).map((b) => ({ ...b, fold: false })), ...t.blocks.filter((b) => at(b) < 0).map((b) => ({ ...b, fold: true }))] };
  });
  for (const [k, w] of Object.entries(words)) { const t = m.tools.find((x) => x.key === k); if (!t) throw new Error(`${m.code}: no tool called ${k}`); t.words = `${t.words ?? ''} ${w}`.trim(); }
  if (basic) { const [tabs, tools] = basic.split('/').map((x) => x.trim().split(/\s+/)); for (const [l, all, k] of [[tabs, m.tabs, 'id'], [tools, m.tools, 'key']]) for (const x of l) { const it = all.find((y) => y[k] === x); if (!it) throw new Error(`${m.code}: nothing called ${x} to mark as basic`); it.basic = true; } }
  if (groups) { const all = Object.values(groups).join(' ').split(/\s+/); const no = all.filter((k) => !m.tools.some((t) => t.key === k)); if (no.length) throw new Error(`${m.code}: no tool called ${no.join(', ')}`); m.tools = inGroups(groups, m.tools); }
  return m;
}
