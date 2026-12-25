// Finds the tool, page or screen for what a person typed: whole words, the words people really use (everyday.js), and near spellings.
// Everything is worked out on this device.
import { CONCEPTS } from './concepts.js';
import { EVERYDAY, SCREENS, TOPICS } from './everyday.js';
import { SAYINGS } from './sayings.js';
import { savedWhen } from './yours.js';

const SMALL = new Set('a an the my our your his her their its this that these those i im me we us you he she it they them is am are was were be been being do does did doing done have has had having can cant cannot could would should will wont shall may might must need needs want wants got get gets getting give gave go goes going gone went to of in on at by for from with without into onto off over under about and or but if so than then as not no yes when where who whos whose whom what whats which why how hows much many some any every all both each other another more most less new old good bad best last next first just really very too also still again ever never now today tonight tomorrow yesterday soon later near nearby around here there up out back one two thing things something someone somebody anyone anything please help find show tell see look let make made keep keeps put use using take took dont didnt doesnt isnt arent wasnt won im ive ill id youre hes shes theyre lets because while there until am pm mr mrs'.split(' '));
const SHORT = new Set('tv rv id er ac pc ai pt bp cv hr qr ip dj gi pr uv ml os'.split(' '));
const EASY = /^[a-z0-9 ,.!?:;()-]*$/;
const plain = (x) => { const y = String(x ?? '').toLowerCase(); return EASY.test(y) && !y.includes('-') ? y.split(/[^a-z0-9]+/).filter(Boolean) : slow(y); };
const slow = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').replace(/wi-fi/g, 'wifi').replace(/\b([a-z])-(\d{1,3})\b/g, '$1$2').replace(/e-?mail/g, 'email').replace(/['’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** Words that only look like another word with an ending. */
const WHOLE = new Set(['tired', 'evening', 'morning', 'during', 'ceiling', 'building', 'wedding', 'clothing', 'pudding', 'news', 'hundred', 'sacred', 'naked', 'united', 'sibling', 'series', 'species', 'gas', 'lens', 'bus', 'iris']);
/** Forms that no ending rule can find. */
const ODD = new Map('broke:break broken:break breaking:break sold:sell paid:pay lost:lose losing:lose stolen:steal stole:steal bought:buy ate:eat eaten:eat slept:sleep fell:fall fallen:fall bitten:bite stung:sting lent:lend drove:drive driven:drive ran:run swam:swim threw:throw thrown:throw wore:wear worn:wear grew:grow grown:grow taught:teach caught:catch fought:fight froze:freeze frozen:freeze chose:choose spent:spend built:build wrote:write written:write drank:drink drunk:drink burnt:burn forgot:forget forgotten:forget hidden:hide shaken:shake shook:shake woke:wake hung:hang shrunk:shrink kids:kid child:kid children:kid childrens:kid feet:foot teeth:tooth mice:mouse men:man women:woman wives:wife leaves:leaf knives:knife died:die dying:die dies:die dead:die lying:lie tying:tie photo:picture photos:picture pic:picture pics:picture pictures:picture automobile:car mum:mom mommy:mom mama:mom mother:mom mothers:mom moms:mom daddy:dad father:dad fathers:dad dads:dad grandma:grandma grandmother:grandma nana:grandma granny:grandma grandpa:grandpa grandfather:grandpa hubby:husband doc:doctor docs:doctor dr:doctor meds:medicine medication:medicine medications:medicine telephone:phone cellphone:phone tylenol:tylenol'.split(' ').map((x) => x.split(':')));
/** One form for "bill", "bills", "billing" and "billed", while "care" stays apart from "car" and "tired" from "tires". */
const KEPT = new Map();
export function stem(x) { let y = KEPT.get(x); if (y === undefined) { y = cutTo(x); if (KEPT.size > 60000) KEPT.clear(); KEPT.set(x, y); } return y; }
function cutTo(x) {
  const odd = ODD.get(x); if (odd) return odd; if (WHOLE.has(x)) return x; if (x.length < 4 || /\d/.test(x)) return x.replace(/(?<=\w{2}[^s])s$/, ''); let y = x.replace(/ies$/, x.length > 4 ? 'y' : 'ie').replace(/(?<=ss|x|ch|sh|zz)es$/, '').replace(/(?<=[^su])s$/, '');
  if (y.length > 4 && !/eed$/.test(y)) { const z = y.replace(/(?:ing|ed)$/, ''); if (z !== y && z.length > 2 && /[aeiouy]/.test(z)) { const one = z.replace(/([b-df-hj-kmnp-rtv-y])\1$/, '$1'); y = one !== z ? one : /(?:[cvz]|[aeiou]s|[^ng]g|[^aeiou]l)$/.test(z) && !/(?:zz|ll)$/.test(z) || /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(z) ? `${z}e` : z; } }
  return y.length > 5 || /the$/.test(y) ? y.replace(/e$/, '') : y;
}
/** Endings that make a new word from an old one: "garnishment" and "garnished", "allergic" and "allergy", "payment" and "pay". */
const ENDS = /(?:ments?|ness|ations?|itions?|ions?|ically|ical|ic|ity|ily|ly|ers?|ors?|ists?|ances?|ences?|ants?|ents?|ables?|ibles?|ives?|ful|less|ous|al|y|i|e)$/;
/** Words that share a beginning and nothing else. */
const APART = new Set('univers organ commun gener person nation state mari cent part post cap serv oper matter minist secret intern numer polit medic public real form inform univ contain cover custom depart gover hous manag market master mission physic posit prin prop relat resid search season secur select simpl spec stand star temper tend test text trans'.split(' '));
const ROOTS = new Map();
/** What a word shares with its kin, or null when it is too short to tell. */
function root(k) { let y = ROOTS.get(k); if (y === undefined) { y = k; for (let i = 0; i < 2; i++) { const z = y.replace(ENDS, ''); if (z.length < 5) break; y = z; } y = y.replace(/(.)\1$/, '$1'); if (y.length < 5 || /\d/.test(y) || APART.has(y)) y = null; if (ROOTS.size > 60000) ROOTS.clear(); ROOTS.set(k, y); } return y; }
const main = (l) => { const x = l.filter((w) => !SMALL.has(w) && (w.length > 2 || /\d/.test(w) || SHORT.has(w))); return [...new Set(x.map(stem))]; };
const run = (l) => ` ${l.filter((w) => !['a', 'an', 'the', 'my', 'our', 'your'].includes(w)).map(stem).join(' ')} `;

/** Everyday words that are spelled right even when no tool uses them, so "born" never turns into "burn". */
const REAL = new Set('born wrote write written unfinished tail bone boil bean bell bald bear beer beet boot bark barks barked barking band bond bend boat coat goat moat cost cast cart curb card care core cure cave cove code coal cool coin corn cord horn hose nose rose pose lose loose dose does dogs days ways lake cake bake fake sake take tale male mall mail nail rail sail tail hair hail hall hill bill fill pill kill will till tall ball call fall wall well bell cell sell tell yell mine mind wind wine wide side ride hide hike bike like life wife wire fire hire tire tide time dime lime lamp camp damp ramp land hand sand band farm harm warm worm word work fork park dark mark bark lark pork port sort sore more moon noon soon room roof root boot foot food good wood wool pool tool cool fool feel heel heal deal meal real seal steel steal stool still skill spill smell small shell shelf shift shirt short shore shoe show snow slow slaw glow grow crow brow blow flow flew grew drew crew chew stew step stop shop ship chip chop whip skip slip clip clap flap flat float fleet sleet sleep sheep sheet sweet sweat sweater swear spear pear peer peel pale pole poll pull push rush brush crush crash trash flash flesh fresh french trench bench beach peach reach teach leach leech speech great greet green greed grade grace grape graph gravy grass glass class clash clock block black blank blanket plank plant plane plate place palace peace piece price prize pride bride bridge ridge fridge friday wedge ledge lodge judge fudge budge badge bandage sausage message massage garage storage orange change chance dance fence sense tense dense house mouse horse nurse purse curse course coarse cause pause sauce source force farce scarce scare square squash fraction'.split(' '));

/** Words that say little by themselves: they count for a quarter. */
const WEAK = new Set('time day days week month year today check start stop change check question ask know want way people person place work new big little lot money fix need call home house list plan family kid kids food buy pay cost free info information number name app page set stuff idea ideas problem trouble issue right wrong happen happened think say said tell read write open close add run turn come send leave wait try move mine own real bit half full whole kind sort part side end point long short high low small great nice okay sure enough else ready bring brought feel same different early late old open turned coming came getting looking trying long longer thats whats hey yeah stupid damn'.split(' ').map(stem));
/** How much a word counts by where it is found: the name of a tool, the words people use for it, what it says about itself, its boxes, the page it is on. */
const FIELD = { name: 1, words: 0.95, why: 0.55, tab: 0.4, boxes: 0.4, more: 0.3, topic: 0.3 };
/** How the parts of a score add up. thin: less for a place that knows only part of the words. lone: less still when it knows just one of them. */
export const MIX = { phrase: 0.66, bag: 0.6, idea: 0.13, mod: 0.16, same: 0.8, long: 0.7, goal: 0.08, run: 0.06, small: 0.7, q: 0.5, weak: 0.3, agree: 0.08, kin: 0.75, thin: 0.1, lone: 0.15 };

/** The last few sets of modules asked about: the ones that are on, and the ones that are off. */
let memos = [];
/** Ideas by their first word, so a search only looks at the few that can fit. */
const IDEAS = new Map(); CONCEPTS.forEach((c, i) => { for (const p of c.says) { const k = plain(p).map(stem); if (!k.length) continue; if (!IDEAS.has(k[0])) IDEAS.set(k[0], []); IDEAS.get(k[0]).push([k, i]); } });
/** The ideas in a line of stems: [{ i: idea, at, n: how many words }]. */
const ideasIn = (k) => { const out = []; k.forEach((w, at) => { for (const [p, i] of IDEAS.get(w) ?? []) if (p.every((x, j) => k[at + j] === x)) out.push({ i, at, n: p.length }); }); return out; };
const labels = (f) => [f.label, ...(Array.isArray(f.options) ? f.options.map((o) => (Array.isArray(o) ? o[1] ?? o[0] : typeof o === 'object' ? o?.label : o)) : [])].filter((x) => typeof x === 'string');
/** Every tool and page once, cut into words. Kept until the modules change. */
const held = (mods) => memos.find((x) => x.mods.length === mods.length && mods.every(([c, m], i) => x.mods[i][0] === c && x.mods[i][1] === m));
function indexOf(mods, names) {
  let x = held(mods); if (!x) { x = { mods: [...mods], ix: null, work: build(mods, names) }; memos = [x, ...memos].slice(0, 3); } while (!x.ix) { const r = x.work.next(); if (r.done) { x.ix = r.value; x.work = null; } } return x.ix;
}
/** Builds the index while the search box is open and empty, a few milliseconds at a time, so the first letters never wait. Gives back a way to stop. */
export function warmTools(mods, names, done = () => {}) {
  let x = held(mods); if (x?.ix) { done(); return () => {}; } if (!x) { x = { mods: [...mods], ix: null, work: build(mods, names) }; memos = [x, ...memos].slice(0, 3); } let stop = false;
  const step = () => { if (stop) return; const t = performance.now(); while (!x.ix && performance.now() - t < 10) { const r = x.work.next(); if (r.done) { x.ix = r.value; x.work = null; } } if (x.ix) done(); else setTimeout(step, 4); }; setTimeout(step, 30); return () => { stop = true; };
}
/** Is the index for these modules built, so a search answers at once? */
export const toolsReady = (mods) => !!held(mods)?.ix;
function* build(mods, names) {
  const docs = []; const by = new Map(); const spelled = new Map(); const learn = (w) => { for (const x of w) if (x.length > 3 && !/\d/.test(x)) spelled.set(x, (spelled.get(x) ?? 0) + 1); };
  const put = (to, code, kind, name, why) => { const d = { to, code, kind, name, why, at: docs.length, has: new Map() }; docs.push(d); by.set(to, d); return d; };
  const df = new Map(); const phrases = []; const saw = (d, k, v) => { if ((d.has.get(k) ?? 0) < v) d.has.set(k, v); };
  const text = (d, x, v) => { const w = plain(x); if (!w.length) return; learn(w); const k = w.map(stem); w.forEach((y, i) => { if (!SMALL.has(y) && (y.length > 2 || /\d/.test(y) || SHORT.has(y))) saw(d, k[i], v); }); for (const c of ideasIn(k)) if (c.n > 1 || !SMALL.has(w[c.at])) saw(d, `@${c.i}`, v * (c.n > 1 ? 1 : 0.8)); };
  const phrase = (d, x) => { const w = plain(x); if (!w.length) return; const k = w.map(stem); const own = main(w); const has = new Set(own.length ? own : k); for (const c of ideasIn(k)) if (c.n > 1 || !SMALL.has(w[c.at])) has.add(`@${c.i}`); phrases.push({ d: d.at, has, own: own.length ? own : k, run: run(w), all: new Set(k), w: 0 }); };
  for (const [to, name] of Object.entries(SCREENS)) { const d = put(to, 'X', 'screen', name, ''); text(d, name, FIELD.name); phrase(d, name); }
  for (const [code, m] of mods) {
    const about = Object.values(m.features ?? {}); const pages = new Map(); for (const t of m.tabs ?? []) for (const b of t.blocks ?? []) if (b.tool && !pages.has(b.tool)) pages.set(b.tool, t.name);
    for (const t of m.tools ?? []) {
      const d = put(`t-${code}--${t.key}`, code, 'tool', t.name, t.about); text(d, t.name, FIELD.name); phrase(d, t.name); text(d, t.about, FIELD.why); const said = String(t.words ?? ''); text(d, t.more ?? '', FIELD.why); text(d, said, FIELD.words); if (/[,;\n]/.test(said)) for (const x of said.split(/[,;\n]/)) phrase(d, x);
      text(d, pages.get(t.key) ?? '', FIELD.tab); if (Array.isArray(t.fields)) for (const f of t.fields) for (const x of labels(f)) text(d, x, FIELD.boxes); for (const id of t.features ?? []) text(d, m.features?.[id]?.try ?? '', FIELD.more);
    }
    for (const t of m.tabs ?? []) { const d = put(`m-${code}--${t.id}`, code, 'page', t.name, t.about ?? t.note ?? ''); text(d, t.name, FIELD.name); phrase(d, t.name); text(d, d.why, FIELD.why); for (const b of t.blocks ?? []) { if (b.name) { text(d, b.name, FIELD.words); phrase(d, b.name); } const u = b.tool && (m.tools ?? []).find((x) => x.key === b.tool); if (u) text(d, u.name, FIELD.boxes); } }
    yield; if (m.tabs?.length) { const d = put(`m-${code}`, code, 'module', names[code] ?? m.name ?? code, m.blurb ?? ''); if (d.name !== code) { text(d, d.name, FIELD.name); phrase(d, d.name); } text(d, d.why, FIELD.why); }
  }
  let turn = 0; for (const [to, line] of [...EVERYDAY, ...SAYINGS]) { if (++turn % 40 === 0) yield; const d = by.get(to); if (d) for (const p of line.split(',')) { text(d, p, FIELD.words); phrase(d, p); } }
  for (const [code, l] of Object.entries(TOPICS)) { const d = by.get(`m-${code}`); if (d) text(d, l, FIELD.topic * 2); }
  CONCEPTS.forEach((c) => c.says.forEach((p) => learn(plain(p))));
  yield; const post = new Map(); const share = new Map(); for (const d of docs) for (const [k, v] of d.has) { if (!post.has(k)) post.set(k, []); post.get(k).push([d.at, v]); df.set(k, (df.get(k) ?? 0) + Math.min(1, v)); const m = share.get(k) ?? {}; m[d.code] = (m[d.code] ?? 0) + v; share.set(k, m); }
  for (const m of share.values()) { const sum = Object.values(m).reduce((a, x) => a + x, 0) + 0.6; for (const c of Object.keys(m)) m[c] /= sum; }
  yield; const ideas = CONCEPTS.map((c) => c.to.map((to, i) => [by.get(to)?.at, 1 - 0.13 * i]).filter(([d]) => d !== undefined)); const ideaMods = CONCEPTS.map((c) => { const o = {}; c.to.forEach((to, i) => { const k = by.get(to)?.code; if (k) o[k] = Math.max(o[k] ?? 0, 1 - 0.15 * i); }); return o; });
  const ix = { mods: [...mods], n: mods.length, docs, by, df, post, share, phrases, ideas, ideaMods, spelled, total: docs.length }; ix.kin = new Map(); for (const k of df.keys()) { const y = k[0] === '@' ? null : root(k); if (y) { if (!ix.kin.has(y)) ix.kin.set(y, []); ix.kin.get(y).push(k); } } ix.inPhrase = new Map(); phrases.forEach((p, i) => { p.w = p.own.reduce((a, k) => a + weigh(ix, k), 0); for (const k of p.has) { if (!ix.inPhrase.has(k)) ix.inPhrase.set(k, []); ix.inPhrase.get(k).push(i); } });
  return ix;
}
/** Rarer words count more, words that say little count a quarter. */
function weigh(ix, k) { const n = ix.df.get(k) ?? 0; return Math.log2(1 + ix.total / (n + 1.5)) * (WEAK.has(k) ? MIX.weak : 1); }
/** Steps between two spellings, a swapped pair counting as one. Stops caring after 2. */
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3; let p2 = null; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p2[j - 2] + 1); } p2 = p; p = r; } return p[b.length];
}
/** A misspelled word as it should be, or null when it is fine or nothing is close. known: words of your own records. */
export function respell(w, ix, known = () => false) {
  if (w.length < 4 || /\d/.test(w) || ix.spelled.has(w) || REAL.has(w) || SMALL.has(w) || ix.df.has(stem(w)) || known(w)) return null; const most = w.length > 7 ? 2 : 1; const s1 = w.endsWith('s') && w.length > 6 ? w.slice(0, -1) : null; let best = null; const skel = (x) => x[0] + x.slice(1).replace(/c(?=[eiy])/g, 's').replace(/ph/g, 'f').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
  for (const [x, n] of ix.spelled) { if (x[0] !== w[0] || x.length < 4) continue; let d = Math.min(apart(w, x), s1 ? apart(s1, x) : 9); const real = d; if (d > most && (d < 3 || w.length > 6) && Math.abs(x.length - w.length) < 3 && skel(x) === skel(w)) d = most; if (d > most) continue; const same = skel(x) === skel(w); const swapped = [...x].sort().join() === [...w].sort().join(); if (!same && !swapped && (real > 1 || w.length < 5)) continue; const v = real * 10 - (skel(x) === skel(w) ? 5 : 0) - Math.min(4, Math.log2(n + 1)); if (!best || v < best[0]) best = [v, x]; } return best?.[1] ?? null;
}
/** Is this word one that everyday searches or tools use? */
export const isWord = (w, mods, names = {}) => { const ix = indexOf(mods, names); return ix.spelled.has(w) || ix.df.has(stem(w)); };

/** How well every place fits: { ix, n: scores by place, whole, mods: [[code, share]] }, or null when no word says anything. */
function scores(q, mods, names, known) {
  const ix = indexOf(mods, names); let raw = plain(String(q).replace(/\b(a|no|the|my|his|her|their|our|living|last) will\b(?! (be|not|have|get|go|come|need|take))/gi, '$1 wills')); for (let i = 0; i < raw.length - 1; i++) if (raw[i].length > 2 && raw[i + 1].length > 2 && raw[i].length + raw[i + 1].length > 7 && !SMALL.has(raw[i + 1]) && ix.spelled.has(raw[i] + raw[i + 1])) raw.splice(i, 2, raw[i] + raw[i + 1]);
  const owners = new Set([...String(q).toLowerCase().matchAll(/([a-z]+)['’]s\b/g)].map((m) => `${m[1]}s`)); const fixes = raw.map((w) => (owners.has(w) ? null : respell(w, ix, known))); const as = fixes.some(Boolean) ? raw.map((w, i) => fixes[i] ?? w).join(' ') : null; raw = raw.map((w, i) => fixes[i] ?? w); const k = raw.map(stem); const found = ideasIn(k);
  // One unit for each word that says something, with the ideas it is part of. A phrase made only of small words ("let go") is a unit of its own.
  const units = new Map(); const says = (i) => !SMALL.has(raw[i]) && (raw[i].length > 2 || /\d/.test(raw[i]) || SHORT.has(raw[i])); raw.forEach((w, i) => { if (says(i) && !units.has(k[i])) units.set(k[i], { k: k[i], w: weigh(ix, k[i]), is: new Map([[k[i], 1]]), ideas: new Map() }); });
  for (const u of units.values()) { const y = root(u.k); for (const x of (y && ix.kin.get(y)) || []) if (x !== u.k) u.is.set(x, MIX.kin); }
  for (const c of found) { const v = c.n > 1 ? MIX.long : MIX.same; let any = false; for (let j = c.at; j < c.at + c.n; j++) if (says(j)) { any = true; const u = units.get(k[j]); u.is.set(`@${c.i}`, Math.max(u.is.get(`@${c.i}`) ?? 0, v)); u.ideas.set(c.i, Math.max(u.ideas.get(c.i) ?? 0, c.n > 1 ? 1 : 0.7)); if (c.n > 1 && WEAK.has(k[j])) u.w = Math.max(u.w, weigh(ix, `@${c.i}`) * 0.6); } if (!any && c.n > 1) units.set(`@${c.i}`, { k: `@${c.i}`, w: weigh(ix, `@${c.i}`), is: new Map([[`@${c.i}`, 1]]), ideas: new Map([[c.i, 1]]) }); }
  if (!units.size) k.forEach((x, i) => { if (raw[i].length > 3 && ix.inPhrase.has(x)) units.set(x, { k: x, w: 1, is: new Map([[x, 1]]), ideas: new Map() }); }); const l = [...units.values()]; const heard = l.filter((u) => [...u.is.keys()].some((x) => ix.post.has(x) || ix.inPhrase.has(x))); if (!heard.length) return null;
  const sum = l.reduce((a, u) => a + u.w * (heard.includes(u) ? 1 : 0.5), 0); const N = ix.docs.length; const bag = new Float64Array(N); const idea = new Float64Array(N); const strong = new Float64Array(N); const hits = new Uint8Array(N); const mod = {}; const ph = new Map();
  for (const u of heard) {
    const best = new Map(); const inMod = {}; const inPh = new Map(); for (const [x, v] of u.is) { for (const [d, f] of ix.post.get(x) ?? []) if ((best.get(d) ?? 0) < v * f) best.set(d, v * f); const m = ix.share.get(x); if (m) for (const c in m) inMod[c] = Math.max(inMod[c] ?? 0, m[c] * v); for (const p of ix.inPhrase.get(x) ?? []) if ((inPh.get(p) ?? 0) < v) inPh.set(p, v); }
    for (const [d, v] of best) { bag[d] += u.w * v; if (v > 0.55) { strong[d] += u.w; hits[d]++; } } for (const [p, v] of inPh) ph.set(p, (ph.get(p) ?? 0) + u.w * v); const at = new Map(); for (const [i, v] of u.ideas) { for (const [d, f] of ix.ideas[i]) if ((at.get(d) ?? 0) < v * f) at.set(d, v * f); const m = ix.ideaMods[i]; for (const c in m) inMod[c] = Math.max(inMod[c] ?? 0, m[c] * v * 0.6); } for (const [d, v] of at) idea[d] += u.w * v; for (const c in inMod) mod[c] = (mod[c] ?? 0) + u.w * inMod[c];
  }
  const all = run(raw); const every = new Set(k); const said = new Float64Array(N); const exact = new Set(); for (const [i, v] of ph) { const p = ix.phrases[i]; let n = Math.pow(Math.min(1, v / sum), MIX.q) * Math.pow(Math.min(1, v / (p.w || 1)), 1 - MIX.q); if (n > 0.2) { let both = 0; for (const x of every) if (p.all.has(x)) both++; n += MIX.small * both / (every.size + p.all.size - both); } if (p.run === all) { n += 0.35; exact.add(p.d); } else if (p.own.length > 1 && (all.includes(p.run) || (l.length > 1 && p.run.includes(all)))) n += MIX.run * 2; if (n > said[p.d]) said[p.d] = n; }
  const n = new Float64Array(N); for (let d = 0; d < N; d++) { const o = ix.docs[d]; if (!bag[d] && !said[d] && !idea[d]) continue; n[d] = MIX.phrase * said[d] + MIX.bag * bag[d] / sum + MIX.idea * idea[d] / sum + MIX.mod * (mod[o.code] ?? 0) / sum - (o.kind === 'tool' ? 0 : o.kind === 'page' ? 0.05 : o.kind === 'module' ? 0.08 : 0); }
  if (l.length > 1) for (let d = 0; d < N; d++) if (n[d]) { const c = strong[d] / sum; n[d] *= 1 - MIX.thin * (1 - c) - (hits[d] < 2 && c < 0.6 ? MIX.lone : 0); }
  { const top = [...n.keys()].sort((a, b) => n[b] - n[a]).slice(0, 12); const by = {}; let t = 0; for (const d of top) { const v = n[d] ** 2; by[ix.docs[d].code] = (by[ix.docs[d].code] ?? 0) + v; t += v; } for (let d = 0; d < N; d++) if (n[d]) n[d] += MIX.agree * (by[ix.docs[d].code] ?? 0) / (t || 1); }
  return { ix, n, said, exact, lone: (d) => l.length > 1 && hits[d] < 2 && strong[d] / sum < 0.6, whole: (d) => strong[d] > sum * 0.99 || said[d] > 0.99, mods: Object.entries(mod).map(([c, v]) => [c, v / sum]).sort((a, b) => b[1] - a[1]), as };
}
/** The modules the words belong to, likeliest first: [{ to, name, code }]. For a search that nothing answers well. */
export function likelyModules(q, mods, { names = {}, known, most = 3 } = {}) { const r = scores(q, mods, names, known); return r ? r.mods.filter(([c, v]) => v > r.mods[0][1] * 0.45 && r.ix.by.has(`m-${c}`)).slice(0, most).map(([c]) => ({ to: `m-${c}`, code: c, name: r.ix.by.get(`m-${c}`).name })) : []; }
/** Below this a match is only the closest there is, and the screen says so. On phrases nobody tuned for, the right place was in the top three for 44 in 100 below this line and 89 in 100 above it. */
export const SURE = 0.88;
/** Two places this near each other are a toss-up: the first was right 45 times in 100, and one of the first three about 75. */
export const TOSS = 6;
/** Are these a few guesses to pick from, and not one answer? */
export const tossUp = (l) => l.length > 1 && !l[0].low && l[0].n !== undefined && l[0].n - l[1].n < TOSS;
/** Places in modules that are switched off which fit the words as well as anything that is on does: [{ to, name, code, n }], one a module. */
export function awayFor(q, live, off, { names = {}, known } = {}) {
  if (!off.length || String(q).trim().length < 3) return []; const on = findTools(q, live, { names, known, most: 2 })[0]; const away = findTools(q, off, { names, known, most: 6 }).filter((x) => x.kind !== 'screen'); const n0 = on?.n ?? 0;
  return away.filter((x) => (x.whole && x.n > n0 - 6) || (!x.low && x.n > n0 - 8) || (x.n > 50 && (!on || on.low) && x.n > n0 + 6)).filter((x, i, l) => l.findIndex((y) => y.code === x.code) === i).slice(0, 3);
}
/** A question about the world, not about what is written down here. */
const WORLD = /^(?:what (?:is|are|was|were|does)|what's|who (?:is|was|wrote|made|invented|discovered|won)|why (?:is|are|do|does|did)|how (?:far|big|old|tall|deep|fast|hot|long ago)|when (?:was|did)|where (?:is|was)) (?!my|our|i |we |the best)/i;
/** The best places for the words, best first: [{ to, name, why, code, n, whole, sure, low }]. sure: people say exactly this for it. low: only the closest. lift: extra points by place. */
export function findTools(q, mods, { names = {}, known, most = 8, pages = true, lift = null } = {}) {
  const r = scores(q, mods, names, known); const world = WORLD.test(String(q).trim()); if (!r && !lift?.size && !world) return []; const { ix, n, said, exact } = r ?? { ix: indexOf(mods, names), n: [], said: [], exact: new Set() }; const out = new Map(); n.forEach((v, d) => { if (v > 0 && (pages || ix.docs[d].kind === 'tool')) out.set(ix.docs[d].to, v); }); if (lift) for (const [to, v] of lift) out.set(to, (out.get(to) ?? 0.12) + v);
  // A question about the world, when nothing here is really about it.
  if (world && ix.by.has('t-B03--look-up') && ![...out.values()].some((v) => v > 0.8)) out.set('t-B03--look-up', 0.81);
  // One telling word ("garnishment", "radon") that only a few places use is an answer, not a guess.
  const lone = main(plain(q)); const alone = lone.length === 1 && !WEAK.has(lone[0]) && (ix.post.get(lone[0]) ?? []).filter(([, f]) => f > 0.5).length < 9 ? lone[0] : null; if (alone) for (const [d, f] of ix.post.get(alone) ?? []) if (f > 0.5) out.set(ix.docs[d].to, (out.get(ix.docs[d].to) ?? 0) + 0.35 * f);
  return [...out].sort((a, b) => b[1] - a[1]).slice(0, most).map(([to, v]) => { const d = ix.by.get(to); const near = !!alone && !!d && (d.has.get(alone) ?? 0) > 0.5; return { to, n: v * 60, sure: exact.has(d?.at) || said[d?.at] > 0.85, whole: d && r ? r.whole(d.at) : false, low: !near && (v < SURE || (!!d && !!r && !exact.has(d.at) && r.lone(d.at) && v < 1.2)), name: d?.name ?? SCREENS[to] ?? null, why: d?.why ?? '', code: d?.code ?? /^[mt]-([A-Z]\d\d|X)/.exec(to)?.[1] ?? 'X', kind: d?.kind ?? 'screen', as: r?.as ?? null }; });
}
/** The app's own pages, when the words name one outright. "trash day" is not the Trash, so these match the whole search and nothing around it. */
const OWNPAGES = [[/^(?:(?:save|make|take|download) )?(?:an? )?(?:encrypted )?(?:back ?-?ups?|backing up|(?:saved )?cop(?:y|ies)|export)(?: (?:my|of my|the)? ?(?:library|data|stuff|everything|seymour))?$|^back up(?: (?:my|the)? ?(?:library|data|stuff|everything|seymour))?$|^restore(?: (?:a |my |from )*(?:back ?up|copy|library))?$/, 'x-backup'], [/^(?:(?:make|change|the|set|turn on) )*(?:(?:big(?:ger)?|larger?|small(?:er)?|huge) (?:text|letters|font|type|print|words)|(?:text|font|letter) ?size|size of (?:the )?(?:text|letters)|(?:text|letters|font|words|print) (?:big(?:ger)?|larger?|small(?:er)?|(?:is |are )?too (?:small|big)))$|^(?:text|font)s?$/, 'x-settings'], [/^(?:(?:turn on|turn off|use|change|the|switch to) )*(?:dark|night|light) (?:mode|theme)$|^(?:(?:change|the) )*(?:themes?|colou?rs?|colou?r theme|high contrast|look)$/, 'x-themes'], [/^(?:the )?(?:trash|recycle bin|trash can|recently deleted|deleted(?: (?:things|items|records|stuff))?|undelete|restore deleted.*|(?:get|bring|find) (?:back )?(?:something |things |what )?(?:i )?deleted(?: back)?)$/, 'x-trash'], [/^(?:the )?settings?$|^preferences$|^options$/, 'x-settings'], [/^(?:undo|history|what changed|everything that changed)$/, 'x-history'], [/^(?:privacy|change (?:my |the )?password|my password|lock (?:the )?app|auto ?-?lock)$/, 'x-privacy'], [/^import(?: (?:a )?(?:file|list|spreadsheet|contacts))?$/, 'x-import'], [/^(?:all )?modules$/, 'x-modules']];
/** Words typed in Add that ask for a page, not for something new: { to, name } or { search }. */
export const pageAsked = (q) => { const w = String(q ?? '').toLowerCase().replace(/[’']/g, '').replace(/[?.!]+$/, '').replace(/\s+/g, ' ').trim(); if (savedWhen(q)) return { search: true, name: `See what you saved ${savedWhen(q).words}` }; if (/^(?:(?:who (?:is|are)|whos|find|show me|see|look up|call|contact|write(?: to)?) )?(?:my |our |the )?(?:local |state |u ?s ?|federal )?(?:representatives?|reps|senators?|congress ?(?:man|woman|person|people|members?)|elected officials|state rep(?:resentative)?|city council(?: members?)?|mayor|governor)$/.test(w)) return { to: 't-E01--find', name: 'Who speaks for your address' }; if (/^(?:log|track|enter|write down|keep track of) (?:my |the )?(?:work )?hours(?: worked| i worked| at work)?$/.test(w)) return { to: 't-A01--log', name: 'Log hours you worked' }; return null; };
/** The page of the app these words name, or null: "dark mode", "backup", "bigger text", "trash". */
export const pageNamed = (q) => { const w = String(q ?? '').toLowerCase().replace(/[’']/g, '').replace(/[?.!]+$/, '').replace(/\s+/g, ' ').trim().replace(/^(?:how (?:do|can) i |i want (?:to )?|where (?:is|are) (?:the |my )?|open (?:the )?|go to (?:the )?)/, ''); return OWNPAGES.find(([re]) => re.test(w))?.[1] ?? null; };
