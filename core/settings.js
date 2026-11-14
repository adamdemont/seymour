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
import { customOf, paintColors } from './custom-themes.js';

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
 * @property {'percent' | 'seconds' | 'pixels' | 'days'} [unit] how a number reads beside its slider
 * @property {{ to: string, when: unknown, value: unknown }} [yields] while setting `to` is `when`, this one is `value` and can't be changed (v0.5: No autoplay anywhere, Captions always on)
 * @property {(v: unknown) => unknown} [migrate] turns a value an earlier version kept into today's
 * @property {boolean} [kept] the app's own record (setup done, the player's episode), not a choice: Reset to defaults leaves it
 * @property {(value: unknown) => Promise<unknown>} [changed] what the change does to what's already in the library (Shorts moving when the Shorts setting changes), run once, on the device where you changed it; other devices get what it changed through sync
 */

/** The fonts Seymour serves itself (design/tokens.json), then the device's own. */
export const BUILT_IN_FONTS = ['atkinson', 'literata', 'sans', 'serif', 'mono'];

/** @type {readonly SettingDef[]} */
export const SETTINGS = [
  // Appearance (0.8.5, 0.8.10): the whole section stays on this device by default.
  { key: 'theme_mode', section: 'appearance', type: 'choice', fallback: 'one', options: ['one', 'device', 'schedule'] },
  { key: 'theme', section: 'appearance', type: 'choice', fallback: 'midnight', options: THEMES },
  { key: 'theme_day', section: 'appearance', type: 'choice', fallback: 'daylight', options: THEMES },
  { key: 'theme_night', section: 'appearance', type: 'choice', fallback: 'midnight', options: THEMES },
  { key: 'night_from', section: 'appearance', type: 'time', fallback: '20:00' },
  { key: 'night_until', section: 'appearance', type: 'time', fallback: '07:00' },
  // Fonts (0.8.7, v0.5, R2): Atkinson Hyperlegible Next and Literata ship with Seymour (Ubuntu
  // did until R2, and reads as the built-in default); a Google Font is fetched through the
  // relay and kept on the device (core/fonts.js). The device's fonts stand in until it's here.
  { key: 'ui_font', section: 'appearance', type: 'choice', fallback: 'atkinson', options: BUILT_IN_FONTS, migrate: (v) => (v === 'ubuntu' ? 'atkinson' : v), yields: { to: 'hyperlegible_font', when: true, value: 'atkinson' } },
  { key: 'reading_font', section: 'appearance', type: 'choice', fallback: 'literata', options: BUILT_IN_FONTS, migrate: (v) => (v === 'ubuntu' ? 'literata' : v), yields: { to: 'hyperlegible_font', when: true, value: 'atkinson' } },
  { key: 'ui_font_fallback', section: 'appearance', type: 'choice', fallback: 'sans', options: ['sans', 'serif', 'mono'] },
  { key: 'reading_font_fallback', section: 'appearance', type: 'choice', fallback: 'serif', options: ['sans', 'serif', 'mono'] },
  { key: 'keep_fonts', section: 'appearance', type: 'switch', fallback: true },
  // Layout (0.8.9). Text size was a percentage until v0.5; it's the body text's pixels now.
  { key: 'text_size', section: 'appearance', type: 'number', fallback: 15, min: 12, max: 22, step: 1, unit: 'pixels', migrate: (v) => (Number(v) > 30 ? Math.round(Number(v) * 0.15) : v) },
  { key: 'spacing', section: 'appearance', type: 'choice', fallback: 'compact', options: ['compact', 'comfortable', 'spacious'] },
  { key: 'line_spacing', section: 'appearance', type: 'choice', fallback: 'tight', options: ['tight', 'normal', 'relaxed'] },
  { key: 'row_style', section: 'appearance', type: 'choice', fallback: 'lines', options: ['lines', 'striped', 'plain'] },
  { key: 'corners', section: 'appearance', type: 'choice', fallback: 'soft', options: ['square', 'soft', 'round'] },
  { key: 'reading_width', section: 'appearance', type: 'choice', fallback: 'wide', options: ['narrow', 'medium', 'wide', 'full'] },
  { key: 'title_weight', section: 'appearance', type: 'choice', fallback: 'medium', options: ['normal', 'medium', 'bold'] },
  { key: 'thumbnail_size', section: 'appearance', type: 'choice', fallback: 'small', options: ['none', 'small', 'large'] },
  { key: 'sidebar_width', section: 'appearance', type: 'choice', fallback: 'normal', options: ['narrow', 'normal', 'wide'] },
  // High contrast and reduced motion (0.8.13): from the device unless you say otherwise.
  { key: 'high_contrast', section: 'appearance', type: 'choice', fallback: 'device', options: ['device', 'on', 'off'] },
  { key: 'reduce_motion', section: 'appearance', type: 'choice', fallback: 'device', options: ['device', 'on', 'off'] },
  { key: 'color_threads', section: 'appearance', type: 'switch', fallback: true },
  { key: 'unread_counts', section: 'appearance', type: 'switch', fallback: true },
  { key: 'dates', section: 'appearance', type: 'choice', fallback: 'relative', options: ['relative', 'exact'] },
  { key: 'opening_view', section: 'appearance', type: 'choice', fallback: 'unread', options: ['unread', 'all', 'today', 'dashboard'] },
  { key: 'dashboard_widgets', section: 'appearance', type: 'json', fallback: null, hidden: true },
  { key: 'setup_done', section: 'appearance', type: 'json', fallback: false, hidden: true, device: true, kept: true },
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
  { key: 'swipe_left', section: 'reading', type: 'choice', fallback: 'read', options: ['read', 'star', 'save', 'none'] },
  { key: 'swipe_right', section: 'reading', type: 'choice', fallback: 'save', options: ['read', 'star', 'save', 'none'] },
  // Sensitive content (0.7.13): what its author marked sensitive (a post's pictures) is
  // blurred until tapped, shown as it is, or not added at all.
  { key: 'sensitive', section: 'reading', type: 'choice', fallback: 'blur', options: ['blur', 'show', 'hide'] },
  // General (0.8.11, v0.5): tooltips on hover, focus and long-press, after a moment or a longer one.
  { key: 'tooltips', section: 'general', type: 'choice', fallback: 'on', options: ['on', 'delayed', 'off'] },
  // Accessibility (0.8.14 to 0.8.17, v0.5): about you, not the device, so they follow you.
  // Following the device reads its reduced motion, high contrast, dark mode and text size.
  { key: 'follow_device', section: 'accessibility', type: 'switch', fallback: true },
  { key: 'larger_targets', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'strong_focus', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'underline_links', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'shapes', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'reduce_transparency', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'wide_spacing', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'hyperlegible_font', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'captions_always', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'reading_guide', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'no_autoplay', section: 'accessibility', type: 'switch', fallback: false },
  { key: 'notice_time', section: 'accessibility', type: 'choice', fallback: 'normal', options: ['normal', 'longer', 'dismiss'] },
  { key: 'announce', section: 'accessibility', type: 'choice', fallback: 'off', options: ['off', 'brief', 'detailed'] },
  // Shortcuts (0.7.16, 0.8.17): single keys can be turned off and given other keys.
  { key: 'keyboard_shortcuts', section: 'shortcuts', type: 'switch', fallback: true },
  { key: 'single_key_shortcuts', section: 'shortcuts', type: 'switch', fallback: true, yields: { to: 'keyboard_shortcuts', when: false, value: false } },
  { key: 'shortcut_keys', section: 'shortcuts', type: 'json', fallback: {} },
  // Playback (0.7.27, 3.5.3): every player shares these; a podcast can have its own speed,
  // skips and next-episode choice (Feeds.PlaybackOptions, 3.5.5).
  { key: 'resume_playback', section: 'playback', type: 'switch', fallback: true },
  { key: 'resume_after_seconds', section: 'playback', type: 'number', fallback: 15, min: 0, max: 120, step: 5, unit: 'seconds' },
  { key: 'mark_read_when_finished', section: 'playback', type: 'switch', fallback: true },
  { key: 'playback_speed', section: 'playback', type: 'number', fallback: 100, min: 50, max: 300, step: 5, unit: 'percent' },
  { key: 'skip_seconds', section: 'playback', type: 'number', fallback: 30, min: 5, max: 120, step: 5, unit: 'seconds' },
  { key: 'lock_screen_controls', section: 'playback', type: 'switch', fallback: true },
  { key: 'play_next', section: 'playback', type: 'switch', fallback: true, yields: { to: 'no_autoplay', when: true, value: false } },
  { key: 'player_item', section: 'playback', type: 'json', fallback: null, hidden: true, device: true, kept: true }, // what this device's player holds, so it's there after a reload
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
  { key: 'storage_protect_asked', section: 'storage', type: 'json', fallback: false, hidden: true, device: true, kept: true }, // asked the browser to keep Seymour's storage (0.3.11), once
  // Sync and data (docs/sync.md, "When devices sync"): how often this device syncs while Seymour is open.
  { key: 'sync_interval_seconds', section: 'data', type: 'choice', fallback: 60, options: ['30', '60', '120', '300'], device: true },
  // Logs (0.14.3, device only), with the Requirements' defaults: everything is recorded,
  // entries are kept forever (or 1 day to a year), request details 7 days (1 to 30). What
  // to record is the lowest level written: Error (errors only), Warning, Normal or Debug
  // (everything, with each request); problems are tracked whatever it says.
  { key: 'log_level', section: 'logs', type: 'choice', fallback: 'Debug', options: ['Error', 'Warning', 'Normal', 'Debug'], device: true },
  { key: 'log_retention_days', section: 'logs', type: 'choice', fallback: 0, options: ['0', '1', '7', '30', '90', '365'], device: true },
  { key: 'log_request_days', section: 'logs', type: 'number', fallback: 7, min: 1, max: 30, step: 1, unit: 'days', device: true },

  // v0.5: General (0.12.2, 0.10.4), Connections (0.11), Modules (0.13.1).
  // Language and formats follow you: the language's words, and dates, times and numbers as
  // this device's region writes them, or with the clock, first day of the week and date
  // order chosen here (core/catalog.js).
  { key: 'language', section: 'general', type: 'choice', fallback: 'en-US', options: ['en-US'] },
  { key: 'formats', section: 'general', type: 'choice', fallback: 'device', options: ['device', 'own'] },
  { key: 'clock', section: 'general', type: 'choice', fallback: 'h12', options: ['h12', 'h23'] },
  { key: 'week_start', section: 'general', type: 'choice', fallback: 'sunday', options: ['sunday', 'monday', 'saturday'] },
  { key: 'date_order', section: 'general', type: 'choice', fallback: 'mdy', options: ['mdy', 'dmy', 'ymd'] },
  // Connections: each outside service on or off (a module's are in its own list). Images
  // through the relay (0.4.21) and a bare link's title from its site's oEmbed (0.4.20).
  { key: 'image_proxy', section: 'connections', type: 'switch', fallback: true },
  { key: 'oembed', section: 'connections', type: 'switch', fallback: true },
  // Modules: the ones you've switched off, by number. Synced, so a module is off everywhere.
  { key: 'modules_off', section: 'modules', type: 'json', fallback: [], hidden: true },
];

/** The core's Settings sections, in the order the screen lists them (docs/screens.md, "Settings"). */
export const CORE_SECTIONS = ['general', 'appearance', 'accessibility', 'reading', 'playback', 'updates', 'storage', 'data', 'connections', 'logs', 'shortcuts', 'modules'];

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

/**
 * The current value of a setting, or its default. Reading it in a component subscribes.
 * @returns {unknown}
 */
export function setting(/** @type {string} */ key) {
  const def = definition(key);
  if (def?.yields && yielding(def)) return def.yields.value;
  const kept = values.value[key];
  const v = def?.migrate && kept != null ? def.migrate(kept) : kept;
  if (v === undefined || v === null) return def?.fallback;
  if (def?.type === 'number' && typeof v !== 'number') return Number(v) || def.fallback;
  return v;
}

export const isDevice = (/** @type {SettingDef} */ def) => def.device || OWN_SECTIONS.includes(def.section);

/** Whether another setting decides this one right now (No autoplay anywhere turns Start playing immediately off). */
export const yielding = (/** @type {SettingDef} */ def) => !!def.yields && setting(def.yields.to) === def.yields.when;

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
  if (def.changed) await def.changed(value).catch((e) => console.error(`after changing ${key}`, e));
}

export const definition = (/** @type {string} */ key) => DEFS.get(key) ?? moduleSettings().find((d) => d.key === key) ?? null;

/* ------------------------------------------------------------------ the theme */

/** What the device asks for, kept current (0.8.14): a signal per media query. */
function asks(/** @type {string} */ query, fallback = false) {
  const mq = typeof matchMedia === 'function' ? matchMedia(query) : null;
  const s = signal(mq?.matches ?? fallback);
  mq?.addEventListener?.('change', (e) => { s.value = e.matches; });
  return s;
}
const dark = asks('(prefers-color-scheme: dark)', true);
/** The device's own wishes, for Appearance, Accessibility and setup's Accessibility step. */
export const device = {
  dark,
  contrast: asks('(prefers-contrast: more)'),
  forcedColors: asks('(forced-colors: active)'),
  motion: asks('(prefers-reduced-motion: reduce)'),
  /** The browser's own text size in pixels (16 unless it's been made larger). */
  textPx: signal(16),
};
/** Whether Seymour follows the device's settings (Accessibility, on by default). */
export const followsDevice = () => setting('follow_device') !== false;
/** Whether the device asks for larger text than usual. */
export const deviceLargerText = () => device.textPx.value > 16.5;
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
  // High contrast (0.8.13): on, or the device asks for it while Seymour follows the device.
  const hc = setting('high_contrast');
  if (hc === 'on' || (hc === 'device' && followsDevice() && (device.contrast.value || device.forcedColors.value))) return 'contrast';
  const mode = setting('theme_mode');
  if (mode === 'device') return dark.value && followsDevice() ? /** @type {string} */ (setting('theme_night')) : /** @type {string} */ (setting('theme_day'));
  if (mode === 'schedule') { void minute.value; return isNight(/** @type {string} */ (setting('night_from')), /** @type {string} */ (setting('night_until'))) ? /** @type {string} */ (setting('theme_night')) : /** @type {string} */ (setting('theme_day')); }
  return /** @type {string} */ (setting('theme'));
});

/**
 * Applies the theme and text size to the page, and remembers the theme for the next start.
 * A custom theme (0.8.6) is its base theme with your colors over it. Until the settings are
 * read, the theme remembered from last time stays.
 */
export function applyAppearance(/** @type {Document} */ doc = document) {
  const root = doc.documentElement;
  // Larger text on the device (0.8.14): the browser's own text size, which Seymour's pixel sizes would otherwise ignore.
  device.textPx.value = parseFloat(getComputedStyle(root).fontSize) || 16;
  /** @type {string[]} */ let painted = [];
  effect(() => {
    if (!loaded.value) return;
    const theme = activeTheme.value;
    const custom = customOf(theme);
    const colors = custom ? paintColors(custom.colors) : {};
    root.dataset.theme = custom ? custom.base : (THEMES.includes(/** @type {any} */ (theme)) ? theme : 'midnight');
    for (const p of painted) if (!(p in colors)) root.style.removeProperty(`--${p}`);
    for (const [k, v] of Object.entries(colors)) root.style.setProperty(`--${k}`, v);
    painted = Object.keys(colors);
    // Text size (0.8.9) in pixels of body text, 15 being the design's own.
    const px = Number(setting('text_size')) || 15;
    root.style.setProperty('--text-scale', String((px / 15) * (followsDevice() ? device.textPx.value / 16 : 1)));
    root.classList.toggle('no-threads', setting('color_threads') === false);
    root.classList.toggle('dyslexia', setting('dyslexia_font') === true);
    try {
      localStorage.setItem('seymour.theme', root.dataset.theme);
      localStorage.setItem('seymour.theme.colors', painted.length ? JSON.stringify(colors) : '');
    } catch { /* private window */ }
  });
}

/** The theme remembered from last time, so the first paint isn't the default's: its name, and a custom theme's colors. */
export function rememberedTheme() {
  try { const t = localStorage.getItem('seymour.theme'); return t && THEMES.includes(/** @type {any} */ (t)) ? t : null; } catch { return null; }
}
export function rememberedColors() {
  // Only the theme's own colors, as hex, whatever else the storage holds: they go straight onto the page.
  try { const c = JSON.parse(localStorage.getItem('seymour.theme.colors') || '{}'); return c && typeof c === 'object' ? paintColors(c) : {}; } catch { return {}; }
}
