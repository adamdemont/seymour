// Nutrition (Food; Round 3, December 17, Adam’s notes): daily targets per nutrient
// (NutritionTargets, Seymour’s own until commons has one), today against them, and Meals’ log with
// what each meal gave (FoodLog’s nutrient columns, a commons gap).

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { MEALS } from './meals.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'USDA FoodData Central', url: 'https://fdc.nal.usda.gov/', about: 'The nutrients in almost every food, from the US Department of Agriculture. Free, no account.' },
  { name: 'MyPlate Plan', url: 'https://www.myplate.gov/myplate-plan', about: 'Your daily food group targets for your age, sex, height, weight and activity.' },
  { name: 'Dietary Reference Intakes calculator', url: 'https://www.nal.usda.gov/human-nutrition-and-food-safety/dri-calculator', about: 'The vitamins, minerals and macronutrients recommended for you.' },
  { name: 'Dietary Guidelines for Americans', url: 'https://www.dietaryguidelines.gov/', about: 'The federal guidelines: limits for added sugar, saturated fat and sodium.' },
  { name: 'Nutrition Facts label, explained', url: 'https://www.fda.gov/food/nutrition-facts-label/how-understand-and-use-nutrition-facts-label', about: 'How to read serving sizes and % Daily Value.' },
  { name: 'SNAP food benefits', url: 'https://www.fns.usda.gov/snap/recipient/eligibility', about: 'Money for groceries each month if your income is limited.' },
  { name: 'WIC', url: 'https://www.fns.usda.gov/wic', about: 'Healthy food, nutrition help and breastfeeding support for women, babies and children under 5.' },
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

const mealsTab = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (MEALS.tabs.find((x) => x.id === 'log'));

const UNIT = /** @type {Record<string, string>} */ ({ Calories: '', Protein: 'g', Carbohydrates: 'g', Fat: 'g', Fiber: 'g', Sugar: 'g', Sodium: 'mg' });
const COL = /** @type {Record<string, string>} */ ({ Calories: 'Calories', Protein: 'ProteinGrams', Carbohydrates: 'CarbGrams', Fat: 'FatGrams', Fiber: 'FiberGrams', Sugar: 'SugarGrams', Sodium: 'SodiumMg' });

/** Today's meals against each target: how much, how far, and whether it's on track. @param {{ all: { [tab: string]: any[] } }} props */
function Today({ all }) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const meals = (all.log ?? []).filter((f) => f.EatenAt >= start.getTime());
  const targets = all.targets ?? [];
  const sum = (/** @type {string} */ n) => meals.reduce((s, f) => s + (Number(f[COL[n]]) || 0) * (COL[n] === 'Calories' ? 1 : 1), 0);
  const shown = targets.length ? targets.map((x) => x.Nutrient) : ['Calories', 'Protein', 'Carbohydrates', 'Fat', 'Fiber', 'Sugar', 'Sodium'];
  return (
    <div class="fr-r3view fr-payoff">
      <p class="fr-payoff__lead">{t('frame.nutrition.today.meals', { n: meals.length })}</p>
      {!targets.length && <p class="fr-muted">{t('frame.nutrition.today.noTargets')}</p>}
      <ul class="fr-resume__list fr-nutri">
        {shown.map((n) => {
          const target = targets.find((x) => x.Nutrient === n), had = Math.round(sum(n));
          const pct = target?.Amount ? Math.min(100, Math.round((had / target.Amount) * 100)) : null;
          const over = target && target.Direction === 'At most' && had > target.Amount;
          const short = target && target.Direction === 'At least' && had < target.Amount;
          return (
            <li key={n} class="fr-resume__row fr-nutri__row">
              <span class="fr-resume__name">{t(`frame.nutrition.o.Nutrient.${n}`)}</span>
              <span class="fr-resume__meta fr-num">{target ? t('frame.nutrition.today.of', { had: had.toLocaleString(), amount: Number(target.Amount).toLocaleString(), unit: UNIT[n] }) : t('frame.nutrition.today.had', { had: had.toLocaleString(), unit: UNIT[n] })}</span>
              {pct != null && <span class={`fr-nutri__bar ${over ? 'is-over' : ''}`} role="img" aria-label={t('frame.nutrition.today.pct', { pct })}><span style={{ width: `${pct}%` }} /></span>}
              {over && <span class="fr-badge fr-records__badge--warn">{t('frame.nutrition.today.over')}</span>}
              {short && meals.length > 0 && <span class="fr-badge fr-records__badge--going">{t('frame.nutrition.today.short')}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** @type {RecordModule} */
export const NUTRITION = {
  id: 'nutrition', group: 'food', icon: 'pie', picks: [...new Set([...(MEALS.picks ?? [])])],
  sub: (all) => (all.targets.length ? t('frame.nutrition.sub', { n: all.targets.length }) : t('frame.nutrition.subEmpty')),
  tabs: [
    {
      id: 'today', table: 'NutritionTargets', query: 'nutrition.targets', icon: 'target', fields: [], title: () => '', noTable: true, noImport: true,
      view: (rows, all) => <Today all={all} />, count: () => null, always: true, addable: false,
    },
    {
      id: 'targets', table: 'NutritionTargets', query: 'nutrition.targets', icon: 'target',
      fields: [{ col: 'Nutrient', words: true }, { col: 'Direction', words: true }, { col: 'Amount', hint: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Nutrient: 'Calories', Direction: 'About' }),
      title: (r) => (r.Nutrient ? t(`frame.nutrition.o.Nutrient.${r.Nutrient}`) : ''),
      meta: (r) => [(r.Direction ? t(`frame.nutrition.o.Direction.${r.Direction}`) : null), (r.Amount ? t('frame.nutrition.m.Amount', { v: r.Amount }) : null)],
      text: (r) => r.Notes,
    },
    {
      ...mealsTab,
      query: 'food.log',
      fields: [...mealsTab.fields, { col: 'ProteinGrams' }, { col: 'CarbGrams' }, { col: 'FatGrams' }, { col: 'FiberGrams' }, { col: 'SugarGrams' }, { col: 'SodiumMg' }],
      meta: (r) => [...(mealsTab.meta?.(r) ?? []), (r.ProteinGrams ? t('frame.nutrition.m.ProteinGrams', { v: r.ProteinGrams }) : null), (r.CarbGrams ? t('frame.nutrition.m.CarbGrams', { v: r.CarbGrams }) : null), (r.FatGrams ? t('frame.nutrition.m.FatGrams', { v: r.FatGrams }) : null), (r.FiberGrams ? t('frame.nutrition.m.FiberGrams', { v: r.FiberGrams }) : null), (r.SugarGrams ? t('frame.nutrition.m.SugarGrams', { v: r.SugarGrams }) : null), (r.SodiumMg ? t('frame.nutrition.m.SodiumMg', { v: r.SodiumMg }) : null)],
    },
    {
      id: 'help', table: 'NutritionTargets', query: 'nutrition.targets', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function NutritionScreen() {
  useWords('meals', 'nutrition');
  return <RecordsScreen m={NUTRITION} />;
}
