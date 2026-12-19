// Sections you use (the module manager, 12.21): which sections can be switched off, which
// are on, and the section a screen belongs to, so an off section's screens say so.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SWITCHABLE, FIXED, CONTENT, OPT_IN, onOnly, sectionOfScreen } from './sections.js';
import { SPEC_MODULES } from './spec/index.js';

test('every section can be switched off but Home, Search, Saved and Settings', () => {
  assert.deepEqual(SWITCHABLE, ['projects', 'tasks', 'journal', 'weather', 'jobs', 'products', 'documents', 'lists', 'resume', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights', 'feeds', 'sports', 'places', 'network', 'insurance', 'investments', 'restaurants', 'goals', 'credit', 'freestuff', 'income', 'liabilities', 'nutrition', 'sides', 'snacks', 'beverages', 'dental', 'hygiene', 'mental', 'institutions', 'laws', 'elections', 'knowledge', 'movies', 'radio', 'standup', 'television', 'theater', 'regulations', 'locals', 'heritage', 'attractions', 'fauna', 'flora', 'fungi', 'microbes', 'sources', 'apps', 'systems', ...CONTENT, ...SPEC_MODULES.map((m) => m.sid)]);
  for (const id of OPT_IN) assert.ok(SWITCHABLE.includes(id), `${id} can be switched off again`);
  for (const id of ['home', 'search', 'saved', 'settings']) assert.ok(!SWITCHABLE.includes(id), id);
});

test('onOnly leaves out those switched off, ignoring any that can\'t be and anything not a list', () => {
  const ON = FIXED.filter((id) => !OPT_IN.includes(id));
  assert.deepEqual(onOnly(FIXED, ['tasks']), ON.filter((id) => id !== 'tasks'));
  assert.deepEqual(onOnly(FIXED, ['home', 'search']), ON, 'Home and Search stay on');
  // December 19: only the sensitive modules (Recovery, Reproductive, Immigration, Dating) start off; every other module starts on.
  assert.deepEqual([...OPT_IN].sort(), SPEC_MODULES.filter((m) => m.sensitive).map((m) => m.sid).sort());
  assert.deepEqual([...OPT_IN].sort(), ['dating', 'immigration', 'recovery', 'reproductive']);
  assert.deepEqual(onOnly(FIXED, []), ON);
  assert.deepEqual(onOnly(FIXED, [], OPT_IN), FIXED, 'a sensitive module shows once it is turned on');
  assert.deepEqual(onOnly(FIXED, ['weather', 'sports']), ON.filter((id) => id !== 'weather' && id !== 'sports'));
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
  assert.equal(sectionOfScreen('movies', {}), 'movies');
  assert.equal(sectionOfScreen('television', {}), 'television');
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
