// A recipe from its web page (Recipes, December 16): most recipe sites describe each recipe
// for search engines in schema.org's Recipe (JSON-LD), so its name, ingredients, steps, times
// and servings can be read from the page itself: no account, no key, no cost. Nothing is
// guessed: what the page doesn't say stays empty.

/** HTML's entities in a piece of text, decoded; tags dropped; spaces tidied. @param {unknown} v */
export function plain(v) {
  if (typeof v !== 'string') return '';
  const named = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', ntilde: 'ñ', times: '×' });
  return v.replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
      return named[k] ?? m;
    })
    .replace(/\s+/g, ' ').trim();
}

/** ISO 8601 durations as minutes: PT1H30M is 90; null for anything else. @param {unknown} v */
export function minutesOf(v) {
  const m = typeof v === 'string' ? /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(v.trim()) : null;
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const n = Math.round(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
  return n > 0 && n < 100_000 ? n : null;
}

const list = (/** @type {any} */ v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const isRecipe = (/** @type {any} */ o) => list(o?.['@type']).some((x) => String(x).toLowerCase() === 'recipe');

/** Every object in a JSON-LD block, @graph and lists opened. @param {any} v @param {any[]} out */
function walk(v, out = []) {
  for (const o of list(v)) {
    if (!o || typeof o !== 'object') continue;
    out.push(o);
    if (o['@graph']) walk(o['@graph'], out);
    if (o.mainEntity) walk(o.mainEntity, out);
  }
  return out;
}

/** Steps as lines: a string, HowToStep's text, a HowToSection's steps under its name. @param {any} v @returns {string[]} */
function steps(v) {
  if (typeof v === 'string') return v.split(/\r?\n|(?<=\.)\s{2,}/).map(plain).filter(Boolean);
  /** @type {string[]} */ const out = [];
  for (const s of list(v)) {
    if (typeof s === 'string') out.push(...steps(s));
    else if (s && typeof s === 'object') {
      if (list(s['@type']).includes('HowToSection')) {
        if (plain(s.name)) out.push(`${plain(s.name)}:`);
        out.push(...steps(s.itemListElement));
      } else {
        const x = plain(s.text ?? s.name);
        if (x) out.push(x);
      }
    }
  }
  return out;
}

/** Steps numbered 1, 2, 3, a section's name (ending in a colon) left as it is. @param {string[]} how */
function numbered(how) {
  let n = 0;
  return how.map((s) => (s.endsWith(':') ? s : `${(n += 1)}. ${s}`));
}

/** Servings from recipeYield ("4", "4 servings", ["4", "4 servings"], 6). @param {any} v */
function servingsOf(v) {
  for (const y of list(v)) {
    const m = /(\d{1,3})/.exec(String(y));
    if (m && Number(m[1]) > 0) return Number(m[1]);
  }
  return null;
}

/** The meal a recipe's category says, when it says one plainly. @param {any} v */
function mealOf(v) {
  const words = list(v).map((x) => String(x).toLowerCase()).join(' ');
  if (/breakfast|brunch/.test(words)) return 'Breakfast';
  if (/lunch/.test(words)) return 'Lunch';
  if (/dinner|main (course|dish)|entree|entrée|supper/.test(words)) return 'Dinner';
  if (/snack|appetizer/.test(words)) return 'Snack';
  return null;
}

/**
 * The recipe a page describes, as Recipes' form fields, or null when it describes none.
 * @param {string} html @param {string} url
 * @returns {{ Name: string, Ingredients: string | null, Instructions: string | null, PrepMinutes: number | null, CookMinutes: number | null, Servings: number | null, Description: string | null, MealType: string | null, SourceURL: string } | null}
 */
export function recipeOf(html, url) {
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const r = walk(data).find(isRecipe);
    if (!r) continue;
    const name = plain(r.name).slice(0, 200);
    if (!name) continue;
    const ingredients = list(r.recipeIngredient ?? r.ingredients).map(plain).filter(Boolean).slice(0, 100);
    const how = steps(r.recipeInstructions).slice(0, 100);
    const prep = minutesOf(r.prepTime);
    const cook = minutesOf(r.cookTime) ?? (prep == null ? minutesOf(r.totalTime) : null);
    return {
      Name: name,
      Ingredients: ingredients.length ? ingredients.join('\n') : null,
      Instructions: how.length ? numbered(how).join('\n').slice(0, 10_000) : null,
      PrepMinutes: prep, CookMinutes: cook, Servings: servingsOf(r.recipeYield),
      Description: plain(r.description).slice(0, 2000) || null,
      MealType: mealOf(r.recipeCategory),
      SourceURL: url,
    };
  }
  return null;
}
