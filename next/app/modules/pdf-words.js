// The words inside a PDF, in reading order, read on this device. Not a module. A PDF that is only pictures of pages has none, and says so by giving ''.
import { inflate, objects, raw, text } from './pdf-join.js';

/** What follows a key in an object: a number of another object, or the dictionary or list written there. */
function part(head, key) {
  const m = new RegExp(`/${key}(?![A-Za-z0-9])\\s*`).exec(head); if (!m) return null; const s = head.slice(m.index + m[0].length); const ref = /^(\d+)\s+\d+\s+R/.exec(s); if (ref) return Number(ref[1]); const [a, b] = s.startsWith('<<') ? ['<<', '>>'] : s.startsWith('[') ? ['[', ']'] : []; if (!a) return null;
  let deep = 0; for (let i = 0; i < s.length;) { if (s.startsWith(a, i)) { deep++; i += a.length; } else if (s.startsWith(b, i)) { i += b.length; if (!--deep) return s.slice(0, i); } else i++; } return null;
}
const ascii85 = (s) => { const out = []; let g = []; const push = (n) => { let v = 0; for (let i = 0; i < 5; i++) v = v * 85 + (g[i] ?? 84); for (let i = 0; i < n; i++) out.push(Math.floor(v / 256 ** (3 - i)) & 255); g = []; }; for (const c of s.replace(/^\s*<~/, '').split('~')[0]) { if (c === 'z' && !g.length) out.push(0, 0, 0, 0); else if (c >= '!' && c <= 'u') { g.push(c.charCodeAt(0) - 33); if (g.length === 5) push(4); } } if (g.length > 1) push(g.length - 1); return Uint8Array.from(out); };
async function open(o) { if (!o || o.body === null) return ''; const f = o.head; if (/\/(?:DCT|JPX|CCITTFax|JBIG2|LZW|RunLength)Decode/.test(f)) return ''; let b = /\/ASCII85Decode/.test(f) ? ascii85(o.body) : /\/ASCIIHexDecode/.test(f) ? raw(unhex(o.body)) : raw(o.body); if (/\/FlateDecode/.test(f)) { try { b = await inflate(b); } catch { return ''; /* one damaged part does not lose the rest */ } } return text(b); }
const unhex = (h) => { const d = h.replace(/[^0-9a-f]/gi, ''); let s = ''; for (let i = 0; i < d.length; i += 2) s += String.fromCharCode(parseInt(d.slice(i, i + 2).padEnd(2, '0'), 16)); return s; };
const wide = (h) => { const b = unhex(h); let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b.charCodeAt(i) * 256 + b.charCodeAt(i + 1)); return s; };
/** The table from a font's own codes to letters. */
function letters(t) {
  const map = new Map(); let size = 0; for (const [, a] of t.matchAll(/begincodespacerange\s*<([0-9a-f]+)>/gi)) size = Math.max(size, a.length / 2);
  for (const [, b] of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, a, x] of b.matchAll(/<([0-9a-f\s]+)>\s*<([0-9a-f\s]+)>/gi)) map.set(parseInt(a, 16), wide(x));
  for (const [, b] of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, a, z, x, l] of b.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f\s]+)>|\[([^\]]*)\])/gi)) { const from = parseInt(a, 16); const to = Math.min(parseInt(z, 16), from + 65535); if (l) [...l.matchAll(/<([0-9a-f\s]+)>/gi)].forEach((m, i) => map.set(from + i, wide(m[1]))); else { const w = wide(x); for (let c = from; c <= to; c++) map.set(c, w.slice(0, -1) + String.fromCharCode(w.charCodeAt(w.length - 1) + c - from)); } }
  return { map, size: size || 1 };
}
/** How wide each of a font's codes is, in thousandths of its size: that tells a gap between words from letters set close. */
function widths(h, head) {
  const w = new Map(); let other = 500; const kid = /(\d+)\s+\d+\s+R/.exec(String(head(part(h, 'DescendantFonts'))));
  if (/\/Subtype\s*\/Type0/.test(h) && kid) { const d = head(Number(kid[1])); other = Number(/\/DW\s+(\d+)/.exec(d)?.[1] ?? 1000); const t = head(part(d, 'W')).replace(/^\s*\[|\]\s*$/g, ''); for (const [, a, l, z, x] of t.matchAll(/(\d+)\s*(?:\[([^\]]*)\]|\s(\d+)\s+([\d.]+))/g)) { if (l !== undefined) l.trim().split(/\s+/).forEach((q, i) => w.set(Number(a) + i, Number(q))); else for (let c = Number(a); c <= Math.min(Number(z), Number(a) + 9999); c++) w.set(c, Number(x)); } }
  else { const from = Number(/\/FirstChar\s+(\d+)/.exec(h)?.[1] ?? 0); (head(part(h, 'Widths')).match(/[\d.]+/g) ?? []).forEach((q, i) => w.set(from + i, Number(q))); } return { w, other };
}
const WIN = { 128: '€', 130: '‚', 131: 'ƒ', 132: '„', 133: '…', 134: '†', 135: '‡', 137: '‰', 139: '‹', 145: '‘', 146: '’', 147: '“', 148: '”', 149: '•', 150: '–', 151: '—', 153: '™', 155: '›' };
const plainSay = (s) => [...s].map((c) => WIN[c.charCodeAt(0)] ?? c).join('');
const unquote = (s) => s.slice(1, -1).replace(/\\(\r\n|[\s\S][0-7]{0,2})/g, (_, e) => (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8) & 255) : ({ n: '\n', r: '\r', t: '\t', b: '', f: '' }[e[0]] ?? (/[\r\n]/.test(e[0]) ? '' : e[0])) + e.slice(1)));
const TOKEN = /\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\))*\)|<<|>>|<[0-9a-fA-F\s]*>|\[|\]|\/[^\s/<>[\]()]*|[-+]?\d*\.?\d+|[A-Za-z'"*]+[0-9]?\*?/g;

/** The scanned pages of a PDF that is only pictures: each big JPEG inside, in order. */
export async function picturesInPdf(bytes, most = 10) { const { out } = await objects(bytes); const l = []; for (const [, o] of out) if (o.body !== null && /\/Subtype\s*\/Image/.test(o.head) && /\/Filter\s*\[?\s*\/DCTDecode\s*\]?/.test(o.head) && Number(/\/Width\s+(\d+)/.exec(o.head)?.[1]) > 500 && Number(/\/Height\s+(\d+)/.exec(o.head)?.[1]) > 500 && l.length < most) l.push(new Blob([raw(o.body)], { type: 'image/jpeg' })); return l; }

/** wordsInPdf(bytes): the text of up to `most` pages. Throws what pdf-join throws for a locked or damaged file. */
export async function wordsInPdf(bytes, most = 200) {
  const { out, root } = await objects(bytes); const head = (x) => (typeof x === 'number' ? out.get(x)?.head ?? '' : x ?? ''); const fonts = new Map(); const pages = []; const seen = new Set();
  const walk = (id, res) => { if (seen.has(id) || pages.length >= most) return; seen.add(id); const h = head(id); const r = part(h, 'Resources') ?? res; const kids = part(h, 'Kids'); if (kids !== null) for (const m of head(kids).matchAll(/(\d+)\s+\d+\s+R/g)) walk(Number(m[1]), r); else pages.push({ h, r }); }; walk(part(head(root), 'Pages'), null);
  const fontOf = async (res, name) => { const list = head(part(head(res), 'Font')); const at = part(list, name.replace(/[^\w-]/g, '\\$&')); if (at === null) return null; if (!fonts.has(at)) { const h = head(at); const to = part(h, 'ToUnicode'); const two = /\/Subtype\s*\/Type0/.test(h); fonts.set(at, { ...(to === null ? { map: two ? new Map() : null, size: two ? 2 : 1 } : letters(await open(out.get(to)))), ...widths(h, head) }); } return fonts.get(at); };
  const say = (f, s) => { if (!f?.map) return plainSay(s); let t = ''; for (let i = 0; i < s.length; i += f.size) { let c = 0; for (let k = 0; k < f.size; k++) c = c * 256 + (s.charCodeAt(i + k) || 0); t += f.map.get(c) ?? (f.size === 1 && !f.map.size ? s[i] : ''); } return t; };
  const long = (f, s, size) => { if (!f) return s.length * size / 2; let n = 0; for (let i = 0; i < s.length; i += f.size) { let c = 0; for (let k = 0; k < f.size; k++) c = c * 256 + (s.charCodeAt(i + k) || 0); n += f.w.get(c) ?? f.other; } return (n * size) / 1000; };
  const run = async (src, res, deep) => {
    let t = ''; let st = []; let f = null; let size = 1; let y = null; let x0 = 0; let k0 = 1; let went = 0; const line = () => { if (t && !t.endsWith('\n')) t += '\n'; }; const gap = () => { if (t && !/\s$/.test(t)) t += ' '; }; const str = (x) => (x[0] === '(' ? unquote(x) : unhex(x));
    for (const [k] of src.replace(/\bBI\b[\s\S]*?\bEI\b/g, ' ').matchAll(TOKEN)) {
      if (/^[(<[\]/\d.+-]/.test(k) || k === '>>') { st.push(k); continue; }
      if (k === 'Tf') { f = await fontOf(res, st.at(-2)?.slice(1) ?? ''); size = Math.abs(Number(st.at(-1))) || 1; } else if (k === 'BT') { x0 = 0; k0 = 1; went = 0; } else if (k === 'Td' || k === 'TD') { const dx = Number(st.at(-2)); if (Math.abs(Number(st.at(-1))) > 0.5) line(); else if (dx - went > size * 0.15) gap(); x0 += dx * k0; went = 0; } else if (k === 'Tm') { const n = Number(st.at(-1)); const x = Number(st.at(-2)); if (y !== null && Math.abs(n - y) > 1) line(); else if (y === null || x < x0 - 1 || (x - x0) / k0 - went > size * 0.15) gap(); y = n; x0 = x; k0 = Math.abs(Number(st.at(-6))) || 1; went = 0; } else if (k === 'T*') { line(); went = 0; }
      else if (k === 'Tj' && st.length) { const q = str(st.at(-1)); t += say(f, q); went += long(f, q, size); } else if ((k === "'" || k === '"') && st.length) { line(); t += say(f, str(st.at(-1))); }
      else if (k === 'TJ') { const from = st.lastIndexOf('['); for (const x of st.slice(from + 1, -1)) { if (/^[(<]/.test(x)) { const q = str(x); t += say(f, q); went += long(f, q, size); } else { if (Number(x) < -180) gap(); went -= (Number(x) * size) / 1000; } } } else if (k === 'Do' && deep < 3) { const id = part(head(part(head(res), 'XObject')), (st.at(-1) ?? '').slice(1).replace(/[^\w-]/g, '\\$&')); const o = out.get(id); if (o && /\/Subtype\s*\/Form/.test(o.head)) { line(); t += await run(await open(o), part(o.head, 'Resources') ?? res, deep + 1); line(); } }
      st = [];
    }
    return t;
  };
  const all = []; for (const p of pages) { const c = part(p.h, 'Contents'); const ids = typeof c === 'number' && out.get(c)?.body !== null ? [c] : [...head(c).matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1])); let src = ''; for (const id of ids) src += `${await open(out.get(id))}\n`; all.push((await run(src, p.r, 0)).replace(/[\u0000-\u0008\u000b-\u001f\ufffd]/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()); }
  const words = all.filter(Boolean).join('\n\n'); const good = words.match(/[\p{L}\p{N}\s.,;:'"()$%-]/gu)?.length ?? 0; return good > words.length * 0.8 ? words : '';
}
