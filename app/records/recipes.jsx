// Recipes (Food; modules redesign, December 16; prototype "Recipes"): recipes you trust and the
// meals you plan with them, so shopping is one list. Commons Recipes, RecipeIngredients,
// MealPlans and PlannedMeals; ingredients go on the shopping list Groceries keeps
// (app/records/shopping.js), and "Ate it" logs the meal in Meals.

import { t } from '@core/catalog.js';
import { daysBetween, addDays, today } from '@db/v2/records.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { cuisineSuggest } from '../cuisines.js';
import { toList, lines } from './shopping.js';
import { recipeOf } from '@core/recipe-page.js';
import { fetchPage } from '../checker.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const MAX_LINES = 100;

/** "Today", "Tomorrow" or "Thu, Dec 18". @param {string} date @param {string} now */
export function dayLabel(date, now) {
  const d = daysBetween(now, date);
  if (d === 0) return t('frame.recipes.today');
  if (d === 1) return t('frame.recipes.tomorrow');
  return new Date(`${date}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** The plan a meal on this date belongs to: one a year, made as needed. @param {string} date */
const planKey = (date) => `mealplan:${date.slice(0, 4)}`;

/** The first day from today with no dinner planned. @param {any[]} rows @param {string} now */
function nextOpenDinner(rows, now) {
  for (let i = 0; i < 60; i += 1) {
    const d = addDays(now, i);
    if (!rows.some((r) => r.MealDate === d && r.MealType === 'Dinner')) return d;
  }
  return now;
}

/** A recipe's minutes, prep and cooking: "45 min". @param {any} r */
const minutes = (r) => (r.PrepMinutes || r.CookMinutes ? t('frame.recipes.minutes', { n: (r.PrepMinutes ?? 0) + (r.CookMinutes ?? 0) }) : null);

/** A web address's site, for "From example.com". @param {string | null} url */
const site = (url) => { try { return url ? new URL(url).hostname.replace(/^www\./, '') : null; } catch { return null; } };

/** The keys "Shop for it" or "Shop for the week" put on the list last, for Undo. @type {Map<string, string[]>} */
const shopped = new Map();
/** @param {string} id @param {string[]} names */
function shop(id, names) {
  const { changes, keys } = toList(names, Date.now(), id);
  shopped.set(id, keys);
  return changes;
}
/** @param {string} id @returns {Change[]} */
const unshop = (id) => (shopped.get(id) ?? []).map((k) => /** @type {Change} */ ({ o: 'del', t: 'ShoppingListItems', k }));

/** @type {RecordModule} */
export const RECIPES = {
  id: 'recipes', group: 'food', icon: 'chef-hat', picks: ['recipes.names', 'restaurants.cuisines'],
  sub: (all) => {
    if (!all.recipes.length && !all.plan.length) return t('frame.recipes.subEmpty');
    const week = all.plan.filter((p) => 7 > daysBetween(today(), p.MealDate));
    return t('frame.recipes.sub', { recipes: t('frame.recipes.nRecipes', { n: all.recipes.length }), n: week.length });
  },
  tabs: [
    {
      id: 'plan', table: 'PlannedMeals', query: 'recipes.plan', icon: 'calendar',
      filter: (r) => r.MealDate >= today(),
      sort: (a, b) => a.MealDate.localeCompare(b.MealDate) || MEALS.indexOf(a.MealType) - MEALS.indexOf(b.MealType),
      fields: [
        { col: 'MealDate' }, { col: 'MealType', words: true },
        { col: 'RecipeID', pick: 'recipes.names', hint: true, create: { table: 'Recipes', col: 'Name', prefix: 'recipe' } },
        { col: 'Name', hint: true }, { col: 'Servings', table: false }, { col: 'Notes', table: false },
      ],
      defaults: (rows) => ({ MealDate: nextOpenDinner(rows, today()), MealType: 'Dinner' }),
      before: (v, row) => (row ? v : { ...v, MealPlanID: planKey(v.MealDate ?? today()) }),
      first: (v, row) => {
        if (row) return [];
        const year = (v.MealDate ?? today()).slice(0, 4);
        return [{ o: 'put', t: 'MealPlans', k: planKey(year), v: { Name: year, StartDate: year, EndDate: year, TrashedAt: null, CreatedAt: Date.now() } }];
      },
      title: (r, typed) => r.RecipeName ?? typed?.RecipeID ?? r.Name ?? t(`frame.recipes.o.MealType.${r.MealType}`),
      badges: (r) => [r.Eaten ? { text: t('frame.recipes.eaten'), tone: /** @type {const} */ ('ok') } : r.MealDate === today() && { text: t('frame.recipes.today'), tone: /** @type {const} */ ('going') }],
      meta: (r) => [r.MealDate === today() ? null : dayLabel(r.MealDate, today()), t(`frame.recipes.o.MealType.${r.MealType}`), r.RecipeName && r.Name ? r.Name : null,
        r.Ingredients ? t('frame.recipes.nIngredients', { n: lines(r.Ingredients).length }) : null],
      text: (r) => r.Notes,
      stats: (rows) => {
        const week = rows.filter((p) => 7 > daysBetween(today(), p.MealDate));
        const dinners = new Set(week.filter((p) => p.MealType === 'Dinner').map((p) => p.MealDate)).size;
        return [
          { label: t('frame.recipes.stat.dinners'), value: t('frame.recipes.stat.ofSeven', { n: dinners }) },
          { label: t('frame.recipes.stat.planned'), value: week.length, note: t('frame.recipes.stat.week') },
        ];
      },
      tools: [{
        id: 'week', icon: 'basket', label: 'frame.recipes.shopWeek',
        when: (rows) => rows.some((p) => p.Ingredients && 7 > daysBetween(today(), p.MealDate)),
        run: (rows) => shop('week', rows.filter((p) => p.Ingredients && 7 > daysBetween(today(), p.MealDate)).flatMap((p) => lines(p.Ingredients))),
        said: () => t('frame.recipes.shopSaid', { n: shopped.get('week')?.length ?? 0 }),
        undo: () => unshop('week'),
      }],
      actions: [
        {
          id: 'ate', icon: 'done', label: 'frame.recipes.ateIt', when: (r) => !r.Eaten && today() >= r.MealDate,
          run: (r) => [
            { o: 'put', t: 'FoodLog', k: `${r.key}@ate`, v: { RecipeID: r.RecipeID, Name: r.RecipeName ?? r.Name ?? t(`frame.recipes.o.MealType.${r.MealType}`), MealType: r.MealType, EatenAt: Date.now(), Servings: r.Servings ?? 1, TrashedAt: null, CreatedAt: Date.now() } },
            { o: 'set', t: 'FoodLog', k: `${r.key}@ate`, v: { TrashedAt: null } },
          ],
          said: (r) => t('frame.recipes.ateSaid', { name: r.RecipeName ?? r.Name ?? t(`frame.recipes.o.MealType.${r.MealType}`) }),
          undo: (r) => [{ o: 'set', t: 'FoodLog', k: `${r.key}@ate`, v: { TrashedAt: Date.now() } }],
        },
        {
          id: 'shop', icon: 'basket', label: 'frame.recipes.shopIt', when: (r) => Boolean(r.Ingredients) && !r.Eaten,
          run: (r) => shop(r.key, lines(r.Ingredients)),
          said: (r) => t('frame.recipes.shopSaid', { n: shopped.get(r.key)?.length ?? 0 }),
          undo: (r) => unshop(r.key),
        },
      ],
    },
    {
      id: 'recipes', table: 'Recipes', query: 'recipes.list', icon: 'chef-hat',
      fields: [
        { col: 'SourceURL', hint: true, table: false, wide: true }, { col: 'Name' }, { col: 'MealType', words: true },
        { col: 'CuisineID', as: 'Cuisine', pick: 'restaurants.cuisines', create: { table: 'Cuisines', col: 'Name', prefix: 'cuisine' }, suggest: cuisineSuggest, hint: true, aka: ['Cuisine'] },
        { col: 'Ingredients', virtual: { type: 'long', max: 10000 }, hint: true, table: false },
        { col: 'Instructions', table: false }, { col: 'PrepMinutes' }, { col: 'CookMinutes' }, { col: 'Servings' },
        { col: 'Description', table: false },
      ],
      // A recipe's link fills the form in from the page's own description of it (core/recipe-page.js).
      lookup: {
        after: 'SourceURL', query: (v) => (/^https?:\/\/\S+\.\S+/i.test(String(v.SourceURL ?? '').trim()) ? String(v.SourceURL).trim() : ''),
        find: async (url) => {
          const page = await fetchPage({ url });
          if (!page?.ok || !page.html) throw new Error('unreachable');
          const r = recipeOf(page.html, page.finalUrl ?? url);
          if (!r) throw new Error('no-recipe');
          const values = Object.fromEntries(Object.entries(r).filter(([, x]) => x != null));
          return [{ id: r.SourceURL, name: r.Name, detail: [r.Ingredients ? t('frame.recipes.nIngredients', { n: lines(r.Ingredients).length }) : null, minutes(r), r.Servings ? t('frame.recipes.serves', { n: r.Servings }) : null].filter(Boolean).join(' · '), values }];
        },
      },
      // Each line of ingredients is a row, keyed by its line; lines taken out go to the Trash.
      after: (key, v, row) => {
        const now = Date.now();
        const list = lines(v.Ingredients).slice(0, MAX_LINES);
        /** @type {Change[]} */ const out = [];
        list.forEach((name, i) => {
          const k = `${key}#${i + 1}`;
          out.push({ o: 'put', t: 'RecipeIngredients', k, v: { RecipeID: key, Name: name.slice(0, 200), SortOrder: i + 1, TrashedAt: null, CreatedAt: now } });
          if (row) out.push({ o: 'set', t: 'RecipeIngredients', k, v: { Name: name.slice(0, 200), SortOrder: i + 1, TrashedAt: null } });
        });
        for (let i = list.length; i < (row?.IngredientRows ?? 0); i += 1) out.push({ o: 'set', t: 'RecipeIngredients', k: `${key}#${i + 1}`, v: { TrashedAt: now } });
        return out;
      },
      title: (r) => r.Name,
      meta: (r) => [
        r.MealType ? t(`frame.recipes.o.MealType.${r.MealType}`) : null, r.CuisineName, minutes(r),
        r.Servings ? t('frame.recipes.serves', { n: r.Servings }) : null,
        r.Ingredients ? t('frame.recipes.nIngredients', { n: lines(r.Ingredients).length }) : null,
        r.Made ? t('frame.recipes.made', { n: r.Made, date: day(today(new Date(r.LastMadeAt))) }) : null,
        site(r.SourceURL) ? t('frame.recipes.from', { site: site(r.SourceURL) ?? '' }) : null,
      ],
      text: (r) => r.Description,
      actions: [
        {
          id: 'tonight', icon: 'calendar', label: 'frame.recipes.tonight',
          run: (r) => {
            const now = today(), year = now.slice(0, 4);
            return [
              { o: 'put', t: 'MealPlans', k: planKey(now), v: { Name: year, StartDate: year, EndDate: year, TrashedAt: null, CreatedAt: Date.now() } },
              { o: 'put', t: 'PlannedMeals', k: `${r.key}@${now}`, v: { MealPlanID: planKey(now), MealDate: now, MealType: 'Dinner', RecipeID: r.key, TrashedAt: null, CreatedAt: Date.now() } },
              { o: 'set', t: 'PlannedMeals', k: `${r.key}@${now}`, v: { TrashedAt: null } },
            ];
          },
          said: (r) => t('frame.recipes.tonightSaid', { name: r.Name }),
          undo: (r) => [{ o: 'set', t: 'PlannedMeals', k: `${r.key}@${today()}`, v: { TrashedAt: Date.now() } }],
        },
        {
          id: 'shop', icon: 'basket', label: 'frame.recipes.shopIt', when: (r) => Boolean(r.Ingredients),
          run: (r) => shop(r.key, lines(r.Ingredients)),
          said: (r) => t('frame.recipes.shopSaid', { n: shopped.get(r.key)?.length ?? 0 }),
          undo: (r) => unshop(r.key),
        },
      ],
    },
  ],
};

export function RecipesScreen() {
  useWords('recipes');
  return <RecordsScreen m={RECIPES} />;
}
