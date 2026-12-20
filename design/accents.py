"""The accent colors people can choose (0.16.1; Settings, Appearance), worked out for every theme
by the same rules build_tokens.py uses for the default green: the fill as chosen when white
labels read on it, else the nearest tone of its hue that lets them; the soft fill laid over
the surface; the text tone of the same hue that reads on every ground. Writes
design/accents.json, which scripts/tokens.mjs turns into CSS. Every theme has its own accent
("Theme's own", the default); Green is Seymour green in any theme.

    python3 design/accents.py
"""
import json
import os
from colorlib import contrast, over, to_oklch, solve
from themes import ORDER, DARK, HC, HC_DARK

HERE = os.path.dirname(os.path.abspath(__file__))
TOK = json.load(open(os.path.join(HERE, 'tokens.json')))
VAL = {t['name']: t['value'] for t in TOK['color']['tokens']}
MARGIN = 0.05

# The choices, in the order Settings lists them: a hue each, vivid enough to be a color and
# dark enough under white in the light themes.
ACCENTS = {
    'green': '#267937',
    'blue': '#2560c9',
    'purple': '#7044c4',
    'rose': '#b8325f',
    'orange': '#b4530f',
    'teal': '#0f7470',
}


def v(name, theme):
    x = VAL[name]
    x = x if isinstance(x, str) else x[theme]
    return v(x[1:-1], theme) if x.startswith('{') else x


def fit(hexv, grounds, target, dark):
    if all(contrast(hexv, g) >= target for g in grounds):
        return hexv
    L, C, H = to_oklch(hexv)
    return solve(H, C, grounds, target + MARGIN, dark_side=dark)


def tones(base, t):
    _, C, H = to_oklch(base)
    surface = v('surface', t)
    grounds = [v('canvas', t), v('nav', t), surface, v('surface-2', t)]
    if t in HC_DARK:
        # Light fills under black labels, the fill also the link color: 7:1 on every ground.
        accent = solve(H, C, grounds + [over(base, 0.16, surface)], 7.6, dark_side=True)
        return {'accent': accent, 'on-accent': v('canvas', t), 'accent-text': accent, 'accent-soft': over(accent, 0.16, surface)}
    if t in HC:
        accent = solve(H, C, ['#ffffff', v('surface-2', t), over(base, 0.08, '#ffffff')], 7.3, dark_side=False)
        soft = over(accent, 0.08, surface)
        return {'accent': accent, 'on-accent': '#ffffff', 'accent-text': accent, 'accent-soft': soft}
    if t not in DARK:
        accent = fit(base, ['#ffffff'], 4.5, False)
        accent = fit(accent, grounds, 3.0, False)
        soft = over(accent, 0.12, surface)
        return {'accent': accent, 'on-accent': '#ffffff', 'accent-text': fit(accent, grounds + [soft], 4.5, False), 'accent-soft': soft}
    accent = solve(H, C, grounds, 3.0 + MARGIN, dark_side=True)
    alpha = 0.24
    soft = over(base, alpha, surface)
    while contrast(v('muted', t), soft) < 4.5 + MARGIN and alpha > 0.05:
        alpha -= 0.02
        soft = over(base, alpha, surface)
    text = solve(H, min(C, 0.15), grounds + [soft], 4.5 + MARGIN, dark_side=True)
    on = '#ffffff' if contrast('#ffffff', accent) >= 4.5 else v('canvas', t)
    return {'accent': accent, 'on-accent': on, 'accent-text': text, 'accent-soft': soft}


out = {name: {t: tones(base, t) for t in ORDER} for name, base in ACCENTS.items()}
with open(os.path.join(HERE, 'accents.json'), 'w') as f:
    json.dump({'note': 'Written by design/accents.py. Each accent people can choose, per theme.', 'accents': out}, f, indent=2)
    f.write('\n')
for name, per in out.items():
    print(name, {t: per[t]['accent'] for t in ORDER})
