// The thinking behind Dietary: amounts, nutrients, prices, the allergy check and the shipped food guides. Not a module.
import { asDay, daysBetween, today } from '../core/dates.js';
import { meId, mine, name, num, range } from './health.js';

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
const FR = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [1 / 2, '1/2'], [2 / 3, '2/3'], [3 / 4, '3/4'], [1, '']];
/** 1.33 becomes "1 1/3", the way a measuring cup says it. */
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
const wordsFor = (a) => [key(a.Name).replace(/s$/, ''), ...String(a.LabelNamesText ?? '').split('\n').map((x) => key(x).trim())].filter((x) => x.length > 2);
const says = (text, w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?\\b`, 'i').test(text);
const PLAIN = ['Produce', 'Meat', 'Dairy'];
/** What a person needs: food allergies that are still active, diets that apply today, and strong dislikes. */
export function needs(s, id) {
  const m = mine(s, id); const now = today();
  const allergies = s.where('Allergies', (a) => m(a) && a.AllergenType === 'Food' && a.Status !== 'Outgrown' && a.Status !== 'Ruled out');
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
    const al = s.get('Allergens', a.AllergenID); if (!al) continue; const grave = a.AllergyKind !== 'Intolerance' && a.AllergyKind !== 'Sensitivity'; const top = grave ? 3 : 1; const label = key(al.Name); const w = wordsFor(al); let hit = false;
    const own = rowMarks.find((x) => x.AllergenID === al.ID);
    if (own?.Mark === 'Contains') { add(top, `Has ${label}.`); hit = true; } else if (own?.Mark === 'May contain' && a.MayContainRule !== 'OK') { add(2, `May have ${label}.`); hit = true; } else if (own?.Mark === 'Not sure') { add(2, `Nobody is sure about ${label}. Ask.`); hit = true; }
    if (!hit && words) { const x = w.find((y) => says(words, y)); if (x && !new RegExp(`(no|without|free of|not)\\s+${x}`, 'i').test(words) && !says(words, `${x}-free`)) { add(top, /may contain|made in|shared/i.test(words) ? `Mentions "${x}" (${label}).` : `Has ${label}: "${x}".`); hit = true; } }
    const unread = []; const plain = [];
    for (const p of parts) {
      const mk = p.food ? marksOn(s, 'Foods', p.food.Key).find((x) => x.AllergenID === al.ID) : null; const tx = [p.food?.Name, p.food?.IngredientsText, p.label].filter(Boolean).join(', ');
      const has = mk?.Mark === 'Contains' || (!mk && w.some((y) => says(tx, y)) && !(al.Name === 'Milk' && /oat milk|almond milk|soy milk/i.test(tx)));
      if (has) { const fix = p.optional ? ' You can leave it out.' : p.swap ? ` Your swap: ${key(p.swap.Name)}.` : ''; if (fix) add(p.optional ? Math.min(top, 2) : top, `${p.label} has ${label}.${fix}`); else plain.push(p.label); hit = true; } else if (mk && ['May contain', 'Not sure'].includes(mk.Mark) && a.MayContainRule !== 'OK') { add(2, `${p.label}: ${mk.Mark === 'May contain' ? `may have ${label}` : `check the label for ${label}`}.`); hit = true; } else if (!mk && grave && !p.food?.IsStaple && !PLAIN.includes(p.food?.StoreSection)) unread.push(p.label);
    }
    if (plain.length) add(top, plain.length === 1 && key(plain[0]) === label ? `Has ${label}.` : `Has ${label}: ${plain.join(', ')}.`);
    if (unread.length && a.MayContainRule !== 'OK') add(2, `Read the label for ${label}: ${unread.slice(0, 4).join(', ')}${unread.length > 4 ? ` and ${unread.length - 4} more` : ''}.`);
  }
  for (const d of diets) {
    const diet = s.get('Diets', d.DietID); if (!diet) continue; const soft = d.Strictness !== 'Always';
    for (const r of s.where('DietRules', { DietID: diet.ID, Rule: 'Avoid' })) { if (r.AllergenID && allergies.some((a) => a.AllergenID === r.AllergenID)) continue; const l = [...String(r.LabelWordsText ?? '').split('\n'), ...(r.LabelWordsText ? [] : String(r.WhatText).split(/,| and /))].map((x) => key(x).trim()).filter((x) => x.length > 2); const tx = [words, ...parts.map((p) => `${p.food?.Name ?? ''}, ${p.food?.IngredientsText ?? ''}, ${p.label}`)].join(', '); const x = l.find((y) => says(tx, y)); if (x) add(soft ? 1 : 2, `Has ${x}. ${who}'s diet: ${key(diet.Name)}${soft ? `, ${key(d.Strictness)}` : ''}.`); }
  }
  for (const p of dislikes) { const x = key(p.FoodName).replace(/s$/, ''); if (says([words, ...parts.map((q) => q.label)].join(', '), x) || (p.FoodID && parts.some((q) => q.food?.ID === p.FoodID))) add(1, `${who} ${p.Feeling === 'Refuses' ? 'refuses' : 'doesn\'t like'} ${key(p.FoodName)}.`); }
  return out.sort((a, b) => b.level - a.level);
}
export const verdict = (l) => (!l.length ? 'No match found' : { 3: 'No', 2: 'Check first', 1: 'Fine, with a note' }[l[0].level]);
/** The worst answer for a group of people. */
export const worst = (s, ids, x) => Math.max(0, ...ids.map((id) => check(s, id, x)[0]?.level ?? 0));

// ---- Pantry ----
export const onHand = (s) => s.where('PantryItems', (p) => p.Status === 'On hand');
export const daysLeft = (p) => (p.ExpirationDate?.length === 10 ? daysBetween(today(), p.ExpirationDate) : null);
/** The same food by link, or by the exact same name. */
export const isFood = (p, f) => !!f && (p.FoodID === f.ID || (!p.FoodID && key(p.Name) === key(f.Name)));
export const stockGrams = (s, foodId) => { let g = 0; let some = false; for (const p of onHand(s)) if (isFood(p, s.get('Foods', foodId))) { some = true; const x = grams(s.get('Foods', foodId), num(p.Quantity, 1), p.Unit); g += x ?? 0; } return some ? g : null; };
/** How a recipe fits the kitchen today. */
export function fits(s, r) { const l = s.where('RecipeIngredients', { RecipeID: r.ID }).filter((i) => !i.IsOptional); const missing = []; const soon = []; const pantry = onHand(s); for (const i of l) { const f = s.get('Foods', i.FoodID); const have = pantry.filter((p) => isFood(p, f) || (i.SwapFoodID && p.FoodID === i.SwapFoodID)); if (!have.length && !f?.IsStaple) missing.push(i.Name); const d = have.map(daysLeft).filter((x) => x !== null && x >= 0); if (d.length && Math.min(...d) <= 3) soon.push(f?.Name ?? i.Name); } return { missing, soon, total: l.length }; }

// ---- Shipped guides ----
export const TEMPS = [['Chicken, turkey, any poultry', '165 °F', 'chicken turkey duck poultry thigh breast wing'], ['Ground beef, pork or lamb', '160 °F', 'ground beef hamburger burger meatloaf sausage pork'], ['Steaks, chops and roasts', '145 °F, then rest 3 minutes', 'steak chop roast beef pork lamb veal'], ['Fresh ham', '145 °F, then rest 3 minutes', 'ham'], ['Fish', '145 °F, or until it flakes and is not see-through', 'fish salmon cod tuna steelhead trout seafood'], ['Eggs', 'Until the yolk and white are firm', 'egg'], ['Egg dishes', '160 °F', 'egg quiche casserole frittata'], ['Leftovers and casseroles', '165 °F', 'leftover casserole soup chili stew rice pizza']];
// Fridge and freezer times: the federal cold storage chart. [food, fridge days, fridge words, freezer words, search words, freezer months]
export const KEEPS = [['Cooked meat or poultry', 4, '3 to 4 days', '2 to 6 months', 'roast chicken cooked turkey half a chicken leftover meat', 4], ['Soups and stews', 4, '3 to 4 days', '2 to 3 months', 'soup stew chili', 3], ['Pizza', 4, '3 to 4 days', '1 to 2 months', 'pizza', 2], ['Other leftovers', 4, '3 to 4 days', '2 to 3 months, for best taste', 'leftover rice pasta casserole beans vegetables bake', 3], ['Raw chicken or turkey, pieces', 2, '1 to 2 days', '9 months', 'raw chicken thighs breast wings turkey', 9], ['Raw ground meat', 2, '1 to 2 days', '3 to 4 months', 'ground beef turkey pork hamburger', 4], ['Raw steaks, chops and roasts', 5, '3 to 5 days', '4 to 12 months', 'steak chop roast beef pork lamb', 6], ['Bacon', 7, '1 week', '1 month', 'bacon', 1], ['Lunch meat, opened', 5, '3 to 5 days', '1 to 2 months', 'lunch deli meat ham turkey sandwich', 2], ['Hot dogs, opened', 7, '1 week', '1 to 2 months', 'hot dog frankfurter', 2], ['Egg, chicken, tuna or pasta salad', 4, '3 to 4 days', 'Does not freeze well', 'salad egg tuna macaroni', 0], ['Eggs in the shell', 35, '3 to 5 weeks', 'Do not freeze in the shell', 'egg', 0], ['Hard-cooked eggs', 7, '1 week', 'Do not freeze', 'egg boiled', 0], ['Raw fish', 3, '1 to 3 days', '2 to 8 months: fatty fish less, lean fish more', 'fish salmon cod tuna trout steelhead fillets', 3]];
export const guideFor = (text) => { const w = key(text).split(/[^a-z]+/).filter((x) => x.length > 2).map((x) => x.replace(/s$/, '')); return KEEPS.map((k) => ({ k, n: w.filter((x) => key(`${k[0]} ${k[4]}`).includes(x)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.k); };
export const SAFE_LINKS = [{ label: 'Safe temperatures and storage times (FoodSafety.gov)', url: 'https://www.foodsafety.gov' }];
// A general calendar for the Midwest and Northeast. Farms and weather move it a few weeks either way.
const SEASON = { Asparagus: [5, 6], Apples: [8, 11], Beets: [6, 11], Blueberries: [7, 8], Broccoli: [6, 11], 'Brussels sprouts': [9, 12], 'Butternut squash': [9, 12], Cabbage: [6, 12], Carrots: [7, 12], Cauliflower: [8, 11], Cherries: [6, 7], Corn: [7, 9], Cucumbers: [7, 9], Garlic: [7, 10], Grapes: [8, 10], 'Green beans': [7, 9], Kale: [6, 12], Lettuce: [5, 10], Onions: [7, 11], Peaches: [7, 9], Pears: [8, 11], Peas: [6, 7], Peppers: [7, 10], Potatoes: [7, 11], Pumpkins: [9, 11], Radishes: [5, 10], Raspberries: [7, 9], Rhubarb: [4, 6], Spinach: [5, 10], Strawberries: [6, 6], Tomatoes: [7, 10], Zucchini: [6, 9] };
const STORED = ['Apples', 'Beets', 'Butternut squash', 'Cabbage', 'Carrots', 'Garlic', 'Onions', 'Potatoes']; // keep in a cellar through March
export const season = (m) => ({ fresh: Object.entries(SEASON).filter(([, [a, b]]) => m >= a && m <= b).map(([k]) => k), stored: m <= 3 || m === 12 ? STORED : [] });
export { meId, range };
