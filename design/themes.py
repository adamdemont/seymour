"""The eight Seymour themes. Canvas, surface and ink come from the Seymour prototype's themes
(Paper, Meadow and Forest in full); the rest is filled in and checked by build_tokens.py."""

ORDER = ['midnight', 'daylight', 'paper', 'sepia', 'meadow', 'night', 'forest', 'contrast']
NAMES = {
    'midnight': 'Midnight', 'daylight': 'Daylight', 'paper': 'Paper', 'sepia': 'Sepia',
    'meadow': 'Meadow', 'night': 'Night', 'forest': 'Forest', 'contrast': 'High contrast',
}
LIGHT = ['daylight', 'paper', 'sepia', 'meadow']
DARK = ['midnight', 'night', 'forest']
HC = ['contrast']

ACCENT = '#267937'  # the default accent; any color can be chosen, with a contrast check

T = {
    'midnight': dict(
        canvas='#0c1424', surface='#111c31', surface2='#18243c',
        ink='#d9e2f2', ink2='#b7c3d9', muted='#8d9bb5', faint='#5c6a85',
        rule='#22304b', rulestrong='#55678a',
        hover='rgba(217, 226, 242, 0.06)', scrim='rgba(2, 6, 14, 0.66)',
        danger='#f2837a', warn='#e2b15e', ok='#72c98c',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.7), 0 2px 8px rgba(0, 0, 0, 0.45)',
    ),
    'daylight': dict(
        canvas='#e9ecef', surface='#fbfcfd', surface2='#f1f3f5',
        ink='#1a2029', ink2='#343b46', muted='#59616e', faint='#9aa1ab',
        rule='#dce0e5', rulestrong='#868e9a',
        hover='rgba(26, 32, 41, 0.05)', scrim='rgba(16, 20, 28, 0.45)',
        danger='#a52f22', warn='#865700', ok='#2f6b3c',
        shadow='0 18px 40px -14px rgba(30, 40, 55, 0.3), 0 2px 6px rgba(30, 40, 55, 0.08)',
    ),
    'paper': dict(
        canvas='#f1efe9', surface='#fbfaf7', surface2='#f4f2ec',
        ink='#26241f', ink2='#3d3a33', muted='#65605a', faint='#9a948a',
        rule='#e2ded4', rulestrong='#8f8879',
        hover='rgba(38, 36, 31, 0.05)', scrim='rgba(30, 28, 22, 0.45)',
        danger='#a52f22', warn='#835600', ok='#3c6b34',
        shadow='0 18px 40px -14px rgba(60, 55, 40, 0.28), 0 2px 6px rgba(60, 55, 40, 0.08)',
    ),
    'sepia': dict(
        canvas='#e6dcc8', surface='#f3ecdc', surface2='#ece3d0',
        ink='#3b3024', ink2='#4a3d2e', muted='#62533f', faint='#a39479',
        rule='#d9cdb4', rulestrong='#8b7a5d',
        hover='rgba(59, 48, 36, 0.06)', scrim='rgba(40, 30, 18, 0.45)',
        danger='#962a1e', warn='#764d00', ok='#33602d',
        shadow='0 18px 40px -14px rgba(70, 50, 25, 0.3), 0 2px 6px rgba(70, 50, 25, 0.1)',
    ),
    'meadow': dict(
        canvas='#e4ece4', surface='#f8fbf8', surface2='#eef3ed',
        ink='#1b2a20', ink2='#2f4034', muted='#526457', faint='#8b9b8f',
        rule='#d3e0d4', rulestrong='#7d917f',
        hover='rgba(27, 42, 32, 0.05)', scrim='rgba(20, 35, 25, 0.45)',
        danger='#a52f22', warn='#835600', ok='#2f6b3c',
        shadow='0 18px 40px -14px rgba(25, 50, 32, 0.3), 0 2px 6px rgba(25, 50, 32, 0.08)',
    ),
    'night': dict(
        canvas='#151a21', surface='#1b212a', surface2='#222a35',
        ink='#e3e7ed', ink2='#c4cbd5', muted='#949eab', faint='#636c79',
        rule='#2a323e', rulestrong='#5c6676',
        hover='rgba(227, 231, 237, 0.06)', scrim='rgba(0, 0, 0, 0.62)',
        danger='#ef8074', warn='#deac58', ok='#70c48a',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.68), 0 2px 8px rgba(0, 0, 0, 0.4)',
    ),
    'forest': dict(
        canvas='#121a16', surface='#182220', surface2='#1e2a26',
        ink='#e2ebe4', ink2='#c3d2c8', muted='#8ba396', faint='#67806f',
        rule='#27352f', rulestrong='#566c61',
        hover='rgba(226, 235, 228, 0.06)', scrim='rgba(0, 0, 0, 0.62)',
        danger='#e8776a', warn='#dba44a', ok='#6fc189',
        shadow='0 20px 44px -12px rgba(0, 0, 0, 0.68), 0 2px 8px rgba(0, 0, 0, 0.4)',
    ),
    'contrast': dict(
        canvas='#ffffff', surface='#ffffff', surface2='#efefef',
        ink='#000000', ink2='#000000', muted='#333333', faint='#595959',
        rule='#6b6b6b', rulestrong='#000000',
        hover='rgba(0, 0, 0, 0.08)', scrim='rgba(0, 0, 0, 0.7)',
        danger='#8a1a10', warn='#5c3b00', ok='#1d4d25',
        shadow='0 0 0 1px #000000',
    ),
}

# Feed types, in the Requirements tab's order. `hex` is the color you chose (None = new);
# new colors are given a hue and chroma here, and their tones are solved per theme group.
TYPES = [
    ('blogs', 'Blogs', 'Articles', '#87502c', None),
    ('social', 'Social', 'Posts', None, (350, 0.19)),
    ('forums', 'Forums', 'Discussions', '#e17f0e', None),
    ('images', 'Images', 'Images', None, (182, 0.12)),
    ('books', 'Books', 'Books', None, (292, 0.17)),
    ('podcasts', 'Podcasts', 'Episodes', '#2f9e44', None),
    ('video', 'Video', 'Videos', '#d11515', None),
    ('calendars', 'Calendars', 'Events', '#9f14c2', None),
    ('alerts', 'Alerts', 'Alerts', None, (85, 0.16)),
    ('software', 'Software', 'Releases', '#2448d6', None),
    ('status', 'Status', 'Alerts', None, (250, 0.045)),
    ('papers', 'Papers', 'Papers', None, (222, 0.11)),
    ('collections', 'Collections', 'Objects', None, (62, 0.04)),
    ('recipes', 'Recipes', 'Recipes', None, (120, 0.13)),
]
