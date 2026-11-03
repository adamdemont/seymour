// An item's text (summary, content or the whole article) on screen: the one place in the
// app that sets HTML, and only HTML the sanitizer made (security/sanitize.js, through
// the `seymour-item` Trusted Types policy). Images load through the relay's image proxy
// when that setting is on, with no referrer either way; an item kept offline shows its
// saved images from the device (0.3.2), and data saver takes each image's smallest size
// (0.3.12).

import { useMemo } from 'preact/hooks';
import { sanitizer$ } from '@core/clean.js';
import { proxyImage } from '../../security/sanitize.js';

/**
 * @param {{ html: string | null | undefined, base?: string | null, proxy?: boolean, saved?: Map<string, string>, smaller?: boolean, class?: string }} props
 *   saved: the item's saved images, by their address in the text
 */
export function ItemText({ html, base = null, proxy = false, saved, smaller = false, class: cls = '' }) {
  const clean = useMemo(() => {
    if (!html) return null;
    const network = proxy ? proxyImage('') : (/** @type {string} */ u) => u;
    const have = saved?.size ? saved : null;
    return sanitizer$().item(html, {
      base,
      image: have ? (/** @type {string} */ u) => have.get(u) ?? network(u) : network,
      // With its images saved, an image's other sizes would load from the network; only saved ones stay.
      srcset: have ? (/** @type {string} */ u) => have.get(u) ?? null : undefined,
      smallest: smaller,
    }).html;
  }, [html, base, proxy, saved, smaller]);
  if (!clean) return null;
  // eslint-disable-next-line react/no-danger
  return <div class={`sy-item-text ${cls}`.trim()} dangerouslySetInnerHTML={{ __html: /** @type {any} */ (clean) }} />;
}
