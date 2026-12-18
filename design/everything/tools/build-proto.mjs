// Builds the publishable prototype into a folder: index.html, specs.js (all specs in load order),
// app.js, icons.js, proto.css, tokens.css, mark.svg and fonts. Usage: node tools/build-proto.mjs <outDir>
import fs from 'node:fs'; import path from 'node:path';
const here = path.join(path.dirname(new URL(import.meta.url).pathname), '..'); const out = process.argv[2]; if (!out) throw new Error('Pass an output folder');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
const order = ['_lib.js', 'team.js', 'data.js', 'programs.js']; const specs = path.join(here, 'specs');
const files = order.concat(fs.readdirSync(specs).filter((f) => f.endsWith('.js') && !order.includes(f)).sort());
fs.writeFileSync(path.join(out, 'specs.js'), files.map((f) => `// ---- ${f}\n` + fs.readFileSync(path.join(specs, f), 'utf8')).join('\n'));
for (const f of ['app.js', 'icons.js', 'proto.css', 'tokens.css', 'mark.svg']) fs.copyFileSync(path.join(here, 'proto', f), path.join(out, f));
for (const f of fs.readdirSync(path.join(here, 'proto', 'fonts'))) fs.copyFileSync(path.join(here, 'proto', 'fonts', f), path.join(out, 'fonts', f));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(here, 'proto', 'index.html'), 'utf8').replace(/<!-- specs -->[\s\S]*<!-- \/specs -->/, '<script src="specs.js"></script>'));
console.log('Built ' + out + ' (' + files.length + ' spec files)');
