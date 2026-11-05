// 0.13.1: switching a module off takes its types, sidebar entries, settings sections,
// Add sources, platforms and parts out of what the registry answers, and stops its checks;
// its words, queries and settings' definitions stay, so its data reads as it was and comes
// back when it's switched on. Modules that rely on it go off with it, named first; one
// switched on brings back what it relies on; the base type can't be switched off; and the
// switch is one synced setting. Real modules and two made-up ones that rely on others.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../db/node-loader.js';
import { registerModule, resetModules, modulesOff, offFrom, allModules, registeredModules, isModuleOn, dependentsOf, reliedOnBy, feedTypes, feedTypeOff, itemTypeOff, itemType,
  moduleSections, moduleSettings, moduleWords, searchSources, finderFor, platformOf, platformPart, detectType } from './modules.js';
import { QUERIES } from './queries.js';
import blogs from '../modules/1.1-blogs/module.js';
import podcasts from '../modules/3.5-podcasts/module.js';
import video from '../modules/3.10-video/module.js';

const { isDevice, definition, values } = await import('./settings.js');
const { connections } = await import('./services.js');

/** A module that relies on Podcasts, and one that relies on that one. @param {string} id @param {string[]} reliesOn */
const leaning = (id, reliesOn) => ({ id, name: `Made up ${id}`, reliesOn, services: [], premium: false, feedTypes: [], itemTypes: [] });

beforeEach(() => {
  resetModules();
  for (const m of [blogs, podcasts, video, leaning('9.1', ['3.5']), leaning('9.2', ['9.1'])]) registerModule(/** @type {any} */ (m));
});

test('off, a module\'s types, sections, Add sources, platforms and connections go; its words, queries and settings stay', async () => {
  modulesOff.value = offFrom(['3.5', '3.10']);
  assert.deepEqual(feedTypes().map((f) => f.type), ['Blogs']);
  assert.equal(itemType('Episode'), null);
  assert.equal(itemType('Video'), null);
  assert.ok(feedTypeOff('Podcasts') && feedTypeOff('Video') && !feedTypeOff('Blogs'));
  assert.ok(itemTypeOff('Episode') && itemTypeOff('Short') && !itemTypeOff('Article'));
  assert.equal(itemTypeOff('Event'), false, 'a type no module has isn\'t off');
  assert.deepEqual(moduleSections(), []);
  assert.deepEqual(searchSources(), []);
  assert.equal(finderFor('@veritasium'), null);
  assert.equal(platformOf('https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA'), null);
  assert.equal(await platformPart('YouTube'), null, 'no history or lengths are asked for');
  assert.deepEqual(connections().map((c) => c.id), ['imageProxy', 'oembed']);
  // A podcast's feed reads as a blog while Podcasts is off: detection only suggests.
  assert.equal(detectType({ url: 'https://p.example/feed', feed: /** @type {any} */ ({ items: [{ enclosure: { url: 'https://p.example/1.mp3', type: 'audio/mpeg' } }], namespaces: [] }) }).type, 'Blogs');
  // What stays: words, queries, the settings' definitions.
  assert.ok(moduleWords()['settings.section.podcasts']);
  assert.ok(QUERIES['podcasts.upNext']);
  assert.ok(moduleSettings().some((d) => d.key === 'youtube_privacy'));
  assert.equal(definition('podcasts_privacy')?.fallback, false);
  // Back on, everything is as it was.
  modulesOff.value = offFrom([]);
  assert.deepEqual(feedTypes().map((f) => f.type), ['Video', 'Podcasts', 'Blogs']);
  assert.deepEqual(moduleSections(), ['podcasts', 'youtube']);
  assert.equal(searchSources().length, 2);
  assert.ok(await platformPart('YouTube'));
});

test('modules that rely on one go off with it; one switched on brings back what it relies on; Blogs can\'t go off', () => {
  assert.deepEqual(dependentsOf('3.5').map((m) => m.id), ['9.1', '9.2']);
  assert.deepEqual(reliedOnBy('9.2').map((m) => m.id), ['3.5', '9.1']);
  assert.deepEqual([...offFrom(['3.5'])].sort(), ['3.5', '9.1', '9.2']);
  assert.deepEqual([...offFrom(['9.1'])].sort(), ['9.1', '9.2']);
  assert.deepEqual([...offFrom(['1.1', 'nope', 42, '3.10'])], ['3.10'], 'the base type, unknown numbers and nonsense are dropped');
  assert.deepEqual([...offFrom('not a list')], []);
  modulesOff.value = offFrom(['9.1']);
  assert.ok(isModuleOn('3.5') && !isModuleOn('9.1') && !isModuleOn('9.2'));
  assert.deepEqual(allModules().map((m) => m.id), ['1.1', '3.5', '3.10']);
  assert.equal(registeredModules().length, 5);
  assert.equal(blogs.base, true);
});

test('the switch is the synced modules_off setting, and the registry follows it in every tab', async () => {
  const def = /** @type {any} */ (definition('modules_off'));
  assert.equal(isDevice(def), false);
  assert.equal(def.hidden, true, 'the Modules screen draws its switches');
  const { startModuleSwitch } = await import('./module-switch.js');
  startModuleSwitch();
  values.value = { ...values.value, modules_off: ['3.10'] };
  assert.deepEqual([...modulesOff.value], ['3.10']);
  values.value = { ...values.value, modules_off: [] };
  assert.deepEqual([...modulesOff.value], []);
});
