// Meals (Food; modules redesign, December 16; prototype "Meals"): a simple log of what you ate,
// to notice patterns without counting anything you don't want to. Commons FoodLog, your own
// rows; a meal from one of your recipes links to it. Calories only if you give them.

import { t } from '@core/catalog.js';
import { today } from '@db/v2/records.js';
import { RecordsScreen, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

const WEEK = 7 * 86_400_000;

/** The meal it likely is at this hour: breakfast until 10:30, lunch until 3, dinner until 9. @param {Date} [at] */
export function mealNow(at = new Date()) {
  const h = at.getHours() + at.getMinutes() / 60;
  if (10.5 > h && h >= 4) return 'Breakfast';
  if (15 > h && h >= 10.5) return 'Lunch';
  if (21 > h && h >= 15) return 'Dinner';
  return 'Snack';
}

/** Whether a moment is today on this device. @param {number} ms */
const isToday = (ms) => today(new Date(ms)) === today();

/** The key of a meal logged again, kept so Undo takes back that one. @type {Map<string, string>} */
const again = new Map();

/** @type {RecordModule} */
export const MEALS = {
  id: 'meals', group: 'food', icon: 'apple', picks: ['recipes.names'],
  sub: (all) => (all.log.length ? t('frame.meals.sub', { n: all.log.filter((f) => isToday(f.EatenAt)).length }) : t('frame.meals.subEmpty')),
  tabs: [
    {
      id: 'log', table: 'FoodLog', query: 'food.log', icon: 'apple',
      fields: [{ col: 'Name', hint: true, optional: true }, { col: 'RecipeID', pick: 'recipes.names', hint: true }, { col: 'MealType', words: true }, { col: 'EatenAt' },
        { col: 'Servings', hint: true, table: false }, { col: 'Calories', hint: true, table: false }, { col: 'Notes', table: false }],
      defaults: () => ({ MealType: mealNow(), EatenAt: Date.now(), Servings: 1 }),
      // A meal from a recipe takes the recipe's name when none is typed.
      before: (v, row, picks) => (v.Name || !v.RecipeID ? v : { ...v, Name: (picks['recipes.names'] ?? []).find((p) => p.key === v.RecipeID)?.name ?? null }),
      title: (r) => r.Name,
      meta: (r) => [
        r.MealType ? t(`frame.meals.o.MealType.${r.MealType}`) : null, moment(r.EatenAt),
        r.Servings && r.Servings !== 1 ? t('frame.meals.servings', { n: r.Servings }) : null,
        r.Calories ? t('frame.meals.calories', { n: r.Calories }) : null,
        r.RecipeID ? t('frame.meals.fromRecipe') : null,
      ],
      text: (r) => r.Notes,
      stats: (rows) => {
        const week = rows.filter((f) => f.EatenAt >= Date.now() - WEEK);
        const cooked = week.filter((f) => f.RecipeID).length;
        return [
          { label: t('frame.meals.stat.today'), value: rows.filter((f) => isToday(f.EatenAt)).length },
          { label: t('frame.meals.stat.week'), value: week.length },
          { label: t('frame.meals.stat.recipes'), value: t('frame.meals.stat.of', { n: cooked, of: week.length }), note: t('frame.meals.stat.weekNote') },
        ];
      },
      actions: [{
        id: 'again', icon: 'repeat', label: 'frame.meals.again',
        run: (r) => {
          const at = Date.now(), k = `${r.key.split('@')[0]}@${at}`;
          again.set(r.key, k);
          return [{ o: 'put', t: 'FoodLog', k, v: { RecipeID: r.RecipeID, Name: r.Name, MealType: mealNow(), EatenAt: at, Servings: r.Servings ?? 1, CreatedAt: at } }];
        },
        said: (r) => t('frame.meals.againSaid', { name: r.Name }),
        undo: (r) => [{ o: 'del', t: 'FoodLog', k: again.get(r.key) ?? `${r.key}@none` }],
      }],
    },
  ],
};

export function MealsScreen() {
  useWords('meals');
  return <RecordsScreen m={MEALS} />;
}
