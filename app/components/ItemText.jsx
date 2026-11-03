// An item's text (summary, content or the whole article) on screen: the one place in the
// app that sets HTML, and only HTML the sanitizer made (security/sanitize.js, through
// the `seymour-item` Trusted Types policy). Images load through the relay's image proxy
// when that setting is on, with no referrer either way.

import { useMemo } from 'preact/hooks';
import { sanitizer$ } from '@core/clean.js';
import { proxyImage } from '../../security/sanitize.js';

/**
 * @param {{ html: string | null | undefined, base?: string | null, proxy?: boolean, class?: string }} props
 */
export function ItemText({ html, base = null, proxy = false, class: cls = '' }) {
  const clean = useMemo(() => {
    if (!html) return null;
    return sanitizer$().item(html, { base, image: proxy ? proxyImage('') : (/** @type {string} */ u) => u }).html;
  }, [html, base, proxy]);
  if (!clean) return null;
  // eslint-disable-next-line react/no-danger
  return <div class={`sy-item-text ${cls}`.trim()} dangerouslySetInnerHTML={{ __html: /** @type {any} */ (clean) }} />;
}
