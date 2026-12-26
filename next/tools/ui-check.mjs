// node tools/ui-check.mjs [D01 D02 ...] : checks each module's screens and tools against the tables and the sample family.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { Store, loadSample } from '../app/core/store.js'; import { rowsFor, glance, toolFields, runTool, tryValues, canDo, doAction, saveFrom } from '../app/core/query.js';
const dir = new URL('../', import.meta.url); const json = (p) => JSON.parse(readFileSync(new URL(p, dir)));
const plan = json('plan.json'); const want = process.argv.slice(2).filter((x) => /^([A-Z]\d\d|X)$/.test(x)); const codes = want.length ? want : [...Object.keys(plan.mods), 'X'];
const tables = json('data/tables.json'); const files = readdirSync(new URL('sample/', dir)).filter((f) => f.endsWith('.json')).map((f) => json(`sample/${f}`));
const fresh = () => { const s = new Store(tables); loadSample(s, files, () => {}); return s; };
let store = fresh(); const bare = new Store(structuredClone(tables)); const VIEWS = ['list', 'table', 'cards', 'board', 'calendar', 'timeline', 'checklist', 'chart', 'gallery', 'tree'];
const SCREENS = ['home', 'search', 'calendar', 'reminders', 'money', 'year', 'timeline', 'people', 'places', 'rules', 'trash', 'settings', 'privacy', 'letters', 'files', 'tags', 'modules', 'history', 'backup', 'inbox', 'gaps', 'emergency', 'ai', 'import', 'themes', 'life', 'plan', 'testing', 'details', 'fields'];
const STATUS = ['works', 'partly', 'link', 'net', 'phone', 'premium', 'ai'];
const BANNED = /\b(church|bible|prayer|worship|mosque|synagogue|veteran|military|army|navy|gambl|fantasy league|betting|casino|lottery)/i;
const KNOWN = new Set(); // the icons in data/icons.json (tools/site.mjs with LUCIDE set adds new ones)
const icons = process.env.LUCIDE_ICONS ?? ''; for (const x of json('data/icons.json')) KNOWN.add(x.n); const OWN_ICONS = new Set(['icons-own.json', '../tools/icon-names.json'].flatMap((f) => Object.keys(JSON.parse(readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8'))))); const count = {}; let bad = 0; let tabsN = 0; let toolsN = 0;
const mods = {}; for (const f of readdirSync(new URL('app/modules/', dir)).filter((x) => /^([A-Z]\d\d|X)\.js$/.test(x))) try { mods[f.slice(0, -3)] = (await import(new URL(`app/modules/${f}`, dir))).default; } catch (e) { mods[f.slice(0, -3)] = { error: e.message }; }
const tabOf = (c, id) => mods[c]?.tabs?.some((t) => t.id === id);
for (const code of codes) {
  const errs = []; const E = (m) => errs.push(m); const m = mods[code]; if (!m) { console.log(`${code}: no file app/modules/${code}.js`); bad++; continue; } if (m.error) { console.log(`${code}: ${m.error}`); bad++; continue; }
  const text = JSON.stringify(m, (k, v) => (typeof v === 'function' ? v.toString() : v)); if (/[—–]/.test(text)) E('has a long dash; use a comma, a period or "to"'); const b = BANNED.exec(text); if (b) E(`says "${b[0]}"`);
  if (code !== 'X') { if (m.code !== code) E('code is wrong'); if (!m.blurb) E('needs a blurb'); if (!m.icon || (existsSync(icons) && !existsSync(`${icons}/${m.icon}.js`) && !existsSync(`${icons}/${m.icon}.svg`) && !OWN_ICONS.has(m.icon))) E(`no Lucide icon "${m.icon}"`); if (!(m.glance?.length >= 2)) E('needs 2 to 4 glance numbers'); }
  const tools = Object.fromEntries((m.tools ?? []).map((t) => [t.key, t]));
  const table = (n, w) => { const t = store.tables.get(n); if (!t) E(`${w}: no table ${n}`); return t; };
  const col = (t, c, w) => { let x = t; for (const p of String(c).split('.')) { const k = x?.byName.get(p); if (!k && !['ID', 'Key', 'CreatedAt', 'UpdatedAt', 'title'].includes(p)) return E(`${w}: ${x?.name ?? t.name} has no field ${p}`); x = k?.references ? store.tables.get(k.references) : null; } };
  const where = (t, l0, w) => { const l = typeof l0 === 'function' ? l0({ store }) : l0; for (const c of l ?? []) if (Array.isArray(c)) { if (!['today', 'now', 'year'].includes(c[0])) col(t, c[0], w); const k = t.byName.get(c[0]); if (k?.options) for (const v of [c[2]].flat()) if (typeof v === 'string' && !v.includes('{') && ['is', 'isnt', 'in', 'notin'].includes(c[1]) && !k.options.includes(v)) E(`${w}: "${v}" isn't a choice of ${t.name}.${c[0]}`); } else if (c.any) for (const a of c.any) where(t, a, w); };
  const block = (b, w) => {
    if (b.tool) { if (!tools[b.tool]) E(`${w}: no tool ${b.tool}`); return; }
    const t = table(b.table, w); if (!t) return; if (!VIEWS.includes(b.view)) E(`${w}: view ${b.view}`);
    where(t, b.where, w); if (b.sort) col(t, b.sort.split(' ')[0], w); for (const f of ['group', 'date', 'end', 'amount', 'done', 'image', 'parent']) if (b[f]) col(t, b[f], `${w} ${f}`); for (const c of b.show ?? []) col(t, c, w);
    if (['calendar', 'timeline'].includes(b.view) && !b.date) E(`${w}: ${b.view} needs date`); if (b.view === 'board' && !b.group) E(`${w}: board needs group`); if (b.view === 'checklist' && !b.done) E(`${w}: checklist needs done (a yes/no field, or a date field)`); if (b.view === 'chart' && !b.group && !b.date) E(`${w}: chart needs group or date`); if (b.view === 'tree' && !b.parent) E(`${w}: tree needs parent`);
    try { if (!rowsFor(store, b).length && !b.okEmpty) E(`${w}: shows no rows`); } catch (e) { E(`${w}: ${e.message}`); }
  };
  for (const t of m.tabs ?? []) { tabsN++; if (!/^[a-z][a-z0-9-]*$/.test(t.id ?? '')) E(`tab id ${t.id}`); if (!t.name) E(`${t.id}: no name`); if (t.for) { if (typeof t.for !== 'function') E(`${t.id}: for must be a function of (store, me)`); else for (const x of [store, bare]) try { if (typeof t.for(x, x.me()) !== 'boolean') E(`${t.id}: for must answer true or false`); } catch (e) { E(`${t.id} for: ${e.message}`); } if (!t.why) E(`${t.id}: a tab with for needs why ("there are no children here yet.")`); } const bl = t.blocks ?? [t]; bl.forEach((b2, i) => { if (t.blocks && !b2.name && !b2.tool) E(`${t.id} block ${i + 1}: needs a name`); block(b2, `tab ${t.id}${t.blocks ? ` block ${i + 1}` : ''}`); }); }
  for (const g of m.glance ?? []) { try { if (g.table) { const t = table(g.table, `glance ${g.label}`); if (t) { where(t, g.where, `glance ${g.label}`); if (g.field) col(t, g.field, `glance ${g.label}`); } } const r = glance(store, g, tools); if (r.value === null || r.value === undefined || Number.isNaN(r.value)) E(`glance ${g.label}: nothing to show`); } catch (e) { E(`glance ${g.label}: ${e.message}`); } }
  for (const [n, l] of Object.entries(m.actions ?? {})) { const t = table(n, 'actions'); if (!t) continue; for (const a of l) { where(t, a.if, `action ${a.label}`); const s = fresh.cached ??= fresh(); const r = s.all(n).find((x) => canDo(s, n, x, a)); if (!r) { E(`action ${n} "${a.label}": no sample row it fits`); continue; } try { const d = doAction(s, n, r, a); if (!d.rows.length && !a.okSame) E(`action ${n} "${a.label}": changed nothing on ${r.Key}`); s.undo(); } catch (e) { E(`action ${n} "${a.label}": ${e.field ? `${e.field}: ` : ''}${e.message}`); } } }
  for (const t of m.tools ?? []) {
    toolsN++; const w = `tool ${t.key}`; if (!/^[a-z][a-z0-9-]*$/.test(t.key)) E(`${w}: key`); if (!t.name || !t.about) E(`${w}: needs name and about`); if (!t.features?.length) E(`${w}: needs features`);
    try {
      for (const f of toolFields(store, t)) { if (!f.key || !f.label || !['text', 'secret', 'textarea', 'number', 'money', 'date', 'select', 'checkbox', 'row'].includes(f.type)) E(`${w}: field ${f.key} ${f.type}`); if (f.type === 'row' && !f.rows.length) E(`${w}: ${f.key} has no rows to pick`); }
      const r = runTool(store, t, tryValues(store, t)); if (!(r.headline || r.lines?.length || r.table?.rows?.length || r.text || r.picture || r.chart?.items?.length || r.steps?.length)) E(`${w}: shows nothing with its first values`);
      if (/undefined|NaN|\[object|null/.test(JSON.stringify([r.headline, r.lines?.map((l) => [l.label, l.value, l.note ?? '']), r.table, r.text, r.steps, r.chart], (k, v) => v ?? '').replace(/"[^"]*":/g, ''))) E(`${w}: shows undefined, NaN or null`);
      if (r.table) for (const x of r.table.rows) if (x.length !== r.table.cols.length) { E(`${w}: table row width`); break; }
      if (r.save) { const s = fresh.cached ??= fresh(); saveFrom(s, t, r.save.rows ?? [r.save]); s.undo(); if (!r.save.label) E(`${w}: save needs a label`); }
      const empties = Object.fromEntries((t.fields ?? []).map((f) => [f.key, f.type === 'checkbox' ? false : null])); try { t.run(empties, { store, today: '2026-12-24' }); } catch (e) { E(`${w}: breaks when fields are empty: ${e.message}`); }
    } catch (e) { E(`${w}: ${e.field ? `${e.field}: ` : ''}${e.message}`); }
  }
  const mine = plan.features.filter((f) => f.id.startsWith(`${code}-`));
  for (const f of mine) {
    const x = m.features?.[f.id]; if (!x) { E(`feature ${f.id} ${f.name}: not listed`); continue; } if (!STATUS.includes(x.s)) E(`${f.id}: s "${x.s}"`); count[x.s] = (count[x.s] ?? 0) + 1; if (!x.try || x.try.length < 25) E(`${f.id}: needs a try line`); if (x.s !== 'works' && !x.gap) E(`${f.id}: needs gap (what the prototype doesn't do)`);
    const [k, a, b3] = String(x.go ?? '').split(':');
    if (k === 'tab') { const [c, id] = a.includes('/') ? a.split('/') : [code, a]; if (!tabOf(c, id)) E(`${f.id}: go to missing tab ${a}`); } else if (k === 'tool') { const [c, id] = a.includes('/') ? a.split('/') : [code, a]; if (!mods[c]?.tools?.some((t) => t.key === id)) E(`${f.id}: go to missing tool ${a}`); } else if (k === 'record') { if (!store.byKey(a, b3)) E(`${f.id}: no record ${a} ${b3}`); } else if (k === 'rule') { if (!/^R-\d\d$/.test(a)) E(`${f.id}: rule ${a}`); } else if (k === 'x') { if (!SCREENS.includes(a)) E(`${f.id}: no screen ${a}`); } else E(`${f.id}: go "${x.go}"`);
  }
  for (const id of Object.keys(m.features ?? {})) if (!mine.some((f) => f.id === id)) E(`${id} isn't a feature of ${code}`);
  bad += errs.length; console.log(`${code}: ${m.tabs?.length ?? 0} tabs, ${m.tools?.length ?? 0} tools, ${mine.length} features, ${errs.length} problems`); for (const e of errs.slice(0, 60)) console.log(`  ${e}`);
}
console.log(`\n${tabsN} tabs, ${toolsN} tools, ${bad} problems; features: ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ')}`); process.exitCode = bad ? 1 : 0;
