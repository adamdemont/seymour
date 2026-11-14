// An item's text on screen (its summary, what the feed sent, or the whole article): the one
// place in the app that sets HTML, and only HTML the sanitizer made (security/sanitize.js,
// through the `seymour-item` Trusted Types policy). Items are cleaned when stored and again
// here, the backstop. Links open in a new tab with no referrer; images load with none.

import { useMemo } from 'preact/hooks';
import { sanitizer$ } from '@core/clean.js';

/** @param {{ html: string | null | undefined, base?: string | null, class?: string }} props */
export function ItemText({ html, base = null, class: cls = '' }) {
  const clean = useMemo(() => (html ? sanitizer$().item(html, { base, image: (/** @type {string} */ u) => u }).html : null), [html, base]);
  if (!clean) return null;
  // eslint-disable-next-line react/no-danger
  return <div class={`sy-item-text ${cls}`.trim()} dangerouslySetInnerHTML={{ __html: /** @type {any} */ (clean) }} />;
}
