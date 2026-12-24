// What is safe for which animal, read from PetSafetyItems and PetSafetyLevels. Not a module.
import { wordsIn } from './facts.js';

const AS = { Chicken: 'Bird', Duck: 'Bird' }; const RANK = { Deadly: 4, Harmful: 3, Unknown: 2, 'Small amounts only': 1, Safe: 0 };
/** The row for one kind of animal, or the one that stands for every other animal. */
export function levelFor(s, item, species) { const l = s.where('PetSafetyLevels', { PetSafetyItemID: item.ID }); return l.find((x) => x.Species === (AS[species] ?? species)) ?? l.find((x) => x.Species === 'Any other animal') ?? null; }
/** Best match for what was typed: whole name, then a word, then a part. When two fit as well, the more dangerous one wins. */
export function findFact(s, q, species) {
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
