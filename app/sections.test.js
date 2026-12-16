// Sections you use (the module manager, 12.21): which sections can be switched off, which
// are on, and the section a screen belongs to, so an off section's screens say so.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SWITCHABLE, FIXED, CONTENT, OPT_IN, onOnly, sectionOfScreen } from './sections.js';

test('every section can be switched off but Home, Search, Saved and Settings', () => {
  assert.deepEqual(SWITCHABLE, ['projects', 'tasks', 'journal', 'weather', 'jobs', 'products', 'documents', 'lists', 'resume', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'maintenance', 'watchlist', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights', ...CONTENT]);
  for (const id of OPT_IN) assert.ok(SWITCHABLE.includes(id), `${id} can be switched off again`);
  for (const id of ['home', 'search', 'saved', 'settings']) assert.ok(!SWITCHABLE.includes(id), id);
});

test('onOnly leaves out those switched off, ignoring any that can\'t be and anything not a list', () => {
  assert.deepEqual(onOnly(FIXED, ['tasks']), ['home', 'search', 'saved', 'projects', 'journal']);
  assert.deepEqual(onOnly(FIXED, ['home', 'search']), FIXED.filter((id) => id !== 'weather' && id !== 'jobs' && id !== 'products' && id !== 'documents' && id !== 'lists' && id !== 'resume' && id !== 'schools' && id !== 'courses' && id !== 'contacts' && id !== 'bills' && id !== 'vehicles' && id !== 'maintenance' && id !== 'watchlist' && id !== 'recalls' && id !== 'civic' && id !== 'updates' && id !== 'pets' && id !== 'collections' && id !== 'garden' && id !== 'medical' && id !== 'fitness' && id !== 'recipes' && id !== 'groceries' && id !== 'meals' && id !== 'budget' && id !== 'taxes' && id !== 'devices' && id !== 'websites' && id !== 'gifts' && id !== 'notebook' && id !== 'books' && id !== 'games' && id !== 'music' && id !== 'trips' && id !== 'flights'), 'Home and Search stay on');
  // Weather (December 11) starts off: on only once it's in sections.on, and off again when it's in sections.off too.
  assert.deepEqual(onOnly(FIXED, [], ['weather', 'jobs', 'products', 'documents', 'lists', 'resume', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'maintenance', 'watchlist', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights']), FIXED);
  assert.deepEqual(onOnly(FIXED, [], ['weather']), FIXED.filter((id) => id !== 'jobs' && id !== 'products' && id !== 'documents' && id !== 'lists' && id !== 'resume' && id !== 'schools' && id !== 'courses' && id !== 'contacts' && id !== 'bills' && id !== 'vehicles' && id !== 'maintenance' && id !== 'watchlist' && id !== 'recalls' && id !== 'civic' && id !== 'updates' && id !== 'pets' && id !== 'collections' && id !== 'garden' && id !== 'medical' && id !== 'fitness' && id !== 'recipes' && id !== 'groceries' && id !== 'meals' && id !== 'budget' && id !== 'taxes' && id !== 'devices' && id !== 'websites' && id !== 'gifts' && id !== 'notebook' && id !== 'books' && id !== 'games' && id !== 'music' && id !== 'trips' && id !== 'flights'));
  assert.deepEqual(onOnly(FIXED, ['weather'], ['weather', 'jobs', 'products', 'documents', 'lists', 'resume', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'maintenance', 'watchlist', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights']), FIXED.filter((id) => id !== 'weather'));
  assert.equal(sectionOfScreen('weather', { id: 'x' }), 'weather');
  assert.equal(sectionOfScreen('jobs', { id: 'tracker' }), 'jobs');
  assert.deepEqual(onOnly(CONTENT, null), CONTENT);
  assert.deepEqual(onOnly(CONTENT, 'articles'), CONTENT);
});

test('a screen\'s section: content screens by their section, Tasks, Projects and Journal by name, Movies and shows under Videos', () => {
  assert.equal(sectionOfScreen('section', { section: 'articles' }), 'articles');
  assert.equal(sectionOfScreen('item', { section: 'events' }), 'events');
  assert.equal(sectionOfScreen('source', { section: 'forums' }), 'forums');
  assert.equal(sectionOfScreen('task', {}), 'tasks');
  assert.equal(sectionOfScreen('project', {}), 'projects');
  assert.equal(sectionOfScreen('journalEntry', {}), 'journal');
  assert.equal(sectionOfScreen('watchlist', {}), 'watchlist');
  assert.equal(sectionOfScreen('recalls', {}), 'recalls');
  assert.equal(sectionOfScreen('civic', {}), 'civic');
  assert.equal(sectionOfScreen('updates', {}), 'updates');
  assert.equal(sectionOfScreen('pets', {}), 'pets');
  assert.equal(sectionOfScreen('collections', {}), 'collections');
  assert.equal(sectionOfScreen('garden', {}), 'garden');
  assert.equal(sectionOfScreen('medical', {}), 'medical');
  assert.equal(sectionOfScreen('fitness', {}), 'fitness');
  assert.equal(sectionOfScreen('recipes', {}), 'recipes');
  assert.equal(sectionOfScreen('groceries', {}), 'groceries');
  assert.equal(sectionOfScreen('meals', {}), 'meals');
  assert.equal(sectionOfScreen('budget', {}), 'budget');
  assert.equal(sectionOfScreen('taxes', {}), 'taxes');
  assert.equal(sectionOfScreen('devices', {}), 'devices');
  assert.equal(sectionOfScreen('websites', {}), 'websites');
  assert.equal(sectionOfScreen('gifts', {}), 'gifts');
  assert.equal(sectionOfScreen('notebook', {}), 'notebook');
  assert.equal(sectionOfScreen('books', {}), 'books');
  assert.equal(sectionOfScreen('games', {}), 'games');
  assert.equal(sectionOfScreen('music', {}), 'music');
  assert.equal(sectionOfScreen('trips', {}), 'trips');
  assert.equal(sectionOfScreen('flights', {}), 'flights');
  assert.equal(sectionOfScreen('home', {}), null);
  assert.equal(sectionOfScreen('settings', {}), null);
});
