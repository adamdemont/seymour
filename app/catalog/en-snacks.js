// Seymour's words, English (US): Snacks (Food; Round 3, December 17), loaded with
// its screen (app/words.js). Its tabs from another module bring that module's field and option words.

import recipes from './en-recipes.js';

/** Another module's field, option and chip words, as this module's. @param {Record<string, any>} words @param {string} from */
const remap = (words, from) => Object.fromEntries(Object.entries(words).filter(([k]) => /^(f|o|chip)\./.test(k.slice(from.length)) && k.startsWith(from)).map(([k, v]) => [`frame.snacks.${k.slice(from.length)}`, v]));

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  ...remap(recipes, 'frame.recipes.'),
  'frame.snacks.sub': { zero: 'No snacks yet.', one: '1 snack.', other: '{n} snacks.' },
  'frame.snacks.subEmpty': 'Your snack and dessert recipes.',
  'frame.snacks.tab.recipes': 'Snacks',
  'frame.snacks.add.recipes': 'Add a snack',
  'frame.snacks.edit.recipes': 'Change recipe',
  'frame.snacks.empty.recipes.title': 'No snacks yet',
  'frame.snacks.empty.recipes.text': 'Add a snack or dessert you make, or paste a recipe’s link to bring its ingredients and steps.',
  'frame.snacks.tab.help': 'Ideas',
};
