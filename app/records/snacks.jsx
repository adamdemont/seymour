// Snacks (Food; Round 3, December 17, Adam’s notes): Recipes with the meal Snack or Dessert, with
// everything Recipes does.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { RECIPES } from './recipes.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'USDA MyPlate Kitchen: snacks', url: 'https://www.myplate.gov/myplate-kitchen/recipes?f%5B0%5D=course%3A137', about: 'Free snack recipes from the USDA, with costs and nutrition.' },
  { name: 'Added sugars', url: 'https://www.fda.gov/food/nutrition-facts-label/added-sugars-nutrition-facts-label', about: 'How much added sugar is in a snack, and how much a day is too much.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

const recipesRecipes = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (RECIPES.tabs.find((x) => x.id === 'recipes'));

/** @type {RecordModule} */
export const SNACKS = {
  id: 'snacks', group: 'food', icon: 'cookie', picks: [...new Set([...(RECIPES.picks ?? [])])],
  sub: (all) => (all.recipes.length ? t('frame.snacks.sub', { n: all.recipes.length }) : t('frame.snacks.subEmpty')),
  tabs: [
    {
      ...recipesRecipes,
      query: 'snacks.recipes',
      defaults: (rows, picks) => ({ ...recipesRecipes.defaults?.(rows, picks), MealType: 'Snack' }),
    },
    {
      id: 'help', table: 'Recipes', query: 'snacks.recipes', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function SnacksScreen() {
  useWords('recipes', 'snacks');
  return <RecordsScreen m={SNACKS} />;
}
