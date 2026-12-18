// Sides (Food; Round 3, December 17, Adam’s notes): Recipes with the meal Side, with everything
// Recipes does (a link fills in ingredients and steps, Tonight, Add to the list).

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { RECIPES } from './recipes.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'USDA MyPlate Kitchen', url: 'https://www.myplate.gov/myplate-kitchen', about: 'Free, healthy recipes from the USDA, with costs and nutrition.' },
  { name: 'Vegetables: MyPlate', url: 'https://www.myplate.gov/eat-healthy/vegetables', about: 'How much to eat each day, and ideas for every kind.' },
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
export const SIDES = {
  id: 'sides', group: 'food', icon: 'salad', picks: [...new Set([...(RECIPES.picks ?? [])])],
  sub: (all) => (all.recipes.length ? t('frame.sides.sub', { n: all.recipes.length }) : t('frame.sides.subEmpty')),
  tabs: [
    {
      ...recipesRecipes,
      query: 'sides.recipes',
      defaults: (rows, picks) => ({ ...recipesRecipes.defaults?.(rows, picks), MealType: 'Side' }),
    },
    {
      id: 'help', table: 'Recipes', query: 'sides.recipes', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function SidesScreen() {
  useWords('recipes', 'sides');
  return <RecordsScreen m={SIDES} />;
}
