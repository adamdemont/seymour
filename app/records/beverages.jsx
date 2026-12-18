// Beverages (Food; Round 3, December 17, Adam’s notes): Recipes with the meal Beverage (shown as
// Drink), with everything Recipes does.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { RECIPES } from './recipes.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Water and healthier drinks (CDC)', url: 'https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html', about: 'Why water first, and how to cut sugary drinks.' },
  { name: 'Caffeine: how much is too much? (FDA)', url: 'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much', about: 'About 400 mg a day is safe for most adults.' },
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
export const BEVERAGES = {
  id: 'beverages', group: 'food', icon: 'cup-soda', picks: [...new Set([...(RECIPES.picks ?? [])])],
  sub: (all) => (all.recipes.length ? t('frame.beverages.sub', { n: all.recipes.length }) : t('frame.beverages.subEmpty')),
  tabs: [
    {
      ...recipesRecipes,
      query: 'beverages.recipes',
      defaults: (rows, picks) => ({ ...recipesRecipes.defaults?.(rows, picks), MealType: 'Beverage' }),
    },
    {
      id: 'help', table: 'Recipes', query: 'beverages.recipes', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function BeveragesScreen() {
  useWords('recipes', 'beverages');
  return <RecordsScreen m={BEVERAGES} />;
}
