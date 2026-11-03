// Settings (docs/data-model.md, "Settings"): the one list of every setting with its
// section, type, allowed values and default, read by the Settings screen and by the code
// that honors each one. A setting with no row uses its default. Display settings stay on
// this device (DeviceSettings); the rest follow you (Settings, synced).
//
//   setting('theme')                   → 'midnight'      (a signal read: screens re-render)
//   setSetting('theme', 'paper')        → writes it, every tab sees it
//
// Keys are lowercase with underscores. Values are JSON in the library.

import { signal, computed, effect } from '@preact/signals';
import { library } from './library.js';
import { THEMES } from './themes.js';
import { moduleSettings } from './modules.js';

/**
 * @typedef {object} SettingDef
 * @property {string} key
 * @property {string} section the core's (appearance, reading, playback, updates, storage, data, logs) or a module's own
 * @property {'choice' | 'switch' | 'number' | 'time' | 'json'} type
 * @property {boolean} [hidden] kept by the app, not shown on the Settings screen
 * @property {unknown} fallback the default
 * @property {readonly string[]} [options] for a choice; each is a catalog key suffix: settings.<key>.<option>
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 * @property {boolean} [device] kept on this device whatever the section
 * @property {'percent' | 'seconds'} [unit] how a number reads beside its slider
 */

/** @type {readonly SettingDef[]} */
export const SETTINGS = [
  // Appearance (0.8.5, 0.8.10): the whole section stays on this device by default.
  { key: 'theme_mode', section: 'appearance', type: 'choice', fallback: 'one', options: ['one', 'device', 'schedule'] },
  { key: 'theme', section: 'appearance', type: 'choice', fallback: 'midnight', options: THEMES },
  { key: 'theme_day', section: 'appearance', type: 'choice', fallback: 'daylight', options: THEMES },
  { key: 'theme_night', section: 'appearance', type: 'choice', fallback: 'midnight', options: THEMES },
  { key: 'night_from', section: 'appearance', type: 'time', fallback: '20:00' },
  { key: 'night_until', section: 'appearance', type: 'time', fallback: '07:00' },
  { key: 'text_size', section: 'appearance', type: 'number', fallback: 100, min: 80, max: 140, step: 10 },
  { key: 'color_threads', section: 'appearance', type: 'switch', fallback: true },
  { key: 'unread_counts', section: 'appearance', type: 'switch', fallback: true },
  { key: 'dates', section: 'appearance', type: 'choice', fallback: 'relative', options: ['relative', 'exact'] },
  { key: 'opening_view', section: 'appearance', type: 'choice', fallback: 'unread', options: ['unread', 'all', 'today', 'dashboard'] },
  { key: 'dashboard_widgets', section: 'appearance', type: 'json', fallback: null, hidden: true },
  { key: 'setup_done', section: 'appearance', type: 'json', fallback: false, hidden: true, device: true },
  { key: 'reader_width', section: 'appearance', type: 'json', fallback: 0, hidden: true, device: true },
  { key: 'focus_mode', section: 'reading', type: 'switch', fallback: false },
  { key: 'dyslexia_font', section: 'appearance', type: 'switch', fallback: false },
  // Reading (0.7.7, 0.7.26), layouts (0.7.1, 0.7.2) and view options (0.7.11)
  { key: 'layout', section: 'reading', type: 'choice', fallback: 'table', options: ['table', 'list', 'cards', 'magazine'] },
  { key: 'layout_by_type', section: 'reading', type: 'json', fallback: {}, hidden: true },
  { key: 'collapse_duplicates', section: 'reading', type: 'switch', fallback: true },
  { key: 'full_text', section: 'reading', type: 'switch', fallback: false },
  { key: 'full_text_min_words', section: 'reading', type: 'number', fallback: 300, min: 50, max: 2000, step: 50 },
  { key: 'columns', section: 'reading', type: 'json', fallback: { feed: true, date: true, length: false }, hidden: true },
  { key: 'show_images', section: 'reading', type: 'switch', fallback: true },
  { key: 'show_summaries', section: 'reading', type: 'switch', fallback: true },
  { key: 'reading_time', section: 'reading', type: 'switch', fallback: true },
  { key: 'reading_speed', section: 'reading', type: 'number', fallback: 230, min: 100, max: 500, step: 10 },
  { key: 'mark_read_on_open', section: 'reading', type: 'switch', fallback: true },
  { key: 'links_same_tab', section: 'reading', type: 'switch', fallback: false },
  { key: 'image_proxy', section: 'reading', type: 'switch', fallback: true },
  { key: 'single_key_shortcuts', section: 'reading', type: 'switch', fallback: true },
  { key: 'swipe_left', section: 'reading', type: 'choice', fallback: 'read', options: ['read', 'star', 'save', 'none'] },
  { key: 'swipe_right', section: 'reading', type: 'choice', fallback: 'save', options: ['read', 'star', 'save', 'none'] },
  // Playback (0.7.27, 3.5.3): every player shares these; a podcast can have its own speed,
  // skips and next-episode choice (Feeds.PlaybackOptions, 3.5.5).
  { key: 'resume_playback', section: 'playback', type: 'switch', fallback: true },
  { key: 'resume_after_seconds', section: 'playback', type: 'number', fallback: 15, min: 0, max: 120, step: 5, unit: 'seconds' },
  { key: 'mark_read_when_finished', section: 'playback', type: 'switch', fallback: true },
  { key: 'playback_speed', section: 'playback', type: 'number', fallback: 100, min: 50, max: 300, step: 5, unit: 'percent' },
  { key: 'skip_seconds', section: 'playback', type: 'number', fallback: 30, min: 5, max: 120, step: 5, unit: 'seconds' },
  { key: 'lock_screen_controls', section: 'playback', type: 'switch', fallback: true },
  { key: 'play_next', section: 'playback', type: 'switch', fallback: true },
  { key: 'player_item', section: 'playback', type: 'json', fallback: null, hidden: true, device: true }, // what this device's player holds, so it's there after a reload
  // Updates (0.4.10, 0.4.12)
  { key: 'feed_fetch_interval_minutes', section: 'updates', type: 'choice', fallback: 60, options: ['15', '30', '60', '180', '360', '720', '1440'] },
  { key: 'feeds_at_once', section: 'updates', type: 'number', fallback: 4, min: 1, max: 8, step: 1, device: true },
  { key: 'back_off_failing', section: 'updates', type: 'switch', fallback: true },
  // Storage and offline (0.3): cleanup syncs; the rest depends on the device, so stays on it
  // (docs/data-model.md, "Device-only settings"). Decided in v0.4 where the Requirements
  // left it open: the levels match the Storage screen's v0.2 meter (Plenty from 5 GB free,
  // red under 1 GB, the warning's own figure), downloads stop with 500 MB left, a download
  // goes to the device's Downloads folder, and data saver is off until you choose.
  { key: 'item_retention_days', section: 'storage', type: 'choice', fallback: 0, options: ['0', '30', '90', '365'] },
  { key: 'trash_empty_after_days', section: 'storage', type: 'choice', fallback: 0, options: ['0', '7', '30', '90'] },
  { key: 'recent_cache_items', section: 'storage', type: 'choice', fallback: 200, options: ['0', '50', '100', '200', '500', '1000'], device: true },
  { key: 'data_saver', section: 'storage', type: 'choice', fallback: 'off', options: ['off', 'mobile', 'always'], device: true },
  { key: 'download_destination', section: 'storage', type: 'choice', fallback: 'device', options: ['device', 'seymour', 'both'], device: true },
  { key: 'storage_green_gb', section: 'storage', type: 'choice', fallback: 5, options: ['2', '5', '10', '20'], device: true },
  { key: 'storage_red_gb', section: 'storage', type: 'choice', fallback: 1, options: ['1', '2', '3', '5'], device: true },
  { key: 'storage_stop_mb', section: 'storage', type: 'choice', fallback: 500, options: ['0', '250', '500', '1000', '2000'], device: true },
  { key: 'storage_protect_asked', section: 'storage', type: 'json', fallback: false, hidden: true, device: true }, // asked the browser to keep Seymour's storage (0.3.11), once
  // Sync and data (docs/sync.md, "When devices sync"): how often this device syncs while Seymour is open.
  { key: 'sync_interval_seconds', section: 'data', type: 'choice', fallback: 60, options: ['30', '60', '120', '300'], device: true },
  // Logs (device only)
  { key: 'log_retention_days', section: 'logs', type: 'choice', fallback: 0, options: ['0', '30', '90', '365'], device: true },
  { key: 'log_level', section: 'logs', type: 'choice', fallback: 'Normal', options: ['Normal', 'Debug'], device: true },
];

const DEFS = new Map(SETTINGS.map((d) => [d.key, d]));
/** Every setting: the core's, then each module's (core/modules.js). */
export const allSettings = () => [...SETTINGS, ...moduleSettings()];
/** Sections this device keeps to itself (docs/data-model.md, "Settings that follow you"). */
const OWN_SECTIONS = ['appearance'];

/** @type {import('@preact/signals').Signal<Record<string, unknown>>} */
export const values = signal({});
export const loaded = signal(false);

/** Reads the settings from the library, and again whenever they change in any tab. */
function load() {
  if (!library) return;
  const run = async () => {
    try {
      const rows = await library.query('settings.all');
      /** @type {Record<string, unknown>} */ const v = {};
      // Device values win over synced ones for the sections this device keeps.
      for (const r of rows.sort((/** @type {any} */ a, /** @type {any} */ b) => a.device - b.device)) {
        try { v[r.key] = JSON.parse(r.value); } catch { /* a value that isn't JSON is ignored */ }
      }
      values.value = v;
      loaded.value = true;
    } catch { /* the library isn't open yet; the next change re-runs this */ }
  };
  run();
  library.onChange((tables) => { if (tables.includes('Settings') || tables.includes('DeviceSettings')) run(); });
  effect(() => { if (library.state.value.open) run(); });
}
load();

/** The current value of a setting, or its default. Reading it in a component subscribes. */
export function setting(/** @type {string} */ key) {
  const def = definition(key);
  const v = values.value[key];
  if (v === undefined || v === null) return def?.fallback;
  if (def?.type === 'number' && typeof v !== 'number') return Number(v) || def.fallback;
  return v;
}

export const isDevice = (/** @type {SettingDef} */ def) => def.device || OWN_SECTIONS.includes(def.section);

/** Writes a setting where it belongs. Resolves when the library has it. */
export async function setSetting(/** @type {string} */ key, /** @type {unknown} */ value) {
  const def = definition(key);
  if (!def) throw new Error(`no setting ${key}`);
  // Shown at once; the library's answer confirms it.
  values.value = { ...values.value, [key]: value };
  if (isDevice(def)) {
    await library.deviceWrite([{ table: 'DeviceSettings', key, values: { value } }]);
  } else {
    const json = JSON.stringify(value);
    await library.change([
      { o: 'put', t: 'Settings', k: key, v: { SettingValue: json, CreatedAt: Date.now() } },
      { o: 'set', t: 'Settings', k: key, v: { SettingValue: json } },
    ]);
  }
}

export const definition = (/** @type {string} */ key) => DEFS.get(key) ?? moduleSettings().find((d) => d.key === key) ?? null;

/* ------------------------------------------------------------------ the theme */

const prefersDark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const dark = signal(prefersDark?.matches ?? true);
prefersDark?.addEventListener?.('change', (e) => { dark.value = e.matches; });
const minute = signal(Date.now());
// The schedule's clock. In Node (the tests) it mustn't keep the process waiting.
if (typeof setInterval === 'function') /** @type {any} */ (setInterval(() => { minute.value = Date.now(); }, 30_000))?.unref?.();

/** "20:00" → minutes since midnight. */
const minutesOf = (/** @type {string} */ hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** Whether a schedule says it's night: from and until can wrap past midnight. */
export function isNight(/** @type {string} */ from, /** @type {string} */ until, at = new Date()) {
  const now = at.getHours() * 60 + at.getMinutes();
  const f = minutesOf(from), u = minutesOf(until);
  return f <= u ? now >= f && now < u : now >= f || now < u;
}

/** The theme to show right now (0.8.5): one theme, the device's light or dark, or the schedule. */
export const activeTheme = computed(() => {
  const mode = setting('theme_mode');
  if (mode === 'device') return dark.value ? /** @type {string} */ (setting('theme_night')) : /** @type {string} */ (setting('theme_day'));
  if (mode === 'schedule') { void minute.value; return isNight(/** @type {string} */ (setting('night_from')), /** @type {string} */ (setting('night_until'))) ? /** @type {string} */ (setting('theme_night')) : /** @type {string} */ (setting('theme_day')); }
  return /** @type {string} */ (setting('theme'));
});

/** Applies the theme and text size to the page, and remembers the theme for the next start. */
export function applyAppearance(/** @type {Document} */ doc = document) {
  effect(() => {
    const theme = activeTheme.value;
    doc.documentElement.dataset.theme = theme;
    doc.documentElement.style.setProperty('--text-scale', String(Number(setting('text_size')) / 100));
    doc.documentElement.classList.toggle('no-threads', setting('color_threads') === false);
    doc.documentElement.classList.toggle('dyslexia', setting('dyslexia_font') === true);
    try { localStorage.setItem('seymour.theme', theme); } catch { /* private window */ }
  });
}

/** The theme remembered from last time, so the first paint isn't the default's. */
export function rememberedTheme() {
  try { const t = localStorage.getItem('seymour.theme'); return t && THEMES.includes(/** @type {any} */ (t)) ? t : null; } catch { return null; }
}
