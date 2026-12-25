// Which pages and tools of a module show for this person on this device. No drawing here.
// Three reasons a page can wait: you turned it off, it doesn't fit your household yet (the module's own `for`), or you chose Simple.
// Your own choice always wins. A page that doesn't fit is never hidden while it holds something of yours.
import { rowsFor } from './query.js';

export const FEW_TABS = 3; export const FEW_TOOLS = 5;
export const tabsKey = (code) => `tabs-${code}`;
export const isSimple = (store) => store.one('Settings', { SettingKey: 'simple' })?.SettingValue === '1';
/** What you chose for one module: { tab id: 1 or 0, '*': 1 for "show everything here" }. */
export function choices(store, code) { try { const x = JSON.parse(store.one('Settings', { SettingKey: tabsKey(code) })?.SettingValue ?? '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } }
/** How many rows of yours a page holds. Ready-made rows and public lists don't count. */
export function yours(store, tab) {
  let n = 0; for (const b of tab.blocks ?? [tab]) { const t = b.table && store.tables.get(b.table); if (!t || t.meta.reference) continue; try { n += rowsFor(store, b).filter((r) => !r.IsBuiltIn).length; } catch { n += 1; } } return n;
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
