"""Builds design/tokens.json from themes.py and checks every pair that must stay legible.

    python3 design/build_tokens.py

It prints the accent and feed-type tones it worked out, the colors it had to move to meet a
floor, and exits with an error if any pair still falls short."""
import json
import os
import sys
from colorlib import contrast, over, to_oklch, from_oklch, solve
from themes import ORDER, NAMES, BLURBS, LIGHT, DARK, HC, HC_DARK, ACCENT, T, TYPES, GROUPS, LOOK, FACES, FONTS, UI_FONTS, HEADING_FONTS, READING_FONTS, CORNERS

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tokens.json')
MARGIN = 0.05  # solve a little past each floor, so rounding never lands on the line


# ---------------------------------------------------------------- derived colors
V = {t: dict(T[t]) for t in ORDER}
aH, aC = to_oklch(ACCENT)[2], to_oklch(ACCENT)[1]

def fit(hexv, grounds, target, dark):
    """The color itself when it meets the floor on every ground, else the nearest tone of its hue."""
    if all(contrast(hexv, g) >= target for g in grounds):
        return hexv
    L, C, H = to_oklch(hexv)
    return solve(H, C, grounds, target + MARGIN, dark_side=dark)


ADJUSTED = []


def label_on(fill, need, canvas):
    """White, black or the theme's canvas: the first that reads on a fill."""
    for c in ('#ffffff', canvas, '#000000'):
        if contrast(c, fill) >= need:
            return c
    return None


def fill_tone(hexv, grounds, text, canvas, dark):
    """The theme's accent as chosen when it stands out 3:1 from every ground and a label reads
    on it; else the nearest tone of its hue that does both."""
    if all(contrast(hexv, g) >= 3.0 for g in grounds) and label_on(hexv, text, canvas):
        return hexv
    L, C, H = to_oklch(hexv)
    for step in range(1, 400):
        for l in (L + step * 0.0025, L - step * 0.0025):
            if not 0 < l < 1:
                continue
            h = from_oklch(l, C, H)
            if all(contrast(h, g) >= 3.0 + MARGIN for g in grounds) and label_on(h, text + MARGIN, canvas):
                return h
    raise SystemExit(f'no accent tone for {hexv}')


for t in ORDER:
    v = V[t]
    dark = t in DARK or t in HC_DARK
    hc = t in HC or t in HC_DARK
    text = 7.0 if hc else 4.5
    grounds = [v['canvas'], v['nav'], v['surface'], v['surface2']]
    before = dict(v)
    v['rulestrong'] = fit(v['rulestrong'], grounds, 3.0, dark)
    if t in HC_DARK:
        # A light green fill under black labels; the fill is also the link color, 7:1 on every ground.
        v['accent'] = solve(aH, aC, grounds + [over('#7ee08f', 0.16, v['surface'])], 7.6, dark_side=True)
        v['accentsoft'] = over(v['accent'], 0.16, v['surface'])
        v['accenttext'] = v['accent']
        v['onaccent'] = v['canvas']
    elif hc:
        v['accent'] = solve(aH, aC, ['#ffffff', v['surface2'], over('#005d1e', 0.08, '#ffffff')], 7.3, dark_side=False)
        v['accentsoft'] = over(v['accent'], 0.08, v['surface'])
        v['accenttext'] = v['accent']
        v['onaccent'] = '#ffffff'
    else:
        chosen = v['accent']
        v['accent'] = fill_tone(chosen, grounds, text, v['canvas'], dark)
        v['onaccent'] = label_on(v['accent'], text, v['canvas'])
        alpha = 0.22 if dark else 0.12
        v['accentsoft'] = over(chosen, alpha, v['surface'])
        while contrast(v['muted'], v['accentsoft']) < text + MARGIN and alpha > 0.05:
            alpha -= 0.02
            v['accentsoft'] = over(chosen, alpha, v['surface'])
        v['accenttext'] = fit(v['accent'], grounds + [v['accentsoft'], over('#ffffff' if dark else '#000000', 0.06, v['surface'])], 4.5, dark)
        if v['accent'] != chosen:
            ADJUSTED.append(f'{NAMES[t]}: accent {chosen} -> {v["accent"]}')
    a = 0.10 if hc else 0.16 if dark else 0.12
    for k in ('danger', 'warn', 'ok'):
        soft = over(v[k], a, v['surface'])
        v[k] = fit(v[k], grounds + [soft], text, dark)
        v[k] = fit(v[k], grounds + [over(v[k], a, v['surface'])], text, dark)
        v[k + 'soft'] = over(v[k], a, v['surface'])
    v['ondanger'] = v['canvas'] if dark else '#ffffff'
    for k in ('rulestrong', 'danger', 'warn', 'ok'):
        if before[k] != v[k]:
            ADJUSTED.append(f'{NAMES[t]}: {k} {before[k]} -> {v[k]}')

# Feed-type colors: one tone for the light themes, one for the dark, one for high contrast.
def type_grounds(ts):
    # where a type icon sits: the grounds, a selected row (accent-soft) and a hovered row
    out = set()
    for t in ts:
        v = V[t]
        out |= {v['canvas'], v['nav'], v['surface'], v['surface2'], v['accentsoft'],
                over('#000000' if t not in DARK and t not in HC_DARK else '#ffffff', 0.06, v['surface'])}
    return sorted(out)


GROUP_GROUNDS = {'light': type_grounds(LIGHT), 'dark': type_grounds(DARK), 'hc': type_grounds(HC), 'hcdark': type_grounds(HC_DARK)}
GROUP_TARGET = {'light': 3.0, 'dark': 3.0, 'hc': 4.5, 'hcdark': 4.5}


def group(t):
    return 'hc' if t in HC else 'hcdark' if t in HC_DARK else 'light' if t in LIGHT else 'dark'
TYPE_VALUES, TYPE_NOTES = {}, {}
for key, feed, item, hexv, hc in TYPES:
    vals, kept = {}, []
    for grp, dark in (('light', False), ('dark', True), ('hc', False), ('hcdark', True)):
        target, grounds = GROUP_TARGET[grp], GROUP_GROUNDS[grp]
        if hexv and all(contrast(hexv, g) >= target for g in grounds):
            vals[grp] = hexv
            kept.append(grp)
        else:
            L, C, H = to_oklch(hexv) if hexv else (None, hc[1], hc[0])
            vals[grp] = solve(H, C, grounds, target + MARGIN, dark_side=dark)
    TYPE_VALUES[key] = vals
    TYPE_NOTES[key] = kept

# Group colors, per theme: the color as meant where it reads, else the nearest tone of its hue.
GROUP_VALUES = {}
for t in ORDER:
    v = V[t]
    dark = t in DARK or t in HC_DARK
    hc = t in HC or t in HC_DARK
    text = 7.0 if hc else 4.5
    grounds = [v['canvas'], v['nav'], v['surface'], v['surface2'], v['accentsoft']]
    GROUP_VALUES[t] = {}
    for gid, _, hexv in GROUPS:
        L, C, H = to_oklch(hexv)
        soft = over(hexv, 0.2 if dark else 0.14, v['surface'])
        if hc:
            soft = over(hexv, 0.12, v['surface'])
        mark = fit(hexv, grounds + [soft], GROUP_TARGET[group(t)], dark)
        words = fit(hexv, grounds + [soft], text, dark)
        if contrast(v['ink'], soft) < text:  # a tint too strong to read on: fade it
            for a in (0.1, 0.08, 0.06, 0.04):
                soft = over(hexv, a, v['surface'])
                if contrast(v['ink'], soft) >= text:
                    break
            words = fit(words, [soft], text, dark)
        GROUP_VALUES[t][gid] = {'mark': mark, 'text': words, 'soft': soft}


# ---------------------------------------------------------------- the checks
FAIL = []


def check(t, name, fg, bg, floor, why):
    c = contrast(fg, bg)
    if c < floor:
        FAIL.append(f'{NAMES[t]:14} {name:28} {fg} on {bg}  {c:.2f} < {floor}  ({why})')
    return c


REPORT = {}
for t in ORDER:
    v = V[t]
    hc = t in HC or t in HC_DARK
    text = 7.0 if hc else 4.5
    grounds = {'canvas': v['canvas'], 'nav': v['nav'], 'surface': v['surface'], 'surface-2': v['surface2']}
    hover = over('#000000' if t in LIGHT or t in HC else '#ffffff', 0.06, v['surface'])
    rows = []
    for gid, *_ in GROUPS:
        gv = GROUP_VALUES[t][gid]
        for gn, g in grounds.items():
            rows.append((f'group-{gid}', gn, check(t, f'group-{gid} on {gn}', gv['mark'], g, GROUP_TARGET[group(t)], 'group icon')))
            rows.append((f'group-{gid}-text', gn, check(t, f'group-{gid}-text on {gn}', gv['text'], g, 7.0 if hc else 4.5, 'group name')))
        rows.append((f'group-{gid}-text', 'soft', check(t, f'group-{gid}-text on its soft', gv['text'], gv['soft'], 7.0 if hc else 4.5, 'group name on its tint')))
        rows.append(('ink', f'group-{gid}-soft', check(t, f'ink on group-{gid}-soft', v['ink'], gv['soft'], 7.0 if hc else 4.5, 'text on a group tint')))
    for k in ('ink', 'ink2', 'muted'):
        for gn, g in list(grounds.items()) + [('accent-soft', v['accentsoft']), ('hover', hover)]:
            rows.append((k, gn, check(t, f'{k} on {gn}', v[k], g, text, 'text')))
    for gn, g in list(grounds.items()) + [('accent-soft', v['accentsoft'])]:
        rows.append(('accent-text', gn, check(t, f'accent-text on {gn}', v['accenttext'], g, text, 'link text')))
    rows.append(('on-accent', 'accent', check(t, 'on-accent on accent', v['onaccent'], v['accent'], text, 'button label')))
    for gn, g in grounds.items():
        rows.append(('accent', gn, check(t, f'accent on {gn}', v['accent'], g, 3.0, 'filled control edge')))
        rows.append(('focus', gn, check(t, f'focus on {gn}', v['accenttext'], g, 3.0, 'focus ring')))
        rows.append(('rule-strong', gn, check(t, f'rule-strong on {gn}', v['rulestrong'], g, 3.0, 'control border')))
    rows.append(('focus', 'accent', check(t, 'focus beside accent', v['accenttext'], v['accent'], 1.0, 'ring around a filled button sits on the ground, gap 2px')))
    for k in ('danger', 'warn', 'ok'):
        for gn, g in list(grounds.items()) + [(k + '-soft', v[k + 'soft'])]:
            rows.append((k, gn, check(t, f'{k} on {gn}', v[k], g, text, 'status text')))
        rows.append(('ink', k + '-soft', check(t, f'ink on {k}-soft', v['ink'], v[k + 'soft'], text, 'notice body')))
    rows.append(('on-danger', 'danger', check(t, 'on-danger on danger', v['ondanger'], v['danger'], text, 'danger button label')))
    grp = group(t)
    for key, *_ in TYPES:
        for gn, g in list(grounds.items()) + [('accent-soft', v['accentsoft'])]:
            rows.append((f'type-{key}', gn, check(t, f'type-{key} on {gn}', TYPE_VALUES[key][grp], g, GROUP_TARGET[grp], 'type icon')))
    REPORT[t] = rows

# ---------------------------------------------------------------- tokens.json
def per(k):
    return {t: V[t][k] for t in ORDER}


def tones(key):
    vals = TYPE_VALUES[key]
    return {t: vals[group(t)] for t in ORDER}


color = [
    {'name': 'canvas', 'value': per('canvas'), 'usage': 'The app background behind the panels: the nav rail, the gaps between panels, the reader’s margins.'},
    {'name': 'nav', 'value': per('nav'), 'usage': 'The side panel and the phone’s tab bar. Text, the accent and group colors read on it like on the other grounds.'},
    {'name': 'surface', 'value': per('surface'), 'usage': 'Panels: the sidebar, the item list, the reader, dialogs, menus and notices.'},
    {'name': 'surface-2', 'value': per('surface2'), 'usage': 'Second level inside a panel: table headers, toolbars, input fields, alternating rows, the selected tab of a segmented control.'},
    {'name': 'ink', 'value': per('ink'), 'usage': 'Primary text and icons: item titles, body copy, labels. Reads on canvas, surface, surface-2, accent-soft and a hovered row (4.5:1; 7:1 in High contrast).'},
    {'name': 'ink-2', 'value': per('ink2'), 'usage': 'Secondary text: item summaries, reader captions, read items’ titles. Reads on canvas, surface, surface-2, accent-soft and a hovered row.'},
    {'name': 'muted', 'value': per('muted'), 'usage': 'Metadata: feed names, dates, counts, help text under a setting, placeholders. Reads on canvas, surface, surface-2, accent-soft and a hovered row.'},
    {'name': 'faint', 'value': per('faint'), 'usage': 'Disabled controls and decorative marks only. Never for information: it does not reach 4.5:1.'},
    {'name': 'rule', 'value': per('rule'), 'usage': 'Hairlines between rows and panels. Decorative: never the only edge of a control.'},
    {'name': 'rule-strong', 'value': per('rulestrong'), 'usage': 'The edge of a control: text fields, selects, checkboxes, switches off, secondary buttons. At least 3:1 on canvas, surface and surface-2.'},
    {'name': 'hover', 'value': per('hover'), 'usage': 'Laid over a row or quiet button under the pointer.'},
    {'name': 'scrim', 'value': per('scrim'), 'usage': 'Behind a dialog or the phone sidebar, over the whole app.'},
    {'name': 'accent', 'value': per('accent'), 'usage': 'Fills: the primary button, a switch or checkbox that is on, the unread dot, progress, the current nav item’s marker. Default green #267937; people can choose any accent, and Seymour recomputes accent-text, accent-soft and on-accent to keep these floors. At least 3:1 on canvas, surface and surface-2. High contrast uses a darker green to reach 7:1 under white.'},
    {'name': 'on-accent', 'value': per('onaccent'), 'usage': 'Text and icons on an accent fill (the primary button’s label, a checkmark).'},
    {'name': 'accent-text', 'value': per('accenttext'), 'usage': 'Accent as text: links, the current nav item’s label, selected counts. On canvas, surface, surface-2 and accent-soft. The dark themes lighten it, since #267937 is only 3.2:1 there.'},
    {'name': 'accent-soft', 'value': per('accentsoft'), 'usage': 'The selected row, the current sidebar item, a checked menu option. Text on it stays ink, ink-2 or accent-text.'},
    {'name': 'focus', 'value': '{accent-text}', 'usage': 'The keyboard focus ring: a 2px solid outline, 2px out from the control (3px with Stronger focus outline). At least 3:1 on every ground.'},
    {'name': 'danger', 'value': per('danger'), 'usage': 'Errors and things that delete for good: the Errors log level, Delete for good, a failed feed. As text on canvas, surface, surface-2 and danger-soft; as the danger button’s fill under on-danger. Always with an icon and a word.'},
    {'name': 'danger-soft', 'value': per('dangersoft'), 'usage': 'Background of an error notice or a problem entry. Text on it is ink or danger.'},
    {'name': 'on-danger', 'value': per('ondanger'), 'usage': 'The label on a danger button.'},
    {'name': 'warn', 'value': per('warn'), 'usage': 'Warnings: problems Seymour worked around, storage running low. As text on canvas, surface, surface-2 and warn-soft. Always with an icon and a word.'},
    {'name': 'warn-soft', 'value': per('warnsoft'), 'usage': 'Background of a warning notice or problem entry. Text on it is ink or warn.'},
    {'name': 'ok', 'value': per('ok'), 'usage': 'Things that worked: the Normal log level, a feed found, a sync done. As text on canvas, surface, surface-2 and ok-soft. Always with an icon and a word; the Color-blind friendly setting swaps it for a blue.'},
    {'name': 'ok-soft', 'value': per('oksoft'), 'usage': 'Background of a success notice. Text on it is ink or ok.'},
]
for key, feed, item, hexv, hc in TYPES:
    kept = TYPE_NOTES[key]
    if hexv is None:
        src = 'New in Phase 2.'
    elif set(kept) >= {'light', 'dark'}:
        src = f'Your {hexv.upper()}, unchanged.'
    else:
        where = {'light': 'the light themes', 'dark': 'the dark themes', 'hc': 'High contrast', 'hcdark': 'High contrast dark'}
        keep_txt = ' and '.join(where[k] for k in kept) if kept else None
        src = f'Your {hexv.upper()}' + (f', exact in {keep_txt}' if keep_txt else '') + '; a tone of the same hue elsewhere, where it fell below 3:1.'
    color.append({
        'name': f'type-{key}', 'value': tones(key),
        'usage': f'{feed} feeds and their items ({item}): the type icon, its badge and the color thread. {src} A mark, not text: at least 3:1 on canvas, surface and surface-2 (4.5:1 in High contrast), and always beside its icon and name.',
    })

BRAND = [
    ('brand-ink', '#171212', 'The logo\u2019s linework and the name on light grounds.'),
    ('brand-paper', '#efe5cf', 'The app icon\u2019s background; the name and outline on dark grounds.'),
    ('brand-night', '#1c1a17', 'The dark ground behind the logo in brand pieces.'),
    ('brand-pitcher', '#b8282f', 'The pitcher.'),
    ('brand-rim', '#e57a35', 'The ribbed rim.'),
    ('brand-lid', '#6e1220', 'The back of the lid.'),
    ('brand-leaf', '#5f9a35', 'The leaves and tendril.'),
]
for name, hexv, use in BRAND:
    color.append({'name': name, 'value': hexv, 'usage': use + ' The same in every theme. Brand moments only (the setup welcome, About, the cover, store listings), never interface states or text.'})

for gid, gname, hexv in GROUPS:
    color.append({'name': f'group-{gid}', 'value': {t: GROUP_VALUES[t][gid]['mark'] for t in ORDER},
                  'usage': f'{gname}: its icon and marks (3:1 on every ground; 4.5:1 in high contrast). Meant as {hexv}.'})
    color.append({'name': f'group-{gid}-text', 'value': {t: GROUP_VALUES[t][gid]['text'] for t in ORDER},
                  'usage': f'{gname} as words: the group name, a tab underline label (4.5:1; 7:1 in high contrast).'})
    color.append({'name': f'group-{gid}-soft', 'value': {t: GROUP_VALUES[t][gid]['soft'] for t in ORDER},
                  'usage': f'A tint of {gname}\u2019s color behind its badge or header; ink and the group text read on it.'})

LOOKS = {t: {'ui': LOOK[t][0], 'headings': LOOK[t][1], 'reading': LOOK[t][2], 'corners': LOOK[t][3],
             'headingWeight': LOOK[t][4], 'headingTracking': LOOK[t][5],
             'dark': t in DARK or t in HC_DARK, 'high': t in HC or t in HC_DARK, 'blurb': BLURBS[t]} for t in ORDER}

tokens = {
    'name': 'Seymour', 'version': 2,
    'color': {'themes': [{'id': t, 'name': NAMES[t], **LOOKS[t]} for t in ORDER], 'tokens': color},
    'groups': [{'id': g, 'name': n, 'hex': h} for g, n, h in GROUPS],
    'type': {
        # Chosen November 11 (Atkinson Hyperlegible Next, Literata, Fraunces) and widened December 20
        # so each theme has its own pair. Variable, Latin, served from seymourfeeds.com. All OFL.
        'fonts': [{'id': i, 'family': fam, 'file': f, 'weight': w, 'style': st} for i, fam, f, w, st in FACES],
        'choices': {'ui': UI_FONTS, 'headings': HEADING_FONTS, 'reading': READING_FONTS,
                    'names': {k: v[0] for k, v in FONTS.items()}, 'stacks': {k: v[1] for k, v in FONTS.items()}, 'kinds': {k: v[2] for k, v in FONTS.items()}},
        # The interface's type scale (December 20). Every font size in the app's CSS is one of
        # these steps (scripts/type-scale.test.js); Text size scales them all, Heading scale the
        # top four.
        'scale': [
            {'name': 'text-2xs', 'value': '0.6875rem', 'usage': 'Tab bar labels, tiny counts.'},
            {'name': 'text-xs', 'value': '0.75rem', 'usage': 'Group labels, badges, captions.'},
            {'name': 'text-sm', 'value': '0.8125rem', 'usage': 'Meta lines, dates, help under a field.'},
            {'name': 'text-md', 'value': '0.875rem', 'usage': 'Buttons, tabs, table cells, menu items.'},
            {'name': 'text-base', 'value': '0.9375rem', 'usage': 'Body text and item titles.'},
            {'name': 'text-lg', 'value': '1rem', 'usage': 'Lead text, small card titles.'},
            {'name': 'text-xl', 'value': 'calc(1.125rem * var(--heading-scale, 1))', 'usage': 'Card and section titles.'},
            {'name': 'text-2xl', 'value': 'calc(1.3125rem * var(--heading-scale, 1))', 'usage': 'Sheet and dialog titles.'},
            {'name': 'text-3xl', 'value': 'calc(1.5rem * var(--heading-scale, 1))', 'usage': 'Large numbers, welcome titles.'},
            {'name': 'text-4xl', 'value': 'calc(1.75rem * var(--heading-scale, 1))', 'usage': 'The screen title.'},
        ],
        'families': {
            'ui': FONTS['atkinson'][1],
            'reading': FONTS['literata'][1],
            'display': FONTS['fraunces'][1],
            'mono': 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
            'wordmark': '"Fraunces", Georgia, serif',
        },
        'groups': [
            {'name': 'Headings', 'family': 'display', 'note': 'Fraunces, as in the approved prototype: screen titles, section and sheet titles, the big number on a tile.', 'styles': [
                {'name': 'screen-title', 'fontSize': '22px', 'lineHeight': '28px', 'fontWeight': 600, 'letterSpacing': '-0.005em', 'sample': 'Unread items', 'usage': 'The one title at the top of a screen.'},
                {'name': 'section-title', 'fontSize': '17px', 'lineHeight': '24px', 'fontWeight': 600, 'sample': 'Appearance', 'usage': 'Settings sections, dialog titles, dashboard widget titles.'},
            ]},
            {'name': 'Interface', 'family': 'ui', 'note': 'Atkinson Hyperlegible Next at the default text size, 15, with Tight line spacing. Text size scales every step; Line spacing changes the line heights.', 'styles': [
                {'name': 'item-title', 'fontSize': '15px', 'lineHeight': '21px', 'fontWeight': 500, 'sample': 'Lemmy 0.20 adds private communities', 'usage': 'Item and feed titles in lists. Title weight sets 300, 500 or 700; read items drop to ink-2.'},
                {'name': 'body', 'fontSize': '15px', 'lineHeight': '21px', 'fontWeight': 400, 'sample': 'Checks every 60 minutes, and when you open Seymour.', 'usage': 'Everything else in the interface: summaries, setting labels, menu items, notices.'},
                {'name': 'label', 'fontSize': '14px', 'lineHeight': '20px', 'fontWeight': 500, 'sample': 'Mark all read', 'usage': 'Buttons, tabs, segmented controls, table headers.'},
                {'name': 'meta', 'fontSize': '13px', 'lineHeight': '18px', 'fontWeight': 400, 'sample': 'The Verge · 2 hours ago', 'usage': 'Feed names, dates, counts and help text, in muted.'},
                {'name': 'caption', 'fontSize': '12px', 'lineHeight': '16px', 'fontWeight': 500, 'letterSpacing': '0.01em', 'sample': '1,204', 'usage': 'Unread counts, badges, tooltips. The smallest size Seymour uses.'},
            ]},
            {'name': 'Reading', 'family': 'reading', 'note': 'The reader. Reading font and Reading width are separate settings from the interface’s.', 'styles': [
                {'name': 'reader-title', 'fontSize': '28px', 'lineHeight': '34px', 'fontWeight': 500, 'letterSpacing': '-0.01em', 'sample': 'The pitcher plants of Mount Kinabalu', 'usage': 'An item’s title in the reader.'},
                {'name': 'reader-heading', 'fontSize': '20px', 'lineHeight': '28px', 'fontWeight': 500, 'sample': 'Where they grow', 'usage': 'Headings inside an article.'},
                {'name': 'reader-body', 'fontSize': '17px', 'lineHeight': '25px', 'fontWeight': 400, 'sample': 'Nepenthes rajah grows only on the serpentine soils of two mountains in Sabah, between 1,500 and 2,650 meters.', 'usage': 'Article text, transcripts, recipe steps.'},
                {'name': 'reader-quote', 'fontSize': '17px', 'lineHeight': '25px', 'fontWeight': 400, 'fontStyle': 'italic', 'sample': '“The largest pitcher of any plant.”', 'usage': 'Block quotes in an article.'},
            ]},
            {'name': 'Code', 'family': 'mono', 'styles': [
                {'name': 'code', 'fontSize': '14px', 'lineHeight': '20px', 'fontWeight': 400, 'sample': 'https://seymourfeeds.com/feed.xml', 'usage': 'Code in articles, feed addresses, log details.'},
            ]},
            {'name': 'Wordmark', 'family': 'wordmark', 'note': 'Fraunces is also the logo’s face; the logo itself ships as SVG.', 'styles': [
                {'name': 'wordmark', 'fontSize': '48px', 'lineHeight': '48px', 'fontWeight': 800, 'sample': 'Seymour', 'usage': 'Only where the name stands for the brand and the logo files can’t be used: the setup welcome, the About screen. Prefer wordmark.svg.'},
            ]},
        ],
    },
    'spacing': {'note': 'Compact, the default. A 4px base; Comfortable and Spacious multiply steps 2 to 6 by 1.25 and 1.5.', 'tokens': [
        {'name': 'space-0-5', 'value': '2px', 'usage': 'Between a count and its badge edge; icon nudges.'},
        {'name': 'space-1', 'value': '4px', 'usage': 'Icon to its label; between a title and its meta line.'},
        {'name': 'space-2', 'value': '8px', 'usage': 'Inside controls, between buttons in a row, list row padding.'},
        {'name': 'space-3', 'value': '12px', 'usage': 'Panel padding at the edges, between setting rows.'},
        {'name': 'space-4', 'value': '16px', 'usage': 'Dialog padding, between groups in a panel.'},
        {'name': 'space-6', 'value': '24px', 'usage': 'Between settings sections; the reader’s side margin.'},
        {'name': 'space-8', 'value': '32px', 'usage': 'Above a screen title; empty-state padding.'},
    ]},
    'corners': {k: {'radius-sm': a, 'radius-md': b, 'radius-lg': c} for k, (a, b, c) in CORNERS.items()},
    'radius': {'note': 'Soft, the default; each theme picks a set from corners, and Settings can override it.', 'tokens': [
        {'name': 'radius-sm', 'value': '4px', 'usage': 'Checkboxes, badges, tooltips, the color thread’s ends.'},
        {'name': 'radius-md', 'value': '6px', 'usage': 'Buttons, text fields, selects, menu items, list row highlights.'},
        {'name': 'radius-lg', 'value': '10px', 'usage': 'Dialogs, menus, notices, dashboard widgets, thumbnails.'},
        {'name': 'radius-full', 'value': '9999px', 'usage': 'Switches, the unread dot, unread counts.'},
    ]},
    'shadow': {'note': 'One elevation, for things that float. Panels sit flat, set apart by rule.', 'tokens': [
        {'name': 'shadow-float', 'value': per('shadow'), 'usage': 'Menus, dialogs, notices, tooltips and the mini player. High contrast swaps the shadow for a 1px black edge.'},
    ]},
    'size': {'note': 'Compact sizes at text size 15. Larger click and touch targets raises every control to target-large.', 'tokens': [
        {'name': 'control-height', 'value': '28px', 'usage': 'Buttons, text fields, selects, segmented controls.'},
        {'name': 'row-height', 'value': '32px', 'usage': 'A Table layout row with Thumbnail size Small, a sidebar item, a menu item.'},
        {'name': 'icon-size', 'value': '16px', 'usage': 'Icons in rows, buttons and the sidebar.'},
        {'name': 'icon-size-lg', 'value': '20px', 'usage': 'Icons in the nav rail and empty states.'},
        {'name': 'target-large', 'value': '44px', 'usage': 'The minimum height and width of every control with Larger click and touch targets on, and on touch screens.'},
        {'name': 'rail-width', 'value': '48px', 'usage': 'The nav rail of Dashboard, Items, Feeds, Organize and Logs.'},
        {'name': 'sidebar-width', 'value': '248px', 'usage': 'Sidebar width Normal. Narrow is 208px, Wide 296px.'},
        {'name': 'reading-width', 'value': '760px', 'usage': 'Reading width Wide, the default: the reader’s text column at most.'},
    ]},
}

with open(OUT, 'w') as f:
    json.dump(tokens, f, indent=2, ensure_ascii=False)
    f.write('\n')

print('accent per theme:', {t: (V[t]['accent'], V[t]['accenttext'], V[t]['accentsoft']) for t in ORDER})
print('\ntype tones (light / dark / hc):')
for key, feed, item, hexv, hc in TYPES:
    vals = TYPE_VALUES[key]
    print(f'  {key:12} {str(hexv):9} {vals["light"]} {vals["dark"]} {vals["hc"]} {vals["hcdark"]}  kept={TYPE_NOTES[key]}')
print('\nadjusted to meet floors:', *ADJUSTED, sep='\n  ')
print(f'\n{len(FAIL)} failing pairs')
for x in FAIL:
    print(' ', x)
sys.exit(1 if FAIL else 0)
