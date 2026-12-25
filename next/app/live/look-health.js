// Outside facts for food, fitness and care products; the medical ones are in look-health-2.js. A health question is asked only when the person presses
// the button, and only the bare term leaves. The one thing read by itself is the public recall list, which says nothing about anyone.
// See look-places.js (a lookup), recalls.js (a job) and README.md, "Live data", for the shape.
import { asDay, clock, today } from '../core/dates.js';
import { NoAnswer } from './net.js';
import { https, long, num, plain, round, str } from './keep.js';
import { around, miles, NO_PLACE, spot, titled, zipOf } from './health-near.js';
import { notKnown } from '../modules/food-body.js';
import { readGpx } from '../modules/fit-see.js';
import { lookups as medical, jobs as medicalJobs } from './look-health-2.js';

const DAY = 24 * 60; const digits = (x) => String(x ?? '').replace(/\D/g, ''); const list = (l) => l.filter(Boolean).join(', ');

// ---- Food by barcode: Open Food Facts
const OFF = ['code', 'product_name', 'product_name_en', 'brands', 'quantity', 'serving_size', 'serving_quantity', 'ingredients_text', 'ingredients_text_en', 'allergens_tags', 'traces_tags', 'categories_tags', 'nutriments', 'last_modified_t'].join(',');
const TELLS = { 'en:peanuts': 'Peanuts', 'en:nuts': 'Tree nuts', 'en:eggs': 'Eggs', 'en:milk': 'Milk', 'en:soybeans': 'Soybeans', 'en:wheat': 'Wheat', 'en:fish': 'Fish', 'en:crustaceans': 'Crustacean shellfish', 'en:sesame-seeds': 'Sesame' };
const PARTS = [['Calories', 'energy-kcal', 1], ['Protein', 'proteins', 1], ['Carbohydrate', 'carbohydrates', 1], ['Sugar', 'sugars', 1], ['Added sugar', 'added-sugars', 1], ['Fiber', 'fiber', 1], ['Fat', 'fat', 1], ['Saturated fat', 'saturated-fat', 1], ['Sodium', 'sodium', 1000], ['Potassium', 'potassium', 1000], ['Calcium', 'calcium', 1000], ['Iron', 'iron', 1000], ['Caffeine', 'caffeine', 1000]];
/** The amounts in one serving, or in 100 grams when the package gives no serving. */
export function offNutrients(p) { const n = p?.nutriments ?? {}; const g = num(p?.serving_quantity); const out = {}; for (const [name, k, times] of PARTS) { const per = num(n[`${k}_100g`]); const one = num(n[`${k}_serving`]); const v = g && g > 0 ? one ?? (per === null ? null : (per * g) / 100) : per; if (v !== null && v >= 0 && v * times < 1e5) out[name] = round(v * times, 2); } return { grams: g && g > 0 && g < 5000 ? g : 100, by: g && g > 0 ? str(p.serving_size, 40) : null, n: out }; }
export const foodBarcode = {
  id: 'food-barcode', service: 'open-food-facts', label: 'Look this barcode up', sends: 'only the barcode number.', tools: ['F02/barcode'],
  ask: (v, s) => { const c = digits(v.code); if (c.length < 8 || c.length > 14) return null; return s.where('Foods', { UPC: c }).length || s.where('Products', { UPC: c }).length ? null : { key: c, c }; },
  async get(net, { c }) { const a = await net.json('open-food-facts', `Barcode ${c}`, `https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=${OFF}`); if (!a.product || a.status === 0 || !str(a.product.product_name_en ?? a.product.product_name)) throw new NoAnswer('none', 'That barcode is not in the public list yet. Type the food from its label.'); return a.product; },
  keep(s, { c }, p, w) {
    const x = offNutrients(p); const brand = str(String(p.brands ?? '').split(',')[0], 60); const nm = str(p.product_name_en) ?? str(p.product_name); const cats = Array.isArray(p.categories_tags) ? p.categories_tags : []; const drink = cats.includes('en:beverages') && !cats.includes('en:plant-based-foods');
    const f = w.put('Foods', `off:${c}`, { Name: (brand && !nm.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${nm}` : nm).slice(0, 150), FoodType: drink ? 'Beverage' : 'Food', UPC: c, ServingSize: x.by ? 1 : 100, ServingUnit: x.by ? 'serving' : 'g', ServingDescription: x.by, GramsPerServing: x.grams, IngredientsText: long(p.ingredients_text_en, 3000) ?? long(p.ingredients_text, 3000), DataFrom: 'Open Food Facts', DataDate: num(p.last_modified_t) ? asDay(p.last_modified_t * 1000) : today() });
    for (const [n, v] of Object.entries(x.n)) { const nu = s.one('Nutrients', { Name: n }); if (nu) w.put('FoodNutrients', `off:${c}:${nu.Key}`, { FoodID: f.ID, NutrientID: nu.ID, AmountPerServing: v, IsEstimate: 1 }); }
    // Only what the list says is in it. An empty list is never a promise that something is not.
    for (const [tags, mark] of [[p.traces_tags, 'May contain'], [p.allergens_tags, 'Contains']]) for (const t of Array.isArray(tags) ? tags : []) { const al = TELLS[t] && s.one('Allergens', { Name: TELLS[t] }); if (al) w.put('AllergenMarks', `off:${c}:${al.Key}`, { EntityType: 'Foods', EntityKey: f.Key, AllergenID: al.ID, Mark: mark, SetBy: 'Barcode data', CheckedDate: today() }); }
  },
  show: (p) => ({ headline: `Found: ${str(p.product_name_en) ?? str(p.product_name)}`, credit: 'From Open Food Facts, typed in by volunteers (ODbL). Always read the label on the package.' }),
};

// ---- Food by name: USDA FoodData Central
/** One food from the search, with a usual serving. The amounts there are for 100 grams. */
export function usdaFood(s, f, typed) {
  const ms = (Array.isArray(f.foodMeasures) ? f.foodMeasures : []).filter((m) => num(m.gramWeight) > 0 && str(m.disseminationText) && !/not specified/i.test(m.disseminationText)).sort((a, b) => (num(a.rank) ?? 99) - (num(b.rank) ?? 99)); const m = ms[0]; const m0 = m && /^(\d+(?:\.\d+)?)\s+(.+)$/.exec(m.disseminationText.trim()); const cup = ms.find((x) => /^1 cup\b/i.test(x.disseminationText.trim())); const own = num(f.servingSize) > 0 && /^(g|grm|ml|mlt)$/i.test(f.servingSizeUnit ?? '') ? num(f.servingSize) : null; const g = own ?? num(m?.gramWeight) ?? 100;
  const n = (Array.isArray(f.foodNutrients) ? f.foodNutrients : []).map((x) => [s.one('Nutrients', { USDANumber: String(x.nutrientId) }), num(x.value)]).filter(([nu, v]) => nu && v !== null).map(([nu, v]) => ({ nu, v: round((v * g) / 100, 2) }));
  const by = own ? { ServingSize: 1, ServingUnit: 'serving', ServingDescription: str(f.householdServingFullText, 40) ?? `${own} ${/m/i.test(f.servingSizeUnit) ? 'ml' : 'g'}` } : m ? { ServingSize: m0 ? Number(m0[1]) : 1, ServingUnit: (m0 ? m0[2] : m.disseminationText).slice(0, 40) } : { ServingSize: 100, ServingUnit: 'g' };
  return { n, set: { Name: str(f.brandName) ? `${titled(str(f.brandName, 60))} ${titled(str(f.description, 100)) ?? ''}`.trim() : str(titled(f.description), 150), NicknamesText: typed, FoodType: /^beverages|\bdrink\b/i.test(`${f.foodCategory ?? ''}`) ? 'Beverage' : 'Food', ...by, GramsPerServing: g, GramsPerCup: num(cup?.gramWeight), IngredientsText: long(f.ingredients, 3000), UPC: digits(f.gtinUpc) || null, FDCID: String(f.fdcId), DataFrom: 'USDA', DataDate: /^\d{4}-\d\d-\d\d$/.test(f.publishedDate ?? '') ? f.publishedDate : today() } };
}
export const foodName = {
  id: 'food-name', service: 'usda-fdc', label: 'Look up the food it does not know', sends: 'only the name of that food.', tools: ['F02/log-it'],
  ask: (v, s) => { const q = notKnown(s, v.text)[0]; return q ? { key: q, q } : null; },
  get: (net, { q }) => net.keyed('usda-fdc', `Foods called "${q}"`, 'foods', `/fdc/v1/foods/search?query=${encodeURIComponent(q)}&dataType=${encodeURIComponent('Foundation,SR Legacy,Survey (FNDDS),Branded')}&pageSize=8`),
  show: (a, s, { q }) => ({ headline: `Which one is "${q}"?`, items: (a.foods ?? []).filter((f) => str(f.description)).slice(0, 8).map((f) => { const x = usdaFood(s, f, q); const cal = x.n.find((y) => y.nu.Name === 'Calories'); return { title: x.set.Name, sub: list([`${x.set.ServingSize} ${x.set.ServingUnit}`, cal && s.where('Settings', { SettingKey: 'food-no-numbers' })[0]?.SettingValue !== 'true' ? `${Math.round(cal.v)} calories` : null, `${Math.round(x.set.GramsPerServing)} g`]), label: 'This one', rows: [{ table: 'Foods', set: x.set }, ...x.n.map((y) => ({ table: 'FoodNutrients', set: { FoodID: '@0', NutrientID: y.nu.ID, AmountPerServing: y.v } }))] }; }), none: 'The federal list has nothing by that name. Try a plainer one, or use the label.', credit: 'U.S. Department of Agriculture, FoodData Central.' }),
};

// ---- A recipe from its page: the recipe facts that sites publish for search engines
const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? [x, ...flat(x['@graph'] ?? [])] : []);
const isRecipe = (x) => [x['@type']].flat().includes('Recipe'); const mins = (d) => { const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(String(d ?? '')); const n = m ? Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0; return n || null; };
const stepsOf = (x) => (typeof x === 'string' ? (plain(x, 9000) ?? '').split('\n') : Array.isArray(x) ? x.flatMap(stepsOf) : x && typeof x === 'object' ? stepsOf(x.itemListElement ?? x.text ?? x.name ?? '') : []);
/** { title, serves, ings, steps } from a page, or null when it has no recipe marked up. */
export function recipeOf(page) {
  for (const m of String(page).matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { try { data = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; } } const r = flat(data).find(isRecipe); if (!r) continue;
    const clean = (t) => plain(String(t), 400)?.replace(/\s+/g, ' ') ?? null; const ings = [r.recipeIngredient ?? r.ingredients ?? []].flat().map(clean).filter(Boolean).slice(0, 80); const steps = stepsOf(r.recipeInstructions).map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 2).slice(0, 60); if (!ings.length) continue;
    return { title: clean(r.name ?? 'Recipe'), serves: num(/\d+/.exec(String([r.recipeYield].flat()[0] ?? ''))?.[0]), ings, steps, total: mins(r.totalTime), author: clean([r.author].flat()[0]?.name ?? '') };
  } return null;
}
export const recipeText = (r) => [r.title, ...(r.serves ? [`Serves ${r.serves}`] : []), 'Ingredients', ...r.ings, 'Directions', ...r.steps.map((t, i) => `${i + 1}. ${t.replace(/^\d+[.)]\s*/, '')}`)].join('\n');
export const recipePage = {
  id: 'recipe-page', service: 'web-link', label: 'Read the recipe from that page', sends: 'only the web address you typed.', tools: ['F02/read-a-recipe'],
  ask: (v) => { const url = https(String(v.url ?? '').trim()); return url ? { key: url, url } : null; },
  async get(net, { url }) { const r = recipeOf(await net.text('web-link', `The page ${url.slice(0, 150)}`, url)); if (!r) throw new NoAnswer('none', 'That page does not mark its recipe in a way Seymour can read. Copy the words and paste them instead.'); return r; },
  show: (r) => ({ items: [{ title: r.title, sub: list([`${r.ings.length} ingredients`, `${r.steps.length} steps`, r.total ? `${r.total} minutes` : null, r.author ? `by ${r.author}` : null]), label: 'Use it', set: { text: recipeText(r) } }], credit: 'The recipe belongs to the page it came from. Keep it for your own kitchen.' }),
};

// ---- Food recalls: USDA for meat, poultry and eggs, FDA for the rest
const FSIS = 'https://www.fsis.usda.gov/fsis/api/recall/v/1'; const FDA_FEED = 'https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/food-safety-recalls/rss.xml'; const URGENT = 'Stop using it now'; const RECALL_TOOLS = ['F02/recall-check', 'X/recalls'];
const usDay = (t) => { const x = String(t ?? '').trim(); if (/^\d{4}-\d\d-\d\d/.test(x)) return x.slice(0, 10); if (/^\d{8}$/.test(x)) return `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}`; const m = /^(\d\d?)\/(\d\d?)\/(\d{4})/.exec(x); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : Number.isFinite(Date.parse(x)) ? asDay(Date.parse(x)) : null; };
const sweepOld = (s, w, start, days = 180) => { const used = new Set(s.all('RecallMatches').map((m) => m.RecallID)); const cut = asDay(clock.now() - days * 864e5); w.sweep('Recalls', (r) => r.Key.startsWith(start) && !used.has(r.ID) && (r.IssuedDate ?? '9') < cut); };
/** Lot codes a notice names, one a line, so the lot on a package can be compared with them. */
export const lotsOf = (t) => { const x = String(t ?? ''); const out = new Set(); for (const m of x.matchAll(/\blot(?:s| ?codes?| ?numbers?| ?#| ?no\.?)*\s*:?\s*((?:(?:and |or |, ?|; ?|# ?)*[A-Z]*\d[A-Z0-9-]{2,}\b)+)/gi)) for (const c of m[1].match(/[A-Z]*\d[A-Z0-9-]{2,}/gi) ?? []) out.add(c); return out.size ? [...out].slice(0, 60).join('\n') : null; };
export const meat = {
  id: 'recalls-meat', service: 'fsis', name: 'Meat and poultry recalls', every: DAY, tools: RECALL_TOOLS, needs: () => [{ key: 'active', label: 'Active meat, poultry and egg recalls' }],
  async get(net) { const out = []; for (const [k, t] of [[23, 'Active meat, poultry and egg recalls'], [22, 'Public health alerts for meat, poultry and eggs']]) { const a = await net.json('fsis', t, `${FSIS}?field_recall_type_id=${k}&field_translation_language=en`); if (!Array.isArray(a)) throw new NoAnswer('failed', 'The USDA list did not answer.'); out.push(...a); } return out; },
  keep(s, x, a, w) {
    const cut = asDay(clock.now() - 180 * 864e5); let n = 0;
    for (const r of a) { const date = usDay(r.field_recall_date); const id = str(r.field_recall_number, 40); const title = plain(r.field_title, 300)?.replace(/\s+/g, ' '); if (r.langcode === 'Spanish' || !id || !title || !date || date < cut) continue; n++; const what = plain(r.field_product_items, 1200); const cls = str(r.field_recall_classification, 60); const url = https(r.field_recall_url) ?? 'https://www.fsis.usda.gov/recalls';
      w.put('Recalls', `fsis:${id}`, { CampaignNumber: id, Source: 'USDA', RecallKind: 'Food', Component: title, Summary: what ?? title, Hazard: str(r.field_recall_reason, 200), IssuedDate: date, URL: url, LotNumbers: lotsOf(what), ClassText: cls, SoldWhereText: str(r.field_states, 400), UrgencyLevel: /class i\b|class 1|alert|high/i.test(`${cls} ${r.field_risk_level ?? ''}`) ? URGENT : 'Low risk' }); }
    sweepOld(s, w, 'fsis:'); return n;
  },
};
export const rssItems = (xml) => [...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((m) => { const f = (t) => { const x = new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(m[1])?.[1]; return x === undefined ? null : plain(x.replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), 1500); }; return { title: f('title'), text: f('description'), link: https(f('link')), at: Date.parse(f('pubDate') ?? '') || null }; });
export const fdaNews = {
  id: 'recalls-fda-news', service: 'fda-recalls', name: 'FDA food recalls', every: DAY, tools: RECALL_TOOLS, needs: () => [{ key: 'news', label: 'The newest food recalls' }],
  async get(net) { const l = rssItems(await net.text('fda-recalls', 'The newest food recalls and alerts', FDA_FEED)); if (!l.length) throw new NoAnswer('failed', 'The FDA list did not answer.'); return l; },
  keep(s, x, l, w) {
    const cut = asDay(clock.now() - 180 * 864e5); let n = 0; for (const r of l) { const slug = /([^/]+)\/?$/.exec(r.link ?? '')?.[1]?.slice(0, 140); const day = r.at ? asDay(r.at) : null; if (!slug || !r.title || !day || day < cut) continue; n++;
      w.put('Recalls', `fda-news:${slug}`, { Source: 'FDA', RecallKind: 'Food', Component: r.title.slice(0, 300), Summary: r.text ?? r.title, IssuedDate: day, URL: r.link, LotNumbers: lotsOf(r.text), UrgencyLevel: URGENT }); } sweepOld(s, w, 'fda-news:'); return n;
  },
};
export const fdaReports = {
  id: 'recalls-fda-reports', service: 'openfda', name: 'FDA recall reports with lot numbers', every: DAY, tools: ['F02/recall-check'], needs: () => [{ key: 'food', label: 'Food recall reports' }],
  get: (net) => net.keyed('openfda', 'The newest food recall reports', 'openfda', '/food/enforcement.json?sort=report_date:desc&limit=200'),
  keep(s, x, a, w) { const cut = asDay(clock.now() - 180 * 864e5); let n = 0; for (const r of a.results ?? []) { const day = usDay(r.recall_initiation_date) ?? usDay(r.report_date); const id = str(r.recall_number, 40); if (!id || !day || day < cut || r.status === 'Terminated') continue; n++; w.put('Recalls', `fda:${id}`, { CampaignNumber: id, Source: 'FDA', RecallKind: 'Food', Component: str(r.product_description, 300), Summary: long(r.product_description, 1200), Hazard: long(r.reason_for_recall, 800), IssuedDate: day, URL: 'https://www.accessdata.fda.gov/scripts/ires/index.cfm', LotNumbers: (String(r.code_info ?? '').match(/[A-Z]*\d[A-Z0-9-]{3,}/gi) ?? []).slice(0, 60).join('\n') || null, ClassText: str(r.classification, 40), SoldWhereText: str(r.distribution_pattern, 400), UrgencyLevel: r.classification === 'Class I' ? URGENT : 'Low risk' }); } sweepOld(s, w, 'fda:'); return n; },
};

// ---- Farmers markets and other markets that take SNAP: USDA
const SNAP = 'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0';
export const markets = {
  id: 'farmers-markets', service: 'usda-snap-stores', label: 'Find markets near me', sends: 'the middle of your default place, to about a mile.', tools: ['F02/in-season'],
  ask: (v, s) => { const at = spot(s); return at ? { key: `${at.lat},${at.lon}`, at } : { say: NO_PLACE }; },
  get: (net, { at }) => around(net, 'usda-snap-stores', `Farmers markets near ${at.name}`, SNAP, at, { far: 25, where: "Store_Type LIKE '%armer%'", n: 60 }),
  show: (l, s, { at }) => ({ items: l.map((f) => { const a = f.attributes ?? {}; const p = { lat: num(a.Latitude) ?? num(f.geometry?.y), lon: num(a.Longitude) ?? num(f.geometry?.x) }; return { a, p, d: p.lat === null || p.lon === null ? null : miles(at, p) }; }).filter((x) => str(x.a.Store_Name) && x.d !== null).sort((x, y) => x.d - y.d).slice(0, 15).map(({ a, p, d }) => { const where = list([titled(str(a.Store_Street_Address, 100)), titled(str(a.City, 60)), str(a.State, 2)]); const old = s.where('Establishments', (e) => e.Name === titled(str(a.Store_Name, 120)))[0]; return { title: titled(str(a.Store_Name, 120)), sub: `${d} miles. ${where}`, note: str(a.Incentive_Program, 80) ? `Extra money for SNAP shoppers: ${str(a.Incentive_Program, 80)}` : null, ...(old ? {} : { label: 'Save', rows: [{ table: 'Establishments', set: { Name: titled(str(a.Store_Name, 120)), EstablishmentType: 'Market', AddressText: where, Latitude: p.lat, Longitude: p.lon, AcceptsBenefitCard: 1, HasBenefitMatch: str(a.Incentive_Program) ? 1 : null } }] }) }; }), none: 'No farmers market within 25 miles is on the federal SNAP list. Others may still be there.', credit: 'USDA Food and Nutrition Service: markets approved to take SNAP. Days and hours are not in the list, so check before you go.' }),
};

// ---- Trails and public land: USGS
const TRAILS = 'https://partnerships.nationalmap.gov/arcgis/rest/services/USGSTrails/MapServer/0'; const LANDS = 'https://services.arcgis.com/v01gqwM5QqNysAAi/ArcGIS/rest/services/Public_Access/FeatureServer/0';
/** Pieces of one trail added up. */
export function trailsOf(l) { const by = new Map(); for (const f of l) { const a = f.attributes ?? {}; const n = str(a.name ?? a.NAME, 120); if (!n || a.hikerpedestrian === 'N' || /snowmobile|ohv|atv\b/i.test(n)) continue; const o = by.get(n) ?? { n, mi: 0, by: str(a.primarytrailmaintainer, 80), bike: null, top: str(a.trailsurface, 40) }; o.mi += num(a.lengthmiles) ?? 0; if (a.bicycle === 'Y') o.bike = 1; by.set(n, o); } return [...by.values()].filter((x) => x.mi >= 0.1).sort((a, b) => b.mi - a.mi); }
const place = (v, s) => { const at = spot(s); return at ? { key: `${at.lat},${at.lon}`, at } : { say: NO_PLACE }; }; const known = (s, t, n) => s.where(t, (e) => e.Name === n).length > 0;
export const trails = {
  id: 'trails-near', service: 'usgs-trails', label: 'Find trails near me', sends: 'the middle of your default place, to about a mile.', tools: ['F03/places-to-move'], ask: place,
  get: (net, { at }) => around(net, 'usgs-trails', `Trails near ${at.name}`, TRAILS, at, { far: 8, where: 'name IS NOT NULL', fields: 'name,lengthmiles,hikerpedestrian,bicycle,primarytrailmaintainer', n: 1000, shape: false }),
  show: (l, s) => ({ items: trailsOf(l).slice(0, 15).map((t) => ({ title: t.n, sub: list([`about ${round(t.mi, 1)} miles`, t.by ? `kept by ${titled(t.by)}` : null, t.bike ? 'bikes allowed' : null]), ...(known(s, 'Trails', t.n) ? {} : { label: 'Save', rows: [{ table: 'Trails', set: { Name: t.n, LengthMiles: round(t.mi, 1), BikesAllowed: t.bike, SourceName: 'U.S. Geological Survey', SourceURL: 'https://www.usgs.gov/national-digital-trails', CheckedDate: today() } }] }) })), none: 'No named trail within 8 miles is on the national map. Try the parks.', credit: 'U.S. Geological Survey, The National Map. Check for closures before you go.' }),
};
export const lands = {
  id: 'parks-near', service: 'usgs-public-lands', label: 'Find parks near me', sends: 'the middle of your default place, to about a mile.', tools: ['F03/places-to-move'], ask: place,
  get: (net, { at }) => around(net, 'usgs-public-lands', `Parks and public land near ${at.name}`, LANDS, at, { far: 6, where: "Pub_Access='OA'", fields: 'Unit_Nm,Mang_Name,Des_Tp,SUM_GIS_Acres', n: 300, shape: false, more: { returnCentroid: 'true' } }),
  show: (l, s, { at }) => { const seen = new Set(); return { items: l.map((f) => ({ a: f.attributes ?? {}, p: f.centroid ? { lat: num(f.centroid.y), lon: num(f.centroid.x) } : null })).filter((x) => { const n = str(x.a.Unit_Nm, 120); if (!n || /^(unknown|none|n\/a)/i.test(n) || seen.has(n) || /easement|right.of.way/i.test(n)) return false; seen.add(n); return true; }).map((x) => ({ ...x, d: x.p?.lat ? miles(at, x.p) : null })).sort((a, b) => (a.d ?? 99) - (b.d ?? 99)).slice(0, 15).map(({ a, p, d }) => ({ title: str(a.Unit_Nm, 120), sub: list([d === null ? null : `${d} miles`, num(a.SUM_GIS_Acres) ? `${Math.max(1, Math.round(a.SUM_GIS_Acres)).toLocaleString('en-US')} acres` : null, 'open to the public']), ...(known(s, 'Establishments', str(a.Unit_Nm, 120)) ? {} : { label: 'Save', rows: [{ table: 'Establishments', set: { Name: str(a.Unit_Nm, 120), EstablishmentType: 'Park', Latitude: p?.lat ?? null, Longitude: p?.lon ?? null } }] }) })), none: 'No open public land within 6 miles is on the federal map.', credit: 'U.S. Geological Survey, Protected Areas Database (PAD-US). Rules, hours and fees are set by each park.' }; },
};

// ---- Exercises: wger
const GROUPS = { Arms: 8, Legs: 9, Abs: 10, Chest: 11, Back: 12, Shoulders: 13, Calves: 14, Cardio: 15 }; const GROUP_OF = [[/biceps|triceps|forearm|elbow|wrist|hand|arm/i, 'Arms'], [/calf|calves|ankle|foot|shin/i, 'Calves'], [/quad|hamstring|glute|hip|thigh|knee|leg/i, 'Legs'], [/abdom|core|belly|\babs?\b|oblique/i, 'Abs'], [/chest|pector/i, 'Chest'], [/back|spine|lat\b/i, 'Back'], [/shoulder|neck|deltoid|trap/i, 'Shoulders'], [/heart|cardio|whole/i, 'Cardio']];
export const groupFor = (t) => GROUP_OF.find(([re]) => re.test(t ?? ''))?.[1] ?? null;
export const exercises = {
  id: 'exercise-more', service: 'wger', label: 'Look for more exercises', sends: 'only the kind of exercise, such as Legs.', tools: ['F03/find-exercise'],
  ask: (v, s) => { const g = groupFor(s.get('Anatomy', v.part)?.Name) ?? groupFor(v.q); return g ? { key: `${g}|${v.q ?? ''}`, g, q: String(v.q ?? '').trim().toLowerCase() } : { say: 'Pick a part of the body first.' }; },
  get: (net, { g }) => net.json('wger', `Exercises for ${g.toLowerCase()}`, `https://wger.de/api/v2/exerciseinfo/?format=json&language__code=en&category=${GROUPS[g]}&limit=60`),
  show: (a, s, { g, q }) => {
    const l = (a.results ?? []).map((e) => { const t = (e.translations ?? []).find((x) => x.language === 2); return { e, n: str(t?.name, 120), how: plain(t?.description, 3000), by: str(t?.license_author, 80) }; }).filter((x) => x.n && x.how && x.how.length > 30 && !known(s, 'FitnessExercises', x.n)); const hit = q && !groupFor(q) ? l.filter((x) => `${x.n} ${x.how}`.toLowerCase().includes(q)) : l;
    return { items: (hit.length ? hit : l).slice(0, 15).map((x) => ({ title: x.n, url: `https://wger.de/en/exercise/${x.e.id}/view/`, sub: list([(x.e.equipment ?? []).map((y) => str(y.name, 40)?.replace(/ \(.*\)$/, '').toLowerCase()).filter(Boolean).join(' or ') || 'no equipment listed', x.e.images?.length ? 'pictures on its page' : null]), note: `${x.how.replace(/\s+/g, ' ').slice(0, 160)}${x.how.length > 160 ? '...' : ''}`, label: 'Add it', rows: [{ table: 'FitnessExercises', set: { Name: x.n, ExerciseType: g === 'Cardio' ? 'Cardio' : 'Strength', Instructions: x.how, MeasuredBy: g === 'Cardio' ? 'Time' : 'Reps and weight', SourceName: `wger${x.by ? `, by ${x.by}` : ''}`, SourceURL: `https://wger.de/en/exercise/${x.e.id}/view/`, License: str(x.e.license?.short_name, 40) ?? 'CC BY-SA 4.0', ...(https(x.e.images?.[0]?.image) ? { ImageURL: https(x.e.images[0].image) } : {}) } }, ...(s.where('Anatomy', (y) => groupFor(y.Name) === g).slice(0, 1).map((y) => ({ table: 'ExerciseAnatomy', set: { FitnessExerciseID: '@0', AnatomyID: y.ID, Role: 'Primary' } })))] })), credit: 'From wger, written by its volunteers (CC BY-SA). Nobody at Seymour has checked these. If a move hurts, stop.' };
  },
};

// ---- UV and air for the day
const UV = 'https://data.epa.gov/dmapservice/getEnvirofactsUVHOURLY/ZIP'; const dayRow = (s) => { const h = s.where('SavedPlaces', { IsDefault: 1 })[0]; return s.where('WeatherForecasts', (f) => f.PeriodType === 'Day' && asDay(f.ForecastFor) === today() && (!h || f.SavedPlaceID === h.ID) && f.Provider !== 'My guess')[0] ?? null; };
/** [{ hour, uv }] from "Dec/25/2026 11 AM" rows. */
export const uvHours = (a) => (Array.isArray(a) ? a : []).map((r) => { const m = /(\d{1,2})\s*(AM|PM)\s*$/i.exec(r.DATE_TIME ?? ''); const uv = num(r.UV_VALUE); return m && uv !== null ? { hour: (Number(m[1]) % 12) + (/pm/i.test(m[2]) ? 12 : 0), uv } : null; }).filter(Boolean).sort((x, y) => x.hour - y.hour);
const clock12 = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`; const NO_ZIP = 'Save your ZIP code as your place under Weather first.';
export const uvToday = {
  id: 'uv-today', service: 'epa-uv', label: 'Get today\'s UV by the hour', sends: 'only your ZIP code.', tools: ['F04/sunscreen', 'F03/best-window'],
  ask: (v, s) => { const zip = zipOf(s); return zip ? { key: `${zip}:${today()}`, zip } : { say: NO_ZIP }; },
  async get(net, { zip }) { const l = uvHours(await net.json('epa-uv', `The UV index for ZIP ${zip}`, `${UV}/${zip}/JSON`)); if (!l.length) throw new NoAnswer('none', 'The EPA has no UV forecast for that ZIP.'); return l; },
  keep(s, x, l, w) { const r = dayRow(s); if (r) w.put('WeatherForecasts', r.Key, { UVIndex: Math.max(...l.map((y) => y.uv)) }); },
  show: (l) => { const top = Math.max(...l.map((x) => x.uv)); const high = l.filter((x) => x.uv >= 3); return { headline: `Today's highest UV: ${top}`, items: top > 0 ? [{ title: `UV ${top} at ${clock12(l.find((x) => x.uv === top).hour)}`, sub: high.length ? `3 or more from ${clock12(high[0].hour)} to ${clock12(high.at(-1).hour + 1)}: protect skin and eyes then` : 'Below 3 all day', label: 'Use it', set: { uv: top } }] : undefined, lines: l.filter((x) => x.uv > 0).map((x) => ({ label: clock12(x.hour), value: String(x.uv) })), credit: 'Forecast by the EPA and the National Weather Service.' }; },
};
const POLLUTANT = { 'PM2.5': 'Fine particles', PM10: 'Coarse particles', O3: 'Ozone', OZONE: 'Ozone' };
export const air = {
  id: 'air-today', service: 'airnow', label: 'Get the air quality forecast', sends: 'only your ZIP code.', tools: ['F03/best-window'],
  ask: (v, s) => { const zip = zipOf(s); return zip ? { key: `${zip}:${today()}`, zip } : { say: NO_ZIP }; },
  get: (net, { zip }) => net.keyed('airnow', `The air quality forecast for ZIP ${zip}`, 'airnow', `/aq/forecast/zipCode/?format=application/json&zipCode=${zip}&date=${today()}&distance=50`),
  keep(s, x, a, w) { const h = s.where('SavedPlaces', { IsDefault: 1 })[0]; for (const [day, r] of worst(a)) for (const f of s.where('WeatherForecasts', (y) => y.PeriodType === 'Day' && y.SavedPlaceID === h?.ID && asDay(y.ForecastFor) === day && y.Provider !== 'My guess')) w.put('WeatherForecasts', f.Key, { AirQualityIndex: r.aqi, MainPollutant: POLLUTANT[r.what] ?? 'Other' }); },
  show: (a) => ({ lines: [...worst(a)].map(([day, r]) => ({ label: day, value: `${r.aqi}, ${r.name ?? 'no word for it'}`, note: `${POLLUTANT[r.what] ?? r.what}, near ${r.area}` })), headline: worst(a).size ? 'The air for the next days' : 'No air forecast for that ZIP today', credit: 'AirNow: state, local and tribal air agencies with the EPA. Forecasts are preliminary.' }),
};
/** The worst reading for each day: that is the one that counts. */
export function worst(a) { const by = new Map(); for (const r of Array.isArray(a) ? a : []) { const day = usDay(r.DateForecast); const aqi = num(r.AQI); if (!day || aqi === null || aqi < 0) continue; if (!by.has(day) || by.get(day).aqi < aqi) by.set(day, { aqi, what: String(r.ParameterName ?? '').toUpperCase(), name: str(r.Category?.Name, 40), area: str(r.ReportingArea, 60) }); } return by; }

// ---- Soap, lotion and makeup by barcode: Open Beauty Facts
const KINDS = [['toothpaste', 'Toothpaste'], ['mouthwash', 'Mouthwash'], ['shampoo', 'Shampoo'], ['conditioner', 'Conditioner'], ['deodorant', 'Deodorant'], ['sunscreen', 'Sunscreen'], ['sun-', 'Sunscreen'], ['shower-gel', 'Body wash'], ['soap', 'Soap'], ['lotion', 'Lotion'], ['makeup', 'Makeup'], ['nail', 'Nail care'], ['perfume', 'Scent'], ['shav', 'Shaving'], ['hair', 'Hair care'], ['face', 'Skin care'], ['cream', 'Skin care']];
export const beautyBarcode = {
  id: 'beauty-barcode', service: 'open-beauty-facts', label: 'Look this barcode up', sends: 'only the barcode number.', tools: ['F04/check-a-label', 'F04/open-or-finish'],
  ask: (v) => { const c = digits(v.code); return c.length >= 8 && c.length <= 14 ? { key: c, c } : null; },
  async get(net, { c }) { const a = await net.json('open-beauty-facts', `Barcode ${c}`, `https://world.openbeautyfacts.org/api/v2/product/${c}.json?fields=code,product_name,product_name_en,brands,quantity,ingredients_text,ingredients_text_en,categories_tags,last_modified_t`); if (!a.product || a.status === 0) throw new NoAnswer('none', 'That barcode is not in the public list yet. Paste the ingredients from the package.'); return a.product; },
  show: (p, s, { c }) => {
    const nm = str(p.product_name_en) ?? str(p.product_name) ?? 'A product with no name'; const brand = str(String(p.brands ?? '').split(',')[0], 60); const full = brand && !nm.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${nm}` : nm; const ing = long(p.ingredients_text_en, 4000) ?? long(p.ingredients_text, 4000); const cats = (Array.isArray(p.categories_tags) ? p.categories_tags : []).join(' '); const type = KINDS.find(([k]) => cats.includes(k))?.[1] ?? 'Other'; const text = ing?.replace(/[_*]/g, ''); const had = s.where('Products', { UPC: c })[0];
    const ids = text ? s.all('Ingredients').filter((i) => [i.Name, ...String(i.LabelNamesText ?? '').split('\n')].some((n) => n && `,${text.toLowerCase()},`.replace(/\s*[,;.()/]\s*/g, ',').includes(`,${n.toLowerCase().replace(/\s*\(.*\)/, '')},`))) : [];
    return { items: [...(text ? [{ title: full, sub: str(p.quantity, 40), note: `${text.slice(0, 200)}${text.length > 200 ? '...' : ''}`, label: 'Check these', set: { text, name: full } }] : [{ title: full, sub: 'No ingredients typed in for this one yet' }]), ...(had ? [] : [{ title: `Put ${full} on my shelf`, sub: 'With its barcode and the ingredients Seymour knows', label: 'Add', rows: [{ table: 'Products', set: { Name: full.slice(0, 150), UPC: c, ProductType: 'Personal care', IngredientsText: text ?? null, DataSourceName: 'Open Beauty Facts', DataSourceURL: `https://world.openbeautyfacts.org/product/${c}` } }, { table: 'CareProducts', set: { Name: full.slice(0, 150), BrandName: brand, ProductID: '@0', ProductType: type, Status: 'Unopened' } }, ...ids.map((i, n) => ({ table: 'ProductIngredients', set: { ProductID: '@0', IngredientID: i.ID, SortOrder: n + 1 } }))] }])], credit: 'From Open Beauty Facts, typed in by volunteers (ODbL). Formulas change, so read the package.' };
  },
};

// ---- The weather a run or walk had: the nearest National Weather Service station, which keeps about a week
export const routeWeather = {
  id: 'route-weather', service: 'nws', label: 'Get the weather for then', sends: 'where the route started, to about a mile, and the hour. Never the route.', tools: ['F03/read-a-route'],
  ask: (v) => { if (!String(v.text ?? '').trim()) return null; const p = readGpx(v.text).pts[0]; if (!p?.time) return { say: 'This file has no times in it.' }; if (clock.now() - p.time > 6 * 864e5) return { say: 'The Weather Service keeps only the last week. This one is older.' }; const at = { lat: round(p.lat, 2), lon: round(p.lon, 2) }; return { key: `${at.lat},${at.lon},${Math.round(p.time / 36e5)}`, at, t: p.time }; },
  async get(net, { at, t }) {
    const words = 'The weather where the route started'; const q = (await net.json('nws', words, `https://api.weather.gov/points/${at.lat},${at.lon}`)).properties; if (!/^[A-Z]{3}$/.test(q?.gridId ?? '')) throw new NoAnswer('none', 'The Weather Service covers the United States only.'); const l = (await net.json('nws', words, `https://api.weather.gov/gridpoints/${q.gridId}/${Number(q.gridX)},${Number(q.gridY)}/stations?limit=3`)).features ?? [];
    for (const f of l.slice(0, 2)) { const id = str(f.properties?.stationIdentifier, 12); if (!/^[A-Z0-9]+$/.test(id ?? '')) continue; const iso = (x) => new Date(x).toISOString().replace(/\.\d+Z$/, 'Z'); const o = ((await net.json('nws', words, `https://api.weather.gov/stations/${id}/observations?start=${iso(t - 54e5)}&end=${iso(t + 54e5)}&limit=20`)).features ?? []).map((x) => x.properties).filter((x) => num(x?.temperature?.value) !== null).sort((a, b) => Math.abs(Date.parse(a.timestamp) - t) - Math.abs(Date.parse(b.timestamp) - t))[0]; if (o) return { f: Math.round(o.temperature.value * 1.8 + 32), sky: str(o.textDescription, 60), at: str(o.timestamp, 40), name: str(f.properties.name, 80) }; } throw new NoAnswer('none', 'No station near there reported that hour.');
  },
  show: (o, s, { t }) => ({ items: [{ title: `${o.f} \u00b0F${o.sky ? `, ${o.sky.toLowerCase()}` : ''}`, sub: o.name, label: 'Use it', set: { wx: { at: t, f: o.f, sky: o.sky } } }], credit: 'Measured by the National Weather Service or a station it lists.' }),
};

export const jobs = [meat, fdaNews, fdaReports, ...medicalJobs];
export const lookups = [foodBarcode, foodName, recipePage, markets, trails, lands, exercises, uvToday, air, beautyBarcode, routeWeather, ...medical];
