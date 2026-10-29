"""The tone step for colors people choose (categories, tags, log levels): the color as stored
when it clears 3:1 on every ground of the theme, else the nearest tone of its hue that does.
The same step the accent uses; Seymour's app runs it on the device."""
import json
import os
from colorlib import contrast, over, to_oklch, solve

HERE = os.path.dirname(os.path.abspath(__file__))
TOK = json.load(open(os.path.join(HERE, 'tokens.json')))
THEMES = [t['id'] for t in TOK['color']['themes']]
DARK = {'midnight', 'night', 'forest'}
VAL = {t['name']: t['value'] for t in TOK['color']['tokens']}


def v(name, theme):
    x = VAL[name]
    return x if isinstance(x, str) else x[theme]


def grounds(theme):
    s = v('surface', theme)
    return [v('canvas', theme), s, v('surface-2', theme), v('accent-soft', theme),
            over('#ffffff' if theme in DARK else '#000000', 0.06, s)]


def tone(hexv, theme, target=3.0):
    g = grounds(theme)
    if all(contrast(hexv, x) >= target for x in g):
        return hexv
    L, C, H = to_oklch(hexv)
    return solve(H, C, g, target + 0.05, dark_side=theme in DARK)


def css(colors):
    """CSS for previews: each color class keeps the chosen color as --uc and gets its edge tone,
    --uc-edge, in every theme. The app sets both through the style object instead."""
    out = []
    for c in colors:
        key = c.lstrip('#').lower()
        base = tone(c, THEMES[0])
        out.append(f'.uc-{key} {{ --uc: {c}; --uc-edge: {base}; }}')
        for t in THEMES[1:]:
            tt = tone(c, t)
            if tt != base:
                out.append(f'[data-theme="{t}"] .uc-{key} {{ --uc-edge: {tt}; }}')
    return '\n'.join(out)


if __name__ == '__main__':
    for c in ['#87502c', '#fcff42', '#9f14c2', '#2f9e44', '#c96999', '#3398e6', '#d11515', '#2448d6', '#e17f0e']:
        print(c, {t: tone(c, t) for t in THEMES})
