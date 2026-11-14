import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// The app lives in app/ (its page, screens and styles) and imports core/, workers/ and
// modules/ by the aliases below. The build goes to dist/, which scripts/build.mjs fills
// out and Cloudflare serves (wrangler.jsonc).
export default defineConfig({
  root: 'app',
  publicDir: 'public',
  plugins: [preact()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version ?? '0.0.0') },
  resolve: {
    alias: {
      '@core': new URL('./core', import.meta.url).pathname,
      '@workers': new URL('./workers', import.meta.url).pathname,
      '@modules': new URL('./modules', import.meta.url).pathname,
      '@db': new URL('./db', import.meta.url).pathname,
      '@security': new URL('./security', import.meta.url).pathname,
      '@sync': new URL('./sync', import.meta.url).pathname,
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    modulePreload: { polyfill: false },
    // The first build at /, and the new frame beside it at /next until R2 switches them.
    rollupOptions: { input: { main: new URL('./app/index.html', import.meta.url).pathname, next: new URL('./app/next/index.html', import.meta.url).pathname } },
  },
  worker: { format: 'es' },
  server: {
    port: 5173,
    // The relay runs beside it with `npm run dev:relay`.
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
});
