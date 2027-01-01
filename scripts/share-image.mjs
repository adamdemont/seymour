// Draws the picture a shared link to Seymour shows (og:image, twitter:image): 1200 × 630,
// Midnight's colors, Seymour's mark on its deep green tile, the name and what it is.
//
//     node scripts/share-image.mjs
//
// It writes app/public/share.jpg (a JPEG, so it stays well under the 300 KB some chat
// apps allow for a preview). Run it again after the mark, the name's typeface or the
// tagline changes. The picture is only fetched by link previews, never by the app, so it
// isn't part of the first download.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../security/browser.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p);
const font = (p) => `data:font/woff2;base64,${read(p).toString('base64')}`;
const mark = `data:image/svg+xml;base64,${read('brand/icons/icon.svg').toString('base64')}`;

export const TAGLINE = 'Everything you follow, in one place';

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Fraunces; font-weight: 100 900; src: url(${font('app/public/fonts/fraunces-latin-wght-normal.woff2')}) format('woff2'); }
@font-face { font-family: Atkinson; font-weight: 200 800; src: url(${font('app/public/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2')}) format('woff2'); }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1200px; height: 630px; }
body {
  /* Midnight: the canvas, lit from the upper left like the app's surfaces. */
  background:
    radial-gradient(900px 620px at 18% 22%, rgba(77, 182, 135, 0.15), transparent 62%),
    radial-gradient(760px 520px at 96% 110%, rgba(31, 122, 84, 0.22), transparent 60%),
    linear-gradient(160deg, #111c31 0%, #0c1424 58%, #09101d 100%);
  color: #d9e2f2; font-family: Atkinson, system-ui, sans-serif;
  display: flex; align-items: center; gap: 72px; padding: 0 96px 0 104px;
  position: relative; overflow: hidden;
}
/* A faint frame, like the app's rules, keeps the card from bleeding into a white page. */
body::after { content: ''; position: absolute; inset: 22px; border: 1.5px solid #22304b; border-radius: 28px; pointer-events: none; }
.tile { width: 300px; height: 300px; border-radius: 66px; flex: none; overflow: hidden;
  box-shadow: 0 30px 60px -18px rgba(0, 0, 0, 0.75), 0 0 0 1.5px rgba(77, 182, 135, 0.4); }
.tile img { width: 100%; height: 100%; display: block; }
.words { display: flex; flex-direction: column; gap: 22px; min-width: 0; }
h1 { font: 800 132px/0.95 Fraunces, Georgia, serif; letter-spacing: -0.02em; color: #ffffff; }
p { font-size: 44px; line-height: 1.22; font-weight: 500; color: #b7c3d9; max-width: 600px; }
.url { margin-top: 14px; font-size: 28px; font-weight: 700; letter-spacing: 0.01em; color: #4db687; }
</style></head><body>
<div class="tile"><img src="${mark}" alt=""></div>
<div class="words"><h1>Seymour</h1><p>${TAGLINE.replace(', ', ',<br>')}</p><div class="url">seymourfeeds.com</div></div>
</body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 90 });
  writeFileSync(root + 'app/public/share.jpg', jpg);
  console.log(`app/public/share.jpg: 1200 × 630, ${(jpg.length / 1024).toFixed(1)} KB`);
} finally {
  await browser.close();
}
