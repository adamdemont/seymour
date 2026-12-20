// Writes app/icons-lucide.js: the Lucide icons Seymour uses beside its own (app/Icon.jsx),
// as small element lists, so no icon font or icon file ever loads (December 16: Adam asked
// for Font Awesome-like icons where they help; Lucide is ISC, drawn on the same 24-unit
// stroke grid as Seymour's own, and needs no credit line on screen).
//
// Run with a downloaded copy of the lucide-static package (never a dependency):
//   npm pack lucide-static && tar xzf lucide-static-*.tgz
//   node scripts/lucide-icons.mjs ./package
// To add an icon, add a line to WANT (Seymour's name: Lucide's name) and run it again.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPEC_MODULES } from '../app/spec/index.js';

/** Seymour's name for each icon: Lucide's name. */
const NAMED = /** @type {Record<string, string>} */ ({
  // Actions
  bike: 'person-cycling', edit: 'pencil', undo: 'undo-2', restart: 'rotate-ccw', refresh: 'refresh-cw', cancel: 'circle-x', stop: 'ban', done: 'circle-check',
  save: 'save', copy: 'copy', share: 'share-2', download: 'download', upload: 'upload', archive: 'archive', move: 'grip-vertical',
  sort: 'arrow-up-down', sliders: 'sliders-horizontal', minus: 'minus', info: 'info', question: 'circle-question-mark', alert: 'triangle-exclamation-point',
  // Views
  'view-list': 'layout-list', 'view-table': 'table-2', checklist: 'list-checks', clipboard: 'clipboard-list',
  // Time
  clock: 'clock', calendar: 'calendar', 'calendar-clock': 'calendar-clock', alarm: 'alarm-clock', hourglass: 'hourglass', repeat: 'repeat',
  // Money
  card: 'credit-card', wallet: 'wallet', cash: 'banknote', receipt: 'receipt', bank: 'landmark', piggy: 'piggy-bank', dollar: 'badge-dollar-sign',
  taxes: 'receipt-text', 'file-check': 'file-check', sheet: 'file-spreadsheet', scale: 'scale',
  trend: 'trending-up', coins: 'coins', gem: 'gem', target: 'target', 'chart-pie': 'chart-pie', 'hand-coins': 'hand-coins',
  // Food, planning and entertainment (Round 2)
  store: 'store', barcode: 'scan-barcode', goal: 'goal', flag: 'flag', radio: 'radio', drama: 'drama',
  // Home and things
  house: 'house', zap: 'zap', droplet: 'droplet', flame: 'flame', wifi: 'wifi', phone: 'smartphone', shield: 'shield', 'shield-check': 'shield-check',
  wrench: 'wrench', hammer: 'hammer', thermometer: 'thermometer', snowflake: 'snowflake', leaf: 'leaf', box: 'package', truck: 'truck',
  // Travel
  car: 'car', fuel: 'fuel', gauge: 'gauge', plane: 'plane', pin: 'map-pin', globe: 'globe',
  // People and paperwork
  user: 'user', users: 'users', mail: 'mail', call: 'phone', coffee: 'coffee', chat: 'message-circle', gift: 'gift', cake: 'cake',
  'id-card': 'id-card', file: 'file-text', badge: 'file-badge', award: 'award', verified: 'badge-check', briefcase: 'briefcase',
  building: 'building', school: 'school', 'grad-cap': 'graduation-cap', 'book-open': 'book-open', notebook: 'notebook-pen',
  // Civic, recalls, updates
  scale: 'scale', vote: 'vote', megaphone: 'megaphone', siren: 'siren', server: 'server', activity: 'activity', rss: 'rss', bookmark: 'bookmark', 'monitor-cog': 'monitor-cog',
  // Entertainment and more
  film: 'film', trophy: 'trophy', game: 'gamepad-2', 'music-list': 'list-music', newspaper: 'newspaper', mic: 'mic', video: 'video',
  paw: 'paw-print', stethoscope: 'stethoscope', dumbbell: 'dumbbell', utensils: 'utensils', cart: 'shopping-cart', pot: 'cooking-pot',
  lock: 'lock-keyhole', key: 'key-round', 'bell-off': 'bell-off', tags: 'tags', folder: 'folder',
  // Records modules (December 16)
  collections: 'gem', sprout: 'sprout', flower: 'flower', history: 'clock-fading', scissors: 'scissors', pill: 'pill', 'heart-pulse': 'heart-pulse',
  ruler: 'ruler', weight: 'weight', bed: 'bed', 'chef-hat': 'chef-hat', apple: 'apple', fridge: 'refrigerator', basket: 'shopping-basket',
  pie: 'chart-pie', calculator: 'calculator', laptop: 'laptop', link: 'link', note: 'sticky-note', pushpin: 'pin',
  disc: 'disc-3', music: 'headphones', medal: 'medal', ticket: 'ticket', luggage: 'luggage', takeoff: 'plane-takeoff',
  landing: 'plane-landing', backpack: 'backpack', booking: 'tickets-plane',
  // Round 3 modules (December 17)
  salad: 'salad', cookie: 'cookie', 'cup-soda': 'cup-soda', brain: 'brain', smile: 'face-slightly-smiling', bird: 'bird', tree: 'tree-pine', microscope: 'microscope',
  gavel: 'gavel', institution: 'building-complex', scroll: 'scroll-text', attractions: 'ferris-wheel', monitor: 'monitor', 'app-window': 'app-window',
  library: 'library', laugh: 'face-grinning', clapperboard: 'clapperboard', bath: 'bath', sparkles: 'sparkles', fungi: 'umbrella', castle: 'castle',
  'mic-vocal': 'mic-vocal', theater: 'theater', handshake: 'heart-handshake', mountain: 'mountain', cpu: 'cpu', database: 'database',
});

/**
 * Every icon Seymour draws: the named ones above, plus each in-depth module's own icon, which the
 * design names by its Lucide name (app/spec/index.js; Icon draws it for the module's section).
 */
/** The design's names that Lucide 1 renamed. */
const RENAMED = /** @type {Record<string, string>} */ ({
  'building-2': 'building', accessibility: 'person-wheelchair', 'file-signature': 'file-pen-line', 'badge-alert': 'badge-exclamation-point',
});
/** Seymour's own drawings (app/Icon.jsx), which a module's icon uses when it shares the name. */
const OWN = new Set([...readFileSync(fileURLToPath(new URL('../app/Icon.jsx', import.meta.url)), 'utf8').matchAll(/^ {2}'?([a-z][a-z0-9-]*)'?: /gm)].map((m) => m[1]));
export const WANT = /** @type {Record<string, string>} */ ({
  ...NAMED,
  ...Object.fromEntries(SPEC_MODULES.map((m) => m.icon).filter((n) => !(n in NAMED) && !OWN.has(n)).map((n) => [n, RENAMED[n] ?? n])),
});

/** The module's text. @param {Record<string, [string, Record<string, string>][]>} nodes @param {string} license */
export function iconsModule(nodes, license) {
  const missing = Object.values(WANT).filter((n) => !nodes[n]);
  if (missing.length) throw new Error(`Not in this Lucide: ${missing.join(', ')}`);
  const lines = Object.entries(WANT).map(([ours, theirs]) => {
    const parts = nodes[theirs].map(([tag, attrs]) => {
      const keep = Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'key'));
      return `[${JSON.stringify(tag)}, ${JSON.stringify(keep)}]`;
    });
    return `  ${JSON.stringify(ours)}: [${parts.join(', ')}],`;
  });
  return `// Generated by scripts/lucide-icons.mjs from lucide-static: do not edit by hand.
// Lucide's license, which goes with every copy:
${license.trim().split('\n').map((l) => `// ${l}`.trimEnd()).join('\n')}

/** Seymour's name: the icon's elements (tag and attributes), drawn on a 24-unit grid. */
export const LUCIDE = /** @type {Record<string, [string, Record<string, string>][]>} */ ({
${lines.join('\n')}
});
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node scripts/lucide-icons.mjs <lucide-static package folder>'); process.exit(2); }
  const nodes = JSON.parse(readFileSync(join(dir, 'icon-nodes.json'), 'utf8'));
  const license = readFileSync(join(dir, 'LICENSE'), 'utf8');
  const out = new URL('../app/icons-lucide.js', import.meta.url);
  writeFileSync(out, iconsModule(nodes, license));
  console.log(`app/icons-lucide.js: ${Object.keys(WANT).length} icons`);
}
