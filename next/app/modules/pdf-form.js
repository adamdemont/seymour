// Reads the boxes of a fillable PDF and writes answers into them, on this device. Not a module. The pages themselves are copied as they are.
import { code, widthOf } from '../core/docfile.js';
import { CantJoin, inflate, objects, outside, raw } from './pdf-join.js';

/* ---------- PDF values: a name is { n }, a string { s }, a link { r }, a dictionary a Map, a list an array ---------- */
const WS = /[\s\0]/; const STOP = /[\s\0()<>[\]{}/%]/;
export function parse(t) {
  let i = 0; const skip = () => { while (i < t.length) { if (WS.test(t[i])) i++; else if (t[i] === '%') { while (i < t.length && !/[\r\n]/.test(t[i])) i++; } else break; } };
  const word = () => { const a = i; while (i < t.length && !STOP.test(t[i])) i++; return t.slice(a, i); };
  const one = () => {
    skip(); const c = t[i];
    if (c === '<' && t[i + 1] === '<') { i += 2; const m = new Map(); for (;;) { skip(); if (i >= t.length) return m; if (t[i] === '>') { i += 2; return m; } if (t[i] !== '/') { i++; continue; } i++; const k = word(); m.set(k, one()); } }
    if (c === '[') { i++; const l = []; for (;;) { skip(); if (i >= t.length) return l; if (t[i] === ']') { i++; return l; } const at = i; l.push(one()); if (i === at) i++; } }
    if (c === '/') { i++; return { n: word() }; }
    if (c === '<') { const z = t.indexOf('>', i); const h = t.slice(i + 1, z < 0 ? t.length : z).replace(/[^0-9a-f]/gi, ''); i = z < 0 ? t.length : z + 1; let s = ''; for (let j = 0; j < h.length; j += 2) s += String.fromCharCode(parseInt(h.slice(j, j + 2).padEnd(2, '0'), 16)); return { s }; }
    if (c === '(') { let deep = 0; let s = ''; for (; i < t.length; i++) { const q = t[i]; if (q === '\\') { const o = /^[0-7]{1,3}/.exec(t.slice(i + 1, i + 4)); if (o) { s += String.fromCharCode(parseInt(o[0], 8) & 255); i += o[0].length; } else { i++; if (t[i] === '\r' && t[i + 1] === '\n') i++; else if (!/[\r\n]/.test(t[i])) s += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[t[i]] ?? t[i]; } } else if (q === '(') { if (deep++) s += q; } else if (q === ')') { if (!--deep) { i++; break; } s += q; } else s += q; } return { s }; }
    const link = /^(\d+)\s+\d+\s+R(?![A-Za-z0-9])/.exec(t.slice(i, i + 40)); if (link) { i += link[0].length; return { r: Number(link[1]) }; }
    const w = word(); return w === 'true' ? true : w === 'false' ? false : w === '' || w === 'null' ? null : Number.isFinite(Number(w)) ? Number(w) : w;
  }; return one();
}
const hex = (s) => `<${[...s].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}>`;
export const write = (v) => (v === null || v === undefined ? 'null' : v instanceof Map ? `<<${[...v].map(([k, x]) => `/${k} ${write(x)}`).join('')}>>` : Array.isArray(v) ? `[${v.map(write).join(' ')}]` : typeof v === 'object' ? ('r' in v ? `${v.r} 0 R` : 'n' in v ? `/${v.n}` : hex(v.s)) : String(v));
/** A PDF string as words, and back. */
const says = (v) => { const s = v?.s; if (s === undefined) return ''; if (s.startsWith('\xFE\xFF')) { let o = ''; for (let i = 2; i + 1 < s.length; i += 2) o += String.fromCharCode(s.charCodeAt(i) * 256 + s.charCodeAt(i + 1)); return o; } if (s.startsWith('\xEF\xBB\xBF')) return new TextDecoder().decode(raw(s.slice(3))); return s; };
const str = (t) => ({ s: /^[\x20-\x7e\r\n]*$/.test(t) ? t : `\xFE\xFF${t.split('').map((c) => String.fromCharCode(c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255)).join('')}` });
/** A name's #20 as the letter it stands for, to read. The name itself is kept as it was. */
const plain = (n) => n.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

/* ---------- Reading the form ---------- */
const READ = 1; const MANY = 1 << 12; const SECRET = 1 << 13; const PUSH = 1 << 16; const PICKS = 1 << 21; const COMB = 1 << 24;
const DOWN = ['FT', 'Ff', 'DA', 'V', 'MaxLen', 'Opt', 'Q'];
const wordy = (t) => { const s = t.replace(/\[\d+\]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim(); return /[a-z]{3}/i.test(s) && !/^(?:f|c|p|text|check ?box|field|box|radio ?button|button|group|combo ?box|dropdown|list ?box|undefined|form|untitled|topmost ?subform|page|signature)? ?\d*(?: \d+)*$/i.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
/** The names a form keeps only in its second copy (XFA), as the tax forms do: { 'Page1[0].f1_01[0]': 'Last name' }. */
export function spoken(xml) {
  const names = new Map(); const stack = [{ path: '', n: {} }]; const open = []; let words = null; const tidy = (t) => t.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, d) => String.fromCodePoint(Math.min(parseInt(d, x ? 16 : 10) || 32, 0x10FFFF))).replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e]).replace(/\s+/g, ' ').trim();
  for (const m of xml.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:[^<>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g)) {
    if (m[4] !== undefined) { if (words) words.t += m[4]; continue; } if (!m[2]) continue; const tag = m[2]; const shut = m[1] === '/'; const alone = m[3].endsWith('/');
    if (['subform', 'exclGroup', 'field', 'draw'].includes(tag)) {
      if (shut) { const at = open.pop(); if (!at) continue; if (at.named) stack.pop(); if (at.path && !names.has(at.path)) { const said = tidy(at.speak || at.toolTip || at.caption || ''); if (said) names.set(at.path, said); } continue; }
      const up = stack.at(-1); const name = /(?:^|\s)name\s*=\s*["']([^"']+)["']/.exec(m[3])?.[1]; let path = ''; if (name) { const i = up.n[name] ?? 0; up.n[name] = i + 1; path = `${up.path && `${up.path}.`}${name}[${i}]`; }
      if (!alone) { open.push({ path: tag === 'draw' ? '' : path, named: !!name }); if (name) stack.push({ path, n: {} }); } continue;
    }
    if (['speak', 'toolTip', 'caption'].includes(tag) && open.length) { if (shut) { if (words?.tag === tag) { open.at(-1)[tag] ??= words.t; words = null; } } else if (!alone && !words) words = { tag, t: '' }; }
  }
  return names;
}
/** A spoken name without its page, and only its last part when it is long: the part that says which box it is comes last. */
const brief = (t) => { const s = t.replace(/^Page \d+\.\s*/i, '').replace(/^[\s,.;:]+/, '').replace(/[\s.]+$/, ''); if (s.length <= 200) return s; const l = s.split(/(?<=\.)\s+/); let o = l.pop(); while (l.length && o.length + l.at(-1).length < 200) o = `${l.pop()} ${o}`; return o.slice(0, 300); };
/** open(bytes) gives { fields, signed, sums, ... } for fill(). Throws CantJoin, in plain words, for a file it can't use. */
export async function openForm(bytes) {
  const { out, root } = await objects(bytes); const seen = new Map(); const obj = (id) => { if (!seen.has(id)) seen.set(id, out.has(id) ? parse(out.get(id).head) : null); return seen.get(id); }; const get = (v) => { let n = 0; while (v && typeof v === 'object' && 'r' in v && n++ < 20) v = obj(v.r); return v; }; const at = (m, k) => (m instanceof Map ? get(m.get(k)) : undefined);
  const cat = obj(root); if (!(cat instanceof Map)) throw new CantJoin('is damaged.'); const form = at(cat, 'AcroForm'); const pages = []; const been = new Set();
  const turn = (ref, box) => { if (!ref?.r || been.has(ref.r)) return; been.add(ref.r); const p = obj(ref.r); const b = at(p, 'MediaBox') ?? box; if (Array.isArray(at(p, 'Kids'))) for (const k of at(p, 'Kids')) turn(k, b); else pages.push(ref.r); }; turn(cat.get('Pages'));
  const pageOf = new Map(); pages.forEach((id, i) => { for (const a of at(obj(id), 'Annots') ?? []) if (a?.r) pageOf.set(a.r, i + 1); });
  const fields = []; let signed = false; let signs = 0; const walk = (ref, up, path, tip) => {
    if (!ref?.r || been.has(ref.r)) return; been.add(ref.r); const d = obj(ref.r); if (!(d instanceof Map)) return; const has = { ...up }; for (const k of DOWN) if (d.has(k)) has[k] = at(d, k); const own = says(at(d, 'T')); const name = own ? [path, own].filter(Boolean).join('.') : path; const said = says(at(d, 'TU')) || tip;
    const kids = (at(d, 'Kids') ?? []).filter((k) => k?.r); if (kids.some((k) => at(obj(k.r), 'T') !== undefined)) { for (const k of kids) walk(k, has, name, ''); return; }
    const type = has.FT?.n; const f = Number(has.Ff) || 0; if (type === 'Sig') { signs++; if (has.V) signed = true; return; } if (!['Tx', 'Btn', 'Ch'].includes(type) || f & READ || (type === 'Btn' && f & PUSH) || (type === 'Tx' && f & SECRET)) return;
    const widgets = (kids.length ? kids.map((k) => k.r) : [ref.r]).map((id) => { const w = obj(id); const r = (at(w, 'Rect') ?? [0, 0, 0, 0]).map((x) => Number(get(x)) || 0); const on = [...(at(at(w, 'AP'), 'N')?.keys?.() ?? [])].find((k) => k !== 'Off'); return { id, page: pageOf.get(id) ?? pages.indexOf(w.get('P')?.r) + 1, x: Math.min(r[0], r[2]), y: Math.max(r[1], r[3]), w: Math.abs(r[2] - r[0]), h: Math.abs(r[3] - r[1]), on, tip: says(at(w, 'TU')) }; }).filter((w) => w.page && !(Number(at(obj(w.id), 'F')) & 2)); if (!widgets.length) return;
    const first = widgets[0]; const one = { id: ref.r, name, label: (said || wordy(own)).replace(/\s+/g, ' ').trim().slice(0, 300), page: first.page, x: first.x, y: first.y, widgets, da: says(has.DA), align: Number(has.Q) || 0 };
    if (type === 'Tx') fields.push({ ...one, kind: f & MANY ? 'long' : 'text', max: Number(has.MaxLen) || null, comb: !!(f & COMB && has.MaxLen), value: says(has.V).replace(/\r\n?/g, '\n') });
    else if (type === 'Ch') { const l = (Array.isArray(has.Opt) ? has.Opt : []).map(get).map((o) => (Array.isArray(o) ? { value: says(get(o[0])), label: says(get(o[1])) } : { value: says(o), label: says(o) })); if (!(f & PICKS && Array.isArray(has.V))) fields.push({ ...one, kind: 'choice', options: l, value: says(Array.isArray(has.V) ? get(has.V[0]) : has.V) }); }
    else { const ons = [...new Set(widgets.map((w) => w.on ?? 'Yes'))]; const v = has.V?.n; if (ons.length === 1) fields.push({ ...one, kind: 'check', value: v === ons[0] ? ons[0] : '', on: ons[0] }); else fields.push({ ...one, kind: 'radio', options: ons.map((o, i) => { const w = widgets.find((x) => (x.on ?? 'Yes') === o); const given = says(get(Array.isArray(has.Opt) ? has.Opt[/^\d+$/.test(o) ? Number(o) : i] : null)); return { value: o, label: w.tip || given || (wordy(plain(o)) || (/^\d+$/.test(o) ? `Choice ${i + 1}` : plain(o))) }; }), value: ons.includes(v) ? v : '' }); }
  };
  for (const ref of at(form, 'Fields') ?? []) walk(ref, { DA: at(form, 'DA'), Q: at(form, 'Q') }, '', '');
  if (fields.some((f) => !f.label)) { try { const x = at(form, 'XFA'); const i = Array.isArray(x) ? x.findIndex((v) => says(get(v)) === 'template') + 1 : 0; const ref = Array.isArray(x) ? i && x[i] : form.get('XFA'); const o = ref?.r && out.get(ref.r); if (o?.body) { const b = raw(o.body); const names = spoken(new TextDecoder().decode(/FlateDecode/.test(o.head) ? await inflate(b) : b)); for (const f of fields) if (!f.label && names.has(f.name)) { f.label = brief(names.get(f.name)); f.spoken = !!f.label; } } } catch (e) { console.warn('The names in this form could not be read.', e.message); } }
  fields.sort((a, b) => a.page - b.page || (Math.abs(a.y - b.y) > 6 ? b.y - a.y : a.x - b.x)); const n = {}; for (const f of fields) { n[f.page] = (n[f.page] ?? 0) + 1; if (!f.label) { f.label = `Box ${n[f.page]} on page ${f.page}`; f.unnamed = true; } }
  return { out, root, obj, get, fields, signed, signs, pages: pages.length, sums: (at(form, 'CO') ?? []).length > 0, changing: !fields.length && !!form?.has?.('XFA') };
}

/* ---------- Writing the answers ---------- */
const num = (x) => String(Math.round(x * 100) / 100);
/** One line of letters as Helvetica can print it, or null when a letter is outside it. */
const show = (t) => { const c = [...t].map(code); return c.includes(null) ? null : hex(String.fromCharCode(...c)); };
const wrap = (t, size, room) => t.split('\n').flatMap((p) => { const l = []; let line = ''; for (const w of p.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && widthOf(next, size) > room) { l.push(line); line = w; } else line = next; } return [...l, line]; });
/** How an answer looks in its box: the drawing commands, or null when this can't draw it and the reader must. */
function looks(f, w, t, mk) {
  if (Number(mk?.get?.('R')) % 360) return null; const want = Number(/([\d.]+)\s+Tf/.exec(f.da)?.[1]) || 0; const ink = /(?:[\d.]+\s+){1,4}(?:g|rg|k)(?![A-Za-z])/.exec(f.da)?.[0] ?? '0 g'; const room = Math.max(1, w.w - 4); const say = []; const line = (s, x, y, size) => { const h = show(s); if (h === null) return false; say.push(`BT /Helv ${num(size)} Tf 1 0 0 1 ${num(x)} ${num(y)} Tm ${h} Tj ET`); return true; };
  const start = (s, size) => 2 + Math.max(0, room - widthOf(s, size)) * (f.align / 2);
  if (f.kind === 'long') { let size = want || 11; let l = wrap(t, size, room); while (size > 5 && (l.length * size * 1.15 > w.h - 4 || l.some((s) => widthOf(s, size) > room))) { size -= 0.5; l = wrap(t, size, room); } if (!l.every((s, i) => line(s, start(s, size), w.h - 2 - size - i * size * 1.15, size))) return null; }
  else if (f.comb) { const size = want || Math.min(12, w.h * 0.7); const cell = w.w / f.max; if (![...t].every((c, i) => line(c, cell * (i + 0.5) - widthOf(c, size) / 2, (w.h - size * 0.72) / 2, size))) return null; }
  else { let size = want || Math.max(4, Math.min(12, w.h * 0.7)); while (size > 4 && widthOf(t, size) > room) size -= 0.5; if (!line(t, start(t, size), (w.h - size * 0.72) / 2, size)) return null; }
  const tone = (k, ops) => { const c = mk?.get?.(k); return Array.isArray(c) && ops[c.length] ? `${c.join(' ')} ${ops[c.length]} ` : ''; }; const back = tone('BG', { 1: 'g', 3: 'rg', 4: 'k' }); const edge = tone('BC', { 1: 'G', 3: 'RG', 4: 'K' });
  return `${back ? `q ${back}0 0 ${num(w.w)} ${num(w.h)} re f Q\n` : ''}${edge ? `q ${edge}1 w 0.5 0.5 ${num(w.w - 1)} ${num(w.h - 1)} re S Q\n` : ''}/Tx BMC q 1 1 ${num(w.w - 2)} ${num(w.h - 2)} re W n ${ink}\n${say.join('\n')}\nQ EMC`;
}
/** fill(form, { [field id]: answer }) gives the finished file's bytes. Boxes not named keep what they had. */
export function fillForm(form, answers) {
  const { out, root, obj, get, fields } = form; if (form.signed) throw new CantJoin('is signed already. Changing it would break the signature.'); let next = Math.max(...out.keys()) + 1; const changed = new Map(); const added = []; const edit = (id) => { if (!changed.has(id)) changed.set(id, new Map(obj(id))); return changed.get(id); }; let helv = null; let leave = false;
  const font = () => { if (helv === null) { helv = next++; added.push([helv, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', null]); } return helv; };
  for (const f of fields) {
    if (!(f.id in answers)) continue; const v = String(answers[f.id] ?? ''); const d = edit(f.id);
    if (f.kind === 'check' || f.kind === 'radio') { const on = v || 'Off'; d.set('V', { n: on }); for (const w of f.widgets) edit(w.id).set('AS', { n: (w.on ?? 'Yes') === on ? on : 'Off' }); if (f.widgets.some((w) => !w.on)) leave = true; continue; }
    const t = f.kind === 'text' ? v.replace(/\s*\n\s*/g, ' ') : v; if (f.max && t.length > f.max) throw new CantJoin(`has room for ${f.max} letters in "${f.label}".`); d.set('V', str(t)); d.delete('RV'); d.delete('I'); const shown = f.kind === 'choice' ? (f.options.find((o) => o.value === t)?.label ?? t) : t;
    for (const w of f.widgets) { const e = edit(w.id); const body = looks(f, w, shown, get(e.get('MK'))); if (body === null) { e.delete('AP'); leave = true; continue; } const id = next++; added.push([id, `<</Type/XObject/Subtype/Form/BBox[0 0 ${num(w.w)} ${num(w.h)}]/Resources<</Font<</Helv ${font()} 0 R>>>>/Length ${body.length}>>`, body]); e.set('AP', new Map([['N', { r: id }]])); }
  }
  // Names read from the second copy go in the boxes themselves, or the finished file loses them. "Page 1." in front keeps a later guess off them (pdf-fill.js).
  for (const f of fields) if (f.spoken) edit(f.id).set('TU', str(`Page ${f.page}. ${f.label}`));
  // The older second copy of the form (XFA) would still show the empty boxes, and a seal on the blank file no longer fits.
  const cat = edit(root); cat.delete('Perms'); const ref = cat.get('AcroForm'); const af = ref?.r ? edit(ref.r) : new Map(ref); af.delete('XFA'); if (leave) af.set('NeedAppearances', true); else af.delete('NeedAppearances'); if (!ref?.r) cat.set('AcroForm', af);
  const parts = []; let here = 0; const put = (s) => { const b = raw(s); parts.push(b); here += b.length; }; const where = new Map(); put('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n'); const one = (id, head, body) => { where.set(id, here); put(`${id} 0 obj\n${head.trim()}\n`); if (body !== null) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
  for (const [id, o] of out) { if (/\/Type\s*\/(ObjStm|XRef)\b/.test(o.head)) continue; one(id, changed.has(id) ? write(changed.get(id)) : outside(o.head, (x) => x.replace(/(\d+)\s+\d+\s+R\b/g, '$1 0 R')), o.body); } for (const a of added) one(...a);
  const start = here; put(`xref\n0 ${next}\n0000000000 65535 f \n`); for (let i = 1; i < next; i++) put(`${String(where.get(i) ?? 0).padStart(10, '0')} ${where.has(i) ? '00000 n' : '65535 f'} \n`); put(`trailer\n<</Size ${next}/Root ${root} 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  const all = new Uint8Array(here); let i = 0; for (const p of parts) { all.set(p, i); i += p.length; } return all;
}
