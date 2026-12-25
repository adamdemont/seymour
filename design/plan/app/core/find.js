// Finds the tool, page or screen for what a person typed: whole words, the words people really use (everyday.js), and near spellings.
// Everything is worked out on this device.
import { EVERYDAY, TOPICS } from './everyday.js';

const SMALL = new Set('a an the my our your his her their its this that these those i im me we us you he she it they them is am are was were be been being do does did doing done have has had having can cant cannot could would should will wont shall may might must need needs want wants got get gets getting give gave go goes going gone went to of in on at by for from with without into onto off over under about and or but if so than then as not no yes when where who whos whose whom what whats which why how hows much many some any every all both each other another more most less new old good bad best last next first just really very too also still again ever never now today tonight tomorrow yesterday soon later near nearby around here there up down out back one two thing things something someone somebody anyone anything please help find show tell see look let make made keep keeps put use using take took dont didnt doesnt isnt arent wasnt won im ive ill id youre hes shes theyre lets because while there until am pm mr mrs'.split(' '));
const SHORT = new Set(['tv', 'id', 'er', 'ac', 'pc', 'ai', 'pt', 'bp']);
const plain = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/wi-fi/g, 'wifi').replace(/k-9/g, 'k9').replace(/e-?mail/g, 'email').replace(/['’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** One form for "bill", "bills", "billing" and "billed". */
export function stem(x) {
  if (x.length < 4 || /\d/.test(x)) return x.replace(/(?<=\w{2}[^s])s$/, ''); const y = x.replace(/ies$/, 'y').replace(/(?<=ss|x|ch|sh|zz)es$/, '').replace(/(?<=[^su])s$/, ''); if (y.length > 4) { const z = y.replace(/(?:ing|ed)$/, ''); if (z !== y && z.length > 2 && /[aeiouy]/.test(z)) return z.replace(/([b-df-hj-kmnp-rtv-z])\1$/, '$1').replace(/e$/, ''); } return y.length > 3 ? y.replace(/e$/, '') : y;
}
const main = (l) => { const x = l.filter((w) => !SMALL.has(w) && (w.length > 2 || /\d/.test(w) || SHORT.has(w))); return [...new Set(x.map(stem))]; };
const run = (l) => ` ${l.filter((w) => !['a', 'an', 'the', 'my', 'our', 'your'].includes(w)).map(stem).join(' ')} `;

let memo = null;
/** Every tool and page once, cut into words. Kept until the modules change. */
function indexOf(mods, names) {
  if (memo && memo.n === mods.length && mods.every(([c, m], i) => memo.mods[i][0] === c && memo.mods[i][1] === m)) return memo;
  const docs = []; const by = new Map(); const put = (d) => { d.own = new Set([...main(plain(d.name)), ...main(plain(d.words))]); d.nameOnly = new Set(main(plain(d.name))); d.said = new Set(main(plain(d.why))); d.runs = [run(plain(d.name)), String(d.words ?? '').split(/[,;\n]/).map((x) => run(plain(x))).join('|'), run(plain(d.words))]; docs.push(d); by.set(d.to, d); };
  for (const [code, m] of mods) { for (const t of m.tools ?? []) put({ to: `t-${code}--${t.key}`, name: t.name, why: t.about, words: t.words ?? '', code, kind: 'tool' }); for (const t of m.tabs ?? []) put({ to: `m-${code}--${t.id}`, name: t.name, why: t.about ?? t.note ?? '', words: (t.blocks ?? []).map((b) => b.name).filter(Boolean).join(', '), code, kind: 'page' }); if (m.tabs?.length) put({ to: `m-${code}`, name: names[code] ?? m.name ?? code, why: m.blurb ?? '', words: '', code, kind: 'module' }); }
  const df = new Map(); for (const d of docs) for (const w of new Set([...d.own, ...d.said])) df.set(w, (df.get(w) ?? 0) + 1);
  const said = []; for (const [to, line] of EVERYDAY) for (const p of line.split(',').map((x) => x.trim()).filter(Boolean)) { const w = plain(p); const k = main(w); said.push({ to, k: k.length ? k : w.map(stem), run: run(w), p }); for (const x of k) if (!df.has(x)) df.set(x, 1); }
  const topics = new Map(); for (const [code, l] of Object.entries(TOPICS)) for (const x of l.split(' ')) { const k = stem(x); topics.set(k, (topics.get(k) ?? new Set()).add(code)); if (!df.has(k)) df.set(k, 4); }
  // Real spellings, for near misses: a word anyone here uses is never "corrected".
  const spelled = new Map(); const learn = (x) => { for (const w of plain(x)) if (w.length > 3 && !/\d/.test(w)) spelled.set(w, (spelled.get(w) ?? 0) + 1); }; for (const d of docs) { learn(d.name); learn(d.words); learn(d.why); } for (const [, l] of EVERYDAY) learn(l); for (const l of Object.values(TOPICS)) learn(l);
  memo = { mods: [...mods], n: mods.length, docs, by, df, said, topics, spelled, total: docs.length }; return memo;
}
/** Steps between two spellings, a swapped pair counting as one. Stops caring after 2. */
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3; let p2 = null; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p2[j - 2] + 1); } p2 = p; p = r; } return p[b.length];
}
/** A misspelled word as it should be, or null when it is fine or nothing is close. known: words of your own records. */
export function respell(w, ix, known = () => false) {
  if (w.length < 4 || /\d/.test(w) || ix.spelled.has(w) || SMALL.has(w) || ix.df.has(stem(w)) || known(w)) return null; const most = w.length > 7 ? 2 : 1; const s1 = w.endsWith('s') && w.length > 6 ? w.slice(0, -1) : null; let best = null; const skel = (x) => x[0] + x.slice(1).replace(/c(?=[eiy])/g, 's').replace(/ph/g, 'f').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
  for (const [x, n] of ix.spelled) { if (x[0] !== w[0] || x.length < 4) continue; let d = Math.min(apart(w, x), s1 ? apart(s1, x) : 9); const real = d; if (d > most && (d < 3 || w.length > 6) && Math.abs(x.length - w.length) < 3 && skel(x) === skel(w)) d = most; if (d > most) continue; const v = real * 10 - (skel(x) === skel(w) ? 5 : 0) - Math.min(4, Math.log2(n + 1)); if (!best || v < best[0]) best = [v, x]; } return best?.[1] ?? null;
}
/** Is this word one that everyday searches or tools use? */
export const isWord = (w, mods, names = {}) => { const ix = indexOf(mods, names); return ix.spelled.has(w) || ix.df.has(stem(w)); };

/** The best places for the words, best first: [{ to, name, why, code, n, whole, sure }]. sure: people say exactly this for it. */
export function findTools(q, mods, { names = {}, known, most = 8, pages = true } = {}) {
  const ix = indexOf(mods, names); let raw = plain(String(q).replace(/\b(a|no|the|my|his|her|their|our|living|last) will\b(?! (be|not|have|get|go|come|need|take))/gi, '$1 wills')); for (let i = 0; i < raw.length - 1; i++) if (raw[i].length > 2 && raw[i + 1].length > 2 && raw[i].length + raw[i + 1].length > 7 && !SMALL.has(raw[i + 1]) && ix.spelled.has(raw[i] + raw[i + 1])) raw.splice(i, 2, raw[i] + raw[i + 1]); const fixes = raw.map((w) => respell(w, ix, known)); const as = fixes.some(Boolean) ? raw.map((w, i) => fixes[i] ?? w).join(' ') : null; raw = raw.map((w, i) => fixes[i] ?? w); const w = main(raw); const all = run(raw); if (!w.length && !raw.some((x) => x.length > 3)) return [];
  const rare = (x) => !ix.df.has(x) ? 1.2 : Math.log2(1 + ix.total / ((ix.df.get(x) ?? 0) + 1)); const sum = w.reduce((a, x) => a + rare(x), 0) || 1; const out = new Map(); const set = (to, n, extra) => { const o = out.get(to); if (!o || o.n < n) out.set(to, { ...o, ...extra, to, n, sure: extra.sure || o?.sure, whole: extra.whole || o?.whole }); else if (extra.sure) o.sure = true; };
  // What people say for it.
  const have = new Set(w.length ? w : raw.map(stem)); for (const e of ix.said) { const inQ = e.k.filter((x) => have.has(x)).length; if (!inQ) continue; if (inQ === e.k.length) { const part = e.k.reduce((a, x) => a + rare(x), 0) / sum; if (e.k.length === 1 && have.size > 2 && part < 0.34) continue; set(e.to, 20 + 40 * Math.min(1, part) + (all.includes(e.run) ? 12 : 0) + (e.run === all ? 14 : 0) + e.k.length, { sure: part > 0.6, whole: part > 0.99 }); } else if (inQ === have.size && (have.size > 1 || e.k.length === 2)) set(e.to, 24 + 22 * (inQ / e.k.length) + (e.run.includes(all) ? 6 : 0), { sure: false, whole: true }); }
  // The tool's and page's own words.
  if (w.length) for (const d of ix.docs) { if (!pages && d.kind !== 'tool') continue; let got = 0; let hit = 0; for (const x of w) { const v = d.nameOnly.has(x) ? 1.15 : d.own.has(x) ? 1 : d.said.has(x) ? 0.55 : 0; if (v) { got += rare(x) * v; hit++; } } if (!hit) continue; const share = got / sum; if (share < 0.45) continue; const phrase = w.length + (raw.length - w.length > 0 ? 0 : 0) > 1 || raw.length > 1; let n = 34 * share + (hit === w.length ? 6 : 0); if (phrase && all.trim().includes(' ')) n += d.runs[0].includes(all) ? 16 : d.runs[1].split('|').includes(all) ? 14 : d.runs[2].includes(all) ? 10 : 0; else if (d.runs[1].split('|').includes(all) || d.runs[0] === all) n += 8; n -= d.kind === 'tool' ? 0 : d.kind === 'page' ? 5 : 3; set(d.to, n, { whole: hit === w.length, sure: false }); }
  // Single words that belong to a module: they lift its tools, and lead to the module when nothing says it better.
  const at = new Map(); for (const x of w) for (const c of ix.topics.get(x) ?? []) at.set(c, (at.get(c) ?? 0) + rare(x)); const top = Math.max(0, ...at.values());
  for (const o of out.values()) { const c = ix.by.get(o.to)?.code; if (at.has(c)) o.n += 9 * at.get(c) / sum; else if (at.size && !o.sure) o.n -= 5; } for (const [c, v] of at) if (pages && v > top - 0.01) set(`m-${c}`, 14 + 14 * Math.min(1, v / sum), { whole: false, sure: false });
  return [...out.values()].filter((o) => ix.by.has(o.to) || o.to.startsWith('x-')).sort((a, b) => b.n - a.n).slice(0, most).map((o) => { const d = ix.by.get(o.to); const code = d?.code ?? /^[mt]-([A-Z]\d\d|X)/.exec(o.to)?.[1] ?? 'X'; return { ...o, name: d?.name ?? null, why: d?.why ?? '', code, kind: d?.kind ?? 'screen', as }; });
}
