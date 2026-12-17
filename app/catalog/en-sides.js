// Seymour's words, English (US): Sides (Food; Round 3, December 17), loaded with
// its screen (app/words.js). Its tabs from another module bring that module's field and option words.

import recipes from './en-recipes.js';

/** Another module's field, option and chip words, as this module's. @param {Record<string, any>} words @param {string} from */
const remap = (words, from) => Object.fromEntries(Object.entries(words).filter(([k]) => /^(f|o|chip)\./.test(k.slice(from.length)) && k.startsWith(from)).map(([k, v]) => [`frame.sides.${k.slice(from.length)}`, v]));

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  ...remap(recipes, 'frame.recipes.'),
  'frame.sides.sub': { zero: 'No sides yet.', one: '1 side.', other: '{n} sides.' },
  'frame.sides.subEmpty': 'Your side dish recipes.',
  'frame.sides.tab.recipes': 'Sides',
  'frame.sides.add.recipes': 'Add a side',
  'frame.sides.edit.recipes': 'Change recipe',
  'frame.sides.empty.recipes.title': 'No sides yet',
  'frame.sides.empty.recipes.text': 'Add a side dish, or paste a recipe’s link to bring its ingredients and steps. Meals’ Recipes shows them too.',
  'frame.sides.tab.help': 'Ideas',
};
