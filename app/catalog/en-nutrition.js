// Seymour's words, English (US): Nutrition (Food; Round 3, December 17), loaded with
// its screen (app/words.js). Its tabs from another module bring that module's field and option words.

import meals from './en-meals.js';

/** Another module's field, option and chip words, as this module's. @param {Record<string, any>} words @param {string} from */
const remap = (words, from) => Object.fromEntries(Object.entries(words).filter(([k]) => /^(f|o|chip)\./.test(k.slice(from.length)) && k.startsWith(from)).map(([k, v]) => [`frame.nutrition.${k.slice(from.length)}`, v]));

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  ...remap(meals, 'frame.meals.'),
  'frame.nutrition.sub': { zero: 'No targets yet.', one: '1 daily target.', other: '{n} daily targets.' },
  'frame.nutrition.subEmpty': 'Your daily targets and what you ate against them.',
  'frame.nutrition.tab.today': 'Today',
  'frame.nutrition.tab.targets': 'Targets',
  'frame.nutrition.add.targets': 'Add a target',
  'frame.nutrition.edit.targets': 'Change target',
  'frame.nutrition.empty.targets.title': 'No targets yet',
  'frame.nutrition.empty.targets.text': 'Add a daily target, such as about 2,000 calories, at least 50 g of protein or at most 2,300 mg of sodium. Free help has calculators for yours.',
  'frame.nutrition.f.Nutrient': 'Nutrient',
  'frame.nutrition.o.Nutrient.Calories': 'Calories',
  'frame.nutrition.o.Nutrient.Protein': 'Protein (g)',
  'frame.nutrition.o.Nutrient.Carbohydrates': 'Carbohydrates (g)',
  'frame.nutrition.o.Nutrient.Fat': 'Fat (g)',
  'frame.nutrition.o.Nutrient.Fiber': 'Fiber (g)',
  'frame.nutrition.o.Nutrient.Sugar': 'Added sugar (g)',
  'frame.nutrition.o.Nutrient.Sodium': 'Sodium (mg)',
  'frame.nutrition.f.Direction': 'Aim for',
  'frame.nutrition.o.Direction.At least': 'At least',
  'frame.nutrition.o.Direction.At most': 'At most',
  'frame.nutrition.o.Direction.About': 'About',
  'frame.nutrition.f.Amount': 'Amount a day',
  'frame.nutrition.f.Amount.hint': 'Calories, grams, or milligrams for sodium. The Free help tab has calculators for yours.',
  'frame.nutrition.f.Notes': 'Notes',
  'frame.nutrition.f.Notes.hint': 'Such as from your doctor or dietitian.',
  'frame.nutrition.m.Amount': '{v} a day',
  'frame.nutrition.tab.log': 'Log',
  'frame.nutrition.add.log': 'Add a meal',
  'frame.nutrition.edit.log': 'Change meal',
  'frame.nutrition.empty.log.title': 'Nothing logged yet',
  'frame.nutrition.empty.log.text': 'Log what you eat, with the calories, protein, carbohydrates, fat, fiber, sugar and sodium its label gives. Meals shows the same log.',
  'frame.nutrition.f.ProteinGrams': 'Protein, g',
  'frame.nutrition.f.CarbGrams': 'Carbohydrates, g',
  'frame.nutrition.f.FatGrams': 'Fat, g',
  'frame.nutrition.f.FiberGrams': 'Fiber, g',
  'frame.nutrition.f.SugarGrams': 'Sugar, g',
  'frame.nutrition.f.SodiumMg': 'Sodium, mg',
  'frame.nutrition.m.ProteinGrams': '{v} g protein',
  'frame.nutrition.m.CarbGrams': '{v} g carbs',
  'frame.nutrition.m.FatGrams': '{v} g fat',
  'frame.nutrition.m.FiberGrams': '{v} g fiber',
  'frame.nutrition.m.SugarGrams': '{v} g sugar',
  'frame.nutrition.m.SodiumMg': '{v} mg sodium',
  'frame.nutrition.tab.help': 'Free help',
  'frame.nutrition.today.meals': { zero: 'Nothing logged today yet. Add a meal on Log, with what the label says it gives you.', one: '1 meal or snack today.', other: '{n} meals and snacks today.' },
  'frame.nutrition.today.noTargets': 'Add your targets on Targets to see how today compares. Free help has calculators for yours.',
  'frame.nutrition.today.of': '{had} of {amount} {unit}',
  'frame.nutrition.today.had': '{had} {unit} today',
  'frame.nutrition.today.pct': '{pct}% of your target',
  'frame.nutrition.today.over': 'Over',
  'frame.nutrition.today.short': 'Not yet',
  // BEGIN forms pass (scripts/spec-app.mjs from design/everything/specs/forms.js; do not edit by hand)
  "frame.nutrition.f.Unit": "Unit",
  "frame.nutrition.f.Reason": "Why",
  "frame.nutrition.f.Reason.hint": "A doctor's advice, a goal.",
  // END forms pass
};
