// Dietary: the week's meals, the recipe box, the pantry, the shopping list, the food log and who can eat what.
import { PREDIABETES } from './right-now.js';
import { CARBS } from './carbs.js';
import { startWith } from './start.js';
import { BODY } from './food-body.js';
import { KITCHEN } from './food-kitchen.js';

export default startWith({
  code: 'F02', icon: 'utensils',
  blurb: 'What to cook, what to buy, what to use up, and who can eat it.',
  glance: [
    { label: 'Dinner', kind: 'tool', tool: 'the-week' },
    { label: 'Use soon', kind: 'tool', tool: 'use-soon' },
    { label: 'Easiest dinner', kind: 'tool', tool: 'cook-with-what-i-have' },
    { label: 'Recipes in the box', kind: 'count', table: 'Recipes' },
  ],
  tabs: [
    { id: 'week', name: 'This week', blocks: [
      { tool: 'the-week' },
      { name: 'On the calendar', table: 'PlannedMeals', view: 'calendar', date: 'MealDate', show: ['MealType', 'MealSource'], add: { MealType: 'Dinner' }, addName: 'meal' },
      { name: 'Meal plans', table: 'MealPlans', view: 'cards', sort: 'StartDate down', show: ['PlanKind', 'StartDate', 'BudgetAmount', 'Notes'] },
    ] },
    { id: 'recipes', name: 'Recipes', blocks: [
      { name: 'The recipe box', table: 'Recipes', view: 'cards', sort: 'Rating down', show: ['MealType', 'Rating', 'PrepMinutes', 'CookMinutes', 'IsFreezerFriendly'] },
      { tool: 'cook-with-what-i-have' },
      { name: 'When we made it', table: 'CookLog', view: 'timeline', date: 'CookedAt', show: ['Rating', 'ChangesText', 'Notes'] },
    ] },
    { id: 'pantry', name: 'Pantry', blocks: [
      { tool: 'use-soon' },
      { name: 'Everything we have', table: 'PantryItems', view: 'list', group: 'Location', sort: 'ExpirationDate', where: [['Status', 'is', 'On hand']], show: ['Quantity', 'Unit', 'ServingsLeft', 'DateKind', 'LabelText'] },
      { name: 'Bubbling away', table: 'FermentationBatches', view: 'cards', where: [['Status', 'in', ['Active', 'Fermenting', 'Resting']]], show: ['FermentType', 'KeptWhere', 'NextFeedDate', 'ReadyDate', 'FermentGuideID', 'Notes'], note: 'Bad smell, pink or fuzzy? Open the guide on the card. It says when to throw a batch out.' },
      { name: 'What got thrown out', table: 'PantryItems', view: 'table', where: [['Status', 'is', 'Thrown out']], sort: 'FinishedDate down', show: ['WasteReason', 'Price', 'FinishedDate'], add: false, note: 'It shows what to buy less of.' },
    ] },
    { id: 'shop', name: 'Shopping', blocks: [
      { tool: 'shopping-list' },
      { name: 'Grocery lists', table: 'ListItems', view: 'checklist', done: 'IsChecked', where: [['ListID.ListType', 'is', 'Groceries']], group: 'ListID', show: ['Quantity', 'Unit', 'SectionName', 'EstimatedPrice'], addName: 'grocery' },
      { tool: 'cheapest-store' },
    ] },
    { id: 'log', name: 'Food log', blocks: [
      { tool: 'log-it' },
      { tool: 'drinks' },
      { tool: 'week-in-food' },
      { name: 'The log', table: 'FoodLog', view: 'timeline', date: 'EatenAt', show: ['PersonID', 'AmountText', 'FeltAfter', 'FluidOunces'] },
      { tool: 'food-without-numbers' },
    ] },
    { id: 'people', name: 'Who eats what', blocks: [
      { tool: 'check-a-dish' },
      { name: 'Food allergies and intolerances', table: 'Allergies', view: 'cards', where: [['AllergenType', 'is', 'Food']], show: ['PersonID', 'Severity', 'AllergyKind', 'ContactLevel', 'Status'], add: { AllergenType: 'Food' }, addName: 'allergy' },
      { name: 'Diets', table: 'PersonDiets', view: 'cards', show: ['PersonID', 'Strictness', 'SetBy', 'InstructionsText', 'EndDate'] },
      { name: 'Likes, learning and no thanks', table: 'FoodPreferences', view: 'list', group: 'Feeling', show: ['PersonID', 'HowTheyLikeIt', 'GoodForLunchbox'] },
      { name: 'Every try counts', table: 'FoodTries', view: 'timeline', date: 'TriedAt', show: ['PersonID', 'HowMuch', 'HowServed', 'ReactionSeen'] },
    ] },
    { id: 'goals', name: 'Goals and patterns', blocks: [
      { tool: 'goals' },
      { name: 'What we watch', table: 'NutritionTargets', view: 'list', show: ['PersonID', 'TargetSource', 'DaysText', 'Notes'] },
      { tool: 'symptom-detective' },
      { name: 'Remove and retest', table: 'EliminationSteps', view: 'timeline', date: 'StartDate', show: ['EliminationDietID', 'Phase', 'AmountText', 'Verdict'] },
      { tool: 'weight-trend' },
    ] },
    { id: 'hosting', name: 'Hosting', blocks: [
      { tool: 'dish-list' },
      { name: 'What is on the menu', table: 'EventMenuItems', view: 'board', group: 'Status', show: ['EventID', 'Course', 'Servings', 'ContainsText'], add: { Status: 'Idea' }, addName: 'dish' },
      { tool: 'big-meal' },
      { name: 'Cooking timelines', table: 'MealTimelineSteps', view: 'checklist', done: 'DoneAt', sort: 'StartAt', where: [['MealPlanID.StartDate', 'onOrAfter', '{today}']], show: ['StartAt', 'Appliance', 'AssignedPersonID'] },
    ] },
    { id: 'guides', name: 'Food safety', blocks: [
      { tool: 'recall-check' },
      { tool: 'safe-food' },
      { name: 'Recall notices', table: 'Recalls', view: 'cards', where: [['RecallKind', 'is', 'Food']], show: ['Summary', 'LotNumbers', 'FixText', 'IssuedDate'], add: false, note: 'Sample copy. The real app checks the federal lists once a day.' },
      { name: 'Swaps that work', table: 'FoodSwaps', view: 'table', show: ['SwapText', 'GoodFor', 'WorkedForMe', 'NoteText'] },
    ] },
  ],
  actions: {
    Recipes: [
      { label: 'Plan it for tomorrow', icon: 'calendar-plus', do: [{ add: 'PlannedMeals', set: { RecipeID: '{row}', MealDate: '{today + 1 day}', MealType: 'Dinner', Servings: '{Servings}', MealSource: 'Cook' } }] },
      { label: 'Made it today', icon: 'chef-hat', do: [{ add: 'CookLog', set: { RecipeID: '{row}', CookedAt: '{today}', ServingsMade: '{Servings}' } }] },
      { label: 'Froze the rest', icon: 'snowflake', if: [['IsFreezerFriendly', 'is', 1]], do: [{ add: 'PantryItems', set: { Name: '{Name}', RecipeID: '{row}', Location: 'Freezer', IsLeftover: 1, FrozenDate: '{today}', ExpirationDate: '{today + 3 months}', DateKind: 'From the guide', LabelText: '{ReheatText | Thaw overnight in the fridge.}' } }] },
      { label: 'Love it', icon: 'heart', if: [['IsFavorite', 'isnt', 1]], do: [{ change: 'row', set: { IsFavorite: 1 } }] },
    ],
    PlannedMeals: [
      { label: 'We ate it', icon: 'circle-check', if: [['IsCooked', 'isnt', 1], ['HowItWent', 'empty']], do: [{ change: 'row', set: { IsCooked: 1, HowItWent: 'As planned' } }] },
      { label: 'Move it to tomorrow', icon: 'calendar-days', if: [['IsCooked', 'isnt', 1]], do: [{ change: 'row', set: { MealDate: '{today + 1 day}' } }] },
      { label: 'We ate out', icon: 'store', if: [['IsCooked', 'isnt', 1], ['HowItWent', 'empty']], do: [{ change: 'row', set: { HowItWent: 'Ate out instead' } }] },
    ],
    PantryItems: [
      { label: 'Used it up', icon: 'circle-check', if: [['Status', 'is', 'On hand']], do: [{ change: 'row', set: { Status: 'Used up', FinishedDate: '{today}' } }] },
      { label: 'Used up, buy more', icon: 'shopping-cart', if: [['Status', 'is', 'On hand'], ['IsLeftover', 'isnt', 1]], do: [{ find: 'list', table: 'Lists', where: [['ListType', 'is', 'Groceries']], needed: true }, { change: 'row', set: { Status: 'Used up', FinishedDate: '{today}' } }, { add: 'ListItems', set: { ListID: '{list}', Text: '{Name}', FoodID: '{FoodID}', Purpose: 'Buy' } }] },
      { label: 'Froze it', icon: 'snowflake', if: [['Status', 'is', 'On hand'], ['Location', 'isnt', 'Freezer']], do: [
        { change: 'row', if: [['FoodID.FoodKeepingID.FreezerMonths', 'filled']], set: { Location: 'Freezer', FrozenDate: '{today}', ExpirationDate: '{today + FoodID.FoodKeepingID.FreezerMonths months}', DateKind: 'From the guide' } },
        { change: 'row', if: [['Location', 'isnt', 'Freezer']], set: { Location: 'Freezer', FrozenDate: '{today}', ExpirationDate: '{today + 3 months}', DateKind: 'My guess' } },
      ] },
      { label: 'Threw it out', icon: 'trash', if: [['Status', 'is', 'On hand']], do: [{ change: 'row', set: { Status: 'Thrown out', FinishedDate: '{today}', WasteReason: 'Went bad' } }] },
    ],
    FoodLog: [{ label: 'Same again today', icon: 'copy', do: [{ add: 'FoodLog', set: { PersonID: '{PersonID}', Name: '{Name}', FoodID: '{FoodID}', RecipeID: '{RecipeID}', Servings: '{Servings}', MealType: '{MealType}', DrinkType: '{DrinkType}', FluidOunces: '{FluidOunces}', CaffeineMg: '{CaffeineMg}', AmountText: '{AmountText}', EatenAt: '{today}', EntryMethod: 'Copied' } }] }],
    FermentationBatches: [{ label: 'Fed it', icon: 'droplets', if: [['FermentType', 'is', 'Sourdough starter'], ['FeedEveryDays', 'filled']], do: [{ change: 'row', set: { LastFedAt: '{today}', NextFeedDate: '{today + FeedEveryDays days}' } }] }],
    EliminationSteps: [
      { label: 'No reaction', icon: 'circle-check', if: [['Verdict', 'is', 'Not yet']], do: [{ change: 'row', set: { Verdict: 'No reaction', EndDate: '{today}' } }] },
      { label: 'It bothered me', icon: 'thumbs-down', if: [['Verdict', 'is', 'Not yet'], ['Phase', 'is', 'Bring back']], do: [{ change: 'row', set: { Verdict: 'Reaction', EndDate: '{today}' } }] },
    ],
  },
  tools: [CARBS, ...KITCHEN, ...BODY, PREDIABETES],
  features: {
    'F02-01': { s: 'works', go: 'tool:check-a-dish', try: 'The monster cupcakes come up first. Newt gets "Check first" because of the candy eyes. Switch the recipe to Peanut butter cookies, the originals, and it turns to No for Newt.' },
    'F02-02': { s: 'net', go: 'tool:barcode', try: 'The sample number finds black beans and checks them for all five people. Press the button to put a can in the pantry.', gap: 'No camera here, and only barcodes already saved are found. The real app looks up new ones in Open Food Facts.' },
    'F02-03': { s: 'partly', go: 'tool:read-a-recipe', try: 'The pasted sample has a long story in it. See it become 5 ingredients and 3 steps, then save it and find Little Shop Red Pepper Soup in the recipe box.', gap: 'You paste the text. Reading straight from a web link or a photo comes in the real app.' },
    'F02-04': { s: 'works', go: 'tab:week', try: 'See tonight\'s dinner first, with busy evenings named. Press the Fill button for the empty nights, then drag a meal to another day on the calendar.' },
    'F02-05': { s: 'works', go: 'tool:shopping-list', try: 'See the plan\'s ingredients added up by aisle, with what is already in the kitchen listed apart. Press the button and find them on Groceries for this week.' },
    'F02-06': { s: 'works', go: 'tab:pantry', try: 'Use soon starts with the leftovers. Open Spinach and press Froze it: it moves to the Freezer group with a new date.' },
    'F02-07': { s: 'partly', go: 'tool:log-it', try: 'Leave "two eggs and toast" and see 225 calories. Change it to "1/2 cup beans and an apple" and watch the matches change.', gap: 'It matches the foods saved here, with rounded numbers. The full federal food database comes in the real app.' },
    'F02-08': { s: 'works', go: 'tool:drinks', try: 'Pick Beer, 16 ounces, 7 percent. It shows 1.9 standard drinks. Change back to Water and press Log.' },
    'F02-09': { s: 'partly', go: 'tool:food-without-numbers', try: 'Press Hide calories, grams and weight. Then open Quick food log and Goals that fit: no numbers show. Press again to bring them back.', gap: 'It covers the Dietary tools. Single food and measurement records, search and other pages still show numbers here.' },
    'F02-10': { s: 'works', go: 'tool:cook-with-what-i-have', try: 'Recipes you can make now come first, with what each one uses up. Type 20 for minutes and see the list shrink.' },
    'F02-11': { s: 'partly', go: 'tool:cooking-mode', try: 'Pick step 3 of Black bean chili and type 5:40 as the start. It says done at 5:48. On step 4, finish it to log the dish and the leftovers.', gap: 'No ringing timers, no screen kept awake and no hands-free next in this prototype.' },
    'F02-12': { s: 'works', go: 'tool:meal-costs', try: 'See the cost per serving of each recipe, cheapest first, from your own prices. Change People at the table to 8.' },
    'F02-13': { s: 'net', go: 'tool:recall-check', try: 'It finds the canned stew by its lot number. Press the button: the stew leaves the pantry and a refund task is made.', gap: 'It checks sample recall notices. The real app reads the FDA and USDA lists once a day.' },
    'F02-14': { s: 'works', go: 'tool:power-cut', try: 'It starts with the ice storm. The fridge read 39 °F, so everything stays. Clear the outage, type 6 hours, and the chili, milk, chicken and spinach go while the carrots and cheddar stay. Safe food guide has the temperatures.' },
    'F02-15': { s: 'partly', go: 'tool:weight-trend', try: 'See one smooth line from 178 pounds down. Press Hide my weight and the page says only that it is hidden.', gap: 'Hiding covers the Dietary and Fitness tools. Search and single measurement records still show weight here.' },
    'F02-16': { s: 'works', go: 'tool:lunch-ideas', try: 'Newt gets five lunches with no peanuts, and broccoli or black beans as the tiny try. Pick Elliott and see his instead.' },
    'F02-17': { s: 'works', go: 'tool:pregnancy-and-baby', try: 'Type grapes for a baby under 1, then coffee for Pregnancy. In the table, see that Newt had a rash with egg in 2017 and with peanut in 2018, and which allergens were never logged.' },
    'F02-18': { s: 'net', go: 'tool:in-season', try: 'Pick July and see blueberries, then October and see butternut squash with the soup beside it. The farmers market shows its hours.', gap: 'The calendar is a general one for the Midwest and Northeast. Live market listings come from the USDA in the real app.' },
    'F02-19': { s: 'works', go: 'tool:goals', try: 'See Rowan\'s fiber, protein and caffeine against each goal. Pick Agatha and see sodium against the 1,500 mg her doctor set. Choose Calcium under Start watching and she gets 1,200 mg, the number for her age. Then open Carbs and blood sugar: her meals over 60 grams of carbs went up far more than the rest.' },
    'F02-20': { s: 'works', go: 'tool:scale-and-swap', try: 'Type 36 servings. The cookies show 1 1/2 cups of sunflower seed butter and 384 grams. Flax and applesauce are offered for the egg.' },
    'F02-21': { s: 'works', go: 'tool:symptom-detective', try: 'Stomach ache after dinner points to pizza, with the count on ordinary evenings beside it. Switch to Migraine and it says it is too early to say.' },
    'F02-22': { s: 'works', go: 'tool:cheapest-store', try: 'See this week\'s list at Soylent Market and Big Trouble Warehouse Club, with the price for a pound. Then open Is that a good price and try eggs at $3.' },
    'F02-23': { s: 'partly', go: 'tool:fasting', try: 'Who shouldn\'t fast comes first. Agatha\'s fast before her blood test is listed with its hours. Set 18 hours and it tells you to ask a doctor.', gap: 'It shows when to eat again but has no live countdown.' },
    'F02-24': { s: 'works', go: 'tool:big-meal', try: 'Sunday dinner for eight shows when each step starts, and warns that the cookies and the chicken want the oven at two temperatures. Change the time to 5:00 PM.' },
    'F02-25': { s: 'works', go: 'tool:week-in-food', try: 'Read two good things and one easy change for Rowan. Pick Agatha and the change is about salt.' },
    'F02-26': { s: 'partly', go: 'tool:recipe-book', try: 'Read What We Eat When It Snows, with the story above the chicken soup. Copy it, or press the button to add the peanut cookies that nobody bakes now.', gap: 'Words only. Photos and page layout come in the real app.' },
    'F02-27': { s: 'works', go: 'tool:elimination', try: 'Two foods get dates to go out and come back one at a time. Type peanuts and it refuses to plan that at home.' },
    'F02-28': { s: 'works', go: 'tool:for-the-clinic', try: 'Agatha\'s sodium shows by meal, with the ham sandwich and pickle as the biggest source. Change Show to Carbohydrate, or copy the report at the bottom.' },
    'F02-29': { s: 'ai', go: 'x:ai', try: 'Open the AI screen and see that nothing is connected and nothing is sent without you.', gap: 'Needs a photo and your own AI account. Quick food log does the same job by typing.' },
    'F02-30': { s: 'ai', go: 'tool:ask-for-a-menu', try: 'Read the request it writes. It has the peanut rule and the food to use up, and no names.', gap: 'Sending it needs your own AI account. You can paste it there yourself today.' },
    'F02-31': { s: 'works', go: 'tool:leftovers', try: 'Half a roast chicken gets a use-by day, chicken and rice soup, and a freezer label to copy. Set the cooked date a week back and it says let it go.' },
    'F02-32': { s: 'works', go: 'tool:allergy-card', try: 'Newt\'s card shows peanuts in Spanish with how to say it. Switch to Japanese or French, then keep the card.' },
    'F02-33': { s: 'works', go: 'tool:freezer-day', try: 'Chili, squash soup and chicken soup made twice: all six onions are chopped at once. What to buy is listed, and the labels are ready to copy.' },
    'F02-34': { s: 'works', go: 'tool:cook-with-a-kid', try: 'Sunflower butter cookies with Newt: she measures, rolls and presses, and the oven stays with the grown-up. Try Butternut soup and see the sharp steps marked.' },
    'F02-35': { s: 'works', go: 'tool:dish-list', try: 'Newt\'s birthday party lists each dish with who makes it, what is in it and which courses are missing. Pick Potluck for the book club to compare.' },
  },
});
