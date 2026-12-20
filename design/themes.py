"""The twelve Seymour themes (rebuilt December 20, 2026, after Adam found them too alike).

Each theme is a whole look, not just a background: its own grounds, text and accent, its own
pair of fonts (interface and headings, plus a reading face), its own corners and its own
heading weight. People can still override any of those in Settings (accent, fonts, corners)
or make their own theme (app/theme-maker.js). build_tokens.py fills in every derived tone
and fails if any pair falls below the WCAG 2.2 AA floors (7:1 text in the high contrast ones).

Ids are stored on devices, so they never change; names can."""

ORDER = ['midnight', 'daylight', 'paper', 'sepia', 'meadow', 'night', 'forest', 'contrast',
         'sky', 'graphite', 'dusk', 'contrast-dark']
NAMES = {
    'midnight': 'Midnight', 'daylight': 'Daylight', 'paper': 'Paper', 'sepia': 'Sepia',
    'meadow': 'Meadow', 'night': 'Night', 'forest': 'Forest', 'contrast': 'High contrast',
    'sky': 'Sky', 'graphite': 'Graphite', 'dusk': 'Dusk', 'contrast-dark': 'High contrast dark',
}
# One line each, shown under the name in the theme switcher.
BLURBS = {
    'daylight': 'Clean and bright, Seymour green',
    'paper': 'Editorial: newsprint, cranberry, sharp edges',
    'sepia': 'Warm parchment and a bookish serif',
    'meadow': 'Soft greens, rounded and friendly',
    'sky': 'Crisp white and blue, modern sans',
    'midnight': 'Deep navy, Seymour green',
    'night': 'Cool slate with an indigo accent',
    'forest': 'Deep green with gold',
    'graphite': 'Neutral dark, orange, a technical grotesk',
    'dusk': 'Plum and rose, round and soft',
    'contrast': 'Black on white, 7:1 text',
    'contrast-dark': 'White on black, 7:1 text',
}
LIGHT = ['daylight', 'paper', 'sepia', 'meadow', 'sky']
DARK = ['midnight', 'night', 'forest', 'graphite', 'dusk']
HC = ['contrast']
HC_DARK = ['contrast-dark']  # 7:1 text like High contrast, on black

ACCENT = '#267937'  # Seymour green: Daylight's and Midnight's accent, and the "Green" choice

# ---------------------------------------------------------------- fonts
# Every face Seymour serves itself (no visit contacts a font service). All SIL OFL 1.1,
# variable, Latin. The first five are the original design system's and are kept offline by
# the service worker; the rest live in fonts/extra/ and are fetched (then cached) only when a
# theme or a setting uses them. `stack` is what a font choice sets.
FACES = [
    # id, family, file, weight range, style
    ('atkinson', 'Atkinson Hyperlegible Next', 'fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', '200 800', 'normal'),
    ('atkinson', 'Atkinson Hyperlegible Next', 'fonts/atkinson-hyperlegible-next-latin-wght-italic.woff2', '200 800', 'italic'),
    ('literata', 'Literata', 'fonts/literata-latin-wght-normal.woff2', '200 900', 'normal'),
    ('literata', 'Literata', 'fonts/literata-latin-wght-italic.woff2', '200 900', 'italic'),
    ('fraunces', 'Fraunces', 'fonts/fraunces-latin-wght-normal.woff2', '100 900', 'normal'),
    ('inter', 'Inter', 'fonts/extra/inter-latin-wght-normal.woff2', '100 900', 'normal'),
    ('inter', 'Inter', 'fonts/extra/inter-latin-wght-italic.woff2', '100 900', 'italic'),
    ('plex', 'IBM Plex Sans', 'fonts/extra/ibm-plex-sans-latin-wght-normal.woff2', '100 700', 'normal'),
    ('dmsans', 'DM Sans', 'fonts/extra/dm-sans-latin-wght-normal.woff2', '100 1000', 'normal'),
    ('lexend', 'Lexend', 'fonts/extra/lexend-latin-wght-normal.woff2', '100 900', 'normal'),
    ('nunito', 'Nunito', 'fonts/extra/nunito-latin-wght-normal.woff2', '200 1000', 'normal'),
    ('grotesk', 'Space Grotesk', 'fonts/extra/space-grotesk-latin-wght-normal.woff2', '300 700', 'normal'),
    ('jetbrains', 'JetBrains Mono', 'fonts/extra/jetbrains-mono-latin-wght-normal.woff2', '100 800', 'normal'),
    ('newsreader', 'Newsreader', 'fonts/extra/newsreader-latin-wght-normal.woff2', '200 800', 'normal'),
    ('newsreader', 'Newsreader', 'fonts/extra/newsreader-latin-wght-italic.woff2', '200 800', 'italic'),
    ('sourceserif', 'Source Serif 4', 'fonts/extra/source-serif-4-latin-wght-normal.woff2', '200 900', 'normal'),
    ('sourceserif', 'Source Serif 4', 'fonts/extra/source-serif-4-latin-wght-italic.woff2', '200 900', 'italic'),
]
SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
SERIF = 'Georgia, "Times New Roman", serif'
MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
# id: (name shown, CSS stack, kind). Kinds sort the choices: sans, serif, mono.
FONTS = {
    'atkinson': ('Atkinson Hyperlegible', f'"Atkinson Hyperlegible Next", {SANS}', 'sans'),
    'inter': ('Inter', f'"Inter", {SANS}', 'sans'),
    'plex': ('IBM Plex Sans', f'"IBM Plex Sans", {SANS}', 'sans'),
    'dmsans': ('DM Sans', f'"DM Sans", {SANS}', 'sans'),
    'lexend': ('Lexend', f'"Lexend", {SANS}', 'sans'),
    'nunito': ('Nunito', f'"Nunito", {SANS}', 'sans'),
    'grotesk': ('Space Grotesk', f'"Space Grotesk", {SANS}', 'sans'),
    'system': ('Your device’s font', SANS, 'sans'),
    'fraunces': ('Fraunces', f'"Fraunces", {SERIF}', 'serif'),
    'literata': ('Literata', f'"Literata", {SERIF}', 'serif'),
    'newsreader': ('Newsreader', f'"Newsreader", {SERIF}', 'serif'),
    'sourceserif': ('Source Serif', f'"Source Serif 4", {SERIF}', 'serif'),
    'mono': ('JetBrains Mono', f'"JetBrains Mono", {MONO}', 'mono'),
}
# Which fonts each choice offers (Settings, the theme maker). Headings add "same as text".
UI_FONTS = ['atkinson', 'inter', 'plex', 'dmsans', 'lexend', 'nunito', 'grotesk', 'system', 'literata', 'sourceserif', 'mono']
HEADING_FONTS = ['fraunces', 'newsreader', 'literata', 'sourceserif', 'grotesk', 'inter', 'plex', 'dmsans', 'lexend', 'nunito', 'atkinson', 'system', 'mono']
READING_FONTS = ['literata', 'newsreader', 'sourceserif', 'fraunces', 'atkinson', 'inter', 'plex', 'lexend', 'system']

# Corners: sm (checkboxes, badges), md (buttons, fields), lg (cards, dialogs).
CORNERS = {
    'square': ('2px', '3px', '4px'),
    'soft': ('4px', '6px', '10px'),
    'rounded': ('6px', '9px', '14px'),
    'round': ('8px', '12px', '20px'),
}

# ---------------------------------------------------------------- the themes
# look: ui font, heading font, reading font, corners, heading weight, heading tracking.
LOOK = {
    'midnight': ('atkinson', 'fraunces', 'literata', 'soft', 600, '-0.005em'),
    'daylight': ('atkinson', 'fraunces', 'literata', 'soft', 600, '-0.005em'),
    'paper': ('plex', 'newsreader', 'newsreader', 'square', 600, '-0.01em'),
    'sepia': ('literata', 'fraunces', 'literata', 'soft', 600, '0em'),
    'meadow': ('nunito', 'nunito', 'literata', 'round', 800, '-0.01em'),
    'sky': ('inter', 'inter', 'sourceserif', 'rounded', 700, '-0.02em'),
    'night': ('dmsans', 'dmsans', 'sourceserif', 'rounded', 700, '-0.015em'),
    'forest': ('atkinson', 'fraunces', 'literata', 'soft', 600, '0em'),
    'graphite': ('grotesk', 'grotesk', 'inter', 'square', 600, '-0.02em'),
    'dusk': ('lexend', 'fraunces', 'literata', 'round', 600, '-0.005em'),
    'contrast': ('atkinson', 'atkinson', 'atkinson', 'square', 800, '0em'),
    'contrast-dark': ('atkinson', 'atkinson', 'atkinson', 'square', 800, '0em'),
}

# canvas: behind the panels; nav: the side panel and phone tab bar; surface: cards, lists,
# dialogs; surface2: table heads, fields, toolbars. accent is the theme's own (any accent
# chosen in Settings replaces it).
T = {
    'midnight': dict(
        canvas='#0b1322', nav='#0e1729', surface='#121c30', surface2='#18243b',
        ink='#dde5f3', ink2='#b9c5da', muted='#8f9db6', faint='#5c6a85',
        rule='#223049', rulestrong='#56688b', accent=ACCENT,
        hover='rgba(221, 229, 243, 0.06)', scrim='rgba(2, 6, 14, 0.66)',
        danger='#f2837a', warn='#e2b15e', ok='#72c98c',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.7), 0 2px 8px rgba(0, 0, 0, 0.45)',
    ),
    'daylight': dict(
        canvas='#eef1f4', nav='#f8f9fb', surface='#ffffff', surface2='#f3f5f8',
        ink='#151a21', ink2='#2f3742', muted='#56606d', faint='#9aa1ab',
        rule='#e0e4ea', rulestrong='#858d99', accent=ACCENT,
        hover='rgba(21, 26, 33, 0.05)', scrim='rgba(16, 20, 28, 0.45)',
        danger='#a52f22', warn='#865700', ok='#2f6b3c',
        shadow='0 16px 36px -14px rgba(30, 40, 55, 0.28), 0 2px 6px rgba(30, 40, 55, 0.07)',
    ),
    'paper': dict(
        canvas='#f7f4ed', nav='#f7f4ed', surface='#fffdf9', surface2='#f2eee5',
        ink='#1b1915', ink2='#34302a', muted='#5f5950', faint='#a59e92',
        rule='#e4dfd4', rulestrong='#8a8376', accent='#a3242c',
        hover='rgba(27, 25, 21, 0.045)', scrim='rgba(30, 28, 22, 0.45)',
        danger='#a3242c', warn='#7d5200', ok='#2f6438',
        shadow='0 1px 0 rgba(27, 25, 21, 0.08), 0 10px 28px -16px rgba(60, 50, 30, 0.35)',
    ),
    'sepia': dict(
        canvas='#e9ddc4', nav='#e3d5b8', surface='#f6eedb', surface2='#eee4cd',
        ink='#3a2d1f', ink2='#4a3b2a', muted='#63523d', faint='#a39479',
        rule='#dacdb2', rulestrong='#8b7a5d', accent='#9a4718',
        hover='rgba(58, 45, 31, 0.06)', scrim='rgba(40, 30, 18, 0.45)',
        danger='#962a1e', warn='#704a00', ok='#33602d',
        shadow='0 18px 40px -14px rgba(70, 50, 25, 0.32), 0 2px 6px rgba(70, 50, 25, 0.1)',
    ),
    'meadow': dict(
        canvas='#e3eee0', nav='#d9e8d4', surface='#fbfdf9', surface2='#eef5eb',
        ink='#17271b', ink2='#2d3f32', muted='#4c6151', faint='#8b9b8f',
        rule='#d3e2d2', rulestrong='#7a907d', accent='#2f7a2a',
        hover='rgba(23, 39, 27, 0.05)', scrim='rgba(20, 35, 25, 0.45)',
        danger='#a52f22', warn='#7d5300', ok='#2b6a30',
        shadow='0 14px 34px -14px rgba(25, 60, 32, 0.3), 0 2px 6px rgba(25, 60, 32, 0.08)',
    ),
    'sky': dict(
        canvas='#eaf1fa', nav='#dfeaf7', surface='#ffffff', surface2='#f2f7fd',
        ink='#0e1c30', ink2='#26374d', muted='#475a72', faint='#8d9eb2',
        rule='#d8e3f0', rulestrong='#7487a0', accent='#1d5fd1',
        hover='rgba(14, 28, 48, 0.05)', scrim='rgba(12, 22, 34, 0.45)',
        danger='#b02a1f', warn='#805400', ok='#22693a',
        shadow='0 16px 36px -14px rgba(20, 50, 100, 0.28), 0 2px 6px rgba(20, 50, 100, 0.08)',
    ),
    'night': dict(
        canvas='#15171c', nav='#121419', surface='#1c1f26', surface2='#242832',
        ink='#e7e9ef', ink2='#c6cad5', muted='#99a0ae', faint='#626977',
        rule='#2b2f39', rulestrong='#5f6676', accent='#8b93ff',
        hover='rgba(231, 233, 239, 0.06)', scrim='rgba(0, 0, 0, 0.62)',
        danger='#f08277', warn='#e0ae5a', ok='#6fc48b',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.68), 0 2px 8px rgba(0, 0, 0, 0.4)',
    ),
    'forest': dict(
        canvas='#0f1813', nav='#0c140f', surface='#15211b', surface2='#1c2a23',
        ink='#e1ece4', ink2='#c2d3c7', muted='#8da597', faint='#66806f',
        rule='#26362e', rulestrong='#577063', accent='#d7a542',
        hover='rgba(225, 236, 228, 0.06)', scrim='rgba(0, 0, 0, 0.62)',
        danger='#ec7d70', warn='#dcae55', ok='#79c993',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.68), 0 2px 8px rgba(0, 0, 0, 0.4)',
    ),
    'graphite': dict(
        canvas='#0e0e10', nav='#121214', surface='#18181b', surface2='#202024',
        ink='#ededee', ink2='#c8c8cc', muted='#9e9ea6', faint='#66666d',
        rule='#2a2a2f', rulestrong='#6c6c74', accent='#ff7a1f',
        hover='rgba(237, 237, 238, 0.06)', scrim='rgba(0, 0, 0, 0.66)',
        danger='#ff7f73', warn='#f0b44f', ok='#6fd08e',
        shadow='0 0 0 1px rgba(255, 255, 255, 0.06), 0 18px 40px -12px rgba(0, 0, 0, 0.8)',
    ),
    'dusk': dict(
        canvas='#1a1322', nav='#160f1d', surface='#22192d', surface2='#2b2138',
        ink='#f1e7f6', ink2='#d3c5de', muted='#aa99b8', faint='#716283',
        rule='#352a42', rulestrong='#736487', accent='#f077a8',
        hover='rgba(241, 231, 246, 0.06)', scrim='rgba(6, 2, 10, 0.66)',
        danger='#ff8a80', warn='#e8b763', ok='#7fd09a',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.72), 0 2px 8px rgba(0, 0, 0, 0.45)',
    ),
    'contrast': dict(
        canvas='#ffffff', nav='#ffffff', surface='#ffffff', surface2='#efefef',
        ink='#000000', ink2='#000000', muted='#333333', faint='#595959',
        rule='#6b6b6b', rulestrong='#000000', accent=ACCENT,
        hover='rgba(0, 0, 0, 0.08)', scrim='rgba(0, 0, 0, 0.7)',
        danger='#8a1a10', warn='#5c3b00', ok='#1d4d25',
        shadow='0 0 0 2px #000000',
    ),
    'contrast-dark': dict(
        canvas='#000000', nav='#000000', surface='#000000', surface2='#1a1a1a',
        ink='#ffffff', ink2='#ffffff', muted='#d9d9d9', faint='#a6a6a6',
        rule='#8c8c8c', rulestrong='#ffffff', accent=ACCENT,
        hover='rgba(255, 255, 255, 0.12)', scrim='rgba(0, 0, 0, 0.8)',
        danger='#ff9d91', warn='#ffd27a', ok='#8fe3a2',
        shadow='0 0 0 2px #ffffff',
    ),
}

# Feed types, in the Requirements tab's order. `hex` is the color you chose (None = new);
# new colors are given a hue and chroma here, and their tones are solved per theme group.
TYPES = [
    ('blogs', 'Blogs', 'Articles', '#87502c', None),
    ('social', 'Social', 'Posts', None, (350, 0.19)),
    ('forums', 'Forums', 'Discussions', '#e17f0e', None),
    ('podcasts', 'Podcasts', 'Episodes', '#2f9e44', None),
    ('video', 'Video', 'Videos', '#d11515', None),
    ('calendars', 'Calendars', 'Events', '#9f14c2', None),
]

# The module groups' colors (Adam, December 20: "green for Finances, a different green for
# Nature, light blue for Health..."). The hex is the color as meant; each theme gets the
# nearest tone of its hue that reads there: --group-<id> for icons and marks (3:1),
# --group-<id>-text for words (4.5:1) and --group-<id>-soft, a tint of the color as meant.
GROUPS = [
    ('core', 'Core', '#64748b'),            # slate: the everyday basics, neutral
    ('business', 'Business', '#0e7490'),    # corporate deep cyan
    ('career', 'Career', '#b45309'),        # amber: work and ambition
    ('education', 'Education', '#ca8a04'),  # school-bus gold
    ('entertainment', 'Entertainment', '#9333ea'),  # purple: screens and stages
    ('family', 'Family', '#ea580c'),        # warm coral-orange: home and hearth
    ('finances', 'Finances', '#15803d'),    # money green
    ('food', 'Food', '#dc2626'),            # tomato red
    ('government', 'Government', '#1e3a8a'),  # civic navy
    ('health', 'Health', '#38bdf8'),        # light (medical) blue
    ('hobbies', 'Hobbies', '#c026d3'),      # magenta: play
    ('home', 'Home', '#a16207'),            # warm wood brown
    ('legal', 'Legal', '#78350f'),          # deep leather brown
    ('local', 'Local', '#0d9488'),          # teal: places, maps
    ('nature', 'Nature', '#65a30d'),        # leaf yellow-green, unlike Finances' money green
    ('personal', 'Productivity', '#7c3aed'),  # focused violet
    ('safety', 'Safety', '#b91c1c'),        # alert red
    ('social', 'Social', '#db2777'),        # pink
    ('technology', 'Technology', '#2563eb'),  # electric blue
]
