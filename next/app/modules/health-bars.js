// Reads a store barcode (UPC or EAN) from a photo on this device. The browser's own reader goes first; where there is none, the bars are measured here. Not a module.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']; const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const runs = (bits) => { const out = []; let n = 1; for (let i = 1; i <= bits.length; i++) if (bits[i] === bits[i - 1]) n++; else { out.push(n); n = 1; } return out; };
// Widths of the four stripes in a digit. The L and R sets share widths; the G set is the same read backward.
const WIDE = L.map(runs); const BACK = WIDE.map((w) => [...w].reverse());
/** The last digit of a barcode is worked out from the others, so a misread shows. */
export const rightCheck = (c) => { if (!/^\d{8}$|^\d{12,14}$/.test(c)) return false; const d = [...c].map(Number); const last = d.pop(); return (10 - (d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === last; };
const digit = (w, sets) => { const all = w.reduce((a, x) => a + x, 0); if (!all) return null; let best = null; for (const [name, set] of sets) for (let n = 0; n < 10; n++) { const off = w.reduce((a, x, i) => a + Math.abs((x * 7) / all - set[n][i]), 0); if (!best || off < best.off) best = { n, name, off }; } return best && best.off < 2.2 ? best : null; };
/** One line of stripes, as widths that start with a dark one. Null when it is not a barcode. */
export function readWidths(w) {
  for (let i = 0; i + 58 < w.length; i += 2) {
    const [a, b, c] = [w[i], w[i + 1], w[i + 2]]; const m = (a + b + c) / 3; if ([a, b, c].some((x) => Math.abs(x - m) > m * 0.6)) continue; const total = w.slice(i, i + 59).reduce((x, y) => x + y, 0); if (Math.abs(total / 95 - m) > m * 0.45) continue; if (i && w[i - 1] < m * 3) continue;
    let p = i + 3; let kinds = ''; let out = ''; let bad = false; for (let k = 0; k < 6 && !bad; k++, p += 4) { const g = digit(w.slice(p, p + 4), [['L', WIDE], ['G', BACK]]); if (g) { out += g.n; kinds += g.name; } else bad = true; } if (bad) continue; p += 5; for (let k = 0; k < 6 && !bad; k++, p += 4) { const g = digit(w.slice(p, p + 4), [['R', WIDE]]); if (g) out += g.n; else bad = true; } const f = FIRST.indexOf(kinds); if (bad || f < 0) continue; const code = `${f}${out}`; if (rightCheck(code)) return f === 0 ? code.slice(1) : code;
  }
  return null;
}
/** gray: brightness of each dot, row by row. Tries lines across and down, both ways. */
export function readGray(gray, w, h) {
  const votes = new Map(); const tryLine = (get, n) => { const v = Array.from({ length: n }, (_, i) => get(i)); const half = Math.max(8, Math.round(n / 24)); let sum = 0; const cum = v.map((x) => (sum += x)); const dark = v.map((x, i) => { const a = Math.max(0, i - half); const b = Math.min(n - 1, i + half); return x < (cum[b] - (a ? cum[a - 1] : 0)) / (b - a + (a ? 1 : 1)) - 4; }); const l = []; let c = 1; let at = dark.indexOf(true); if (at < 0) return; const lead = at; for (let i = at + 1; i <= n; i++) if (i < n && dark[i] === dark[i - 1]) c++; else { l.push(c); c = 1; } if (lead) l.unshift(0, lead); for (const x of [l, [...(l.length % 2 ? l : l.slice(0, -1))].reverse()]) { const code = readWidths(x); if (code) votes.set(code, (votes.get(code) ?? 0) + 1); } };
  for (let k = 1; k < 48; k++) { const y = Math.floor((h * k) / 48); tryLine((i) => gray[y * w + i], w); const x = Math.floor((w * k) / 48); tryLine((i) => gray[i * w + x], h); }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
export async function readBars(file) {
  const im = await createImageBitmap(file).catch(() => { throw new Error('That file is not a photo this device can open.'); });
  try { if (globalThis.BarcodeDetector) { const has = await globalThis.BarcodeDetector.getSupportedFormats(); const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((x) => has.includes(x)); if (want.length) { const hit = (await new globalThis.BarcodeDetector({ formats: want }).detect(im)).map((x) => String(x.rawValue).replace(/\D/g, '')).find((x) => x.length >= 8); if (hit) return hit; } } } catch { /* the reader below tries too */ }
  for (const most of [1000, 1800, 600]) { const k = Math.min(1, most / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; const g = new Float32Array(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; const got = readGray(g, c.width, c.height); if (got) return got; } return null;
}
