# Seymour brand

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/lockup-horizontal-dark.svg">
    <img src="logo/lockup-horizontal.svg" alt="Seymour" width="360">
  </picture>
</p>

The logo is "Classic": a monocle hanging over a bow tie, joined by its cord, in white and
light green on a deep green square. The name is set in Fraunces ExtraBold. The slogan is
**Know more. See more.** Approved December 26, 2026, in place of the pitcher plant; see
[decision 12](../docs/decisions/0012-monocle-logo.md).

## Which file to use

All logo files are SVG, so they stay sharp at any size.

| Where | File |
| --- | --- |
| Logo, any size | [`logo/mark.svg`](logo/mark.svg) |
| Logo on a deep green background, without its square | [`logo/mark-dark.svg`](logo/mark-dark.svg) |
| Logo with the name, side by side | [`logo/lockup-horizontal.svg`](logo/lockup-horizontal.svg) |
| Logo with the name, stacked | [`logo/lockup-stacked.svg`](logo/lockup-stacked.svg) |
| The name alone | [`logo/wordmark.svg`](logo/wordmark.svg) |
| One color, on white | [`logo/mono-black.svg`](logo/mono-black.svg) |
| One color, on black | [`logo/mono-white.svg`](logo/mono-white.svg) |

On dark backgrounds use the `-dark` version of the same file: the name turns white.

## Feed icon

A plain feed (one with no platform mark of its own) shows the standard feed icon, its
orange swapped for Seymour green (`#1F7A54`) with a white dot and waves. The shape is the
standard one, unchanged. File: [`icons/feed.svg`](icons/feed.svg); the app draws the same
icon in `app/Brand.jsx`.

## App icons

Every icon has the logo on deep green (`#0f3d2e`), sized to sit inside each platform's
safe area. The PNGs have no transparency, as app stores require.

| Where | File |
| --- | --- |
| App Store and Google Play listings | [`icons/icon-1024.png`](icons/icon-1024.png) (Play uses it at 512) |
| Web app manifest, `"purpose": "any"` | [`icons/icon-512.png`](icons/icon-512.png), [`icons/icon-192.png`](icons/icon-192.png) |
| Web app manifest, `"purpose": "maskable"` (Android crops these to a circle or squircle) | [`icons/icon-maskable-512.png`](icons/icon-maskable-512.png), [`icons/icon-maskable-192.png`](icons/icon-maskable-192.png) |
| iPhone home screen | [`icons/apple-touch-icon.png`](icons/apple-touch-icon.png) (180 px; iOS rounds the corners) |
| Browser tab | [`icons/favicon.svg`](icons/favicon.svg), with [`icons/favicon.ico`](icons/favicon.ico) (16, 32 and 48 px) for older browsers |

`build.py` copies these to both apps and the test site. The manifests that list them are
`app/public/manifest.webmanifest` and the one `next/tools/site.mjs` writes.

## Shared links

A link to Seymour shared in a chat or a post shows a wide card:
[`app/public/share.jpg`](../app/public/share.jpg), 1200 × 630, with the app icon on
Midnight's colors, the name and "Everything you follow, in one place". It's drawn from the
icon, the app's fonts and Midnight's colors by `node scripts/share-image.mjs`; run that
again after any of them change. It's a JPEG so it stays well under the 300 KB some chat
apps allow for a preview.

## Colors

| Color | Hex | Used for |
| --- | --- | --- |
| Deep green | `#0f3d2e` | The logo's square, the name on light backgrounds |
| Seymour green | `#1f7a54` | Both apps' main green: buttons, links, the feed icon |
| Light green | `#4db687` | The cord and bow tie, and Seymour green on dark screens |
| Pale green | `#dcebdc` | Quiet backgrounds |
| White | `#ffffff` | The monocle, the name on dark backgrounds |

White on Seymour green is 5.3:1, and light green on the dark screens is over 4.5:1, so both
carry small text.

## The name

"Seymour" is set in [Fraunces](https://fonts.google.com/specimen/Fraunces) ExtraBold
(weight 800). It's free under the SIL Open Font License, which allows its use in logos;
the font and its license are in [`source/fonts`](source/fonts). The lockup and wordmark
files have the letters drawn as shapes, so they look right without the font installed.

## Using the logo

- Leave clear space around the logo of at least a quarter of its height on every side.
- Don't stretch, rotate, recolor, crop, or add shine, shadows or other effects.
- Use the files as they are. To change the drawing, change `source/build.py` and rebuild.
- Only the monocle, its cord and the bow tie. No face, hat or mustache, which would bring it
  close to other companies' gentleman logos.

## Rebuilding the files

`source/build.py` draws the logo in code, writes every file in `logo/` and `icons/`, and
copies the icons to both apps. The PNGs are drawn by the Chromium the tests use.

```sh
npm ci
pip install -r brand/source/requirements.txt
python3 brand/source/build.py
node scripts/share-image.mjs
```
