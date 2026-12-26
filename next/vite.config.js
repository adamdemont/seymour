import { defineConfig } from 'vite';
// Seymour's new app (next/): its own page and scripts, served at /next/ while it is being built. Preact and htm come in app/vendor.
// tools/site.mjs makes out/public (the data files) first.
export default defineConfig({
  root: new URL('./app', import.meta.url).pathname,
  base: '/next/',
  publicDir: new URL('./out/public', import.meta.url).pathname,
  build: { outDir: new URL('../dist/next', import.meta.url).pathname, emptyOutDir: true, target: 'es2022', sourcemap: false, modulePreload: { polyfill: false }, assetsInlineLimit: 0, chunkSizeWarningLimit: 20000 },
});
