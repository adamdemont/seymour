"""Builds every Seymour logo file from code.

The logo is a Nepenthes rajah pitcher plant drawn in clean ink. Run this after changing
the drawing; it rewrites brand/logo, brand/icons and the test site's favicons.

    pip install -r brand/source/requirements.txt
    python3 brand/source/build.py

Keep it a real plant: no face, eyes, lips, teeth, tongue or drool, and no flowerpot
(see brand/README.md).
"""
import io, math, os, random, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.dirname(HERE)
REPO = os.path.dirname(BRAND)
LOGO_DIR = os.path.join(BRAND, 'logo')
ICON_DIR = os.path.join(BRAND, 'icons')
SITE_DIR = os.path.join(REPO, 'spikes')      # the test site; Phase 3 points this at the app
FONT = os.path.join(HERE, 'fonts', 'Fraunces[SOFT,WONK,opsz,wght].ttf')

# ---------------------------------------------------------------- colours
INK = '#171212'
PAPER = '#efe5cf'
NIGHT = '#1c1a17'
C = {'leaf': '#5f9a35', 'leafshade': '#3f6f27', 'lidback': '#6e1220', 'lidunder': '#c4413a', 'gland': '#962029',
     'body': '#b8282f', 'bodyshade': '#8a1c24', 'vein': '#9c2129', 'mottle': '#8f1d26', 'rim': '#e57a35',
     'rimback': '#c45c27', 'throat': '#6e1320'}

# ---------------------------------------------------------------- geometry (a 120-unit box)
RIM = (62, 60, 33, 13.5)            # peristome ellipse: cx, cy, rx, ry
MOUTH = (0.62, 0.5, -1.6)           # opening: x scale, y scale, upward shift (the front band reads wider)
LID = (84, 29, 27, 22, -28)         # cx, cy, rx, ry, rotation
LEAF_D = 'M40 106 C18 102 8 84 12 64 C30 68 42 84 40 106 Z'
LEAF_VEIN = 'M39 103 C30 92 21 79 15 68'
LEAF2_D = 'M76 113 C90 118 107 110 115 97 C99 96 85 102 76 113 Z'     # second leaf: a plant growing from the ground
LEAF2_VEIN = 'M79 112 C91 109 103 103 113 98'
TENDRIL_D = 'M13 65 C3 55 5 40 18 38 C29 37 31 50 22 52 C16 53 15 46 20 45'
BODY_D = 'M36 62 C20 84 27 107 50 115 C56 117 68 117 74 115 C97 107 104 84 88 62 Z'
WINGS = ('M52 76 C49 90 50 103 54 113', 'M72 76 C75 90 74 103 70 113')

def f(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.')

def svg(view, body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}">' + (f'<defs>{defs}</defs>' if defs else '') + body + '</svg>'

def ell(cx, cy, rx, ry, rot=0, **attrs):
    a = ' '.join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items())
    tr = f' transform="rotate({rot} {cx} {cy})"' if rot else ''
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}"{tr} {a}></ellipse>'

def shaded(cid, d, base, shade, dx, dy):
    """A shape filled with `base`, with a crescent of `shade` along one side (flat shading)."""
    clip = f'<clipPath id="{cid}"><path d="{d}"></path></clipPath>'
    body = f'<g clip-path="url(#{cid})"><path d="{d}" fill="{shade}"></path><path d="{d}" fill="{base}" transform="translate({dx} {dy})"></path></g>'
    return clip, body

def peristome_d(wave=0.032, lobes=17, n=204):
    """The pitcher's rim (peristome): a broad ring with a wavy edge."""
    cx, cy, rx, ry = RIM
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        r = 1 + wave * math.sin(lobes * t)
        pts.append(f'{f(cx + rx * r * math.cos(t))} {f(cy + ry * r * math.sin(t))}')
    return 'M' + ' L'.join(pts) + ' Z'

def mouth_geom():
    cx, cy, rx, ry = RIM
    return cx, cy + MOUTH[2], rx * MOUTH[0], ry * MOUTH[1]

def ribs(color, w, n=34, opacity=1):
    cx, cy, rx, ry = RIM
    mx, my, ax, ay = mouth_geom()
    out = []
    for i in range(n):
        t = (i + 0.5) * 2 * math.pi / n
        x0, y0 = mx + ax * 1.04 * math.cos(t), my + ay * 1.06 * math.sin(t)
        x1, y1 = cx + rx * 0.95 * math.cos(t), cy + ry * 0.93 * math.sin(t)
        out.append(f'<path d="M{f(x0)} {f(y0)} L{f(x1)} {f(y1)}" stroke="{color}" stroke-width="{w}" stroke-linecap="round" opacity="{opacity}"></path>')
    return ''.join(out)

def rim_back_band(color):
    """The far half of the rim, in its own shade."""
    mx, my, ax, ay = mouth_geom()
    Rx, Ry, Rrx, Rry = RIM
    inner = [(mx + ax * 1.04 * math.cos(a), my + ay * 1.06 * math.sin(a)) for a in [math.pi + math.pi * k / 40 for k in range(41)]]
    outer = [(Rx + Rrx * 0.96 * math.cos(a), Ry + Rry * 0.94 * math.sin(a)) for a in [2 * math.pi - math.pi * k / 40 for k in range(41)]]
    return f'<path d="M{" L".join(f"{f(x)} {f(y)}" for x, y in inner + outer)} Z" fill="{color}"></path>'

def throat(wall, cid):
    """A dark opening with the inner back wall showing, so it reads as a deep pitcher."""
    mx, my, ax, ay = mouth_geom()
    clip = f'<clipPath id="{cid}">{ell(mx, my, ax, ay)}</clipPath>'
    body = (ell(mx, my, ax, ay, fill=INK) +
            f'<g clip-path="url(#{cid})">{ell(mx, my - ay * 0.95, ax * 0.98, ay * 0.75, fill=wall)}</g>')
    return clip, body

def glands(cid, color, n=34, seed=3, r=(0.45, 0.95)):
    """Nectar glands dotted over the underside of the lid."""
    rnd = random.Random(seed)
    cx, cy, rx, ry, rot = LID
    dots = []
    while len(dots) < n:
        u, v = rnd.uniform(-1, 1), rnd.uniform(-1, 1)
        if u * u + v * v > 0.8: continue
        a = math.radians(rot)
        x = cx - 2 + (u * rx * 0.86) * math.cos(a) - (v * ry * 0.86) * math.sin(a)
        y = cy + 2 + (u * rx * 0.86) * math.sin(a) + (v * ry * 0.86) * math.cos(a)
        dots.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(rnd.uniform(*r))}" fill="{color}"></circle>')
    return f'<g clip-path="url(#{cid})">{"".join(dots)}</g>'

def lid_parts(back, under, cid):
    cx, cy, rx, ry, rot = LID
    clip = f'<clipPath id="{cid}">{ell(cx - 2, cy + 2, rx * 0.88, ry * 0.86, rot)}</clipPath>'
    return clip, ell(cx, cy, rx, ry, rot, fill=back), ell(cx - 2, cy + 2, rx * 0.88, ry * 0.86, rot, fill=under)

# ---------------------------------------------------------------- the mark
def mark(level=0, keyline=None, idp='m'):
    """level 0: full detail (96 px and up), 1: small (40-96 px), 2: tiny (16-32 px).
    keyline: a thin outline colour for dark backgrounds."""
    cx, cy, rx, ry, rot = LID
    mx, my, ax, ay = mouth_geom()
    W = {0: 2.6, 1: 3.6, 2: 5.2}[level]          # the outline gets heavier as the mark shrinks
    defs, o = [], []
    if keyline:
        o.append(silhouette(keyline, {0: 2.2, 1: 2.8, 2: 3.6}[level], level))
    if level < 2:
        o.append(f'<path d="{TENDRIL_D}" fill="none" stroke="{INK}" stroke-width="{W + 2.4}" stroke-linecap="round"></path>')
        o.append(f'<path d="{TENDRIL_D}" fill="none" stroke="{C["leaf"]}" stroke-width="{W - 0.2}" stroke-linecap="round"></path>')
        for k, (d, vein, dx, dy) in enumerate(((LEAF_D, LEAF_VEIN, 4, -3), (LEAF2_D, LEAF2_VEIN, -2, 4))):
            c, b = shaded(f'{idp}l{k}', d, C['leaf'], C['leafshade'], dx, dy); defs.append(c); o.append(b)
            o.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{W}" stroke-linejoin="round"></path>')
            if level == 0:
                o.append(f'<path d="{vein}" fill="none" stroke="{INK}" stroke-width="1.5" stroke-linecap="round"></path>')
    clip, back, under = lid_parts(C['lidback'], C['lidunder'], f'{idp}lid'); defs.append(clip)
    o += [back, under]
    if level == 0:
        o.append(glands(f'{idp}lid', C['gland'], 34, seed=5, r=(0.35, 0.75)))
        o.append(ell(cx - 2, cy + 2, rx * 0.88, ry * 0.86, rot, fill='none', stroke=INK, stroke_width=1.2))
    o.append(ell(cx, cy, rx, ry, rot, fill='none', stroke=INK, stroke_width=W))
    c, b = shaded(f'{idp}b', BODY_D, C['body'], C['bodyshade'], -8, -2); defs.append(c); o.append(b)
    if level == 0:
        # matte surface: faint veins and the plant's own mottling, no highlights
        rnd = random.Random(14)
        tex = ''.join(f'<path d="M{f(62 + u * 30)} 66 C{f(62 + u * 39)} 82 {f(62 + u * 39)} 100 {f(62 + u * 13)} 116" fill="none" stroke="{C["vein"]}" stroke-width="0.9"></path>'
                      for u in (-0.82, -0.6, -0.14, 0.14, 0.6, 0.82))
        for _ in range(22):
            x, y = rnd.uniform(30, 94), rnd.uniform(72, 114)
            tex += ell(x, y, rnd.uniform(0.9, 2.2), rnd.uniform(0.6, 1.3), round(rnd.uniform(-30, 30)), fill=C['mottle'])
        defs.append(f'<clipPath id="{idp}bt"><path d="{BODY_D}"></path></clipPath>')
        o.append(f'<g clip-path="url(#{idp}bt)">{tex}</g>')
    o.append(f'<path d="{BODY_D}" fill="none" stroke="{INK}" stroke-width="{W + 0.2}" stroke-linejoin="round"></path>')
    if level == 0:
        for d in WINGS:
            o.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="1.5" stroke-linecap="round"></path>')
    o.append(f'<path d="{peristome_d(wave=0.032 if level == 0 else 0.02)}" fill="{C["rim"]}"></path>')
    if level < 2:
        o.append(rim_back_band(C['rimback']))
    o.append(f'<path d="{peristome_d(wave=0.032 if level == 0 else 0.02)}" fill="none" stroke="{INK}" stroke-width="{W * 0.85}" stroke-linejoin="round"></path>')
    o.append(ribs(INK, {0: 0.8, 1: 1.3, 2: 2}[level], {0: 36, 1: 16, 2: 8}[level]))
    if level == 0:
        c, b = throat(C['throat'], f'{idp}th'); defs.append(c); o.append(b)
    else:
        o.append(ell(mx, my, ax * 1.04, ay * 1.08, fill=INK))
    o.append(ell(mx, my, ax * 1.03, ay * 1.05, fill='none', stroke=INK, stroke_width={0: 1.5, 1: 2.2, 2: 3}[level]))
    return ''.join(o), ''.join(defs)

def silhouette(color, grow, level):
    cx, cy, rx, ry, rot = LID
    s = f'fill="{color}" stroke="{color}" stroke-width="{grow * 2}" stroke-linejoin="round"'
    parts = [ell(cx, cy, rx, ry, rot, fill=color, stroke=color, stroke_width=grow * 2),
             f'<path d="{BODY_D}" {s}></path>', f'<path d="{peristome_d()}" {s}></path>']
    if level < 2:
        parts = [f'<path d="{TENDRIL_D}" fill="none" stroke="{color}" stroke-width="{5 + grow * 2}" stroke-linecap="round"></path>',
                 f'<path d="{LEAF_D}" {s}></path>', f'<path d="{LEAF2_D}" {s}></path>'] + parts
    return ''.join(parts)

VIEW = (-3, -3, 126, 126)   # room for the keyline

def mark_svg(level=0, keyline=None):
    body, defs = mark(level, keyline)
    return svg(' '.join(map(str, VIEW)), body, defs)

def icon_svg(level=0, bg=PAPER, scale=0.8, round_=0):
    """Square app icon: paper ground, the mark centred inside the platform's safe zone."""
    body, defs = mark(level, idp='i')
    t = f'translate({f(60 - 59 * scale)} {f(60 - 60.5 * scale)}) scale({scale})'   # the drawing's centre is (59, 60.5)
    r = f' rx="{round_}"' if round_ else ''
    return svg('0 0 120 120', f'<rect width="120" height="120"{r} fill="{bg}"></rect><g transform="{t}">{body}</g>', defs)

def mono_svg(fg, bg):
    """One colour: the same drawing as single-weight linework. Shapes are filled with `bg`."""
    cx, cy, rx, ry, rot = LID
    mx, my, ax, ay = mouth_geom()
    w = 2.1
    st = f'stroke="{fg}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
    o = [f'<path d="{TENDRIL_D}" fill="none" {st}></path>',
         f'<path d="{LEAF_D}" fill="{fg}" {st}></path>',
         f'<path d="{LEAF_VEIN}" fill="none" stroke="{bg}" stroke-width="1.3" stroke-linecap="round"></path>',
         ell(cx, cy, rx, ry, rot, fill=bg, stroke=fg, stroke_width=w),
         ell(cx - 2, cy + 2, rx * 0.88, ry * 0.86, rot, fill='none', stroke=fg, stroke_width=1.1)]
    clip, _, _ = lid_parts(bg, bg, 'lnlid')
    o.append(glands('lnlid', fg, 22, seed=4, r=(0.45, 0.75)))
    o.append(f'<path d="{LEAF2_D}" fill="{fg}" stroke="{fg}" stroke-width="2.1" stroke-linejoin="round"></path>'
             f'<path d="{LEAF2_VEIN}" fill="none" stroke="{bg}" stroke-width="1.3" stroke-linecap="round"></path>')
    o.append(f'<path d="{BODY_D}" fill="{bg}" {st}></path>')
    for d in WINGS:
        o.append(f'<path d="{d}" fill="none" stroke="{fg}" stroke-width="1.3" stroke-linecap="round"></path>')
    o.append(f'<path d="M86 72 C93 86 91 100 82 109" fill="none" stroke="{fg}" stroke-width="1.1" stroke-linecap="round"></path>')
    o.append(f'<path d="{peristome_d()}" fill="{bg}" {st}></path>')
    o.append(ribs(fg, 0.9, 30))
    o.append(ell(mx, my, ax * 1.03, ay * 1.05, fill='#171212', stroke=fg, stroke_width=1.4))
    return svg('0 0 120 120', ''.join(o), clip)

# ---------------------------------------------------------------- the name, as outlines
def wordmark(size, x, baseline, color):
    """'Seymour' in Fraunces ExtraBold, shaped with kerning and drawn as one path.
    Returns (svg path element, advance width)."""
    import uharfbuzz as hb
    from fontTools.ttLib import TTFont
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    axes = {'wght': 800, 'opsz': 72, 'SOFT': 0, 'WONK': 0}
    data = open(FONT, 'rb').read()
    face = hb.Face(data)
    font = hb.Font(face)
    font.set_variations(axes)
    buf = hb.Buffer()
    buf.add_str('Seymour')
    buf.guess_segment_properties()
    hb.shape(font, buf, {'kern': True, 'liga': True})
    tt = TTFont(io.BytesIO(data))
    gs = tt.getGlyphSet(location=axes)
    order = tt.getGlyphOrder()
    upm = tt['head'].unitsPerEm
    s = size / upm
    pen = SVGPathPen(gs)
    pen_x = 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = order[info.codepoint]
        gs[name].draw(TransformPen(pen, (s, 0, 0, -s, x + (pen_x + pos.x_offset) * s, baseline - pos.y_offset * s)))
        pen_x += pos.x_advance
    return f'<path d="{pen.getCommands()}" fill="{color}"></path>', pen_x * s

def cap_height(size):
    from fontTools.ttLib import TTFont
    tt = TTFont(FONT)
    return tt['OS/2'].sCapHeight / tt['head'].unitsPerEm * size

def nest(mark_text, x, y, size):
    """Place a mark SVG (its 126-unit view box) at x, y, `size` units wide."""
    inner = mark_text[mark_text.index('>') + 1:-len('</svg>')]
    k = size / VIEW[2]
    return f'<g transform="translate({f(x - VIEW[0] * k)} {f(y - VIEW[1] * k)}) scale({f(k)})">{inner}</g>'

def lockup_horizontal(dark=False):
    m = mark_svg(0, PAPER if dark else None)
    color = PAPER if dark else INK
    H, size, gap = 124, 84, 18
    base = H / 2 + cap_height(size) / 2          # centre the capitals on the mark
    word, width = wordmark(size, H + gap, base, color)
    return svg(f'0 0 {f(H + gap + width + 2)} {H}', nest(m, 0, 0, H) + word)

def lockup_stacked(dark=False):
    m = mark_svg(0, PAPER if dark else None)
    color = PAPER if dark else INK
    M, size, gap = 150, 50, 10
    _, width = wordmark(size, 0, 0, color)
    W = max(M, width)
    word, _ = wordmark(size, (W - width) / 2, M + gap + cap_height(size), color)
    return svg(f'0 0 {f(W)} {f(M + gap + cap_height(size) + size * 0.24)}', nest(m, (W - M) / 2, 0, M) + word)

def wordmark_svg(dark=False):
    size = 84
    word, width = wordmark(size, 0, size * 0.98, PAPER if dark else INK)
    return svg(f'0 0 {f(width)} {f(size * 1.24)}', word)

# ---------------------------------------------------------------- PNG and ICO exports
def rasterize(jobs):
    """jobs: [(svg_text, size, out_path)]. Renders with headless Chromium."""
    import base64
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        for text, size, out in jobs:
            page.set_viewport_size({'width': size, 'height': size})
            src = 'data:image/svg+xml;base64,' + base64.b64encode(text.encode()).decode()
            page.set_content(f'<html><body style="margin:0;background:transparent">'
                             f'<img style="display:block;width:{size}px;height:{size}px" src="{src}"></body></html>')
            page.wait_for_function('document.images[0].complete && document.images[0].naturalWidth > 0')
            page.screenshot(path=out, omit_background=True, clip={'x': 0, 'y': 0, 'width': size, 'height': size})
        browser.close()

def write_ico(pngs, out):
    from PIL import Image
    imgs = [Image.open(p).convert('RGBA') for p in pngs]
    imgs[-1].save(out, format='ICO', sizes=[im.size for im in imgs], append_images=imgs[:-1])

def main():
    for d in (LOGO_DIR, ICON_DIR):
        os.makedirs(d, exist_ok=True)
    logo = {
        'mark.svg': mark_svg(0), 'mark-dark.svg': mark_svg(0, PAPER),
        'mark-small.svg': mark_svg(1), 'mark-small-dark.svg': mark_svg(1, PAPER),
        'mark-tiny.svg': mark_svg(2), 'mark-tiny-dark.svg': mark_svg(2, PAPER),
        'mono-black.svg': mono_svg('#171212', '#ffffff'), 'mono-white.svg': mono_svg('#ffffff', '#171212'),
        'lockup-horizontal.svg': lockup_horizontal(), 'lockup-horizontal-dark.svg': lockup_horizontal(True),
        'lockup-stacked.svg': lockup_stacked(), 'lockup-stacked-dark.svg': lockup_stacked(True),
        'wordmark.svg': wordmark_svg(), 'wordmark-dark.svg': wordmark_svg(True),
    }
    icons = {
        'icon.svg': icon_svg(0, scale=0.8), 'icon-small.svg': icon_svg(1, scale=0.84), 'icon-tiny.svg': icon_svg(2, scale=0.92),
        'icon-maskable.svg': icon_svg(0, scale=0.66), 'favicon.svg': icon_svg(2, scale=0.96, round_=22),
    }
    for name, text in logo.items():
        open(os.path.join(LOGO_DIR, name), 'w').write(text + '\n')
    for name, text in icons.items():
        open(os.path.join(ICON_DIR, name), 'w').write(text + '\n')
    I = lambda n: os.path.join(ICON_DIR, n)
    rasterize([
        (icons['icon.svg'], 1024, I('icon-1024.png')),            # app stores
        (icons['icon.svg'], 512, I('icon-512.png')),
        (icons['icon.svg'], 192, I('icon-192.png')),
        (icons['icon-maskable.svg'], 512, I('icon-maskable-512.png')),   # Android masks to a circle or squircle
        (icons['icon-maskable.svg'], 192, I('icon-maskable-192.png')),
        (icons['icon.svg'], 180, I('apple-touch-icon.png')),      # iPhone home screen; iOS rounds the corners
        (icons['favicon.svg'], 48, I('favicon-48.png')),
        (icons['favicon.svg'], 32, I('favicon-32.png')),
        (icons['favicon.svg'], 16, I('favicon-16.png')),
    ])
    write_ico([I('favicon-16.png'), I('favicon-32.png'), I('favicon-48.png')], I('favicon.ico'))
    for n in ('favicon-16.png', 'favicon-32.png', 'favicon-48.png'):
        os.remove(I(n))
    for n in ('favicon.svg', 'favicon.ico', 'apple-touch-icon.png'):
        shutil.copyfile(I(n), os.path.join(SITE_DIR, n))
    # the icons the site's manifest.webmanifest lists, so it can be installed as an app
    os.makedirs(os.path.join(SITE_DIR, 'icons'), exist_ok=True)
    for n in ('icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'):
        shutil.copyfile(I(n), os.path.join(SITE_DIR, 'icons', n))
    print(f'wrote {len(logo)} logo files, {len(icons)} icon SVGs, PNG icons and favicon.ico; copied the site icons to {os.path.relpath(SITE_DIR, REPO)}/')

if __name__ == '__main__':
    main()
