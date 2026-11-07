// The Recipes module with the core (docs/modules/7.1-recipes.md): detection by recipe
// cards and words in a food blog's items (7.1), the recipe read from a page's JSON-LD in
// its many shapes, and ingredients that scale with servings and convert between units,
// oven temperatures with them (7.1.1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import recipes from './module.js';
import settings from './settings.js';
import { recipeIn, minutesOf, servingsOf } from './recipe.js';
import { scaleLine, stepIn, numberOf } from './quantities.js';

resetModules();
registerModule(blogs);
registerModule(recipes);
setCatalog('en-US', { ...en, ...moduleWords() });

const feedOf = (/** @type {string[]} */ bodies) => parseFeed(`<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Pitcher Kitchen</title><link>https://cook.example/</link>${bodies.map((b, i) => `<item><title>Dish ${i}</title><link>https://cook.example/${i}/</link><guid>${i}</guid><content:encoded><![CDATA[${b}]]></content:encoded></item>`).join('')}</channel></rss>`);

test('7.1: a food blog whose posts carry recipe cards, or name ingredients and steps, is Recipes; its items are Recipes', () => {
  const card = '<div class="wprm-recipe-container"><div class="wprm-recipe">Pie</div></div>';
  assert.deepEqual(detectType({ url: 'https://cook.example/feed', feed: feedOf([card, card, '<p>News</p>']) }), { type: 'Recipes', itemType: 'Recipe', reason: 'Recipe cards in 2 of 3 items' });
  const words = '<h2>Ingredients</h2><ul><li>Flour</li></ul><h2>Instructions</h2><ol><li>Mix</li></ol>';
  assert.equal(detectType({ url: 'https://cook.example/feed', feed: feedOf([words, words, words, '<p>Hi</p>']) }).reason, 'Recipes in 3 of 4 items');
  assert.equal(detectType({ url: 'https://cook.example/feed', feed: feedOf(['<p>a</p>', '<p>b</p>', words]) }).type, 'Blogs', 'one recipe in three is a blog');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Recipes', 'Blogs']);
  assert.equal(itemType('Recipe')?.layout, 'cards');
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['recipes_units', 'written'], ['recipes_open_as', 'card'], ['recipes_screen_on', true], ['recipes_keep_offline', true]]);
});

test('7.1.1: the recipe in a page\'s JSON-LD, alone, in a list or in Yoast\'s graph; steps as text, HowToSteps or HowToSections', () => {
  const page = (/** @type {unknown} */ ld) => `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><script>alert(1)</script></body></html>`;
  const recipe = {
    '@type': ['Recipe'], name: 'Pitcher Pie &amp; Cream', description: '<p>A pie.</p>', image: [{ '@type': 'ImageObject', url: 'https://cook.example/pie.jpg' }],
    recipeYield: ['8', '8 slices'], prepTime: 'PT20M', cookTime: 'PT1H5M', totalTime: 'P0DT1H25M',
    recipeIngredient: ['1 1/2 cups flour', '½ tsp salt', '<b>2</b> eggs'],
    recipeInstructions: [
      { '@type': 'HowToSection', name: 'Crust', itemListElement: [{ '@type': 'HowToStep', text: 'Mix the flour and salt.' }, { '@type': 'HowToStep', text: 'Chill.' }] },
      { '@type': 'HowToSection', name: 'Filling', itemListElement: [{ '@type': 'HowToStep', text: 'Bake at 350°F for 65 minutes.' }] },
    ],
    recipeCuisine: ['American'], recipeCategory: 'Dessert',
  };
  const expected = {
    name: 'Pitcher Pie & Cream', description: 'A pie.', image: 'https://cook.example/pie.jpg', yields: '8 slices', servings: 8,
    prepMinutes: 20, cookMinutes: 65, totalMinutes: 85, ingredients: ['1 1/2 cups flour', '½ tsp salt', '2 eggs'],
    sections: [{ name: 'Crust', steps: ['Mix the flour and salt.', 'Chill.'] }, { name: 'Filling', steps: ['Bake at 350°F for 65 minutes.'] }],
    cuisine: 'American', category: 'Dessert',
  };
  assert.deepEqual(recipeIn(page(recipe)), expected);
  assert.deepEqual(recipeIn(page({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, { '@type': 'Article' }, recipe] })), expected, 'in Yoast\'s graph');
  assert.deepEqual(recipeIn(page([{ '@type': 'Organization' }, recipe])), expected, 'in a list');
  const plainSteps = recipeIn(page({ '@type': 'Recipe', name: 'Tea', recipeIngredient: ['1 teabag'], recipeInstructions: 'Boil water.\nSteep for 3 minutes.' }));
  assert.deepEqual(plainSteps?.sections, [{ name: null, steps: ['Boil water.', 'Steep for 3 minutes.'] }]);
  assert.deepEqual(recipeIn(page({ '@type': 'Recipe', recipeInstructions: [{ '@type': 'HowToStep', text: 'Toast.' }], recipeIngredient: ['bread'] }))?.sections, [{ name: null, steps: ['Toast.'] }]);
  assert.equal(recipeIn('<html><script type="application/ld+json">{ not json</script></html>'), null);
  assert.equal(recipeIn(page({ '@type': 'Article', name: 'Not a recipe' })), null);
  assert.equal(minutesOf('PT90M'), 90);
  assert.equal(minutesOf('nonsense'), null);
  assert.equal(servingsOf('Makes 12 cookies'), 12);
  assert.equal(servingsOf(null), null);
});

test('7.1.1: ingredients scale with servings, as cooks write amounts; Metric and US convert them, and oven temperatures', () => {
  assert.equal(numberOf('1 1/2'), 1.5);
  assert.equal(numberOf('1½'), 1.5);
  assert.equal(numberOf('1,5'), 1.5);
  for (const [line, factor, units, out] of /** @type {[string, number, any, string][]} */ ([
    ['1 1/2 cups flour', 2, 'written', '3 cups flour'],
    ['½ tsp salt', 3, 'written', '1½ tsp salt'],
    ['2-3 cloves garlic', 2, 'written', '4–6 cloves garlic'],
    ['200 g butter', 0.5, 'written', '100 g butter'],
    ['3 eggs', 0.5, 'written', '1½ eggs'],
    ['1 T butter', 2, 'written', '2 T butter'],
    ['salt to taste', 2, 'written', 'salt to taste'],
    ['2 tomatoes', 1, 'written', '2 tomatoes'],
    ['1 cup milk', 1, 'metric', '240 ml milk'],
    ['8 oz cheese', 1, 'metric', '225 g cheese'],
    ['2 lb chicken thighs', 1.5, 'metric', '1.4 kg chicken thighs'],
    ['1 t vanilla', 1, 'metric', '5 ml vanilla'],
    ['250 ml cream', 1, 'us', '1 cup cream'],
    ['500 g flour', 1, 'us', '1⅛ lb flour'],
    ['900-1100 g potatoes', 1, 'us', '2–2⅜ lb potatoes'],
    ['200 g butter', 1, 'metric', '200 g butter'],
  ])) assert.equal(scaleLine(line, factor, units), out, `${line} × ${factor}, ${units}`);
  assert.equal(stepIn('Bake at 350°F for 20 minutes', 'metric'), 'Bake at 175°C for 20 minutes');
  assert.equal(stepIn('Heat the oven to 180 °C.', 'us'), 'Heat the oven to 355°F.');
  assert.equal(stepIn('Bake at 350 degrees F', 'metric'), 'Bake at 175°C');
  assert.equal(stepIn('Bake at 350°F', 'written'), 'Bake at 350°F');
});

test('7.1.1: an amount written as a plain fraction scales whole', () => {
  assert.equal(scaleLine('1/2 tsp salt', 1.25), '⅝ tsp salt');
  assert.equal(scaleLine('3/4 cup sugar', 2), '1½ cup sugar');
  assert.equal(scaleLine('1 1/2 cups flour', 1 / 3), '½ cups flour');
});
