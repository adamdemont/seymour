// A recipe's page, read for its recipe markup (7.1.1): schema.org's Recipe in the page's
// JSON-LD, which nearly every recipe site and plugin writes (WP Recipe Maker, Tasty,
// Mediavine Create, Yoast's graph). Read as text: the page is never put in a document, so
// nothing in it runs. Kept in ItemBodies.Details as { recipe }.

/**
 * @typedef {{ name: string | null, steps: string[] }} StepSection
 * @typedef {{ name: string | null, description: string | null, image: string | null, yields: string | null, servings: number | null,
 *   prepMinutes: number | null, cookMinutes: number | null, totalMinutes: number | null, ingredients: string[], sections: StepSection[],
 *   cuisine: string | null, category: string | null }} Recipe
 */

const MAX_LINES = 200;

/** Entities a recipe's text carries, the common ones. */
function decode(/** @type {string} */ s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|frac12|frac14|frac34|deg);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') { const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°' })[k] ?? m;
  });
}

/** Plain words: markup gone, entities read, spaces tidied. */
const plain = (/** @type {unknown} */ v) => {
  if (typeof v !== 'string') return null;
  const s = decode(v.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  return s || null;
};

const list = (/** @type {unknown} */ v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const typeIs = (/** @type {any} */ node, /** @type {string} */ type) => list(node?.['@type']).some((t) => String(t).toLowerCase() === type.toLowerCase());

/**
 * Every object in a JSON-LD value: arrays, @graph and nested items, walked once.
 * @returns {Generator<any, void, unknown>}
 */
function* nodes(/** @type {unknown} */ v, depth = 0) {
  if (depth > 6 || v == null || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) yield* nodes(x, depth + 1); return; }
  yield /** @type {any} */ (v);
  const o = /** @type {any} */ (v);
  if (o['@graph']) yield* nodes(o['@graph'], depth + 1);
  if (o.mainEntity) yield* nodes(o.mainEntity, depth + 1);
}

/** ISO 8601's PT1H30M (or P0DT0H45M, PT90M) in minutes. */
export function minutesOf(/** @type {unknown} */ v) {
  if (typeof v !== 'string') return null;
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(v.trim());
  if (!m) return null;
  const minutes = Math.round(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60);
  return minutes > 0 ? minutes : null;
}

/** The steps, in their sections: a string, HowToSteps, or HowToSections of HowToSteps. @returns {StepSection[]} */
function sectionsOf(/** @type {unknown} */ v) {
  /** @type {StepSection[]} */ const out = [];
  const loose = /** @type {string[]} */ ([]);
  for (const x of list(v)) {
    if (typeof x === 'string') {
      // One string of steps: its lines, or its sentences ending in full stops if it has none.
      const lines = decode(x).split(/\r?\n|<br\s*\/?>|<\/p>|<\/li>/i).map(plain).filter((s) => s !== null);
      loose.push(.../** @type {string[]} */ (lines));
    } else if (typeIs(x, 'HowToSection')) {
      const steps = list(/** @type {any} */ (x).itemListElement).map((s) => plain(typeof s === 'string' ? s : s?.text ?? s?.name)).filter((s) => s !== null);
      if (steps.length) out.push({ name: plain(/** @type {any} */ (x).name), steps: /** @type {string[]} */ (steps) });
    } else if (x && typeof x === 'object') {
      const s = plain(/** @type {any} */ (x).text ?? /** @type {any} */ (x).name);
      if (s) loose.push(s);
    }
  }
  if (loose.length) out.unshift({ name: null, steps: loose });
  return out.map((s) => ({ ...s, steps: s.steps.slice(0, MAX_LINES) })).slice(0, 30);
}

/** How many it serves: "4", "4 servings", ["4", "4 servings"], "Makes 12 cookies" → 4, 4, 4, 12. */
export function servingsOf(/** @type {unknown} */ v) {
  for (const x of list(v)) {
    const n = Number(/(\d+(?:\.\d+)?)/.exec(String(x))?.[1]);
    if (Number.isFinite(n) && n > 0 && n < 1000) return n;
  }
  return null;
}

const imageOf = (/** @type {unknown} */ v) => {
  for (const x of list(v)) {
    const u = typeof x === 'string' ? x : /** @type {any} */ (x)?.url ?? /** @type {any} */ (x)?.contentUrl;
    if (typeof u === 'string' && /^https?:\/\//i.test(u)) return u;
  }
  return null;
};

/**
 * The recipe in a page's HTML, or null when it has none.
 * @param {string} html
 * @returns {Recipe | null}
 */
export function recipeIn(html) {
  for (const m of String(html).matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim().replace(/^<!--|-->$/g, '')); } catch { continue; }
    for (const n of nodes(data)) {
      if (!typeIs(n, 'Recipe')) continue;
      const ingredients = list(n.recipeIngredient ?? n.ingredients).map(plain).filter((s) => s !== null).slice(0, MAX_LINES);
      const sections = sectionsOf(n.recipeInstructions);
      if (!ingredients.length && !sections.length) continue;
      const yields = list(n.recipeYield).map((x) => plain(String(x))).filter((s) => s !== null);
      return {
        name: plain(n.name), description: plain(n.description), image: imageOf(n.image),
        yields: yields.find((y) => /\D/.test(y)) ?? yields[0] ?? null, servings: servingsOf(n.recipeYield),
        prepMinutes: minutesOf(n.prepTime), cookMinutes: minutesOf(n.cookTime), totalMinutes: minutesOf(n.totalTime),
        ingredients: /** @type {string[]} */ (ingredients), sections,
        cuisine: plain(list(n.recipeCuisine).join(', ')), category: plain(list(n.recipeCategory).join(', ')),
      };
    }
  }
  return null;
}
