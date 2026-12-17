// Seymour's words, English (US): Beverages (Food; Round 3, December 17), loaded with
// its screen (app/words.js). Its tabs from another module bring that module's field and option words.

import recipes from './en-recipes.js';

/** Another module's field, option and chip words, as this module's. @param {Record<string, any>} words @param {string} from */
const remap = (words, from) => Object.fromEntries(Object.entries(words).filter(([k]) => /^(f|o|chip)\./.test(k.slice(from.length)) && k.startsWith(from)).map(([k, v]) => [`frame.beverages.${k.slice(from.length)}`, v]));

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  ...remap(recipes, 'frame.recipes.'),
  'frame.beverages.sub': { zero: 'No drinks yet.', one: '1 drink.', other: '{n} drinks.' },
  'frame.beverages.subEmpty': 'Your drink recipes.',
  'frame.beverages.tab.recipes': 'Drinks',
  'frame.beverages.add.recipes': 'Add a drink',
  'frame.beverages.edit.recipes': 'Change recipe',
  'frame.beverages.empty.recipes.title': 'No drinks yet',
  'frame.beverages.empty.recipes.text': 'Add a drink you make, such as a smoothie or cold brew, or paste a recipe’s link to bring its ingredients and steps.',
  'frame.beverages.tab.help': 'Ideas',
};
