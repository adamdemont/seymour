// Checks the design specs: every See more id, data source, link and autofill exists, and every
// column on a commons table either exists in commons or is flagged "new" (a gap for commons).
// Also: pick values match commons lists (or are flagged "more"), refs point at real tables, no
// secret-looking columns, and every module is linked from somewhere (notes).
// Usage: node design/everything/tools/check.mjs [--gaps]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import { specFiles } from './spec-order.mjs';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'specs');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
const order = ['_lib.js', 'team.js', 'data.js', 'programs.js'];
const files = specFiles(dir);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
const S = ctx.SEY; const commons = JSON.parse(fs.readFileSync(path.join(dir, '..', 'tools', 'commons-tables.json'), 'utf8'));
const errs = []; const gaps = {}; const newTables = {}; const moreVals = {}; const warns = [];
const PLACES = new Set(['Localities', 'States', 'Counties', 'Countries', 'ZipCodes', 'TimeZones', 'MetroAreas', 'Programs']);
const newT = new Set(); for (const g of S.groups) for (const m of g.modules) for (const t of m.tabs) if (t.from === 'new') newT.add(t.table);
const inbound = {}; for (const g of S.groups) for (const m of g.modules) inbound[g.id + '.' + m.id] = 0;
const SECRET = /password$|passcode|^pin$|ssn$|socialsecuritynumber|cardnumber|accountnumber|routingnumber|recoverycode|licensekey$|secret$|apikey|privatekey/i;
const mods = {}; for (const g of S.groups) for (const m of g.modules) { mods[g.id + '.' + m.id] = m; mods[m.id] = mods[m.id] || m; }
const resolve = (ref, g, m) => { // group.module, module, module.tab, group.module.tab, tab in this module
  const p = ref.split('.');
  if (p.length === 1) return S.D[ref] || mods[ref] || m.tabs.some((t) => t.id === ref) || S.groups.some((x) => x.id === ref);
  if (p.length === 2) { if (mods[ref]) return true; const mm = mods[p[0]] || mods[g.id + '.' + p[0]]; return mm && mm.tabs.some((t) => t.id === p[1]); }
  const mm = mods[p[0] + '.' + p[1]]; return mm && mm.tabs.some((t) => t.id === p[2]);
};
let counts = { groups: 0, modules: 0, tabs: 0, cols: 0, tools: 0, rules: 0, findings: S.team.length };
for (const g of S.groups) {
  counts.groups++; counts.rules += (g.rules || []).length; counts.findings += g.team.length;
  for (const m of g.modules) {
    counts.modules++; counts.tools += (m.tools || []).length;
    for (const id of m.see || []) if (typeof id === 'string' && !S.P[id]) errs.push(`${g.id}.${m.id}: See more "${id}" missing in programs.js`);
    for (const t of m.tabs) { const seen = new Set(); for (const c of t.cols || []) { if (seen.has(c[0])) errs.push(`${g.id}.${m.id}.${t.id}: column ${c[0]} twice`); seen.add(c[0]); } }
    { const tn = new Set(); for (const tl of m.tools || []) { if (tn.has(tl.name)) errs.push(`${g.id}.${m.id}: two tools named ${tl.name}`); tn.add(tl.name); } }
    for (const id of m.data || []) if (!S.D[id]) errs.push(`${g.id}.${m.id}: data "${id}" missing in data.js`);
    for (const l of m.links || []) { if (!resolve(l.to, g, m)) errs.push(`${g.id}.${m.id}: link to "${l.to}" not found`); const p = l.to.split('.'); const k = mods[p[0] + '.' + p[1]] ? p[0] + '.' + p[1] : g.id + '.' + p[0]; if (k in inbound && k !== g.id + '.' + m.id) inbound[k]++; }
    for (const t of m.tools || []) for (const u of t.uses || []) if (!resolve(u, g, m)) errs.push(`${g.id}.${m.id} tool ${t.id}: uses "${u}" not found`);
    for (const t of m.tabs) {
      counts.tabs++;
      const ct = commons[t.table];
      if (t.from === 'commons' && !ct) errs.push(`${g.id}.${m.id}.${t.id}: table ${t.table} not in commons`);
      if (t.from === 'new') (newTables[t.table] ||= []).push(`${g.id}.${m.id}.${t.id}`);
      for (const c of t.cols) {
        counts.cols++;
        const [name, type, , , flags = ''] = c;
        if (c.length < 4) errs.push(`${g.id}.${m.id}.${t.id}: column ${name} has too few parts`);
        const fl = flags.split(' ');
        for (const f of fl) if (f.startsWith('auto=')) for (const a of f.slice(5).split(',')) if (!resolve(a, g, m) && a !== 'places' && a !== 'contacts' && a !== 'organizations' && a !== 'languages') errs.push(`${g.id}.${m.id}.${t.id}.${name}: autofill "${a}" not found`);
        const via = (fl.find((f) => f.startsWith('via=')) || '').slice(4);
        const tn = via || t.table; const tt = commons[tn];
        if (type.startsWith('ref:') && !commons[type.slice(4)] && !newT.has(type.slice(4)) && !PLACES.has(type.slice(4))) errs.push(`${g.id}.${m.id}.${t.id}.${name}: ref to unknown table ${type.slice(4)}`);
        if (SECRET.test(name)) errs.push(`${g.id}.${m.id}.${t.id}.${name}: looks like a secret column (never store secrets)`);
        if (type.startsWith('pick:') && tt && (t.from === 'commons' || via)) {
          const cc = tt.cols.find((x) => x.split(' ')[0] === name); const mm = cc && cc.match(/\[(.*)\]/);
          if (mm) { const allowed = mm[1].split(', '); const extra = type.slice(5).split('|').filter((v) => !allowed.includes(v));
            if (extra.length && !fl.includes('more')) errs.push(`${g.id}.${m.id}.${t.id}.${name}: values ${extra.join('|')} not in commons list (fix or flag "more")`);
            if (extra.length && fl.includes('more')) { const set = (moreVals[tn + '.' + name] ||= new Set()); extra.forEach((v) => set.add(v)); } }
        }
        if (via && !tt) errs.push(`${g.id}.${m.id}.${t.id}.${name}: via table ${via} not in commons`);
        if ((t.from === 'commons' || via) && tt && type !== 'calc' && !['ID', 'CreatedAt', 'UpdatedAt'].includes(name)) {
          const has = tt.cols.some((x) => x.split(' ')[0] === name);
          if (!has && !fl.includes('new')) errs.push(`${g.id}.${m.id}.${t.id}: ${tn}.${name} not in commons and not flagged new`);
          if (!has && fl.includes('new')) (gaps[tn] ||= new Set()).add(name);
        }
      }
      for (const r of t.rows || []) if (r.length > t.cols.length) errs.push(`${g.id}.${m.id}.${t.id}: a sample row has more values than columns`);
    }
  }
}
console.log(JSON.stringify(counts));
if (process.argv.includes('--gaps')) { console.log('New tables:', Object.keys(newTables).length); for (const [k, v] of Object.entries(newTables)) console.log('  ' + k + ' <- ' + v.join(', ')); console.log('New columns on commons tables:'); for (const [k, v] of Object.entries(gaps)) console.log('  ' + k + ': ' + [...v].join(', ')); console.log('List values commons lacks:'); for (const [k, v] of Object.entries(moreVals)) console.log('  ' + k + ': ' + [...v].join(', ')); }
for (const [k, v] of Object.entries(inbound)) if (!v) warns.push(`${k}: no other module links here`);
if (warns.length) console.log('Notes:\n' + warns.join('\n'));
for (const st of S.starters || []) { for (const id of st.modules || []) if (!mods[id] || !id.includes('.')) errs.push(`starter ${st.id}: module "${id}" not found`); for (const gid of st.groups || []) if (!S.groups.some((g) => g.id === gid)) errs.push(`starter ${st.id}: group "${gid}" not found`); }
for (const id of Object.keys(S.sensitive || {})) if (!mods[id]) errs.push(`sensitive: module "${id}" not found`);
// Every rule feeds a group or a module that exists.
for (const g of S.groups) for (const r of g.rules || []) for (const t of r.to || []) { const p = t.split('.'); if (p.length === 1 ? !S.groups.some((x) => x.id === p[0]) : !mods[p[0] + '.' + p[1]]) errs.push(`${g.id} rule "${r.when.slice(0, 40)}": feeds unknown "${t}"`); }
// Life events: every step names a module that exists and links only https pages.
for (const ev of S.lifeEvents || []) for (const [text, mod, url] of ev.steps) { if (!mods[mod]) errs.push(`life event ${ev.id}: module "${mod}" not found (${text.slice(0, 30)})`); if (url && !url.startsWith('https://')) errs.push(`life event ${ev.id}: link is not https`); }
// License check (specs/licenses.js): every source has a use class; a non-commercial source is never on by
// default or in Premium, because Seymour's paid tiers make it commercial under most such terms.
const useCount = {};
for (const [id, d] of Object.entries(S.D)) {
  if (!d.use) { errs.push(`data ${id}: no license class`); continue; }
  useCount[d.use] = (useCount[d.use] || 0) + 1;
  if (d.use === 'nc' && !d.optional) errs.push(`data ${id}: non-commercial terms but on by default`);
  if (d.use === 'nc' && d.premium) errs.push(`data ${id}: non-commercial terms but in Premium`);
  if (/ODbL/.test(d.license || '') && d.how === 'bundle') errs.push(`data ${id}: ODbL data bundled (use it live, never copy it)`);
}
console.log('Licenses: ' + Object.entries(useCount).map(([k, v]) => `${v} ${k}`).join(', '));
// The whole-of-life checklist: every item names modules that exist; every module appears at least once.
const covered = new Set();
for (const c of S.cover || []) { if (!c.modules || !c.modules.length) errs.push(`coverage ${c.list} ${c.code}: no module`); for (const id of c.modules || []) { if (!mods[id] || !id.includes('.')) errs.push(`coverage ${c.list} ${c.code}: module "${id}" not found`); covered.add(id); } }
if (S.cover) { const missed = Object.keys(inbound).filter((k) => !covered.has(k) && !k.startsWith('core.')); if (missed.length) console.log('Not on the life checklist (fine, but check): ' + missed.join(', ')); console.log('Life checklist: ' + S.cover.length + ' items, ' + covered.size + ' modules'); }
if (errs.length) { console.log(errs.length + ' problems:\n' + errs.join('\n')); process.exitCode = 1; } else console.log('No problems.');
