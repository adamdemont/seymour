// Cuisines (Food, Round 2): common cuisine names to pick from when naming a restaurant's or a
// recipe's cuisine, and a cuisine's key. These are only suggestions: any name you type makes its
// own cuisine, and Restaurants and Recipes share them (cuisine:<name>).

import { createdKey } from './record-save.js';

/** Common cuisines and styles of restaurant, A to Z. */
export const CUISINES = Object.freeze([
  'African', 'American', 'Barbecue', 'Brazilian', 'Breakfast and Brunch', 'Burgers', 'Cajun and Creole', 'Caribbean', 'Chinese',
  'Coffee and Tea', 'Cuban', 'Deli', 'Desserts', 'Ethiopian', 'Filipino', 'French', 'German', 'Greek', 'Hawaiian', 'Indian',
  'Indonesian', 'Irish', 'Italian', 'Jamaican', 'Japanese', 'Korean', 'Latin American', 'Lebanese', 'Malaysian', 'Mediterranean',
  'Mexican', 'Middle Eastern', 'Moroccan', 'Nepalese', 'Pakistani', 'Persian', 'Peruvian', 'Pizza', 'Polish', 'Ramen', 'Russian',
  'Salvadoran', 'Sandwiches', 'Seafood', 'Soul Food', 'Southern', 'Spanish', 'Steakhouse', 'Sushi', 'Taiwanese', 'Tex-Mex', 'Thai',
  'Turkish', 'Vegan', 'Vegetarian', 'Vietnamese',
]);

/** A cuisine's key, from its name: cuisine:tex-mex. @param {string} name */
export const cuisineKey = (name) => createdKey('cuisine', name);

/** Names that mean the same cuisine, whatever their case. @param {string} a @param {string} b */
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/**
 * Cuisine names to pick from, as a form field's suggestions: the ones you have, then common ones.
 * @param {string} typed @param {{ [query: string]: { key: string, name: string }[] }} [picks]
 */
export const cuisineSuggest = (typed, picks) => {
  const mine = (picks?.['restaurants.cuisines'] ?? []).map((c) => c.name);
  return [...mine, ...CUISINES.filter((c) => !mine.some((m) => same(m, c)))]
    .filter((c) => !typed || c.toLowerCase().includes(typed.trim().toLowerCase())).slice(0, 60).map((c) => ({ value: c, label: c }));
};
