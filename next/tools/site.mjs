// node tools/site.mjs : makes the app's data files from their sources. Vite serves them beside the code.
//   data/tables.json   the planned tables, only what the app reads. Made from schema/ when the private commons repository is here (tools/plan.mjs
//                      writes out/tables.json); kept in Git, so a build anywhere else uses it as it is.
//   data/icons.json    the Lucide icons the code names. Made when Lucide's icon list is here (LUCIDE=<its icon-nodes.json>); kept in Git too.
//   out/public/data    what the site serves: those two, the groups, the ready-made lists, and the sample family.
import { readFileSync, writeFileSync, readdirSync, cpSync, mkdirSync, existsSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { starter } from '../app/core/starter.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const at = (p) => path.join(root, p); const json = (p) => JSON.parse(readFileSync(at(p), 'utf8')); const out = at('out/public/data'); mkdirSync(out, { recursive: true }); mkdirSync(at('data'), { recursive: true });
const lines = (l) => `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`; const put = (n, s) => { writeFileSync(path.join(out, n), s); return Buffer.byteLength(s); }; const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

const slim = (t) => { const m = Object.fromEntries(Object.entries(t.meta).filter(([k, v]) => !['at', 'file', 'line'].includes(k) && !(Array.isArray(v) && !v.length && !['dates', 'money', 'blur', 'also'].includes(k)))); for (const k of ['dates', 'money', 'done']) if (m[k]) m[k] = m[k].map(({ at: _, ...x }) => x); return { name: t.name, description: t.description, columns: t.columns.map((c) => Object.fromEntries(Object.entries(c).filter(([k, v]) => !['addedBy', 'at', 'deferred'].includes(k) && v !== null && v !== false))), unique: t.unique, uniqueWhenPresent: t.uniqueWhenPresent, oneOf: t.oneOf, atMostOne: t.atMostOne, checks: t.checks, meta: m }; };
if (process.argv.includes('--tables') && existsSync(at('out/tables.json'))) writeFileSync(at('data/tables.json'), lines(json('out/tables.json').map(slim)));
const text = readFileSync(at('data/tables.json'), 'utf8'); const tables = JSON.parse(text); put('tables.json', text);

const rows = []; for (const f of readdirSync(at('sample')).sort()) if (f.endsWith('.json')) for (const [n, l] of Object.entries(json(`sample/${f}`))) if (n[0] !== '_') for (const r of l) rows.push([n, r]);
const first = starter(tables, rows); const a = put('starter.json', lines(first)); const b = put('sample.json', lines(rows));

const set = (light, dark, hcLight, hcDark, icon) => ({ light: `#${light}`, dark: `#${dark}`, hcLight: `#${hcLight}`, hcDark: `#${hcDark}`, icon });
const groups = { Career: set('75543e', 'b08a70', '75543e', 'c39c81', 'briefcase'), Education: set('8f5d0c', 'f5ba6e', '7a4e00', 'f5ba6e', 'graduation-cap'), Entertainment: set('794596', 'b98bd2', '794596', 'c99ae3', 'party-popper'), Finances: set('277b4a', '66bd85', '1d6239', '74cc93', 'circle-dollar-sign'), Government: set('415ebf', '8ea6f0', '3550ad', '9fb4f7', 'landmark'), Health: set('0573ab', '55b4ea', '055f8e', '6cc1f2', 'heart-pulse'), Home: set('c73454', 'f07a92', 'a82441', 'f58ea3', 'house'), Legal: set('b04400', 'ee8a52', '963a00', 'f49a68', 'scale'), Local: set('00716e', '31c4bf', '005f5c', '4dd4cf', 'map-pin'), Nature: set('457a02', '86c447', '396500', '96d557', 'leaf'), Productivity: set('56657b', 'a3b1c6', '46546a', 'b5c2d6', 'notebook-pen'), Technology: set('6d3bd9', 'a98bff', '5b2cc0', 'b79dff', 'cpu') };
const p = json('plan.json'); put('plan.json', JSON.stringify({ mods: Object.fromEntries(Object.entries(p.mods).map(([k, m]) => [k, { name: m.name, group: m.group }])), groups, sizes: { tables: Buffer.byteLength(text), starter: a, sample: b } }));

const code = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (f.name === 'vendor' ? [] : code(path.join(d, f.name))) : f.name.endsWith('.js') ? [readFileSync(path.join(d, f.name), 'utf8')] : [])).join('\n') + JSON.stringify(groups); const src = code(at('app'));
if (process.env.LUCIDE) {
  const nodes = JSON.parse(readFileSync(process.env.LUCIDE, 'utf8')); const older = json('tools/icon-names.json'); const mine = json('app/icons-own.json'); const words = new Set(src.match(/['"`][a-z][a-z0-9-]*(?=['"`])/g).map((x) => x.slice(1)));
  writeFileSync(at('data/icons.json'), lines([...Object.entries(nodes).filter(([n]) => words.has(n)).map(([n, d]) => ({ n, d: d.map(([t, x]) => [t, x]) })), ...Object.entries(older).filter(([n]) => words.has(n)).map(([n, now]) => ({ n, d: nodes[now] })), ...Object.entries(mine).map(([n, d]) => ({ n, d }))]));
}
const icons = json('data/icons.json'); put('icons.json', readFileSync(at('data/icons.json'), 'utf8')); const have = new Set(icons.map((i) => i.n)); const lost = [...new Set([...src.matchAll(/Icon\} name="([a-z0-9-]+)"|icon(?:="|: ')([a-z0-9-]+)/g)].map((m) => m[1] ?? m[2]))].filter((n) => !have.has(n));
cpSync(at('app/logo.svg'), at('out/public/logo.svg')); for (const n of ['icon-192.png', 'icon-512.png']) cpSync(at(`../app/public/${n}`), at(`out/public/${n}`));
writeFileSync(at('out/public/manifest.webmanifest'), JSON.stringify({ name: 'Seymour', short_name: 'Seymour', description: 'One private, encrypted place for the whole of your life.', start_url: './', scope: './', display: 'standalone', background_color: '#fbfaf8', theme_color: '#a31f2b', icons: [192, 512].map((n) => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })) }));
console.log(`tables ${mb(Buffer.byteLength(text))}, ready-made lists ${mb(a)} (${first.length} rows), sample family ${mb(b)}, ${icons.length} icons`); if (lost.length) { console.error(`No such icon: ${lost.join(', ')}. Run again with LUCIDE set.`); process.exit(1); }
