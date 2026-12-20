import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// The page needs only which tables each named query reads, to know when to run it again;
// the queries' SQL runs in the library's worker. virtual:query-tables gives the page just
// that (and LIST_CAP), so db/v2/queries.js isn't in the first download (budget pass,
// November 21: about 30 KB compressed).
const QUERY_TABLES = '\0virtual:query-tables';
const queryTables = () => ({
  name: 'seymour-query-tables',
  resolveId: (/** @type {string} */ id) => (id === 'virtual:query-tables' ? QUERY_TABLES : null),
  async load(/** @type {string} */ id) {
    if (id !== QUERY_TABLES) return null;
    const file = new URL('./db/v2/queries.js', import.meta.url);
    // @ts-ignore: Vite's plugin context
    this.addWatchFile?.(file.pathname);
    const { QUERIES, LIST_CAP } = await import(`${file.href}?at=${Date.now()}`);
    const tables = Object.fromEntries(Object.entries(QUERIES).map(([name, q]) => [name, /** @type {any} */ (q).tables]));
    return `export const TABLES = ${JSON.stringify(tables)};\nexport const LIST_CAP = ${JSON.stringify(LIST_CAP)};\n`;
  },
});

// The app lives in app/ (its page, screens and styles) and imports core/, workers/ and
// modules/ by the aliases below. The build goes to dist/, which scripts/build.mjs fills
// out and Cloudflare serves (wrangler.jsonc).
export default defineConfig({
  root: 'app',
  publicDir: 'public',
  plugins: [preact(), queryTables()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version ?? '0.0.0'), __BUILT_AT__: JSON.stringify(Date.now()) },
  resolve: {
    alias: {
      '@core': new URL('./core', import.meta.url).pathname,
      '@workers': new URL('./workers', import.meta.url).pathname,
      '@db': new URL('./db', import.meta.url).pathname,
      '@security': new URL('./security', import.meta.url).pathname,
      '@sync': new URL('./sync', import.meta.url).pathname,
      // Tesseract's browser build (app/ocr.js); its types are app/ocr-engine.d.ts.
      '@ocr-engine': new URL('./node_modules/tesseract.js/dist/tesseract.esm.min.js', import.meta.url).pathname,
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
