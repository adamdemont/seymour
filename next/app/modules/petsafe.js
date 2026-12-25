// What is safe for which animal, read from PetSafetyItems and PetSafetyLevels. Not a module.
import { off } from './allergens.js';
import { wordsIn } from './facts.js';

const AS = { Chicken: 'Bird', Duck: 'Bird' }; const RANK = { Deadly: 4, Harmful: 3, Unknown: 2, 'Small amounts only': 1, Safe: 0 };
/** The row for one kind of animal, or the one that stands for every other animal. */
export function levelFor(s, item, species) { const l = s.where('PetSafetyLevels', { PetSafetyItemID: item.ID }); return l.find((x) => x.Species === (AS[species] ?? species)) ?? l.find((x) => x.Species === 'Any other animal') ?? null; }
/** Best match for what was typed: whole name, then a word, then a part. When two fit as well, the more dangerous one wins. */
function closeTo(s, q, species) {
  const t = String(q ?? '').toLowerCase().trim(); if (t.length < 3) return null; const one = t.replace(/s$/, ''); const typed = t.split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, ''));
  const score = (n) => { const w = n.split(/[\s-]/); return n === t || n === one ? 100 : w.includes(one) || w.includes(t) ? 60 : typed.some((x) => x === n.replace(/s$/, '')) ? 50 : n.startsWith(t) ? 40 : t.includes(n) && n.length > 3 ? 45 + n.length : 0; };
  let best = null; let top = 0; let worst = -1;
  for (const item of s.all('PetSafetyItems')) { const k = Math.max(0, ...[item.ItemName.toLowerCase(), ...wordsIn(item.OtherNames)].map(score)); const r = RANK[levelFor(s, item, species)?.SafetyLevel] ?? 2; if (k && (k > top || (k === top && r > worst))) { best = item; top = k; worst = r; } }
  return best;
}
/** Kinds of chocolate, mildest first, with how strong each one is. */
export const chocolates = (s) => s.where('PetSafetyItems', (x) => x.StrengthMgPerOunce > 0 && /chocolate|cocoa/i.test(x.ItemName)).sort((a, b) => a.StrengthMgPerOunce - b.StrengthMgPerOunce);
/** The doses where trouble starts, in milligrams for each kilogram. The dog rows carry them; other animals borrow them, and we say so. */
export function doseLines(s, item, species) { const own = levelFor(s, item, species); const l = own?.MildFromMgPerKg ? own : s.where('PetSafetyLevels', (x) => x.PetSafetyItemID === item.ID && x.MildFromMgPerKg)[0]; return l ? { mild: l.MildFromMgPerKg, severe: l.SevereFromMgPerKg, seizures: l.SeizuresFromMgPerKg, borrowed: l !== own } : null; }

const one = (w) => (/ies$/.test(w) ? `${w.slice(0, -3)}y` : /(?:ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w); const flat = (t) => String(t ?? '').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean).map(one);
const FILLER = new Set('a an the some of my our his her their it its is was ate eaten eat eating licked chewed swallowed bit bite piece slice small big little tiny whole half plain cooked boiled baked steamed raw fresh ripe frozen canned organic leftover one two three and or in on from for to dog cat puppy kitten pet can have safe ok okay good bad flesh meat peeled chopped few lot bowl cup spoonful treat'.split(' ').map(one));
/** Everything in what was typed that the list knows, longest names first, so "peace lily" isn't also "lily". The most dangerous one leads. rest: the words nobody knows, so "carrot cake" is never just carrots. */
export function readBite(s, q0, species) {
  const q = String(q0 ?? '').replace(/sugar ?(?:free|less)/gi, 'sugar free'); const t = flat(q); if (!t.join('').length || String(q).trim().length < 3) return null; const used = t.map(() => false); const names = s.all('PetSafetyItems').flatMap((item) => [item.ItemName, ...wordsIn(item.OtherNames)].map((n) => ({ item, k: flat(n) }))).filter((x) => x.k.length).sort((a, b) => b.k.length - a.k.length || b.k.join('').length - a.k.join('').length); for (const item of s.all('PetSafetyItems')) if (/^(?:dark|baking).*chocolate/i.test(item.ItemName)) names.push({ item, k: ['chocolate'] }); const got = []; const rank = (i) => RANK[levelFor(s, i, species)?.SafetyLevel] ?? 2;
  for (const { item, k } of names) for (let i = 0; i + k.length <= t.length; i++) if (k.every((w, j) => t[i + j] === w && (!used[i + j] || got.some((g) => g.i === i && g.n === k.length)))) { k.forEach((_, j) => { used[i + j] = true; }); got.push({ item, i, n: k.length, r: rank(item) }); }
  let read = null; t.forEach((w, i) => { if (used[i] || w.length < 5 || FILLER.has(w)) return; const near = names.filter((x) => x.k.length === 1 && x.k[0].length > 3 && x.k[0][0] === w[0] && off(w, x.k[0]) <= (w.length > 7 ? 2 : 1) && rank(x.item) >= 3).sort((a, b) => rank(b.item) - rank(a.item))[0]; if (near) { used[i] = true; read = [w, near.k[0]]; got.push({ item: near.item, i, n: 1, r: rank(near.item) }); } });
  if (!got.length) { const item = closeTo(s, q, species); return item && rank(item) >= 3 ? { item, rest: [], read: null } : null; }
  const best = got.sort((a, b) => b.r - a.r || b.n - a.n)[0]; return { item: best.item, rest: t.filter((w, i) => !used[i] && !FILLER.has(w)), read };
}
