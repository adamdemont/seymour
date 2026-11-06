// Is this feed a food blog's recipes? (7.1; docs/modules/7.1-recipes.md) By its items: half
// of them or more carry a recipe card (WP Recipe Maker's, Tasty's, Mediavine's, or a
// recipe block), name ingredients and steps, or are filed as recipes.

import { t } from '../../core/catalog.js';

const CARD = /class\s*=\s*["'][^"']*\b(wprm-recipe|tasty-recipes|mv-create-card|wp-block-recipe|recipe-card|easyrecipe|zlrecipe)/i;
const WORDS = (/** @type {string} */ s) => /\bingredients\b/i.test(s) && /\b(instructions|directions|method|steps)\b/i.test(s);

/** Whether an item looks like a recipe, and how. @returns {'card' | 'words' | 'filed' | null} */
export function recipeSign(/** @type {import('../../core/feed-parse.js').ParsedItem} */ it) {
  const body = `${it.content ?? ''} ${it.summary ?? ''}`;
  if (CARD.test(body)) return 'card';
  if (WORDS(body)) return 'words';
  if (it.categories.some((c) => /\brecipes?\b/i.test(c))) return 'filed';
  return null;
}

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ feed }) {
  const total = feed.items.length;
  if (total < 3) return null;
  const signs = feed.items.map(recipeSign);
  const n = signs.filter((s) => s !== null).length;
  if (n * 2 < total) return null;
  return signs.includes('card') ? t('recipes.reason.cards', { n, total }) : t('recipes.reason.recipes', { n, total });
}
