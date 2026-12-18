// Writes proto/icons.js with only the Lucide icons the design uses (Lucide is ISC licensed).
// Usage: node tools/icons.mjs <path to an unpacked lucide-static package>
import fs from 'node:fs'; import path from 'node:path';
const pkg = process.argv[2]; if (!pkg) throw new Error('Pass the lucide-static package folder');
const here = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const used = new Set();
for (const f of fs.readdirSync(path.join(here, 'specs'))) for (const m of fs.readFileSync(path.join(here, 'specs', f), 'utf8').matchAll(/icon: '([a-z0-9-]+)'/g)) used.add(m[1]);
['house', 'search', 'plus', 'x', 'chevron-right', 'chevron-down', 'menu', 'settings', 'plug', 'external-link', 'check', 'triangle-alert', 'info', 'lock', 'key-round', 'sun', 'moon', 'smartphone', 'monitor', 'download', 'printer', 'life-buoy', 'link', 'wrench', 'lightbulb', 'circle-help', 'play', 'sparkles', 'users', 'arrow-left', 'list', 'layout-grid', 'calendar-days', 'columns-3', 'clock', 'file-text', 'hand-heart', 'database', 'badge-check', 'circle-dot', 'pencil', 'trash-2', 'copy', 'toggle-right', 'undo-2', 'merge', 'square-check-big', 'square', 'list-filter', 'archive-restore', 'rotate-ccw', 'download', 'map'].forEach((n) => used.add(n));
const out = {}; const missing = [];
for (const n of [...used].sort()) {
  const f = path.join(pkg, 'icons', n + '.svg');
  if (!fs.existsSync(f)) { missing.push(n); continue; }
  out[n] = fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
}
fs.writeFileSync(path.join(here, 'proto', 'icons.js'), '// Lucide icons (ISC license, lucide.dev), only the ones the design uses. Written by tools/icons.mjs.\nconst ICONS = ' + JSON.stringify(out, null, 0).replace(/","/g, '",\n"') + ';\n');
console.log(Object.keys(out).length + ' icons' + (missing.length ? ', missing: ' + missing.join(' ') : ''));
