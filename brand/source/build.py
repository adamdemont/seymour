"""Builds every Seymour logo file from code.

The logo is "Classic": a monocle hanging over a bow tie, joined by its cord. Run this after
changing the drawing; it rewrites brand/logo and brand/icons, then copies the icons to the
app (app/public), the new app (next/app/logo.svg) and the test site (spikes).

    pip install -r brand/source/requirements.txt
    python3 brand/source/build.py
    node scripts/share-image.mjs

Only the monocle, its cord and the bow tie: no face, hat or mustache (see brand/README.md).
"""
import io, os, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.dirname(HERE)
REPO = os.path.dirname(BRAND)
LOGO_DIR = os.path.join(BRAND, 'logo')
ICON_DIR = os.path.join(BRAND, 'icons')
APP_DIR = os.path.join(REPO, 'app', 'public')
NEXT_DIR = os.path.join(REPO, 'next', 'app')
SITE_DIR = os.path.join(REPO, 'spikes')
FONT = os.path.join(HERE, 'fonts', 'Fraunces[SOFT,WONK,opsz,wght].ttf')

# ---------------------------------------------------------------- colors
DEEP = '#0f3d2e'      # the tile, and the name on light backgrounds
LIGHT = '#4db687'     # the cord and the bow tie
WHITE = '#ffffff'     # the monocle, and the name on dark backgrounds

def f(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.')

def svg(view, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}">{body}</svg>'

# ---------------------------------------------------------------- the mark (a 120-unit box)
def mark(rim=WHITE, tie=LIGHT, ground=DEEP):
    """The monocle, its cord and the bow tie. `ground` is the color behind it, which shows
    as the line around the knot."""
    return (f'<path d="M80 50c14 6 19 22 6 35" fill="none" stroke="{tie}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<circle cx="60" cy="40" r="20.5" fill="none" stroke="{rim}" stroke-width="8.5"/>'
            f'<g transform="translate(60 89) scale(0.86)">'
            f'<path d="M-12-4-33-16v32L-12 4ZM12-4 33-16v32L12 4Z" fill="{tie}" stroke="{tie}" stroke-width="6" stroke-linejoin="round"/>'
            f'<rect x="-7" y="-10" width="14" height="20" rx="4" fill="{tie}" stroke="{ground}" stroke-width="7" paint-order="stroke"/></g>')

def tile(round_=27, scale=1):
    """The mark on its deep green square. App stores and phones round the corners themselves."""
    r = f' rx="{round_}"' if round_ else ''
    body = mark() if scale == 1 else f'<g transform="translate({f(60 - 60 * scale)} {f(60 - 60 * scale)}) scale({scale})">{mark()}</g>'
    return f'<rect width="120" height="120"{r} fill="{DEEP}"/>{body}'

def mark_svg():
    return svg('0 0 120 120', tile())

def mark_dark_svg():
    """Without the square, for deep green backgrounds only."""
    return svg('0 0 120 120', mark())

def mono_svg(fg, bg):
    return svg('0 0 120 120', mark(fg, fg, bg))

def icon_svg(round_=0, scale=1):
    return svg('0 0 120 120', tile(round_, scale))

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

def nest(body, x, y, size):
    """Place a drawing from the 120-unit box at x, y, `size` units wide."""
    return f'<g transform="translate({f(x)} {f(y)}) scale({f(size / 120)})">{body}</g>'

def lockup_horizontal(dark=False):
    H, size, gap = 124, 84, 24
    base = H / 2 + cap_height(size) / 2          # center the capitals on the mark
    word, width = wordmark(size, H + gap, base, WHITE if dark else DEEP)
    return svg(f'0 0 {f(H + gap + width + 2)} {H}', nest(tile(), 0, 0, H) + word)

def lockup_stacked(dark=False):
    M, size, gap = 150, 50, 18
    color = WHITE if dark else DEEP
    _, width = wordmark(size, 0, 0, color)
    W = max(M, width)
    word, _ = wordmark(size, (W - width) / 2, M + gap + cap_height(size), color)
    return svg(f'0 0 {f(W)} {f(M + gap + cap_height(size) + size * 0.24)}', nest(tile(), (W - M) / 2, 0, M) + word)

def wordmark_svg(dark=False):
    size = 84
    word, width = wordmark(size, 0, size * 0.98, WHITE if dark else DEEP)
    return svg(f'0 0 {f(width)} {f(size * 1.24)}', word)

# ---------------------------------------------------------------- PNG and ICO exports
def rasterize(jobs):
    """jobs: [(svg_text, size, out_path)]. Drawn by the repository's own Chromium (brand/source/raster.mjs)."""
    import json, subprocess
    subprocess.run(['node', os.path.join(HERE, 'raster.mjs')], check=True, text=True,
                   input=json.dumps([{'svg': t, 'size': n, 'out': o} for t, n, o in jobs]))

def write_ico(pngs, out):
    from PIL import Image
    imgs = [Image.open(p).convert('RGBA') for p in pngs]
    imgs[-1].save(out, format='ICO', sizes=[im.size for im in imgs], append_images=imgs[:-1])

def main():
    for d in (LOGO_DIR, ICON_DIR):
        os.makedirs(d, exist_ok=True)
    logo = {
        'mark.svg': mark_svg(), 'mark-dark.svg': mark_dark_svg(),
        'mono-black.svg': mono_svg('#000000', '#ffffff'), 'mono-white.svg': mono_svg('#ffffff', '#000000'),
        'lockup-horizontal.svg': lockup_horizontal(), 'lockup-horizontal-dark.svg': lockup_horizontal(True),
        'lockup-stacked.svg': lockup_stacked(), 'lockup-stacked-dark.svg': lockup_stacked(True),
        'wordmark.svg': wordmark_svg(), 'wordmark-dark.svg': wordmark_svg(True),
    }
    icons = {
        'icon.svg': icon_svg(), 'icon-maskable.svg': icon_svg(scale=0.82), 'favicon.svg': icon_svg(round_=27),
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
    installed = ('icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png')   # the manifests list these
    for n in ('favicon.svg', 'favicon.ico', 'apple-touch-icon.png'):
        shutil.copyfile(I(n), os.path.join(APP_DIR, n))
        shutil.copyfile(I(n), os.path.join(SITE_DIR, n))
    os.makedirs(os.path.join(SITE_DIR, 'icons'), exist_ok=True)
    for n in installed:
        shutil.copyfile(I(n), os.path.join(APP_DIR, n))
        shutil.copyfile(I(n), os.path.join(SITE_DIR, 'icons', n))
    shutil.copyfile(I('favicon.svg'), os.path.join(NEXT_DIR, 'logo.svg'))
    print(f'wrote {len(logo)} logo files, {len(icons)} icon SVGs, PNG icons and favicon.ico, and copied the icons to both apps')

if __name__ == '__main__':
    main()
