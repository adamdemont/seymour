// Pictures for the demo library (scripts/screenshots.mjs): a landscape drawn from a word, so
// the same item always has the same picture and nothing is downloaded or borrowed. Sky,
// a sun or moon, and three ridges, in colors picked from the word.

/** A number from a word, the same every time. @param {string} s */
function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** A small seeded random generator. @param {number} seed */
function random(seed) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The picture for a word, as SVG.
 * @param {string} word
 * @param {number} w
 * @param {number} h
 */
export function landscape(word, w, h) {
  const rnd = random(hash(word));
  // Hues that sit well on Midnight's navy: dusk blues, teals, ambers and roses.
  const hue = [205, 220, 190, 30, 345, 260, 170, 15][Math.floor(rnd() * 8)];
  const dusk = rnd() < 0.5;
  const sky = dusk
    ? [`hsl(${(hue + 25) % 360} 45% 62%)`, `hsl(${(hue + 340) % 360} 35% 32%)`]
    : [`hsl(${hue} 40% 74%)`, `hsl(${(hue + 20) % 360} 38% 52%)`];
  const sun = { x: w * (0.2 + rnd() * 0.6), y: h * (0.22 + rnd() * 0.2), r: Math.min(w, h) * (0.06 + rnd() * 0.05) };
  const ridges = [0.55, 0.68, 0.82].map((base, i) => {
    const pts = [];
    const steps = 7 + Math.floor(rnd() * 4);
    for (let s = 0; s <= steps; s++) pts.push(`${((s / steps) * w).toFixed(1)},${(h * (base - 0.12 * rnd() + i * 0.02)).toFixed(1)}`);
    const light = (dusk ? 30 : 40) - i * 9;
    return `<polygon points="0,${h} ${pts.join(' ')} ${w},${h}" fill="hsl(${(hue + 200 + i * 8) % 360} ${22 + i * 4}% ${light}%)"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#s)"/>`
    + `<circle cx="${sun.x.toFixed(1)}" cy="${sun.y.toFixed(1)}" r="${sun.r.toFixed(1)}" fill="hsl(${(hue + 40) % 360} 70% ${dusk ? 82 : 92}%)" opacity="0.85"/>`
    + ridges.join('') + '</svg>';
}
