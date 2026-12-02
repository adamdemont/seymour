# Seymour brand

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/lockup-horizontal-dark.svg">
    <img src="logo/lockup-horizontal.svg" alt="Seymour" width="360">
  </picture>
</p>

The logo is a Nepenthes rajah pitcher plant drawn in clean ink with a matte finish: a
red pitcher with a ribbed orange rim, a round lid, two leaves and a coiled tendril. The
name is set in Fraunces ExtraBold. Chosen October 22, 2026; see
[decision 2](../docs/decisions/0002-logo.md).

## Which file to use

All logo files are SVG, so they stay sharp at any size.

| Where | File |
| --- | --- |
| Logo, 96 px and larger | [`logo/mark.svg`](logo/mark.svg) |
| Logo, 40 to 96 px | [`logo/mark-small.svg`](logo/mark-small.svg) |
| Logo, 16 to 32 px | [`logo/mark-tiny.svg`](logo/mark-tiny.svg) |
| Logo with the name, side by side | [`logo/lockup-horizontal.svg`](logo/lockup-horizontal.svg) |
| Logo with the name, stacked | [`logo/lockup-stacked.svg`](logo/lockup-stacked.svg) |
| The name alone | [`logo/wordmark.svg`](logo/wordmark.svg) |
| One color, on white | [`logo/mono-black.svg`](logo/mono-black.svg) |
| One color, on black | [`logo/mono-white.svg`](logo/mono-white.svg) |

On dark backgrounds use the `-dark` version of the same file. It adds a thin cream
outline so the black linework doesn't disappear, and the name turns cream.

The small and tiny versions aren't just scaled down. They drop fine details (lid dots,
veins, most ribs) and thicken the lines so the logo stays clear when it's small.

## Feed icon

A plain feed (one with no platform mark of its own) shows the standard feed icon, its
orange swapped for the logo's colors: a cranberry square (`#B8282F`, the pitcher's red)
with a cream dot and waves (`#EFE5CF`, the paper). The shape is the standard one,
unchanged. File: [`icons/feed.svg`](icons/feed.svg); the app draws the same icon in
`app/Brand.jsx`. Chosen December 2, 2026.

## App icons

Every icon has the logo on cream paper (`#efe5cf`), sized to sit inside each platform's
safe area. The PNGs have no transparency, as app stores require.

| Where | File |
| --- | --- |
| App Store and Google Play listings | [`icons/icon-1024.png`](icons/icon-1024.png) (Play uses it at 512) |
| Web app manifest, `"purpose": "any"` | [`icons/icon-512.png`](icons/icon-512.png), [`icons/icon-192.png`](icons/icon-192.png) |
| Web app manifest, `"purpose": "maskable"` (Android crops these to a circle or squircle) | [`icons/icon-maskable-512.png`](icons/icon-maskable-512.png), [`icons/icon-maskable-192.png`](icons/icon-maskable-192.png) |
| iPhone home screen | [`icons/apple-touch-icon.png`](icons/apple-touch-icon.png) (180 px; iOS rounds the corners) |
| Browser tab | [`icons/favicon.svg`](icons/favicon.svg), with [`icons/favicon.ico`](icons/favicon.ico) (16, 32 and 48 px) for older browsers |

The test site serves `favicon.svg`, `favicon.ico` and `apple-touch-icon.png` from its
root. The real app's manifest (Phase 3) should list:

```json
"icons": [
  { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
  { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
  { "src": "/icons/icon-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
  { "src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
]
```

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
| Ink | `#171212` | Linework, the name on light backgrounds |
| Paper | `#efe5cf` | Icon background, the name and outline on dark backgrounds |
| Night | `#1c1a17` | Dark backgrounds |
| Pitcher red | `#b8282f` | The pitcher |
| Rim orange | `#e57a35` | The rim |
| Lid red | `#6e1220` | The back of the lid |
| Leaf green | `#5f9a35` | Leaves and tendril |

## The name

"Seymour" is set in [Fraunces](https://fonts.google.com/specimen/Fraunces) ExtraBold
(weight 800). It's free under the SIL Open Font License, which allows its use in logos;
the font and its license are in [`source/fonts`](source/fonts). The lockup and wordmark
files have the letters drawn as shapes, so they look right without the font installed.

## Using the logo

- Leave clear space around the logo of at least a quarter of its height on every side.
- Don't stretch, rotate, recolor, crop, or add shine, shadows or other effects. The
  finish is matte on purpose.
- Use the files as they are. To change the drawing, change `source/build.py` and rebuild.

### Keep it a real plant

The logo is a real carnivorous plant, not a character. Any future version, by anyone,
must keep it that way:

- no face, eyes, lips, teeth or tongue, and nothing dripping from the rim
- no flowerpot
- keep the pitcher red and the rim orange, not a green body with a red mouth
- only draw parts the real plant has: pitcher, ribbed rim, lid, leaves, tendril

### Before launch

An intellectual-property lawyer should review the logo, the name and the slogan together
before Seymour launches publicly. Until then the slogan ("Feed Me, See More") stays out
of the logo files. See [decision 2](../docs/decisions/0002-logo.md).

## Rebuilding the files

`source/build.py` draws the logo in code and writes every file in `logo/` and `icons/`,
then copies the favicons to the test site.

```sh
pip install -r brand/source/requirements.txt
python3 -m playwright install chromium
python3 brand/source/build.py
```
