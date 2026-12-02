// Brand marks for the places Seymour reads from and syncs to: Font Awesome Free 7.3.1
// (https://fontawesome.com, icons CC BY 4.0; credited in Help, About). Filled marks, so they
// stand apart from the frame's line icons (Icon.jsx), which say what a control does; a
// mark says where something comes from. Decorative: the name beside it says it in words.
// The paths are generated from @fortawesome/free-brands-svg-icons and free-solid-svg-icons into app/brand-marks.js.

import { signal } from '@preact/signals';
import { Icon } from './Icon.jsx';

/** The marks there are, so a source can be matched before they've loaded. */
const KNOWN = new Set(['YouTube', 'Vimeo', 'Twitch', 'Mastodon', 'Bluesky', 'Threads', 'Tumblr', 'Pinterest', 'Flickr', 'Reddit', 'Discourse',
  'Hacker News', 'Stack Exchange', 'GitHub', 'Medium', 'Dropbox', 'Google Drive', 'OneDrive', 'Box', 'Folder', 'Feed']);

/** The marks themselves, about 7 KB, loaded the first time one is shown (app/brand-marks.js). */
const marks = signal(/** @type {Record<string, [number, number, string]> | null} */ (null));
let loading = false;
function load() {
  if (loading) return;
  loading = true;
  import('./brand-marks.js').then((m) => { marks.value = m.MARKS; }).catch(() => { loading = false; });
}

/** The mark for a source: its platform's, a known host's, or a plain feed's. @param {{ platform?: string | null, address?: string | null, section?: string | null }} s @returns {string | null} */
export function brandOf(s) {
  if (s.platform && KNOWN.has(s.platform)) return s.platform;
  let host = '';
  try { host = new URL(String(s.address ?? '')).hostname.replace(/^www\./, ''); } catch { return null; }
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) return 'YouTube';
  if (/(^|\.)vimeo\.com$/.test(host)) return 'Vimeo';
  if (/(^|\.)twitch\.tv$/.test(host)) return 'Twitch';
  if (/(^|\.)reddit\.com$/.test(host)) return 'Reddit';
  if (/(^|\.)github\.com$/.test(host)) return 'GitHub';
  if (/(^|\.)medium\.com$/.test(host)) return 'Medium';
  if (/(^|\.)tumblr\.com$/.test(host)) return 'Tumblr';
  if (/(^|\.)bsky\.(app|social)$/.test(host)) return 'Bluesky';
  if (host === 'news.ycombinator.com' || host === 'hnrss.org') return 'Hacker News';
  if (/(^|\.)stackexchange\.com$|(^|\.)stackoverflow\.com$/.test(host)) return 'Stack Exchange';
  return s.section === 'articles' || s.section === 'podcasts' ? 'Feed' : null;
}

/** A plain feed's mark: the standard feed icon, its orange swapped for the logo's cranberry and cream (brand/icons/feed.svg). Drawn here, not loaded, as it's in color and on most lists. */
const FEED = (/** @type {string} */ cls) => (
  <svg class={`fr-mark fr-mark--feed ${cls}`} viewBox="0 0 256 256" aria-hidden="true" focusable="false">
    <rect width="256" height="256" rx="55" fill="#B8282F" />
    <g fill="#EFE5CF"><circle cx="68" cy="189" r="24" /><path d="M160 213h-34a82 82 0 0 0-82-82v-34a116 116 0 0 1 116 116zM184 213A140 140 0 0 0 44 73V38a175 175 0 0 1 175 175z" /></g>
  </svg>
);

/** A brand mark, in the text color (a plain feed's, in its own colors). @param {{ name: string | null | undefined, class?: string }} props */
export function Brand({ name, class: cls = '' }) {
  if (name === 'Feed') return FEED(cls);
  const m = name ? marks.value?.[name] : null;
  if (name && !marks.value) load();
  // While the marks load, an empty space their size, so what's beside them doesn't move (Welcome's chips wrapped a line late).
  if (!m) return name && !marks.value ? <span class={`fr-mark fr-mark--wait ${cls}`} aria-hidden="true" /> : null;
  return (
    <svg class={`fr-mark ${cls}`} viewBox={`0 0 ${m[0]} ${m[1]}`} fill="currentColor" aria-hidden="true" focusable="false"><path d={m[2]} /></svg>
  );
}

/** A source's mark, or its section's line icon when it has none, so names in a list line up. @param {{ source: { platform?: string | null, address?: string | null, section?: string | null }, class?: string }} props */
export function SourceMark({ source, class: cls = '' }) {
  const name = brandOf(source);
  return name ? <Brand name={name} class={cls} /> : <Icon name={String(source.section ?? '')} class={`fr-mark fr-mark--line ${cls}`} />;
}
