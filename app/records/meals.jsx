// Meals (Food; modules redesign, December 16; prototype "Meals"): a simple log of what you ate,
// to notice patterns without counting anything you don't want to. Commons FoodLog, your own
// rows; a meal from one of your recipes links to it. Calories only if you give them.

import { t } from '@core/catalog.js';
import { today } from '@db/v2/records.js';
import { RecordsScreen, SummaryList, moment } from '../RecordsScreen.jsx';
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

/**
 * Trends (prototype "Trends"): this week against the week before, from the log alone. Meals
 * logged, those from your recipes, each kind of meal, calories a day when any were given, and
 * what you ate most this month. Nothing is guessed: a trend needs a week before to compare.
 * @param {any[]} rows @param {number} [now]
 */
export function trendsOf(rows, now = Date.now()) {
  const week = rows.filter((f) => f.EatenAt > now - WEEK && now >= f.EatenAt);
  const before = rows.filter((f) => f.EatenAt > now - 2 * WEEK && now - WEEK >= f.EatenAt);
  /** @type {{ key: string, n: number, was: number | null, kind: 'count' | 'recipes' | 'type' | 'calories', type?: string }[]} */ const out = [];
  const was = (/** @type {number} */ n) => (before.length ? n : null);
  out.push({ key: 'logged', n: week.length, was: was(before.length), kind: 'count' });
  out.push({ key: 'recipes', n: week.filter((f) => f.RecipeID).length, was: was(before.filter((f) => f.RecipeID).length), kind: 'recipes' });
  for (const type of ['Breakfast', 'Lunch', 'Dinner', 'Snack']) {
    const n = week.filter((f) => f.MealType === type).length, b = before.filter((f) => f.MealType === type).length;
    if (n || b) out.push({ key: type, n, was: was(b), kind: 'type', type });
  }
  const perDay = (/** @type {any[]} */ xs) => {
    const days = new Set(xs.filter((f) => f.Calories).map((f) => today(new Date(f.EatenAt))));
    return days.size ? Math.round(xs.reduce((s, f) => s + (f.Calories ?? 0), 0) / days.size) : 0;
  };
  if (week.some((f) => f.Calories)) out.push({ key: 'calories', n: perDay(week), was: before.some((f) => f.Calories) ? perDay(before) : null, kind: 'calories' });
  /** @type {Map<string, { name: string, n: number }>} */ const most = new Map();
  for (const f of rows.filter((x) => x.EatenAt > now - 30 * 86_400_000 && x.Name)) {
    const k = String(f.Name).toLowerCase();
    most.set(k, { name: most.get(k)?.name ?? f.Name, n: (most.get(k)?.n ?? 0) + 1 });
  }
  return { rows: out, most: [...most.values()].filter((x) => x.n > 1).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, 5) };
}

/** "Up from 6 last week", "Same as last week", or nothing to compare. @param {number} n @param {number | null} was */
const change = (n, was) => (was == null ? t('frame.meals.tr.noWeek') : n === was ? t('frame.meals.tr.same') : t(n > was ? 'frame.meals.tr.up' : 'frame.meals.tr.down', { n: String(was) }));

/** @param {any[]} rows */
const Trends = (rows) => {
  const x = trendsOf(rows);
  return (
    <>
      <SummaryList label={t('frame.meals.tab.trends')} items={x.rows.map((r) => ({
        key: r.key,
        title: r.kind === 'type' ? t('frame.meals.tr.type', { type: t(`frame.meals.o.MealType.${r.type}`), n: r.n })
          : r.kind === 'calories' ? t('frame.meals.tr.calories', { n: r.n.toLocaleString() })
          : t(`frame.meals.tr.${r.key}`, { n: r.n }),
        meta: [change(r.n, r.was)],
      }))} />
      {x.most.length > 0 && (
        <>
          <h2 class="fr-records__h">{t('frame.meals.tr.most')}</h2>
          <SummaryList label={t('frame.meals.tr.most')} items={x.most.map((m) => ({ key: m.name, title: m.name, meta: [t('frame.meals.tr.times', { n: m.n })] }))} />
        </>
      )}
    </>
  );
};

/** @type {RecordModule} */
export const MEALS = {
  id: 'meals', group: 'food', icon: 'apple', picks: ['recipes.names'],
  // Recipes is Meals' own view (Round 3: no Recipes module; recipes live with what you eat).
  links: [{ id: 'recipes', to: '/recipes' }],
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
          return [{ o: 'put', t: 'FoodLog', k, v: { RecipeID: r.RecipeID, Name: r.Name, MealType: mealNow(), EatenAt: at, Servings: r.Servings ?? 1, Calories: r.Calories ?? null,
            ProteinGrams: r.ProteinGrams ?? null, CarbGrams: r.CarbGrams ?? null, FatGrams: r.FatGrams ?? null, FiberGrams: r.FiberGrams ?? null, SugarGrams: r.SugarGrams ?? null, SodiumMg: r.SodiumMg ?? null, CreatedAt: at } }];
        },
        said: (r) => t('frame.meals.againSaid', { name: r.Name }),
        undo: (r) => [{ o: 'del', t: 'FoodLog', k: again.get(r.key) ?? `${r.key}@none` }],
      }],
    },
  ],
};

// Trends reads the log's rows; Add there logs a meal.
MEALS.tabs.push({ ...MEALS.tabs[0], id: 'trends', view: Trends, addTo: 'log', count: () => /** @type {any} */ (undefined), actions: [], stats: undefined });

export function MealsScreen() {
  useWords('meals');
  return <RecordsScreen m={MEALS} />;
}
