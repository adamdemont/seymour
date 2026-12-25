// node tools/bundle.mjs <built site> <out dir>: the same page with all its code in one file, so an update sends a handful of files.
// Needs esbuild: set ESBUILD to its folder, or install it where this can find it.
import { createRequire } from 'node:module'; import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path';
const { build } = createRequire(`${process.env.ESBUILD ?? '/tmp/esb'}/`)('esbuild');
const [from, to] = process.argv.slice(2).map((x) => path.resolve(x));
mkdirSync(to, { recursive: true });
for (const f of ['app.css', 'icons-own.json', 'logo.svg', 'data', 'fonts']) cpSync(path.join(from, f), path.join(to, f), { recursive: true });
const r = await build({ entryPoints: [path.join(from, 'ui/main.js')], bundle: true, format: 'esm', target: 'es2022', minifyWhitespace: true, legalComments: 'eof', outfile: path.join(to, 'seymour.js'), metafile: true, logLevel: 'warning' });
writeFileSync(path.join(to, 'index.html'), readFileSync(path.join(from, 'index.html'), 'utf8').replace('src="ui/main.js"', 'src="seymour.js"'));
console.log(`${Object.keys(r.metafile.inputs).length} code files in one, ${(Object.values(r.metafile.outputs)[0].bytes / 1e6).toFixed(1)} MB`);
