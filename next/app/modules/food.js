// The thinking behind Dietary: amounts, nutrients, prices, the allergy check and the shipped food guides. Not a module.
import { asDay, daysBetween, today } from '../core/dates.js';
import { meId, mine, name, num, range } from './health.js';
import { sourceLine, sourceLinks } from './facts.js';
import { foreign, hides, kindsOf, look } from './allergens.js';

export const key = (t) => String(t ?? '').toLowerCase();
export const one = (n) => Math.round(n * 10) / 10;

// ---- Amounts ----
const WEIGHT = { g: 1, gram: 1, kg: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6 };
const VOLUME = { cup: 1, tbsp: 1 / 16, tablespoon: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48, 'fl oz': 1 / 8, pt: 2, pint: 2, qt: 4, quart: 4, gal: 16, gallon: 16, ml: 1 / 236.6, l: 4.227 };
export const unitOf = (u) => { const x = key(u).trim().replace(/\.$/, ''); return WEIGHT[x] || VOLUME[x] ? x : x.replace(/s$/, ''); };
/** Grams for an amount of a food, or null when nobody knows. */
export function grams(food, qty, unit) {
  const q = num(qty, null); if (q === null) return null; const u = unitOf(unit);
  if (WEIGHT[u]) return q * WEIGHT[u];
  if (VOLUME[u]) return food?.GramsPerCup ? q * VOLUME[u] * food.GramsPerCup : ['Drinks'].includes(food?.FoodGroup) ? q * VOLUME[u] * 237 : null;
  if (['can', '', 'count', 'each', 'clove', 'medium', 'large', 'slice', 'head', 'piece', food?.ServingUnit ?? '-'].includes(u)) { if (food?.GramsEach) return q * food.GramsEach; if (food?.GramsPerServing && food.ServingSize === 1) return q * food.GramsPerServing; }
  return null;
}
export const ingGrams = (s, i) => num(i.Grams, null) ?? grams(s.get('Foods', i.FoodID), i.Quantity, i.Unit);
const FR = [[0, ''], [1 / 8, '1/8'], [1 / 6, '1/6'], [1 / 4, '1/4'], [1 / 3, '1/3'], [1 / 2, '1/2'], [2 / 3, '2/3'], [3 / 4, '3/4'], [5 / 6, '5/6'], [1, '']];
/** 1.33 becomes "1 1/3", the way a measuring cup says it. */
/** "1/6" for one of six: exact when the parts are small, so the words match the amounts. */
export const ratio = (a, b) => { if (!Number.isInteger(a) || !Number.isInteger(b)) return String(Math.round((a / b) * 100) / 100); const g = (x, y) => (y ? g(y, x % y) : x); const d = g(a, b); const [n, m] = [a / d, b / d]; if (m === 1) return String(n); if (m > 12) return `about ${Math.round((n / m) * 100) / 100}`; const w = Math.floor(n / m); return `${w ? `${w} ` : ''}${n % m}/${m}`; };
export function fraction(n) { if (!Number.isFinite(n) || n <= 0) return '0'; if (n > 20) return String(Math.round(n)); const w = Math.floor(n); const best = FR.reduce((a, b) => (Math.abs(n - w - b[0]) < Math.abs(n - w - a[0]) ? b : a)); const whole = best[0] === 1 ? w + 1 : w; const t = [whole || '', best[0] === 1 ? '' : best[1]].filter(Boolean).join(' '); return t || 'a pinch'; }
/** An amount in the biggest sensible kitchen unit. */
export function kitchen(qty, unit) { const u = unitOf(unit); if (!['cup', 'tbsp', 'tsp', 'tablespoon', 'teaspoon'].includes(u)) return `${fraction(qty)}${unit ? ` ${unit}` : ''}`; const c = qty * VOLUME[u]; if (c >= 0.24) return `${fraction(c)} ${c > 1.05 ? 'cups' : 'cup'}`; if (c * 16 >= 0.95) return `${fraction(c * 16)} tbsp`; return `${fraction(c * 48)} tsp`; }

// ---- Nutrients ----
export const nutrient = (s, n) => s.where('Nutrients', { Name: n })[0] ?? null;
const COLUMN = { Calories: 'Calories', Protein: 'ProteinGrams', Carbohydrate: 'CarbGrams', Fat: 'FatGrams', Fiber: 'FiberGrams', Sodium: 'SodiumMg', Caffeine: 'CaffeineMg' };
/** A quick look-up made once per run: food, then nutrient name, to the amount in one serving. */
export function facts(s) { const names = new Map(s.all('Nutrients').map((n) => [n.ID, n.Name])); const m = new Map(); for (const f of s.all('FoodNutrients')) { if (!m.has(f.FoodID)) m.set(f.FoodID, {}); m.get(f.FoodID)[names.get(f.NutrientID)] = num(f.AmountPerServing); } const parts = new Map(); for (const i of s.all('RecipeIngredients')) { if (!parts.has(i.RecipeID)) parts.set(i.RecipeID, []); parts.get(i.RecipeID).push(i); } return { m, parts }; }
export function inFood(s, f, foodId, n, g) { const food = s.get('Foods', foodId); const a = f.m.get(foodId)?.[n]; if (a === undefined || !food?.GramsPerServing || g === null) return null; return (a * g) / food.GramsPerServing; }
/** One serving of a recipe: { value, known, total } so the gaps can be said out loud. */
export function inRecipe(s, f, r, n) { const l = (f.parts.get(r.ID) ?? []).filter((i) => !i.IsOptional); let v = 0; let known = 0; for (const i of l) { const x = i.FoodID ? inFood(s, f, i.FoodID, n, ingGrams(s, i)) : null; if (x !== null) { v += x; known++; } } return { value: v / Math.max(1, num(r.Servings, 1)), known, total: l.length }; }
/** What one log entry holds, or null when nobody knows. */
export function inEntry(s, f, e, n) {
  if (COLUMN[n] && num(e[COLUMN[n]], null) !== null) return num(e[COLUMN[n]]);
  if (e.FoodID) { const food = s.get('Foods', e.FoodID); const a = f.m.get(e.FoodID)?.[n]; if (a === undefined) return null; return e.Grams && food?.GramsPerServing ? (a * num(e.Grams)) / food.GramsPerServing : a * num(e.Servings, 1); }
  if (e.RecipeID) { const x = inRecipe(s, f, s.get('Recipes', e.RecipeID), n); return x.known ? x.value * num(e.Servings, 1) : null; }
  return null;
}
/** True when an entry's number leaves something out: nobody knows it, or a recipe has parts with no number. Water, coffee and tea don't count as gaps. */
export function gapIn(s, f, e, n) {
  const v = inEntry(s, f, e, n); if (v === null) return !['Water', 'Coffee', 'Tea'].includes(e.DrinkType); if ((COLUMN[n] && num(e[COLUMN[n]], null) !== null) || e.FoodID || !e.RecipeID) return false;
  const x = inRecipe(s, f, s.get('Recipes', e.RecipeID), n); return x.known < x.total;
}
export const log = (s, id, from, to = '9999') => s.where('FoodLog', (e) => mine(s, id)(e) && asDay(e.EatenAt) >= from && asDay(e.EatenAt) <= to).sort((a, b) => a.EatenAt - b.EatenAt);
export const setting = (s, k) => s.where('Settings', { SettingKey: k })[0] ?? null;
export const quiet = (s) => setting(s, 'food-no-numbers')?.SettingValue === 'true';
export const QUIET = { headline: 'Numbers are off', lines: [{ label: 'Why', value: 'You turned on Food without numbers.' }], steps: ['Turn numbers back on in Food without numbers, on the Food log tab.'] };

// ---- Prices ----
/** Grams in a package, using the food for counts. */
export const packGrams = (food, p) => { const u = key(p.PackageUnit); if (['fl oz', 'pt', 'qt', 'gal', 'ml'].includes(u) || u === 'l') return num(p.PackageQuantity) * VOLUME[u] * (food?.GramsPerCup ?? 237); return grams(food, p.PackageQuantity, u === 'count' ? '' : u); };
export const pricesOf = (s, food) => (food?.ProductID ? s.where('ProductPrices', { ProductID: food.ProductID }).filter((p) => p.EstablishmentID && p.PackageQuantity).sort((a, b) => b.PriceDate - a.PriceDate) : []);
/** The newest price at each store. */
export const byStore = (s, food) => { const m = new Map(); for (const p of pricesOf(s, food)) if (!m.has(p.EstablishmentID)) m.set(p.EstablishmentID, p); return m; };
export const perGram = (food, p) => { const g = packGrams(food, p); return g ? num(p.Price) / g : null; };
export const costOf = (s, food, g) => { const p = pricesOf(s, food)[0]; const x = p ? perGram(food, p) : null; return x === null || g === null ? null : x * g; };
export function recipeCost(s, r) { const l = s.where('RecipeIngredients', { RecipeID: r.ID }).filter((i) => !i.IsOptional); let cost = 0; let priced = 0; for (const i of l) { const f = s.get('Foods', i.FoodID); const c = f ? costOf(s, f, ingGrams(s, i)) ?? (f.IsStaple ? 0.05 : null) : null; if (c !== null) { cost += c; priced++; } } return { cost, priced, total: l.length, each: cost / Math.max(1, num(r.Servings, 1)) }; }

// ---- The allergy check ----
/** One allergy's words: the shipped lists for the nine major allergens, plus names saved with it and its names in other languages. */
const kindsFor = (s, al) => { const more = [...String(al.LabelNamesText ?? '').split('\n'), ...(al.ID ? s.where('AllergenNames', { AllergenID: al.ID }) : []).flatMap((n) => String(n.Name).split(/[()/,]| y | et /))].map((x) => x.trim()).filter((x) => x.length > 2 || /[^\u0000-\u024f]/.test(x)); const l = kindsOf(al.Name); return l.length ? l.map((k, i) => [k, i ? [] : more]) : [[{}, [String(al.Name).trim().replace(/s$/i, ''), ...more]]]; };
const RANK = { has: 6, may: 5, nuts: 4, often: 3, like: 2, coconut: 1, claim: 1 };
/** What some words say about one allergy: the most serious finding, or null. Null is never "safe". */
export const reads = (s, al, text) => kindsFor(s, al).map(([k, more]) => look(text, k, more)).filter(Boolean).sort((a, b) => RANK[b.how] - RANK[a.how])[0] ?? null;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** One finding from words, as { level, text }. The level follows how serious the allergy is and the person's own "may contain" rule. */
export function finding(r, { label, grave, rule }) {
  const top = grave ? 3 : 1; const soft = grave ? 2 : 1;
  return { has: [top, `Has ${label}: "${r.word}".`], may: [rule === 'OK' ? 1 : grave && rule === 'Avoid' ? 3 : soft, `May have ${label}: "${r.word}".${grave && rule === 'Avoid' ? ' The rule on file is to avoid that.' : ''}`], nuts: [soft, `Says "nuts" without saying which. Ask about ${label}.`], often: [soft, `${cap(r.word)}: can be made with ${label}.${grave ? ' Don\'t eat it until you know.' : ' Ask, or read the whole list.'}`], like: [soft, `"${r.word}" looks like ${r.of}. Check the spelling.`], coconut: [soft, `Coconut is not a tree nut for most people. Ask the allergy doctor about it.`], claim: [soft, `"${cap(r.word)}" is a claim, not a promise about traces. Read the label for ${label}.`] }[r.how];
}
/** The words left once "no peanuts" and "peanut-free" are taken out, so "no peanuts, peanut oil" still counts. */
const without = (text, w) => { const x = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return text.replace(new RegExp(`\\b(?:no|without|free of|not)\\s+(?:any\\s+|added\\s+)?${x}(?:s|es)?\\b|\\b${x}s?[- ]free\\b`, 'gi'), ' '); };
const says = (text, w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?\\b`, 'i').test(text);
const PLAIN = ['Produce', 'Meat', 'Dairy'];
/** What a person needs: food allergies that are still active, diets that apply today, and strong dislikes. */
export function needs(s, id) {
  const m = mine(s, id); const now = today();
  const allergies = s.where('Allergies', (a) => m(a) && !a.PetID && a.AllergenType === 'Food' && a.Status !== 'Outgrown' && a.Status !== 'Ruled out');
  const diets = s.where('PersonDiets', (d) => m(d) && !d.PetID && (!d.EndDate || d.EndDate >= now) && (!d.StartDate || d.StartDate <= now));
  return { allergies, diets, dislikes: s.where('FoodPreferences', (p) => m(p) && ['Dislikes', 'Refuses'].includes(p.Feeling)) };
}
const marksOn = (s, et, k) => s.where('AllergenMarks', { EntityType: et, EntityKey: k });
/** Checks words, a food or a recipe for one person. Findings: { level: 3 stop, 2 check first, 1 good to know, text }. Never says "safe". */
export function check(s, id, { text = '', food = null, recipe = null, dish = null } = {}) {
  const out = []; const who = name(s, id); const { allergies, diets, dislikes } = needs(s, id); const add = (level, t) => { if (!out.some((x) => x.text === t)) out.push({ level, text: t }); };
  const parts = recipe ? s.where('RecipeIngredients', { RecipeID: recipe.ID }).sort((a, b) => a.SortOrder - b.SortOrder).map((i) => ({ label: i.Name, food: s.get('Foods', i.FoodID), optional: !!i.IsOptional, swap: s.get('Foods', i.SwapFoodID) })) : food ? [{ label: food.Name, food }] : [];
  const row = recipe ? ['Recipes', recipe] : dish ? ['EventMenuItems', dish] : null; const rowMarks = row ? marksOn(s, ...[row[0], row[1].Key]) : []; const words = [text, dish?.ContainsText, dish?.Name, recipe?.Name].filter(Boolean).join(', ');
  for (const a of allergies) {
    const al = s.get('Allergens', a.AllergenID) ?? (a.Name ? { ID: 0, Name: a.Name } : null); if (!al) continue; const grave = a.AllergyKind !== 'Intolerance' && a.AllergyKind !== 'Sensitivity'; const top = grave ? 3 : 1; const label = key(al.Name); const rule = a.MayContainRule; const say = (r) => finding(r, { label, grave, rule }); let hit = false;
    const own = rowMarks.find((x) => x.AllergenID === al.ID);
    if (own?.Mark === 'Contains') { add(top, `Has ${label}.`); hit = true; } else if (own?.Mark === 'May contain' && a.MayContainRule !== 'OK') { add(grave && rule === 'Avoid' ? 3 : 2, `May have ${label}.`); hit = true; } else if (own?.Mark === 'Not sure') { add(2, `Nobody is sure about ${label}. Ask.`); hit = true; }
    if (!hit && words) { const r = reads(s, al, words); if (r && !(['often', 'claim', 'like'].includes(r.how) && (own?.Mark === 'Free from' || parts.length))) { add(...say(r)); hit = true; } }
    if (!hit && text && grave && foreign(text)) { add(2, `Not in letters I can read. Get it translated, then check for ${label}.`); hit = true; }
    if (!hit && text && grave && (a.Severity === 'Life-threatening' || a.Severity === 'Severe')) { const x = hides(text); if (x) { add(2, `"${cap(x)}" doesn't say what is in it. Ask about ${label}.`); hit = true; } }
    if (!hit && dish && !recipe && !dish.ContainsText && !rowMarks.length && grave) add(2, 'Nobody has said what is in it. Ask.');
    const unread = []; const plain = [];
    for (const p of parts) {
      const mk = p.food ? marksOn(s, 'Foods', p.food.Key).find((x) => x.AllergenID === al.ID) : null; const tx = [p.food?.Name, p.food?.IngredientsText, p.label].filter(Boolean).join(', ');
      const r = mk ? null : reads(s, al, tx); const has = mk?.Mark === 'Contains' || r?.how === 'has';
      if (has) { const fix = p.optional ? ' You can leave it out.' : p.swap ? ` Your swap: ${key(p.swap.Name)}.` : ''; if (fix) add(p.optional ? Math.min(top, 2) : top, `${p.label} has ${label}.${fix}`); else plain.push(p.label); hit = true; } else if (mk && ['May contain', 'Not sure'].includes(mk.Mark) && a.MayContainRule !== 'OK') { add(mk.Mark === 'May contain' && grave && rule === 'Avoid' ? 3 : 2, `${p.label}: ${mk.Mark === 'May contain' ? `may have ${label}` : `check the label for ${label}`}.`); hit = true; } else if (r) { const [n, why] = say(r); add(n, why.includes(`"${key(p.label)}"`) || why.startsWith(p.label) ? why : `${p.label}: ${why}`); hit = true; } else if (!mk && grave && !p.food?.IsStaple && !PLAIN.includes(p.food?.StoreSection)) unread.push(p.label);
    }
    if (plain.length) add(top, plain.length === 1 && key(plain[0]) === label ? `Has ${label}.` : `Has ${label}: ${plain.join(', ')}.`);
    if (unread.length && a.MayContainRule !== 'OK') add(2, `Read the label for ${label}: ${unread.slice(0, 4).join(', ')}${unread.length > 4 ? ` and ${unread.length - 4} more` : ''}.`);
  }
  for (const d of diets) {
    const diet = s.get('Diets', d.DietID); if (!diet) continue; const soft = d.Strictness !== 'Always';
    for (const r of s.where('DietRules', { DietID: diet.ID, Rule: 'Avoid' })) { if (r.AllergenID && allergies.some((a) => a.AllergenID === r.AllergenID)) continue; const l = [...String(r.LabelWordsText ?? '').split('\n'), ...(r.LabelWordsText ? [] : String(r.WhatText).split(/,| and /))].map((x) => key(x).trim()).filter((x) => x.length > 2); const tx = [words, ...parts.map((p) => `${p.food?.Name ?? ''}, ${p.food?.IngredientsText ?? ''}, ${p.label}`)].join(', '); const x = l.find((y) => says(without(tx, y), y)); if (x) add(soft ? 1 : 2, `Has ${x}. ${who}'s diet: ${key(diet.Name)}${soft ? `, ${key(d.Strictness)}` : ''}.`); }
  }
  for (const p of dislikes) { const x = key(p.FoodName).replace(/s$/, ''); if (says([words, ...parts.map((q) => q.label)].join(', '), x) || (p.FoodID && parts.some((q) => q.food?.ID === p.FoodID))) add(1, `${who} ${p.Feeling === 'Refuses' ? 'refuses' : 'doesn\'t like'} ${key(p.FoodName)}.`); }
  return out.sort((a, b) => b.level - a.level);
}
export const verdict = (l) => (!l.length ? 'Not cleared' : { 3: 'No', 2: 'Check first', 1: 'See the note' }[l[0].level]);
/** The answer for one person, in words that never read as "safe". */
export function answer(s, id, l) {
  const a = needs(s, id).allergies.map((x) => key(s.get('Allergens', x.AllergenID)?.Name ?? x.Name)); if (l.length) return [verdict(l), l.map((y) => y.text).join(' ')];
  return a.length ? ['Not cleared', `I looked for ${a.join(', ')} by the names I know and found none. That doesn't mean it's safe.`] : ['No food allergy on file', 'Nothing was checked for this person.'];
}
/** The worst answer for a group of people. */
export const worst = (s, ids, x) => Math.max(0, ...ids.map((id) => check(s, id, x)[0]?.level ?? 0));

// ---- Pantry ----
export const onHand = (s) => s.where('PantryItems', (p) => p.Status === 'On hand');
/** Free to cook with: not saved for something, and not one person's own food unless the meal is only for them. */
export const spare = (p, only = null) => !p.SavedForText && (!p.ForPersonID || p.ForPersonID === only);
export const daysLeft = (p) => (p.ExpirationDate?.length === 10 ? daysBetween(today(), p.ExpirationDate) : null);
/** The same food by link, or by the exact same name. */
export const isFood = (p, f) => !!f && (p.FoodID === f.ID || (!p.FoodID && key(p.Name) === key(f.Name)));
export const stockGrams = (s, foodId) => { let g = 0; let some = false; for (const p of onHand(s)) if (!p.SavedForText && isFood(p, s.get('Foods', foodId))) { some = true; const x = grams(s.get('Foods', foodId), num(p.Quantity, 1), p.Unit); g += x ?? 0; } return some ? g : null; };
/** How a recipe fits the kitchen today. */
export function fits(s, r, only = null) { const l = s.where('RecipeIngredients', { RecipeID: r.ID }).filter((i) => !i.IsOptional); const missing = []; const soon = []; const pantry = onHand(s).filter((p) => spare(p, only)); for (const i of l) { const f = s.get('Foods', i.FoodID); const have = pantry.filter((p) => isFood(p, f) || (i.SwapFoodID && p.FoodID === i.SwapFoodID)); if (!have.length && !f?.IsStaple) missing.push(i.Name); const d = have.map(daysLeft).filter((x) => x !== null && x >= 0); if (d.length && Math.min(...d) <= 3) soon.push(f?.Name ?? i.Name); } return { missing, soon, total: l.length }; }

// ---- Guides, from the FoodKeeping, FoodSeasons, NutrientGuidelines and AllergenNames rows ----
const wordsOf = (t) => key(t).split(/[^a-z]+/).filter((x) => x.length > 2).map((x) => (/ss$/.test(x) ? x : x.replace(/s$/, '')));
/** The keeping rows that match what was typed, best first. */
const NOISE = new Set('the and with for from fridge freezer overnight still good left out some old day days safe eat can this that how long does last keep'.split(' '));
export const guideFor = (s, text) => { const w = wordsOf(text).filter((x) => !NOISE.has(x)); return s.all('FoodKeeping').map((k) => { const own = new Set(wordsOf(`${k.FoodName} ${k.SearchWords ?? ''}`)); const phrases = String(k.SearchWords ?? '').split('\n').filter((x) => x.includes(' ') && key(text).includes(key(x))).length; return { k, n: w.filter((x) => own.has(x)).length + phrases * 2 }; }).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.k); };
// Words around a food that don't change which food it is, and words that say how it is now.
const ASKED = new Set(`${[...NOISE].join(' ')} a an is it its are was were my our your i we me he she they of in on at to by do did should would could will be been if so or not than then too very really what which when where who about after before since until ago today yesterday tonight tomorrow morning night monday tuesday wednesday thursday friday saturday sunday week weeks month months year years hour hours one two three four five six seven eight nine ten couple few store bought homemade plain good okay ok fine bad safely eating ate use used using have has had got get made make making put kept keeping keeps lasts lasting long storage stored store shelf counter pantry refrigerator refrigerate refrigerated refrigerating freeze freezing spoil spoiled spoils spoiling expire expired expires smell smells smelled funny weird look looks pink color undercooked rare bloody temp temperature degrees internal inside cook cooking thaw thawed thawing defrost defrosted defrosting reheat piece pieces bowl container package pack bag box still more much many max maximum days please food tupperware sell date past open opened leftover leftovers left raw uncooked fresh frozen cooked reheated grilled roasted roast baked boiled steamed`.split(/\s+/));
const COOKED = /\b(?:cooked|left ?overs?|reheat\w*|grilled|roasted|baked|boiled|steamed|fried)\b/; const RAW = /\b(?:raw|uncooked|undercooked)\b/;
const flatWords = (t) => key(t).split(/[^a-z]+/).filter(Boolean).map((x) => (x.length > 3 && !/ss$/.test(x) ? x.replace(/(ch|sh|to)es$/, '$1').replace(/ies$/, 'y').replace(/s$/, '') : x));
const SKIP_WORDS = new Set([...ASKED].flatMap((x) => [x, ...flatWords(x)])); const core = (t) => flatWords(t).filter((x) => !SKIP_WORDS.has(x));
/** Kinds where the rest of the name doesn't matter: every soup keeps the same. Not when it is a mix, a dough or a sauce. */
const HEADS = /\b(?:soups?|stews?|chili|chowder|pizzas?|casseroles?)\b/; const NOT_HEAD = /\b(?:mix|powder|dough|sauce|dry|canned|can|crust|seasoning|packet|peppers?|flakes|crisp|oil)\b/;
/**
 * The guide's own rows for what was typed, and only those: never a food that merely shares a word.
 * sure: rows named exactly so. kinds: more than one kind has that name in it, so the person picks. near: listed foods inside a longer name.
 */
export function lookUpFood(s, text) {
  const t = key(text); const rows = s.all('FoodKeeping').filter((x) => x.CookToF || x.CookText || x.FridgeText || x.FreezerText || x.PantryDays).map((k) => ({ k, says: [k.FoodName, ...String(k.SearchWords ?? '').split('\n')].filter(Boolean).map((p) => ({ full: flatWords(p).join(' '), core: core(p).join(' ') })) }));
  const cooked = COOKED.test(t); const raw = !cooked && RAW.test(t); const state = (l) => l.filter(({ k }) => (cooked ? k.FoodState === 'Cooked or leftover' : raw ? k.FoodState !== 'Cooked or leftover' : true)).map((x) => x.k).sort((a, b) => (a.FoodState === 'Cooked or leftover' ? 1 : 0) - (b.FoodState === 'Cooked or leftover' ? 1 : 0)); const none = { sure: [], kinds: [], near: [] };
  const mine = core(t); const said = mine.join(' '); const padded = ` ${flatWords(t).join(' ')} `; const inside = (p) => p.full && padded.includes(` ${p.full} `);
  if (!said) { const l = rows.filter((x) => x.says.some((p) => p.full && p.full !== 'cooked' && inside(p))); return l.length ? { ...none, sure: l.map((x) => x.k) } : none; }
  // The whole name first, as in "fried chicken" or "roast beef", when nothing else was said about it.
  const whole = rows.filter((x) => x.says.some((p) => p.core === said && p.full !== p.core && inside(p))); if (whole.length) return { ...none, sure: whole.map((x) => x.k) };
  const sure = state(rows.filter((x) => x.says.some((p) => p.core === said))); if (sure.length) return { ...none, sure };
  if (HEADS.test(t) && !NOT_HEAD.test(t)) { const h = flatWords(HEADS.exec(t)[0])[0]; const l = rows.filter((x) => x.k.FoodState === 'Cooked or leftover' && x.says.some((p) => p.core === (h === 'chowder' ? 'soup' : h))); if (l.length) return { ...none, sure: l.map((x) => x.k) }; }
  const kinds = state(rows.filter((x) => { const own = new Set(x.says.flatMap((p) => p.core.split(' '))); return mine.every((w) => own.has(w)); })); if (kinds.length > 1) return { ...none, kinds };
  const near = rows.filter((x) => kinds.includes(x.k) || x.says.some((p) => p.core && ` ${said} `.includes(` ${p.core} `)) || (mine.length === 1 && said.length > 4 && x.says.some((p) => !p.core.includes(' ') && oneOff(p.core, said)))).map((x) => x.k.FoodName);
  return { ...none, near: [...new Set(near)].slice(0, 3) };
}
const oneOff = (a, b) => { if (a.length < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i); const y = b.slice(i); return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); };
/** What the guide says about one thing in the kitchen: by its food's own link first, then by its name. */
export const keepingOf = (s, p) => {
  const own = s.get('FoodKeeping', s.get('Foods', p.FoodID)?.FoodKeepingID && !p.IsLeftover ? s.get('Foods', p.FoodID).FoodKeepingID : null); if (own) return own; const said = (l) => l.filter((k) => k.AfterPowerCut);
  if (p.IsLeftover) return said(guideFor(s, p.Name)).filter((k) => k.FoodState === 'Cooked or leftover').sort((a, b) => (/^Other/.test(a.FoodName) ? 1 : 0) - (/^Other/.test(b.FoodName) ? 1 : 0))[0] ?? s.byKey('FoodKeeping', 'f1-fk-leftovers') ?? null;
  // "Keep" needs the food itself, not a word it shares: peanut butter pie is not peanut butter.
  const head = wordsOf(p.Name).at(-1); return said(lookUpFood(s, p.Name).sure)[0] ?? said(guideFor(s, p.Name)).find((k) => k.AfterPowerCut !== 'Keep' || wordsOf(`${k.FoodName} ${k.SearchWords ?? ''}`).includes(head)) ?? null;
};
export const cookTo = (k) => [k.CookToF ? `${k.CookToF} °F${k.RestMinutes ? `, then rest ${k.RestMinutes} minutes` : ''}` : null, k.CookText?.replace(/\.$/, '')].filter(Boolean).join('. ');
export const SAFE_LINKS = [{ label: 'Safe temperatures and storage times (FoodSafety.gov)', url: 'https://www.foodsafety.gov' }];
export const keepSource = (l) => ({ line: sourceLine(l), links: [...sourceLinks(l, 2), ...SAFE_LINKS].filter((x, i, a) => a.findIndex((y) => y.url === x.url) === i) });
// The one calendar on hand covers these states. A state's own rows win when there are some.
const NEAR = ['OH', 'MI', 'IN', 'IL', 'WI', 'MN', 'IA', 'MO', 'KS', 'NE', 'SD', 'ND', 'PA', 'NY', 'NJ', 'CT', 'RI', 'MA', 'VT', 'NH', 'ME'];
const inMonths = (m, a, b) => (a <= b ? m >= a && m <= b : m >= a || m <= b);
export function season(s, m) {
  const home = s.where('Homes', (h) => !h.MoveOutDate).sort((a) => (a.HomeUse === 'Main home' ? -1 : 1))[0]; const st = s.get('Addresses', home?.AddressID)?.StateKey ?? home?.StateKey ?? null; const mineRows = st ? s.where('FoodSeasons', { StateKey: st }) : []; const l = mineRows.length ? mineRows : s.where('FoodSeasons', (r) => !r.StateKey); const code = String(st ?? '').slice(-2);
  return { fresh: l.filter((r) => inMonths(m, r.FromMonth, r.UntilMonth)).map((r) => r.FoodName), stored: l.filter((r) => r.KeepsUntilMonth && !inMonths(m, r.FromMonth, r.UntilMonth) && inMonths(m, r.UntilMonth, r.KeepsUntilMonth)).map((r) => r.FoodName), rows: l, region: l[0]?.RegionText ?? null, away: !mineRows.length && !!code && !NEAR.includes(code) };
}
/** The official amount for a person: by age, sex and whether they are pregnant. kind: Aim for or Stay under. */
export function guidelineFor(s, id, nutrientId, kind = 'Aim for') {
  const p = s.get('People', id ?? meId(s)); const age = p?.Birthdate ? Math.floor(daysBetween(p.Birthdate, today()) / 365.2425) : null; const sex = s.where('HealthProfiles', mine(s, id))[0]?.SexAtBirth ?? null; const preg = s.where('Pregnancies', (x) => mine(s, id)(x) && x.Status === 'Expecting').length > 0;
  const l = s.where('NutrientGuidelines', (g) => g.NutrientID === nutrientId && g.GuidelineKind === kind && (age === null || (age >= g.FromAgeYears && age <= (g.ToAgeYears ?? 200))) && (g.AppliesToSex === 'Everyone' || g.AppliesToSex === sex) && (g.LifeStage === 'Any' || (preg && g.LifeStage === 'Pregnant')));
  return l.sort((a, b) => (a.LifeStage === 'Any' ? 1 : 0) - (b.LifeStage === 'Any' ? 1 : 0) || (a.AppliesToSex === 'Everyone' ? 1 : 0) - (b.AppliesToSex === 'Everyone' ? 1 : 0))[0] ?? null;
}export { meId, range };
