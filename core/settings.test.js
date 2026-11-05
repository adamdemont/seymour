// The one list of settings (core/settings.js), with every module's: each setting has its
// words and a line of help, in a section the Settings screen has (0.10.1, 0.10.2); v0.5's
// sections hold the Requirements tab's defaults (0.10.3); and each is synced or kept on
// this device as its section says. Settings → Connections draws its section's switches in
// its cards; the Chromium test (app/app.test.js) finds every control on its screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../db/node-loader.js';
import { registerModule, resetModules, moduleWords, registeredModules } from './modules.js';
import en from '../app/catalog/en.js';
import { THEMES } from './themes.js';
import blogs from '../modules/1.1-blogs/module.js';
import podcasts from '../modules/3.5-podcasts/module.js';
import video from '../modules/3.10-video/module.js';

const { allSettings, isDevice, definition, CORE_SECTIONS } = await import('./settings.js');

resetModules();
for (const m of [blogs, podcasts, video]) registerModule(m);
const words = { ...en, ...moduleWords() };
const sections = new Set([...CORE_SECTIONS, ...registeredModules().flatMap((m) => m.sections ?? [])]);

test('0.10.2: every setting has its words, a line of help, words for each choice, and a section the screen has', () => {
  const missing = [];
  for (const d of allSettings()) {
    if (!sections.has(d.section)) missing.push(`${d.key}: no section ${d.section}`);
    if (d.hidden) continue;
    for (const k of [`settings.${d.key}`, `settings.${d.key}.help`]) if (!(k in words)) missing.push(k);
    // A theme is named by its own words (theme.<name>), shown on its swatch.
    for (const o of d.options ?? []) { const k = d.options === THEMES ? `theme.${o}` : `settings.${d.key}.${o}`; if (!(k in words)) missing.push(k); }
    if (d.unit && !(`settings.unit.${d.unit}` in words)) missing.push(`settings.unit.${d.unit}`);
  }
  for (const s of sections) for (const k of [`settings.section.${s}`, `settings.section.${s}.intro`]) if (!(k in words)) missing.push(k);
  assert.deepEqual(missing, []);
  assert.equal(new Set(allSettings().map((d) => d.key)).size, allSettings().length, 'each key once');
});

test('0.10.1: General, Connections, Logs and Modules are sections, in the order docs/screens.md lists them', () => {
  const order = CORE_SECTIONS;
  for (const [a, b] of [['general', 'appearance'], ['data', 'connections'], ['connections', 'logs'], ['logs', 'modules']]) assert.ok(order.indexOf(a) < order.indexOf(b), `${a} before ${b}`);
});

test('0.10.3: v0.5\'s sections hold the Requirements\' defaults', () => {
  const fallback = (/** @type {string} */ k) => definition(k)?.fallback;
  // General: English (US); dates, times and numbers follow the device.
  assert.equal(fallback('language'), 'en-US');
  assert.deepEqual(definition('language')?.options, ['en-US'], 'only what\'s translated');
  assert.equal(fallback('formats'), 'device');
  // Connections: every outside service on; no keys of your own.
  for (const k of ['image_proxy', 'oembed', 'podcasts_apple_search', 'podcasts_index_search', 'youtube_data', 'youtube_sponsorblock', 'youtube_dearrow']) assert.equal(fallback(k), true, k);
  assert.deepEqual(allSettings().filter((d) => d.section === 'connections').map((d) => d.key).sort(), ['image_proxy', 'oembed', 'podcasts_apple_search', 'podcasts_index_search', 'youtube_data']);
  // Logs: record everything, keep entries forever (or 1 day to a year), request details 7 days (1 to 30).
  assert.equal(fallback('log_level'), 'Debug');
  assert.deepEqual(definition('log_level')?.options, ['Error', 'Warning', 'Normal', 'Debug']);
  assert.equal(fallback('log_retention_days'), 0);
  assert.deepEqual(definition('log_retention_days')?.options, ['0', '1', '7', '30', '90', '365']);
  assert.deepEqual([fallback('log_request_days'), definition('log_request_days')?.min, definition('log_request_days')?.max], [7, 1, 30]);
  // Modules: all on.
  assert.deepEqual(fallback('modules_off'), []);
});

test('settings follow you unless they\'re about this device: language, formats, connections and modules sync; Logs stay here', () => {
  for (const k of ['language', 'formats', 'clock', 'week_start', 'date_order', 'image_proxy', 'oembed', 'youtube_data', 'podcasts_index_search', 'modules_off']) assert.equal(isDevice(/** @type {any} */ (definition(k))), false, k);
  for (const k of ['log_level', 'log_retention_days', 'log_request_days']) assert.equal(isDevice(/** @type {any} */ (definition(k))), true, k);
  // What the app keeps for itself, which Reset to defaults leaves alone.
  assert.deepEqual(allSettings().filter((d) => d.kept).map((d) => d.key).sort(), ['player_item', 'setup_done', 'storage_protect_asked']);
});
