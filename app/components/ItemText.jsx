// An item's text on screen (its summary, what the feed sent, or the whole article): the one
// place in the app that sets HTML, and only HTML the sanitizer made (security/sanitize.js,
// through the `seymour-item` Trusted Types policy). Posts are cleaned when stored and again
// here, the backstop. Links open in a new tab with no referrer; images load with none.
// Its pictures wait for a tap when Settings says so, show their descriptions as captions,
// and open whole when tapped (round 14; app/pictures.js, app/picture-dress.js).

import { useMemo, useLayoutEffect, useRef } from 'preact/hooks';
import { sanitizer$ } from '@core/clean.js';
import { holdPictures } from '../pictures.js';
import { openLink } from '../link-open.js';

// What makes the pictures ready loads with the first text shown, not with the page.
/** @type {Promise<typeof import('../picture-dress.js')> | null} */ let dressing = null;
const dresser = () => (dressing ??= import('../picture-dress.js'));

/** A tap on a picture the dressing marked, or on Show picture: taken from the link around it at once, then handled. @param {MouseEvent | KeyboardEvent} e */
function tap(e) {
  if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
  const hit = e.target instanceof Element ? e.target.closest('[data-sy-open], .sy-held') : null;
  if (!hit) {
    // A link: the way Settings, Reading says (0.14.3); Space on a link does nothing anyway.
    const a = e.target instanceof Element ? /** @type {HTMLAnchorElement | null} */ (e.target.closest('a[href]')) : null;
    if (a && !(e instanceof KeyboardEvent && e.key === ' ')) openLink(e, a);
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  const root = /** @type {HTMLElement} */ (e.currentTarget);
  dresser().then((m) => m.pictureTap(hit, root));
}

/** @param {{ html: string | null | undefined, base?: string | null, class?: string }} props */
export function ItemText({ html, base = null, class: cls = '' }) {
  const hold = holdPictures();
  const clean = useMemo(() => (html ? sanitizer$().item(html, { base, image: (/** @type {string} */ u) => u, hold }).html : null), [html, base, hold]);
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.querySelector('img')) dresser().then((m) => { if (el.isConnected) m.dressPictures(el); }).catch(() => {});
  }, [clean]);
  if (!clean) return null;
  return (
    // eslint-disable-next-line react/no-danger
    <div ref={ref} class={`sy-item-text ${cls}`.trim()} onClick={tap} onKeyDown={tap} dangerouslySetInnerHTML={{ __html: /** @type {any} */ (clean) }} />
  );
}
