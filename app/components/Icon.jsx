import { h } from 'preact';
import { PATHS } from './icons.js';

// Lucide icons (decision 10), inlined by name so none is fetched (icons.js holds the data).


// The path data above is Seymour's own, parsed once into elements: the page's Trusted
// Types rule allows raw HTML only through the sanitizer's policy (docs/security.md), so
// nothing here goes through innerHTML.
const TAG = /<(\w+)([^>]*)\/>/g;
const ATTR = /([\w-]+)="([^"]*)"/g;
/** @type {Map<string, Array<[string, Record<string, string>]>>} */
const parsed = new Map();
function elements(/** @type {string} */ name) {
  let list = parsed.get(name);
  if (!list) {
    list = [];
    for (const m of (PATHS[name] ?? '').matchAll(TAG)) {
      /** @type {Record<string, string>} */
      const attrs = {};
      for (const a of m[2].matchAll(ATTR)) attrs[a[1]] = a[2];
      list.push([m[1], attrs]);
    }
    parsed.set(name, list);
  }
  return list;
}

export const iconNames = Object.keys(PATHS);

/**
 * @param {{ name: string, large?: boolean, label?: string, class?: string }} props
 * label makes the icon meaningful on its own (role img); without it the icon is
 * decoration beside its text.
 */
export function Icon({ name, large = false, label, class: cls = '' }) {
  return (
    <svg
      class={`sy-icon${large ? ' sy-icon--lg' : ''}${name.startsWith('type-') ? ' sy-type-icon' : ''} ${cls}`.trim()}
      viewBox="0 0 24 24"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      {elements(name).map(([tag, attrs], i) => h(tag, { ...attrs, key: i }))}
    </svg>
  );
}
