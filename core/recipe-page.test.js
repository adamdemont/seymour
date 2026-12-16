// A recipe read off its page (December 16).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipeOf, minutesOf, plain } from './recipe-page.js';

const page = (/** @type {any} */ ld) => `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>Ad text</body></html>`;

test("a page's Recipe, inside @graph, with steps in sections and times in ISO 8601", () => {
  const html = page({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', name: 'Plant Kitchen' },
    { '@type': ['Recipe', 'NewsArticle'], name: 'Lentil Soup &amp; Greens', description: '<p>Hearty and quick.</p>', recipeYield: ['6', '6 servings'],
      prepTime: 'PT15M', cookTime: 'PT1H5M', recipeCategory: 'Main Course',
      recipeIngredient: ['1 cup red lentils', '&frac12; onion, diced', ''],
      recipeInstructions: [
        { '@type': 'HowToSection', name: 'Soup', itemListElement: [{ '@type': 'HowToStep', text: 'Rinse the lentils.' }, { '@type': 'HowToStep', text: 'Simmer 30 minutes.' }] },
        { '@type': 'HowToStep', text: 'Stir in the greens.' },
      ] },
  ] });
  assert.deepEqual(recipeOf(html, 'https://plant.example/soup'), {
    Name: 'Lentil Soup & Greens', Ingredients: '1 cup red lentils\n½ onion, diced',
    Instructions: 'Soup:\n1. Rinse the lentils.\n2. Simmer 30 minutes.\n3. Stir in the greens.',
    PrepMinutes: 15, CookMinutes: 65, Servings: 6, Description: 'Hearty and quick.', MealType: 'Dinner', SourceURL: 'https://plant.example/soup',
  });
});

test('steps as one string, total time only, and nothing made up', () => {
  const r = recipeOf(page({ '@type': 'Recipe', name: 'Oat Bars', recipeInstructions: 'Mix.\nBake.', totalTime: 'PT40M' }), 'https://x.example/');
  assert.deepEqual([r?.Instructions, r?.PrepMinutes, r?.CookMinutes, r?.Servings, r?.Ingredients, r?.MealType, r?.Description], ['1. Mix.\n2. Bake.', null, 40, null, null, null, null]);
});

test('a page with no Recipe, or broken JSON-LD, reads as none', () => {
  assert.equal(recipeOf('<script type="application/ld+json">{bad</script>' + page({ '@type': 'Article', name: 'News' }), 'https://x.example/'), null);
  assert.equal(minutesOf('P1DT2H'), 1560);
  assert.equal(minutesOf('20 minutes'), null);
  assert.equal(plain('Caf&eacute; &#8217;s <b>best</b>'), 'Café ’s best');
});
