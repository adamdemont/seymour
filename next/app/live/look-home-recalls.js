// Food, drink and pet food recalls by the brands you keep (openFDA, and FDA's own notices), one look at every official list for a word you type, barcodes, and a store page read for a wish list.
import { asDay, today } from '../core/dates.js';
import { https, num, plain, str, when } from './keep.js';
import { NoAnswer } from './net.js';

const DAY = 24 * 60; const enc = encodeURIComponent; const list = (x) => (Array.isArray(x) ? x : x ? [x] : []); const fdaDay = (x) => (/^\d{8}$/.test(x ?? '') ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}` : null); const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const brandOf = (s, x) => s.get('Brands', x.BrandID ?? s.get('Products', x.ProductID)?.BrandID)?.Name ?? null; const EDIBLE = ['Food', 'Drink', 'Pet supply'];
/** Brand names made of plain words ("Blue", "Nature") would match half the list, so a one-word brand needs three letters and is matched as a whole word. */
const says = (brand, text) => new RegExp(`(^|[^a-z0-9])${esc(brand).replace(/\s+/g, '\\s+').replace(/'/g, '[’\']?')}($|[^a-z0-9])`, 'i').test(text ?? '');
const inName = (s, x) => x.Name; const PET = /\b(?:dogs?|cats?|pets?|puppy|puppies|kittens?|canine|feline|kibble|livestock|poultry feed|birds?eed|bird food|horse feed|animal (?:food|feed))\b/i;
/** What you eat, or a pet eats, by brand: [{ brand, rows: [[table, row]] }]. */
export function foodsByBrand(s) {
  const m = new Map(); const add = (b, table, row) => { if (!b || b.trim().length < 3) return; const k = b.toLowerCase(); if (!m.has(k)) m.set(k, { brand: b, rows: [] }); m.get(k).rows.push([table, row]); };
  for (const f of s.where('PetFoods', (x) => x.IsCurrent)) add(brandOf(s, f), 'PetFoods', f); for (const p of s.where('Products', (x) => EDIBLE.includes(x.ProductType) && x.Status !== 'No longer needed')) add(brandOf(s, p), 'Products', p); return [...m.values()].sort((a, b) => (a.brand < b.brand ? -1 : 1));
}
const words = (t) => new Set(String(t ?? '').toLowerCase().match(/[a-z]{4,}/g) ?? []); const LOOSE = new Set('food foods with brand organic natural flavor flavored ounce ounces pack original classic premium recipe formula adult'.split(' '));
/** A notice that names the brand is about yours only when it also names the kind of thing, or your barcode. A pet food needs a notice about animals. */
export function sameThing(s, brand, table, row, notice) {
  const upc = String(row.UPC ?? '').replace(/\D/g, '').replace(/^0+/, ''); if (upc.length >= 8 && notice.replace(/[^0-9]/g, '').includes(upc)) return ['UPC', 'Likely']; if (!says(brand, notice)) return null; const isPet = table === 'PetFoods' || row.ProductType === 'Pet supply'; if (isPet !== PET.test(notice)) return null;
  const had = words(brand); const said = words(notice); return [...words(inName(s, row))].some((w) => !had.has(w) && !LOOSE.has(w) && said.has(w)) || table === 'PetFoods' ? ['Brand and name', 'Possible'] : null;
}
function keepMatches(s, w, row, hits) { for (const [table, x, on, sure] of hits) if (!s.one('RecallMatches', { RecallID: row.ID, EntityType: table, EntityKey: x.Key })) w.put('RecallMatches', `${row.Key}:${x.Key}`, { RecallID: row.ID, EntityType: table, EntityKey: x.Key, MatchedOn: on, Confidence: sure }); }
const STOP = 'Stop using it now'; const URGE = { 'Class I': STOP, 'Class II': 'Get it fixed soon', 'Class III': 'Low risk' }; const FIX = (pet) => (pet ? 'Stop feeding it. Take it back to the store, or throw it away where no animal can reach it.' : 'Do not eat it. Take it back to the store, or throw it away.');
const fdaPage = (r) => (/^\d+$/.test(String(r.event_id ?? '')) ? `https://www.accessdata.fda.gov/scripts/ires/?Event=${r.event_id}` : 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts');
/** openFDA answers without a key too, more slowly; Seymour's own key is used once it is there. */
export async function askFda(net, said, path) { let a; try { a = await net.keyed('openfda', said, 'openfda', path); } catch (e) { if (e.kind === 'none') return []; if (e.kind !== 'key') throw e; try { a = await net.json('openfda', said, `https://api.fda.gov${path}`); } catch (e2) { if (e2.kind === 'none') return []; throw e2; } } return list(a?.results); }
const quoted = (t) => enc(`"${t.replace(/["\\+]/g, ' ').replace(/\s+/g, ' ').trim()}"`); const since = (years) => { const t = today().replace(/-/g, ''); return `${Number(t.slice(0, 4)) - years}${t.slice(4)}`; };
export const foods = {
  id: 'recalls-foods', service: 'openfda', name: 'Food recalls', every: 7 * DAY, atMost: 5, tools: ['D08/recalls', 'G05/recalls'],
  needs: (s) => foodsByBrand(s).map((b) => ({ key: b.brand.toLowerCase(), label: b.brand, brand: b.brand, rows: b.rows })),
  get: (net, { brand: b }) => askFda(net, `Food recalls that name ${b}`, `/food/enforcement.json?search=(product_description:${quoted(b)}+recalling_firm:${quoted(b)})+AND+report_date:[${since(1)}+TO+${today().replace(/-/g, '')}]&sort=report_date:desc&limit=50`),
  keep(s, { brand: b, rows }, l, w) {
    for (const r of l) {
      const notice = [r.recalling_firm, r.product_description, r.code_info].filter((x) => typeof x === 'string').join(' '); const hits = rows.map(([table, x]) => { const m = sameThing(s, b, table, x, notice); return m ? [table, x, ...m] : null; }).filter(Boolean); if (!hits.length || !str(r.recall_number, 30)) continue; const pet = PET.test(notice);
      const row = w.put('Recalls', `fda:${str(r.recall_number, 30)}`, { CampaignNumber: str(r.recall_number, 30), Source: 'FDA', RecallKind: pet ? 'Pet food' : 'Food', Component: str(r.product_description, 200), Summary: str(`${r.recalling_firm ?? ''}: ${r.product_description ?? ''}`, 1500), Hazard: str(r.reason_for_recall, 1000), FixText: FIX(pet), LotNumbers: str(r.code_info, 1500), IssuedDate: fdaDay(r.recall_initiation_date) ?? fdaDay(r.report_date), URL: fdaPage(r), UrgencyLevel: URGE[r.classification] ?? 'Not said', ClassText: str(r.classification, 40), SoldWhereText: str(r.distribution_pattern, 500) }); keepMatches(s, w, row, hits);
    }
  },
};
/** A feed's items: title, link, words and day. */
export const feedItems = (x) => [...String(x ?? '').matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)].slice(0, 100).map(([, i]) => { const get = (n) => { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i').exec(i)?.[1]?.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1'); return m ? plain(plain(m) ?? '') : null; }; return { title: str(get('title'), 300), url: https(get('link')?.trim()), text: str(get('description'), 1500), at: when(get('pubDate')) }; }).filter((i) => i.title && i.url);
const FEED = 'https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/recalls/rss.xml';
export const notices = {
  id: 'recalls-fda-notices', service: 'fda-recalls', name: 'New FDA notices', every: DAY, tools: ['D08/recalls', 'G05/recalls'],
  needs: (s) => (foodsByBrand(s).length ? [{ key: 'new', label: 'New notices' }] : []), missing: () => 'Add a pet food or a grocery with its brand, and new notices about that brand show here.', get: (net) => net.text('fda-recalls', 'The newest recall notices', FEED),
  keep(s, x, a, w) {
    for (const i of feedItems(a)) { const notice = `${i.title} ${i.text ?? ''}`; const hits = foodsByBrand(s).flatMap(({ brand, rows }) => rows.map(([table, y]) => { const m = sameThing(s, brand, table, y, notice); return m ? [table, y, ...m] : null; }).filter(Boolean)); if (!hits.length) continue; const pet = PET.test(notice);
      const row = w.put('Recalls', `fda:${i.url.split('/').pop().slice(0, 120)}`, { Source: 'FDA', RecallKind: pet ? 'Pet food' : 'Food', Component: str(i.title, 200), Summary: str(i.text ?? i.title, 1500), FixText: FIX(pet), IssuedDate: i.at ? asDay(i.at) : null, URL: i.url, UrgencyLevel: 'Not said' }); keepMatches(s, w, row, hits); }
  },
};

const wordAsked = (v) => { const q = str(v.q, 60); return q && q.length >= 3 ? { key: q.toLowerCase(), q } : { say: 'Type a brand or a product above first.' }; }; const showing = (n, q, who) => (n ? `${n === 1 ? '1 notice' : `${n} notices`} from ${who} about "${q}"` : null);
const inCpsc = {
  id: 'recall-word-products', service: 'cpsc', label: 'Look in product recalls', sends: 'the word you typed.', tools: ['D08/recalls'], ask: wordAsked, get: (net, { q }) => net.relay('cpsc', `Product recalls that name ${q}`, `/api/svc/recalls/products?brand=${enc(q)}`),
  show: (a, s, { q }) => { const l = list(a.recalls); return { headline: showing(l.length, q, 'CPSC'), items: l.slice(0, 15).map((r) => ({ title: r.title, url: https(r.url), sub: [r.date, ...list(r.options)].filter(Boolean).join('. '), note: str(r.hazard, 220) })), none: 'No product recall in the last 15 years names that brand.', credit: 'From the U.S. Consumer Product Safety Commission.' }; },
};
const inFda = {
  id: 'recall-word-food', service: 'openfda', label: 'Look in food recalls', sends: 'the word you typed.', tools: ['D08/recalls'], ask: wordAsked, get: (net, { q }) => askFda(net, `Food recalls that name ${q}`, `/food/enforcement.json?search=(product_description:${quoted(q)}+recalling_firm:${quoted(q)})+AND+report_date:[${since(3)}+TO+${today().replace(/-/g, '')}]&sort=report_date:desc&limit=20`),
  show: (l, s, { q }) => ({ headline: showing(l.length, q, 'FDA'), items: l.map((r) => ({ title: str(r.product_description, 160) ?? 'Food recall', url: fdaPage(r), sub: [fdaDay(r.recall_initiation_date), r.classification, r.status].map((x) => str(x, 40)).filter(Boolean).join('. '), note: [str(r.reason_for_recall, 220), str(r.code_info, 160)].filter(Boolean).join(' Codes: ') })), none: 'No food recall in the last three years has that word. Meat, chicken and egg products are on the USDA list.', credit: 'From openFDA. FDA has not checked how this app uses its data. Do not use it alone to decide about your care.' }),
};
const inUsda = {
  id: 'recall-word-meat', service: 'fsis', label: 'Look in meat and egg recalls', sends: 'the word you typed.', tools: ['D08/recalls'], ask: wordAsked, get: (net, { q }) => net.json('fsis', `Meat recalls that name ${q}`, `https://www.fsis.usda.gov/fsis/api/recall/v/1?field_translation_language=en&field_summary_value=${enc(q)}`),
  show: (a, s, { q }) => { const l = list(a).filter((r) => r?.langcode !== 'Spanish').sort((x, y) => (String(x.field_recall_date) < String(y.field_recall_date) ? 1 : -1)); return { headline: showing(l.length, q, 'USDA'), items: l.slice(0, 15).map((r) => ({ title: plain(r.field_title, 200) ?? 'Meat recall', url: https(String(r.field_recall_url ?? '')) ?? 'https://www.fsis.usda.gov/recalls', sub: [r.field_recall_date, r.field_recall_classification, r.field_active_notice === 'True' ? 'Still active' : null].map((x) => str(x, 60)).filter(Boolean).join('. '), note: str(plain(r.field_recall_reason, 200), 200) })), none: 'No USDA notice has that word.', credit: 'From the USDA Food Safety and Inspection Service.' }; },
};

const UNIT = { oz: 'oz', lb: 'lb', lbs: 'lb', 'fl oz': 'fl oz', floz: 'fl oz', g: 'g', kg: 'kg', ml: 'ml', cl: null, l: 'L', gal: 'gal', qt: 'qt', pt: 'pt', ct: 'count', count: 'count' };
export const sizeOf = (t) => { const m = /(\d+(?:[.,]\d+)?)\s*(fl\.?\s*oz|floz|oz|lbs?|kg|g|ml|l|gal|qt|pt|ct|count)\b/i.exec(t ?? ''); const u = m && UNIT[m[2].toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ')]; return u ? { PackageQuantity: num(m[1].replace(',', '.')), PackageUnit: u } : {}; };
const OPEN = [['Open Food Facts', 'https://world.openfoodfacts.org', 'Food'], ['Open Products Facts', 'https://world.openproductsfacts.org', null], ['Open Beauty Facts', 'https://world.openbeautyfacts.org', 'Personal care'], ['Open Pet Food Facts', 'https://world.openpetfoodfacts.org', 'Pet supply']];
const barcode = {
  id: 'barcode', service: 'open-food-facts', label: 'Look up this barcode', sends: 'only the barcode.', tools: ['D08/scan'], ask: (v) => { const n = String(v.code ?? '').replace(/[\s-]/g, ''); return /^\d{8,14}$/.test(n) ? { key: n, code: n } : /^\d+$/.test(n) || !n ? { say: 'Type the 8 to 14 digits under the bars.' } : null; },
  async get(net, { code }) { for (const [site, base, type] of OPEN) { let a = null; try { a = await net.json('open-food-facts', `Barcode ${code}`, `${base}/api/v2/product/${code}.json?fields=code,product_name,product_name_en,generic_name,brands,quantity,ingredients_text,ingredients_text_en,allergens_tags`); } catch (e) { if (!(e instanceof NoAnswer) || !['none'].includes(e.kind)) throw e; } if (a?.product && (str(a.product.product_name) || str(a.product.product_name_en))) return { site, base, type, p: a.product }; } return null; },
  show(a, s, { code }) {
    if (!a) return { headline: 'None of the open lists know this barcode yet.', lines: [{ label: 'What to do', value: 'Type its name above and save it', note: 'Seymour knows it next time.' }] }; const p = a.p; const name = str(p.product_name_en, 160) ?? str(p.product_name, 160); const brand = str(String(p.brands ?? '').split(',')[0], 80); const eats = str(p.ingredients_text_en, 2000) ?? str(p.ingredients_text, 2000); const all = list(p.allergens_tags).map((x) => str(String(x).replace(/^[a-z]{2}:/, '').replace(/-/g, ' '), 40)).filter(Boolean).join(', ') || null; const size = str(p.quantity, 60); const old = s.where('Products', (x) => x.UPC && x.UPC.replace(/^0+/, '') === code.replace(/^0+/, ''))[0]; const had = brand && s.where('Brands', (b) => b.Name.toLowerCase() === brand.toLowerCase())[0];
    const got = { UPC: code, SizeText: size, ...sizeOf(size), IngredientsText: eats, AllergensText: all, DataSourceName: a.site, DataSourceURL: `${a.base}/product/${code}`, ProductType: a.type }; const set = Object.fromEntries(Object.entries(got).filter(([k, v]) => v && !old?.[k])); const rows = [...(brand && !had && !old?.BrandID ? [{ table: 'Brands', set: { Name: brand } }] : []), { table: 'Products', ...(old ? { id: old.ID } : {}), set: { ...(old ? {} : { Name: name }), ...set, ...(old?.BrandID || !brand ? {} : { BrandID: had ? had.ID : '@0' }) } }];
    return { headline: name, lines: [['Brand', brand], ['Size', size], ['Allergens', all], ['Ingredients', eats]].filter(([, v]) => v).map(([label, value]) => ({ label, value })), items: !old || Object.keys(set).length ? [{ title: old ? `Fill in what is empty on ${old.Name}` : `Keep ${name}`, sub: 'With its size and ingredients. Check them against the package.', rows }] : [], none: 'You have all of this already.', credit: `From ${a.site}, written by volunteers, under the Open Database License. Read the package before you trust an allergen.` };
  },
};

/** What a store's own page says about a product: its name, price, brand and maker's number. */
export function pageDetails(html) {
  const out = {}; const t = String(html ?? ''); const price = (x) => { const n = num(String(x ?? '').replace(/[$,\s]|USD/g, '')); return n > 0 && n < 1e6 ? n : null; };
  const walk = (x, d = 0) => { if (!x || typeof x !== 'object' || d > 6) return null; if (Array.isArray(x)) { for (const y of x.slice(0, 40)) { const r = walk(y, d + 1); if (r) return r; } return null; } if ([x['@type']].flat().some((y) => /^(Product|ProductGroup|Book|IndividualProduct)$/.test(y))) return x; return walk(x['@graph'], d + 1) ?? walk(x.mainEntity, d + 1); };
  for (const m of t.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) { let j; try { j = JSON.parse(m[1].trim()); } catch { continue; } const p = walk(j); if (!p) continue; const o = [p.offers ?? p.hasVariant?.[0]?.offers].flat()[0]; out.name ??= str(plain(p.name), 160); out.brand ??= str(plain(typeof p.brand === 'string' ? p.brand : p.brand?.name), 80); out.model ??= str(p.mpn ?? p.model?.name ?? p.model, 60); out.price ??= price(o?.price ?? o?.lowPrice ?? [o?.priceSpecification].flat()[0]?.price ?? [o?.offers].flat()[0]?.price); out.currency ??= str(o?.priceCurrency, 3); if (o?.availability) out.stock ??= /InStock|LimitedAvailability/i.test(String(o.availability)); }
  const meta = new Map(); for (const m of t.slice(0, 600000).matchAll(/<meta\b([^>]*)>/gi)) { const at = (n) => new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(m[1]); const k = at('property') ?? at('name') ?? at('itemprop'); const v = at('content'); if (k && v) { const key = (k[1] ?? k[2]).toLowerCase(); if (!meta.has(key)) meta.set(key, plain(v[1] ?? v[2])); } }
  out.name ??= str(meta.get('og:title'), 160) ?? str(plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(t)?.[1]), 160); out.price ??= price(meta.get('product:price:amount') ?? meta.get('og:price:amount') ?? meta.get('price')); out.currency ??= str(meta.get('product:price:currency') ?? meta.get('og:price:currency') ?? meta.get('pricecurrency'), 3); out.site = str(meta.get('og:site_name'), 80) ?? null; return out;
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } }; const REFUSED = /^(?:access denied|robot check|just a moment|attention required|are you a (?:human|robot)|pardon our interruption|403|404|page not found|error)\b/i;
/** The address without what stores add to follow you. */
export const cleanLink = (u) => { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|msclkid|mc_|ref$|ref_|tag$|aff|irclickid|srsltid|cmp$|cid$)/i.test(k)) x.searchParams.delete(k); x.hash = ''; return x.href; } catch { return u; } };
const page = {
  id: 'wish-link', service: 'web-link', label: 'Read the page', sends: 'the address of that page. The store sees Seymour, not you.', tools: ['D08/wait'], ask: (v) => { const raw = str(v.link, 480); const u = raw && https(/^https?:/i.test(raw) ? raw : `https://${raw}`); return u && hostOf(u)?.includes('.') ? { key: u, url: cleanLink(u) } : raw ? { say: 'That is not a web address yet.' } : null; }, get: (net, { url }) => net.text('web-link', `A page at ${hostOf(url)}`, url),
  show(a, s, { url }) {
    const d = pageDetails(a); if (!d.name || REFUSED.test(d.name)) return { headline: `${hostOf(url)} would not show the page to Seymour.`, lines: [{ label: 'What to do', value: 'Type the name and price above', note: 'Some big stores turn away everything but a person at a browser.' }] }; const usd = !d.currency || d.currency === 'USD'; const cost = d.price && usd ? d.price : null; const had = s.where('PlannedPurchases', (x) => x.URL === url)[0];
    return { headline: d.name, lines: [{ label: 'Price', value: d.price ? `${usd ? '$' : `${d.currency} `}${d.price.toFixed(2)}` : 'Not on the page', note: `At ${d.site ?? hostOf(url)} today` }, ...(d.brand ? [{ label: 'Brand', value: d.brand }] : []), ...(d.model ? [{ label: 'Model', value: d.model }] : []), ...(d.stock === undefined ? [] : [{ label: 'In stock', value: d.stock ? 'Yes' : 'No' }])], items: [{ title: 'Use it in the boxes above', label: 'Fill in', set: { what: d.name.slice(0, 120), ...(cost ? { cost } : {}) } }, ...(had ? [] : [{ title: `Put ${d.name.slice(0, 80)} on the wish list`, label: 'Add', rows: [{ table: 'PlannedPurchases', set: { Name: d.name.slice(0, 120), URL: url, EstimatedCost: cost, Status: 'Wanted' } }] }])] };
  },
};
export const jobs = [foods, notices];
export const lookups = [barcode, page, inCpsc, inFda, inUsda];
