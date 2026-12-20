// Settings (docs/screens.md, Settings; prototype round 1): the groups down the left, in
// order, and every setting the frame has so far, each in its group. A setting is synced
// (it follows you) unless it says device: true. Words are in the catalog under
// frame.setting.<key>; a group's name under frame.settings.group.<id>. Each part of
// Seymour adds its settings here as it's built; until then its group says so.

import { SECTIONS } from './sections.js';
import { FONT_CHOICES } from './theme-data.js';

export const GROUPS = ['general', 'appearance', 'reading', 'playback', 'sections', 'notifications', 'connections', 'sync', 'storage', 'io',
  'privacy', 'keyboard', 'accessibility', 'advanced', 'about', 'places', 'data', 'help'];

/**
 * The groups Settings lists (site reorganization, December 10): fifteen were too many to
 * scan, so the small ones that answer the same question share a page. Playback is with
 * Reading (how you read and listen); Storage and Import and export are with Sync (where
 * your library lives); Keyboard is with Accessibility (how you work Seymour). Their own
 * addresses (/settings/playback, /settings/io and the rest) still work: they open the
 * shared page at their part.
 */
export const SHOWN = ['appearance', 'sync', 'privacy', 'notifications', 'places', 'sections', 'data', 'help', 'about'];
/**
 * What each shown group holds, in order: itself and the groups folded into it. The redesign
 * (the prototype Adam approved, December 16) has nine: how Seymour looks and works is one
 * page (Appearance), the outside accounts it reads go with privacy, and what's in your
 * library (storage, import and export, the Trash) is Your data.
 */
export const PARTS = /** @type {Record<string, string[]>} */ ({
  appearance: ['appearance', 'reading', 'playback', 'general', 'accessibility', 'keyboard'],
  privacy: ['privacy', 'connections'],
  data: ['data', 'storage', 'io'],
  help: ['help', 'advanced'],
  // Which modules are on, then each module's own settings.
  sections: ['sections'],
});
/** The shown group a group's address opens. @param {string} g */
export const shownGroup = (g) => SHOWN.find((s) => (PARTS[s] ?? [s]).includes(g)) ?? 'appearance';

/**
 * @typedef {{ key: string, group: string, kind: 'switch' | 'select' | 'seg' | 'voice' | 'theme', fallback: any, options?: any[], device?: boolean, words?: string }} SettingDef
 * words: where its options' names are in the catalog, when not under frame.setting.<key>.
 */

/** @type {SettingDef[]} */
export const SETTINGS = [
  { key: 'general.opening', group: 'general', kind: 'select', fallback: 'home', device: true, words: 'frame.section', options: SECTIONS.filter((s) => s.id !== 'settings').map((s) => s.id) },
  { key: 'trash.emptyAfterDays', group: 'general', kind: 'select', fallback: 30, options: [7, 30, 90, 0] },
  // How long Undo stays at the foot of the screen (0.1.2, 12.2).
  { key: 'general.undoFor', group: 'general', kind: 'select', fallback: 8, options: [5, 8, 15, 30] },
  // How dates and times are written (12.2; app/formats.js): as in the US, or as this device's region does; the clock and the date's order.
  { key: 'general.formats', group: 'general', kind: 'select', fallback: 'us', options: ['us', 'device'] },
  { key: 'general.clock', group: 'general', kind: 'select', fallback: 'auto', options: ['auto', 'h12', 'h23'] },
  { key: 'general.dateOrder', group: 'general', kind: 'select', fallback: 'auto', options: ['auto', 'mdy', 'dmy', 'ymd'] },
  // How often sources are checked, for those without their own (12.2; app/checker.js); each source's page can set its own.
  // Tips (December 3; app/Tips.jsx): a short tip the first time each screen opens; on until turned off.
  { key: 'help.tips', group: 'help', kind: 'switch', fallback: true },
  { key: 'general.checkEvery', group: 'general', kind: 'select', fallback: 60, options: [30, 60, 360, 1440] },
  { key: 'appearance.theme', group: 'appearance', kind: 'theme', fallback: 'system', device: true, options: ['system', 'light', 'paper', 'sepia', 'meadow', 'sky', 'dark', 'night', 'forest', 'graphite', 'dusk', 'contrast', 'contrastDark', 'custom'] },
  // How big Seymour's own words are, on this device (round 16; app/looks.js); the reader's size is its own (Reading).
  { key: 'appearance.textSize', group: 'appearance', kind: 'select', fallback: 'normal', device: true, options: ['small', 'normal', 'large', 'larger', 'largest'] },
  // Each theme has its own fonts, corners and accent (December 20 rebuild; design/themes.py); these replace them on any theme, on this device.
  { key: 'appearance.font', group: 'appearance', kind: 'select', fallback: 'theme', device: true, options: ['theme', ...FONT_CHOICES.ui] },
  { key: 'appearance.headings', group: 'appearance', kind: 'select', fallback: 'theme', device: true, options: ['theme', ...FONT_CHOICES.headings, 'same'] },
  { key: 'appearance.reading', group: 'appearance', kind: 'select', fallback: 'theme', device: true, options: ['theme', ...FONT_CHOICES.reading] },
  { key: 'appearance.scale', group: 'appearance', kind: 'seg', fallback: 'standard', device: true, options: ['compact', 'standard', 'large'] },
  { key: 'appearance.corners', group: 'appearance', kind: 'seg', fallback: 'theme', device: true, options: ['theme', 'square', 'soft', 'rounded', 'round'] },
  // The accent (0.16.1): the theme's own, or a hue worked out for every theme (design/accents.py); and how close rows sit, on this device.
  { key: 'appearance.accent', group: 'appearance', kind: 'select', fallback: 'theme', options: ['theme', 'green', 'blue', 'purple', 'rose', 'orange', 'teal'] },
  { key: 'appearance.density', group: 'appearance', kind: 'seg', fallback: 'standard', device: true, options: ['compact', 'standard', 'roomy'] },
  // Labels on icons (12.3): words beside the buttons that are only a picture, on this device.
  { key: 'appearance.iconLabels', group: 'appearance', kind: 'switch', fallback: false, device: true },
  { key: 'panel.showCounts', group: 'appearance', kind: 'switch', fallback: true },
  { key: 'panel.collapsed', group: 'appearance', kind: 'switch', fallback: false, device: true },
  // Notifications (round 9): several at once as one notice or each; quiet hours, shared with event and task reminders.
  { key: 'notify.group', group: 'notifications', kind: 'seg', fallback: 'group', options: ['group', 'each'] },
  // As they arrive, or once a day at an hour (12.7; app/notify.js), on this device. Reminders still come on time.
  { key: 'notify.digest', group: 'notifications', kind: 'select', fallback: 'now', device: true, options: ['now', '7', '8', '12', '18', '20'] },
  { key: 'events.quietHours', group: 'notifications', kind: 'select', fallback: 'off', options: ['off', '22-07', '23-07', '21-08'] },
  // The count on Seymour's icon once installed, on this device (round 10; app/badge.js).
  { key: 'notify.badge', group: 'notifications', kind: 'select', fallback: 'new', device: true, options: ['new', 'unread', 'due', 'off'] },
  // Notifications with the device's sound, or silent (12.7; app/notify-log.js), on this device.
  { key: 'notify.sound', group: 'notifications', kind: 'switch', fallback: true, device: true },
  { key: 'reading.fullText', group: 'reading', kind: 'switch', fallback: true },
  // Where it's discussed (6.7; core/discussions.js): an article's Hacker News and Lemmy threads at its end. Off: asking sends its address.
  { key: 'reading.discussions', group: 'reading', kind: 'switch', fallback: false },
  // Links inside what you read (0.14.3; app/link-open.js): the site, Seymour's preview, or the reader; a site can have its own way.
  { key: 'reading.links', group: 'reading', kind: 'select', fallback: 'browser', options: ['browser', 'preview', 'reader'] },
  { key: 'reading.markRead', group: 'reading', kind: 'select', fallback: 'open', options: ['open', 'end', 'hand'] },
  // On the phone (round 11; app/gestures.js, Articles): swipe a row, and read what you scroll past, on this device.
  { key: 'reading.swipe', group: 'reading', kind: 'switch', fallback: true, device: true },
  { key: 'reading.markScrolled', group: 'reading', kind: 'switch', fallback: false, device: true },
  // When pictures in what you read load, on this device (round 14; app/pictures.js): always, not on mobile data, or when tapped.
  { key: 'reading.pictures', group: 'reading', kind: 'select', fallback: 'always', device: true, options: ['always', 'wifi', 'tap'] },
  // How what you read looks, on this device (round 9; app/reading-look.js); the reader's Aa button changes the same four.
  { key: 'reading.size', group: 'reading', kind: 'select', fallback: 2, device: true, options: [0, 1, 2, 3, 4] },
  { key: 'reading.width', group: 'reading', kind: 'seg', fallback: 'medium', device: true, options: ['narrow', 'medium', 'wide'] },
  { key: 'reading.font', group: 'reading', kind: 'seg', fallback: 'serif', device: true, options: ['serif', 'sans'] },
  { key: 'reading.spacing', group: 'reading', kind: 'seg', fallback: 'normal', device: true, options: ['normal', 'loose'] },
  // The reader's own colors and justified lines, on this device (round 16; 0.14.1).
  { key: 'reading.theme', group: 'reading', kind: 'select', fallback: 'app', device: true, options: ['app', 'paper', 'sepia', 'dark'] },
  { key: 'reading.justify', group: 'reading', kind: 'switch', fallback: false, device: true },
  // Listen's voice and speed, on this device (round 19; app/reading.js voiceFor): the voices are the browser's own.
  { key: 'reading.voice', group: 'reading', kind: 'voice', fallback: '', device: true },
  { key: 'reading.rate', group: 'reading', kind: 'select', fallback: 1, device: true, options: [0.8, 1, 1.2, 1.5, 1.8, 2] },
  // Accessibility, on this device (round 16; 12.14; app/looks.js): contrast and motion as the device asks or always more or less; bigger controls; how long a press opens a row's menu.
  { key: 'access.contrast', group: 'accessibility', kind: 'seg', fallback: 'system', device: true, options: ['system', 'more'] },
  { key: 'access.motion', group: 'accessibility', kind: 'seg', fallback: 'system', device: true, options: ['system', 'less'] },
  { key: 'access.largeControls', group: 'accessibility', kind: 'switch', fallback: false, device: true },
  { key: 'access.longPress', group: 'accessibility', kind: 'select', fallback: 500, device: true, options: [350, 500, 800] },
  // Where the keyboard is (12.14; app/looks.js): as the browser shows it, or always and thicker. The transcript first in the player.
  { key: 'access.focus', group: 'accessibility', kind: 'seg', fallback: 'system', device: true, options: ['system', 'always'] },
  { key: 'access.transcriptFirst', group: 'accessibility', kind: 'switch', fallback: false, device: true },
  // Single-key shortcuts (round 15; WCAG 2.1.4): on, or off for speech input and anyone they get in the way of.
  { key: 'keyboard.single', group: 'keyboard', kind: 'switch', fallback: true },
  { key: 'playback.speed', group: 'playback', kind: 'select', fallback: 1, options: [0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3] },
  // Times left at your speed on Home's Continue and Up next (app/speed-time.js).
  { key: 'playback.timeAtSpeed', group: 'playback', kind: 'switch', fallback: true },
  { key: 'playback.back', group: 'playback', kind: 'select', fallback: 15, options: [5, 10, 15, 30] },
  { key: 'playback.forward', group: 'playback', kind: 'select', fallback: 30, options: [15, 30, 45, 60] },
  // Round 19: Up next plays on, and back a few seconds after a long pause.
  { key: 'playback.continue', group: 'playback', kind: 'switch', fallback: true },
  { key: 'playback.smartResume', group: 'playback', kind: 'switch', fallback: true },
  // A sleep timer started as you press play (10.11, 12.5; app/player.js): off, minutes, or -1, the end of the episode.
  { key: 'playback.sleepDefault', group: 'playback', kind: 'select', fallback: 0, options: [0, 15, 30, 45, 60, -1] },
  // The sleep timer fades out over its last 30 seconds (app/player.js, fadeFor).
  { key: 'playback.sleepFade', group: 'playback', kind: 'switch', fallback: true },
  // Episodes kept offline wait for Wi-Fi, where the browser can tell (12.5; app/offline.js, app/mobile-data.js); on this device.
  { key: 'playback.wifiDownloads', group: 'playback', kind: 'switch', fallback: false, device: true },
  // Podcasts (10.11): when an episode counts as played; new episodes into Up next, and told about, for every show unless its page says otherwise.
  { key: 'podcasts.playedAt', group: 'sections', kind: 'select', fallback: 95, options: [90, 95, 100] },
  { key: 'podcasts.autoQueue', group: 'sections', kind: 'switch', fallback: false },
  { key: 'podcasts.notify', group: 'sections', kind: 'switch', fallback: false },
  { key: 'videos.sponsorBlock', group: 'sections', kind: 'switch', fallback: false },
  // Better titles and thumbnails (11.13; app/dearrow.js): DeArrow's, through the relay by a scrambled number's first 4 characters.
  { key: 'videos.dearrow', group: 'sections', kind: 'switch', fallback: false },
  // Videos (11.12; app/video-settings.js): the player's speed (0: as Playback says), when a video counts as watched,
  // whether the next plays, captions from the start and their language; Shorts shown or not; keeping the newest few
  // unwatched per channel; new videos into Up next, and told about streams and premieres, unless a channel says otherwise.
  { key: 'videos.speed', group: 'sections', kind: 'select', fallback: 0, options: [0, 1, 1.25, 1.5, 1.75, 2] },
  { key: 'videos.watchedAt', group: 'sections', kind: 'select', fallback: 90, options: [80, 90, 95, 100] },
  { key: 'videos.autoplay', group: 'sections', kind: 'select', fallback: 'playback', options: ['playback', 'on', 'off'] },
  { key: 'videos.captions', group: 'sections', kind: 'switch', fallback: false },
  { key: 'videos.captionsLang', group: 'sections', kind: 'select', fallback: 'auto', options: ['auto', 'en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'ja', 'ko', 'zh', 'ar', 'hi'] },
  { key: 'videos.shorts', group: 'sections', kind: 'seg', fallback: 'hide', options: ['hide', 'show'] },
  { key: 'videos.keepNewest', group: 'sections', kind: 'select', fallback: 0, options: [0, 5, 10, 25, 50] },
  { key: 'videos.autoQueue', group: 'sections', kind: 'switch', fallback: false },
  { key: 'videos.notify', group: 'sections', kind: 'switch', fallback: false },
  // Pointing at a thumbnail on a computer shows the video's frames (11.3.3); the data saver stops them and
  // autoplay on mobile data, where the browser can tell. On this device.
  { key: 'videos.previews', group: 'sections', kind: 'switch', fallback: true, device: true },
  { key: 'videos.dataSaver', group: 'sections', kind: 'switch', fallback: true, device: true },
  { key: 'articles.olderThan', group: 'sections', kind: 'select', fallback: 0, options: [0, 7, 14, 30, 90] },
  { key: 'events.addTo', group: 'sections', kind: 'select', fallback: 'file', options: ['file', 'google', 'outlook'] },
  { key: 'events.autoAdd', group: 'sections', kind: 'switch', fallback: false },
  { key: 'events.defaultReminder', group: 'sections', kind: 'select', fallback: -1, options: [-1, 0, 15, 60, 1440], words: 'frame.event.remind' },
  { key: 'events.ownZone', group: 'sections', kind: 'switch', fallback: true },
  // The weather line on an event's page (7.2.8; app/weather.js), off until you turn it on.
  { key: 'events.weather', group: 'sections', kind: 'switch', fallback: false },
  // The Weather section (December 11; app/screens/Weather.jsx): °F, mph and inches, or °C, km/h and mm.
  { key: 'weather.units', group: 'sections', kind: 'select', fallback: 'us', options: ['us', 'metric'] },
  // The map on an event's page (7.2; app/EventMapSnippet.jsx): when you tap Show the map, or always; on this device.
  { key: 'events.map', group: 'sections', kind: 'select', fallback: 'tap', device: true, options: ['tap', 'always'] },
  { key: 'events.occasions.premieres', group: 'sections', kind: 'switch', fallback: true },
  { key: 'events.occasions.anniversaries', group: 'sections', kind: 'switch', fallback: false },
  // Public holidays in Events (7.8; core/holidays.js, app/occasions.js), worked out on the device.
  { key: 'events.holidays', group: 'sections', kind: 'select', fallback: 'off', options: ['off', 'US'] },
  { key: 'forums.badge', group: 'sections', kind: 'select', fallback: 'unread', options: ['unread', 'followed'] },
  { key: 'forums.markRead', group: 'sections', kind: 'select', fallback: 'last', options: ['last', 'open'] },
  { key: 'forums.quietAfter', group: 'sections', kind: 'select', fallback: 30, options: [0, 7, 14, 30, 90] },
  { key: 'saved.showDone', group: 'sections', kind: 'switch', fallback: false },
  { key: 'saved.offerDone', group: 'sections', kind: 'switch', fallback: true },
  { key: 'saved.dusty', group: 'sections', kind: 'switch', fallback: false },
  // Look again (3.5.3; app/LookAgain.jsx): how many older notes a day, or Off.
  { key: 'notes.lookAgain', group: 'sections', kind: 'select', fallback: 5, options: [3, 5, 10, 15, 0] },
  // Remember this (3.5.4; app/LookAgain.jsx): at most so many back a day, the rest another day.
  { key: 'notes.cardsPerDay', group: 'sections', kind: 'select', fallback: 10, options: [5, 10, 20, 40] },
  { key: 'saved.badge', group: 'sections', kind: 'select', fallback: 'notdone', options: ['notdone', 'all'] },
  { key: 'saved.share', group: 'sections', kind: 'select', fallback: 'guess', options: ['guess', 'ask'] },
  { key: 'saved.keepArticles', group: 'sections', kind: 'switch', fallback: true },
  { key: 'saved.keepEpisodes', group: 'sections', kind: 'switch', fallback: true },
  // Settings, Storage (12.10; app/offline.js), on this device: when a finished favorite's downloads go, the most kept per
  // section, when nearly full warns, and whether downloads wait then.
  { key: 'storage.cleanDone', group: 'storage', kind: 'select', fallback: 30, device: true, options: [1, 7, 30, 0] },
  { key: 'storage.keepNewest', group: 'storage', kind: 'select', fallback: 0, device: true, options: [10, 25, 50, 100, 0] },
  { key: 'storage.warnAt', group: 'storage', kind: 'select', fallback: 85, device: true, options: [75, 85, 95] },
  { key: 'storage.pauseWhenFull', group: 'storage', kind: 'switch', fallback: true, device: true },
  { key: 'tasks.badge', group: 'sections', kind: 'select', fallback: 'today', options: ['today', 'overdue', 'none'] },
  { key: 'tasks.weekStart', group: 'sections', kind: 'select', fallback: 0, options: [0, 1, 6] },
  // The currency a task's new amount starts in, and $ in quick add (5.3.4; app/TaskAmount.jsx).
  { key: 'tasks.currency', group: 'sections', kind: 'select', fallback: 'USD', options: ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'MXN', 'CHF', 'SEK', 'JPY', 'INR', 'BRL'] },
  { key: 'tasks.defaultReminder', group: 'sections', kind: 'select', fallback: -1, options: [-1, 0, 10, 60, 1440] },
  { key: 'tasks.overdue', group: 'sections', kind: 'select', fallback: 'stay', options: ['stay', 'today'] },
  { key: 'tasks.sounds', group: 'sections', kind: 'switch', fallback: false },
  { key: 'tasks.weeklyReview', group: 'sections', kind: 'switch', fallback: false },
  // Archive rules (4.4): a done project archived after this many days, or never; its tasks stay searchable.
  { key: 'projects.archiveAfter', group: 'sections', kind: 'select', fallback: 30, options: [30, 90, 365, 0] },
  { key: 'journal.newStatus', group: 'sections', kind: 'select', fallback: 'Final', options: ['Final', 'Draft'] },
  { key: 'journal.onThisDay', group: 'sections', kind: 'switch', fallback: true },
  { key: 'journal.fromDay', group: 'sections', kind: 'switch', fallback: true },
  // Prompts on a blank entry (14.1.4; app/screens/JournalEntry.jsx, Prompt).
  { key: 'journal.prompts', group: 'sections', kind: 'switch', fallback: true },
  // A day's check-in (14.5; app/CheckIn.jsx), on Home and in the Journal.
  { key: 'journal.checkIn', group: 'sections', kind: 'switch', fallback: true },
  { key: 'journal.opensAt', group: 'sections', kind: 'select', fallback: 'newest', options: ['newest', 'today'] },
  // Movies and shows (R13): where to watch is for this country; 'auto' is your browser's region.
  // Sync and devices (R14): this device never syncs, even with a cloud connected.
  { key: 'sync.deviceOnly', group: 'sync', kind: 'switch', fallback: false, device: true },
  // On mobile data, where the browser can tell (0.2.3, 12.9; app/mobile-data.js): sync as usual, or wait for Wi-Fi.
  { key: 'sync.mobileData', group: 'sync', kind: 'select', fallback: 'always', device: true, options: ['always', 'wifi'] },
  { key: 'sync.conflicts', group: 'sync', kind: 'switch', fallback: true },
  // What syncs, as switches (0.2.1, 12.9; sync/kinds.js, docs/sync.md): a kind turned off is kept on this
  // device, both ways, until it's back on, when it settles. On this device.
  { key: 'sync.reading', group: 'sync', kind: 'switch', fallback: true, device: true },
  { key: 'sync.tasks', group: 'sync', kind: 'switch', fallback: true, device: true },
  { key: 'sync.journal', group: 'sync', kind: 'switch', fallback: true, device: true },
  { key: 'sync.settings', group: 'sync', kind: 'switch', fallback: true, device: true },
  { key: 'sync.reproductive', group: 'sync', kind: 'switch', fallback: false, device: true },
  // How long a source or page has to answer before it counts as not answering, in seconds (12.15).
  { key: 'advanced.timeout', group: 'advanced', kind: 'select', fallback: 30, options: [15, 30, 60, 120] },
  // The most items kept from each source (12.15; app/checker.js): past the newest this many, read ones with nothing
  // of yours on them go to the Trash after a check. 0 keeps everything.
  { key: 'advanced.keepPerSource', group: 'advanced', kind: 'select', fallback: 0, options: [0, 100, 250, 500, 1000] },
  // Pausing history (0.19; app/history-pause.js): what you open isn't marked or remembered by itself, on this device.
  { key: 'privacy.pauseHistory', group: 'privacy', kind: 'switch', fallback: false, device: true },
  { key: 'privacy.recentSearches', group: 'privacy', kind: 'switch', fallback: true, device: true },
  // The requests log (0.18.2; app/requests-log.js): every request that leaves this device, noted; off unless you turn it on.
  { key: 'privacy.requestsLog', group: 'privacy', kind: 'switch', fallback: false, device: true },
  { key: 'social.cwOpen', group: 'sections', kind: 'switch', fallback: false },
  { key: 'social.boosts', group: 'sections', kind: 'switch', fallback: true },
  { key: 'social.replies', group: 'sections', kind: 'switch', fallback: true },
  { key: 'social.cap', group: 'sections', kind: 'select', fallback: 0, options: [0, 3, 5, 10, 20] },
  { key: 'social.altReminder', group: 'sections', kind: 'switch', fallback: true },
  { key: 'social.badge', group: 'sections', kind: 'select', fallback: 'unread', options: ['unread', 'posts'] },
  { key: 'social.languages', group: 'sections', kind: 'select', fallback: 'all', options: ['all', 'device'] },
];
export const BY_KEY = Object.fromEntries(SETTINGS.map((s) => [s.key, s]));
