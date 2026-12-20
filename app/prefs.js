// The frame's own settings: what you chose that follows you to every device (Settings,
// synced) and what stays on this one (DeviceSettings: the panel's width, which tab and
// folds are open). Read from the library once and kept current as either table changes;
// a setting you never changed has its default here.

import { signal, computed } from '@preact/signals';
import { library } from './library.js';
import { SETTINGS, BY_KEY } from './settings-list.js';

/** Defaults: synced ones, then this device's; with them, every setting the Settings screen shows (settings-list.js). */
export const DEFAULTS = {
  'reading.linkSites': {}, // Reading: sites whose links open their own way, by host (0.14.3)
  'panel.sectionOrder': null, // the content sections in your order; null = the default order
  'panel.childOrder': {},
  'home.sharedLayout': null, // Home: a layout one device offered the others (Copy to my other devices): { layout, from, at } // your order for a list in the panel, by list: category keys, tag keys, source keys
  'device.shared': null, // Settings, Sync and devices → Copy to my other devices: one device's own settings and layouts, { values, from, at }, taken once by each other device
  'calendar.feeds': null, // Settings, Import and export → Calendar feeds: each feed that's on, by name ('tasks', 'events'), with the link the cloud made for it
  // Automatic backups (round 9; app/cloud-backups.js): on, how often in days, how many kept, and the newest any device made.
  'backup.auto': true, 'backup.every': 7, 'backup.keep': 4, 'backup.newest': null,
  // Shared reading lists (round 9; app/reading-lists.js): each one by id, with what it's from, its title, whether Why I saved it goes too, and its link.
  'share.lists': null,
  // New since you were last here (round 9; app/since.js): when you last left each content section, on any device, and which device.
  'seen.articles': null, 'seen.events': null, 'seen.forums': null, 'seen.social': null, 'seen.podcasts': null, 'seen.videos': null,
  // Starter sets (round 10; app/Starters.jsx): Welcome on an empty Home put away with Not now.
  'start.dismissed': false,
  // First-run setup (December 16; app/screens/Setup.jsx): done or skipped, on every device. Today's tip put away.
  'setup.done': false, 'home.tipHidden': false,
  // Sports (December 16; app/screens/Sports.jsx): the spoiler shield, on until you turn it off.
  'sports.shield': true,
  // Getting started on Home (December 3; app/Guide.jsx): the steps done or skipped, and whether it's put away. Tips (app/Tips.jsx): the screens whose tip was shown.
  'guide.done': [], 'guide.hidden': false, 'tips.seen': [],
  // Busy sources you rarely open (round 13; Following): the ones you said are fine, by key, until when.
  'following.busyOk': null,
  // A back catalog (November 23; app/Backlog.jsx): Not now, by section, with how many there were then.
  'backlog.ok': null,
  // Private categories (0.19; Settings, Privacy): their keys; what's filed in them is kept off Home, and their notifications are quiet.
  'privacy.privateCategories': [],
  // Counts off per section (the module research, Feed Manager quick wins; app/Panel.jsx): the sections whose counts the panel and the icon leave out, from Hide this count in a section's menu.
  'panel.quietCounts': [],
  // Sections switched off (Settings, Sections; the module manager, app/sections-on.js): hidden and quiet on every device, what's in them kept.
  'sections.off': [],
  // Sections that start off, turned on (Weather, December 11; app/sections.js OPT_IN): on every device.
  'sections.on': [],
  // Modules that ask for the passcode again before they open (December 19; app/ModuleLock.jsx), besides the sensitive ones that always ask.
  'lock.modules': [],
  // What changed (modules redesign, December 15; app/changed.js): when you last marked it all seen, on any device; 0 = the last seven days.
  'changed.seen': 0,
  // Résumé (December 16; app/records/resume.jsx): the name and ways to reach you at the top of each résumé, and a cover letter's {My name}: { name, email, phone, location, linkedin }.
  'resume.contact': null,
  // Civic (December 16; app/screens/Civic.jsx): your state and congressional district, { state: 'FL', district: '14' | 'AL' | '' }.
  'civic.where': null,
  // Budget (December 16; app/records/BankImport.jsx): for each bank file layout (its header), the columns
  // chosen, whether it shows spending as positive, and the account it was for, so the next file is one click.
  'budget.files': {},
  // Bills (December 16; app/screens/Bills.jsx): payees you said aren't bills, so their repeating payments aren't offered again.
  'bills.notBills': [],
  ...Object.fromEntries(SETTINGS.filter((d) => !d.device).map((d) => [d.key, d.fallback])),
};
export const DEVICE_DEFAULTS = {
  'keyboard.map': {}, // Rebinding keys (0.15.3; app/keymap.js): the keys you changed, on this device
  'sync.reproductiveSeen': false, // Reproductive health was on here once: its rows stay here until you sync them (app/sync.js)
  'notify.log': [], // Recent notifications (12.7; app/notify-log.js): what this device showed lately
  'notify.since': 0, // notifications (round 9; app/notify.js): this device told you about what arrived up to here
  'notify.digestShown': 0, // notifications: when this device last gave the day's digest (12.7)
  'share.written': {}, // shared reading lists as this device last wrote them (a hash of each), so a sync writes one again only when it changed
  'panel.tab': 'sections',
  'panel.width': 260,
  'calendar.written': {}, // the calendar feeds as this device last wrote them (a hash of each), so a sync writes one again only when it changed
  'panel.folds': {}, // what you folded or opened: a section, a category, a source group
  'attention.snoozed': {}, // Needs attention: a source's key → snoozed until; its health is this device's, so is this
  'articles.view': 'auto', // Articles: table or rows on this device; auto = a table on a wide screen, rows on a phone
  'videos.view': 'grid', // Videos: grid, table, list or by channel on this device
  'podcasts.view': 'auto', // Podcasts: table, list or by show on this device
  'articles.columns': ['source', 'published', 'time'], // Articles: the table's columns after Title, on this device
  'events.view': 'auto', // Events: table or agenda on this device; auto = a table on a wide screen, the agenda on a phone
  'events.columns': ['when', 'where', 'source'], // Events: the table's columns after Title, on this device
  'forums.view': 'auto', // Forums: table, list or by forum on this device; auto = a table on a wide screen, the list on a phone
  'forums.columns': ['forum', 'replies', 'activity'], // Forums: the table's columns after Title, on this device
  'social.view': 'auto', // Social: table, timeline, media, by account or conversations on this device; auto = a table on a wide screen, the timeline on a phone
  'social.columns': ['account', 'network', 'when'], // Social: the table's columns after Post, on this device
  'tasks.view': 'auto', // Tasks: table or list on this device; auto = a table on a wide screen, the list on a phone
  'tasks.columns': ['due', 'project', 'priority'], // Tasks: the table's columns after Task, on this device
  'projects.view': 'auto', // Projects: table or cards on this device; auto = a table on a wide screen, cards on a phone
  'home.layout': null, // Home: this device's widgets, on or off, in order, sized; null = the first layout (app/screens/Home.jsx)
  'home.lastLooked': 0,
  'home.briefing': null, // Home's briefing: { day, at } it was last finished, so the next one starts there (app/Briefing.jsx)
  'badge.since': 0, // the count on Seymour's icon: when this device last left Seymour (app/badge.js)
  'home.timeOfDay': false, // Home: mornings Tasks and Coming up first, evenings Continue and Up next
  'home.collapsed': {}, // Home on a phone: the widgets folded to their header
  'device.sharedSeen': 0, // when this device last took (or sent) a Copy to my other devices
  'home.sharedSeen': 0, // Home: the offered layout this device said yes or no to // Home: when you last left it, for Newest's "since you last looked"
  'watch.view': 'next', // Movies and shows: next, watchlist, coming, watched or all on this device
  'journal.view': 'timeline', // Journal: timeline, calendar or table on this device
  'search.recent': [], // Search: recent searches, newest first, on this device only (Settings, Privacy turns them off)
  'events.reminded': {}, // Events: reminders already shown on this device, by event, date and minutes, with when
  'tasks.timer': null, // Tasks: the timer running on this device, { key, title, startedAt }, or null (5.1.1)
  'podcasts.skipped': {}, // Podcasts: stretches skipped by hand on this device, the last few by show, for ad-skip memory (10.2.3; app/ad-skip.js)
  'privacy.usageCounts': false, // Settings, Privacy → Send usage counts (app/usage.js): off unless turned on, and offered only once the relay takes them
  'appearance.saved': [], // Themes you made and kept (December 20; app/ThemeSwitcher.jsx): [{ id, name, ...colors, look }], newest first, at most 12
  'appearance.v': 0, // 2 once the December 20 theme rebuild moved the old font and corner defaults to "the theme's own"
  'appearance.custom': null, // Your own theme (December 20; app/theme-maker.js): the colors you picked, { canvas, surface, ink, accent, ... }, on this device
  'settings.history': [], // Settings: the last 20 changes made in Settings on this device, newest first, with what each was (12.16)
  ...Object.fromEntries(SETTINGS.filter((d) => d.device).map((d) => [d.key, d.fallback])),
};

/** @type {import('@preact/signals').Signal<Record<string, any>>} */
const values = signal({});
/** @type {import('@preact/signals').Signal<Record<string, any>>} */
const deviceValues = signal({});
export const loaded = signal(false);

const parse = (/** @type {string} */ v) => { try { return JSON.parse(v); } catch { return null; } };
const HISTORY = 20;

async function load() {
  const rows = /** @type {{ key: string, value: string, device: number }[]} */ (await library.query('settings.all'));
  /** @type {Record<string, any>} */ const synced = {};
  /** @type {Record<string, any>} */ const own = {};
  for (const r of rows) (r.device ? own : synced)[r.key] = parse(r.value);
  values.value = synced;
  deviceValues.value = own;
  loaded.value = true;
}

/** Starts reading settings, and again whenever they change in any tab. */
export function startPrefs() {
  if (!library) return;
  load();
  library.onChange((tables) => { if (tables.includes('Settings') || tables.includes('DeviceSettings')) load(); });
}

/** A setting's value: yours, or its default. @param {string} key */
export function pref(key) {
  if (key in DEVICE_DEFAULTS) return deviceValues.value[key] ?? /** @type {any} */ (DEVICE_DEFAULTS)[key];
  return values.value[key] ?? /** @type {any} */ (DEFAULTS)[key];
}
/** The same, as a computed signal for components that only read one. */
export const prefSignal = (/** @type {string} */ key) => computed(() => pref(key));

/**
 * Changes a setting: this device's own are written here alone; the rest go through the
 * merge to your other devices. The screen shows the change at once.
 * @param {string} key @param {any} value
 */
export async function setPref(key, value) {
  // A setting in Settings changed here is remembered, so Recent changes can undo it (12.16).
  if (BY_KEY[key] && JSON.stringify(pref(key)) !== JSON.stringify(value)) {
    const was = pref(key);
    const list = /** @type {any[]} */ (pref('settings.history') ?? []);
    setPref('settings.history', [{ key, was, now: value, at: Date.now() }, ...list].slice(0, HISTORY));
  }
  if (key in DEVICE_DEFAULTS) {
    deviceValues.value = { ...deviceValues.value, [key]: value };
    await library.deviceWrite([{ table: 'DeviceSettings', key, values: { value } }]);
  } else {
    values.value = { ...values.value, [key]: value };
    // A put makes the row if it's new; the set is what wins over an older change elsewhere.
    const json = JSON.stringify(value);
    await library.change([
      { o: 'put', t: 'Settings', k: key, v: { SettingValue: json, CreatedAt: Date.now() } },
      { o: 'set', t: 'Settings', k: key, v: { SettingValue: json } },
    ]);
  }
}
