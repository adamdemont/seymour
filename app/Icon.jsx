// The frame's icons, drawn as in the approved prototype: 24-unit outlines in the text color.
// Decorative: what a control does is in its label. The rest come from Lucide (ISC), made by
// scripts/lucide-icons.mjs into app/icons-lucide.js (December 16).

import { h } from 'preact';
import { LUCIDE } from './icons-lucide.js';
import { SPEC_MODULES } from './spec/index.js';

/** @type {Record<string, import('preact').JSX.Element>} */
const PATHS = {
  // A light bulb, for a tip (app/Tips.jsx).
  tip: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />,
  // A question in a circle, for Help.
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" /></>,
  home: <path d="M3 11l9-8 9 8v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  // What changed: a pulse line; Modules: a grid of four (modules redesign, December 15).
  changed: <path d="M3 12h4l2.5-6 5 12 2.5-6H21" />,
  modules: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  saved: <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />,
  projects: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M8 13h8" /></>,
  tasks: <><path d="M9 11l2 2 4-4" /><rect x="3" y="3" width="18" height="18" rx="3" /></>,
  journal: <><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v16H6.5A1.5 1.5 0 0 0 5 20.5z" /><path d="M5 20.5A1.5 1.5 0 0 0 6.5 22H19v-3" /><path d="M9 7h6M9 11h4" /></>,
  watchlist: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8" /><path d="m10 9 4 2-4 2z" /></>,
  civic: <><path d="M3 21h18" /><path d="M5 21V10" /><path d="M9.5 21V10" /><path d="M14.5 21V10" /><path d="M19 21V10" /><path d="M2 10 12 3l10 7z" /></>,
  updates: <><circle cx="12" cy="12" r="10" /><path d="m16 12-4-4-4 4" /><path d="M12 16V8" /></>,
  recalls: <><path d="M10.3 4.2 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></>,
  maintenance: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="m10 15 2-2 3 3-2 2z" /></>,
  vehicles: <><path d="M5 16V11l2-5h10l2 5v5" /><path d="M3 16h18v3H3z" /><circle cx="7.5" cy="16" r="1.6" /><circle cx="16.5" cy="16" r="1.6" /><path d="M5 11h14" /></>,
  bills: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  contacts: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7" /><path d="M18 14a6 6 0 0 1 3.5 6" /></>,
  courses: <><path d="M4 19.5V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2.5z" /><path d="m10 8 5 3-5 3z" /></>,
  schools: <><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6" /></>,
  resume: <><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="9" r="2.5" /><path d="M8.5 15.5c.8-1.5 2-2.2 3.5-2.2s2.7.7 3.5 2.2" /></>,
  lists: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2" /><circle cx="5" cy="18" r="1" /></>,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5M19 19v2H6" /></>,
  tv: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="m8 3 4 3 4-3M8 21h8" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  documents: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M10 12h5M10 16h5" /></>,
  products: <><path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6" /><circle cx="9" cy="20" r="1.3" /><circle cx="17" cy="20" r="1.3" /></>,
  jobs: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" /></>,
  weather: <><path d="M8 3v1.5M3 8h1.5M4.5 4.5l1 1M11.5 4.5l-1 1" /><path d="M5.6 10.5A3 3 0 1 1 10.8 7" /><path d="M8 20h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8 20z" /></>,
  // Sun and moon (Places, December 16), drawn as Lucide's sunrise and moon.
  sunrise: <><path d="M12 2v8M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 6l4-4 4 4M16 18a4 4 0 0 0-8 0" /></>,
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  articles: <path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2zM18 8h2v10a2 2 0 0 1-2 2M8 8h6M8 12h6M8 16h4" />,
  events: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  // Events' Week and Month views, told apart on a phone where the switcher is icons only: a week's days as columns, a month's as a grid of dots.
  map: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  week: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M9 10v11M15 10v11" /></>,
  month: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01M16.5 17.5h.01" /></>,
  forums: <path d="M4 5h16v10H8l-4 4z" />,
  social: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  podcasts: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  videos: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9l5 3-5 3z" /></>,
  // The theme switcher (December 20; Lucide's palette, ISC).
  palette: <><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><circle cx="13.5" cy="6.5" r="1" fill="currentColor" /><circle cx="17.5" cy="10.5" r="1" fill="currentColor" /><circle cx="6.5" cy="12.5" r="1" fill="currentColor" /><circle cx="8.5" cy="7.5" r="1" fill="currentColor" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  more: <path d="M4 7h16M4 12h16M4 17h16" />,
  back: <path d="M15 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chev: <path d="M9 6l6 6-6 6" />,
  collapse: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 10l-2 2 2 2" /></>,
  expand: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M13 10l2 2-2 2" /></>,
  warn: <path d="M12 3l10 18H2zM12 10v4M12 17.5v.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  devices: <><rect x="2" y="4" width="13" height="10" rx="1.5" /><path d="M6 18h5M8.5 14v4" /><rect x="16" y="8" width="6" height="12" rx="1.5" /><path d="M18.5 17.5h1" /></>,
  swap: <path d="M8 3L4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />,
  translate: <><path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c-.5 3.5-3 7-6.5 8.5" /><path d="M13 21l4-9 4 9M14.5 18h5" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></>,
  trash: <path d="M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3" />,
  filter: <path d="M4 5h16l-6 8v6l-4-2v-4z" />,
  check: <path d="M5 12l5 5 9-10" />,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.5" /></>,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 10v10" /></>,
  rows: <path d="M4 6h16M4 12h16M4 18h10" />,
  ext: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  // The pop-out player (0.20): a small window over a bigger one.
  popout: <><rect x="3" y="4" width="18" height="15" rx="2" /><rect x="11" y="11" width="7" height="5" rx="1" /></>,
  play: <path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" stroke="none" />,
  rewind: <><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" /></>,
  forward: <><path d="M20 12a8 8 0 1 1-2.4-5.7" /><path d="M20 4v4h-4" /></>,
  speaker: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  stats: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  columns: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>,
  cards: <><rect x="3" y="4" width="8" height="7" rx="1.5" /><rect x="13" y="4" width="8" height="7" rx="1.5" /><rect x="3" y="13" width="8" height="7" rx="1.5" /><rect x="13" y="13" width="8" height="7" rx="1.5" /></>,
  magazine: <><rect x="3" y="4" width="18" height="8" rx="1.5" /><path d="M3 16h8M3 20h8M14 16h7M14 20h7" /></>,
  digest: <path d="M5 4h14M5 8h14M5 12h10M5 17h14M5 21h10" />,
  unread: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
  next: <path d="M9 6l6 6-6 6" />,
  prev: <path d="M15 6l-6 6 6 6" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></>,
};

/** Sections drawn with a Lucide icon: the section's name, and the icon's (records modules, December 16). */
export const SECTION_ICONS = /** @type {Record<string, string>} */ ({ systems: 'monitor-cog', apps: 'app-window', sources: 'rss', microbes: 'microscope', fungi: 'fungi', flora: 'flower', fauna: 'bird', attractions: 'attractions', heritage: 'history', locals: 'handshake', regulations: 'scale', theater: 'theater', television: 'tv', standup: 'laugh', radio: 'radio', movies: 'clapperboard', knowledge: 'library', elections: 'vote', laws: 'scroll', institutions: 'institution', mental: 'brain', hygiene: 'sparkles', dental: 'smile', beverages: 'cup-soda', snacks: 'cookie', sides: 'salad', nutrition: 'pie', liabilities: 'scale', income: 'hand-coins', freestuff: 'gift', credit: 'gauge', goals: 'goal', restaurants: 'utensils', investments: 'trend', insurance: 'shield', network: 'users', feeds: 'newspaper', sports: 'trophy', places: 'pin', follow: 'plus', flights: 'plane', trips: 'luggage', music: 'music', games: 'game', books: 'book-open', notebook: 'notebook', gifts: 'gift', websites: 'globe', devices: 'laptop', taxes: 'taxes', budget: 'wallet', meals: 'apple', groceries: 'basket', recipes: 'chef-hat', fitness: 'dumbbell', medical: 'heart-pulse', garden: 'sprout', collections: 'collections', pets: 'paw' });

/** Each in-depth module's icon, by its section's name (December 19: they showed none in the panel). */
const SPEC_ICONS = /** @type {Record<string, string>} */ (Object.fromEntries(SPEC_MODULES.map((m) => [m.sid, m.icon])));

/** @param {{ name: string, class?: string }} props */
export function Icon({ name, class: cls = '' }) {
  const own = PATHS[name] ?? PATHS[SECTION_ICONS[name] ?? ""] ?? PATHS[SPEC_ICONS[name] ?? ''];
  const lucide = LUCIDE[name] ?? LUCIDE[SECTION_ICONS[name] ?? ''] ?? LUCIDE[SPEC_ICONS[name] ?? ''];
  return (
    <svg class={`fr-icon ${cls}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {own ?? (lucide ?? []).map(([tag, attrs], i) => h(tag, { key: i, ...attrs }))}
    </svg>
  );
}
