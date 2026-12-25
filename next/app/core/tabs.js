// Which pages and tools of a module show for this person on this device. No drawing here.
// Three reasons a page can wait: you turned it off, it doesn't fit your household yet (the module's own `for`), or you chose Simple.
// Your own choice always wins. A page that doesn't fit is never hidden while it holds something of yours.
import { rowsFor } from './query.js';
import { isYours } from './yours.js';

export const FEW_TABS = 3; export const FEW_TOOLS = 5;
export const tabsKey = (code) => `tabs-${code}`;
export const isSimple = (store) => store.one('Settings', { SettingKey: 'simple' })?.SettingValue === '1';
/** What you chose for one module: { tab id: 1 or 0, '*': 1 for "show everything here" }. */
export function choices(store, code) { try { const x = JSON.parse(store.one('Settings', { SettingKey: tabsKey(code) })?.SettingValue ?? '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } }
/** How many rows of yours a page holds. Ready-made rows and public lists don't count. */
export function yours(store, tab) {
  let n = 0; for (const b of tab.blocks ?? [tab]) { const t = b.table && store.tables.get(b.table); if (!t || t.meta.reference) continue; try { n += rowsFor(store, b).filter((r) => isYours(store, t, r)).length; } catch { n += 1; } } return n;
}
const fits = (store, tab) => { try { return !tab.for || tab.for(store, store.me()) !== false; } catch { return true; } };
/** Every page of a module: [{ tab, on, why, fits, n }]. why is 'you', 'fit', 'simple' or null. At least one is always on. */
export function pagesOf(store, m, { simple = isSimple(store) } = {}) {
  const mine = choices(store, m.code); const few = simple && !mine['*']; const out = m.tabs.map((tab) => { const ok = fits(store, tab); const n = ok ? null : yours(store, tab); return { tab, fits: ok, n, on: ok || n > 0, why: ok || n > 0 ? null : 'fit' }; });
  if (few) { const open = out.filter((x) => x.on); const suit = open.filter((x) => x.fits); const marked = suit.filter((x) => x.tab.basic); const keep = new Set((marked.length ? marked : (suit.length ? suit : open).slice(0, FEW_TABS)).map((x) => x.tab.id)); for (const x of open) if (!keep.has(x.tab.id)) { x.on = false; x.why = 'simple'; } }
  for (const x of out) { const c = mine[x.tab.id]; if (c === 1) { x.on = true; x.why = null; } else if (c === 0) { x.on = false; x.why = 'you'; } }
  if (!out.some((x) => x.on) && out[0]) { out[0].on = true; out[0].why = null; }
  return out;
}
/** The tools to show first: all of them, or in Simple the few most useful. */
export function toolsOf(store, m, { simple = isSimple(store) } = {}) {
  const l = m.tools ?? []; if (!simple || choices(store, m.code)['*']) return l; const marked = l.filter((t) => t.basic); return marked.length ? marked : l.slice(0, FEW_TOOLS);
}
/** The choices after turning one page on or off. */
export const turned = (store, code, id, on) => ({ ...choices(store, code), [id]: on ? 1 : 0 });
/** Shows every page of a module, whatever hid it. */
export const showEvery = (m) => ({ '*': 1, ...Object.fromEntries(m.tabs.map((t) => [t.id, 1])) });
/** Every module with something hidden: [{ code, list }]. */
export const hiddenPages = (store, mods) => Object.values(mods).filter((m) => m.tabs?.length).map((m) => ({ code: m.code, list: pagesOf(store, m).filter((x) => !x.on) })).filter((x) => x.list.length);
/** Pages whose name has every word asked for, best first. */
export function findPages(mods, q, most = 4) {
  const w = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2 && !/^(the|and|for|our|what|who|how)$/.test(x)); if (!w.length) return []; const out = [];
  for (const m of mods) for (const tab of m.tabs ?? []) { const l = tab.name.toLowerCase().split(/[^\p{L}\p{N}]+/u); if (w.every((x) => l.some((y) => y.startsWith(x)))) out.push({ code: m.code, tab, n: w.length / l.length }); }
  return out.sort((a, b) => b.n - a.n).slice(0, most);
}
/** Is this a real answer, or only a way of saying "add something first"? Only real answers are shown as answers. */
const ASKS = /^(?:add|pick|choose|type|enter|write|tell|start|set|say|log|save|put|scan|paste|search|open|press|first|once you|when you|give|look up|name|nothing|none|no|not|nobody|you have no|you haven|you don|there (?:is|are|was) no|getting your|which|what|who|how|where|0)\b|\b(?:has|have|had) (?:nothing|no)\b/i;
export function says(r) { if (!r) return false; const h = String(r.headline ?? '').trim(); if (r.warn && !h) return false; return h ? !ASKS.test(h) : !!(r.lines?.length || r.table?.rows?.length || r.steps?.length || r.chart?.items?.length || r.picture || r.text); }
/** What the row of tabs shows: up to four pages, Tools among them, and everything else under More. */
export function barOf(on, tools = null, most = 4) { const all = [...on, ...(tools ? [tools] : [])]; return all.length <= most ? { bar: all, rest: [] } : { bar: [...on.slice(0, most - (tools ? 1 : 0)), ...(tools ? [tools] : [])], rest: on.slice(most - (tools ? 1 : 0)) }; }
/** The numbers at the top of a module: real answers only, three at most, and none that the open part of the page already gives. l: [{ g, r }]. */
/** "$0.00 a month", "0 hours in 2026", "0 of 7": a count of nothing is no answer. */
const NIL = /^(?:\$0(?:\.00)?|0)(?: |$)|(?:^|\s)0 of \d/;
export function cardsOf(l, open = null, most = 3) {
  const seen = new Set(); return l.filter(({ g, r }) => { const v = r?.date ? `${r.date}${r.value}` : r?.value; if (v === null || v === undefined || v === '' || v === 0) return false; if (typeof v === 'string' && !r.date && NIL.test(v)) return false; if (typeof v === 'string' && !r.date && !says({ headline: v })) return false; if (open && ((g.tool && g.tool === open.tool) || (g.kind === 'count' && open.table && g.table === open.table && !g.where))) return false; const k = String(v).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, most);
}
/** Tools that do something in a new library: they ask for a word, a number or a choice, and need no record first. */
const EMPTY = /^(?:add|nothing|no|none|you have no|there (?:is|are) no)\b|\byet\b|\b(?:has|have) (?:nothing|no)\b/i;
export const freeTools = (m, fields, most = 5, headline = () => '') => (m.tools ?? []).map((t) => ({ t, l: fields(t) })).filter(({ l }) => l.some((f) => f.type !== 'row') && !l.some((f) => f.type === 'row' && !f.optional)).map(({ t }) => t).filter((t) => !EMPTY.test(headline(t))).sort((a, b) => !!b.basic - !!a.basic).slice(0, most);
