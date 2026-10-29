"""Small color helpers: sRGB hex, WCAG contrast, OKLCH, and a lightness solver."""
import math


def hex_to_rgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def rgb_to_hex(rgb):
    return '#' + ''.join(f'{round(max(0, min(1, c)) * 255):02x}' for c in rgb)


def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _unlin(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def luminance(h):
    r, g, b = (_lin(c) for c in hex_to_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def over(fg_hex, alpha, bg_hex):
    """fg at alpha composited over bg."""
    f, b = hex_to_rgb(fg_hex), hex_to_rgb(bg_hex)
    return rgb_to_hex(tuple(alpha * x + (1 - alpha) * y for x, y in zip(f, b)))


def to_oklch(h):
    r, g, b = (_lin(c) for c in hex_to_rgb(h))
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = (math.copysign(abs(x) ** (1 / 3), x) for x in (l, m, s))
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(A, B), math.degrees(math.atan2(B, A)) % 360


def _oklch_rgb(L, C, H):
    A, B = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
    s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return r, g, b


def from_oklch(L, C, H):
    """OKLCH to hex, reducing chroma until it fits sRGB."""
    c = C
    while c > 0:
        r, g, b = _oklch_rgb(L, c, H)
        if all(-1e-4 <= x <= 1 + 1e-4 for x in (r, g, b)):
            break
        c -= 0.002
    r, g, b = _oklch_rgb(L, max(c, 0), H)
    return rgb_to_hex(tuple(_unlin(max(0, min(1, x))) for x in (r, g, b)))


def solve(H, C, grounds, target, dark_side):
    """Scanning from the ground's far side: the darkest passing lightness on dark grounds (dark_side),
    the lightest passing one on light grounds; OKLCH lightness at hue H, chroma C,
    whose color meets `target` contrast against every ground. Keeps colors as vivid as allowed."""
    steps = [i / 1000 for i in range(50, 990)]
    if not dark_side:
        steps = steps[::-1]
    for L in steps:
        h = from_oklch(L, C, H)
        if all(contrast(h, g) >= target for g in grounds):
            return h
    return None
