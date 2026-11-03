import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// The app lives in app/ (its page, screens and styles) and imports core/, workers/ and
// modules/ by the aliases below. The build goes to dist/, which scripts/build.mjs fills
// out and Cloudflare serves (wrangler.jsonc).
export default defineConfig({
  root: 'app',
  publicDir: 'public',
  plugins: [preact()],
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
  },
  worker: { format: 'es' },
  server: {
    port: 5173,
    // The relay runs beside it with `npm run dev:relay`.
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
});
