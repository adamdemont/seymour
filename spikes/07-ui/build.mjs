// Builds the same small app with each framework (src/), minified, and records each bundle's
// compressed size. Run compare.mjs next to try each one in Chromium.

import * as esbuild from 'esbuild';
import { compile } from 'svelte/compiler';
import { transformAsync } from '@babel/core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';
const svelte = { name: 'svelte', setup(b) { b.onLoad({ filter: /\.svelte$/ }, (a) => ({ contents: compile(readFileSync(a.path, 'utf8'), { filename: a.path, css: 'external', generate: 'client' }).js.code, loader: 'js' })); } };
const solid = { name: 'solid', setup(b) { b.onLoad({ filter: /solid\.jsx$/ }, async (a) => ({ contents: (await transformAsync(readFileSync(a.path, 'utf8'), { filename: a.path, presets: [['babel-preset-solid', { generate: 'dom' }]] })).code, loader: 'js' })); } };
const apps = {
  vanilla: { entry: 'src/vanilla.js' },
  preact: { entry: 'src/preact.jsx', opts: { jsx: 'automatic', jsxImportSource: 'preact' } },
  react: { entry: 'src/react.jsx', opts: { jsx: 'automatic', jsxImportSource: 'react' } },
  lit: { entry: 'src/lit.js' },
  svelte: { entry: 'src/svelte.js', plugins: [svelte] },
  solid: { entry: 'src/solid.jsx', plugins: [solid] },
};
mkdirSync('out', { recursive: true });
const sizes = {};
for (const [name, a] of Object.entries(apps)) {
  await esbuild.build({ entryPoints: [a.entry], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: `out/${name}.js`, define: { 'process.env.NODE_ENV': '"production"' }, conditions: ['browser', 'production'], plugins: a.plugins ?? [], ...(a.opts ?? {}), logLevel: 'error' });
  const code = readFileSync(`out/${name}.js`);
  sizes[name] = { min: code.length, gzip: gzipSync(code, { level: 9 }).length, brotli: brotliCompressSync(code).length };
  writeFileSync(`out/${name}.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>${name}</title><link rel="stylesheet" href="style.css"><div id="app"></div><script type="module" src="${name}.js"></script></html>`);
}
writeFileSync('out/style.css', 'li{border-left:4px solid;padding-left:4px}.read{opacity:.6}');
writeFileSync('out/sizes.json', JSON.stringify(sizes, null, 1));
console.log(sizes);
