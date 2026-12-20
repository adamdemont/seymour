# Design tokens

The colors, type, spacing, corners and sizes of the [Seymour design system](../docs/decisions/0010-design-system.md).
The design system itself (the brand book, every component's guidelines and live preview,
the logos and icons) is a Claude design artifact you can open, comment on and edit. This
folder keeps its tokens in the repository with the code that made the colors, so a change
to them is reviewed like any other.

| File | What it is |
| --- | --- |
| [`tokens.json`](tokens.json) | The design system's tokens, exactly as the artifact holds them: 12 themes, 44 colors, 13 type styles in 4 groups, spacing, corners, the shadow and sizes, each with a note on where it's used |
| [`themes.py`](themes.py) | The source: each theme's grounds and text colors, the accent, and the colors of the six section types (Articles, Social, Forums, Podcasts, Videos and Events) |
| [`build_tokens.py`](build_tokens.py) | Works out every tone that has to change to stay legible, writes `tokens.json`, and fails if any pair falls short |
| [`colorlib.py`](colorlib.py) | Contrast, OKLCH and the tone step: the nearest tone of a color's own hue that clears a floor |
| [`accents.py`](accents.py) | The accents people can choose (blue, purple, rose, orange, teal), toned for every theme by the same rules as the green; writes `accents.json` |
| [`usercolors.py`](usercolors.py) | The same tone step for colors people choose (categories, tags, log levels) |
| [`tokens.test.js`](tokens.test.js) | Part of `npm test`: checks the floors in `tokens.json` in every theme |

## The floors

- Text 4.5:1 on every ground its note names (`canvas`, `surface`, `surface-2`,
  `accent-soft`, a hovered row), 7:1 in High contrast.
- Control edges, filled controls, the focus ring and feed-type colors 3:1 on every ground
  (type colors 4.5:1 in High contrast).
- Labels on fills (`on-accent`, `on-danger`) 4.5:1, 7:1 in High contrast.
- High contrast dark (December 20) keeps High contrast's floors on black: light fills under
  black labels.
- Your own theme (Settings, Appearance; `app/theme-maker.js`) is held to the same floors
  on the device, with `contrast.js`: a color that falls short keeps its hue and moves in
  lightness only as far as it must.

## Changing a color

1. Change it in `themes.py`, or for a feed type its hex or hue.
2. Run `python3 design/build_tokens.py`. It lists anything it had to move to stay legible.
3. Run `npm test`, then copy `tokens.json` to the design system artifact (or make the same
   change there), so the two stay the same.

In Phase 3 the app's stylesheet is generated from `tokens.json`, and the app runs the tone
step on the device for the accent and every color people choose.
